import { z } from "zod";

import { AD_PLATFORMS, type PlatformAds } from "../../../lib/ads";
import { isPublicDomain, normalizeDomain } from "../../../lib/domain";
import { googleAds } from "../../../lib/olostep";

// Proof of concept for the Ad Transparency tab: one Olostep call per platform
// (30 credits each) inside the request, bounded like /api/slice.
const BUDGET_MS = 50_000;
const MAX_RUNNING = 5;
let running = 0;

const Body = z.object({ domain: z.string().max(253) });

/** POST { domain } -> its ads on each Google platform. */
export async function POST(request: Request): Promise<Response> {
  const body = Body.safeParse(await request.json().catch(() => null));
  const domain = normalizeDomain(body.success ? body.data.domain : "");
  if (!isPublicDomain(domain)) {
    return Response.json(
      { error: "Send { domain } with a public domain, like acme.com." },
      { status: 400 },
    );
  }
  if (running >= MAX_RUNNING) {
    return Response.json(
      { error: "Busy. Try again in a minute." },
      { status: 429, headers: { "Retry-After": "30" } },
    );
  }
  running++;
  try {
    const signal = AbortSignal.timeout(BUDGET_MS);
    const platforms = await Promise.all(
      AD_PLATFORMS.map(async ({ id, name }): Promise<PlatformAds> => {
        try {
          const { total, ads } = await googleAds(domain, id, signal);
          return { platform: id, name, total, ads };
        } catch {
          return {
            platform: id,
            name,
            total: 0,
            ads: [],
            error: "Couldn't load these ads.",
          };
        }
      }),
    );
    return Response.json({ domain, platforms });
  } finally {
    running--;
  }
}
