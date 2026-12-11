---
id: 22
type: epic
title: "Edit files in the viewer"
parent: initiative-halter
covers: [R28]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Edit files in the viewer

## Description

Romain edits a text file in the viewer and saves it, with protection against the agent writing the same file at the same time. This epic is post-v0: it is specified now and built after the v0 release.

## Outcome

Small fixes happen in place, safely, without leaving Halter.

## Requirements

- **R1** (parent R28): Romain edits and saves text files in the viewer, protected against concurrent agent writes.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2).
- Nothing outside an agent's adapter assumes that agent (RULE-12).
- A project `halter.json` can never run code (RULE-13).

## Done when

- Saving never overwrites a change the agent made since the file was opened, without asking.
- Dirty files are always visible.

## Boundaries

Post-v0 only. Nothing here may delay or change the v0 release. Out of scope: anything the PRD non-goals still list and this epic does not name.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirement R28
- prd — docs/prd-halter.md, FR-43

## Notes

- Reverses the v0 non-goal 'file editing' for text files only. Asks Romain to confirm scope in story 1.
- Assumption: the story order and sizes are my slicing; Romain can reorder them before build.
