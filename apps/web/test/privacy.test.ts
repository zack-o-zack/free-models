import { describe, expect, mock, test } from "bun:test";

import { paragraphText } from "../src/lib/legal-section";
import { privacyData } from "../src/lib/privacy-data";
import { pageMetadata } from "../src/lib/seo";

mock.module("../src/lib/model-data", () => ({
  getModels: async () => ({ models: [], githubStars: 100 }),
}));

function sectionText(id: string): string {
  const section = privacyData.sections.find((s) => s.id === id);
  expect(section, `section ${id} should exist`).toBeDefined();
  return (section?.content ?? []).map(paragraphText).join(" ");
}

function sectionLinks(id: string): string[] {
  const section = privacyData.sections.find((s) => s.id === id);
  return (section?.content ?? []).flatMap((paragraph) =>
    typeof paragraph === "string"
      ? []
      : paragraph.flatMap((part) => (typeof part === "string" ? [] : [part.href])),
  );
}

describe("Privacy Policy content", () => {
  // The three disclosures from https://support.google.com/adsense/answer/1348695
  test("includes the disclosures AdSense asks for", () => {
    const advertising = sectionText("advertising");
    expect(advertising).toContain("Third party vendors, including Google, use cookies");
    expect(advertising).toContain("Google's use of advertising cookies");
    expect(advertising).toContain("opt out of personalized advertising");
  });

  test("links to the ad opt-out pages", () => {
    const links = sectionLinks("advertising");
    expect(links).toContain("https://adssettings.google.com");
    expect(links).toContain("https://www.aboutads.info/choices");
  });

  test("page metadata conforms to SEO requirements", () => {
    const meta = pageMetadata(
      "Privacy Policy",
      "How Free Models handles your information, including server logs, browser storage, Google AdSense cookies, and how to opt out of personalized ads.",
      "/privacy",
    );
    expect(meta.title).toEqual({ absolute: "Privacy Policy | Free Models" });
    expect((meta.description as string).length).toBeLessThanOrEqual(160);
  });

  test("sitemap includes /privacy", async () => {
    const sitemap = (await import("../src/app/sitemap")).default;
    const urls = (await sitemap()).map((item) => item.url);
    expect(urls.some((url) => url.endsWith("/privacy"))).toBe(true);
  });
});
