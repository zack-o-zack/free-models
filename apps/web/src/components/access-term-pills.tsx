"use client";

import { Ban, BriefcaseBusiness, CircleHelp, CreditCard } from "lucide-react";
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

/** Compact icons for model lists. Shows only verified terms. */
export function AccessTermIcons({
  access,
  className,
}: {
  access?: ProviderAccessFlags;
  className?: string;
}) {
  const terms = accessTerms(access).filter(({ tone }) => tone !== "unknown");
  if (terms.length === 0) return null;
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      {terms.map(({ key, label, tone, icon: Icon }) => (
        <span
          aria-label={label}
          className={cn("grid size-6 place-items-center rounded-full", iconToneClasses[tone])}
          key={key}
          role="img"
          title={label}
        >
          <Icon aria-hidden="true" className="size-3.5 stroke-[1.8]" />
        </span>
      ))}
    </span>
  );
}
