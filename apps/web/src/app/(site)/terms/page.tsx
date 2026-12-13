import { LegalPage } from "@/components/legal-page";
import { pageMetadata } from "@/lib/seo";
import { termsData } from "@/lib/terms-data";

export const dynamic = "force-static";

const termsDescription =
  "The terms and conditions that apply to using Free Models, including trademark ownership and third-party liability notices.";

export const metadata = pageMetadata("Terms & Conditions", termsDescription, "/terms");

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms & Conditions"
      path="/terms"
      description={termsDescription}
      lastUpdated={termsData.lastUpdated}
      sections={termsData.sections}
    />
  );
}
