import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import type { AgentEvent, CommandError, EntryEvent, PermissionDecision, SessionOption } from "./agent";
import { applyEvent, applyHistory, emptyChat, entryState, type EntryState, permissionAnswered, userSent, withNote, type Chat, type ThinkingMode, type ToolLine } from "./chat";
import { ChatView } from "./ChatView";
import { Sidebar } from "./Sidebar";
import { findEntry, type Project } from "./projects";
import { selectionHtml, selectionText } from "./copy";
import type { SendKey } from "./composer";
import type { LimitWindow } from "./agent";
import { StatusBar } from "./StatusBar";
import { changedFiles } from "./changed";
import { SubagentPane } from "./SubagentPane";
import { resolveTheme } from "./theme";
import { SettingsPanel } from "./SettingsPanel";
import { Customize } from "./Customize";
import { TerminalView } from "./TerminalView";
import { FilesView } from "./FilesView";
import { paneAfterClick, paneAfterStart } from "./panes";
import { Splitter } from "./Splitter";
import { clampWidth, dragBorder, saveWidth, savedWidth } from "./resize";
import type { SubagentLine } from "./chat";
import { mergeWindows } from "./meters";
import { addAtt, shownText, type Att } from "./attach";
import { OpenPathContext } from "./OpenPath";
import { EntryHeader } from "./EntryHeader";
import { entryLabel } from "./projects";
import { withQuote } from "./quote";
import { mergeTouched, withAgents } from "./marks";
import { getCurrentWebview } from "@tauri-apps/api/webview";

type PCfg = { values: Record<string, string>; notices: string[] };
const NO_CFG: PCfg = { values: {}, notices: [] };
type Settings = { notices?: string[]; settings: Record<string, unknown> & { thinking: string; send_key: string; subagent_panes: string; theme: string; density: string; chat_width: string } };
const message = (err: unknown) => (err as CommandError).message ?? String(err);

export default function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  // One chat, one draft and one live flag per entry, so switching never stops or mixes sessions.
  const [chats, setChats] = useState<Record<string, Chat>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const live = useRef(new Set<string>());
  const panesRef = useRef<"hidden" | "click" | "auto">("click");
  const [, force] = useState(0);
  const [mode, setMode] = useState<ThinkingMode>("timer");
  const [sendKey, setSendKey] = useState<SendKey>("return");
  const [now, setNow] = useState(Date.now());
  const [theme, setTheme] = useState("auto");
  const [global, setGlobal] = useState<Record<string, unknown>>({});
  const [cfgs, setCfgs] = useState<Record<string, PCfg>>({});
  const [cfg, setCfg] = useState<Record<string, string>>({});
  const [termRun, setTermRun] = useState(0);
  const [termStates, setTermStates] = useState<Record<string, EntryState>>({});
  const [customizing, setCustomizing] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [touched, setTouched] = useState<Record<string, Record<string, number>>>({});
  const [fileReq, setFileReq] = useState<Record<string, { rel: string; n: number }>>({});
  const [quotes, setQuotes] = useState<Record<string, string>>({});
  const [atts, setAtts] = useState<Record<string, Att[]>>({});
  const [settingsNotices, setSettingsNotices] = useState<string[]>([]);
  const [cfgError, setCfgError] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [systemDark, setSystemDark] = useState(window.matchMedia("(prefers-color-scheme: dark)").matches);
  const [agents, setAgents] = useState<Record<string, string>>({});
  const [panes, setPanes] = useState<"hidden" | "click" | "auto">("click");
  const [pane, setPane] = useState<Record<string, string[]>>({});
  // Right column: one width for all entries, and a height share for each pane (story: resizable panes).
  const [paneW, setPaneW] = useState(savedWidth);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const widthAtStart = useRef(0);
  const weightsAtStart = useRef<number[]>([]);
  const stackRef = useRef<HTMLDivElement>(null);
  const [windows, setWindows] = useState<LimitWindow[]>([]);

  const update = (id: string, f: (c: Chat) => Chat) => setChats((m) => ({ ...m, [id]: f(m[id] ?? emptyChat()) }));

  // A dot for each terminal: running while a program holds it, idle at the prompt, off once it ended.
  useEffect(() => {
    const ids = projects.flatMap((p) => p.entries).filter((e) => e.kind === "terminal").map((e) => e.id);
    if (ids.length === 0) return;
    let on = true;
    const poll = async () => {
      const next: Record<string, EntryState> = {};
      for (const id of ids) {
        const s = await invoke<{ busy: boolean; exited: boolean } | null>("term_status", { entryId: id }).catch(() => null);
        next[id] = !s || s.exited ? "off" : s.busy ? "running" : "idle";
      }
      if (on) setTermStates(next);
    };
    void poll();
    const t = setInterval(() => void poll(), 1500);
    return () => { on = false; clearInterval(t); };
  }, [projects]);

  // A finished terminal restarts with a fresh shell when its Restart button is pressed.
  useEffect(() => {
    const on = () => setTermRun((n) => n + 1);
    window.addEventListener("halter-term-restart", on);
    return () => window.removeEventListener("halter-term-restart", on);
  }, []);

  // ⌘, opens the settings screen.
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.metaKey && e.key === ",") { e.preventDefault(); setShowSettings((s) => !s); } };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  async function changeSetting(key: string, value: string) {
    setSettingsError(null);
    try {
      await invoke("settings_set", { key, value });
    } catch (err) {
      setSettingsError(message(err));
    }
  }

  // The theme follows the setting, and the system appearance when it says auto.
  useEffect(() => {
    const q = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => setSystemDark(q.matches);
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = resolveTheme(theme, systemDark); }, [theme, systemDark]);

  // ⌘C on a selection copies text with no leading indentation.
  useEffect(() => {
    const onCopy = (e: ClipboardEvent) => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || (e.target instanceof HTMLElement && e.target.closest("textarea, input"))) return;
      // Plain fields get clean text; rich editors get the formatting too.
      e.clipboardData?.setData("text/plain", selectionText(sel));
      e.clipboardData?.setData("text/html", selectionHtml(sel));
      e.preventDefault();
    };
    document.addEventListener("copy", onCopy);
    return () => document.removeEventListener("copy", onCopy);
  }, []);

  const projCfg = (selected && cfgs[findEntry(projects, selected)?.project.id ?? ""]) || NO_CFG;
  // Files dropped from Finder become attachments on the open agent entry (story 2.3).
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selected;
  useEffect(() => {
    const un = getCurrentWebview().onDragDropEvent(async ({ payload }) => {
      const id = selectedRef.current;
      if (payload.type !== "drop" || !id) return;
      for (const path of payload.paths) {
        try { const a = await invoke<Att>("attachment_load", { path }); setAtts((o) => ({ ...o, [id]: addAtt(o[id] ?? [], a) })); }
        catch (err) { setCfgError(message(err)); setTimeout(() => setCfgError(null), 6000); }
      }
    });
    return () => { void un.then((f) => f()); };
  }, []);

  // Watch every project's folder, and keep the files changed since launch (story 7.5).
  useEffect(() => { void invoke("watch_projects", { projects: projects.map((p) => ({ id: p.id, path: p.path })) }); }, [projects]);
  useEffect(() => {
    // Builds can report thousands of changes, so they are gathered and applied twice a second at most.
    let buffer: Record<string, string[]> = {};
    const flush = setInterval(() => {
      if (Object.keys(buffer).length === 0) return;
      const batch = buffer;
      buffer = {};
      const at = Date.now();
      setTouched((o) => {
        const next = { ...o };
        for (const [id, rels] of Object.entries(batch)) next[id] = mergeTouched(next[id] ?? {}, rels, at);
        return next;
      });
    }, 500);
    const un = listen<{ project_id: string; rels: string[] }>("fs_changed", ({ payload }) => { (buffer[payload.project_id] ??= []).push(...payload.rels); });
    return () => { clearInterval(flush); void un.then((f) => f()); };
  }, []);

  // halter.json is re-read every two seconds, so a hand edit applies live.
  useEffect(() => {
    let stop = false;
    const load = async () => {
      const next: Record<string, PCfg> = {};
      for (const p of projects) next[p.id] = await invoke<PCfg>("project_config_get", { path: p.path }).catch(() => NO_CFG);
      if (!stop) setCfgs((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    void load();
    const t = setInterval(() => void load(), 2000);
    return () => { stop = true; clearInterval(t); };
  }, [projects]);

  // The current project's halter.json (story 8.8) is laid over the user's settings for that project.
  useEffect(() => {
    const eff = { ...global, ...projCfg.values } as Record<string, string>;
    if (!eff.theme) return;
    setMode(eff.thinking as ThinkingMode);
    setTheme(eff.theme);
    document.documentElement.dataset.density = eff.density;
    document.documentElement.dataset.chatWidth = eff.chat_width;
    setSendKey(eff.send_key === "cmd_return" ? "cmd_return" : "return");
    setPanes(eff.subagent_panes === "hidden" || eff.subagent_panes === "auto" ? eff.subagent_panes : "click");
  }, [global, projCfg]);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const read = (v: Settings) => {
      setGlobal(v.settings);
      setSettingsNotices(v.notices ?? []);
      setCfg(Object.fromEntries(["theme", "density", "chat_width", "subagent_panes", "thinking", "send_key", "editor"].map((k) => [k, String(v.settings[k] ?? "")])));
      setSendKey(v.settings.send_key === "cmd_return" ? "cmd_return" : "return");
    };
    void invoke<Settings>("settings_get").then(read);
    const un = listen<Settings>("settings_changed", ({ payload }) => read(payload));
    return () => { clearInterval(tick); void un.then((f) => f()); };
  }, []);

  useEffect(() => {
    const un = listen<EntryEvent>("entry_event", ({ payload }) => {
      update(payload.entry_id, (c) => applyEvent(c, payload.event));
      const ev = payload.event;
      // "auto": the pane opens by itself for the first subagent of an entry.
      if (ev.kind === "subagent_started") {
        setPane((p) => ({ ...p, [payload.entry_id]: paneAfterStart(panesRef.current, p[payload.entry_id] ?? [], ev.tool_use_id) }));
      }
      if (ev.kind === "usage_report" || ev.kind === "rate_limit") setWindows((w) => mergeWindows(w, ev.windows));
      // Ask for fresh numbers after each turn, so the meters match what /context and /usage would say.
      if (ev.kind === "turn_result") void refreshReports(payload.entry_id);
      // The core saves the session id when the session starts; reload so a restart can resume it.
      if (ev.kind === "session_started") void invoke<Project[]>("projects_get").then(setProjects);
      if (payload.event.kind === "agent_exited") { live.current.delete(payload.entry_id); force((n) => n + 1); }
    });
    return () => void un.then((f) => f());
  }, []);

  // On launch: load the projects and reopen the entry that was open last.
  useEffect(() => {
    void (async () => {
      const list = await invoke<Project[]>("projects_get");
      setProjects(list);
      setAgents(Object.fromEntries((await invoke<{ kind: string; display_name: string }[]>("agent_kinds").catch(() => [])).map((k) => [k.kind, k.display_name])));
      setDrafts(await invoke<Record<string, string>>("drafts_get").catch(() => ({})));
      const last = await invoke<string | null>("last_entry_get");
      if (last && findEntry(list, last)) void select(last, list);
    })();
  }, []);

  function refreshReports(entryId: string) {
    for (const report of ["context", "usage"]) void invoke("agent_request", { entryId, report }).catch(() => {});
  }

  async function select(entryId: string, list = projects) {
    setSelected(entryId);
    void invoke("last_entry_set", { id: entryId });
    const hit = findEntry(list, entryId);
    if (!hit || hit.entry.kind !== "agent" || live.current.has(entryId) || chats[entryId]) return;
    live.current.add(entryId);
    // A stored session: show its earlier messages, then continue it.
    if (hit.entry.session_id) {
      const items = await invoke<{ at_ms: number | null; event: AgentEvent }[]>("entry_history", { entryId, cwd: hit.project.path }).catch(() => []);
      update(entryId, (c) => applyHistory(c, items));
    } else {
      update(entryId, (c) => c);
    }
    await startSession(entryId, hit.project.path);
  }

  async function startSession(entryId: string, cwd: string) {
    live.current.add(entryId);
    update(entryId, (c) => ({ ...c, running: true, exited: false }));
    try {
      await invoke("agent_start", { entryId, cwd });
      refreshReports(entryId);
    } catch (err) {
      live.current.delete(entryId);
      update(entryId, (c) => withNote({ ...c, running: false }, message(err)));
    }
    force((n) => n + 1);
  }

  async function addProject() {
    const dir = await open({ directory: true, multiple: false });
    if (typeof dir !== "string") return;
    try {
      const list = await invoke<Project[]>("project_add", { path: dir });
      setProjects(list);
      const added = list.find((p) => p.path === dir);
      if (added) void select(added.entries[0].id, list);
    } catch (err) {
      if (selected) update(selected, (c) => withNote(c, message(err)));
    }
  }

  async function addAgent(projectId: string, kind: "agent" | "terminal" | "files" = "agent") {
    const [list, id] = await invoke<[Project[], string | null]>("entry_add_agent", { projectId, kind });
    setProjects(list);
    if (id) void select(id, list);
  }

  // A path clicked in the chat opens in the project's Files entry, which is added when there is none (story 5.4).
  async function openPath(projectId: string, rel: string) {
    const p = projects.find((x) => x.id === projectId);
    if (!p) return;
    let list = projects;
    let target = p.entries.find((e) => e.kind === "files")?.id;
    if (!target) {
      const [next, id] = await invoke<[Project[], string | null]>("entry_add_agent", { projectId, kind: "files" });
      list = next; setProjects(next); target = id ?? undefined;
    }
    if (!target) return;
    setFileReq((o) => ({ ...o, [target!]: { rel, n: (o[target!]?.n ?? 0) + 1 } }));
    await select(target, list);
  }

  async function removeEntry(entryId: string) {
    const list = await invoke<Project[]>("entry_remove", { entryId });
    setProjects(list);
    live.current.delete(entryId);
    if (selected === entryId) setSelected(list.flatMap((p) => p.entries)[0]?.id ?? null);
  }

  async function customize(id: string, v: { name: string; color: string; logo: string | null } | null) {
    try {
      const list = await invoke<Project[]>("project_customize", v ? { id, name: v.name, color: v.color, logo: v.logo, reset: false } : { id, reset: true });
      setProjects(list);
      setCustomizing(null);
    } catch (err) {
      if (selected) update(selected, (c) => withNote(c, message(err)));
    }
  }

  async function removeProject(id: string) {
    const gone = projects.find((p) => p.id === id)?.entries.map((e) => e.id) ?? [];
    const list = await invoke<Project[]>("project_remove", { id });
    setProjects(list);
    gone.forEach((g) => live.current.delete(g));
    if (selected && gone.includes(selected)) setSelected(null);
  }

  async function answer(line: ToolLine, decision: PermissionDecision, allowed: boolean) {
    if (!selected || !line.permission) return;
    const id = selected;
    const requestId = line.permission.requestId;
    update(id, (c) => permissionAnswered(c, requestId, allowed));
    try {
      await invoke("agent_respond", { entryId: id, requestId, decision });
    } catch (err) {
      update(id, (c) => withNote(c, message(err)));
    }
  }

  // Unsent text is saved shortly after typing stops, so a restart does not lose it.
  const saveTimer = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  function setDraft(entryId: string, text: string) {
    setDrafts((d) => ({ ...d, [entryId]: text }));
    clearTimeout(saveTimer.current[entryId]);
    saveTimer.current[entryId] = setTimeout(() => void invoke("draft_set", { entryId, text }), text === "" ? 0 : 400);
  }

  async function setOption(option: SessionOption) {
    if (!selected) return;
    try {
      await invoke("agent_set_option", { entryId: selected, option });
    } catch (err) {
      update(selected, (c) => withNote(c, message(err)));
    }
  }

  async function send() {
    const id = selected;
    const text = (id && drafts[id]?.trim()) || "";
    const list = (id && atts[id]) || [];
    if (!id || (!text && list.length === 0) || chats[id]?.busy) return;
    if (/^\/(exit|quit)$/.test(text) && !list.length) {
      // The CLI cannot end its own session from here, so these end it for the user. Resume brings it back.
      setDraft(id, "");
      if (live.current.has(id)) void invoke("agent_stop", { entryId: id });
      return;
    }
    const quote = quotes[id];
    setQuotes((o) => ({ ...o, [id]: "" }));
    setDraft(id, "");
    setAtts((o) => ({ ...o, [id]: [] }));
    update(id, (c) => userSent(c, shownText(withQuote(quote, text), list)));
    try {
      await invoke("agent_send", { entryId: id, text: withQuote(quote, text || "See the attached files."), attachments: list });
    } catch (err) {
      setAtts((o) => ({ ...o, [id]: [...list, ...(o[id] ?? [])] }));
      if (quote) setQuotes((o) => ({ ...o, [id]: o[id] || quote }));
      update(id, (c) => withNote(c, message(err), false));
    }
  }

  // Git facts for the open project: refreshed on switch, after each turn and every few seconds.
  const [git, setGit] = useState<{ branch: string; changed: number } | null>(null);
  const turns = selected ? chats[selected]?.lines.length ?? 0 : 0;
  const path = findEntry(projects, selected)?.project.path ?? null;
  useEffect(() => {
    if (!path) { setGit(null); return; }
    let on = true;
    const load = () => void invoke<{ branch: string; changed: number } | null>("git_status", { path }).then((g) => on && setGit(g));
    load();
    const t = setInterval(load, 5000);
    return () => { on = false; clearInterval(t); };
  }, [path, turns]);

  const states: Record<string, EntryState> = Object.fromEntries(projects.flatMap((p) => p.entries).map((e) => [e.id, e.kind === "terminal" ? termStates[e.id] ?? "off" : entryState(chats[e.id], live.current.has(e.id))]));
  panesRef.current = panes;
  async function renameEntry(entryId: string, name: string) {
    try { setProjects(await invoke<Project[]>("entry_rename", { entryId, name })); }
    catch (err) { setCfgError(message(err)); setTimeout(() => setCfgError(null), 6000); }
  }

  async function createConfig(id: string) {
    const p = projects.find((x) => x.id === id);
    if (!p) return;
    try { await invoke("project_config_create", { path: p.path, name: p.name }); setCfgs((o) => ({ ...o })); }
    catch (err) { setCfgError(message(err)); setTimeout(() => setCfgError(null), 6000); }
  }

  const current = findEntry(projects, selected);
  const openPathRef = useRef<(projectId: string, rel: string) => void>(() => {});
  openPathRef.current = (projectId, rel) => void openPath(projectId, rel);
  const curId = current?.project.id, curPath = current?.project.path;
  const pathCtx = useMemo(() => (curId && curPath ? { root: curPath, open: (rel: string) => openPathRef.current(curId, rel) } : null), [curId, curPath]);
  // Each file change is credited to the agent that made it, whichever entry is open.
  const changedIn = (project: Project): ReturnType<typeof changedFiles> => {
    const names = new Map<Chat, string>();
    for (const e of project.entries) { const c = chats[e.id]; if (c) names.set(c, agents[e.agent_kind ?? ""] ?? "an agent"); }
    return changedFiles([...names.keys()], (c) => names.get(c) ?? "an agent");
  };
  const chat = (selected && chats[selected]) || emptyChat();
  const openIds = selected ? pane[selected] ?? [] : [];
  const openLines = openIds.map((id) => chat.lines.find((l) => l.role === "subagent" && l.toolUseId === id) as SubagentLine | undefined).filter((l): l is SubagentLine => !!l);
  const isLive = !!selected && live.current.has(selected) && chat.running;

  return (
    <OpenPathContext.Provider value={pathCtx}>
    <main className={`app${openLines.length > 0 ? " with-pane" : ""}`} style={{ ["--pane-w" as string]: `${clampWidth(paneW, window.innerWidth)}px` }}>
      <Sidebar projects={projects.map((p) => ({ ...p, name: p.name === p.path.split("/").pop() ? cfgs[p.id]?.values.name ?? p.name : p.name, color: p.color ?? cfgs[p.id]?.values.color ?? null }))} selected={selected} states={states} onSelect={(id) => void select(id)} onAdd={() => void addProject()} onRemove={(id) => void removeProject(id)} onAddAgent={(id, kind) => void addAgent(id, kind)} onRemoveEntry={(id) => void removeEntry(id)} onRenameEntry={(id, n) => void renameEntry(id, n)} onSettings={() => setShowSettings(true)} onCustomize={(id) => setCustomizing(id)} onCreateConfig={(id) => void createConfig(id)} />
      <div className="main">
        {(projCfg.notices.length > 0 || settingsNotices.length > 0 || cfgError) && <div className="cfg-notice" role="status">{[...settingsNotices, ...projCfg.notices, ...(cfgError ? [cfgError] : [])].join(" ")}</div>}
        {current && current.entry.kind === "agent" ? (
          <>
            <ChatView
              chat={chat}
              projectName={current.project.name}
              project={current.project}
              live={isLive}
              draft={drafts[selected!] ?? ""}
              onDraft={(t) => setDraft(selected!, t)}
              attachments={atts[selected!] ?? []}
              onAttach={(a) => setAtts((o) => ({ ...o, [selected!]: addAtt(o[selected!] ?? [], a) }))}
              onUnattach={(i) => setAtts((o) => ({ ...o, [selected!]: (o[selected!] ?? []).filter((_, n) => n !== i) }))}
              quote={quotes[selected!] ?? ""}
              onQuote={(t) => setQuotes((o) => ({ ...o, [selected!]: t }))}
              onClearQuote={() => setQuotes((o) => ({ ...o, [selected!]: "" }))}
              onAttachError={(m) => { setCfgError(m); setTimeout(() => setCfgError(null), 6000); }}
              entryLabel={entryLabel(current.entry, current.project)}
              resetKey={current.entry.id}
              onRename={(n) => void renameEntry(current.entry.id, n)}
              onStop={() => void invoke("agent_stop", { entryId: current.entry.id })}
              onSend={() => void send()}
              onOption={(o) => void setOption(o)}
              onOpenPane={panes === "hidden" ? undefined : (id) => selected && setPane((p) => ({ ...p, [selected]: paneAfterClick(panes, p[selected] ?? [], id) }))}
              onResume={() => void startSession(selected!, current.project.path)}
              onAnswer={(l, d, ok) => void answer(l, d, ok)}
              mode={mode}
              sendKey={sendKey}
              now={now}
            />
            <StatusBar changed={changedIn(current.project)} git={git} context={chat.context} windows={windows} now={now} />
          </>
        ) : current && current.entry.kind === "terminal" ? (
          <>
            <EntryHeader project={current.project} label={entryLabel(current.entry, current.project)} onRename={(n) => void renameEntry(current.entry.id, n)} />
            <TerminalView key={`${current.entry.id}:${termRun}`} entryId={current.entry.id} cwd={current.project.path} />
          </>
        ) : current && current.entry.kind === "files" ? (
          <>
            <EntryHeader project={current.project} label={entryLabel(current.entry, current.project)} onRename={(n) => void renameEntry(current.entry.id, n)} />
            <FilesView key={current.entry.id} cwd={current.project.path} request={fileReq[current.entry.id]} onRequestHandled={() => setFileReq((o) => { const { [current.entry.id]: _, ...rest } = o; return rest; })} marks={withAgents(touched[current.project.id] ?? {}, changedIn(current.project), current.project.path)} />
          </>
        ) : (
          <p className="empty">{projects.length ? "Choose an entry in the sidebar." : "Add a project with + to start."}</p>
        )}
      </div>
      {customizing && projects.find((p) => p.id === customizing) && (
        <Customize
          project={projects.find((p) => p.id === customizing)!}
          onClose={() => setCustomizing(null)}
          onSave={(v) => void customize(customizing, v)}
          onReset={() => void customize(customizing, null)}
        />
      )}
      {showSettings && <SettingsPanel values={cfg} onChange={(k, v) => void changeSetting(k, v)} onClose={() => setShowSettings(false)} error={settingsError} />}
      {openLines.length > 0 && selected && (
        <div className="pane-stack" ref={stackRef}>
          <Splitter axis="x" label="Resize the subagent column"
            onStart={() => { widthAtStart.current = clampWidth(paneW, window.innerWidth); }}
            onDrag={(d) => setPaneW(clampWidth(widthAtStart.current - d, window.innerWidth))}
            onEnd={() => saveWidth(clampWidth(paneW, window.innerWidth))} />
          {openLines.map((line, i) => (
            <Fragment key={line.toolUseId}>
              {i > 0 && (
                <Splitter axis="y" label="Resize the panes"
                  onStart={() => { weightsAtStart.current = openLines.map((l) => weights[l.toolUseId ?? ""] ?? 1); }}
                  onDrag={(d) => {
                    const next = dragBorder(weightsAtStart.current, i - 1, d, stackRef.current?.clientHeight ?? 0);
                    setWeights((w) => ({ ...w, ...Object.fromEntries(openLines.map((l, n) => [l.toolUseId ?? "", next[n]])) }));
                  }} />
              )}
              <SubagentPane line={line} style={{ flex: `${weights[line.toolUseId ?? ""] ?? 1} 1 0` }} chat={chat} mode={mode} now={now} onClose={() => setPane((p) => ({ ...p, [selected]: (p[selected] ?? []).filter((id) => id !== line.toolUseId) }))} onAnswer={(l, d, ok) => void answer(l, d, ok)} />
            </Fragment>
          ))}
        </div>
      )}
    </main>
    </OpenPathContext.Provider>
  );
}
