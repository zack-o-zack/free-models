import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Manrope } from "next/font/google";

import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { adsenseClient, adsenseScriptUrl } from "@/lib/adsense";
import { siteConfig } from "@/lib/config";
import { homeTitle, isIndexable, siteUrl } from "@/lib/seo";

// Ads load only on indexable production builds, never on previews or localhost.
const adClient = isIndexable ? adsenseClient() : undefined;

import "./globals.css";

const bodyFont = Inter({
  variable: "--font-body",
  subsets: ["latin"],
  display: "swap",
});

const displayFont = Manrope({
  variable: "--font-display",
  subsets: ["latin"],
  display: "swap",
});

const codeFont = JetBrains_Mono({
  variable: "--font-code",
  preload: false,
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: homeTitle, template: "%s | Free Models" },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  openGraph: {
    siteName: siteConfig.name,
  },
  robots: isIndexable
    ? { index: true, follow: true, googleBot: { "max-image-preview": "large" } }
    : { index: false, follow: false },
  verification: {
    google: siteConfig.googleSiteVerification,
  },
  ...(adClient && { other: { "google-adsense-account": adClient } }),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${bodyFont.variable} ${displayFont.variable} ${codeFont.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        {adClient && (
          // A plain async script: React hoists it into <head>. next/script adds a
          // data-nscript attribute that AdSense warns about.
          <script async src={adsenseScriptUrl(adClient)} crossOrigin="anonymous" />
        )}
        <div id="site-top" aria-hidden="true" className="h-0 shrink-0" />
        <a
          href="#top"
          className="fixed top-3 left-3 z-50 -translate-y-24 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground focus:translate-y-0"
        >
          Skip to content
        </a>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          disableTransitionOnChange
          enableSystem
        >
          <TooltipProvider>{children}</TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
