# @footy/core

The engine behind [`footy`](https://www.npmjs.com/package/footy) — the terminal
football-scores CLI. Zero UI dependencies: adapters, normalized types, caching
and config, ready to be reused by the CLI and the planned menu bar app.

```ts
import { Registry, getLive, loadConfig } from "@footy/core";

const config = loadConfig();
const registry = new Registry({ config });
const live = await getLive(registry, ["wc", "epl"]);
```

- **Adapters** — `espn` (keyless), `api-football` and `football-data` (BYO key),
  behind one `Adapter` interface with capability-based resolution and fallback.
- **Normalized types** — `Match`, `Standing`, `MatchEvent`. The `--json` schema
  is exactly these shapes and is versioned (`SCHEMA_VERSION`).
- **Cache** — two-tier memory + disk with per-request-type TTLs.
- **Config** — TOML at `~/.footy/config.toml` (honours `XDG_CONFIG_HOME`).

See the [monorepo README](https://github.com/arunbluez/footy) for the full story
and [CONTRIBUTING](https://github.com/arunbluez/footy/blob/main/CONTRIBUTING.md)
for how to add an adapter.

MIT.
