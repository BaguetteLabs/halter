//! Finds a project's logo (story 3.4) and hands it to the UI as a data URL. Reads only.
use base64::Engine;
use std::path::{Path, PathBuf};

/// Where projects usually keep an icon, best first. Checked in this order.
const CANDIDATES: &[&str] = &[
    "icon.png", "logo.png", "icon.svg", "logo.svg", "assets/icon.png", "assets/logo.png", "assets/logo.svg",
    "public/logo.svg", "public/logo.png", "public/icon.png", "public/favicon.svg", "public/favicon.png", "public/favicon.ico",
    "src-tauri/icons/icon.png", "resources/icon.png", "static/logo.png", "static/favicon.png", "static/favicon.ico",
    "app/icon.png", "app/favicon.ico", "favicon.svg", "favicon.png", "favicon.ico",
];

/// Largest logo file read, so a huge image never slows the sidebar.
const MAX_BYTES: u64 = 1_000_000;

pub fn find_logo(dir: &Path) -> Option<PathBuf> {
    CANDIDATES.iter().map(|c| dir.join(c)).find(|p| std::fs::metadata(p).map(|m| m.is_file() && m.len() <= MAX_BYTES).unwrap_or(false))
}

fn mime(path: &Path) -> Option<&'static str> {
    match path.extension()?.to_str()?.to_ascii_lowercase().as_str() {
        "png" => Some("image/png"),
        "svg" => Some("image/svg+xml"),
        "ico" => Some("image/x-icon"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "webp" => Some("image/webp"),
        _ => None,
    }
}

pub fn data_url(path: &Path) -> Option<String> {
    let mime = mime(path)?;
    if std::fs::metadata(path).ok()?.len() > MAX_BYTES { return None; }
    let bytes = std::fs::read(path).ok()?;
    Some(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

/// The logo to show: the user's chosen image if it still exists, else one found in the project.
pub fn resolve(project_dir: &Path, chosen: Option<&str>) -> Option<String> {
    chosen.map(PathBuf::from).filter(|p| p.is_file()).and_then(|p| data_url(&p)).or_else(|| find_logo(project_dir).and_then(|p| data_url(&p)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_best_icon_and_ignores_big_or_missing_files() {
        let t = tempfile::tempdir().unwrap();
        assert_eq!(find_logo(t.path()), None);
        std::fs::create_dir_all(t.path().join("public")).unwrap();
        std::fs::write(t.path().join("public/favicon.ico"), [0u8; 10]).unwrap();
        assert!(find_logo(t.path()).unwrap().ends_with("public/favicon.ico"));
        std::fs::write(t.path().join("logo.png"), [0u8; 10]).unwrap();
        assert!(find_logo(t.path()).unwrap().ends_with("logo.png"), "a closer-to-the-top candidate wins");
        std::fs::write(t.path().join("icon.png"), vec![0u8; (MAX_BYTES + 1) as usize]).unwrap();
        assert!(find_logo(t.path()).unwrap().ends_with("logo.png"), "an oversized file is skipped");
    }

    #[test]
    fn an_image_becomes_a_data_url_and_other_files_do_not() {
        let t = tempfile::tempdir().unwrap();
        std::fs::write(t.path().join("a.png"), [1u8, 2, 3]).unwrap();
        std::fs::write(t.path().join("a.txt"), "x").unwrap();
        assert_eq!(data_url(&t.path().join("a.png")).unwrap(), "data:image/png;base64,AQID");
        assert_eq!(data_url(&t.path().join("a.txt")), None);
    }

    #[test]
    fn a_chosen_logo_beats_a_found_one_but_only_while_it_exists() {
        let t = tempfile::tempdir().unwrap();
        std::fs::write(t.path().join("logo.png"), [1u8]).unwrap();
        let mine = t.path().join("mine.svg");
        std::fs::write(&mine, "<svg/>").unwrap();
        assert!(resolve(t.path(), Some(mine.to_str().unwrap())).unwrap().starts_with("data:image/svg+xml"));
        std::fs::remove_file(&mine).unwrap();
        assert!(resolve(t.path(), Some(mine.to_str().unwrap())).unwrap().starts_with("data:image/png"));
    }
}
