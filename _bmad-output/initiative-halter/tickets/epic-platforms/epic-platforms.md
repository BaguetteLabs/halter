---
id: 24
type: epic
title: "Other platforms and older macOS"
parent: initiative-halter
covers: [R30]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Other platforms and older macOS

## Description

Halter runs on Linux and Windows if there is demand, and optionally on macOS 15. Tauri and Rust keep the door open; this epic walks through it. This epic is post-v0: it is specified now and built after the v0 release.

## Outcome

Someone on Linux or Windows installs Halter and uses it like the Mac version.

## Requirements

- **R1** (parent R30): Halter can run on Linux and Windows and, if chosen, macOS 15.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2).
- Nothing outside an agent's adapter assumes that agent (RULE-12).
- A project `halter.json` can never run code (RULE-13).

## Done when

- A tagged release builds for each supported platform.
- macOS-only code sits behind platform interfaces.

## Boundaries

Post-v0 only. Nothing here may delay or change the v0 release. Out of scope: anything the PRD non-goals still list and this epic does not name.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirement R30
- prd — docs/prd-halter.md, FR-45

## Notes

- Open: demand decides the order. Story 1 is where Romain decides.
- macOS 15 was 7.4% of the latest week in the dataset used for v0.
- Assumption: the story order and sizes are my slicing; Romain can reorder them before build.
