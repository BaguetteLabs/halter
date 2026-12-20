// Finds file paths in chat text (story 5.4). A path counts only when it is plain text that stays inside
// the project: no URL, no `..`, and a file name with a known extension.
const EXT = new Set("ts tsx js jsx mjs cjs json md mdx rs py css scss html toml yml yaml txt csv tsv png jpg jpeg gif svg webp lock sh zsh xml plist swift go rb php java kt c h cpp hpp sql env ini cfg conf log".split(" "));

/** The path relative to the project root, or null when the text is not a project file path. */
export function toRel(text: string, root: string): string | null {
  const t = text.trim().replace(/:\d+(:\d+)?$/, "");
  if (!/^[~\w@.\/\-]+$/.test(t) || t.includes("://")) return null;
  const rel = t.startsWith("/") ? (t.startsWith(root.replace(/\/$/, "") + "/") ? t.slice(root.replace(/\/$/, "").length + 1) : null) : t.replace(/^\.\//, "");
  if (!rel || rel.startsWith("~") || rel.split("/").some((p) => p === ".." || p === "")) return null;
  const ext = rel.split("/").pop()!.split(".").pop()!.toLowerCase();
  return rel.includes(".") && EXT.has(ext) && rel.split("/").pop()!.includes(".") ? rel : null;
}
