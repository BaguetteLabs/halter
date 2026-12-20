//! Claude Code adapter. The only code that reads or writes Claude's stream-json.
//! Verified on claude 2.1.346 (see tests/fixtures).

use super::*;
use serde_json::{Value, json};
use std::collections::HashMap;
use std::path::Path;
use std::process::Stdio;
use std::sync::Arc;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, Command};
use tokio::sync::Mutex;

pub struct ClaudeAdapter;

/// The arguments Halter starts `claude` with. Never `-p` or `--print` (RULE-1):
/// a test below enforces it.
pub fn build_args(mode: Option<&str>, resume: Option<&str>) -> Vec<String> {
    let mut args: Vec<String> = [
        "--output-format", "stream-json",
        "--input-format", "stream-json",
        "--verbose",
        "--include-partial-messages",
        "--permission-prompt-tool", "stdio",
    ]
    .iter()
    .map(|s| s.to_string())
    .collect();
    if let Some(m) = mode {
        args.extend(["--permission-mode".to_string(), m.to_string()]);
    }
    if let Some(id) = resume {
        args.extend(["--resume".to_string(), id.to_string()]);
    }
    args
}

/// Folder name the CLI uses for a working directory: every character that is not a letter or a
/// digit becomes `-` (checked on 2.1.346, see docs/spikes/resume-2026-12-15).
pub fn transcript_dir_name(cwd: &Path) -> String {
    let real = std::fs::canonicalize(cwd).unwrap_or_else(|_| cwd.to_path_buf());
    real.to_string_lossy().chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect()
}

/// `2026-12-15T11:53:19.551Z` to milliseconds since 1970. `None` for any other shape.
pub fn parse_iso_ms(t: &str) -> Option<i64> {
    let b = t.as_bytes();
    if b.len() < 20 || b[4] != b'-' || b[7] != b'-' || b[10] != b'T' || b[13] != b':' || b[16] != b':' { return None; }
    let n = |r: std::ops::Range<usize>| t.get(r)?.parse::<i64>().ok();
    let (y, mo, d, h, mi, sec) = (n(0..4)?, n(5..7)?, n(8..10)?, n(11..13)?, n(14..16)?, n(17..19)?);
    let ms = if b.get(19) == Some(&b'.') { t.get(20..23).and_then(|x| x.parse::<i64>().ok()).unwrap_or(0) } else { 0 };
    // Days since 1970 from the civil date (Howard Hinnant's algorithm).
    let (yy, m) = if mo <= 2 { (y - 1, mo + 9) } else { (y, mo - 3) };
    let era = yy.div_euclid(400);
    let yoe = yy - era * 400;
    let doy = (153 * m + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146097 + doe - 719468;
    Some(((days * 24 + h) * 60 + mi) * 60_000 + sec * 1000 + ms)
}

/// Earlier messages from the CLI's transcript file. Keeps only user and assistant lines of the main
/// thread; every other line type is skipped. At most the last `limit` items are returned.
pub fn parse_transcript(raw: &str, limit: usize) -> Vec<HistoryItem> {
    let mut out: Vec<HistoryItem> = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for line in raw.lines() {
        // Cheap test first: the file is mostly other line types.
        if !(line.contains("\"user\"") || line.contains("\"assistant\"")) { continue; }
        let Ok(v) = serde_json::from_str::<Value>(line) else { continue };
        let ty = s(&v, "type").unwrap_or_default();
        if (ty != "user" && ty != "assistant") || v.get("isSidechain").and_then(Value::as_bool) == Some(true) { continue; }
        if let Some(id) = s(&v, "uuid") { if !seen.insert(id) { continue; } }
        let at_ms = s(&v, "timestamp").as_deref().and_then(parse_iso_ms);
        let content = v.pointer("/message/content").cloned().unwrap_or(Value::Null);
        let blocks: Vec<Value> = match content {
            Value::String(t) => vec![json!({"type": "text", "text": t})],
            Value::Array(a) => a,
            _ => continue,
        };
        for b in blocks {
            let event = match (ty.as_str(), b.get("type").and_then(Value::as_str)) {
                // Text the CLI injected for itself (reminders, command echoes) starts with `<`.
                ("user", Some("text")) => match s(&b, "text") { Some(t) if !t.trim_start().starts_with('<') => AgentEvent::UserEcho { text: t, parent_tool_use_id: None }, _ => continue },
                ("user", Some("tool_result")) => AgentEvent::ToolResult {
                    tool_use_id: s(&b, "tool_use_id").unwrap_or_default(),
                    content: b.get("content").cloned().unwrap_or(Value::Null),
                    is_error: b.get("is_error").and_then(Value::as_bool).unwrap_or(false),
                    parent_tool_use_id: None,
                },
                ("assistant", Some("text")) => AgentEvent::AssistantText { text: s(&b, "text").unwrap_or_default(), parent_tool_use_id: None },
                ("assistant", Some("thinking")) => AgentEvent::AssistantThinking { text: s(&b, "thinking").unwrap_or_default(), parent_tool_use_id: None },
                ("assistant", Some("tool_use")) => AgentEvent::ToolCall {
                    tool_use_id: s(&b, "id").unwrap_or_default(),
                    name: s(&b, "name").unwrap_or_default(),
                    input: b.get("input").cloned().unwrap_or(Value::Null),
                    parent_tool_use_id: None,
                },
                _ => continue,
            };
            out.push(HistoryItem { at_ms, event });
        }
    }
    let skip = out.len().saturating_sub(limit);
    out.split_off(skip)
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

/// What one output line gives: events for the UI, maybe a line to write back, and maybe the
/// answer to a request the session sent (matched by its id in the session loop).
#[derive(Debug, Default)]
pub struct Parsed {
    pub events: Vec<AgentEvent>,
    pub reply: Option<Value>,
    pub control_response: Option<(String, Result<Value, String>)>,
}

fn s(v: &Value, k: &str) -> Option<String> {
    v.get(k).and_then(Value::as_str).map(str::to_string)
}

fn u(v: &Value, k: &str) -> Option<u64> {
    v.get(k).and_then(Value::as_u64)
}

/// Commands seen in `terminal_slash_commands` on 2.1.346. The init event replaces this guess with the truth.
const KNOWN_TERMINAL_ONLY: [&str; 5] = ["doctor", "send-to-project", "color", "focus", "reload-plugins"];

fn commands_from(v: &Value, terminal_only: &[String]) -> Vec<CommandInfo> {
    let Some(list) = v.as_array() else { return Vec::new() };
    list.iter()
        .filter_map(|c| match c {
            Value::String(name) => Some(CommandInfo { name: name.clone(), description: None, terminal_only: terminal_only.contains(name) }),
            Value::Object(_) => {
                let name = s(c, "name")?;
                Some(CommandInfo { terminal_only: terminal_only.contains(&name), description: s(c, "description"), name })
            }
            _ => None,
        })
        .collect()
}

/// Readable names for the CLI's window keys. Model names from `model_scoped` pass through.
fn window_label(key: &str) -> String {
    match key { "five_hour" => "5h".into(), "seven_day" => "Week".into(), other => other.to_string() }
}

fn windows_from_rate_limits(r: &Value) -> Vec<LimitWindow> {
    let mut out = Vec::new();
    if let Some(map) = r.as_object() {
        for (name, w) in map {
            if let Some(util) = w.get("utilization").and_then(Value::as_f64) {
                out.push(LimitWindow { name: window_label(name), utilization: util, resets_at: s(w, "resets_at") });
            }
        }
    }
    if let Some(list) = r.get("model_scoped").and_then(Value::as_array) {
        // `model_scoped` is a list, so the loop above skipped it.
        for w in list {
            if let (Some(name), Some(util)) = (s(w, "display_name"), w.get("utilization").and_then(Value::as_f64)) {
                out.push(LimitWindow { name, utilization: util, resets_at: s(w, "resets_at") });
            }
        }
    }
    out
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
        ("system", Some("init")) => {
            let terminal_only: Vec<String> = v
                .get("terminal_slash_commands")
                .and_then(Value::as_array)
                .map(|a| a.iter().filter_map(|x| x.as_str().map(str::to_string)).collect())
                .unwrap_or_default();
            out.events.push(AgentEvent::SessionStarted {
                session_id: s(&v, "session_id").unwrap_or_default(),
                model: s(&v, "model"),
                permission_mode: s(&v, "permissionMode"),
                cwd: s(&v, "cwd"),
                version: s(&v, "claude_code_version"),
                commands: commands_from(v.get("slash_commands").unwrap_or(&Value::Null), &terminal_only),
            });
        }
        ("system", Some("commands_changed")) => out.events.push(AgentEvent::CommandsChanged {
            commands: commands_from(v.get("commands").unwrap_or(&Value::Null), &[]),
        }),
        ("system", Some("thinking_tokens")) => out.events.push(AgentEvent::ThinkingProgress {
            estimated_tokens: u(&v, "estimated_tokens").unwrap_or(0),
        }),
        ("system", Some("compact_boundary")) => {
            let m = v.get("compact_metadata").unwrap_or(&v);
            out.events.push(AgentEvent::CompactBoundary {
                trigger: s(m, "trigger"),
                pre_tokens: u(m, "pre_tokens"),
                post_tokens: u(m, "post_tokens"),
            });
        }
        ("system", Some("conversation_reset")) => out.events.push(AgentEvent::ConversationReset),
        ("system", Some("task_started")) => out.events.push(AgentEvent::SubagentStarted {
            task_id: s(&v, "task_id").unwrap_or_default(),
            tool_use_id: s(&v, "tool_use_id"),
            description: s(&v, "description"),
            subagent_type: s(&v, "subagent_type"),
            parent_task_id: s(&v, "parent_task_id"),
            spawn_depth: u(&v, "spawn_depth"),
        }),
        ("system", Some("task_progress")) => out.events.push(AgentEvent::SubagentProgress {
            task_id: s(&v, "task_id").unwrap_or_default(),
            description: s(&v, "description"),
            status: None,
        }),
        ("system", Some("task_updated")) => out.events.push(AgentEvent::SubagentProgress {
            task_id: s(&v, "task_id").unwrap_or_default(),
            description: None,
            status: v.pointer("/patch/status").and_then(Value::as_str).map(str::to_string),
        }),
        ("system", Some("task_notification")) => out.events.push(AgentEvent::SubagentFinished {
            task_id: s(&v, "task_id").unwrap_or_default(),
            status: s(&v, "status"),
            summary: s(&v, "summary"),
            // The subagent's answer comes in the handback report, not in `summary`.
            answer: v.pointer("/handback_report/text").and_then(Value::as_str).map(str::to_string),
            total_tokens: v.pointer("/usage/total_tokens").and_then(Value::as_u64),
            duration_ms: v.pointer("/usage/duration_ms").and_then(Value::as_u64),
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
            // A signed-out CLI answers with an assistant message flagged `authentication_failed`.
            if s(&v, "error").as_deref() == Some("authentication_failed") {
                out.events.push(AgentEvent::SignedOut { message: "Claude Code is signed out. Run `claude` in a terminal and sign in, then reopen this entry.".into() });
                return out;
            }
            let blocks = v.pointer("/message/content").and_then(Value::as_array).cloned().unwrap_or_default();
            for b in blocks {
                match b.get("type").and_then(Value::as_str) {
                    Some("text") => {
                        if let Some(text) = s(&b, "text") {
                            out.events.push(AgentEvent::AssistantText { text, parent_tool_use_id: parent.clone() });
                        }
                    }
                    Some("thinking") => out.events.push(AgentEvent::AssistantThinking {
                        text: s(&b, "thinking").unwrap_or_default(),
                        parent_tool_use_id: parent.clone(),
                    }),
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
        ("user", _) => {
            let content = v.pointer("/message/content").cloned().unwrap_or(Value::Null);
            match content {
                Value::String(text) => out.events.push(AgentEvent::UserEcho { text, parent_tool_use_id: parent }),
                Value::Array(blocks) => {
                    for b in blocks {
                        match b.get("type").and_then(Value::as_str) {
                            Some("tool_result") => out.events.push(AgentEvent::ToolResult {
                                tool_use_id: s(&b, "tool_use_id").unwrap_or_default(),
                                content: b.get("content").cloned().unwrap_or(Value::Null),
                                is_error: b.get("is_error").and_then(Value::as_bool).unwrap_or(false),
                                parent_tool_use_id: parent.clone(),
                            }),
                            Some("text") => {
                                if let Some(text) = s(&b, "text") {
                                    out.events.push(AgentEvent::UserEcho { text, parent_tool_use_id: parent.clone() });
                                }
                            }
                            _ => {}
                        }
                    }
                }
                _ => {}
            }
        }
        ("result", _) => out.events.push(AgentEvent::TurnResult {
            is_error: v.get("is_error").and_then(Value::as_bool).unwrap_or(false),
            stop_reason: s(&v, "stop_reason"),
            cost_usd: v.get("total_cost_usd").and_then(Value::as_f64),
        }),
        ("rate_limit_event", _) => {
            let info = v.get("rate_limit_info").unwrap_or(&Value::Null);
            let windows = info
                .get("unifiedWindows")
                .and_then(Value::as_object)
                .map(|m| {
                    m.iter()
                        // The stream gives 0 to 1; reports give 0 to 100. Halter uses 0 to 100.
                        .filter_map(|(k, w)| Some(LimitWindow { name: window_label(k), utilization: w.get("utilization")?.as_f64()? * 100.0, resets_at: w.get("resetsAt").and_then(Value::as_i64).map(|t| t.to_string()) }))
                        .collect()
                })
                .unwrap_or_default();
            out.events.push(AgentEvent::RateLimit { windows });
        }
        ("control_request", _) => {
            let req = v.get("request").cloned().unwrap_or(Value::Null);
            if req.get("subtype").and_then(Value::as_str) == Some("can_use_tool") {
                out.events.push(AgentEvent::PermissionRequest {
                    request_id: s(&v, "request_id").unwrap_or_default(),
                    tool_name: s(&req, "tool_name").unwrap_or_default(),
                    input: req.get("input").cloned().unwrap_or(Value::Null),
                    description: s(&req, "description"),
                    suggestions: req.get("permission_suggestions").and_then(Value::as_array).map(|a| a.iter().map(suggestion).collect()).unwrap_or_default(),
                    tool_use_id: s(&req, "tool_use_id"),
                });
            }
        }
        ("control_response", _) => {
            let r = v.get("response").cloned().unwrap_or(Value::Null);
            if let Some(id) = s(&r, "request_id") {
                let outcome = if s(&r, "subtype").as_deref() == Some("error") {
                    Err(s(&r, "error").unwrap_or_else(|| "The agent refused the change.".into()))
                } else {
                    Ok(r.get("response").cloned().unwrap_or(Value::Null))
                };
                out.control_response = Some((id, outcome));
            }
        }
        // Hooks, status and other system lines stay out of the chat in v0.
        ("system", Some("hook_started" | "hook_response" | "status" | "background_tasks_changed")) => {}
        _ => out.events.push(AgentEvent::Unknown { r#type: ty, subtype: sub }),
    }
    out
}

/// Turns the answer to a report request into a typed event.
pub fn report_event(kind: ReportKind, body: &Value) -> Vec<AgentEvent> {
    match kind {
        ReportKind::Usage => vec![AgentEvent::UsageReport {
            windows: body.get("rate_limits").map(windows_from_rate_limits).unwrap_or_default(),
        }],
        // The CLI lists commands before any message, but does not say which are terminal-only (that
        // comes with the init event after the first message), so the known ones are marked here.
        // The same answer lists the models and the mode in force (spike 2.5).
        ReportKind::Commands => vec![
            AgentEvent::CommandsChanged {
                commands: commands_from(body.get("commands").unwrap_or(&Value::Null), &KNOWN_TERMINAL_ONLY.map(String::from)),
            },
            AgentEvent::SessionOptions {
                models: body.get("models").and_then(Value::as_array).map(|a| a.iter().filter_map(model_from).collect()).unwrap_or_default(),
                // `bypassPermissions` exists in the CLI but is never offered by Halter.
                modes: [("default", "Ask before edits"), ("acceptEdits", "Accept edits"), ("plan", "Plan"), ("auto", "Auto")]
                    .map(|(v, l)| ModeInfo { value: v.into(), label: l.into(), is_auto: v == "auto" })
                    .to_vec(),
                current_mode: s(body, "current_permission_mode"),
            },
        ],
        ReportKind::Context => vec![AgentEvent::ContextReport {
            used_tokens: u(body, "totalTokens").unwrap_or(0),
            max_tokens: u(body, "maxTokens").unwrap_or(0),
        }],
    }
}

fn model_from(m: &Value) -> Option<ModelInfo> {
    Some(ModelInfo {
        value: s(m, "value")?,
        display_name: s(m, "displayName").unwrap_or_else(|| s(m, "value").unwrap_or_default()),
        description: s(m, "description"),
        supports_auto: m.get("supportsAutoMode").and_then(Value::as_bool).unwrap_or(true),
        resolved: s(m, "resolvedModel"),
    })
}

/// The control request line for a mode or model change (shapes from spike 2.5).
pub fn option_request_line(id: &str, option: &SessionOption) -> String {
    let request = match option {
        SessionOption::PermissionMode(m) => json!({ "subtype": "set_permission_mode", "mode": m }),
        SessionOption::Model(m) => json!({ "subtype": "set_model", "model": m }),
    };
    json!({ "type": "control_request", "request_id": id, "request": request }).to_string()
}

/// What a successful change tells the UI. The value comes from the answer, not from the request.
fn option_event(option: &SessionOption, outcome: Result<Value, String>) -> AgentEvent {
    match (option, outcome) {
        (_, Err(message)) => AgentEvent::OptionRejected { message },
        (SessionOption::PermissionMode(asked), Ok(b)) => AgentEvent::ModeChanged { mode: s(&b, "mode").unwrap_or_else(|| asked.clone()) },
        (SessionOption::Model(asked), Ok(b)) => AgentEvent::ModelChanged { model: s(&b, "model").unwrap_or_else(|| asked.clone()) },
    }
}

/// The line that sends one user message.
pub fn user_message_line(text: &str) -> String {
    json!({ "type": "user", "message": { "role": "user", "content": text } }).to_string()
}

/// A user message with attachments: images become image blocks, paths go into the text.
pub fn user_message_with(text: &str, attachments: &[super::Attachment]) -> String {
    let mut blocks: Vec<Value> = attachments.iter().filter_map(|a| match (&a.media_type, &a.data) {
        (Some(mt), Some(d)) => Some(json!({ "type": "image", "source": { "type": "base64", "media_type": mt, "data": d } })),
        _ => None,
    }).collect();
    blocks.push(json!({ "type": "text", "text": super::text_with_paths(text, attachments) }));
    json!({ "type": "user", "message": { "role": "user", "content": blocks } }).to_string()
}

/// The line that asks for a usage or context report.
pub fn report_request_line(id: &str, kind: ReportKind) -> String {
    let subtype = match kind {
        ReportKind::Usage => "get_usage",
        ReportKind::Context => "get_context_usage",
        ReportKind::Commands => "initialize",
    };
    json!({ "type": "control_request", "request_id": id, "request": { "subtype": subtype } }).to_string()
}

/// Names one of the CLI's permission suggestions for the button.
fn suggestion(raw: &Value) -> PermissionSuggestion {
    let scope = match s(raw, "destination").as_deref() {
        Some("session") | None => "for this session",
        Some("userSettings") => "everywhere",
        Some(_) => "in this project",
    };
    let label = match s(raw, "type").as_deref() {
        Some("setMode") if s(raw, "mode").as_deref() == Some("acceptEdits") => "Allow edits for this session".to_string(),
        Some("addRules") => {
            let rule = raw.get("rules").and_then(Value::as_array).and_then(|r| r.first());
            match rule.and_then(|r| s(r, "ruleContent")) {
                Some(c) => format!("Always allow `{c}` {scope}"),
                None => format!("Always allow this tool {scope}"),
            }
        }
        Some("addDirectories") => {
            let dir = raw.get("directories").and_then(Value::as_array).and_then(|d| d.first()).and_then(Value::as_str).unwrap_or("");
            let name = Path::new(dir).file_name().and_then(|n| n.to_str()).unwrap_or(dir);
            format!("Allow access to {name} {scope}")
        }
        _ => format!("Allow and remember {scope}"),
    };
    PermissionSuggestion { label, raw: raw.clone() }
}

/// The `control_response` line for a permission answer (shape captured in the 2026-12-03 spike).
pub fn permission_response_line(request_id: &str, decision: &PermissionDecision) -> String {
    let body = match decision {
        PermissionDecision::Allow { input, apply } => {
            let mut b = json!({ "behavior": "allow", "updatedInput": input });
            if let Some(a) = apply { b["updatedPermissions"] = json!([a]); }
            b
        }
        PermissionDecision::Deny { message } => {
            json!({ "behavior": "deny", "message": message.clone().unwrap_or_else(|| "Denied in Halter.".into()) })
        }
    };
    json!({ "type": "control_response", "response": { "subtype": "success", "request_id": request_id, "response": body } }).to_string()
}

enum Waiting { Report(ReportKind), Option(SessionOption) }
type Pending = Arc<Mutex<HashMap<String, Waiting>>>;

struct ClaudeSession {
    stdin: Arc<Mutex<ChildStdin>>,
    pending: Pending,
    _child: Arc<Mutex<Child>>,
    pid: Option<u32>,
    /// Set once the process was reaped, so a late `stop` never signals a recycled pid.
    gone: Arc<std::sync::atomic::AtomicBool>,
}

impl ClaudeSession {
    async fn write_line(&self, mut line: String) -> Result<(), AgentError> {
        line.push('\n');
        let mut stdin = self.stdin.lock().await;
        stdin.write_all(line.as_bytes()).await.map_err(|_| AgentError::NotRunning)?;
        stdin.flush().await.map_err(|_| AgentError::NotRunning)
    }
}

#[async_trait::async_trait]
impl AgentSession for ClaudeSession {
    async fn send(&self, text: &str) -> Result<(), AgentError> {
        self.write_line(user_message_line(text)).await
    }

    async fn send_with(&self, text: &str, attachments: &[super::Attachment]) -> Result<(), AgentError> {
        self.write_line(user_message_with(text, attachments)).await
    }

    async fn stop(&self) {
        // The reader task holds the child while it waits, so the process is ended by its id.
        if self.gone.load(std::sync::atomic::Ordering::SeqCst) { return; }
        if let Some(pid) = self.pid { let _ = std::process::Command::new("kill").arg(pid.to_string()).status(); }
    }

    async fn respond_permission(&self, request_id: &str, decision: PermissionDecision) -> Result<(), AgentError> {
        self.write_line(permission_response_line(request_id, &decision)).await
    }

    async fn request(&self, kind: ReportKind) -> Result<(), AgentError> {
        let id = uuid::Uuid::new_v4().to_string();
        self.pending.lock().await.insert(id.clone(), Waiting::Report(kind));
        self.write_line(report_request_line(&id, kind)).await
    }

    async fn set_option(&self, option: SessionOption) -> Result<(), AgentError> {
        let id = uuid::Uuid::new_v4().to_string();
        let line = option_request_line(&id, &option);
        self.pending.lock().await.insert(id, Waiting::Option(option));
        self.write_line(line).await
    }
}

#[async_trait::async_trait]
impl AgentAdapter for ClaudeAdapter {
    fn kind(&self) -> &'static str { "claude" }
    fn display_name(&self) -> &'static str { "Claude Code" }
    fn capabilities(&self) -> AgentCapabilities {
        AgentCapabilities {
            permission_prompts: true,
            subagents: true,
            thinking: true,
            usage_meters: true,
            context_report: true,
            commands: true,
            resume: true,
            model_switch: true,
            mode_switch: true,
            attachments: true,
            hooks_replay: true,
            partial_streaming: true,
        }
    }

    fn history(&self, cwd: &Path, session_id: &str) -> Vec<HistoryItem> {
        let Some(home) = std::env::var_os("HOME") else { return Vec::new() };
        let file = Path::new(&home).join(".claude/projects").join(transcript_dir_name(cwd)).join(format!("{session_id}.jsonl"));
        std::fs::read_to_string(file).map(|raw| parse_transcript(&raw, 500)).unwrap_or_default()
    }

    async fn start(&self, opts: StartOptions, events: mpsc::UnboundedSender<AgentEvent>) -> Result<Box<dyn AgentSession>, AgentError> {
        let bin = find_binary(opts.binary.as_deref()).ok_or(AgentError::Missing("Claude Code"))?;
        let mut cmd = Command::new(bin);
        cmd.args(build_args(opts.mode.as_deref(), opts.resume.as_deref()))
            .current_dir(&opts.cwd)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .process_group(0);
        for (k, v) in &opts.env { cmd.env(k, v); }
        let mut child = cmd.spawn().map_err(|e| AgentError::Start(e.to_string()))?;
        let pid = child.id();
        let gone = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let gone_r = gone.clone();
        let stdin = Arc::new(Mutex::new(child.stdin.take().ok_or(AgentError::NotRunning)?));
        let stdout = child.stdout.take().ok_or(AgentError::NotRunning)?;
        let child = Arc::new(Mutex::new(child));
        let pending: Pending = Arc::new(Mutex::new(HashMap::new()));

        let (stdin_r, child_r, pending_r) = (stdin.clone(), child.clone(), pending.clone());
        tokio::spawn(async move {
            let mut lines = BufReader::new(stdout).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let parsed = parse_line(&line);
                if let Some(reply) = parsed.reply {
                    let mut w = stdin_r.lock().await;
                    let _ = w.write_all(format!("{reply}\n").as_bytes()).await;
                    let _ = w.flush().await;
                }
                if let Some((id, outcome)) = parsed.control_response {
                    let waiting = pending_r.lock().await.remove(&id);
                    let out: Vec<AgentEvent> = match (waiting, outcome) {
                        (Some(Waiting::Report(kind)), Ok(body)) => report_event(kind, &body),
                        (Some(Waiting::Option(o)), outcome) => vec![option_event(&o, outcome)],
                        _ => Vec::new(),
                    };
                    for ev in out { if events.send(ev).is_err() { return; } }
                }
                for ev in parsed.events {
                    if events.send(ev).is_err() { return; }
                }
            }
            let code = child_r.lock().await.wait().await.ok().and_then(|s| s.code());
            gone_r.store(true, std::sync::atomic::Ordering::SeqCst);
            let _ = events.send(AgentEvent::AgentExited { code });
        });
        let session = ClaudeSession { stdin, pending, _child: child, pid, gone };
        // Ask for the command list now, so `/` works before the first message.
        let _ = session.request(ReportKind::Commands).await;
        Ok(Box::new(session))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn never_passes_print_flags() {
        let args = build_args(None, None);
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
    fn permission_requests_become_events_and_wait() {
        let line = r#"{"type":"control_request","request_id":"r1","request":{"subtype":"can_use_tool","tool_name":"Write","input":{"file_path":"/a"},"description":"a","permission_suggestions":[{"type":"setMode","mode":"acceptEdits","destination":"session"}],"tool_use_id":"t1"}}"#;
        let p = parse_line(line);
        assert!(p.reply.is_none(), "the adapter never answers by itself");
        assert!(matches!(&p.events[..], [AgentEvent::PermissionRequest { request_id, tool_name, suggestions, tool_use_id: Some(t), .. }]
            if request_id == "r1" && tool_name == "Write" && suggestions.len() == 1 && suggestions[0].label == "Allow edits for this session" && t == "t1"));
    }

    #[test]
    fn suggestions_are_named_from_what_they_do() {
        let name = |t: &str| suggestion(&serde_json::from_str(t).unwrap()).label;
        assert_eq!(name(r#"{"type":"addRules","destination":"localSettings","rules":[{"toolName":"Bash","ruleContent":"rm x.txt"}]}"#), "Always allow `rm x.txt` in this project");
        assert_eq!(name(r#"{"type":"addDirectories","destination":"session","directories":["/a/b/proj"]}"#), "Allow access to proj for this session");
        assert_eq!(name(r#"{"type":"setMode","mode":"acceptEdits","destination":"session"}"#), "Allow edits for this session");
    }

    #[test]
    fn nested_and_parallel_subagents_replay_from_the_spike_capture() {
        let raw = include_str!("../../../docs/spikes/subagents-2026-12-15/capture.jsonl");
        let ev = replay(raw);
        let started: Vec<_> = ev.iter().filter_map(|e| match e {
            AgentEvent::SubagentStarted { task_id, parent_task_id, spawn_depth, .. } => Some((task_id.clone(), parent_task_id.clone(), *spawn_depth)),
            _ => None,
        }).collect();
        assert_eq!(started.len(), 4, "two parallel, one outer, one nested");
        assert_eq!(started.iter().filter(|s| s.2 == Some(1) && s.1.is_none()).count(), 3);
        let nested = started.iter().find(|s| s.2 == Some(2)).unwrap();
        assert!(nested.1.is_some(), "the nested one names its parent task");
        let answers: Vec<_> = ev.iter().filter_map(|e| match e { AgentEvent::SubagentFinished { answer: Some(a), .. } => Some(a.as_str()), _ => None }).collect();
        assert!(answers.iter().any(|a| a.contains("f1.txt")), "{answers:?}");
    }

    #[test]
    fn a_signed_out_cli_is_reported_not_shown_as_a_reply() {
        let p = parse_line(r#"{"type":"assistant","error":"authentication_failed","message":{"content":[{"type":"text","text":"Not logged in"}]}}"#);
        assert!(matches!(&p.events[..], [AgentEvent::SignedOut { message }] if message.contains("signed out")));
    }

    #[tokio::test]
    async fn a_missing_binary_says_so_with_the_agent_name() {
        let (tx, _rx) = mpsc::unbounded_channel();
        let opts = StartOptions { cwd: ".".into(), binary: Some("/definitely/not/here/claude".into()), mode: None, resume: None, env: vec![] };
        // An explicit path that does not exist falls back to PATH and the usual places; hide those too.
        let saved = std::env::var_os("PATH");
        unsafe { std::env::set_var("PATH", "/nonexistent"); }
        let r = ClaudeAdapter.start(opts, tx).await;
        if let Some(p) = saved { unsafe { std::env::set_var("PATH", p); } }
        match r {
            Err(e @ AgentError::Missing(_)) => assert_eq!(e.to_string(), "Claude Code not found. Install it, then reopen Halter."),
            Err(other) => panic!("unexpected error: {other}"),
            // `claude` was found in one of the fixed install places: nothing to assert on this machine.
            Ok(_) => {}
        }
    }

    #[test]
    fn the_start_answer_lists_models_and_the_current_mode() {
        let body = json!({"commands":[],"current_permission_mode":"auto","models":[
            {"value":"default","displayName":"Default (recommended)","description":"Opus","supportsAutoMode":true},
            {"value":"haiku","displayName":"Haiku","supportsAutoMode":false}]});
        let evs = report_event(ReportKind::Commands, &body);
        let AgentEvent::SessionOptions { models, modes, current_mode } = &evs[1] else { panic!() };
        assert_eq!(models.len(), 2);
        assert!(models[0].supports_auto && !models[1].supports_auto);
        assert_eq!(current_mode.as_deref(), Some("auto"));
        assert!(modes.iter().all(|m| m.value != "bypassPermissions"), "never offered");
        assert_eq!(modes.iter().find(|m| m.value == "auto").map(|m| m.is_auto), Some(true));
    }

    #[test]
    fn option_changes_use_the_spike_shapes_and_report_what_the_agent_answered() {
        let l: Value = serde_json::from_str(&option_request_line("x", &SessionOption::PermissionMode("plan".into()))).unwrap();
        assert_eq!((l["request"]["subtype"].as_str(), l["request"]["mode"].as_str()), (Some("set_permission_mode"), Some("plan")));
        let l: Value = serde_json::from_str(&option_request_line("y", &SessionOption::Model("haiku".into()))).unwrap();
        assert_eq!((l["request"]["subtype"].as_str(), l["request"]["model"].as_str()), (Some("set_model"), Some("haiku")));
        assert_eq!(option_event(&SessionOption::Model("haiku".into()), Ok(json!({"model":"claude-haiku-5-5"}))), AgentEvent::ModelChanged { model: "claude-haiku-5-5".into() });
        assert!(matches!(option_event(&SessionOption::PermissionMode("bogus".into()), Err("invalid".into())), AgentEvent::OptionRejected { .. }));
        // The error shape of the capture is read as an error.
        let p = parse_line(r#"{"type":"control_response","response":{"subtype":"error","request_id":"d","error":"Cannot set permission mode","error_code":"invalid_mode"}}"#);
        assert_eq!(p.control_response, Some(("d".to_string(), Err("Cannot set permission mode".to_string()))));
    }

    #[test]
    fn the_resume_flag_is_added_only_for_a_stored_session() {
        assert!(!build_args(None, None).contains(&"--resume".to_string()));
        let a = build_args(None, Some("abc"));
        assert_eq!(a[a.len() - 2..], ["--resume", "abc"]);
    }

    #[test]
    fn transcript_folder_names_follow_the_cli() {
        // Checked against the CLI: / _ . all become -.
        assert_eq!(transcript_dir_name(Path::new("/nonexistent/my_proj.v2")), "-nonexistent-my-proj-v2");
    }

    #[test]
    fn iso_times_become_milliseconds() {
        assert_eq!(parse_iso_ms("1970-01-01T00:00:01.500Z"), Some(1500));
        assert_eq!(parse_iso_ms("2026-12-15T11:53:19.551Z"), Some(1797335599551));
        assert_eq!(parse_iso_ms("yesterday"), None);
    }

    #[test]
    fn the_transcript_sample_rebuilds_the_conversation() {
        let raw = include_str!("../../../docs/spikes/resume-2026-12-15/transcript-sample.jsonl");
        let items = parse_transcript(raw, 500);
        let texts: Vec<String> = items.iter().filter_map(|i| match &i.event {
            AgentEvent::UserEcho { text, .. } => Some(format!("user: {text}")),
            AgentEvent::AssistantText { text, .. } => Some(format!("assistant: {text}")),
            _ => None,
        }).collect();
        assert_eq!(texts.first().map(String::as_str), Some("user: Remember the word kiwi. Reply only: ok."));
        assert!(texts.iter().any(|t| t == "assistant: You asked me to remember the word **kiwi**."));
        assert!(items.iter().any(|i| matches!(i.event, AgentEvent::ToolCall { .. })));
        assert!(items.iter().any(|i| matches!(i.event, AgentEvent::ToolResult { .. })));
        assert!(items.iter().all(|i| i.at_ms.is_some()), "every kept line has a time");
        assert_eq!(parse_transcript(raw, 2).len(), 2, "the limit keeps the latest items");
    }

    #[test]
    fn a_damaged_or_foreign_transcript_gives_nothing_and_never_fails() {
        assert!(parse_transcript("not json\n{\"type\":\"user\"", 10).is_empty());
        assert!(parse_transcript("{\"type\":\"queue-operation\"}", 10).is_empty());
    }

    #[test]
    fn permission_answers_match_the_captured_shape() {
        let allow = PermissionDecision::Allow { input: json!({"a": 1}), apply: Some(json!({"type": "setMode"})) };
        let v: Value = serde_json::from_str(&permission_response_line("r1", &allow)).unwrap();
        assert_eq!(v["response"]["request_id"], "r1");
        assert_eq!(v["response"]["response"]["behavior"], "allow");
        assert_eq!(v["response"]["response"]["updatedInput"], json!({"a": 1}));
        assert_eq!(v["response"]["response"]["updatedPermissions"], json!([{"type": "setMode"}]));
        let deny = PermissionDecision::Deny { message: None };
        let v: Value = serde_json::from_str(&permission_response_line("r2", &deny)).unwrap();
        assert_eq!(v["response"]["response"]["behavior"], "deny");
        assert!(v["response"]["response"].get("updatedPermissions").is_none());
    }

    #[test]
    fn user_line_is_one_json_object() {
        let l = user_message_line("hi\nthere");
        assert!(!l.contains('\n'));
        let v: Value = serde_json::from_str(&l).unwrap();
        assert_eq!(v["message"]["content"], "hi\nthere");
    }

    #[test]
    fn user_line_with_an_image_has_an_image_block_and_the_paths() {
        let a = [
            super::super::Attachment { name: "p.png".into(), media_type: Some("image/png".into()), data: Some("AAA".into()), path: None },
            super::super::Attachment { name: "t.txt".into(), path: Some("/x/t.txt".into()), ..Default::default() },
        ];
        let v: Value = serde_json::from_str(&user_message_with("look", &a)).unwrap();
        let c = &v["message"]["content"];
        assert_eq!(c[0]["type"], "image");
        assert_eq!(c[0]["source"]["data"], "AAA");
        assert_eq!(c[1]["text"], "look\n\nAttached files:\n- /x/t.txt");
    }

    #[test]
    fn halter_never_turns_off_the_users_hooks() {
        let all = build_args(Some("default"), Some("abc")).join(" ");
        for bad in ["--bare", "--settings", "disableAllHooks", "--no-hooks", "--setting-sources"] { assert!(!all.contains(bad), "{bad}"); }
    }

    fn replay(raw: &str) -> Vec<AgentEvent> {
        raw.lines().flat_map(|l| parse_line(l).events).collect()
    }

    #[test]
    fn replays_the_subagent_capture() {
        let ev = replay(include_str!("../../../docs/spikes/protocol-2026-12-03/out-sub2.jsonl"));
        let has = |f: fn(&AgentEvent) -> bool| ev.iter().any(f);
        assert!(has(|e| matches!(e, AgentEvent::SubagentStarted { subagent_type: Some(t), .. } if t == "Explore")));
        assert!(has(|e| matches!(e, AgentEvent::SubagentProgress { .. })));
        assert!(has(|e| matches!(e, AgentEvent::SubagentFinished { status: Some(s), .. } if s == "completed")));
        assert!(has(|e| matches!(e, AgentEvent::ToolCall { .. })));
        assert!(has(|e| matches!(e, AgentEvent::ToolResult { .. })));
    }

    #[test]
    fn replays_the_permission_captures() {
        for raw in [
            include_str!("../../../docs/spikes/protocol-2026-12-03/out-perm-allow.jsonl"),
            include_str!("../../../docs/spikes/protocol-2026-12-03/out-perm-deny.jsonl"),
        ] {
            let ev = replay(raw);
            assert!(matches!(ev.first(), Some(AgentEvent::SessionStarted { session_id, .. }) if !session_id.is_empty()));
            assert!(ev.iter().any(|e| matches!(e, AgentEvent::PermissionRequest { tool_name, .. } if tool_name == "Write")));
            assert!(ev.iter().any(|e| matches!(e, AgentEvent::RateLimit { windows } if !windows.is_empty())));
            assert!(ev.iter().any(|e| matches!(e, AgentEvent::TurnResult { .. })));
        }
    }

    #[test]
    fn an_injected_unknown_event_is_kept_and_ignored() {
        let mut raw = include_str!("../../tests/fixtures/claude-2.1.346-hello.jsonl").to_string();
        raw.push_str("{\"type\":\"from_the_future\",\"subtype\":\"x\",\"payload\":1}\n");
        let ev = replay(&raw);
        assert!(ev.iter().any(|e| matches!(e, AgentEvent::Unknown { r#type, .. } if r#type == "from_the_future")));
        assert!(matches!(ev.first(), Some(AgentEvent::SessionStarted { .. })), "the rest still parses");
    }

    #[test]
    fn thinking_and_progress_parse() {
        let p = parse_line(r#"{"type":"system","subtype":"thinking_tokens","estimated_tokens":50}"#);
        assert_eq!(p.events, vec![AgentEvent::ThinkingProgress { estimated_tokens: 50 }]);
        let p = parse_line(r#"{"type":"assistant","message":{"content":[{"type":"thinking","thinking":""}]}}"#);
        assert_eq!(p.events, vec![AgentEvent::AssistantThinking { text: String::new(), parent_tool_use_id: None }]);
    }

    #[test]
    fn reports_become_typed_events() {
        let usage = json!({"rate_limits":{"five_hour":{"utilization":8,"resets_at":"x"},"seven_day":{"utilization":6},"model_scoped":[{"display_name":"Fable","utilization":2}]}});
        let AgentEvent::UsageReport { windows } = report_event(ReportKind::Usage, &usage).remove(0) else { panic!() };
        assert_eq!(windows.len(), 3);
        assert!(windows.iter().any(|w| w.name == "Fable" && w.utilization == 2.0));
        assert!(windows.iter().any(|w| w.name == "5h" && w.utilization == 8.0) && windows.iter().any(|w| w.name == "Week"));
        let ctx = json!({"totalTokens":17608,"maxTokens":1000000});
        assert_eq!(report_event(ReportKind::Context, &ctx), vec![AgentEvent::ContextReport { used_tokens: 17608, max_tokens: 1000000 }]);
        let line: Value = serde_json::from_str(&report_request_line("a", ReportKind::Usage)).unwrap();
        assert_eq!(line["request"]["subtype"], "get_usage");
        let line: Value = serde_json::from_str(&report_request_line("b", ReportKind::Commands)).unwrap();
        assert_eq!(line["request"]["subtype"], "initialize");
        let body = json!({"commands":[{"name":"context"},{"name":"doctor"}]});
        let AgentEvent::CommandsChanged { commands } = report_event(ReportKind::Commands, &body).remove(0) else { panic!() };
        assert_eq!(commands.iter().map(|c| (c.name.as_str(), c.terminal_only)).collect::<Vec<_>>(), [("context", false), ("doctor", true)]);
    }
}
