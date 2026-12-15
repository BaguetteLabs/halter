// Which language a file is, from its name (story 5.1). Only the name is used, never the content.
export type Lang = "javascript" | "typescript" | "tsx" | "jsx" | "json" | "markdown" | "css" | "html" | "rust" | "python" | "xml" | "text";

const BY_EXT: Record<string, Lang> = {
  js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "jsx", ts: "typescript", tsx: "tsx",
  json: "json", jsonc: "json", md: "markdown", markdown: "markdown", css: "css", html: "html", htm: "html",
  rs: "rust", py: "python", xml: "xml", svg: "xml", plist: "xml", xsd: "xml",
};

export function langOf(path: string): Lang {
  const name = path.split("/").pop() ?? path;
  if (name === "package.json" || name.endsWith(".json")) return "json";
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  return BY_EXT[ext] ?? "text";
}

export const isMarkdown = (path: string) => langOf(path) === "markdown";

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
