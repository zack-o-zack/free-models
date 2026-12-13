import { describe, expect, test } from "bun:test";

import { modelHref, modelIdFromRouteSegments, modelRouteSegments } from "../src/lib/model-path";
import { isStealthModel, stealthDescription } from "../src/lib/page-content";
import { homeDescription, isPreviewBuild, modelDescription, serializeJsonLd } from "../src/lib/seo";

describe("SEO catalogue boundaries", () => {
  test.each(["google/gemini-2.5-pro", "stealth:alpha", "publisher/model with spaces:free"])(
    "keeps links and static parameters consistent for %s",
    (id) => {
      const route = modelHref(id).slice("/models/".length).split("/").map(decodeURIComponent);
      expect(route).toEqual(modelRouteSegments(id));
      expect(modelIdFromRouteSegments(route)).toBe(id);
      expect(modelHref(id)).not.toContain(" ");
    },
  );

  test("catalogue text cannot terminate the JSON-LD script", () => {
    const data = { name: '</script><script>alert("x")</script>', description: "A < B & C" };
    const serialized = serializeJsonLd(data);
    expect(serialized).not.toContain("<");
    expect(JSON.parse(serialized)).toEqual(data);
  });

  test("snippets mention free API specs and stay within the search description limit", () => {
    const description = modelDescription({
      name: "Example",
      description: "No description available yet.",
    });
    expect(description).toBe("Example — free AI model & API specs. No description available yet.");
    expect(description).toContain("free AI model & API specs");
    expect(description.length).toBeLessThanOrEqual(160);
  });

  test("includes the number of free API providers when available", () => {
    const description = modelDescription({
      name: "Example",
      description: "A compact language model.",
      providers: ["one", "two"],
    });
    expect(description).toBe(
      "Example — free API access across 2 providers. A compact language model.",
    );
  });

  test("stealth descriptions use the visible model name", () => {
    const description = modelDescription({
      name: "Stealth: Glyph Cluster",
      description: "An anonymous reasoning model.",
      isStealth: true,
    });
    expect(description).toStartWith("Glyph Cluster —");
    expect(description).not.toContain("Stealth:");
  });

  test("dynamically formats home description from catalogue models and providers", () => {
    const models = [
      { providers: ["provider-a", "provider-b"] },
      { providers: ["provider-b", "provider-c"] },
      { providers: ["provider-a"] },
    ];
    const description = homeDescription(models);
    expect(description).toBe("Compare 3 free AI models and zero-cost LLM APIs across 3 providers.");

    const single = [{ providers: ["provider-a"] }];
    expect(homeDescription(single)).toBe(
      "Compare 1 free AI models and zero-cost LLM APIs across 1 provider.",
    );

    expect(homeDescription([])).toBe(
      "Compare free AI models and zero-cost LLM APIs across verified providers.",
    );
  });

  test("identifies stealth models and formats stealth descriptions within 160 chars", () => {
    expect(isStealthModel({ id: "stealth:alpha", isStealth: false })).toBe(true);
    expect(isStealthModel({ id: "custom/model", isStealth: true })).toBe(true);
    expect(isStealthModel({ id: "google/gemini-2.5-pro", isStealth: false })).toBe(false);

    const multi = stealthDescription([
      { providers: ["opencode", "kilo"] },
      { providers: ["kilo", "commandcode"] },
    ]);
    expect(multi).toBe(
      "Explore 2 undisclosed stealth AI models with free API access across 3 providers.",
    );
    expect(multi.length).toBeLessThanOrEqual(160);

    const single = stealthDescription([{ providers: ["opencode"] }]);
    expect(single).toBe(
      "Explore 1 undisclosed stealth AI model with free API access across 1 provider.",
    );

    const empty = stealthDescription([]);
    expect(empty).toBe(
      "Explore undisclosed stealth AI models and zero-cost LLM APIs across verified providers.",
    );
    expect(empty.length).toBeLessThanOrEqual(160);
  });

  test("long names and descriptions remain bounded and preserve displayed wording", () => {
    const description = modelDescription({
      name: `Publisher: ${"Long model name ".repeat(20)}`,
      description: "A model for translation. ".repeat(30),
    });
    expect(description.length).toBeLessThanOrEqual(160);
    expect(description).toStartWith("Publisher:");
    expect(description).toContain("A model for translation.");
    expect(description).not.toContain("  ");
  });
});

describe("preview detection", () => {
  test("explicit SITE_ENVIRONMENT wins", () => {
    expect(isPreviewBuild({ SITE_ENVIRONMENT: "preview", WORKERS_CI_BRANCH: "main" })).toBe(true);
    expect(isPreviewBuild({ SITE_ENVIRONMENT: "production", WORKERS_CI_BRANCH: "x" })).toBe(false);
  });

  test("Workers Builds branch decides when unset", () => {
    expect(isPreviewBuild({ WORKERS_CI_BRANCH: "main" })).toBe(false);
    expect(isPreviewBuild({ WORKERS_CI_BRANCH: "feat/x" })).toBe(true);
    expect(isPreviewBuild({})).toBe(false);
  });
});
