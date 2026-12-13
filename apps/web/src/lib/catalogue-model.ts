import type { CatalogueModel, ModelSummary } from "@/lib/model-types";
import { toProviderAccessFlags } from "@/lib/provider-access";

export function toCatalogueModel(model: ModelSummary): CatalogueModel {
  const {
    connections,
    providerAccess,
    supportedParameters: _supportedParameters,
    ...summary
  } = model;
  const offers = new Map<string, CatalogueModel["connections"][number]>();
  for (const { provider, funding, compliance } of connections) {
    offers.set(`${provider}:${funding ?? "unknown"}`, {
      provider,
      funding,
      ...(compliance ? { compliance } : {}),
    });
  }
  return {
    ...summary,
    connections: [...offers.values()],
    providerAccess: Object.fromEntries(
      Object.entries(providerAccess).map(([provider, access]) => [
        provider,
        toProviderAccessFlags(access),
      ]),
    ),
  };
}
