// Turns a tool call into what the chat shows. Pure, so tests can replay recorded sessions.
// Tool names and input shapes are the agent's own; an unknown tool falls back to one line.
export type DiffRow = { sign: "-" | "+" | " "; text: string };
export type ToolView =
  | { kind: "line"; label: string; detail: string | null }
  | { kind: "diff"; path: string; rows: DiffRow[] }
  | { kind: "command"; command: string };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : "");
// A final newline ends the last line; it does not start a new empty one.
const rowsOf = (text: string, sign: "-" | "+"): DiffRow[] => (text === "" ? [] : text.replace(/\n$/, "").split("\n").map((t) => ({ sign, text: t })));

export function toolView(name: string, input: unknown): ToolView {
  const i = obj(input);
  const path = str(i.file_path) || str(i.path) || str(i.notebook_path);
  switch (name) {
    case "Read":
      return { kind: "line", label: "Read", detail: path || null };
    case "Glob":
    case "Grep":
      return { kind: "line", label: name === "Glob" ? "Find files" : "Search", detail: str(i.pattern) || null };
    case "Edit":
      return { kind: "diff", path, rows: [...rowsOf(str(i.old_string), "-"), ...rowsOf(str(i.new_string), "+")] };
    case "MultiEdit": {
      const edits = Array.isArray(i.edits) ? i.edits : [];
      const rows = edits.flatMap((e) => [...rowsOf(str(obj(e).old_string), "-"), ...rowsOf(str(obj(e).new_string), "+")]);
      return { kind: "diff", path, rows };
    }
    case "Write":
      return { kind: "diff", path, rows: rowsOf(str(i.content), "+") };
    case "Bash":
      return { kind: "command", command: str(i.command) };
    default:
      return { kind: "line", label: name, detail: path || str(i.pattern) || null };
  }
}

// Tool results are a string or a list of {type:"text", text} blocks.
export function resultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((b) => str(obj(b).text)).filter(Boolean).join("\n");
  return "";
}

export function tail(text: string, lines = 8): { text: string; cut: number } {
  const all = text.replace(/\n+$/, "").split("\n");
  if (all.length <= lines) return { text: all.join("\n"), cut: 0 };
  return { text: all.slice(-lines).join("\n"), cut: all.length - lines };
}
