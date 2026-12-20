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
    /// A name the user chose. `None` means the sidebar's own label ("Agent 2").
    #[serde(default)]
    pub name: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Project {
    pub id: String,
    pub path: String,
    pub name: String,
    pub entries: Vec<EntryRec>,
    /// A color chosen by the user, as `#rrggbb`. `None` means derive it from the logo.
    #[serde(default)]
    pub color: Option<String>,
    /// A logo image chosen by the user (a path). `None` means find one in the project.
    #[serde(default)]
    pub logo: Option<String>,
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
            color: None,
            logo: None,
            entries: vec![EntryRec { id: uuid::Uuid::new_v4().to_string(), kind: "agent".into(), agent_kind: Some("claude".into()), session_id: None, name: None }],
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

/// Adds an agent entry to a project. A project can hold several (FR-18), each with its own session.
pub fn add_agent(root: &Path, project_id: &str) -> std::io::Result<(Vec<Project>, Option<String>)> { add_entry(root, project_id, "agent") }

/// Adds an entry of a kind: "agent", "terminal" or "files". An unknown kind adds nothing.
pub fn add_entry(root: &Path, project_id: &str, kind: &str) -> std::io::Result<(Vec<Project>, Option<String>)> {
    let mut projects = load(root);
    let mut new_id = None;
    if !matches!(kind, "agent" | "terminal" | "files") { return Ok((projects, None)); }
    if let Some(p) = projects.iter_mut().find(|p| p.id == project_id) {
        let id = uuid::Uuid::new_v4().to_string();
        let agent_kind = (kind == "agent").then(|| "claude".to_string());
        p.entries.push(EntryRec { id: id.clone(), kind: kind.into(), agent_kind, session_id: None, name: None });
        new_id = Some(id);
        save(root, &projects)?;
    }
    Ok((projects, new_id))
}

/// Renames an entry. An empty name goes back to the default label.
pub fn rename_entry(root: &Path, entry_id: &str, name: &str) -> Result<Vec<Project>, String> {
    let name = name.trim();
    if name.len() > 40 { return Err("The name must be 40 characters or fewer.".into()); }
    let mut projects = load(root);
    let Some(e) = projects.iter_mut().flat_map(|p| p.entries.iter_mut()).find(|e| e.id == entry_id) else { return Err("no such entry".into()) };
    e.name = if name.is_empty() { None } else { Some(name.to_string()) };
    save(root, &projects).map_err(|e| e.to_string())?;
    Ok(projects)
}

/// Removes one entry. The last entry of a project stays, so a project is never left empty.
pub fn remove_entry(root: &Path, entry_id: &str) -> std::io::Result<Vec<Project>> {
    let mut projects = load(root);
    for p in projects.iter_mut() {
        if p.entries.len() > 1 { p.entries.retain(|e| e.id != entry_id); }
    }
    save(root, &projects)?;
    Ok(projects)
}

/// Sets or clears the color and logo of a project. `reset` clears both.
pub fn customize(root: &Path, id: &str, name: Option<&str>, color: Option<&str>, logo: Option<&str>, reset: bool) -> Result<Vec<Project>, String> {
    if let Some(c) = color {
        let ok = c.len() == 7 && c.starts_with('#') && c[1..].chars().all(|x| x.is_ascii_hexdigit());
        if !ok { return Err(format!("{c} is not a color like #2ec4b6")); }
    }
    if let Some(n) = name { if n.trim().is_empty() || n.len() > 60 { return Err("The name must be 1 to 60 characters.".into()); } }
    let mut projects = load(root);
    let Some(p) = projects.iter_mut().find(|p| p.id == id) else { return Err("no such project".into()) };
    if reset {
        p.color = None;
        p.logo = None;
    } else {
        if let Some(c) = color { p.color = Some(c.to_string()); }
        if let Some(l) = logo { p.logo = Some(l.to_string()); }
        if let Some(n) = name { p.name = n.trim().to_string(); }
    }
    save(root, &projects).map_err(|e| e.to_string())?;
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
    fn a_project_holds_several_agents_with_separate_sessions() {
        let t = tempfile::tempdir().unwrap();
        let list = add(t.path(), "/a/one").unwrap();
        let (list, new_id) = add_agent(t.path(), &list[0].id).unwrap();
        let new_id = new_id.unwrap();
        assert_eq!(list[0].entries.len(), 2);
        set_session(t.path(), &list[0].entries[0].id, "s1").unwrap();
        set_session(t.path(), &new_id, "s2").unwrap();
        assert_eq!(session_of(t.path(), &list[0].entries[0].id), Some("s1".into()));
        assert_eq!(session_of(t.path(), &new_id), Some("s2".into()));
        assert_eq!(add_agent(t.path(), "unknown").unwrap().1, None);
    }

    #[test]
    fn a_project_can_hold_a_terminal_entry_and_an_unknown_kind_adds_nothing() {
        let t = tempfile::tempdir().unwrap();
        let id = add(t.path(), "/a/one").unwrap()[0].id.clone();
        let (list, new_id) = add_entry(t.path(), &id, "terminal").unwrap();
        let e = list[0].entries.iter().find(|e| Some(&e.id) == new_id.as_ref()).unwrap();
        assert_eq!((e.kind.as_str(), e.agent_kind.clone()), ("terminal", None));
        assert_eq!(add_entry(t.path(), &id, "files-or-whatever").unwrap().1, None);
        assert_eq!(load(t.path())[0].entries.len(), 2);
    }

    #[test]
    fn the_last_entry_of_a_project_cannot_be_removed() {
        let t = tempfile::tempdir().unwrap();
        let list = add(t.path(), "/a/one").unwrap();
        let only = list[0].entries[0].id.clone();
        assert_eq!(remove_entry(t.path(), &only).unwrap()[0].entries.len(), 1);
        let (list, new_id) = add_agent(t.path(), &list[0].id).unwrap();
        let after = remove_entry(t.path(), &new_id.unwrap()).unwrap();
        assert_eq!(after[0].entries.len(), 1);
        assert_eq!(list[0].entries.len(), 2);
    }

    #[test]
    fn a_color_and_logo_override_persists_and_can_be_reset() {
        let t = tempfile::tempdir().unwrap();
        let id = add(t.path(), "/a/one").unwrap()[0].id.clone();
        customize(t.path(), &id, None, Some("#2ec4b6"), Some("/x/logo.png"), false).unwrap();
        let p = &load(t.path())[0];
        assert_eq!((p.color.as_deref(), p.logo.as_deref()), (Some("#2ec4b6"), Some("/x/logo.png")));
        customize(t.path(), &id, Some("My app"), None, None, false).unwrap();
        assert_eq!(load(t.path())[0].name, "My app");
        customize(t.path(), &id, None, None, None, true).unwrap();
        assert_eq!((load(t.path())[0].color.clone(), load(t.path())[0].logo.clone()), (None, None));
    }

    #[test]
    fn bad_colors_and_unknown_projects_are_refused() {
        let t = tempfile::tempdir().unwrap();
        let id = add(t.path(), "/a/one").unwrap()[0].id.clone();
        assert!(customize(t.path(), &id, None, Some("red"), None, false).is_err());
        assert!(customize(t.path(), &id, None, Some("#12345"), None, false).is_err());
        assert!(customize(t.path(), "nope", None, Some("#112233"), None, false).is_err());
        assert!(customize(t.path(), &id, Some("  "), None, None, false).is_err());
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

    #[test]
    fn an_entry_can_be_renamed_and_the_name_cleared() {
        let t = tempfile::tempdir().unwrap();
        let list = add(t.path(), "/tmp/x").unwrap();
        let id = list[0].entries[0].id.clone();
        let list = rename_entry(t.path(), &id, "  Backend  ").unwrap();
        assert_eq!(list[0].entries[0].name.as_deref(), Some("Backend"));
        assert_eq!(load(t.path())[0].entries[0].name.as_deref(), Some("Backend"));
        let list = rename_entry(t.path(), &id, "").unwrap();
        assert_eq!(list[0].entries[0].name, None);
        assert!(rename_entry(t.path(), &id, &"x".repeat(41)).is_err());
        assert!(rename_entry(t.path(), "nope", "a").is_err());
    }
}
