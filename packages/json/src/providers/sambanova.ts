import { desluggifyModelId } from "../catalogue/canonical.ts";
import { compareStrings } from "../catalogue/files.ts";
import {
  type DiscoveredOffer,
  jsonObjectSchema,
  type OfferLimits,
  type ProviderDoc,
} from "../catalogue/schema.ts";
import { formatLimitTerm, parseCompactInteger, termsLimits } from "./limits.ts";
import type { ModelsDevRegistry } from "./models-dev.ts";
import type { ModelProvider } from "./provider.ts";
import { resolveSambaNovaCompliance } from "./sambanova-policies.ts";
import { type FetchSource, fetchJson, fetchText } from "./source.ts";

export const SAMBANOVA_API_BASE_URL = "https://api.sambanova.ai/v1";
export const SAMBANOVA_MODELS_URL = `${SAMBANOVA_API_BASE_URL}/models`;
export const SAMBANOVA_MODELS_DOCS_URL =
  "https://docs.sambanova.ai/docs/en/models/sambacloud-models";
export const SAMBANOVA_RATE_LIMITS_URL = "https://docs.sambanova.ai/docs/en/models/rate-limits";

const FREE_TIER_HEADERS = ["Developer", "Model ID", "RPM", "RPD", "TPD"] as const;

export interface SambaNovaProviderOptions {
  readonly fetch?: FetchSource;
}

export interface SambaNovaFreeTierEntry {
  readonly modelId: string;
  readonly rpm?: number;
  readonly rpd?: number;
  readonly tpd?: number;
}

export class SambaNovaProvider implements ModelProvider {
  readonly id = "sambanova";
  readonly name = "SambaNova";
  readonly doc: ProviderDoc = {
    models: SAMBANOVA_MODELS_DOCS_URL,
    overview: "https://docs.sambanova.ai/docs/en/get-started/overview",
    pricing: "https://cloud.sambanova.ai/plans/pricing",
    rate_limit: SAMBANOVA_RATE_LIMITS_URL,
  };

  readonly #fetch: FetchSource;

  constructor(options: SambaNovaProviderOptions = {}) {
    this.#fetch = options.fetch ?? fetch;
  }

  async discover(modelsDev: ModelsDevRegistry): Promise<readonly DiscoveredOffer[]> {
    const [rateLimitsMarkdown, modelsPayload] = await Promise.all([
      fetchText(this.#fetch, `${SAMBANOVA_RATE_LIMITS_URL}.md`, "SambaNova rate limits", {
        headers: { Accept: "text/markdown,text/plain" },
      }),
      fetchJson(this.#fetch, SAMBANOVA_MODELS_URL, "SambaNova models", {
        headers: { Accept: "application/json" },
      }),
    ]);

    const activeIds = parseSambaNovaModels(modelsPayload);
    const freeEntries = parseSambaNovaFreeTier(rateLimitsMarkdown);

    const sambaNovaMeta = modelsDev.get(this.id);
    const env =
      sambaNovaMeta?.env && sambaNovaMeta.env.length > 0
        ? [...sambaNovaMeta.env]
        : ["SAMBANOVA_API_KEY"];

    const connection = {
      base_url: SAMBANOVA_API_BASE_URL,
      protocol: "openai",
      auth: { env },
    };

    return freeEntries
      .filter((entry) => activeIds.has(entry.modelId))
      .map((entry) => ({
        model_id: entry.modelId,
        name: desluggifyModelId(entry.modelId),
        connection,
        limits: sambanovaOfferLimits(entry),
        compliance: resolveSambaNovaCompliance(entry.modelId),
      }))
      .sort((left, right) => compareStrings(left.model_id, right.model_id));
  }
}

export function sambanovaOfferLimits(entry: SambaNovaFreeTierEntry): OfferLimits {
  const terms: string[] = [];
  if (entry.rpm !== undefined) terms.push(formatLimitTerm(entry.rpm, "req", "min"));
  if (entry.rpd !== undefined) terms.push(formatLimitTerm(entry.rpd, "req", "day"));
  if (entry.tpd !== undefined) terms.push(formatLimitTerm(entry.tpd, "tok", "day"));
  if (terms.length === 0) {
    throw new Error(`SambaNova Free Tier model ${entry.modelId} has no published quota values`);
  }
  return termsLimits(...terms);
}

export function parseSambaNovaModels(payload: unknown): Set<string> {
  const envelope = jsonObjectSchema.safeParse(payload);
  if (!envelope.success || envelope.data.object !== "list" || !Array.isArray(envelope.data.data)) {
    throw new Error(
      'SambaNova models response is malformed: expected object "list" with a data array',
    );
  }

  const ids = new Set<string>();
  for (const [index, candidate] of envelope.data.data.entries()) {
    const parsed = jsonObjectSchema.safeParse(candidate);
    if (!parsed.success) {
      throw new Error(
        `SambaNova models response is malformed: model at data.${index} is not a JSON-safe object`,
      );
    }
    const modelId = parsed.data.id;
    if (typeof modelId !== "string" || modelId.trim().length === 0) {
      throw new Error(
        `SambaNova models response is malformed: model at data.${index} has no valid id`,
      );
    }
    if (ids.has(modelId)) {
      throw new Error(`SambaNova models response contains duplicate model ID: ${modelId}`);
    }
    ids.add(modelId);
  }

  return ids;
}

export function parseSambaNovaFreeTier(markdown: string): SambaNovaFreeTierEntry[] {
  const lines = markdown.split(/\r?\n/);
  let inFreeTierTab = false;
  let foundFreeTierTab = false;
  let foundHeader = false;
  const seen = new Set<string>();
  const entries: SambaNovaFreeTierEntry[] = [];

  for (const rawLine of lines) {
    const stripped = rawLine.trim().replace(/^(?:>\s*)+/, "");

    const tabMatch = /^\[tab\]\s+(.+)$/i.exec(stripped);
    if (tabMatch) {
      if (inFreeTierTab) break;
      if (tabMatch[1]?.trim() === "Free Tier") {
        inFreeTierTab = true;
        foundFreeTierTab = true;
      }
      continue;
    }

    if (!inFreeTierTab) continue;
    if (/^(?:\*{3,}|#{1,6}\s)/.test(stripped)) break;
    if (!stripped.startsWith("|")) {
      if (foundHeader && entries.length > 0) break;
      continue;
    }

    const cells = parseMarkdownCells(stripped);
    if (!foundHeader) {
      if (
        cells.length !== FREE_TIER_HEADERS.length ||
        !FREE_TIER_HEADERS.every((header, index) => cells[index] === header)
      ) {
        throw new Error("SambaNova Free Tier table has an unrecognized header");
      }
      foundHeader = true;
      continue;
    }

    if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue;
    if (cells.length !== FREE_TIER_HEADERS.length) {
      throw new Error("SambaNova Free Tier table contains a malformed row");
    }

    const modelId = stripCodeTicks(cells[1] ?? "");
    if (!modelId) {
      throw new Error("SambaNova Free Tier table contains an empty model ID");
    }
    if (seen.has(modelId)) {
      throw new Error(`SambaNova Free Tier table contains duplicate model ID: ${modelId}`);
    }
    seen.add(modelId);

    const rpm = parseOptionalQuota(cells[2] ?? "", "SambaNova RPM");
    const rpd = parseOptionalQuota(cells[3] ?? "", "SambaNova RPD");
    const tpd = parseOptionalQuota(cells[4] ?? "", "SambaNova TPD");
    if (rpm === undefined && rpd === undefined && tpd === undefined) {
      throw new Error(`SambaNova Free Tier row for ${modelId} has no numeric quota values`);
    }

    entries.push({
      modelId,
      ...(rpm !== undefined ? { rpm } : {}),
      ...(rpd !== undefined ? { rpd } : {}),
      ...(tpd !== undefined ? { tpd } : {}),
    });
  }

  if (!foundFreeTierTab || !foundHeader) {
    throw new Error("SambaNova rate limits documentation has no recognized Free Tier table");
  }
  return entries.sort((left, right) => compareStrings(left.modelId, right.modelId));
}

function parseMarkdownCells(line: string): string[] {
  if (!line.startsWith("|") || !line.endsWith("|")) {
    throw new Error("SambaNova Free Tier table contains a malformed markdown row");
  }
  return line
    .slice(1, -1)
    .split("|")
    .map((cell) => stripBold(cell.trim()));
}

function stripBold(value: string): string {
  return value.replace(/^\*\*|\*\*$/g, "").trim();
}

function stripCodeTicks(value: string): string {
  return value.replace(/^`+|`+$/g, "").trim();
}

function parseOptionalQuota(value: string, label: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed || trimmed === "-" || trimmed.toUpperCase() === "N/A") {
    return undefined;
  }
  return parseCompactInteger(trimmed, label);
}
