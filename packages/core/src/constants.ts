/**
 * Single source of truth for the package/binary name.
 *
 * The final npm name is still TBD (see PRD §11). Every user-facing string that
 * needs the command name references this constant so a rename is a one-line
 * change here rather than a find-and-replace across the codebase.
 */
export const PKG_NAME = "footy";

/** URL used in error messages that invite users to open an issue. */
export const REPO_URL = "https://github.com/arunbluez/footy";

/** Schema version for `--json` output. Treated as a public contract (PRD §7.3). */
export const SCHEMA_VERSION = 1 as const;

/** User-Agent sent with every upstream request, identifying the project (PRD §8.4). */
export const USER_AGENT = `${PKG_NAME}-cli (+${REPO_URL})`;
