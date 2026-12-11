# Adapter event model (story 1.1)

Status: approved by Romain on 2026-12-05, including the multi-agent amendment of the same day.

## Rules

- One Rust module, the adapter, is the only code that reads or writes the CLI's JSON. Everything else sees the typed events below.
- Read fields defensively. A missing or renamed field gives a default or `None`. It never panics and never ends the session.
- An unknown `type` or `subtype` becomes `Unknown { type, subtype, raw }`. It is kept in a debug log, not shown, and is never fatal.
- Every event carries `entry_id` (the agent entry), `session_id`, `received_at`, and `parent_tool_use_id` when the CLI sets it (a subagent's message).
- UI timestamps use the CLI's `timestamp` when present, else `received_at`.

## Events from the CLI

| Halter event | Comes from | Carries |
|---|---|---|
| `SessionStarted` | `system/init` | session_id, agent kind, model, permission mode, cwd, version, `commands` (each with a `terminal_only` flag) |
| `CommandsChanged` | `system/commands_changed` | new `commands` list |
| `AssistantText` | `assistant` text block | text, parent |
| `AssistantThinking` | `assistant` thinking block | text if present (may be empty), parent |
| `ThinkingProgress` | `system/thinking_tokens` | estimated tokens, for the live timer row |
| `ToolCall` | `assistant` tool_use block | tool_use_id, name, input, parent |
| `ToolResult` | `user` tool_result block | tool_use_id, content, is_error, parent |
| `UserEcho` | `user` text block | text, parent |
| `TurnResult` | `result` | is_error, stop_reason, cost, usage, num_turns |
| `CompactBoundary` | `system/compact_boundary` | trigger, pre_tokens, post_tokens |
| `ConversationReset` | `system/conversation_reset` | none |
| `SubagentStarted` | `system/task_started` | task_id, tool_use_id, description, subagent_type |
| `SubagentProgress` | `system/task_progress`, `system/task_updated` | task_id, description, last tool |
| `SubagentFinished` | `system/task_notification` | task_id, status, summary |
| `RateLimit` | `rate_limit_event` | window utilization and reset |
| `UsageReport` | control response to `get_usage` | 5h, weekly, model-scoped limits, severity |
| `ContextReport` | control response to `get_context_usage` | tokens used and max |
| `PermissionRequest` | control request `can_use_tool` | request_id, tool_name, input, description, suggestions, tool_use_id |
| `Unknown` | anything else, including `hook_started`, `hook_response`, `background_tasks_changed` | type, subtype, raw |

Pairing: a `ToolResult` pairs with its `ToolCall` by `tool_use_id`. A subagent's events pair with `SubagentStarted.tool_use_id` through `parent_tool_use_id`.

## Commands to the CLI

- `SendUserMessage { text, attachments }`.
- `ControlRequest { get_usage | get_context_usage }`, answered by a matching report event.
- `PermissionResponse { request_id, allow | deny, message?, updated_input }`.
- Later (story 2.5 decides): permission-mode and model changes.

## Decisions to approve (my proposals)

1. Thinking text may be absent, so the UI relies on `ThinkingProgress` for its timer and shows text only when it exists.
2. `hook_*` and `background_tasks_changed` stay `Unknown` in v0.
3. Streaming token deltas (`--include-partial-messages`) are untested. The tracer (1.4) starts with whole `assistant` messages; a `TextDelta` event is added only if the partial flag works.
4. Events are plain Rust types serialized to the UI as JSON with a `kind` tag. The command boundary (1.2) decides the transport.
5. The adapter keeps the last 1,000 raw lines per entry in memory for debugging, and never writes prompts or replies to the telemetry path.

## Multi-agent readiness (amendment, 2026-12-05)

v0 drives Claude Code only. Other agents (Antigravity CLI that replaces Gemini CLI, Codex, OpenCode) must be added before a general-public release, so the boundary is agent-neutral now. Cheap now, expensive to retrofit.

- **`AgentAdapter` trait (Rust).** One implementation per agent; Claude is the first and the only one in v0. It offers: `kind()`, `display_name()`, `capabilities()`, `detect_install()` (found with path and version, missing, or signed out), `start(cwd, resume_session, mode, model, env)`, `send(message)`, `respond_permission(request_id, decision)`, `request(usage | context)`, `commands()`, and a stream of the typed events above. A method the agent cannot do returns `Unsupported`; the UI checks capabilities first.
- **`AgentCapabilities`:** `permission_prompts`, `subagents`, `thinking`, `usage_meters`, `context_report`, `commands`, `resume`, `model_switch`, `mode_switch`, `attachments` (images, files), `hooks_replay`, `partial_streaming`. Each UI feature shows only when its capability is true.
- **Events stay Halter's own.** Agent-specific fields go in an opaque `extra` the UI never reads. Event and field names above are agent-neutral (for example `commands`, not `slash_commands`).
- **Agent-neutral outside the adapter (RULE-12).** UI text uses `display_name`. Every entry, session and storage record carries `agent_kind`. The environment contract adds `HALTER_AGENT`. Telemetry may carry `agent_kind` from a fixed list. Install and sign-in messages come from the adapter.
- **Test double.** A `FakeAgent` adapter, with a different event shape, drives the UI in tests. It proves that nothing outside the adapter assumes Claude.
- **Adding an agent later:** implement the trait; capture real sessions as fixtures; set its capabilities; write its install detection; map its own hooks and environment to the Vigie contract; add a docs entry. No UI, storage or event-name changes should be needed.
- **Unknown today:** the Antigravity CLI's non-interactive protocol, resume and permission handling are not documented in the announcement post, so its adapter cannot be designed yet.
