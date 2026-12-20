// Sizes for the right-hand column of subagent panes (global, kept in localStorage).
export const PANE_MIN = 260;
export const PANE_DEFAULT = 360;
const KEY = "halter.paneWidth";

export const clampWidth = (w: number, windowWidth: number): number =>
  Math.round(Math.max(PANE_MIN, Math.min(w, Math.max(PANE_MIN, windowWidth * 0.7))));

export function savedWidth(): number {
  const n = Number(localStorage.getItem(KEY));
  return Number.isFinite(n) && n > 0 ? n : PANE_DEFAULT;
}
export function saveWidth(w: number): void {
  try { localStorage.setItem(KEY, String(w)); } catch { /* blocked storage: the width just resets next time */ }
}

/** Moves the border between pane `i` and `i + 1` by `delta` pixels. `weights` are shares of the column;
 *  `total` is the column's pixel height. No pane gets smaller than `min` pixels. */
export function dragBorder(weights: number[], i: number, delta: number, total: number, min = 80): number[] {
  if (i < 0 || i >= weights.length - 1 || total <= 0) return weights;
  const sum = weights.reduce((a, b) => a + b, 0);
  const px = (w: number) => (w / sum) * total;
  let a = px(weights[i]) + delta;
  let b = px(weights[i + 1]) - delta;
  if (a < min) { b -= min - a; a = min; }
  if (b < min) { a -= min - b; b = min; }
  if (a < min) return weights;
  const out = [...weights];
  out[i] = (a / total) * sum;
  out[i + 1] = (b / total) * sum;
  return out;
}
