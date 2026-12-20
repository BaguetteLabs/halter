//! Optional `halter.json` at a project's root (story 8.8). Only identity and presentation keys apply.
//! Anything else is ignored with a notice. The file is never rewritten, except by "Create halter.json"
//! when none exists.
use serde::Serialize;
use serde_json::{Map, Value};
use std::path::Path;

pub const FILE: &str = "halter.json";
const ALLOWED: &[&str] = &["name", "color", "theme", "density", "chat_width", "subagent_panes", "thinking", "send_key"];

#[derive(Serialize, Default, Debug, PartialEq)]
pub struct ProjectConfig {
    pub values: Map<String, Value>,
    pub notices: Vec<String>,
}

pub fn read(dir: &Path) -> ProjectConfig {
    let mut out = ProjectConfig::default();
    let Ok(text) = std::fs::read_to_string(dir.join(FILE)) else { return out };
    let Ok(Value::Object(map)) = serde_json::from_str::<Value>(&text) else {
        out.notices.push("halter.json is not valid JSON. Halter ignored it.".into());
        return out;
    };
    for (k, v) in map {
        if ALLOWED.contains(&k.as_str()) && v.is_string() {
            out.values.insert(k, v);
        } else if ALLOWED.contains(&k.as_str()) {
            out.notices.push(format!("halter.json: \"{k}\" must be text. Halter ignored it."));
        } else {
            out.notices.push(format!("halter.json: \"{k}\" cannot be set per project. Halter ignored it."));
        }
    }
    out
}

/// Writes a starter file. Never overwrites an existing one.
pub fn create(dir: &Path, name: &str) -> Result<(), String> {
    let path = dir.join(FILE);
    if path.exists() { return Err("halter.json already exists. Halter did not change it.".into()); }
    let body = serde_json::to_string_pretty(&serde_json::json!({ "name": name })).unwrap();
    std::fs::write(&path, body + "\n").map_err(|e| format!("Could not write halter.json: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn tmp(text: Option<&str>) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("halter-pc-{}", uuid_like()));
        std::fs::create_dir_all(&d).unwrap();
        if let Some(t) = text { std::fs::write(d.join(FILE), t).unwrap(); }
        d
    }
    fn uuid_like() -> String { format!("{:?}", std::time::SystemTime::now()).replace(|c: char| !c.is_ascii_digit(), "") + &std::thread::current().name().unwrap_or("t").replace(|c: char| !c.is_alphanumeric(), "") }

    #[test]
    fn theme_and_width_apply() {
        let d = tmp(Some(r#"{"theme":"nord","chat_width":"column"}"#));
        let c = read(&d);
        assert_eq!(c.values["theme"], "nord");
        assert_eq!(c.values["chat_width"], "column");
        assert!(c.notices.is_empty());
    }
    #[test]
    fn program_path_and_permission_mode_are_ignored_with_notice() {
        let d = tmp(Some(r#"{"theme":"nord","agents":{"claude":{"binary":"/x"}},"permission_mode":"auto"}"#));
        let c = read(&d);
        assert_eq!(c.values.len(), 1);
        assert_eq!(c.notices.len(), 2);
    }
    #[test]
    fn invalid_file_is_ignored_and_never_overwritten() {
        let d = tmp(Some("{ nope"));
        assert_eq!(read(&d).notices.len(), 1);
        assert!(create(&d, "x").is_err());
        assert_eq!(std::fs::read_to_string(d.join(FILE)).unwrap(), "{ nope");
    }
    #[test]
    fn missing_file_is_silent_and_create_writes_one() {
        let d = tmp(None);
        assert_eq!(read(&d), ProjectConfig::default());
        create(&d, "Mine").unwrap();
        assert_eq!(read(&d).values["name"], "Mine");
    }
}
