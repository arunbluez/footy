import {
  loadConfig,
  Registry,
  type AdapterName,
  type FootyConfig,
  type Match,
  type Standing,
  SCHEMA_VERSION,
} from "@footy/core";
import { makeTheme, resolveColor, type Theme } from "./render/theme.js";

/** Global flags parsed once and threaded to every command. */
export interface GlobalOptions {
  json: boolean;
  color: boolean;
  ascii: boolean;
  adapter?: AdapterName;
}

export interface Context {
  config: FootyConfig;
  registry: Registry;
  theme: Theme;
  options: GlobalOptions;
  env: NodeJS.ProcessEnv;
}

export function buildContext(raw: {
  json?: boolean;
  noColor?: boolean;
  ascii?: boolean;
  adapter?: string;
  env?: NodeJS.ProcessEnv;
}): Context {
  const env = raw.env ?? process.env;
  const config = loadConfig(env);
  const color = resolveColor({ noColorFlag: raw.noColor, env });
  const options: GlobalOptions = {
    json: Boolean(raw.json),
    color,
    ascii: Boolean(raw.ascii),
    adapter: normalizeAdapter(raw.adapter),
  };
  const registry = new Registry({ config, force: options.adapter, env });
  const theme = makeTheme({ color });
  return { config, registry, theme, options, env };
}

function normalizeAdapter(name: string | undefined): AdapterName | undefined {
  if (!name) return undefined;
  if (name === "espn" || name === "api-football" || name === "football-data") return name;
  throw new Error(
    `Unknown adapter "${name}". Valid: espn, api-football, football-data.`,
  );
}

/** Stable, versioned JSON envelope for `--json` (PRD §7.3). */
export function jsonEnvelope(payload: { matches?: Match[]; standings?: Standing[] }): string {
  return JSON.stringify(
    {
      schemaVersion: SCHEMA_VERSION,
      ...(payload.matches ? { matches: payload.matches } : {}),
      ...(payload.standings ? { standings: payload.standings } : {}),
    },
    null,
    2,
  );
}
