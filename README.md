# opencode-go-usage

[![npm version](https://img.shields.io/npm/v/@qthinker/opencode-go-usage)](https://www.npmjs.com/package/@qthinker/opencode-go-usage)
[![license](https://img.shields.io/npm/l/@qthinker/opencode-go-usage)](./LICENSE)
[![ci](https://github.com/QThinkerJR/opencode-go-usage/actions/workflows/ci.yml/badge.svg)](https://github.com/QThinkerJR/opencode-go-usage/actions/workflows/ci.yml)

English | [简体中文](https://github.com/QThinkerJR/opencode-go-usage/blob/main/README.zh-CN.md)

An OpenCode V2 plugin that shows the three OpenCode Go subscription usage windows — 5-hour, weekly, and monthly — in
the TUI sidebar and in a pinned OpenCode Desktop side panel.

The data comes from the local OpenCode server's `GET /api/experimental/usage/limits` endpoint (the TUI uses
`client.experimental.usage.limits()`; Desktop uses `Server.RequestAsync`). The plugin never reads `auth.json`,
`opencode.db`, or any token, and never calls the upstream service directly: the server owns credential refresh and
workspace resolution.

> Published as `@qthinker/opencode-go-usage`. This is not the unscoped `opencode-go-usage` package on npm.

## Features

### TUI

- Appends a read-only `sidebar.content` panel.
- One row per window: label, character bar (`█` / `░`), used percentage, and reset countdown. A limited window shows
  `LIMITED` instead of its percentage.
- `stale` marker when the last refresh failed.
- Follows the active OpenCode theme.
- `/go-usage-refresh` fetches immediately.

### Desktop

- Pinned side-region tab (`Go Usage` / `Go 用量`) built with OpenCode Desktop's Psychoscript `ui.*` API.
- Native progress bars, a refresh button, a loading skeleton, and error/empty states that follow the app theme.
- Narrow windows offer the panel from the **More** drawer.
- Command palette entry **Open Go usage**, default shortcut `Ctrl+Shift+G` (`Cmd+Shift+G` on macOS), and the slash
  command `/go-usage`.

### Polling

- Every 60 seconds while healthy.
- Every 5 seconds when any window is limited or resets within a second.
- A failed request keeps the last snapshot and marks it `stale`.

## Requirements

- OpenCode V2 with an OpenCode Go subscription.
- The TUI and/or OpenCode Desktop. The Desktop GUI part requires **OpenCode Desktop 2.6.0 or newer** (Psychoscript GUI
  plugins, contract `1.21`); this release targets `@opencode/plugin` 2.6.3. The old Electron/SolidJS Desktop (2.5.x and
  earlier) no longer loads this Desktop panel; the TUI part keeps working there.
- For development from a clone: Bun 1.4.x and Node.js 22.18 or newer. The published package ships the built Desktop
  entry in `gui/init.js` and the TypeScript sources for the server and TUI parts.

## Install

Add the package to the **global** `~/.config/opencode/opencode.json(c)` so the Desktop app sees it in every window:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["@qthinker/opencode-go-usage"]
}
```

Or let the CLI edit the global config:

```bash
opencode plugin add @qthinker/opencode-go-usage
opencode plugin list
```

One entry loads the server, TUI, and GUI parts. OpenCode reloads plugins after the config change; the TUI also accepts
`/reload`. OpenCode Desktop reads only `opencode.json(c)`, not `cli.json`.

To upgrade an existing installation, run `opencode plugin update @qthinker/opencode-go-usage` (a bare package name stays
on the installed version until updated). After install or update, Desktop asks you to enable the plugin and lists the
files it will run; approval is tied to the SHA-256 hash of the plugin files, so changed files ask again. You can review,
toggle, and reload plugins under **Settings > Extensions > Plugins**.

> `src/index.ts` is intentionally inert. OpenCode only loads a package's TUI part when the package has a server entry,
> so this part registers the package. It fetches no data and registers no tools or RPC.

## Uninstall

```bash
opencode plugin remove @qthinker/opencode-go-usage
```

Or delete the entry from the global `opencode.json(c)` and reload OpenCode.

## Usage

- **TUI**: expand the sidebar. The panel appears under the sidebar content as `OpenCode Go`.
- **Desktop**: open a session and select the pinned **Go Usage** tab in the side region (in a narrow window, open it
  from the **More** drawer), or run **Open Go usage** from the command palette, the `/go-usage` slash command, or
  `Ctrl+Shift+G`.
- **Refresh now**: use the Desktop refresh button, or run `/go-usage-refresh` in the TUI.

### States

| State | What it means |
|---|---|
| `Loading Go usage…` | The first request is running. |
| `Sign in to OpenCode Console` | The server reports no signed-in account. |
| `No Go subscription` | The account has no OpenCode Go plan. |
| `Usage unavailable` | The request failed; the last snapshot stays visible and is marked `stale`. |
| `LIMITED` | Go refuses requests until that window resets. The TUI replaces the percentage column with it; Desktop shows it as a badge beside the percentage. |

The displayed number is the usage figure the host returns, not an exact dollar amount. The Desktop panel is localized
(English and Simplified Chinese) from `gui/locales/en.json` and `gui/locales/zh.json`.

## How it works

The TUI's `fetchUsage` calls `client.experimental.usage.limits({ location: { directory } })` with the current session
directory. The Desktop part calls `Server.RequestAsync("GET", "/api/experimental/usage/limits?location[directory]=…")`
with the panel's workspace directory. Both share the same response parser; the host returns the workspace and the Go
window data, and the panels only render it. No token is read, stored, or forwarded by this package.

The TUI part is loaded from `src/tui/index.tsx`. The Desktop part is a Psychoscript plugin folder in `gui/`: the
`./gui-experimental` export points at `gui/plugin.toml` (contract `1.21`, entry `init.js`), and the window half is
`gui/init.js`, a single CommonJS bundle built from `src/gui/*.ts` with esbuild. Contract `1.21` accepts only `.js`
entries; once Desktop 2.6.4+ is the baseline, the plugin can move to contract `1.22` and zero-build `.ts/.tsx` entries.
See [GUI plugins](https://opencode.ai/docs/build/plugins/gui/) for the host API.

## Development

```bash
bun install
bun run typecheck     # server/TUI tsc + GUI Psychoscript typecheck (src/gui/tsconfig.json)
bun run build:gui     # bundles src/gui/init.ts into gui/init.js with esbuild
bun test              # pure parsing/formatting tests + headless TUI frames + GUI manifest/bundle checks
npm pack --dry-run    # audit the publish artifacts after building
```

Point a local config at the repository directory (a directory, not a file):

```jsonc
{
  "plugins": ["C:/path/to/opencode-go-usage"]
}
```

Run `bun run build:gui` before using the local directory so `gui/init.js` exists. The TUI part loads directly from
source, but the Desktop part is a prebuilt CommonJS bundle declared by `gui/plugin.toml`. The published npm package
already contains the built file.

`bun run build:gui` also smoke-loads the bundle with stub host modules and fails if `module.exports` is not the direct
`plugin.defineWindow(...)` result, if a legacy SolidJS dependency was bundled, or if the file exceeds the loader's
2 MiB limit.

### Project layout

```text
src/
  index.ts          inert server part (registers the package)
  lib/types.ts      UsageState / UsageInfo contract
  lib/usage.ts      limits fetch/response mapping + polling delay
  lib/format.ts     percentages, character bar, tones, countdown
  tui/index.tsx     Plugin.define + sidebar.content slot + polling
  tui/panel.tsx     pure-props TUI panel (OpenTUI)
  tui/theme.ts      theme token subset and fallbacks
  gui/tsconfig.json Psychoscript GUI typecheck config
  gui/init.ts       defineWindow + AddPanel/AddCommand + i18n wiring
  gui/store.ts      Desktop polling store and Server.RequestAsync fetch
  gui/panel.ts      pure-props Desktop panel built from ui.* nodes
gui/
  plugin.toml       Psychoscript manifest (contract 1.21, entry init.js)
  locales/          en.json / zh.json panel copy
  init.js           generated Desktop entry (gitignored, built before publish)
scripts/
  build-gui.mjs     esbuild bundle + bundle-shape smoke check
tests/              bun test
```

## Known limitations

- The Desktop GUI plugin contract is still marked experimental and may change between OpenCode releases. This release
  targets contract `1.21` (Desktop 2.6.3); contract `1.21` has no `ui.progressBar`, so the panel draws its bars with
  `ui.box` fills. Desktop 2.6.4's contract `1.22` remains backwards compatible.
- Desktop 2.6.x no longer loads the legacy Electron `.cjs` GUI part from version 0.1.0; update to 0.2.0 or newer.
- Desktop has no persistent left sidebar slot for plugins; the panel lives in the session's right side region as a
  pinned tab, or in the narrow-window **More** drawer. The Home screen has no side region.
- The TUI `sidebar.content` slot only renders when the sidebar is expanded. A narrow terminal or icon rail
  (`session.sidebar` set to `auto` with too little width) hides it; widen the terminal or set `"show"` in `cli.json`.
- The panel shows percentages, `limited`, and `resetsAt`; it does not show dollar amounts, credits, or Console budgets.
- The TUI panel reads the directory when it mounts. Switching directories inside the same TUI instance does not
  refetch automatically (the Desktop panel does). Usage is workspace-level, so the practical impact is small; run
  `/go-usage-refresh` when needed.
- `percent` is the host's usage percentage (upstream floors it), not an exact dollar quota.

## Troubleshooting

- **No Desktop panel**: check that Desktop is 2.6.0 or newer and the plugin is 0.2.0 or newer
  (`opencode plugin list`; update with `opencode plugin update @qthinker/opencode-go-usage`). For a local clone, run
  `bun run build:gui` first, then reload the Desktop window. If Desktop asks to enable the plugin, approve it under
  **Settings > Extensions > Plugins**; `opencode-desktop --plugin-index` prints each plugin's state and contributions.
- **No TUI panel**: expand the sidebar or set `session.sidebar` to `"show"` in `cli.json`.
- **`Sign in to OpenCode Console`**: sign in to OpenCode Console in the app.
- **`No Go subscription`**: the signed-in account has no OpenCode Go plan.

## License

[MIT](./LICENSE)
