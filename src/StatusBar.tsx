import type { LimitWindow } from "./agent";
import type { ChangedFile } from "./changed";
import { clampPercent, contextPercent, resetText, severity } from "./meters";

function Ring({ percent, title }: { percent: number | null; title: string }) {
  const r = 7, c = 2 * Math.PI * r;
  const p = percent ?? 0;
  return (
    <span className={`ring ${percent === null ? "none" : severity(p)}`} title={title}>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r={r} className="track" />
        <circle cx="9" cy="9" r={r} className="arc" strokeDasharray={`${(p / 100) * c} ${c}`} transform="rotate(-90 9 9)" />
      </svg>
      {percent === null ? "–" : `${Math.round(p)}%`}
    </span>
  );
}

export function StatusBar({ git, changed, context, windows, now }: {
  changed: ChangedFile[];
  git: { branch: string; changed: number } | null;
  context: { used: number; max: number } | null;
  windows: LimitWindow[];
  now: number;
}) {
  const pct = context ? contextPercent(context.used, context.max) : null;
  return (
    <div className="status">
      {git && <><span title="Git branch">⎇ {git.branch}</span><span>{git.changed === 0 ? "clean" : `${git.changed} changed`}</span></>}
      {changed.length > 0 && (
        <span title={`${changed[0].agent} changed:\n${changed.slice(0, 20).map((f) => f.path).join("\n")}`}>
          {changed[0].agent}: {changed.length} file{changed.length === 1 ? "" : "s"} changed
        </span>
      )}
      <span className="spacer" />
      <span className="meter">
        Context{" "}
        <Ring percent={pct} title={context && pct !== null ? `Context: ${context.used.toLocaleString()} of ${context.max.toLocaleString()} tokens` : "Context: not known yet"} />
      </span>
      {windows.length === 0 ? <span className="meter" title="Usage is not available">Usage –</span> : windows.map((w) => (
        <span key={w.name} className={`meter ${severity(w.utilization)}`} title={`${w.name}: ${Math.round(w.utilization)}% used${resetText(w.resets_at, now) ? `, ${resetText(w.resets_at, now)}` : ""}`}>
          {w.name} {Math.round(clampPercent(w.utilization))}%
        </span>
      ))}
    </div>
  );
}
