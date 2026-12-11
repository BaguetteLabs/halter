---
id: 23
type: epic
title: "Worktrees for parallel work"
parent: initiative-halter
covers: [R29]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Worktrees for parallel work

## Description

A project can hold entries in separate git worktrees so two agents work on one repository without touching each other. This is a light feature, not an orchestrator: no task board. This epic is post-v0: it is specified now and built after the v0 release.

## Outcome

Romain runs two agents on one repository, each on its own branch, and always sees which is which.

## Requirements

- **R1** (parent R29): Romain runs entries in separate git worktrees of one project, each labelled with its branch, with no task board.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2).
- Nothing outside an agent's adapter assumes that agent (RULE-12).
- A project `halter.json` can never run code (RULE-13).

## Done when

- Each worktree entry shows its branch and path.
- Removing a worktree never loses uncommitted work without a clear warning.

## Boundaries

Post-v0 only. Nothing here may delay or change the v0 release. Out of scope: anything the PRD non-goals still list and this epic does not name.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirement R29
- prd — docs/prd-halter.md, FR-44

## Notes

- Reverses part of the non-goal 'no worktrees' while keeping 'no task board'. Story 1 asks Romain to confirm.
- Vigie focus resolves by entry id, and falls back to the worktree's folder.
- Assumption: the story order and sizes are my slicing; Romain can reorder them before build.
