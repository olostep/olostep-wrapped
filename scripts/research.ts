import { setTimeout as delay } from "node:timers/promises";
import { initTracing } from "../lib/tracing";
import { prepare, runWorker } from "../lib/pipeline/worker";
import { input, startJob, readJob, closeStore } from "../lib/pipeline/store";
import { z } from "zod";

async function main() {
  const [domain, arg] = process.argv.slice(2);
  const resume = domain === "--resume";
  const data = input.safeParse({ domain, year: arg ? Number(arg) : undefined });
  if (resume ? !z.uuid().safeParse(arg).success : !data.success)
    throw new Error(
      "Usage: npm run research -- domain [year] or --resume job-id",
    );
  initTracing();
  await prepare();
  const id = resume ? String(arg) : await startJob(data.data);
  console.error("Research job", id);
  const controller = new AbortController();
  const running = runWorker(controller.signal, id);
  try {
    let previous = "";
    for (;;) {
      const job = await readJob(id);
      if (!job) throw new Error("Unknown job");
      if (job.stage !== previous) console.error(job.stage);
      previous = job.stage;
      if (job.result) {
        console.log(JSON.stringify(job, null, 2));
        return job.result === "failed" ? 1 : 0;
      }
      await delay(1500);
    }
  } finally {
    controller.abort();
    await running;
  }
}
main()
  .finally(closeStore)
  .then((code) => {
    process.exitCode = code;
  })
  .catch(() => {
    console.error(
      "Check domain [year] or --resume job-id, database and provider configuration.",
    );
    process.exitCode = 1;
  });
