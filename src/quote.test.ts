import { describe, expect, it } from "vitest";
import { quoteBlock, quotePreview, withQuote } from "./quote";

describe("reply to a message", () => {
  it("quotes every line, keeping blank lines as a bare marker", () => {
    expect(quoteBlock("Which one?\n\nA or B")).toBe("> Which one?\n>\n> A or B");
  });
  it("puts the quote before the answer, and sends the answer alone with no quote", () => {
    expect(withQuote("Which one?", "B")).toBe("> Which one?\n\nB");
    expect(withQuote(undefined, "B")).toBe("B");
    expect(withQuote("  ", "B")).toBe("B");
  });
  it("cuts very long quotes and previews on one line", () => {
    expect(quoteBlock("x".repeat(3000)).length).toBeLessThan(1510);
    expect(quotePreview("a\n\n b ")).toBe("a b");
  });
});
