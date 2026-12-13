import Link from "next/link";

import { JsonLd } from "@/components/json-ld";
import { PageBreadcrumbs } from "@/components/page-breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { type LegalParagraph, type LegalSection, paragraphText } from "@/lib/legal-section";
import { getModels } from "@/lib/model-data";
import { legalPageJsonLd } from "@/lib/seo";

interface LegalPageProps {
  title: string;
  path: string;
  description: string;
  lastUpdated: string;
  sections: readonly LegalSection[];
}

function Paragraph({ paragraph }: { paragraph: LegalParagraph }) {
  if (typeof paragraph === "string") return <p>{paragraph}</p>;
  return (
    <p>
      {paragraph.map((part) =>
        typeof part === "string" ? (
          part
        ) : (
          <a
            key={part.href}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
          >
            {part.label}
          </a>
        ),
      )}
    </p>
  );
}

export async function LegalPage({
  title,
  path,
  description,
  lastUpdated,
  sections,
}: LegalPageProps) {
  const { models, githubStars } = await getModels();

  const breadcrumbs = [
    { name: "Home", href: "/" },
    { name: title, href: path },
  ];

  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={legalPageJsonLd(title, path, description)} />
      <SiteHeader modelCount={models.length} githubStars={githubStars} />

      <main id="top" tabIndex={-1}>
        <section className="border-b border-border/70 bg-background py-8 sm:py-12">
          <div className="container max-w-3xl">
            <PageBreadcrumbs items={breadcrumbs} className="mb-4" />
            <h1 className="font-heading text-3xl font-black tracking-tight text-foreground sm:text-4xl">
              {title}
            </h1>
            <p data-page-description className="mt-3 text-sm text-muted-foreground sm:text-base">
              {description}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">Last updated: {lastUpdated}</p>
          </div>
        </section>

        <section className="py-10 sm:py-14">
          <div className="container max-w-3xl">
            <div className="space-y-8">
              {sections.map((sec) => (
                <section key={sec.id} id={sec.id} className="scroll-mt-24">
                  <h2 className="font-heading text-lg font-bold text-foreground sm:text-xl">
                    {sec.title}
                  </h2>
                  <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                    {sec.content.map((paragraph) => (
                      <Paragraph
                        key={`${sec.id}-${paragraphText(paragraph).slice(0, 24)}`}
                        paragraph={paragraph}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>

            <Link
              href="/"
              className="mt-10 inline-flex items-center text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Back to catalogue
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
