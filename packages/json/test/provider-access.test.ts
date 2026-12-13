import { describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cataloguePaths } from "../src/catalogue/files.ts";
import { JsonCatalogueRenderer } from "../src/catalogue/render.ts";
import { catalogueSchema, providerAccessSchema } from "../src/catalogue/schema.ts";
import { loadCatalogueState } from "../src/catalogue/state.ts";
import { FixtureProvider } from "./support/fixture-provider.ts";

const SOURCE = { url: "https://acme.example/terms", checked: "2026-12-13" };

async function renderWithAccess(access: unknown): Promise<unknown> {
  const workspace = await mkdtemp(join(tmpdir(), "catalogue-access-"));
  try {
    await mkdir(join(workspace, "catalogue/snapshots"), { recursive: true });
    await mkdir(join(workspace, "catalogue/mappings"), { recursive: true });
    await Bun.write(
      join(workspace, "catalogue/canonical-models.json"),
      JSON.stringify({ models: [{ id: "acme/model", name: "Model" }] }),
    );
    await Bun.write(
      join(workspace, "catalogue/snapshots/acme.json"),
      JSON.stringify({
        provider: "acme",
        name: "Acme",
        doc: {},
        offers: [
          {
            model_id: "model",
            name: "Model",
            connection: { base_url: "https://api.acme.example/v1", protocol: "openai" },
            limits: { terms: ["10 req / min"] },
          },
        ],
      }),
    );
    await Bun.write(
      join(workspace, "catalogue/mappings/acme.json"),
      JSON.stringify({ provider: "acme", mappings: { model: "acme/model" } }),
    );
    if (access !== undefined) {
      await Bun.write(join(workspace, "catalogue/provider-access.json"), JSON.stringify(access));
    }
    const provider = new FixtureProvider("acme", join(workspace, "unused.json"));
    const state = await loadCatalogueState(cataloguePaths(workspace), [provider]);
    return catalogueSchema.parse(JSON.parse(new JsonCatalogueRenderer().render(state)));
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}

describe("provider access schema", () => {
  test("accepts a single verified term with a source", () => {
    expect(
      providerAccessSchema.safeParse({ card_required: false, sources: [SOURCE] }).success,
    ).toBe(true);
    expect(
      providerAccessSchema.safeParse({ commercial_use: "non_commercial", sources: [SOURCE] })
        .success,
    ).toBe(true);
  });

  test("rejects entries without a verified term, a source or a valid value", () => {
    expect(providerAccessSchema.safeParse({ sources: [SOURCE] }).success).toBe(false);
    expect(providerAccessSchema.safeParse({ card_required: true, sources: [] }).success).toBe(
      false,
    );
    expect(
      providerAccessSchema.safeParse({ commercial_use: "maybe", sources: [SOURCE] }).success,
    ).toBe(false);
    expect(
      providerAccessSchema.safeParse({
        card_required: true,
        sources: [{ url: SOURCE.url, checked: "13 Dec 2026" }],
      }).success,
    ).toBe(false);
  });
});

describe("provider access file", () => {
  test("renders reviewed access on each provider entry", async () => {
    const catalogue = (await renderWithAccess({
      providers: { acme: { card_required: false, commercial_use: "allowed", sources: [SOURCE] } },
    })) as { models: { providers: Record<string, { access?: unknown }> }[] };
    expect(catalogue.models[0]?.providers.acme?.access).toEqual({
      card_required: false,
      commercial_use: "allowed",
      sources: [SOURCE],
    });
  });

  test("omits access when the provider is not reviewed or the file is absent", async () => {
    for (const access of [undefined, { providers: {} }]) {
      const catalogue = (await renderWithAccess(access)) as {
        models: { providers: Record<string, object> }[];
      };
      expect(catalogue.models[0]?.providers.acme).not.toHaveProperty("access");
    }
  });

  test("rejects unknown providers and repeated sources", async () => {
    await expect(
      renderWithAccess({ providers: { missing: { card_required: true, sources: [SOURCE] } } }),
    ).rejects.toThrow("Provider access references unknown provider missing");
    await expect(
      renderWithAccess({
        providers: { acme: { card_required: true, sources: [SOURCE, SOURCE] } },
      }),
    ).rejects.toThrow("Provider access for acme repeats a source URL");
  });
});
