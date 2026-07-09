import { getLive, type Match } from "@footy/core";
import type { Context } from "../context.js";
import { jsonEnvelope } from "../context.js";
import { renderMatches } from "../render/matches.js";
import { requireLeague, printError } from "../util.js";
import { runWatch } from "./watch.js";

export interface LiveArgs {
  league?: string;
  watch?: boolean;
  interval?: number;
}

/** `footy live [-w] [--interval N]` — in-play matches, one render or watch loop. */
export async function liveCommand(ctx: Context, args: LiveArgs): Promise<number> {
  const { registry, theme, options, config } = ctx;
  const leagues = args.league
    ? [requireLeague(args.league)]
    : dedupe([...config.general.defaultLeagues, ...leagueFollows(config.general.follows)]).map(requireLeagueSafe).filter((s): s is string => s !== undefined);

  const fetchLive = (): Promise<Match[]> => getLive(registry, leagues.length > 0 ? leagues : config.general.defaultLeagues);

  if (args.watch) {
    return runWatch(ctx, { fetchLive, interval: args.interval });
  }

  try {
    const matches = await fetchLive();
    if (options.json) {
      process.stdout.write(jsonEnvelope({ matches }) + "\n");
      return 0;
    }
    if (matches.length === 0) {
      process.stdout.write(theme.dim("No matches in play right now.") + "\n");
      return 0;
    }
    process.stdout.write(renderMatches(matches, { theme, ascii: options.ascii }) + "\n");
    return 0;
  } catch (err) {
    printError(err, theme);
    return 1;
  }
}

function dedupe(arr: string[]): string[] {
  return [...new Set(arr)];
}

/** Keep only follows that are known league slugs (team follows aren't live-queryable directly). */
function leagueFollows(follows: string[]): string[] {
  return follows;
}

function requireLeagueSafe(slug: string): string | undefined {
  try {
    return requireLeague(slug);
  } catch {
    return undefined;
  }
}
