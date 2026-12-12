// Types mirror src-tauri/src/agent/mod.rs. Story 1.2 plans generating them from Rust.
export type AgentEvent =
  | { kind: "session_started"; session_id: string; model: string | null; cwd: string | null; version: string | null }
  | { kind: "text_delta"; text: string; parent_tool_use_id: string | null }
  | { kind: "assistant_text"; text: string; parent_tool_use_id: string | null }
  | { kind: "tool_call"; tool_use_id: string; name: string; input: unknown; parent_tool_use_id: string | null }
  | { kind: "turn_result"; is_error: boolean; stop_reason: string | null; cost_usd: number | null }
  | { kind: "permission_auto_denied"; tool_name: string }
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
