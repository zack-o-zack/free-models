import { describe, expect, test } from "bun:test";
import { desluggifyModelId } from "../src/catalogue/canonical.ts";
import { providerDocSchema } from "../src/catalogue/schema.ts";
import {
  BAZAARLINK_API_BASE_URL,
  BAZAARLINK_FREE_URL,
  BAZAARLINK_MODELS_URL,
  BazaarLinkProvider,
  isFreeBazaarLinkModel,
  parseBazaarLinkLimits,
  parseBazaarLinkModels,
} from "../src/providers/bazaarlink.ts";
import { resolveBazaarLinkCompliance } from "../src/providers/bazaarlink-policies.ts";
import {
  CLOUDFLARE_WORKERS_AI_BASE_URL,
  CLOUDFLARE_WORKERS_AI_PRICING_URL,
  CloudflareProvider,
  cloudflareOfferLimits,
} from "../src/providers/cloudflare.ts";
import { resolveCloudflareCompliance } from "../src/providers/cloudflare-policies.ts";
import {
  COHERE_API_BASE_URL,
  COHERE_MODELS_URL,
  CohereProvider,
  cohereConnection,
  cohereModelsUrl,
  parseCohereModelsPage,
} from "../src/providers/cohere.ts";
import { resolveCohereCompliance } from "../src/providers/cohere-policies.ts";
import {
  GEMINI_API_BASE_URL,
  GEMINI_PRICING_URL,
  GeminiProvider,
} from "../src/providers/gemini.ts";
import { resolveGeminiCompliance } from "../src/providers/gemini-policies.ts";
import { GROQ_API_BASE_URL, GroqProvider, groqOfferLimits } from "../src/providers/groq.ts";
import { resolveGroqCompliance } from "../src/providers/groq-policies.ts";
import {
  isFreeKiloModel,
  KILO_API_BASE_URL,
  KILO_MODELS_URL,
  KiloProvider,
  parseKiloModels,
} from "../src/providers/kilo.ts";
import { KILO_COMPLIANCE } from "../src/providers/kilo-policies.ts";
import {
  cohereOfferLimits,
  geminiUnconfirmedLimits,
  kiloPublishedLimits,
  llm7PublishedLimits,
  mistralUnconfirmedLimits,
  openCodePublishedLimits,
  routewayPublishedLimits,
  tokenRouterUnconfirmedLimits,
} from "../src/providers/limits.ts";
import {
  isFreeLLM7Model,
  LLM7_API_BASE_URL,
  LLM7_MODELS_URL,
  LLM7Provider,
  parseLLM7Models,
} from "../src/providers/llm7.ts";
import { resolveLlm7Compliance } from "../src/providers/llm7-policies.ts";
import {
  MISTRAL_API_BASE_URL,
  MISTRAL_MODELS_URL,
  MistralProvider,
} from "../src/providers/mistral.ts";
import { resolveMistralCompliance } from "../src/providers/mistral-policies.ts";
import {
  NVIDIA_API_BASE_URL,
  NVIDIA_LIMITS_URL,
  NvidiaProvider,
  nvidiaModelsUrl,
  parseNvidiaLimits,
} from "../src/providers/nvidia.ts";
import { resolveNvidiaCompliance } from "../src/providers/nvidia-policies.ts";
import { providerRegistry } from "../src/providers/registry.ts";
import {
  isFreeRequestyModel,
  parseRequestyLimits,
  parseRequestyModels,
  REQUESTY_API_BASE_URL,
  REQUESTY_FREE_MODELS_URL,
  REQUESTY_MODELS_URL,
  RequestyProvider,
} from "../src/providers/requesty.ts";
import { resolveRequestyCompliance } from "../src/providers/requesty-policies.ts";
import {
  isFreeRoutewayModel,
  parseRoutewayModels,
  ROUTEWAY_API_BASE_URL,
  ROUTEWAY_MODELS_URL,
  RoutewayProvider,
} from "../src/providers/routeway.ts";
import { ROUTEWAY_COMPLIANCE } from "../src/providers/routeway-policies.ts";
import {
  parseTokenRouterModels,
  parseTokenRouterPricing,
  TOKENROUTER_API_BASE_URL,
  TOKENROUTER_MODELS_URL,
  TOKENROUTER_PRICING_URL,
  TokenRouterProvider,
} from "../src/providers/tokenrouter.ts";

describe("compact provider limit terms", () => {
  test("returns model-specific Gemini terms and a fallback", () => {
    expect(geminiUnconfirmedLimits("gemini-3.5-flash-lite")).toEqual({
      terms: ["15 req / min", "250k tok / min", "500 req / day"],
    });
    expect(geminiUnconfirmedLimits("gemini-3.5-flash")).toEqual({
      terms: ["5 req / min", "250k tok / min", "20 req / day"],
    });
    expect(geminiUnconfirmedLimits("gemini-specialized")).toEqual({
      terms: ["15 req / min", "250k tok / min", "500 req / day"],
    });
  });

  test("returns hardcoded Mistral, TokenRouter, OpenCode, Kilo, Routeway, and LLM7 terms", () => {
    expect(mistralUnconfirmedLimits()).toEqual({
      terms: ["50 req / min", "50k tok / min"],
    });
    expect(tokenRouterUnconfirmedLimits()).toEqual({ terms: ["8 req / min"] });
    expect(openCodePublishedLimits()).toEqual({
      terms: ["200 req / day"],
    });
    expect(kiloPublishedLimits()).toEqual({
      terms: ["200 req / hour"],
    });
    expect(routewayPublishedLimits()).toEqual({
      terms: ["20 req / min", "200 req / day"],
    });
    expect(llm7PublishedLimits()).toEqual({
      terms: ["1 req / sec", "60 req / min", "250 req / hour", "100k tok / day"],
    });
  });

  test("returns per-endpoint Cohere trial terms with a monthly cap", () => {
    expect(cohereOfferLimits(["chat"])).toEqual({
      terms: ["20 req / min", "1k req / month"],
    });
    expect(cohereOfferLimits(["rerank"])).toEqual({
      terms: ["10 req / min", "1k req / month"],
    });
    expect(cohereOfferLimits(["embed"])).toEqual({
      terms: ["2k inputs / min", "1k req / month"],
    });
    expect(cohereOfferLimits(["embed_image"])).toEqual({
      terms: ["5 inputs / min", "1k req / month"],
    });
    expect(cohereOfferLimits(["transcriptions"])).toEqual({
      terms: ["5 req / min", "1k req / month"],
    });
    expect(cohereOfferLimits(["generate"])).toEqual({
      terms: ["500 req / min", "1k req / month"],
    });
    expect(cohereOfferLimits(["chat", "generate"])).toEqual(cohereOfferLimits(["chat"]));
  });
});

describe("provider documentation metadata", () => {
  test("validates documentation schema on valid and invalid URLs", () => {
    expect(providerDocSchema.safeParse({}).success).toBe(true);
    expect(
      providerDocSchema.safeParse({
        overview: "https://example.com/docs",
        rate_limit: "https://example.com/limits",
      }).success,
    ).toBe(true);
    expect(
      providerDocSchema.safeParse({
        overview: "not-a-url",
      }).success,
    ).toBe(false);
  });

  test("every registered provider exposes structured documentation URLs", () => {
    expect(providerRegistry.length).toBeGreaterThan(0);
    for (const provider of providerRegistry) {
      expect(provider.doc).toBeDefined();
      const parseResult = providerDocSchema.safeParse(provider.doc);
      expect(parseResult.success).toBe(true);
      expect(Object.keys(provider.doc ?? {}).length).toBeGreaterThan(0);
    }
  });
});

describe("TokenRouter discovery", () => {
  test("returns no offers when native free models retire or become paid", async () => {
    for (const prices of [
      [tokenRouterPrice("retired/model-free", 0)],
      [tokenRouterPrice("paid/model-free", 1)],
      [tokenRouterPrice("upstream/model:free", 0)],
    ]) {
      const provider = new TokenRouterProvider({
        apiKey: "fixture-key",
        fetch: async (url) =>
          Response.json(
            url === TOKENROUTER_MODELS_URL
              ? { object: "list", data: [{ id: "paid/model-free" }, { id: "upstream/model:free" }] }
              : { success: true, data: prices },
          ),
      });
      await expect(provider.discover(new Map())).resolves.toEqual([]);
    }
    expect(() => parseTokenRouterPricing({ success: false, data: [] })).toThrow("malformed");
  });

  test("keeps every endpoint type on active native free models", async () => {
    const freeModels = [
      ["vendor/openai-free", ["openai"]],
      ["vendor/responses-free", ["openai-response"]],
      ["vendor/anthropic-free", ["anthropic"]],
      ["vendor/anthropic-compatible-free", ["anthropic-compatible"]],
      ["vendor/gemini-free", ["gemini"]],
      ["vendor/audio-free", ["audio-chat"]],
      ["vendor/image-free", ["image-generation"]],
      ["vendor/video-free", ["video-generation", "video-fetch"]],
    ] as const;
    const activeModels = [
      ...freeModels.map(([modelId]) => modelId),
      "nvidia/nemotron:free",
      "stealth/ox-alpha",
      "paid/model",
    ];
    const modelsDev = new Map([
      [
        "tokenrouter",
        {
          id: "tokenrouter",
          env: ["TOKENROUTER_API_KEY"],
        },
      ],
    ]);
    const provider = new TokenRouterProvider({
      apiKey: "tokenrouter-secret",
      fetch: async (url, init) => {
        expect(new Headers(init?.headers).get("accept")).toBe("application/json");
        if (url === TOKENROUTER_MODELS_URL) {
          expect(new Headers(init?.headers).get("authorization")).toBe("Bearer tokenrouter-secret");
          return Response.json({
            object: "list",
            data: activeModels.map((id) => ({ id, object: "model" })),
          });
        }
        if (url === TOKENROUTER_PRICING_URL) {
          expect(new Headers(init?.headers).get("authorization")).toBeNull();
          return Response.json({
            success: true,
            data: [
              ...freeModels.map(([modelId, endpointTypes]) =>
                tokenRouterPrice(modelId, 0, ["default"], [...endpointTypes].reverse()),
              ),
              tokenRouterPrice("nvidia/nemotron:free", 0),
              tokenRouterPrice("stealth/ox-alpha", 0),
              tokenRouterPrice("retired/model-free", 0),
              tokenRouterPrice("paid/model", 1),
              tokenRouterPrice("vip/model-free", 0, ["vip"]),
              tokenRouterPrice("missing-endpoint/model-free", 0, ["default"], []),
            ],
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
    });

    expect(await provider.discover(modelsDev)).toEqual(
      freeModels.map(([modelId, endpointTypes]) => {
        const sortedEndpoints = [...endpointTypes].sort();
        return {
          model_id: modelId,
          name: desluggifyModelId(modelId),
          connection: {
            auth: { env: ["TOKENROUTER_API_KEY"] },
            base_url: TOKENROUTER_API_BASE_URL,
            protocol: sortedEndpoints.includes("openai")
              ? "openai"
              : (sortedEndpoints[0] ?? "openai"),
            supported_endpoint_types: sortedEndpoints,
          },
          limits: tokenRouterUnconfirmedLimits(),
        };
      }),
    );
  });

  test("requires a key so retired public pricing rows cannot stand in for availability", async () => {
    const provider = new TokenRouterProvider({ apiKey: "" });
    expect(provider.discover(new Map())).rejects.toThrow("TOKENROUTER_API_KEY");
  });

  test("rejects duplicate, malformed, and unsupported pricing records", () => {
    expect(() =>
      parseTokenRouterModels({ object: "list", data: [{ id: "duplicate" }, { id: "duplicate" }] }),
    ).toThrow("duplicate model ID");
    expect(() => parseTokenRouterModels({ object: "list", data: [{}] })).toThrow("no valid id");
    expect(() =>
      parseTokenRouterPricing({
        success: true,
        data: [tokenRouterPrice("duplicate", 0), tokenRouterPrice("duplicate", 0)],
      }),
    ).toThrow("duplicate model ID");
    expect(() =>
      parseTokenRouterPricing({
        success: true,
        data: [{ ...tokenRouterPrice("bad-price", 0), model_ratio: -1 }],
      }),
    ).toThrow("invalid model_ratio");
  });
});

describe("Requesty discovery", () => {
  test("keeps only zero-priced models and skips routing policies", async () => {
    const modelsDev = new Map([
      [
        "requesty",
        {
          id: "requesty",
          env: ["REQUESTY_API_KEY"],
        },
      ],
    ]);
    const expectedLimits = {
      terms: [
        "20 req / min (new orgs)",
        "200 req / day (new orgs)",
        "60 req / min (paying orgs)",
        "1k req / day (paying orgs)",
      ],
    };
    const provider = new RequestyProvider({
      fetch: async (url, init) => {
        if (url === REQUESTY_MODELS_URL) {
          expect(new Headers(init?.headers).get("accept")).toBe("application/json");
          return Response.json({
            object: "list",
            data: [
              requestyModel("nvidia/nemotron-3-super-120b-a12b", 0, 0),
              requestyModel("policy/fallback", 0, 0),
              requestyModel("openai/gpt-4o", 0.005, 0.015),
              requestyModel("tiered/free", 0, 0, [
                { prompt_tokens_threshold: 0, input_price: 0, output_price: 0 },
                { prompt_tokens_threshold: 200000, input_price: 0, output_price: 0 },
              ]),
              requestyModel("tiered/paid", 0, 0, [
                { prompt_tokens_threshold: 0, input_price: 0, output_price: 0 },
                { prompt_tokens_threshold: 200000, input_price: 0.006, output_price: 0.02 },
              ]),
            ],
          });
        }
        expect(url).toBe(REQUESTY_FREE_MODELS_URL);
        expect(new Headers(init?.headers).get("accept")).toBe("text/html,application/xhtml+xml");
        return new Response(requestyLimitsFixture());
      },
    });

    expect(await provider.discover(modelsDev)).toEqual(
      ["nvidia/nemotron-3-super-120b-a12b", "tiered/free"].map((modelId) => ({
        model_id: modelId,
        name: desluggifyModelId(modelId),
        connection: {
          auth: { env: ["REQUESTY_API_KEY"] },
          base_url: REQUESTY_API_BASE_URL,
          protocol: "openai",
        },
        limits: expectedLimits,
        compliance: resolveRequestyCompliance(modelId),
      })),
    );
  });

  test("parses per-organization request limits from the documentation table", async () => {
    await expect(parseRequestyLimits(requestyLimitsFixture())).resolves.toEqual({
      terms: [
        "20 req / min (new orgs)",
        "200 req / day (new orgs)",
        "60 req / min (paying orgs)",
        "1k req / day (paying orgs)",
      ],
    });
  });

  test("rejects ambiguous, incomplete, and malformed limits tables", async () => {
    await expect(parseRequestyLimits("<main></main>")).rejects.toThrow("no unique request limits");
    await expect(
      parseRequestyLimits(requestyLimitsFixture() + requestyLimitsFixture()),
    ).rejects.toThrow("no unique request limits");
    await expect(
      parseRequestyLimits(requestyLimitsTable([["New organizations", "200", "20"]])),
    ).rejects.toThrow("no Paying organizations row");
    await expect(
      parseRequestyLimits(requestyLimitsTable([["Paying organizations", "1,000", "60"]])),
    ).rejects.toThrow("no New organizations row");
    await expect(
      parseRequestyLimits(
        requestyLimitsTable([
          ["New organizations", "200", "20"],
          ["New organizations", "200", "20"],
          ["Paying organizations", "1,000", "60"],
        ]),
      ),
    ).rejects.toThrow("duplicate organization");
    await expect(
      parseRequestyLimits(
        requestyLimitsTable([
          ["New organizations", "200"],
          ["Paying organizations", "1,000", "60"],
        ]),
      ),
    ).rejects.toThrow("malformed row");
    await expect(
      parseRequestyLimits(
        requestyLimitsTable([
          ["New organizations", "unlimited", "20"],
          ["Paying organizations", "1,000", "60"],
        ]),
      ),
    ).rejects.toThrow("invalid numeric amount");
  });

  test("rejects duplicate, malformed, and free-less catalogues", () => {
    expect(() =>
      parseRequestyModels({
        object: "list",
        data: [requestyModel("duplicate", 0, 0), requestyModel("duplicate", 0, 0)],
      }),
    ).toThrow("duplicate model ID");
    expect(() => parseRequestyModels({ object: "list", data: [{}] })).toThrow("no valid id");
    expect(() => parseRequestyModels({ object: "list", data: [] })).toThrow("no free models");
    expect(() =>
      parseRequestyModels({
        object: "list",
        data: [requestyModel("openai/gpt-4o", 0.005, 0.015)],
      }),
    ).toThrow("no free models");
    expect(() => parseRequestyModels({ object: "list" })).toThrow("data array");
    expect(isFreeRequestyModel({ id: "no-prices" })).toBe(false);
    expect(isFreeRequestyModel({ id: "bad-tier", pricing: ["not-an-object"] })).toBe(false);
  });
});

describe("Routeway discovery", () => {
  test("keeps only zero-priced :free models and prefers the full display name", async () => {
    const modelsDev = new Map([
      [
        "routeway",
        {
          id: "routeway",
          env: ["ROUTEWAY_API_KEY"],
        },
      ],
    ]);
    const expectedLimits = {
      terms: ["20 req / min", "200 req / day"],
    };
    const provider = new RoutewayProvider({
      fetch: async (url, init) => {
        expect(url).toBe(ROUTEWAY_MODELS_URL);
        expect(new Headers(init?.headers).get("accept")).toBe("application/json");
        return Response.json({
          object: "list",
          data: [
            routewayModel(
              "deepseek-v4-flash:free",
              "DeepSeek: DeepSeek V4 Flash (Free)",
              "DeepSeek V4 Flash (Free)",
              0,
              0,
            ),
            routewayModel("kimi-k2.6:free", "", "Kimi K2.6 (Free)", 0, 0),
            routewayModel("unnamed:free", "", "", 0, 0),
            routewayModel(
              "deepseek-v4-flash",
              "DeepSeek: DeepSeek V4 Flash",
              "DeepSeek V4 Flash",
              0.23,
              0.64,
            ),
            routewayModel("paid/suffixed:free", "Paid Suffixed", "Paid Suffixed", 0.001, 0),
          ],
        });
      },
    });

    expect(await provider.discover(modelsDev)).toEqual([
      {
        model_id: "deepseek-v4-flash:free",
        name: "DeepSeek: DeepSeek V4 Flash (Free)",
        connection: {
          auth: { env: ["ROUTEWAY_API_KEY"] },
          base_url: ROUTEWAY_API_BASE_URL,
          protocol: "openai",
        },
        limits: expectedLimits,
        compliance: ROUTEWAY_COMPLIANCE,
      },
      {
        model_id: "kimi-k2.6:free",
        name: "Kimi K2.6 (Free)",
        connection: {
          auth: { env: ["ROUTEWAY_API_KEY"] },
          base_url: ROUTEWAY_API_BASE_URL,
          protocol: "openai",
        },
        limits: expectedLimits,
        compliance: ROUTEWAY_COMPLIANCE,
      },
      {
        model_id: "unnamed:free",
        name: "Unnamed",
        connection: {
          auth: { env: ["ROUTEWAY_API_KEY"] },
          base_url: ROUTEWAY_API_BASE_URL,
          protocol: "openai",
        },
        limits: expectedLimits,
        compliance: ROUTEWAY_COMPLIANCE,
      },
    ]);
  });

  test("falls back to ROUTEWAY_API_KEY when models.dev exposes no Routeway env", async () => {
    const provider = new RoutewayProvider({
      fetch: async () =>
        Response.json({
          object: "list",
          data: [
            routewayModel("vendor/model:free", "Vendor Model (Free)", "Vendor Model (Free)", 0, 0),
          ],
        }),
    });

    expect(await provider.discover(new Map())).toEqual([
      {
        model_id: "vendor/model:free",
        name: "Vendor Model (Free)",
        connection: {
          auth: { env: ["ROUTEWAY_API_KEY"] },
          base_url: ROUTEWAY_API_BASE_URL,
          protocol: "openai",
        },
        limits: routewayPublishedLimits(),
        compliance: ROUTEWAY_COMPLIANCE,
      },
    ]);
  });

  test("rejects duplicate, malformed, and free-less catalogues", () => {
    expect(() =>
      parseRoutewayModels({
        object: "list",
        data: [
          routewayModel("duplicate:free", "Duplicate", "Duplicate", 0, 0),
          routewayModel("duplicate:free", "Duplicate", "Duplicate", 0, 0),
        ],
      }),
    ).toThrow("duplicate model ID");
    expect(() => parseRoutewayModels({ object: "list", data: [{}] })).toThrow("no valid id");
    expect(() => parseRoutewayModels({ object: "list", data: [] })).toThrow("no free models");
    expect(() =>
      parseRoutewayModels({
        object: "list",
        data: [
          routewayModel("deepseek-v4-flash", "DeepSeek V4 Flash", "DeepSeek V4 Flash", 0.23, 0.64),
        ],
      }),
    ).toThrow("no free models");
    expect(() => parseRoutewayModels({ object: "list" })).toThrow("data array");
    expect(isFreeRoutewayModel({ id: "deepseek-v4-flash" })).toBe(false);
    expect(
      isFreeRoutewayModel({
        id: "paid/suffixed:free",
        pricing: {
          input: { unit: "1M tokens", price_per_million_t: 0.001 },
          output: { unit: "1M tokens", price_per_million_t: 0 },
        },
      }),
    ).toBe(false);
    expect(isFreeRoutewayModel({ id: "missing/pricing:free" })).toBe(false);
    expect(
      isFreeRoutewayModel({
        id: "zero/input:free",
        pricing: {
          input: { unit: "1M tokens", price_per_million_t: 0 },
          output: { unit: "1M tokens", price_per_million_t: "0" },
        },
      }),
    ).toBe(false);
  });
});

describe("BazaarLink discovery", () => {
  test("reads weighted daily budgets and shared limits from the current free tier", async () => {
    const html = bazaarLinkLimitsPage([
      ["Accounts without credit", "10 RPM · 60 weighted units/day"],
      ["Accounts with credit", "20 RPM · 120 weighted units/day"],
      ["Site-wide free RPM cap", "15 RPM"],
      ["Concurrent free requests per account", "2"],
    ]);
    await expect(parseBazaarLinkLimits(html)).resolves.toEqual({
      terms: [
        "10 req / min (no credit)",
        "60 weighted units / day (no credit)",
        "20 req / min (with credit)",
        "120 weighted units / day (with credit)",
        "15 req / min (site-wide)",
        "2 concurrent req / account",
      ],
    });
    await expect(parseBazaarLinkLimits(html.replace("15 RPM", "unlimited"))).rejects.toThrow();
    await expect(
      parseBazaarLinkLimits(html.replace("weighted units/day", "requests/day")),
    ).rejects.toThrow();
    await expect(
      parseBazaarLinkLimits(html.replace("Site-wide free RPM cap", "Unknown cap")),
    ).rejects.toThrow();
  });

  test("keeps only zero-priced :free aliases and skips routing endpoints", async () => {
    const modelsDev = new Map([
      [
        "bazaarlink",
        {
          id: "bazaarlink",
          env: ["BAZAARLINK_API_KEY"],
        },
      ],
    ]);
    const expectedLimits = {
      terms: ["10 req / min", "50 req / day (no credit)", "100 req / day (with credit)"],
    };
    const provider = new BazaarLinkProvider({
      fetch: async (url, init) => {
        if (url === BAZAARLINK_MODELS_URL) {
          expect(new Headers(init?.headers).get("accept")).toBe("application/json");
          return Response.json({
            object: "list",
            data: [
              bazaarLinkModel("qwen/qwen3.7-flash:free", "Qwen3.7 Flash (free)", "0", "0"),
              bazaarLinkModel("qwen/qwen3.7-flash", "Qwen3.7 Flash", "3e-8", "1.3e-7"),
              bazaarLinkModel("auto:free", "Auto Router (free)", "0", "0"),
              bazaarLinkModel("auto", "Auto Router", "-1", "-1"),
              bazaarLinkModel("paid/suffixed:free", "Paid Suffixed", "0.001", "0.002"),
            ],
          });
        }
        expect(url).toBe(BAZAARLINK_FREE_URL);
        expect(new Headers(init?.headers).get("accept")).toBe("text/html,application/xhtml+xml");
        return new Response(bazaarLinkLimitsFixture());
      },
    });

    expect(await provider.discover(modelsDev)).toEqual([
      {
        model_id: "qwen/qwen3.7-flash:free",
        name: "Qwen3.7 Flash (free)",
        connection: {
          auth: { env: ["BAZAARLINK_API_KEY"] },
          base_url: BAZAARLINK_API_BASE_URL,
          protocol: "openai",
        },
        limits: expectedLimits,
        compliance: resolveBazaarLinkCompliance("qwen/qwen3.7-flash:free"),
      },
    ]);
  });

  test("parses live free tier limits from the free page section", async () => {
    await expect(parseBazaarLinkLimits(bazaarLinkLimitsFixture())).resolves.toEqual({
      terms: ["10 req / min", "50 req / day (no credit)", "100 req / day (with credit)"],
    });
  });

  test("rejects ambiguous, incomplete, and malformed limits sections", async () => {
    await expect(parseBazaarLinkLimits("<main></main>")).rejects.toThrow(
      "no unique free tier limits section",
    );
    await expect(
      parseBazaarLinkLimits(bazaarLinkLimitsFixture() + bazaarLinkLimitsFixture()),
    ).rejects.toThrow("no unique free tier limits section");
    await expect(
      parseBazaarLinkLimits(
        bazaarLinkLimitsPage([
          ["Requests per minute", "10 / min"],
          ["Requests per day", "50 / day"],
          ["Accounts without credit", "× 1"],
        ]),
      ),
    ).rejects.toThrow("no Accounts with credit entry");
    await expect(
      parseBazaarLinkLimits(
        bazaarLinkLimitsPage([
          ["Requests per minute", "10 / min"],
          ["Requests per day", "50 / day"],
          ["Accounts without credit", "× 1"],
          ["Accounts without credit", "× 1"],
          ["Accounts with credit", "× 2"],
        ]),
      ),
    ).rejects.toThrow("duplicate entry");
    await expect(
      parseBazaarLinkLimits(
        bazaarLinkLimitsPage([
          ["Requests per minute", "10 per min"],
          ["Requests per day", "50 / day"],
          ["Accounts without credit", "× 1"],
          ["Accounts with credit", "× 2"],
        ]),
      ),
    ).rejects.toThrow("invalid rate");
    await expect(
      parseBazaarLinkLimits(
        bazaarLinkLimitsPage([
          ["Requests per minute", "10 / hour"],
          ["Requests per day", "50 / day"],
          ["Accounts without credit", "× 1"],
          ["Accounts with credit", "× 2"],
        ]),
      ),
    ).rejects.toThrow("unexpected period");
    await expect(
      parseBazaarLinkLimits(
        bazaarLinkLimitsPage([
          ["Requests per minute", "10 / min"],
          ["Requests per day", "50 / day"],
          ["Accounts without credit", "x1"],
          ["Accounts with credit", "× 2"],
        ]),
      ),
    ).rejects.toThrow("invalid multiplier");
  });

  test("rejects duplicate, malformed, and free-less catalogues", () => {
    expect(() =>
      parseBazaarLinkModels({
        object: "list",
        data: [
          bazaarLinkModel("duplicate:free", "Duplicate", "0", "0"),
          bazaarLinkModel("duplicate:free", "Duplicate", "0", "0"),
        ],
      }),
    ).toThrow("duplicate model ID");
    expect(() => parseBazaarLinkModels({ object: "list", data: [{}] })).toThrow("no valid id");
    expect(() => parseBazaarLinkModels({ object: "list", data: [] })).toThrow("no free models");
    expect(() =>
      parseBazaarLinkModels({
        object: "list",
        data: [bazaarLinkModel("qwen/qwen3.7-flash", "Qwen3.7 Flash", "3e-8", "1.3e-7")],
      }),
    ).toThrow("no free models");
    expect(() => parseBazaarLinkModels({ object: "list" })).toThrow("data array");
    expect(
      isFreeBazaarLinkModel({ id: "qwen/model", pricing: { prompt: "0", completion: "0" } }),
    ).toBe(false);
    expect(
      isFreeBazaarLinkModel({
        id: "paid/suffixed:free",
        pricing: { prompt: "0.001", completion: "0" },
      }),
    ).toBe(false);
    expect(isFreeBazaarLinkModel({ id: "missing/pricing:free" })).toBe(false);
  });
});

describe("Kilo discovery", () => {
  test("keeps only free models with zero pricing and skips routing tiers", async () => {
    const modelsDev = new Map([
      [
        "kilo",
        {
          id: "kilo",
          env: ["KILO_API_KEY"],
        },
      ],
    ]);
    const expectedLimits = {
      terms: ["200 req / hour"],
    };
    const provider = new KiloProvider({
      fetch: async (url, init) => {
        expect(url).toBe(KILO_MODELS_URL);
        expect(new Headers(init?.headers).get("accept")).toBe("application/json");
        return Response.json({
          object: "list",
          data: [
            kiloModel(
              "stepfun/step-3.7-flash:free",
              "StepFun: Step 3.7 Flash (free)",
              true,
              "0",
              "0",
            ),
            kiloModel("poolside/laguna-s-2.1:free", "Poolside: Laguna S 2.1 (free)", true, 0, 0),
            kiloModel("kilo-auto/free", "Auto Free", true, "0", "0"),
            kiloModel("openrouter/free", "OpenRouter Free Models Router", true, "0", "0"),
            kiloModel("anthropic/claude-sonnet-4.5", "Claude Sonnet 4.5", false, "0.003", "0.015"),
            kiloModel("paid/free-flag", "Paid Flag", true, "0.001", "0"),
          ],
        });
      },
    });

    expect(await provider.discover(modelsDev)).toEqual(
      ["stepfun/step-3.7-flash:free", "poolside/laguna-s-2.1:free"].map((modelId) => ({
        model_id: modelId,
        name:
          modelId === "stepfun/step-3.7-flash:free"
            ? "StepFun: Step 3.7 Flash (free)"
            : "Poolside: Laguna S 2.1 (free)",
        connection: {
          auth: { env: ["KILO_API_KEY"] },
          base_url: KILO_API_BASE_URL,
          protocol: "openai",
        },
        limits: expectedLimits,
        compliance: KILO_COMPLIANCE,
      })),
    );
  });

  test("omits auth when models.dev exposes no Kilo env and falls back to the model ID", async () => {
    const provider = new KiloProvider({
      fetch: async () =>
        Response.json({
          object: "list",
          data: [kiloModel("vendor/model:free", "", true, "0", "0")],
        }),
    });

    expect(await provider.discover(new Map())).toEqual([
      {
        model_id: "vendor/model:free",
        name: desluggifyModelId("vendor/model:free"),
        connection: {
          base_url: KILO_API_BASE_URL,
          protocol: "openai",
        },
        limits: kiloPublishedLimits(),
        compliance: KILO_COMPLIANCE,
      },
    ]);
  });

  test("rejects duplicate, malformed, and free-less catalogues", () => {
    expect(() =>
      parseKiloModels({
        object: "list",
        data: [
          kiloModel("duplicate:free", "Duplicate", true, "0", "0"),
          kiloModel("duplicate:free", "Duplicate", true, "0", "0"),
        ],
      }),
    ).toThrow("duplicate model ID");
    expect(() => parseKiloModels({ object: "list", data: [{}] })).toThrow("no valid id");
    expect(() => parseKiloModels({ object: "list", data: [] })).toThrow("no free models");
    expect(() =>
      parseKiloModels({
        object: "list",
        data: [kiloModel("anthropic/paid", "Paid", false, "1", "2")],
      }),
    ).toThrow("no free models");
    expect(() =>
      parseKiloModels({
        object: "list",
        data: [
          kiloModel("kilo-auto/free", "Auto Free", true, "0", "0"),
          kiloModel("openrouter/free", "Router", true, "0", "0"),
        ],
      }),
    ).toThrow("no free models");
    expect(() => parseKiloModels({ object: "list" })).toThrow("data array");
    expect(isFreeKiloModel({ id: "vendor/model:free", isFree: false })).toBe(false);
    expect(
      isFreeKiloModel({
        id: "vendor/model:free",
        isFree: true,
        pricing: { prompt: "0.001", completion: "0" },
      }),
    ).toBe(false);
    expect(
      isFreeKiloModel({
        id: "vendor/model:free",
        isFree: true,
        pricing: { prompt: "0", completion: "0.002" },
      }),
    ).toBe(false);
    expect(isFreeKiloModel({ id: "vendor/model:free", isFree: true })).toBe(true);
  });
});

describe("LLM7 discovery", () => {
  test("keeps only turbo-tier chat models and skips pro, video, and audio types", async () => {
    const modelsDev = new Map([
      [
        "llm7",
        {
          id: "llm7",
          env: ["LLM7_API_KEY"],
        },
      ],
    ]);
    const expectedLimits = {
      terms: ["1 req / sec", "60 req / min", "250 req / hour", "100k tok / day"],
    };
    const provider = new LLM7Provider({
      fetch: async (url, init) => {
        expect(url).toBe(LLM7_MODELS_URL);
        expect(new Headers(init?.headers).get("accept")).toBe("application/json");
        return Response.json({
          object: "list",
          data: [
            llm7Model("DeepSeek-V4-Flash-0731", "chat", "turbo", "DeepSeek V4 Flash"),
            llm7Model("GLM-5.3-Flash", "chat", "turbo"),
            llm7Model("gpt-5.4", "chat", "pro", "GPT 5.4"),
            llm7Model("seedance-2.0-fast", "video", "pro"),
            llm7Model("whisper-large-v3", "audio_to_text", "pro"),
            llm7Model("gpt-image-2", "image", "pro"),
          ],
        });
      },
    });

    expect(await provider.discover(modelsDev)).toEqual([
      {
        model_id: "DeepSeek-V4-Flash-0731",
        name: "DeepSeek V4 Flash",
        connection: {
          auth: { env: ["LLM7_API_KEY"] },
          base_url: LLM7_API_BASE_URL,
          protocol: "openai",
        },
        limits: expectedLimits,
        compliance: resolveLlm7Compliance("DeepSeek-V4-Flash-0731"),
      },
      {
        model_id: "GLM-5.3-Flash",
        name: desluggifyModelId("GLM-5.3-Flash"),
        connection: {
          auth: { env: ["LLM7_API_KEY"] },
          base_url: LLM7_API_BASE_URL,
          protocol: "openai",
        },
        limits: expectedLimits,
        compliance: resolveLlm7Compliance("GLM-5.3-Flash"),
      },
    ]);
  });

  test("falls back to LLM7_API_KEY when models.dev exposes no LLM7 env", async () => {
    const provider = new LLM7Provider({
      fetch: async () =>
        Response.json({
          object: "list",
          data: [llm7Model("vendor/model", "chat", "turbo")],
        }),
    });

    expect(await provider.discover(new Map())).toEqual([
      {
        model_id: "vendor/model",
        name: desluggifyModelId("vendor/model"),
        connection: {
          auth: { env: ["LLM7_API_KEY"] },
          base_url: LLM7_API_BASE_URL,
          protocol: "openai",
        },
        limits: llm7PublishedLimits(),
        compliance: resolveLlm7Compliance("vendor/model"),
      },
    ]);
  });

  test("rejects duplicate, malformed, and free-less catalogues", () => {
    expect(() =>
      parseLLM7Models({
        object: "list",
        data: [llm7Model("duplicate", "chat", "turbo"), llm7Model("duplicate", "chat", "turbo")],
      }),
    ).toThrow("duplicate model ID");
    expect(() => parseLLM7Models({ object: "list", data: [{}] })).toThrow("no valid id");
    expect(() => parseLLM7Models({ object: "list", data: [] })).toThrow("no free models");
    expect(() =>
      parseLLM7Models({
        object: "list",
        data: [llm7Model("gpt-5.4", "chat", "pro")],
      }),
    ).toThrow("no free models");
    expect(() => parseLLM7Models({ object: "list" })).toThrow("data array");
    expect(isFreeLLM7Model({ id: "gpt-5.4", model_type: "chat", tier: "pro" })).toBe(false);
    expect(isFreeLLM7Model({ id: "seedance", model_type: "video", tier: "turbo" })).toBe(false);
    expect(isFreeLLM7Model({ id: "model", model_type: "chat", tier: "turbo" })).toBe(true);
  });
});

describe("Groq discovery", () => {
  test("returns no offers when only Developer-plan limits are published", async () => {
    const modelsDev = new Map([["groq", { id: "groq", env: ["GROQ_API_KEY"] }]]);
    const provider = new GroqProvider({
      fetch: async () =>
        new Response(`
<table>
  <tr><th><button>Free Plan Limits</button><button class="happy">Developer Plan Limits</button></th></tr>
  <tr><th>MODEL ID</th><th>RPM</th><th>RPD</th><th>TPM</th><th>TPD</th><th>ASH</th><th>ASD</th></tr>
</table>
<table>
  <tr><td>paid/model</td><td>30</td><td>1,000</td><td>8,000</td><td>200,000</td><td>-</td><td>-</td></tr>
</table>
`),
    });

    expect(await provider.discover(modelsDev)).toEqual([]);
  });

  test("rejects an unlabeled plan limits table", async () => {
    const modelsDev = new Map([["groq", { id: "groq", env: ["GROQ_API_KEY"] }]]);
    const provider = new GroqProvider({
      fetch: async () =>
        new Response(`
<table>
  <tr><th>MODEL ID</th><th>RPM</th><th>RPD</th><th>TPM</th><th>TPD</th><th>ASH</th><th>ASD</th></tr>
</table>
<table>
  <tr><td>unknown/model</td><td>30</td><td>1,000</td><td>6,000</td><td>500,000</td><td>-</td><td>-</td></tr>
</table>
`),
    });

    expect(provider.discover(modelsDev)).rejects.toThrow("unique active plan");
  });

  test("discovers model IDs from the official free-plan table", async () => {
    const modelsDev = new Map([
      [
        "groq",
        {
          id: "groq",
          env: ["GROQ_API_KEY"],
        },
      ],
    ]);
    const provider = new GroqProvider({
      fetch: async (url, init) => {
        expect(url).toBe("https://console.groq.com/docs/rate-limits");
        expect(new Headers(init?.headers).get("accept")).toBe("text/html,application/xhtml+xml");
        return new Response(`
<table>
  <thead>
    <tr><th><button class="happy">Free Plan Limits</button><button>Developer Plan Limits</button></th></tr>
    <tr><th>MODEL ID</th><th>RPM</th><th>RPD</th><th>TPM</th><th>TPD</th><th>ASH</th><th>ASD</th></tr>
  </thead>
</table>
<table>
  <tbody>
    <tr><td>alpha/model</td><td>30</td><td>1,000</td><td>6,000</td><td>500,000</td><td>-</td><td>-</td></tr>
    <tr><td>beta/model</td><td>10</td><td>100</td><td>2,000</td><td>20,000</td><td>5</td><td>20</td></tr>
  </tbody>
</table>
`);
      },
    });

    expect(await provider.discover(modelsDev)).toEqual([
      {
        model_id: "alpha/model",
        name: "Alpha: Model",
        connection: {
          auth: { env: ["GROQ_API_KEY"] },
          base_url: GROQ_API_BASE_URL,
          protocol: "openai",
        },
        limits: groqOfferLimits({ rpm: "30", rpd: "1,000", tpm: "6,000", tpd: "500,000" }),
        compliance: resolveGroqCompliance("alpha/model"),
      },
      {
        model_id: "beta/model",
        name: "Beta: Model",
        connection: {
          auth: { env: ["GROQ_API_KEY"] },
          base_url: GROQ_API_BASE_URL,
          protocol: "openai",
        },
        limits: groqOfferLimits({
          rpm: "10",
          rpd: "100",
          tpm: "2,000",
          tpd: "20,000",
          ash: "5",
          asd: "20",
        }),
        compliance: resolveGroqCompliance("beta/model"),
      },
    ]);
  });
});

describe("Mistral discovery", () => {
  test("uses a free-mode account catalogue and excludes custom or archived models", async () => {
    const modelsDev = new Map([
      [
        "mistral",
        {
          id: "mistral",
          env: ["MISTRAL_API_KEY"],
        },
      ],
    ]);
    const provider = new MistralProvider({
      apiKey: "free-mode-secret",
      fetch: async (url, init) => {
        expect(url).toBe(MISTRAL_MODELS_URL);
        expect(new Headers(init?.headers).get("authorization")).toBe("Bearer free-mode-secret");
        return Response.json({
          object: "list",
          data: [
            { id: "mistral-small", object: "model", owned_by: "mistralai" },
            { id: "archived-model", archived: true },
            { id: "ft:custom", type: "fine-tuned" },
          ],
        });
      },
    });

    expect(await provider.discover(modelsDev)).toEqual([
      {
        model_id: "mistral-small",
        name: "Mistral small",
        connection: {
          auth: { env: ["MISTRAL_API_KEY"] },
          base_url: MISTRAL_API_BASE_URL,
          protocol: "openai",
        },
        limits: mistralUnconfirmedLimits(),
        compliance: resolveMistralCompliance("mistral-small"),
      },
    ]);
  });

  test("requires a key explicitly scoped to an organization in Free mode", async () => {
    const provider = new MistralProvider({ apiKey: "" });
    expect(provider.discover(new Map())).rejects.toThrow("MISTRAL_FREE_API_KEY");
  });
});

describe("Cohere discovery", () => {
  test("routes native-only endpoints to the Cohere API", () => {
    const env = ["COHERE_API_KEY"];
    expect(cohereConnection(["chat"], env)).toEqual({
      base_url: COHERE_API_BASE_URL,
      protocol: "openai",
      auth: { env },
    });
    expect(cohereConnection(["embed"], env)).toEqual(cohereConnection(["chat"], env));
    expect(cohereConnection(["transcriptions"], env)).toEqual(cohereConnection(["chat"], env));
    expect(cohereConnection(["rerank"], env)).toEqual({
      base_url: "https://api.cohere.com/v1",
      protocol: "cohere",
      auth: { env },
    });
    expect(cohereConnection(["embed_image"], env)).toEqual(cohereConnection(["rerank"], env));
    expect(cohereConnection(["parse"], env)).toEqual({
      base_url: "https://api.cohere.com/v2",
      protocol: "cohere",
      auth: { env },
    });
  });

  test("follows pagination while skipping deprecated and fine-tuned models", async () => {
    const modelsDev = new Map([
      [
        "cohere",
        {
          id: "cohere",
          env: ["COHERE_API_KEY"],
        },
      ],
    ]);
    const provider = new CohereProvider({
      apiKey: "cohere-trial-secret",
      fetch: async (url, init) => {
        expect(new Headers(init?.headers).get("accept")).toBe("application/json");
        expect(new Headers(init?.headers).get("authorization")).toBe("Bearer cohere-trial-secret");
        if (url === cohereModelsUrl()) {
          expect(url).toContain(COHERE_MODELS_URL);
          return Response.json({
            models: [
              { name: "command-a-03-2025", endpoints: ["chat"], finetuned: false },
              { name: "deprecated-model", is_deprecated: true, endpoints: ["chat"] },
              { name: "custom-model", finetuned: true, endpoints: ["chat"] },
            ],
            next_page_token: "page-2",
          });
        }
        if (url === cohereModelsUrl("page-2")) {
          return Response.json({
            models: [
              { name: "embed-v4.0", endpoints: ["embed"] },
              { name: "rerank-v3.0", endpoints: ["rerank"] },
              { name: "parse-v5.0", endpoints: ["parse"] },
              { name: "cohere-transcribe-03-2026", endpoints: ["transcriptions"] },
            ],
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
    });

    const expected = [
      { modelId: "command-a-03-2025", endpoints: ["chat"] },
      { modelId: "embed-v4.0", endpoints: ["embed"] },
      { modelId: "rerank-v3.0", endpoints: ["rerank"] },
      { modelId: "parse-v5.0", endpoints: ["parse"] },
      { modelId: "cohere-transcribe-03-2026", endpoints: ["transcriptions"] },
    ];
    expect(await provider.discover(modelsDev)).toEqual(
      expected.map(({ modelId, endpoints }) => ({
        model_id: modelId,
        name: desluggifyModelId(modelId),
        connection: cohereConnection(endpoints, ["COHERE_API_KEY"]),
        limits: cohereOfferLimits(endpoints),
        compliance: resolveCohereCompliance(modelId),
      })),
    );
  });

  test("requires a trial key because listing models is authenticated", async () => {
    const provider = new CohereProvider({ apiKey: "" });
    expect(provider.discover(new Map())).rejects.toThrow("COHERE_API_KEY");
  });

  test("rejects duplicate, malformed, and empty model records", () => {
    expect(() =>
      parseCohereModelsPage({ models: [{ name: "duplicate" }, { name: "duplicate" }] }),
    ).toThrow("duplicate model ID");
    expect(() => parseCohereModelsPage({ models: [{}] })).toThrow("no valid name");
    expect(() => parseCohereModelsPage({ models: "not-an-array" })).toThrow(
      "expected a JSON-safe models array",
    );
    expect(() =>
      parseCohereModelsPage({ models: [{ name: "bad-endpoints", endpoints: "chat" }] }),
    ).toThrow("invalid endpoints");
  });
});

describe("Gemini API discovery", () => {
  test("uses only model sections whose standard pricing table offers free inference", async () => {
    const modelsDev = new Map([
      [
        "google",
        {
          id: "google",
          env: ["GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY", "GEMINI_API_KEY"],
        },
      ],
    ]);
    const provider = new GeminiProvider({
      fetch: async (url) => {
        expect(url).toBe(GEMINI_PRICING_URL);
        return new Response(geminiPricingFixture());
      },
    });

    expect(await provider.discover(modelsDev)).toEqual([
      {
        model_id: "gemini-free",
        name: "Gemini Free",
        connection: {
          auth: {
            env: ["GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY", "GEMINI_API_KEY"],
          },
          base_url: GEMINI_API_BASE_URL,
          protocol: "google",
        },
        limits: geminiUnconfirmedLimits("gemini-free"),
        compliance: resolveGeminiCompliance("gemini-free"),
      },
      {
        model_id: "gemini-live-a",
        name: "Gemini Live Pair",
        connection: {
          auth: {
            env: ["GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY", "GEMINI_API_KEY"],
          },
          base_url: GEMINI_API_BASE_URL,
          protocol: "google",
        },
        limits: geminiUnconfirmedLimits("gemini-live-a"),
        compliance: resolveGeminiCompliance("gemini-live-a"),
      },
      {
        model_id: "gemini-live-b",
        name: "Gemini Live Pair",
        connection: {
          auth: {
            env: ["GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY", "GEMINI_API_KEY"],
          },
          base_url: GEMINI_API_BASE_URL,
          protocol: "google",
        },
        limits: geminiUnconfirmedLimits("gemini-live-b"),
        compliance: resolveGeminiCompliance("gemini-live-b"),
      },
      {
        model_id: "gemini-decision-1",
        name: "Gemini Decision 1",
        connection: {
          auth: {
            env: ["GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY", "GEMINI_API_KEY"],
          },
          base_url: GEMINI_API_BASE_URL,
          protocol: "google",
        },
        limits: geminiUnconfirmedLimits("gemini-decision-1"),
        compliance: resolveGeminiCompliance("gemini-decision-1"),
      },
      {
        model_id: "gemini-embedding-2",
        name: "Gemini Embedding 2",
        connection: {
          auth: {
            env: ["GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY", "GEMINI_API_KEY"],
          },
          base_url: GEMINI_API_BASE_URL,
          protocol: "google",
        },
        limits: geminiUnconfirmedLimits("gemini-embedding-2"),
        compliance: resolveGeminiCompliance("gemini-embedding-2"),
      },
    ]);
  });

  test("rejects Gemini pricing pages without Markdoc content or free models", async () => {
    const emptyHtml = new GeminiProvider({
      fetch: async () => new Response("<html><body>Maintenance</body></html>"),
    });
    expect(emptyHtml.discover(new Map())).rejects.toThrow("no Markdoc content");

    const paidOnly = new GeminiProvider({
      fetch: async () =>
        new Response(
          geminiMarkdocHtml(
            markdocModelSection({
              title: "Gemini Paid",
              ids: ["gemini-paid"],
              rows: [
                ["Input price", "Not available", "$1"],
                ["Output price", "Not available", "$2"],
              ],
            }),
          ),
        ),
    });
    expect(paidOnly.discover(new Map())).rejects.toThrow(
      "no models with free standard-tier inference",
    );
  });
});

describe("NVIDIA Build discovery", () => {
  test("keeps only catalogue resources explicitly labeled Free Endpoint", async () => {
    const modelsDev = new Map([
      [
        "nvidia",
        {
          id: "nvidia",
          env: ["NVIDIA_API_KEY"],
        },
      ],
    ]);
    const provider = new NvidiaProvider({
      fetch: async (url) => {
        if (url === NVIDIA_LIMITS_URL) {
          return new Response(
            '"rateLimits":{"requestsPerMinute":"Up to 40 rpm","requestsPerDay":"10,000 requests per day"}',
          );
        }
        expect(url).toBe(nvidiaModelsUrl(0));
        return Response.json({
          resultPageTotal: 1,
          resultTotal: 2,
          results: [
            {
              groupValue: "ENDPOINT",
              resources: [
                nvidiaResource("free", ["Download Available", "Free Endpoint"]),
                nvidiaResource("partner", ["Partner Endpoint"]),
              ],
            },
          ],
        });
      },
    });

    expect(await provider.discover(modelsDev)).toEqual([
      {
        model_id: "nvidia/free",
        name: "Free Model",
        connection: {
          auth: { env: ["NVIDIA_API_KEY"] },
          base_url: NVIDIA_API_BASE_URL,
          protocol: "openai",
        },
        limits: parseNvidiaLimits(
          '"rateLimits":{"requestsPerMinute":"Up to 40 rpm","requestsPerDay":"10,000 requests per day"}',
        ),
        compliance: resolveNvidiaCompliance("nvidia/free"),
      },
    ]);
  });
});

describe("Cloudflare Workers AI discovery", () => {
  test("applies the recurring allocation to priced models except paid-only entries", async () => {
    const modelsDev = new Map([
      [
        "cloudflare-workers-ai",
        {
          id: "cloudflare-workers-ai",
          env: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_KEY"],
        },
      ],
    ]);
    const provider = new CloudflareProvider({
      fetch: async (url) => {
        expect(url).toBe(CLOUDFLARE_WORKERS_AI_PRICING_URL);
        return new Response(`
Our free allocation allows anyone to use a total of **12,345 Neurons per day at no charge**.

Some models require a paid billing method. This applies to \`@cf/paid/model\`.

## LLM model pricing

| Model | Price | Neurons |
| --- | --- | --- |
| @cf/free/model | $0.10 per M tokens | 9,000 neurons per M tokens |
| @cf/paid/model | $1.00 per M tokens | 90,000 neurons per M tokens |
`);
      },
    });

    expect(await provider.discover(modelsDev)).toEqual([
      {
        model_id: "@cf/free/model",
        name: "Free: Model",
        connection: {
          auth: {
            env: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_KEY"],
          },
          base_url: CLOUDFLARE_WORKERS_AI_BASE_URL,
          protocol: "cloudflare",
        },
        limits: cloudflareOfferLimits("12,345 Neurons per day"),
        compliance: resolveCloudflareCompliance("@cf/free/model"),
      },
    ]);
  });

  test("fails closed when the paid-only declaration disappears", async () => {
    const modelsDev = new Map([
      [
        "cloudflare-workers-ai",
        {
          id: "cloudflare-workers-ai",
          env: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_KEY"],
        },
      ],
    ]);
    const provider = new CloudflareProvider({
      fetch: async () =>
        new Response("Our free allocation is **10,000 Neurons per day at no charge**."),
    });
    expect(provider.discover(modelsDev)).rejects.toThrow("paid-only model declaration");
  });

  test("fails closed when the free allocation is ambiguous", async () => {
    const modelsDev = new Map([
      [
        "cloudflare-workers-ai",
        {
          id: "cloudflare-workers-ai",
          env: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_KEY"],
        },
      ],
    ]);
    const provider = new CloudflareProvider({
      fetch: async () =>
        new Response(`
**10,000 Neurons per day at no charge**
**20,000 Neurons per day at no charge**
`),
    });
    expect(provider.discover(modelsDev)).rejects.toThrow(
      "no unique recognized free daily allocation",
    );
  });
});

function bazaarLinkLimitsFixture(): string {
  return bazaarLinkLimitsPage([
    ["Requests per minute", "10 / min"],
    ["Requests per day", "50 / day"],
    ["Accounts without credit", "× 1"],
    ["Accounts with credit", "× 2"],
  ]);
}

function bazaarLinkLimitsPage(rows: string[][]): string {
  return `
<section><h2>Free Tier Limits</h2><div>
  ${rows.map(([label, value]) => `<div><span>${label}</span><code>${value}</code></div>`).join("")}
</div></section>`;
}

function bazaarLinkModel(
  id: string,
  name: string,
  prompt: string,
  completion: string,
): Record<string, unknown> {
  return {
    id,
    object: "model",
    name,
    pricing: { prompt, completion },
  };
}

function geminiPricingFixture(): string {
  return geminiMarkdocHtml(
    [
      markdocModelSection({
        title: "Gemini Free",
        ids: ["gemini-free"],
        tabbed: true,
        rows: [
          ["Input price", "Free of charge", "$1"],
          ["Output price (including thinking tokens)", "Free of charge", "$2"],
          ["Used to improve our products", "[Yes](/docs/terms)", "[No](/docs/terms)"],
        ],
      }),
      markdocModelSection({
        title: "Gemini Live Pair",
        ids: ["gemini-live-a", "gemini-live-b"],
        tabbed: false,
        rows: [
          ["Input price", "Free of charge", "$1"],
          ["Output price (including thinking tokens)", "Free of charge", "$2"],
        ],
      }),
      markdocModelSection({
        title: "Gemini Decision 1",
        ids: ["gemini-decision-1"],
        tabbed: true,
        rows: [
          ["Input price (text, image, video, audio, PDF)", "Free of charge", "$0.10"],
          ["Output price", "Not applicable (0 output tokens)", "Not applicable (0 output tokens)"],
        ],
      }),
      markdocModelSection({
        title: "Gemini Embedding 2",
        ids: ["gemini-embedding-2"],
        tabbed: true,
        rows: [
          ["Text input price", "Free of charge", "$0.20"],
          ["Image input price", "Free of charge", "$0.45"],
        ],
      }),
      markdocModelSection({
        title: "Gemini Paid",
        ids: ["gemini-paid"],
        tabbed: true,
        rows: [
          ["Input price", "Not available", "$1"],
          ["Output price (including thinking tokens)", "Not available", "$2"],
        ],
      }),
      `## [Gemma 4](https://gemma.ai/models/gemma-4/model-card/) {% id="gemma-4" %}

{% table %}
  * Feature
  * Free Tier
  * Paid Tier
  ---
  * Input price
  * Free of charge
  * Not available
{% /table %}`,
    ].join("\n\n"),
  );
}

function geminiMarkdocHtml(markdocBody: string): string {
  const doc = `# Gemini Developer API pricing\n\n${markdocBody}`;
  const escaped = doc
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
  return `<!doctype html><html><body><noscript><pre>${escaped}</pre></noscript></body></html>`;
}

function markdocModelSection(options: {
  title: string;
  ids: string[];
  rows: [string, string, string][];
  tabbed?: boolean;
}): string {
  const links = options.ids.map((id) => `[\`${id}\`](/docs/models/${id})`).join(", ");
  const tableRows = [["Feature", "Free Tier", "Paid Tier, per 1M tokens in USD"], ...options.rows]
    .map((cells) => cells.map((cell) => `  * ${cell}`).join("\n"))
    .join("\n  ---\n");
  const table = `{% table %}\n${tableRows}\n{% /table %}`;
  const body = options.tabbed
    ? `{% tabs %}\n  {% tab title="Standard" %}\n${table}\n  {% /tab %}\n  {% tab title="Batch" %}\n${table.replaceAll("Free of charge", "Not available")}\n  {% /tab %}\n{% /tabs %}`
    : table;

  return `## ${options.title}  {% id="${options.ids[0]}" %}

{% two-column-layout %}
  {% left-column class="center-vertically" %}
  *${links}*
  {% /left-column %}
{% /two-column-layout %}

{% hr /%}

${body}`;
}

function nvidiaResource(name: string, nimTypes: string[]): Record<string, unknown> {
  return {
    name,
    displayName: `${name[0]?.toUpperCase()}${name.slice(1)} Model`,
    description: `${name} description`,
    labels: [
      { key: "nimType", values: nimTypes, unresolvedValues: [] },
      { key: "publisher", values: ["nvidia"], unresolvedValues: ["nvidia"] },
    ],
  };
}

function requestyLimitsFixture(): string {
  return requestyLimitsTable([
    ["New organizations", "200", "20"],
    ["Paying organizations", "1,000", "60"],
  ]);
}

function requestyLimitsTable(rows: string[][]): string {
  return `
<table>
  <thead><tr><th>Organization</th><th>Requests per day</th><th>Requests per minute</th></tr></thead>
  <tbody>
    ${rows.map((cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}
  </tbody>
</table>`;
}

function requestyModel(
  id: string,
  input_price: number,
  output_price: number,
  pricing?: Record<string, unknown>[],
): Record<string, unknown> {
  return {
    id,
    object: "model",
    input_price,
    output_price,
    pricing: pricing ?? [{ prompt_tokens_threshold: 0, input_price, output_price }],
  };
}

function tokenRouterPrice(
  modelName: string,
  modelRatio: number,
  enableGroups: string[] = ["default"],
  supportedEndpointTypes: string[] = ["openai"],
): Record<string, unknown> {
  return {
    model_name: modelName,
    quota_type: 0,
    model_ratio: modelRatio,
    model_price: 0,
    completion_ratio: 1,
    enable_groups: enableGroups,
    supported_endpoint_types: supportedEndpointTypes,
  };
}

function kiloModel(
  id: string,
  name: string,
  isFree: boolean,
  prompt: string | number,
  completion: string | number,
): Record<string, unknown> {
  return {
    id,
    object: "model",
    name,
    pricing: { prompt, completion },
    isFree,
  };
}

function routewayModel(
  id: string,
  name: string,
  shortName: string | undefined,
  input: number | string,
  output: number | string,
): Record<string, unknown> {
  return {
    id,
    object: "model",
    name,
    ...(shortName === undefined ? {} : { short_name: shortName }),
    pricing: {
      input: { unit: "1M tokens", price_per_million_t: input },
      output: { unit: "1M tokens", price_per_million_t: output },
    },
  };
}

function llm7Model(
  id: string,
  modelType: string,
  tier: string,
  name?: string,
): Record<string, unknown> {
  return {
    id,
    object: "model",
    model_type: modelType,
    tier,
    ...(name !== undefined ? { name } : {}),
  };
}
