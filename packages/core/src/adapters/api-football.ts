import type { Adapter, DateRange, Match, MatchEvent, MatchStatus, Standing, TeamScore } from "../types.js";
import { getLeague, LEAGUES } from "../leagues.js";
import { fetchJson } from "../http.js";
import { cacheGet, cacheSet, TTL } from "../cache.js";
import { quotaIncrement, quotaState } from "../quota.js";
import { RateLimitedError } from "../errors.js";

/**
 * API-Football adapter — BYO key (PRD §8.3, §9). Richest source: scorers, cards,
 * live minutes. Free tier is ≈100 requests/day, so every network call goes
 * through the local quota counter: warn at 80%, refuse at 100% (the CLI then
 * falls back to ESPN via the registry).
 */

const BASE = "https://v3.football.api-sports.io";
const DAILY_LIMIT = 100;

const SUPPORTED = LEAGUES.filter((l) => l.apiFootballId !== undefined).map((l) => l.slug);

export interface ApiFootballOptions {
  key?: string;
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
  /** Season year override; defaults to current UTC year. */
  season?: number;
}

export function createApiFootballAdapter(opts: ApiFootballOptions = {}): Adapter {
  const env = opts.env ?? process.env;
  const key = opts.key;
  const fetchImpl = opts.fetchImpl;
  const season = opts.season ?? new Date().getUTCFullYear();

  async function call<T>(path: string): Promise<T> {
    if (!key) throw new RateLimitedError("API-Football");
    const state = quotaState("apifootball", DAILY_LIMIT, env);
    if (state.exhausted) {
      throw new RateLimitedError("API-Football (daily quota reached)");
    }
    quotaIncrement("apifootball", env);
    return fetchJson<T>(`${BASE}${path}`, {
      source: "API-Football",
      headers: { "x-apisports-key": key },
      fetchImpl,
    });
  }

  async function getMatches(league: string, range: DateRange): Promise<Match[]> {
    const meta = getLeague(league);
    if (meta?.apiFootballId === undefined) return [];
    const from = range.from.toISOString().slice(0, 10);
    const to = range.to.toISOString().slice(0, 10);
    const cacheKey = `apifootball:matches:${league}:${from}:${to}`;
    const fresh = cacheGet<Match[]>(cacheKey, { allowStale: false, env });
    if (fresh && !fresh.stale) return fresh.value;

    const raw = await call<unknown>(
      `/fixtures?league=${meta.apiFootballId}&season=${season}&from=${from}&to=${to}`,
    );
    const matches = normalizeFixtures(raw, league);
    cacheSet(cacheKey, matches, TTL.today, env);
    return matches;
  }

  async function getLive(league?: string): Promise<Match[]> {
    const cacheKey = `apifootball:live:${league ?? "all"}`;
    const fresh = cacheGet<Match[]>(cacheKey, { allowStale: false, env });
    if (fresh && !fresh.stale) return fresh.value;
    const meta = league ? getLeague(league) : undefined;
    const q = meta?.apiFootballId !== undefined ? `?live=all&league=${meta.apiFootballId}` : "?live=all";
    const raw = await call<unknown>(`/fixtures${q}`);
    const matches = normalizeFixtures(raw, league ?? "").filter((m) => m.status === "live" || m.status === "ht");
    cacheSet(cacheKey, matches, TTL.live, env);
    return matches;
  }

  async function getStandings(league: string): Promise<Standing[]> {
    const meta = getLeague(league);
    if (meta?.apiFootballId === undefined) return [];
    const cacheKey = `apifootball:standings:${league}`;
    const fresh = cacheGet<Standing[]>(cacheKey, { allowStale: false, env });
    if (fresh && !fresh.stale) return fresh.value;
    const raw = await call<unknown>(`/standings?league=${meta.apiFootballId}&season=${season}`);
    const standings = normalizeStandings(raw, league);
    cacheSet(cacheKey, standings, TTL.standings, env);
    return standings;
  }

  return {
    name: "api-football",
    capabilities: { live: true, events: true, standings: true, requiresKey: true },
    supportedLeagues: () => SUPPORTED,
    isAvailable: () => Boolean(key),
    getMatches,
    getLive,
    getStandings,
  };
}

// --- Normalization ---------------------------------------------------------

function normalizeFixtures(raw: unknown, league: string): Match[] {
  const response = pick(raw, "response");
  if (!Array.isArray(response)) return [];
  return response.map((f) => normalizeFixture(f, league)).filter((m): m is Match => m !== null);
}

function normalizeFixture(f: unknown, fallbackLeague: string): Match | null {
  const fixture = pick(f, "fixture");
  const id = num(pick(fixture, "id"));
  if (id === undefined) return null;
  const teams = pick(f, "teams");
  const goals = pick(f, "goals");
  const leagueObj = pick(f, "league");
  const score = pick(f, "score");

  const home = normalizeTeam(pick(teams, "home"), num(pick(goals, "home")), num(pick(pick(score, "penalty"), "home")));
  const away = normalizeTeam(pick(teams, "away"), num(pick(goals, "away")), num(pick(pick(score, "penalty"), "away")));
  if (!home || !away) return null;

  const statusShort = str(pick(pick(fixture, "status"), "short"));
  const match: Match = {
    id: `api-football:${id}`,
    league: fallbackLeague || (str(pick(leagueObj, "name")) ?? ""),
    kickoff: normalizeDate(pick(fixture, "date")),
    status: mapStatus(statusShort),
    home,
    away,
    source: "api-football",
  };
  const minute = num(pick(pick(fixture, "status"), "elapsed"));
  if (minute !== undefined && (match.status === "live" || match.status === "ht")) match.minute = minute;
  const round = str(pick(leagueObj, "round"));
  if (round) match.round = round;

  const events = normalizeEvents(pick(f, "events"), str(pick(pick(teams, "home"), "id")));
  if (events.length > 0) match.events = events;
  return match;
}

function normalizeTeam(t: unknown, goals: number | undefined, pens: number | undefined): TeamScore | null {
  const name = str(pick(t, "name"));
  if (!name) return null;
  const ts: TeamScore = { name, shortName: shorten(name) };
  if (goals !== undefined) ts.score = goals;
  if (pens !== undefined) ts.penalties = pens;
  return ts;
}

function normalizeEvents(events: unknown, homeId: string | undefined): MatchEvent[] {
  if (!Array.isArray(events)) return [];
  const out: MatchEvent[] = [];
  for (const e of events) {
    const type = str(pick(e, "type"))?.toLowerCase();
    const detail = str(pick(e, "detail"))?.toLowerCase() ?? "";
    let t: MatchEvent["type"] | undefined;
    if (type === "goal") t = detail.includes("own") ? "own-goal" : detail.includes("penalty") ? "penalty" : "goal";
    else if (type === "card") t = detail.includes("red") ? "red" : "yellow";
    if (!t) continue;
    const teamId = str(pick(pick(e, "team"), "id"));
    const ev: MatchEvent = { type: t, side: teamId && teamId === homeId ? "home" : "away" };
    const player = str(pick(pick(e, "player"), "name"));
    if (player) ev.player = player;
    const minute = num(pick(pick(e, "time"), "elapsed"));
    if (minute !== undefined) ev.minute = minute;
    out.push(ev);
  }
  return out;
}

function normalizeStandings(raw: unknown, league: string): Standing[] {
  const response = pick(raw, "response");
  const first = Array.isArray(response) ? response[0] : undefined;
  const groups = pick(pick(pick(first, "league"), "standings"), 0 as never) ?? firstOf(pick(pick(first, "league"), "standings"));
  const rows = asArray(groups);
  return rows
    .map((r): Standing | null => {
      const team = str(pick(pick(r, "team"), "name"));
      if (!team) return null;
      const all = pick(r, "all");
      const goals = pick(all, "goals");
      return {
        league,
        rank: num(pick(r, "rank")) ?? 0,
        team,
        shortName: shorten(team),
        played: num(pick(all, "played")) ?? 0,
        won: num(pick(all, "win")) ?? 0,
        drawn: num(pick(all, "draw")) ?? 0,
        lost: num(pick(all, "lose")) ?? 0,
        goalsFor: num(pick(goals, "for")) ?? 0,
        goalsAgainst: num(pick(goals, "against")) ?? 0,
        goalDifference: num(pick(r, "goalsDiff")) ?? 0,
        points: num(pick(r, "points")) ?? 0,
        source: "api-football",
      };
    })
    .filter((s): s is Standing => s !== null)
    .sort((a, b) => a.rank - b.rank);
}

function mapStatus(short: string | undefined): MatchStatus {
  switch (short) {
    case "1H":
    case "2H":
    case "ET":
    case "P":
    case "LIVE":
    case "BT":
      return "live";
    case "HT":
      return "ht";
    case "FT":
    case "AET":
    case "PEN":
      return "ft";
    case "PST":
      return "postponed";
    case "CANC":
    case "ABD":
    case "AWD":
    case "WO":
      return "cancelled";
    default:
      return "scheduled";
  }
}

function shorten(name: string): string {
  // API-Football gives full club names; take the last meaningful token as a
  // rough short name (e.g. "Bayern Munich" -> "Munich" is wrong, so prefer the
  // whole thing when short, else the first token).
  if (name.length <= 12) return name;
  const first = name.split(" ")[0];
  return first ?? name;
}

function normalizeDate(v: unknown): string {
  const s = str(v);
  if (!s) return new Date(0).toISOString();
  const d = new Date(s);
  return isNaN(d.getTime()) ? new Date(0).toISOString() : d.toISOString();
}

// shared tiny helpers (kept local to avoid a cross-adapter dependency)
function pick(obj: unknown, key: string | number): unknown {
  if (obj && typeof obj === "object") return (obj as Record<string | number, unknown>)[key];
  return undefined;
}
function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}
function firstOf(v: unknown): unknown {
  return Array.isArray(v) ? v[0] : undefined;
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
