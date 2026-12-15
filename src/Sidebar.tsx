import { useState } from "react";
import { entryLabel, type Project } from "./projects";

export interface SidebarProps {
  projects: Project[];
  selected: string | null;
  onSelect: (entryId: string) => void;
  onAdd: () => void;
  onRemove: (projectId: string) => void;
}

export function Sidebar({ projects, selected, onSelect, onAdd, onRemove }: SidebarProps) {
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
            <button className="remove" title="Remove from Halter" onClick={(e) => { e.stopPropagation(); onRemove(p.id); }}>Remove</button>
          </div>
          {!closed[p.id] && p.entries.map((e) => (
            <button key={e.id} className={`side-entry${e.id === selected ? " on" : ""}`} onClick={() => onSelect(e.id)}>
              {entryLabel(e)}
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}
