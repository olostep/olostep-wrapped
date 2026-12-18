import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { connection } from "next/server";

import { type Version } from "../../../lib/domain";

const git = promisify(execFile);
let cached: { at: number; version: Promise<Version> } | undefined;

async function read(): Promise<Version> {
  // The server runs from a git checkout of the deployed commit (deploy/bootstrap.sh).
  const { stdout } = await git("git", ["log", "-1", "--format=%h%n%an"], {
    timeout: 3000,
  });
  const [hash = "", author = ""] = stdout.trim().split("\n");
  return { hash, author };
}

/** The commit this server runs. The page polls it and reloads when it changes. */
export async function GET(): Promise<Response> {
  await connection();
  // Cached so polling tabs don't spawn a git process each.
  if (!cached || Date.now() - cached.at > 5000) {
    cached = { at: Date.now(), version: read() };
  }
  try {
    return Response.json(await cached.version, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
