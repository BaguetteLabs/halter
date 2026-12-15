// Types mirror src-tauri/src/agent/mod.rs. Story 1.2 plans generating them from Rust.
export interface CommandInfo { name: string; description: string | null; terminal_only: boolean }
export interface LimitWindow { name: string; utilization: number; resets_at: string | null }

export interface ModelInfo { value: string; display_name: string; description: string | null; supports_auto: boolean; resolved: string | null }
export interface ModeInfo { value: string; label: string; is_auto: boolean }
export type SessionOption = { option: "permission_mode"; value: string } | { option: "model"; value: string };

export interface PermissionSuggestion { label: string; raw: unknown }
export type PermissionDecision =
  | { decision: "allow"; input: unknown; apply?: unknown }
  | { decision: "deny"; message?: string };

export type AgentEvent =
  | { kind: "session_started"; session_id: string; model: string | null; permission_mode: string | null; cwd: string | null; version: string | null; commands: CommandInfo[] }
  | { kind: "commands_changed"; commands: CommandInfo[] }
  | { kind: "text_delta"; text: string; parent_tool_use_id: string | null }
  | { kind: "assistant_text"; text: string; parent_tool_use_id: string | null }
  | { kind: "assistant_thinking"; text: string; parent_tool_use_id: string | null }
  | { kind: "thinking_progress"; estimated_tokens: number }
  | { kind: "tool_call"; tool_use_id: string; name: string; input: unknown; parent_tool_use_id: string | null }
  | { kind: "tool_result"; tool_use_id: string; content: unknown; is_error: boolean; parent_tool_use_id: string | null }
  | { kind: "user_echo"; text: string; parent_tool_use_id: string | null }
  | { kind: "turn_result"; is_error: boolean; stop_reason: string | null; cost_usd: number | null }
  | { kind: "compact_boundary"; trigger: string | null; pre_tokens: number | null; post_tokens: number | null }
  | { kind: "conversation_reset" }
  | { kind: "subagent_started"; task_id: string; tool_use_id: string | null; description: string | null; subagent_type: string | null; parent_task_id: string | null; spawn_depth: number | null }
  | { kind: "subagent_progress"; task_id: string; description: string | null; status: string | null }
  | { kind: "subagent_finished"; task_id: string; status: string | null; summary: string | null; answer: string | null; total_tokens: number | null; duration_ms: number | null }
  | { kind: "rate_limit"; windows: LimitWindow[] }
  | { kind: "usage_report"; windows: LimitWindow[] }
  | { kind: "context_report"; used_tokens: number; max_tokens: number }
  | { kind: "permission_request"; request_id: string; tool_name: string; input: unknown; description: string | null; suggestions: PermissionSuggestion[]; tool_use_id: string | null }
  | { kind: "session_options"; models: ModelInfo[]; modes: ModeInfo[]; current_mode: string | null }
  | { kind: "mode_changed"; mode: string }
  | { kind: "model_changed"; model: string }
  | { kind: "option_rejected"; message: string }
  | { kind: "signed_out"; message: string }
  | { kind: "agent_exited"; code: number | null }
  | { kind: "unknown"; type: string; subtype: string | null };

export interface EntryEvent {
  entry_id: string;
  seq: number;
  event: AgentEvent;
}

export interface CommandError {
  code: string;
  message: string;
}
