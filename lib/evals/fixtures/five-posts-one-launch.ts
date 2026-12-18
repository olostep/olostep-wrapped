// Fails noDuplicateLaunches: five people posted about one launch, and each
// post became its own card. It should be one card citing five sources.
import { firstSlice, job, launchEvidence, type Fixture } from "./first-slice";

const posts = ["ana", "ben", "chi", "dev", "eli"].map((author, i) => ({
  ...launchEvidence,
  id: `ev_post_${author}`,
  taskId: "task_social_1",
  claim: i % 2 === 0 ? "Acme launched Batch API." : "acme launched batch API!",
  sourceUrl: `https://x.com/${author}/status/${1000 + i}`,
}));

export const fivePostsOneLaunch: Fixture = {
  ...firstSlice,
  evidence: posts,
  cards: posts.map((post, i) => ({
    jobId: job.id,
    headline: `Launch number ${i + 1}`,
    copy: "You launched Batch API. Again, apparently.",
    evidenceIds: [post.id],
  })),
};
