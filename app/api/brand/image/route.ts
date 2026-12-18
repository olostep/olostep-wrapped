import type { NextRequest } from "next/server";

import { fetchPublic } from "../../../../lib/brand";

/**
 * Same-origin copy of a public brand image (logo, icon, share card), so the page
 * can sample its colours on a canvas and use it as a CSS mask.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const url = request.nextUrl.searchParams.get("u") ?? "";
  try {
    const image = await fetchPublic(url, 5000, "image/*", 3_000_000);
    const type = image?.type.split(";")[0]?.trim().toLowerCase() ?? "";
    if (!image || !type.startsWith("image/"))
      return new Response(null, { status: 404 });
    return new Response(Buffer.from(image.body), {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=86400, immutable",
        "X-Content-Type-Options": "nosniff",
        // An SVG opened on its own must not run anything on our origin.
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
