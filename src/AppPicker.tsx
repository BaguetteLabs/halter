import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

/** A combo box over the applications installed on this Mac. Type to filter, click to choose.
 *  The first row, "System default", clears the choice. */
export function AppPicker({ value, onPick }: { value: string; onPick: (app: string) => void }) {
  const [apps, setApps] = useState<string[] | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open && !apps) void invoke<string[]>("installed_apps").then(setApps).catch(() => setApps([])); }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  const shown = (apps ?? []).filter((a) => a.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 200);
  const rows = ["", ...shown]; // "" is the system default
  const choose = (app: string) => { setOpen(false); setQuery(""); onPick(app); };
  return (
    <div className="app-picker" ref={box}>
      <input
        value={open ? query : value}
        placeholder={open ? "Filter applications…" : "System default"}
        aria-label="Editor application" spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="off" role="combobox" aria-expanded={open}
        onFocus={() => { setOpen(true); setQuery(""); setCursor(0); }}
        onChange={(e) => { setQuery(e.target.value); setCursor(0); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(c + 1, rows.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
          else if (e.key === "Enter" && open) { e.preventDefault(); choose(rows[cursor] ?? ""); }
          else if (e.key === "Escape") { setOpen(false); e.currentTarget.blur(); }
        }}
      />
      {open && (
        <ul className="app-list" role="listbox">
          {rows.map((a, i) => (
            <li key={a || "default"} role="option" aria-selected={a === value} className={`${i === cursor ? "cur" : ""}${a === value ? " sel" : ""}`} onMouseEnter={() => setCursor(i)} onMouseDown={(e) => { e.preventDefault(); choose(a); }}>
              {a || "System default"}
            </li>
          ))}
          {apps && shown.length === 0 && <li className="none">No application matches.</li>}
          {!apps && <li className="none">Loading…</li>}
        </ul>
      )}
    </div>
  );
}
