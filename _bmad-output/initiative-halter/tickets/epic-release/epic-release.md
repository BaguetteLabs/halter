---
id: 10
type: epic
title: "Friends can install it"
parent: initiative-halter
covers: []
sources: []
companions: []
after: []
refined: true
risk: medium
---

# Friends can install it

## Description

A tagged release publishes a build on GitHub and a Homebrew cask, with the telemetry key injected at build time from a GitHub secret. On the installed build, idle memory with three projects is under 300 MB and the window is usable within one second.

## Outcome

Friends install Halter from GitHub or Homebrew.

## Requirements

- **R1** (initiative Done when): A tagged release builds the macOS app on GitHub and attaches it to a release (initiative Done when).
- **R2** (initiative Done when): The Homebrew cask installs that build, and friends can follow the README to install it (initiative Done when; SM-3).
- **R3** (initiative Done when): On the installed build, idle memory with three projects is under 300 MB and the window is usable within one second (initiative Constraints, RULE-9 and RULE-10).
- **R4** (initiative Done when): Forks and local builds without the release key send no events (initiative R13).

## Constraints

- No prompts, replies, file names or paths, project names, command text or anything typed ever leaves the machine; events use fixed property lists (RULE-6).
- No Electron; the system WKWebView only (RULE-7). macOS only in v0, and macOS-only code is avoided where it costs nothing (RULE-8).
- With three projects open and idle, Halter uses under 300 MB of memory, not counting `claude` processes (RULE-9); the window is usable within one second of launch (RULE-10).

## Done when

- A tagged release builds on GitHub Actions and publishes a download.
- The Homebrew cask installs that build.
- RULE-9 and RULE-10 hold on the installed build.
- Forks and local builds send no events.

## Boundaries

The Mac App Store is out of scope.

- Touch point: GitHub releases and Homebrew; owner: epic-release

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirements
- design — docs/ux-halter/DESIGN.md
- experience — docs/ux-halter/EXPERIENCE.md
- technical — docs/SPEC.md

## Notes

- OQ-8 is settled; see the Decision line.
- This epic covers no numbered requirement: it delivers the initiative's Done when.
- Decision (2026-12-04): split from the initiative as one outcome per epic, in PRD build order.
- Assumption: builds run on GitHub Actions and the cask lives in a tap repository Romain creates; signing depends on the decision in story 1 (OQ-8).
- Decision (2026-12-04): stories planned in full for every epic at once; each epic with more than three entries closes with a refactor sweep; no closing end-to-end suite (the sources have no test plan).
- Decision (2026-12-04): the tracer bullet is 10.2; the rest follows its dependencies, with the least certain stories early and the sweep last.
- Decision (2026-12-04): story 8 runs the PRD checks on the release build, since the initiative's Done when needs them and there is no closing end-to-end suite.
- Decision (2026-12-05): Romain chose minimum macOS 26 (revised from 15 the same day, because the audience runs the latest macOS) and signed, notarized releases with his own Apple account (same team as the Vigie app); the note is `release-decisions.md`.
- Decision (2026-12-05): Halter is released under the company name Baguette Labs, not Romain's name: copyright notice, README, About window, cask and signing identity.
- Assumption: the bundle identifier is `fr.baguettelabs.halter`, following Vigie's prefix.
- Assumption: the workflow follows Vigie's tag-driven pattern with a `release` environment; Tauri replaces Xcode archive, and there is no auto-update in v0.
- Assumption: signing is its own story (7) after the unsigned workflow (2); story 1 (OQ-8) can happen at any time before 2.
