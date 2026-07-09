import type { LeagueSlug } from "./types.js";

/**
 * The canonical league registry. `slug` is the short human code footy exposes;
 * adapters map it to their own identifiers (e.g. ESPN's `eng.1`). Slugs were
 * verified against the live ESPN API — do not hardcode from memory (PRD E1-T1).
 */
export interface LeagueMeta {
  slug: LeagueSlug;
  /** Full display name. */
  name: string;
  /** Short label used in compact headers. */
  shortName: string;
  /** ESPN scoreboard slug, when ESPN covers this league. */
  espn?: string;
  /** API-Football numeric league id, when known. */
  apiFootballId?: number;
  /** football-data.org competition code, when known. */
  footballDataCode?: string;
}

export const LEAGUES: readonly LeagueMeta[] = [
  { slug: "wc", name: "FIFA World Cup", shortName: "World Cup", espn: "fifa.world", apiFootballId: 1, footballDataCode: "WC" },
  { slug: "epl", name: "English Premier League", shortName: "Premier League", espn: "eng.1", apiFootballId: 39, footballDataCode: "PL" },
  { slug: "bl1", name: "German Bundesliga", shortName: "Bundesliga", espn: "ger.1", apiFootballId: 78, footballDataCode: "BL1" },
  { slug: "laliga", name: "Spanish La Liga", shortName: "La Liga", espn: "esp.1", apiFootballId: 140, footballDataCode: "PD" },
  { slug: "seriea", name: "Italian Serie A", shortName: "Serie A", espn: "ita.1", apiFootballId: 135, footballDataCode: "SA" },
  { slug: "ligue1", name: "French Ligue 1", shortName: "Ligue 1", espn: "fra.1", apiFootballId: 61, footballDataCode: "FL1" },
  { slug: "ucl", name: "UEFA Champions League", shortName: "UCL", espn: "uefa.champions", apiFootballId: 2, footballDataCode: "CL" },
  { slug: "mls", name: "Major League Soccer", shortName: "MLS", espn: "usa.1", apiFootballId: 253, footballDataCode: "MLS" },
] as const;

const BY_SLUG = new Map(LEAGUES.map((l) => [l.slug, l]));

export function getLeague(slug: string): LeagueMeta | undefined {
  return BY_SLUG.get(slug);
}

export function isKnownLeague(slug: string): boolean {
  return BY_SLUG.has(slug);
}

export function allLeagueSlugs(): LeagueSlug[] {
  return LEAGUES.map((l) => l.slug);
}

/**
 * Cheap Levenshtein for "did you mean?" suggestions on an unknown slug.
 * Returns the closest known slug within an edit distance of 3, else undefined.
 */
export function suggestLeague(input: string): LeagueSlug | undefined {
  let best: { slug: string; dist: number } | undefined;
  for (const l of LEAGUES) {
    const d = levenshtein(input.toLowerCase(), l.slug);
    if (best === undefined || d < best.dist) best = { slug: l.slug, dist: d };
  }
  return best && best.dist <= 3 ? best.slug : undefined;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  let curr = new Array<number>(n + 1);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        (prev[j] ?? 0) + 1,
        (curr[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + cost,
      );
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n] ?? 0;
}
