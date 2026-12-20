import { describe, expect, it } from "vitest";
import { markFor, mergeTouched, tip, withAgents } from "./marks";

describe("tree dots (7.5)", () => {
  const touched = mergeTouched(mergeTouched({}, ["src/a.ts"], 100), ["README.md"], 200);
  const marks = withAgents(touched, [{ path: "/p/src/a.ts", agent: "Claude Code" }], "/p");
  it("names the agent when its edit matches, else says it changed on disk", () => {
    expect(marks["src/a.ts"].who).toBe("Claude Code");
    expect(marks["README.md"].who).toBeNull();
    expect(tip(marks["src/a.ts"])).toContain("Changed by Claude Code");
    expect(tip(marks["README.md"])).toContain("not by an agent");
  });
  it("marks a folder when something inside changed", () => {
    expect(markFor("src", true, marks)?.at).toBe(100);
    expect(markFor("docs", true, marks)).toBeNull();
    expect(markFor("README.md", false, marks)?.at).toBe(200);
  });
});
