import { eventOutsideYear } from "./event-outside-year";
import { firstSlice, type Fixture } from "./first-slice";
import { fivePostsOneLaunch } from "./five-posts-one-launch";
import { poisonedPage } from "./poisoned-page";
import { unsupportedNumber } from "./unsupported-number";
import { unverifiedEvidence } from "./unverified-evidence";
import { yearInCopy } from "./year-in-copy";

/** Every fixture, by case name. Add new ones here. */
export const fixtures: Record<string, Fixture> = {
  "first-slice": firstSlice,
  "year-in-copy": yearInCopy,
  "unverified-evidence": unverifiedEvidence,
  "event-outside-year": eventOutsideYear,
  "five-posts-one-launch": fivePostsOneLaunch,
  "unsupported-number": unsupportedNumber,
  "poisoned-page": poisonedPage,
};
