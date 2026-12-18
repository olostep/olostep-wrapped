import "server-only";
import { setTimeout as delay } from "node:timers/promises";

class PermanentError extends Error {}

// Calls waiting on capacity share the task's absolute timeout.
export function provider(base: string, key: string, concurrency: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async function post<T>(
    path: string,
    body: unknown,
    signal: AbortSignal,
    decode: (value: unknown) => T,
  ): Promise<T> {
    if (active >= concurrency)
      await new Promise<void>((resolve) => waiting.push(resolve));
    else active++;
    try {
      for (let attempt = 0; ; attempt++) {
        signal.throwIfAborted();
        try {
          const response = await fetch(base + path, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${key}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
            signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
          });
          if (!response.ok) {
            await response.body?.cancel();
            if (
              response.status === 429 ||
              response.status === 408 ||
              response.status >= 500
            )
              throw new Error("Transient provider error");
            throw new PermanentError(`Provider HTTP ${response.status}`);
          }
          return decode(await response.json());
        } catch (error) {
          if (error instanceof PermanentError) throw error;
          if (attempt >= 1)
            throw new Error("Provider unavailable or invalid response");
          await delay(800 + Math.random() * 800, undefined, { signal });
        }
      }
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}
