import type { Adapter, AdapterName, DateRange, LeagueSlug, Match, Standing } from "./types.js";
import type { FootyConfig } from "./config.js";
import { createEspnAdapter } from "./adapters/espn.js";
import { createApiFootballAdapter } from "./adapters/api-football.js";
import { createFootballDataAdapter } from "./adapters/football-data.js";
import { NoAdapterError, RateLimitedError } from "./errors.js";

/**
 * Adapter resolution (PRD §8.3): for each request pick the highest-capability
 * adapter that supports the league and has credentials, then fall back
 * gracefully (API-Football w/ key → ESPN → error). A forced adapter (`--adapter`)
 * short-circuits the ranking.
 */

export interface RegistryOptions {
  config: FootyConfig;
  /** Force a specific adapter by name (CLI --adapter flag). */
  force?: AdapterName;
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}

export class Registry {
  private readonly adapters: Adapter[];
  private readonly force?: AdapterName;

  constructor(opts: RegistryOptions) {
    const { config, fetchImpl, env } = opts;
    this.force = opts.force;
    // Order matters only as a tie-breaker; ranking is by capability below.
    this.adapters = [
      createApiFootballAdapter({ key: config.adapters.apifootball?.key, fetchImpl, env }),
      createFootballDataAdapter({ key: config.adapters.footballdata?.key, fetchImpl, env }),
      createEspnAdapter({ fetchImpl, env }),
    ];
  }

  /** All registered adapters (for `footy leagues`). */
  all(): Adapter[] {
    return this.adapters;
  }

  /** The adapter that would serve `feature` for `league`, if any. */
  resolve(league: LeagueSlug, feature: "matches" | "live" | "standings"): Adapter | undefined {
    if (this.force) {
      const forced = this.adapters.find((a) => a.name === this.force);
      return forced && this.canServe(forced, league, feature) ? forced : undefined;
    }
    return this.ranked(league, feature)[0];
  }

  /** Ranked candidates (best first) that can serve the request. */
  ranked(league: LeagueSlug, feature: "matches" | "live" | "standings"): Adapter[] {
    return this.adapters
      .filter((a) => a.isAvailable() && this.canServe(a, league, feature))
      .sort((a, b) => this.score(b, feature) - this.score(a, feature));
  }

  private canServe(a: Adapter, league: LeagueSlug, feature: "matches" | "live" | "standings"): boolean {
    if (!a.supportedLeagues().includes(league)) return false;
    if (feature === "live" && !a.capabilities.live) return false;
    if (feature === "standings" && (!a.capabilities.standings || !a.getStandings)) return false;
    return true;
  }

  /** Higher score = richer. Events > live > standings, keyless breaks ties last. */
  private score(a: Adapter, feature: "matches" | "live" | "standings"): number {
    let s = 0;
    if (a.capabilities.events) s += 4;
    if (a.capabilities.live) s += 2;
    if (a.capabilities.standings) s += 1;
    // Prefer richer (keyed) sources when available.
    if (a.capabilities.requiresKey) s += 1;
    if (feature === "live" && a.capabilities.live) s += 1;
    return s;
  }

  /**
   * Run a request through the ranked adapters, falling back to the next on a
   * rate-limit/quota block so a throttled premium source degrades to ESPN
   * rather than erroring (PRD §8.3, §9).
   */
  async withFallback<T>(
    league: LeagueSlug,
    feature: "matches" | "live" | "standings",
    run: (a: Adapter) => Promise<T>,
    onFallback?: (from: Adapter, to: Adapter) => void,
  ): Promise<{ result: T; adapter: Adapter }> {
    const candidates = this.force
      ? [this.adapters.find((a) => a.name === this.force)].filter((a): a is Adapter => Boolean(a) && this.canServe(a as Adapter, league, feature))
      : this.ranked(league, feature);

    if (candidates.length === 0) {
      throw new NoAdapterError(
        `No adapter can serve "${feature}" for league "${league}".`,
        "Run `footy leagues` to see coverage, or add an API-Football key for more leagues.",
      );
    }

    let lastErr: unknown;
    for (let i = 0; i < candidates.length; i++) {
      const adapter = candidates[i]!;
      try {
        const result = await run(adapter);
        return { result, adapter };
      } catch (err) {
        lastErr = err;
        const next = candidates[i + 1];
        // Only fall back for quota/rate blocks; real errors propagate.
        if (err instanceof RateLimitedError && next) {
          onFallback?.(adapter, next);
          continue;
        }
        throw err;
      }
    }
    throw lastErr instanceof Error ? lastErr : new NoAdapterError(`Request failed for "${league}".`);
  }
}

/** Convenience: matches for a league via the resolved adapter, with fallback. */
export async function getMatches(
  registry: Registry,
  league: LeagueSlug,
  range: DateRange,
): Promise<Match[]> {
  const { result } = await registry.withFallback(league, "matches", (a) => a.getMatches(league, range));
  return result;
}

/** Convenience: live matches across a set of leagues (each independently resolved). */
export async function getLive(registry: Registry, leagues: LeagueSlug[]): Promise<Match[]> {
  const perLeague = await Promise.all(
    leagues.map(async (league) => {
      try {
        const { result } = await registry.withFallback(league, "live", (a) => a.getLive(league));
        return result;
      } catch {
        return [] as Match[];
      }
    }),
  );
  return perLeague.flat();
}

/** Convenience: standings for a league via the resolved adapter, with fallback. */
export async function getStandings(registry: Registry, league: LeagueSlug): Promise<Standing[]> {
  const { result } = await registry.withFallback(league, "standings", (a) => {
    if (!a.getStandings) throw new NoAdapterError(`${a.name} has no standings support.`);
    return a.getStandings(league);
  });
  return result;
}
