//! The usage events Halter may send, defined once (story 9.1). Each event has a name, fixed
//! properties and a purpose. `TELEMETRY.md` and the Privacy page are generated from `ALL`, and a
//! test fails if an event has no description. Events leave the machine only from `Telemetry::track`,
//! and only with the user's consent (`privacy.usage_stats = "on"`, FR-28) and a build that carries an
//! Aptabase key and URL (story 9.2).
//!
//! Never sent: prompts, replies, file names or paths, project names, command text, anything typed.
//! Properties come only from the fixed lists below.

/// A property: its name and what values it can take.
pub struct Prop { pub name: &'static str, pub values: &'static str }

pub struct EventSpec {
    pub name: &'static str,
    pub purpose: &'static str,
    pub props: &'static [Prop],
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum EntryKind { Agent, Terminal, Files }
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Feature { SlashCommand, FileMention, Attachment, SubagentPane, Approval }
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum ErrorCategory { AgentMissing, AgentFailed, Storage, Other }

/// An event with its properties. A property that is not a fixed list is a bug in review.
#[derive(Debug, Clone, PartialEq)]
pub enum Event {
    AppLaunched { app_version: String, os_version: String },
    EntryOpened { kind: EntryKind },
    SettingsChanged { name: &'static str },
    ThemeSelected { theme: &'static str },
    FeatureUsed { feature: Feature },
    ErrorOccurred { category: ErrorCategory },
}

const APP_LAUNCHED: EventSpec = EventSpec {
    name: "app_launched",
    purpose: "Counts launches and shows which Halter and macOS versions are in use, so support can be dropped for old ones.",
    props: &[
        Prop { name: "app_version", values: "Halter version, for example 0.1.0" },
        Prop { name: "os_version", values: "macOS version, for example 26.1" },
    ],
};
const ENTRY_OPENED: EventSpec = EventSpec {
    name: "entry_opened",
    purpose: "Shows which kinds of entry people use, to decide what to improve first.",
    props: &[Prop { name: "kind", values: "agent, terminal or files" }],
};
const SETTINGS_CHANGED: EventSpec = EventSpec {
    name: "settings_changed",
    purpose: "Shows which settings people change, to find defaults that are wrong.",
    props: &[Prop { name: "name", values: "a setting name from the settings list, never its value" }],
};
const THEME_SELECTED: EventSpec = EventSpec {
    name: "theme_selected",
    purpose: "Shows which of the built-in themes are used.",
    props: &[Prop { name: "theme", values: "one of the built-in theme names" }],
};
const FEATURE_USED: EventSpec = EventSpec {
    name: "feature_used",
    purpose: "Shows whether a feature is used at all, to decide what to keep.",
    props: &[Prop { name: "feature", values: "slash_command, file_mention, attachment, subagent_pane or approval" }],
};
const ERROR_OCCURRED: EventSpec = EventSpec {
    name: "error_occurred",
    purpose: "Counts failures by category so the common ones get fixed. No message text is sent.",
    props: &[Prop { name: "category", values: "agent_missing, agent_failed, storage or other" }],
};

/// Every event, in the order they appear in `TELEMETRY.md` and on the Privacy page.
pub const ALL: &[&EventSpec] = &[&APP_LAUNCHED, &ENTRY_OPENED, &SETTINGS_CHANGED, &THEME_SELECTED, &FEATURE_USED, &ERROR_OCCURRED];

impl Event {
    /// The match has no wildcard: adding a variant without a spec does not compile.
    pub fn spec(&self) -> &'static EventSpec {
        match self {
            Event::AppLaunched { .. } => &APP_LAUNCHED,
            Event::EntryOpened { .. } => &ENTRY_OPENED,
            Event::SettingsChanged { .. } => &SETTINGS_CHANGED,
            Event::ThemeSelected { .. } => &THEME_SELECTED,
            Event::FeatureUsed { .. } => &FEATURE_USED,
            Event::ErrorOccurred { .. } => &ERROR_OCCURRED,
        }
    }
}

impl Event {
    /// The properties sent with the event: only values from the fixed lists.
    pub fn props(&self) -> serde_json::Value {
        use serde_json::json;
        match self {
            Event::AppLaunched { app_version, os_version } => json!({ "app_version": app_version, "os_version": os_version }),
            Event::EntryOpened { kind } => json!({ "kind": match kind { EntryKind::Agent => "agent", EntryKind::Terminal => "terminal", EntryKind::Files => "files" } }),
            Event::SettingsChanged { name } => json!({ "name": name }),
            Event::ThemeSelected { theme } => json!({ "theme": theme }),
            Event::FeatureUsed { feature } => json!({ "feature": match feature {
                Feature::SlashCommand => "slash_command", Feature::FileMention => "file_mention", Feature::Attachment => "attachment",
                Feature::SubagentPane => "subagent_pane", Feature::Approval => "approval" } }),
            Event::ErrorOccurred { category } => json!({ "category": match category {
                ErrorCategory::AgentMissing => "agent_missing", ErrorCategory::AgentFailed => "agent_failed",
                ErrorCategory::Storage => "storage", ErrorCategory::Other => "other" } }),
        }
    }
}

/// Where events go. Both values come from the build (`option_env!`); a build without them sends nothing.
#[derive(Debug, Clone, PartialEq)]
pub struct Config {
    pub url: String,
    pub key: String,
    /// Events are marked as debug data on the server until a release build sets `HALTER_APTABASE_RELEASE`.
    pub debug: bool,
}

pub fn build_config() -> Option<Config> {
    config_from(option_env!("HALTER_APTABASE_URL"), option_env!("HALTER_APTABASE_KEY"), option_env!("HALTER_APTABASE_RELEASE").is_some())
}

pub fn config_from(url: Option<&str>, key: Option<&str>, release: bool) -> Option<Config> {
    let (url, key) = (url?.trim(), key?.trim());
    if url.is_empty() || key.is_empty() { return None; }
    Some(Config { url: url.trim_end_matches('/').to_string(), key: key.to_string(), debug: !release })
}

/// `2026-12-20T10:15:30.000Z` for a Unix time in seconds.
pub fn iso_utc(secs: u64) -> String {
    let (days, rem) = ((secs / 86_400) as i64, secs % 86_400);
    // Civil date from days since 1970-01-01 (Howard Hinnant's algorithm).
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}.000Z", rem / 3600, rem % 3600 / 60, rem % 60)
}

/// The JSON body Aptabase's `/api/v0/event` expects. No locale, engine or device data is sent.
pub fn payload(cfg: &Config, session: &str, timestamp: &str, os_version: &str, event: &Event) -> serde_json::Value {
    serde_json::json!({
        "timestamp": timestamp,
        "sessionId": session,
        "eventName": event.spec().name,
        "systemProps": {
            "isDebug": cfg.debug, "locale": "", "osName": "macOS", "osVersion": os_version,
            "engineName": "", "engineVersion": "", "appVersion": env!("CARGO_PKG_VERSION"), "sdkVersion": "halter-telemetry@1",
        },
        "props": event.props(),
    })
}

/// What `track` did, for the tests and the Privacy page.
#[derive(Debug, Clone, PartialEq)]
pub enum Outcome { NoConsent, NoKey, Sent, Failed(String) }

/// One event that left the machine, kept in memory for the Privacy page's recently-sent log.
#[derive(Debug, Clone, PartialEq)]
pub struct Sent { pub at: String, pub name: &'static str, pub props: serde_json::Value }

pub struct Telemetry {
    cfg: Option<Config>,
    session: String,
    os_version: String,
    recent: std::sync::Mutex<std::collections::VecDeque<Sent>>,
}

impl Telemetry {
    pub fn new(cfg: Option<Config>) -> Self {
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
        let random = uuid::Uuid::new_v4().as_u128() % 100_000_000;
        let os_version = std::process::Command::new("sw_vers").arg("-productVersion").output().ok()
            .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string()).unwrap_or_default();
        Telemetry { cfg, session: format!("{}", now * 100_000_000 + random as u64), os_version, recent: Default::default() }
    }

    /// Sends one event, waiting for the answer. Nothing leaves the machine without consent and a key.
    pub fn track(&self, consent: &str, event: &Event) -> Outcome {
        if consent != "on" { return Outcome::NoConsent; }
        let Some(cfg) = &self.cfg else { return Outcome::NoKey };
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
        let at = iso_utc(now);
        let body = payload(cfg, &self.session, &at, &self.os_version, event).to_string();
        match post_json(&format!("{}/api/v0/event", cfg.url), &cfg.key, &body) {
            Ok(()) => {
                let mut r = self.recent.lock().unwrap();
                r.push_back(Sent { at, name: event.spec().name, props: event.props() });
                while r.len() > 50 { r.pop_front(); }
                Outcome::Sent
            }
            Err(e) => Outcome::Failed(e),
        }
    }

    pub fn recent(&self) -> Vec<Sent> { self.recent.lock().unwrap().iter().cloned().collect() }
}

/// POSTs JSON with the macOS `curl`: no HTTP stack in the binary. The body goes through stdin, so it
/// never shows in the process list.
fn post_json(url: &str, key: &str, body: &str) -> Result<(), String> {
    use std::io::Write;
    let mut child = std::process::Command::new("curl")
        .args(["-sS", "--max-time", "10", "-o", "/dev/null", "-w", "%{http_code}", "-X", "POST", "-H", "Content-Type: application/json", "-H"])
        .arg(format!("App-Key: {key}"))
        .args(["--data-binary", "@-"]).arg(url)
        .stdin(std::process::Stdio::piped()).stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::piped())
        .spawn().map_err(|e| e.to_string())?;
    child.stdin.take().ok_or("no stdin")?.write_all(body.as_bytes()).map_err(|e| e.to_string())?;
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    let code = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if out.status.success() && code.starts_with('2') { Ok(()) } else { Err(format!("HTTP {code} {}", String::from_utf8_lossy(&out.stderr).trim())) }
}

/// The text of `TELEMETRY.md`.
pub fn render_markdown() -> String {
    let mut out = String::from(
        "# Telemetry\n\nGenerated from `src-tauri/src/telemetry.rs`. Do not edit by hand: run `UPDATE_TELEMETRY=1 cargo test telemetry` from `src-tauri`.\n\n\
Halter sends nothing until you say yes on the first-run screen, and a build without the release key sends nothing at all. \
The Privacy page in the app lists these same events and what was sent recently.\n\n\
**Never sent:** prompts, replies, file names or paths, project names, command text, anything you type. Properties come only from the fixed lists below.\n\n",
    );
    for e in ALL {
        out.push_str(&format!("## `{}`\n\n{}\n\n", e.name, e.purpose));
        if e.props.is_empty() {
            out.push_str("No properties.\n\n");
        } else {
            out.push_str("| Property | Values |\n|---|---|\n");
            for p in e.props { out.push_str(&format!("| `{}` | {} |\n", p.name, p.values)); }
            out.push('\n');
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn samples() -> Vec<Event> {
        vec![
            Event::AppLaunched { app_version: "0.1.0".into(), os_version: "26.0".into() },
            Event::EntryOpened { kind: EntryKind::Agent },
            Event::SettingsChanged { name: "thinking" },
            Event::ThemeSelected { theme: "halter-dark" },
            Event::FeatureUsed { feature: Feature::Approval },
            Event::ErrorOccurred { category: ErrorCategory::Other },
        ]
    }

    #[test]
    fn every_event_has_a_description_and_documented_properties() {
        for e in ALL {
            assert!(e.purpose.trim().len() > 20, "{} needs a purpose", e.name);
            assert!(e.props.iter().all(|p| !p.values.trim().is_empty()), "{} has a property with no allowed values", e.name);
        }
    }

    #[test]
    fn nothing_is_sent_without_consent_or_a_key() {
        let ev = Event::EntryOpened { kind: EntryKind::Agent };
        let with_key = Telemetry::new(Some(Config { url: "http://127.0.0.1:9".into(), key: "A-TEST".into(), debug: true }));
        for consent in ["unset", "off", "", "yes"] { assert_eq!(with_key.track(consent, &ev), Outcome::NoConsent, "{consent}"); }
        assert_eq!(Telemetry::new(None).track("on", &ev), Outcome::NoKey);
        assert!(with_key.recent().is_empty());
    }

    #[test]
    fn a_failed_send_is_reported_and_not_logged_as_sent() {
        let t = Telemetry::new(Some(Config { url: "http://127.0.0.1:9".into(), key: "A-TEST".into(), debug: true }));
        assert!(matches!(t.track("on", &Event::ThemeSelected { theme: "nord" }), Outcome::Failed(_)));
        assert!(t.recent().is_empty());
    }

    #[test]
    fn the_build_config_needs_both_values_and_marks_debug_until_release() {
        assert_eq!(config_from(None, Some("k"), false), None);
        assert_eq!(config_from(Some("https://x.example/"), Some(" "), false), None);
        let c = config_from(Some("https://x.example/"), Some("A-SH-1"), false).unwrap();
        assert_eq!((c.url.as_str(), c.debug), ("https://x.example", true));
        assert!(!config_from(Some("https://x.example"), Some("A-SH-1"), true).unwrap().debug);
    }

    #[test]
    fn the_payload_matches_the_server_format_and_carries_only_listed_properties() {
        let cfg = Config { url: "https://x.example".into(), key: "A-SH-1".into(), debug: true };
        let p = payload(&cfg, "17000000000000001", "2026-12-20T10:00:00.000Z", "26.1", &Event::FeatureUsed { feature: Feature::FileMention });
        assert_eq!(p["eventName"], "feature_used");
        assert_eq!(p["props"], serde_json::json!({ "feature": "file_mention" }));
        assert_eq!(p["systemProps"]["isDebug"], true);
        assert_eq!(p["systemProps"]["locale"], "");
        assert_eq!(p["sessionId"], "17000000000000001");
        // Every property name an event sends is one its spec documents.
        for e in samples() {
            let names: Vec<_> = e.props().as_object().unwrap().keys().cloned().collect();
            for n in names { assert!(e.spec().props.iter().any(|p| p.name == n), "{} sends undocumented property {n}", e.spec().name); }
        }
    }

    #[test]
    fn iso_time_is_formatted_in_utc() {
        assert_eq!(iso_utc(0), "1970-01-01T00:00:00.000Z");
        assert_eq!(iso_utc(1_766_225_730), "2025-12-20T10:15:30.000Z");
        assert_eq!(iso_utc(1_709_164_800), "2024-02-29T00:00:00.000Z");
    }

    #[test]
    fn the_list_is_complete_and_names_are_unique() {
        for e in samples() {
            assert!(ALL.iter().any(|s| s.name == e.spec().name), "{} is missing from ALL", e.spec().name);
        }
        assert_eq!(ALL.len(), samples().len());
        let mut names: Vec<_> = ALL.iter().map(|e| e.name).collect();
        names.sort();
        names.dedup();
        assert_eq!(names.len(), ALL.len());
    }

    #[test]
    fn telemetry_md_lists_every_event_and_is_current() {
        let text = render_markdown();
        for e in ALL { assert!(text.contains(&format!("## `{}`", e.name))); }
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../TELEMETRY.md");
        if std::env::var_os("UPDATE_TELEMETRY").is_some() {
            std::fs::write(&path, &text).unwrap();
        }
        assert_eq!(std::fs::read_to_string(&path).unwrap_or_default(), text, "TELEMETRY.md is stale: run UPDATE_TELEMETRY=1 cargo test telemetry");
    }
}
