# ⚽ footy

**Live football scores, fixtures and league tables — in your terminal.**
Zero-install via `npx`, zero-config, no API key required.

```bash
npx @arunbluez/footy
```

That's it. No signup, no key, no `brew tap`. You get today's matches in under two
seconds, powered by ESPN's public API. Add your own API-Football key later to
unlock live scorers, cards and lineups.

> **Status:** early days (v0.1). Published as [`@arunbluez/footy`](https://www.npmjs.com/package/@arunbluez/footy);
> the command it installs is just `footy`. Everything below works against real data.

---

## Quick start

```bash
# Today's matches (live first, then today's fixtures)
npx @arunbluez/footy

# Only what's in play, as a live auto-refreshing panel (the fun one)
npx @arunbluez/footy live --watch

# Fixtures & results for a league
npx @arunbluez/footy matches epl --next 7

# A league table
npx @arunbluez/footy table laliga
```

Install it globally so you can just type `footy`:

```bash
npm install -g @arunbluez/footy
footy
footy live --watch
```

## Commands

| Command | What it does |
| --- | --- |
| `footy` | Smart default: live matches first, then today's fixtures for your leagues. |
| `footy live` | In-play matches, one render. |
| `footy live -w` | Auto-refreshing full-screen panel. `--interval <s>` (min 30s). `q` to quit. |
| `footy matches [league]` | Fixtures & results. `--team <name>`, `--next N`, `--past N`. |
| `footy table <league>` | League standings. |
| `footy follow <team-or-league>` | Save a favourite. |
| `footy unfollow <…>` | Remove a favourite. |
| `footy leagues` | List supported leagues, slugs, and which adapter serves each. |
| `footy config` | Show config path + current config (keys redacted). |
| `footy config set <key> <value>` | e.g. `footy config set apifootball.key XXXX`. |

**Global flags:** `--json` (stable, versioned schema), `--no-color`, `--ascii`
(emoji-free for legacy terminals), `--adapter <name>` (force a data source).

## League slugs

Short human codes, mapped to each adapter internally:

| slug | league | | slug | league |
| --- | --- | --- | --- | --- |
| `wc` | FIFA World Cup | | `seriea` | Serie A |
| `epl` | Premier League | | `ligue1` | Ligue 1 |
| `bl1` | Bundesliga | | `ucl` | Champions League |
| `laliga` | La Liga | | `mls` | MLS |

Run `footy leagues` for the live list.

## Richer data (optional)

`footy` works fully with **zero configuration** on ESPN. If you want live
scorers, cards and possession, bring your own [API-Football](https://www.api-football.com/)
key (the free tier is ≈100 requests/day, which `footy` tracks locally and warns
you about before you hit it):

```bash
footy config set apifootball.key YOUR_KEY
```

`footy` automatically picks the richest available source for each request and
falls back to ESPN if a keyed source is throttled. You never see a broken screen.

## `--json` output

Every command supports `--json`, emitting the **normalized** schema (never the
raw upstream response). It is versioned (`schemaVersion: 1`) and treated as a
public contract — safe for scripts and `tmux` status bars.

```bash
footy live --json | jq '.matches[] | {home: .home.shortName, away: .away.shortName, min: .minute}'
```

## How it works

`footy` is a tiny, readable monorepo:

```
packages/core   # adapters, normalized types, cache, config — zero UI deps
packages/cli    # the command surface + ANSI rendering
apps/menubar    # reserved for a phase-2 Tauri menu bar app (same core)
```

Data comes from **adapters** behind one interface. v1 ships three:

- **`espn`** — the keyless default. No signup, works everywhere.
- **`api-football`** — BYO key. Adds scorers, cards, live minutes.
- **`football-data`** — BYO key. Fixtures & standings (free-tier scores are delayed).

Adding a new source or league is a small, self-contained contribution — see
[CONTRIBUTING.md](./CONTRIBUTING.md).

### Good manners

`footy` is a polite API citizen: a project-identifying User-Agent, a 30s minimum
poll interval, one scoreboard call per league per refresh, on-disk caching with
sensible TTLs, and immediate backoff (never a retry storm) if a source rate-limits
us.

## Development

```bash
pnpm install
pnpm build       # tsc across packages
pnpm test        # vitest against recorded fixtures — no network needed
pnpm typecheck
pnpm lint
pnpm footy       # run the CLI from source
```

## Naming

The unscoped `footy` name on npm is taken by an abandoned CLI, so this ships as
the scoped **`@arunbluez/footy`** — but the binary it installs is just `footy`
(the scope only affects the install command). The command name is tracked in the
code as a single `PKG_NAME` constant.

## License

MIT © 2026
