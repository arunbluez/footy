import { LEAGUES } from "@footy/core";
import type { Context } from "../context.js";
import { glyph } from "../render/format.js";

/**
 * `footy leagues` — list supported leagues, their slugs, and which adapters can
 * serve each (given current credentials).
 */
export function leaguesCommand(ctx: Context): number {
  const { registry, theme, options } = ctx;
  if (options.json) {
    const data = LEAGUES.map((l) => ({
      slug: l.slug,
      name: l.name,
      adapters: registry
        .all()
        .filter((a) => a.isAvailable() && a.supportedLeagues().includes(l.slug))
        .map((a) => a.name),
    }));
    process.stdout.write(JSON.stringify({ leagues: data }, null, 2) + "\n");
    return 0;
  }

  const slugWidth = Math.max(...LEAGUES.map((l) => l.slug.length));
  const nameWidth = Math.max(...LEAGUES.map((l) => l.name.length));
  process.stdout.write(theme.dim(`${glyph("ball", options.ascii)} Supported leagues\n`));
  for (const l of LEAGUES) {
    const serving = registry
      .all()
      .filter((a) => a.isAvailable() && a.supportedLeagues().includes(l.slug))
      .map((a) => a.name);
    const via = serving.length > 0 ? serving.join(", ") : "none (add a key)";
    process.stdout.write(
      `  ${theme.cyan(l.slug.padEnd(slugWidth))}  ${l.name.padEnd(nameWidth)}  ${theme.dim(via)}\n`,
    );
  }
  return 0;
}
