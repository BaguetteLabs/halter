---
title: "Halter: product requirements"
template: prd
version: 1.1.0
status: final
created: 2026-11-28
updated: 2026-12-05
---

# Halter: product requirements

## Table of Contents

- [Document purpose](#document-purpose): readers, inputs, docs/SPEC.md split
- [Vision](#vision): native macOS home for Claude Code, you lead the agent
- [Users and journeys](#users-and-journeys): Romain, friends; UJ-1, UJ-2
- [Glossary](#glossary): project, entry, agent, session, subagent, adapter
- [Features and requirements](#features-and-requirements): chat, input, projects, terminal, files, subagents, status bar, changes, themes, privacy, Vigie integration, project config and sync, post-v0 scope; FR-1 to FR-46
- [Rules](#rules): RULE-1 to RULE-13, constraints on every feature, performance
- [Non-goals](#non-goals): what Halter will not become
- [MVP scope](#mvp-scope): v0 content, first usable gate
- [Success metrics](#success-metrics): SM-1 to SM-3
- [Open questions](#open-questions): OQ-1 to OQ-10, spikes, quota, palettes, release
- [Assumptions](#assumptions): A-1 to A-9, to confirm or correct

## Document purpose

Readers: Romain now, and later any builder (human or coding agent) who starts from this file. It states what Halter must do, what is out and what counts as done. `docs/SPEC.md` holds the technical decisions, the protocol findings and the build order. The mockups in `design/` (`halter-ui-mockup.html`, `halter-logo-concepts.html`) show the intended look.

## Vision

Halter is a native macOS app for Claude Code. It replaces the terminal prompt with a real text input, puts many projects in one window, and embeds a terminal and a file viewer next to the chat. It drives the user's own installed `claude` and the user's own subscription. Claude Code is the only agent in v0, but Halter is built to host others (Antigravity CLI, Codex, OpenCode) before it goes to a general public.

You own the agents. Halter is not a parallel-agent orchestrator. It makes one agent per project pleasant to work with, and it makes it impossible to type into the wrong project. Every layout and noise choice is a setting, so each person finds their own balance. It is open source (GPLv3), published under the Baguette Labs name, built first for Romain and then shared with friends.

## Users and journeys

Users: Romain, a developer who runs several app projects with Claude Code, mostly in auto mode; and friends of the same profile who install it from GitHub or Homebrew. Non-users: people who want to run many agents in parallel on one task.

**UJ-1. Romain moves between four projects without losing track.** Romain opens Halter in the morning. The sidebar shows each project with its logo and color, and yesterday's agents are still there. He types a prompt in the first project; the bar above the input, the focus ring and the placeholder all carry that project's name and color. While it runs (green dot) he switches to a second project, where a terminal is still running tests. A subagent row appears in the first chat; he clicks it and a pane opens on the right. When the agent finishes, he copies its answer with no indentation, then opens a file with a "recently changed" dot to read the result. The meters in the status bar show the weekly limit is climbing. Realizes FR-1 to FR-30.

**UJ-2. A friend installs Halter.** The friend installs from Homebrew and opens the app. The first screen asks about usage stats, with equal-weight Yes and No. They add a project through a file picker and get a logo and color without setup. They chat, and the stats stay off until they choose otherwise. If `claude` is missing, Halter says so and stops there. Realizes FR-1, FR-13, FR-14, FR-28.

## Glossary

- **Project:** a folder on disk with a name, logo and color.
- **Entry:** one item under a project in the sidebar: Agent, Terminal or Files.
- **Agent:** an entry that runs one `claude` process and shows its conversation.
- **Session:** the CLI's own conversation, identified by a session ID that Halter stores and resumes.
- **Subagent:** an agent the main agent spawns, linked to the call that spawned it.
- **Adapter:** the one Rust module that knows the CLI's stream-json protocol and emits Halter's own events.
- **Draft:** unsent text in an input, kept with its project.

## Features and requirements

Features are in dependency order. Each is a likely epic.

### Agent chat
- **FR-1.** Romain can start an agent in a project and send a message; the reply streams into the chat. Check: it works with `claude` stream-json and no `--print`. If `claude` is missing, Halter says so.
- **FR-2.** Romain sees tool calls in compact form: reads and searches on one line, edits as an inline diff, Bash as the command plus the tail of its output.
- **FR-3.** Romain can approve or deny a permission request with buttons under the diff, shown only when the CLI asks. Check: no buttons appear in auto mode.
- **FR-4.** Every user and assistant entry shows a timestamp, always visible, in muted color.
- **FR-5.** Romain sees thinking blocks as the setting says: hidden, a collapsed row with a live timer (default), or expanded.
- **FR-6.** Romain sees compaction and `/clear` as divider lines in the chat.
- **FR-7.** Reopening Halter resumes each agent's session from its stored session ID.
- **FR-8.** Romain can copy any message or code block as plain text with no indentation from the rendered view.

### Input
- **FR-9.** Romain can write in a native multiline input (dictation, spellcheck, click-to-place cursor).
- **FR-10.** Romain can mention files with `@`, and drop or paste files and images; each shows as a chip.
- **FR-11.** Romain gets slash-command autocomplete from the init event, skills included; terminal-only commands are not offered.
- **FR-12.** Romain can switch permission mode and model from the input area.

### Projects and identity
- **FR-13.** Romain can add a project with a file picker.
- **FR-14.** Halter picks a logo from the project and a color from the logo; Romain can override both.
- **FR-15.** The project's logo, color and name show in the sidebar, in a bar above the input, in the input focus ring and in the input placeholder.
- **FR-16.** A draft stays with its project when Romain switches projects.
- **FR-17.** Each entry shows a status dot: grey idle, green running, amber pulsing when it waits for Romain.
- **FR-18.** Romain can have two agents in one project; both use the project color.

### Terminal
- **FR-19.** Romain can open a real terminal (PTY) in a project and run any command.
- **FR-20.** A terminal keeps running when Romain switches entries; coming back shows its scrollback. It keeps its full output for the session on disk and Romain can scroll back through all of it. A dot shows when a foreground process runs.

### Files
- **FR-21.** Romain sees a file tree on the left and a read-only viewer on the right, with syntax coloring.
- **FR-22.** Romain can fold JSON, XML and code, and switch Markdown between raw and preview.
- **FR-23.** File paths in chat and tool calls are clickable and open in the viewer. Files of any size open; very large ones show in a plain chunked view. Binary files show a notice instead of content. The viewer adapts to the content: Markdown, JSON, JSON Lines, CSV and TSV, images, and raw text and code. Other content types come after v0.

### Subagents
- **FR-24.** The main thread shows one row per subagent. A pane on the right shows its work, opened as the setting says: hidden, on click (default) or automatically.

### Status bar and changes
- **FR-25.** Romain sees the git branch and changed-file count, a context ring, and usage meters for the 5h window, the weekly limit and every model-scoped weekly limit (Fable today). Meter color follows the CLI's severity field.
- **FR-26.** Files changed by an agent show a "recently changed" dot, found from Edit and Write events and a file watcher, with no use of git. A tooltip names the agent.

### Themes, settings and privacy
- **FR-27.** Romain can choose from 11 themes (Halter Dark and Light, One Dark, Dracula, Solarized Dark and Light, Nord, Gruvbox Dark, Tokyo Night, Catppuccin Mocha, GitHub Light). Density, chat width and the settings above apply live and live in a hand-editable `settings.json`.
- **FR-28.** Usage stats are off until Romain says yes on a first-run screen with equal-weight Yes and No. A Privacy page lists every event with its purpose and a live "recently sent" log, and no event is sent before consent. Builds without the release key send nothing.

### Vigie integration
- **FR-29.** Vigie, Romain's notch monitor, can focus Halter on the exact conversation, also when several agents run. Halter registers the `halter://` scheme; `halter://focus?entry=..&session=..&cwd=..` brings Halter to the front and shows that entry (entry first, then session, then project folder, then just the app); every `claude` and every terminal shell Halter starts carries `TERM_PROGRAM=Halter` and `HALTER_ENTRY_ID`. Check: with two agents running in two projects, a focus request for each shows the right conversation.
- **FR-30.** When a permission request reaches Halter's screen, every hook-based monitor (Vigie, Notchi, Vibe Island and others) shows the agent as blocked. The CLI's own notification hook does not fire on this path, so Halter runs the user's configured `Notification` hooks itself with a `permission_prompt` payload; nothing happens if there are none.

### Project config and sync
- **FR-31.** Romain can put a `halter.json` in a project to set that project's name, color, logo and presentation settings; Halter applies it live and the file travels with the repository. It can set only identity and presentation keys (name, color, logo, theme, density, chat width, subagent panes, thinking, send key, default agent); anything else is ignored with a notice. Check: a `halter.json` with a program path is ignored and changes nothing.
- **FR-32.** Romain can sync his settings across his Macs through iCloud Drive; projects, window state and machine-specific values stay on each Mac. Check: a theme change on one Mac shows on a second Mac within a few seconds, and the second Mac's binary paths and usage-stats choice are unchanged.

### Post-v0 scope

Specified now, built after the v0 release (epics 12 to 25 in the plan). The non-goals below still hold for v0. Other agents come before a general-public release.

- **FR-33.** Romain can choose which agent an entry runs from the installed agents, with install and sign-in state shown, and each control appears only when that agent supports it. (post-v0, R18)
- **FR-34.** Romain can run Antigravity CLI (the replacement for Gemini CLI) as an agent in Halter. (post-v0, R19)
- **FR-35.** Romain can run Codex as an agent in Halter. (post-v0, R20)
- **FR-36.** Romain can run OpenCode as an agent in Halter. (post-v0, R21)
- **FR-37.** The viewer opens PDF, SQLite, HTML, Jupyter notebooks, audio and video, spreadsheets and columnar files, and unknown binaries in a fitting form, read-only. (post-v0, R22)
- **FR-38.** Romain can drive Halter from the keyboard: every action is a named command with a rebindable shortcut and a command palette. (post-v0, R23)
- **FR-39.** A terminal entry holds tabs and splits that survive restarts, and each project keeps saved commands that run only when Romain triggers them. (post-v0, R24)
- **FR-40.** Romain sees what each session changed, with the agent named, and what fills the context and cost. (post-v0, R25)
- **FR-41.** Each project has a scratchpad and a todo list that can feed the composer without sending. (post-v0, R26)
- **FR-42.** Romain imports a VS Code theme and Halter keeps its contrast readable. (post-v0, R27)
- **FR-43.** Romain edits and saves text files in the viewer, protected against concurrent agent writes. (post-v0, R28)
- **FR-44.** Romain runs entries in separate git worktrees of one project, each labelled with its branch, with no task board. (post-v0, R29)
- **FR-45.** Halter can run on Linux and Windows and, if chosen, macOS 15. (post-v0, R30)
- **FR-46.** A stranger can install Halter, stay up to date, report a crash on their terms and contribute. (post-v0, R31)

## Rules

- **RULE-1.** Halter never uses `claude -p`, and never bundles `claude` or copies the official extension's code.
- **RULE-2.** The Rust core owns every process; the UI only renders.
- **RULE-3.** Only the adapter knows the protocol. Unknown events are kept and ignored, never fatal.
- **RULE-4.** Every layout and noise choice is a setting with a default.
- **RULE-5.** Project identity is always visible where Romain types.
- **RULE-6.** No prompts, replies, file names or paths, project names, command text or anything typed ever leaves the machine. Events use fixed property lists.
- **RULE-7.** No Electron; the app uses the system WKWebView.
- **RULE-8.** macOS 26 or later only in v0. Avoid macOS-only code where it costs nothing, so other platforms stay possible.
- **RULE-9.** With three projects open and idle, Halter uses under 300 MB of memory, not counting `claude` processes.
- **RULE-10.** The window is usable within one second of launch.
- **RULE-11.** Halter never disables the user's Claude hooks, so hook-based monitors such as Vigie keep working.
- **RULE-12.** Everything outside the agent adapter is agent-neutral: no UI text, storage key, event name or environment variable assumes Claude Code, so other agents can be added without rework.
- **RULE-13.** A project's `halter.json` can never run code or weaken protections: it may set only identity and presentation keys, never paths, arguments, environment, permission modes, hooks or privacy keys.

## Non-goals

- A parallel-agent orchestrator: no worktrees, no task board.
- File editing in the viewer.
- Keyboard shortcuts in v0.
- Terminal tabs and splits, saved commands, todos and scratchpads, a "what changed this session" list, a usage breakdown view, VS Code theme import.
- Other agents than Claude Code in v0. Antigravity CLI (replacing Gemini CLI), Codex and OpenCode must come before a general-public release; the design stays ready for them (RULE-12). See the parking lot in `docs/SPEC.md`.
- Viewers for other content types, such as PDF and SQLite, in v0.
- Windows and Linux in v0. They may come later if there is demand; Tauri and Rust keep that door open.
- Handling login: Halter does not sign users in to Claude.

## MVP scope

In scope: everything in FR-1 to FR-30, built in this order: (1) agent and adapter, (2) input and slash commands, (3) sidebar and terminals, (4) files, (5) subagents, status bar and recently-changed, (6) themes, settings and privacy.

"First usable" is the end of step 3. Steps 4 to 6 are still v0, but Romain can start daily use after step 3.

Out of scope: the non-goals above. This is a large first version for one builder. The first three steps are the smallest slice that proves the idea. The rest can slip without breaking that proof.

## Success metrics

- **SM-1.** Romain runs all his Claude Code chat work in Halter for two weeks in a row. Validates FR-1 to FR-12.
- **SM-2.** Zero prompts typed into the wrong project in that period. Validates FR-14, FR-15, FR-16.
- **SM-3.** At least three friends install Halter and keep it for a week. Counted from GitHub and Homebrew downloads, plus asking them.

## Open questions

- **OQ-1.** (Resolved 2026-12-03) Permission prompts work through `--permission-prompt-tool stdio`; allow and deny both tested. See `docs/SPEC.md`.
- **OQ-2.** (Resolved 2026-12-03) Subagent messages carry `parent_tool_use_id`, and `task_*` system events give their lifecycle. See `docs/SPEC.md`. The turn's `result` can arrive before a subagent finishes.
- **OQ-3.** Does this invocation share a quota bucket with `-p`? Romain, by watching usage over time. Blocks nothing.
- **OQ-4.** What are the official theme palettes? Builder, before step 6. Blocks FR-27.
- **OQ-5.** Is the name Halter still free on GitHub and the Mac App Store? Romain, before the first public release.
- **OQ-6.** What is a "session" for recently changed: since app launch, or since the agent's session began? Romain, before FR-26.
- **OQ-7.** What should the "lean start" setting do, given that a fresh session in Romain's setup loads about 118k cached tokens? Romain, before step 1 ships.
- **OQ-10.** How does Halter show a conversation's earlier messages after a restart: does `--resume` replay them, or must it read the CLI's transcript file? The builder, by spike 1.13. Blocks FR-1's resume.
- **OQ-9.** Does the Claude `session_id` change on `/clear`, resume or compaction? The builder, while building the session map (epic 11). Blocks FR-29's session lookup.
- **OQ-8.** (Resolved 2026-12-05) Minimum macOS 26; releases are signed and notarized with Romain's own Apple account and published under the company name Baguette Labs.

## Assumptions

Items I added that you did not state. Correct any that are wrong.

- **A-1.** Altitude is initiative, kept lean. `docs/SPEC.md` keeps the technical detail; where they differ on a technical decision, `docs/SPEC.md` wins.
- **A-2.** UJ-1 and UJ-2 are my composites from your messages. You did not narrate them. The friend flow in UJ-2 is mine.
- **A-3.** SM-1 to SM-3, including "two weeks" and "three friends", are my proposals. You did not define success.
- **A-4.** The numbers in RULE-9 (300 MB) and RULE-10 (one second) are mine. You asked for light and fast, with no thresholds.
- **A-5.** (Changed 2026-12-05) No file is refused for its size. Above 10 MB the viewer switches to a plain chunked view; the 10 MB number is mine and can widen later.
- **A-6.** Halter does not handle login. If `claude` is missing or signed out, Halter shows a message and stops (UJ-2, non-goals).
- **A-7.** All of SPEC's v0 scope stays in v0. "First usable" after step 3 is my suggestion for leanness, not a cut.
- **A-8.** Distribution is GitHub releases plus Homebrew, inferred from your telemetry decision. Signing is open (OQ-8).
- **A-9.** (Resolved) Other platforms are not a permanent non-goal. macOS is the main target, and other operating systems may follow if there is demand.
