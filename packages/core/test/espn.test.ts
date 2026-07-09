import { describe, it, expect, beforeEach } from "vitest";
import { createEspnAdapter } from "../src/adapters/espn.js";
import { clearMemoryCache } from "../src/cache.js";
import { fixture, stubFetch, recordingFetch, tempEnv } from "./helpers.js";

describe("ESPN adapter — scoreboard normalization", () => {
  beforeEach(() => clearMemoryCache());

  it("normalizes a live match with minute and status", async () => {
    const env = tempEnv();
    const adapter = createEspnAdapter({ fetchImpl: stubFetch(fixture("espn-scoreboard.json")), env });
    const matches = await adapter.getMatches("wc", {
      from: new Date("2026-07-09"),
      to: new Date("2026-07-09"),
    });

    const live = matches.find((m) => m.status === "live");
    expect(live).toBeDefined();
    expect(live!.id).toBe("espn:700001");
    expect(live!.minute).toBe(78);
    expect(live!.home.name).toBe("Colombia");
    expect(live!.away.name).toBe("Switzerland");
    expect(live!.round).toBe("Quarter-final");
    expect(live!.source).toBe("espn");
  });

  it("captures penalty shootout tallies on a finished match", async () => {
    const env = tempEnv();
    const adapter = createEspnAdapter({ fetchImpl: stubFetch(fixture("espn-scoreboard.json")), env });
    const matches = await adapter.getMatches("wc", {
      from: new Date("2026-07-09"),
      to: new Date("2026-07-09"),
    });

    const ft = matches.find((m) => m.id === "espn:700002");
    expect(ft).toBeDefined();
    expect(ft!.status).toBe("ft");
    expect(ft!.home.score).toBe(1);
    expect(ft!.away.score).toBe(1);
    expect(ft!.home.penalties).toBe(4);
    expect(ft!.away.penalties).toBe(2);
  });

  it("extracts goal and card events (rich capability)", async () => {
    const env = tempEnv();
    const adapter = createEspnAdapter({ fetchImpl: stubFetch(fixture("espn-scoreboard.json")), env });
    const matches = await adapter.getMatches("wc", {
      from: new Date("2026-07-09"),
      to: new Date("2026-07-09"),
    });
    const ft = matches.find((m) => m.id === "espn:700002")!;
    const goals = (ft.events ?? []).filter((e) => e.type === "goal" || e.type === "penalty");
    expect(goals.map((g) => g.player)).toContain("Lionel Messi");
    expect(goals.some((g) => g.type === "penalty")).toBe(true);
  });

  it("marks a pre-match as scheduled with no score", async () => {
    const env = tempEnv();
    const adapter = createEspnAdapter({ fetchImpl: stubFetch(fixture("espn-scoreboard.json")), env });
    const matches = await adapter.getMatches("wc", {
      from: new Date("2026-07-10"),
      to: new Date("2026-07-10"),
    });
    const sched = matches.find((m) => m.id === "espn:700003")!;
    expect(sched.status).toBe("scheduled");
    expect(sched.home.score).toBeUndefined();
    expect(sched.minute).toBeUndefined();
  });

  it("getLive returns only in-play matches", async () => {
    const env = tempEnv();
    const adapter = createEspnAdapter({ fetchImpl: stubFetch(fixture("espn-scoreboard.json")), env });
    const live = await adapter.getLive("wc");
    expect(live.every((m) => m.status === "live" || m.status === "ht")).toBe(true);
    expect(live).toHaveLength(1);
  });

  it("makes a single scoreboard call per league (etiquette)", async () => {
    const env = tempEnv();
    const rec = recordingFetch(fixture("espn-scoreboard.json"));
    const adapter = createEspnAdapter({ fetchImpl: rec.fetch, env });
    await adapter.getLive("wc");
    expect(rec.calls).toHaveLength(1);
    expect(rec.calls[0]).toContain("/soccer/fifa.world/scoreboard");
  });

  it("does not crash on an empty events array", async () => {
    const env = tempEnv();
    const adapter = createEspnAdapter({ fetchImpl: stubFetch({ events: [] }), env });
    const matches = await adapter.getMatches("wc", { from: new Date(), to: new Date() });
    expect(matches).toEqual([]);
  });

  it("throws a friendly ParseError when the shape is gone", async () => {
    const env = tempEnv();
    const adapter = createEspnAdapter({ fetchImpl: stubFetch({ nope: true }), env });
    await expect(
      adapter.getMatches("wc", { from: new Date(), to: new Date() }),
    ).rejects.toThrow(/ESPN changed something/);
  });
});

describe("ESPN adapter — standings", () => {
  beforeEach(() => clearMemoryCache());

  it("normalizes and sorts standings by rank", async () => {
    const env = tempEnv();
    const adapter = createEspnAdapter({ fetchImpl: stubFetch(fixture("espn-standings.json")), env });
    const rows = await adapter.getStandings!("laliga");
    expect(rows).toHaveLength(2);
    expect(rows[0]!.rank).toBe(1);
    expect(rows[0]!.team).toBe("FC Barcelona");
    expect(rows[0]!.points).toBe(90);
    expect(rows[0]!.goalDifference).toBe(60);
  });
});
