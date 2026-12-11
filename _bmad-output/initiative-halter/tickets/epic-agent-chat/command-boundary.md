# Rust-to-UI command boundary (story 1.2)

Status: approved by Romain on 2026-12-05. Builds on `adapter-event-model.md` (events, `AgentAdapter` trait, capabilities).

## Principles

- The Rust core owns all state that matters: projects, entries, processes, sessions, files. The React UI holds only view state (what is selected, what is expanded) and a mirror of core state.
- The UI talks to the core through a fixed list of typed commands and one event stream. The webview gets no direct file, process or network access: the Tauri permission list allows these commands and nothing else.
- Types are written once in Rust and generated for TypeScript, so the two sides cannot drift. Assumption: a generator such as `specta` or `ts-rs`; the builder picks.
- Commands never expose an agent's own protocol. Anything agent-specific stays behind the adapter (RULE-3, RULE-12).

## Commands (UI to core)

Each returns `Result<T, HalterError>`.

| Group | Commands |
|---|---|
| App | `app_snapshot` (projects, entries, settings, capabilities, window state), `settings_get`, `settings_set(key, value)` |
| Projects | `project_add(path)`, `project_remove(id)`, `project_customize(id, color?, logo?)`, `project_reorder` |
| Entries | `entry_create(project_id, kind, agent_kind?)`, `entry_close(id)`, `entry_rename(id, title)`, `entry_reorder` |
| Agent | `agent_start(entry_id)`, `agent_send(entry_id, text, attachments)`, `agent_interrupt(entry_id)`, `agent_permission_respond(entry_id, request_id, decision, scope?)`, `agent_set_mode`, `agent_set_model`, `agent_request(entry_id, usage \| context)`, `agent_history(entry_id, before_seq, limit)`, `agent_detect(agent_kind)` |
| Terminal | `term_open(entry_id)`, `term_write(entry_id, bytes)`, `term_resize(entry_id, cols, rows)`, `term_history(entry_id, from_line, count)`, `term_search(entry_id, query)` |
| Files | `fs_tree(project_id, dir)`, `fs_read(project_id, path, offset, length)`, `fs_find(project_id, query)` (for `@` mentions) |
| Drafts | `draft_save(entry_id, draft)`, `draft_load(entry_id)` |
| Misc | `reveal_in_finder(path)`, `open_url_external(url)` |

Rules: paths from the UI are checked to sit inside a known project, except those the user chose in a native picker. `agent_start` is idempotent. `agent_interrupt` stops the current turn and keeps the session.

## Events (core to UI)

One ordered stream per window, carrying small JSON events. Terminal output uses a separate binary channel.

| Event | Carries |
|---|---|
| `entry_event` | `entry_id`, `seq`, the typed `AgentEvent` from the adapter |
| `entry_status` | `entry_id`, status: idle, running, waiting, exited |
| `terminal_output` | `entry_id`, `seq`, bytes (separate channel) |
| `projects_changed`, `entries_changed` | the changed records |
| `settings_changed` | key and new value, also when Romain edits the file by hand |
| `fs_changed` | `project_id`, paths (from the `notify` watcher) |
| `focus_requested` | `entry_id` (from the `halter://focus` URL; queued until the UI is ready) |

## Order, replay and load

- Every entry has a counter `seq`, increasing by one per event. The core keeps recent events per entry in memory. If the webview reloads, `app_snapshot` plus `agent_history(entry, before_seq)` rebuild the view with no gaps.
- Terminal output is batched to about one frame (16 ms). Agent text deltas are coalesced per frame.
- **History after a restart (unknown).** When Halter reopens, the chat must show earlier messages. The CLI's stream may not replay them on `--resume`; its own transcript file (the hook payload names a `transcript_path`) probably holds them. This is Claude-specific, so the trait gets a `load_history(session)` method, and a spike (story 1.13) decides the method.

## Process lifetime

- The core spawns each agent and terminal in its own process group and tracks pids in a file under the app support folder.
- Closing the window hides it; processes keep running, and Halter stays reachable for `halter://focus`. `⌘Q` asks first if an agent runs, then stops processes (terminate, then kill after a short wait).
- At launch the core kills processes left from a crash, using the pid file.

## Errors

`HalterError { code, message, hint }`. Codes: `not_found`, `invalid_path`, `agent_missing`, `agent_signed_out`, `agent_failed`, `unsupported`, `io`, `internal`. Agent failures during a turn arrive as events, not command errors.

## Capabilities

`app_snapshot` returns `AgentCapabilities` for each installed agent kind. The UI shows a feature only when its capability is true, and never branches on the agent's name.

## Decisions to approve (my proposals)

1. Closing the window hides it and keeps processes running; `⌘Q` quits.
2. Types are generated from Rust for TypeScript.
3. Terminal output has its own binary channel; everything else is JSON events.
4. Chat history after restart comes from `load_history` on the adapter, decided by spike 1.13.
5. One window in v0, so one event stream.
