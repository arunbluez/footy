import { saveConfig } from "@footy/core";
import type { Context } from "../context.js";
import { leagueLabel } from "../util.js";

/** `footy follow <team-or-league>` — add to config.general.follows. */
export function followCommand(ctx: Context, target: string): number {
  const { config, theme, env } = ctx;
  const value = target.trim().toLowerCase();
  if (!value) {
    process.stderr.write(theme.red("Nothing to follow — pass a team or league.") + "\n");
    return 1;
  }
  if (config.general.follows.includes(value)) {
    process.stdout.write(theme.dim(`Already following ${leagueLabel(value)}.`) + "\n");
    return 0;
  }
  const next = structuredClone(config);
  next.general.follows.push(value);
  saveConfig(next, env);
  process.stdout.write(`${theme.green("✓")} Following ${theme.bold(leagueLabel(value))}.\n`);
  return 0;
}

/** `footy unfollow <team-or-league>` — remove from config.general.follows. */
export function unfollowCommand(ctx: Context, target: string): number {
  const { config, theme, env } = ctx;
  const value = target.trim().toLowerCase();
  if (!config.general.follows.includes(value)) {
    process.stdout.write(theme.dim(`Not following ${leagueLabel(value)}.`) + "\n");
    return 0;
  }
  const next = structuredClone(config);
  next.general.follows = next.general.follows.filter((f) => f !== value);
  saveConfig(next, env);
  process.stdout.write(`${theme.green("✓")} Unfollowed ${theme.bold(leagueLabel(value))}.\n`);
  return 0;
}
