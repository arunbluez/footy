import { describe, it, expect } from "vitest";
import { writeFileSync } from "node:fs";
import {
  loadConfig,
  saveConfig,
  setConfigValue,
  redactConfig,
  configPath,
  DEFAULT_CONFIG,
} from "../src/config.js";
import { tempEnv } from "./helpers.js";

describe("config", () => {
  it("returns defaults when no file exists", () => {
    const env = tempEnv();
    const cfg = loadConfig(env);
    expect(cfg.general.defaultLeagues).toEqual(["wc"]);
    expect(cfg.adapters.apifootball).toBeUndefined();
  });

  it("round-trips through TOML", () => {
    const env = tempEnv();
    let cfg = loadConfig(env);
    cfg = setConfigValue(cfg, "apifootball.key", "abcd1234");
    cfg = setConfigValue(cfg, "general.follows", "bayern, germany");
    saveConfig(cfg, env);

    const reloaded = loadConfig(env);
    expect(reloaded.adapters.apifootball?.key).toBe("abcd1234");
    expect(reloaded.general.follows).toEqual(["bayern", "germany"]);
  });

  it("honors XDG_CONFIG_HOME for the config path", () => {
    const env = tempEnv();
    expect(configPath(env)).toContain(env.XDG_CONFIG_HOME as string);
    expect(configPath(env)).toMatch(/config\.toml$/);
  });

  it("redacts secrets, keeping only the last 4 chars", () => {
    const cfg = structuredClone(DEFAULT_CONFIG);
    cfg.adapters.apifootball = { key: "supersecret9999" };
    const red = redactConfig(cfg);
    expect(red.adapters.apifootball?.key).toMatch(/\*+9999$/);
    expect(red.adapters.apifootball?.key).not.toContain("supersecret");
  });

  it("rejects unknown config keys", () => {
    const cfg = structuredClone(DEFAULT_CONFIG);
    expect(() => setConfigValue(cfg, "bogus.key", "x")).toThrow(/Unknown config key/);
  });

  it("survives a corrupt config file without throwing", () => {
    const env = tempEnv();
    saveConfig(DEFAULT_CONFIG, env);
    // Overwrite with garbage.
    writeFileSync(configPath(env), "this is not = valid toml [[[");
    const cfg = loadConfig(env);
    expect(cfg.general.defaultLeagues).toEqual(["wc"]);
  });
});
