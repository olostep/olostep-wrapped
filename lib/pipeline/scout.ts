// Scout: the story's first stage. Three quick checks in parallel (homepage,
// Google on the domain, Google on "<domain> alternatives"), then a fast model
// names the company and judges which candidates are real competitors.
import "server-only";
import { z } from "zod";
import { env } from "../env";
import { capture, google } from "../olostep";
import { generate } from "./model";
import type { State } from "./store";

const schema = z.object({
  company: z.string(),
  summary: z.string(),
  competitors: z.array(
    z.object({
      name: z.string(),
      domain: z.string(),
      reason: z.string(),
    }),
  ),
});
export type Scout = z.infer<typeof schema>;

export async function scout(job: State, signal: AbortSignal): Promise<Scout> {
  // Each check gets its own short budget: a slow homepage must not hold up the rest.
  const quick = AbortSignal.any([signal, AbortSignal.timeout(20000)]);
  const [home, about, alternatives] = await Promise.allSettled([
    capture(`https://${job.domain}/`, quick),
    google(job.domain, quick),
    google(job.domain + " alternatives", quick),
  ]);
  if (alternatives.status === "rejected" && about.status === "rejected")
    throw new Error("Google unavailable");
  const { value } = await generate(
    schema,
    "Name the company on the domain and summarize what it does in one sentence. From the search results, list up to 8 companies that directly compete with it: real products a buyer would compare it against, never listicle, review or directory sites, and never the company itself. domain is the competitor's bare homepage host (e.g. acme.com) when a result shows it, else an empty string. reason is under 12 words.",
    {
      domain: job.domain,
      homepage:
        home.status === "fulfilled" ? home.value.text.slice(0, 3000) : null,
      google: about.status === "fulfilled" ? about.value : [],
      alternatives:
        alternatives.status === "fulfilled" ? alternatives.value : [],
    },
    signal,
    "scout",
    env.OPENROUTER_FAST_MODEL,
  );
  const self = job.domain.replace(/^www\./, "");
  return {
    ...value,
    competitors: value.competitors
      .map((c) => ({
        ...c,
        domain: c.domain
          .toLowerCase()
          .replace(/^https?:\/\/(www\.)?/, "")
          .replace(/\/.*$/, ""),
      }))
      .filter((c) => c.name.trim() && c.domain !== self)
      .slice(0, 8),
  };
}
