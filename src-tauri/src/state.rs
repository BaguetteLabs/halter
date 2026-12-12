//! Small app state that is not a setting, such as the last folder opened.
//! Lives in `state.json` next to the settings. Story 3.x replaces this with the project list.
use std::path::{Path, PathBuf};

fn file(root: &Path) -> PathBuf { root.join("state.json") }

/// The last folder, only if it still exists.
pub fn last_folder(root: &Path) -> Option<String> {
    let text = std::fs::read_to_string(file(root)).ok()?;
    let v: serde_json::Value = serde_json::from_str(&text).ok()?;
    let dir = v.get("last_folder")?.as_str()?.to_string();
    Path::new(&dir).is_dir().then_some(dir)
}

pub fn set_last_folder(root: &Path, dir: &str) -> std::io::Result<()> {
    std::fs::create_dir_all(root)?;
    std::fs::write(file(root), serde_json::json!({ "last_folder": dir }).to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remembers_a_folder_that_exists() {
        let t = tempfile::tempdir().unwrap();
        let dir = t.path().join("proj");
        std::fs::create_dir(&dir).unwrap();
        assert_eq!(last_folder(t.path()), None);
        set_last_folder(t.path(), dir.to_str().unwrap()).unwrap();
        assert_eq!(last_folder(t.path()), Some(dir.to_str().unwrap().to_string()));
        std::fs::remove_dir(&dir).unwrap();
        assert_eq!(last_folder(t.path()), None);
    }
}
