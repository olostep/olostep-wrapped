import { Resolver } from "node:dns/promises";

import type { NextRequest } from "next/server";

import { type DnsResult, isDomain, normalizeDomain } from "../../../lib/domain";

// c-ares resolver, not dns.lookup: lookups don't queue on libuv's 4-thread pool under load.
const resolver = new Resolver({ timeout: 2000, tries: 2 });

/** Does the domain have an A record? Powers the light in the domain field. */
export async function GET(request: NextRequest): Promise<Response> {
  const domain = normalizeDomain(
    request.nextUrl.searchParams.get("domain") ?? "",
  );
  if (!isDomain(domain)) {
    return Response.json({ ok: false, addresses: [] } satisfies DnsResult, {
      status: 400,
    });
  }
  try {
    const addresses = await resolver.resolve4(domain);
    return Response.json(
      { ok: addresses.length > 0, addresses } satisfies DnsResult,
      { headers: { "Cache-Control": "public, max-age=300" } },
    );
  } catch {
    // No such domain, no A record, or a timeout: all mean "not live".
    return Response.json({ ok: false, addresses: [] } satisfies DnsResult);
  }
}
