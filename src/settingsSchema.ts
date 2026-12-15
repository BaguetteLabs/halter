// The settings the settings screen edits (story 8.3). Values match the approved schema in
// _bmad-output/initiative-halter/tickets/epic-agent-chat/storage-and-settings.md.
import { THEMES, THEME_LABELS } from "./theme";

export interface Field { key: string; label: string; options: { value: string; label: string }[] }

export const FIELDS: Field[] = [
  { key: "theme", label: "Theme", options: [{ value: "auto", label: "Follow the system" }, ...THEMES.map((t) => ({ value: t, label: THEME_LABELS[t] }))] },
  { key: "density", label: "Density", options: [{ value: "compact", label: "Compact" }, { value: "comfortable", label: "Comfortable" }] },
  { key: "chat_width", label: "Chat width", options: [{ value: "full", label: "Full width" }, { value: "column", label: "Reading column" }] },
  { key: "subagent_panes", label: "Subagent panes", options: [{ value: "hidden", label: "Hidden" }, { value: "click", label: "Open on click" }, { value: "auto", label: "Open by themselves" }] },
  { key: "thinking", label: "Thinking", options: [{ value: "hidden", label: "Hidden" }, { value: "timer", label: "Timer row" }, { value: "expanded", label: "Expanded" }] },
  { key: "send_key", label: "Send with", options: [{ value: "return", label: "Return (Shift+Return for a new line)" }, { value: "cmd_return", label: "⌘Return (Return for a new line)" }] },
];

/** A value the file holds that the screen does not list is shown as it is, never hidden. */
export function optionsFor(field: Field, current: string): Field["options"] {
  return field.options.some((o) => o.value === current) ? field.options : [{ value: current, label: current }, ...field.options];
}
