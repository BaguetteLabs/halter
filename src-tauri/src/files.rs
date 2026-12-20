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

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct TreeNode { pub name: String, pub rel: String, pub is_dir: bool }

/// Joins `rel` to `root` and refuses anything that ends up outside `root`, through `..` or through a
/// symbolic link. Every file read goes through this (the viewer is read-only and project-scoped).
pub fn safe_join(root: &Path, rel: &str) -> Result<std::path::PathBuf, String> {
    let root = std::fs::canonicalize(root).map_err(|e| e.to_string())?;
    let target = std::fs::canonicalize(root.join(rel.trim_start_matches('/'))).map_err(|_| "That file does not exist.".to_string())?;
    if target.starts_with(&root) { Ok(target) } else { Err("That path is outside the project.".into()) }
}

/// The direct children of a folder, folders first, then by name. One level only, so a big tree
/// costs nothing until it is opened.
pub fn tree(root: &Path, rel_dir: &str) -> Result<Vec<TreeNode>, String> {
    let dir = safe_join(root, rel_dir)?;
    let base = std::fs::canonicalize(root).map_err(|e| e.to_string())?;
    let mut nodes: Vec<TreeNode> = std::fs::read_dir(&dir).map_err(|e| e.to_string())?
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().to_string();
            if name == ".git" || name == ".DS_Store" { return None; }
            let is_dir = e.path().is_dir();
            let rel = e.path().strip_prefix(&base).ok()?.to_string_lossy().to_string();
            Some(TreeNode { name, rel, is_dir })
        })
        .collect();
    nodes.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then(a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    Ok(nodes)
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct FileView {
    /// "text" or "binary".
    pub kind: &'static str,
    pub text: String,
    pub size: u64,
    /// True when only the first part of a large file is shown.
    pub truncated: bool,
    /// For an image (and SVG): its type and base64 data, so the viewer can show it (story 5.8).
    pub media_type: Option<&'static str>,
    pub data: Option<String>,
}

/// How much of a file the viewer reads at once. Bigger files show their start (story 5.x adds paging).
pub const VIEW_BYTES: usize = 2 << 20;

const IMAGE_TYPES: &[(&str, &str)] = &[("png", "image/png"), ("jpg", "image/jpeg"), ("jpeg", "image/jpeg"), ("gif", "image/gif"), ("webp", "image/webp"), ("svg", "image/svg+xml")];
/// The largest image shown inline.
const MAX_IMAGE: u64 = 25 << 20;

fn media_type(path: &Path) -> Option<&'static str> {
    let ext = path.extension()?.to_string_lossy().to_lowercase();
    IMAGE_TYPES.iter().find(|(e, _)| *e == ext).map(|(_, m)| *m)
}

/// `chunked_above` is the size in bytes above which a text file opens in the plain chunked view (story 5.6).
pub fn read_view(root: &Path, rel: &str, chunked_above: u64) -> Result<FileView, String> {
    use base64::Engine;
    use std::io::Read;
    let path = safe_join(root, rel)?;
    let meta = std::fs::metadata(&path).map_err(|e| e.to_string())?;
    if !meta.is_file() { return Err("That is a folder.".into()); }
    let mt = media_type(&path);
    if let Some(m) = mt {
        if meta.len() <= MAX_IMAGE {
            let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
            let text = if m == "image/svg+xml" { String::from_utf8_lossy(&bytes[..bytes.len().min(VIEW_BYTES)]).to_string() } else { String::new() };
            return Ok(FileView { kind: if m == "image/svg+xml" { "text" } else { "image" }, text, size: meta.len(), truncated: false, media_type: Some(m), data: Some(base64::engine::general_purpose::STANDARD.encode(bytes)) });
        }
    }
    let mut buf = Vec::new();
    std::fs::File::open(&path).and_then(|f| f.take(VIEW_BYTES as u64).read_to_end(&mut buf)).map_err(|e| e.to_string())?;
    // A NUL byte in the first 8 KB is the usual sign of a binary file.
    if buf.iter().take(8192).any(|b| *b == 0) {
        return Ok(FileView { kind: "binary", text: String::new(), size: meta.len(), truncated: false, media_type: None, data: None });
    }
    if meta.len() > chunked_above {
        return Ok(FileView { kind: "large", text: String::new(), size: meta.len(), truncated: false, media_type: None, data: None });
    }
    Ok(FileView { kind: "text", text: String::from_utf8_lossy(&buf).to_string(), size: meta.len(), truncated: meta.len() as usize > buf.len(), media_type: None, data: None })
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct Chunk {
    pub text: String,
    /// Where this chunk starts in the file, after skipping to a line start.
    pub start: u64,
    /// Where the next chunk starts, or `None` at the end of the file.
    pub next: Option<u64>,
}

/// Reads about `len` bytes from `offset`, for the plain chunked view. A chunk that starts inside a line
/// skips to the next line, and every chunk ends at a line end, so no line is split or shown twice.
pub fn read_chunk(root: &Path, rel: &str, offset: u64, len: usize) -> Result<Chunk, String> {
    use std::io::{BufRead, BufReader, Read, Seek, SeekFrom};
    let path = safe_join(root, rel)?;
    let size = std::fs::metadata(&path).map_err(|e| e.to_string())?.len();
    let mut f = std::fs::File::open(&path).map_err(|e| e.to_string())?;
    // Look one byte back: a chunk that starts right after a newline starts on a line.
    let mut start = offset;
    let mut reader;
    if offset > 0 {
        f.seek(SeekFrom::Start(offset - 1)).map_err(|e| e.to_string())?;
        reader = BufReader::new(f);
        let mut skipped = Vec::new();
        reader.read_until(b'\n', &mut skipped).map_err(|e| e.to_string())?;
        start = offset - 1 + skipped.len() as u64;
    } else {
        reader = BufReader::new(f);
    }
    if start >= size { return Ok(Chunk { text: String::new(), start, next: None }); }
    let mut out = Vec::with_capacity(len + 4096);
    let mut line = Vec::new();
    while out.len() < len {
        line.clear();
        let n = reader.by_ref().take(64 << 20).read_until(b'\n', &mut line).map_err(|e| e.to_string())?;
        if n == 0 { break; }
        out.extend_from_slice(&line);
    }
    let end = start + out.len() as u64;
    Ok(Chunk { text: String::from_utf8_lossy(&out).to_string(), start, next: if end >= size { None } else { Some(end) } })
}

/// How many lines come before byte `offset`, so a chunk after a jump can show true line numbers.
pub fn lines_before(root: &Path, rel: &str, offset: u64) -> Result<u64, String> {
    use std::io::Read;
    let path = safe_join(root, rel)?;
    let mut f = std::fs::File::open(&path).map_err(|e| e.to_string())?.take(offset);
    let (mut buf, mut n) = (vec![0u8; 1 << 20], 0u64);
    loop {
        let r = f.read(&mut buf).map_err(|e| e.to_string())?;
        if r == 0 { break; }
        n += buf[..r].iter().filter(|b| **b == b'\n').count() as u64;
    }
    Ok(n)
}

const PROGRAM_EXTENSIONS: &[&str] = &["app", "command", "tool", "sh", "zsh", "bash", "pkg", "dmg", "scpt", "workflow", "terminal", "jar", "action", "osax", "prefpane", "webloc"];

/// Names of the applications installed on this Mac, for the editor choice: every `.app` folder in the
/// usual places, one level deep, without the extension, sorted.
pub fn installed_apps() -> Vec<String> {
    let mut dirs = vec![
        std::path::PathBuf::from("/Applications"),
        std::path::PathBuf::from("/Applications/Utilities"),
        std::path::PathBuf::from("/System/Applications"),
        std::path::PathBuf::from("/System/Applications/Utilities"),
    ];
    if let Some(home) = std::env::var_os("HOME") { dirs.push(std::path::Path::new(&home).join("Applications")); }
    let mut out = Vec::new();
    let mut more = Vec::new();
    for d in &dirs {
        let Ok(rd) = std::fs::read_dir(d) else { continue };
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if let Some(app) = name.strip_suffix(".app") { out.push(app.to_string()); }
            else if e.path().is_dir() && !dirs.contains(&e.path()) { more.push(e.path()); } // a vendor folder such as /Applications/JetBrains
        }
    }
    for d in more {
        let Ok(rd) = std::fs::read_dir(&d) else { continue };
        for e in rd.flatten() {
            if let Some(app) = e.file_name().to_string_lossy().strip_suffix(".app") { out.push(app.to_string()); }
        }
    }
    out.sort_by_key(|n| n.to_lowercase());
    out.dedup();
    out
}

/// A file the system would run when opened: it has an execute bit, or a program-like extension.
fn is_executable(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    let ext = path.extension().and_then(|e| e.to_str()).map(str::to_lowercase).unwrap_or_default();
    if PROGRAM_EXTENSIONS.contains(&ext.as_str()) { return true; }
    std::fs::metadata(path).map(|m| m.is_file() && m.permissions().mode() & 0o111 != 0).unwrap_or(false)
}

/// Opens a project file with the user's editor (an app name), or the system default when none is set.
pub fn open_with(root: &Path, rel: &str, editor: &str) -> Result<(), String> {
    let path = safe_join(root, rel)?;
    if is_executable(&path) { return Err("This file is a program or a script. Halter does not open those from the viewer.".into()); }
    let mut cmd = std::process::Command::new("open");
    if !editor.trim().is_empty() { cmd.arg("-a").arg(editor.trim()); }
    let out = cmd.arg(&path).output().map_err(|e| e.to_string())?;
    if out.status.success() { Ok(()) } else { Err(format!("Could not open the file{}: {}", if editor.trim().is_empty() { String::new() } else { format!(" with {}", editor.trim()) }, String::from_utf8_lossy(&out.stderr).trim())) }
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
    fn installed_apps_lists_system_apps_without_the_extension() {
        let apps = installed_apps();
        assert!(apps.iter().any(|a| a == "Safari" || a == "Finder"));
        assert!(apps.iter().all(|a| !a.ends_with(".app")));
    }

    #[test]
    fn programs_and_scripts_are_not_opened_from_the_viewer() {
        use std::os::unix::fs::PermissionsExt;
        let t = tempfile::tempdir().unwrap();
        std::fs::write(t.path().join("run.command"), "echo hi").unwrap();
        std::fs::write(t.path().join("tool"), "x").unwrap();
        std::fs::set_permissions(t.path().join("tool"), std::fs::Permissions::from_mode(0o755)).unwrap();
        std::fs::create_dir(t.path().join("Thing.app")).unwrap();
        std::fs::write(t.path().join("notes.txt"), "x").unwrap();
        for f in ["run.command", "tool", "Thing.app"] {
            assert!(open_with(t.path(), f, "").unwrap_err().contains("program or a script"), "{f}");
        }
        assert!(!is_executable(&t.path().join("notes.txt")));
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
    fn a_path_outside_the_project_is_refused_even_through_dots_and_links() {
        let t = project();
        let outside = tempfile::tempdir().unwrap();
        std::fs::write(outside.path().join("secret.txt"), "s").unwrap();
        std::os::unix::fs::symlink(outside.path(), t.path().join("link")).unwrap();
        assert!(safe_join(t.path(), "src/App.tsx").is_ok());
        assert!(safe_join(t.path(), "../etc/passwd").is_err());
        assert!(safe_join(t.path(), "link/secret.txt").is_err(), "a symlink out of the project is refused");
        assert!(read_view(t.path(), "link/secret.txt", u64::MAX).is_err());
        assert!(safe_join(t.path(), "nope.txt").is_err());
    }

    #[test]
    fn the_tree_lists_one_level_with_folders_first() {
        let t = project();
        let top: Vec<_> = tree(t.path(), "").unwrap().into_iter().map(|n| (n.name, n.is_dir)).collect();
        assert_eq!(top.first(), Some(&(".github".to_string(), true)));
        assert!(top.contains(&("README.md".to_string(), false)) && !top.iter().any(|(n, _)| n == ".git"));
        let src: Vec<_> = tree(t.path(), "src").unwrap().into_iter().map(|n| n.rel).collect();
        assert_eq!(src, ["src/components", "src/App.tsx", "src/chat.ts"]);
    }

    #[test]
    fn text_files_show_their_text_and_binary_files_say_so() {
        let t = project();
        std::fs::write(t.path().join("a.txt"), "héllo\n").unwrap();
        std::fs::write(t.path().join("b.bin"), [0u8, 159, 146, 150]).unwrap();
        let v = read_view(t.path(), "a.txt", u64::MAX).unwrap();
        assert_eq!((v.kind, v.text.as_str(), v.truncated), ("text", "héllo\n", false));
        assert_eq!(read_view(t.path(), "b.bin", u64::MAX).unwrap().kind, "binary");
        assert!(read_view(t.path(), "src", u64::MAX).is_err());
    }

    #[test]
    fn a_large_file_shows_its_start_and_says_it_was_cut() {
        let t = tempfile::tempdir().unwrap();
        std::fs::write(t.path().join("big.txt"), vec![b'a'; VIEW_BYTES + 100]).unwrap();
        let v = read_view(t.path(), "big.txt", u64::MAX).unwrap();
        assert!(v.truncated && v.text.len() == VIEW_BYTES && v.size == (VIEW_BYTES + 100) as u64);
    }

    #[test]
    fn an_empty_query_lists_files_and_the_limit_applies() {
        let t = project();
        assert_eq!(search(t.path(), "", 2).len(), 2);
    }

    #[test]
    fn chunks_cover_the_file_once_with_no_split_lines() {
        let t = tempfile::tempdir().unwrap();
        let lines: Vec<String> = (0..5000).map(|i| format!("line {i}")).collect();
        std::fs::write(t.path().join("big.txt"), lines.join("\n") + "\n").unwrap();
        let (mut off, mut got) = (0u64, Vec::new());
        loop {
            let c = read_chunk(t.path(), "big.txt", off, 4096).unwrap();
            got.extend(c.text.lines().map(String::from));
            match c.next { Some(n) => off = n, None => break }
        }
        assert_eq!(got, lines);
    }

    #[test]
    fn a_jump_into_a_line_starts_at_the_next_line() {
        let t = tempfile::tempdir().unwrap();
        std::fs::write(t.path().join("a.txt"), "aaaa\nbbbb\ncccc\n").unwrap();
        let c = read_chunk(t.path(), "a.txt", 2, 100).unwrap();
        assert_eq!(c.text, "bbbb\ncccc\n");
        assert_eq!(read_chunk(t.path(), "a.txt", 5, 100).unwrap().text, "bbbb\ncccc\n");
        assert_eq!(read_chunk(t.path(), "a.txt", 15, 100).unwrap().text, "");
    }

    #[test]
    fn images_come_with_data_and_big_text_is_large() {
        let t = tempfile::tempdir().unwrap();
        std::fs::write(t.path().join("p.png"), [137u8, 80, 78, 71]).unwrap();
        std::fs::write(t.path().join("t.txt"), "x".repeat(100)).unwrap();
        std::fs::write(t.path().join("v.svg"), "<svg/>").unwrap();
        let p = read_view(t.path(), "p.png", 50).unwrap();
        assert_eq!((p.kind, p.media_type), ("image", Some("image/png")));
        assert!(p.data.is_some());
        assert_eq!(read_view(t.path(), "t.txt", 50).unwrap().kind, "large");
        assert_eq!(read_view(t.path(), "t.txt", 500).unwrap().kind, "text");
        let v = read_view(t.path(), "v.svg", 50).unwrap();
        assert_eq!((v.kind, v.text.as_str(), v.media_type), ("text", "<svg/>", Some("image/svg+xml")));
    }

    #[test]
    fn lines_before_counts_newlines() {
        let t = tempfile::tempdir().unwrap();
        std::fs::write(t.path().join("a.txt"), "aa\nbb\ncc\n").unwrap();
        assert_eq!(lines_before(t.path(), "a.txt", 0).unwrap(), 0);
        assert_eq!(lines_before(t.path(), "a.txt", 6).unwrap(), 2);
        let c = read_chunk(t.path(), "a.txt", 4, 100).unwrap();
        assert_eq!((c.start, c.text.as_str()), (6, "cc\n"));
    }
}
