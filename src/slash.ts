// Slash-command autocomplete (story 2.4). The list comes from the adapter's `commands`;
// commands that only work in a terminal are never offered.
import type { CommandInfo } from "./agent";

/** The command being typed: a `/word` at the start of the text, or at the start of a later line. */
export function slashQuery(text: string, cursor: number): { query: string; start: number } | null {
  const before = text.slice(0, cursor);
  const lineStart = before.lastIndexOf("\n") + 1;
  const m = /^\/([^\s/]*)$/.exec(before.slice(lineStart));
  return m ? { query: m[1], start: lineStart } : null;
}

export function matches(commands: CommandInfo[], query: string, limit = 8): CommandInfo[] {
  const q = query.toLowerCase();
  const usable = commands.filter((c) => !c.terminal_only);
  const starts = usable.filter((c) => c.name.toLowerCase().startsWith(q));
  const inside = usable.filter((c) => !c.name.toLowerCase().startsWith(q) && c.name.toLowerCase().includes(q));
  return [...starts, ...inside].slice(0, limit);
}

/** Replaces the typed `/query` with the chosen command and a trailing space. */
export function insertCommand(text: string, cursor: number, start: number, name: string): { text: string; cursor: number } {
  const next = `${text.slice(0, start)}/${name} ${text.slice(cursor)}`;
  return { text: next, cursor: start + name.length + 2 };
}
