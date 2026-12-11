---
id: 2
type: epic
title: "A real input box"
parent: initiative-halter
covers: [R5]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# A real input box

## Description

The input becomes a native multiline editor with `@` file mentions, file and image drop and paste shown as chips, slash-command autocomplete and permission-mode and model switches.

## Outcome

Romain writes prompts the way he writes in any native app and attaches files by dropping them.

## Requirements

- **R1** (parent R5): The input is a native multiline editor with `@` file mentions, file and image drop and paste shown as chips, slash-command autocomplete (skills included, terminal-only commands excluded), and permission-mode and model switches.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2). One adapter module is the only code that knows the stream-json protocol; unknown events are kept and ignored, never fatal (RULE-3).
- Every layout and noise choice is a setting with a default (RULE-4).

## Done when

- R5 passes its PRD checks (FR-9 to FR-12).
- Dictation, spellcheck and click-to-place cursor work in the input.
- Slash commands come from the init event and exclude terminal-only commands.

## Boundaries

The project bar, focus ring and placeholder text belong to epic-projects, which builds on this input.

- Touch point: the init event's `slash_commands` and `terminal_slash_commands` — used for autocomplete; owner: epic-agent-chat

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirements R5
- design — docs/ux-halter/DESIGN.md
- experience — docs/ux-halter/EXPERIENCE.md
- technical — docs/SPEC.md

## Notes

- Decision (2026-12-04): split from the initiative as one outcome per epic, in PRD build order.
- Assumption: images and files are sent as stream-json content blocks or as paths; story 3 settles which and is rated high risk.
- Assumption: switching model or permission mode may need a restart with `--resume`; the spike decides.
- Decision (2026-12-04): stories planned in full for every epic at once; each epic with more than three entries closes with a refactor sweep; no closing end-to-end suite (the sources have no test plan).
- Decision (2026-12-04): the tracer bullet is 2.1; the rest follows its dependencies, with the least certain stories early and the sweep last.
- Decision (2026-12-05): agent-neutral per RULE-12: autocomplete reads the adapter's `commands` list, and the mode and model switches appear only when the agent's capabilities allow them.
