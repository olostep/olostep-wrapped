import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { input, readJob, startJob } from "../lib/pipeline/store";
import { prepare, runWorker } from "../lib/pipeline/worker";
import { env } from "../lib/env";

const host = "127.0.0.1:3100";
const page = readFileSync("scripts/local-research.html");
async function main() {
  if (
    env.NODE_ENV === "production" ||
    !new URL(env.DATABASE_URL).pathname.startsWith("/dev_")
  )
    throw Error("Requires a development database");
  await prepare();
  void runWorker(new AbortController().signal);
  async function handle(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    );
    if (req.headers.host !== host) return res.writeHead(403).end();
    try {
      const url = new URL(req.url ?? "/", "http://" + host);
      if (req.method === "GET" && url.pathname === "/")
        return res
          .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
          .end(page);
      if (url.pathname !== "/job" || req.headers["x-local-research"] !== "1")
        return res.writeHead(403).end();
      res.setHeader("Content-Type", "application/json");
      if (req.method === "POST" && req.headers.origin === "http://" + host) {
        const data = input.safeParse({
          domain: url.searchParams.get("domain"),
        });
        if (!data.success) return res.writeHead(400).end();
        return res
          .writeHead(202)
          .end(JSON.stringify({ id: await startJob(data.data) }));
      }
      const id = z.uuid().safeParse(url.searchParams.get("id"));
      if (req.method !== "GET" || !id.success) return res.writeHead(400).end();
      const job = await readJob(id.data);
      if (!job) return res.writeHead(404).end();
      return res.end(JSON.stringify(job));
    } catch {
      return res.writeHead(500).end();
    }
  }
  createServer((req, res) => {
    void handle(req, res);
  }).listen(3100, "127.0.0.1", () => console.log("http://" + host));
}
void main();
