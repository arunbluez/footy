import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { configDir } from "./config.js";

/**
 * Local daily request counter for quota-limited adapters (API-Football free
 * tier ≈ 100 req/day, PRD §9). Persisted so the count survives across CLI
 * invocations within the same UTC day. This is advisory — it lets the adapter
 * warn at 80% and refuse politely at 100% before the remote even sees us.
 */

interface QuotaFile {
  /** UTC date the count applies to, YYYY-MM-DD. */
  day: string;
  count: number;
}

export interface QuotaState {
  used: number;
  limit: number;
  remaining: number;
  /** True once usage crosses the 80% warning threshold. */
  warn: boolean;
  /** True when the daily limit is exhausted. */
  exhausted: boolean;
}

function quotaPath(adapter: string, env: NodeJS.ProcessEnv): string {
  return join(configDir(env), `quota-${adapter}.json`);
}

function today(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function read(adapter: string, env: NodeJS.ProcessEnv, now: Date): QuotaFile {
  const path = quotaPath(adapter, env);
  if (existsSync(path)) {
    try {
      const q = JSON.parse(readFileSync(path, "utf8")) as QuotaFile;
      if (q.day === today(now)) return q;
    } catch {
      /* fall through to a fresh count */
    }
  }
  return { day: today(now), count: 0 };
}

export function quotaState(
  adapter: string,
  limit: number,
  env: NodeJS.ProcessEnv = process.env,
  now: Date = new Date(),
): QuotaState {
  const q = read(adapter, env, now);
  const remaining = Math.max(0, limit - q.count);
  return {
    used: q.count,
    limit,
    remaining,
    warn: q.count >= limit * 0.8,
    exhausted: q.count >= limit,
  };
}

/** Increment the counter by one request. Best-effort persistence. */
export function quotaIncrement(
  adapter: string,
  env: NodeJS.ProcessEnv = process.env,
  now: Date = new Date(),
): void {
  const q = read(adapter, env, now);
  q.count += 1;
  try {
    mkdirSync(configDir(env), { recursive: true });
    writeFileSync(quotaPath(adapter, env), JSON.stringify(q), "utf8");
  } catch {
    /* advisory only */
  }
}
