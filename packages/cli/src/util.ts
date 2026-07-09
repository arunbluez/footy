import type { DateRange, LeagueSlug } from "@footy/core";
import { FootyError, getLeague, isKnownLeague, suggestLeague, UnknownLeagueError } from "@footy/core";
import type { Theme } from "./render/theme.js";

/** A DateRange covering today (local), expressed at UTC bounds wide enough to catch it. */
export function todayRange(now: Date = new Date()): DateRange {
  const from = new Date(now);
  from.setHours(0, 0, 0, 0);
  const to = new Date(now);
  to.setHours(23, 59, 59, 0);
  return { from, to };
}

/** A range spanning `pastDays` back and `nextDays` forward from today. */
export function spanRange(pastDays: number, nextDays: number, now: Date = new Date()): DateRange {
  const from = new Date(now);
  from.setDate(from.getDate() - Math.max(0, pastDays));
  from.setHours(0, 0, 0, 0);
  const to = new Date(now);
  to.setDate(to.getDate() + Math.max(0, nextDays));
  to.setHours(23, 59, 59, 0);
  return { from, to };
}

/** Validate a league slug, throwing an UnknownLeagueError with a suggestion. */
export function requireLeague(slug: string): LeagueSlug {
  if (isKnownLeague(slug)) return slug;
  throw new UnknownLeagueError(slug, suggestLeague(slug));
}

/** Print a FootyError (or any error) as a friendly, stack-free message. */
export function printError(err: unknown, theme: Theme): void {
  if (err instanceof FootyError) {
    process.stderr.write(theme.red(err.message) + "\n");
    if (err.hint) process.stderr.write(theme.dim(err.hint) + "\n");
    return;
  }
  const msg = err instanceof Error ? err.message : String(err);
  process.stderr.write(theme.red(msg) + "\n");
}

/** Human "12 min old" badge text for a cache age in millis. */
export function ageBadge(ageMs: number): string {
  const min = Math.round(ageMs / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min old`;
  const hr = Math.round(min / 60);
  return `${hr}h old`;
}

/** Resolve which league slugs a follow entry refers to (a slug or a team stays as-is). */
export function leagueLabel(slug: string): string {
  return getLeague(slug)?.name ?? slug;
}
