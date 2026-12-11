---
id: 3
type: epic
title: "Many projects, never the wrong one"
parent: initiative-halter
covers: [R6]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Many projects, never the wrong one

## Description

Romain adds several projects with a file picker. Each gets a logo and color, shown in the sidebar, the bar above the input, the focus ring and the placeholder. Entries show status dots, drafts stay with their project, and one project can hold several agents.

## Outcome

Romain can see which project he is typing into at all times.

## Requirements

- **R1** (parent R6): Romain can add projects with a file picker; each gets a logo and color (auto, overridable) shown in the sidebar, a bar above the input, the focus ring and the placeholder; drafts stay with their project; entries show idle, running and waiting dots; a project can hold several agents with one color.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2). One adapter module is the only code that knows the stream-json protocol; unknown events are kept and ignored, never fatal (RULE-3).
- Every layout and noise choice is a setting with a default (RULE-4).
- Project identity is always visible where Romain types (RULE-5).

## Done when

- R6 passes its PRD checks (FR-13 to FR-18).
- Switching projects never moves a draft.
- The auto-picked color comes from the logo and can be overridden by hand.

## Boundaries

Terminals and file entries belong to epic-terminals and epic-files; this epic builds the sidebar, project rows and status dots they use.

- Touch point: the composer from epic-composer — project bar, focus ring and placeholder attach to it; owner: epic-composer

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirements R6
- design — docs/ux-halter/DESIGN.md
- experience — docs/ux-halter/EXPERIENCE.md
- technical — docs/SPEC.md

## Notes

- First usable ends with epic 4 (PRD MVP scope).
- Decision (2026-12-04): split from the initiative as one outcome per epic, in PRD build order.
- Decision (2026-12-05): identity precedence is an automatic logo and color, then the project's `halter.json` (story 8.8), then a manual choice made on this Mac, which wins.
- Assumption: a project logo is found among common files (app icon, favicon, README image); otherwise the initial letter on the project color.
- Decision (2026-12-04): stories planned in full for every epic at once; each epic with more than three entries closes with a refactor sweep; no closing end-to-end suite (the sources have no test plan).
- Decision (2026-12-04): the tracer bullet is 3.1; the rest follows its dependencies, with the least certain stories early and the sweep last.
- Decision (2026-12-05): agent-neutral per RULE-12: every agent entry records its `agent_kind` (always `claude` in v0), and UI text uses the agent's display name.
