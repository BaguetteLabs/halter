import { useEffect, useRef, useState } from "react";
import type { PermissionDecision, SessionOption } from "./agent";
import { clock, currentModel, elapsed, offeredModes, subagentElapsed, type Chat, type SubagentLine, type ThinkingLine, type ThinkingMode, type ToolLine, waitingForApproval } from "./chat";
import { tail, toolView } from "./tools";
import { Markdown } from "./markdown";
import { CopyButton } from "./CopyButton";
import { renderedText } from "./copy";
import { keyAction, rowsFor, type SendKey } from "./composer";
import { insertCommand, matches, slashQuery } from "./slash";
import { atQuery, insertMention, mentionsIn, removeMention } from "./mentions";
import { invoke } from "@tauri-apps/api/core";
import { useIdentity } from "./Avatar";
import type { Project } from "./projects";
import { fromBlob, type Att } from "./attach";
import { PathText } from "./OpenPath";
import { EntryHeader } from "./EntryHeader";
import { QuestionCard } from "./QuestionCard";
import { selectionText } from "./copy";

// Two ways to copy a message: formatted (the agent's Markdown, as written) and plain (the text
// as read, with no markup and no indentation). Your own messages are copied as typed.
function CopyMessage({ line, onQuote }: { line: { id: number; role: string; text?: string }; onQuote?: (text: string) => void }) {
  if (line.role !== "agent") return <span className="copy-set"><CopyButton getText={() => line.text ?? ""} /></span>;
  return (
    <span className="copy-set">
      {onQuote && <button className="copy" title="Reply to this message" onClick={() => onQuote(line.text ?? "")}>Reply</button>}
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

function Approval({ line, onAnswer, labels }: { line: ToolLine; onAnswer: (d: PermissionDecision, allowed: boolean) => void; labels?: { approve: string; deny: string } }) {
  const p = line.permission;
  if (!p) return null;
  if (p.state !== "pending") return <div className="approval done">{p.state === "allowed" ? "Approved" : "Denied"}</div>;
  return (
    <div className="approval">
      <button className="primary" onClick={() => onAnswer({ decision: "allow", input: line.input }, true)}>{labels?.approve ?? "Approve"}</button>
      <button onClick={() => onAnswer({ decision: "deny" }, false)}>{labels?.deny ?? "Deny"}</button>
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
  if (line.name === "AskUserQuestion") {
    return <div className="tool question-tool"><div className="tool-head">Question</div><QuestionCard input={line.input} pending={line.permission?.state === "pending"} resultText={line.result?.text ?? null} onAnswer={onAnswer} /></div>;
  }
  if (line.name === "ExitPlanMode") {
    const plan = typeof (line.input as { plan?: unknown } | null)?.plan === "string" ? (line.input as { plan: string }).plan : "";
    return (
      <div className="tool plan">
        <div className="tool-head">Plan</div>
        {plan && <Markdown text={plan} />}
        <Approval line={line} onAnswer={onAnswer} labels={{ approve: "Approve plan", deny: "Keep planning" }} />
      </div>
    );
  }
  if (v.kind === "diff") {
    return (
      <div className={`tool diff${status}`}>
        <div className="tool-head">{line.name} <PathText text={v.path}>{v.path}</PathText></div>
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
      <span className="tool-head">{v.label}</span> {v.detail && <span className="tool-detail"><PathText text={v.detail}>{v.detail}</PathText></span>}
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

/** A small "Reply" button next to selected text in an agent message. */
function SelectionReply({ onQuote }: { onQuote: (text: string) => void }) {
  const [at, setAt] = useState<{ x: number; y: number; text: string } | null>(null);
  useEffect(() => {
    const check = () => {
      const sel = window.getSelection();
      const node = sel?.anchorNode?.parentElement;
      if (!sel || sel.isCollapsed || !node?.closest(".chat .entry .md")) { setAt(null); return; }
      const r = sel.getRangeAt(0).getBoundingClientRect();
      const text = selectionText(sel).trim();
      setAt(text ? { x: Math.min(r.right, window.innerWidth - 80), y: r.bottom + 4, text } : null);
    };
    document.addEventListener("selectionchange", check);
    return () => document.removeEventListener("selectionchange", check);
  }, []);
  if (!at) return null;
  return (
    <button className="sel-reply" style={{ left: at.x, top: at.y }}
      onMouseDown={(e) => { e.preventDefault(); onQuote(at.text); window.getSelection()?.removeAllRanges(); }}>
      ↩ Reply
    </button>
  );
}

export function Lines({ chat, mode, now, onAnswer, onOpenPane, onQuote, resetKey }: {
  chat: Chat; mode: ThinkingMode; now: number;
  onAnswer: (line: ToolLine, d: PermissionDecision, allowed: boolean) => void;
  onOpenPane?: (toolUseId: string | null) => void;
  onQuote?: (text: string) => void;
  /** A new value (the entry changed) scrolls to the end, like reopening the app. */
  resetKey?: string;
}) {
  const box = useRef<HTMLElement>(null);
  const stick = useRef(true);
  const [away, setAway] = useState(false);
  const toEnd = () => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; };
  useEffect(() => { stick.current = true; setAway(false); toEnd(); }, [resetKey]);
  // Follow new messages while the reader is at the end; stay put when they have scrolled up.
  // Only when the content grew, so a small scroll up is never pulled back by the clock tick.
  const lastHeight = useRef(0);
  useEffect(() => {
    const el = box.current;
    if (el && el.scrollHeight !== lastHeight.current) { lastHeight.current = el.scrollHeight; if (stick.current) toEnd(); }
  });
  return (
      <section className="chat" ref={box} onScroll={(e) => {
        const el = e.currentTarget;
        const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        stick.current = atEnd;
        setAway((was) => (was === !atEnd ? was : !atEnd));
      }}>
        {away && <div className="to-end"><button title="Scroll to the latest message" onClick={() => { stick.current = true; setAway(false); toEnd(); }}>↓ Latest</button></div>}
        {chat.lines.map((l) => {
          const time = <time className="at">{clock(l.at)}</time>;
          if (l.role === "tool") return <div key={l.id} className="entry">{time}<Tool line={l} onAnswer={(d, ok) => onAnswer(l, d, ok)} /></div>;
          if (l.role === "thinking") return mode === "hidden" ? null : <div key={l.id} className="entry">{time}<Thinking line={l} mode={mode} now={now} /></div>;
          if (l.role === "subagent") return <div key={l.id} className="entry">{time}<Subagent line={l} now={now} onOpen={onOpenPane} /></div>;
          if (l.role === "divider") return <div key={l.id} className="divider"><span>{l.label} · {clock(l.at)}</span></div>;
          return <div key={l.id} data-line={l.id} className="entry">{time}{l.role === "agent" ? <Markdown text={l.text} /> : <p className={l.role}>{l.text}</p>}{l.role !== "note" && <CopyMessage line={l} onQuote={l.role === "agent" ? onQuote : undefined} />}</div>;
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
  attachments: Att[];
  onAttach: (a: Att) => void;
  onUnattach: (index: number) => void;
  onAttachError: (message: string) => void;
  quote: string;
  onQuote: (text: string) => void;
  onClearQuote: () => void;
  entryLabel: string;
  resetKey: string;
  onRename: (name: string) => void;
  onStop: () => void;
  onSend: () => void;
  onResume: () => void;
  onOption: (o: SessionOption) => void;
  onOpenPane?: (toolUseId: string | null) => void;
  onAnswer: (line: ToolLine, d: PermissionDecision, allowed: boolean) => void;
  mode: ThinkingMode;
  sendKey: SendKey;
  now: number;
}

export function ChatView({ chat, projectName, project, live, draft, onDraft, attachments, onAttach, onUnattach, onAttachError, quote, onQuote, onClearQuote, entryLabel, resetKey, onRename, onStop, onSend, onResume, onOption, onOpenPane, onAnswer, mode, sendKey, now }: ChatViewProps) {
  const [cursor, setCursor] = useState(0);
  const [pick, setPick] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const identity = useIdentity(project);
  const q = slashQuery(draft, cursor);
  const slash = q && !dismissed ? matches(chat.commands, q.query) : [];
  const at = !q && !dismissed ? atQuery(draft, cursor) : null;
  const [files, setFiles] = useState<string[]>([]);
  useEffect(() => {
    if (!at) { setFiles([]); return; }
    let on = true;
    const t = setTimeout(() => void invoke<string[]>("project_files", { path: project.path, query: at.query }).then((f) => on && setFiles(f)).catch(() => {}), 120);
    return () => { on = false; clearTimeout(t); };
  }, [at?.query, at !== null, project.path]);
  // One popup at a time: commands after a `/`, files after an `@`.
  const items = slash.length > 0 ? slash.map((c) => ({ name: `/${c.name}`, detail: c.description })) : files.map((f) => ({ name: `@${f}`, detail: null as string | null }));
  useEffect(() => { setPick(0); setDismissed(false); }, [q?.query, at?.query]);

  // Why Send is off, so a dimmed button is never a mystery.
  const reason = !live ? (chat.exited ? "The session ended. Use Resume." : "The agent is not running.")
    : waitingForApproval(chat) ? "Waiting for your answer above."
    : chat.busy ? "The agent is working…"
    : !draft.trim() && attachments.length === 0 ? null : null;
  const sendOff = !live || chat.busy || (!draft.trim() && attachments.length === 0);

  function choose(i: number) {
    const hit = items[i];
    if (!hit) return;
    const r = slash.length > 0 && q
      ? insertCommand(draft, cursor, q.start, hit.name.slice(1))
      : at ? insertMention(draft, cursor, at.start, hit.name.slice(1)) : null;
    if (!r) return;
    onDraft(r.text);
    requestAnimationFrame(() => { area.current?.setSelectionRange(r.cursor, r.cursor); setCursor(r.cursor); area.current?.focus(); });
  }

  return (
    <>
      <EntryHeader project={project} label={entryLabel} onRename={onRename}>
        {live && chat.modes.length > 0 && (
          <label>Mode{" "}
            <select value={chat.mode ?? ""} onChange={(e) => onOption({ option: "permission_mode", value: e.target.value })}>
              {chat.mode === null && <option value="">–</option>}
              {offeredModes(chat).map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </label>
        )}
        {live && chat.models.length > 0 && (
          <label>Model{" "}
            <select value={currentModel(chat)?.value ?? ""} onChange={(e) => onOption({ option: "model", value: e.target.value })}>
              {!currentModel(chat) && <option value="">–</option>}
              {chat.models.map((m) => <option key={m.value} value={m.value} title={m.description ?? ""}>{m.display_name}</option>)}
            </select>
          </label>
        )}
        {live && <button title="End this agent's session. You can resume it." onClick={onStop}>Stop</button>}
      </EntryHeader>
      <Lines chat={chat} mode={mode} now={now} onAnswer={onAnswer} onOpenPane={onOpenPane} resetKey={resetKey} onQuote={(t) => { onQuote(t); area.current?.focus(); }} />
      <SelectionReply onQuote={(t) => { onQuote(t); area.current?.focus(); }} />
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
      <footer style={{ ["--project" as string]: identity.color }}>
        {items.length > 0 && (
          <ul className="slash" role="listbox">
            {items.map((c, n) => (
              <li key={c.name} role="option" aria-selected={n === pick} className={n === pick ? "on" : ""} onMouseDown={(e) => { e.preventDefault(); choose(n); }}>
                <b>{c.name}</b> {c.detail && <span>{c.detail}</span>}
              </li>
            ))}
          </ul>
        )}
        <div className="composer-top">
        {quote && (
          <div className="quote-chip" role="note">
            <span>↩ {quote}</span>
            <button aria-label="Remove the quote" onClick={onClearQuote}>×</button>
          </div>
        )}
        {mentionsIn(draft).length > 0 && (
          <div className="chips">
            {mentionsIn(draft).map((m) => (
              <span key={m} className="chip" title={m}>@{m.split("/").pop()}<button aria-label={`Remove ${m}`} onClick={() => onDraft(removeMention(draft, m))}>×</button></span>
            ))}
          </div>
        )}
        {attachments.length > 0 && (
          <div className="chips">
            {attachments.map((a, i) => (
              <span key={`${a.name}-${i}`} className="chip" title={a.path ?? a.name}>📎 {a.name}<button aria-label={`Remove ${a.name}`} onClick={() => onUnattach(i)}>×</button></span>
            ))}
          </div>
        )}
        </div>
        <div className="composer-row">
        <textarea
          onPaste={(e) => {
            const files = Array.from(e.clipboardData.files);
            // Text wins: a spreadsheet copy carries a preview image next to its text.
            if (files.length === 0 || e.clipboardData.getData("text/plain")) return;
            e.preventDefault();
            files.forEach((f) => void fromBlob(f).then((r) => (typeof r === "string" ? onAttachError(r) : onAttach(r))));
          }}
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
            if (items.length > 0) {
              if (e.key === "ArrowDown") { e.preventDefault(); setPick((pick + 1) % items.length); return; }
              if (e.key === "ArrowUp") { e.preventDefault(); setPick((pick + items.length - 1) % items.length); return; }
              // Return completes a partial name, but a full command name falls through and sends.
              const exact = slash.length > 0 && slash[pick]?.name === q?.query;
              if (e.key === "Tab" || (e.key === "Enter" && !e.nativeEvent.isComposing && !exact)) { e.preventDefault(); choose(pick); return; }
              if (e.key === "Escape") { e.preventDefault(); setDismissed(true); return; }
            }
            const act = keyAction({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing, metaKey: e.metaKey }, sendKey);
            if (act === "send") { e.preventDefault(); onSend(); }
            // "newline" is the browser's own behavior, so the cursor and undo stay native.
          }}
        />
        <button className="send" onClick={onSend} disabled={sendOff} title={reason ?? undefined}>Send</button>
        </div>
        {reason && chat.running && <div className="hint">{reason}</div>}
      </footer>
    </>
  );
}
