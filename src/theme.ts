// Picks the theme to show (story 8.1). `auto` follows the system appearance. A theme name Halter
// does not know yet (the other nine arrive with later stories) falls back to the system choice.
export const THEMES = ["halter-dark", "halter-light"] as const;
export type ThemeId = (typeof THEMES)[number];

export function resolveTheme(setting: string, systemDark: boolean): ThemeId {
  if ((THEMES as readonly string[]).includes(setting)) return setting as ThemeId;
  return systemDark ? "halter-dark" : "halter-light";
}
