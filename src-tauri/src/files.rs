//! Fuzzy file search inside a project folder (story 2.2). Reads names only, never file contents.
use std::path::Path;

/// Folders that are never searched: they hold generated or private data and thousands of files.
const SKIP: &[&str] = &["node_modules", "target", "dist", "build", "vendor", ".git", ".next", ".venv", "__pycache__", ".idea", ".vscode", ".cache"];
/// A project with more files than this is cut off, so the search stays quick.
const MAX_FILES: usize = 30_000;

/// All file paths under `root`, relative to it, in a stable order.
pub fn list(root: &Path) -> Vec<String> {
    let mut out = Vec::new();
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let Ok(rd) = std::fs::read_dir(&dir) else { continue };
        let mut entries: Vec<_> = rd.flatten().collect();
        entries.sort_by_key(|e| e.file_name());
        for e in entries {
            let name = e.file_name().to_string_lossy().to_string();
            let Ok(ty) = e.file_type() else { continue };
            if ty.is_dir() {
                if !SKIP.contains(&name.as_str()) && !(name.starts_with('.') && name != ".github") { stack.push(e.path()); }
            } else if ty.is_file() {
                if let Ok(rel) = e.path().strip_prefix(root) { out.push(rel.to_string_lossy().to_string()); }
                if out.len() >= MAX_FILES { return out; }
            }
        }
    }
    out
}

/// A score for how well `query` matches `path` as a subsequence, or `None` when it does not.
/// Higher is better: a match in the file name, a run of letters and an early start all score up.
pub fn score(path: &str, query: &str) -> Option<i64> {
    if query.is_empty() { return Some(0); }
    let p: Vec<char> = path.to_lowercase().chars().collect();
    let base_start = path.rfind('/').map(|i| path[..=i].chars().count()).unwrap_or(0);
    let mut pos = 0usize;
    let mut s = 0i64;
    let mut last: Option<usize> = None;
    for qc in query.to_lowercase().chars() {
        let i = (pos..p.len()).find(|&i| p[i] == qc)?;
        s += 1;
        if last.map(|l| l + 1 == i).unwrap_or(false) { s += 5; }
        if i >= base_start { s += 3; }
        if i == 0 || matches!(p[i - 1], '/' | '-' | '_' | '.') { s += 4; }
        last = Some(i);
        pos = i + 1;
    }
    Some(s * 10 - p.len() as i64)
}

pub fn search(root: &Path, query: &str, limit: usize) -> Vec<String> {
    let mut hits: Vec<(i64, String)> = list(root).into_iter().filter_map(|p| score(&p, query).map(|s| (s, p))).collect();
    hits.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
    hits.into_iter().take(limit).map(|h| h.1).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn project() -> tempfile::TempDir {
        let t = tempfile::tempdir().unwrap();
        for f in ["src/App.tsx", "src/chat.ts", "src/components/ChatView.tsx", "README.md", "node_modules/x/index.js", ".git/config", ".github/ci.yml", "target/debug/a"] {
            let p = t.path().join(f);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, "x").unwrap();
        }
        t
    }

    #[test]
    fn lists_project_files_and_skips_generated_and_hidden_folders() {
        let t = project();
        let mut all = list(t.path());
        all.sort();
        assert_eq!(all, [".github/ci.yml", "README.md", "src/App.tsx", "src/chat.ts", "src/components/ChatView.tsx"]);
    }

    #[test]
    fn a_few_letters_find_the_file_and_the_name_beats_the_folder() {
        let t = project();
        let hits = search(t.path(), "chat", 5);
        assert_eq!(hits[0], "src/chat.ts");
        assert!(hits.contains(&"src/components/ChatView.tsx".to_string()));
        assert_eq!(search(t.path(), "cv", 5)[0], "src/components/ChatView.tsx");
        assert!(search(t.path(), "zzz", 5).is_empty());
    }

    #[test]
    fn an_empty_query_lists_files_and_the_limit_applies() {
        let t = project();
        assert_eq!(search(t.path(), "", 2).len(), 2);
    }
}
