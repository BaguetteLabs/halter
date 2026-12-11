---
type: initiative
title: "Halter: Claude Code in a native macOS workspace"
parent: none
sources:
  - docs/prd-halter.md
  - docs/SPEC.md
companions:
  - _bmad-output/initiative-halter/vigie-integration.md
  - docs/SPEC.md
  - docs/ux-halter/DESIGN.md
  - docs/ux-halter/EXPERIENCE.md
after: []
risk: medium
---

# Halter: Claude Code in a native macOS workspace

## Description

Halter is a native macOS app, published by Baguette Labs, that drives the user's own installed `claude`. It gives a real text input, many projects in one window, and an embedded terminal and file viewer. It is open source (GPLv3), built first for Romain and then shared with friends. Scope and decisions come from `docs/prd-halter.md`; the technical decisions and protocol findings are in `docs/SPEC.md`; look and behavior are in `docs/ux-halter/`.

## Outcome

Romain, and friends like him, run all their Claude Code work in one native window and never type into the wrong project.

## Requirements

- **R1** (FR-1, FR-7): Romain can start an agent in a project, send a message and see the reply stream in; reopening Halter resumes each agent's stored session. If `claude` is missing, Halter says so.
- **R2** (FR-2, FR-4, FR-5, FR-6): The chat shows tool calls compactly (reads and searches on one line, edits as inline diffs, Bash as command plus output tail), a muted timestamp on every entry, thinking blocks as the setting says, and divider lines for compaction and `/clear`.
- **R3** (FR-3): Romain can approve or deny a permission request with buttons under the diff, shown only when the CLI asks; none appear in auto mode.
- **R4** (FR-8): Romain can copy any message or code block as plain text with no indentation.
- **R5** (FR-9, FR-10, FR-11, FR-12): The input is a native multiline editor with `@` file mentions, file and image drop and paste shown as chips, slash-command autocomplete (skills included, terminal-only commands excluded), and permission-mode and model switches.
- **R6** (FR-13, FR-14, FR-15, FR-16, FR-17, FR-18): Romain can add projects with a file picker; each gets a logo and color (auto, overridable) shown in the sidebar, a bar above the input, the focus ring and the placeholder; drafts stay with their project; entries show idle, running and waiting dots; a project can hold several agents with one color.
- **R7** (FR-19, FR-20): Romain can open a real terminal in a project; it keeps running when he switches entries, keeps its full output history for the session on disk and scrolls back through all of it, shows scrollback on return, and shows a dot while a foreground process runs.
- **R8** (FR-21, FR-22, FR-23): Romain can browse a file tree and read files in a read-only viewer with syntax coloring, folding for JSON, XML and code, and Markdown raw and preview; the viewer adapts to the content (Markdown, JSON, JSON Lines, CSV and TSV, images, and raw text and code; other content types come after v0); files of any size open, very large ones in a plain chunked view; binary files show a notice; file paths in chat open in the viewer.
- **R9** (FR-24): The main thread shows one row per subagent, and a pane on the right shows its work, hidden, on click (default) or automatically, as the setting says.
- **R10** (FR-25): The status bar shows git branch and changed count, a context ring, and usage meters for the 5h window, the weekly limit and each model-scoped weekly limit, colored by the CLI's severity.
- **R11** (FR-26): Files an agent changed show a "recently changed" dot, found without git, with a tooltip naming the agent.
- **R12** (FR-27): Romain can pick from 11 themes and set density, chat width and the other settings; changes apply live and persist in a hand-editable `settings.json`.
- **R13** (FR-28): Usage stats are off until Romain says yes on a first-run screen with equal-weight Yes and No; a Privacy page lists every event with its purpose and a live "recently sent" log; no event is sent before consent; builds without the release key send nothing.

- **R14** (FR-29): Vigie, Romain's notch monitor, can focus Halter on the exact conversation, also when several agents run: Halter registers the `halter://` scheme, `halter://focus?entry=..&session=..&cwd=..` shows that entry (entry, then session, then project folder, then just the app), and every `claude` and terminal shell Halter starts carries `TERM_PROGRAM=Halter` and `HALTER_ENTRY_ID`.
- **R15** (FR-30): When a permission request reaches Halter's screen, every hook-based monitor (Vigie, Notchi, Vibe Island and others) shows the agent as blocked: because the CLI's own notification hook does not fire on that path, Halter runs the user's configured `Notification` hooks itself with a `permission_prompt` payload, and does nothing if there are none.

- **R16** (FR-31): Romain can put a `halter.json` in a project to set that project's name, color, logo and presentation settings; Halter applies it live and the file travels with the repository. It can set only identity and presentation keys; anything else is ignored with a notice.
- **R17** (FR-32): Romain can sync his settings across his Macs through iCloud Drive; projects, window state and machine-specific values stay on each Mac.
- **R18** (FR-33, post-v0): Romain can choose which agent an entry runs from the installed agents, with install and sign-in state shown, and each control appears only when that agent supports it.
- **R19** (FR-34, post-v0): Romain can run Antigravity CLI (the replacement for Gemini CLI) as an agent in Halter.
- **R20** (FR-35, post-v0): Romain can run Codex as an agent in Halter.
- **R21** (FR-36, post-v0): Romain can run OpenCode as an agent in Halter.
- **R22** (FR-37, post-v0): The viewer opens PDF, SQLite, HTML, Jupyter notebooks, audio and video, spreadsheets and columnar files, and unknown binaries in a fitting form, read-only.
- **R23** (FR-38, post-v0): Romain can drive Halter from the keyboard: every action is a named command with a rebindable shortcut and a command palette.
- **R24** (FR-39, post-v0): A terminal entry holds tabs and splits that survive restarts, and each project keeps saved commands that run only when Romain triggers them.
- **R25** (FR-40, post-v0): Romain sees what each session changed, with the agent named, and what fills the context and cost.
- **R26** (FR-41, post-v0): Each project has a scratchpad and a todo list that can feed the composer without sending.
- **R27** (FR-42, post-v0): Romain imports a VS Code theme and Halter keeps its contrast readable.
- **R28** (FR-43, post-v0): Romain edits and saves text files in the viewer, protected against concurrent agent writes.
- **R29** (FR-44, post-v0): Romain runs entries in separate git worktrees of one project, each labelled with its branch, with no task board.
- **R30** (FR-45, post-v0): Halter can run on Linux and Windows and, if chosen, macOS 15.
- **R31** (FR-46, post-v0): A stranger can install Halter, stay up to date, report a crash on their terms and contribute.

## Constraints

- Never use `claude -p`; never bundle `claude` or copy the official extension's code (RULE-1).
- The Rust core owns every process; the UI only renders (RULE-2). One adapter module is the only code that knows the stream-json protocol; unknown events are kept and ignored, never fatal (RULE-3).
- Every layout and noise choice is a setting with a default (RULE-4).
- Project identity is always visible where Romain types (RULE-5).
- No prompts, replies, file names or paths, project names, command text or anything typed ever leaves the machine; events use fixed property lists (RULE-6).
- No Electron; the system WKWebView only (RULE-7). macOS 26 or later only in v0, and macOS-only code is avoided where it costs nothing (RULE-8).
- With three projects open and idle, Halter uses under 300 MB of memory, not counting `claude` processes (RULE-9); the window is usable within one second of launch (RULE-10).
- Halter never disables the user's Claude hooks, so hook-based monitors such as Vigie keep working (RULE-11).
- Everything outside the agent adapter is agent-neutral: no UI text, storage key, event name or environment variable assumes Claude Code (RULE-12).
- A project's `halter.json` can never run code or weaken protections: it may set only identity and presentation keys, never paths, arguments, environment, permission modes, hooks or privacy keys (RULE-13).

## Done when

- Romain runs all his Claude Code chat work in Halter for two weeks in a row (SM-1).
- No prompt is typed into the wrong project in that period (SM-2).
- At least three friends install Halter and keep it for a week (SM-3).
- RULE-9 and RULE-10 hold on a release build installed from GitHub or Homebrew.
- Every FR-1 to FR-30 check in the PRD passes on that release build.

## Boundaries

Out: other agents than Claude Code in v0 (Antigravity CLI, Codex and OpenCode come before a general-public release, and the design stays ready for them); viewers for other content types such as PDF and SQLite (after v0); a parallel-agent orchestrator, worktrees or a task board; file editing; keyboard shortcuts beyond standard macOS ones; terminal tabs and splits, saved commands, todos, a "what changed this session" list, a usage breakdown view, VS Code theme import; Windows and Linux in v0; handling Claude login.

- Touch point: the user's installed `claude` CLI, driven over stream-json — owner: epic-agent-chat
- Touch point: Vigie, the notch monitor (`/Users/3rgo/www/vigie`), calls Halter's URL scheme, and it and other hook-based monitors learn about blocked agents through the user's `Notification` hooks that Halter replays; the Vigie-side adapter is built in the Vigie repository — owner: epic-vigie
- Touch point: self-hosted Aptabase server, receives opt-in events — owner: epic-privacy
- Touch point: GitHub releases and Homebrew, used for distribution and install counts — owner: epic-release

Tracer path: open Halter, add a project, send a message, see the streamed reply.

## References

- prd — docs/prd-halter.md, Features and requirements, Rules, Success metrics
- technical decisions and protocol findings — docs/SPEC.md
- design — docs/ux-halter/DESIGN.md
- experience — docs/ux-halter/EXPERIENCE.md
- protocol captures — docs/spikes/protocol-2026-12-03/

## Notes

- Open question: OQ-3 — does this invocation share a quota bucket with `-p`? Romain, by watching usage. Blocks nothing.
- Open question: OQ-4 — official theme palettes. Blocks R12.
- Open question: OQ-5 — is the name Halter free on GitHub and the Mac App Store? Before first public release.
- Open question: OQ-6 — "session" for recently changed: since app launch, or since the agent session began? Blocks R11.
- Open question: OQ-7 — what does the "lean start" setting do, given about 118k cached tokens at start? Blocks nothing yet.
- Decision (2026-12-05): OQ-8 settled by Romain: minimum macOS 26 (he first chose 15 from the version dataset he shared, then raised it because the audience runs the latest macOS); releases are signed with Developer ID and notarized using his own Apple account, under the company name Baguette Labs. See `tickets/epic-release/release-decisions.md`.
- Assumption: the 15 UX assumptions (U-1 to U-15) in `docs/ux-halter/EXPERIENCE.md` are not yet confirmed by Romain.
- Decision (2026-12-04): PRD assumptions A-1 to A-9 accepted by Romain on 2026-11-28; OQ-1 and OQ-2 resolved by the 2026-12-03 spike.
- Decision (2026-12-04): sliced into 10 epics, one outcome per epic, in PRD build order. First usable is epics 1 to 4.
- Decision (2026-12-04): epic 1 owns the settings store; epic 8 owns the themes and the settings window.
- Decision (2026-12-04): no separate architecture document; `docs/SPEC.md` is the architecture companion, and the remaining shared decisions are hitl entries 1 to 3 in epic 1.
- Decision (2026-12-05): terminal history is kept in full on disk with a window in RAM (R7); the viewer handles Markdown, JSON, JSON Lines, CSV and TSV, images and raw text and code in v0, nothing else.
- Decision (2026-12-05): Romain added a per-project `halter.json` (R16) and iCloud sync of settings (R17); machine-specific data stays local. Notes: `tickets/epic-agent-chat/storage-and-settings.md`, amendment. Stories 8.8 to 8.10.
- Decision (2026-12-05): Romain asked for multi-agent readiness now: v0 is Claude only, but an `AgentAdapter` trait with capabilities, an agent-neutral boundary (RULE-12) and a fake-agent test double are built in epic 1. See the amendment in `tickets/epic-agent-chat/adapter-event-model.md`.
- Decision (2026-12-05): Romain asked for the blocked signal to be generic: Halter replays the user's `Notification` hooks instead of calling Vigie, so any hook-based notch app works; the contract becomes a public integration guide.
- Decision (2026-12-05): Romain added the Vigie integration (R14, R15). Hooks fire for Halter-run sessions and pass its environment, but the Notification hook does not fire on the stdio permission path; see `vigie-integration.md`. New epic 11.
- Open question: how does Halter show earlier messages after a restart (`--resume` replay, or the CLI's transcript file)? Spike 1.13 decides (OQ-10). Blocks R1's resume.
- Open question: does the Claude `session_id` change on `/clear`, resume or compaction? Blocks R14's session lookup (OQ-9).
- Decision (2026-12-05): R8 changed by Romain: no size refusal, plus content-aware viewers (CSV and TSV as a table, images). Epic 5 updated.
- Decision (2026-12-04): the status bar and recently-changed dots stay together in epic 7.
- Decision (2026-12-05): Romain approved the story plan and all story-planning assumptions (14 listed 2026-12-04, with the scrollback and viewer changes).
- Decision (2026-12-11): post-v0 work is specified now as epics 12 to 25 (R18 to R31), so nothing needs planning later. They start after the v0 release. Other agents (epics 12 to 15) must ship before a general-public release (epic 25).
