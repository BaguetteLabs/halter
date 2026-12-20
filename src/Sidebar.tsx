import { useState } from "react";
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
  onSettings: () => void;
  onCustomize: (projectId: string) => void;
  onCreateConfig: (projectId: string) => void;
}

const DOT_TEXT: Record<EntryState, string> = { off: "Not running", idle: "Idle", running: "Running", waiting: "Waiting for you" };

function Dot({ state }: { state: EntryState }) {
  return <span className={`sdot ${state}`} title={DOT_TEXT[state]} role="img" aria-label={DOT_TEXT[state]} />;
}

export function Sidebar({ projects, selected, states, onSelect, onAdd, onRemove, onAddAgent, onRemoveEntry, onSettings, onCustomize, onCreateConfig }: SidebarProps) {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  return (
    <nav className="sidebar" onClick={() => menu && setMenu(null)}>
      {menu && (
        <ul className="ctx" style={{ left: menu.x, top: menu.y }} role="menu">
          <li role="menuitem" onClick={() => { onCustomize(menu.id); setMenu(null); }}>Customize…</li>
          <li role="menuitem" onClick={() => { onCreateConfig(menu.id); setMenu(null); }}>Create halter.json</li>
          <li role="menuitem" onClick={() => { onRemove(menu.id); setMenu(null); }}>Remove from Halter</li>
        </ul>
      )}
      <div className="side-head">
        <span>Projects</span>
        <button title="Add a project" aria-label="Add a project" onClick={onAdd}>+</button>
      </div>
      {projects.length === 0 && <p className="side-empty">No project yet. Add a folder with +.</p>}
      {projects.map((p) => (
        <div key={p.id} className="project">
          <div className="project-row" onContextMenu={(e) => { e.preventDefault(); setMenu({ id: p.id, x: e.clientX, y: e.clientY }); }} onClick={() => setClosed({ ...closed, [p.id]: !closed[p.id] })}>
            <span className="project-name" title={p.path}>
              <Dot state={strongest(p.entries.map((e) => states[e.id] ?? "off"))} /><Avatar project={p} />{p.name}
            </span>
            <span className="row-actions">
              <button className="remove" title="Add another agent to this project" onClick={(e) => { e.stopPropagation(); onAddAgent(p.id); }}>+ Agent</button>
              <button className="remove" title="Browse this project's files" onClick={(e) => { e.stopPropagation(); onAddAgent(p.id, "files"); }}>+ Files</button>
              <button className="remove" title="Open a terminal in this project" onClick={(e) => { e.stopPropagation(); onAddAgent(p.id, "terminal"); }}>+ Terminal</button>
              <button className="remove" title="Remove from Halter" onClick={(e) => { e.stopPropagation(); onRemove(p.id); }}>Remove</button>
            </span>
          </div>
          {!closed[p.id] && p.entries.map((e) => (
            <div key={e.id} className={`side-entry${e.id === selected ? " on" : ""}`} onClick={() => onSelect(e.id)}>
              <span><Dot state={states[e.id] ?? "off"} />{entryLabel(e, p)}</span>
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
