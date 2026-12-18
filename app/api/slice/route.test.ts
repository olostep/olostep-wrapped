import { expect, test, vi } from "vitest";

import { POST } from "./route";

const runSlice = vi.hoisted(() =>
  vi.fn((domain: string, year: number) =>
    Promise.resolve({ domain, year, pathUsed: "/changelog" }),
  ),
);
vi.mock("../../../lib/slice", () => ({ runSlice }));

const post = (body: unknown) =>
  POST(
    new Request("http://localhost/api/slice", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

test("rejects anything that is not a public domain, without running", async () => {
  const bad = [
    "not json",
    {},
    { domain: 42 },
    { domain: "localhost" },
    { domain: "127.0.0.1" },
    { domain: "http://169.254.169.254/latest" },
    { domain: "[::1]" },
    { domain: "db.internal" },
    { domain: "printer.local" },
    { domain: "acme" },
    { domain: "acme.com:8080" },
    { domain: "user@acme.com" },
  ];
  for (const body of bad) {
    expect((await post(body)).status, JSON.stringify(body)).toBe(400);
  }
  expect(runSlice).not.toHaveBeenCalled();
});

test("normalizes the domain and runs the slice for the current year", async () => {
  const res = await post({ domain: "https://www.Acme.com/pricing" });
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({
    domain: "acme.com",
    year: new Date().getUTCFullYear(),
  });
  expect(runSlice).toHaveBeenCalledExactlyOnceWith(
    "acme.com",
    new Date().getUTCFullYear(),
    { budgetMs: 50_000, maxPages: 3 },
  );
});
