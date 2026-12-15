import { useEffect, useState } from "react";
import type { PermissionDecision } from "./agent";
import { clock, elapsed, type Chat, type ThinkingLine, type ThinkingMode, type ToolLine } from "./chat";
import { tail, toolView } from "./tools";
import { Markdown } from "./markdown";
import { CopyButton } from "./CopyButton";
import { renderedText } from "./copy";
import { keyAction, rowsFor, type SendKey } from "./composer";

// Copies the message as shown: agent text from the rendered block, user text as typed.
function CopyMessage({ line }: { line: { id: number; role: string; text?: string } }) {
  return (
    <CopyButton
      label="Copy"
      getText={() => {
        if (line.role !== "agent") return line.text ?? "";
        const el = document.querySelector<HTMLElement>(`[data-line="${line.id}"] .md`);
        return el ? renderedText(el) : line.text ?? "";
      }}
    />
  );
}

function Approval({ line, onAnswer }: { line: ToolLine; onAnswer: (d: PermissionDecision, allowed: boolean) => void }) {
  const p = line.permission;
  if (!p) return null;
  if (p.state !== "pending") return <div className="approval done">{p.state === "allowed" ? "Approved" : "Denied"}</div>;
  return (
    <div className="approval">
      <button className="primary" onClick={() => onAnswer({ decision: "allow", input: line.input }, true)}>Approve</button>
      <button onClick={() => onAnswer({ decision: "deny" }, false)}>Deny</button>
      {p.suggestions.map((s, n) => (
        <button key={n} onClick={() => onAnswer({ decision: "allow", input: line.input, apply: s.raw }, true)}>{s.label}</button>
      ))}
    </div>
  );
}

function Tool({ line, onAnswer }: { line: ToolLine; onAnswer: (d: PermissionDecision, allowed: boolean) => void }) {
  const v = toolView(line.name, line.input);
  const status = line.result?.isError ? " failed" : "";
  const approval = <Approval line={line} onAnswer={onAnswer} />;
  if (v.kind === "diff") {
    return (
      <div className={`tool diff${status}`}>
        <div className="tool-head">{line.name} {v.path}</div>
        <pre>{v.rows.map((r, n) => <div key={n} className={`row ${r.sign === "+" ? "add" : "del"}`}>{r.sign} {r.text}</div>)}</pre>
        {line.result?.isError && <div className="tool-err">{tail(line.result.text, 3).text}</div>}
        {approval}
      </div>
    );
  }
  if (v.kind === "command") {
    const out = line.result ? tail(line.result.text) : null;
    return (
      <div className={`tool command${status}`}>
        <div className="tool-head">$ {v.command}</div>
        {out && out.text && <pre>{out.cut > 0 && <div className="more">… {out.cut} earlier lines</div>}{out.text}</pre>}
        {approval}
      </div>
    );
  }
  return (
    <div className={`tool one${status}`}>
      <span className="tool-head">{v.label}</span> {v.detail && <span className="tool-detail">{v.detail}</span>}
      {approval}
    </div>
  );
}

function Thinking({ line, mode, now }: { line: ThinkingLine; mode: ThinkingMode; now: number }) {
  const [open, setOpen] = useState(mode === "expanded");
  useEffect(() => setOpen(mode === "expanded"), [mode]);
  if (mode === "hidden") return null;
  const label = line.doneAt === null ? `Thinking… ${elapsed(line, now)}` : `Thought for ${elapsed(line, now)}`;
  return (
    <div className="thinking" onClick={() => setOpen(!open)}>
      <span>{label}</span>
      {open && <div className="thinking-text">{line.text || "The agent did not share its thinking text."}</div>}
    </div>
  );
}


export interface ChatViewProps {
  chat: Chat;
  projectName: string;
  live: boolean;
  draft: string;
  onDraft: (text: string) => void;
  onSend: () => void;
  onAnswer: (line: ToolLine, d: PermissionDecision, allowed: boolean) => void;
  mode: ThinkingMode;
  sendKey: SendKey;
  now: number;
}

export function ChatView({ chat, projectName, live, draft, onDraft, onSend, onAnswer, mode, sendKey, now }: ChatViewProps) {
  return (
    <>
      <section className="chat">
        {chat.lines.map((l) => {
          const time = <time className="at">{clock(l.at)}</time>;
          if (l.role === "tool") return <div key={l.id} className="entry">{time}<Tool line={l} onAnswer={(d, ok) => onAnswer(l, d, ok)} /></div>;
          if (l.role === "thinking") return mode === "hidden" ? null : <div key={l.id} className="entry">{time}<Thinking line={l} mode={mode} now={now} /></div>;
          if (l.role === "divider") return <div key={l.id} className="divider"><span>{l.label} · {clock(l.at)}</span></div>;
          return <div key={l.id} data-line={l.id} className="entry">{time}{l.role === "agent" ? <Markdown text={l.text} /> : <p className={l.role}>{l.text}</p>}{l.role !== "note" && <CopyMessage line={l} />}</div>;
        })}
      </section>
      <footer>
        <textarea
          key={projectName}
          value={draft}
          placeholder={live ? `Message ${projectName}…` : "The agent is not running"}
          disabled={!live}
          onChange={(e) => onDraft(e.target.value)}
          rows={rowsFor(draft)}
          spellCheck
          autoCorrect="on"
          autoCapitalize="sentences"
          autoFocus
          onKeyDown={(e) => {
            const act = keyAction({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing, metaKey: e.metaKey }, sendKey);
            if (act === "send") { e.preventDefault(); onSend(); }
            // "newline" is the browser's own behavior, so the cursor and undo stay native.
          }}
        />
        <button onClick={onSend} disabled={!live || chat.busy || !draft.trim()}>Send</button>
      </footer>
    </>
  );
}
