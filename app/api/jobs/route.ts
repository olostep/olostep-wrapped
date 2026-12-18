import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env } from "../../../lib/env";
import { input, readJob, startJob } from "../../../lib/pipeline/store";

function guard(req: Request) {
  if (!env.PIPELINE_API_TOKEN || !env.OPENROUTER_API_KEY || !env.DATABASE_URL)
    return new Response(null, { status: 503 });
  const expected = Buffer.from("Bearer " + env.PIPELINE_API_TOKEN);
  const auth = Buffer.from(req.headers.get("authorization") ?? "");
  if (auth.length !== expected.length || !timingSafeEqual(auth, expected))
    return new Response(null, { status: 401 });
  return null;
}

export async function POST(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ error: "Invalid domain or year" }, { status: 400 });
  const id = await startJob(parsed.data);
  return Response.json(
    { id },
    { status: 202, headers: { Location: "/api/jobs?id=" + id } },
  );
}

export async function GET(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  const id = z.uuid().safeParse(new URL(req.url).searchParams.get("id"));
  if (!id.success) return new Response(null, { status: 400 });
  const job = await readJob(id.data);
  return Response.json(job, {
    status: job ? 200 : 404,
    headers: { "Cache-Control": "no-store" },
  });
}
