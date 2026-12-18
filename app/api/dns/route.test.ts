import { NextRequest } from "next/server";
import { expect, test } from "vitest";

import { GET } from "./route";

test("rejects input that is not a domain, without a lookup", async () => {
  const res = await GET(
    new NextRequest("http://localhost/api/dns?domain=not%20a%20domain"),
  );
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ ok: false, addresses: [] });
});
