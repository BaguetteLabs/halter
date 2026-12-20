//! A test double with a different event shape and a minimal capability set. It proves that
//! nothing outside an adapter assumes Claude (RULE-12). Not part of release builds.

use super::*;

/// The fake's own wire format: `say:<text>` and `done`. Nothing like Claude's.
pub fn translate(line: &str) -> Vec<AgentEvent> {
    if let Some(text) = line.strip_prefix("say:") {
        vec![AgentEvent::AssistantText { text: text.to_string(), parent_tool_use_id: None }]
    } else if line == "done" {
        vec![AgentEvent::TurnResult { is_error: false, stop_reason: None, cost_usd: None }]
    } else {
        vec![AgentEvent::Unknown { r#type: line.to_string(), subtype: None }]
    }
}

pub struct FakeAgent;

struct FakeSession(mpsc::UnboundedSender<AgentEvent>);

#[async_trait::async_trait]
impl AgentSession for FakeSession {
    async fn send(&self, text: &str) -> Result<(), AgentError> {
        for line in [format!("say:echo {text}"), "done".to_string()] {
            for e in translate(&line) { let _ = self.0.send(e); }
        }
        Ok(())
    }
    async fn request(&self, _kind: ReportKind) -> Result<(), AgentError> { Err(AgentError::Unsupported) }
    async fn set_option(&self, _o: super::SessionOption) -> Result<(), AgentError> { Err(AgentError::Unsupported) }
    async fn respond_permission(&self, _id: &str, _d: super::PermissionDecision) -> Result<(), AgentError> { Err(AgentError::Unsupported) }
}

#[async_trait::async_trait]
impl AgentAdapter for FakeAgent {
    fn kind(&self) -> &'static str { "fake" }
    fn display_name(&self) -> &'static str { "Fake Agent" }
    fn capabilities(&self) -> AgentCapabilities { AgentCapabilities::default() }
    async fn start(&self, _opts: StartOptions, events: mpsc::UnboundedSender<AgentEvent>) -> Result<Box<dyn AgentSession>, AgentError> {
        Ok(Box::new(FakeSession(events)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn the_fake_drives_the_same_events_with_no_capabilities() {
        let (tx, mut rx) = mpsc::unbounded_channel();
        let s = FakeAgent.start(StartOptions { cwd: ".".into(), binary: None, mode: None, resume: None, env: vec![] }, tx).await.unwrap();
        s.send("hi").await.unwrap();
        assert!(matches!(rx.recv().await, Some(AgentEvent::AssistantText { text, .. }) if text == "echo hi"));
        assert!(matches!(rx.recv().await, Some(AgentEvent::TurnResult { .. })));
        assert!(matches!(s.request(ReportKind::Usage).await, Err(AgentError::Unsupported)));
        let c = FakeAgent.capabilities();
        assert!(!c.permission_prompts && !c.subagents && !c.usage_meters);
        assert_eq!(FakeAgent.kind(), "fake");
    }
}
