//! iCloud sync of `settings.json` (story 8.9, storage-and-settings.md). The file lives in iCloud Drive
//! as a normal file. Halter needs no entitlement. Only `settings.json` syncs: `local.json`, projects,
//! state and drafts stay on each Mac.
use serde::Serialize;
use serde_json::{Value, json};
use std::path::{Path, PathBuf};

const UNAVAILABLE: &str = "Unavailable: iCloud Drive is off";

/// iCloud Drive's folder. `HALTER_ICLOUD` overrides it for tests.
pub fn icloud_base() -> PathBuf {
    if let Some(p) = std::env::var_os("HALTER_ICLOUD") { return PathBuf::from(p); }
    let home = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
    home.join("Library/Mobile Documents/com~apple~CloudDocs")
}

/// Dev builds use their own folder, so they never mix with release builds.
pub fn folder_name() -> &'static str { if cfg!(debug_assertions) { "Halter Dev" } else { "Halter" } }

pub fn synced_dir(base: &Path) -> PathBuf { base.join(folder_name()) }
pub fn available(base: &Path) -> bool { base.is_dir() }

/// Whether this Mac asked for sync. It is read from `local.json` only, so a synced file cannot switch it.
pub fn enabled(root: &Path) -> bool {
    std::fs::read_to_string(root.join("local.json")).ok()
        .and_then(|t| serde_json::from_str::<Value>(&t).ok())
        .and_then(|v| v["sync"]["enabled"].as_bool())
        .unwrap_or(false)
}

fn set_enabled(root: &Path, on: bool) -> Result<(), String> {
    let path = root.join("local.json");
    let mut doc: Value = match std::fs::read_to_string(&path) {
        Ok(t) => serde_json::from_str(&t).map_err(|_| "local.json is not valid JSON; fix it by hand first".to_string())?,
        Err(_) => json!({}),
    };
    let Value::Object(map) = &mut doc else { return Err("local.json must hold an object".into()) };
    map.insert("sync".into(), json!({ "enabled": on }));
    std::fs::create_dir_all(root).map_err(|e| e.to_string())?;
    std::fs::write(&path, serde_json::to_string_pretty(&doc).unwrap() + "\n").map_err(|e| e.to_string())
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Status { pub enabled: bool, pub available: bool, pub message: Option<String> }

pub fn status(root: &Path, base: &Path) -> Status {
    let (on, ok) = (enabled(root), available(base));
    Status { enabled: on, available: ok, message: if ok { None } else { Some(UNAVAILABLE.into()) } }
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Outcome { Done, RemoteExists }

/// Turns sync on. When iCloud already holds a `settings.json` from another Mac, nothing changes until
/// the caller asks again with `use_remote`. Then the local file is kept as `settings.local-backup.json`.
pub fn enable(root: &Path, base: &Path, use_remote: bool) -> Result<Outcome, String> {
    if !available(base) { return Err(UNAVAILABLE.into()); }
    let dir = synced_dir(base);
    let remote = dir.join("settings.json");
    let local = root.join("settings.json");
    // A file from another Mac may still be an undownloaded placeholder: treat it as there.
    if remote.exists() || dir.join(".settings.json.icloud").exists() {
        if !use_remote { return Ok(Outcome::RemoteExists); }
        if local.exists() { std::fs::copy(&local, root.join("settings.local-backup.json")).map_err(|e| e.to_string())?; }
        if !remote.exists() { ask_download(&remote); }
    } else {
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        if local.exists() { std::fs::copy(&local, &remote).map_err(|e| e.to_string())?; }
        else { std::fs::write(&remote, "{}\n").map_err(|e| e.to_string())?; }
    }
    set_enabled(root, true)?;
    Ok(Outcome::Done)
}

/// Turns sync off. The synced file is copied back to the local folder.
pub fn disable(root: &Path, base: &Path) -> Result<(), String> {
    let remote = synced_dir(base).join("settings.json");
    if remote.exists() {
        std::fs::create_dir_all(root).map_err(|e| e.to_string())?;
        std::fs::copy(&remote, root.join("settings.json")).map_err(|e| e.to_string())?;
    }
    set_enabled(root, false)
}

/// Asks iCloud to download a placeholder. One request runs at a time, and it is waited on, so no process is left behind.
fn ask_download(file: &Path) {
    use std::sync::atomic::{AtomicBool, Ordering};
    static RUNNING: AtomicBool = AtomicBool::new(false);
    if RUNNING.swap(true, Ordering::SeqCst) { return; }
    let file = file.to_path_buf();
    std::thread::spawn(move || {
        let _ = std::process::Command::new("brctl").arg("download").arg(&file).status();
        std::thread::sleep(std::time::Duration::from_secs(30));
        RUNNING.store(false, Ordering::SeqCst);
    });
}

/// What reading the synced file found.
pub enum Read { File(PathBuf, Vec<String>), Waiting(Vec<String>), Missing(Vec<String>) }

/// Finds the file to read in the synced folder. Handles an undownloaded placeholder and conflict copies.
pub fn locate(base: &Path) -> Read {
    let dir = synced_dir(base);
    let file = dir.join("settings.json");
    let mut notices = Vec::new();
    // iCloud shows an undownloaded file as `.settings.json.icloud`.
    let placeholder = dir.join(".settings.json.icloud");
    if !file.exists() && placeholder.exists() {
        ask_download(&file);
        notices.push("Settings are still downloading from iCloud. Halter keeps the last values.".into());
        return Read::Waiting(notices);
    }
    if !file.exists() { return Read::Missing(notices); }
    if let Some(n) = resolve_conflicts(&dir) { notices.push(n); }
    Read::File(file, notices)
}

/// iCloud names conflict copies `settings 2.json`. The newest file wins and every other copy becomes a backup.
pub fn resolve_conflicts(dir: &Path) -> Option<String> {
    let mut copies: Vec<PathBuf> = std::fs::read_dir(dir).ok()?.flatten().map(|e| e.path()).filter(|p| {
        let n = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
        n.starts_with("settings ") && n.ends_with(".json")
    }).collect();
    if copies.is_empty() { return None; }
    let main = dir.join("settings.json");
    let mtime = |p: &Path| std::fs::metadata(p).and_then(|m| m.modified()).unwrap_or(std::time::UNIX_EPOCH);
    copies.sort_by_key(|p| mtime(p));
    let newest = copies.last().cloned()?;
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    if mtime(&newest) > mtime(&main) {
        let _ = std::fs::rename(&main, dir.join(format!("settings.conflict-backup-{stamp}.json")));
        let _ = std::fs::rename(&newest, &main);
        copies.pop();
    }
    for (i, c) in copies.iter().enumerate() {
        let _ = std::fs::rename(c, dir.join(format!("settings.conflict-backup-{stamp}-{i}.json")));
    }
    Some("iCloud made a conflict copy of settings. The newest file won. The other is kept as a backup in the same folder.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    fn dirs(tag: &str) -> (PathBuf, PathBuf) {
        let t = std::env::temp_dir().join(format!("halter-sync-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&t);
        let (root, base) = (t.join("local"), t.join("icloud"));
        std::fs::create_dir_all(&root).unwrap();
        std::fs::create_dir_all(&base).unwrap();
        (root, base)
    }

    #[test]
    fn turning_on_moves_the_file_to_icloud_and_off_brings_it_back() {
        let (root, base) = dirs("onoff");
        std::fs::write(root.join("settings.json"), r#"{"theme":"nord"}"#).unwrap();
        assert_eq!(enable(&root, &base, false).unwrap(), Outcome::Done);
        assert!(enabled(&root));
        assert_eq!(std::fs::read_to_string(synced_dir(&base).join("settings.json")).unwrap(), r#"{"theme":"nord"}"#);
        std::fs::write(synced_dir(&base).join("settings.json"), r#"{"theme":"dracula"}"#).unwrap();
        disable(&root, &base).unwrap();
        assert!(!enabled(&root));
        assert_eq!(std::fs::read_to_string(root.join("settings.json")).unwrap(), r#"{"theme":"dracula"}"#);
    }

    #[test]
    fn a_file_from_another_mac_asks_first_and_the_local_one_is_backed_up() {
        let (root, base) = dirs("remote");
        std::fs::create_dir_all(synced_dir(&base)).unwrap();
        std::fs::write(synced_dir(&base).join("settings.json"), r#"{"theme":"nord"}"#).unwrap();
        std::fs::write(root.join("settings.json"), r#"{"theme":"gruvbox-dark"}"#).unwrap();
        assert_eq!(enable(&root, &base, false).unwrap(), Outcome::RemoteExists);
        assert!(!enabled(&root));
        assert_eq!(enable(&root, &base, true).unwrap(), Outcome::Done);
        assert_eq!(std::fs::read_to_string(root.join("settings.local-backup.json")).unwrap(), r#"{"theme":"gruvbox-dark"}"#);
        assert_eq!(std::fs::read_to_string(synced_dir(&base).join("settings.json")).unwrap(), r#"{"theme":"nord"}"#);
    }

    #[test]
    fn icloud_off_is_reported_and_nothing_changes() {
        let (root, base) = dirs("off");
        let gone = base.join("missing");
        assert_eq!(enable(&root, &gone, false).unwrap_err(), "Unavailable: iCloud Drive is off");
        assert_eq!(status(&root, &gone).message.as_deref(), Some("Unavailable: iCloud Drive is off"));
        assert!(!enabled(&root));
    }

    #[test]
    fn a_placeholder_keeps_the_last_values() {
        let (_root, base) = dirs("placeholder");
        std::fs::create_dir_all(synced_dir(&base)).unwrap();
        std::fs::write(synced_dir(&base).join(".settings.json.icloud"), "").unwrap();
        assert!(matches!(locate(&base), Read::Waiting(_)));
    }

    #[test]
    fn a_conflict_copy_leaves_the_newest_file_and_a_backup() {
        let (_root, base) = dirs("conflict");
        let d = synced_dir(&base);
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("settings.json"), r#"{"theme":"old"}"#).unwrap();
        std::thread::sleep(Duration::from_millis(1100));
        std::fs::write(d.join("settings 2.json"), r#"{"theme":"new"}"#).unwrap();
        let Read::File(f, notices) = locate(&base) else { panic!("expected a file") };
        assert_eq!(std::fs::read_to_string(f).unwrap(), r#"{"theme":"new"}"#);
        assert_eq!(notices.len(), 1);
        let backups: Vec<_> = std::fs::read_dir(&d).unwrap().flatten().filter(|e| e.file_name().to_string_lossy().contains("conflict-backup")).collect();
        assert_eq!(backups.len(), 1);
        assert_eq!(std::fs::read_to_string(backups[0].path()).unwrap(), r#"{"theme":"old"}"#);
        assert!(!d.join("settings 2.json").exists());
    }

    #[test]
    fn the_older_conflict_copy_loses() {
        let (_root, base) = dirs("older");
        let d = synced_dir(&base);
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("settings 2.json"), r#"{"theme":"stale"}"#).unwrap();
        std::thread::sleep(Duration::from_millis(1100));
        std::fs::write(d.join("settings.json"), r#"{"theme":"fresh"}"#).unwrap();
        let Read::File(f, _) = locate(&base) else { panic!() };
        assert_eq!(std::fs::read_to_string(f).unwrap(), r#"{"theme":"fresh"}"#);
    }
}
