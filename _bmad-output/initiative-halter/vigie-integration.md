# Vigie integration (companion)

Vigie is Romain's notch app that watches agents (`/Users/3rgo/www/vigie`, GPLv3, Swift). It must be able to focus Halter on the exact conversation, also when several agents run. Source: Romain, 2026-12-05. Vigie's own docs read: `docs/decisions/spike-hook-path.md`, `spike-ghostty-focus.md`, the architecture spine (AD-13, TerminalAdapter).

## How Vigie works today

- It learns about agents from Claude Code **hooks**: `vigie hook claude` is registered in the user's Claude settings and sends each event (`SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `Notification`, `Stop`, `SubagentStop`, `SessionEnd`) to the app over a socket. Every payload has `session_id`, `cwd` and `transcript_path`.
- At `SessionStart` it captures the session's environment, picks the **terminal adapter** whose `matches(env:)` fits (Warp, Ghostty...), and later calls `focus(locator)`. Ghostty is found by working directory, then focused through AppleScript.
- It marks an agent `blocked` from the `Notification` hook with `notification_type == "permission_prompt"`.

## Tested on 2026-12-05 (claude 2.1.335, stream-json, permission prompts on stdio)

- Hooks from the user's and the project's settings **do fire** for a session Halter starts: `SessionStart`, `UserPromptSubmit` and `Stop` were captured, with `session_id` and `cwd`.
- The hook process **inherits the environment** Halter gives to `claude` (a test variable arrived intact). It has **no TTY** (`not a tty`), so Vigie's tty-based capture finds nothing and its adapter must work from the environment and the session id.
- The `Notification` hook did **not** fire when Halter handled a permission request through the stdio permission tool. Vigie would never see the agent as blocked unless Halter tells it.
- Not tested: `PreToolUse` and `PostToolUse` in this mode, and whether `session_id` changes after `/clear`, resume or compaction.

## Contract (proposed)

**1. Identity in the environment.** Halter starts every `claude` it runs, and every shell in a Halter terminal, with:
- `TERM_PROGRAM=Halter` and `TERM_PROGRAM_VERSION=<app version>` (Vigie's adapters match on `TERM_PROGRAM`);
- `HALTER_ENTRY_ID=<entry id>` (stable across restarts, unique per entry);
- `HALTER_AGENT=<agent kind>` (`claude` in v0; other agents later);
- `HALTER_FOCUS_URL=halter://focus` (the scheme to call).

**2. A focus URL.** `open "halter://focus?entry=<entry id>&session=<claude session id>&cwd=<path>"` brings Halter to the front and shows that conversation. Resolution order: `entry`, then `session`, then `cwd` (opens that project without choosing an entry), then just the app. It never starts, stops or changes an agent. A target that no longer exists only activates the app.

**3. A blocked signal, for every monitor.** When a permission request reaches Halter's UI, Halter reads the `Notification` hooks from the user's Claude settings and runs each matching command itself, with a `permission_prompt` payload on stdin (`session_id`, `cwd`, `hook_event_name`, `notification_type`, `message`) and Halter's environment. Vigie, Notchi, Vibe Island and any other hook-based monitor already registered such a hook, so none needs Halter-specific code for this. With no hooks, nothing happens. Matcher and timeout are honored, only `Notification` hooks run, and a failing hook never affects the approval flow.

**4. Halter never disables the user's hooks.** It does not pass `--setting-sources` that drops user settings, and does not use `--bare`.

## Other notch apps

The environment, the URL and the replayed hooks are app-neutral. Hook-based monitors (Vigie, Notchi, Vibe Island and similar) see Halter sessions through their existing hooks. Only the focus action needs a small adapter per app. Story 11.5 publishes the contract as a public integration guide for their authors. Details of those apps were taken from third-party descriptions, not from their code.

## Work on the Vigie side (not part of this initiative)

A `HalterAdapter` in Vigie's terminal-adapter family: `matches(env:)` on `TERM_PROGRAM == Halter`; `capture` reads `HALTER_ENTRY_ID` (no tty); `focus` opens the URL above with entry, session and cwd. Romain builds this in the Vigie repository.

## Open points

- Does `session_id` change on `/clear`, resume or compaction? Halter's session map (story 11.2) must follow it. Test while building 11.2.
- With several Halter windows, which one gets the URL? v0 has one window.
