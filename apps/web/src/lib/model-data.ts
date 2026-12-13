import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ModelSummary } from "@/lib/model-types";
import { parseProviderAccess, type RawProviderAccess } from "@/lib/provider-access";

export const MODEL_CATALOGUE_URL = "https://static.zackozack.com/free-models.json";

interface RawModel {
  id: string;
  name: string;
  description?: string;
  model_type?: string;
  topics?: string[];
  embedding_dimensions?: number[];
  pricing?: {
    prompt?: string;
  };
  context_length?: number;
  created?: number;
  architecture?: {
    input_modalities?: string[];
    output_modalities?: string[];
  };
  providers: Record<string, RawProvider>;
  supported_parameters?: string[];
  reasoning?: {
    mandatory?: boolean;
  };
  benchmarks?: {
    artificial_analysis?: {
      agentic_index?: number | null;
      coding_index?: number | null;
      intelligence_index?: number | null;
    };
    design_arena?: Array<{
      arena: string;
      category: string;
      elo?: number | null;
      rank?: number | null;
      win_rate?: number | null;
    }>;
  };
}

interface RawProvider {
  name?: string;
  offers?: RawOffer[];
  access?: RawProviderAccess;
  doc?: {
    overview?: string;
    models?: string;
    pricing?: string;
    rate_limit?: string;
  };
}

interface RawOffer {
  model_id?: string;
  connection?: Record<string, unknown>;
  limits?: {
    terms?: string[];
    funding?: "no_credits" | "monthly_credits";
  };
  compliance?: {
    zdr?: boolean;
    no_training?: boolean;
    data_retention?: boolean;
    countries?: string[];
    subprocessors?: string[];
    description?: string;
    edge?: boolean;
    conditional?: boolean;
  };
}

interface RawCatalogue {
  models: RawModel[];
}

const GITHUB_REPO = "zack-o-zack/free-models-backend";

const publisherNames: Record<string, string> = {
  ai4bharat: "AI4Bharat",
  aisingapore: "AI Singapore",
  baai: "BAAI",
  deepseek: "DeepSeek",
  huggingface: "Hugging Face",
  "ibm-granite": "IBM Granite",
  inclusionai: "InclusionAI",
  minimax: "MiniMax",
  mistralai: "Mistral AI",
  moonshotai: "Moonshot AI",
  "myshell-ai": "MyShell",
  nvidia: "NVIDIA",
  openai: "OpenAI",
  pfnet: "PFNet",
  "pipecat-ai": "Pipecat",
  rekaai: "Reka AI",
  thinkingmachines: "Thinking Machines",
  "z-ai": "Z.ai",
};

function humanizeAuthor(id: string, name?: string): string {
  if (id.startsWith("stealth:")) {
    return "Stealth";
  }

  const publisher = id.split("/")[0];
  if (publisherNames[publisher]) {
    return publisherNames[publisher];
  }

  if (name?.includes(":")) {
    const candidate = name.split(":")[0].trim();
    if (candidate.length > 0 && candidate.length < 30) {
      return candidate;
    }
  }

  return publisher.replaceAll("-", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function normalizeModality(modality: string): string {
  if (modality === "embedding") return "embeddings";
  if (modality === "speech") return "audio";
  if (modality === "document" || modality === "pdf") return "file";
  return modality;
}

function parsePrice(value: string | undefined): number | null {
  const price = value === undefined ? Number.NaN : Number(value);
  return Number.isFinite(price) && price >= 0 ? price : null;
}

function toModelSummary(model: RawModel): ModelSummary {
  const supportedParameters = model.supported_parameters ?? [];
  const providerEntries = Object.entries(model.providers);
  const connections = providerEntries.flatMap(([provider, details]) =>
    (details.offers ?? []).flatMap((offer) =>
      offer.model_id
        ? [
            {
              provider,
              modelId: offer.model_id,
              connection: offer.connection ?? {},
              limits: offer.limits?.terms ?? [],
              ...(offer.limits?.funding ? { funding: offer.limits.funding } : {}),
              ...(offer.compliance
                ? {
                    compliance: {
                      zdr: Boolean(offer.compliance.zdr),
                      noTraining: Boolean(offer.compliance.no_training),
                      dataRetention: Boolean(offer.compliance.data_retention),
                      countries: offer.compliance.countries ?? [],
                      subprocessors: offer.compliance.subprocessors,
                      description: offer.compliance.description,
                      edge: offer.compliance.edge,
                      conditional: offer.compliance.conditional,
                    },
                  }
                : {}),
            },
          ]
        : [],
    ),
  );

  return {
    id: model.id,
    name: model.name,
    author: humanizeAuthor(model.id, model.name),
    description:
      model.description?.replace(/\[([^\]]+)\]\(<?[^)]+>?\)/g, "$1").trim() ||
      "No description available yet.",
    contextLength: model.context_length ?? 0,
    created: model.created ?? null,
    inputModalities: [
      ...new Set((model.architecture?.input_modalities ?? []).map(normalizeModality)),
    ],
    outputModalities: [
      ...new Set((model.architecture?.output_modalities ?? []).map(normalizeModality)),
    ],
    providers: providerEntries.map(([provider]) => provider),
    providerNames: Object.fromEntries(
      providerEntries
        .filter(([, details]) => typeof details.name === "string" && details.name.length > 0)
        .map(([provider, details]) => [provider, details.name as string]),
    ),
    connections,
    providerDocs: Object.fromEntries(
      providerEntries
        .filter(([, details]) => details.doc)
        .map(([provider, details]) => [
          provider,
          {
            overview: details.doc?.overview,
            models: details.doc?.models,
            pricing: details.doc?.pricing,
            rateLimit: details.doc?.rate_limit,
          },
        ]),
    ),
    providerAccess: Object.fromEntries(
      providerEntries.flatMap(([provider, details]) => {
        const access = parseProviderAccess(details.access);
        return access ? [[provider, access]] : [];
      }),
    ),
    supportedParameters,
    supportsReasoning:
      model.reasoning?.mandatory === true ||
      supportedParameters.some((parameter) => parameter.includes("reasoning")),
    supportsTools: supportedParameters.includes("tools"),
    isStealth: model.id.startsWith("stealth:"),
    modelType: model.model_type ?? null,
    topics: model.topics ?? [],
    embeddingDimensions: model.embedding_dimensions ?? [],
    promptPrice: parsePrice(model.pricing?.prompt),
    intelligenceScore: model.benchmarks?.artificial_analysis?.intelligence_index ?? null,
    codingScore: model.benchmarks?.artificial_analysis?.coding_index ?? null,
    agenticScore: model.benchmarks?.artificial_analysis?.agentic_index ?? null,
    designArena: (model.benchmarks?.design_arena ?? []).map((benchmark) => ({
      arena: benchmark.arena,
      category: benchmark.category,
      elo: benchmark.elo ?? null,
      rank: benchmark.rank ?? null,
      winRate: benchmark.win_rate ?? null,
    })),
  };
}

async function getGitHubStars(): Promise<number> {
  const init =
    process.env.NODE_ENV === "development"
      ? { cache: "no-store" as const }
      : { cache: "force-cache" as const };
  const response = await fetch(`https://api.github.com/repos/${GITHUB_REPO}`, init);

  if (!response.ok) {
    return 0;
  }

  const data = await response.json();
  return data.stargazers_count ?? 0;
}

export async function getModels(): Promise<{ models: ModelSummary[]; githubStars: number }> {
  const [catalogueText, stars] = await Promise.all([
    readFile(join(process.cwd(), ".generated/free-models.json"), "utf8"),
    getGitHubStars(),
  ]);

  const catalogue = JSON.parse(catalogueText) as RawCatalogue;

  if (!Array.isArray(catalogue.models)) {
    throw new Error("Model catalogue response is malformed: expected a models array");
  }

  return {
    models: catalogue.models.map(toModelSummary),
    githubStars: stars,
  };
}
