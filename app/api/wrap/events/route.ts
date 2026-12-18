import { z } from "zod";
import { env } from "../../../../lib/env";
import { subscribe } from "../../../../lib/pipeline/board";
import { readJob } from "../../../../lib/pipeline/store";

/**
 * GET ?id=<job> -> Server-Sent Events: one message per change to the job's
 * company board (a finding, an agent run, the job's stage), straight from
 * Postgres NOTIFY. Messages carry ids only; refetch GET /api/wrap for data.
 */
export async function GET(request: Request) {
  if (!env.DATABASE_URL) return new Response(null, { status: 503 });
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return new Response(null, { status: 400 });
  const job = await readJob(id.data);
  if (!job) return new Response(null, { status: 404 });
  const encoder = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          stop();
        }
      };
      const unsubscribe = subscribe(job.domain, job.year, (event) =>
        write(`data: ${JSON.stringify(event)}\n\n`),
      );
      // Keeps proxies from closing a quiet stream.
      const ping = setInterval(() => write(": ping\n\n"), 25_000);
      stop = () => {
        unsubscribe();
        clearInterval(ping);
      };
      request.signal.addEventListener("abort", () => {
        stop();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
      write("retry: 3000\n\n");
    },
    cancel() {
      stop();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
    },
  });
}
