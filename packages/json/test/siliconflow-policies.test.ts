import { describe, expect, test } from "bun:test";
import {
  resolveSiliconFlowCompliance,
  SILICONFLOW_COMPLIANCE,
} from "../src/providers/siliconflow-policies.ts";

describe("SiliconFlow policies & compliance resolver", () => {
  test("resolves no-training terms without zero data retention", () => {
    const compliance = resolveSiliconFlowCompliance("Qwen/Qwen3-8B");

    expect(compliance).toEqual(SILICONFLOW_COMPLIANCE);
    expect(compliance.zdr).toBe(false);
    expect(compliance.no_training).toBe(true);
    expect(compliance.data_retention).toBe(true);
    expect(compliance.countries).toEqual(["CN"]);
    expect(compliance.subprocessors).toEqual(["siliconflow"]);
    expect(compliance.description).toContain("automated safety review");
  });
});
