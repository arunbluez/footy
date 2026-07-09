import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { cacheDir } from "./config.js";

/**
 * Two-tier cache: an in-process memory map (fast path within one command / one
 * watch loop) backed by a JSON disk cache under `~/.footy/cache/` (survives
 * across invocations). TTLs come from the caller per PRD §9.
 */

interface CacheEntry<T> {
  /** Epoch millis when the value was stored. */
  storedAt: number;
  /** TTL in millis; 0 means "immutable" (never expires — e.g. finished matches). */
  ttlMs: number;
  value: T;
}

export interface CacheReadResult<T> {
  value: T;
  /** Age of the entry in millis (for "stale (12 min old)" badges, PRD §10). */
  ageMs: number;
  /** True if the entry is past its TTL but still returned as a fallback. */
  stale: boolean;
}

/** TTL presets in millis (PRD §9). */
export const TTL = {
  live: 30_000,
  today: 5 * 60_000,
  future: 6 * 60 * 60_000,
  standings: 6 * 60 * 60_000,
  /** Finished matches are immutable. */
  immutable: 0,
} as const;

const memory = new Map<string, CacheEntry<unknown>>();

function keyToFile(key: string, env: NodeJS.ProcessEnv): string {
  const hash = createHash("sha1").update(key).digest("hex").slice(0, 16);
  return join(cacheDir(env), `${hash}.json`);
}

/**
 * Read a cached value. When `allowStale` is true (default) an expired entry is
 * still returned with `stale: true` so the CLI can show last-known data with an
 * age badge when the network is down. Returns undefined only when nothing is
 * cached at all.
 */
export function cacheGet<T>(
  key: string,
  opts: { allowStale?: boolean; env?: NodeJS.ProcessEnv } = {},
): CacheReadResult<T> | undefined {
  const env = opts.env ?? process.env;
  const allowStale = opts.allowStale ?? true;
  const now = Date.now();

  const entry = (memory.get(key) as CacheEntry<T> | undefined) ?? readDisk<T>(key, env);
  if (!entry) return undefined;

  const ageMs = now - entry.storedAt;
  const expired = entry.ttlMs !== 0 && ageMs > entry.ttlMs;
  if (expired && !allowStale) return undefined;
  return { value: entry.value, ageMs, stale: expired };
}

/** Return a value only if it is fresh (not past TTL). */
export function cacheGetFresh<T>(key: string, env: NodeJS.ProcessEnv = process.env): T | undefined {
  const res = cacheGet<T>(key, { allowStale: false, env });
  return res && !res.stale ? res.value : undefined;
}

export function cacheSet<T>(
  key: string,
  value: T,
  ttlMs: number,
  env: NodeJS.ProcessEnv = process.env,
): void {
  const entry: CacheEntry<T> = { storedAt: Date.now(), ttlMs, value };
  memory.set(key, entry);
  try {
    mkdirSync(cacheDir(env), { recursive: true });
    writeFileSync(keyToFile(key, env), JSON.stringify(entry), "utf8");
  } catch {
    // Disk cache is best-effort; memory cache still serves this process.
  }
}

/** Clear the in-memory tier. Primarily for tests. */
export function clearMemoryCache(): void {
  memory.clear();
}

function readDisk<T>(key: string, env: NodeJS.ProcessEnv): CacheEntry<T> | undefined {
  const file = keyToFile(key, env);
  if (!existsSync(file)) return undefined;
  try {
    const entry = JSON.parse(readFileSync(file, "utf8")) as CacheEntry<T>;
    memory.set(key, entry); // promote to memory tier
    return entry;
  } catch {
    return undefined;
  }
}
