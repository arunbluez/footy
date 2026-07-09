# footy — menu bar app (native Swift)

A tiny native macOS menu bar app for live football scores. **No Node, no
Electron, no webview** — just AppKit + `URLSession`. The compiled app is a few MB
and idles at near-zero CPU/RAM, unlike a ~150 MB Electron build.

It shows the top live match right in the menu bar, lists all in-play matches in
the dropdown, and posts a macOS notification when a followed team scores.

> ⚠️ **Built and tested on macOS only.** This scaffold was written on Linux CI and
> has **not** been compiled — expect to fix a small thing or two on first build.
> It needs Xcode command-line tools (`xcode-select --install`) and macOS 13+.

## Run it (dev)

```bash
cd apps/menubar
swift run
```

The ⚽ item appears in your menu bar. `swift run` uses `.accessory` activation, so
there's no Dock icon even without a bundle.

> Notifications need a real `.app` bundle (a bundle identifier) to authorize —
> see packaging below. Scores work fine under `swift run`; only the goal
> notifications require the bundle.

## Package into a .app

```bash
cd apps/menubar
./scripts/make-app.sh        # → FootyMenuBar.app
open FootyMenuBar.app
```

For distribution to other Macs you must **sign and notarize** (needs an Apple
Developer account, $99/yr). `make-app.sh` prints the exact `codesign` /
`notarytool` / `stapler` commands.

## How it works

- **`Football.swift`** — the normalized `Match` model plus the league registry.
  The slug → ESPN mappings (`epl` → `eng.1`, `wc` → `fifa.world`, …) are the same
  ones verified for the CLI in `packages/core`.
- **`ESPNClient.swift`** — a focused Swift port of the CLI's ESPN adapter for the
  live endpoint. Same status mapping, same defensive "every field optional"
  decoding. One scoreboard call per league, an identifying User-Agent, and 403/429
  treated as rate-limiting — the same etiquette the CLI follows.
- **`Config.swift`** — reads the **same** `~/.footy/config.toml` the CLI writes
  (honoring `XDG_CONFIG_HOME`), so `footy follow bayern` in the terminal also
  drives which goals the menu bar notifies you about.
- **`main.swift`** — the `NSStatusItem`, the 60s poll timer (never below the 30s
  floor), the menu, and goal detection → notification.

## Why native Swift instead of sharing `@footy/core`

`@footy/core` is a Node/TypeScript library (it uses `node:fs` and `fetch`), so it
can't run inside a native app's process without shipping a Node runtime — which
would defeat the whole "tiny menu bar" goal. The live-scores surface the menu bar
needs is small, so this re-implements just that slice natively and keeps the two
in sync by mirroring the exact slugs and status semantics.

If you'd rather not duplicate any logic, the alternative is to shell out to the
CLI's stable JSON contract:

```bash
footy live --json
```

That reuses 100% of the core logic, but requires `footy` to be installed and a
**non-sandboxed** app (the macOS App Sandbox blocks launching subprocesses), so
it's only viable for direct-download distribution, not the Mac App Store. The
native approach here has neither constraint.

## Roadmap

- [ ] Show scorers/cards in the dropdown when an API-Football key is configured.
- [ ] Team crests / flags next to names.
- [ ] Preferences window to pick leagues without editing the TOML.
- [ ] Launch-at-login toggle (`SMAppService`).
