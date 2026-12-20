pub mod agent;
pub mod drafts;
pub mod files;
pub mod git;
pub mod logo;
pub mod projects;
pub mod settings;
pub mod terminal;
pub mod telemetry;
mod state;
mod project_config;
pub mod sync;
mod watcher;

use agent::{AgentAdapter, AgentError, AgentEvent, AgentSession, ReportKind, StartOptions, claude::ClaudeAdapter};
use serde::Serialize;
use std::{collections::HashMap, path::PathBuf, sync::Arc};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::{Mutex, mpsc};

/// Live agent entries, keyed by entry id. The core owns every process (RULE-2).
#[derive(Default)]
struct Entries(Mutex<HashMap<String, Arc<dyn AgentSession>>>);

/// Live terminals, keyed by entry id.
#[derive(Default)]
struct Terminals(std::sync::Mutex<HashMap<String, Arc<terminal::Terminal>>>);

#[derive(Serialize, Clone)]
struct TermOutput { entry_id: String, data: String }

#[derive(Serialize, Clone)]
struct TermExit { entry_id: String, code: Option<u32> }

#[derive(Serialize, Clone)]
struct EntryEvent {
    entry_id: String,
    seq: u64,
    event: AgentEvent,
}

#[derive(Serialize)]
struct CommandError {
    code: &'static str,
    message: String,
}

impl From<AgentError> for CommandError {
    fn from(e: AgentError) -> Self {
        let code = match e {
            AgentError::Missing(_) => "agent_missing",
            AgentError::Start(_) => "agent_failed",
            AgentError::NotRunning => "agent_failed",
            AgentError::Unsupported => "unsupported",
        };
        CommandError { code, message: e.to_string() }
    }
}

/// Starts the agent session of an entry, in the project folder. Events come back tagged with `entry_id`.
#[tauri::command]
async fn agent_start(app: AppHandle, entries: State<'_, Entries>, store: State<'_, Arc<settings::Store>>, entry_id: String, cwd: String) -> Result<(), CommandError> {
    let path = PathBuf::from(&cwd);
    if !path.is_dir() {
        return Err(CommandError { code: "invalid_path", message: format!("{cwd} is not a folder") });
    }
    let (tx, mut rx) = mpsc::unbounded_channel::<AgentEvent>();
    let mode = store.get().0.agents.get("claude").and_then(|a| a.permission_mode.clone());
    // Continue the stored session of this entry, if it has one.
    let resume = projects::session_of(&settings::root_dir(), &entry_id);
    let session = ClaudeAdapter.start(StartOptions { cwd: path, binary: None, mode, resume, env: agent::host_env(&entry_id, "claude") }, tx).await?;
    entries.0.lock().await.insert(entry_id.clone(), Arc::from(session));
    let id = entry_id.clone();
    tokio::spawn(async move {
        let mut seq = 0u64;
        while let Some(event) = rx.recv().await {
            seq += 1;
            if let AgentEvent::SessionStarted { session_id, .. } = &event {
                let _ = projects::set_session(&settings::root_dir(), &id, session_id);
            }
            let _ = app.emit("entry_event", EntryEvent { entry_id: id.clone(), seq, event });
        }
        // The agent ended: forget the session so its process handle is released.
        app.state::<Entries>().0.lock().await.remove(&id);
    });
    Ok(())
}

/// Branch and changed-file count for a project folder, or nothing when it is not a repo.
#[tauri::command]
async fn git_status(path: String) -> Option<git::GitStatus> {
    tokio::task::spawn_blocking(move || git::status(std::path::Path::new(&path))).await.ok().flatten()
}

/// Earlier messages of an entry's stored session, for when Halter reopens.
#[tauri::command]
fn entry_history(entry_id: String, cwd: String) -> Vec<agent::HistoryItem> {
    match projects::session_of(&settings::root_dir(), &entry_id) {
        Some(sid) => ClaudeAdapter.history(std::path::Path::new(&cwd), &sid),
        None => Vec::new(),
    }
}

/// Adds an entry ("agent" by default, or "terminal") to a project and returns the list and the new entry id.
#[tauri::command]
fn entry_add_agent(project_id: String, kind: Option<String>) -> Result<(Vec<projects::Project>, Option<String>), CommandError> {
    projects::add_entry(&settings::root_dir(), &project_id, kind.as_deref().unwrap_or("agent")).map_err(|e| CommandError { code: "storage", message: e.to_string() })
}

/// Renames an entry. An empty name goes back to the default label.
#[tauri::command]
fn entry_rename(entry_id: String, name: String) -> Result<Vec<projects::Project>, String> {
    projects::rename_entry(&settings::root_dir(), &entry_id, &name)
}

/// Ends an agent's process. The entry stays; the chat shows "Session ended" with a Resume button.
#[tauri::command]
async fn agent_stop(entries: State<'_, Entries>, entry_id: String) -> Result<(), CommandError> {
    let session = entries.0.lock().await.get(&entry_id).cloned();
    if let Some(s) = session { s.stop().await; }
    Ok(())
}

/// Removes one entry and stops its session.
#[tauri::command]
async fn entry_remove(entries: State<'_, Entries>, terms: State<'_, Terminals>, entry_id: String) -> Result<Vec<projects::Project>, CommandError> {
    let list = projects::remove_entry(&settings::root_dir(), &entry_id).map_err(|e| CommandError { code: "storage", message: e.to_string() })?;
    if !list.iter().flat_map(|p| &p.entries).any(|e| e.id == entry_id) {
        entries.0.lock().await.remove(&entry_id);
        terms.0.lock().unwrap().remove(&entry_id); // dropping a terminal ends its shell
    }
    Ok(list)
}

/// Changes the permission mode or model of a live session.
#[tauri::command]
async fn agent_set_option(entries: State<'_, Entries>, entry_id: String, option: agent::SessionOption) -> Result<(), CommandError> {
    let session = entries.0.lock().await.get(&entry_id).cloned()
        .ok_or(CommandError { code: "not_found", message: "no such entry".into() })?;
    session.set_option(option).await.map_err(Into::into)
}

#[derive(Serialize)]
struct AgentKind { kind: &'static str, display_name: &'static str }

/// The agents Halter can run. UI text names an agent only through this list (RULE-12).
#[tauri::command]
fn agent_kinds() -> Vec<AgentKind> {
    vec![AgentKind { kind: ClaudeAdapter.kind(), display_name: ClaudeAdapter.display_name() }]
}

/// Changes one setting from the settings screen. The file watcher then tells the UI.
#[tauri::command]
fn settings_set(key: String, value: String) -> Result<(), CommandError> {
    settings::set_key(&settings::root_dir(), &key, &value).map_err(|message| CommandError { code: "invalid_setting", message })
}

/// The logo to show for a project, as a data URL, or nothing.
#[tauri::command]
fn project_logo(path: String, chosen: Option<String>) -> Option<String> {
    logo::resolve(std::path::Path::new(&path), chosen.as_deref())
}

/// Changes a project's name, color or logo, or resets color and logo.
#[derive(serde::Deserialize)]
struct Watched { id: String, path: String }

#[derive(Serialize, Clone)]
struct FsChanged { project_id: String, rels: Vec<String> }

/// Watches exactly these projects. Changes arrive as `fs_changed` events.
#[tauri::command(async)]
fn watch_projects(app: AppHandle, watches: State<'_, watcher::Watches>, projects: Vec<Watched>) {
    let wanted = projects.into_iter().map(|p| (p.id, PathBuf::from(p.path))).collect();
    watches.set(wanted, move |project_id, rels| { let _ = app.emit("fs_changed", FsChanged { project_id, rels }); });
}

#[tauri::command]
fn sync_status() -> sync::Status { sync::status(&settings::root_dir(), &sync::icloud_base()) }

/// Turns iCloud sync on or off. Returns `done`, or `remote_exists` when iCloud already holds a settings file.
#[tauri::command]
fn sync_set(enabled: bool, use_remote: bool) -> Result<sync::Outcome, String> {
    let (root, base) = (settings::root_dir(), sync::icloud_base());
    if enabled { sync::enable(&root, &base, use_remote) } else { sync::disable(&root, &base).map(|_| sync::Outcome::Done) }
}

#[tauri::command(async)]
fn attachment_load(path: String) -> Result<agent::Attachment, String> { agent::load_attachment(std::path::Path::new(&path)) }

#[tauri::command(async)]
fn project_config_get(path: String) -> project_config::ProjectConfig { project_config::read(std::path::Path::new(&path)) }

#[tauri::command(async)]
fn project_config_create(path: String, name: String) -> Result<(), String> { project_config::create(std::path::Path::new(&path), &name) }

#[tauri::command]
fn project_customize(id: String, name: Option<String>, color: Option<String>, logo: Option<String>, reset: bool) -> Result<Vec<projects::Project>, CommandError> {
    projects::customize(&settings::root_dir(), &id, name.as_deref(), color.as_deref(), logo.as_deref(), reset)
        .map_err(|message| CommandError { code: "invalid_input", message })
}

/// Files of a project that match a few letters, best first. Names only.
#[tauri::command]
async fn project_files(path: String, query: String) -> Vec<String> {
    tokio::task::spawn_blocking(move || files::search(std::path::Path::new(&path), &query, 8)).await.unwrap_or_default()
}

/// Opens the terminal of an entry, or returns what it printed so far when it already runs. The reply
/// is the scrollback as base64, so a view that was closed can redraw it.
#[tauri::command]
fn term_start(app: AppHandle, terms: State<'_, Terminals>, entry_id: String, cwd: String, cols: u16, rows: u16) -> Result<String, CommandError> {
    use base64::Engine;
    let b64 = base64::engine::general_purpose::STANDARD;
    if let Some(t) = terms.0.lock().unwrap().get(&entry_id) {
        let _ = t.resize(cols, rows);
        return Ok(b64.encode(t.replay()));
    }
    let path = PathBuf::from(&cwd);
    if !path.is_dir() {
        return Err(CommandError { code: "invalid_path", message: format!("{cwd} is not a folder") });
    }
    let (a1, a2, id1, id2) = (app.clone(), app, entry_id.clone(), entry_id.clone());
    // A login shell, so the user's PATH is set even though a GUI app does not inherit it.
    let t = terminal::Terminal::spawn_env(
        &agent::host_env(&entry_id, "claude"),
        &terminal::user_shell(), &["-l"], &path, (cols, rows),
        move |bytes| { let _ = a1.emit("term_output", TermOutput { entry_id: id1.clone(), data: b64.encode(bytes) }); },
        move |code| { let _ = a2.emit("term_exit", TermExit { entry_id: id2, code }); },
    ).map_err(|message| CommandError { code: "terminal_failed", message })?;
    terms.0.lock().unwrap().insert(entry_id, Arc::new(t));
    Ok(String::new())
}

/// Whether a program runs in the terminal and whether the shell has ended.
#[tauri::command]
fn term_status(terms: State<'_, Terminals>, entry_id: String) -> Option<terminal::TermStatus> {
    terms.0.lock().unwrap().get(&entry_id).map(|t| t.status())
}

#[tauri::command]
fn term_write(terms: State<'_, Terminals>, entry_id: String, data: String) {
    if let Some(t) = terms.0.lock().unwrap().get(&entry_id) { let _ = t.write(data.as_bytes()); }
}

#[tauri::command]
fn term_resize(terms: State<'_, Terminals>, entry_id: String, cols: u16, rows: u16) {
    if let Some(t) = terms.0.lock().unwrap().get(&entry_id) { let _ = t.resize(cols, rows); }
}

/// Ends the terminal of an entry (after its shell exited, so Return can start a fresh one).
#[tauri::command]
fn term_stop(terms: State<'_, Terminals>, entry_id: String) {
    terms.0.lock().unwrap().remove(&entry_id);
}

/// One level of a project folder, for the file tree.
#[tauri::command]
fn files_tree(path: String, rel: String) -> Result<Vec<files::TreeNode>, CommandError> {
    files::tree(std::path::Path::new(&path), &rel).map_err(|message| CommandError { code: "invalid_path", message })
}

/// A file's text for the read-only viewer, or "binary".
#[tauri::command(async)]
fn file_read(store: State<'_, Arc<settings::Store>>, path: String, rel: String) -> Result<files::FileView, CommandError> {
    let above = store.get().0.viewer.chunked_above_mb as u64 * (1 << 20);
    files::read_view(std::path::Path::new(&path), &rel, above).map_err(|message| CommandError { code: "invalid_path", message })
}

#[tauri::command(async)]
fn file_lines_before(path: String, rel: String, offset: u64) -> Result<u64, CommandError> {
    files::lines_before(std::path::Path::new(&path), &rel, offset).map_err(|message| CommandError { code: "invalid_path", message })
}

/// Every file of a project (the same list the mention picker searches), for the tree's filter.
#[tauri::command(async)]
fn project_index(path: String) -> Vec<String> {
    files::list(std::path::Path::new(&path))
}

/// The applications installed on this Mac, for the editor choice in Settings.
#[tauri::command(async)]
fn installed_apps() -> Vec<String> {
    files::installed_apps()
}

#[tauri::command(async)]
fn open_in_editor(store: State<'_, Arc<settings::Store>>, path: String, rel: String) -> Result<(), CommandError> {
    let editor = store.get().0.editor;
    files::open_with(std::path::Path::new(&path), &rel, &editor).map_err(|message| CommandError { code: "open_failed", message })
}

#[tauri::command(async)]
fn file_chunk(path: String, rel: String, offset: u64) -> Result<files::Chunk, CommandError> {
    files::read_chunk(std::path::Path::new(&path), &rel, offset, 256 << 10).map_err(|message| CommandError { code: "invalid_path", message })
}

#[tauri::command]
fn drafts_get() -> std::collections::BTreeMap<String, String> { drafts::load(&settings::root_dir()) }

#[tauri::command]
fn draft_set(entry_id: String, text: String) { let _ = drafts::set(&settings::root_dir(), &entry_id, &text); }

#[tauri::command]
fn projects_get() -> Vec<projects::Project> { projects::load(&settings::root_dir()) }

#[tauri::command]
fn project_add(path: String) -> Result<Vec<projects::Project>, CommandError> {
    projects::add(&settings::root_dir(), &path).map_err(|e| CommandError { code: "storage", message: e.to_string() })
}

/// Removes a project and stops its sessions (RULE-2: the core owns the processes).
#[tauri::command]
async fn project_remove(entries: State<'_, Entries>, terms: State<'_, Terminals>, id: String) -> Result<Vec<projects::Project>, CommandError> {
    let (list, gone) = projects::remove(&settings::root_dir(), &id).map_err(|e| CommandError { code: "storage", message: e.to_string() })?;
    let mut live = entries.0.lock().await;
    for g in gone { live.remove(&g); terms.0.lock().unwrap().remove(&g); }
    Ok(list)
}

#[tauri::command]
async fn agent_send(entries: State<'_, Entries>, entry_id: String, text: String, attachments: Option<Vec<agent::Attachment>>) -> Result<(), CommandError> {
    let session = entries.0.lock().await.get(&entry_id).cloned()
        .ok_or(CommandError { code: "not_found", message: "no such entry".into() })?;
    match attachments.filter(|a| !a.is_empty()) {
        Some(a) => session.send_with(&text, &a).await.map_err(Into::into),
        None => session.send(&text).await.map_err(Into::into),
    }
}

/// Asks the agent for a usage or context report; the answer arrives as an `entry_event`.
#[tauri::command]
async fn agent_request(entries: State<'_, Entries>, entry_id: String, report: String) -> Result<(), CommandError> {
    let kind = match report.as_str() {
        "usage" => ReportKind::Usage,
        "context" => ReportKind::Context,
        _ => return Err(CommandError { code: "unsupported", message: "unknown report".into() }),
    };
    let session = entries.0.lock().await.get(&entry_id).cloned()
        .ok_or(CommandError { code: "not_found", message: "no such entry".into() })?;
    session.request(kind).await.map_err(Into::into)
}

/// Answers a permission request from the chat.
#[tauri::command]
async fn agent_respond(entries: State<'_, Entries>, entry_id: String, request_id: String, decision: agent::PermissionDecision) -> Result<(), CommandError> {
    let session = entries.0.lock().await.get(&entry_id).cloned()
        .ok_or(CommandError { code: "not_found", message: "no such entry".into() })?;
    session.respond_permission(&request_id, decision).await.map_err(Into::into)
}

#[derive(Serialize, Clone)]
struct SettingsView { settings: settings::Settings, notices: Vec<String> }

#[tauri::command]
fn settings_get(store: State<'_, Arc<settings::Store>>) -> SettingsView {
    let (settings, notices) = store.get();
    SettingsView { settings, notices }
}

#[tauri::command]
fn last_entry_get() -> Option<String> { state::last_entry(&settings::root_dir()) }

#[tauri::command]
fn last_entry_set(id: String) { let _ = state::set_last_entry(&settings::root_dir(), &id); }

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Entries::default())
        .manage(Terminals::default())
        .manage(watcher::Watches::default())
        .setup(|app| {
            let store = settings::Store::open(settings::root_dir());
            let handle = app.handle().clone();
            // The watcher lives as long as the app.
            let watcher = settings::watch(store.clone(), move |settings, notices| {
                let _ = handle.emit("settings_changed", SettingsView { settings, notices });
            })?;
            app.manage(watcher);
            // iCloud files change outside the watched folder, so sync also looks every three seconds.
            let (poll_store, poll_handle) = (store.clone(), app.handle().clone());
            std::thread::spawn(move || loop {
                std::thread::sleep(std::time::Duration::from_secs(3));
                if !sync::enabled(poll_store.root()) { continue; }
                if let Some((settings, notices)) = poll_store.reload() { let _ = poll_handle.emit("settings_changed", SettingsView { settings, notices }); }
            });
            app.manage(store);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![agent_start, agent_send, watch_projects, sync_status, sync_set, attachment_load, agent_request, agent_respond, agent_set_option, settings_get, git_status, files_tree, file_read, file_chunk, file_lines_before, open_in_editor, project_index, installed_apps, entry_rename, agent_stop, term_start, term_status, term_write, term_resize, term_stop, project_files, project_logo, project_customize, project_config_get, project_config_create, settings_set, agent_kinds, drafts_get, draft_set, entry_history, entry_add_agent, entry_remove, projects_get, project_add, project_remove, last_entry_get, last_entry_set])
        .run(tauri::generate_context!())
        .expect("error while running Halter");
}
