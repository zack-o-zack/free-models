"use client";

import {
  ArrowUpRight,
  Ban,
  BriefcaseBusiness,
  Check,
  CircleHelp,
  CreditCard,
  Globe,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  type AccessTermLabel,
  type AccessTone,
  cardTermLabel,
  commercialTermLabel,
  type ProviderAccess,
  type ProviderAccessFlags,
} from "@/lib/provider-access";
import { countryCodeToFlag, getCountryName } from "@/lib/provider-compliance";
import { cn } from "@/lib/utils";

/** Lucide has no crossed-out card, so this follows its 24px stroke grid. */
function CreditCardOff(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path d="M8 5h12a2 2 0 0 1 2 2v10m-2.5 1.9A2 2 0 0 1 20 19H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2" />
      <path d="M2 10h8m6 0h6" />
      <path d="m2 2 20 20" />
    </svg>
  );
}

const toneClasses: Record<AccessTone, string> = {
  positive: "bg-card text-positive shadow-sm",
  warning: "bg-muted text-foreground",
  negative: "bg-destructive/10 text-destructive",
  unknown: "bg-transparent text-muted-foreground ring-1 ring-border ring-inset",
};

const iconToneClasses: Record<AccessTone, string> = {
  positive: "bg-secondary text-positive",
  warning: "bg-muted text-foreground",
  negative: "bg-destructive/10 text-destructive",
  unknown: "bg-muted text-muted-foreground",
};

interface AccessTerm extends AccessTermLabel {
  readonly key: "card" | "commercial";
  readonly icon: ComponentType<SVGProps<SVGSVGElement>>;
  readonly description: string;
}

function accessTerms(access: ProviderAccessFlags | undefined): AccessTerm[] {
  const card = cardTermLabel(access?.cardRequired);
  const commercial = commercialTermLabel(access?.commercialUse);
  return [
    {
      key: "card",
      ...card,
      icon:
        access?.cardRequired === false
          ? CreditCardOff
          : access?.cardRequired === true
            ? CreditCard
            : CircleHelp,
      description:
        access?.cardRequired === false
          ? "The free offer works without adding a payment card."
          : access?.cardRequired === true
            ? "You must add a payment card before using the free offer."
            : "We have not verified whether this provider asks for a card.",
    },
    {
      key: "commercial",
      ...commercial,
      icon:
        access?.commercialUse === "allowed"
          ? BriefcaseBusiness
          : access?.commercialUse === "non_commercial"
            ? Ban
            : CircleHelp,
      description:
        access?.commercialUse === "allowed"
          ? "The provider's terms allow commercial use of the free offer."
          : access?.commercialUse === "non_commercial"
            ? "The provider's terms limit the free offer to non-commercial use."
            : "We have not verified this provider's commercial-use terms.",
    },
  ];
}

function sourceSummary(access: ProviderAccess | undefined): string | null {
  const source = access?.sources[0];
  if (!source) return null;
  let host = source.url;
  try {
    host = new URL(source.url).hostname.replace(/^www\./, "");
  } catch {
    // Keep the raw URL when it cannot be parsed.
  }
  return `Source: ${host}, checked ${source.checked}.`;
}

/** Labelled pills for an offer card or provider page. */
export function AccessTermPills({
  access,
  className,
}: {
  access?: ProviderAccess;
  className?: string;
}) {
  const source = sourceSummary(access);
  return (
    <TooltipProvider delay={100}>
      <div className={cn("flex flex-wrap items-center gap-2", className)}>
        {accessTerms(access).map(({ key, label, tone, icon: Icon, description }) => (
          <Tooltip key={key}>
            <TooltipTrigger
              render={
                <button
                  className={cn(
                    "inline-flex cursor-default items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-opacity hover:opacity-85 focus-visible:ring-1 focus-visible:ring-ring",
                    toneClasses[tone],
                  )}
                  type="button"
                />
              }
            >
              <Icon aria-hidden="true" className="size-3.5 stroke-[1.8]" />
              <span className="font-medium">{label}</span>
            </TooltipTrigger>
            <TooltipContent className="max-w-72" side="top">
              {description}
              {tone !== "unknown" && source ? ` ${source}` : ""}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
    </TooltipProvider>
  );
}

/**
 * Compact icons for model lists: hosting countries, zero data retention and the verified
 * positive access terms, each named in a tooltip.
 */
export function AccessTermIcons({
  access,
  zdr = false,
  countries = [],
  className,
}: {
  access?: ProviderAccessFlags;
  /** True when at least one provider offers zero data retention for the model. */
  zdr?: boolean;
  /** Unique hosting country codes across the model's providers. */
  countries?: readonly string[];
  className?: string;
}) {
  const terms = accessTerms(access).filter(({ tone }) => tone !== "unknown");
  const chips: { key: string; label: string; content: React.ReactNode; tone: string }[] = [
    ...countries.map((code) => ({
      key: `country-${code}`,
      label: `Hosted in ${getCountryName(code)}`,
      content: <span className="text-sm leading-none">{countryCodeToFlag(code)}</span>,
      tone: "",
    })),
    ...(zdr
      ? [
          {
            key: "zdr",
            label: "Zero data retention available from at least one provider",
            content: <ShieldCheck aria-hidden="true" className="size-3.5 stroke-[1.8]" />,
            tone: iconToneClasses.positive,
          },
        ]
      : []),
    ...terms.map(({ key, label, tone, icon: Icon }) => ({
      key,
      label,
      content: <Icon aria-hidden="true" className="size-3.5 stroke-[1.8]" />,
      tone: iconToneClasses[tone],
    })),
  ];
  if (chips.length === 0) return null;
  return (
    <TooltipProvider delay={100}>
      <span className={cn("inline-flex items-center gap-1", className)}>
        {chips.map(({ key, label, content, tone }) => (
          <Tooltip key={key}>
            <TooltipTrigger
              render={
                <button
                  aria-label={label}
                  className={cn(
                    "grid size-6 cursor-default place-items-center rounded-full select-none focus-visible:ring-1 focus-visible:ring-ring",
                    tone,
                  )}
                  type="button"
                />
              }
            >
              {content}
            </TooltipTrigger>
            <TooltipContent side="top">{label}</TooltipContent>
          </Tooltip>
        ))}
      </span>
    </TooltipProvider>
  );
}

type SpecTone = "positive" | "neutral" | "negative" | "unknown";

const specToneClasses: Record<SpecTone, string> = {
  positive: "text-positive",
  neutral: "text-foreground",
  negative: "text-destructive",
  unknown: "font-normal text-muted-foreground",
};

interface SpecValue {
  readonly text: string;
  readonly tone: SpecTone;
  readonly hint: string;
}

const NOT_VERIFIED = "Not verified";

function cardSpec(cardRequired: boolean | undefined): SpecValue {
  if (cardRequired === false)
    return {
      text: "Not required",
      tone: "positive",
      hint: "The free offer works without a payment card.",
    };
  if (cardRequired === true)
    return {
      text: "Required",
      tone: "neutral",
      hint: "Add a payment card before using the free offer.",
    };
  return {
    text: NOT_VERIFIED,
    tone: "unknown",
    hint: "We have not checked whether a card is needed.",
  };
}

function zdrSpec(zdr: boolean | undefined): SpecValue {
  if (zdr === true)
    return {
      text: "Available",
      tone: "positive",
      hint: "At least one free model keeps no prompts or responses.",
    };
  if (zdr === false)
    return {
      text: "Not offered",
      tone: "neutral",
      hint: "No free model on this provider offers zero data retention.",
    };
  return {
    text: NOT_VERIFIED,
    tone: "unknown",
    hint: "No published data policy for these models.",
  };
}

function commercialSpec(commercialUse: ProviderAccessFlags["commercialUse"]): SpecValue {
  if (commercialUse === "allowed")
    return {
      text: "Allowed",
      tone: "positive",
      hint: "The provider's terms allow commercial use of the free offer.",
    };
  if (commercialUse === "non_commercial")
    return {
      text: "Non-commercial only",
      tone: "negative",
      hint: "The provider's terms limit the free offer to non-commercial use.",
    };
  return {
    text: NOT_VERIFIED,
    tone: "unknown",
    hint: "We have not checked this provider's commercial-use terms.",
  };
}

function SpecRow({
  icon: Icon,
  label,
  children,
}: {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 py-2.5">
      <dt className="flex items-center gap-2 text-muted-foreground">
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        <span>{label}</span>
      </dt>
      <dd className="flex min-w-0 items-center justify-end gap-1.5 text-right font-medium">
        {children}
      </dd>
    </div>
  );
}

function SpecText({ value }: { value: SpecValue }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1.5", specToneClasses[value.tone])}
      title={value.hint}
    >
      {value.tone === "positive" && <Check aria-hidden="true" className="size-4 stroke-[2.2]" />}
      {value.text}
    </span>
  );
}

/**
 * Spec sheet for the provider overview card. Each row pairs a label with one value, so
 * verified, negative and unverified terms read the same way and line up for scanning.
 */
export function ProviderSpecList({
  website,
  access,
  zdr,
  countries,
  className,
}: {
  website?: { url: string; hostname: string } | null;
  /** Omit for pages that are not providers; the access rows are then left out. */
  access?: ProviderAccessFlags | null;
  /** True when any model offers ZDR, false when none does, undefined when unknown. */
  zdr?: boolean;
  /** Unique hosting country codes across the provider's models. */
  countries?: readonly string[];
  className?: string;
}) {
  const showAccess = access !== undefined;
  if (!website && !showAccess) return null;
  return (
    <dl className={cn("divide-y divide-border/70 text-sm", className)}>
      {website && (
        <SpecRow icon={Globe} label="Website">
          <a
            className="inline-flex min-w-0 items-center gap-1 text-foreground underline-offset-4 hover:underline"
            href={website.url}
            rel="noreferrer"
            target="_blank"
          >
            <span className="truncate">{website.hostname}</span>
            <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          </a>
        </SpecRow>
      )}
      {showAccess && (
        <>
          <SpecRow icon={MapPin} label="Hosted in">
            {countries && countries.length > 0 ? (
              <span className="-mr-1.5 flex items-center">
                <TooltipProvider delay={100}>
                  {countries.map((code) => (
                    <Tooltip key={code}>
                      <TooltipTrigger
                        render={
                          <button
                            aria-label={getCountryName(code)}
                            className="grid size-7 cursor-default place-items-center rounded-full text-base leading-none select-none hover:bg-muted focus-visible:ring-1 focus-visible:ring-ring"
                            type="button"
                          />
                        }
                      >
                        {countryCodeToFlag(code)}
                      </TooltipTrigger>
                      <TooltipContent side="top">{getCountryName(code)}</TooltipContent>
                    </Tooltip>
                  ))}
                </TooltipProvider>
              </span>
            ) : (
              <SpecText
                value={{
                  text: NOT_VERIFIED,
                  tone: "unknown",
                  hint: "No published hosting region.",
                }}
              />
            )}
          </SpecRow>
          <SpecRow icon={CreditCard} label="Credit card">
            <SpecText value={cardSpec(access?.cardRequired)} />
          </SpecRow>
          <SpecRow icon={ShieldCheck} label="Zero data retention">
            <SpecText value={zdrSpec(zdr)} />
          </SpecRow>
          <SpecRow icon={BriefcaseBusiness} label="Commercial use">
            <SpecText value={commercialSpec(access?.commercialUse)} />
          </SpecRow>
        </>
      )}
    </dl>
  );
}
