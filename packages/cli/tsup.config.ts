import { defineConfig } from "tsup";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  version: string;
};

/**
 * Bundle only the private `@footy/core` workspace package into the CLI, so the
 * published `@arunbluez/footy` carries no workspace dependency. The small npm
 * libs (commander, picocolors, ansi-escapes, smol-toml) stay external and are
 * declared as real dependencies — bundling CJS libs like commander into ESM
 * breaks their internal `require()` calls, so we let Node load them natively.
 */
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node20",
  outDir: "dist",
  clean: true,
  dts: false,
  sourcemap: false,
  splitting: false,
  treeshake: true,
  noExternal: [/@footy\/core/],
  // Inject the published version so `footy --version` always tracks package.json
  // (Changesets bumps package.json; the CLI reads it from here, never hardcoded).
  define: {
    __FOOTY_VERSION__: JSON.stringify(pkg.version),
  },
});
