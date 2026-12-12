import type { AgentEvent } from "./agent";
import { resultText } from "./tools";

// What the chat shows for now: user lines, agent text and notes. Tool rows, thinking and
// dividers come with stories 1.7 and 1.8. Nothing here names an agent (RULE-12).
export type TextLine = { id: number; role: "user" | "agent" | "note"; text: string };
export type ToolLine = { id: number; role: "tool"; toolUseId: string; name: string; input: unknown; result: { text: string; isError: boolean } | null };
export type Line = TextLine | ToolLine;
export interface Chat { lines: Line[]; busy: boolean; running: boolean; nextId: number }

export const emptyChat = (): Chat => ({ lines: [], busy: false, running: true, nextId: 1 });

function push(chat: Chat, role: TextLine["role"], text: string): Chat {
  return { ...chat, lines: [...chat.lines, { id: chat.nextId, role, text }], nextId: chat.nextId + 1 };
}

function setAgentText(chat: Chat, text: string, append: boolean): Chat {
  const last = chat.lines[chat.lines.length - 1];
  if (last && last.role === "agent") {
    const joined = append ? last.text + text : text;
    return { ...chat, lines: [...chat.lines.slice(0, -1), { ...last, text: joined }] };
  }
  return push(chat, "agent", text);
}

export function userSent(chat: Chat, text: string): Chat {
  return { ...push(chat, "user", text), busy: true };
}

export function applyEvent(chat: Chat, e: AgentEvent): Chat {
  switch (e.kind) {
    case "text_delta":
      return setAgentText(chat, e.text, true);
    case "assistant_text":
      // The whole block replaces the deltas that built it.
      return setAgentText(chat, e.text, false);
    case "tool_call":
      if (e.parent_tool_use_id) return chat; // subagent traffic goes to its own pane (epic 5)
      return {
        ...chat,
        lines: [...chat.lines, { id: chat.nextId, role: "tool", toolUseId: e.tool_use_id, name: e.name, input: e.input, result: null }],
        nextId: chat.nextId + 1,
      };
    case "tool_result":
      return {
        ...chat,
        lines: chat.lines.map((l) =>
          l.role === "tool" && l.toolUseId === e.tool_use_id ? { ...l, result: { text: resultText(e.content), isError: e.is_error } } : l,
        ),
      };
    case "turn_result":
      return { ...chat, busy: false };
    case "permission_auto_denied":
      return push(chat, "note", `Halter cannot approve ${e.tool_name} yet, so it was denied.`);
    case "agent_exited":
      return push({ ...chat, busy: false, running: false }, "note", `The agent stopped${e.code === null ? "" : ` (code ${e.code})`}.`);
    default:
      return chat;
  }
}
