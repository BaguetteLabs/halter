import { describe, expect, it } from "vitest";
import type { AgentEvent } from "./agent";
import { applyEvent, emptyChat, userSent } from "./chat";

const run = (events: AgentEvent[]) => events.reduce(applyEvent, userSent(emptyChat(), "hi"));

describe("chat", () => {
  it("streams deltas into one agent line, then the whole block replaces them", () => {
    let c = run([
      { kind: "text_delta", text: "Hel", parent_tool_use_id: null },
      { kind: "text_delta", text: "lo", parent_tool_use_id: null },
    ]);
    expect(c.lines.map((l) => l.text)).toEqual(["hi", "Hello"]);
    c = applyEvent(c, { kind: "assistant_text", text: "Hello!", parent_tool_use_id: null });
    expect(c.lines.map((l) => l.text)).toEqual(["hi", "Hello!"]);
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
    expect(c.lines.map((l) => l.text)).toEqual(["hi", "echo hi"]);
    expect(JSON.stringify(c).toLowerCase()).not.toContain("claude");
  });

  it("says when the agent stops", () => {
    const c = run([{ kind: "agent_exited", code: 1 }]);
    expect(c.running).toBe(false);
    expect(c.lines[c.lines.length - 1]?.text).toBe("The agent stopped (code 1).");
  });
});
