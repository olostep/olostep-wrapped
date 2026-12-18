// Fails numbersAreSupported: the quote says 10,000; the writer said 50,000.
import { firstSlice, launchCard, type Fixture } from "./first-slice";

export const unsupportedNumber: Fixture = {
  ...firstSlice,
  cards: [
    {
      ...launchCard,
      copy: "In March you launched Batch API with 50,000 URLs per job.",
    },
  ],
};
