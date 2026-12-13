import type { Compliance } from "../catalogue/schema.ts";

/**
 * Compliance policy for SiliconFlow (siliconflow.cn) API inference endpoints.
 * Sources (checked 2026-12-13):
 * - SiliconFlow Privacy Policy (https://docs.siliconflow.cn/cn/legals/privacy-policy, updated
 *   2026-07-30):
 *   - Section 4(4): business inputs and outputs are not stored long term ("不会长期存储") and are
 *     destroyed from compute nodes after inference. The policy limits this to its LLM API
 *     inference service.
 *   - Section 4(4): business data is not used for pre-training, fine-tuning or other commercial
 *     purposes.
 *   - Section 5(5): prompts and outputs pass automated safety review to meet PRC generative AI
 *     rules, and request logs (IP address, model, token usage, time, status) are collected. No
 *     retention period is stated for either.
 * - SiliconFlow Platform Terms of Service (https://docs.siliconflow.cn/cn/legals/terms-of-service).
 * Because review and logging have no stated retention period, this is not zero data retention.
 */
export const SILICONFLOW_COMPLIANCE: Compliance = {
  zdr: false,
  no_training: true,
  data_retention: true,
  countries: ["CN"],
  subprocessors: ["siliconflow"],
  description:
    "Not stored long term, but prompts pass automated safety review; not used for training",
};

export function resolveSiliconFlowCompliance(_modelId: string): Compliance {
  return SILICONFLOW_COMPLIANCE;
}
