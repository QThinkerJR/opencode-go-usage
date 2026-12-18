# Changelog

All notable changes to this package. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the version numbers follow [Semantic Versioning](https://semver.org/).

## [0.2.0] - 2026-12-18

### Added

- **Desktop Psychoscript GUI part**: `gui/plugin.toml` manifest (id `opencode-go-usage`, contract `1.21`) with
  `gui/init.js` built from `src/gui/*.ts` by esbuild (`scripts/build-gui.mjs`), plus `gui/locales/en.json` and
  `gui/locales/zh.json` copy for the panel, tab title, and command.
- Native Desktop UI rebuilt with `ui.*` components: progress bars, refresh button, loading skeleton, stale and
  `LIMITED` badges, error/empty notices, and a narrow-window `More` drawer view.
- Shared response parsing (`usageStateFromData`, `usageStateFromHttpResponse`) and tests for limits responses.
- Manifest/export/bundle checks in `tests/gui.test.ts` and the GUI build script.

### Changed

- `./gui-experimental` now points at `./gui/plugin.toml` instead of `dist/gui-experimental.cjs`.
- Desktop data fetching uses `Server.RequestAsync("GET", "/api/experimental/usage/limits?location[directory]=…")`
  instead of the removed Electron `ctx.client` GUI API; the polling state machine uses `ctx.CreateSignal`,
  `view.Memo`, and per-workspace cached snapshots.
- Typecheck now covers both the server/TUI sources and `src/gui/tsconfig.json`; `bun run build:gui` uses esbuild and
  verifies the CommonJS export shape.
- Minimum Desktop version is OpenCode Desktop 2.6.0 (targeting contract `1.21` / `@opencode/plugin` 2.6.3).

### Removed

- Legacy Electron/SolidJS GUI sources (`Solid DOM`, `panel.css`, `Style` injection), the Vite GUI build, and the
  `vite` / `vite-plugin-solid` / `@opencode/theme` dev dependencies.

### Notes

- OpenCode Desktop 2.6.0 replaced Electron GUI plugins with Rune/Psychoscript plugins, so version 0.1.0's Desktop
  `.cjs` bundle is ignored there. Users on Desktop 2.6.x need this release; users on Desktop 2.5.x keep the TUI part
  but cannot load the new Desktop panel.
- A plugin update changes the files' SHA-256 hash, so Desktop asks for approval again. Run
  `opencode plugin update @qthinker/opencode-go-usage` for existing installs.

## [0.1.0] - 2026-11-24

### Added

- **TUI panel**: a read-only `sidebar.content` panel with one row per OpenCode Go window (5-hour, weekly, monthly),
  used percentage, character progress bar, reset countdown, `LIMITED` and `stale` markers, and theme-aware colors.
- **Desktop panel**: a pinned side-region tab (`Go Usage` / `Go 用量`) with HTML/CSS progress bars, a refresh button,
  loading skeleton, error/empty states, the command palette entry **Open Go usage**, the default shortcut
  `Ctrl+Shift+G`, and the slash command `/go-usage`.
- **Polling**: 60-second refresh while healthy, 5-second refresh when a window is limited or about to reset, and a
  kept snapshot marked `stale` when a request fails.
- **Local data source**: reads `client.experimental.usage.limits()` from the host OpenCode server; the plugin never
  reads `auth.json`, `opencode.db`, or any token, and never calls the upstream service directly.

### Notes

- The server part is intentionally inert. It only registers the package so OpenCode loads the TUI part.
- The Desktop GUI plugin API is experimental.

[0.2.0]: https://github.com/QThinkerJR/opencode-go-usage/releases/tag/v0.2.0
[0.1.0]: https://github.com/QThinkerJR/opencode-go-usage/releases/tag/v0.1.0
