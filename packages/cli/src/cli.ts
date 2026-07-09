import { Command } from "commander";
import { PKG_NAME } from "@footy/core";
import { buildContext, type GlobalOptions } from "./context.js";
import { printError } from "./util.js";
import { defaultCommand } from "./commands/default.js";
import { liveCommand } from "./commands/live.js";
import { matchesCommand } from "./commands/matches.js";
import { tableCommand } from "./commands/table.js";
import { followCommand, unfollowCommand } from "./commands/follow.js";
import { leaguesCommand } from "./commands/leagues.js";
import { configShowCommand, configSetCommand } from "./commands/config.js";

// Replaced at build time by tsup's `define` with the package.json version.
// The `typeof` guard keeps this safe under vitest, which imports the source
// without that substitution.
declare const __FOOTY_VERSION__: string;
const VERSION = typeof __FOOTY_VERSION__ !== "undefined" ? __FOOTY_VERSION__ : "0.0.0-dev";

/**
 * Build the commander program. Global flags (--json, --no-color, --adapter,
 * --ascii) are declared once at the root and read back from the top-level
 * program inside each action so subcommands inherit them.
 */
export function buildProgram(argv: string[]): Command {
  const program = new Command();

  program
    .name(PKG_NAME)
    .description("Live football scores, fixtures and tables in your terminal.")
    .version(VERSION, "-v, --version")
    .option("--json", "output normalized JSON (stable, versioned schema)")
    .option("--no-color", "disable ANSI color")
    .option("--ascii", "ASCII-only glyphs (no emoji) for legacy terminals")
    .option("--adapter <name>", "force a data source: espn | api-football | football-data")
    .enablePositionalOptions()
    .showHelpAfterError();

  const ctxFor = (): ReturnType<typeof buildContext> => {
    const g = program.opts<{ json?: boolean; color?: boolean; ascii?: boolean; adapter?: string }>();
    return buildContext({
      json: g.json,
      noColor: g.color === false,
      ascii: g.ascii,
      adapter: g.adapter,
    });
  };

  // Default action: `footy` with no subcommand → smart default view.
  program.action(async () => {
    process.exitCode = await run2(() => defaultCommand(ctxFor()));
  });

  program
    .command("live")
    .description("in-play matches (add -w to watch)")
    .argument("[league]", "restrict to one league slug")
    .option("-w, --watch", "auto-refreshing full-screen panel")
    .option("--interval <seconds>", "watch poll interval (min 30s)", (v) => parseInt(v, 10))
    .action(async (league, opts) => {
      process.exitCode = await run2(() =>
        liveCommand(ctxFor(), { league, watch: opts.watch, interval: opts.interval }),
      );
    });

  program
    .command("matches")
    .description("fixtures and results")
    .argument("[league]", "league slug (defaults to your configured leagues)")
    .option("--team <name>", "filter by team name")
    .option("--next <n>", "days ahead to include", (v) => parseInt(v, 10))
    .option("--past <n>", "days back to include", (v) => parseInt(v, 10))
    .action(async (league, opts) => {
      process.exitCode = await run2(() =>
        matchesCommand(ctxFor(), { league, team: opts.team, next: opts.next, past: opts.past }),
      );
    });

  program
    .command("table")
    .description("league standings")
    .argument("<league>", "league slug, e.g. epl, bl1, laliga")
    .action(async (league) => {
      process.exitCode = await run2(() => tableCommand(ctxFor(), league));
    });

  program
    .command("follow")
    .description("follow a team or league")
    .argument("<target>", "team name or league slug")
    .action((target) => {
      process.exitCode = runSync(() => followCommand(ctxFor(), target));
    });

  program
    .command("unfollow")
    .description("stop following a team or league")
    .argument("<target>", "team name or league slug")
    .action((target) => {
      process.exitCode = runSync(() => unfollowCommand(ctxFor(), target));
    });

  program
    .command("leagues")
    .description("list supported leagues, slugs and adapters")
    .action(() => {
      process.exitCode = runSync(() => leaguesCommand(ctxFor()));
    });

  const config = program.command("config").description("show config path and current config");
  config.action(() => {
    process.exitCode = runSync(() => configShowCommand(ctxFor()));
  });
  config
    .command("set")
    .description("set a config value")
    .argument("<key>", "e.g. apifootball.key, general.default_leagues")
    .argument("<value>", "value to set")
    .action((key, value) => {
      process.exitCode = runSync(() => configSetCommand(ctxFor(), key, value));
    });

  program.configureOutput({
    writeErr: (str) => process.stderr.write(str),
  });

  void argv;
  return program;
}

/** Run an async command, converting thrown errors into a non-zero exit code. */
async function run2(fn: () => Promise<number>): Promise<number> {
  try {
    return await fn();
  } catch (err) {
    const theme = buildContext({}).theme;
    printError(err, theme);
    return 1;
  }
}

function runSync(fn: () => number): number {
  try {
    return fn();
  } catch (err) {
    const theme = buildContext({}).theme;
    printError(err, theme);
    return 1;
  }
}

export type { GlobalOptions };
