import type {
  Adapter,
  DateRange,
  Match,
  MatchEvent,
  MatchStatus,
  Standing,
  TeamScore,
} from "../types.js";
import { getLeague, allLeagueSlugs, LEAGUES } from "../leagues.js";
import { fetchJson } from "../http.js";
import { cacheGet, cacheSet, TTL } from "../cache.js";
import { ParseError } from "../errors.js";

/**
 * ESPN adapter — the keyless default (PRD §8.4).
 *
 * Base: site.api.espn.com/apis/site/v2/sports/soccer/{slug}/scoreboard
 * Standings: site.api.espn.com/apis/v2/sports/soccer/{slug}/standings
 *
 * ESPN's JSON is deeply nested and every field is treated as optional — we
 * normalize defensively and throw a friendly ParseError (never a stack trace)
 * if the shape we depend on has genuinely gone away.
 */

const SITE_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const STANDINGS_BASE = "https://site.api.espn.com/apis/v2/sports/soccer";

export const ESPN_SUPPORTED = LEAGUES.filter((l) => l.espn).map((l) => l.slug);

export interface EspnAdapterOptions {
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}

export function createEspnAdapter(opts: EspnAdapterOptions = {}): Adapter {
  const env = opts.env ?? process.env;
  const fetchImpl = opts.fetchImpl;

  async function scoreboard(espnSlug: string, dates?: string): Promise<unknown> {
    const url = dates
      ? `${SITE_BASE}/${espnSlug}/scoreboard?dates=${dates}`
      : `${SITE_BASE}/${espnSlug}/scoreboard`;
    return fetchJson(url, { source: "ESPN", fetchImpl });
  }

  async function getMatches(league: string, range: DateRange): Promise<Match[]> {
    const meta = getLeague(league);
    if (!meta?.espn) return [];
    const dates = rangeToEspnDates(range);
    const cacheKey = `espn:matches:${league}:${dates ?? "today"}`;

    // Future fixtures cache longer than today's (PRD §9). We approximate by TTL.
    const ttl = isFutureOnly(range) ? TTL.future : TTL.today;
    const fresh = cacheGet<Match[]>(cacheKey, { allowStale: false, env });
    if (fresh && !fresh.stale) return fresh.value;

    try {
      const raw = await scoreboard(meta.espn, dates);
      const matches = normalizeScoreboard(raw, league);
      cacheSet(cacheKey, matches, ttl, env);
      return matches;
    } catch (err) {
      // On failure, fall back to any cached copy (even stale) — PRD §10.
      const stale = cacheGet<Match[]>(cacheKey, { allowStale: true, env });
      if (stale) return stale.value;
      throw err;
    }
  }

  async function getLive(league?: string): Promise<Match[]> {
    const slugs = league ? [league] : ESPN_SUPPORTED;
    const results = await Promise.all(
      slugs.map(async (slug) => {
        const meta = getLeague(slug);
        if (!meta?.espn) return [];
        const cacheKey = `espn:live:${slug}`;
        const fresh = cacheGet<Match[]>(cacheKey, { allowStale: false, env });
        if (fresh && !fresh.stale) return fresh.value.filter(isInPlay);
        try {
          const raw = await scoreboard(meta.espn);
          const matches = normalizeScoreboard(raw, slug);
          cacheSet(cacheKey, matches, TTL.live, env);
          return matches.filter(isInPlay);
        } catch (err) {
          const stale = cacheGet<Match[]>(cacheKey, { allowStale: true, env });
          if (stale) return stale.value.filter(isInPlay);
          throw err;
        }
      }),
    );
    return results.flat();
  }

  async function getStandings(league: string): Promise<Standing[]> {
    const meta = getLeague(league);
    if (!meta?.espn) return [];
    const cacheKey = `espn:standings:${league}`;
    const fresh = cacheGet<Standing[]>(cacheKey, { allowStale: false, env });
    if (fresh && !fresh.stale) return fresh.value;
    try {
      const raw = await fetchJson(`${STANDINGS_BASE}/${meta.espn}/standings`, {
        source: "ESPN",
        fetchImpl,
      });
      const standings = normalizeStandings(raw, league);
      cacheSet(cacheKey, standings, TTL.standings, env);
      return standings;
    } catch (err) {
      const stale = cacheGet<Standing[]>(cacheKey, { allowStale: true, env });
      if (stale) return stale.value;
      throw err;
    }
  }

  return {
    name: "espn",
    capabilities: { live: true, events: true, standings: true, requiresKey: false },
    supportedLeagues: () => allLeagueSlugs().filter((s) => ESPN_SUPPORTED.includes(s)),
    isAvailable: () => true,
    getMatches,
    getLive,
    getStandings,
  };
}

// ---------------------------------------------------------------------------
// Normalization — everything below treats upstream fields as optional.
// ---------------------------------------------------------------------------

function normalizeScoreboard(raw: unknown, league: string): Match[] {
  const events = pick(raw, "events");
  if (events === undefined) {
    // No events key at all is a real shape change worth flagging.
    throw new ParseError("ESPN", "scoreboard response had no `events` array");
  }
  if (!Array.isArray(events)) return [];
  return events.map((e) => normalizeEvent(e, league)).filter((m): m is Match => m !== null);
}

function normalizeEvent(event: unknown, league: string): Match | null {
  const id = str(pick(event, "id"));
  if (!id) return null;

  const competition = firstOf(pick(event, "competitions"));
  const competitors = asArray(pick(competition, "competitors"));

  const homeC = competitors.find((c) => str(pick(c, "homeAway")) === "home") ?? competitors[0];
  const awayC = competitors.find((c) => str(pick(c, "homeAway")) === "away") ?? competitors[1];
  if (!homeC || !awayC) return null;

  const statusObj = pick(competition, "status") ?? pick(event, "status");
  const status = normalizeStatus(statusObj);
  // Prefer the human clock string ("78'") over the raw seconds counter.
  const minute =
    clockToMinute(str(pick(statusObj, "displayClock"))) ??
    clockToMinute(str(pick(pick(statusObj, "type"), "displayClock"))) ??
    minuteFromSeconds(num(pick(statusObj, "clock")));

  const home = normalizeTeam(homeC);
  const away = normalizeTeam(awayC);
  if (!home || !away) return null;

  const kickoff = normalizeKickoff(pick(event, "date") ?? pick(competition, "date"));
  const round = str(pick(pick(competition, "notes")?.[0 as never], "headline"))
    ?? str(pick(firstOf(pick(competition, "notes")), "headline"))
    ?? str(pick(event, "season" as never));

  const events = normalizeEvents(pick(competition, "details"), homeC, awayC);

  const match: Match = {
    id: `espn:${id}`,
    league,
    kickoff,
    status,
    home,
    away,
    source: "espn",
  };
  if (minute !== undefined && (status === "live" || status === "ht")) match.minute = minute;
  if (round) match.round = round;
  if (events.length > 0) match.events = events;
  return match;
}

function normalizeTeam(competitor: unknown): TeamScore | null {
  const team = pick(competitor, "team");
  const name = str(pick(team, "displayName")) ?? str(pick(team, "name"));
  if (!name) return null;
  const shortName =
    str(pick(team, "shortDisplayName")) ??
    str(pick(team, "abbreviation")) ??
    str(pick(team, "name")) ??
    name;

  const ts: TeamScore = { name, shortName };
  const score = num(pick(competitor, "score"));
  if (score !== undefined) ts.score = score;

  // Penalty shootout tally lives under shootoutScore on ESPN.
  const pens = num(pick(competitor, "shootoutScore"));
  if (pens !== undefined) ts.penalties = pens;
  return ts;
}

function normalizeStatus(statusObj: unknown): MatchStatus {
  const type = pick(statusObj, "type");
  const state = str(pick(type, "state"))?.toLowerCase();
  const name = str(pick(type, "name"))?.toUpperCase() ?? "";
  const detail = str(pick(type, "detail"))?.toUpperCase() ?? "";

  if (name.includes("HALFTIME") || detail.includes("HALFTIME")) return "ht";
  if (name.includes("POSTPONED")) return "postponed";
  if (name.includes("CANCEL") || name.includes("ABANDON")) return "cancelled";
  if (state === "in") return "live";
  if (state === "post") return "ft";
  if (state === "pre") return "scheduled";
  // Fall back on the boolean flags ESPN also provides.
  if (bool(pick(type, "completed"))) return "ft";
  return "scheduled";
}

function normalizeEvents(details: unknown, homeC: unknown, awayC: unknown): MatchEvent[] {
  if (!Array.isArray(details)) return [];
  const homeId = str(pick(pick(homeC, "team"), "id"));
  const awayId = str(pick(pick(awayC, "team"), "id"));
  const out: MatchEvent[] = [];
  for (const d of details) {
    const typeText = str(pick(pick(d, "type"), "text"))?.toLowerCase() ?? "";
    const isGoal = bool(pick(d, "scoringPlay")) || typeText.includes("goal");
    const isYellow = typeText.includes("yellow");
    const isRed = typeText.includes("red");
    const isPenGoal = typeText.includes("penalty") && isGoal;
    const isOwnGoal = typeText.includes("own");
    let type: MatchEvent["type"] | undefined;
    if (isOwnGoal) type = "own-goal";
    else if (isPenGoal) type = "penalty";
    else if (isGoal) type = "goal";
    else if (isRed) type = "red";
    else if (isYellow) type = "yellow";
    if (!type) continue;

    const teamId = str(pick(pick(d, "team"), "id"));
    const side: "home" | "away" = teamId && teamId === awayId ? "away" : "home";
    const athlete = firstOf(pick(d, "athletesInvolved"));
    const ev: MatchEvent = { type, side };
    const player = str(pick(athlete, "displayName")) ?? str(pick(athlete, "shortName"));
    if (player) ev.player = player;
    const minute = num(pick(d, "clock" as never)) ?? clockToMinute(str(pick(pick(d, "clock"), "displayValue")));
    if (minute !== undefined) ev.minute = minute;
    // Respect declared home/away by id when we have it.
    if (teamId && homeId && teamId === homeId) ev.side = "home";
    out.push(ev);
  }
  return out;
}

function normalizeStandings(raw: unknown, league: string): Standing[] {
  // ESPN nests standings under children[].standings.entries or standings.entries.
  const entries =
    asArray(pick(pick(raw, "standings"), "entries")).length > 0
      ? asArray(pick(pick(raw, "standings"), "entries"))
      : asArray(pick(pick(firstOf(pick(raw, "children")), "standings"), "entries"));

  if (entries.length === 0) {
    throw new ParseError("ESPN", "standings response had no entries");
  }

  const rows = entries.map((entry) => {
    const team = pick(entry, "team");
    const stats = asArray(pick(entry, "stats"));
    const statBy = (name: string): number | undefined => {
      const s = stats.find((x) => str(pick(x, "name")) === name || str(pick(x, "type")) === name);
      return num(pick(s, "value"));
    };
    const name = str(pick(team, "displayName")) ?? str(pick(team, "name")) ?? "?";
    const shortName =
      str(pick(team, "shortDisplayName")) ?? str(pick(team, "abbreviation")) ?? name;
    const row: Standing = {
      league,
      rank: statBy("rank") ?? 0,
      team: name,
      shortName,
      played: statBy("gamesPlayed") ?? 0,
      won: statBy("wins") ?? 0,
      drawn: statBy("ties") ?? 0,
      lost: statBy("losses") ?? 0,
      goalsFor: statBy("pointsFor") ?? 0,
      goalsAgainst: statBy("pointsAgainst") ?? 0,
      goalDifference: statBy("pointDifferential") ?? 0,
      points: statBy("points") ?? 0,
      source: "espn",
    };
    return row;
  });

  // Sort/renumber by rank when ESPN's rank stat is missing or zeroed.
  const hasRanks = rows.some((r) => r.rank > 0);
  if (!hasRanks) rows.forEach((r, i) => (r.rank = i + 1));
  return rows.sort((a, b) => a.rank - b.rank);
}

// ---------------------------------------------------------------------------
// Small, total helpers — never throw on unexpected input.
// ---------------------------------------------------------------------------

function isInPlay(m: Match): boolean {
  return m.status === "live" || m.status === "ht";
}

function normalizeKickoff(v: unknown): string {
  const s = str(v);
  if (!s) return new Date(0).toISOString();
  const d = new Date(s);
  return isNaN(d.getTime()) ? new Date(0).toISOString() : d.toISOString();
}

/** ESPN clocks look like "78'" or "45:00" — extract a whole-minute number. */
function clockToMinute(clock: string | undefined): number | undefined {
  if (!clock) return undefined;
  const m = clock.match(/(\d+)/);
  return m ? Number(m[1]) : undefined;
}

/** Some responses expose only a raw seconds counter; convert to whole minutes. */
function minuteFromSeconds(seconds: number | undefined): number | undefined {
  if (seconds === undefined) return undefined;
  return Math.floor(seconds / 60);
}

function rangeToEspnDates(range: DateRange): string | undefined {
  const from = toYyyymmdd(range.from);
  const to = toYyyymmdd(range.to);
  if (from === to) return from;
  return `${from}-${to}`;
}

function toYyyymmdd(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

function isFutureOnly(range: DateRange): boolean {
  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);
  return range.from.getTime() > startOfToday.getTime();
}

// --- Untyped-access helpers ------------------------------------------------

function pick(obj: unknown, key: string): unknown {
  if (obj && typeof obj === "object" && key in (obj as Record<string, unknown>)) {
    return (obj as Record<string, unknown>)[key];
  }
  return undefined;
}
function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}
function firstOf(v: unknown): unknown {
  return Array.isArray(v) ? v[0] : undefined;
}
function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}
function num(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return undefined;
}
function bool(v: unknown): boolean {
  return v === true;
}
