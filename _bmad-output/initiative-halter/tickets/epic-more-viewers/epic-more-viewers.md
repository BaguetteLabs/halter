---
id: 16
type: epic
title: "More file types in the viewer"
parent: initiative-halter
covers: [R22]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# More file types in the viewer

## Description

The viewer opens PDF, SQLite databases, HTML, Jupyter notebooks, audio and video, and spreadsheets and columnar files, each in a form that fits its content. Adds to the v0 types. This epic is post-v0: it is specified now and built after the v0 release.

## Outcome

Romain opens any common project file and sees it properly, not as raw text.

## Requirements

- **R1** (parent R22): The viewer opens PDF, SQLite, HTML, Jupyter notebooks, audio and video, spreadsheets and columnar files, and unknown binaries in a fitting form, read-only.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2).
- Nothing outside an agent's adapter assumes that agent (RULE-12).
- A project `halter.json` can never run code (RULE-13).

## Done when

- Each new type opens from the tree and from a clickable path.
- Large files still open in a safe view; nothing is refused for its size.
- HTML never runs scripts or loads network content.

## Boundaries

Post-v0 only. Nothing here may delay or change the v0 release. Out of scope: anything the PRD non-goals still list and this epic does not name.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirement R22
- prd — docs/prd-halter.md, FR-37

## Notes

- Read-only, as in v0.
- Assumption: HTML preview is sandboxed with scripts and network off.
- Assumption: the story order and sizes are my slicing; Romain can reorder them before build.
