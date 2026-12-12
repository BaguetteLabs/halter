import type { AgentEvent } from "./agent";
import { resultText } from "./tools";

// What the chat shows: user lines, agent text, tool rows, thinking rows, dividers and notes.
// Nothing here names an agent (RULE-12). `at` is when Halter received the event (ms).
type Base = { id: number; at: number };
export type TextLine = Base & { role: "user" | "agent" | "note"; text: string };
export type ToolLine = Base & { role: "tool"; toolUseId: string; name: string; input: unknown; result: { text: string; isError: boolean } | null };
export type ThinkingLine = Base & { role: "thinking"; text: string; tokens: number; doneAt: number | null };
export type DividerLine = Base & { role: "divider"; label: string };
export type Line = TextLine | ToolLine | ThinkingLine | DividerLine;
type NewLine<T = Line> = T extends Line ? Omit<T, "id" | "at"> : never;
export type ThinkingMode = "hidden" | "timer" | "expanded";
export interface Chat { lines: Line[]; busy: boolean; running: boolean; nextId: number }

export const emptyChat = (): Chat => ({ lines: [], busy: false, running: true, nextId: 1 });

function add(chat: Chat, line: NewLine, at: number): Chat {
  return { ...chat, lines: [...chat.lines, { ...line, id: chat.nextId, at } as Line], nextId: chat.nextId + 1 };
}

const push = (chat: Chat, role: TextLine["role"], text: string, at: number) => add(chat, { role, text }, at);

// A thinking row stays open until something else arrives.
function closeThinking(chat: Chat, at: number): Chat {
  const last = chat.lines[chat.lines.length - 1];
  if (last && last.role === "thinking" && last.doneAt === null) {
    return { ...chat, lines: [...chat.lines.slice(0, -1), { ...last, doneAt: at }] };
  }
  return chat;
}

function openThinking(chat: Chat, at: number): { chat: Chat; last: ThinkingLine } {
  const last = chat.lines[chat.lines.length - 1];
  if (last && last.role === "thinking" && last.doneAt === null) return { chat, last };
  const next = add(chat, { role: "thinking", text: "", tokens: 0, doneAt: null }, at);
  return { chat: next, last: next.lines[next.lines.length - 1] as ThinkingLine };
}

function updateLast(chat: Chat, line: Line): Chat {
  return { ...chat, lines: [...chat.lines.slice(0, -1), line] };
}

function setAgentText(chat: Chat, text: string, append: boolean, at: number): Chat {
  const c = closeThinking(chat, at);
  const last = c.lines[c.lines.length - 1];
  if (last && last.role === "agent") {
    return updateLast(c, { ...last, text: append ? last.text + text : text });
  }
  return push(c, "agent", text, at);
}

export function userSent(chat: Chat, text: string, now = Date.now()): Chat {
  return { ...push(chat, "user", text, now), busy: true };
}

export function applyEvent(chat: Chat, e: AgentEvent, now = Date.now()): Chat {
  switch (e.kind) {
    case "text_delta":
      return setAgentText(chat, e.text, true, now);
    case "assistant_text":
      // The whole block replaces the deltas that built it.
      return setAgentText(chat, e.text, false, now);
    case "thinking_progress": {
      const { chat: c, last } = openThinking(chat, now);
      return updateLast(c, { ...last, tokens: e.estimated_tokens });
    }
    case "assistant_thinking": {
      if (e.parent_tool_use_id) return chat;
      const { chat: c, last } = openThinking(chat, now);
      return updateLast(c, { ...last, text: e.text || last.text });
    }
    case "tool_call":
      if (e.parent_tool_use_id) return chat; // subagent traffic goes to its own pane (epic 5)
      return add(closeThinking(chat, now), { role: "tool", toolUseId: e.tool_use_id, name: e.name, input: e.input, result: null }, now);
    case "tool_result":
      return {
        ...chat,
        lines: chat.lines.map((l) =>
          l.role === "tool" && l.toolUseId === e.tool_use_id ? { ...l, result: { text: resultText(e.content), isError: e.is_error } } : l,
        ),
      };
    case "compact_boundary":
      return add(closeThinking(chat, now), { role: "divider", label: "Conversation compacted" }, now);
    case "conversation_reset":
      return add(closeThinking(chat, now), { role: "divider", label: "Conversation cleared" }, now);
    case "turn_result":
      return { ...closeThinking(chat, now), busy: false };
    case "permission_auto_denied":
      return push(chat, "note", `Halter cannot approve ${e.tool_name} yet, so it was denied.`, now);
    case "agent_exited":
      return push({ ...closeThinking(chat, now), busy: false, running: false }, "note", `The agent stopped${e.code === null ? "" : ` (code ${e.code})`}.`, now);
    default:
      return chat;
  }
}

export const clock = (at: number): string =>
  new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function elapsed(line: ThinkingLine, now: number): string {
  const s = Math.max(0, Math.round(((line.doneAt ?? now) - line.at) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

export const withNote = (chat: Chat, text: string, busy = chat.busy, now = Date.now()): Chat => ({ ...push(chat, "note", text, now), busy });
