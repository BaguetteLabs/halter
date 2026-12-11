---
id: 18
type: epic
title: "Terminal tabs, splits and saved commands"
parent: initiative-halter
covers: [R24]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Terminal tabs, splits and saved commands

## Description

A terminal entry can hold several tabs and splits that survive restarts, and each project keeps saved commands Romain can run in one click or from the palette. This epic is post-v0: it is specified now and built after the v0 release.

## Outcome

Romain runs a server, a watcher and a shell side by side and starts the usual commands in one click.

## Requirements

- **R1** (parent R24): A terminal entry holds tabs and splits that survive restarts, and each project keeps saved commands that run only when Romain triggers them.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2).
- Nothing outside an agent's adapter assumes that agent (RULE-12).
- A project `halter.json` can never run code (RULE-13).

## Done when

- Tabs and splits keep their processes alive and come back in the same layout after a restart.
- Saved commands run only when Romain triggers them.

## Boundaries

Post-v0 only. Nothing here may delay or change the v0 release. Out of scope: anything the PRD non-goals still list and this epic does not name.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirement R24
- prd — docs/prd-halter.md, FR-39

## Notes

- Rule: saved commands are local project state, never read from a repository's `halter.json` (RULE-13).
- Assumption: a restart restores layout and working directories, not running processes.
- Assumption: the story order and sizes are my slicing; Romain can reorder them before build.
