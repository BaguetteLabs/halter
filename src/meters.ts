// Status bar meters (stories 7.2, 7.3). Utilization is 0 to 100 everywhere in the UI.
import type { LimitWindow } from "./agent";

export type Severity = "ok" | "warn" | "critical";

export const severity = (percent: number): Severity => (percent >= 90 ? "critical" : percent >= 70 ? "warn" : "ok");

export const clampPercent = (n: number) => Math.max(0, Math.min(100, Number.isFinite(n) ? n : 0));

export function contextPercent(used: number, max: number): number | null {
  return max > 0 ? clampPercent((used / max) * 100) : null;
}

/** The reset time as text, from an ISO date or from epoch seconds. */
export function resetText(resetsAt: string | null, now = Date.now()): string | null {
  if (!resetsAt) return null;
  const t = /^\d+$/.test(resetsAt) ? Number(resetsAt) * 1000 : Date.parse(resetsAt);
  if (!Number.isFinite(t)) return null;
  const mins = Math.round((t - now) / 60000);
  if (mins <= 0) return "resets now";
  if (mins < 60) return `resets in ${mins} min`;
  if (mins < 48 * 60) return `resets in ${Math.round(mins / 60)} h`;
  return `resets in ${Math.round(mins / 1440)} days`;
}

/** Latest value per window name; a later report replaces an earlier one. */
export function mergeWindows(old: LimitWindow[], next: LimitWindow[]): LimitWindow[] {
  const byName = new Map(old.map((w) => [w.name, w]));
  for (const w of next) byName.set(w.name, { ...byName.get(w.name), ...w, resets_at: w.resets_at ?? byName.get(w.name)?.resets_at ?? null });
  const order = ["5h", "Week"];
  return [...byName.values()].sort((a, b) => (order.indexOf(a.name) + 1 || 99) - (order.indexOf(b.name) + 1 || 99));
}
