import { getLive, getMatches, type Match } from "@footy/core";
import type { Context } from "../context.js";
import { jsonEnvelope } from "../context.js";
import { renderMatches } from "../render/matches.js";
import { PKG_NAME } from "@footy/core";
import { requireLeague, todayRange, printError } from "../util.js";

/**
 * Smart default view (PRD §6): live matches first, then today's fixtures for the
 * followed / default leagues. Fits ~10–15 lines; truncates with a "+N more" hint.
 * On an empty day, shows the next upcoming fixtures instead of a blank screen.
 */
export async function defaultCommand(ctx: Context): Promise<number> {
  const { registry, theme, options, config } = ctx;
  const leagues = (config.general.defaultLeagues.length > 0
    ? config.general.defaultLeagues
    : ["wc"]
  )
    .map(safeLeague)
    .filter((s): s is string => s !== undefined);

  try {
    const [live, today] = await Promise.all([
      getLive(registry, leagues).catch(() => [] as Match[]),
      Promise.all(leagues.map((l) => getMatches(registry, l, todayRange()).catch(() => [] as Match[]))).then((r) => r.flat()),
    ]);

    // Merge, de-duplicating by id (a live match also appears in today's fixtures).
    const byId = new Map<string, Match>();
    for (const m of [...live, ...today]) byId.set(m.id, m);
    let matches = [...byId.values()];

    // Empty day → fall back to the next upcoming fixtures (PRD §10).
    let footnote = "";
    if (matches.length === 0) {
      const upcoming = await nextUpcoming(ctx, leagues);
      matches = upcoming;
      if (upcoming.length > 0) footnote = "No matches today — showing next fixtures.";
    }

    if (options.json) {
      process.stdout.write(jsonEnvelope({ matches }) + "\n");
      return 0;
    }

    if (matches.length === 0) {
      process.stdout.write(theme.dim(`No fixtures found. Try \`${PKG_NAME} leagues\` or follow a team.`) + "\n");
      return 0;
    }

    if (footnote) process.stdout.write(theme.dim(footnote) + "\n");
    process.stdout.write(
      renderMatches(matches, { theme, ascii: options.ascii, limit: 15, moreHint: `${PKG_NAME} matches` }) + "\n",
    );
    return 0;
  } catch (err) {
    printError(err, theme);
    return 1;
  }
}

async function nextUpcoming(ctx: Context, leagues: string[]): Promise<Match[]> {
  const { registry } = ctx;
  const now = Date.now();
  const from = new Date();
  const to = new Date();
  to.setDate(to.getDate() + 10);
  const perLeague = await Promise.all(
    leagues.map((l) => getMatches(registry, l, { from, to }).catch(() => [] as Match[])),
  );
  return perLeague
    .flat()
    .filter((m) => new Date(m.kickoff).getTime() >= now && m.status === "scheduled")
    .sort((a, b) => new Date(a.kickoff).getTime() - new Date(b.kickoff).getTime())
    .slice(0, 10);
}

function safeLeague(slug: string): string | undefined {
  try {
    return requireLeague(slug);
  } catch {
    return undefined;
  }
}
