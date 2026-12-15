// Picks the theme to show (stories 8.1 and 8.2). `auto` follows the system appearance. A theme name
// Halter does not know falls back to the system choice. The colors live in styles.css, one block
// per theme, all on the same variables.
export const THEMES = [
  "halter-dark", "halter-light", "one-dark", "dracula", "solarized-dark", "solarized-light",
  "nord", "gruvbox-dark", "tokyo-night", "catppuccin-mocha", "github-light",
] as const;
export type ThemeId = (typeof THEMES)[number];

export const THEME_LABELS: Record<ThemeId, string> = {
  "halter-dark": "Halter Dark", "halter-light": "Halter Light", "one-dark": "One Dark", dracula: "Dracula",
  "solarized-dark": "Solarized Dark", "solarized-light": "Solarized Light", nord: "Nord", "gruvbox-dark": "Gruvbox Dark",
  "tokyo-night": "Tokyo Night", "catppuccin-mocha": "Catppuccin Mocha", "github-light": "GitHub Light",
};

export function resolveTheme(setting: string, systemDark: boolean): ThemeId {
  if ((THEMES as readonly string[]).includes(setting)) return setting as ThemeId;
  return systemDark ? "halter-dark" : "halter-light";
}
