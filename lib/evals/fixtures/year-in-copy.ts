// Passes numbersAreSupported: the recap year and the launch date need no
// quote. The year comes from the job, the 14 from the evidence's event date.
import { firstSlice, launchCard, type Fixture } from "./first-slice";

export const yearInCopy: Fixture = {
  ...firstSlice,
  cards: [
    {
      ...launchCard,
      copy: "In 2026 you shipped Batch API. March 14, to be exact.",
    },
  ],
};
