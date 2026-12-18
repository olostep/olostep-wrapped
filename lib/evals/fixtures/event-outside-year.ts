// Fails cardEvidenceHasSource: the launch happened the year before the recap
// year, even though the page was retrieved (and maybe republished) in 2026.
import { firstSlice, launchEvidence, type Fixture } from "./first-slice";

export const eventOutsideYear: Fixture = {
  ...firstSlice,
  evidence: [{ ...launchEvidence, eventDate: "2025-11-30" }],
};
