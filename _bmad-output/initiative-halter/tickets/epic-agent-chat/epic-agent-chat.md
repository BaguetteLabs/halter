---
id: 1
type: epic
title: "Chat with claude in a native window"
parent: initiative-halter
covers: [R1, R2, R3, R4]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Chat with claude in a native window

## Description

Romain points Halter at a folder and chats with his installed `claude` in a native window. This epic also lays the platform baseline: the Tauri app scaffold, the Rust core that owns the agent process, and the one adapter module that speaks stream-json. It holds the settings store (read, defaults, hand-editable `settings.json`) that later epics read.

## Outcome

Romain sees streamed replies, compact tool calls, timestamps, thinking blocks, approvals and clean copy, and his session resumes when he reopens Halter.

## Requirements

- **R1** (parent R1): Romain can start an agent in a project, send a message and see the reply stream in; reopening Halter resumes each agent's stored session. If `claude` is missing, Halter says so.
- **R2** (parent R2): The chat shows tool calls compactly (reads and searches on one line, edits as inline diffs, Bash as command plus output tail), a muted timestamp on every entry, thinking blocks as the setting says, and divider lines for compaction and `/clear`.
- **R3** (parent R3): Romain can approve or deny a permission request with buttons under the diff, shown only when the CLI asks; none appear in auto mode.
- **R4** (parent R4): Romain can copy any message or code block as plain text with no indentation.

## Constraints

- Never use `claude -p`; never bundle `claude` or copy the official extension's code (RULE-1).
- The Rust core owns every process; the UI only renders (RULE-2). One adapter module is the only code that knows the stream-json protocol; unknown events are kept and ignored, never fatal (RULE-3).
- Every layout and noise choice is a setting with a default (RULE-4).
- Everything outside the agent adapter is agent-neutral: no UI text, storage key, event name or environment variable assumes Claude Code (RULE-12).
- No Electron; the system WKWebView only (RULE-7). macOS only in v0, and macOS-only code is avoided where it costs nothing (RULE-8).

## Done when

- The tracer path works on a release build: open Halter, point it at a folder, send a message, see the streamed reply.
- R1 to R4 each pass their PRD check (FR-1 to FR-8).
- The adapter keeps unknown events and never crashes on them, shown by a fixture test using the spike captures.
- The settings store loads defaults and a hand-edited `settings.json`.

## Boundaries

Projects, sidebar and project identity belong to epic-projects; the input's `@`, drop and slash commands belong to epic-composer; subagent panes belong to epic-subagents; themes and the settings window belong to epic-themes-settings.

- Touch point: the user's installed `claude` CLI — stream-json over stdin and stdout; owner: epic-agent-chat
- Must not change: nothing yet; this is the first epic.

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirements R1, R2, R3, R4
- design — docs/ux-halter/DESIGN.md
- experience — docs/ux-halter/EXPERIENCE.md
- technical — docs/SPEC.md

## Notes

- docs/spikes/protocol-2026-12-03/ holds real captures to use as adapter fixtures.
- The first entries are hitl decisions: adapter event model, Rust-to-UI command boundary, storage layout and settings schema (see `tickets/tickets.toml`).
- Decision (2026-12-04): split from the initiative as one outcome per epic, in PRD build order.
- Assumption: the tracer picks its folder with a native folder picker and keys the entry to that folder until the projects epic.
- Assumption: the settings store reloads on file change with a `notify` watcher.
- Decision (2026-12-04): stories planned in full for every epic at once; each epic with more than three entries closes with a refactor sweep; no closing end-to-end suite (the sources have no test plan).
- Decision (2026-12-04): the tracer bullet is 1.4; the rest follows its dependencies, with the least certain stories early and the sweep last.
