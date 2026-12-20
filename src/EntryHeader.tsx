import { useRef, useState, type ReactNode } from "react";
import { Avatar, useIdentity } from "./Avatar";
import type { Project } from "./projects";

/** The top bar of every entry: the project's logo, name and color, which entry this is, and its path.
 *  The color makes it obvious which project a prompt goes to. Double-click the entry name to rename it. */
export function EntryHeader({ project, label, onRename, children }: { project: Project; label: string; onRename?: (name: string) => void; children?: ReactNode }) {
  const identity = useIdentity(project);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(label);
  const finished = useRef(false);
  const finish = (save: boolean) => { if (finished.current) return; finished.current = true; setEditing(false); if (save && value.trim() !== label) onRename?.(value.trim()); };
  return (
    <header className="entry-head" style={{ ["--project" as string]: identity.color }}>
      <Avatar project={project} size={20} />
      <b className="head-project">{project.name}</b>
      {editing ? (
        <input className="head-rename" autoFocus value={value} maxLength={40} onChange={(e) => setValue(e.target.value)} onBlur={() => finish(true)}
          onKeyDown={(e) => { if (e.key === "Enter") finish(true); if (e.key === "Escape") finish(false); }} />
      ) : (
        <span className="head-entry" title={onRename ? "Double-click to rename" : undefined} onDoubleClick={() => { if (onRename) { setValue(label); finished.current = false; setEditing(true); } }}>{label}</span>
      )}
      <span className="folder" title={project.path}>{project.path}</span>
      <span className="head-right">{children}</span>
    </header>
  );
}
