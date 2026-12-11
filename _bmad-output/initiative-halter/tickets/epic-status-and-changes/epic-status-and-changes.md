---
id: 7
type: epic
title: "See the state of the work"
parent: initiative-halter
covers: [R10, R11]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# See the state of the work

## Description

The status bar shows the git branch and changed-file count, a context ring and usage meters. Files an agent changed show a recently-changed dot with a tooltip naming the agent.

## Outcome

Romain knows what changed and how much quota is left at a glance.

## Requirements

- **R1** (parent R10): The status bar shows git branch and changed count, a context ring, and usage meters for the 5h window, the weekly limit and each model-scoped weekly limit, colored by the CLI's severity.
- **R2** (parent R11): Files an agent changed show a "recently changed" dot, found without git, with a tooltip naming the agent.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2). One adapter module is the only code that knows the stream-json protocol; unknown events are kept and ignored, never fatal (RULE-3).
- No prompts, replies, file names or paths, project names, command text or anything typed ever leaves the machine; events use fixed property lists (RULE-6).

## Done when

- R10 and R11 pass their PRD checks (FR-25, FR-26).
- Meters match the CLI's `/usage` screen and take their color from severity.
- The dots work in a project that auto-commits.

## Boundaries

A usage breakdown view and a "what changed this session" list are out of scope.

- Touch point: the file tree from epic-files; owner: epic-files
- Touch point: `get_usage` and `get_context_usage` control requests; owner: epic-agent-chat

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirements R10, R11
- design — docs/ux-halter/DESIGN.md
- experience — docs/ux-halter/EXPERIENCE.md
- technical — docs/SPEC.md

## Notes

- Open question OQ-6 (what "session" means for recently changed) blocks R11.
- Decision (2026-12-04): split from the initiative as one outcome per epic, in PRD build order.
- Assumption (OQ-6): "session" for recently changed means since app launch, project-wide, with the agent named in the tooltip.
- Decision (2026-12-04): stories planned in full for every epic at once; each epic with more than three entries closes with a refactor sweep; no closing end-to-end suite (the sources have no test plan).
- Decision (2026-12-04): the tracer bullet is 7.1; the rest follows its dependencies, with the least certain stories early and the sweep last.
- Decision (2026-12-05): agent-neutral per RULE-12: the context ring and usage meters appear only for agents whose capabilities include `context_report` and `usage_meters`; other agents show what they offer.
