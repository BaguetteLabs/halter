//! A real terminal (story 4.1): a shell on a pseudo-terminal in the project folder. The core owns
//! the process (RULE-2); the UI only draws bytes and sends keys. Output is also kept in a bounded
//! scrollback buffer, so a view that was closed can be redrawn when it comes back (story 4.2).
use portable_pty::{CommandBuilder, MasterPty, PtySize, native_pty_system};
use std::io::{Read, Write};
use std::path::Path;
use std::sync::{Arc, Mutex};

/// Most recent output kept for replay. 1 MiB is a few thousand lines of typical output.
const SCROLLBACK_BYTES: usize = 1 << 20;

/// A byte buffer that keeps only the latest `cap` bytes.
#[derive(Debug, Default)]
pub struct Scrollback { buf: Vec<u8>, cap: usize }

impl Scrollback {
    pub fn new(cap: usize) -> Self { Self { buf: Vec::new(), cap } }
    pub fn push(&mut self, data: &[u8]) {
        self.buf.extend_from_slice(data);
        if self.buf.len() > self.cap {
            let cut = self.buf.len() - self.cap;
            self.buf.drain(..cut);
        }
    }
    pub fn bytes(&self) -> &[u8] { &self.buf }
}

/// What the sidebar dot needs (story 4.3).
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct TermStatus {
    /// A program other than the shell holds the terminal, for example `sleep` or `vim`.
    pub busy: bool,
    /// True once the shell has ended.
    pub exited: bool,
    /// The shell's exit code, when it gave one.
    pub exit_code: Option<u32>,
}

pub struct Terminal {
    shell_pid: Option<u32>,
    exit: Arc<Mutex<Option<Option<u32>>>>,
    master: Mutex<Box<dyn MasterPty + Send>>,
    writer: Mutex<Box<dyn Write + Send>>,
    child: Arc<Mutex<Box<dyn portable_pty::Child + Send + Sync>>>,
    scrollback: Arc<Mutex<Scrollback>>,
}

/// The shell to run: the user's own, else zsh.
pub fn user_shell() -> String {
    std::env::var("SHELL").ok().filter(|s| !s.is_empty()).unwrap_or_else(|| "/bin/zsh".into())
}

impl Terminal {
    /// Starts `program` with `args` in `cwd`. `on_output` gets every chunk the program prints;
    /// `on_exit` gets its exit code once, after the last output.
    pub fn spawn(
        program: &str,
        args: &[&str],
        cwd: &Path,
        size: (u16, u16),
        on_output: impl Fn(&[u8]) + Send + 'static,
        on_exit: impl FnOnce(Option<u32>) + Send + 'static,
    ) -> Result<Terminal, String> {
        Self::spawn_env(&[], program, args, cwd, size, on_output, on_exit)
    }

    /// Like `spawn`, with extra environment variables for the shell (story 11.1).
    pub fn spawn_env(
        env: &[(String, String)],
        program: &str,
        args: &[&str],
        cwd: &Path,
        size: (u16, u16),
        on_output: impl Fn(&[u8]) + Send + 'static,
        on_exit: impl FnOnce(Option<u32>) + Send + 'static,
    ) -> Result<Terminal, String> {
        let pair = native_pty_system()
            .openpty(PtySize { cols: size.0, rows: size.1, pixel_width: 0, pixel_height: 0 })
            .map_err(|e| e.to_string())?;
        let mut cmd = CommandBuilder::new(program);
        cmd.args(args);
        cmd.cwd(cwd);
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORTERM", "truecolor");
        for (k, v) in env { cmd.env(k, v); }
        let child = pair.slave.spawn_command(cmd).map_err(|e| e.to_string())?;
        drop(pair.slave);
        let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
        let writer = pair.master.take_writer().map_err(|e| e.to_string())?;
        let shell_pid = child.process_id();
        let exit = Arc::new(Mutex::new(None));
        let exit_r = exit.clone();
        let child = Arc::new(Mutex::new(child));
        let scrollback = Arc::new(Mutex::new(Scrollback::new(SCROLLBACK_BYTES)));
        let (child_r, scroll_r) = (child.clone(), scrollback.clone());
        std::thread::spawn(move || {
            let mut buf = [0u8; 8192];
            loop {
                match reader.read(&mut buf) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => {
                        scroll_r.lock().unwrap().push(&buf[..n]);
                        on_output(&buf[..n]);
                    }
                }
            }
            let code = child_r.lock().unwrap().wait().ok().map(|s| s.exit_code());
            *exit_r.lock().unwrap() = Some(code);
            on_exit(code);
        });
        Ok(Terminal { shell_pid, exit, master: Mutex::new(pair.master), writer: Mutex::new(writer), child, scrollback })
    }

    pub fn write(&self, data: &[u8]) -> std::io::Result<()> {
        let mut w = self.writer.lock().unwrap();
        w.write_all(data)?;
        w.flush()
    }

    pub fn resize(&self, cols: u16, rows: u16) -> Result<(), String> {
        self.master.lock().unwrap().resize(PtySize { cols, rows, pixel_width: 0, pixel_height: 0 }).map_err(|e| e.to_string())
    }

    pub fn status(&self) -> TermStatus {
        let exited = *self.exit.lock().unwrap();
        // The terminal's foreground process group is the shell's own while the shell waits at its prompt.
        let busy = exited.is_none()
            && match (self.master.lock().unwrap().process_group_leader(), self.shell_pid) {
                (Some(fg), Some(shell)) => fg != shell as i32,
                _ => false,
            };
        TermStatus { busy, exited: exited.is_some(), exit_code: exited.flatten() }
    }

    pub fn replay(&self) -> Vec<u8> { self.scrollback.lock().unwrap().bytes().to_vec() }

    pub fn kill(&self) { let _ = self.child.lock().unwrap().kill(); }
}

impl Drop for Terminal {
    fn drop(&mut self) { self.kill(); }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;
    use std::time::Duration;

    fn run(script: &str) -> (String, Option<u32>) {
        let (otx, orx) = mpsc::channel::<Vec<u8>>();
        let (etx, erx) = mpsc::channel();
        let _t = Terminal::spawn("/bin/sh", &["-c", script], &std::env::temp_dir(), (80, 24), move |b| { let _ = otx.send(b.to_vec()); }, move |c| { let _ = etx.send(c); }).unwrap();
        let code = erx.recv_timeout(Duration::from_secs(10)).unwrap();
        let out: Vec<u8> = orx.try_iter().flatten().collect();
        (String::from_utf8_lossy(&out).to_string(), code)
    }

    #[test]
    fn runs_a_command_in_a_real_terminal_and_reports_its_output_and_exit_code() {
        let (out, code) = run("echo hello; exit 3");
        assert!(out.contains("hello"), "{out:?}");
        assert_eq!(code, Some(3));
    }

    #[test]
    fn it_is_a_tty_so_programs_like_vim_work() {
        let (out, _) = run("test -t 1 && echo tty");
        assert!(out.contains("tty"), "{out:?}");
    }

    #[test]
    fn the_terminal_follows_a_resize() {
        let (otx, orx) = mpsc::channel::<Vec<u8>>();
        let (etx, erx) = mpsc::channel();
        let t = Terminal::spawn("/bin/sh", &["-c", "sleep 1; stty size"], &std::env::temp_dir(), (80, 24), move |b| { let _ = otx.send(b.to_vec()); }, move |c| { let _ = etx.send(c); }).unwrap();
        t.resize(100, 30).unwrap();
        erx.recv_timeout(Duration::from_secs(10)).unwrap();
        let out: Vec<u8> = orx.try_iter().flatten().collect();
        assert!(String::from_utf8_lossy(&out).contains("30 100"), "{:?}", String::from_utf8_lossy(&out));
    }

    #[test]
    fn typed_input_reaches_the_program_and_the_scrollback_keeps_the_output() {
        let (etx, erx) = mpsc::channel();
        let t = Terminal::spawn("/bin/sh", &["-c", "read x; echo got:$x"], &std::env::temp_dir(), (80, 24), |_| {}, move |c| { let _ = etx.send(c); }).unwrap();
        t.write(b"abc\n").unwrap();
        erx.recv_timeout(Duration::from_secs(10)).unwrap();
        assert!(String::from_utf8_lossy(&t.replay()).contains("got:abc"));
    }

    #[test]
    fn it_tells_a_running_program_from_a_shell_at_its_prompt_and_reports_the_exit() {
        let (etx, erx) = mpsc::channel();
        let t = Terminal::spawn("/bin/sh", &[], &std::env::temp_dir(), (80, 24), |_| {}, move |c| { let _ = etx.send(c); }).unwrap();
        std::thread::sleep(Duration::from_millis(400));
        assert_eq!(t.status(), TermStatus { busy: false, exited: false, exit_code: None }, "at the prompt");
        t.write(b"sleep 2\n").unwrap();
        std::thread::sleep(Duration::from_millis(600));
        assert!(t.status().busy, "sleep holds the terminal");
        std::thread::sleep(Duration::from_millis(2200));
        assert!(!t.status().busy, "back at the prompt");
        t.write(b"exit 7\n").unwrap();
        erx.recv_timeout(Duration::from_secs(10)).unwrap();
        assert_eq!(t.status(), TermStatus { busy: false, exited: true, exit_code: Some(7) });
    }

    #[test]
    fn the_scrollback_keeps_only_the_latest_bytes() {
        let mut s = Scrollback::new(5);
        s.push(b"abc");
        s.push(b"defg");
        assert_eq!(s.bytes(), b"cdefg");
    }

    #[test]
    fn the_shell_sees_the_halter_variables() {
        let (otx, orx) = std::sync::mpsc::channel::<Vec<u8>>();
        let (etx, erx) = std::sync::mpsc::channel();
        let env = vec![("TERM_PROGRAM".to_string(), "Halter".to_string()), ("HALTER_ENTRY_ID".to_string(), "e7".to_string())];
        let _t = Terminal::spawn_env(&env, "/bin/sh", &["-c", "echo $TERM_PROGRAM/$HALTER_ENTRY_ID"], &std::env::temp_dir(), (80, 24), move |b| { let _ = otx.send(b.to_vec()); }, move |c| { let _ = etx.send(c); }).unwrap();
        let _ = erx.recv_timeout(Duration::from_secs(5));
        let mut out = String::new();
        while let Ok(b) = orx.try_recv() { out.push_str(&String::from_utf8_lossy(&b)); }
        assert!(out.contains("Halter/e7"), "{out:?}");
    }
}
