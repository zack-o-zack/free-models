import { describe, expect, test } from "bun:test";
import {
  resolveSambaNovaCompliance,
  SAMBANOVA_COMPLIANCE,
} from "../src/providers/sambanova-policies.ts";

describe("SambaNova policies & compliance resolver", () => {
  test("resolves 30-day abuse retention without a hosting country", () => {
    const compliance = resolveSambaNovaCompliance("gpt-oss-120b");

    expect(compliance).toEqual(SAMBANOVA_COMPLIANCE);
    expect(compliance.zdr).toBe(false);
    expect(compliance.no_training).toBe(true);
    expect(compliance.data_retention).toBe(true);
    expect(compliance.countries).toEqual([]);
    expect(compliance.subprocessors).toEqual(["sambanova"]);
    expect(compliance.description).toBe(
      "Prompts kept up to 30 days for abuse monitoring; not used for training",
    );
  });
});
