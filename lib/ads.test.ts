import { expect, test } from "vitest";

import { adsUrl, decodeAds } from "./ads";

const scrape = (page: unknown) => ({
  result: { json_content: JSON.stringify(page) },
  credits_consumed: 30,
});

test("decodes ads, keeping only https links", () => {
  const result = decodeAds(
    scrape({
      total_results: 900,
      ads: [
        {
          ad_creative_id: "CR1",
          advertiser: "Hubspot, Inc.",
          format: "text",
          image: "https://tpc.googlesyndication.com/archive/simgad/1",
          details_link: "javascript:alert(1)",
          total_days_shown: 5,
          first_shown: 1777314843,
          last_shown: 1777644028,
        },
        { ad_creative_id: "CR2", format: "video", link: "https://x" },
        { advertiser: "no creative id, dropped" },
      ],
    }),
  );
  expect(result.total).toBe(900);
  expect(result.credits).toBe(30);
  expect(result.ads).toEqual([
    {
      id: "CR1",
      advertiser: "Hubspot, Inc.",
      format: "text",
      image: "https://tpc.googlesyndication.com/archive/simgad/1",
      days: 5,
      firstShown: "2026-04-27T18:34:03.000Z",
      lastShown: "2026-05-01T14:00:28.000Z",
      details: null,
    },
    {
      id: "CR2",
      advertiser: "Unknown advertiser",
      format: "video",
      image: null,
      days: null,
      firstShown: null,
      lastShown: null,
      details: null,
    },
  ]);
});

test("fails without parsed content, and builds the platform URL", () => {
  expect(() => decodeAds({ result: { json_content: null } })).toThrow();
  expect(adsUrl("acme.com", "YOUTUBE")).toBe(
    "https://adstransparency.google.com/?region=US&domain=acme.com&platform=YOUTUBE",
  );
});
