// Dots in the file tree (story 7.5). A file is marked when anything changed it since Halter started
// (kept in memory only). The tooltip names the agent when its own edit calls match the path.
export interface Mark { at: number; who: string | null }

export function mergeTouched(old: Record<string, number>, rels: string[], at: number): Record<string, number> {
  const next = { ...old };
  for (const r of rels) next[r] = at;
  return next;
}

/** The mark for a file, or for a folder when something inside it changed. */
export function markFor(rel: string, isDir: boolean, marks: Record<string, Mark>): Mark | null {
  if (!isDir) return marks[rel] ?? null;
  let best: Mark | null = null;
  for (const [k, m] of Object.entries(marks)) if (k.startsWith(rel + "/") && (!best || m.at > best.at)) best = m;
  return best;
}

export function withAgents(touched: Record<string, number>, agentEdits: { path: string; agent: string }[], root: string): Record<string, Mark> {
  const out: Record<string, Mark> = {};
  for (const [rel, at] of Object.entries(touched)) {
    const hit = agentEdits.find((e) => e.path === `${root.replace(/\/$/, "")}/${rel}` || e.path === rel);
    out[rel] = { at, who: hit?.agent ?? null };
  }
  return out;
}

export function tip(m: Mark): string {
  const t = new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return m.who ? `Changed by ${m.who} · ${t}` : `Changed on disk, not by an agent in Halter · ${t}`;
}
