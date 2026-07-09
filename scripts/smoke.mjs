#!/usr/bin/env node
// Adapter smoke test (PRD §12): hit ONE real ESPN scoreboard call and confirm
// the response still has the shape our normalizer depends on. Runs on a daily
// schedule in CI so upstream breakage becomes an issue before users hit it.
// Kept dependency-free so it can run without a build step.

const SLUG = "eng.1";
const URL = `https://site.api.espn.com/apis/site/v2/sports/soccer/${SLUG}/scoreboard`;

const res = await fetch(URL, {
  headers: { "user-agent": "footy-cli-smoke (+https://github.com/arunbluez/footy)" },
});

if (!res.ok) {
  console.error(`ESPN returned HTTP ${res.status} for ${SLUG}`);
  process.exit(1);
}

const data = await res.json();

// The two fields the ESPN adapter fundamentally relies on.
if (!Array.isArray(data.events)) {
  console.error("ESPN response is missing the top-level `events` array.");
  process.exit(1);
}

if (data.events.length > 0) {
  const c = data.events[0]?.competitions?.[0];
  if (!c || !Array.isArray(c.competitors)) {
    console.error("ESPN event is missing competitions[].competitors[].");
    process.exit(1);
  }
}

console.log(`OK: ESPN ${SLUG} scoreboard shape looks healthy (${data.events.length} events).`);
