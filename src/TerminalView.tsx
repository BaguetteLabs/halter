import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebglAddon } from "@xterm/addon-webgl";
import "@xterm/xterm/css/xterm.css";
import { fromBase64 } from "./base64";
import { editingBytes, viewAction } from "./termKeys";

/** A real terminal for one entry. The shell lives in the core, so closing this view does not stop it;
 *  coming back redraws the scrollback (stories 4.1 and 4.2). */
export function TerminalView({ entryId, cwd, onExit }: { entryId: string; cwd: string; onExit?: (code: number | null) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [exit, setExit] = useState<number | null | undefined>(undefined);
  const exitRef = useRef<number | null | undefined>(undefined);
  exitRef.current = exit;
  const restart = () => void invoke("term_stop", { entryId }).then(() => setExit(undefined)).then(() => window.dispatchEvent(new CustomEvent("halter-term-restart", { detail: entryId })));

  useEffect(() => {
    if (!host.current) return;
    setExit(undefined);
    const term = new Terminal({
      fontFamily: 'SF Mono, ui-monospace, Menlo, monospace', fontSize: 12.5, cursorBlink: true, scrollback: 5000, allowProposedApi: true, rightClickSelectsWord: true, macOptionClickForcesSelection: true,
      theme: themeFromCss(),
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host.current);
    try {
      const gl = new WebglAddon();
      gl.onContextLoss(() => gl.dispose());
      term.loadAddon(gl);
    } catch { /* no WebGL: the default renderer still works */ }
    fit.fit();

    let alive = true;
    // Terminal replies (cursor position, colors, device attributes) generated while the old output is
    // replayed belong to the past: sent to the shell, they would land in the prompt as typed text.
    let replaying = true;
    const unlisten: Promise<() => void>[] = [];
    unlisten.push(listen<{ entry_id: string; data: string }>("term_output", ({ payload }) => {
      if (payload.entry_id === entryId) term.write(fromBase64(payload.data));
    }));
    unlisten.push(listen<{ entry_id: string; code: number | null }>("term_exit", ({ payload }) => {
      if (payload.entry_id !== entryId) return;
      setExit(payload.code);
      onExit?.(payload.code);
    }));
    // Start the shell, or get what it printed while this view was closed.
    void Promise.all(unlisten).then(() => invoke<string>("term_start", { entryId, cwd, cols: term.cols, rows: term.rows })).then((replay) => {
      if (alive && replay) term.write(fromBase64(replay), () => { replaying = false; });
      else replaying = false;
    }).catch((err) => { replaying = false; term.write(`\r\n${(err as { message?: string }).message ?? String(err)}\r\n`); });

    // A shell that ended while this view was closed still shows its exit line.
    void invoke<{ exited: boolean; exit_code: number | null } | null>("term_status", { entryId }).then((s) => {
      if (alive && s?.exited) setExit(s.exit_code);
    }).catch(() => {});

    // Mac-style editing: copy, paste, select all, clear, and word or line movement.
    const send = (d: string) => { if (!replaying && exitRef.current === undefined) void invoke("term_write", { entryId, data: d }); };
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== "keydown") return true;
      const act = viewAction(e, term.hasSelection());
      if (act) {
        e.preventDefault(); // stops the browser's own paste too, so the text is not pasted twice
        if (act === "copy") void navigator.clipboard.writeText(term.getSelection()).catch(() => {});
        else if (act === "paste") void navigator.clipboard.readText().then((t) => { if (t) term.paste(t); }).catch(() => {});
        else if (act === "selectAll") term.selectAll();
        else term.clear();
        return false;
      }
      const bytes = editingBytes(e);
      if (bytes) { e.preventDefault(); send(bytes); return false; }
      return true;
    });

    const data = term.onData((d) => {
      // After the shell ended, Return starts a new one.
      if (d === "\r" && exitRef.current !== undefined) { restart(); return; }
      if (replaying) return;
      void invoke("term_write", { entryId, data: d });
    });
    const ro = new ResizeObserver(() => {
      fit.fit();
      void invoke("term_resize", { entryId, cols: term.cols, rows: term.rows });
    });
    ro.observe(host.current);
    term.focus();
    return () => {
      alive = false;
      ro.disconnect();
      data.dispose();
      unlisten.forEach((u) => void u.then((f) => f()));
      term.dispose();
    };
  }, [entryId, cwd]);

  return (
    <div className="term-wrap">
      <div className="term" ref={host} />
      {exit !== undefined && (
        <div className="ended">
          <span>Process exited{exit === null ? "" : ` (code ${exit})`}.</span>
          <button className="primary" onClick={restart}>Restart (Return)</button>
        </div>
      )}
    </div>
  );
}

/** xterm draws on a canvas, so it takes its colors as values: read them from the theme variables. */
function themeFromCss() {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string) => css.getPropertyValue(n).trim() || undefined;
  return { background: v("--bg"), foreground: v("--fg"), cursor: v("--accent"), selectionBackground: v("--line") };
}
