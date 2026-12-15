// Mirrors src-tauri/src/projects.rs.
export interface EntryRec { id: string; kind: "agent" | "terminal" | "files"; agent_kind: string | null; session_id: string | null }
export interface Project { id: string; path: string; name: string; entries: EntryRec[] }

export function findEntry(projects: Project[], entryId: string | null): { project: Project; entry: EntryRec } | null {
  for (const project of projects) {
    const entry = project.entries.find((e) => e.id === entryId);
    if (entry) return { project, entry };
  }
  return null;
}

/** What the sidebar calls an entry. Terminal and Files come with epics 7 and 8. */
export function entryLabel(e: EntryRec): string {
  return e.kind === "agent" ? "Agent" : e.kind === "terminal" ? "Terminal" : "Files";
}
