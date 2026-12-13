import { z } from "zod";
import { desluggifyModelId } from "../catalogue/canonical.ts";
import { compareStrings } from "../catalogue/files.ts";
import type { Connection, DiscoveredOffer, OfferLimits, ProviderDoc } from "../catalogue/schema.ts";
import { formatLimitTerm, termsLimits } from "./limits.ts";
import type { ModelsDevRegistry } from "./models-dev.ts";
import type { ModelProvider } from "./provider.ts";
import { resolveSiliconFlowCompliance } from "./siliconflow-policies.ts";
import { type FetchSource, fetchText } from "./source.ts";

export const SILICONFLOW_API_BASE_URL = "https://api.siliconflow.cn/v1";
export const SILICONFLOW_PRICING_URL = "https://siliconflow.cn/pricing";

const OPENAI_COMPATIBLE_SUBTYPES = new Set([
  "chat",
  "embedding",
  "speech-to-text",
  "text-to-image",
]);

const priceEntrySchema = z.object({
  price: z.union([z.string(), z.number()]),
  unitOfGood: z.string().optional(),
  specification: z.string().optional(),
});

const levelLimitSchema = z.object({
  Level: z.number(),
  RPM: z.number().optional(),
  TPM: z.number().optional(),
  IPM: z.number().optional(),
  IPD: z.number().optional(),
});

const siliconFlowModelSchema = z.object({
  modelName: z.string().trim().min(1),
  DisplayName: z.string().trim().optional(),
  type: z.string().trim().min(1),
  subType: z.string().trim().min(1),
  status: z.string().trim().min(1),
  pricing: z.array(priceEntrySchema),
  modelInfo: z.array(levelLimitSchema).optional(),
  onlyByChargeBalance: z.boolean().optional(),
});

export type SiliconFlowModelEntry = z.infer<typeof siliconFlowModelSchema>;

export interface SiliconFlowProviderOptions {
  readonly fetch?: FetchSource;
}

export class SiliconFlowProvider implements ModelProvider {
  readonly id = "siliconflow";
  readonly name = "SiliconFlow";
  readonly doc: ProviderDoc = {
    models: "https://siliconflow.cn/models",
    overview: "https://docs.siliconflow.cn/cn/userguide/introduction",
    pricing: SILICONFLOW_PRICING_URL,
  };

  readonly #fetch: FetchSource;

  constructor(options: SiliconFlowProviderOptions = {}) {
    this.#fetch = options.fetch ?? fetch;
  }

  async discover(modelsDev: ModelsDevRegistry): Promise<readonly DiscoveredOffer[]> {
    const html = await fetchText(this.#fetch, SILICONFLOW_PRICING_URL, "SiliconFlow pricing", {
      headers: { Accept: "text/html,application/xhtml+xml" },
    });

    const models = parseSiliconFlowPricing(html);

    const siliconFlowMeta = modelsDev.get(this.id);
    const env =
      siliconFlowMeta?.env && siliconFlowMeta.env.length > 0
        ? [...siliconFlowMeta.env]
        : ["SILICONFLOW_API_KEY"];

    return models
      .map((model) => ({
        model_id: model.modelName,
        name:
          model.DisplayName && model.DisplayName.length > 0
            ? model.DisplayName
            : desluggifyModelId(model.modelName),
        connection: siliconflowConnection(model.subType, env),
        limits: siliconflowOfferLimits(model),
        compliance: resolveSiliconFlowCompliance(model.modelName),
      }))
      .sort((left, right) => compareStrings(left.model_id, right.model_id));
  }
}

export function siliconflowConnection(subType: string, env: readonly string[]): Connection {
  const normalized = subType.trim().toLowerCase();
  if (OPENAI_COMPATIBLE_SUBTYPES.has(normalized)) {
    return {
      base_url: SILICONFLOW_API_BASE_URL,
      protocol: "openai",
      auth: { env: [...env] },
    };
  }
  if (normalized === "reranker") {
    return {
      base_url: SILICONFLOW_API_BASE_URL,
      protocol: "siliconflow",
      endpoint: "/rerank",
      auth: { env: [...env] },
    };
  }
  if (normalized === "text-to-video") {
    return {
      base_url: SILICONFLOW_API_BASE_URL,
      protocol: "siliconflow",
      endpoint: "/video/submit",
      auth: { env: [...env] },
    };
  }
  return {
    base_url: SILICONFLOW_API_BASE_URL,
    protocol: "siliconflow",
    auth: { env: [...env] },
  };
}

export function siliconflowOfferLimits(model: SiliconFlowModelEntry): OfferLimits {
  const levelZero = model.modelInfo?.find((entry) => entry.Level === 0);
  if (!levelZero) {
    return termsLimits("Rate limits vary by model and account; check the SiliconFlow console");
  }

  const terms: string[] = [];
  if (isPositiveInteger(levelZero.RPM)) {
    terms.push(formatLimitTerm(levelZero.RPM, "req", "min"));
  }
  if (isPositiveInteger(levelZero.TPM)) {
    terms.push(formatLimitTerm(levelZero.TPM, "tok", "min"));
  }
  const unit = model.type.trim().toLowerCase() === "image" ? "img" : "req";
  if (isPositiveInteger(levelZero.IPM)) {
    terms.push(formatLimitTerm(levelZero.IPM, unit, "min"));
  }
  if (isPositiveInteger(levelZero.IPD)) {
    terms.push(formatLimitTerm(levelZero.IPD, unit, "day"));
  }

  if (terms.length === 0) {
    return termsLimits("Rate limits vary by model and account; check the SiliconFlow console");
  }
  return termsLimits(...terms);
}

export function parseSiliconFlowPricing(html: string): SiliconFlowModelEntry[] {
  const rawArray = extractModelsArrayJson(html);
  let parsedArray: unknown;
  try {
    parsedArray = JSON.parse(rawArray);
  } catch (error) {
    throw new Error("SiliconFlow pricing models payload is not valid JSON", { cause: error });
  }
  if (!Array.isArray(parsedArray) || parsedArray.length === 0) {
    throw new Error("SiliconFlow pricing contains no models");
  }

  const seen = new Set<string>();
  const freeModels: SiliconFlowModelEntry[] = [];
  for (const [index, candidate] of parsedArray.entries()) {
    const parsed = siliconFlowModelSchema.safeParse(candidate);
    if (!parsed.success) {
      throw new Error(`SiliconFlow pricing contains a malformed model at index ${index}`);
    }
    const model = parsed.data;
    if (seen.has(model.modelName)) {
      throw new Error(`SiliconFlow pricing contains duplicate model ID: ${model.modelName}`);
    }
    seen.add(model.modelName);

    if (
      model.status === "normal" &&
      model.onlyByChargeBalance !== true &&
      model.pricing.length > 0 &&
      model.pricing.every((entry) => isZeroPrice(entry.price))
    ) {
      freeModels.push(model);
    }
  }

  return freeModels.sort((left, right) => compareStrings(left.modelName, right.modelName));
}

function extractModelsArrayJson(html: string): string {
  const rscChunks: string[] = [];
  const pushPattern = /self\.__next_f\.push\(\[\s*\d+\s*,\s*("(?:[^"\\]|\\.)*")\s*\]\)/g;
  for (const match of html.matchAll(pushPattern)) {
    const literal = match[1];
    if (!literal) continue;
    try {
      rscChunks.push(JSON.parse(literal) as string);
    } catch (error) {
      throw new Error("SiliconFlow pricing RSC chunk is malformed", { cause: error });
    }
  }

  const combined = rscChunks.join("");
  const marker = '"models":[';
  const markerIndex = combined.indexOf(marker);
  if (markerIndex < 0) {
    throw new Error("SiliconFlow pricing page contains no recognized model catalogue payload");
  }

  const start = markerIndex + '"models":'.length;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < combined.length; index++) {
    const ch = combined[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "[") {
      depth++;
    } else if (ch === "]") {
      depth--;
      if (depth === 0) {
        return combined.slice(start, index + 1);
      }
    }
  }

  throw new Error("SiliconFlow pricing model catalogue payload is truncated");
}

function isZeroPrice(value: string | number): boolean {
  if (typeof value === "number") {
    return value === 0;
  }
  return /^0(?:\.0+)?$/.test(value.trim());
}

function isPositiveInteger(value: number | undefined): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
