# Spike 1.13: show past messages after a restart

Date: 2026-12-15. CLI: 2.1.346. Method: ran the real `claude` with the same arguments as Halter (`stream-json`, no `-p`), in a throwaway folder. Capture: `transcript-sample.jsonl` (user and assistant lines only, from a real run).

## Answer

1. **`--resume <session-id>` does not replay earlier messages on the stream.** A resumed process prints only hook lines until it gets a message. After a new message it sends `init`, then only the new turn. The session id stays the same (`04e01bef…` before and after).
2. **The conversation itself is restored.** After a restart with `--resume`, "What word did I ask you to remember?" was answered correctly ("kiwi").
3. **The earlier messages are in a transcript file** that Halter can read:
   `~/.claude/projects/<folder>/<session-id>.jsonl`, one JSON object per line. A resumed session appends to the same file.
   - `<folder>` is the session's working directory with every character that is not a letter or digit replaced by `-`. Checked: `/private/tmp/hspike/proj` gives `-private-tmp-hspike-proj`; `/private/tmp/hspike/my_proj.v2` gives `-private-tmp-hspike-my-proj-v2`. Use the real path (macOS `/tmp` is `/private/tmp`).
   - The file is the CLI's own and may change between versions. The reader must be defensive (RULE-12 and the adapter rules): unknown line types are skipped, a missing file shows an empty history, never an error.

## What the transcript holds

Many line types. Only two matter for history:

| `type` | Carries | Maps to |
|---|---|---|
| `user` with a text block | `message.content[].text`, `timestamp` | `UserEcho` |
| `user` with a `tool_result` block | `tool_use_id`, `content`, `toolUseResult` | `ToolResult` |
| `assistant` | `message.content[]`: `text`, `thinking`, `tool_use` blocks, `timestamp` | `AssistantText`, `AssistantThinking`, `ToolCall` |

Also present on those lines: `uuid`, `parentUuid` (a chain), `isSidechain` (true for subagent traffic), `cwd`, `gitBranch`, `sessionId`.
Everything else is skipped for history: `attachment`, `api-request*`, `queue-operation`, `last-prompt`, `cost-state`, `tools-used`, `data-flow-records`, `session-owner`, `system` (hook summaries), `mode`, `derived-from`, `atis-latch`.

Notes:
- The `user` lines that carry a system reminder are rare in the sample and appear as `api-request-blob`, not as `user`, so they do not leak into history.
- A real session file was 356 KB after two short turns, mostly from `api-request*` lines. Read it as a stream, and only parse lines whose `type` is `user` or `assistant`.
- Timestamps are on every kept line, so history rows get their real time (not "received at").

## Decision for story 1.10 (proposal)

- Resume with `--resume <session-id>` (the id comes from `SessionStarted`, stored per agent entry).
- Show earlier messages by reading the transcript file in the adapter, producing the same typed events as a live session. Nothing outside the adapter reads the file.
- If the file is missing or unreadable, resume still works. The chat starts empty with a note: "Earlier messages are not available."
- Not tested here: very large sessions, `/compact` boundaries in the transcript, and subagent (`isSidechain`) lines. Story 1.10 should replay a real compacted session as a fixture before it is done.
