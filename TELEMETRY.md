# Telemetry

Generated from `src-tauri/src/telemetry.rs`. Do not edit by hand: run `UPDATE_TELEMETRY=1 cargo test telemetry` from `src-tauri`.

Halter sends nothing until you say yes on the first-run screen, and a build without the release key sends nothing at all. The Privacy page in the app lists these same events and what was sent recently.

**Never sent:** prompts, replies, file names or paths, project names, command text, anything you type. Properties come only from the fixed lists below.

## `app_launched`

Counts launches and shows which Halter and macOS versions are in use, so support can be dropped for old ones.

| Property | Values |
|---|---|
| `app_version` | Halter version, for example 0.1.0 |
| `os_version` | macOS version, for example 26.1 |

## `entry_opened`

Shows which kinds of entry people use, to decide what to improve first.

| Property | Values |
|---|---|
| `kind` | agent, terminal or files |

## `settings_changed`

Shows which settings people change, to find defaults that are wrong.

| Property | Values |
|---|---|
| `name` | a setting name from the settings list, never its value |

## `theme_selected`

Shows which of the built-in themes are used.

| Property | Values |
|---|---|
| `theme` | one of the built-in theme names |

## `feature_used`

Shows whether a feature is used at all, to decide what to keep.

| Property | Values |
|---|---|
| `feature` | slash_command, file_mention, attachment, subagent_pane or approval |

## `error_occurred`

Counts failures by category so the common ones get fixed. No message text is sent.

| Property | Values |
|---|---|
| `category` | agent_missing, agent_failed, storage or other |

