/**
 * Normalized domain types. These are the stable, adapter-agnostic shapes the
 * CLI and any future consumer (e.g. the phase-2 menu bar app) render. Adapters
 * translate messy upstream JSON into these; nothing downstream ever sees a raw
 * upstream response. The `--json` output is exactly these shapes (PRD §7.3, §8.2).
 */

/** Short human-facing league code, e.g. `epl`, `bl1`, `wc`. */
export type LeagueSlug = string;

/** Registered adapter identifier. */
export type AdapterName = "espn" | "api-football" | "football-data";

export type MatchStatus =
  | "scheduled"
  | "live"
  | "ht"
  | "ft"
  | "postponed"
  | "cancelled";

export interface TeamScore {
  name: string;
  shortName: string;
  /** Goals. Undefined before kickoff. */
  score?: number;
  /** Penalty-shootout tally, when a match was decided on penalties. */
  penalties?: number;
}

export type MatchEventType = "goal" | "own-goal" | "penalty" | "yellow" | "red" | "sub";

export interface MatchEvent {
  type: MatchEventType;
  minute?: number;
  /** Player the event is attributed to (scorer, booked player, etc.). */
  player?: string;
  /** "home" | "away" — which side the event belongs to. */
  side: "home" | "away";
}

export interface Match {
  /** Adapter-scoped stable id, e.g. `espn:123456`. */
  id: string;
  league: LeagueSlug;
  /** ISO 8601 UTC kickoff timestamp. Never render raw — convert to local tz. */
  kickoff: string;
  status: MatchStatus;
  /** Minute of play for live matches, when known. */
  minute?: number;
  home: TeamScore;
  away: TeamScore;
  /** Goals/cards — populated only by capability:events adapters. */
  events?: MatchEvent[];
  /** e.g. "Quarter-final", "Matchday 12". */
  round?: string;
  source: AdapterName;
}

export interface Standing {
  league: LeagueSlug;
  rank: number;
  team: string;
  shortName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  source: AdapterName;
}

export interface DateRange {
  /** Inclusive start (local calendar date at UTC midnight is fine). */
  from: Date;
  /** Inclusive end. */
  to: Date;
}

export interface AdapterCapabilities {
  live: boolean;
  /** Scorers / cards. */
  events: boolean;
  standings: boolean;
  requiresKey: boolean;
}

export interface Adapter {
  name: AdapterName;
  capabilities: AdapterCapabilities;
  /** Leagues this adapter can serve, by slug. */
  supportedLeagues(): LeagueSlug[];
  /** True when this adapter is usable right now (e.g. has a configured key). */
  isAvailable(): boolean;
  getMatches(league: LeagueSlug, range: DateRange): Promise<Match[]>;
  getLive(league?: LeagueSlug): Promise<Match[]>;
  getStandings?(league: LeagueSlug): Promise<Standing[]>;
}
