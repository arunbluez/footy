import { describe, it, expect, beforeEach } from "vitest";
import { createApiFootballAdapter } from "../src/adapters/api-football.js";
import { clearMemoryCache } from "../src/cache.js";
import { fixture, stubFetch, tempEnv } from "./helpers.js";

describe("API-Football adapter", () => {
  beforeEach(() => clearMemoryCache());

  it("is unavailable without a key", () => {
    const adapter = createApiFootballAdapter({ env: tempEnv() });
    expect(adapter.isAvailable()).toBe(false);
    expect(adapter.capabilities.events).toBe(true);
    expect(adapter.capabilities.requiresKey).toBe(true);
  });

  it("normalizes fixtures with scorers and cards", async () => {
    const env = tempEnv();
    const adapter = createApiFootballAdapter({
      key: "k",
      env,
      fetchImpl: stubFetch(fixture("api-football-fixtures.json")),
    });
    const matches = await adapter.getLive("wc");
    expect(matches).toHaveLength(1);
    const m = matches[0]!;
    expect(m.status).toBe("live");
    expect(m.minute).toBe(78);
    expect(m.home.name).toBe("Colombia");
    expect(m.home.score).toBe(1);
    const goal = (m.events ?? []).find((e) => e.type === "goal");
    expect(goal?.player).toBe("Luis Diaz");
    const card = (m.events ?? []).find((e) => e.type === "yellow");
    expect(card?.player).toBe("Granit Xhaka");
  });

  it("refuses politely once the daily quota is exhausted", async () => {
    const env = tempEnv();
    // Pre-fill the quota to the limit.
    const { quotaIncrement } = await import("../src/quota.js");
    for (let i = 0; i < 100; i++) quotaIncrement("apifootball", env);
    const adapter = createApiFootballAdapter({
      key: "k",
      env,
      fetchImpl: stubFetch(fixture("api-football-fixtures.json")),
    });
    await expect(adapter.getLive("wc")).rejects.toThrow(/quota/i);
  });
});
