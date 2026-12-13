import { activeAdsenseClient, adsenseScriptUrl } from "@/lib/adsense";

// Content pages only. The root 404 page sits outside this group, because AdSense
// does not allow ads on error pages.
export default function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      {activeAdsenseClient && (
        // A plain async script: React hoists it into <head>. next/script adds a
        // data-nscript attribute that AdSense warns about.
        <script async src={adsenseScriptUrl(activeAdsenseClient)} crossOrigin="anonymous" />
      )}
      {children}
    </>
  );
}
