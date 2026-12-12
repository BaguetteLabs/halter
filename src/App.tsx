import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import type { CommandError, EntryEvent } from "./agent";
import { applyEvent, emptyChat, userSent, type Chat } from "./chat";

export default function App() {
  const [folder, setFolder] = useState<string | null>(null);
  const [entry, setEntry] = useState<string | null>(null);
  const [chat, setChat] = useState<Chat>(emptyChat());
  const [draft, setDraft] = useState("");
  const entryRef = useRef<string | null>(null);
  const { lines, busy } = chat;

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

  async function pick() {
    const dir = await open({ directory: true, multiple: false });
    if (typeof dir !== "string") return;
    setFolder(dir);
    setChat(emptyChat());
    try {
      const id = await invoke<string>("agent_start", { cwd: dir });
      entryRef.current = id;
      setEntry(id);
    } catch (err) {
      setChat((c) => ({ ...c, lines: [...c.lines, { id: c.nextId, role: "note", text: (err as CommandError).message ?? String(err) }], nextId: c.nextId + 1 }));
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
      setChat((c) => ({ ...c, busy: false, lines: [...c.lines, { id: c.nextId, role: "note", text: (err as CommandError).message ?? String(err) }], nextId: c.nextId + 1 }));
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
