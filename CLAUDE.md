# Halter: rules for agents working in this repo

Halter is a GPLv3 native macOS GUI for Claude Code (Tauri 2, Rust core, React UI). macOS 26+ in v0. Published by Baguette Labs.

## Sources, in order of authority

1. `docs/SPEC.md`: technical source of truth.
2. `_bmad-output/initiative-halter/tickets/`: the story you implement, and the approved decision notes (`adapter-event-model.md`, `command-boundary.md`, `storage-and-settings.md`, `release-decisions.md`).
3. `docs/ux-halter/DESIGN.md` and `EXPERIENCE.md`: look and behavior.
4. `docs/prd-halter.md`: what and why (FR-*, RULE-1..13).

Implement the story as written. Do not widen scope. If a rule must change, stop and report.

## Hard rules

- No Electron. No `claude -p`. Drive the user's installed `claude` only.
- The Rust core owns every process. Only the adapter reads or writes the agent's JSON (RULE-12: nothing outside the adapter assumes Claude).
- A project `halter.json` can never run code (RULE-13): allowlist of 10 keys only.
- JS tooling: pnpm only.
- Commits: one logical change each, single-line message, no body, no trailers.

## Plan tooling

`uv run _bmad/method/scripts/tickets.py --project-root . status | next | mark`. Log decisions with `_bmad/scripts/memlog.py`.
