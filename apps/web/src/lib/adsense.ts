import { isIndexable } from "./seo";

const CLIENT_PATTERN = /^ca-pub-\d+$/;

// Google's certification authority ID for AdSense, used in every ads.txt record.
const GOOGLE_CERTIFICATION_ID = "f08c47fec0942fa0";

/**
 * Returns the AdSense client ID (`ca-pub-…`) from `NEXT_PUBLIC_ADSENSE_CLIENT`,
 * or `undefined` when it is missing. Throws on a malformed value so a typo
 * fails the build instead of shipping a site without ads.
 */
export function adsenseClient(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  const client = env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim();
  if (!client) return undefined;
  if (!CLIENT_PATTERN.test(client)) {
    throw new Error("NEXT_PUBLIC_ADSENSE_CLIENT must look like ca-pub-1234567890123456.");
  }
  return client;
}

/** The client ID to load ads with: set only on indexable production builds. */
export const activeAdsenseClient = isIndexable ? adsenseClient() : undefined;

export function adsenseScriptUrl(client: string): string {
  return `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`;
}

export function adsTxt(client: string | undefined): string {
  if (!client) return "";
  const publisherId = client.slice("ca-".length);
  return `google.com, ${publisherId}, DIRECT, ${GOOGLE_CERTIFICATION_ID}\n`;
}
