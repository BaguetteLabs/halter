// Small icons for the file tree, in the spirit of an editor's explorer. Folders get a folder shape, tinted
// for well-known names. Files get a colored badge with the language's short label, or a glyph.
import type { ReactElement } from "react";

interface Badge { label?: string; color: string; glyph?: "image" | "lock" | "git" | "braces" | "doc" | "shell" | "db" | "archive" | "font" | "media" }

const BY_EXT: Record<string, Badge> = {
  ts: { label: "TS", color: "#3178c6" }, tsx: { label: "TX", color: "#3178c6" }, mts: { label: "TS", color: "#3178c6" },
  js: { label: "JS", color: "#e8c200" }, jsx: { label: "JX", color: "#e8c200" }, mjs: { label: "JS", color: "#e8c200" }, cjs: { label: "JS", color: "#e8c200" },
  php: { label: "php", color: "#7a86b8" }, py: { label: "Py", color: "#3b7bbf" }, rs: { label: "Rs", color: "#c9663a" }, go: { label: "Go", color: "#2aa5c8" },
  rb: { label: "Rb", color: "#cc342d" }, java: { label: "Jv", color: "#d2691e" }, kt: { label: "Kt", color: "#8f5be8" }, swift: { label: "Sw", color: "#f05138" },
  c: { label: "C", color: "#5a7fb5" }, h: { label: "H", color: "#8a6fc0" }, cpp: { label: "C+", color: "#5a7fb5" }, cs: { label: "C#", color: "#6a4fb5" },
  html: { label: "<>", color: "#e5702b" }, htm: { label: "<>", color: "#e5702b" }, vue: { label: "Vu", color: "#41b883" }, svelte: { label: "Sv", color: "#ff3e00" },
  css: { label: "#", color: "#4a8fd8" }, scss: { label: "Sc", color: "#d0649a" }, less: { label: "Ls", color: "#3f6ca8" },
  json: { glyph: "braces", color: "#d4b106" }, jsonc: { glyph: "braces", color: "#d4b106" }, json5: { glyph: "braces", color: "#d4b106" },
  yml: { label: "Y", color: "#cb4b57" }, yaml: { label: "Y", color: "#cb4b57" }, toml: { label: "T", color: "#9c5b3a" }, ini: { label: "ini", color: "#8a8f98" },
  md: { label: "M↓", color: "#4a90c2" }, mdx: { label: "M↓", color: "#4a90c2" }, txt: { glyph: "doc", color: "#8a8f98" }, rtf: { glyph: "doc", color: "#8a8f98" },
  csv: { label: "CSV", color: "#3f9f5f" }, tsv: { label: "TSV", color: "#3f9f5f" }, xml: { label: "<>", color: "#d08a2a" }, svg: { glyph: "image", color: "#e6a000" },
  sh: { glyph: "shell", color: "#4caf50" }, zsh: { glyph: "shell", color: "#4caf50" }, bash: { glyph: "shell", color: "#4caf50" }, fish: { glyph: "shell", color: "#4caf50" },
  sql: { glyph: "db", color: "#d99a2b" }, sqlite: { glyph: "db", color: "#d99a2b" }, db: { glyph: "db", color: "#d99a2b" },
  png: { glyph: "image", color: "#3fa7a0" }, jpg: { glyph: "image", color: "#3fa7a0" }, jpeg: { glyph: "image", color: "#3fa7a0" }, gif: { glyph: "image", color: "#3fa7a0" },
  webp: { glyph: "image", color: "#3fa7a0" }, ico: { glyph: "image", color: "#3fa7a0" }, icns: { glyph: "image", color: "#3fa7a0" }, heic: { glyph: "image", color: "#3fa7a0" },
  mp3: { glyph: "media", color: "#a05bc8" }, wav: { glyph: "media", color: "#a05bc8" }, mp4: { glyph: "media", color: "#a05bc8" }, mov: { glyph: "media", color: "#a05bc8" },
  zip: { glyph: "archive", color: "#b08a4a" }, gz: { glyph: "archive", color: "#b08a4a" }, tar: { glyph: "archive", color: "#b08a4a" }, dmg: { glyph: "archive", color: "#b08a4a" },
  woff: { glyph: "font", color: "#c05a5a" }, woff2: { glyph: "font", color: "#c05a5a" }, ttf: { glyph: "font", color: "#c05a5a" }, otf: { glyph: "font", color: "#c05a5a" },
  lock: { glyph: "lock", color: "#8a8f98" }, pdf: { label: "PDF", color: "#d04545" }, env: { label: "ENV", color: "#c9a400" },
};

const BY_NAME: Record<string, Badge> = {
  "package.json": { label: "npm", color: "#cb3837" }, "pnpm-lock.yaml": { glyph: "lock", color: "#f69220" }, "package-lock.json": { glyph: "lock", color: "#cb3837" },
  "composer.json": { label: "cmp", color: "#8a6b4a" }, "composer.lock": { glyph: "lock", color: "#8a6b4a" }, "cargo.toml": { label: "Rs", color: "#c9663a" }, "cargo.lock": { glyph: "lock", color: "#c9663a" },
  ".gitignore": { glyph: "git", color: "#e8643c" }, ".gitattributes": { glyph: "git", color: "#e8643c" }, ".gitmodules": { glyph: "git", color: "#e8643c" },
  "claude.md": { label: "✳", color: "#d97757" }, "agents.md": { label: "AI", color: "#8a8f98" }, "readme.md": { label: "i", color: "#4a90c2" },
  "dockerfile": { label: "Dk", color: "#2f8fd8" }, "makefile": { label: "Mk", color: "#8a8f98" }, "license": { glyph: "doc", color: "#c9a400" },
  ".env": { label: "ENV", color: "#c9a400" }, ".env.example": { label: "ENV", color: "#c9a400" }, "halter.json": { label: "H", color: "#e8943c" },
  "tsconfig.json": { label: "TS", color: "#3178c6" }, "vite.config.ts": { label: "Vi", color: "#8f5be8" }, ".editorconfig": { label: "EC", color: "#8a8f98" },
};

const FOLDER_COLOR: Record<string, string> = {
  src: "#4caf50", app: "#4caf50", lib: "#4caf50", components: "#4a90c2", test: "#d0505a", tests: "#d0505a", __tests__: "#d0505a", spec: "#d0505a",
  docs: "#4a90c2", doc: "#4a90c2", public: "#3fa7a0", static: "#3fa7a0", assets: "#3fa7a0", images: "#3fa7a0", node_modules: "#7a9a5a", vendor: "#9a8a6a",
  dist: "#c9a400", build: "#c9a400", target: "#c9a400", config: "#8a8f98", scripts: "#4caf50", ".github": "#8a8f98", ".git": "#e8643c", ".claude": "#d97757",
};

export function badgeFor(name: string): Badge | null {
  const lower = name.toLowerCase();
  if (BY_NAME[lower]) return BY_NAME[lower];
  if (lower.startsWith(".env")) return BY_EXT.env;
  const dot = lower.lastIndexOf(".");
  return dot >= 0 ? BY_EXT[lower.slice(dot + 1)] ?? null : null;
}

const GLYPHS: Record<NonNullable<Badge["glyph"]>, ReactElement> = {
  image: <path d="M3.5 11.5l3-3.5 2 2 1.5-1.5 2.5 3zM5.5 5.2a1 1 0 100 2 1 1 0 000-2z" fill="#fff" />,
  lock: <path d="M5.5 7V6a2.5 2.5 0 015 0v1h.5v4.5h-6V7zm1.2 0h2.6V6a1.3 1.3 0 00-2.6 0z" fill="#fff" />,
  git: <path d="M8 3.2l4.8 4.8L8 12.8 3.2 8z M8 6.2a.9.9 0 100 1.8.9.9 0 000-1.8z" fill="#fff" />,
  braces: <path d="M6.2 4c-1 0-1.4.5-1.4 1.4v1c0 .5-.3.8-.8.8v.8c.5 0 .8.3.8.8v1c0 .9.4 1.4 1.4 1.4v-.8c-.4 0-.6-.2-.6-.7V8.800c0-.5-.3-.8-.7-1 .4-.2.7-.5.7-1V5.500c0-.5.2-.7.6-.7zm3.600 0v.8c.4 0 .6.2.6.7v1.300c0 .5.3.8.7 1-.4.2-.7.5-.7 1v1.300c0 .5-.2.7-.6.7v.8c1 0 1.400-.5 1.400-1.400v-1c0-.5.3-.8.8-.8V7.400c-.5 0-.8-.3-.8-.8v-1C11.200 4.500 10.800 4 9.800 4z" fill="#fff" />,
  doc: <path d="M4.5 5h7v1h-7zm0 2h7v1h-7zm0 2h5v1h-5z" fill="#fff" />,
  shell: <path d="M4 5.200l3 2.800-3 2.800v-1.400l1.500-1.400L4 6.600zM8 10h4v1H8z" fill="#fff" />,
  db: <path d="M8 4c-2.200 0-4 .7-4 1.600v4.800C4 11.300 5.800 12 8 12s4-.7 4-1.600V5.600C12 4.700 10.200 4 8 4zm0 1c1.700 0 2.800.4 2.800.6S9.700 6.200 8 6.200 5.200 5.800 5.200 5.600 6.300 5 8 5z" fill="#fff" />,
  archive: <path d="M7 3.500h2v1H7zm0 1.500h2v1H7zm0 1.500h2v1H7zM6.500 8h3v3.500h-3z" fill="#fff" />,
  font: <path d="M5 11.500l2.600-7h.8l2.600 7h-1.200l-.6-1.700H6.800l-.6 1.700zm2.100-2.700h1.800L8 6.300z" fill="#fff" />,
  media: <path d="M6 4.800v6.400l5-3.200z" fill="#fff" />,
};

export function FileIcon({ name }: { name: string }) {
  const b = badgeFor(name);
  if (!b) return (
    <svg className="ficon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2h5.500L12 4.500V14H4z" fill="none" stroke="#8a8f98" strokeWidth="1.1" strokeLinejoin="round" /><path d="M9.500 2v2.500H12" fill="none" stroke="#8a8f98" strokeWidth="1.1" /></svg>
  );
  return (
    <svg className="ficon" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1.5" y="1.5" width="13" height="13" rx="3" fill={b.color} />
      {b.glyph ? GLYPHS[b.glyph] : <text x="8" y="10.8" textAnchor="middle" fontSize={(b.label?.length ?? 1) > 2 ? 5.6 : 7} fontWeight="700" fill="#fff" fontFamily="ui-sans-serif, system-ui, sans-serif">{b.label}</text>}
    </svg>
  );
}

export function FolderIcon({ name, open }: { name: string; open: boolean }) {
  const c = FOLDER_COLOR[name.toLowerCase()] ?? "#c9a45a";
  return (
    <svg className="ficon" viewBox="0 0 16 16" aria-hidden="true">
      {open
        ? <path d="M1.500 4.200c0-.7.5-1.200 1.200-1.200h3.100l1.200 1.400h5.300c.7 0 1.200.5 1.200 1.200V6H3.600L1.500 12z M3 7h11.800l-2.100 5.500c-.1.300-.4.500-.8.500H2.700c-.4 0-.7-.4-.5-.8z" fill={c} />
        : <path d="M1.500 4.200c0-.7.5-1.200 1.200-1.200h3.100l1.200 1.400h6.300c.7 0 1.200.5 1.200 1.200v6.200c0 .7-.5 1.200-1.200 1.200H2.700c-.7 0-1.200-.5-1.200-1.200z" fill={c} />}
    </svg>
  );
}
