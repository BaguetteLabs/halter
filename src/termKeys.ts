// Mac-style editing keys for the terminal. A shell reads Option+Left as "move back a word" only when it
// receives the matching escape sequence, so these keys are translated here.
export interface KeyLike { key: string; metaKey: boolean; altKey: boolean; ctrlKey: boolean; shiftKey: boolean }

/** The bytes to send to the shell for a key, or `null` when the key has no editing meaning here. */
export function editingBytes(e: KeyLike): string | null {
  if (e.ctrlKey) return null;
  if (e.altKey && !e.metaKey) {
    switch (e.key) {
      case "ArrowLeft": return "\x1bb";      // back one word
      case "ArrowRight": return "\x1bf";     // forward one word
      case "Backspace": return "\x1b\x7f";   // delete the word before the cursor
      case "Delete": return "\x1bd";         // delete the word after the cursor
    }
  }
  if (e.metaKey && !e.altKey) {
    switch (e.key) {
      case "ArrowLeft": return "\x01";       // start of line
      case "ArrowRight": return "\x05";      // end of line
      case "Backspace": return "\x15";       // delete to start of line
    }
  }
  return null;
}

/** What a Cmd+key does to the terminal view itself. */
export function viewAction(e: KeyLike, hasSelection: boolean): "copy" | "paste" | "selectAll" | "clear" | null {
  if (!e.metaKey || e.altKey || e.ctrlKey) return null;
  const k = e.key.toLowerCase();
  if (k === "c" && hasSelection) return "copy"; // without a selection Cmd+C does nothing; Ctrl+C is the interrupt
  if (k === "v") return "paste";
  if (k === "a") return "selectAll";
  if (k === "k") return "clear";
  return null;
}
