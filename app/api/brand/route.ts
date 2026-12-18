import type { NextRequest } from "next/server";

import { getBrand } from "../../../lib/brand";
import { isPublicDomain, normalizeDomain } from "../../../lib/domain";

/** Fast branding for a domain: name, colours, logo, icon, share image. */
export async function GET(request: NextRequest): Promise<Response> {
  const domain = normalizeDomain(
    request.nextUrl.searchParams.get("domain") ?? "",
  );
  if (!isPublicDomain(domain))
    return Response.json({ error: "Not a domain" }, { status: 400 });
  try {
    const brand = await getBrand(domain);
    return Response.json(brand, {
      headers: { "Cache-Control": "public, max-age=3600" },
    });
  } catch {
    return Response.json({ error: "No brand" }, { status: 502 });
  }
}
