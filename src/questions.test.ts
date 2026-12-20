import { describe, expect, it } from "vitest";
import { answerText, complete, parseQuestions, withAnswers } from "./questions";

const input = { questions: [{ question: "Red or blue?", header: "Color", options: [{ label: "Red", description: "r" }, { label: "Blue", description: "b" }], multiSelect: false }] };

describe("the question tool", () => {
  it("reads the questions and ignores broken ones", () => {
    const qs = parseQuestions(input);
    expect(qs).toHaveLength(1);
    expect(qs[0].options.map((o) => o.label)).toEqual(["Red", "Blue"]);
    expect(parseQuestions({ questions: [{ options: [] }, 3] })).toEqual([]);
    expect(parseQuestions(null)).toEqual([]);
  });
  it("joins several choices and free text", () => {
    expect(answerText(["A", "B"], " C ")).toBe("A, B, C");
    expect(answerText([], "")).toBe("");
  });
  it("answers by question text, keeping the original input", () => {
    const qs = parseQuestions(input);
    expect(withAnswers(input, qs, [["Blue"]], [""])).toEqual({ ...input, answers: { "Red or blue?": "Blue" } });
    expect(complete(qs, [[]], [""])).toBe(false);
    expect(complete(qs, [[]], ["Green"])).toBe(true);
  });
});
