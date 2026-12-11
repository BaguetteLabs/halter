---
id: 20
type: epic
title: "Scratchpad and todos per project"
parent: initiative-halter
covers: [R26]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Scratchpad and todos per project

## Description

Each project has a scratchpad and a todo list Romain can keep next to the chat and send into the composer, plus a live view of the agent's own todo list. This epic is post-v0: it is specified now and built after the v0 release.

## Outcome

Romain jots down thoughts and tasks without leaving Halter, and can hand them to the agent.

## Requirements

- **R1** (parent R26): Each project has a scratchpad and a todo list that can feed the composer without sending.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2).
- Nothing outside an agent's adapter assumes that agent (RULE-12).
- A project `halter.json` can never run code (RULE-13).

## Done when

- Notes survive restarts and stay with their project.
- Sending a note to the composer never sends it by itself.

## Boundaries

Post-v0 only. Nothing here may delay or change the v0 release. Out of scope: anything the PRD non-goals still list and this epic does not name.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirement R26
- prd — docs/prd-halter.md, FR-41

## Notes

- Local state, per project; not synced in this epic.
- Assumption: Markdown text for the scratchpad.
- Assumption: the story order and sizes are my slicing; Romain can reorder them before build.
