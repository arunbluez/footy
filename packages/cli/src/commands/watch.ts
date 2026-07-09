import ansi from "ansi-escapes";
import type { Match } from "@footy/core";
import { PKG_NAME } from "@footy/core";
import type { Context } from "../context.js";
import { renderWatchPanel, type PanelState } from "../render/watch.js";
import { printError } from "../util.js";

/** Poll interval floor (PRD §6, §8.4): never poll faster than 30s. */
export const MIN_INTERVAL_S = 30;
export const DEFAULT_INTERVAL_S = 60;

// Control bytes, built without embedding raw control characters in the source.
const CTRL_C = String.fromCharCode(3);
const ESC = String.fromCharCode(27);
const ARROW_UP = ESC + "[A";
const ARROW_DOWN = ESC + "[B";

export interface WatchDeps {
  fetchLive: () => Promise<Match[]>;
  interval?: number;
}

/**
 * Full-screen live watch loop (PRD §7.2). Uses the alternate screen buffer like
 * htop and restores the terminal on exit. Re-renders once a second to tick the
 * countdown; refetches every `interval` seconds. Score changes between polls
 * flash for one render cycle. `q` or Ctrl-C quits cleanly.
 */
export async function runWatch(ctx: Context, deps: WatchDeps): Promise<number> {
  const { theme, options } = ctx;
  const interval = Math.max(MIN_INTERVAL_S, deps.interval ?? DEFAULT_INTERVAL_S);
  const out = process.stdout;

  // Non-interactive stdout (piped): do a single fetch+render and return.
  if (!out.isTTY) {
    const matches = await deps.fetchLive();
    out.write(
      renderWatchPanel({
        matches,
        theme,
        ascii: options.ascii,
        secondsToRefresh: interval,
        sourceLabel: sourceLabel(matches),
        flashIds: new Set(),
      }) + "\n",
    );
    return 0;
  }

  let matches: Match[] = [];
  let prevScores = new Map<string, string>();
  let flashIds = new Set<string>();
  let nextFetchAt = Date.now();
  let scrollOffset = 0;
  let stopped = false;

  const cleanup = (): void => {
    if (stopped) return;
    stopped = true;
    if (process.stdin.isTTY) process.stdin.setRawMode(false);
    process.stdin.pause();
    out.write(ansi.cursorShow);
    out.write(ansi.exitAlternativeScreen);
  };

  const render = (): void => {
    const secondsToRefresh = Math.max(0, Math.ceil((nextFetchAt - Date.now()) / 1000));
    const panel: PanelState = {
      matches,
      theme,
      ascii: options.ascii,
      secondsToRefresh,
      sourceLabel: sourceLabel(matches),
      flashIds,
      scrollOffset,
    };
    out.write(ansi.cursorTo(0, 0) + ansi.eraseDown + renderWatchPanel(panel));
  };

  // Enter alternate screen, hide cursor, put stdin in raw mode for key handling.
  out.write(ansi.enterAlternativeScreen);
  out.write(ansi.cursorHide);
  if (process.stdin.isTTY) process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding("utf8");

  const quit = (): void => {
    cleanup();
    process.exit(0);
  };

  const onKey = (key: string): void => {
    if (key === "q" || key === "Q" || key === CTRL_C || key === ESC) {
      quit();
    } else if (key === ARROW_UP || key === "k") {
      scrollOffset = Math.max(0, scrollOffset - 1);
      render();
    } else if (key === ARROW_DOWN || key === "j") {
      scrollOffset += 1;
      render();
    }
  };
  process.stdin.on("data", onKey);
  process.on("SIGINT", quit);
  process.on("SIGTERM", quit);

  const doFetch = async (): Promise<void> => {
    try {
      const fresh = await deps.fetchLive();
      // Detect score changes for the flash effect.
      const newFlash = new Set<string>();
      const nextScores = new Map<string, string>();
      for (const m of fresh) {
        const key = `${m.home.score ?? ""}-${m.away.score ?? ""}`;
        nextScores.set(m.id, key);
        const prev = prevScores.get(m.id);
        if (prev !== undefined && prev !== key) newFlash.add(m.id);
      }
      matches = fresh;
      prevScores = nextScores;
      flashIds = newFlash;
    } catch (err) {
      // Keep last frame on screen; only bail hard if we never got any data.
      if (matches.length === 0) {
        cleanup();
        printError(err, theme);
        process.exit(1);
      }
    } finally {
      nextFetchAt = Date.now() + interval * 1000;
    }
  };

  // Initial fetch + render, then tick every second.
  await doFetch();
  render();

  await new Promise<void>(() => {
    setInterval(() => {
      void (async () => {
        if (Date.now() >= nextFetchAt) {
          await doFetch();
        } else if (flashIds.size > 0) {
          // Clear the flash after one render cycle.
          flashIds = new Set();
        }
        render();
      })();
    }, 1000);
    // Never resolves; process.exit on quit tears everything down.
  });
  return 0;
}

function sourceLabel(matches: Match[]): string {
  const sources = new Set(matches.map((m) => m.source));
  if (sources.has("api-football")) return "via API-Football";
  if (sources.has("football-data")) return "via football-data.org";
  if (sources.has("espn")) return "via ESPN";
  return `via ${PKG_NAME}`;
}
