import { LegalPage } from "@/components/legal-page";
import { privacyData } from "@/lib/privacy-data";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-static";

const privacyDescription =
  "How Free Models handles your information, including server logs, browser storage, Google AdSense cookies, and how to opt out of personalized ads.";

export const metadata = pageMetadata("Privacy Policy", privacyDescription, "/privacy");

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      path="/privacy"
      description={privacyDescription}
      lastUpdated={privacyData.lastUpdated}
      sections={privacyData.sections}
    />
  );
}
