import { describe, expect, it } from "vitest";
import type { AgentEvent } from "./agent";
import { applyEvent, emptyChat, userSent, type Chat } from "./chat";

const texts = (c: Chat) => c.lines.map((l) => (l.role === "tool" ? `[${l.name}]` : l.text));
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
    const c = run([{ kind: "unknown", type: "x", subtype: null }, { kind: "thinking_progress", estimated_tokens: 5 }]);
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
    expect(texts(c)[texts(c).length - 1]).toBe("The agent stopped (code 1).");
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
