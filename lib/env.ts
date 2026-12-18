// The only file that reads process.env (ESLint enforces it). The repo is public,
// so every secret comes from the environment, never from code.
//
// Add each variable here AND to .env.example. No .optional(); use one of:
//   required:       z.string().min(1)       (server refuses to start without it)
//   feature toggle: z.string().default("")  (empty = off, check with `if (env.X)`)
//   tuning knob:    z.coerce.number().default(3000)
import "server-only";
import { z } from "zod";

const EnvSchema = z.object({
  OLOSTEP_API_KEY: z.string().min(1),
  OPENROUTER_API_KEY: z.string().default(""),
  PIPELINE_API_TOKEN: z.string().default(""),
  OPENROUTER_MODEL: z.string().default("openai/gpt-4.1-mini"),
  // The first story stage (scout) needs speed over depth.
  OPENROUTER_FAST_MODEL: z.string().default("google/gemini-2.5-flash-lite"),
  // Postgres (see AGENTS.md). Required only by the research pipeline.
  DATABASE_URL: z.string().default(""),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  // Langfuse tracing (lib/tracing.ts). On only when both keys are set.
  LANGFUSE_PUBLIC_KEY: z.string().default(""),
  LANGFUSE_SECRET_KEY: z.string().default(""),
  LANGFUSE_BASE_URL: z.string().default("https://cloud.langfuse.com"),
  // "1" also records inputs and outputs (prompts, page content).
  LANGFUSE_CAPTURE_IO: z.string().default(""),
});

let parsed = EnvSchema.safeParse(process.env);
// `next build` loads route modules, and CI has no secrets (AGENTS.md), so only the running
// server enforces required vars: at build time, missing ones get a placeholder.
if (!parsed.success && process.env.NEXT_PHASE === "phase-production-build") {
  const missing = Object.fromEntries(
    parsed.error.issues.map((issue) => [
      String(issue.path[0]),
      "unset-at-build",
    ]),
  );
  parsed = EnvSchema.safeParse({ ...process.env, ...missing });
}
if (!parsed.success) {
  throw new Error(
    `Invalid environment variables (see .env.example):\n${z.prettifyError(parsed.error)}`,
  );
}

export const env = parsed.data;
