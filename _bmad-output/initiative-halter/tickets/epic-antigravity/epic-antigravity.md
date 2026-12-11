---
id: 13
type: epic
title: "Antigravity CLI as an agent"
parent: initiative-halter
covers: [R19]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Antigravity CLI as an agent

## Description

Romain can run Antigravity CLI next to Claude Code in the same window. The adapter implements the AgentAdapter trait; nothing outside it changes (RULE-12). This epic is post-v0: it is specified now and built after the v0 release.

## Outcome

Romain starts an entry with Antigravity CLI and works as with Claude Code, with every control that Antigravity CLI cannot honor hidden.

## Requirements

- **R1** (parent R19): Romain can run Antigravity CLI (the replacement for Gemini CLI) as an agent in Halter.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2).
- Nothing outside an agent's adapter assumes that agent (RULE-12).
- A project `halter.json` can never run code (RULE-13).

## Done when

- A Antigravity CLI entry streams replies, shows tool calls, and handles approvals if the agent has them.
- The adapter passes the conformance suite and the capability-gated UI check.
- Nothing outside the adapter names the agent (RULE-12).

## Boundaries

Post-v0 only. Nothing here may delay or change the v0 release. Out of scope: anything the PRD non-goals still list and this epic does not name.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirement R19
- prd — docs/prd-halter.md, FR-34

## Notes

- Gemini CLI is being folded into Antigravity CLI, so this epic is the Gemini path as well.
- Open: its non-interactive protocol, resume and permissions are unknown until the spike.
- Assumption: the story order and sizes are my slicing; Romain can reorder them before build.
