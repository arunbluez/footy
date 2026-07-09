import type { Adapter, DateRange, Match, MatchStatus, Standing, TeamScore } from "../types.js";
import { getLeague, LEAGUES } from "../leagues.js";
import { fetchJson } from "../http.js";
import { cacheGet, cacheSet, TTL } from "../cache.js";

/**
 * football-data.org adapter — BYO key, fixtures + standings only (PRD §8.3).
 * Its free tier scores are delayed, so it declares `live: false` and `events:
 * false`; the registry will prefer ESPN or API-Football for anything live.
 */

const BASE = "https://api.football-data.org/v4";

const SUPPORTED = LEAGUES.filter((l) => l.footballDataCode).map((l) => l.slug);

export interface FootballDataOptions {
  key?: string;
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}

export function createFootballDataAdapter(opts: FootballDataOptions = {}): Adapter {
  const env = opts.env ?? process.env;
  const key = opts.key;
  const fetchImpl = opts.fetchImpl;

  async function call<T>(path: string): Promise<T> {
    return fetchJson<T>(`${BASE}${path}`, {
      source: "football-data.org",
      headers: key ? { "X-Auth-Token": key } : {},
      fetchImpl,
    });
  }

  async function getMatches(league: string, range: DateRange): Promise<Match[]> {
    const meta = getLeague(league);
    if (!meta?.footballDataCode) return [];
    const from = range.from.toISOString().slice(0, 10);
    const to = range.to.toISOString().slice(0, 10);
    const cacheKey = `footballdata:matches:${league}:${from}:${to}`;
    const fresh = cacheGet<Match[]>(cacheKey, { allowStale: false, env });
    if (fresh && !fresh.stale) return fresh.value;
    const raw = await call<unknown>(
      `/competitions/${meta.footballDataCode}/matches?dateFrom=${from}&dateTo=${to}`,
    );
    const matches = normalizeMatches(raw, league);
    cacheSet(cacheKey, matches, TTL.today, env);
    return matches;
  }

  async function getLive(league?: string): Promise<Match[]> {
    // Free tier is delayed; we still surface anything the API marks in-play.
    const slugs = league ? [league] : SUPPORTED;
    const all = await Promise.all(slugs.map((s) => getMatches(s, todayRange())));
    return all.flat().filter((m) => m.status === "live" || m.status === "ht");
  }

  async function getStandings(league: string): Promise<Standing[]> {
    const meta = getLeague(league);
    if (!meta?.footballDataCode) return [];
    const cacheKey = `footballdata:standings:${league}`;
    const fresh = cacheGet<Standing[]>(cacheKey, { allowStale: false, env });
    if (fresh && !fresh.stale) return fresh.value;
    const raw = await call<unknown>(`/competitions/${meta.footballDataCode}/standings`);
    const standings = normalizeStandings(raw, league);
    cacheSet(cacheKey, standings, TTL.standings, env);
    return standings;
  }

  return {
    name: "football-data",
    capabilities: { live: false, events: false, standings: true, requiresKey: true },
    supportedLeagues: () => SUPPORTED,
    isAvailable: () => Boolean(key),
    getMatches,
    getLive,
    getStandings,
  };
}

function todayRange(): DateRange {
  const from = new Date();
  from.setUTCHours(0, 0, 0, 0);
  const to = new Date(from);
  to.setUTCHours(23, 59, 59, 0);
  return { from, to };
}

function normalizeMatches(raw: unknown, league: string): Match[] {
  const matches = pick(raw, "matches");
  if (!Array.isArray(matches)) return [];
  return matches.map((m) => normalizeMatch(m, league)).filter((x): x is Match => x !== null);
}

function normalizeMatch(m: unknown, league: string): Match | null {
  const id = num(pick(m, "id"));
  if (id === undefined) return null;
  const score = pick(m, "score");
  const full = pick(score, "fullTime");
  const home = normalizeTeam(pick(m, "homeTeam"), num(pick(full, "home")));
  const away = normalizeTeam(pick(m, "awayTeam"), num(pick(full, "away")));
  if (!home || !away) return null;
  const match: Match = {
    id: `football-data:${id}`,
    league,
    kickoff: normalizeDate(pick(m, "utcDate")),
    status: mapStatus(str(pick(m, "status"))),
    home,
    away,
    source: "football-data",
  };
  const stage = str(pick(m, "stage")) ?? str(pick(m, "matchday"));
  if (stage) match.round = stage;
  return match;
}

function normalizeTeam(t: unknown, goals: number | undefined): TeamScore | null {
  const name = str(pick(t, "name")) ?? str(pick(t, "shortName"));
  if (!name) return null;
  const ts: TeamScore = { name, shortName: str(pick(t, "tla")) ?? str(pick(t, "shortName")) ?? name };
  if (goals !== undefined) ts.score = goals;
  return ts;
}

function normalizeStandings(raw: unknown, league: string): Standing[] {
  const standings = asArray(pick(raw, "standings"));
  const total = standings.find((s) => str(pick(s, "type")) === "TOTAL") ?? standings[0];
  const table = asArray(pick(total, "table"));
  return table
    .map((r): Standing | null => {
      const team = str(pick(pick(r, "team"), "name"));
      if (!team) return null;
      return {
        league,
        rank: num(pick(r, "position")) ?? 0,
        team,
        shortName: str(pick(pick(r, "team"), "tla")) ?? str(pick(pick(r, "team"), "shortName")) ?? team,
        played: num(pick(r, "playedGames")) ?? 0,
        won: num(pick(r, "won")) ?? 0,
        drawn: num(pick(r, "draw")) ?? 0,
        lost: num(pick(r, "lost")) ?? 0,
        goalsFor: num(pick(r, "goalsFor")) ?? 0,
        goalsAgainst: num(pick(r, "goalsAgainst")) ?? 0,
        goalDifference: num(pick(r, "goalDifference")) ?? 0,
        points: num(pick(r, "points")) ?? 0,
        source: "football-data",
      };
    })
    .filter((s): s is Standing => s !== null)
    .sort((a, b) => a.rank - b.rank);
}

function mapStatus(s: string | undefined): MatchStatus {
  switch (s) {
    case "IN_PLAY":
      return "live";
    case "PAUSED":
      return "ht";
    case "FINISHED":
    case "AWARDED":
      return "ft";
    case "POSTPONED":
      return "postponed";
    case "SUSPENDED":
    case "CANCELLED":
      return "cancelled";
    default:
      return "scheduled";
  }
}

function normalizeDate(v: unknown): string {
  const s = str(v);
  if (!s) return new Date(0).toISOString();
  const d = new Date(s);
  return isNaN(d.getTime()) ? new Date(0).toISOString() : d.toISOString();
}

function pick(obj: unknown, key: string): unknown {
  if (obj && typeof obj === "object") return (obj as Record<string, unknown>)[key];
  return undefined;
}
function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}
function str(v: unknown): string | undefined {
  if (typeof v === "string" && v.length > 0) return v;
  if (typeof v === "number") return String(v);
  return undefined;
}
function num(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return undefined;
}
