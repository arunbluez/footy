import type { Match } from "@footy/core";
import { getLeague } from "@footy/core";
import type { Theme } from "./theme.js";
import {
  compareForDisplay,
  dateHeader,
  glyph,
  isLiveish,
  padName,
  scoreText,
  statusLabel,
  type FormatOptions,
} from "./format.js";

/**
 * Compact list view (PRD §7.1): one line per match, no boxes or borders, at
 * most one dim header line per league/day, team names padded into a column so
 * scores align. Live lines are bright, finished lines are dimmed, upcoming
 * lines show local kickoff time.
 */

export interface RenderMatchesOptions extends FormatOptions {
  theme: Theme;
  /** Cap the number of match lines; extra collapse into a "+N more" hint. */
  limit?: number;
  /** Command hint shown when truncating, e.g. "footy matches". */
  moreHint?: string;
  /** Show a per-league+day header line. */
  headers?: boolean;
}

export function renderMatches(matches: Match[], opts: RenderMatchesOptions): string {
  const { theme } = opts;
  if (matches.length === 0) return theme.dim("No matches.");

  const sorted = [...matches].sort(compareForDisplay);
  const limit = opts.limit ?? Infinity;
  const shown = sorted.slice(0, limit);
  const hidden = sorted.length - shown.length;

  // Column width for team names = longest short name we will render (bounded).
  const nameWidth = Math.min(
    18,
    Math.max(8, ...shown.map((m) => Math.max(m.home.shortName.length, m.away.shortName.length))),
  );

  const lines: string[] = [];
  let lastHeader = "";
  const showHeaders = opts.headers ?? true;

  for (const m of shown) {
    if (showHeaders) {
      const header = headerFor(m, opts);
      if (header !== lastHeader) {
        if (lines.length > 0) lines.push("");
        lines.push(theme.dim(header));
        lastHeader = header;
      }
    }
    lines.push(renderLine(m, theme, nameWidth, opts));
  }

  if (hidden > 0) {
    const hint = opts.moreHint ?? "footy matches";
    lines.push(theme.dim(`${glyph("ellipsis", opts.ascii)} +${hidden} more (${hint})`));
  }
  return lines.join("\n");
}

function headerFor(m: Match, opts: FormatOptions): string {
  const league = getLeague(m.league)?.shortName ?? m.league;
  const day = dateHeader(m.kickoff, opts);
  return `${glyph("ball", opts.ascii)} ${day} · ${league}`;
}

function renderLine(m: Match, theme: Theme, nameWidth: number, opts: FormatOptions): string {
  const status = statusLabel(m, opts).padEnd(6);
  const home = padName(m.home.shortName, nameWidth, "right");
  const away = padName(m.away.shortName, nameWidth, "left");
  const scoreCol = scoreText(m, opts).padStart(3);
  const round = m.round ? theme.dim(`  ${m.round}`) : "";

  if (isLiveish(m.status)) {
    // Live: bright status prefix, bold score, rest at normal weight.
    return `${theme.live(status)}  ${home} ${theme.bold(scoreCol)} ${away}${round}`;
  }
  if (m.status === "ft") {
    // Finished: dim the whole line.
    return theme.dim(`${status}  ${home} ${scoreCol} ${away}${m.round ? `  ${m.round}` : ""}`);
  }
  // Scheduled / postponed / cancelled: normal weight, kickoff time in status col.
  return `${status}  ${home} ${scoreCol} ${away}${round}`;
}
