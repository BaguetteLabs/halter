import { describe, expect, it } from "vitest";
import { toRel } from "./paths";

const root = "/Users/me/app";
describe("paths in chat (5.4)", () => {
  it("opens relative and absolute project paths, with or without a line number", () => {
    expect(toRel("src/App.tsx", root)).toBe("src/App.tsx");
    expect(toRel("./README.md", root)).toBe("README.md");
    expect(toRel("/Users/me/app/src/chat.ts:42", root)).toBe("src/chat.ts");
  });
  it("ignores URLs, paths outside the project, parent folders and plain words", () => {
    expect(toRel("https://x.com/a.md", root)).toBeNull();
    expect(toRel("/etc/hosts.conf", root)).toBeNull();
    expect(toRel("../secret.json", root)).toBeNull();
    expect(toRel("e.g", root)).toBeNull();
    expect(toRel("useState()", root)).toBeNull();
    expect(toRel("src/", root)).toBeNull();
  });
});
