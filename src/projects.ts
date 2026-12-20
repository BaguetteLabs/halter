// Mirrors src-tauri/src/projects.rs.
export interface EntryRec { id: string; kind: "agent" | "terminal" | "files"; agent_kind: string | null; session_id: string | null; name?: string | null }
export interface Project { id: string; path: string; name: string; entries: EntryRec[]; color: string | null; logo: string | null }

export function findEntry(projects: Project[], entryId: string | null): { project: Project; entry: EntryRec } | null {
  for (const project of projects) {
    const entry = project.entries.find((e) => e.id === entryId);
    if (entry) return { project, entry };
  }
  return null;
}

/** What the sidebar calls an entry. Terminal and Files come with epics 7 and 8. */
export function entryLabel(e: EntryRec, project?: Project): string {
  if (e.name) return e.name;
  const base = e.kind === "agent" ? "Agent" : e.kind === "terminal" ? "Terminal" : "Files";
  const same = project?.entries.filter((x) => x.kind === e.kind) ?? [];
  return same.length > 1 ? `${base} ${same.findIndex((x) => x.id === e.id) + 1}` : base;
}
