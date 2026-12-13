import { expect, test } from "bun:test";
import {
  OVHCLOUD_API_BASE_URL,
  OVHCLOUD_CATALOG_API_URL,
  OvhcloudProvider,
  parseOvhcloudCatalog,
} from "../src/providers/ovhcloud.ts";

function catalogEntry(overrides: {
  id: string;
  name: string;
  available?: boolean;
  category?: string;
  model_base_url?: string;
  pricing?: { price: number; price_usd?: number; price_unit: string }[];
  rate_limit_api?: { rate_limit_unit: string; rate_limit_value: number }[];
}) {
  return {
    id: overrides.id,
    name: overrides.name,
    available: overrides.available ?? true,
    category: overrides.category ?? "LLM Guard",
    metadata: {
      model_base_url: overrides.model_base_url ?? OVHCLOUD_API_BASE_URL,
      usage_information: {
        pricing: overrides.pricing ?? [
          { price: 0, price_usd: 0, price_unit: "million_input_tokens" },
          { price: 0, price_usd: 0, price_unit: "million_output_tokens" },
        ],
        rate_limit: {
          rate_limit_api: overrides.rate_limit_api ?? [
            { rate_limit_unit: "req/m", rate_limit_value: 400 },
          ],
        },
        status: "live",
      },
    },
  };
}

const SAMPLE_CATALOG = [
  catalogEntry({
    id: "qwen-guard-gen-8b",
    name: "Qwen3Guard-Gen-8B",
  }),
  catalogEntry({
    id: "nvr-tts-en-us",
    name: "nvr-tts-en-us",
    category: "Text To Speech",
    model_base_url: "https://nvr-tts-en-us.endpoints.kepler.ai.cloud.ovh.net/api/v1",
    pricing: [{ price: 0, price_usd: 0, price_unit: "million_input_chars" }],
  }),
  catalogEntry({
    id: "stable-diffusion-xl",
    name: "stable-diffusion-xl-base-v10",
    available: false,
    category: "Image Generation",
    pricing: [{ price: 0, price_usd: 0, price_unit: "per_image" }],
  }),
  catalogEntry({
    id: "gpt-oss-120b",
    name: "gpt-oss-120b",
    category: "Reasoning LLM",
    pricing: [
      { price: 0.08, price_usd: 0.09, price_unit: "million_input_tokens" },
      { price: 0.4, price_usd: 0.47, price_unit: "million_output_tokens" },
    ],
  }),
];

test("discovers available zero-priced OVHcloud models sorted by model_id", async () => {
  const provider = new OvhcloudProvider({
    fetch: async (url, init) => {
      expect(url).toBe(OVHCLOUD_CATALOG_API_URL);
      expect(new Headers(init?.headers).get("accept")).toBe("application/json");
      return Response.json(SAMPLE_CATALOG);
    },
  });

  const modelsDev = new Map([["ovhcloud", { id: "ovhcloud", env: ["OVHCLOUD_API_KEY"] }]]);
  const offers = await provider.discover(modelsDev);

  expect(offers.map((offer) => offer.model_id)).toEqual(["Qwen3Guard-Gen-8B", "nvr-tts-en-us"]);

  const guard = offers[0];
  expect(guard?.connection).toEqual({
    base_url: OVHCLOUD_API_BASE_URL,
    protocol: "openai",
    auth: { env: ["OVHCLOUD_API_KEY"] },
  });
  expect(guard?.limits).toEqual({ terms: ["400 req / min"] });
  expect(guard?.compliance?.zdr).toBe(true);

  const tts = offers[1];
  expect(tts?.connection).toEqual({
    base_url: "https://nvr-tts-en-us.endpoints.kepler.ai.cloud.ovh.net/api/v1",
    protocol: "ovhcloud",
    endpoint: "/tts/text_to_audio",
    auth: { env: ["OVHCLOUD_API_KEY"] },
  });
});

test("falls back to OVH_AI_ENDPOINTS_ACCESS_TOKEN when models.dev has no entry", async () => {
  const provider = new OvhcloudProvider({
    fetch: async () => Response.json([SAMPLE_CATALOG[0]]),
  });
  const offers = await provider.discover(new Map());
  expect(offers[0]?.connection.auth).toEqual({ env: ["OVH_AI_ENDPOINTS_ACCESS_TOKEN"] });
});

test("returns empty when all catalog models are paid or unavailable", () => {
  expect(parseOvhcloudCatalog([SAMPLE_CATALOG[2], SAMPLE_CATALOG[3]])).toEqual([]);
});

test("fails loudly on malformed payloads, duplicate IDs, missing limits, and HTTP errors", async () => {
  expect(() => parseOvhcloudCatalog({ data: [] })).toThrow("malformed");
  expect(() => parseOvhcloudCatalog([])).toThrow("malformed");
  expect(() => parseOvhcloudCatalog([{ id: "broken" }])).toThrow("malformed");
  expect(() => parseOvhcloudCatalog([SAMPLE_CATALOG[0], SAMPLE_CATALOG[0]])).toThrow(
    "duplicate model ID",
  );

  const noLimitCatalog = [
    catalogEntry({
      id: "no-limits",
      name: "no-limits",
      rate_limit_api: [],
    }),
  ];
  const noLimitProvider = new OvhcloudProvider({
    fetch: async () => Response.json(noLimitCatalog),
  });
  await expect(noLimitProvider.discover(new Map())).rejects.toThrow("no published API rate limits");

  const failingProvider = new OvhcloudProvider({
    fetch: async () => new Response("Unavailable", { status: 503 }),
  });
  await expect(failingProvider.discover(new Map())).rejects.toThrow("HTTP status 503");
});
