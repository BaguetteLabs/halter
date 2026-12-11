---
id: 21
type: epic
title: "Import VS Code themes"
parent: initiative-halter
covers: [R27]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Import VS Code themes

## Description

Romain imports a VS Code color theme file and Halter turns it into a theme with checked contrast, for the UI, the viewer and the terminal. This epic is post-v0: it is specified now and built after the v0 release.

## Outcome

Romain uses his editor's theme in Halter and never gets unreadable text.

## Requirements

- **R1** (parent R27): Romain imports a VS Code theme and Halter keeps its contrast readable.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2).
- Nothing outside an agent's adapter assumes that agent (RULE-12).
- A project `halter.json` can never run code (RULE-13).

## Done when

- An imported theme passes the contrast checks or is adjusted and flagged.
- Imported themes sync like other settings.

## Boundaries

Post-v0 only. Nothing here may delay or change the v0 release. Out of scope: anything the PRD non-goals still list and this epic does not name.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirement R27
- prd — docs/prd-halter.md, FR-42

## Notes

- Assumption: import from a file or pasted JSON only, no marketplace access.
- Assumption: the story order and sizes are my slicing; Romain can reorder them before build.
