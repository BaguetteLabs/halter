# Spike 6.2: parallel and nested subagents

Date: 2026-12-15. CLI: 2.1.346. Prompt: start two subagents in parallel, then a third that starts its own subagent. Capture: `capture.jsonl` (task events in full; subagent messages reduced to their block types and ids, to keep the file small and free of file contents).

## Parallel subagents (two `Agent` calls in one message)

- The main thread's assistant message holds two `tool_use` blocks named `Agent`, each with its own `id`.
- Each start gives one `system/task_started` with a distinct `task_id` and `tool_use_id` (equal to that `Agent` block's `id`), plus `description`, `subagent_type` (`Explore`), `is_backgrounded`, `spawn_depth: 1`, `task_type: "local_agent"`, `accepts_messages`.
- The two streams **interleave line by line**. They do not wait for each other.
- Every `assistant` and `user` line a subagent produces carries `parent_tool_use_id`. It equals the `tool_use_id` of its `task_started`. **Pair by `parent_tool_use_id`, never by position.**
- `system/task_progress` repeats `task_id`, `tool_use_id`, and a `description` that is the last tool in plain words ("Running ls -A …") or the task title when it is thinking.
- The end is `system/task_updated` (a `patch` with `status: "completed"` and `end_time`), then `system/task_notification` with `status`, `summary`, `usage` (`total_tokens`, `tool_uses`, `duration_ms`), `output_file` and `handback_report.text` (the subagent's answer).
- Subagents answer through a tool named `SubagentHandback`. It appears as a normal `tool_use` in the subagent's own messages, so the chat view of a subagent will show it unless the adapter hides it.

## Nested subagent (a subagent starts a subagent)

- It works. The inner one's `task_started` has **`spawn_depth: 2` and `parent_task_id`** (the outer subagent's `task_id`). Top-level ones have depth 1 and no `parent_task_id`.
- Its own `tool_use_id` is the id of the `Agent` block that the outer subagent emitted (that block's line has `parent_tool_use_id` of the outer one).
- **The inner subagent's own messages are not streamed.** Only its `task_started`, `task_progress` (with the last tool, for example "Reading a/f1.txt"), `task_updated` and `task_notification` arrive. So a nested subagent can be shown as a row with progress and an answer, not as a full transcript.
- The outer subagent's notification arrives after the inner one's.

## What this means for the model (proposals for stories 6.1, 6.3 and 6.4)

1. The adapter's `SubagentStarted` needs two more fields: `parent_task_id` and `spawn_depth`. `SubagentFinished` needs `usage` and the answer text. These are optional, read defensively.
2. The chat shows one row per `task_id` in the main thread, ordered by start. Nested ones show under their `parent_task_id`, indented once.
3. A subagent pane shows the messages whose `parent_tool_use_id` equals its row's `tool_use_id`. For a nested one there are none, so its pane shows progress lines and the final answer only.
4. Hide `SubagentHandback` calls from the pane and show their text as the subagent's answer.
5. Not tested: a background subagent (`is_backgrounded: true`), sending a message to a running subagent (`accepts_messages`), three or more levels, and a subagent that needs a permission.
