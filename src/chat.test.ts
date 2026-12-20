/// <reference types="node" />
import { describe, expect, it } from "vitest";
import type { AgentEvent } from "./agent";
import { applyEvent, elapsed, emptyChat, subagentElapsed, userSent, type Chat, type SubagentLine } from "./chat";

const texts = (c: Chat) => c.lines.map((l) => (l.role === "tool" ? `[${l.name}]` : l.role === "thinking" ? "[thinking]" : l.role === "divider" ? l.label : l.role === "subagent" ? `[subagent ${l.taskId}]` : l.text));
const run = (events: AgentEvent[]) => events.reduce(applyEvent, userSent(emptyChat(), "hi"));

describe("chat", () => {
  it("streams deltas into one agent line, then the whole block replaces them", () => {
    let c = run([
      { kind: "text_delta", text: "Hel", parent_tool_use_id: null },
      { kind: "text_delta", text: "lo", parent_tool_use_id: null },
    ]);
    expect(texts(c)).toEqual(["hi", "Hello"]);
    c = applyEvent(c, { kind: "assistant_text", text: "Hello!", parent_tool_use_id: null });
    expect(texts(c)).toEqual(["hi", "Hello!"]);
    expect(c.busy).toBe(true);
    expect(applyEvent(c, { kind: "turn_result", is_error: false, stop_reason: null, cost_usd: null }).busy).toBe(false);
  });

  it("ignores events it does not show yet", () => {
    const c = run([{ kind: "unknown", type: "x", subtype: null }, { kind: "commands_changed", commands: [] }]);
    expect(c.lines).toHaveLength(1);
  });

  // The fake agent in src-tauri/src/agent/fake.rs emits only these two events, with its own text.
  it("drives the chat from a different agent with no Claude-specific text", () => {
    const c = run([
      { kind: "assistant_text", text: "echo hi", parent_tool_use_id: null },
      { kind: "turn_result", is_error: false, stop_reason: null, cost_usd: null },
    ]);
    expect(texts(c)).toEqual(["hi", "echo hi"]);
    expect(JSON.stringify(c).toLowerCase()).not.toContain("claude");
  });

  it("says when the agent stops", () => {
    const c = run([{ kind: "agent_exited", code: 1 }]);
    expect(c.running).toBe(false);
    expect(c.exited).toBe(true);
    expect(texts(c)).toEqual(["hi", "Session ended", "The agent stopped (code 1)."]);
    expect(texts(run([{ kind: "agent_exited", code: null }]))).toEqual(["hi", "Session ended"]);
  });
});

import { toolView, tail } from "./tools";

describe("tool rows (story 1.7)", () => {
  const call = (name: string, input: unknown, id = "t1"): AgentEvent => ({ kind: "tool_call", tool_use_id: id, name, input, parent_tool_use_id: null });
  const result = (content: unknown, id = "t1", is_error = false): AgentEvent => ({ kind: "tool_result", tool_use_id: id, content, is_error, parent_tool_use_id: null });

  it("shows a read on one line", () => {
    expect(toolView("Read", { file_path: "/a/b.ts" })).toEqual({ kind: "line", label: "Read", detail: "/a/b.ts" });
  });

  it("shows an edit as a diff", () => {
    const v = toolView("Edit", { file_path: "/a.ts", old_string: "a\nb", new_string: "c" });
    expect(v).toEqual({ kind: "diff", path: "/a.ts", rows: [{ sign: "-", text: "a" }, { sign: "-", text: "b" }, { sign: "+", text: "c" }] });
  });

  it("does not show an empty row for a final newline", () => {
    expect(toolView("Write", { file_path: "/a", content: "hi\n" })).toEqual({ kind: "diff", path: "/a", rows: [{ sign: "+", text: "hi" }] });
  });

  it("shows a command and the last lines of its output", () => {
    const out = Array.from({ length: 12 }, (_, n) => `line ${n + 1}`).join("\n");
    let c = applyEvent(emptyChat(), call("Bash", { command: "ls" }));
    c = applyEvent(c, result([{ type: "text", text: out }]));
    const line = c.lines[0];
    expect(line.role === "tool" && line.result?.text).toBe(out);
    expect(toolView("Bash", { command: "ls" })).toEqual({ kind: "command", command: "ls" });
    expect(tail(out)).toEqual({ text: Array.from({ length: 8 }, (_, n) => `line ${n + 5}`).join("\n"), cut: 4 });
  });

  it("pairs a result with its call and ignores subagent calls", () => {
    let c = applyEvent(emptyChat(), call("Read", {}, "a"));
    c = applyEvent(c, call("Read", {}, "b"));
    c = applyEvent(c, result("boom", "b", true));
    c = applyEvent(c, { ...call("Read", {}, "c"), parent_tool_use_id: "x" } as AgentEvent);
    expect(c.lines).toHaveLength(2);
    expect(c.lines[0].role === "tool" && c.lines[0].result).toBeNull();
    expect(c.lines[1].role === "tool" && c.lines[1].result).toEqual({ text: "boom", isError: true });
  });
});

describe("thinking and dividers (story 1.8)", () => {
  it("times a thinking row and closes it when text arrives", () => {
    let c = applyEvent(emptyChat(), { kind: "thinking_progress", estimated_tokens: 40 }, 1000);
    c = applyEvent(c, { kind: "thinking_progress", estimated_tokens: 90 }, 2000);
    c = applyEvent(c, { kind: "text_delta", text: "ok", parent_tool_use_id: null }, 6000);
    expect(c.lines.map((l) => l.role)).toEqual(["thinking", "agent"]);
    const t = c.lines[0];
    expect(t.role === "thinking" && [t.tokens, t.at, t.doneAt]).toEqual([90, 1000, 6000]);
    expect(t.role === "thinking" && elapsed(t, 9999)).toBe("5s");
  });

  it("keeps thinking text when the agent shares it", () => {
    const c = applyEvent(emptyChat(), { kind: "assistant_thinking", text: "hmm", parent_tool_use_id: null }, 5);
    expect(c.lines[0].role === "thinking" && c.lines[0].text).toBe("hmm");
  });

  it("shows compaction and clear as dividers", () => {
    let c = applyEvent(emptyChat(), { kind: "compact_boundary", trigger: "manual", pre_tokens: 9, post_tokens: 3 }, 1);
    c = applyEvent(c, { kind: "conversation_reset" }, 2);
    expect(c.lines.map((l) => l.role === "divider" && l.label)).toEqual(["Conversation compacted", "Conversation cleared"]);
  });

  it("stamps every line with the receive time", () => {
    const c = applyEvent(userSent(emptyChat(), "hi", 111), { kind: "assistant_text", text: "yo", parent_tool_use_id: null }, 222);
    expect(c.lines.map((l) => l.at)).toEqual([111, 222]);
  });
});

import { balance } from "./markdown";

describe("markdown display (story 1.14)", () => {
  it("closes an open code fence or math block for display only", () => {
    expect(balance("a\n```js\nlet x")).toBe("a\n```js\nlet x\n```");
    expect(balance("see $$x^2")).toBe("see $$x^2\n$$");
    const closed = "done $$x$$\n```\ncode\n```";
    expect(balance(closed)).toBe(closed);
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { Markdown } from "./markdown";

it("typesets the geodesic equation and bold text", () => {
  const html = renderToStaticMarkup(createElement(Markdown, { text: "the **geodesic** one:\n\n$$\\frac{d^2x^\\mu}{d\\tau^2} = 0$$\n\n```js\nlet a = 1\n```" }));
  expect(html).toContain("<strong>geodesic</strong>");
  expect(html).toContain("katex");
  expect(html).not.toContain("$$");
  expect(html).toContain("hljs-keyword");
});

import { permissionAnswered, waitingForApproval } from "./chat";

describe("approvals (story 1.9)", () => {
  const ask = (tool_use_id: string | null): AgentEvent => ({
    kind: "permission_request", request_id: "r1", tool_name: "Write", input: { file_path: "/a", content: "hi" },
    description: null, suggestions: [{ label: "Allow edits for this session", raw: { type: "x" } }], tool_use_id,
  });

  it("attaches the request to its tool row and clears it once answered", () => {
    let c = applyEvent(emptyChat(), { kind: "tool_call", tool_use_id: "t1", name: "Write", input: {}, parent_tool_use_id: null });
    c = applyEvent(c, ask("t1"));
    expect(c.lines).toHaveLength(1);
    expect(waitingForApproval(c)).toBe(true);
    c = permissionAnswered(c, "r1", true);
    expect(waitingForApproval(c)).toBe(false);
    const l = c.lines[0];
    expect(l.role === "tool" && l.permission?.state).toBe("allowed");
  });

  it("shows the call when the request arrives first, and ignores the call event after", () => {
    let c = applyEvent(emptyChat(), ask("t9"));
    c = applyEvent(c, { kind: "tool_call", tool_use_id: "t9", name: "Write", input: {}, parent_tool_use_id: null });
    expect(c.lines).toHaveLength(1);
    expect(waitingForApproval(c)).toBe(true);
  });

  it("shows no buttons when the agent never asks (auto mode)", () => {
    const c = applyEvent(emptyChat(), { kind: "tool_call", tool_use_id: "t1", name: "Write", input: {}, parent_tool_use_id: null });
    expect(waitingForApproval(c)).toBe(false);
  });
});

import { cleanProse, dedent } from "./copy";

describe("clean copy (story 1.11)", () => {
  it("removes shared indentation from code but keeps its structure", () => {
    expect(dedent("    if (a) {\n      b();\n    }\n")).toBe("if (a) {\n  b();\n}");
  });

  it("removes all leading spaces from a nested list", () => {
    expect(cleanProse("  - one\n    - two\n      - three  \n")).toBe("- one\n- two\n- three");
  });

  it("keeps paragraph breaks", () => {
    expect(cleanProse("a\n\n\n\n  b")).toBe("a\n\nb");
  });
});

import { keyAction, rowsFor } from "./composer";

describe("composer keys (story 2.1)", () => {
  const key = (o: Partial<{ key: string; shiftKey: boolean; isComposing: boolean; metaKey: boolean }>) => ({ key: "Enter", shiftKey: false, isComposing: false, ...o });

  it("Return sends and Shift+Return adds a newline", () => {
    expect(keyAction(key({}), "return")).toBe("send");
    expect(keyAction(key({ shiftKey: true }), "return")).toBe("newline");
  });

  it("with cmd_return, ⌘Return sends and Return adds a newline", () => {
    expect(keyAction(key({}), "cmd_return")).toBe("newline");
    expect(keyAction(key({ shiftKey: true }), "cmd_return")).toBe("newline");
    expect(keyAction(key({ metaKey: true }), "cmd_return")).toBe("send");
  });

  it("never sends while an input method is composing, and ignores other keys", () => {
    expect(keyAction(key({ isComposing: true }), "return")).toBe("none");
    expect(keyAction(key({ key: "a" }), "return")).toBe("none");
  });

  it("grows with the text up to a limit", () => {
    expect([rowsFor(""), rowsFor("a\nb\nc\nd"), rowsFor("x\n".repeat(30))]).toEqual([2, 4, 10]);
  });
});

import { insertCommand, matches, slashQuery } from "./slash";

describe("slash autocomplete (story 2.4)", () => {
  const commands = [
    { name: "context", description: "Show context", terminal_only: false },
    { name: "compact", description: null, terminal_only: false },
    { name: "doctor", description: null, terminal_only: true },
    { name: "ad-context", description: null, terminal_only: false },
  ];

  it("opens on / at the start of a line and not mid-sentence", () => {
    expect(slashQuery("/con", 4)).toEqual({ query: "con", start: 0 });
    expect(slashQuery("hello\n/co", 9)).toEqual({ query: "co", start: 6 });
    expect(slashQuery("read a/b", 8)).toBeNull();
    expect(slashQuery("/context now", 12)).toBeNull();
  });

  it("lists commands that start with the query first, and leaves out terminal-only ones", () => {
    expect(matches(commands, "").map((c) => c.name)).not.toContain("doctor");
    expect(matches(commands, "con").map((c) => c.name)).toEqual(["context", "ad-context"]);
    expect(matches(commands, "doc")).toEqual([]);
  });

  it("inserts the chosen command", () => {
    expect(insertCommand("/con", 4, 0, "context")).toEqual({ text: "/context ", cursor: 9 });
  });

  it("keeps the command list from the session start event", () => {
    const c = applyEvent(emptyChat(), { kind: "session_started", session_id: "s", model: null, permission_mode: null, cwd: null, version: null, commands });
    expect(c.commands).toHaveLength(4);
  });
});

describe("commands before the first message", () => {
  it("keeps the early command list when the start event carries none", () => {
    const list = [{ name: "context", description: null, terminal_only: false }];
    let c = applyEvent(emptyChat(), { kind: "commands_changed", commands: list });
    c = applyEvent(c, { kind: "session_started", session_id: "s", model: null, permission_mode: null, cwd: null, version: null, commands: [] });
    expect(c.commands).toEqual(list);
  });
});

describe("subagent rows (story 6.1)", () => {
  const started = (task_id: string, over: Partial<{ parent_task_id: string; spawn_depth: number }> = {}): AgentEvent => ({
    kind: "subagent_started", task_id, tool_use_id: `tu-${task_id}`, description: `job ${task_id}`, subagent_type: "Explore",
    parent_task_id: over.parent_task_id ?? null, spawn_depth: over.spawn_depth ?? 1,
  });

  it("shows one row per subagent with a running dot, then the answer", () => {
    let c = applyEvent(emptyChat(), started("a"), 1000);
    c = applyEvent(c, { kind: "subagent_progress", task_id: "a", description: "Running ls", status: null }, 2000);
    const row = () => c.lines[0] as SubagentLine;
    expect([c.lines.length, row().status, row().last]).toEqual([1, "running", "Running ls"]);
    c = applyEvent(c, { kind: "subagent_finished", task_id: "a", status: "completed", summary: null, answer: "f1.txt", total_tokens: 99, duration_ms: 5 }, 7000);
    expect([row().status, row().answer, row().tokens, subagentElapsed(row(), 9999)]).toEqual(["completed", "f1.txt", 99, "6s"]);
  });

  it("keeps parallel subagents apart and indents a nested one", () => {
    let c = [started("a"), started("b"), started("n", { parent_task_id: "a", spawn_depth: 2 })].reduce((x, e) => applyEvent(x, e, 1), emptyChat());
    c = applyEvent(c, { kind: "subagent_finished", task_id: "b", status: "completed", summary: null, answer: "B", total_tokens: null, duration_ms: null }, 2);
    const rows = c.lines as SubagentLine[];
    expect(rows.map((r) => [r.taskId, r.status, r.depth])).toEqual([["a", "running", 1], ["b", "completed", 1], ["n", "running", 2]]);
    c = applyEvent(c, started("a"), 3); // a repeated start does not add a row
    expect(c.lines).toHaveLength(3);
  });
});

import { contextPercent, mergeWindows, resetText, severity } from "./meters";

describe("meters (stories 7.2 and 7.3)", () => {
  it("computes the context ring from the report", () => {
    const c = applyEvent(emptyChat(), { kind: "context_report", used_tokens: 17608, max_tokens: 1000000 });
    expect(c.context).toEqual({ used: 17608, max: 1000000 });
    expect(contextPercent(17608, 1000000)).toBeCloseTo(1.76, 1);
    expect(contextPercent(1, 0)).toBeNull();
  });

  it("colors by severity", () => {
    expect([severity(10), severity(70), severity(89), severity(90)]).toEqual(["ok", "warn", "warn", "critical"]);
  });

  it("merges reports by window name and keeps 5h and Week first", () => {
    const first = [{ name: "Fable", utilization: 6, resets_at: null }, { name: "Week", utilization: 86, resets_at: "x" }];
    const next = [{ name: "5h", utilization: 3, resets_at: null }, { name: "Week", utilization: 87, resets_at: null }];
    const m = mergeWindows(first, next);
    expect(m.map((w) => [w.name, w.utilization])).toEqual([["5h", 3], ["Week", 87], ["Fable", 6]]);
    expect(m[1].resets_at).toBe("x"); // an update without a reset time keeps the known one
  });

  it("says when a window resets, from an ISO date or epoch seconds", () => {
    const now = Date.parse("2026-12-15T10:00:00Z");
    expect(resetText("2026-12-15T10:30:00Z", now)).toBe("resets in 30 min");
    expect(resetText(String((now + 3 * 3600_000) / 1000), now)).toBe("resets in 3 h");
    expect(resetText(null, now)).toBeNull();
  });
});

import { applyHistory } from "./chat";

describe("resume and history (story 1.10)", () => {
  const item = (at_ms: number | null, event: AgentEvent) => ({ at_ms, event });

  it("rebuilds earlier messages with their own times and marks where they end", () => {
    const c = applyHistory(emptyChat(), [
      item(1000, { kind: "user_echo", text: "remember kiwi", parent_tool_use_id: null }),
      item(2000, { kind: "tool_call", tool_use_id: "t", name: "Read", input: {}, parent_tool_use_id: null }),
      item(3000, { kind: "tool_result", tool_use_id: "t", content: "x", is_error: false, parent_tool_use_id: null }),
      item(4000, { kind: "assistant_text", text: "ok", parent_tool_use_id: null }),
      item(5000, { kind: "assistant_text", text: "also", parent_tool_use_id: null }),
    ], 9000);
    expect(c.lines.map((l) => l.role)).toEqual(["user", "tool", "agent", "agent", "divider"]);
    expect(c.lines.slice(0, 4).map((l) => l.at)).toEqual([1000, 2000, 4000, 5000]);
    expect(c.busy).toBe(false);
  });

  it("adds nothing when there is no history", () => {
    expect(applyHistory(emptyChat(), []).lines).toEqual([]);
  });

  it("shows a signed-out message from the agent", () => {
    const c = applyEvent(emptyChat(), { kind: "signed_out", message: "Claude Code is signed out." });
    expect(texts(c)).toEqual(["Claude Code is signed out."]);
  });
});

import { entryState, strongest } from "./chat";

describe("status dots (story 3.3)", () => {
  const ask: AgentEvent = { kind: "permission_request", request_id: "r", tool_name: "Write", input: {}, description: null, suggestions: [], tool_use_id: "t" };

  it("is idle, running or waiting, and off when no session runs", () => {
    expect(entryState(undefined, false)).toBe("off");
    expect(entryState(emptyChat(), true)).toBe("idle");
    expect(entryState(userSent(emptyChat(), "go"), true)).toBe("running");
    expect(entryState(applyEvent(userSent(emptyChat(), "go"), ask), true)).toBe("waiting");
    expect(entryState(applyEvent(emptyChat(), { kind: "agent_exited", code: 0 }), true)).toBe("off");
  });

  it("shows a waiting entry on its project row even when other entries are idle", () => {
    expect(strongest(["idle", "waiting", "running"])).toBe("waiting");
    expect(strongest(["off", "idle"])).toBe("idle");
    expect(strongest([])).toBe("off");
  });
});

import { currentModel, offeredModes } from "./chat";

describe("mode and model switches (story 2.6)", () => {
  const models = [
    { value: "default", display_name: "Default", description: null, supports_auto: true, resolved: "claude-opus-5-5" },
    { value: "haiku", display_name: "Haiku", description: null, supports_auto: false, resolved: "claude-haiku-5-5" },
  ];
  const modes = [{ value: "default", label: "Ask", is_auto: false }, { value: "auto", label: "Auto", is_auto: true }];
  const base = () => applyEvent(emptyChat(), { kind: "session_options", models, modes, current_mode: "auto" });

  it("starts from the agent's own mode and model", () => {
    let c = base();
    c = applyEvent(c, { kind: "session_started", session_id: "s", model: "claude-opus-5-5", permission_mode: "auto", cwd: null, version: null, commands: [] });
    expect([c.mode, currentModel(c)?.value]).toEqual(["auto", "default"]);
  });

  it("follows what the agent answered, and shows a refusal as a note", () => {
    let c = applyEvent(base(), { kind: "mode_changed", mode: "default" });
    c = applyEvent(c, { kind: "model_changed", model: "claude-haiku-5-5" });
    expect([c.mode, currentModel(c)?.value]).toEqual(["default", "haiku"]);
    c = applyEvent(c, { kind: "option_rejected", message: "Model 'x' not found" });
    expect(texts(c)).toEqual(["Model 'x' not found"]);
  });

  it("hides the automatic mode when the model cannot run in it", () => {
    let c = applyEvent(base(), { kind: "model_changed", model: "claude-haiku-5-5" });
    c = applyEvent(c, { kind: "mode_changed", mode: "default" });
    expect(offeredModes(c).map((m) => m.value)).toEqual(["default"]);
    expect(offeredModes(base()).map((m) => m.value)).toEqual(["default", "auto"]);
  });
});

describe("subagent threads and idle state (stories 6.3 and 6.5)", () => {
  const start: AgentEvent = { kind: "subagent_started", task_id: "a", tool_use_id: "tu-a", description: "job", subagent_type: "Explore", parent_task_id: null, spawn_depth: 1 };
  const call = (name: string, parent: string | null): AgentEvent => ({ kind: "tool_call", tool_use_id: `c-${name}`, name, input: { command: "ls" }, parent_tool_use_id: parent });

  it("routes a subagent's messages to its own thread, not the main chat", () => {
    let c = applyEvent(emptyChat(), start);
    c = applyEvent(c, call("Bash", "tu-a"));
    c = applyEvent(c, { kind: "assistant_text", text: "inside", parent_tool_use_id: "tu-a" });
    c = applyEvent(c, { kind: "assistant_text", text: "outside", parent_tool_use_id: null });
    expect(texts(c)).toEqual(["[subagent a]", "outside"]);
    expect(texts(c.subs["tu-a"])).toEqual(["[Bash]", "inside"]);
  });

  it("keeps two parallel subagents apart and hides the handback call", () => {
    let c = applyEvent(emptyChat(), call("Read", "tu-a"));
    c = applyEvent(c, call("Grep", "tu-b"));
    c = applyEvent(c, call("SubagentHandback", "tu-a"));
    expect(Object.keys(c.subs).sort()).toEqual(["tu-a", "tu-b"]);
    expect(texts(c.subs["tu-a"])).toEqual(["[Read]"]);
  });

  it("stays running after the turn result until the subagent reports back", () => {
    let c = userSent(emptyChat(), "go");
    c = applyEvent(c, start);
    c = applyEvent(c, { kind: "turn_result", is_error: false, stop_reason: null, cost_usd: null });
    expect(entryState(c, true)).toBe("running");
    c = applyEvent(c, { kind: "subagent_finished", task_id: "a", status: "completed", summary: null, answer: "x", total_tokens: null, duration_ms: null });
    expect(entryState(c, true)).toBe("idle");
  });
});

import { paneAfterClick, paneAfterStart } from "./panes";

describe("pane setting (story 6.4)", () => {
  it("hidden never opens a pane", () => {
    expect([paneAfterClick("hidden", [], "a"), paneAfterStart("hidden", [], "a")]).toEqual([[], []]);
  });

  it("click opens a pane, stacks more, and closes one on a second click; a start opens nothing", () => {
    expect(paneAfterClick("click", [], "a")).toEqual(["a"]);
    expect(paneAfterClick("click", ["a"], "b")).toEqual(["a", "b"]);
    expect(paneAfterClick("click", ["a", "b"], "a")).toEqual(["b"]);
    expect(paneAfterStart("click", [], "a")).toEqual([]);
  });

  it("auto opens one pane for each subagent, once, up to four", () => {
    expect(paneAfterStart("auto", [], "a")).toEqual(["a"]);
    expect(paneAfterStart("auto", ["a"], "b")).toEqual(["a", "b"]);
    expect(paneAfterStart("auto", ["a"], "a")).toEqual(["a"]);
    expect(paneAfterStart("auto", ["a", "b", "c", "d"], "e")).toEqual(["b", "c", "d", "e"]);
  });
});

import { changedFiles } from "./changed";
import { todosFrom } from "./todos";

describe("changed files and todos (stories 7.4 and 20.4)", () => {
  const call = (id: string, name: string, input: unknown): AgentEvent => ({ kind: "tool_call", tool_use_id: id, name, input, parent_tool_use_id: null });
  const ok = (id: string): AgentEvent => ({ kind: "tool_result", tool_use_id: id, content: "ok", is_error: false, parent_tool_use_id: null });

  it("lists the files the agent edited or wrote, with the agent's name, and skips reads and failures", () => {
    let c = emptyChat();
    for (const e of [call("1", "Edit", { file_path: "/p/a.ts" }), ok("1"), call("2", "Write", { file_path: "/p/b.ts" }), ok("2"), call("3", "Read", { file_path: "/p/c.ts" }), call("4", "Edit", { file_path: "/p/d.ts" }), { kind: "tool_result", tool_use_id: "4", content: "no", is_error: true, parent_tool_use_id: null } as AgentEvent]) c = applyEvent(c, e, 10);
    const files = changedFiles([c], "Claude Code");
    expect(files.map((f) => f.path).sort()).toEqual(["/p/a.ts", "/p/b.ts"]);
    expect(files.every((f) => f.agent === "Claude Code")).toBe(true);
  });

  it("counts a file once and ignores a denied edit", () => {
    let c = applyEvent(emptyChat(), call("1", "Edit", { file_path: "/p/a.ts" }), 1);
    c = applyEvent(c, call("2", "Edit", { file_path: "/p/a.ts" }), 2);
    c = applyEvent(c, { kind: "permission_request", request_id: "r", tool_name: "Edit", input: {}, description: null, suggestions: [], tool_use_id: "2" }, 3);
    c = permissionAnswered(c, "r", false);
    const f = changedFiles([c], "A");
    expect(f).toHaveLength(1);
    expect(f[0].at).toBe(1);
  });

  it("shows the latest to-do list and keeps it when other calls follow", () => {
    let c = applyEvent(emptyChat(), call("1", "TodoWrite", { todos: [{ content: "one", status: "in_progress", activeForm: "Doing one" }, { content: "two", status: "pending" }] }));
    expect(c.todos).toEqual([{ content: "one", status: "in_progress" }, { content: "two", status: "pending" }]);
    c = applyEvent(c, call("2", "Read", {}));
    c = applyEvent(c, call("3", "TodoWrite", { todos: [{ content: "one", status: "completed" }, { content: "two", status: "in_progress" }] }));
    expect(c.todos?.map((t) => t.status)).toEqual(["completed", "in_progress"]);
    expect(todosFrom({ nope: 1 })).toBeNull();
  });
});

import { resolveTheme } from "./theme";

describe("theme (story 8.1)", () => {
  it("auto follows the system appearance", () => {
    expect([resolveTheme("auto", true), resolveTheme("auto", false)]).toEqual(["halter-dark", "halter-light"]);
  });

  it("a named theme wins, and an unknown name falls back to the system choice", () => {
    expect(resolveTheme("halter-light", true)).toBe("halter-light");
    expect(resolveTheme("dracula", false)).toBe("dracula");
    expect(resolveTheme("not-a-theme", true)).toBe("halter-dark");
  });

  it("has 11 themes and each defines every color variable", async () => {
    const { THEMES } = await import("./theme");
    const { readFileSync } = await import("node:fs");
    const css = readFileSync("src/styles.css", "utf8");
    expect(css.length).toBeGreaterThan(1000);
    const vars = ["bg", "sidebar", "panel", "fg", "muted", "line", "accent", "accent-fg", "success", "danger", "warning", "syn-keyword", "syn-string", "syn-function", "syn-number"];
    expect(THEMES).toHaveLength(11);
    for (const id of THEMES) {
      const block = new RegExp(`:root\\[data-theme="${id}"\\] \\{([^}]*)\\}`).exec(css);
      expect(block, id).not.toBeNull();
      for (const v of vars) expect(block![1], `${id} ${v}`).toContain(`--${v}:`);
    }
  });
});

import { FIELDS, optionsFor } from "./settingsSchema";

describe("settings screen (story 8.3)", () => {
  it("offers every setting with its allowed values, theme first with the system choice", () => {
    expect(FIELDS.map((f) => f.key)).toEqual(["theme", "density", "chat_width", "subagent_panes", "thinking", "send_key"]);
    expect(FIELDS[0].options).toHaveLength(12);
    expect(FIELDS[0].options[0].value).toBe("auto");
  });

  it("shows a value the file holds that the screen does not list", () => {
    const f = FIELDS.find((x) => x.key === "density")!;
    expect(optionsFor(f, "compact")).toEqual(f.options);
    expect(optionsFor(f, "tiny")[0]).toEqual({ value: "tiny", label: "tiny" });
  });
});

import { colorFromName, dominantColor, initial } from "./color";

describe("project color (story 3.4)", () => {
  const px = (...p: [number, number, number, number][]) => p.flat();

  it("takes the color of a logo, ignoring white, grey and see-through pixels", () => {
    const rgba = px([255, 255, 255, 255], [128, 128, 128, 255], [20, 200, 20, 0], [220, 40, 40, 255], [200, 30, 30, 255]);
    expect(dominantColor(rgba)).toBe("#d22323");
  });

  it("gives nothing for a grey or empty logo", () => {
    expect(dominantColor(px([10, 10, 10, 255], [250, 250, 250, 255]))).toBeNull();
    expect(dominantColor([])).toBeNull();
  });

  it("derives a stable color and an initial from the name, so a project without an icon still has an identity", () => {
    expect(colorFromName("halter")).toBe(colorFromName("halter"));
    expect(colorFromName("halter")).not.toBe(colorFromName("vigie"));
    expect(colorFromName("x")).toMatch(/^#[0-9a-f]{6}$/);
    expect(initial("  vigie")).toBe("V");
  });
});

import { atQuery, insertMention, mentionsIn, removeMention } from "./mentions";

describe("@ file mentions (story 2.2)", () => {
  it("opens on @ after a space or at the start, not inside an email address", () => {
    expect(atQuery("look at @src/ch", 15)).toEqual({ query: "src/ch", start: 8 });
    expect(atQuery("@a", 2)).toEqual({ query: "a", start: 0 });
    expect(atQuery("mail me@host", 12)).toBeNull();
    expect(atQuery("done @a.ts and", 14)).toBeNull();
  });

  it("inserts the chosen path and lists the chips found in the draft", () => {
    const r = insertMention("fix @ch", 7, 4, "src/chat.ts");
    expect(r).toEqual({ text: "fix @src/chat.ts ", cursor: 17 });
    expect(mentionsIn("fix @src/chat.ts and @README.md now @x")).toEqual(["src/chat.ts", "README.md"]);
  });

  it("removes one chip without touching the rest", () => {
    expect(removeMention("fix @src/chat.ts and @README.md now", "src/chat.ts")).toBe("fix and @README.md now");
    expect(removeMention("@a.ts only", "a.ts")).toBe("only");
  });
});

import { fromBase64 } from "./base64";

describe("terminal output decoding (story 4.1)", () => {
  it("turns base64 into the original bytes, including non-text bytes", () => {
    expect(Array.from(fromBase64("aGVsbG8="))).toEqual([104, 101, 108, 108, 111]);
    expect(Array.from(fromBase64("G1sxbQ=="))).toEqual([27, 91, 49, 109]); // ESC [ 1 m
    expect(fromBase64("")).toHaveLength(0);
  });
});

import { formatSize, isMarkdown, langOf } from "./lang";

describe("files viewer helpers (story 5.1)", () => {
  it("picks a language from the file name only", () => {
    expect([langOf("src/App.tsx"), langOf("a/b/main.rs"), langOf("package.json"), langOf("x.py"), langOf("Makefile"), langOf("notes.MD")])
      .toEqual(["tsx", "rust", "json", "python", "text", "markdown"]);
    expect([langOf("a.xml"), langOf("icon.svg")]).toEqual(["xml", "xml"]);
    expect(isMarkdown("README.md")).toBe(true);
  });

  it("writes sizes people can read", () => {
    expect([formatSize(12), formatSize(2048), formatSize(5 * 1024 * 1024)]).toEqual(["12 B", "2.0 KB", "5.0 MB"]);
  });
});
