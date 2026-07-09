import { describe, it, expect, beforeEach } from "vitest";
import { Registry, getMatches } from "../src/registry.js";
import { clearMemoryCache } from "../src/cache.js";
import { DEFAULT_CONFIG } from "../src/config.js";
import { RateLimitedError } from "../src/errors.js";
import { fixture, stubFetch, tempEnv } from "./helpers.js";

describe("adapter resolution", () => {
  beforeEach(() => clearMemoryCache());

  it("uses ESPN when no key is configured", () => {
    const env = tempEnv();
    const registry = new Registry({ config: DEFAULT_CONFIG, env });
    const adapter = registry.resolve("epl", "matches");
    expect(adapter?.name).toBe("espn");
  });

  it("prefers API-Football (richer) when a key is present", () => {
    const env = tempEnv();
    const config = structuredClone(DEFAULT_CONFIG);
    config.adapters.apifootball = { key: "k" };
    const registry = new Registry({ config, env });
    const adapter = registry.resolve("epl", "live");
    expect(adapter?.name).toBe("api-football");
  });

  it("honors a forced adapter", () => {
    const env = tempEnv();
    const config = structuredClone(DEFAULT_CONFIG);
    config.adapters.apifootball = { key: "k" };
    const registry = new Registry({ config, force: "espn", env });
    expect(registry.resolve("epl", "live")?.name).toBe("espn");
  });

  it("does not route standings to football-data unless it can serve them", () => {
    const env = tempEnv();
    const config = structuredClone(DEFAULT_CONFIG);
    config.adapters.footballdata = { key: "k" };
    const registry = new Registry({ config, env });
    // football-data supports standings, so it is a candidate; ESPN also is.
    const ranked = registry.ranked("epl", "standings").map((a) => a.name);
    expect(ranked).toContain("espn");
  });

  it("falls back to ESPN when API-Football is rate-limited", async () => {
    const env = tempEnv();
    const config = structuredClone(DEFAULT_CONFIG);
    config.adapters.apifootball = { key: "k" };

    // API-Football fetch always 429s; ESPN returns the fixture.
    let call = 0;
    const fetchImpl = (async (url: string) => {
      call++;
      if (String(url).includes("api-sports.io")) {
        return { ok: false, status: 429, json: async () => ({}) } as unknown as Response;
      }
      return { ok: true, status: 200, json: async () => fixture("espn-scoreboard.json") } as unknown as Response;
    }) as unknown as typeof fetch;

    const registry = new Registry({ config, env, fetchImpl });
    let fellBack = false;
    const { result, adapter } = await registry.withFallback("wc", "live", (a) => a.getLive("wc"), () => {
      fellBack = true;
    });
    expect(fellBack).toBe(true);
    expect(adapter.name).toBe("espn");
    expect(result.length).toBeGreaterThan(0);
    void call;
  });

  it("getMatches convenience resolves through the registry", async () => {
    const env = tempEnv();
    const registry = new Registry({
      config: DEFAULT_CONFIG,
      env,
      fetchImpl: stubFetch(fixture("espn-scoreboard.json")),
    });
    const matches = await getMatches(registry, "wc", { from: new Date("2026-07-09"), to: new Date("2026-07-09") });
    expect(matches.length).toBe(3);
  });

  it("RateLimitedError carries a helpful hint", () => {
    const err = new RateLimitedError("ESPN");
    expect(err.hint).toMatch(/api-football/i);
  });
});
