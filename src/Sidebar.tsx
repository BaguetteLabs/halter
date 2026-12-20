import { useRef, useState } from "react";
import { Avatar } from "./Avatar";
import { strongest, type EntryState } from "./chat";
import { entryLabel, type Project } from "./projects";

export interface SidebarProps {
  projects: Project[];
  selected: string | null;
  states: Record<string, EntryState>;
  onSelect: (entryId: string) => void;
  onAdd: () => void;
  onRemove: (projectId: string) => void;
  onAddAgent: (projectId: string, kind?: "agent" | "terminal" | "files") => void;
  onRemoveEntry: (entryId: string) => void;
  onRenameEntry: (entryId: string, name: string) => void;
  onSettings: () => void;
  onCustomize: (projectId: string) => void;
  onCreateConfig: (projectId: string) => void;
}

const DOT_TEXT: Record<EntryState, string> = { off: "Not running", idle: "Idle", running: "Running", waiting: "Waiting for you" };

function Dot({ state }: { state: EntryState }) {
  return <span className={`sdot ${state}`} title={DOT_TEXT[state]} role="img" aria-label={DOT_TEXT[state]} />;
}

export function Sidebar({ projects, selected, states, onSelect, onAdd, onRemove, onAddAgent, onRemoveEntry, onRenameEntry, onSettings, onCustomize, onCreateConfig }: SidebarProps) {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  // One menu at a time: a project's right-click menu, its "+" menu, or an entry's right-click menu.
  const [menu, setMenu] = useState<{ kind: "project" | "add" | "entry"; id: string; x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);
  const renameDone = useRef(false);
  const finishRename = (save: boolean) => {
    if (renameDone.current || !renaming) return;
    renameDone.current = true;
    const hit = projects.flatMap((p) => p.entries.map((x) => ({ x, p }))).find((r) => r.x.id === renaming.id);
    // The same text as the shown label changes nothing, so an entry keeps its automatic number.
    if (save && hit && renaming.value.trim() !== entryLabel(hit.x, hit.p)) onRenameEntry(renaming.id, renaming.value);
    setRenaming(null);
  };
  const startRename = (r: { id: string; value: string }) => { renameDone.current = false; setRenaming(r); };
  return (
    <nav className="sidebar" onClick={() => menu && setMenu(null)}>
      {menu && (
        <ul className="ctx" style={{ left: menu.x, top: menu.y }} role="menu">
          {menu.kind === "project" && <>
            <li role="menuitem" onClick={() => { onCustomize(menu.id); setMenu(null); }}>Customize…</li>
            <li role="menuitem" onClick={() => { onCreateConfig(menu.id); setMenu(null); }}>Create halter.json</li>
            <li role="menuitem" onClick={() => { onRemove(menu.id); setMenu(null); }}>Remove from Halter</li>
          </>}
          {menu.kind === "add" && <>
            <li role="menuitem" onClick={() => { onAddAgent(menu.id); setMenu(null); }}>New agent</li>
            <li role="menuitem" onClick={() => { onAddAgent(menu.id, "files"); setMenu(null); }}>Files</li>
            <li role="menuitem" onClick={() => { onAddAgent(menu.id, "terminal"); setMenu(null); }}>Terminal</li>
          </>}
          {menu.kind === "entry" && <>
            <li role="menuitem" onClick={() => { const e = projects.flatMap((p) => p.entries.map((x) => ({ x, p }))).find((r) => r.x.id === menu.id); startRename({ id: menu.id, value: e ? entryLabel(e.x, e.p) : "" }); setMenu(null); }}>Rename…</li>
            <li role="menuitem" onClick={() => { onRemoveEntry(menu.id); setMenu(null); }}>Close this entry</li>
          </>}
        </ul>
      )}
      <div className="side-head">
        <span>Projects</span>
        <button title="Add a project" aria-label="Add a project" onClick={onAdd}>+</button>
      </div>
      {projects.length === 0 && <p className="side-empty">No project yet. Add a folder with +.</p>}
      {projects.map((p) => (
        <div key={p.id} className="project">
          <div className="project-row" onContextMenu={(e) => { e.preventDefault(); setMenu({ kind: "project", id: p.id, x: e.clientX, y: e.clientY }); }} onClick={() => setClosed({ ...closed, [p.id]: !closed[p.id] })}>
            <span className="project-name" title={p.path}>
              <Dot state={strongest(p.entries.map((e) => states[e.id] ?? "off"))} /><Avatar project={p} />{p.name}
            </span>
            <button className="row-add" title="Add an agent, files or terminal" aria-label="Add an entry to this project" onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setMenu({ kind: "add", id: p.id, x: r.left, y: r.bottom + 2 }); }}>+</button>
          </div>
          {!closed[p.id] && p.entries.map((e) => (
            <div key={e.id} className={`side-entry${e.id === selected ? " on" : ""}`} onClick={() => onSelect(e.id)}
              onContextMenu={(ev) => { ev.preventDefault(); ev.stopPropagation(); setMenu({ kind: "entry", id: e.id, x: ev.clientX, y: ev.clientY }); }}
              onDoubleClick={() => startRename({ id: e.id, value: entryLabel(e, p) })}>
              <span className="entry-name"><Dot state={states[e.id] ?? "off"} />
                {renaming?.id === e.id
                  ? <input className="rename" autoFocus value={renaming.value} maxLength={40} onClick={(ev) => ev.stopPropagation()} onChange={(ev) => setRenaming({ id: e.id, value: ev.target.value })} onBlur={() => finishRename(true)} onKeyDown={(ev) => { if (ev.key === "Enter") finishRename(true); if (ev.key === "Escape") finishRename(false); }} />
                  : <span className="entry-text">{entryLabel(e, p)}</span>}
              </span>
              {p.entries.length > 1 && <button className="remove" title="Close this entry" onClick={(ev) => { ev.stopPropagation(); onRemoveEntry(e.id); }}>×</button>}
            </div>
          ))}
        </div>
      ))}
      <div className="spacer" />
      <button className="side-settings" onClick={onSettings} title="Settings (⌘,)">Settings</button>
    </nav>
  );
}
