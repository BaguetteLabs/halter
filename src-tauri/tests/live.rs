//! Runs the real adapter against the installed `claude`. Costs a few tokens, so it is ignored
//! by default: `cargo test --test live -- --ignored`.

use halter_lib::agent::{AgentAdapter, AgentEvent, ReportKind, StartOptions, claude::ClaudeAdapter};
use std::time::Duration;
use tokio::sync::mpsc;

#[tokio::test]
#[ignore]
async fn streams_one_reply_from_the_installed_claude() {
    let (tx, mut rx) = mpsc::unbounded_channel();
    let dir = std::env::temp_dir();
    let session = ClaudeAdapter
        .start(StartOptions { cwd: dir, binary: None }, tx)
        .await
        .expect("claude should start");
    session.send("Say hello in one short sentence.").await.unwrap();

    let (mut deltas, mut text, mut done) = (0, String::new(), false);
    let deadline = tokio::time::timeout(Duration::from_secs(90), async {
        while let Some(ev) = rx.recv().await {
            match ev {
                AgentEvent::TextDelta { .. } => deltas += 1,
                AgentEvent::AssistantText { text: t, .. } => text = t,
                AgentEvent::TurnResult { is_error, .. } => { assert!(!is_error); done = true; break; }
                _ => {}
            }
        }
    });
    deadline.await.expect("reply within 90 s");
    assert!(done && deltas > 0 && !text.is_empty(), "deltas={deltas} text={text:?}");
}

#[tokio::test]
#[ignore]
async fn usage_and_context_reports_arrive_as_typed_events() {
    let (tx, mut rx) = mpsc::unbounded_channel();
    let session = ClaudeAdapter
        .start(StartOptions { cwd: std::env::temp_dir(), binary: None }, tx)
        .await
        .expect("claude should start");
    session.request(ReportKind::Usage).await.unwrap();
    session.request(ReportKind::Context).await.unwrap();
    let (mut usage, mut context) = (false, false);
    tokio::time::timeout(Duration::from_secs(60), async {
        while let Some(ev) = rx.recv().await {
            match ev {
                AgentEvent::UsageReport { windows } => usage = !windows.is_empty(),
                AgentEvent::ContextReport { max_tokens, .. } => context = max_tokens > 0,
                _ => {}
            }
            if usage && context { break; }
        }
    })
    .await
    .expect("reports within 60 s");
    assert!(usage && context);
}
