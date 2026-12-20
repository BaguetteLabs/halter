// Files the agent changed (story 7.4), found from its Edit and Write calls. Since app launch
// (assumption for OQ-6: the set is kept in memory, never written to disk).
import type { Chat } from "./chat";

const EDIT_TOOLS = new Set(["Edit", "MultiEdit", "Write", "NotebookEdit"]);

export interface ChangedFile { path: string; at: number; agent: string }

const pathOf = (input: unknown): string => {
  const i = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const p = i.file_path ?? i.notebook_path ?? i.path;
  return typeof p === "string" ? p : "";
};

/** Files changed in these chats, newest first. A refused or failed call changed nothing. */
export function changedFiles(chats: Chat[], agentName: string | ((chat: Chat) => string)): ChangedFile[] {
  const byPath = new Map<string, ChangedFile>();
  for (const chat of chats) {
    for (const l of chat.lines) {
      if (l.role !== "tool" || !EDIT_TOOLS.has(l.name)) continue;
      if (l.permission?.state === "denied" || l.result?.isError) continue;
      const path = pathOf(l.input);
      if (path && (!byPath.has(path) || byPath.get(path)!.at < l.at)) byPath.set(path, { path, at: l.at, agent: typeof agentName === "function" ? agentName(chat) : agentName });
    }
  }
  return [...byPath.values()].sort((a, b) => b.at - a.at);
}
