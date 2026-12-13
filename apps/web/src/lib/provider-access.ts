export type CommercialUse = "allowed" | "non_commercial";

export interface ProviderAccessSource {
  readonly url: string;
  readonly checked: string;
}

/** Reviewed free-offering terms. A missing field means the term is not verified. */
export interface ProviderAccessFlags {
  readonly cardRequired?: boolean;
  readonly commercialUse?: CommercialUse;
}

export interface ProviderAccess extends ProviderAccessFlags {
  readonly sources: readonly ProviderAccessSource[];
}

export interface RawProviderAccess {
  card_required?: boolean;
  commercial_use?: string;
  sources?: { url?: string; checked?: string }[];
}

export function parseProviderAccess(
  raw: RawProviderAccess | undefined,
): ProviderAccess | undefined {
  if (!raw) return undefined;
  const sources = (raw.sources ?? []).flatMap(({ url, checked }) =>
    url && checked ? [{ url, checked }] : [],
  );
  const cardRequired = typeof raw.card_required === "boolean" ? raw.card_required : undefined;
  const commercialUse =
    raw.commercial_use === "allowed" || raw.commercial_use === "non_commercial"
      ? raw.commercial_use
      : undefined;
  // Fail closed: a term without a source is not shown as verified.
  if (sources.length === 0 || (cardRequired === undefined && commercialUse === undefined)) {
    return undefined;
  }
  return {
    ...(cardRequired === undefined ? {} : { cardRequired }),
    ...(commercialUse === undefined ? {} : { commercialUse }),
    sources,
  };
}

export function toProviderAccessFlags(access: ProviderAccess): ProviderAccessFlags {
  return {
    ...(access.cardRequired === undefined ? {} : { cardRequired: access.cardRequired }),
    ...(access.commercialUse === undefined ? {} : { commercialUse: access.commercialUse }),
  };
}

interface ModelAccessTarget {
  readonly providers: readonly string[];
  readonly providerAccess: Readonly<Record<string, ProviderAccessFlags>>;
}

function activeProviders(model: ModelAccessTarget, allowedProviders?: readonly string[]) {
  return allowedProviders && allowedProviders.length > 0
    ? model.providers.filter((provider) => allowedProviders.includes(provider))
    : model.providers;
}

/** True when at least one active provider is verified to need no payment card. */
export function modelHasNoCardOffer(
  model: ModelAccessTarget,
  allowedProviders?: readonly string[],
): boolean {
  return activeProviders(model, allowedProviders).some(
    (provider) => model.providerAccess[provider]?.cardRequired === false,
  );
}

/** True when at least one active provider is verified to allow commercial use. */
export function modelHasCommercialOffer(
  model: ModelAccessTarget,
  allowedProviders?: readonly string[],
): boolean {
  return activeProviders(model, allowedProviders).some(
    (provider) => model.providerAccess[provider]?.commercialUse === "allowed",
  );
}

/**
 * Positive terms that at least one provider of the model is verified to offer.
 * Negative terms are left out because another provider may still offer the model.
 */
export function modelAccessHighlights(model: ModelAccessTarget): ProviderAccessFlags {
  return {
    ...(modelHasNoCardOffer(model) ? { cardRequired: false } : {}),
    ...(modelHasCommercialOffer(model) ? { commercialUse: "allowed" as const } : {}),
  };
}

export type AccessTone = "positive" | "warning" | "negative" | "unknown";

export interface AccessTermLabel {
  readonly label: string;
  readonly tone: AccessTone;
}

export function cardTermLabel(cardRequired: boolean | undefined): AccessTermLabel {
  if (cardRequired === false) return { label: "No credit card", tone: "positive" };
  if (cardRequired === true) return { label: "Credit card required", tone: "warning" };
  return { label: "Card: not verified", tone: "unknown" };
}

export function commercialTermLabel(commercialUse: CommercialUse | undefined): AccessTermLabel {
  if (commercialUse === "allowed") return { label: "Commercial use allowed", tone: "positive" };
  if (commercialUse === "non_commercial") return { label: "Non-commercial only", tone: "negative" };
  return { label: "Commercial use: not verified", tone: "unknown" };
}
