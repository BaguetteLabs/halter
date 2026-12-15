import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { Avatar, useIdentity } from "./Avatar";
import type { Project } from "./projects";

/** The "Customize…" dialog: name, color and logo of a project. */
export function Customize({ project, onSave, onReset, onClose }: {
  project: Project;
  onSave: (v: { name: string; color: string; logo: string | null }) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const identity = useIdentity(project);
  const [name, setName] = useState(project.name);
  const [color, setColor] = useState(identity.color);
  const [logo, setLogo] = useState<string | null>(project.logo);
  async function chooseLogo() {
    const f = await open({ multiple: false, filters: [{ name: "Images", extensions: ["png", "svg", "ico", "jpg", "jpeg", "webp"] }] });
    if (typeof f === "string") setLogo(f);
  }
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="settings" role="dialog" aria-label="Customize project" onMouseDown={(e) => e.stopPropagation()}>
        <div className="settings-head"><b>Customize {project.name}</b><button onClick={onClose} aria-label="Close">×</button></div>
        <div className="customize-preview"><Avatar project={{ ...project, name, color, logo }} size={36} /><span>{name}</span></div>
        <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></label>
        <label className="field"><span>Color</span><input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></label>
        <div className="field"><span>Logo</span><span><button onClick={() => void chooseLogo()}>Choose an image…</button>{logo && <button onClick={() => setLogo(null)}>Use the project's own</button>}</span></div>
        <div className="customize-actions">
          <button onClick={onReset}>Reset to automatic</button>
          <button className="primary" onClick={() => onSave({ name, color, logo })}>Save</button>
        </div>
      </div>
    </div>
  );
}
