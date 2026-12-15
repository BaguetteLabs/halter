import { useState } from "react";
import { entryLabel, type Project } from "./projects";

export interface SidebarProps {
  projects: Project[];
  selected: string | null;
  onSelect: (entryId: string) => void;
  onAdd: () => void;
  onRemove: (projectId: string) => void;
  onAddAgent: (projectId: string) => void;
  onRemoveEntry: (entryId: string) => void;
}

export function Sidebar({ projects, selected, onSelect, onAdd, onRemove, onAddAgent, onRemoveEntry }: SidebarProps) {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  return (
    <nav className="sidebar">
      <div className="side-head">
        <span>Projects</span>
        <button title="Add a project" aria-label="Add a project" onClick={onAdd}>+</button>
      </div>
      {projects.length === 0 && <p className="side-empty">No project yet. Add a folder with +.</p>}
      {projects.map((p) => (
        <div key={p.id} className="project">
          <div className="project-row" onClick={() => setClosed({ ...closed, [p.id]: !closed[p.id] })}>
            <span className="project-name" title={p.path}>{p.name}</span>
            <span className="row-actions">
              <button className="remove" title="Add another agent to this project" onClick={(e) => { e.stopPropagation(); onAddAgent(p.id); }}>+ Agent</button>
              <button className="remove" title="Remove from Halter" onClick={(e) => { e.stopPropagation(); onRemove(p.id); }}>Remove</button>
            </span>
          </div>
          {!closed[p.id] && p.entries.map((e) => (
            <div key={e.id} className={`side-entry${e.id === selected ? " on" : ""}`} onClick={() => onSelect(e.id)}>
              <span>{entryLabel(e, p)}</span>
              {p.entries.length > 1 && <button className="remove" title="Close this entry" onClick={(ev) => { ev.stopPropagation(); onRemoveEntry(e.id); }}>×</button>}
            </div>
          ))}
        </div>
      ))}
    </nav>
  );
}
