import { getStandings } from "@footy/core";
import type { Context } from "../context.js";
import { jsonEnvelope } from "../context.js";
import { renderTable } from "../render/table.js";
import { requireLeague, printError } from "../util.js";

/** `footy table <league>` — league standings. */
export async function tableCommand(ctx: Context, leagueArg: string): Promise<number> {
  const { registry, theme, options } = ctx;
  const league = requireLeague(leagueArg);
  try {
    const rows = await getStandings(registry, league);
    if (options.json) {
      process.stdout.write(jsonEnvelope({ standings: rows }) + "\n");
      return 0;
    }
    process.stdout.write(renderTable(rows, { theme, league, ascii: options.ascii }) + "\n");
    return 0;
  } catch (err) {
    printError(err, theme);
    return 1;
  }
}
