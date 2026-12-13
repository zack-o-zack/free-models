import { desluggifyModelId } from "../catalogue/canonical.ts";
import type { DiscoveredOffer, JsonValue, ProviderDoc } from "../catalogue/schema.ts";
import { resolveGeminiCompliance } from "./gemini-policies.ts";
import { geminiUnconfirmedLimits } from "./limits.ts";
import type { ModelsDevRegistry } from "./models-dev.ts";
import type { ModelProvider } from "./provider.ts";
import { createHtmlRewriter, type FetchSource, fetchText, normalizeText } from "./source.ts";

export const GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
export const GEMINI_PRICING_URL = "https://ai.google.dev/gemini-api/docs/pricing?hl=en";
export const GEMINI_RATE_LIMITS_URL = "https://ai.google.dev/gemini-api/docs/rate-limits?hl=en";

export interface GeminiProviderOptions {
  readonly fetch?: FetchSource;
}

interface ParsedGeminiSection {
  name: string;
  modelIds: string[];
  standardTable?: string[][];
}

interface FreeGeminiModel {
  readonly modelId: string;
  readonly name: string;
  readonly freeTier: Record<string, JsonValue>;
}

export class GeminiProvider implements ModelProvider {
  readonly id = "gemini";
  readonly name = "Gemini";
  readonly doc: ProviderDoc = {
    models: "https://ai.google.dev/gemini-api/docs/models/gemini",
    overview: "https://ai.google.dev/gemini-api/docs",
    pricing: GEMINI_PRICING_URL,
    rate_limit: GEMINI_RATE_LIMITS_URL,
  };

  readonly #fetch: FetchSource;

  constructor(options: GeminiProviderOptions = {}) {
    this.#fetch = options.fetch ?? fetch;
  }

  async discover(modelsDev: ModelsDevRegistry): Promise<readonly DiscoveredOffer[]> {
    const html = await fetchText(this.#fetch, GEMINI_PRICING_URL, "Gemini API pricing", {
      headers: { Accept: "text/html,application/xhtml+xml" },
    });

    const googleMeta = modelsDev.get("google") ?? modelsDev.get(this.id);
    const env =
      googleMeta?.env && googleMeta.env.length > 0
        ? [...googleMeta.env]
        : ["GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY", "GEMINI_API_KEY"];

    const connection = {
      base_url: GEMINI_API_BASE_URL,
      protocol: "google",
      auth: { env },
    };

    const models = await parseGeminiPricing(html);
    return models.map(({ modelId, name }) => ({
      model_id: modelId,
      name: name || desluggifyModelId(modelId),
      connection,
      limits: geminiUnconfirmedLimits(modelId),
      compliance: resolveGeminiCompliance(modelId),
    }));
  }
}

export async function parseGeminiPricing(html: string): Promise<FreeGeminiModel[]> {
  const markdoc = await extractMarkdocFromHtml(html);
  const sections = markdoc.split(/\n(?=## )/).slice(1);

  const offers: FreeGeminiModel[] = [];
  const seen = new Set<string>();
  for (const sectionText of sections) {
    const section = parseGeminiSection(sectionText);
    if (!section || section.modelIds.length === 0) {
      continue;
    }
    if (!section.name || !section.standardTable) {
      throw new Error("Gemini API pricing contains an incomplete model section");
    }
    const freeTier = readFreeTier(section.standardTable);
    if (!isFreeStandardTier(freeTier)) {
      continue;
    }
    for (const modelId of section.modelIds) {
      if (seen.has(modelId)) {
        throw new Error(`Gemini API pricing contains duplicate model ID: ${modelId}`);
      }
      seen.add(modelId);
      offers.push({ modelId, name: section.name, freeTier });
    }
  }
  if (offers.length === 0) {
    throw new Error("Gemini API pricing contains no models with free standard-tier inference");
  }
  return offers;
}

async function extractMarkdocFromHtml(html: string): Promise<string> {
  let noscriptText = "";
  let inNoscript = false;

  try {
    const transformed = createHtmlRewriter()
      .on("noscript", {
        element(element) {
          inNoscript = true;
          element.onEndTag(() => {
            inNoscript = false;
          });
        },
        text(chunk) {
          if (inNoscript) {
            noscriptText += chunk.text;
          }
        },
      })
      .transform(new Response(html));
    await transformed.text();
  } catch (error) {
    throw new Error("Gemini API pricing HTML is malformed", { cause: error });
  }

  const preMatch = /<pre[^>]*>([\s\S]*?)<\/pre>/i.exec(noscriptText);
  if (!preMatch?.[1]) {
    throw new Error("Gemini API pricing HTML contains no Markdoc content");
  }

  return decodeHtmlEntities(preMatch[1]);
}

const HTML_ENTITIES: Record<string, string> = {
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&lt;": "<",
  "&gt;": ">",
  "&amp;": "&",
};

function decodeHtmlEntities(value: string): string {
  return value.replace(
    /&(?:quot|#39|apos|lt|gt|amp|#(\d+)|#x([0-9a-f]+));/gi,
    (entity, decimalCode, hexCode) => {
      if (decimalCode) return String.fromCharCode(Number(decimalCode));
      if (hexCode) return String.fromCharCode(Number.parseInt(hexCode, 16));
      return HTML_ENTITIES[entity.toLowerCase()] ?? entity;
    },
  );
}

function parseGeminiSection(sectionText: string): ParsedGeminiSection | undefined {
  const firstLine = sectionText.split("\n", 1)[0] ?? "";
  const name = normalizeText(firstLine.replace(/^##\s+/, "").replace(/\{%[\s\S]*?%\}/g, ""));
  const leftColumnMatch = /\{%\s*left-column[^%]*%\}([\s\S]*?)\{%\s*\/left-column\s*%\}/.exec(
    sectionText,
  );
  if (!leftColumnMatch?.[1]) {
    return undefined;
  }

  const modelIds = [...leftColumnMatch[1].matchAll(/`([a-z0-9._-]+)`/gi)]
    .map((match) => normalizeText(match[1] ?? ""))
    .filter(Boolean);
  if (modelIds.length === 0) {
    return undefined;
  }

  const standardTabMatch = /\{%\s*tab\s+title="Standard"\s*%\}([\s\S]*?)\{%\s*\/tab\s*%\}/.exec(
    sectionText,
  );
  const tableContainer = standardTabMatch?.[1] ?? sectionText;
  const tableMatch = /\{%\s*table\s*%\}([\s\S]*?)\{%\s*\/table\s*%\}/.exec(tableContainer);

  return {
    name,
    modelIds,
    ...(tableMatch?.[1] ? { standardTable: parseMarkdocTable(tableMatch[1]) } : {}),
  };
}

function parseMarkdocTable(tableSource: string): string[][] {
  return tableSource
    .trim()
    .split(/\n\s*---\s*\n/)
    .map((rowText) => {
      const cells: string[] = [];
      for (const line of rowText.split("\n")) {
        const cellMatch = /^\s*\*\s+(.*)$/.exec(line);
        if (cellMatch) {
          cells.push(cellMatch[1] ?? "");
        } else if (cells.length > 0) {
          cells[cells.length - 1] = `${cells[cells.length - 1]} ${line}`;
        }
      }
      return cells.map(normalizeText);
    })
    .filter((row) => row.length > 0);
}

function readFreeTier(table: string[][]): Record<string, JsonValue> {
  const header = table[0];
  const freeColumn = header?.indexOf("Free Tier") ?? -1;
  if (freeColumn < 1) {
    throw new Error("Gemini API standard pricing table has no Free Tier column");
  }
  const freeTier: Record<string, JsonValue> = {};
  for (const row of table.slice(1)) {
    const label = row[0];
    const value = row[freeColumn];
    if (label && value) {
      freeTier[toMetadataKey(label)] = value;
    }
  }
  return freeTier;
}

function isFreeStandardTier(freeTier: Readonly<Record<string, JsonValue>>): boolean {
  const inputEntries = Object.entries(freeTier).filter(
    ([key]) =>
      key === "input_price" || key.startsWith("input_price_") || key.endsWith("_input_price"),
  );
  if (inputEntries.length === 0) {
    return false;
  }
  const inputsFree = inputEntries.every(([, value]) => value === "Free of charge");
  if (!inputsFree) {
    return false;
  }
  const outputEntry = Object.entries(freeTier).find(
    ([key]) => key === "output_price" || key.startsWith("output_price_"),
  );
  return (
    !outputEntry ||
    outputEntry[1] === "Free of charge" ||
    (typeof outputEntry[1] === "string" && outputEntry[1].startsWith("Not applicable"))
  );
}

function toMetadataKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}
