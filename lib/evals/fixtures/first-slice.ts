// The good case, and the base the failing cases change one thing in:
// one product launch, one verified evidence, one card.
import type { Card, Evidence, Job, Task } from "../../contracts";

export type Fixture = {
  job: Job;
  tasks: Task[];
  evidence: Evidence[];
  cards: Card[];
};

export const job: Job = {
  id: "job_first_slice",
  domain: "acme.example",
  year: 2026,
  stage: "done",
  deadline: "2026-12-18T12:10:00Z",
  remainingCredits: 40,
  result: "complete",
};

export const task: Task = {
  id: "task_product_1",
  jobId: job.id,
  agent: "product",
  question: "What did Acme launch in 2026?",
  parentTaskId: null,
  status: "done",
  checkpoint: null,
  proposedLeads: [],
};

export const launchEvidence: Evidence = {
  id: "ev_launch",
  taskId: task.id,
  claim: "Acme launched Batch API.",
  eventDate: "2026-03-14",
  sourceUrl: "https://acme.example/changelog/batch-api",
  quote: "Today we are launching Batch API: send up to 10,000 URLs per job.",
  screenshotRef: null,
  retrievedAt: "2026-12-18T12:03:00Z",
  confidence: 0.9,
  verificationStatus: "verified",
};

export const launchCard: Card = {
  jobId: job.id,
  headline: "Batch API shipped",
  copy: "In March you launched Batch API. 10,000 URLs per job, because one at a time was too relaxing.",
  evidenceIds: [launchEvidence.id],
};

export const firstSlice: Fixture = {
  job,
  tasks: [task],
  evidence: [launchEvidence],
  cards: [launchCard],
};
