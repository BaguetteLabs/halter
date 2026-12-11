# Storage layout and settings schema (story 1.3)

Status: approved by Romain on 2026-12-05. Amended the same day for a project config file and iCloud sync (last section); the amendment (project `halter.json` and iCloud sync) is approved too, on 2026-12-05. Builds on `command-boundary.md` and `adapter-event-model.md`.

## Rules

- Halter stores its own state and nothing the agents own. Conversations belong to the CLI (its session files); Halter stores session ids, not messages. It reads an optional `halter.json` from a project and writes into a project folder only when Romain asks (see the amendment).
- One writer: the core. The UI never touches these files. `settings.json` is also meant to be edited by hand.
- Writes are atomic (write a temp file, then rename). Unknown keys in `settings.json` and `projects.json` are kept when Halter writes, so hand-added keys survive.
- Every file has `schema_version`. On load the core migrates and keeps a `.bak-v<n>` copy.
- `HALTER_HOME` overrides the root, for tests and development.

## Locations

| Path | Holds |
|---|---|
| `~/Library/Application Support/Halter/settings.json` | user settings (hand-editable) |
| `~/Library/Application Support/Halter/projects.json` | projects and their entries |
| `~/Library/Application Support/Halter/state.json` | window and sidebar state, first-run flags |
| `~/Library/Application Support/Halter/drafts/<entry_id>.json` | unsent text and attachments per entry |
| `~/Library/Application Support/Halter/run/pids.json` | process ids, for cleanup after a crash |
| `~/Library/Caches/Halter/terminal/<entry_id>.log` | terminal session history, deleted when the session ends; stale files removed at launch |
| `~/Library/Logs/Halter/halter.log` | app log, rotated; no prompts or replies; agent debug lines are off by default |

## `settings.json`

```json
{
  "schema_version": 1,
  "theme": "auto",
  "density": "compact",
  "chat_width": "full",
  "subagent_panes": "click",
  "thinking": "timer",
  "send_key": "return",
  "default_agent": "claude",
  "agents": { "claude": { "path": null, "extra_args": [] } },
  "terminal": { "live_lines": 50000 },
  "viewer": { "chunked_above_mb": 10 },
  "privacy": { "usage_stats": "unset" },
  "debug": { "agent_log": false }
}
```

- `theme`: `auto` (Halter Dark or Light by macOS appearance) or a theme id.
- `density`: `compact` or `comfortable`. `chat_width`: `full` or `column`. `subagent_panes`: `hidden`, `click` or `auto`. `thinking`: `hidden`, `timer` or `expanded`. `send_key`: `return` or `cmd_return`.
- `agents.<kind>.path`: overrides where to find the agent's binary; `null` means search the path. `extra_args` are added to the start command.
- `privacy.usage_stats`: `unset` (ask at first run), `on` or `off`.
- Timestamps are always visible and have no setting (PRD FR-4).
- An invalid file keeps the last good settings, shows a notice, and is not overwritten.

## `projects.json`

```json
{
  "schema_version": 1,
  "projects": [{
    "id": "uuid",
    "path": "/abs/path",
    "name": "acme-web",
    "color": "#2ec4b6", "color_source": "auto",
    "logo": { "source": "auto", "path": null },
    "collapsed": false,
    "entries": [{
      "id": "uuid", "kind": "agent", "agent_kind": "claude", "title": "Agent",
      "session_id": "…", "previous_session_ids": [], "created_at": "…"
    }]
  }]
}
```

- Entry kinds: `agent`, `terminal`, `files`. Only agent entries have `agent_kind` and session ids. `previous_session_ids` feeds the "recent sessions" list after `/clear`.
- Entry order is the array order. Entry ids never change, since the environment contract (`HALTER_ENTRY_ID`) and the Vigie URL use them.
- A missing project folder keeps its record and shows "Folder not found".

## `state.json`

Window frame, sidebar width, subagent pane width, selected project and entry, and `first_run_done`. Losing it only resets the layout.

## `drafts/<entry_id>.json`

`{ "text": "…", "attachments": [paths] }`. Deleted when the entry is closed or the draft is empty.

## Not stored

Prompts and replies (the CLI owns them), the list of telemetry events sent (kept in memory for the Privacy page), and any secret. The telemetry key lives in the binary, not in these files.

## Decisions to approve (my proposals)

1. The root folder is `Halter`, not the bundle id, so the settings file is easy to find.
2. Drafts are per entry, not per project, because a project can hold several agents.
3. Terminal history sits in the Caches folder and is deleted when the session ends.
4. Defaults: compact density, full chat width, subagent panes on click, thinking as a timer, `Return` sends. These match the mockup's defaults. The chat width default is mine.
5. Halter never writes into a project folder.
6. Debug logging of raw agent lines is off by default, because those lines can hold your prompts.

## Amendment (2026-12-05): project config file and iCloud sync

Requested by Romain. Settings now come in four layers. A later layer overrides an earlier one.

1. **Defaults** built into the app.
2. **`settings.json`**: the user's settings. It is the file that syncs through iCloud (below).
3. **`local.json`** (always in `~/Library/Application Support/Halter/`, never synced): machine-specific values and per-Mac overrides of any synced key. It holds `agents.<kind>.path` and `extra_args` (binary paths differ per Mac), `privacy.*` (consent is given per Mac), `debug.*`, `sync.*`, and anything Romain overrides on one Mac only.
4. **`halter.json` in a project folder** (optional): settings for that project, shared through the repository. It overrides layers 1 to 3 for that project only.

`projects.json`, `state.json`, drafts and the terminal cache are machine-specific and never sync (paths and layout differ per Mac).

### Project file `halter.json`

```json
{
  "schema_version": 1,
  "name": "acme-web",
  "color": "#2ec4b6",
  "logo": "assets/icon.png",
  "theme": "auto", "density": "compact", "chat_width": "column",
  "subagent_panes": "click", "thinking": "timer", "send_key": "return",
  "default_agent": "claude"
}
```

- **Allowed keys only:** `name`, `color`, `logo` (a path inside the project), `theme`, `density`, `chat_width`, `subagent_panes`, `thinking`, `send_key`, `default_agent`. Anything else is ignored and shown as a notice.
- **Never allowed:** paths to programs, arguments, environment variables, permission modes, hooks, privacy and telemetry keys. A project file comes from a repository Romain may not trust, so it must never be able to run code or weaken protections (RULE-13).
- **Identity precedence:** an automatic logo and color, then `halter.json`, then a manual choice made in Halter on this Mac (stored in `projects.json`). The manual choice wins.
- Halter watches the file and applies changes live. An invalid file is ignored with a notice and never overwritten.
- Halter does not create or change `halter.json` on its own. A menu action "Create halter.json" writes one from the current project's settings, only when Romain chooses it.

### iCloud sync of `settings.json`

- A toggle in Settings, off by default. When on, `settings.json` lives at `~/Library/Mobile Documents/com~apple~CloudDocs/Halter/settings.json` (iCloud Drive). The app reads and writes that file as a normal file; this needs no iCloud entitlement for an unsandboxed app, as Vigie's sync does.
- Turning it on moves the file there. If a `settings.json` already exists there from another Mac, that one is used and the local one is kept as `settings.local-backup.json`; Halter asks first. Turning it off copies the file back to Application Support.
- Dev builds sync under `Halter Dev`, so they never mix with release builds.
- If the file is an iCloud placeholder that has not downloaded, Halter keeps its last values, asks the system to download it, and applies it when it arrives.
- If iCloud creates a conflict copy, the newest file wins, the other is kept as a backup, and Halter shows a notice.
- If iCloud Drive is off in System Settings, the toggle shows "Unavailable: iCloud Drive is off" and Halter keeps using the local file.
- Not synced, on purpose: projects, state, drafts, local overrides, any secret.

### Decisions to approve (my proposals)

1. Four layers, with the project file overriding everything for that project, except that the manual identity choice wins locally.
2. The project file may set only the ten keys above. This protects against hostile repositories.
3. Halter writes `halter.json` only when Romain chooses "Create halter.json".
4. Sync uses iCloud Drive files (as Vigie does), not the iCloud key-value store.
5. `privacy.*` stays local, so the usage-stats choice is made on each Mac.
