import { desluggifyModelId } from "../catalogue/canonical.ts";
import {
  type DiscoveredOffer,
  type JsonValue,
  jsonObjectSchema,
  type OfferLimits,
  type ProviderDoc,
} from "../catalogue/schema.ts";
import type {
  ActiveCanonicalModel,
  CanonicalMetadata,
  CanonicalMetadataProvider,
} from "../metadata/provider.ts";
import { formatLimitTerm, termsLimits } from "./limits.ts";
import type { ModelsDevRegistry } from "./models-dev.ts";
import { resolveOpenRouterCompliance } from "./openrouter-policies.ts";
import type { ModelProvider } from "./provider.ts";
import { extractHtmlTables } from "./source.ts";

export const OPENROUTER_API_BASE_URL = "https://openrouter.ai/api/v1";
export const OPENROUTER_MODELS_URL = `${OPENROUTER_API_BASE_URL}/models?output_modalities=all`;
export const OPENROUTER_LIMITS_URL = "https://openrouter.ai/docs/api/reference/limits";

const OPENROUTER_FREE_SUFFIX = ":free";
// The openrouter/ namespace and ~ rolling aliases hold routing endpoints (auto, fusion, free,
// *-latest) that stand in front of other providers' models, not concrete free models of their own.
const OPENROUTER_ROUTER_PREFIX = "openrouter/";
const OPENROUTER_ALIAS_PREFIX = "~";

interface HttpResponse {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
  text?(): Promise<string>;
}

type FetchModels = (url: string, init?: RequestInit) => Promise<HttpResponse>;

export interface OpenRouterProviderOptions {
  readonly fetch?: FetchModels;
}

export class OpenRouterProvider implements ModelProvider, CanonicalMetadataProvider {
  readonly id = "openrouter";
  readonly name = "OpenRouter";
  readonly doc: ProviderDoc = {
    models: "https://openrouter.ai/models",
    overview: "https://openrouter.ai/docs/quickstart",
    pricing: "https://openrouter.ai/docs/models",
    rate_limit: OPENROUTER_LIMITS_URL,
  };

  readonly #fetch: FetchModels;

  constructor(options: OpenRouterProviderOptions = {}) {
    this.#fetch = options.fetch ?? fetch;
  }

  async discover(modelsDev: ModelsDevRegistry): Promise<readonly DiscoveredOffer[]> {
    const [models, limits] = await Promise.all([this.#loadModels(), this.#loadLimits()]);
    const openRouterMeta = modelsDev.get(this.id);
    const env =
      openRouterMeta?.env && openRouterMeta.env.length > 0 ? [...openRouterMeta.env] : undefined;

    const connection = {
      base_url: OPENROUTER_API_BASE_URL,
      protocol: "openai",
      ...(env ? { auth: { env } } : {}),
    };

    const offers: DiscoveredOffer[] = [];

    for (const model of models) {
      const modelId = model.id as string;
      if (
        modelId.startsWith(OPENROUTER_ROUTER_PREFIX) ||
        modelId.startsWith(OPENROUTER_ALIAS_PREFIX) ||
        (!modelId.endsWith(OPENROUTER_FREE_SUFFIX) && !isZeroPricedStealthModel(model))
      ) {
        continue;
      }

      const modelName =
        typeof model.name === "string" && model.name.trim().length > 0
          ? model.name.trim()
          : desluggifyModelId(modelId);

      const compliance = resolveOpenRouterCompliance({
        modelId,
      });

      offers.push({
        model_id: modelId,
        name: modelName,
        connection,
        limits,
        ...(compliance ? { compliance } : {}),
      });
    }

    return offers;
  }

  async #loadLimits(): Promise<OfferLimits> {
    let response: HttpResponse;
    try {
      response = await this.#fetch(OPENROUTER_LIMITS_URL, {
        headers: { Accept: "text/html,application/xhtml+xml" },
      });
    } catch (error) {
      throw new Error("OpenRouter limits request failed", { cause: error });
    }
    if (!response.ok) {
      throw new Error(`OpenRouter limits request failed with HTTP status ${response.status}`);
    }
    if (typeof response.text !== "function") {
      throw new Error("OpenRouter limits response cannot be read as text");
    }
    let html: string;
    try {
      html = await response.text();
    } catch (error) {
      throw new Error("OpenRouter limits response could not be read", { cause: error });
    }
    return parseOpenRouterLimits(html);
  }

  async enrich(
    models: readonly ActiveCanonicalModel[],
  ): Promise<ReadonlyMap<string, CanonicalMetadata>> {
    const metadataByCanonicalId = new Map<string, CanonicalMetadata>();
    const sourceModels = await this.#loadModels();
    const sourceById = new Map(sourceModels.map((model) => [model.id as string, model]));
    for (const { model, offers } of models) {
      const sourceModel = findSourceModel(sourceById, model.id, offers);
      if (sourceModel) {
        metadataByCanonicalId.set(model.id, withoutId(sourceModel));
      }
    }

    return metadataByCanonicalId;
  }

  async #loadModels(): Promise<readonly Record<string, JsonValue>[]> {
    const response = await this.#requestModels();
    const payload = await this.#readPayload(response);
    const envelope = jsonObjectSchema.safeParse(payload);
    if (!envelope.success) {
      throw new Error("OpenRouter models response is malformed: expected a JSON-safe object");
    }
    const models = envelope.data.data;
    if (!Array.isArray(models)) {
      throw new Error("OpenRouter models response is malformed: expected a data array");
    }

    const seenModelIds = new Set<string>();
    const parsedModels: Record<string, JsonValue>[] = [];

    for (const [index, candidate] of models.entries()) {
      const modelResult = jsonObjectSchema.safeParse(candidate);
      if (!modelResult.success) {
        throw new Error(
          `OpenRouter models response is malformed: model at data.${index} is not a JSON-safe object`,
        );
      }

      const model = modelResult.data;
      const modelId = model.id;
      if (typeof modelId !== "string" || modelId.trim().length === 0) {
        throw new Error(
          `OpenRouter models response is malformed: model at data.${index} has no valid id`,
        );
      }
      if (seenModelIds.has(modelId)) {
        throw new Error(`OpenRouter models response contains duplicate model ID: ${modelId}`);
      }
      seenModelIds.add(modelId);

      parsedModels.push(model);
    }

    return parsedModels;
  }

  async #requestModels(): Promise<HttpResponse> {
    let response: HttpResponse;
    try {
      response = await this.#fetch(OPENROUTER_MODELS_URL, {
        headers: { Accept: "application/json" },
      });
    } catch (error) {
      throw new Error("OpenRouter models request failed", { cause: error });
    }

    if (!response.ok) {
      throw new Error(`OpenRouter models request failed with HTTP status ${response.status}`);
    }
    return response;
  }

  async #readPayload(response: HttpResponse): Promise<unknown> {
    try {
      return await response.json();
    } catch (error) {
      throw new Error("OpenRouter models response is not valid JSON", { cause: error });
    }
  }
}

export async function parseOpenRouterLimits(html: string): Promise<OfferLimits> {
  const tables = await extractHtmlTables(html, "OpenRouter limits");
  const expectedHeaders = [
    "credits purchased (all time)",
    "requests per minute",
    "requests per day",
  ];
  const table = tables.find(
    (rows) =>
      rows[0]?.length === expectedHeaders.length &&
      rows[0].every((header, index) => header.toLowerCase() === expectedHeaders[index]),
  );
  if (!table || table.length < 3) {
    throw new Error("OpenRouter limits page has no valid free usage limits table");
  }

  const noCreditsRow = table.slice(1).find((row) => /^less than \d+$/i.test(row[0] ?? ""));
  const hasCreditsRow = table.slice(1).find((row) => /^at least \d+$/i.test(row[0] ?? ""));
  if (!noCreditsRow || !hasCreditsRow) {
    throw new Error("OpenRouter limits page has no valid free usage limit tiers");
  }

  const noCreditsThreshold = parsePositiveInteger(
    noCreditsRow[0]?.replace(/^less than\s+/i, "") ?? "",
    "no-credits threshold",
  );
  const hasCreditsThreshold = parsePositiveInteger(
    hasCreditsRow[0]?.replace(/^at least\s+/i, "") ?? "",
    "credits threshold",
  );
  if (noCreditsThreshold !== hasCreditsThreshold) {
    throw new Error("OpenRouter limits page has mismatched credit thresholds");
  }

  const noCreditsRpm = parsePositiveInteger(noCreditsRow[1] ?? "", "no-credits RPM");
  const hasCreditsRpm = parsePositiveInteger(hasCreditsRow[1] ?? "", "credits RPM");
  if (noCreditsRpm !== hasCreditsRpm) {
    throw new Error("OpenRouter limits page has mismatched RPM limits");
  }

  const noCreditsRpd = parsePositiveInteger(noCreditsRow[2] ?? "", "no-credits RPD");
  const hasCreditsRpd = parsePositiveInteger(hasCreditsRow[2] ?? "", "credits RPD");

  return termsLimits(
    formatLimitTerm(noCreditsRpm, "req", "min"),
    `${formatLimitTerm(noCreditsRpd, "req", "day")} (< $${noCreditsThreshold} credits)`,
    `${formatLimitTerm(hasCreditsRpd, "req", "day")} (>= $${hasCreditsThreshold} credits)`,
  );
}

function parsePositiveInteger(raw: string, label: string): number {
  const normalized = raw.replaceAll(",", "").trim();
  const value = /^\d+$/.test(normalized) ? Number(normalized) : Number.NaN;
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`OpenRouter limits page has no valid ${label}`);
  }
  return value;
}

function withoutId(model: Record<string, JsonValue>): Record<string, JsonValue> {
  return Object.fromEntries(Object.entries(model).filter(([key]) => key !== "id"));
}

function isZeroPricedStealthModel(model: Record<string, JsonValue>): boolean {
  if (typeof model.id !== "string" || !model.id.startsWith("stealth/")) return false;
  const pricing = jsonObjectSchema.safeParse(model.pricing);
  if (!pricing.success) return false;
  const isZero = (value: JsonValue | undefined) =>
    typeof value === "number"
      ? value === 0
      : typeof value === "string" && value.trim() !== "" && Number(value) === 0;
  return (
    isZero(pricing.data.prompt) &&
    isZero(pricing.data.completion) &&
    Object.values(pricing.data).every(isZero)
  );
}

/**
 * Resolve the OpenRouter source record for a canonical model, always preferring
 * the paid canonical entry over any `:free` alias.
 *
 * Candidate order:
 * 1. paid variant of the resolved OpenRouter offer (strip `:free`)
 * 2. canonical model ID as-is (paid)
 * 3. upstream stealth spelling and reviewed aliases from other offer providers
 * 4. OpenRouter offer ID as-is (`:free` record, free pricing/limits)
 * 5. canonical ID with `:free` suffix (last resort)
 */
function findSourceModel(
  sourceById: ReadonlyMap<string, Record<string, JsonValue>>,
  canonicalId: string,
  offers: readonly { provider: string; offer: { model_id: string } }[],
): Record<string, JsonValue> | undefined {
  const openRouterOffer = offers.find(({ provider }) => provider === "openrouter");
  const candidates: string[] = [];

  const push = (id: string | undefined) => {
    if (id && !candidates.includes(id)) {
      candidates.push(id);
    }
  };

  if (openRouterOffer) {
    push(stripFreeSuffix(openRouterOffer.offer.model_id));
  }
  push(canonicalId);
  const upstreamId = canonicalId.replace(/^stealth:/, "stealth/");
  push(upstreamId);
  const publisher = canonicalId.includes("/") ? canonicalId.split("/")[0] : undefined;
  for (const { provider, offer } of offers) {
    if (provider === "openrouter") continue;
    const alias = stripFreeSuffix(offer.model_id)
      .replace(/-free$/, "")
      .replace(/^@cf\//, "");
    if (alias.includes("/")) push(alias);
    else if (publisher) push(`${publisher}/${alias}`);
  }
  if (openRouterOffer) {
    push(openRouterOffer.offer.model_id);
  }
  push(`${canonicalId}${OPENROUTER_FREE_SUFFIX}`);
  push(`${upstreamId}${OPENROUTER_FREE_SUFFIX}`);

  for (const id of candidates) {
    const source = sourceById.get(id);
    if (source) {
      return source;
    }
  }
  // Some provider IDs are the publisher's Hugging Face ID rather than OpenRouter's alias.
  const published = [...sourceById.values()].filter(
    (source) =>
      typeof source.hugging_face_id === "string" &&
      source.hugging_face_id.toLowerCase() === canonicalId &&
      typeof source.id === "string" &&
      !source.id.endsWith(OPENROUTER_FREE_SUFFIX),
  );
  if (published.length === 1) return published[0];
  return undefined;
}

function stripFreeSuffix(modelId: string): string {
  return modelId.endsWith(OPENROUTER_FREE_SUFFIX)
    ? modelId.slice(0, -OPENROUTER_FREE_SUFFIX.length)
    : modelId;
}
