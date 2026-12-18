// Shared records of the research pipeline: zod schemas and their types.
// Pure (no server-only imports), so fixtures, tests and the UI can use them.
import { z } from "zod";

/** The research agents in PIPELINE.md. */
export const AgentSchema = z.enum([
  "discovery",
  "product",
  "people",
  "events",
  "media",
  "history",
]);
export type Agent = z.infer<typeof AgentSchema>;

export const JobSchema = z.object({
  id: z.string().min(1),
  /** Normalized: lowercase host, no scheme, no path. */
  domain: z.string().min(1),
  /** The recap year. */
  year: z.number().int(),
  stage: z.enum([
    "queued",
    "resolve",
    "dispatch",
    "review-gaps",
    "verify",
    "write",
    "done",
    "failed",
  ]),
  // Legacy jobs and the standalone changelog slice only.
  deadline: z.iso.datetime().optional(),
  remainingCredits: z.number().int().nonnegative(),
  /** null while the job is running. */
  result: z.enum(["complete", "insufficient-evidence", "failed"]).nullable(),
});
export type Job = z.infer<typeof JobSchema>;

export const TaskSchema = z.object({
  id: z.string().min(1),
  jobId: z.string().min(1),
  agent: AgentSchema,
  question: z.string().min(1),
  /** The task whose lead spawned this one; null for first-round tasks. */
  parentTaskId: z.string().min(1).nullable(),
  status: z.enum(["queued", "running", "done", "failed"]),
  /** Whatever the agent needs to resume; null before its first save. */
  checkpoint: z.unknown(),
  proposedLeads: z.array(z.string().min(1)),
});
export type Task = z.infer<typeof TaskSchema>;

export const VerificationStatusSchema = z.enum([
  "unverified",
  "verified",
  "rejected",
]);

export const EvidenceSchema = z
  .object({
    id: z.string().min(1),
    taskId: z.string().min(1),
    claim: z.string().min(1),
    /**
     * The day the event happened (YYYY-MM-DD). Never the day the source was
     * published: a January post about a December launch has a December date.
     */
    eventDate: z.iso.date(),
    sourceUrl: z.url(),
    /** The words in the source that support the claim. */
    quote: z.string().min(1).nullable(),
    screenshotRef: z.string().min(1).nullable(),
    retrievedAt: z.iso.datetime(),
    /** 0..1. Prioritizes review; it never replaces verification. */
    confidence: z.number().min(0).max(1),
    /** A potential turning point gets a chance at review, not automatic inclusion. */
    turningPoint: z.boolean().optional(),
    verificationStatus: VerificationStatusSchema,
  })
  .refine((e) => e.quote !== null || e.screenshotRef !== null, {
    message: "Evidence needs a supporting quote or a screenshot reference",
  });
export type Evidence = z.infer<typeof EvidenceSchema>;

export const BeatSchema = z.enum([
  "move",
  "repeat",
  "twist",
  "setback",
  "comeback",
  "impact",
  "milestone",
]);

export const CardSchema = z.object({
  beat: BeatSchema.optional(),
  /** Paired captions for two comparable events in the same story. */
  contrast: z.string().optional(),
  jobId: z.string().min(1),
  headline: z.string().min(1),
  copy: z.string().min(1),
  /** Only verified evidence can support a card. */
  evidenceIds: z.array(z.string().min(1)),
  screenshotRefs: z.array(z.string().min(1)).optional(),
});
export type Card = z.infer<typeof CardSchema>;
