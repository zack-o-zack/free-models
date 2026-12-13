import { expect, test } from "bun:test";
import {
  parseSambaNovaFreeTier,
  parseSambaNovaModels,
  SAMBANOVA_API_BASE_URL,
  SAMBANOVA_MODELS_URL,
  SAMBANOVA_RATE_LIMITS_URL,
  SambaNovaProvider,
} from "../src/providers/sambanova.ts";

const RATE_LIMITS_FIXTURE = `
# SambaNova model rate limits

> [tab] Developer Tier
>
> | **Developer** | **Model ID** | **Requests per minute (RPM)** | **Requests per day (RPD)** |
> | :- | :- | :- | :- |
> | **OpenAI** | \`gpt-oss-120b\` | 60 | 12000 |
> | **Google** | \`gemma-4-31B-it\` | 60 | 12000 |

> [tab] Free Tier
>
> | **Developer** | **Model ID** | **RPM** | **RPD** | **TPD** |
> | :- | :- | :- | :- | :- |
> | **OpenAI** | \`gpt-oss-120b\` | 20 | 20 | 200000 |
> | **Google** | \`gemma-4-31B-it\` | 20 | 20 | 200000 |
> | **Meta** | \`retired-model\` | 10 | 10 | 100000 |

***
`;

test("discovers active Free Tier models sorted by model_id with parsed limits", async () => {
  const provider = new SambaNovaProvider({
    fetch: async (url, init) => {
      if (url === `${SAMBANOVA_RATE_LIMITS_URL}.md`) {
        expect(new Headers(init?.headers).get("accept")).toBe("text/markdown,text/plain");
        return new Response(RATE_LIMITS_FIXTURE);
      }
      if (url === SAMBANOVA_MODELS_URL) {
        expect(new Headers(init?.headers).get("accept")).toBe("application/json");
        return Response.json({
          object: "list",
          data: [
            { id: "GLM-5.3", object: "model" },
            { id: "gpt-oss-120b", object: "model" },
            { id: "gemma-4-31B-it", object: "model" },
          ],
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  });

  const modelsDev = new Map([["sambanova", { id: "sambanova", env: ["CUSTOM_SN_KEY"] }]]);
  const offers = await provider.discover(modelsDev);

  expect(offers.map((offer) => offer.model_id)).toEqual(["gemma-4-31B-it", "gpt-oss-120b"]);
  expect(offers[0]?.connection).toEqual({
    base_url: SAMBANOVA_API_BASE_URL,
    protocol: "openai",
    auth: { env: ["CUSTOM_SN_KEY"] },
  });
  expect(offers[0]?.limits).toEqual({
    terms: ["20 req / min", "20 req / day", "200k tok / day"],
  });
  expect(offers[0]?.compliance?.no_training).toBe(true);
});

test("falls back to SAMBANOVA_API_KEY when models.dev has no entry", async () => {
  const provider = new SambaNovaProvider({
    fetch: async (url) =>
      url === `${SAMBANOVA_RATE_LIMITS_URL}.md`
        ? new Response(RATE_LIMITS_FIXTURE)
        : Response.json({ object: "list", data: [{ id: "gpt-oss-120b" }] }),
  });

  const offers = await provider.discover(new Map());
  expect(offers[0]?.connection.auth).toEqual({ env: ["SAMBANOVA_API_KEY"] });
});

test("returns empty when Free Tier table has zero model rows", () => {
  const emptyFreeTier = `
> [tab] Free Tier
>
> | **Developer** | **Model ID** | **RPM** | **RPD** | **TPD** |
> | :- | :- | :- | :- | :- |
`;
  expect(parseSambaNovaFreeTier(emptyFreeTier)).toEqual([]);
});

test("fails loudly on missing Free Tier table, changed headers, malformed rows, and duplicates", () => {
  expect(() => parseSambaNovaFreeTier("# No tables here")).toThrow("no recognized Free Tier");
  expect(() =>
    parseSambaNovaFreeTier(`
> [tab] Free Tier
> | Developer | Model | RPM |
> | :- | :- | :- |
`),
  ).toThrow("unrecognized header");
  expect(() =>
    parseSambaNovaFreeTier(`
> [tab] Free Tier
> | Developer | Model ID | RPM | RPD | TPD |
> | :- | :- | :- | :- | :- |
> | OpenAI | \`gpt-oss-120b\` | 20 |
`),
  ).toThrow("malformed row");
  expect(() =>
    parseSambaNovaFreeTier(`
> [tab] Free Tier
> | Developer | Model ID | RPM | RPD | TPD |
> | :- | :- | :- | :- | :- |
> | OpenAI | \`gpt-oss-120b\` | 20 | 20 | 200000 |
> | OpenAI | \`gpt-oss-120b\` | 20 | 20 | 200000 |
`),
  ).toThrow("duplicate model ID");
  expect(() =>
    parseSambaNovaFreeTier(`
> [tab] Free Tier
> | Developer | Model ID | RPM | RPD | TPD |
> | :- | :- | :- | :- | :- |
> | OpenAI | \`gpt-oss-120b\` | - | - | - |
`),
  ).toThrow("no numeric quota values");
});

test("rejects malformed or duplicate /v1/models payloads and HTTP errors", async () => {
  expect(() => parseSambaNovaModels({ object: "error" })).toThrow("malformed");
  expect(() =>
    parseSambaNovaModels({ object: "list", data: [{ id: "m1" }, { id: "m1" }] }),
  ).toThrow("duplicate model ID");

  const provider = new SambaNovaProvider({
    fetch: async () => new Response("Unavailable", { status: 503 }),
  });
  await expect(provider.discover(new Map())).rejects.toThrow("HTTP status 503");
});
