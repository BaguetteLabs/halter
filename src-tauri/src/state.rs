//! Small app state that is not a setting, such as the entry that was open last.
//! Lives in `state.json` next to the settings.
use std::path::{Path, PathBuf};

fn file(root: &Path) -> PathBuf { root.join("state.json") }

pub fn last_entry(root: &Path) -> Option<String> {
    let text = std::fs::read_to_string(file(root)).ok()?;
    let v: serde_json::Value = serde_json::from_str(&text).ok()?;
    v.get("last_entry")?.as_str().map(str::to_string)
}

pub fn set_last_entry(root: &Path, id: &str) -> std::io::Result<()> {
    std::fs::create_dir_all(root)?;
    std::fs::write(file(root), serde_json::json!({ "last_entry": id }).to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remembers_the_last_entry() {
        let t = tempfile::tempdir().unwrap();
        assert_eq!(last_entry(t.path()), None);
        set_last_entry(t.path(), "e1").unwrap();
        assert_eq!(last_entry(t.path()), Some("e1".into()));
    }
}
