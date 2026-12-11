---
id: 9
type: epic
title: "Opt-in usage stats, fully explained"
parent: initiative-halter
covers: [R13]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Opt-in usage stats, fully explained

## Description

A first-run screen and a Privacy page control opt-in Aptabase events. No event is sent before consent, and builds without the release key send nothing.

## Outcome

Romain learns how Halter is used without any user being tracked unwillingly.

## Requirements

- **R1** (parent R13): Usage stats are off until Romain says yes on a first-run screen with equal-weight Yes and No; a Privacy page lists every event with its purpose and a live "recently sent" log; no event is sent before consent; builds without the release key send nothing.

## Constraints

- Every layout and noise choice is a setting with a default (RULE-4).
- No prompts, replies, file names or paths, project names, command text or anything typed ever leaves the machine; events use fixed property lists (RULE-6).

## Done when

- R13 passes its PRD check (FR-28).
- A test fails if an event has no description.
- `TELEMETRY.md` and the Privacy page are generated from the same event list.

## Boundaries

Install counts come from GitHub and Homebrew, not from this epic.

- Touch point: self-hosted Aptabase server; owner: epic-privacy

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirements R13
- design — docs/ux-halter/DESIGN.md
- experience — docs/ux-halter/EXPERIENCE.md
- technical — docs/SPEC.md

## Notes

- Decision (2026-12-04): split from the initiative as one outcome per epic, in PRD build order.
- Assumption: the Aptabase Tauri plugin (v2 branch) works with the installed Tauri version; Romain supplies the app key and server URL.
- Decision (2026-12-04): stories planned in full for every epic at once; each epic with more than three entries closes with a refactor sweep; no closing end-to-end suite (the sources have no test plan).
- Decision (2026-12-04): the tracer bullet is 9.1; the rest follows its dependencies, with the least certain stories early and the sweep last.
- Decision (2026-12-05): agent-neutral per RULE-12: the `agent_kind` property comes from a fixed list.
