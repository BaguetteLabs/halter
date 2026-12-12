//! Agent boundary (story 1.1, 1.2). Everything outside this module sees only the
//! typed events below. Only an adapter reads or writes an agent's own protocol (RULE-12).

pub mod claude;

use serde::Serialize;
use std::path::PathBuf;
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

/// Typed events Halter's UI receives. Unknown input becomes `Unknown`, never an error.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum AgentEvent {
    SessionStarted { session_id: String, model: Option<String>, cwd: Option<String>, version: Option<String> },
    /// A piece of the reply text, while it streams.
    TextDelta { text: String, parent_tool_use_id: Option<String> },
    /// A whole assistant text block. Replaces the deltas that built it.
    AssistantText { text: String, parent_tool_use_id: Option<String> },
    ToolCall { tool_use_id: String, name: String, input: serde_json::Value, parent_tool_use_id: Option<String> },
    TurnResult { is_error: bool, stop_reason: Option<String>, cost_usd: Option<f64> },
    /// The tracer cannot approve yet, so it denies and says so (story 1.9 replaces this).
    PermissionAutoDenied { tool_name: String },
    AgentExited { code: Option<i32> },
    Unknown { r#type: String, subtype: Option<String> },
}

#[derive(Debug, thiserror::Error)]
pub enum AgentError {
    #[error("the agent binary was not found")]
    Missing,
    #[error("could not start the agent: {0}")]
    Start(String),
    #[error("the agent is not running")]
    NotRunning,
}

pub struct StartOptions {
    pub cwd: PathBuf,
    pub binary: Option<PathBuf>,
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
}

#[async_trait::async_trait]
pub trait AgentSession: Send + Sync {
    async fn send(&self, text: &str) -> Result<(), AgentError>;
}
