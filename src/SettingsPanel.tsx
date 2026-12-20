import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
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
  const [sync, setSync] = useState<{ enabled: boolean; available: boolean; message: string | null } | null>(null);
  const [ask, setAsk] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const refresh = () => void invoke<typeof sync>("sync_status").then(setSync);
  useEffect(refresh, []);
  async function toggle(enabled: boolean, useRemote = false) {
    setSyncError(null);
    try {
      const r = await invoke<string>("sync_set", { enabled, useRemote });
      setAsk(r === "remote_exists");
    } catch (err) { setSyncError(String(err)); }
    refresh();
  }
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
        <label className="field">
          <span>Editor for "Open in editor"</span>
          <input className="text-setting" defaultValue={values.editor ?? ""} placeholder="System default (or e.g. Visual Studio Code, Cursor)" spellCheck={false}
            onBlur={(e) => { if (e.target.value !== (values.editor ?? "")) onChange("editor", e.target.value); }}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
        </label>
        <label className="field">
          <span>Sync settings with iCloud</span>
          <input type="checkbox" checked={!!sync?.enabled} disabled={!sync || (!sync.available && !sync.enabled)} onChange={(e) => void toggle(e.target.checked)} />
        </label>
        {sync && !sync.available && <p className="settings-note">{sync.message}</p>}
        {ask && (
          <p className="settings-note" role="alert">
            iCloud already holds settings from another Mac. Use them? This Mac's file is kept as settings.local-backup.json.{" "}
            <button onClick={() => void toggle(true, true).then(() => setAsk(false))}>Use the iCloud settings</button>{" "}
            <button onClick={() => setAsk(false)}>Cancel</button>
          </p>
        )}
        {syncError && <p className="settings-error">{syncError}</p>}
        {error && <p className="settings-error">{error}</p>}
        <p className="settings-note">Saved in settings.json. You can also edit that file by hand.</p>
      </div>
    </div>
  );
}
