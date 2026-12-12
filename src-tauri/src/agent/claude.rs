//! Claude Code adapter. The only code that reads or writes Claude's stream-json.
//! Verified on claude 2.1.346 (see tests/fixtures).

use super::*;
use serde_json::{Value, json};
use std::path::Path;
use std::process::Stdio;
use std::sync::Arc;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, Command};
use tokio::sync::Mutex;

pub struct ClaudeAdapter;

/// The arguments Halter starts `claude` with. Never `-p` or `--print` (RULE-1):
/// a test below enforces it.
pub fn build_args() -> Vec<String> {
    [
        "--output-format", "stream-json",
        "--input-format", "stream-json",
        "--verbose",
        "--include-partial-messages",
        "--permission-prompt-tool", "stdio",
    ]
    .iter()
    .map(|s| s.to_string())
    .collect()
}

/// Looks for the `claude` binary: an explicit path, then PATH, then the usual install places.
/// A GUI app does not inherit the shell's PATH, so the fixed places matter.
pub fn find_binary(explicit: Option<&Path>) -> Option<std::path::PathBuf> {
    if let Some(p) = explicit {
        return p.is_file().then(|| p.to_path_buf());
    }
    let mut dirs: Vec<std::path::PathBuf> = std::env::var_os("PATH")
        .map(|p| std::env::split_paths(&p).collect())
        .unwrap_or_default();
    if let Some(home) = std::env::var_os("HOME") {
        let home = std::path::PathBuf::from(home);
        dirs.push(home.join(".local/bin"));
        dirs.push(home.join(".claude/local"));
    }
    dirs.push("/opt/homebrew/bin".into());
    dirs.push("/usr/local/bin".into());
    dirs.into_iter().map(|d| d.join("claude")).find(|p| p.is_file())
}

/// What one output line gives: events for the UI, and maybe a line to write back.
#[derive(Debug, Default)]
pub struct Parsed {
    pub events: Vec<AgentEvent>,
    pub reply: Option<Value>,
}

fn s(v: &Value, k: &str) -> Option<String> {
    v.get(k).and_then(Value::as_str).map(str::to_string)
}

/// Reads one line defensively: a missing field gives a default, an unknown shape gives `Unknown`.
pub fn parse_line(line: &str) -> Parsed {
    let Ok(v) = serde_json::from_str::<Value>(line) else {
        return Parsed::default();
    };
    let ty = s(&v, "type").unwrap_or_default();
    let sub = s(&v, "subtype");
    let parent = s(&v, "parent_tool_use_id");
    let mut out = Parsed::default();
    match (ty.as_str(), sub.as_deref()) {
        ("system", Some("init")) => out.events.push(AgentEvent::SessionStarted {
            session_id: s(&v, "session_id").unwrap_or_default(),
            model: s(&v, "model"),
            cwd: s(&v, "cwd"),
            version: s(&v, "claude_code_version"),
        }),
        ("stream_event", _) => {
            let e = v.get("event").cloned().unwrap_or(Value::Null);
            let is_delta = e.get("type").and_then(Value::as_str) == Some("content_block_delta");
            let d = e.get("delta").cloned().unwrap_or(Value::Null);
            if is_delta && d.get("type").and_then(Value::as_str) == Some("text_delta") {
                if let Some(text) = s(&d, "text") {
                    out.events.push(AgentEvent::TextDelta { text, parent_tool_use_id: parent });
                }
            }
        }
        ("assistant", _) => {
            let blocks = v.pointer("/message/content").and_then(Value::as_array).cloned().unwrap_or_default();
            for b in blocks {
                match b.get("type").and_then(Value::as_str) {
                    Some("text") => {
                        if let Some(text) = s(&b, "text") {
                            out.events.push(AgentEvent::AssistantText { text, parent_tool_use_id: parent.clone() });
                        }
                    }
                    Some("tool_use") => out.events.push(AgentEvent::ToolCall {
                        tool_use_id: s(&b, "id").unwrap_or_default(),
                        name: s(&b, "name").unwrap_or_default(),
                        input: b.get("input").cloned().unwrap_or(Value::Null),
                        parent_tool_use_id: parent.clone(),
                    }),
                    _ => {}
                }
            }
        }
        ("result", _) => out.events.push(AgentEvent::TurnResult {
            is_error: v.get("is_error").and_then(Value::as_bool).unwrap_or(false),
            stop_reason: s(&v, "stop_reason"),
            cost_usd: v.get("total_cost_usd").and_then(Value::as_f64),
        }),
        ("control_request", _) => {
            let req = v.get("request").cloned().unwrap_or(Value::Null);
            if req.get("subtype").and_then(Value::as_str) == Some("can_use_tool") {
                // Tracer only: deny. Story 1.9 asks the user instead.
                let tool_name = s(&req, "tool_name").unwrap_or_default();
                out.reply = Some(json!({
                    "type": "control_response",
                    "response": {
                        "subtype": "success",
                        "request_id": s(&v, "request_id").unwrap_or_default(),
                        "response": { "behavior": "deny", "message": "Halter cannot approve tools yet." }
                    }
                }));
                out.events.push(AgentEvent::PermissionAutoDenied { tool_name });
            }
        }
        // Hooks, status, commands and everything else are kept out of the chat for now.
        ("system", _) | ("user", _) | ("rate_limit_event", _) | ("control_response", _) => {}
        _ => out.events.push(AgentEvent::Unknown { r#type: ty, subtype: sub }),
    }
    out
}

/// The line that sends one user message.
pub fn user_message_line(text: &str) -> String {
    json!({ "type": "user", "message": { "role": "user", "content": text } }).to_string()
}

struct ClaudeSession {
    stdin: Arc<Mutex<ChildStdin>>,
    _child: Arc<Mutex<Child>>,
}

#[async_trait::async_trait]
impl AgentSession for ClaudeSession {
    async fn send(&self, text: &str) -> Result<(), AgentError> {
        let mut stdin = self.stdin.lock().await;
        let mut line = user_message_line(text);
        line.push('\n');
        stdin.write_all(line.as_bytes()).await.map_err(|_| AgentError::NotRunning)?;
        stdin.flush().await.map_err(|_| AgentError::NotRunning)
    }
}

#[async_trait::async_trait]
impl AgentAdapter for ClaudeAdapter {
    fn kind(&self) -> &'static str { "claude" }
    fn display_name(&self) -> &'static str { "Claude Code" }
    fn capabilities(&self) -> AgentCapabilities {
        AgentCapabilities { partial_streaming: true, ..Default::default() }
    }

    async fn start(&self, opts: StartOptions, events: mpsc::UnboundedSender<AgentEvent>) -> Result<Box<dyn AgentSession>, AgentError> {
        let bin = find_binary(opts.binary.as_deref()).ok_or(AgentError::Missing)?;
        let mut cmd = Command::new(bin);
        cmd.args(build_args())
            .current_dir(&opts.cwd)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .process_group(0);
        let mut child = cmd.spawn().map_err(|e| AgentError::Start(e.to_string()))?;
        let stdin = Arc::new(Mutex::new(child.stdin.take().ok_or(AgentError::NotRunning)?));
        let stdout = child.stdout.take().ok_or(AgentError::NotRunning)?;
        let child = Arc::new(Mutex::new(child));

        let (stdin_r, child_r) = (stdin.clone(), child.clone());
        tokio::spawn(async move {
            let mut lines = BufReader::new(stdout).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let parsed = parse_line(&line);
                if let Some(reply) = parsed.reply {
                    let mut w = stdin_r.lock().await;
                    let _ = w.write_all(format!("{reply}\n").as_bytes()).await;
                    let _ = w.flush().await;
                }
                for ev in parsed.events {
                    if events.send(ev).is_err() { return; }
                }
            }
            let code = child_r.lock().await.wait().await.ok().and_then(|s| s.code());
            let _ = events.send(AgentEvent::AgentExited { code });
        });
        Ok(Box::new(ClaudeSession { stdin, _child: child }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn never_passes_print_flags() {
        let args = build_args();
        assert!(!args.iter().any(|a| a == "-p" || a == "--print"), "RULE-1: no -p, no --print");
    }

    #[test]
    fn replays_a_real_hello_session() {
        let raw = include_str!("../../tests/fixtures/claude-2.1.346-hello.jsonl");
        let events: Vec<AgentEvent> = raw.lines().flat_map(|l| parse_line(l).events).collect();
        assert!(matches!(events.first(), Some(AgentEvent::SessionStarted { .. })));
        assert!(events.iter().any(|e| matches!(e, AgentEvent::TextDelta { .. })));
        assert!(events.iter().any(|e| matches!(e, AgentEvent::AssistantText { text, .. } if !text.is_empty())));
        assert!(matches!(events.last(), Some(AgentEvent::TurnResult { is_error: false, .. })));
    }

    #[test]
    fn unknown_and_broken_lines_are_not_fatal() {
        assert!(parse_line("not json").events.is_empty());
        let p = parse_line(r#"{"type":"brand_new","subtype":"x"}"#);
        assert!(matches!(&p.events[..], [AgentEvent::Unknown { .. }]));
        assert!(parse_line(r#"{"type":"assistant"}"#).events.is_empty());
    }

    #[test]
    fn permission_requests_are_denied_and_reported() {
        let line = r#"{"type":"control_request","request_id":"r1","request":{"subtype":"can_use_tool","tool_name":"Write","input":{}}}"#;
        let p = parse_line(line);
        assert!(p.reply.is_some());
        assert!(matches!(&p.events[..], [AgentEvent::PermissionAutoDenied { tool_name }] if tool_name == "Write"));
    }

    #[test]
    fn user_line_is_one_json_object() {
        let l = user_message_line("hi\nthere");
        assert!(!l.contains('\n'));
        let v: Value = serde_json::from_str(&l).unwrap();
        assert_eq!(v["message"]["content"], "hi\nthere");
    }
}
