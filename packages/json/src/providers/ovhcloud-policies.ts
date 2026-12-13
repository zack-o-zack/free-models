import type { Compliance } from "../catalogue/schema.ts";

/**
 * Compliance policy for OVHcloud AI Endpoints.
 * Sources (checked 2026-12-13):
 * - AI Endpoints product page (https://www.ovhcloud.com/en/public-cloud/ai-endpoints/):
 *   "Zero data retention: We keep only the data required for billing purposes." and "Your data is
 *   never used to train our models". Services are "hosted and run in the European Union".
 * - AI Endpoints capabilities guide
 *   (https://docs.ovhcloud.com/en/guides/public-cloud/ai-machine-learning/ai-endpoints-capabilities):
 *   "Data is not stored or shared during or after model use".
 * - AI Endpoints catalog API (https://catalog.endpoints.ai.ovh.net/rest/v1/models_v2): each model's
 *   metadata.deployment_information.datacenters lists country_code "FR".
 * The binding Special Conditions (Appendix 10) could not be read as text, so these terms rest on the
 * public product and documentation pages above.
 */
export const OVHCLOUD_COMPLIANCE: Compliance = {
  zdr: true,
  no_training: true,
  data_retention: false,
  countries: ["FR", "EU"],
  subprocessors: ["ovhcloud"],
  description: "Zero data retention and no model training with French EU hosting",
};

export function resolveOvhcloudCompliance(_modelId: string): Compliance {
  return OVHCLOUD_COMPLIANCE;
}
