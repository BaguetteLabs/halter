// Which key sends (story 2.1). "return": Return sends, Shift+Return adds a newline.
// "cmd_return": ⌘Return sends and Return adds a newline. Never send while an input method is
// composing text (accents, dictation), or the Return that confirms a word would send the message.
export type SendKey = "return" | "cmd_return";

export function keyAction(e: { key: string; shiftKey: boolean; isComposing: boolean; metaKey?: boolean }, sendKey: SendKey): "send" | "newline" | "none" {
  if (e.key !== "Enter" || e.isComposing) return "none";
  if (sendKey === "cmd_return") return e.metaKey ? "send" : "newline";
  return e.shiftKey ? "newline" : "send";
}

/** Row count for an auto-growing field: grows with the text up to a limit. */
export function rowsFor(text: string, min = 2, max = 10): number {
  return Math.min(max, Math.max(min, text.split("\n").length));
}
