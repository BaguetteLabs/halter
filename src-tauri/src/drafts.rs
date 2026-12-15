//! Unsent text per entry (story 3.6), kept in `drafts.json` so it survives a restart.
//! An empty draft is removed. A damaged file reads as no drafts.
use std::{collections::BTreeMap, path::{Path, PathBuf}};

fn file(root: &Path) -> PathBuf { root.join("drafts.json") }

pub fn load(root: &Path) -> BTreeMap<String, String> {
    std::fs::read_to_string(file(root)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

pub fn set(root: &Path, entry_id: &str, text: &str) -> std::io::Result<()> {
    let mut all = load(root);
    if text.is_empty() { all.remove(entry_id); } else { all.insert(entry_id.to_string(), text.to_string()); }
    std::fs::create_dir_all(root)?;
    let tmp = root.join("drafts.json.tmp");
    std::fs::write(&tmp, serde_json::to_string(&all).unwrap_or_default())?;
    std::fs::rename(tmp, file(root))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn drafts_are_kept_per_entry_and_survive_a_restart() {
        let t = tempfile::tempdir().unwrap();
        set(t.path(), "a", "hello").unwrap();
        set(t.path(), "b", "other").unwrap();
        let again = load(t.path());
        assert_eq!((again.get("a").map(String::as_str), again.get("b").map(String::as_str)), (Some("hello"), Some("other")));
    }

    #[test]
    fn an_empty_draft_is_removed_and_a_bad_file_is_ignored() {
        let t = tempfile::tempdir().unwrap();
        set(t.path(), "a", "x").unwrap();
        set(t.path(), "a", "").unwrap();
        assert!(load(t.path()).is_empty());
        std::fs::write(t.path().join("drafts.json"), "{ nope").unwrap();
        assert!(load(t.path()).is_empty());
    }
}
