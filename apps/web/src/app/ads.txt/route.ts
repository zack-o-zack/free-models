import { adsenseClient, adsTxt } from "@/lib/adsense";

export const dynamic = "force-static";

export function GET(): Response {
  return new Response(adsTxt(adsenseClient()), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
