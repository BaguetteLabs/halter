---
id: 25
type: epic
title: "Ready for the general public"
parent: initiative-halter
covers: [R31]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Ready for the general public

## Description

What a stranger needs that a friend does not: automatic updates, release channels, a website and docs, onboarding, a contribution guide, accessibility checks and crash reports they control. This epic is post-v0: it is specified now and built after the v0 release.

## Outcome

A stranger finds Halter, installs it, stays up to date and can report a problem or contribute.

## Requirements

- **R1** (parent R31): A stranger can install Halter, stay up to date, report a crash on their terms and contribute.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2).
- Nothing outside an agent's adapter assumes that agent (RULE-12).
- A project `halter.json` can never run code (RULE-13).

## Done when

- Updates install without a manual download and can be turned off.
- A new user with nothing installed reaches a first reply with clear steps.
- A VoiceOver pass finds no blocking issue.

## Boundaries

Post-v0 only. Nothing here may delay or change the v0 release. Out of scope: anything the PRD non-goals still list and this epic does not name.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirement R31
- prd — docs/prd-halter.md, FR-46

## Notes

- v0 has no auto-update by decision; this epic adds it.
- Public release waits for epics 13 to 15 (decision 2026-12-05).
- Assumption: the story order and sizes are my slicing; Romain can reorder them before build.
