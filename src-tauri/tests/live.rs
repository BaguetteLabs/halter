//! Runs the real adapter against the installed `claude`. Costs a few tokens, so it is ignored
//! by default: `cargo test --test live -- --ignored`.

use halter_lib::agent::{AgentAdapter, AgentEvent, PermissionDecision, ReportKind, SessionOption, StartOptions, claude::ClaudeAdapter};
use std::time::Duration;
use tokio::sync::mpsc;

#[tokio::test]
#[ignore]
async fn streams_one_reply_from_the_installed_claude() {
    let (tx, mut rx) = mpsc::unbounded_channel();
    let dir = std::env::temp_dir();
    let session = ClaudeAdapter
        .start(StartOptions { cwd: dir, binary: None, mode: None, resume: None, env: vec![] }, tx)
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
async fn commands_arrive_before_the_first_message() {
    let (tx, mut rx) = mpsc::unbounded_channel();
    let _session = ClaudeAdapter
        .start(StartOptions { cwd: std::env::temp_dir(), binary: None, mode: None, resume: None, env: vec![] }, tx)
        .await
        .expect("claude should start");
    let commands = tokio::time::timeout(Duration::from_secs(30), async {
        loop {
            if let Some(AgentEvent::CommandsChanged { commands }) = rx.recv().await { break commands; }
        }
    })
    .await
    .expect("commands within 30 s");
    assert!(commands.iter().any(|c| c.name == "context" && !c.terminal_only));
    assert!(commands.iter().any(|c| c.name == "doctor" && c.terminal_only));
}

#[tokio::test]
#[ignore]
async fn usage_and_context_reports_arrive_as_typed_events() {
    let (tx, mut rx) = mpsc::unbounded_channel();
    let session = ClaudeAdapter
        .start(StartOptions { cwd: std::env::temp_dir(), binary: None, mode: None, resume: None, env: vec![] }, tx)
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

/// Asks for a file write in default mode, answers the request, and returns whether the file exists.
async fn write_file_and_answer(allow: bool) -> bool {
    let dir = std::env::temp_dir().join(format!("halter-live-{}-{}", allow, std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let (tx, mut rx) = mpsc::unbounded_channel();
    let session = ClaudeAdapter
        .start(StartOptions { cwd: dir.clone(), binary: None, mode: Some("default".into()), resume: None, env: vec![] }, tx)
        .await
        .expect("claude should start");
    session.send("Create a file named hello.txt containing the word hi. Use the Write tool.").await.unwrap();
    let mut asked = false;
    tokio::time::timeout(Duration::from_secs(120), async {
        while let Some(ev) = rx.recv().await {
            match ev {
                AgentEvent::PermissionRequest { request_id, tool_name, input, .. } => {
                    assert_eq!(tool_name, "Write");
                    asked = true;
                    let d = if allow { PermissionDecision::Allow { input, apply: None } } else { PermissionDecision::Deny { message: None } };
                    session.respond_permission(&request_id, d).await.unwrap();
                }
                AgentEvent::TurnResult { .. } => break,
                other if std::env::var("LIVE_DEBUG").is_ok() => eprintln!("{other:?}"),
                _ => {}
            }
        }
    })
    .await
    .expect("turn within 120 s");
    assert!(asked, "default mode must ask before writing");
    dir.join("hello.txt").exists()
}

#[tokio::test]
#[ignore]
async fn an_allowed_write_happens_and_a_denied_one_does_not() {
    assert!(write_file_and_answer(true).await, "allowed write should create the file");
    assert!(!write_file_and_answer(false).await, "denied write must not create the file");
}

#[tokio::test]
#[ignore]
async fn a_resumed_session_remembers_and_its_history_can_be_read() {
    let dir = std::env::temp_dir().join(format!("halter-resume-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();

    // First run: tell it a word, note the session id, then stop the process.
    let (tx, mut rx) = mpsc::unbounded_channel();
    let first = ClaudeAdapter.start(StartOptions { cwd: dir.clone(), binary: None, mode: None, resume: None, env: vec![] }, tx).await.unwrap();
    first.send("Remember the word kiwi. Reply only: ok.").await.unwrap();
    let mut sid = String::new();
    tokio::time::timeout(Duration::from_secs(90), async {
        while let Some(ev) = rx.recv().await {
            if let AgentEvent::SessionStarted { session_id, .. } = &ev { sid = session_id.clone(); }
            if matches!(ev, AgentEvent::TurnResult { .. }) { break; }
        }
    }).await.expect("first turn");
    drop(first);
    assert!(!sid.is_empty());

    // History comes from the transcript file.
    let history = ClaudeAdapter.history(&dir, &sid);
    assert!(history.iter().any(|h| matches!(&h.event, AgentEvent::UserEcho { text, .. } if text.contains("kiwi"))), "{history:?}");
    assert!(history.iter().all(|h| h.at_ms.is_some()));

    // Second run: resume, and it still knows the word.
    let (tx, mut rx) = mpsc::unbounded_channel();
    let second = ClaudeAdapter.start(StartOptions { cwd: dir, binary: None, mode: None, resume: Some(sid.clone()), env: vec![] }, tx).await.unwrap();
    second.send("What word did I ask you to remember?").await.unwrap();
    let (mut answer, mut sid2) = (String::new(), String::new());
    tokio::time::timeout(Duration::from_secs(90), async {
        while let Some(ev) = rx.recv().await {
            match ev {
                AgentEvent::SessionStarted { session_id, .. } => sid2 = session_id,
                AgentEvent::AssistantText { text, .. } => answer = text,
                AgentEvent::TurnResult { .. } => break,
                _ => {}
            }
        }
    }).await.expect("second turn");
    assert_eq!(sid2, sid, "resume keeps the session id");
    assert!(answer.to_lowercase().contains("kiwi"), "{answer}");
}

#[tokio::test]
#[ignore]
async fn mode_and_model_change_on_a_live_session() {
    let (tx, mut rx) = mpsc::unbounded_channel();
    let s = ClaudeAdapter
        .start(StartOptions { cwd: std::env::temp_dir(), binary: None, mode: None, resume: None, env: vec![] }, tx)
        .await
        .unwrap();
    let mut model = String::new();
    let (mut got_options, mut mode, mut rejected) = (false, String::new(), false);
    let mut sent = false;
    tokio::time::timeout(Duration::from_secs(60), async {
        while let Some(ev) = rx.recv().await {
            match ev {
                AgentEvent::SessionOptions { models, modes, .. } => {
                    assert!(!models.is_empty() && modes.iter().any(|m| m.value == "plan"));
                    got_options = true;
                    if !sent {
                        sent = true;
                        s.set_option(SessionOption::PermissionMode("plan".into())).await.unwrap();
                        s.set_option(SessionOption::PermissionMode("bogus".into())).await.unwrap();
                        s.set_option(SessionOption::Model("haiku".into())).await.unwrap();
                    }
                }
                AgentEvent::ModeChanged { mode: m } => mode = m,
                AgentEvent::ModelChanged { model: m } => model = m,
                AgentEvent::OptionRejected { .. } => rejected = true,
                _ => {}
            }
            if got_options && !mode.is_empty() && !model.is_empty() && rejected { break; }
        }
    })
    .await
    .expect("answers within 60 s");
    assert_eq!(mode, "plan");
    assert!(model.contains("haiku"), "{model}");
}

#[tokio::test]
#[ignore]
async fn an_attached_image_reaches_the_agent() {
    use halter_lib::agent::Attachment;
    let (tx, mut rx) = mpsc::unbounded_channel();
    let session = ClaudeAdapter
        .start(StartOptions { cwd: std::env::temp_dir(), binary: None, mode: None, resume: None, env: vec![] }, tx)
        .await
        .expect("claude should start");
    let img = Attachment { name: "red.png".into(), media_type: Some("image/png".into()), data: Some("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAF0lEQVR4nGP4z8BAEiJN9aiGUQ1DSgMAkPn/Afnh+ngAAAAASUVORK5CYII=".into()), path: None };
    session.send_with("What single color fills this image? Answer with one word.", &[img]).await.unwrap();
    let mut text = String::new();
    tokio::time::timeout(Duration::from_secs(90), async {
        while let Some(ev) = rx.recv().await {
            match ev {
                AgentEvent::AssistantText { text: t, .. } => text = t,
                AgentEvent::TurnResult { .. } => break,
                _ => {}
            }
        }
    }).await.expect("reply within 90 s");
    assert!(text.to_lowercase().contains("red"), "reply: {text:?}");
}

#[tokio::test]
#[ignore]
async fn the_agent_sees_the_halter_variables() {
    let (tx, mut rx) = mpsc::unbounded_channel();
    let session = ClaudeAdapter
        .start(StartOptions { cwd: std::env::temp_dir(), binary: None, mode: Some("bypassPermissions".into()), resume: None, env: halter_lib::agent::host_env("entry-42", "claude") }, tx)
        .await
        .expect("claude should start");
    session.send("Run this exact shell command with the Bash tool and reply with its output only: echo $TERM_PROGRAM/$HALTER_ENTRY_ID/$HALTER_AGENT").await.unwrap();
    let mut seen = String::new();
    tokio::time::timeout(Duration::from_secs(120), async {
        while let Some(ev) = rx.recv().await {
            match ev {
                AgentEvent::ToolResult { content, .. } => seen.push_str(&format!("{content:?}")),
                AgentEvent::TurnResult { .. } => break,
                _ => {}
            }
        }
    }).await.expect("reply within 120 s");
    assert!(seen.contains("Halter/entry-42/claude"), "tool output: {seen}");
}

#[tokio::test]
#[ignore]
async fn an_answer_to_the_question_tool_reaches_the_agent() {
    use halter_lib::agent::PermissionDecision;
    let (tx, mut rx) = mpsc::unbounded_channel();
    let session = ClaudeAdapter
        .start(StartOptions { cwd: std::env::temp_dir(), binary: None, mode: Some("default".into()), resume: None, env: vec![] }, tx)
        .await
        .expect("claude should start");
    session.send("Use the AskUserQuestion tool to ask me whether I prefer red or blue (options Red, Blue). Then tell me my answer in one word.").await.unwrap();
    let mut text = String::new();
    tokio::time::timeout(Duration::from_secs(120), async {
        while let Some(ev) = rx.recv().await {
            match ev {
                AgentEvent::PermissionRequest { request_id, tool_name, input, .. } if tool_name == "AskUserQuestion" => {
                    let q = input["questions"][0]["question"].as_str().unwrap().to_string();
                    let mut answered = input.clone();
                    answered["answers"] = serde_json::json!({ q: "Blue" });
                    session.respond_permission(&request_id, PermissionDecision::Allow { input: answered, apply: None }).await.unwrap();
                }
                AgentEvent::AssistantText { text: t, .. } => text = t,
                AgentEvent::TurnResult { .. } => break,
                _ => {}
            }
        }
    }).await.expect("reply within 120 s");
    assert!(text.to_lowercase().contains("blue"), "reply: {text:?}");
}

#[tokio::test]
#[ignore]
async fn a_reasoning_prompt_produces_thinking_events() {
    let (tx, mut rx) = mpsc::unbounded_channel();
    let session = ClaudeAdapter
        .start(StartOptions { cwd: std::env::temp_dir(), binary: None, mode: Some("default".into()), resume: None, env: vec![] }, tx)
        .await
        .expect("claude should start");
    session.send("Five people (A to E) sit in a row. A is not next to B. C sits somewhere left of D. E is at one of the two ends. B sits exactly two seats from C. How many valid seating orders exist? Enumerate them carefully, then verify the count by a second method.").await.unwrap();
    let (mut thinking, mut progress) = (0, 0);
    tokio::time::timeout(Duration::from_secs(120), async {
        while let Some(ev) = rx.recv().await {
            match ev {
                AgentEvent::AssistantThinking { .. } => thinking += 1,
                AgentEvent::ThinkingProgress { .. } => progress += 1,
                AgentEvent::TurnResult { .. } => break,
                _ => {}
            }
        }
    }).await.expect("reply within 120 s");
    eprintln!("thinking events: {thinking}, progress events: {progress}");
    assert!(thinking + progress > 0, "no thinking event at all");
}

/// Sends one debug event to the Aptabase server named in `src-tauri/.cargo/config.toml` (local, not committed).
#[test]
#[ignore]
fn a_debug_event_reaches_the_aptabase_server() {
    use halter_lib::telemetry::{build_config, Event, Outcome, Telemetry};
    let cfg = build_config().expect("build without HALTER_APTABASE_URL and HALTER_APTABASE_KEY");
    assert!(cfg.debug, "events must be debug data until a release build");
    let t = Telemetry::new(Some(cfg));
    let outcome = t.track("on", &Event::AppLaunched { app_version: env!("CARGO_PKG_VERSION").into(), os_version: "test".into() });
    assert_eq!(outcome, Outcome::Sent);
    assert_eq!(t.recent().len(), 1);
}
