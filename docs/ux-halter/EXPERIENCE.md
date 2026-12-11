---
name: Halter
status: final
sources:
  - ../prd-halter.md
  - ../SPEC.md
  - mockups/halter-ui-mockup.html
updated: 2026-11-28
---

# Halter: Experience Spine

`DESIGN.md` owns how Halter looks. This file owns how it works. Both win over any mock on conflict. Tokens appear as `{path.to.token}` from `DESIGN.md`.

## Foundation

One macOS desktop window (Tauri 2, system WKWebView, React). Native window chrome, native menus, native text editing in the input. Single window in v0. No third-party UI kit: native conventions first, `DESIGN.md` second. Every layout and noise choice is a setting (RULE-4); the defaults below are the opinionated starting point.

## Information Architecture

| Surface | Reached from | Purpose |
|---|---|---|
| Sidebar | Always visible (collapsible) | Projects, and under each its entries |
| Agent entry (chat) | Sidebar entry | Talk to one `claude` session (FR-1 to FR-12) |
| Terminal entry | Sidebar entry | Real PTY (FR-19, FR-20) |
| Files entry | Sidebar entry | Tree left, read-only viewer right (FR-21 to FR-23) |
| Subagent pane | Subagent row in a chat | Right column, one subagent's work (FR-24) |
| Status bar | Always visible | Git, context ring, usage meters (FR-25) |
| Add project | `+` in sidebar | Native file picker (FR-13) |
| Customize project | Right-click project | Logo and color override (FR-14) |
| Settings | App menu, `⌘,` | Theme, density, chat width, subagent panes, thinking, privacy |
| Sync and project settings | Inside Settings; `halter.json` in a project | Sync toggle for iCloud Drive; a project's `halter.json` overrides settings for that project (FR-31, FR-32) |
| Privacy page | Inside Settings | Every event, its purpose, recently sent (FR-28) |
| External focus request | `halter://focus` URL, from Vigie | Brings Halter to the front and shows the requested entry (FR-29) |
| First-run screen | First launch only | Usage stats Yes/No (FR-28) |

Sidebar structure: project row (logo, name) with entries below it, in this order: Agent entries, Terminal entries, Files. A project can hold several Agents (FR-18). Selecting an entry shows it in the main area. Switching never stops a process (FR-20).

→ Composition reference: `mockups/halter-ui-mockup.html` (Agent, Terminal, Files, subagent pane, status bar, all themes and settings). Spine wins on conflict.

## Voice and Tone

Microcopy. Brand look lives in `DESIGN.md`.

| Do | Don't |
|---|---|
| "claude not found. Install it, then reopen Halter." | "Oops! Something went wrong 😕" |
| "Waiting for you" | "Claude needs your attention!" |
| "Send usage stats? Off until you say yes." | "Help us improve Halter!" |
| "Copied" | "Successfully copied to clipboard!" |
| "Large file (42 MB): shown without coloring" | "Cannot open file" |

Plain, short, no emoji, no exclamation marks, no marketing words. Say what happened and what to do next. Addressed to a developer.

## Component Patterns

Behavioral. Visual specs live in `DESIGN.md.Components`.

| Component | Use | Behavioral rules |
|---|---|---|
| Project row | Sidebar | Click toggles its entries open or closed. Right-click: Customize, Remove. Logo and color from FR-14. |
| Sidebar entry | Sidebar | Click shows the entry. Never stops its process. Status dot reflects idle, running or waiting. |
| Composer | Agent chat | Multiline, native editing. The project name is in the placeholder; the bar above shows name and color (FR-15). Draft saved per project and entry (FR-16). |
| Slash popover | Composer | Opens on `/` at the start of a line. Lists commands and skills from the init event; terminal-only commands are not listed. `Tab` or click inserts. |
| `@` picker | Composer | Opens on `@`. Fuzzy file search in the project. Choosing inserts a chip. |
| Attachment chip | Composer | Files and images from drop or paste. `×` removes. |
| Message copy | Chat | Copy button on hover for every message and code block. Copies rendered text with no indentation (FR-8). Selecting text and `⌘C` also copies clean text. |
| Diff card | Chat | Edits show expanded by default. Approve and deny buttons appear under it only if the CLI asks for permission (FR-3). |
| Tool row | Chat | Reads and searches stay one line. Click expands details. File paths are links that open the file in the viewer (FR-23). |
| Thinking row | Chat | Follows the thinking setting: hidden, collapsed with live timer (default), or expanded. Click toggles. |
| Subagent row | Chat | One line per subagent. Click opens the pane, or the pane opens by itself, per setting (FR-24). |
| File tree | Files | Click opens in the viewer. Recently changed files show a dot; tooltip names the agent (FR-26). Git letters when git is present. |
| Viewer | Files | Read-only. Fold arrows for JSON, XML and code. Markdown has a Raw / Preview toggle. |
| Terminal | Terminal | Real PTY. Search in output with `⌘F`. Scrollback replayed when the entry is shown again; scrolling past the live window loads earlier output from disk (FR-20). |
| Meters | Status bar | 5h, week, and each model-scoped week (Fable today). Hover shows reset time. Color from severity. |

## State Patterns

| State | Surface | Treatment |
|---|---|---|
| First launch | Window | First-run screen with equal-weight Yes and No for usage stats. Window is usable only after a choice. |
| No projects | Sidebar and main | Main area: "Add a project to start." One primary button opens the file picker. |
| New project, no session | Agent chat | Empty chat, focused composer with placeholder "Message {project}…". |
| Agent running | Chat and sidebar | Green dot; streamed text; a stop button replaces send. |
| Waiting for approval | Chat and sidebar | Amber pulsing dot on the entry and its project row; diff card with Approve and Deny. |
| Agent finished | Sidebar | Dot returns to grey. No sound, no badge. |
| `claude` missing or signed out | Agent chat | "claude not found. Install it, then reopen Halter." or "claude is signed out. Run `claude` in a terminal to sign in." No other controls. |
| Agent process exited | Agent chat | Divider line "Session ended" with a Resume button (uses the stored session ID, FR-7). |
| Long thinking | Chat | Timer in the thinking row keeps counting. No spinner overlay. |
| Compaction or `/clear` | Chat | Hairline divider with a muted label (FR-6). |
| Usage unavailable | Status bar | Meter shows "–". Hover: "Usage not available from claude." |
| Meter warning or critical | Status bar | Color changes per severity. No modal, no sound. |
| Large or binary file | Viewer | Above 10 MB: opens in plain mode with "Large file ({size}): shown without coloring". Binary: "Binary file". Offer Reveal in Finder. |
| Terminal exited | Terminal | Last output stays. Line "Process exited ({code}). Press Return to restart." |
| Project folder missing | Sidebar | Project row dimmed with "Folder not found". Remove or Locate. |

## Interaction Primitives

No custom keyboard shortcuts in v0 (PRD non-goal). Standard macOS behavior applies.

- `Return` sends; `Shift+Return` adds a newline. A setting swaps them.
- `Esc` closes the topmost popover, or stops dictation. It does not stop the agent.
- `⌘C`, `⌘V`, `⌘A`, `⌘Z`: native text editing.
- `⌘,` opens Settings. `⌘W` closes the window. `⌘Q` quits and asks if an agent is running.
- `⌘F` searches terminal output and the open file.
- An external focus request (`halter://focus?entry=..&session=..&cwd=..`, sent by Vigie) activates Halter and shows the entry, else the session's entry, else the project, else just the app. It never starts or stops an agent, and it does not change an entry's draft.
- Drop files or images from Finder onto the composer to attach them. Paste works too.
- Mouse: click to act; right-click on a project or entry for its menu. Drag-to-reorder projects and entries is allowed in the sidebar.
- Hover reveals copy buttons and tooltips. Nothing important is hover-only: copy is also reachable by selection and `⌘C`.

**Banned:** modal dialogs while an agent is running, sounds, notification badges, auto-scroll that fights the user (scrolling up pauses follow; a "Jump to latest" chip appears), any prompt typed into a project the user did not pick (RULE-5).

## Accessibility Floor

Behavioral. Visual contrast lives in `DESIGN.md`.

- Text contrast WCAG 2.2 AA in Halter Dark and Light (measured, see U-9). Other themes follow their own palettes and are not checked.
- Everything works with VoiceOver: each sidebar entry reads "{project}, {entry type}, {status}". Status dots have labels, not only color.
- All controls reachable with `Tab`; focus rings visible. The composer is the default focus after switching to an Agent entry.
- Reduce Motion: the waiting pulse becomes a static ring; no animated scroll.
- Increase Contrast and macOS appearance changes are honored. Halter Dark and Light follow system appearance until the user picks a theme.
- Text size follows density (13px or 14px) and respects native text selection and dictation.

## Responsive & Platform

macOS desktop only in v0, macOS 26 or later. Minimum window width 900px. Below 1100px the subagent pane overlays the chat instead of sitting beside it. The sidebar can be collapsed to icons. Window state (size, sidebar width, open entries) is restored on launch. Other platforms are out of scope for now (PRD A-9).

## Key Flows

**KF-1. Romain moves between four projects without losing track** (PRD UJ-1; FR-1 to FR-30)
1. Romain opens Halter. The sidebar lists his projects with logos and colors; yesterday's agents resume their sessions (FR-7).
2. He selects the Agent entry of the first project. The composer is focused; the bar above it and the placeholder carry that project's name and color (FR-15).
3. He types a prompt and presses Return. The entry's dot turns green and the reply streams in.
4. While it runs he selects another project's Terminal entry. The test run there kept going and its scrollback is intact (FR-20).
5. Back in chat, a subagent row has appeared. He clicks it and the pane opens on the right (FR-24).
6. **Climax:** the agent finishes. Romain copies its answer with the copy button and pastes it with no leading indentation (FR-8). He never typed into the wrong project, and he could see which project he was in at every step.
7. He opens Files; a dot marks the file the agent changed (FR-26). The status bar shows the weekly meter climbing (FR-25).
Failure beat: if the agent waits for approval, the entry's dot turns amber and pulses in the sidebar even from another project.

**KF-2. A friend installs Halter** (PRD UJ-2; FR-1, FR-13, FR-14, FR-28)
1. The friend installs from Homebrew and opens Halter.
2. The first-run screen asks about usage stats with equal-weight Yes and No. The friend chooses.
3. They add a project with the file picker. A logo and color appear without any setup (FR-14).
4. **Climax:** they send a first message and see the reply stream in a native chat.
Failure beat: if `claude` is missing, Halter shows "claude not found. Install it, then reopen Halter." and stops.

## Assumptions

- **U-1.** Fonts are the system fonts (SF Pro Text, SF Mono). Space Grotesk appears only in the wordmark.
- **U-2.** Native vibrancy applies to the sidebar in Halter Dark and Light. Other themes use opaque flat colors.
- **U-3.** Window chrome is native: traffic lights and a unified title bar. Single window in v0.
- **U-4.** Default sidebar width is 240px, subagent pane 360px, both resizable. Minimum window width is 900px; the pane overlays below 1100px. All numbers are mine.
- **U-5.** `Return` sends and `Shift+Return` adds a newline, with a setting to swap them.
- **U-6.** Projects are customized by right-click, "Customize…", with a color picker and a logo file picker.
- **U-7.** Standard macOS shortcuts (`⌘,`, `⌘F`, `⌘W`, `⌘Q`) are not "keyboard shortcuts" in the PRD sense, so they are included.
- **U-8.** Copy works two ways: a hover copy button and `⌘C` on a selection, both without indentation.
- **U-9.** Halter Dark and Light follow macOS appearance until the user picks a theme. Contrast was measured (WCAG). Two Halter Light values failed AA and were darkened from the mockup: muted `#6D7480` to `#656C77` (4.65 on the sidebar) and accent `#E8641A` to `#B54C13` (about 4.6 as text on the sidebar and with white text). The mockup still shows the old values.
- **U-10.** No sounds, badges or notifications. Waiting is shown only by the amber dot.
- **U-11.** When the agent process exits, Halter shows "Session ended" with a Resume button; Resume is my addition.
- **U-12.** All microcopy in Voice and Tone and State Patterns is my wording.
- **U-13.** Drag-to-reorder in the sidebar is allowed. The PRD does not mention it.
- **U-14.** Surfaces not in the mockup (first-run screen, Settings, Privacy page, Customize project, error states) are specified in text only; no mock was made.
- **U-15.** The friend in KF-2 is unnamed. The journey is my composite.
