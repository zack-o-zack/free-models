import type { Compliance } from "../catalogue/schema.ts";

/**
 * Compliance policy for SambaNova Cloud (SambaCloud) API inference endpoints.
 * Sources (checked 2026-12-13):
 * - SambaNova Data Processing Agreement (https://sambanova.ai/data-processing-agreement-sambanova),
 *   which forms part of the SambaCloud Terms of Service:
 *   - Annex I.B item 7: prompts, inputs and completions "are retained for no more than 30 days
 *     solely for security, fraud and abuse monitoring and then deleted".
 *   - Section 4(b)(2): SambaNova "shall not use Customer Personal Data to train or fine-tune any
 *     machine-learning or artificial-intelligence model".
 *   - Annex III lists subprocessors in the USA, Japan, Germany, the United Kingdom and Australia.
 * - SambaCloud Terms of Service section 2.1 (https://sambanova.ai/cloud-end-user-license-agreement):
 *   Customer Content is processed "solely to the extent necessary to provide the Service".
 * - No official page states the country where SambaCloud inference runs, so no hosting country is
 *   claimed.
 */
export const SAMBANOVA_COMPLIANCE: Compliance = {
  zdr: false,
  no_training: true,
  data_retention: true,
  countries: [],
  subprocessors: ["sambanova"],
  description: "Prompts kept up to 30 days for abuse monitoring; not used for training",
};

export function resolveSambaNovaCompliance(_modelId: string): Compliance {
  return SAMBANOVA_COMPLIANCE;
}
