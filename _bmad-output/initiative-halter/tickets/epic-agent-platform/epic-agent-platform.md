---
id: 12
type: epic
title: "Pick any agent per entry"
parent: initiative-halter
covers: [R18]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Pick any agent per entry

## Description

Everything that is not one agent's own code: the agent registry with install state, the picker on a new entry, the capability-gated UI audit, the per-agent hook and environment mapping, the conformance test suite and the guide for adding an agent. This epic is post-v0: it is specified now and built after the v0 release.

## Outcome

Adding a new agent needs only an adapter, a fixture set and a docs page.

## Requirements

- **R1** (parent R18): Romain can choose which agent an entry runs from the installed agents, with install and sign-in state shown, and each control appears only when that agent supports it.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2).
- Nothing outside an agent's adapter assumes that agent (RULE-12).
- A project `halter.json` can never run code (RULE-13).

## Done when

- The picker lists Claude Code and the FakeAgent in tests, with install and sign-in state from the adapter.
- A FakeAgent with minimal capabilities shows no control it cannot honor.
- `docs/adding-an-agent.md` lets someone write an adapter without asking anything.

## Boundaries

Post-v0 only. Nothing here may delay or change the v0 release. Out of scope: anything the PRD non-goals still list and this epic does not name.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirement R18
- prd — docs/prd-halter.md, FR-33

## Notes

- Assumption: v0 already has `AgentAdapter`, `AgentCapabilities` and `FakeAgent` (stories 1.1 and 1.4 to 1.6); this epic hardens them.
- Assumption: an entry keeps one agent for life; switching agent starts a new entry.
- Assumption: the story order and sizes are my slicing; Romain can reorder them before build.
