import type { AgentEvent, CommandInfo, ModeInfo, ModelInfo, PermissionSuggestion } from "./agent";
import { resultText } from "./tools";
import { todosFrom, type Todo } from "./todos";

// What the chat shows: user lines, agent text, tool rows, thinking rows, dividers and notes.
// Nothing here names an agent (RULE-12). `at` is when Halter received the event (ms).
type Base = { id: number; at: number };
export type TextLine = Base & { role: "user" | "agent" | "note"; text: string };
export type Permission = { requestId: string; suggestions: PermissionSuggestion[]; state: "pending" | "allowed" | "denied" };
export type ToolLine = Base & { role: "tool"; toolUseId: string; name: string; input: unknown; result: { text: string; isError: boolean } | null; permission: Permission | null };
export type ThinkingLine = Base & { role: "thinking"; text: string; tokens: number; doneAt: number | null };
export type DividerLine = Base & { role: "divider"; label: string };
export type SubagentLine = Base & {
  role: "subagent"; taskId: string; toolUseId: string | null; parentTaskId: string | null; depth: number;
  description: string; kind: string | null; status: "running" | "completed" | "failed" | "stopped";
  last: string | null; answer: string | null; tokens: number | null; doneAt: number | null;
};
export type Line = TextLine | ToolLine | ThinkingLine | DividerLine | SubagentLine;
type NewLine<T = Line> = T extends Line ? Omit<T, "id" | "at"> : never;
export type ThinkingMode = "hidden" | "timer" | "expanded";
export interface Chat { lines: Line[]; busy: boolean; running: boolean; exited: boolean; nextId: number; commands: CommandInfo[]; context: { used: number; max: number } | null; models: ModelInfo[]; modes: ModeInfo[]; mode: string | null; model: string | null; subs: Record<string, Chat>; todos: Todo[] | null }

export const emptyChat = (): Chat => ({ lines: [], busy: false, running: true, exited: false, nextId: 1, commands: [], context: null, models: [], modes: [], mode: null, model: null, subs: {}, todos: null });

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

function mapSubagent(chat: Chat, taskId: string, f: (l: SubagentLine) => SubagentLine): Chat {
  return { ...chat, lines: chat.lines.map((l) => (l.role === "subagent" && l.taskId === taskId ? f(l) : l)) };
}

const subagentStatus = (s: string | null): SubagentLine["status"] =>
  s === "failed" || s === "error" ? "failed" : s === "stopped" || s === "killed" || s === "cancelled" ? "stopped" : "completed";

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

const ROUTED = new Set(["text_delta", "assistant_text", "assistant_thinking", "tool_call", "tool_result"]);

export function applyEvent(chat: Chat, e: AgentEvent, now = Date.now()): Chat {
  // A subagent's own messages go to its thread, found by `parent_tool_use_id` (spike 6.2).
  if (ROUTED.has(e.kind) && "parent_tool_use_id" in e && e.parent_tool_use_id) {
    // The call a subagent uses to hand its answer back is shown as the answer, not as a tool row.
    if (e.kind === "tool_call" && e.name === "SubagentHandback") return chat;
    const parent = e.parent_tool_use_id;
    const inner = applyEvent(chat.subs[parent] ?? emptyChat(), { ...e, parent_tool_use_id: null }, now);
    return { ...chat, subs: { ...chat.subs, [parent]: inner } };
  }
  switch (e.kind) {
    case "session_started":
      // The start event may carry no list; keep the one asked for before the first message.
      return { ...chat, mode: e.permission_mode ?? chat.mode, model: e.model ?? chat.model, commands: e.commands.length > 0 ? e.commands : chat.commands };
    case "session_options":
      return { ...chat, models: e.models, modes: e.modes, mode: chat.mode ?? e.current_mode };
    case "mode_changed":
      return { ...chat, mode: e.mode };
    case "model_changed":
      return { ...chat, model: e.model };
    case "option_rejected":
      return push(chat, "note", e.message, now);
    case "context_report":
      return { ...chat, context: { used: e.used_tokens, max: e.max_tokens } };
    case "commands_changed":
      return { ...chat, commands: e.commands };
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
      const { chat: c, last } = openThinking(chat, now);
      return updateLast(c, { ...last, text: e.text || last.text });
    }
    case "tool_call": {
      const todos = e.name === "TodoWrite" ? todosFrom(e.input) : null;
      if (todos) chat = { ...chat, todos };
      if (chat.lines.some((l) => l.role === "tool" && l.toolUseId === e.tool_use_id)) return chat;
      return add(closeThinking(chat, now), { role: "tool", toolUseId: e.tool_use_id, name: e.name, input: e.input, result: null, permission: null }, now);
    }
    case "tool_result":
      return {
        ...chat,
        lines: chat.lines.map((l) =>
          l.role === "tool" && l.toolUseId === e.tool_use_id ? { ...l, result: { text: resultText(e.content), isError: e.is_error } } : l,
        ),
      };
    case "subagent_started":
      if (chat.lines.some((l) => l.role === "subagent" && l.taskId === e.task_id)) return chat;
      return add(closeThinking(chat, now), {
        role: "subagent", taskId: e.task_id, toolUseId: e.tool_use_id, parentTaskId: e.parent_task_id, depth: e.spawn_depth ?? 1,
        description: e.description ?? "Subagent", kind: e.subagent_type, status: "running", last: null, answer: null, tokens: null, doneAt: null,
      }, now);
    case "subagent_progress":
      return mapSubagent(chat, e.task_id, (l) => ({ ...l, last: e.description ?? l.last }));
    case "subagent_finished":
      return mapSubagent(chat, e.task_id, (l) => ({
        ...l, status: subagentStatus(e.status), answer: e.answer ?? l.answer, tokens: e.total_tokens ?? l.tokens, doneAt: now,
      }));
    case "compact_boundary":
      return add(closeThinking(chat, now), { role: "divider", label: "Conversation compacted" }, now);
    case "conversation_reset":
      return add(closeThinking(chat, now), { role: "divider", label: "Conversation cleared" }, now);
    case "turn_result":
      return { ...closeThinking(chat, now), busy: false };
    case "permission_request": {
      const permission: Permission = { requestId: e.request_id, suggestions: e.suggestions, state: "pending" };
      const known = chat.lines.some((l) => l.role === "tool" && l.toolUseId === e.tool_use_id);
      if (known) {
        return { ...chat, lines: chat.lines.map((l) => (l.role === "tool" && l.toolUseId === e.tool_use_id ? { ...l, permission } : l)) };
      }
      // The request came before its tool call: show the call now, the call event is then ignored.
      return add(closeThinking(chat, now), { role: "tool", toolUseId: e.tool_use_id ?? e.request_id, name: e.tool_name, input: e.input, result: null, permission }, now);
    }
    case "signed_out":
      return push({ ...closeThinking(chat, now), busy: false }, "note", e.message, now);
    case "agent_exited": {
      const ended = add({ ...closeThinking(chat, now), busy: false, running: false, exited: true }, { role: "divider", label: "Session ended" }, now);
      return e.code ? push(ended, "note", `The agent stopped (code ${e.code}).`, now) : ended;
    }
    default:
      return chat;
  }
}

/** How long a subagent ran or has been running. */
export function subagentElapsed(l: SubagentLine, now: number): string {
  const s = Math.max(0, Math.round(((l.doneAt ?? now) - l.at) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

export const clock = (at: number): string =>
  new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function elapsed(line: ThinkingLine, now: number): string {
  const s = Math.max(0, Math.round(((line.doneAt ?? now) - line.at) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

export const withNote = (chat: Chat, text: string, busy = chat.busy, now = Date.now()): Chat => ({ ...push(chat, "note", text, now), busy });

/// Marks a permission request as answered, so its buttons go away.
export const permissionAnswered = (chat: Chat, requestId: string, allowed: boolean): Chat => ({
  ...chat,
  lines: chat.lines.map((l) =>
    l.role === "tool" && l.permission?.requestId === requestId ? { ...l, permission: { ...l.permission, state: allowed ? "allowed" : "denied" } } : l,
  ),
});

/// True while any request waits for the user.
export const waitingForApproval = (chat: Chat): boolean => chat.lines.some((l) => l.role === "tool" && l.permission?.state === "pending");

/** The agent's earlier messages, put in front of a resumed session. Each keeps the time the agent recorded. */
export function applyHistory(chat: Chat, items: { at_ms: number | null; event: AgentEvent }[], now = Date.now()): Chat {
  let c = chat;
  for (const { at_ms, event } of items) {
    const at = at_ms ?? now;
    if (event.kind === "user_echo") c = push(c, "user", event.text, at);
    else if (event.kind === "assistant_text") c = push(closeThinking(c, at), "agent", event.text, at); // each block stays its own message
    else c = applyEvent(c, event, at);
  }
  return items.length ? add(closeThinking(c, now), { role: "divider", label: "Earlier messages above" }, now) : c;
}

export type EntryState = "off" | "idle" | "running" | "waiting";

/** What an entry's dot shows: waiting for the user beats running, which beats idle. */
export function entryState(chat: Chat | undefined, live: boolean): EntryState {
  if (!chat || !live || !chat.running) return "off";
  if (waitingForApproval(chat)) return "waiting";
  // A subagent can outlive the turn: the entry is idle only when every one has reported back (6.5).
  const subagentRunning = chat.lines.some((l) => l.role === "subagent" && l.status === "running");
  return chat.busy || subagentRunning ? "running" : "idle";
}

export const strongest = (states: EntryState[]): EntryState =>
  (["waiting", "running", "idle", "off"] as EntryState[]).find((s) => states.includes(s)) ?? "off";

/** The model entry in use: matched by its value or by the full name the agent reports. */
export const currentModel = (chat: Chat): ModelInfo | undefined =>
  chat.models.find((m) => m.value === chat.model || m.resolved === chat.model);

/** Modes to offer: an automatic mode is hidden when the current model cannot run in it. */
export const offeredModes = (chat: Chat): ModeInfo[] => {
  const m = currentModel(chat);
  return chat.modes.filter((x) => !x.is_auto || m?.supports_auto !== false || chat.mode === x.value);
};
