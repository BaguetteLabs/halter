---
id: 4
type: epic
title: "Terminals that stay alive"
parent: initiative-halter
covers: [R7]
sources: []
companions: []
after: []
refined: true
risk: low
---

# Terminals that stay alive

## Description

Romain opens real terminals in a project. They keep running when he switches entries and replay their scrollback when he returns.

## Outcome

Romain runs commands next to the chat without a second app.

## Requirements

- **R1** (parent R7): Romain can open a real terminal in a project; it keeps running when he switches entries, keeps its full output history for the session on disk and scrolls back through all of it, shows scrollback on return, and shows a dot while a foreground process runs.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2). One adapter module is the only code that knows the stream-json protocol; unknown events are kept and ignored, never fatal (RULE-3).
- No Electron; the system WKWebView only (RULE-7). macOS only in v0, and macOS-only code is avoided where it costs nothing (RULE-8).

## Done when

- R7 passes its PRD checks (FR-19, FR-20).
- A long-running command keeps running while another entry is shown, and its output is intact on return.

## Boundaries

Terminal tabs and splits are out of scope. Search in output only.


## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirements R7
- design — docs/ux-halter/DESIGN.md
- experience — docs/ux-halter/EXPERIENCE.md
- technical — docs/SPEC.md

## Notes

- Decision (2026-12-04): split from the initiative as one outcome per epic, in PRD build order.
- Decision (2026-12-05): Romain chose full history on disk: Rust writes each terminal's output to a session log file, deleted when the session ends; xterm keeps the last 50,000 lines live and loads earlier output from the file; search reads the file.
- Assumption: the 50,000-line live window is my number.
- Decision (2026-12-04): stories planned in full for every epic at once; each epic with more than three entries closes with a refactor sweep; no closing end-to-end suite (the sources have no test plan).
- Decision (2026-12-04): the tracer bullet is 4.1; the rest follows its dependencies, with the least certain stories early and the sweep last.
