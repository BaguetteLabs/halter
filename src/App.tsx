import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import type { CommandError, EntryEvent, PermissionDecision } from "./agent";
import { applyEvent, clock, permissionAnswered, withNote, elapsed, emptyChat, userSent, type Chat, type ThinkingLine, type ThinkingMode, type ToolLine } from "./chat";
import { tail, toolView } from "./tools";
import { Markdown } from "./markdown";
import { CopyButton } from "./CopyButton";
import { renderedText, selectionText } from "./copy";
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

export default function App() {
  const [folder, setFolder] = useState<string | null>(null);
  const [entry, setEntry] = useState<string | null>(null);
  const [chat, setChat] = useState<Chat>(emptyChat());
  const [draft, setDraft] = useState("");
  const entryRef = useRef<string | null>(null);
  const [mode, setMode] = useState<ThinkingMode>("timer");
  const [sendKey, setSendKey] = useState<SendKey>("return");
  const [now, setNow] = useState(Date.now());
  const { lines, busy } = chat;

  // ⌘C on a selection copies text with no leading indentation.
  useEffect(() => {
    const onCopy = (e: ClipboardEvent) => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || (e.target instanceof HTMLElement && e.target.closest("textarea, input"))) return;
      e.clipboardData?.setData("text/plain", selectionText(sel));
      e.preventDefault();
    };
    document.addEventListener("copy", onCopy);
    return () => document.removeEventListener("copy", onCopy);
  }, []);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const read = (v: { settings: { thinking: string; send_key: string } }) => {
      setMode(v.settings.thinking as ThinkingMode);
      setSendKey(v.settings.send_key === "cmd_return" ? "cmd_return" : "return");
    };
    void invoke<{ settings: { thinking: string; send_key: string } }>("settings_get").then(read);
    const un = listen<{ settings: { thinking: string; send_key: string } }>("settings_changed", ({ payload }) => read(payload));
    return () => { clearInterval(tick); void un.then((f) => f()); };
  }, []);

  useEffect(() => {
    const un = listen<EntryEvent>("entry_event", ({ payload }) => {
      if (payload.entry_id !== entryRef.current) return;
      setChat((c) => applyEvent(c, payload.event));
      if (payload.event.kind === "agent_exited") {
        setEntry(null);
        entryRef.current = null;
      }
    });
    return () => void un.then((f) => f());
  }, []);

  // Reopen the last folder on launch.
  useEffect(() => {
    void invoke<string | null>("last_folder_get").then((dir) => { if (dir) void begin(dir); });
  }, []);

  async function pick() {
    const dir = await open({ directory: true, multiple: false });
    if (typeof dir !== "string") return;
    void invoke("last_folder_set", { dir });
    await begin(dir);
  }

  async function begin(dir: string) {
    setFolder(dir);
    setChat(emptyChat());
    try {
      const id = await invoke<string>("agent_start", { cwd: dir });
      entryRef.current = id;
      setEntry(id);
    } catch (err) {
      setChat((c) => withNote(c, (err as CommandError).message ?? String(err)));
    }
  }

  async function answer(line: ToolLine, decision: PermissionDecision, allowed: boolean) {
    if (!entry || !line.permission) return;
    const requestId = line.permission.requestId;
    setChat((c) => permissionAnswered(c, requestId, allowed));
    try {
      await invoke("agent_respond", { entryId: entry, requestId, decision });
    } catch (err) {
      setChat((c) => withNote(c, (err as CommandError).message ?? String(err)));
    }
  }

  async function send() {
    const text = draft.trim();
    if (!text || !entry || busy) return;
    setDraft("");
    setChat((c) => userSent(c, text));
    try {
      await invoke("agent_send", { entryId: entry, text });
    } catch (err) {
      setChat((c) => withNote(c, (err as CommandError).message ?? String(err), false));
    }
  }

  return (
    <main className="app">
      <header>
        <button onClick={pick}>{folder ? "Change folder" : "Choose a folder"}</button>
        <span className="folder">{folder ?? "No folder yet"}</span>
      </header>
      <section className="chat">
        {lines.map((l) => {
          const time = <time className="at">{clock(l.at)}</time>;
          if (l.role === "tool") return <div key={l.id} className="entry">{time}<Tool line={l} onAnswer={(d, ok) => void answer(l, d, ok)} /></div>;
          if (l.role === "thinking") return mode === "hidden" ? null : <div key={l.id} className="entry">{time}<Thinking line={l} mode={mode} now={now} /></div>;
          if (l.role === "divider") return <div key={l.id} className="divider"><span>{l.label} · {clock(l.at)}</span></div>;
          return <div key={l.id} data-line={l.id} className="entry">{time}{l.role === "agent" ? <Markdown text={l.text} /> : <p className={l.role}>{l.text}</p>}{l.role !== "note" && <CopyMessage line={l} />}</div>;
        })}
      </section>
      <footer>
        <textarea
          value={draft}
          placeholder={entry ? "Message Claude Code" : "Choose a folder first"}
          disabled={!entry}
          onChange={(e) => setDraft(e.target.value)}
          rows={rowsFor(draft)}
          spellCheck
          autoCorrect="on"
          autoCapitalize="sentences"
          onKeyDown={(e) => {
            const act = keyAction({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing, metaKey: e.metaKey }, sendKey);
            if (act === "send") { e.preventDefault(); void send(); }
            // "newline" is the browser's own behavior, so the cursor and undo stay native.
          }}
        />
        <button onClick={() => void send()} disabled={!entry || busy || !draft.trim()}>Send</button>
      </footer>
    </main>
  );
}
