"use client";

import { Bot, BrainCircuit, Code2, EyeOff, Gauge, Layers, Ruler, Server } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type MouseEvent, memo } from "react";

import { AccessTermIcons } from "@/components/access-term-pills";
import { BenchmarkMetric, ModalityMetric } from "@/components/benchmark-metric";
import { BrandImage } from "@/components/brand-image";
import { DesignArenaPopover } from "@/components/design-arena-popover";
import { ProviderBadge } from "@/components/provider-badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { entityHref, publisherSlug } from "@/lib/catalogue-entities";
import { getModelCardDetails } from "@/lib/model-card-details";
import { formatBenchmarkScore, formatContext, modelDisplayName } from "@/lib/model-format";
import { getProviderFundingLabel } from "@/lib/model-funding";
import { modelHref } from "@/lib/model-path";
import { topicHashtag, visibleTopics } from "@/lib/model-topics";
import type { CatalogueModel } from "@/lib/model-types";
import { modelAccessHighlights } from "@/lib/provider-access";
import { publisherFaviconUrl } from "@/lib/provider-logos";

function initials(value: string): string {
  return value
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export const ModelCard = memo(function ModelCard({ model }: { model: CatalogueModel }) {
  const router = useRouter();
  const publisher = publisherSlug(model);
  const href = modelHref(model.id);
  const providerLogoUrl = publisherFaviconUrl(model.id.split("/")[0]);
  const displayName = modelDisplayName(model);
  const details = getModelCardDetails(model);
  const topics = visibleTopics(model.topics, 3);

  function handleCardClick(event: MouseEvent<HTMLDivElement>) {
    if (
      (event.target as HTMLElement).closest(
        'a, button, [role="dialog"], [data-slot="popover-content"], [data-slot="tooltip-content"]',
      )
    ) {
      return;
    }
    router.push(href);
  }
  const modelNameSize =
    displayName.length > 42
      ? "text-sm sm:text-base"
      : displayName.length > 30
        ? "text-base"
        : "text-lg";

  return (
    <Card className="model-catalogue-card cursor-pointer bg-background" onClick={handleCardClick}>
      <CardHeader>
        <div className="flex min-w-0 items-start gap-4">
          <Avatar className="rounded-[10px] bg-card ring-1 ring-foreground/10" size="lg">
            {model.isStealth ? (
              <AvatarFallback className="bg-muted/40 font-heading text-muted-foreground">
                <EyeOff className="size-5" aria-hidden="true" />
              </AvatarFallback>
            ) : (
              <>
                {providerLogoUrl && (
                  <BrandImage
                    alt={`${model.author} logo`}
                    className="object-contain p-0.5 sm:p-1"
                    src={providerLogoUrl}
                  />
                )}
                <AvatarFallback className="bg-card font-heading font-bold text-foreground">
                  {initials(model.author)}
                </AvatarFallback>
              </>
            )}
          </Avatar>
          <div className="min-w-0 flex-1">
            {topics.shown.length > 0 && (
              <p className="mb-1 flex flex-wrap gap-x-2 text-xs font-medium text-muted-foreground/80">
                {topics.shown.map((topic) => (
                  <span key={topic}>{topicHashtag(topic)}</span>
                ))}
                {topics.hidden > 0 && <span>+{topics.hidden} more</span>}
              </p>
            )}
            <CardTitle
              className={`flex flex-wrap items-center gap-2 font-extrabold tracking-[-0.025em] ${modelNameSize}`}
            >
              <Link
                className="line-clamp-2 min-w-0 max-w-full leading-tight"
                href={href}
                prefetch={false}
              >
                {displayName}
              </Link>
              {model.isStealth && (
                <Badge className="shrink-0" variant="secondary">
                  <EyeOff /> Stealth
                </Badge>
              )}
              <ModalityMetric input={model.inputModalities} output={model.outputModalities} />
            </CardTitle>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
              {publisher ? (
                <>
                  <Link
                    href={entityHref("publishers", publisher)}
                    aria-label={`${model.author} publisher`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {model.author}
                  </Link>
                  <span aria-hidden="true" className="h-3 w-px shrink-0 bg-border" />
                </>
              ) : model.isStealth ? (
                <>
                  <span className="font-medium text-muted-foreground">Anonymous</span>
                  <span aria-hidden="true" className="h-3 w-px shrink-0 bg-border" />
                </>
              ) : null}
              <span className="flex flex-wrap items-center gap-x-4 gap-y-2 font-medium">
                <BenchmarkMetric
                  icon={Server}
                  label="Providers offering this model for free"
                  value={String(model.providers.length)}
                />
                {model.contextLength > 0 && (
                  <BenchmarkMetric
                    icon={Gauge}
                    label="Context window"
                    value={formatContext(model.contextLength)}
                  />
                )}
                {details.embeddingDimensions && (
                  <BenchmarkMetric
                    icon={Ruler}
                    label="Embedding dimensions"
                    value={details.embeddingDimensions}
                  />
                )}
                {details.outputs && (
                  <BenchmarkMetric
                    icon={Layers}
                    label="Output modalities"
                    value={details.outputs}
                  />
                )}
                {model.intelligenceScore !== null && (
                  <BenchmarkMetric
                    icon={BrainCircuit}
                    label="Artificial Analysis Intelligence Index"
                    value={formatBenchmarkScore(model.intelligenceScore)}
                  />
                )}
                {model.codingScore !== null && (
                  <BenchmarkMetric
                    icon={Code2}
                    label="Artificial Analysis Coding Index"
                    value={formatBenchmarkScore(model.codingScore)}
                  />
                )}
                {model.agenticScore !== null && (
                  <BenchmarkMetric
                    icon={Bot}
                    label="Artificial Analysis Agentic Index"
                    value={formatBenchmarkScore(model.agenticScore)}
                  />
                )}
                <DesignArenaPopover benchmarks={model.designArena} />
              </span>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="line-clamp-2 max-w-4xl text-[15px] leading-6 text-muted-foreground">
          {model.description}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {model.providers.map((provider) => (
            <ProviderBadge
              key={provider}
              href={entityHref("providers", provider)}
              iconOnly
              names={model.providerNames}
              docs={model.providerDocs[provider]}
              provider={provider}
              fundingLabel={getProviderFundingLabel(model.connections, provider)}
            />
          ))}
          <AccessTermIcons
            access={modelAccessHighlights(model)}
            className="ml-auto"
            countries={details.countries}
            zdr={details.zdr}
          />
        </div>
      </CardContent>
    </Card>
  );
});
