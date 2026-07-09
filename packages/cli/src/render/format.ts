import type { Match, MatchStatus } from "@footy/core";

/**
 * Pure formatting helpers shared by the compact and watch renderers. No color
 * here — callers apply the theme. Everything is timezone-correct: kickoff
 * times are converted UTC → local via Intl (PRD §10, never render raw UTC).
 */

export interface FormatOptions {
  /** Emoji off, ASCII-only glyphs (PRD open question 4, --ascii). */
  ascii?: boolean;
  /** Locale/timezone overrides for deterministic tests. */
  locale?: string;
  timeZone?: string;
  now?: Date;
}

const GLYPHS = {
  live: { unicode: "●", ascii: "*" },
  ball: { unicode: "⚽", ascii: "o" },
  yellow: { unicode: "🟨", ascii: "[Y]" },
  red: { unicode: "🟥", ascii: "[R]" },
  ellipsis: { unicode: "…", ascii: "..." },
} as const;

export function glyph(name: keyof typeof GLYPHS, ascii: boolean | undefined): string {
  return ascii ? GLYPHS[name].ascii : GLYPHS[name].unicode;
}

/** Local kickoff time, e.g. "20:00" or "8:00 PM" per locale. */
export function kickoffTime(match: Match, opts: FormatOptions = {}): string {
  const d = new Date(match.kickoff);
  if (isNaN(d.getTime()) || d.getTime() === 0) return "--:--";
  return new Intl.DateTimeFormat(opts.locale ?? undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: opts.timeZone,
  }).format(d);
}

/** Local date header, e.g. "Wed 8 Jul". */
export function dateHeader(iso: string, opts: FormatOptions = {}): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(opts.locale ?? "en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: opts.timeZone,
  }).format(d);
}

/** Group key for a match's local calendar day. */
export function localDayKey(iso: string, opts: FormatOptions = {}): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "unknown";
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: opts.timeZone,
  }).format(d);
}

/** Short status label for the left column. */
export function statusLabel(match: Match, opts: FormatOptions = {}): string {
  switch (match.status) {
    case "live":
      return `${glyph("live", opts.ascii)} ${match.minute ?? "?"}'`;
    case "ht":
      return "HT";
    case "ft":
      return "FT";
    case "postponed":
      return "PP";
    case "cancelled":
      return "CX";
    case "scheduled":
      return kickoffTime(match, opts);
    default:
      return "";
  }
}

/**
 * The score segment, e.g. "2–1", "0-0", or a penalty result
 * "1–1 (4–2 p)" (PRD §10). Uses an en-dash by default, ASCII hyphen in ascii mode.
 */
export function scoreText(match: Match, opts: FormatOptions = {}): string {
  const sep = opts.ascii ? "-" : "–";
  const h = match.home.score;
  const a = match.away.score;
  const base = h === undefined || a === undefined ? `${sep}` : `${h}${sep}${a}`;
  const hp = match.home.penalties;
  const ap = match.away.penalties;
  if (hp !== undefined && ap !== undefined) {
    return `${base} (${hp}${sep}${ap} p)`;
  }
  return base;
}

export function isLiveish(status: MatchStatus): boolean {
  return status === "live" || status === "ht";
}

/** Pad/truncate a team name to a fixed column width for alignment. */
export function padName(name: string, width: number, align: "left" | "right"): string {
  const clipped = name.length > width ? name.slice(0, width - 1) + "" : name;
  const trimmed = clipped.length > width ? clipped.slice(0, width) : clipped;
  const pad = " ".repeat(Math.max(0, width - trimmed.length));
  return align === "left" ? trimmed + pad : pad + trimmed;
}

/** Compare matches for stable display order: live first, then by kickoff. */
export function compareForDisplay(a: Match, b: Match): number {
  const rank = (m: Match): number => (isLiveish(m.status) ? 0 : m.status === "scheduled" ? 1 : 2);
  const r = rank(a) - rank(b);
  if (r !== 0) return r;
  return new Date(a.kickoff).getTime() - new Date(b.kickoff).getTime();
}
