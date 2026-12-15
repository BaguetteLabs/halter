// The agent's own to-do list (story 20.4), read-only. It arrives as the input of a `TodoWrite`
// call: the whole list each time, so the latest call is the truth.
export interface Todo { content: string; status: "pending" | "in_progress" | "completed" }

export function todosFrom(input: unknown): Todo[] | null {
  const list = (input && typeof input === "object" ? (input as { todos?: unknown }).todos : null);
  if (!Array.isArray(list)) return null;
  return list.flatMap((t): Todo[] => {
    const o = (t && typeof t === "object" ? t : {}) as Record<string, unknown>;
    const content = typeof o.content === "string" ? o.content : typeof o.activeForm === "string" ? o.activeForm : "";
    const status = o.status === "completed" || o.status === "in_progress" ? o.status : "pending";
    return content ? [{ content, status }] : [];
  });
}
