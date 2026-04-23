# Changelog

All notable changes to the **Brixor** extension will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.2] - 2026-04-23

### Fixed

- Ball no longer drills through adjacent brick columns when passing through the thin seam between two neighbouring bricks; brick bounce now detects the entry axis from the ball's previous position and snaps the ball out of the brick after impact (fixes both the main ball and extra balls)
- Orange- and red-row speed boosts now persist across re-launches; previously, a Sticky Paddle catch reset the ball to base speed on re-launch, losing the boost within the same level
- Multi-Ball triggered while the main ball is held by the Sticky Paddle now spawns extras at base speed instead of freezing them at zero velocity
- Collecting a Sticky power-up while the ball is already stuck no longer leaves the ball permanently frozen with its launch input disabled
- Sticky state is properly cleared on life loss, preventing ghost-ball artifacts after a ball reset

### Changed

- Rebalanced power-up rarity and duration for steadier pacing: lower overall spawn chance (0.15 → 0.12), rarer Extra Life / Expand / Multi-Ball, and a shorter, much rarer Pierce effect (10 s → 3 s, 0.05 → 0.01)
- Repository, homepage, and issue URLs updated to the renamed `Vscode-Brixor` project
- Marketplace links updated to the `AlessandroMulas` publisher id

## [1.1.0] - 2026-04-22

### Added

- Power-up system with 5 types: Extra Life, Paddle Expand, Multi-Ball, Sticky Paddle, and Pierce Ball
- Power-ups spawn randomly from destroyed bricks and fall down for collection
- Rarity-based power-up distribution with balanced spawn rates
- Visual indicators for active power-up effects
- Power-up translations in English, Italian, and French i18n files
- Extra balls from Multi-Ball power-up with independent physics and collision
- Sticky Paddle catches the ball for manual re-launch
- Pierce Ball power-up allows ball to pass through multiple bricks without bouncing
- Paddle Expand increases paddle width temporarily (12 seconds)

## [1.0.0] - 2026-04-22

### Added

- Classic Brixor gameplay with paddle, ball, and 8 rows of colored bricks
- Retro color palette: red, orange, yellow, and green brick rows
- Point values per row (top rows worth more, matching classic arcade games)
- Ball speed boosts when hitting orange and red rows, true to classic arcade mechanics
- 3 lives per game with ball reset after each loss
- Level progression: clearing all bricks advances to the next level with increasing speed
- Dual-canvas rendering with static background layer for bricks and foreground for paddle/ball
- requestAnimationFrame game loop with delta-time normalization for smooth 60fps gameplay
- Paddle control via arrow keys, WASD, and mouse movement
- Ball launch via Space, Up arrow, W key, or mouse click
- Paddle-hit angle calculation for directional ball control
- Persistent top-10 leaderboard saved across VS Code sessions via global state
- Game Over overlay with player name input (max 6 characters, auto-uppercase)
- In-game settings page: language selector and speed slider (1–10)
- Auto-pause when the editor loses focus or the tab becomes hidden
- Support for 11 languages with automatic detection from VS Code locale:
  English, Français, Español, Italiano, Deutsch, Português, 中文, 日本語, 한국어, Русский, हिन्दी
- Retro idle screen with colored "BRIXOR" title
- Secure webview with Content Security Policy (CSP) and nonce-based script loading

[1.0.0]: https://github.com/AleMulasDev/Vscode-Brixor/releases/tag/v1.0.0
[1.1.0]: https://github.com/AleMulasDev/Vscode-Brixor/releases/tag/v1.1.0
[1.1.2]: https://github.com/AleMulasDev/Vscode-Brixor/releases/tag/v1.1.2
