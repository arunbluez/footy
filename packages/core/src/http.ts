import { USER_AGENT } from "./constants.js";
import { NetworkError, RateLimitedError } from "./errors.js";

export interface FetchJsonOptions {
  /** Identifies the upstream in error messages (e.g. "ESPN"). */
  source: string;
  headers?: Record<string, string>;
  /** Per-attempt timeout in millis. */
  timeoutMs?: number;
  /** Max retry attempts on transient failures (network / 5xx). */
  retries?: number;
  /** Injectable fetch for tests. Defaults to global fetch. */
  fetchImpl?: typeof fetch;
  /** Injectable sleep for tests. */
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * Fetch and parse JSON with the etiquette the PRD (§8.4) requires:
 * a project-identifying User-Agent, per-attempt timeouts, exponential backoff
 * on transient errors, and immediate surfacing (no retry storm) on 403/429 —
 * those become a friendly RateLimitedError suggesting the API-Football adapter.
 */
export async function fetchJson<T = unknown>(url: string, opts: FetchJsonOptions): Promise<T> {
  const {
    source,
    headers = {},
    timeoutMs = 8_000,
    retries = 3,
    fetchImpl = fetch,
    sleep = defaultSleep,
  } = opts;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(backoffMs(attempt));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        headers: { "user-agent": USER_AGENT, accept: "application/json", ...headers },
        signal: controller.signal,
      });

      // Block signals: do not hammer. Surface immediately (PRD §8.4).
      if (res.status === 403 || res.status === 429) {
        throw new RateLimitedError(source);
      }
      // Retry server errors with backoff.
      if (res.status >= 500) {
        lastErr = new NetworkError(source, `HTTP ${res.status}`);
        continue;
      }
      if (!res.ok) {
        throw new NetworkError(source, `HTTP ${res.status}`);
      }
      return (await res.json()) as T;
    } catch (err) {
      if (err instanceof RateLimitedError) throw err; // never retry a block
      lastErr = normalizeFetchError(err, source);
      // Retry transient network/abort errors; fall through to next attempt.
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr instanceof Error ? lastErr : new NetworkError(source);
}

/** Exponential backoff: 500ms, 1s, 2s, 4s… capped. */
function backoffMs(attempt: number): number {
  return Math.min(500 * 2 ** (attempt - 1), 8_000);
}

function normalizeFetchError(err: unknown, source: string): Error {
  if (err instanceof NetworkError || err instanceof RateLimitedError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  if (err instanceof Error && err.name === "AbortError") {
    return new NetworkError(source, "request timed out");
  }
  return new NetworkError(source, msg);
}
