pub mod agent;

use agent::{AgentAdapter, AgentError, AgentEvent, AgentSession, StartOptions, claude::ClaudeAdapter};
use serde::Serialize;
use std::{collections::HashMap, path::PathBuf, sync::Arc};
use tauri::{AppHandle, Emitter, State};
use tokio::sync::{Mutex, mpsc};

/// Live agent entries, keyed by entry id. The core owns every process (RULE-2).
#[derive(Default)]
struct Entries(Mutex<HashMap<String, Arc<dyn AgentSession>>>);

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
            AgentError::Missing => "agent_missing",
            AgentError::Start(_) => "agent_failed",
            AgentError::NotRunning => "agent_failed",
        };
        CommandError { code, message: e.to_string() }
    }
}

/// Starts an agent entry in a folder and returns the entry id.
#[tauri::command]
async fn agent_start(app: AppHandle, entries: State<'_, Entries>, cwd: String) -> Result<String, CommandError> {
    let path = PathBuf::from(&cwd);
    if !path.is_dir() {
        return Err(CommandError { code: "invalid_path", message: format!("{cwd} is not a folder") });
    }
    let entry_id = uuid::Uuid::new_v4().to_string();
    let (tx, mut rx) = mpsc::unbounded_channel::<AgentEvent>();
    let session = ClaudeAdapter.start(StartOptions { cwd: path, binary: None }, tx).await?;
    entries.0.lock().await.insert(entry_id.clone(), Arc::from(session));
    let id = entry_id.clone();
    tokio::spawn(async move {
        let mut seq = 0u64;
        while let Some(event) = rx.recv().await {
            seq += 1;
            let _ = app.emit("entry_event", EntryEvent { entry_id: id.clone(), seq, event });
        }
    });
    Ok(entry_id)
}

#[tauri::command]
async fn agent_send(entries: State<'_, Entries>, entry_id: String, text: String) -> Result<(), CommandError> {
    let session = entries.0.lock().await.get(&entry_id).cloned()
        .ok_or(CommandError { code: "not_found", message: "no such entry".into() })?;
    session.send(&text).await.map_err(Into::into)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Entries::default())
        .invoke_handler(tauri::generate_handler![agent_start, agent_send])
        .run(tauri::generate_context!())
        .expect("error while running Halter");
}
