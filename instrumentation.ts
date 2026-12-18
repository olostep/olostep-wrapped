// Validate env vars when the server starts, so a missing one fails at boot, not mid-request.
export async function register(): Promise<void> {
  const { env } = await import("./lib/env");
  // OpenTelemetry needs Node APIs. NEXT_RUNTIME is a build-time constant that
  // Next.js must see literally to keep this import out of the Edge bundle.
  // eslint-disable-next-line no-restricted-properties
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { initTracing } = await import("./lib/tracing");
    initTracing();
    if (env.PIPELINE_API_TOKEN && env.OPENROUTER_API_KEY && env.DATABASE_URL) {
      const globals = globalThis as { wrappedWorker?: Promise<void> };
      const { prepare, runWorker } = await import("./lib/pipeline/worker");
      if (!globals.wrappedWorker) {
        await prepare();
        globals.wrappedWorker = runWorker(new AbortController().signal);
      }
    }
  }
}
