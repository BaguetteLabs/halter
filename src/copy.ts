// Clean copy (story 1.11): pasted text never carries the chat's own indentation.

/** Removes the whitespace every non-empty line shares at its start, and trailing spaces. */
export function dedent(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/\s+$/, ""));
  const margins = lines.filter((l) => l !== "").map((l) => l.length - l.trimStart().length);
  const cut = margins.length ? Math.min(...margins) : 0;
  return lines.map((l) => l.slice(cut)).join("\n").replace(/^\n+|\n+$/g, "");
}

/** Prose: no line starts with spaces. Code keeps its own relative indentation. */
export function cleanProse(text: string): string {
  return text.replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** The text of a rendered message: prose blocks cleaned, code blocks dedented. */
export function renderedText(root: HTMLElement): string {
  const parts: string[] = [];
  for (const el of Array.from(root.children) as HTMLElement[]) {
    parts.push(el.tagName === "PRE" ? dedent(el.textContent ?? "") : cleanProse(el.innerText));
  }
  const text = parts.filter(Boolean).join("\n\n");
  return text || cleanProse(root.innerText);
}

/** The selection as HTML, so a rich editor keeps titles, bold, lists and code. */
export function selectionHtml(selection: Selection): string {
  const box = document.createElement("div");
  for (let i = 0; i < selection.rangeCount; i++) box.appendChild(selection.getRangeAt(i).cloneContents());
  return box.innerHTML;
}

/** Text for a selection copied with ⌘C: code stays indented relative to itself. */
export function selectionText(selection: Selection): string {
  const text = selection.toString();
  const anchor = selection.anchorNode?.parentElement;
  return anchor?.closest("pre") ? dedent(text) : cleanProse(text);
}
