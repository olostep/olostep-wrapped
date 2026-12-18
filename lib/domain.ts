// Shared by the domain field (browser) and the DNS route (server).

/** Strips scheme, www, path and trailing dot: "https://www.Acme.com/x" -> "acme.com". */
export function normalizeDomain(value: string) {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split(/[/?#]/)[0]
      ?.replace(/\.$/, "") ?? ""
  );
}

export function isDomain(value: string) {
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(
    value,
  );
}

/** Response of GET /api/dns. */
export type DnsResult = { ok: boolean; addresses: string[] };
