import { afterEach, expect, test, vi } from "vitest";

import { GET } from "./route";

const get = (id: string) =>
  GET(new Request(`http://localhost/api/preview/${id}`), {
    params: Promise.resolve({ id }),
  });

afterEach(() => vi.restoreAllMocks());

test("rejects anything but a numeric archive id, without fetching", async () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  for (const id of ["abc", "1/../x", "1?x=2", "", "1".repeat(31)]) {
    expect((await get(id)).status).toBe(400);
  }
  expect(fetch).not.toHaveBeenCalled();
});

test("serves archive PNGs and refuses other content types", async () => {
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      new Response("png", { headers: { "Content-Type": "image/png" } }),
    )
    .mockResolvedValueOnce(
      new Response("<svg/>", { headers: { "Content-Type": "image/svg+xml" } }),
    );
  const ok = await get("5609008732625419127");
  expect(ok.status).toBe(200);
  expect(ok.headers.get("Content-Type")).toBe("image/png");
  expect(await ok.text()).toBe("png");
  expect(fetch.mock.calls[0]?.[0]).toBe(
    "https://tpc.googlesyndication.com/archive/simgad/5609008732625419127",
  );
  expect((await get("1")).status).toBe(502);
});
