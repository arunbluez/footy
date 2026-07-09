import { getMatches, type Match } from "@footy/core";
import type { Context } from "../context.js";
import { jsonEnvelope } from "../context.js";
import { renderMatches } from "../render/matches.js";
import { requireLeague, spanRange, printError } from "../util.js";

export interface MatchesArgs {
  league?: string;
  team?: string;
  next?: number;
  past?: number;
}

/**
 * `footy matches [league] [--team] [--next N] [--past N]` — fixtures & results.
 * With no league, spans the user's default leagues. Kickoffs render in local tz.
 */
export async function matchesCommand(ctx: Context, args: MatchesArgs): Promise<number> {
  const { registry, theme, options, config } = ctx;
  const leagues = args.league
    ? [requireLeague(args.league)]
    : config.general.defaultLeagues.map(requireLeague);

  const past = args.past ?? (args.next !== undefined ? 0 : 1);
  const next = args.next ?? 7;
  const range = spanRange(past, next);

  let all: Match[];
  try {
    const perLeague = await Promise.all(
      leagues.map(async (l) => {
        try {
          return await getMatches(registry, l, range);
        } catch (err) {
          printError(err, theme);
          return [] as Match[];
        }
      }),
    );
    all = perLeague.flat();
  } catch (err) {
    printError(err, theme);
    return 1;
  }

  if (args.team) {
    const needle = args.team.toLowerCase();
    all = all.filter(
      (m) =>
        m.home.name.toLowerCase().includes(needle) ||
        m.away.name.toLowerCase().includes(needle) ||
        m.home.shortName.toLowerCase().includes(needle) ||
        m.away.shortName.toLowerCase().includes(needle),
    );
  }

  if (options.json) {
    process.stdout.write(jsonEnvelope({ matches: all }) + "\n");
    return 0;
  }

  process.stdout.write(renderMatches(all, { theme, ascii: options.ascii }) + "\n");
  return 0;
}
