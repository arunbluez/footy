import { describe, it, expect } from "vitest";
import type { Match, Standing } from "@footy/core";
import { makeTheme } from "../src/render/theme.js";
import { renderMatches } from "../src/render/matches.js";
import { renderTable } from "../src/render/table.js";
import { renderWatchPanel } from "../src/render/watch.js";
import { scoreText, statusLabel, kickoffTime } from "../src/render/format.js";

const plain = makeTheme({ color: false });

function match(over: Partial<Match> = {}): Match {
  return {
    id: "espn:1",
    league: "wc",
    kickoff: "2026-07-09T18:00:00Z",
    status: "live",
    minute: 78,
    home: { name: "Colombia", shortName: "Colombia", score: 0 },
    away: { name: "Switzerland", shortName: "Switzerland", score: 0 },
    round: "Quarter-final",
    source: "espn",
    ...over,
  };
}

describe("format helpers", () => {
  it("renders a penalty shootout result", () => {
    const m = match({
      status: "ft",
      home: { name: "Argentina", shortName: "Argentina", score: 1, penalties: 4 },
      away: { name: "France", shortName: "France", score: 1, penalties: 2 },
    });
    expect(scoreText(m)).toBe("1–1 (4–2 p)");
    expect(scoreText(m, { ascii: true })).toBe("1-1 (4-2 p)");
  });

  it("shows minute for live and FT/kickoff otherwise", () => {
    expect(statusLabel(match())).toContain("78'");
    expect(statusLabel(match({ status: "ft" }))).toBe("FT");
    expect(statusLabel(match({ status: "ht" }))).toBe("HT");
  });

  it("converts kickoff to a local time (never raw UTC)", () => {
    const t = kickoffTime(match({ status: "scheduled" }), { timeZone: "UTC" });
    expect(t).toBe("18:00");
  });
});

describe("renderMatches (compact view)", () => {
  it("uses no box-drawing characters", () => {
    const out = renderMatches([match()], { theme: plain });
    expect(out).not.toMatch(/[│─┌┐└┘├┤┬┴┼]/);
  });

  it("shows a per-league header and the score", () => {
    const out = renderMatches([match()], { theme: plain });
    expect(out).toContain("World Cup");
    expect(out).toContain("Colombia");
    expect(out).toContain("0–0");
  });

  it("truncates with a +N more hint past the limit", () => {
    const many = Array.from({ length: 20 }, (_, i) => match({ id: `espn:${i}` }));
    const out = renderMatches(many, { theme: plain, limit: 5, moreHint: "footy matches" });
    expect(out).toMatch(/\+\d+ more \(footy matches\)/);
  });

  it("sorts live matches ahead of scheduled ones", () => {
    const live = match({ id: "espn:live", status: "live" });
    const sched = match({ id: "espn:sched", status: "scheduled", kickoff: "2026-07-09T12:00:00Z" });
    const out = renderMatches([sched, live], { theme: plain, headers: false });
    const lines = out.split("\n");
    expect(lines[0]).toContain("78'");
  });
});

describe("renderTable", () => {
  function row(over: Partial<Standing> = {}): Standing {
    return {
      league: "laliga",
      rank: 1,
      team: "FC Barcelona",
      shortName: "Barcelona",
      played: 38,
      won: 28,
      drawn: 6,
      lost: 4,
      goalsFor: 90,
      goalsAgainst: 30,
      goalDifference: 60,
      points: 90,
      source: "espn",
      ...over,
    };
  }

  it("renders a header, legend and a row with points", () => {
    const out = renderTable([row()], { theme: plain, league: "laliga" });
    expect(out).toContain("La Liga");
    expect(out).toContain("Pts");
    expect(out).toContain("FC Barcelona");
    expect(out).toContain("+60");
  });

  it("has no table-drawing characters", () => {
    const out = renderTable([row()], { theme: plain, league: "laliga" });
    expect(out).not.toMatch(/[│─┌┐└┘├┤┬┴┼]/);
  });
});

describe("renderWatchPanel", () => {
  it("shows the footer with countdown, quit hint and source", () => {
    const out = renderWatchPanel({
      matches: [match()],
      theme: plain,
      secondsToRefresh: 42,
      sourceLabel: "via ESPN",
      flashIds: new Set(),
    });
    expect(out).toContain("Next update in 42s");
    expect(out).toContain("q quit");
    expect(out).toContain("via ESPN");
  });

  it("degrades intentionally when there are no rich events (ESPN-only)", () => {
    const out = renderWatchPanel({
      matches: [match({ events: undefined })],
      theme: plain,
      secondsToRefresh: 10,
      sourceLabel: "via ESPN",
      flashIds: new Set(),
    });
    expect(out).toMatch(/API-Football key/);
  });

  it("renders scorer lines when rich events exist", () => {
    const rich = match({
      events: [{ type: "goal", side: "home", player: "Luis Diaz", minute: 54 }],
    });
    const out = renderWatchPanel({
      matches: [rich],
      theme: plain,
      secondsToRefresh: 10,
      sourceLabel: "via API-Football",
      flashIds: new Set(),
    });
    expect(out).toContain("Luis Diaz");
  });

  it("shows a friendly empty state", () => {
    const out = renderWatchPanel({
      matches: [],
      theme: plain,
      secondsToRefresh: 30,
      sourceLabel: "via ESPN",
      flashIds: new Set(),
    });
    expect(out).toMatch(/No matches in play/);
  });
});
