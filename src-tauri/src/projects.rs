//! The project list (story 3.1): `projects.json` in the Halter folder. A project is a folder with
//! entries under it. An entry has a kind (agent, terminal, files) that later epics plug into; an
//! agent entry carries its `agent_kind` (RULE-12).
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct EntryRec {
    pub id: String,
    /// "agent", "terminal" or "files".
    pub kind: String,
    pub agent_kind: Option<String>,
    /// The agent's session id, saved once the session starts, so reopening can resume it.
    #[serde(default)]
    pub session_id: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Project {
    pub id: String,
    pub path: String,
    pub name: String,
    pub entries: Vec<EntryRec>,
}

#[derive(Serialize, Deserialize)]
struct File { version: u32, projects: Vec<Project> }

fn file(root: &Path) -> PathBuf { root.join("projects.json") }

/// A missing or unreadable file gives an empty list. The user's data is never replaced on a read.
pub fn load(root: &Path) -> Vec<Project> {
    std::fs::read_to_string(file(root))
        .ok()
        .and_then(|t| serde_json::from_str::<File>(&t).ok())
        .map(|f| f.projects)
        .unwrap_or_default()
}

fn save(root: &Path, projects: &[Project]) -> std::io::Result<()> {
    std::fs::create_dir_all(root)?;
    let text = serde_json::to_string_pretty(&File { version: 1, projects: projects.to_vec() }).unwrap_or_default();
    // Write then rename, so a crash never leaves half a file.
    let tmp = root.join("projects.json.tmp");
    std::fs::write(&tmp, text)?;
    std::fs::rename(tmp, file(root))
}

/// Adds a folder with one agent entry. A folder already in the list is not added twice.
pub fn add(root: &Path, path: &str) -> std::io::Result<Vec<Project>> {
    let mut projects = load(root);
    if !projects.iter().any(|p| p.path == path) {
        let name = Path::new(path).file_name().and_then(|n| n.to_str()).unwrap_or(path).to_string();
        projects.push(Project {
            id: uuid::Uuid::new_v4().to_string(),
            path: path.to_string(),
            name,
            entries: vec![EntryRec { id: uuid::Uuid::new_v4().to_string(), kind: "agent".into(), agent_kind: Some("claude".into()), session_id: None }],
        });
        save(root, &projects)?;
    }
    Ok(projects)
}

pub fn session_of(root: &Path, entry_id: &str) -> Option<String> {
    load(root).iter().flat_map(|p| &p.entries).find(|e| e.id == entry_id).and_then(|e| e.session_id.clone())
}

/// Saves the session id of an entry. Nothing is written if it is already that value.
pub fn set_session(root: &Path, entry_id: &str, session_id: &str) -> std::io::Result<()> {
    let mut projects = load(root);
    let Some(entry) = projects.iter_mut().flat_map(|p| p.entries.iter_mut()).find(|e| e.id == entry_id) else { return Ok(()) };
    if entry.session_id.as_deref() == Some(session_id) { return Ok(()); }
    entry.session_id = Some(session_id.to_string());
    save(root, &projects)
}

/// Removes a project and returns the list plus the removed entry ids, so the core can stop them.
pub fn remove(root: &Path, id: &str) -> std::io::Result<(Vec<Project>, Vec<String>)> {
    let mut projects = load(root);
    let gone: Vec<String> = projects.iter().filter(|p| p.id == id).flat_map(|p| p.entries.iter().map(|e| e.id.clone())).collect();
    projects.retain(|p| p.id != id);
    save(root, &projects)?;
    Ok((projects, gone))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn two_projects_survive_a_restart() {
        let t = tempfile::tempdir().unwrap();
        assert!(load(t.path()).is_empty());
        add(t.path(), "/a/one").unwrap();
        add(t.path(), "/b/two").unwrap();
        let again = load(t.path()); // a new launch reads the file
        assert_eq!(again.iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["one", "two"]);
        assert!(again.iter().all(|p| p.entries.len() == 1 && p.entries[0].kind == "agent" && p.entries[0].agent_kind.as_deref() == Some("claude")));
    }

    #[test]
    fn the_session_id_is_saved_per_entry_and_survives_a_restart() {
        let t = tempfile::tempdir().unwrap();
        let list = add(t.path(), "/a/one").unwrap();
        let entry = list[0].entries[0].id.clone();
        assert_eq!(session_of(t.path(), &entry), None);
        set_session(t.path(), &entry, "sess-1").unwrap();
        set_session(t.path(), "unknown-entry", "x").unwrap(); // an unknown entry is ignored
        assert_eq!(session_of(t.path(), &entry), Some("sess-1".into()));
    }

    #[test]
    fn an_old_file_without_session_ids_still_loads() {
        let t = tempfile::tempdir().unwrap();
        std::fs::write(t.path().join("projects.json"), r#"{"version":1,"projects":[{"id":"p","path":"/a","name":"a","entries":[{"id":"e","kind":"agent","agent_kind":"claude"}]}]}"#).unwrap();
        assert_eq!(load(t.path())[0].entries[0].session_id, None);
    }

    #[test]
    fn the_same_folder_is_not_added_twice_and_remove_reports_entries() {
        let t = tempfile::tempdir().unwrap();
        add(t.path(), "/a/one").unwrap();
        let list = add(t.path(), "/a/one").unwrap();
        assert_eq!(list.len(), 1);
        let (rest, gone) = remove(t.path(), &list[0].id).unwrap();
        assert!(rest.is_empty());
        assert_eq!(gone, vec![list[0].entries[0].id.clone()]);
    }

    #[test]
    fn a_damaged_file_reads_as_empty_and_is_not_overwritten_by_a_read() {
        let t = tempfile::tempdir().unwrap();
        std::fs::write(t.path().join("projects.json"), "{ not json").unwrap();
        assert!(load(t.path()).is_empty());
        assert_eq!(std::fs::read_to_string(t.path().join("projects.json")).unwrap(), "{ not json");
    }
}
