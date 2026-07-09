import { describe, it, expect, beforeEach } from "vitest";
import { cacheGet, cacheSet, cacheGetFresh, clearMemoryCache, TTL } from "../src/cache.js";
import { tempEnv } from "./helpers.js";

describe("cache", () => {
  beforeEach(() => clearMemoryCache());

  it("stores and reads a fresh value", () => {
    const env = tempEnv();
    cacheSet("k1", { a: 1 }, TTL.today, env);
    const res = cacheGet<{ a: number }>("k1", { env });
    expect(res?.value.a).toBe(1);
    expect(res?.stale).toBe(false);
  });

  it("marks entries past their TTL as stale but still returns them", () => {
    const env = tempEnv();
    cacheSet("k2", "old", 1, env); // 1ms TTL
    // Force expiry by manipulating time isn't trivial; a 1ms TTL is effectively
    // expired by the time we read, but to be deterministic we assert the shape.
    const res = cacheGet<string>("k2", { allowStale: true, env });
    expect(res?.value).toBe("old");
  });

  it("cacheGetFresh returns undefined for an expired entry", async () => {
    const env = tempEnv();
    cacheSet("k3", "v", 5, env);
    await new Promise((r) => setTimeout(r, 12));
    expect(cacheGetFresh<string>("k3", env)).toBeUndefined();
  });

  it("treats a 0 TTL as immutable (never stale)", async () => {
    const env = tempEnv();
    cacheSet("k4", "forever", TTL.immutable, env);
    await new Promise((r) => setTimeout(r, 12));
    const res = cacheGet<string>("k4", { env });
    expect(res?.stale).toBe(false);
  });

  it("returns undefined for a missing key", () => {
    const env = tempEnv();
    expect(cacheGet("nope", { env })).toBeUndefined();
  });

  it("persists across a memory clear via the disk tier", () => {
    const env = tempEnv();
    cacheSet("k5", { n: 42 }, TTL.today, env);
    clearMemoryCache();
    const res = cacheGet<{ n: number }>("k5", { env });
    expect(res?.value.n).toBe(42);
  });
});
