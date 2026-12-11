---
name: Halter
description: Visual identity for Halter, a native macOS workspace for Claude Code. Calm, dense and quiet; one rope-orange accent; project color is the only other loud thing.
status: final
updated: 2026-11-28
colors:
  # Halter Dark (default dark theme)
  bg: '#16181D'
  sidebar: '#111317'
  panel: '#1D2026'
  fg: '#E7E9EE'
  muted: '#8A92A0'
  line: '#272B33'
  accent: '#FF8A3D'
  accent-foreground: '#1A1006'
  success: '#4CC38A'
  danger: '#F0616D'
  warning: '#F2B33D'
  syntax-keyword: '#FF8A3D'
  syntax-string: '#8FD19E'
  syntax-function: '#7DB4F5'
  syntax-number: '#E9C46A'
  # Halter Light
  bg-light: '#FBFAF8'
  sidebar-light: '#F2F0EC'
  panel-light: '#FFFFFF'
  fg-light: '#1D2026'
  muted-light: '#656C77'
  line-light: '#E2DFD8'
  accent-light: '#B54C13'
  accent-foreground-light: '#FFFFFF'
  success-light: '#1F8F5F'
  danger-light: '#D03A45'
  warning-light: '#B87B0A'
  syntax-keyword-light: '#C4500F'
  syntax-string-light: '#2F7D3B'
  syntax-function-light: '#1F62C4'
  syntax-number-light: '#96640A'
  # Project colors are per project, never theme colors. Examples from the mockup:
  project-example-teal: '#2EC4B6'
  project-example-violet: '#8B7BFF'
typography:
  ui:
    fontFamily: 'SF Pro Text'
    fontSize: 13px
    fontWeight: '400'
    lineHeight: '1.45'
    note: 'System UI font. 14px in comfortable density. Falls back to -apple-system, Inter, system-ui.'
  ui-strong:
    fontFamily: 'SF Pro Text'
    fontSize: 13px
    fontWeight: '600'
    lineHeight: '1.45'
  mono:
    fontFamily: 'SF Mono'
    fontSize: 12.1px
    fontWeight: '400'
    lineHeight: '1.45'
    note: '0.93em of ui size. Falls back to ui-monospace, Menlo.'
  timestamp:
    fontFamily: 'SF Pro Text'
    fontSize: 11px
    fontWeight: '400'
    lineHeight: '1.3'
  wordmark:
    fontFamily: 'Space Grotesk'
    fontSize: 48px
    fontWeight: '600'
    letterSpacing: -0.03em
    note: 'Logo and README only. Never inside the app UI.'
rounded:
  sm: 4px
  md: 6px
  lg: 8px
  xl: 10px
  window: 12px
  full: 9999px
spacing:
  row-compact: 26px
  row-comfortable: 32px
  pad-compact: 14px
  pad-comfortable: 20px
  gap-compact: 10px
  gap-comfortable: 16px
  chat-column: 760px
  sidebar-default: 240px
  subagent-pane-default: 360px
components:
  sidebar-entry:
    height: '{spacing.row-compact}'
    radius: '{rounded.md}'
    foreground: '{colors.fg}'
  project-logo:
    size: 18px
    radius: '{rounded.sm}'
    background: 'project color'
  user-message:
    background: '{colors.panel}'
    border: '{colors.line}'
    radius: '{rounded.xl}'
  tool-row:
    foreground: '{colors.muted}'
    radius: '{rounded.md}'
  subagent-row:
    background: '{colors.panel}'
    border: '{colors.line}'
    radius: '{rounded.lg}'
  composer:
    background: '{colors.panel}'
    border: '{colors.line}'
    radius: '{rounded.xl}'
    focus-ring: 'project color'
  project-bar:
    background: 'project color'
    height: 2px
  status-dot:
    size: 7px
    radius: '{rounded.full}'
  button-primary:
    background: '{colors.accent}'
    foreground: '{colors.accent-foreground}'
    radius: '{rounded.md}'
---

## Brand & Style

Halter is a tool you live in all day, so it stays quiet. The surface is a dense, calm, native-feeling workspace: SF fonts, thin hairlines, small radii, no bubbles and no decoration. The brand is a rope: one warm orange accent (`{colors.accent}`) that appears on the logo, primary actions and selection, and nowhere else.

The second loud thing is the project color. It exists to answer one question: which project am I typing into? It is set per project, not per theme, and it must stay visible in the sidebar, in a bar above the input, in the input's focus ring and in the placeholder text.

Halter inherits macOS conventions (traffic lights, vibrancy on the sidebar, system selection and menu styles). This file specifies only what Halter adds.

## Colors

Two first-party themes ship as the reference: Halter Dark (default for dark appearance) and Halter Light (default for light appearance). Both use the same roles:

- **bg, sidebar, panel:** three flat layers. `bg` is the work area, `sidebar` is slightly deeper, `panel` raises cards, user messages and the composer.
- **fg, muted, line:** body text, secondary text (timestamps, tool rows, placeholders) and hairlines.
- **accent:** `{colors.accent}` dark, `{colors.accent-light}` light. Primary buttons, links, selected state, the logo. Never for status.
- **success, warning, danger:** status only. Running dot, diff added, meter normal = success. Waiting dot, meter warning = warning. Diff removed, errors, meter critical = danger. Meter color comes from the CLI's severity field.
- **syntax-\*:** code coloring in the viewer, diffs and code blocks. Same roles in every theme.
- **Project color:** one hex per project, picked from the logo (or by hand). It is never used for status and never replaces `accent`.

The other nine themes (One Dark, Dracula, Solarized Dark, Solarized Light, Nord, Gruvbox Dark, Tokyo Night, Catppuccin Mocha, GitHub Light) keep the same role names and swap the values. Their values are in `mockups/halter-ui-mockup.html` (`data-skin` rules) and are approximations until replaced with official palettes (PRD OQ-4). Themes are CSS variables on the window.

## Typography

System UI font (`SF Pro Text`) at 13px in compact density and 14px in comfortable. `SF Mono` for code, paths and tool output at 0.93 of the UI size. Timestamps use 11px in `{colors.muted}`, always visible. Sizes follow macOS Dynamic-type-free conventions: one UI size, one strong weight (600), nothing larger inside the app. Space Grotesk is only for the wordmark in the logo and README.

## Layout & Spacing

One window, three columns at most: sidebar (240px default, resizable), main area, optional subagent pane (360px default, resizable). Status bar runs along the bottom.

Density is a setting. Compact: row 26px, padding 14px, gap 10px. Comfortable: row 32px, padding 20px, gap 16px. Chat width is a setting: full, or a centered column of 760px. Rows are the unit; everything snaps to the row height.

## Elevation & Depth

Depth comes from the three flat layers and hairlines, not shadows. The only shadow is the window's own. Popovers (slash commands, `@` picker, menus) use native macOS menu styling, or `{colors.panel}` with a `{colors.line}` border and a soft shadow when custom.

## Shapes

Small, consistent radii. `{rounded.sm}` for logos and code chips, `{rounded.md}` for rows and buttons, `{rounded.lg}` for subagent rows, `{rounded.xl}` for the composer and user messages, `{rounded.window}` for the window. Status dots are circles. The project logo is a rounded square, never a circle, so it cannot be mistaken for a status dot.

## Components

- **Project logo:** 18px rounded square on the project color, with the project's logo or its initial. Shown in the sidebar header row of each project.
- **Sidebar entry:** one row per Agent, Terminal or Files entry, indented under its project. Selected entry uses a tint of `{colors.fg}` at low opacity, not the accent. A status dot sits at the right.
- **Status dot:** 7px. Grey `{colors.muted}` idle, `{colors.success}` running, `{colors.warning}` pulsing when waiting for the user. The pulse stops under Reduce Motion and the dot gains a ring instead.
- **User message:** `{colors.panel}` with a `{colors.line}` border and `{rounded.xl}`. Assistant text has no container. Timestamp sits above each entry in muted text.
- **Tool row:** one muted line with an icon and a short description (read, search). Edits expand to a diff card; Bash shows the command and the output tail in mono.
- **Diff card:** panel background, mono text, added lines tinted `{colors.success}`, removed lines tinted `{colors.danger}` at low opacity. Approve and deny buttons sit under it only when approval is requested.
- **Thinking row:** collapsed muted row with a live timer; expands to muted italic-free text.
- **Subagent row:** bordered panel row with name, status dot and a one-line summary.
- **Composer:** `{colors.panel}`, `{rounded.xl}`, focus ring in the project color. A 2px project bar sits above it with the project name. Attachment chips use `{rounded.sm}`.
- **Meters (status bar):** small label plus a thin bar or percent; color follows severity. Context ring is a 14px ring.
- **Dividers:** compaction and `/clear` show as a hairline with a centered muted label.

## Do's and Don'ts

- Do use the project color for identity only, in the four places the PRD names.
- Do keep timestamps always visible and muted.
- Do use hairlines and flat layers instead of shadows.
- Don't use `{colors.accent}` for status, and don't use status colors for decoration.
- Don't use chat bubbles for assistant messages.
- Don't use the project color on a circle; circles mean status.
- Don't show the Space Grotesk wordmark font inside the app.
- Don't hide a state behind color alone; every status has a label or tooltip.
