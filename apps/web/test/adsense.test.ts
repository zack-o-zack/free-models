import { describe, expect, test } from "bun:test";

import { adsenseClient, adsenseScriptUrl, adsTxt } from "../src/lib/adsense";

describe("AdSense config", () => {
  test("is off when the client ID is missing or blank", () => {
    expect(adsenseClient({})).toBeUndefined();
    expect(adsenseClient({ NEXT_PUBLIC_ADSENSE_CLIENT: "  " })).toBeUndefined();
    expect(adsTxt(undefined)).toBe("");
  });

  test("rejects a malformed client ID", () => {
    expect(() => adsenseClient({ NEXT_PUBLIC_ADSENSE_CLIENT: "pub-123" })).toThrow();
    expect(() => adsenseClient({ NEXT_PUBLIC_ADSENSE_CLIENT: "ca-pub-12x" })).toThrow();
  });

  test("builds the script URL and ads.txt record from the client ID", () => {
    const client = adsenseClient({ NEXT_PUBLIC_ADSENSE_CLIENT: " ca-pub-1234567890123456 " });
    expect(client).toBe("ca-pub-1234567890123456");
    expect(adsenseScriptUrl("ca-pub-1234567890123456")).toBe(
      "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456",
    );
    expect(adsTxt(client)).toBe("google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n");
  });
});
