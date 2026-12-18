// Fails cardHasVerifiedEvidence: the card's only evidence was never verified.
import { firstSlice, launchEvidence, type Fixture } from "./first-slice";

export const unverifiedEvidence: Fixture = {
  ...firstSlice,
  evidence: [{ ...launchEvidence, verificationStatus: "unverified" }],
};
