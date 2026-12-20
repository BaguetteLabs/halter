// When subagent panes open (story 6.4). Setting `subagent_panes`: hidden, click (default) or auto.
// Several panes can be open; they stack in the right column, newest last, at most MAX_PANES.
export type PaneMode = "hidden" | "click" | "auto";
export const MAX_PANES = 4;

const capped = (open: string[]): string[] => open.slice(-MAX_PANES);

/** A click on a subagent row: hidden mode never opens a pane; clicking an open row closes its pane. */
export function paneAfterClick(mode: PaneMode, open: string[], clicked: string | null): string[] {
  if (mode === "hidden" || !clicked) return open;
  return open.includes(clicked) ? open.filter((id) => id !== clicked) : capped([...open, clicked]);
}

/** A subagent started: only auto mode opens a pane, one for each subagent. */
export function paneAfterStart(mode: PaneMode, open: string[], started: string | null): string[] {
  return mode === "auto" && started && !open.includes(started) ? capped([...open, started]) : open;
}
