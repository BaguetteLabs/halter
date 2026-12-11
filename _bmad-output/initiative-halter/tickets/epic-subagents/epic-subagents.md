---
id: 6
type: epic
title: "Subagents as panes"
parent: initiative-halter
covers: [R9]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Subagents as panes

## Description

The main thread shows one row per subagent, and a pane on the right shows its work as the setting says.

## Outcome

Romain can follow a subagent without losing the main conversation.

## Requirements

- **R1** (parent R9): The main thread shows one row per subagent, and a pane on the right shows its work, hidden, on click (default) or automatically, as the setting says.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2). One adapter module is the only code that knows the stream-json protocol; unknown events are kept and ignored, never fatal (RULE-3).
- Every layout and noise choice is a setting with a default (RULE-4).

## Done when

- R9 passes its PRD check (FR-24).
- Messages route to the right pane by `parent_tool_use_id`, shown with the spike captures.
- The agent entry returns to idle only after the subagent's `task_notification`, not at the turn's `result`.

## Boundaries

Parallel-agent orchestration is out of scope; Halter only shows what the CLI runs.

- Touch point: the `Agent` tool events and `task_*` system events from the CLI; owner: epic-agent-chat

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirements R9
- design — docs/ux-halter/DESIGN.md
- experience — docs/ux-halter/EXPERIENCE.md
- technical — docs/SPEC.md

## Notes

- Not yet tested: parallel and nested subagents (see docs/SPEC.md).
- Decision (2026-12-04): split from the initiative as one outcome per epic, in PRD build order.
- Assumption: parallel and nested subagents behave like the single case; the spike checks before the pane is built.
- Decision (2026-12-04): stories planned in full for every epic at once; each epic with more than three entries closes with a refactor sweep; no closing end-to-end suite (the sources have no test plan).
- Decision (2026-12-04): the tracer bullet is 6.1; the rest follows its dependencies, with the least certain stories early and the sweep last.
- Decision (2026-12-05): agent-neutral per RULE-12: the subagent rows and pane appear only for agents whose capabilities include `subagents`.
