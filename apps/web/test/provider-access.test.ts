import { describe, expect, test } from "bun:test";
import { toCatalogueModel } from "../src/lib/catalogue-model";
import { getModelFilterOptions } from "../src/lib/model-filter-options";
import {
  cardTermLabel,
  commercialTermLabel,
  modelAccessHighlights,
  modelHasCommercialOffer,
  modelHasNoCardOffer,
  parseProviderAccess,
} from "../src/lib/provider-access";

const SOURCE = { url: "https://acme.example/terms", checked: "2026-12-13" };

describe("parseProviderAccess", () => {
  test("keeps verified terms with their sources", () => {
    expect(
      parseProviderAccess({ card_required: false, commercial_use: "allowed", sources: [SOURCE] }),
    ).toEqual({ cardRequired: false, commercialUse: "allowed", sources: [SOURCE] });
  });

  test("fails closed without a source, a term or a known value", () => {
    expect(parseProviderAccess(undefined)).toBeUndefined();
    expect(parseProviderAccess({ card_required: true, sources: [] })).toBeUndefined();
    expect(parseProviderAccess({ sources: [SOURCE] })).toBeUndefined();
    expect(parseProviderAccess({ commercial_use: "maybe", sources: [SOURCE] })).toBeUndefined();
    expect(parseProviderAccess({ card_required: true, sources: [{ url: SOURCE.url }] })).toBe(
      undefined,
    );
  });
});

describe("model access filters", () => {
  const model = {
    providers: ["free", "carded", "unknown"],
    providerAccess: {
      free: { cardRequired: false, commercialUse: "non_commercial" as const },
      carded: { cardRequired: true, commercialUse: "allowed" as const },
    },
  };

  test("match when any active provider is verified", () => {
    expect(modelHasNoCardOffer(model)).toBe(true);
    expect(modelHasCommercialOffer(model)).toBe(true);
  });

  test("respect the selected providers", () => {
    expect(modelHasNoCardOffer(model, ["carded"])).toBe(false);
    expect(modelHasCommercialOffer(model, ["free"])).toBe(false);
    expect(modelHasNoCardOffer(model, ["unknown"])).toBe(false);
    expect(modelHasCommercialOffer(model, ["unknown"])).toBe(false);
  });

  test("highlights only positive terms", () => {
    expect(modelAccessHighlights(model)).toEqual({ cardRequired: false, commercialUse: "allowed" });
    expect(
      modelAccessHighlights({
        providers: ["carded"],
        providerAccess: { carded: { cardRequired: true, commercialUse: "non_commercial" } },
      }),
    ).toEqual({});
  });

  test("filter options count models with a verified term", () => {
    const base = { inputModalities: ["text"], outputModalities: ["text"], contextLength: 1 };
    const options = getModelFilterOptions([
      { ...base, ...model },
      { ...base, providers: ["unknown"], providerAccess: {} },
    ]);
    expect(options.noCardCount).toBe(1);
    expect(options.commercialCount).toBe(1);
  });
});

test("labels name every term state", () => {
  expect([cardTermLabel(false), cardTermLabel(true), cardTermLabel(undefined)]).toEqual([
    { label: "No credit card", tone: "positive" },
    { label: "Credit card required", tone: "warning" },
    { label: "Card: not verified", tone: "unknown" },
  ]);
  expect(commercialTermLabel("non_commercial")).toEqual({
    label: "Non-commercial only",
    tone: "negative",
  });
  expect(commercialTermLabel(undefined).tone).toBe("unknown");
});

test("the client catalogue drops access sources", () => {
  const catalogue = toCatalogueModel({
    id: "maker/model",
    name: "Model",
    author: "Maker",
    description: "",
    contextLength: 1,
    created: null,
    inputModalities: [],
    outputModalities: [],
    providers: ["host"],
    providerNames: {},
    providerDocs: {},
    providerAccess: { host: { cardRequired: false, sources: [SOURCE] } },
    connections: [],
    supportedParameters: [],
    supportsReasoning: false,
    supportsTools: false,
    isStealth: false,
    modelType: null,
    topics: [],
    embeddingDimensions: [],
    promptPrice: null,
    intelligenceScore: null,
    codingScore: null,
    agenticScore: null,
    designArena: [],
  });
  expect(catalogue.providerAccess).toEqual({ host: { cardRequired: false } });
});
