# @footy/menubar — RESERVED (Phase 2)

This package is an intentional placeholder for the **phase 2** menu bar app.

The plan (see the project PRD, §4 and §14):

- A [Tauri](https://tauri.app/) desktop app that lives in the macOS/Windows menu bar.
- It consumes **the exact same `@footy/core`** package the CLI uses — adapters,
  normalized types, cache, and config are shared. No logic is duplicated here.
- Adds desktop notifications on goals / kickoff for followed teams.

Nothing here ships in v1. The directory exists so the monorepo layout and the
`@footy/core` dependency boundary are established from day one.
