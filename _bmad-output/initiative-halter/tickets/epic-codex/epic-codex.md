---
id: 14
type: epic
title: "Codex as an agent"
parent: initiative-halter
covers: [R20]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Codex as an agent

## Description

Romain can run Codex next to Claude Code in the same window. The adapter implements the AgentAdapter trait; nothing outside it changes (RULE-12). This epic is post-v0: it is specified now and built after the v0 release.

## Outcome

Romain starts an entry with Codex and works as with Claude Code, with every control that Codex cannot honor hidden.

## Requirements

- **R1** (parent R20): Romain can run Codex as an agent in Halter.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2).
- Nothing outside an agent's adapter assumes that agent (RULE-12).
- A project `halter.json` can never run code (RULE-13).

## Done when

- A Codex entry streams replies, shows tool calls, and handles approvals if the agent has them.
- The adapter passes the conformance suite and the capability-gated UI check.
- Nothing outside the adapter names the agent (RULE-12).

## Boundaries

Post-v0 only. Nothing here may delay or change the v0 release. Out of scope: anything the PRD non-goals still list and this epic does not name.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirement R20
- prd — docs/prd-halter.md, FR-35

## Notes

- Open: protocol unknown until the spike.
- Assumption: the story order and sizes are my slicing; Romain can reorder them before build.
