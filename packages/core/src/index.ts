/**
 * @footy/core — public surface.
 *
 * Zero UI dependencies. Everything the CLI (and the phase-2 menu bar app)
 * needs to fetch and normalize football data lives here.
 */
export * from "./types.js";
export * from "./constants.js";
export * from "./errors.js";
export {
  LEAGUES,
  getLeague,
  isKnownLeague,
  allLeagueSlugs,
  suggestLeague,
} from "./leagues.js";
export type { LeagueMeta } from "./leagues.js";
export {
  loadConfig,
  saveConfig,
  setConfigValue,
  redactConfig,
  configPath,
  configDir,
  cacheDir,
  DEFAULT_CONFIG,
} from "./config.js";
export type { FootyConfig } from "./config.js";
export { quotaState, quotaIncrement } from "./quota.js";
export type { QuotaState } from "./quota.js";
export { TTL, cacheGet, cacheSet, cacheGetFresh, clearMemoryCache } from "./cache.js";
export { fetchJson } from "./http.js";
export { createEspnAdapter } from "./adapters/espn.js";
export { createApiFootballAdapter } from "./adapters/api-football.js";
export { createFootballDataAdapter } from "./adapters/football-data.js";
export {
  Registry,
  getMatches,
  getLive,
  getStandings,
} from "./registry.js";
export type { RegistryOptions } from "./registry.js";
