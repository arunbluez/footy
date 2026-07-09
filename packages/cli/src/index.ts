import { buildProgram } from "./cli.js";

/** Entry point invoked by bin/footy.mjs. Parses argv and runs the program. */
export async function run(argv: string[] = process.argv): Promise<void> {
  const program = buildProgram(argv);
  await program.parseAsync(argv);
}

// Re-export the pieces a programmatic consumer (or tests) may want.
export { buildProgram } from "./cli.js";
export { buildContext } from "./context.js";
export { renderMatches } from "./render/matches.js";
export { renderTable } from "./render/table.js";
export { renderWatchPanel } from "./render/watch.js";
