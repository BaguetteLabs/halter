# Theme palette sources (story 8.6)

Checked on 2026-12-20. Values come from each theme's own source. A few are kept off-palette on purpose and listed below.

| Theme | Source |
|---|---|
| One Dark | atom/one-dark-syntax `styles/colors.less` |
| Dracula | draculatheme.com/spec |
| Solarized Dark and Light | ethanschoonover.com/solarized |
| Nord | nordtheme.com/docs/colors-and-palettes |
| Gruvbox Dark | morhetz/gruvbox `colors/gruvbox.vim` |
| Tokyo Night | folke/tokyonight.nvim `colors/night.lua` and `storm.lua` |
| Catppuccin Mocha | catppuccin/palette `palette.json` (all values match) |
| GitHub Light | sindresorhus/github-markdown-css (Primer derived); the Primer URLs returned 404, so this is a secondary source |

## Kept off-palette on purpose

- `--sidebar`, `--panel`, `--line` are derived shades where the palette has no exact step.
- `--muted` for Dracula (#8b95c9), Nord (#9aa5ba), Gruvbox and Solarized Dark is lighter than the official comment color, to keep secondary text readable.
- `--accent-fg` is our own choice.
- Gruvbox `--syn-function` stays bright aqua. The vim file uses bright green, which equals our string color.
- `--accent`, `--success`, `--danger` have no official role in most palettes. We use the matching named colors.
