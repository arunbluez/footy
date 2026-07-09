import { defineConfig } from "tsup";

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
});
