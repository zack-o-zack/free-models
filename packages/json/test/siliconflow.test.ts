import { expect, test } from "bun:test";
import {
  parseSiliconFlowPricing,
  SILICONFLOW_API_BASE_URL,
  SILICONFLOW_PRICING_URL,
  SiliconFlowProvider,
} from "../src/providers/siliconflow.ts";

function buildRscPricingHtml(models: unknown[]): string {
  const payload = JSON.stringify({ models });
  const encoded = JSON.stringify(`1:${payload}`);
  return `<!doctype html><html><body><script>self.__next_f.push([1,${encoded}])</script></body></html>`;
}

const SAMPLE_MODELS = [
  {
    modelName: "Qwen/Qwen3-8B",
    DisplayName: "Qwen3-8B",
    type: "text",
    subType: "chat",
    status: "normal",
    onlyByChargeBalance: false,
    pricing: [
      { price: "0", unitOfGood: "/ M Tokens", specification: "prompt" },
      { price: "0", unitOfGood: "/ M Tokens", specification: "completion" },
    ],
    modelInfo: [{ Level: 0, RPM: 1000, TPM: 50000, IPM: -1, IPD: -1 }],
  },
  {
    modelName: "BAAI/bge-reranker-v2-m3",
    DisplayName: "bge-reranker-v2-m3",
    type: "text",
    subType: "reranker",
    status: "normal",
    onlyByChargeBalance: false,
    pricing: [{ price: "0", unitOfGood: "/ M Tokens", specification: "prompt" }],
    modelInfo: [{ Level: 0, RPM: 2000, TPM: 500000, IPM: -1, IPD: -1 }],
  },
  {
    modelName: "Kwai-Kolors/Kolors",
    DisplayName: "Kolors",
    type: "image",
    subType: "text-to-image",
    status: "normal",
    onlyByChargeBalance: false,
    pricing: [{ price: "0", unitOfGood: "/ Image", specification: "image_cnt" }],
    modelInfo: [{ Level: 0, RPM: -1, TPM: -1, IPM: 2, IPD: 400 }],
  },
  {
    modelName: "OpenMOSS-Team/MOSS-Image",
    type: "image",
    subType: "text-to-image",
    status: "normal",
    pricing: [{ price: "0", unitOfGood: "/ Image", specification: "image_cnt" }],
    modelInfo: [{ Level: 0, RPM: -1, TPM: -1, IPM: -1, IPD: -1 }],
  },
  {
    modelName: "MiniMaxAI/MiniMax-H3",
    DisplayName: "MiniMax-H3",
    type: "video",
    subType: "text-to-video",
    status: "normal",
    pricing: [{ price: "0", unitOfGood: "/ Video", specification: "video_cnt" }],
    modelInfo: [{ Level: 0, RPM: -1, TPM: -1, IPM: 5, IPD: 200 }],
  },
  {
    modelName: "deepseek-ai/DeepSeek-V3.2",
    DisplayName: "DeepSeek-V3.2",
    type: "text",
    subType: "chat",
    status: "normal",
    pricing: [
      { price: "4.00", unitOfGood: "/ M Tokens", specification: "prompt" },
      { price: "6.00", unitOfGood: "/ M Tokens", specification: "completion" },
    ],
    modelInfo: [{ Level: 0, RPM: 1000, TPM: 100000 }],
  },
  {
    modelName: "THUDM/GLM-4-9B-0414",
    DisplayName: "GLM-4-9B-0414",
    type: "text",
    subType: "chat",
    status: "normal",
    pricing: [
      { price: "0", unitOfGood: "/ M Tokens", specification: "prompt" },
      { price: "0.5", unitOfGood: "/ M Tokens", specification: "completion" },
    ],
  },
];

test("discovers free SiliconFlow models sorted by model_id with protocols and limits", async () => {
  const provider = new SiliconFlowProvider({
    fetch: async (url, init) => {
      expect(url).toBe(SILICONFLOW_PRICING_URL);
      expect(new Headers(init?.headers).get("accept")).toBe("text/html,application/xhtml+xml");
      return new Response(buildRscPricingHtml(SAMPLE_MODELS));
    },
  });

  const modelsDev = new Map([["siliconflow", { id: "siliconflow", env: ["CUSTOM_SF_KEY"] }]]);
  const offers = await provider.discover(modelsDev);

  expect(offers.map((offer) => offer.model_id)).toEqual([
    "BAAI/bge-reranker-v2-m3",
    "Kwai-Kolors/Kolors",
    "MiniMaxAI/MiniMax-H3",
    "OpenMOSS-Team/MOSS-Image",
    "Qwen/Qwen3-8B",
  ]);

  const reranker = offers.find((offer) => offer.model_id === "BAAI/bge-reranker-v2-m3");
  expect(reranker?.connection).toEqual({
    base_url: SILICONFLOW_API_BASE_URL,
    protocol: "siliconflow",
    endpoint: "/rerank",
    auth: { env: ["CUSTOM_SF_KEY"] },
  });
  expect(reranker?.limits.terms).toEqual(["2k req / min", "500k tok / min"]);

  const kolors = offers.find((offer) => offer.model_id === "Kwai-Kolors/Kolors");
  expect(kolors?.connection.protocol).toBe("openai");
  expect(kolors?.limits.terms).toEqual(["2 img / min", "400 img / day"]);

  const video = offers.find((offer) => offer.model_id === "MiniMaxAI/MiniMax-H3");
  expect(video?.connection.endpoint).toBe("/video/submit");
  expect(video?.limits.terms).toEqual(["5 req / min", "200 req / day"]);

  const moss = offers.find((offer) => offer.model_id === "OpenMOSS-Team/MOSS-Image");
  expect(moss?.limits.terms).toEqual([
    "Rate limits vary by model and account; check the SiliconFlow console",
  ]);

  const qwen = offers.find((offer) => offer.model_id === "Qwen/Qwen3-8B");
  expect(qwen?.connection.protocol).toBe("openai");
  expect(qwen?.limits.terms).toEqual(["1k req / min", "50k tok / min"]);
  expect(qwen?.compliance?.zdr).toBe(false);
});

test("falls back to SILICONFLOW_API_KEY when models.dev has no entry", async () => {
  const provider = new SiliconFlowProvider({
    fetch: async () => new Response(buildRscPricingHtml([SAMPLE_MODELS[0]])),
  });
  const offers = await provider.discover(new Map());
  expect(offers[0]?.connection.auth).toEqual({ env: ["SILICONFLOW_API_KEY"] });
});

test("returns empty when all models on SiliconFlow pricing are paid", () => {
  expect(parseSiliconFlowPricing(buildRscPricingHtml([SAMPLE_MODELS[5]]))).toEqual([]);
});

test("fails loudly on missing payload, truncated payload, malformed rows, duplicates, and HTTP errors", async () => {
  expect(() => parseSiliconFlowPricing("<html>No payload</html>")).toThrow(
    "no recognized model catalogue",
  );
  expect(() =>
    parseSiliconFlowPricing('<script>self.__next_f.push([1,"{\\"models\\":[{}"])</script>'),
  ).toThrow("truncated");
  expect(() => parseSiliconFlowPricing(buildRscPricingHtml([{ bad: true }]))).toThrow("malformed");
  expect(() =>
    parseSiliconFlowPricing(buildRscPricingHtml([SAMPLE_MODELS[0], SAMPLE_MODELS[0]])),
  ).toThrow("duplicate model ID");

  const provider = new SiliconFlowProvider({
    fetch: async () => new Response("Unavailable", { status: 503 }),
  });
  await expect(provider.discover(new Map())).rejects.toThrow("HTTP status 503");
});
