// The agent's question tool (AskUserQuestion). Its permission request carries the questions. The answer
// goes back as `answers`, keyed by the question text, with the chosen labels joined by ", ".
export interface Choice { label: string; description: string }
export interface Question { question: string; header: string; options: Choice[]; multiSelect: boolean }

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : "");

export function parseQuestions(input: unknown): Question[] {
  const list = obj(input).questions;
  if (!Array.isArray(list)) return [];
  return list.map((q) => {
    const o = obj(q);
    const options = Array.isArray(o.options) ? o.options.map((c) => ({ label: str(obj(c).label), description: str(obj(c).description) })).filter((c) => c.label) : [];
    return { question: str(o.question), header: str(o.header), options, multiSelect: o.multiSelect === true };
  }).filter((q) => q.question);
}

/** One question's answer: the chosen labels, plus free text when the user typed their own. */
export function answerText(chosen: string[], other: string): string {
  return [...chosen, ...(other.trim() ? [other.trim()] : [])].join(", ");
}

/** The input sent back to allow the tool: the original input plus the answers. */
export function withAnswers(input: unknown, qs: Question[], chosen: string[][], other: string[]): Record<string, unknown> {
  const answers: Record<string, string> = {};
  qs.forEach((q, i) => { answers[q.question] = answerText(chosen[i] ?? [], other[i] ?? ""); });
  return { ...obj(input), answers };
}

export const complete = (qs: Question[], chosen: string[][], other: string[]): boolean =>
  qs.length > 0 && qs.every((_, i) => answerText(chosen[i] ?? [], other[i] ?? "") !== "");
