import { describe, it, expect } from "vitest";
import { quotaState, quotaIncrement } from "../src/quota.js";
import { tempEnv } from "./helpers.js";

describe("quota counter", () => {
  it("starts empty and counts up", () => {
    const env = tempEnv();
    expect(quotaState("apifootball", 100, env).used).toBe(0);
    quotaIncrement("apifootball", env);
    quotaIncrement("apifootball", env);
    expect(quotaState("apifootball", 100, env).used).toBe(2);
  });

  it("warns at 80% and reports exhausted at 100%", () => {
    const env = tempEnv();
    for (let i = 0; i < 80; i++) quotaIncrement("apifootball", env);
    const warn = quotaState("apifootball", 100, env);
    expect(warn.warn).toBe(true);
    expect(warn.exhausted).toBe(false);

    for (let i = 0; i < 20; i++) quotaIncrement("apifootball", env);
    const done = quotaState("apifootball", 100, env);
    expect(done.exhausted).toBe(true);
    expect(done.remaining).toBe(0);
  });

  it("resets when the UTC day changes", () => {
    const env = tempEnv();
    const day1 = new Date("2026-07-09T23:59:00Z");
    quotaIncrement("apifootball", env, day1);
    expect(quotaState("apifootball", 100, env, day1).used).toBe(1);

    const day2 = new Date("2026-07-10T00:01:00Z");
    expect(quotaState("apifootball", 100, env, day2).used).toBe(0);
  });
});
