import pc from "picocolors";

/**
 * Color theme. Respects `--no-color`, the `NO_COLOR` env convention, and
 * non-TTY output. When disabled every helper is an identity function so the
 * same render code produces clean plain text for pipes and `--json`-adjacent
 * scripting.
 */
export interface Theme {
  enabled: boolean;
  dim: (s: string) => string;
  bold: (s: string) => string;
  live: (s: string) => string;
  green: (s: string) => string;
  yellow: (s: string) => string;
  red: (s: string) => string;
  cyan: (s: string) => string;
  gray: (s: string) => string;
  inverse: (s: string) => string;
}

const identity = (s: string): string => s;

export function makeTheme(opts: { color: boolean }): Theme {
  const enabled = opts.color;
  if (!enabled) {
    return {
      enabled: false,
      dim: identity,
      bold: identity,
      live: identity,
      green: identity,
      yellow: identity,
      red: identity,
      cyan: identity,
      gray: identity,
      inverse: identity,
    };
  }
  return {
    enabled: true,
    dim: pc.dim,
    bold: pc.bold,
    live: (s) => pc.bold(pc.green(s)),
    green: pc.green,
    yellow: pc.yellow,
    red: pc.red,
    cyan: pc.cyan,
    gray: pc.gray,
    inverse: pc.inverse,
  };
}

/**
 * Decide whether color should be on, honoring (in priority order):
 * explicit --no-color, NO_COLOR env, FORCE_COLOR env, then TTY detection.
 */
export function resolveColor(opts: {
  noColorFlag?: boolean;
  env?: NodeJS.ProcessEnv;
  isTTY?: boolean;
}): boolean {
  const env = opts.env ?? process.env;
  if (opts.noColorFlag) return false;
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== "") return false;
  if (env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== "" && env.FORCE_COLOR !== "0") return true;
  return opts.isTTY ?? Boolean(process.stdout.isTTY);
}
