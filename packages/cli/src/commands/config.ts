import { configPath, redactConfig, saveConfig, setConfigValue } from "@footy/core";
import type { Context } from "../context.js";

/** `footy config` — print config path + current config with secrets redacted. */
export function configShowCommand(ctx: Context): number {
  const { config, theme, options, env } = ctx;
  const redacted = redactConfig(config);
  if (options.json) {
    process.stdout.write(JSON.stringify({ path: configPath(env), config: redacted }, null, 2) + "\n");
    return 0;
  }
  process.stdout.write(theme.dim(`config: ${configPath(env)}`) + "\n\n");
  process.stdout.write(`${theme.bold("default leagues")}  ${redacted.general.defaultLeagues.join(", ") || theme.dim("(none)")}\n`);
  process.stdout.write(`${theme.bold("follows")}         ${redacted.general.follows.join(", ") || theme.dim("(none)")}\n`);
  const af = redacted.adapters.apifootball?.key;
  const fd = redacted.adapters.footballdata?.key;
  process.stdout.write(`${theme.bold("api-football")}    ${af ? theme.green(af) : theme.dim("(no key)")}\n`);
  process.stdout.write(`${theme.bold("football-data")}   ${fd ? theme.green(fd) : theme.dim("(no key)")}\n`);
  return 0;
}

/** `footy config set <key> <value>` — update and persist a single config key. */
export function configSetCommand(ctx: Context, key: string, value: string): number {
  const { config, theme, env } = ctx;
  try {
    const next = setConfigValue(config, key, value);
    saveConfig(next, env);
    // Never echo the value back — it may be a secret (PRD §8.5).
    process.stdout.write(`${theme.green("✓")} Set ${theme.bold(key)}.\n`);
    return 0;
  } catch (err) {
    process.stderr.write(theme.red(err instanceof Error ? err.message : String(err)) + "\n");
    return 1;
  }
}
