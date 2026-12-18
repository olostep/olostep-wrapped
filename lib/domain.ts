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

const RESERVED_TLDS = new Set([
  "localhost",
  "local",
  "internal",
  "intranet",
  "lan",
  "home",
  "corp",
  "test",
  "example",
  "invalid",
  "onion",
  "arpa",
]);

/** A public hostname: a domain whose last label is a real-looking TLD. No IPs, no localhost. */
export function isPublicDomain(value: string) {
  const tld = value.split(".").at(-1) ?? "";
  return isDomain(value) && /^[a-z]{2,}$/.test(tld) && !RESERVED_TLDS.has(tld);
}

/** Response of GET /api/dns. */
export type DnsResult = { ok: boolean };

export type Version = { hash: string; author: string };
