// Topics of interest (TOPICS-OF-INTEREST.md). Add a line here and agents can
// file findings under it, the extraction model can pick it, and the page can
// label it. No database change needed. Pure: the UI imports it too.
export const TOPICS = {
  people: "Founders, key hires, departures, team growth, open roles",
  "product-launch": "New products and when they launched",
  "product-change":
    "New features, pricing and plan changes, redesigns, rebrands, shutdowns",
  partnership: "Partners, integrations and announced customers",
  event: "Conferences, talks, meetups, hackathons and demo days",
  advertising: "What the company advertised, where and when",
  "turning-point":
    "Leadership changes, disputes, inquiries, setbacks, reversals and comebacks",
  progress: "Anything else that shows progress: funding, press, awards",
} as const;
export type Topic = keyof typeof TOPICS;
export const TOPIC_IDS = Object.keys(TOPICS) as [Topic, ...Topic[]];
