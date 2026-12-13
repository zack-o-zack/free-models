import { describe, expect, test } from "bun:test";
import {
  OVHCLOUD_COMPLIANCE,
  resolveOvhcloudCompliance,
} from "../src/providers/ovhcloud-policies.ts";

describe("OVHcloud AI Endpoints policies & compliance resolver", () => {
  test("resolves ZDR, no-training, and French EU hosting terms", () => {
    const compliance = resolveOvhcloudCompliance("Qwen3Guard-Gen-8B");

    expect(compliance).toEqual(OVHCLOUD_COMPLIANCE);
    expect(compliance.zdr).toBe(true);
    expect(compliance.no_training).toBe(true);
    expect(compliance.data_retention).toBe(false);
    expect(compliance.countries).toEqual(["FR", "EU"]);
    expect(compliance.subprocessors).toEqual(["ovhcloud"]);
    expect(compliance.description).toBe(
      "Zero data retention and no model training with French EU hosting",
    );
  });
});
