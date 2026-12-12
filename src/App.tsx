import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import type { CommandError, EntryEvent } from "./agent";

type Line = { id: number; role: "user" | "agent" | "note"; text: string };

export default function App() {
  const [folder, setFolder] = useState<string | null>(null);
  const [entry, setEntry] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);
  const entryRef = useRef<string | null>(null);

  const add = (role: Line["role"], text: string) =>
    setLines((l) => [...l, { id: nextId.current++, role, text }]);

  useEffect(() => {
    const un = listen<EntryEvent>("entry_event", ({ payload }) => {
      if (payload.entry_id !== entryRef.current) return;
      const e = payload.event;
      switch (e.kind) {
        case "text_delta":
          // Append to the open agent line, or open one.
          setLines((l) => {
            const last = l[l.length - 1];
            if (last?.role === "agent") return [...l.slice(0, -1), { ...last, text: last.text + e.text }];
            return [...l, { id: nextId.current++, role: "agent", text: e.text }];
          });
          break;
        case "assistant_text":
          // The whole block replaces the deltas that built it.
          setLines((l) => {
            const last = l[l.length - 1];
            if (last?.role === "agent") return [...l.slice(0, -1), { ...last, text: e.text }];
            return [...l, { id: nextId.current++, role: "agent", text: e.text }];
          });
          break;
        case "turn_result":
          setBusy(false);
          break;
        case "permission_auto_denied":
          add("note", `Halter cannot approve ${e.tool_name} yet, so it was denied.`);
          break;
        case "agent_exited":
          setBusy(false);
          setEntry(null);
          entryRef.current = null;
          add("note", `The agent stopped${e.code === null ? "" : ` (code ${e.code})`}.`);
          break;
      }
    });
    return () => void un.then((f) => f());
  }, []);

  async function pick() {
    const dir = await open({ directory: true, multiple: false });
    if (typeof dir !== "string") return;
    setFolder(dir);
    setLines([]);
    try {
      const id = await invoke<string>("agent_start", { cwd: dir });
      entryRef.current = id;
      setEntry(id);
    } catch (err) {
      add("note", (err as CommandError).message ?? String(err));
    }
  }

  async function send() {
    const text = draft.trim();
    if (!text || !entry || busy) return;
    setDraft("");
    add("user", text);
    setBusy(true);
    try {
      await invoke("agent_send", { entryId: entry, text });
    } catch (err) {
      setBusy(false);
      add("note", (err as CommandError).message ?? String(err));
    }
  }

  return (
    <main className="app">
      <header>
        <button onClick={pick}>{folder ? "Change folder" : "Choose a folder"}</button>
        <span className="folder">{folder ?? "No folder yet"}</span>
      </header>
      <section className="chat">
        {lines.map((l) => (
          <p key={l.id} className={l.role}>{l.text}</p>
        ))}
      </section>
      <footer>
        <textarea
          value={draft}
          placeholder={entry ? "Message Claude Code" : "Choose a folder first"}
          disabled={!entry}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); }
          }}
        />
        <button onClick={() => void send()} disabled={!entry || busy || !draft.trim()}>Send</button>
      </footer>
    </main>
  );
}
