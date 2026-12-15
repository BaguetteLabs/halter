//! Agent boundary (story 1.1, 1.2). Everything outside this module sees only the
//! typed events below. Only an adapter reads or writes an agent's own protocol (RULE-12).

pub mod claude;
#[cfg(test)]
pub mod fake;

use serde::Serialize;
use std::path::{Path, PathBuf};
use tokio::sync::mpsc;

/// What an agent can do. The UI shows a feature only when its flag is true.
#[derive(Debug, Clone, Default, Serialize)]
#[allow(dead_code)] // read by the UI from story 1.5 on
pub struct AgentCapabilities {
    pub permission_prompts: bool,
    pub subagents: bool,
    pub thinking: bool,
    pub usage_meters: bool,
    pub context_report: bool,
    pub commands: bool,
    pub resume: bool,
    pub model_switch: bool,
    pub mode_switch: bool,
    pub attachments: bool,
    pub hooks_replay: bool,
    pub partial_streaming: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct CommandInfo {
    pub name: String,
    pub description: Option<String>,
    /// True for commands that only work in a terminal session.
    pub terminal_only: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct LimitWindow {
    pub name: String,
    /// 0 to 100.
    pub utilization: f64,
    pub resets_at: Option<String>,
}

/// Typed events Halter's UI receives (adapter-event-model.md). Unknown input becomes
/// `Unknown`, never an error. Agent-specific fields stay inside the adapter.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum AgentEvent {
    SessionStarted {
        session_id: String,
        model: Option<String>,
        permission_mode: Option<String>,
        cwd: Option<String>,
        version: Option<String>,
        commands: Vec<CommandInfo>,
    },
    CommandsChanged { commands: Vec<CommandInfo> },
    /// A piece of the reply text, while it streams.
    TextDelta { text: String, parent_tool_use_id: Option<String> },
    /// A whole assistant text block. Replaces the deltas that built it.
    AssistantText { text: String, parent_tool_use_id: Option<String> },
    /// The text may be empty: the agent can hide its thinking.
    AssistantThinking { text: String, parent_tool_use_id: Option<String> },
    ThinkingProgress { estimated_tokens: u64 },
    ToolCall { tool_use_id: String, name: String, input: serde_json::Value, parent_tool_use_id: Option<String> },
    ToolResult { tool_use_id: String, content: serde_json::Value, is_error: bool, parent_tool_use_id: Option<String> },
    UserEcho { text: String, parent_tool_use_id: Option<String> },
    TurnResult { is_error: bool, stop_reason: Option<String>, cost_usd: Option<f64> },
    CompactBoundary { trigger: Option<String>, pre_tokens: Option<u64>, post_tokens: Option<u64> },
    ConversationReset,
    SubagentStarted { task_id: String, tool_use_id: Option<String>, description: Option<String>, subagent_type: Option<String>, parent_task_id: Option<String>, spawn_depth: Option<u64> },
    SubagentProgress { task_id: String, description: Option<String>, status: Option<String> },
    SubagentFinished { task_id: String, status: Option<String>, summary: Option<String>, answer: Option<String>, total_tokens: Option<u64>, duration_ms: Option<u64> },
    RateLimit { windows: Vec<LimitWindow> },
    UsageReport { windows: Vec<LimitWindow> },
    ContextReport { used_tokens: u64, max_tokens: u64 },
    /// The agent asks to run a tool and waits for `respond_permission`.
    PermissionRequest {
        request_id: String,
        tool_name: String,
        input: serde_json::Value,
        description: Option<String>,
        /// "Allow more like this" offers. `raw` is agent-specific and goes back unchanged.
        suggestions: Vec<PermissionSuggestion>,
        tool_use_id: Option<String>,
    },
    /// What can be chosen on this session: models, permission modes, and the mode now in force.
    SessionOptions { models: Vec<ModelInfo>, modes: Vec<ModeInfo>, current_mode: Option<String> },
    ModeChanged { mode: String },
    ModelChanged { model: String },
    /// The agent refused a mode or model change. `message` is its own reason.
    OptionRejected { message: String },
    /// The agent refused to work because the user is not signed in. `message` says what to do.
    SignedOut { message: String },
    AgentExited { code: Option<i32> },
    Unknown { r#type: String, subtype: Option<String> },
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct PermissionSuggestion { pub label: String, pub raw: serde_json::Value }

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct ModelInfo {
    pub value: String,
    pub display_name: String,
    pub description: Option<String>,
    /// False when the model cannot run in the agent's automatic permission mode.
    pub supports_auto: bool,
    /// The full model name the agent reports once a session runs, to tell which entry is in use.
    pub resolved: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct ModeInfo { pub value: String, pub label: String, pub is_auto: bool }

/// A change to a live session.
#[derive(Debug, Clone, PartialEq, serde::Deserialize)]
#[serde(tag = "option", content = "value", rename_all = "snake_case")]
pub enum SessionOption { PermissionMode(String), Model(String) }

/// The user's answer to a `PermissionRequest`.
#[derive(Debug, Clone, PartialEq, serde::Deserialize)]
#[serde(tag = "decision", rename_all = "snake_case")]
pub enum PermissionDecision {
    /// `input` is the tool input to run with; `apply` is one of the request's suggestions.
    Allow { input: serde_json::Value, apply: Option<serde_json::Value> },
    Deny { message: Option<String> },
}

/// What a session can be asked for besides a message.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum ReportKind { Usage, Context, Commands }

#[derive(Debug, thiserror::Error)]
pub enum AgentError {
    /// Carries the agent's display name, so the message never names a fixed agent (RULE-12).
    #[error("{0} not found. Install it, then reopen Halter.")]
    Missing(&'static str),
    #[error("could not start the agent: {0}")]
    Start(String),
    #[error("the agent is not running")]
    NotRunning,
    #[error("this agent does not support that")]
    Unsupported,
}

pub struct StartOptions {
    pub cwd: PathBuf,
    pub binary: Option<PathBuf>,
    /// A stored session to continue. `None` starts a new one.
    pub resume: Option<String>,
    /// Permission mode to start in; `None` leaves the agent's own default (the user's setting).
    pub mode: Option<String>,
}

/// One implementation per agent. Claude Code is the only one in v0.
#[async_trait::async_trait]
#[allow(dead_code)] // kind, name and capabilities are used once there is a picker (epic 12)
pub trait AgentAdapter: Send + Sync {
    fn kind(&self) -> &'static str;
    fn display_name(&self) -> &'static str;
    fn capabilities(&self) -> AgentCapabilities;
    /// Starts the agent. Events flow into `events` until the agent exits.
    async fn start(&self, opts: StartOptions, events: mpsc::UnboundedSender<AgentEvent>) -> Result<Box<dyn AgentSession>, AgentError>;
    /// Earlier messages of a stored session, oldest first, for when Halter reopens. Empty when the
    /// agent keeps none or they cannot be read. Never an error: history is a nicety.
    fn history(&self, _cwd: &Path, _session_id: &str) -> Vec<HistoryItem> { Vec::new() }
}

/// One earlier message, with the time the agent recorded for it (milliseconds since 1970).
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct HistoryItem { pub at_ms: Option<i64>, pub event: AgentEvent }

#[async_trait::async_trait]
pub trait AgentSession: Send + Sync {
    async fn send(&self, text: &str) -> Result<(), AgentError>;
    /// Asks for a report; the answer arrives as a `UsageReport` or `ContextReport` event.
    async fn request(&self, kind: ReportKind) -> Result<(), AgentError>;
    /// Answers a `PermissionRequest`.
    async fn respond_permission(&self, request_id: &str, decision: PermissionDecision) -> Result<(), AgentError>;
    /// Changes the permission mode or the model on the live session. The answer arrives as an event.
    async fn set_option(&self, option: SessionOption) -> Result<(), AgentError>;
}
