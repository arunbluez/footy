import type { Match, MatchEvent } from "@footy/core";
import { getLeague } from "@footy/core";
import type { Theme } from "./theme.js";
import { glyph, scoreText, statusLabel, compareForDisplay, type FormatOptions } from "./format.js";

/**
 * The live watch panel (PRD §7.2). Per live match a block: a header line, then —
 * when rich data is available — scorer and card lines. In ESPN-only mode the
 * block is just the header + status, which must look intentional, not broken.
 * A footer shows the refresh countdown, quit hint, scroll hint, and data source.
 */

export interface PanelState extends FormatOptions {
  matches: Match[];
  theme: Theme;
  secondsToRefresh: number;
  sourceLabel: string;
  /** Match ids whose score just changed — flashed for one cycle. */
  flashIds: Set<string>;
  scrollOffset?: number;
}

export function renderWatchPanel(state: PanelState): string {
  const { theme, matches } = state;
  const title = theme.bold(`${glyph("ball", state.ascii)} footy — live`);
  const blocks: string[] = [];

  if (matches.length === 0) {
    blocks.push("");
    blocks.push(theme.dim("  No matches in play right now."));
    blocks.push(theme.dim("  This screen will update automatically when kickoff arrives."));
  } else {
    const sorted = [...matches].sort(compareForDisplay);
    for (const m of sorted) {
      blocks.push(...renderBlock(m, state));
      blocks.push("");
    }
  }

  const body = applyScroll(blocks, state.scrollOffset ?? 0);
  const footer = renderFooter(state);
  return [title, "", ...body, footer].join("\n");
}

function renderBlock(m: Match, state: PanelState): string[] {
  const { theme } = state;
  const flash = state.flashIds.has(m.id);
  const league = getLeague(m.league)?.shortName ?? m.league;
  const round = m.round ? ` · ${m.round}` : "";
  const status = statusLabel(m, state);

  const headerText = `${status}  ${m.home.name} ${scoreText(m, state)} ${m.away.name}   ${league}${round}`;
  // On a score change, invert the whole header for one cycle (the GIF moment).
  const header = flash ? theme.inverse(` ${headerText} `) : `${theme.live(status)}  ${theme.bold(`${m.home.name} ${scoreText(m, state)} ${m.away.name}`)}   ${theme.dim(`${league}${round}`)}`;

  const lines = [`  ${header}`];

  const events = m.events ?? [];
  const goals = events.filter((e) => e.type === "goal" || e.type === "penalty" || e.type === "own-goal");
  const cards = events.filter((e) => e.type === "yellow" || e.type === "red");

  if (goals.length > 0) {
    lines.push(`    ${goals.map((e) => renderGoal(e, state)).join("   ")}`);
  }
  if (cards.length > 0) {
    lines.push(`    ${theme.dim(cards.map((e) => renderCard(e, state)).join("  "))}`);
  }
  if (goals.length === 0 && cards.length === 0 && (m.status === "live" || m.status === "ht")) {
    // ESPN-only / no rich data — an intentional, quiet second line.
    lines.push(`    ${theme.dim("live · scorer detail needs an API-Football key")}`);
  }
  return lines;
}

function renderGoal(e: MatchEvent, state: FormatOptions): string {
  const who = e.player ?? "";
  const min = e.minute !== undefined ? `${e.minute}'` : "";
  const own = e.type === "own-goal" ? " (OG)" : e.type === "penalty" ? " (pen)" : "";
  return `${glyph("ball", state.ascii)} ${who} ${min}${own}`.trim();
}

function renderCard(e: MatchEvent, state: FormatOptions): string {
  const g = e.type === "red" ? glyph("red", state.ascii) : glyph("yellow", state.ascii);
  const who = e.player ?? "";
  const min = e.minute !== undefined ? ` ${e.minute}'` : "";
  return `${g} ${who}${min}`.trim();
}

function applyScroll(lines: string[], offset: number): string[] {
  if (offset <= 0) return lines;
  return lines.slice(Math.min(offset, Math.max(0, lines.length - 1)));
}

function renderFooter(state: PanelState): string {
  const { theme } = state;
  const parts = [
    `Next update in ${state.secondsToRefresh}s`,
    "q quit",
    "↑↓ scroll",
    state.sourceLabel,
  ];
  return theme.dim(parts.join(" · "));
}
