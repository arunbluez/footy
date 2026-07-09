#!/usr/bin/env node
// Thin launcher. Keeping the bin tiny keeps `npx footy` startup fast (PRD §12).
import { run } from "../dist/index.js";
run(process.argv).catch((err) => {
  // Last-resort guard; commands handle their own errors for friendlier output.
  console.error(err?.message ?? err);
  process.exit(1);
});
