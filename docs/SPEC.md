# Halter: spec (v0)

A native macOS workspace for Claude Code. A real text input instead of a terminal prompt, many projects in one window, and an embedded terminal and file viewer. For personal use first, shared with friends later. Open source, GPLv3.

Status: decided in a design session on 2026-11-27. Nothing is built yet. Mockups: "Halter UI Mockup" and "Halter Logo Concepts" artifacts (see Assets).

## Identity

- **Name:** Halter (a strap for leading a horse: you lead the agent, you don't force it). French: *licol*.
- **Logo:** a lowercase "h" drawn as twisted rope with a ring at the top, orange on a black tile. Wordmark: lowercase "halter" with a rope underline ending in a ring.
- **Rejected names (do not revisit without new info):** Cairn, Leash, Corral, Kennel (same niche, same pitch), Remuda, Sheepdog, Shepherd, Drover, Paddock, Muxtty, Claudekhana, Khana. Avoid "Claude" or "Code" in the name.
- **Name check:** searched GitHub, npm, crates.io, PyPI, Homebrew and the web for AI-coding tools. Nothing named Halter found in that space. Re-check GitHub and the Mac App Store before the first public release.

## Principles

1. **You own the agents.** Not a parallel-agent orchestrator. No worktrees, no task board.
2. **Opinionated defaults, everything about layout and noise is a setting.** One typed settings object, stored in a hand-editable JSON file.
3. **Native feel.** Real text editing in the input (dictation, spellcheck, click-to-place cursor), SF fonts, native vibrancy, native menus.
4. **Light.** Tauri with the system WKWebView, no bundled Chromium. No Electron.
5. **Never wrong-session.** Project identity (logo, color, name in the input placeholder) is impossible to miss.

## Stack

- Tauri 2, Rust core, React UI. macOS only for v0 (avoid macOS-only code where it costs nothing).
- xterm.js (WebGL) for terminals, CodeMirror 6 for the file viewer (read-only), Zustand for UI state.
- Rust crates: tokio, portable-pty, notify, serde_json. Git status through the `git` CLI.
- Uses the user's installed `claude`. Never bundle it. Never copy code from the official VS Code extension (it is proprietary); only the protocol was studied.

## Architecture

- **Rust core owns every process** (agents and PTYs). The UI only renders and sends commands.
- **One adapter module** is the only code that knows the CLI's stream-json protocol. It emits Halter's own typed events (message delta, tool call, subagent started, compact boundary, usage update...). Unknown event types are kept and ignored, never fatal. A CLI update should break one file.
- **Terminals stay alive** when you switch entries. Detaching a view does not kill the process. Reattaching replays a scrollback buffer. Rust writes each terminal's full output to a session log file (deleted at session end); xterm keeps the last 50,000 lines live and loads earlier output from the file; search reads the file.
- **Sessions are the CLI's own.** Store the session ID per agent entry and use `--resume`. A "recent sessions" list per project.
- **Settings layers (2026-12-05):** defaults, `settings.json` (syncs through iCloud Drive when switched on), `local.json` (per Mac), then an optional `halter.json` in the project (identity and presentation keys only, never code or paths). Details: `_bmad-output/initiative-halter/tickets/epic-agent-chat/storage-and-settings.md`.
- **Storage:** `~/Library/Application Support/Halter/` with `settings.json`, `projects.json` (path, color, logo override, entries) and unsent drafts per project (a draft never follows you to another project).
- **Files:** Rust reads files in chunks with binary detection; no size refusal, and files above 10 MB open in a plain chunked view. The viewer adapts to content: Markdown, JSON, JSON Lines, CSV and TSV, images, raw text and code. Other types come after v0. A `notify` watcher per project feeds a "recently changed" set, combined with `Edit`/`Write` tool events. Independent of git, so it works for projects that auto-commit.

## v0 scope

**Sidebar:** projects (logo, color), each with entries: Agent, Terminal, Files. Status dots: grey idle, green running, amber pulsing waiting for you. Projects added with a file picker. Logo auto-detected from the project, color auto-assigned from the logo, both with manual override. Two agents in one project share the project color.

**Agent (chat):**
- Native chat over stream-json. No bubbles. Timestamps on every entry, always visible, muted.
- Reads and searches collapsed to one line. Edits shown as inline diffs. Bash shows the command and the tail of its output.
- Approve/deny buttons sit under the diff, only when approval is requested (many users run auto mode).
- Subagent panes: a column on the right. Main thread shows a one-line row per subagent. Setting: hidden, on click (default), auto-open.
- Thinking blocks. Setting: hidden, collapsed row with live timer (default), expanded.
- Chat width. Setting: full or centered column (about 760px). Density: compact or comfortable.
- Input: multiline real text editing, `@` file mentions, file and image drag and drop from Finder (shown as chips), paste, slash commands with autocomplete, permission-mode and model switches.
- Clean copy: copy button on every code block and message, copying real text without indentation.
- File paths in chat and tool calls are clickable and open the file in the file viewer.
- Compaction and `/clear` shown as divider lines.

**Terminal:** real PTY in xterm.js. Search in output only. Alive when not focused. A small "running" dot when a foreground process is active.

**Files:** tree on the left, viewer on the right. Syntax coloring, folding (JSON, XML, code), Markdown raw/preview toggle. Read-only in v0. Dots for recently changed files, git status letters.

**Status bar:** git branch and changed count, context ring, and usage meters: 5h, weekly (all models), and every model-scoped weekly limit that exists (Fable today). Meter color comes from the CLI's own severity field.

**Themes:** Halter Dark and Light, plus One Dark, Dracula, Solarized Dark and Light, Nord, Gruvbox Dark, Tokyo Night, Catppuccin Mocha, GitHub Light (palettes in the mockup are approximations; replace with the official values). Themes are CSS variables. Later: import VS Code theme JSON.

## Protocol findings (tested against claude 2.1.332)

**Verified by experiment**
- `claude --output-format stream-json --input-format stream-json --verbose` works with piped stdin and **no `--print`**, same as the extension. (The CLI help claims `--input-format` needs `--print`; it does not.) Billing showed as subscription use (`apiKeySource: none`). Whether this is bucketed differently from `-p` is not confirmed.
- Slash commands sent as plain user messages work: `/context` and `/cost` return formatted text, `/compact` emits a `compact_boundary` event (with before/after tokens), `/clear` emits `conversation_reset`. The init event lists all commands and skills (`slash_commands`) for autocomplete, and `terminal_slash_commands` (doctor, color, focus, reload-plugins) which are terminal-only.
- Usage: a `get_usage` control request returns `rate_limits` with `five_hour`, `seven_day`, `model_scoped` (array, `{display_name, utilization, resets_at}`) and a `limits` list with `kind`, `percent`, `severity`. Matched the `/usage` screen (5h 3-4%, week 86%, Fable 6%). `rate_limit_event` also arrives in the stream. `get_context_usage` returns total and max tokens.
- Control request shape: `{"type":"control_request","request_id":"..","request":{"subtype":".."}}`.

**Verified by the spike of 2026-12-03 (claude 2.1.335, model haiku, captures in `docs/spikes/protocol-2026-12-03/`)**
- Permission prompts: start with `--permission-prompt-tool stdio` and `--permission-mode default`. A tool that needs approval makes the CLI emit `{"type":"control_request","request_id":"..","request":{"subtype":"can_use_tool","tool_name","display_name","input","description","permission_suggestions":[{"type":"setMode","mode":"acceptEdits","destination":"session"}],"tool_use_id"}}`. Halter answers on stdin with `{"type":"control_response","response":{"subtype":"success","request_id":"..","response":{"behavior":"allow","updatedInput":<input>}}}` or `{"behavior":"deny","message":".."}`. Allow: the file was written. Deny: nothing written, the model saw the message as a tool_result and said it was refused. `permission_suggestions` can drive an "Allow edits for this session" button.
- Subagents: the `Agent` tool call starts a subagent. Its messages (assistant, user, tool results) carry `parent_tool_use_id` equal to the spawning tool call's id. Lifecycle comes as `system` events: `task_started` (task_id, tool_use_id, description, task_type `local_agent`), `task_progress`, `task_updated`, `task_notification` (status `completed`, summary). Subagent messages and main-thread messages interleave in one stream.
- The subagent can run async: the `result` event of a turn may arrive while a subagent still runs (seen once, when the model did not wait). Do not treat `result` as "everything finished"; track `task_notification`.
- `thinking_tokens` system events arrive during thinking and can feed the thinking timer.
- Not tested: a deny with `interrupt`, multiple parallel subagents, nested subagents, `--include-partial-messages` streaming deltas.

**Seen in the extension's code but not tested live**
- `--include-partial-messages`, `--resume`, `--continue`, `--thinking`, `--model`.

**Caution:** field names are internal and some are codenames. The adapter must read them defensively. A fresh session in this setup loads about 118k cached tokens (189 commands, many MCP tools): offer a "lean start" setting.

## Vigie integration

Vigie (the notch app that monitors agents, `/Users/3rgo/www/vigie`) must be able to focus Halter on the exact conversation. Contract and test results are in `_bmad-output/initiative-halter/vigie-integration.md`. In short: every `claude` and terminal shell gets `TERM_PROGRAM=Halter` and `HALTER_ENTRY_ID`; a `halter://focus?entry=..&session=..&cwd=..` URL shows the entry; Halter replays the user's configured `Notification` hooks with a `permission_prompt` payload, because the CLI's own hook does not fire on the stdio permission path, so Vigie and any other hook-based notch app see the agent as blocked; Halter never disables the user's hooks. Halter-run sessions have no TTY.

## Telemetry

- **Installs:** GitHub release download counts and Homebrew analytics. No code.
- **Usage stats:** opt-in only, off until the user says yes, to a self-hosted Aptabase instance via the Tauri plugin (v2 branch).
- First-run screen explains it with equal-weight Yes/No. Settings has a Privacy page listing every event with its purpose, and a live "recently sent" list.
- Events are one Rust enum with name, properties and purpose defined together. `TELEMETRY.md` and the in-app page are generated from it, and a test fails if an event has no description.
- Draft events: `app_launched` (app and OS version), `entry_opened` (kind), `settings_changed` (name and value from fixed lists), `theme_selected`, `feature_used` (fixed list), `error_occurred` (category only).
- Never sent: prompts, replies, file names or paths, project names, command text, anything typed. Properties come only from fixed lists.
- The app key and server URL are injected at release build time from a GitHub Actions secret (`option_env!`). Forks and local builds have no key and send nothing. The key is a public identifier, not a secret. No admin or API tokens in the app.
- Aptabase sends device model, OS version, locale and a country derived from IP; quote that in the README instead of saying "no identifiers".

## Build order

1. Spawn `claude`, adapter, render the stream, send a message.
2. Input box (multiline, `@`, drop, paste) and slash commands.
3. Sidebar with projects and entries, plus PTY terminals.
4. File tree and viewer.
5. Subagent panes, status bar and meters, timestamps, recently-changed dots.
6. Themes, settings panel, telemetry module, first-run screen.

The spike on permission prompts and subagent grouping is done (2026-12-03); see protocol findings.

## Parking lot (not v0)

Other agents than Claude Code, such as the Antigravity CLI (Google's replacement for Gemini CLI, announced 2026-05-19; the post gives no protocol, resume or permission details, see https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/) or Codex. Decided 2026-12-05: these agents must come before a general-public release, so the adapter is an `AgentAdapter` trait with capabilities and Claude as its first implementation, and nothing outside it assumes Claude (see `_bmad-output/initiative-halter/tickets/epic-agent-chat/adapter-event-model.md`, amendment). Gemini CLI itself is being folded into Antigravity.


"What changed this session" list, saved commands per project, file editing, worktrees and parallel-agent features, todos and scratchpads, usage breakdown view (what contributes to usage), VS Code theme import, terminal tabs and splits, keyboard shortcuts (add when you miss them).

## Open items

- Official palette values for the bundled themes.
- Whether `-p` and this invocation share a quota bucket (observe usage over time).
- Re-check the name on GitHub and the Mac App Store before release.
- Session definition for "recently changed": currently project-wide since app launch, with the agent named in a tooltip.

## Assets

- Halter UI Mockup: https://claude.ai/artifact/CYiZQsgJideikP49tZNy2P
- Halter Logo Concepts: https://claude.ai/artifact/5n7BRQXNsMvTH6VYAQ49C7
- Experiment output (stream captures): the session scratchpad folders `exp1` and `exp2` (temporary).
