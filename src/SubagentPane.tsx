import type { PermissionDecision } from "./agent";
import { Lines } from "./ChatView";
import { subagentElapsed, type Chat, type SubagentLine, type ThinkingMode, type ToolLine } from "./chat";

/** The right-hand pane: one subagent's own messages, found by its `tool_use_id` (story 6.3). */
export function SubagentPane({ line, chat, mode, now, onClose, onAnswer, style }: {
  style?: React.CSSProperties;
  line: SubagentLine;
  chat: Chat;
  mode: ThinkingMode;
  now: number;
  onClose: () => void;
  onAnswer: (l: ToolLine, d: PermissionDecision, allowed: boolean) => void;
}) {
  const thread = (line.toolUseId && chat.subs[line.toolUseId]) || null;
  return (
    <aside className="pane" style={style}>
      <div className="pane-head">
        <div>
          <b>{line.description}</b>
          <div className="sub-meta">{line.kind ?? "subagent"} · {line.status === "running" ? "running" : line.status} · {subagentElapsed(line, now)}</div>
        </div>
        <button onClick={onClose} aria-label="Close the pane" title="Close">×</button>
      </div>
      <div className="pane-body">
        {thread ? <Lines chat={thread} mode={mode} now={now} onAnswer={onAnswer} /> : <p className="empty">{line.last ?? "No messages yet."}</p>}
        {line.answer && <div className="pane-answer"><b>Answer</b><div>{line.answer}</div></div>}
        {!thread && line.depth > 1 && <p className="empty">A nested subagent shows its progress and answer only; its own messages are not sent.</p>}
      </div>
    </aside>
  );
}
