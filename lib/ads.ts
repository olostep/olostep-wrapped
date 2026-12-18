import { z } from "zod";

// Ad Transparency concept: a domain's ads in Google's Ads Transparency Center,
// one platform per Olostep call (Web Object @olostep/google-ads-transparency,
// https://docs.olostep.com/features/structured-content/web-objects).
export const AD_PLATFORMS = [
  { id: "SEARCH", name: "Google Search" },
  { id: "YOUTUBE", name: "YouTube" },
  { id: "MAPS", name: "Google Maps" },
  { id: "PLAY", name: "Google Play" },
  { id: "SHOPPING", name: "Google Shopping" },
] as const;

export type AdPlatformId = (typeof AD_PLATFORMS)[number]["id"];

export type Ad = {
  id: string;
  advertiser: string;
  format: string;
  /** Our proxied preview of the ad (app/api/preview); null for most video ads. */
  image: string | null;
  days: number | null;
  firstShown: string | null;
  lastShown: string | null;
  /** The ad's page in the Ads Transparency Center. */
  details: string | null;
};

export type PlatformAds = {
  platform: AdPlatformId;
  name: string;
  total: number;
  ads: Ad[];
  error?: string;
};

export function adsUrl(domain: string, platform: AdPlatformId) {
  return `https://adstransparency.google.com/?region=US&domain=${encodeURIComponent(domain)}&platform=${platform}`;
}

const Scrape = z.object({
  result: z.object({ json_content: z.string().nullish() }),
  credits_consumed: z.number().nullish(),
});
const Page = z.object({
  total_results: z.number().nullish(),
  ads: z.array(z.unknown()).nullish(),
});
const RawAd = z.object({
  ad_creative_id: z.string(),
  advertiser: z.string().nullish(),
  format: z.string().nullish(),
  // Video ads have no image key, just a script preview link.
  image: z.unknown().optional(),
  details_link: z.unknown().optional(),
  total_days_shown: z.number().nullish(),
  first_shown: z.number().nullish(),
  last_shown: z.number().nullish(),
});

// Ad blockers block Google's ad archive host, so previews are served from our
// own domain through app/api/preview. Only archive images with a numeric id pass.
const ARCHIVE =
  /^https:\/\/tpc\.googlesyndication\.com\/archive\/simgad\/(\d{1,30})$/;
export const archiveUrl = (id: string) =>
  `https://tpc.googlesyndication.com/archive/simgad/${id}`;

function previewUrl(value: unknown) {
  const id = typeof value === "string" ? ARCHIVE.exec(value)?.[1] : undefined;
  return id ? `/api/preview/${id}` : null;
}

// Scraped data is untrusted: only https links reach an href.
function httpsUrl(value: unknown) {
  if (typeof value !== "string" || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === "https:" ? url.href : null;
}

const isoFromSeconds = (seconds: number | null | undefined) =>
  seconds ? new Date(seconds * 1000).toISOString() : null;

/** Decodes one Olostep scrape of an Ads Transparency page. */
export function decodeAds(raw: unknown) {
  const scrape = Scrape.parse(raw);
  if (!scrape.result.json_content) throw new Error("No ads data");
  const page = Page.parse(JSON.parse(scrape.result.json_content));
  const ads = (page.ads ?? []).flatMap((item): Ad[] => {
    const ad = RawAd.safeParse(item);
    if (!ad.success) return [];
    return [
      {
        id: ad.data.ad_creative_id,
        advertiser: ad.data.advertiser ?? "Unknown advertiser",
        format: ad.data.format ?? "ad",
        image: previewUrl(ad.data.image),
        days: ad.data.total_days_shown ?? null,
        firstShown: isoFromSeconds(ad.data.first_shown),
        lastShown: isoFromSeconds(ad.data.last_shown),
        details: httpsUrl(ad.data.details_link),
      },
    ];
  });
  return {
    total: page.total_results ?? ads.length,
    ads,
    credits: scrape.credits_consumed ?? 0,
  };
}
