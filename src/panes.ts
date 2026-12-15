// When the subagent pane opens (story 6.4). Setting `subagent_panes`: hidden, click (default) or auto.
export type PaneMode = "hidden" | "click" | "auto";

/** A click on a subagent row: hidden mode never opens a pane; clicking the open one closes it. */
export function paneAfterClick(mode: PaneMode, open: string | null, clicked: string | null): string | null {
  if (mode === "hidden" || !clicked) return open;
  return open === clicked ? null : clicked;
}

/** A subagent started: only auto mode opens the pane, and only if none is open. */
export function paneAfterStart(mode: PaneMode, open: string | null, started: string | null): string | null {
  return mode === "auto" && started && !open ? started : open;
}
