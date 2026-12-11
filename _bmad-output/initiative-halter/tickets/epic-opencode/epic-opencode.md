---
id: 15
type: epic
title: "OpenCode as an agent"
parent: initiative-halter
covers: [R21]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# OpenCode as an agent

## Description

Romain can run OpenCode next to Claude Code in the same window. The adapter implements the AgentAdapter trait; nothing outside it changes (RULE-12). This epic is post-v0: it is specified now and built after the v0 release.

## Outcome

Romain starts an entry with OpenCode and works as with Claude Code, with every control that OpenCode cannot honor hidden.

## Requirements

- **R1** (parent R21): Romain can run OpenCode as an agent in Halter.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2).
- Nothing outside an agent's adapter assumes that agent (RULE-12).
- A project `halter.json` can never run code (RULE-13).

## Done when

- A OpenCode entry streams replies, shows tool calls, and handles approvals if the agent has them.
- The adapter passes the conformance suite and the capability-gated UI check.
- Nothing outside the adapter names the agent (RULE-12).

## Boundaries

Post-v0 only. Nothing here may delay or change the v0 release. Out of scope: anything the PRD non-goals still list and this epic does not name.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirement R21
- prd — docs/prd-halter.md, FR-36

## Notes

- Open: protocol unknown until the spike. It may be driven through a local server instead of a process.
- Assumption: the story order and sizes are my slicing; Romain can reorder them before build.
