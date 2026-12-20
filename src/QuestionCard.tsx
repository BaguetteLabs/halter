import { useState } from "react";
import type { PermissionDecision } from "./agent";
import { complete, parseQuestions, withAnswers } from "./questions";

/** The agent's own question tool: options as buttons, an "Other" field, one Send for all questions. */
export function QuestionCard({ input, pending, resultText, onAnswer }: { input: unknown; pending: boolean; resultText: string | null; onAnswer: (d: PermissionDecision, allowed: boolean) => void }) {
  const qs = parseQuestions(input);
  const [chosen, setChosen] = useState<string[][]>(() => qs.map(() => []));
  const [other, setOther] = useState<string[]>(() => qs.map(() => ""));
  if (!pending) return <div className="question done">{resultText ? resultText.replace(/^Your questions have been answered: /, "Answered: ") : "Skipped or answered."}</div>;
  const toggle = (i: number, label: string, multi: boolean) =>
    {
      setChosen((old) => old.map((c, n) => (n !== i ? c : c.includes(label) ? c.filter((x) => x !== label) : multi ? [...c, label] : [label])));
      // One answer only: a picked option replaces the typed one.
      if (!multi) setOther((old) => old.map((v, n) => (n === i ? "" : v)));
    }
  return (
    <div className="question">
      {qs.map((q, i) => (
        <fieldset key={i}>
          {q.header && <span className="q-head">{q.header}</span>}
          <legend>{q.question}</legend>
          <div className="q-options">
            {q.options.map((o) => (
              <button key={o.label} className={chosen[i]?.includes(o.label) ? "on" : ""} aria-pressed={chosen[i]?.includes(o.label)} title={o.description} onClick={() => toggle(i, o.label, q.multiSelect)}>
                <b>{o.label}</b>{o.description && <span>{o.description}</span>}
              </button>
            ))}
          </div>
          <input placeholder="Other…" value={other[i] ?? ""} onChange={(e) => { setOther((old) => old.map((v, n) => (n === i ? e.target.value : v))); if (!q.multiSelect && e.target.value) setChosen((old) => old.map((c, n) => (n === i ? [] : c))); }} />
          {q.multiSelect && <small>You can pick several.</small>}
        </fieldset>
      ))}
      <div className="approval">
        <button className="primary" disabled={!complete(qs, chosen, other)} onClick={() => onAnswer({ decision: "allow", input: withAnswers(input, qs, chosen, other) }, true)}>Send answers</button>
        <button onClick={() => onAnswer({ decision: "deny" }, false)}>Skip</button>
      </div>
    </div>
  );
}
