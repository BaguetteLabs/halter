# Spike 2.5: switch permission mode and model mid-session

Date: 2026-12-15. CLI: 2.1.346. Capture: `capture.jsonl` (trimmed: the answers to each change, the start event's model and mode, and the reply's model. The `initialize` response is left out because it holds account details).

## Answer: both change on a live session. No restart, no `--resume`.

Send a `control_request` on stdin, the same way as `get_usage`. The CLI answers with a `control_response` carrying the same `request_id`.

| Change | Request `subtype` | Extra field | Success body | Error |
|---|---|---|---|---|
| Permission mode | `set_permission_mode` | `mode` | `{ "mode": "acceptEdits" }` | `error_code: "invalid_mode"`, message lists the valid modes |
| Model | `set_model` | `model` | `{ "model": "claude-sonnet-5-5" }` | `error_code: "not_found"`, `model` is the one still in use |

- Valid modes (from the error message): `default`, `acceptEdits`, `plan`, `auto`, `bypassPermissions`, `dontAsk`.
- The change applies to the next turn. Checked: after `set_model` to Haiku and `set_permission_mode` to `plan`, the next `init` and every `assistant` message showed `claude-haiku-5-5` and `plan`.
- A mode change also emits a `system/status` line. A model change can emit `system/commands_changed` (the command list depends on the model).
- Invalid values are refused with an error response, and the session keeps its previous value.

## Where the choices come from

The `initialize` control request (already used for the command list) returns:
- `models`: a list of `{ value, resolvedModel, displayName, description, supportsEffort, supportedEffortLevels, supportsAutoMode, supportsFastMode, … }`. `value` is what `set_model` takes (`default`, `opus`, `fable`, …).
- `current_permission_mode`: the mode in force at start.

So Halter needs no hard-coded model list. A model that does not report `supportsAutoMode` should hide the `auto` mode (not tested here).

## Decision for the composer story (proposal)

- Add `SetPermissionMode` and `SetModel` requests to the adapter, gated by the `mode_switch` and `model_switch` capabilities (already true for Claude).
- Show the current mode and model near the composer; offer the lists from `initialize`.
- After a successful change, update the shown value from the response body, not from what was asked.
- The `permission_mode` starting setting (added with story 1.9) stays the value used at launch.
