---
id: 17
type: epic
title: "Keyboard shortcuts and a command palette"
parent: initiative-halter
covers: [R23]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Keyboard shortcuts and a command palette

## Description

Every action is a named command. Romain drives Halter from the keyboard: default shortcuts, a command palette, rebinding with conflict checks, and a cheat sheet. This epic is post-v0: it is specified now and built after the v0 release.

## Outcome

Romain works without the mouse and sees every shortcut in one place.

## Requirements

- **R1** (parent R23): Romain can drive Halter from the keyboard: every action is a named command with a rebindable shortcut and a command palette.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2).
- Nothing outside an agent's adapter assumes that agent (RULE-12).
- A project `halter.json` can never run code (RULE-13).

## Done when

- Every user action is reachable by name in the palette.
- Shortcuts never steal keys from a focused terminal unless they use the app modifier.
- Custom bindings sync through settings.json.

## Boundaries

Post-v0 only. Nothing here may delay or change the v0 release. Out of scope: anything the PRD non-goals still list and this epic does not name.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirement R23
- prd — docs/prd-halter.md, FR-38

## Notes

- Assumption: the palette opens with ⌘K and is configurable.
- Assumption: terminal focus passes unmodified keys through to the shell.
- Assumption: the story order and sizes are my slicing; Romain can reorder them before build.
