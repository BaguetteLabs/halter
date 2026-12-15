import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { CodeView } from "./CodeView";
import { Markdown } from "./markdown";
import { formatSize, isMarkdown, langOf } from "./lang";

interface Node { name: string; rel: string; is_dir: boolean }
interface View { kind: "text" | "binary"; text: string; size: number; truncated: boolean }

function Branch({ root, rel, depth, open, onOpen }: { root: string; rel: string; depth: number; open: string | null; onOpen: (rel: string) => void }) {
  const [nodes, setNodes] = useState<Node[] | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  useEffect(() => { void invoke<Node[]>("files_tree", { path: root, rel }).then(setNodes).catch(() => setNodes([])); }, [root, rel]);
  if (!nodes) return null;
  return (
    <ul className="tree">
      {nodes.map((n) => (
        <li key={n.rel}>
          <div className={`node${n.rel === open ? " on" : ""}`} style={{ paddingLeft: 8 + depth * 14 }} onClick={() => (n.is_dir ? setExpanded({ ...expanded, [n.rel]: !expanded[n.rel] }) : onOpen(n.rel))}>
            <span className="caret">{n.is_dir ? (expanded[n.rel] ? "▾" : "▸") : ""}</span>{n.name}
          </div>
          {n.is_dir && expanded[n.rel] && <Branch root={root} rel={n.rel} depth={depth + 1} open={open} onOpen={onOpen} />}
        </li>
      ))}
    </ul>
  );
}

/** The Files entry: a tree on the left, a read-only viewer on the right (story 5.1). */
export function FilesView({ cwd }: { cwd: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState(true);

  useEffect(() => {
    if (!open) return;
    setView(null);
    setError(null);
    void invoke<View>("file_read", { path: cwd, rel: open }).then(setView).catch((e) => setError((e as { message?: string }).message ?? String(e)));
  }, [open, cwd]);

  return (
    <div className="files">
      <div className="files-tree"><Branch root={cwd} rel="" depth={0} open={open} onOpen={setOpen} /></div>
      <div className="files-view">
        {!open && <p className="empty">Choose a file in the tree.</p>}
        {open && (
          <div className="view-head">
            <b>{open}</b>
            {view && <span className="sub-meta">{formatSize(view.size)}{view.truncated ? " · showing the start" : ""}</span>}
            {view && view.kind === "text" && isMarkdown(open) && <button onClick={() => setPreview(!preview)}>{preview ? "Raw" : "Preview"}</button>}
          </div>
        )}
        {error && <p className="empty">{error}</p>}
        {view?.kind === "binary" && <p className="empty">Binary file ({formatSize(view.size)}).</p>}
        {view?.kind === "text" && open && (isMarkdown(open) && preview ? <div className="md-preview"><Markdown text={view.text} /></div> : <CodeView text={view.text} lang={langOf(open)} />)}
      </div>
    </div>
  );
}
