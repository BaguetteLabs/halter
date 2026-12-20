import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { CodeView } from "./CodeView";
import { Markdown } from "./markdown";
import { formatSize, isMarkdown, langOf } from "./lang";
import { markFor, tip, type Mark } from "./marks";
import { MAX_ROWS, delimiterFor, parseCsv } from "./csv";

interface Node { name: string; rel: string; is_dir: boolean }
interface View { kind: "text" | "binary" | "image" | "large"; text: string; size: number; truncated: boolean; media_type: string | null; data: string | null }

interface Chunk { text: string; first: number }
const linesIn = (t: string) => (t === "" ? 0 : t.split("\n").length - (t.endsWith("\n") ? 1 : 0));

/** Plain text read in chunks as the user scrolls, for files above the size limit (stories 5.6 and 9.x).
 *  Line numbers are true: after a jump the core counts the lines before the new start. */
function BigText({ cwd, rel, size }: { cwd: string; rel: string; size: number }) {
  const [chunks, setChunks] = useState<Chunk[]>([]);
  const next = useRef<number | null>(0);
  const busy = useRef(false);
  const gen = useRef(0);
  const last = useRef<Chunk | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const MAX_CHUNKS = 64;
  const more = async () => {
    if (busy.current || next.current === null || chunks.length >= MAX_CHUNKS) return;
    busy.current = true;
    const mine = gen.current;
    const c = await invoke<{ text: string; start: number; next: number | null }>("file_chunk", { path: cwd, rel, offset: next.current }).catch(() => null);
    if (!c || mine !== gen.current) { if (mine === gen.current) busy.current = false; return; }
    const prev = last.current;
    const first = prev ? prev.first + linesIn(prev.text) : c.start === 0 ? 0 : await invoke<number>("file_lines_before", { path: cwd, rel, offset: c.start }).catch(() => 0);
    if (mine !== gen.current) return; // a jump happened while this chunk loaded
    busy.current = false;
    next.current = c.next;
    last.current = { text: c.text, first };
    setChunks((old) => [...old, last.current!]);
  };
  const jump = (pct: number) => {
    gen.current++;
    busy.current = false;
    last.current = null;
    next.current = Math.floor((size * pct) / 100);
    setChunks([]);
    host.current?.scrollTo(0, 0);
    void more();
  };
  useEffect(() => { jump(0); }, [cwd, rel]);
  useEffect(() => {
    // A short first chunk can leave the pane unfilled, so keep loading until it scrolls.
    const el = host.current;
    if (el && el.scrollHeight <= el.clientHeight + 40) void more();
  }, [chunks]);
  return (
    <div className="big">
      <div className="big-bar">
        <span>Large file: shown as plain text, loaded as you scroll.</span>
        <label>Jump to <input type="range" min={0} max={99} defaultValue={0} aria-label="Position in the file" onChange={(e) => jump(Number(e.target.value))} /></label>
      </div>
      <div className="big-text" ref={host} onScroll={(e) => { const el = e.currentTarget; if (el.scrollTop + el.clientHeight > el.scrollHeight - 400) void more(); }}>
        {chunks.map((c, i) => (
          <div className="big-chunk" key={i}>
            <pre className="gutter" aria-hidden="true">{Array.from({ length: linesIn(c.text) }, (_, n) => c.first + n + 1).join("\n")}</pre>
            <pre>{c.text}</pre>
          </div>
        ))}
        {next.current === null && <p className="empty">End of file.</p>}
        {chunks.length >= MAX_CHUNKS && <p className="empty">Use the slider to jump further.</p>}
      </div>
    </div>
  );
}

function Table({ text, delim }: { text: string; delim: string }) {
  const rows = parseCsv(text, delim);
  const shown = rows.slice(0, MAX_ROWS + 1);
  const [head, ...body] = shown;
  return (
    <div className="csv">
      <table>
        <thead><tr>{head?.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{body.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} title={c}>{c}</td>)}</tr>)}</tbody>
      </table>
      {rows.length > shown.length && <p className="empty">Showing the first {MAX_ROWS} rows.</p>}
    </div>
  );
}

function Branch({ root, rel, depth, open, onOpen, marks, reveal, version }: { root: string; rel: string; depth: number; open: string | null; onOpen: (rel: string) => void; marks: Record<string, Mark>; reveal: string | null; version: number }) {
  const [nodes, setNodes] = useState<Node[] | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  // The list is read again whenever the watcher reports a change, so new files show up at once.
  useEffect(() => { void invoke<Node[]>("files_tree", { path: root, rel }).then(setNodes).catch(() => setNodes([])); }, [root, rel, version]);
  // A file opened from the chat opens the folders on its way, so its place in the tree shows.
  useEffect(() => {
    if (!reveal || !nodes) return;
    const open = nodes.filter((n) => n.is_dir && reveal.startsWith(n.rel + "/")).map((n) => n.rel);
    if (open.length > 0) setExpanded((old) => ({ ...old, ...Object.fromEntries(open.map((r) => [r, true])) }));
  }, [reveal, nodes]);
  if (!nodes) return null;
  return (
    <ul className="tree">
      {nodes.map((n) => (
        <li key={n.rel}>
          <div ref={(el) => { if (el && reveal === n.rel && el.dataset.revealed !== reveal) { el.dataset.revealed = reveal; el.scrollIntoView({ block: "nearest" }); } }} className={`node${n.rel === open ? " on" : ""}`} style={{ paddingLeft: 8 + depth * 14 }} onClick={() => (n.is_dir ? setExpanded({ ...expanded, [n.rel]: !expanded[n.rel] }) : onOpen(n.rel))}>
            <span className="caret">{n.is_dir ? (expanded[n.rel] ? "▾" : "▸") : ""}</span>{n.name}{(() => { const m = markFor(n.rel, n.is_dir, marks); return m ? <span className="change-dot" data-tip={tip(m)} aria-label={tip(m)} /> : null; })()}
          </div>
          {n.is_dir && expanded[n.rel] && <Branch root={root} rel={n.rel} depth={depth + 1} open={open} onOpen={onOpen} marks={marks} reveal={reveal} version={version} />}
        </li>
      ))}
    </ul>
  );
}

/** The Files entry: a tree on the left, a read-only viewer on the right (story 5.1). */
export function FilesView({ cwd, request, marks, onRequestHandled }: { cwd: string; request?: { rel: string; n: number } | null; marks?: Record<string, Mark>; onRequestHandled?: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState(true);
  const [asText, setAsText] = useState(false);
  const [reveal, setReveal] = useState<string | null>(null);
  const version = Object.values(marks ?? {}).reduce((sum, m) => sum + m.at, 0);
  const pane = useRef<HTMLDivElement>(null);
  // Raw and Preview keep the reading position: the share scrolled is carried over (story 5.3).
  const scroller = () => pane.current?.querySelector<HTMLElement>(".md-preview, .cm-scroller") ?? null;
  const toggleMarkdown = () => {
    const el = scroller();
    const share = el && el.scrollHeight > el.clientHeight ? el.scrollTop / (el.scrollHeight - el.clientHeight) : 0;
    setPreview(!preview);
    requestAnimationFrame(() => requestAnimationFrame(() => { const n = scroller(); if (n) n.scrollTop = share * (n.scrollHeight - n.clientHeight); }));
  };
  useEffect(() => { if (request) { setOpen(request.rel); setReveal(request.rel); onRequestHandled?.(); }
    // The folders open once. After that the tree is the user's again.
    const t = request ? setTimeout(() => setReveal(null), 2500) : undefined;
    return () => { if (t) clearTimeout(t); }; }, [request]);

  useEffect(() => {
    if (!open) return;
    setView(null);
    setError(null);
    setAsText(false);
    let stale = false;
    void invoke<View>("file_read", { path: cwd, rel: open }).then((v) => { if (!stale) setView(v); }).catch((e) => { if (!stale) setError((e as { message?: string }).message ?? String(e)); });
    return () => { stale = true; };
  }, [open, cwd]);

  return (
    <div className="files">
      <div className="files-tree"><Branch root={cwd} rel="" depth={0} open={open} onOpen={(r) => { setReveal(null); setOpen(r); }} marks={marks ?? {}} reveal={reveal} version={version} /></div>
      <div className="files-view" ref={pane}>
        {!open && <p className="empty">Choose a file in the tree.</p>}
        {open && (
          <div className="view-head">
            <b>{open}</b>
            {view && <span className="sub-meta">{formatSize(view.size)}{view.truncated ? " · showing the start" : ""}</span>}
            {view && view.kind === "text" && isMarkdown(open) && <button onClick={() => toggleMarkdown()}>{preview ? "Raw" : "Preview"}</button>}
            {view && view.kind === "text" && delimiterFor(open) && <button onClick={() => setAsText(!asText)}>{asText ? "Table" : "Raw"}</button>}
            {view && view.kind === "text" && view.media_type === "image/svg+xml" && <button onClick={() => setAsText(!asText)}>{asText ? "Image" : "Source"}</button>}
            <button title="Open this file in your editor (set in Settings), or the system default" onClick={() => void invoke("open_in_editor", { path: cwd, rel: open }).catch((e) => setError((e as { message?: string }).message ?? String(e)))}>Open in editor</button>
          </div>
        )}
        {error && <p className="empty">{error}</p>}
        {view?.kind === "binary" && <p className="empty">Binary file ({formatSize(view.size)}).</p>}
        {view?.kind === "image" && view.data && <div className="img-view"><img src={`data:${view.media_type};base64,${view.data}`} alt={open ?? ""} /></div>}
        {view?.kind === "large" && open && <BigText cwd={cwd} rel={open} size={view.size} />}
        {view?.kind === "text" && open && view.media_type === "image/svg+xml" && !asText && view.data && <div className="img-view"><img src={`data:image/svg+xml;base64,${view.data}`} alt={open} /></div>}
        {view?.kind === "text" && open && delimiterFor(open) && !asText && <Table text={view.text} delim={delimiterFor(open)!} />}
        {view?.kind === "text" && open && !(view.media_type === "image/svg+xml" && !asText) && !(delimiterFor(open) && !asText) && (isMarkdown(open) && preview ? <div className="md-preview"><Markdown text={view.text} /></div> : <CodeView text={view.text} lang={langOf(open)} />)}
      </div>
    </div>
  );
}
