import { ArrowDown, EyeOff } from "lucide-react";
import type { Metadata } from "next";

import { JsonLd } from "@/components/json-ld";
import { ModelExplorer } from "@/components/model-explorer";
import { PageBreadcrumbs } from "@/components/page-breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { toCatalogueModel } from "@/lib/catalogue-model";
import { getEntityHighlight } from "@/lib/entity-highlight";
import { getModels } from "@/lib/model-data";
import { formatBenchmarkScore, formatContext } from "@/lib/model-format";
import {
  isStealthModel,
  stealthBreadcrumbs,
  stealthDescription,
  stealthTitle,
} from "@/lib/page-content";
import { pageMetadata, stealthJsonLd } from "@/lib/seo";

export const dynamic = "force-static";

export async function generateMetadata(): Promise<Metadata> {
  const { models } = await getModels();
  const stealthModels = models.filter(isStealthModel);
  return pageMetadata(stealthTitle, stealthDescription(stealthModels), "/stealth");
}

export default async function StealthModelsPage() {
  const { models, githubStars } = await getModels();
  const stealthModels = models.filter(isStealthModel);
  const description = stealthDescription(stealthModels);
  const highlight = getEntityHighlight(stealthModels);
  const providerCount = new Set(stealthModels.flatMap((model) => model.providers)).size;
  const reasoning = stealthModels.filter((model) => model.supportsReasoning).length;
  const tools = stealthModels.filter((model) => model.supportsTools).length;

  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={stealthJsonLd(stealthModels, description)} />
      <SiteHeader modelCount={models.length} githubStars={githubStars} />
      <main id="top" tabIndex={-1}>
        <section className="container py-8 sm:py-12">
          <PageBreadcrumbs items={stealthBreadcrumbs} className="mb-10" />
          <div className="grid items-start gap-10 pb-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-16">
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-4 sm:gap-5">
                <div
                  aria-hidden="true"
                  className="flex size-14 shrink-0 items-center justify-center rounded-[14px] bg-card ring-1 ring-border/80 shadow-xs sm:size-16 sm:rounded-[16px] xl:size-20 xl:rounded-[20px]"
                >
                  <EyeOff className="size-7 text-muted-foreground sm:size-8 xl:size-9" />
                </div>
                <h1 className="min-w-0 font-heading text-4xl leading-[1.02] font-black tracking-[-0.055em] [overflow-wrap:anywhere] sm:text-5xl lg:text-6xl xl:text-7xl">
                  {stealthTitle}
                </h1>
              </div>
              <p
                data-page-description
                className="mt-5 max-w-xl text-lg leading-8 text-muted-foreground sm:mt-6"
              >
                {description}
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button
                  className="h-15 shrink-0 gap-4 px-6"
                  render={<a href="#models" />}
                  nativeButton={false}
                >
                  Explore {stealthModels.length} {stealthModels.length === 1 ? "model" : "models"}{" "}
                  <ArrowDown aria-hidden="true" />
                </Button>
                {highlight && (
                  <div className="flex w-fit min-w-[17rem] max-w-sm flex-wrap items-baseline gap-x-4 gap-y-2 rounded-2xl bg-card px-6 py-4">
                    <span className="text-sm text-muted-foreground">{highlight.label}</span>
                    <span className="text-lg font-semibold">
                      {highlight.unit === "tokens"
                        ? `${formatContext(highlight.value)} tokens`
                        : highlight.unit === "models"
                          ? `${highlight.value} ${highlight.value === 1 ? "model" : "models"}`
                          : formatBenchmarkScore(highlight.value)}
                    </span>
                  </div>
                )}
              </div>
            </div>
            <aside
              aria-label="Stealth models overview"
              className="overflow-hidden rounded-[24px] bg-card shadow-xs lg:col-start-2 lg:row-start-1"
            >
              <div className="p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border/70 pb-4">
                  <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                    <EyeOff className="size-4" aria-hidden="true" />
                    <span>Undisclosed publishers</span>
                  </p>
                </div>
                <dl className="mt-6 grid grid-cols-2 gap-x-5 gap-y-8">
                  {[
                    { label: "Stealth models", value: stealthModels.length },
                    { label: "API providers", value: providerCount },
                    { label: "With reasoning", value: reasoning },
                    { label: "With tool calling", value: tools },
                  ].map((stat) => (
                    <div key={stat.label} className="flex flex-col-reverse gap-2">
                      <dt className="text-sm text-muted-foreground">{stat.label}</dt>
                      <dd className="font-heading text-4xl font-black tracking-tight">
                        {stat.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </aside>
          </div>
        </section>
        <ModelExplorer
          models={stealthModels.map(toCatalogueModel)}
          collection={{ name: "Stealth" }}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
