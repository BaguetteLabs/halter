import { useEffect, useRef, useState } from "react";
import type { PermissionDecision, SessionOption } from "./agent";
import { clock, currentModel, elapsed, offeredModes, subagentElapsed, type Chat, type SubagentLine, type ThinkingLine, type ThinkingMode, type ToolLine } from "./chat";
import { tail, toolView } from "./tools";
import { Markdown } from "./markdown";
import { CopyButton } from "./CopyButton";
import { renderedText } from "./copy";
import { keyAction, rowsFor, type SendKey } from "./composer";
import { insertCommand, matches, slashQuery } from "./slash";
import { Avatar, useIdentity } from "./Avatar";
import type { Project } from "./projects";

// Two ways to copy a message: formatted (the agent's Markdown, as written) and plain (the text
// as read, with no markup and no indentation). Your own messages are copied as typed.
function CopyMessage({ line }: { line: { id: number; role: string; text?: string } }) {
  if (line.role !== "agent") return <span className="copy-set"><CopyButton getText={() => line.text ?? ""} /></span>;
  return (
    <span className="copy-set">
      <CopyButton label="Copy" title="Copy with formatting (Markdown)" getText={() => line.text ?? ""} />
      <CopyButton
        label="Plain"
        title="Copy as plain text"
        getText={() => {
          const el = document.querySelector<HTMLElement>(`[data-line="${line.id}"] .md`);
          return el ? renderedText(el) : line.text ?? "";
        }}
      />
    </span>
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


function Subagent({ line, now, onOpen }: { line: SubagentLine; now: number; onOpen?: (toolUseId: string | null) => void }) {
  const [open, setOpen] = useState(false);
  // With a pane available a click opens it; otherwise the answer expands under the row.
  const click = () => (onOpen ? onOpen(line.toolUseId) : setOpen(!open));
  return (
    <div className={`subagent ${line.status}`} style={{ marginLeft: (line.depth - 1) * 18 }} onClick={click}>
      <span className="dot" aria-label={line.status} />
      <b>{line.description}</b>
      {line.kind && <span className="sub-kind">{line.kind}</span>}
      <span className="sub-meta">
        {line.status === "running" ? (line.last ?? "starting…") : line.status === "completed" ? "done" : line.status}
        {" · "}{subagentElapsed(line, now)}{line.tokens ? ` · ${line.tokens.toLocaleString()} tokens` : ""}
      </span>
      {open && <div className="sub-answer">{line.answer ?? (line.status === "running" ? "Still working." : "No answer text.")}</div>}
    </div>
  );
}

export function Lines({ chat, mode, now, onAnswer, onOpenPane }: {
  chat: Chat; mode: ThinkingMode; now: number;
  onAnswer: (line: ToolLine, d: PermissionDecision, allowed: boolean) => void;
  onOpenPane?: (toolUseId: string | null) => void;
}) {
  return (
      <section className="chat">
        {chat.lines.map((l) => {
          const time = <time className="at">{clock(l.at)}</time>;
          if (l.role === "tool") return <div key={l.id} className="entry">{time}<Tool line={l} onAnswer={(d, ok) => onAnswer(l, d, ok)} /></div>;
          if (l.role === "thinking") return mode === "hidden" ? null : <div key={l.id} className="entry">{time}<Thinking line={l} mode={mode} now={now} /></div>;
          if (l.role === "subagent") return <div key={l.id} className="entry">{time}<Subagent line={l} now={now} onOpen={onOpenPane} /></div>;
          if (l.role === "divider") return <div key={l.id} className="divider"><span>{l.label} · {clock(l.at)}</span></div>;
          return <div key={l.id} data-line={l.id} className="entry">{time}{l.role === "agent" ? <Markdown text={l.text} /> : <p className={l.role}>{l.text}</p>}{l.role !== "note" && <CopyMessage line={l} />}</div>;
        })}
      </section>
  );
}

export interface ChatViewProps {
  chat: Chat;
  projectName: string;
  project: Project;
  live: boolean;
  draft: string;
  onDraft: (text: string) => void;
  onSend: () => void;
  onResume: () => void;
  onOption: (o: SessionOption) => void;
  onOpenPane?: (toolUseId: string | null) => void;
  onAnswer: (line: ToolLine, d: PermissionDecision, allowed: boolean) => void;
  mode: ThinkingMode;
  sendKey: SendKey;
  now: number;
}

export function ChatView({ chat, projectName, project, live, draft, onDraft, onSend, onResume, onOption, onOpenPane, onAnswer, mode, sendKey, now }: ChatViewProps) {
  const [cursor, setCursor] = useState(0);
  const [pick, setPick] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const identity = useIdentity(project);
  const q = slashQuery(draft, cursor);
  const options = q && !dismissed ? matches(chat.commands, q.query) : [];
  useEffect(() => { setPick(0); setDismissed(false); }, [q?.query]);

  function choose(name: string) {
    if (!q) return;
    const r = insertCommand(draft, cursor, q.start, name);
    onDraft(r.text);
    requestAnimationFrame(() => { area.current?.setSelectionRange(r.cursor, r.cursor); setCursor(r.cursor); area.current?.focus(); });
  }

  return (
    <>
      <Lines chat={chat} mode={mode} now={now} onAnswer={onAnswer} onOpenPane={onOpenPane} />
      <div className="idbar" style={{ ["--project" as string]: identity.color }}>
        <Avatar project={project} size={16} /><b>{projectName}</b>
      </div>
      {chat.exited && (
        <div className="ended">
          <span>Session ended.</span>
          <button className="primary" onClick={onResume}>Resume</button>
        </div>
      )}
      {chat.todos && chat.todos.length > 0 && (
        <details className="todos" open>
          <summary>Agent's to-do list · {chat.todos.filter((t) => t.status === "completed").length}/{chat.todos.length} done</summary>
          <ul>
            {chat.todos.map((t, n) => <li key={n} className={t.status}>{t.status === "completed" ? "✓" : t.status === "in_progress" ? "▸" : "○"} {t.content}</li>)}
          </ul>
        </details>
      )}
      {live && (chat.models.length > 0 || chat.modes.length > 0) && (
        <div className="switches">
          {chat.modes.length > 0 && (
            <label>Mode{" "}
              <select value={chat.mode ?? ""} onChange={(e) => onOption({ option: "permission_mode", value: e.target.value })}>
                {chat.mode === null && <option value="">–</option>}
                {offeredModes(chat).map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </label>
          )}
          {chat.models.length > 0 && (
            <label>Model{" "}
              <select value={currentModel(chat)?.value ?? ""} onChange={(e) => onOption({ option: "model", value: e.target.value })}>
                {!currentModel(chat) && <option value="">–</option>}
                {chat.models.map((m) => <option key={m.value} value={m.value} title={m.description ?? ""}>{m.display_name}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      <footer style={{ ["--project" as string]: identity.color }}>
        {options.length > 0 && (
          <ul className="slash" role="listbox">
            {options.map((c, n) => (
              <li key={c.name} role="option" aria-selected={n === pick} className={n === pick ? "on" : ""} onMouseDown={(e) => { e.preventDefault(); choose(c.name); }}>
                <b>/{c.name}</b> {c.description && <span>{c.description}</span>}
              </li>
            ))}
          </ul>
        )}
        <textarea
          ref={area}
          key={projectName}
          value={draft}
          placeholder={live ? `Message ${projectName}…` : "The agent is not running"}
          disabled={!live}
          onChange={(e) => { onDraft(e.target.value); setCursor(e.target.selectionStart); }}
          onSelect={(e) => setCursor(e.currentTarget.selectionStart)}
          rows={rowsFor(draft)}
          spellCheck
          autoCorrect="on"
          autoCapitalize="sentences"
          autoFocus
          onKeyDown={(e) => {
            if (options.length > 0) {
              if (e.key === "ArrowDown") { e.preventDefault(); setPick((pick + 1) % options.length); return; }
              if (e.key === "ArrowUp") { e.preventDefault(); setPick((pick + options.length - 1) % options.length); return; }
              // Return completes a partial name, but a full name falls through and sends.
              const exact = options[pick].name === q?.query;
              if (e.key === "Tab" || (e.key === "Enter" && !e.nativeEvent.isComposing && !exact)) { e.preventDefault(); choose(options[pick].name); return; }
              if (e.key === "Escape") { e.preventDefault(); setDismissed(true); return; }
            }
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
