import { siteConfig } from "./config";
import type { LegalSection } from "./legal-section";

const issuesUrl = `${siteConfig.links.github}/issues`;

export const privacyData = {
  lastUpdated: "December 13, 2026",
  sections: [
    {
      id: "overview",
      title: "1. Overview",
      content: [
        "This Privacy Policy tells you what information is processed when you use Free Models (“the Website”). It also tells you how advertising works on the Website and how you can control it.",
        "The Website has no accounts, sign-up forms, or newsletters. We do not ask for your name, email address, or other contact details.",
      ],
    },
    {
      id: "hosting",
      title: "2. Hosting and Server Logs",
      content: [
        "Cloudflare hosts the Website. When your browser requests a page, Cloudflare processes technical data such as your IP address, browser type, the requested URL, and the time of the request. We use these logs only to operate the Website, keep it secure, and fix errors.",
      ],
    },
    {
      id: "browser-storage",
      title: "3. Cookies and Browser Storage",
      content: [
        "The Website itself does not set cookies. It stores your light or dark theme choice in your browser's local storage. This value stays on your device, and we do not receive it.",
        "To show the star count of our GitHub repository, your browser sends a request to the GitHub API. GitHub processes that request under its own privacy policy.",
        "The advertising partners in the next section can set cookies.",
      ],
    },
    {
      id: "advertising",
      title: "4. Advertising",
      content: [
        "The Website shows ads from Google AdSense. These ads help pay for the Website.",
        "Third party vendors, including Google, use cookies to serve ads based on a user's prior visits to this website or other websites.",
        "Google's use of advertising cookies enables it and its partners to serve ads to users based on their visit to this site and/or other sites on the Internet.",
        [
          "Users may opt out of personalized advertising by visiting ",
          { href: "https://adssettings.google.com", label: "Ads Settings" },
          ". Alternatively, you can opt out of some third-party vendors' use of cookies for personalized advertising by visiting ",
          { href: "https://www.aboutads.info/choices", label: "www.aboutads.info" },
          ".",
        ],
        [
          "To learn how Google uses information from sites that use its services, read ",
          {
            href: "https://policies.google.com/technologies/partner-sites",
            label: "How Google uses information from sites or apps that use our services",
          },
          ".",
        ],
      ],
    },
    {
      id: "consent",
      title: "5. Consent in the EEA, the UK, and Switzerland",
      content: [
        "If you visit from the European Economic Area, the United Kingdom, or Switzerland, a consent message asks for your choice before personalized ads are shown. You can change your choice at any time from the privacy options in that message.",
      ],
    },
    {
      id: "third-party-sites",
      title: "6. Third-Party Websites",
      content: [
        "The Website links to model providers, publishers, and other third-party websites. Those websites have their own privacy policies. We do not control how they process your information.",
      ],
    },
    {
      id: "children",
      title: "7. Children",
      content: [
        "The Website is not directed at children under 13. We do not knowingly collect information from children.",
      ],
    },
    {
      id: "changes",
      title: "8. Changes to This Policy",
      content: [
        "We may update this Privacy Policy at any time. The date at the top shows the latest revision.",
      ],
    },
    {
      id: "contact",
      title: "9. Contact",
      content: [
        [
          "For questions about this Privacy Policy, open an issue on our ",
          { href: issuesUrl, label: "GitHub repository" },
          ".",
        ],
      ],
    },
  ] satisfies LegalSection[],
};
