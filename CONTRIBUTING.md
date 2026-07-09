# Contributing to footy

Thanks for helping! `footy` is designed to be small enough to read in one
sitting, and contributions are meant to be self-contained. Two of the most
valuable things you can do — adding a league and adding an adapter — are
walkthroughs below.

## Setup

```bash
pnpm install
pnpm build
pnpm test        # runs against recorded JSON fixtures — no network required
```

Everything is TypeScript, ESM, Node ≥ 20. `packages/core` has **zero UI
dependencies**; all rendering lives in `packages/cli`.

## Add a league in 30 minutes

1. Open `packages/core/src/leagues.ts` and add an entry to the `LEAGUES` array:

   ```ts
   { slug: "por", name: "Primeira Liga", shortName: "Primeira",
     espn: "por.1", apiFootballId: 94, footballDataCode: "PPL" },
   ```

   - `slug` is the short code users type (`footy table por`).
   - `espn` is the ESPN scoreboard slug. **Verify it against the live API** —
     don't guess:
     `curl "https://site.api.espn.com/apis/site/v2/sports/soccer/por.1/scoreboard"`
   - `apiFootballId` / `footballDataCode` are optional; add what you can confirm.

2. Add a test in `packages/core/test/leagues.test.ts` asserting the mapping.
3. `pnpm test`. Done — every adapter that supports the league now serves it, and
   it shows up in `footy leagues`.

## Add an adapter

Adapters implement the `Adapter` interface (`packages/core/src/types.ts`). The
cleanest starting point is to copy `packages/core/src/adapters/football-data.ts`
(the simplest one) and point it at your source.

Your adapter must:

- Declare honest `capabilities` (`live`, `events`, `standings`, `requiresKey`).
- Return the **normalized** `Match` / `Standing` types — never leak the upstream
  shape. Treat every upstream field as optional and normalize defensively.
- Go through `fetchJson` (User-Agent, timeouts, backoff) and the `cache` helpers.
- Be covered by a test using a **recorded fixture** in
  `packages/core/test/fixtures/`. Commit a real sample response (trimmed is
  fine) so tests never touch the network.

Then register it in `packages/core/src/registry.ts`. Resolution automatically
prefers the highest-capability available adapter, so you usually don't need to
touch the ranking.

> **Ideal first community adapter:** [OpenLigaDB](https://www.openligadb.de/)
> (keyless, great Bundesliga coverage). It's a `good-first-issue`.

## Good first issues

- New league slugs (see above).
- A new adapter (OpenLigaDB is the ideal first one).
- Windows Terminal / emoji rendering quirks — test the `--ascii` fallback.
- Translations of team short names.

## Style

- Match the surrounding code: small, total helper functions; no throwing on
  unexpected upstream input; user-facing errors are friendly and never dump a
  stack trace.
- `pnpm lint && pnpm typecheck && pnpm test` must pass.
- Never log or commit API keys. `footy config` redacts them for a reason.

## Commits & releases

We use [Changesets](https://github.com/changesets/changesets). If your change is
user-visible, run `pnpm changeset` and describe it — that drives the changelog
and version bump.
