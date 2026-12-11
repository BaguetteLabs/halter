---
id: 5
type: epic
title: "Read files next to the chat"
parent: initiative-halter
covers: [R8]
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Read files next to the chat

## Description

Romain browses a project's file tree and reads files in a read-only viewer with syntax coloring, folding and Markdown raw and preview. File paths in chat open in the viewer.

## Outcome

Romain checks what the agent touched without leaving Halter.

## Requirements

- **R1** (parent R8): Romain can browse a file tree and read files in a read-only viewer with syntax coloring, folding for JSON, XML and code, and Markdown raw and preview; the viewer adapts to the content (Markdown, JSON, JSON Lines, CSV and TSV, images, and raw text and code; other content types come after v0); files of any size open, very large ones in a plain chunked view; binary files show a notice; file paths in chat open in the viewer.

## Constraints

- The Rust core owns every process; the UI only renders (RULE-2). One adapter module is the only code that knows the stream-json protocol; unknown events are kept and ignored, never fatal (RULE-3).
- Every layout and noise choice is a setting with a default (RULE-4).

## Done when

- R8 passes its PRD checks (FR-21 to FR-23).
- Large files open in a plain chunked view; binary files show a notice. CSV and TSV show as a table and images as images.
- JSON, XML and code fold; Markdown toggles between raw and preview.

## Boundaries

File editing is out of scope. Recently-changed dots belong to epic-status-and-changes.

- Touch point: the sidebar entries from epic-projects; owner: epic-projects

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirements R8
- design — docs/ux-halter/DESIGN.md
- experience — docs/ux-halter/EXPERIENCE.md
- technical — docs/SPEC.md

## Notes

- Decision (2026-12-04): split from the initiative as one outcome per epic, in PRD build order.
- Assumption: files above 10 MB open in a plain chunked view without coloring or folding; below that the full viewer. 10 MB is my number.
- Assumption: CSV and TSV show as a read-only table; images (PNG, JPEG, GIF, SVG, WebP) show as images. Other content types, such as PDF and SQLite, come after v0.
- Decision (2026-12-05): v0 handles Markdown, JSON, JSON Lines, CSV and TSV, images and raw text and code only. Romain asked that any file size be viewable and that the viewer adapt to the content, with CSV as a table; limits can widen later.
- Decision (2026-12-04): stories planned in full for every epic at once; each epic with more than three entries closes with a refactor sweep; no closing end-to-end suite (the sources have no test plan).
- Decision (2026-12-04): the tracer bullet is 5.1; the rest follows its dependencies, with the least certain stories early and the sweep last.
