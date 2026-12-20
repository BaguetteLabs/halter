// Replying to part of an agent message, like replying to one message on a phone. The quote is sent first
// as a Markdown quote, then the user's answer.
const MAX = 1500;

export function quoteBlock(text: string): string {
  const t = text.trim();
  const cut = t.length > MAX ? t.slice(0, MAX).trimEnd() + "…" : t;
  return cut.split("\n").map((l) => (l.trim() === "" ? ">" : `> ${l}`)).join("\n");
}

/** The message sent: the quote, a blank line, then the answer. */
export function withQuote(quote: string | undefined, text: string): string {
  return quote?.trim() ? `${quoteBlock(quote)}\n\n${text}` : text;
}

/** One short line for the chip above the input. */
export function quotePreview(text: string): string {
  const one = text.replace(/\s+/g, " ").trim();
  return one.length > 140 ? one.slice(0, 140) + "…" : one;
}
