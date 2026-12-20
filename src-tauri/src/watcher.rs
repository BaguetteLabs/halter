//! Watches each project's folder for changes made by anything (story 7.5). The UI merges these with the
//! agent's own edits to show dots in the file tree. Events for `.git`, `node_modules`, `target` and other
//! generated folders are dropped here.
use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use std::{collections::HashMap, path::{Path, PathBuf}, sync::Mutex};

const SKIP: &[&str] = &[".git", "node_modules", "target", "dist", "build", ".next", ".venv", "__pycache__", ".DS_Store"];

/// The path relative to the project, or `None` for generated folders and paths outside the project.
pub fn relevant(root: &Path, path: &Path) -> Option<String> {
    let rel = path.strip_prefix(root).ok()?;
    if rel.components().any(|c| SKIP.contains(&c.as_os_str().to_string_lossy().as_ref())) { return None; }
    let s = rel.to_string_lossy().into_owned();
    if s.is_empty() { None } else { Some(s) }
}

#[derive(Default)]
pub struct Watches(Mutex<HashMap<String, (PathBuf, RecommendedWatcher)>>);

impl Watches {
    /// Makes the set of watched projects exactly `wanted` (id, path). `on_change(id, rels)` is called per batch.
    pub fn set(&self, wanted: Vec<(String, PathBuf)>, on_change: impl Fn(String, Vec<String>) + Send + Sync + Clone + 'static) {
        let mut map = self.0.lock().unwrap();
        map.retain(|id, (p, _)| wanted.iter().any(|(wid, wp)| wid == id && wp == p));
        for (id, path) in wanted {
            if map.contains_key(&id) { continue; }
            // FSEvents reports real paths, so a project opened through a symlink needs its real path to match.
            let root = path.canonicalize().unwrap_or_else(|_| path.clone());
            let (pid, cb) = (id.clone(), on_change.clone());
            let w = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
                let Ok(ev) = res else { return };
                if matches!(ev.kind, notify::EventKind::Access(_)) { return; }
                let rels: Vec<String> = ev.paths.iter().filter_map(|p| relevant(&root, p)).collect();
                if !rels.is_empty() { cb(pid.clone(), rels); }
            });
            if let Ok(mut w) = w {
                if w.watch(&path, RecursiveMode::Recursive).is_ok() { map.insert(id, (path, w)); }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{Duration, Instant};

    #[test]
    fn generated_folders_and_outside_paths_are_dropped() {
        let root = Path::new("/p");
        assert_eq!(relevant(root, Path::new("/p/src/a.ts")).as_deref(), Some("src/a.ts"));
        assert_eq!(relevant(root, Path::new("/p/.git/index")), None);
        assert_eq!(relevant(root, Path::new("/p/node_modules/x/y.js")), None);
        assert_eq!(relevant(root, Path::new("/other/a.ts")), None);
        assert_eq!(relevant(root, Path::new("/p")), None);
    }

    #[test]
    fn a_changed_file_is_reported() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().canonicalize().unwrap();
        let (tx, rx) = std::sync::mpsc::channel();
        let tx = std::sync::Mutex::new(tx);
        let hub = Watches::default();
        let tx = std::sync::Arc::new(tx);
        hub.set(vec![("p1".into(), root.clone())], move |id, rels| { let _ = tx.lock().unwrap().send((id, rels)); });
        std::thread::sleep(Duration::from_millis(300));
        std::fs::write(root.join("auto.txt"), "x").unwrap();
        let start = Instant::now();
        let mut seen = false;
        while start.elapsed() < Duration::from_secs(5) {
            if let Ok((id, rels)) = rx.recv_timeout(Duration::from_millis(200)) {
                if id == "p1" && rels.iter().any(|r| r == "auto.txt") { seen = true; break; }
            }
        }
        assert!(seen);
    }
}
