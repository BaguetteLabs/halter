# Release decisions (story 10.1)

Status: approved by Romain on 2026-12-05.

## Minimum macOS version: 26

- Evidence: the macOS version dataset Romain shared (53 weeks, 2025-12-01 to 2026-11-30). In the latest week the shares are macOS 26 at 62.4%, macOS 27 at 30.2% and macOS 15 at 7.4%; no older major version appears. In the week of 2026-09-07 macOS 14 was still at 0.7%.
- The dataset comes from TelemetryDeck and covers other apps' users, not Halter's.
- Romain's reasoning: Halter's audience is developers and AI power users, who run the latest macOS or close to it. macOS 15 holds 7.4% of the dataset, and Romain accepts losing it for a single OS to test and the newest web engine.
- Effect: the Tauri bundle sets the minimum system version to 26.0. The design needs no fallbacks for older web views. Lowering the number later is one setting.

## Publisher: Baguette Labs

- Halter is released under the company name Baguette Labs, not Romain's own name. This applies to the GPL copyright notice, the README, the About window, the Homebrew cask and the Apple signing identity shown to users.
- Assumption: the bundle identifier follows Vigie's company prefix, `fr.baguettelabs.halter`.

## Signing: yes, with Romain's own Apple Developer account

- Releases are signed with Developer ID and notarized, using the same Apple team as the Vigie app (`/Users/3rgo/www/vigie`). Halter gets its own bundle identifier.
- Pattern to reuse from Vigie's `release.yml` and `Scripts/release/` (read, not copied):
  - A release runs only when a `v*.*.*` tag is pushed on the main branch.
  - Secrets sit in a GitHub `release` environment with a required reviewer; forks and pull requests cannot reach them.
  - The Developer ID certificate (`.p12`) and its password are imported into a temporary keychain on the runner.
  - Notarization uses an App Store Connect API key (key id, issuer id, `.p8`), then the ticket is stapled to the app and the disk image.
  - A zip, a DMG and `SHA256SUMS.txt` go on the GitHub Release.
- Differences for Halter: the app is Tauri (the build calls the Tauri bundler, not Xcode archive and export), and v0 has no auto-update, so Sparkle is not used.
- Romain's part (hitl): add the certificate and API key as secrets in the new repository's `release` environment, and name the repository.

## Effect on the plan

- 10.1 is decided and approved.
- 10.2 builds on the tag and injects the telemetry key; 10.7 signs and notarizes.
- OQ-8 is resolved.
