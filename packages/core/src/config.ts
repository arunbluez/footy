import { homedir } from "node:os";
import { join } from "node:path";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { parse as parseToml, stringify as stringifyToml } from "smol-toml";
import { PKG_NAME } from "./constants.js";

/**
 * On-disk config shape. Mirrors the TOML in PRD §8.5. Everything is optional so
 * a missing or partial file never throws — we merge over sane defaults.
 */
export interface FootyConfig {
  general: {
    /** League slugs shown by the smart default view when nothing is live. */
    defaultLeagues: string[];
    /** Followed teams and/or leagues (free-form names + slugs). */
    follows: string[];
  };
  adapters: {
    apifootball?: { key?: string };
    footballdata?: { key?: string };
  };
}

export const DEFAULT_CONFIG: FootyConfig = {
  general: { defaultLeagues: ["wc"], follows: [] },
  adapters: {},
};

/** Config directory, honoring XDG_CONFIG_HOME (PRD §8.5). */
export function configDir(env: NodeJS.ProcessEnv = process.env): string {
  const xdg = env.XDG_CONFIG_HOME;
  if (xdg && xdg.trim() !== "") return join(xdg, PKG_NAME);
  return join(homedir(), `.${PKG_NAME}`);
}

export function configPath(env: NodeJS.ProcessEnv = process.env): string {
  return join(configDir(env), "config.toml");
}

export function cacheDir(env: NodeJS.ProcessEnv = process.env): string {
  return join(configDir(env), "cache");
}

/** Load config, merging the on-disk file over defaults. Never throws on a bad file. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): FootyConfig {
  const path = configPath(env);
  if (!existsSync(path)) return structuredClone(DEFAULT_CONFIG);
  try {
    const raw = parseToml(readFileSync(path, "utf8")) as Record<string, unknown>;
    return fromToml(raw);
  } catch {
    // A corrupt config should degrade to defaults, not crash the CLI.
    return structuredClone(DEFAULT_CONFIG);
  }
}

/** Persist config, creating the directory lazily. */
export function saveConfig(config: FootyConfig, env: NodeJS.ProcessEnv = process.env): void {
  mkdirSync(configDir(env), { recursive: true });
  writeFileSync(configPath(env), stringifyToml(toToml(config)), "utf8");
}

/**
 * Set a dotted key like `apifootball.key` or `general.default_leagues`.
 * Returns the updated config (caller persists). Kept intentionally small — the
 * surface is only what `footy config set` needs.
 */
export function setConfigValue(config: FootyConfig, key: string, value: string): FootyConfig {
  const next = structuredClone(config);
  switch (key) {
    case "apifootball.key":
      next.adapters.apifootball = { ...next.adapters.apifootball, key: value };
      break;
    case "footballdata.key":
      next.adapters.footballdata = { ...next.adapters.footballdata, key: value };
      break;
    case "general.default_leagues":
      next.general.defaultLeagues = splitList(value);
      break;
    case "general.follows":
      next.general.follows = splitList(value);
      break;
    default:
      throw new Error(
        `Unknown config key "${key}". Known keys: apifootball.key, footballdata.key, general.default_leagues, general.follows`,
      );
  }
  return next;
}

/** Redact secrets for display (PRD §8.5: never print keys). */
export function redactConfig(config: FootyConfig): FootyConfig {
  const c = structuredClone(config);
  if (c.adapters.apifootball?.key) c.adapters.apifootball.key = redact(c.adapters.apifootball.key);
  if (c.adapters.footballdata?.key) c.adapters.footballdata.key = redact(c.adapters.footballdata.key);
  return c;
}

function redact(secret: string): string {
  if (secret.length <= 4) return "****";
  return `${"*".repeat(Math.max(4, secret.length - 4))}${secret.slice(-4)}`;
}

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Map the snake_case TOML representation into the camelCase runtime shape. */
function fromToml(raw: Record<string, unknown>): FootyConfig {
  const general = (raw.general ?? {}) as Record<string, unknown>;
  const adapters = (raw.adapters ?? {}) as Record<string, unknown>;
  const apifootball = (adapters.apifootball ?? {}) as Record<string, unknown>;
  const footballdata = (adapters.footballdata ?? {}) as Record<string, unknown>;
  return {
    general: {
      defaultLeagues: asStringList(general.default_leagues) ?? DEFAULT_CONFIG.general.defaultLeagues,
      follows: asStringList(general.follows) ?? [],
    },
    adapters: {
      ...(typeof apifootball.key === "string" ? { apifootball: { key: apifootball.key } } : {}),
      ...(typeof footballdata.key === "string" ? { footballdata: { key: footballdata.key } } : {}),
    },
  };
}

function toToml(config: FootyConfig): Record<string, unknown> {
  const out: Record<string, unknown> = {
    general: {
      default_leagues: config.general.defaultLeagues,
      follows: config.general.follows,
    },
  };
  const adapters: Record<string, unknown> = {};
  if (config.adapters.apifootball?.key) adapters.apifootball = { key: config.adapters.apifootball.key };
  if (config.adapters.footballdata?.key) adapters.footballdata = { key: config.adapters.footballdata.key };
  if (Object.keys(adapters).length > 0) out.adapters = adapters;
  return out;
}

function asStringList(v: unknown): string[] | undefined {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  return undefined;
}
