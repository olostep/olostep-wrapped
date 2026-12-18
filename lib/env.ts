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
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(
    `Invalid environment variables (see .env.example):\n${z.prettifyError(parsed.error)}`,
  );
}

export const env = parsed.data;
