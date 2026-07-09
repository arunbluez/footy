import { REPO_URL } from "./constants.js";

/** Base class for all footy errors — carries a user-facing, stack-free message. */
export class FootyError extends Error {
  /** Optional extra hint printed on a dim second line. */
  readonly hint?: string;
  constructor(message: string, hint?: string) {
    super(message);
    this.name = "FootyError";
    this.hint = hint;
  }
}

/** Upstream returned something we could not normalize (PRD §10). */
export class ParseError extends FootyError {
  constructor(source: string, detail?: string) {
    super(
      `${source} changed something — footy could not read its response.`,
      `Please open an issue so we can fix the adapter: ${REPO_URL}/issues${
        detail ? `\n(${detail})` : ""
      }`,
    );
    this.name = "ParseError";
  }
}

/** Upstream blocked us (403/429) (PRD §8.4, §10). */
export class RateLimitedError extends FootyError {
  constructor(source: string) {
    super(
      `${source} is rate-limiting requests right now.`,
      `Try again shortly, or add an API-Football key to use a richer source:\n  footy config set apifootball.key <YOUR_KEY>`,
    );
    this.name = "RateLimitedError";
  }
}

/** No network / host unreachable (PRD §10). */
export class NetworkError extends FootyError {
  constructor(source: string, detail?: string) {
    super(
      `Could not reach ${source}${detail ? ` (${detail})` : ""}.`,
      "Check your connection. footy will show the last cached data if any exists.",
    );
    this.name = "NetworkError";
  }
}

/** Unknown league slug — may carry a "did you mean" suggestion (PRD §10). */
export class UnknownLeagueError extends FootyError {
  constructor(slug: string, suggestion?: string) {
    super(
      `Unknown league "${slug}".`,
      suggestion
        ? `Did you mean \`${suggestion}\`? Run \`footy leagues\` to see all slugs.`
        : "Run `footy leagues` to see all supported slugs.",
    );
    this.name = "UnknownLeagueError";
  }
}

/** No adapter can serve the request (PRD §8.3 fallback tail). */
export class NoAdapterError extends FootyError {
  constructor(message: string, hint?: string) {
    super(message, hint);
    this.name = "NoAdapterError";
  }
}
