import type { Standing } from "@footy/core";
import { getLeague } from "@footy/core";
import type { Theme } from "./theme.js";
import { glyph, type FormatOptions } from "./format.js";

/**
 * League table (PRD §7.1 aesthetic: no table-drawing characters). Columns are
 * space-aligned. A dim header names the league; a dim column legend sits under
 * it; the top rows are left at normal weight while the rest are dimmed lightly
 * so the leaders stand out.
 */

export interface RenderTableOptions extends FormatOptions {
  theme: Theme;
  league: string;
}

export function renderTable(rows: Standing[], opts: RenderTableOptions): string {
  const { theme } = opts;
  if (rows.length === 0) return theme.dim("No standings available.");

  const leagueName = getLeague(opts.league)?.name ?? opts.league;
  const nameWidth = Math.min(22, Math.max(10, ...rows.map((r) => r.team.length)));

  const lines: string[] = [];
  lines.push(theme.dim(`${glyph("ball", opts.ascii)} ${leagueName}`));
  lines.push(
    theme.dim(
      `${" ".repeat(3)}${"Team".padEnd(nameWidth)} ${"P".padStart(3)} ${"W".padStart(3)} ${"D".padStart(3)} ${"L".padStart(3)} ${"GD".padStart(4)} ${"Pts".padStart(4)}`,
    ),
  );

  for (const r of rows) {
    const rank = String(r.rank).padStart(2);
    const name = clip(r.team, nameWidth).padEnd(nameWidth);
    const gd = (r.goalDifference > 0 ? `+${r.goalDifference}` : String(r.goalDifference)).padStart(4);
    const line =
      `${rank} ${name} ${String(r.played).padStart(3)} ${String(r.won).padStart(3)} ` +
      `${String(r.drawn).padStart(3)} ${String(r.lost).padStart(3)} ${gd} ${theme.bold(String(r.points).padStart(4))}`;
    lines.push(line);
  }
  return lines.join("\n");
}

function clip(s: string, width: number): string {
  return s.length > width ? s.slice(0, width - 1) + "" : s;
}
