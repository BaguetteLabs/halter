// `@` file mentions (story 2.2). A mention is `@relative/path` in the message text, which the
// agent reads as a reference to that file. Chips are drawn from the tokens in the draft.

/** The `@word` being typed: at the start of the text or after a space, with no space inside. */
export function atQuery(text: string, cursor: number): { query: string; start: number } | null {
  const before = text.slice(0, cursor);
  const m = /(^|\s)@([^\s@]*)$/.exec(before);
  return m ? { query: m[2], start: before.length - m[2].length - 1 } : null;
}

/** Replaces the typed `@query` with the chosen path and a trailing space. */
export function insertMention(text: string, cursor: number, start: number, path: string): { text: string; cursor: number } {
  const next = `${text.slice(0, start)}@${path} ${text.slice(cursor)}`;
  return { text: next, cursor: start + path.length + 2 };
}

/** Every completed `@path` token in the draft (a token with a path separator or a file extension). */
export function mentionsIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/(^|\s)@(\S+)(?=\s)/g)) if (/[/.]/.test(m[2]) && !out.includes(m[2])) out.push(m[2]);
  return out;
}

export function removeMention(text: string, path: string): string {
  return text.replace(new RegExp(`(^|\\s)@${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)\\s?`), "$1");
}
