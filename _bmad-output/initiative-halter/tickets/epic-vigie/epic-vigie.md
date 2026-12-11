---
id: 11
type: epic
title: "Vigie can focus the right conversation"
parent: initiative-halter
covers: [R14, R15]
sources: []
companions:
  - _bmad-output/initiative-halter/vigie-integration.md
after: []
refined: true
risk: medium
---

# Vigie can focus the right conversation

## Description

Vigie, Romain's notch monitor for agents, learns about sessions through Claude Code hooks and later focuses the app that hosts them. This epic makes Halter a host Vigie can find and focus: every session carries Halter's identity in its environment, a `halter://focus` URL brings the right conversation to the front, and Halter makes a waiting permission request visible to Vigie and to any other hook-based monitor by replaying the user's `Notification` hooks. The adapter inside Vigie is built in the Vigie repository, not here.

## Outcome

Romain clicks an agent in Vigie and lands on that exact conversation in Halter, even with several agents running.

## Requirements

- **R1** (parent R14): Vigie, Romain's notch monitor, can focus Halter on the exact conversation, also when several agents run: Halter registers the `halter://` scheme, `halter://focus?entry=..&session=..&cwd=..` shows that entry (entry, then session, then project folder, then just the app), and every `claude` and terminal shell Halter starts carries `TERM_PROGRAM=Halter` and `HALTER_ENTRY_ID`.
- **R2** (parent R15): When a permission request reaches Halter's screen, When a permission request reaches Halter's screen, every hook-based monitor (Vigie, Notchi, Vibe Island and others) shows the agent as blocked: because the CLI's own notification hook does not fire on that path, Halter runs the user's configured `Notification` hooks itself with a `permission_prompt` payload, and does nothing if there are none.

## Constraints

- Halter never disables the user's Claude hooks, so hook-based monitors such as Vigie keep working (RULE-11).
- The Rust core owns every process; the UI only renders (RULE-2).
- Every session's identity comes from the environment and the focus URL only; Halter does not depend on a TTY, which Halter-run sessions do not have.

## Done when

- With two agents running in two projects and a second agent in one of them, a focus request for each shows the right conversation (FR-29).
- A hook script run by an agent inside Halter, and a command run in a Halter terminal, both see `TERM_PROGRAM=Halter` and the entry id.
- A permission request in Halter runs the user's `Notification` hooks with a `permission_prompt` payload, Vigie shows the agent as blocked, and nothing breaks when no hook exists (FR-30).
- A public integration guide is in the Halter repository, and Romain has built the Vigie-side adapter against it.

## Boundaries

The Vigie-side adapter (`HalterAdapter`) belongs to the Vigie repository. Several Halter windows are out of scope (v0 has one).

- Touch point: the hook commands in the user's Claude settings (Vigie's `vigie hook claude`, Notchi's and Vibe Island's hooks), run by Halter for the blocked signal; owner: epic-vigie
- Touch point: terminal entries from epic-terminals, whose shells get the identity environment; owner: epic-terminals

## References

- parent — _bmad-output/initiative-halter/initiative-halter.md, Requirements R14, R15
- contract — _bmad-output/initiative-halter/vigie-integration.md
- vigie — /Users/3rgo/www/vigie/docs/decisions/spike-hook-path.md

## Notes

- Decision (2026-12-05): tested on claude 2.1.335: hooks fire for Halter-run stream-json sessions and receive Halter's environment, with no TTY; the Notification hook does not fire when the stdio permission tool answers.
- Open question (OQ-9): does `session_id` change on `/clear`, resume or compaction? Story 2 follows it.
- Assumption: the environment names are `TERM_PROGRAM=Halter`, `TERM_PROGRAM_VERSION` and `HALTER_ENTRY_ID`; Romain can rename them when building the Vigie side.
- Decision (2026-12-05): Romain asked for the blocked signal to be generic. Halter replays the `Notification` hooks from the user's Claude settings, so no per-app code is needed.
- Assumption: the replayed payload has the fields the CLI sends for a permission prompt (`session_id`, `cwd`, `hook_event_name`, `notification_type`, `message`); Romain checks that Vigie accepts it (story 6).
- Assumption: Halter honors each hook's matcher and timeout, runs only `Notification` hooks, skips them when settings disable hooks, and never lets a failing hook affect the approval flow.
- Assumption: the URL scheme works in the bundled app, not in dev builds.
- Decision (2026-12-05): the tracer bullet is 11.1; the sweep is last.
- Decision (2026-12-05): agent-neutral per RULE-12: the environment adds `HALTER_AGENT`, and replaying `Notification` hooks is a capability (`hooks_replay`) that other agents may not have.
