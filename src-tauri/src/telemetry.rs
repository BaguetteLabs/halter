//! The usage events Halter may send, defined once (story 9.1). Each event has a name, fixed
//! properties and a purpose. `TELEMETRY.md` and the Privacy page are generated from `ALL`, and a
//! test fails if an event has no description. Nothing is ever sent from this module: sending
//! comes with epic 9 and only after the user's consent (FR-28).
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
