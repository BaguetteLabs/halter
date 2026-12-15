//! Git facts for the status bar (story 7.1), read from the `git` CLI. Nothing is written.
use serde::Serialize;
use std::{path::Path, process::Command};

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct GitStatus {
    pub branch: String,
    pub changed: usize,
}

fn git(dir: &Path, args: &[&str]) -> Option<String> {
    let out = Command::new("git").arg("-C").arg(dir).args(args).output().ok()?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).trim_end().to_string())
}

/// Counts changed paths in `git status --porcelain` output.
pub fn count_changed(porcelain: &str) -> usize {
    porcelain.lines().filter(|l| !l.trim().is_empty()).count()
}

/// `None` when the folder is not in a git repository, or git is missing.
pub fn status(dir: &Path) -> Option<GitStatus> {
    git(dir, &["rev-parse", "--is-inside-work-tree"])?;
    // `symbolic-ref` also works on a branch with no commit yet; a detached HEAD shows its short hash.
    let branch = git(dir, &["symbolic-ref", "--short", "-q", "HEAD"])
        .or_else(|| git(dir, &["rev-parse", "--short", "HEAD"]))
        .unwrap_or_else(|| "HEAD".into());
    let changed = count_changed(&git(dir, &["status", "--porcelain"]).unwrap_or_default());
    Some(GitStatus { branch, changed })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(dir: &Path, args: &[&str]) {
        assert!(Command::new("git").arg("-C").arg(dir).args(args).output().unwrap().status.success());
    }

    #[test]
    fn counts_changed_files() {
        assert_eq!(count_changed(" M a.txt\n?? b.txt\n"), 2);
        assert_eq!(count_changed(""), 0);
    }

    #[test]
    fn a_repo_with_two_changed_files_shows_branch_and_two() {
        let t = tempfile::tempdir().unwrap();
        run(t.path(), &["init", "-q", "-b", "main"]);
        std::fs::write(t.path().join("a.txt"), "a").unwrap();
        std::fs::write(t.path().join("b.txt"), "b").unwrap();
        assert_eq!(status(t.path()), Some(GitStatus { branch: "main".into(), changed: 2 }));
    }

    #[test]
    fn a_folder_that_is_not_a_repo_shows_nothing() {
        let t = tempfile::tempdir().unwrap();
        assert_eq!(status(t.path()), None);
    }
}
