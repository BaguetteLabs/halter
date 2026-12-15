import { useEffect } from "react";
import { FIELDS, optionsFor } from "./settingsSchema";

/** The settings screen (`⌘,`). Each change is written to settings.json and applies live. */
export function SettingsPanel({ values, onChange, onClose, error }: {
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onClose: () => void;
  error: string | null;
}) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="settings" role="dialog" aria-label="Settings" onMouseDown={(e) => e.stopPropagation()}>
        <div className="settings-head"><b>Settings</b><button onClick={onClose} aria-label="Close settings">×</button></div>
        {FIELDS.map((f) => (
          <label key={f.key} className="field">
            <span>{f.label}</span>
            <select value={values[f.key] ?? ""} onChange={(e) => onChange(f.key, e.target.value)}>
              {optionsFor(f, values[f.key] ?? "").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        ))}
        {error && <p className="settings-error">{error}</p>}
        <p className="settings-note">Saved in settings.json. You can also edit that file by hand.</p>
      </div>
    </div>
  );
}
