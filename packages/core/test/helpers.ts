import { readFileSync, mkdtempSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";

const here = dirname(fileURLToPath(import.meta.url));

/** Read a fixture file from test/fixtures. */
export function fixture(name: string): unknown {
  return JSON.parse(readFileSync(join(here, "fixtures", name), "utf8"));
}

/** Build a fetch stub that returns `body` as JSON with the given status. */
export function stubFetch(body: unknown, status = 200): typeof fetch {
  const impl = async (): Promise<Response> =>
    ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    }) as unknown as Response;
  return impl as unknown as typeof fetch;
}

/** A fetch stub that records calls and returns a fixture. */
export function recordingFetch(body: unknown): { fetch: typeof fetch; calls: string[] } {
  const calls: string[] = [];
  const impl = async (url: string | URL | Request): Promise<Response> => {
    calls.push(String(url));
    return {
      ok: true,
      status: 200,
      json: async () => body,
    } as unknown as Response;
  };
  return { fetch: impl as unknown as typeof fetch, calls };
}

/** A throwaway XDG_CONFIG_HOME so config/cache/quota writes are isolated. */
export function tempEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const dir = mkdtempSync(join(tmpdir(), "footy-test-"));
  return { XDG_CONFIG_HOME: dir, ...extra } as NodeJS.ProcessEnv;
}
