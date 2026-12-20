import { describe, expect, it } from "vitest";
import { addAtt, shownText } from "./attach";

describe("attachments (2.3)", () => {
  it("shows the names under the message", () => {
    expect(shownText("hi", [])).toBe("hi");
    expect(shownText("hi", [{ name: "a.png" }, { name: "b.txt" }])).toBe("hi\n\n📎 a.png, b.txt");
  });
  it("does not add the same file twice", () => {
    const a = { name: "b.txt", path: "/x/b.txt" };
    expect(addAtt(addAtt([], a), { ...a })).toHaveLength(1);
    expect(addAtt([a], { name: "b.txt", path: "/y/b.txt" })).toHaveLength(2);
  });
});
