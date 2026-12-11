---
id: 19
type: epic
title: "What changed, and where the tokens went"
parent: initiative-halter
covers: [R25]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# What changed, and where the tokens went

## Description

A session-scoped list of what the agent changed, with the agent named, and a usage breakdown view showing what contributes to context and cost. This epic is post-v0: it is specified now and built after the v0 release.

## Outcome

Romain sees exactly what one session touched, and what filled the context.

## Requirements

- **R1** (parent R25): Romain sees what each session changed, with the agent named, and what fills the context and cost.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2).
- Nothing outside an agent's adapter assumes that agent (RULE-12).
- A project `halter.json` can never run code (RULE-13).

## Done when

- The list shows only this session's changes and names the agent.
- The breakdown explains the context ring's number.

## Boundaries

Post-v0 only. Nothing here may delay or change the v0 release. Out of scope: anything the PRD non-goals still list and this epic does not name.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirement R25
- prd — docs/prd-halter.md, FR-40

## Notes

- Builds on v0's project-wide recently-changed list (epic 7); this one is per session.
- Assumption: breakdown uses the `get_context_usage` data; agents without it hide the view.
- Assumption: the story order and sizes are my slicing; Romain can reorder them before build.
