// Validate env vars when the server starts, so a missing one fails at boot, not mid-request.
export async function register(): Promise<void> {
  await import("./lib/env");
}
