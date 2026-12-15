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
            entries: vec![EntryRec { id: uuid::Uuid::new_v4().to_string(), kind: "agent".into(), agent_kind: Some("claude".into()) }],
        });
        save(root, &projects)?;
    }
    Ok(projects)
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
