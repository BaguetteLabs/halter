//! Layered settings (story 1.6, storage-and-settings.md).
//! Layers, later wins: built-in defaults, `settings.json`, `local.json`.
//! The project `halter.json` layer comes in story 8.8, and iCloud sync in 8.9.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    pub schema_version: u32,
    pub theme: String,
    pub density: String,
    pub chat_width: String,
    pub subagent_panes: String,
    pub thinking: String,
    pub send_key: String,
    pub default_agent: String,
    pub agents: std::collections::BTreeMap<String, AgentSettings>,
    pub terminal: TerminalSettings,
    pub viewer: ViewerSettings,
    pub privacy: PrivacySettings,
    pub debug: DebugSettings,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct AgentSettings {
    pub path: Option<String>,
    pub extra_args: Vec<String>,
    /// Starting permission mode, for example "default" to be asked before edits. `None` keeps the agent's own setting. Story 2.5 adds switching in the app.
    pub permission_mode: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct TerminalSettings {
    pub live_lines: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct ViewerSettings {
    pub chunked_above_mb: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct PrivacySettings {
    pub usage_stats: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct DebugSettings {
    pub agent_log: bool,
}

impl Default for TerminalSettings { fn default() -> Self { Self { live_lines: 50_000 } } }
impl Default for ViewerSettings { fn default() -> Self { Self { chunked_above_mb: 10 } } }
impl Default for PrivacySettings { fn default() -> Self { Self { usage_stats: "unset".into() } } }

impl Default for Settings {
    fn default() -> Self {
        let mut agents = std::collections::BTreeMap::new();
        agents.insert("claude".to_string(), AgentSettings::default());
        Self {
            schema_version: 1,
            theme: "auto".into(),
            density: "compact".into(),
            chat_width: "full".into(),
            subagent_panes: "click".into(),
            thinking: "timer".into(),
            send_key: "return".into(),
            default_agent: "claude".into(),
            agents,
            terminal: TerminalSettings::default(),
            viewer: ViewerSettings::default(),
            privacy: PrivacySettings::default(),
            debug: DebugSettings::default(),
        }
    }
}

/// Root folder: `HALTER_HOME` for tests and development, else Application Support.
pub fn root_dir() -> PathBuf {
    if let Some(h) = std::env::var_os("HALTER_HOME") {
        return PathBuf::from(h);
    }
    let home = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
    home.join("Library/Application Support/Halter")
}

/// Merges `over` into `base`: objects merge key by key, anything else replaces.
fn merge(base: &mut Value, over: Value) {
    match (base, over) {
        (Value::Object(b), Value::Object(o)) => {
            for (k, v) in o {
                match b.get_mut(&k) {
                    Some(slot) => merge(slot, v),
                    None => { b.insert(k, v); }
                }
            }
        }
        (slot, v) => *slot = v,
    }
}

/// What one load gave: the settings, and a notice for each file that could not be used.
#[derive(Debug, Clone, Default, Serialize)]
pub struct Loaded {
    pub notices: Vec<String>,
}

fn read_layer(path: &Path, notices: &mut Vec<String>) -> Result<Option<Value>, ()> {
    match std::fs::read_to_string(path) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => { notices.push(format!("{}: {e}", path.display())); Err(()) }
        Ok(text) => match serde_json::from_str::<Value>(&text) {
            Ok(v @ Value::Object(_)) => Ok(Some(v)),
            Ok(_) => { notices.push(format!("{} is not a JSON object", path.display())); Err(()) }
            Err(e) => { notices.push(format!("{} is not valid JSON: {e}", path.display())); Err(()) }
        },
    }
}

/// Builds the settings from the layers. A layer that cannot be read is skipped by the
/// caller keeping the last good value: here it makes the whole load fail with notices.
pub fn load(root: &Path) -> Result<(Settings, Loaded), Loaded> {
    let mut notices = Vec::new();
    let mut merged = serde_json::to_value(Settings::default()).expect("defaults serialize");
    let mut failed = false;
    for name in ["settings.json", "local.json"] {
        match read_layer(&root.join(name), &mut notices) {
            Ok(Some(layer)) => merge(&mut merged, layer),
            Ok(None) => {}
            Err(()) => failed = true,
        }
    }
    if failed {
        return Err(Loaded { notices });
    }
    match serde_json::from_value::<Settings>(merged) {
        Ok(s) => Ok((s, Loaded { notices })),
        Err(e) => { notices.push(format!("settings have a wrong value: {e}")); Err(Loaded { notices }) }
    }
}

/// Holds the current settings. A failed reload keeps the last good values and records a notice.
pub struct Store {
    root: PathBuf,
    current: Mutex<(Settings, Vec<String>)>,
}

impl Store {
    pub fn open(root: PathBuf) -> Arc<Self> {
        let (settings, notices) = match load(&root) {
            Ok((s, l)) => (s, l.notices),
            Err(l) => (Settings::default(), l.notices),
        };
        Arc::new(Self { root, current: Mutex::new((settings, notices)) })
    }

    pub fn get(&self) -> (Settings, Vec<String>) {
        self.current.lock().unwrap().clone()
    }

    /// Reloads from disk. Returns the new settings when they changed, or when a notice changed.
    pub fn reload(&self) -> Option<(Settings, Vec<String>)> {
        let next = match load(&self.root) {
            Ok((s, l)) => (s, l.notices),
            Err(l) => (self.current.lock().unwrap().0.clone(), l.notices),
        };
        let mut cur = self.current.lock().unwrap();
        if *cur == next { return None; }
        *cur = next.clone();
        Some(next)
    }

    pub fn root(&self) -> &Path { &self.root }
}

/// The settings the settings screen may change, with the values each accepts. `None` means any
/// short lowercase name (theme names come from the UI's list).
const EDITABLE: &[(&str, Option<&[&str]>)] = &[
    ("theme", None),
    ("density", Some(&["compact", "comfortable"])),
    ("chat_width", Some(&["full", "column"])),
    ("subagent_panes", Some(&["hidden", "click", "auto"])),
    ("thinking", Some(&["hidden", "timer", "expanded"])),
    ("send_key", Some(&["return", "cmd_return"])),
];

/// Sets one top-level key in `settings.json`, keeping every other key as it is. The file is
/// replaced in one step. An unknown key or a value outside its list is refused.
pub fn set_key(root: &Path, key: &str, value: &str) -> Result<(), String> {
    let Some((_, allowed)) = EDITABLE.iter().find(|(k, _)| *k == key) else { return Err(format!("{key} cannot be changed here")) };
    let ok = match allowed {
        Some(list) => list.contains(&value),
        None => !value.is_empty() && value.len() <= 40 && value.chars().all(|c| c.is_ascii_lowercase() || c == '-'),
    };
    if !ok { return Err(format!("{value} is not a valid value for {key}")); }
    let path = root.join("settings.json");
    let mut doc: Value = match std::fs::read_to_string(&path) {
        Ok(text) => serde_json::from_str(&text).map_err(|_| "settings.json is not valid JSON; fix it by hand first".to_string())?,
        Err(_) => Value::Object(Default::default()),
    };
    let Value::Object(map) = &mut doc else { return Err("settings.json must hold an object".into()) };
    map.insert(key.to_string(), Value::String(value.to_string()));
    std::fs::create_dir_all(root).map_err(|e| e.to_string())?;
    let tmp = root.join("settings.json.tmp");
    std::fs::write(&tmp, serde_json::to_string_pretty(&doc).map_err(|e| e.to_string())? + "\n").map_err(|e| e.to_string())?;
    std::fs::rename(tmp, path).map_err(|e| e.to_string())
}

/// Watches the two files and calls `on_change` after each effective change.
pub fn watch(store: Arc<Store>, on_change: impl Fn(Settings, Vec<String>) + Send + 'static) -> notify::Result<notify::RecommendedWatcher> {
    use notify::{RecursiveMode, Watcher};
    let s = store.clone();
    let mut w = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
        let Ok(ev) = res else { return };
        let touches = ev.paths.iter().any(|p| {
            matches!(p.file_name().and_then(|n| n.to_str()), Some("settings.json" | "local.json"))
        });
        if touches {
            if let Some((settings, notices)) = s.reload() { on_change(settings, notices); }
        }
    })?;
    std::fs::create_dir_all(store.root()).ok();
    w.watch(store.root(), RecursiveMode::NonRecursive)?;
    Ok(w)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{Duration, Instant};

    fn write(dir: &Path, name: &str, text: &str) { std::fs::write(dir.join(name), text).unwrap(); }

    #[test]
    fn changing_one_setting_keeps_the_rest_of_the_file() {
        let t = tempfile::tempdir().unwrap();
        write(t.path(), "settings.json", r#"{ "thinking": "timer", "agents": { "claude": { "permission_mode": "default" } } }"#);
        set_key(t.path(), "density", "comfortable").unwrap();
        set_key(t.path(), "thinking", "hidden").unwrap();
        let (s, _) = load(t.path()).unwrap();
        assert_eq!((s.density.as_str(), s.thinking.as_str()), ("comfortable", "hidden"));
        assert_eq!(s.agents["claude"].permission_mode.as_deref(), Some("default"), "other keys survive");
    }

    #[test]
    fn a_bad_key_a_bad_value_and_a_damaged_file_are_refused_without_changes() {
        let t = tempfile::tempdir().unwrap();
        assert!(set_key(t.path(), "agents", "x").is_err());
        assert!(set_key(t.path(), "density", "huge").is_err());
        assert!(set_key(t.path(), "theme", "Not A Theme!").is_err());
        write(t.path(), "settings.json", "{ nope");
        assert!(set_key(t.path(), "density", "compact").is_err());
        assert_eq!(std::fs::read_to_string(t.path().join("settings.json")).unwrap(), "{ nope");
    }

    #[test]
    fn defaults_load_with_no_file() {
        let dir = tempfile::tempdir().unwrap();
        let (s, l) = load(dir.path()).unwrap();
        assert_eq!(s, Settings::default());
        assert!(l.notices.is_empty());
        assert_eq!(s.density, "compact");
    }

    #[test]
    fn local_overrides_settings_which_override_defaults() {
        let dir = tempfile::tempdir().unwrap();
        write(dir.path(), "settings.json", r#"{"density":"comfortable","theme":"dracula","agents":{"claude":{"extra_args":["--x"]}}}"#);
        write(dir.path(), "local.json", r#"{"theme":"nord","agents":{"claude":{"path":"/opt/claude"}}}"#);
        let (s, _) = load(dir.path()).unwrap();
        assert_eq!(s.density, "comfortable");
        assert_eq!(s.theme, "nord");
        let c = &s.agents["claude"];
        assert_eq!(c.path.as_deref(), Some("/opt/claude"));
        assert_eq!(c.extra_args, vec!["--x"], "objects merge key by key");
    }

    #[test]
    fn unknown_keys_do_not_break_loading() {
        let dir = tempfile::tempdir().unwrap();
        write(dir.path(), "settings.json", r#"{"future_key":{"a":1},"density":"comfortable"}"#);
        let (s, _) = load(dir.path()).unwrap();
        assert_eq!(s.density, "comfortable");
    }

    #[test]
    fn invalid_file_keeps_last_good_values_with_a_notice() {
        let dir = tempfile::tempdir().unwrap();
        write(dir.path(), "settings.json", r#"{"density":"comfortable"}"#);
        let store = Store::open(dir.path().to_path_buf());
        assert_eq!(store.get().0.density, "comfortable");
        write(dir.path(), "settings.json", "{ not json");
        let (s, notices) = store.reload().expect("notice is a change");
        assert_eq!(s.density, "comfortable", "last good values stay");
        assert_eq!(notices.len(), 1);
        assert!(std::fs::read_to_string(dir.path().join("settings.json")).unwrap().contains("not json"), "never overwritten");
        write(dir.path(), "settings.json", r#"{"density":"compact"}"#);
        let (s, notices) = store.reload().unwrap();
        assert_eq!(s.density, "compact");
        assert!(notices.is_empty());
    }

    #[test]
    fn a_hand_edit_changes_the_value_live() {
        let dir = tempfile::tempdir().unwrap();
        let store = Store::open(dir.path().to_path_buf());
        let (tx, rx) = std::sync::mpsc::channel();
        let _w = watch(store.clone(), move |s, _| { let _ = tx.send(s); }).unwrap();
        std::thread::sleep(Duration::from_millis(200));
        write(dir.path(), "settings.json", r#"{"chat_width":"column"}"#);
        let start = Instant::now();
        let mut got = None;
        while start.elapsed() < Duration::from_secs(5) {
            if let Ok(s) = rx.recv_timeout(Duration::from_millis(200)) { got = Some(s); if got.as_ref().unwrap().chat_width == "column" { break; } }
        }
        assert_eq!(got.expect("a change event").chat_width, "column");
    }
}
