import { archiveUrl } from "../../../../lib/ads";

const IMAGE = /^image\/(png|jpeg|gif|webp)$/;

// One ad preview from Google's ad archive, served from our domain because ad
// blockers block the archive host.
// shortcut: no server cache or retries, browsers cache each image for a week; add a cache in Caddy if traffic grows.
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/preview/[id]">,
): Promise<Response> {
  const { id } = await ctx.params;
  if (!/^\d{1,30}$/.test(id)) return new Response(null, { status: 400 });
  const upstream = await fetch(archiveUrl(id), {
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  const type = upstream?.headers.get("content-type") ?? "";
  // Raster images only: an SVG served from our origin could run script.
  if (!upstream?.ok || !upstream.body || !IMAGE.test(type)) {
    await upstream?.body?.cancel();
    return new Response(null, { status: 502 });
  }
  return new Response(upstream.body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=604800, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
