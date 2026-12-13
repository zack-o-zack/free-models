import { z } from "zod";
import { compareStrings } from "../catalogue/files.ts";
import type { Connection, DiscoveredOffer, OfferLimits, ProviderDoc } from "../catalogue/schema.ts";
import { formatLimitTerm, termsLimits } from "./limits.ts";
import type { ModelsDevRegistry } from "./models-dev.ts";
import { resolveOvhcloudCompliance } from "./ovhcloud-policies.ts";
import type { ModelProvider } from "./provider.ts";
import { type FetchSource, fetchJson } from "./source.ts";

export const OVHCLOUD_API_BASE_URL = "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1";
export const OVHCLOUD_CATALOG_API_URL = "https://catalog.endpoints.ai.ovh.net/rest/v1/models_v2";
export const OVHCLOUD_CATALOG_URL =
  "https://www.ovhcloud.com/en/public-cloud/ai-endpoints/catalog/";
export const OVHCLOUD_OVERVIEW_URL =
  "https://docs.ovhcloud.com/en/guides/public-cloud/ai-machine-learning/ai-endpoints-getting-started";
export const OVHCLOUD_CAPABILITIES_URL =
  "https://docs.ovhcloud.com/en/guides/public-cloud/ai-machine-learning/ai-endpoints-capabilities";

const RATE_LIMIT_UNITS: Readonly<Record<string, readonly [string, string]>> = {
  "req/s": ["req", "sec"],
  "req/m": ["req", "min"],
  "req/h": ["req", "hour"],
  "req/d": ["req", "day"],
};

const pricingItemSchema = z.object({
  price: z.number().nonnegative(),
  price_usd: z.number().nonnegative().optional(),
  price_unit: z.string().trim().min(1),
});

const rateLimitItemSchema = z.object({
  rate_limit_unit: z.string().trim().min(1),
  rate_limit_value: z.number().positive(),
});

const ovhcloudModelSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  available: z.boolean(),
  category: z.string().trim().min(1),
  metadata: z.object({
    api_model_name: z.string().trim().min(1).optional(),
    model_base_url: z.string().url(),
    usage_information: z.object({
      pricing: z.array(pricingItemSchema),
      rate_limit: z
        .object({
          rate_limit_api: z.array(rateLimitItemSchema).optional(),
        })
        .optional(),
      status: z.string().trim().optional(),
    }),
  }),
});

export type OvhcloudCatalogModel = z.infer<typeof ovhcloudModelSchema>;

export interface OvhcloudProviderOptions {
  readonly fetch?: FetchSource;
}

export class OvhcloudProvider implements ModelProvider {
  readonly id = "ovhcloud";
  readonly name = "OVHcloud AI Endpoints";
  readonly doc: ProviderDoc = {
    models: OVHCLOUD_CATALOG_URL,
    overview: OVHCLOUD_OVERVIEW_URL,
    pricing: OVHCLOUD_CATALOG_URL,
    rate_limit: OVHCLOUD_CAPABILITIES_URL,
  };

  readonly #fetch: FetchSource;

  constructor(options: OvhcloudProviderOptions = {}) {
    this.#fetch = options.fetch ?? fetch;
  }

  async discover(modelsDev: ModelsDevRegistry): Promise<readonly DiscoveredOffer[]> {
    const payload = await fetchJson(this.#fetch, OVHCLOUD_CATALOG_API_URL, "OVHcloud catalog", {
      headers: { Accept: "application/json" },
    });

    const models = parseOvhcloudCatalog(payload);

    const ovhMeta = modelsDev.get(this.id);
    const env =
      ovhMeta?.env && ovhMeta.env.length > 0 ? [...ovhMeta.env] : ["OVH_AI_ENDPOINTS_ACCESS_TOKEN"];

    return models
      .map((model) => {
        const modelId = ovhcloudModelId(model);
        return {
          model_id: modelId,
          name: model.name,
          connection: ovhcloudConnection(model, env),
          limits: ovhcloudOfferLimits(model),
          compliance: resolveOvhcloudCompliance(modelId),
        };
      })
      .sort((left, right) => compareStrings(left.model_id, right.model_id));
  }
}

export function ovhcloudModelId(model: OvhcloudCatalogModel): string {
  return model.metadata.api_model_name ?? model.name;
}

export function ovhcloudConnection(
  model: OvhcloudCatalogModel,
  env: readonly string[],
): Connection {
  const baseUrl = model.metadata.model_base_url;
  if (baseUrl === OVHCLOUD_API_BASE_URL) {
    return {
      base_url: OVHCLOUD_API_BASE_URL,
      protocol: "openai",
      auth: { env: [...env] },
    };
  }
  if (model.category === "Text To Speech") {
    return {
      base_url: baseUrl,
      protocol: "ovhcloud",
      endpoint: "/tts/text_to_audio",
      auth: { env: [...env] },
    };
  }
  return {
    base_url: baseUrl,
    protocol: "ovhcloud",
    auth: { env: [...env] },
  };
}

export function ovhcloudOfferLimits(model: OvhcloudCatalogModel): OfferLimits {
  const apiLimits = model.metadata.usage_information.rate_limit?.rate_limit_api ?? [];
  const terms: string[] = [];
  for (const limit of apiLimits) {
    const mapped = RATE_LIMIT_UNITS[limit.rate_limit_unit.toLowerCase()];
    if (!mapped) {
      throw new Error(
        `OVHcloud catalog model ${ovhcloudModelId(model)} has unrecognized rate_limit_unit: ${limit.rate_limit_unit}`,
      );
    }
    terms.push(formatLimitTerm(limit.rate_limit_value, mapped[0], mapped[1]));
  }
  if (terms.length === 0) {
    throw new Error(
      `OVHcloud catalog model ${ovhcloudModelId(model)} has no published API rate limits`,
    );
  }
  return termsLimits(...terms);
}

export function parseOvhcloudCatalog(payload: unknown): OvhcloudCatalogModel[] {
  if (!Array.isArray(payload) || payload.length === 0) {
    throw new Error("OVHcloud catalog response is malformed: expected a non-empty JSON array");
  }

  const seen = new Set<string>();
  const freeModels: OvhcloudCatalogModel[] = [];

  for (const [index, candidate] of payload.entries()) {
    const parsed = ovhcloudModelSchema.safeParse(candidate);
    if (!parsed.success) {
      throw new Error(`OVHcloud catalog response contains a malformed model at index ${index}`);
    }
    const model = parsed.data;
    const modelId = ovhcloudModelId(model);
    if (seen.has(modelId)) {
      throw new Error(`OVHcloud catalog response contains duplicate model ID: ${modelId}`);
    }
    seen.add(modelId);

    const pricing = model.metadata.usage_information.pricing;
    if (
      model.available &&
      pricing.length > 0 &&
      pricing.every((entry) => entry.price === 0 && (entry.price_usd ?? 0) === 0)
    ) {
      freeModels.push(model);
    }
  }

  return freeModels.sort((left, right) =>
    compareStrings(ovhcloudModelId(left), ovhcloudModelId(right)),
  );
}
