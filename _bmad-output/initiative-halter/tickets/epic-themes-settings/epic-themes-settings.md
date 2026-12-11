---
id: 8
type: epic
title: "Make it yours"
parent: initiative-halter
covers: [R12, R16, R17]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Make it yours

## Description

Romain picks one of 11 themes and sets density, chat width and the other settings. Changes apply live and persist in `settings.json`. A project can carry its own `halter.json`, and settings can sync across his Macs through iCloud Drive.

## Outcome

Romain tunes Halter to his own taste.

## Requirements

- **R1** (parent R12): Romain can pick from 11 themes and set density, chat width and the other settings; changes apply live and persist in a hand-editable `settings.json`.

- **R2** (parent R16): Romain can put a `halter.json` in a project to set that project's name, color, logo and presentation settings; Halter applies it live and the file travels with the repository. It can set only identity and presentation keys; anything else is ignored with a notice.
- **R3** (parent R17): Romain can sync his settings across his Macs through iCloud Drive; projects, window state and machine-specific values stay on each Mac.

## Constraints

- Every layout and noise choice is a setting with a default (RULE-4).
- A project's `halter.json` can never run code or weaken protections (RULE-13).
- No Electron; the system WKWebView only (RULE-7). macOS only in v0, and macOS-only code is avoided where it costs nothing (RULE-8).

## Done when

- R12 passes its PRD check (FR-27).
- All 11 themes render the same role tokens from `docs/ux-halter/DESIGN.md`.
- Hand-editing `settings.json` is picked up.
- A `halter.json` with a program path is ignored and changes nothing (FR-31).
- A theme change on one Mac shows on a second Mac within a few seconds, and the second Mac's binary paths and usage-stats choice stay as they were (FR-32).

## Boundaries

VS Code theme import is out of scope. The settings store itself lives in epic-agent-chat.


## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirements R12
- design — docs/ux-halter/DESIGN.md
- experience — docs/ux-halter/EXPERIENCE.md
- technical — docs/SPEC.md

## Notes

- Open question OQ-4 (official theme palettes) blocks the final palette values.
- Decision (2026-12-04): split from the initiative as one outcome per epic, in PRD build order.
- Assumption (OQ-4): the nine themes start from the mockup's approximate palettes; story 6 replaces them with official values.
- Decision (2026-12-04): stories planned in full for every epic at once; each epic with more than three entries closes with a refactor sweep; no closing end-to-end suite (the sources have no test plan).
- Decision (2026-12-04): the tracer bullet is 8.1; the rest follows its dependencies, with the least certain stories early and the sweep last.
- Decision (2026-12-05): Romain added the project `halter.json` and iCloud sync; four settings layers as in the storage note amendment; sync uses iCloud Drive files as Vigie does.
- Assumption: iCloud Drive files behave as in Vigie's two-Mac check (placeholders, conflicts); story 9 handles both and story 10 is the manual check.
- Assumption: the project file's identity keys feed the project logo and color from story 3.4 in epic 3; the manual choice in Halter wins.
