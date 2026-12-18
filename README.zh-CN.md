# opencode-go-usage

[![npm version](https://img.shields.io/npm/v/@qthinker/opencode-go-usage)](https://www.npmjs.com/package/@qthinker/opencode-go-usage)
[![license](https://img.shields.io/npm/l/@qthinker/opencode-go-usage)](./LICENSE)
[![ci](https://github.com/QThinkerJR/opencode-go-usage/actions/workflows/ci.yml/badge.svg)](https://github.com/QThinkerJR/opencode-go-usage/actions/workflows/ci.yml)

[English](https://github.com/QThinkerJR/opencode-go-usage/blob/main/README.md) | 简体中文

OpenCode V2 插件：展示 OpenCode Go 订阅的三个用量窗口（5 小时 / 每周 / 每月），TUI 侧栏与 Desktop 侧区面板各有一套进度条。

数据来自本机 OpenCode 服务的 `GET /api/experimental/usage/limits` 接口（TUI 走 `client.experimental.usage.limits()`，Desktop 走 `Server.RequestAsync`）。插件不读取 `auth.json`、`opencode.db` 或任何令牌，也不直连上游；服务端负责凭据刷新与 workspace 解析。

> 本项目的 npm 包名是 `@qthinker/opencode-go-usage`，与 npm 上的裸名 `opencode-go-usage` 不是同一个项目。

## 功能

### TUI

- 在 `sidebar.content` 追加只读面板。
- 每行一个窗口：标签、字符进度条（`█` / `░`）、已用百分比、重置倒计时。窗口被限流时用 `LIMITED` 替换百分比。
- 最近一次刷新失败时显示 `stale`。
- 跟随 OpenCode 当前主题。
- `/go-usage-refresh` 立即刷新。

### Desktop

- 会话侧区 pinned 标签页（`Go Usage` / `Go 用量`），使用 OpenCode Desktop 的 Psychoscript `ui.*` API 构建。
- 原生进度条、刷新按钮、加载骨架、跟随应用主题的错误/空状态。
- 窄窗口可从 **More** 抽屉打开面板。
- 命令面板命令 **Open Go usage**，默认快捷键 `Ctrl+Shift+G`（macOS 为 `Cmd+Shift+G`），斜杠命令 `/go-usage`。

### 轮询

- 正常时每 60 秒刷新一次。
- 任一窗口 `limited` 或即将重置时缩短为 5 秒。
- 请求失败时保留上一次快照，并标记为 `stale`。

## 前置条件

- OpenCode V2，且账号有 OpenCode Go 订阅。
- TUI 和/或 OpenCode Desktop。Desktop GUI 部分要求 **OpenCode Desktop 2.6.0 及以上**（Psychoscript GUI 插件，contract `1.21`）；本版本面向 `@opencode/plugin` 2.6.3。旧版 Electron/SolidJS Desktop（2.5.x 及更早）已无法加载该 Desktop 面板；TUI 部分仍可工作。
- 从源码开发时需要 Bun 1.4.x 与 Node.js 22.18+。发布到 npm 的包携带预构建的 `gui/init.js`，以及供 server/TUI 加载的 TypeScript 源码。

## 安装

把包加入**全局** `~/.config/opencode/opencode.json(c)`，这样 Desktop 每个窗口都能看到：

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["@qthinker/opencode-go-usage"]
}
```

或让 CLI 修改全局配置：

```bash
opencode plugin add @qthinker/opencode-go-usage
opencode plugin list
```

一个条目会加载 server / TUI / GUI 三个 part。保存后 OpenCode 会重载插件；TUI 也可以执行 `/reload`。Desktop 只读 `opencode.json(c)`，不读 `cli.json`。

已有安装升级请执行 `opencode plugin update @qthinker/opencode-go-usage`（裸包名会停留在已安装版本，直到手动更新）。安装或更新后，Desktop 会请求启用插件并列出将要运行的文件；授权绑定插件文件的 SHA-256，文件变化后会再次确认。可在 **Settings > Extensions > Plugins** 查看、开关与 Reload。

> `src/index.ts` 是一个空的 server part，只用于让 OpenCode 注册这个包。没有 server 入口时，OpenCode 会整体跳过该包，TUI part 也不会加载；它不抓数据、不注册工具或 RPC。

## 卸载

```bash
opencode plugin remove @qthinker/opencode-go-usage
```

或从全局 `opencode.json(c)` 中删除该条目并重新加载 OpenCode。

## 使用

- **TUI**：展开侧栏，面板以 `OpenCode Go` 标题显示在侧栏内容中。
- **Desktop**：打开会话，在右侧侧区选择 pinned 的 **Go Usage** 标签页（窄窗口从 **More** 抽屉打开）；也可以从命令面板运行 **Open Go usage**，或使用 `/go-usage`、`Ctrl+Shift+G`。
- **立即刷新**：使用 Desktop 面板的刷新按钮，或在 TUI 执行 `/go-usage-refresh`。

### 状态

| 状态 | 含义 |
|---|---|
| `Loading Go usage…` | 首次请求进行中。 |
| `Sign in to OpenCode Console` | 服务端报告当前未登录。 |
| `No Go subscription` | 当前账号没有 OpenCode Go 套餐。 |
| `Usage unavailable` | 请求失败；保留上一次快照并标记 `stale`。 |
| `LIMITED` | Go 在该窗口重置前拒绝请求。TUI 用它替换百分比列，Desktop 在百分比旁显示徽章。 |

显示的数字是宿主返回的用量，不是精确的美元额度。Desktop 面板文案提供英文与简体中文（`gui/locales/en.json` / `zh.json`）。

## 工作原理

TUI 的 `fetchUsage` 使用当前会话目录调用 `client.experimental.usage.limits({ location: { directory } })`；Desktop 使用面板的 workspace 目录调用 `Server.RequestAsync("GET", "/api/experimental/usage/limits?location[directory]=…")`。两者共用同一套响应解析；宿主返回 workspace 与 Go 窗口数据，面板只负责渲染。本包不读取、不存储、不转发任何令牌。

TUI part 由 OpenCode 运行时直接解析 `src/tui/index.tsx`。Desktop part 是 `gui/` 下的 Psychoscript 插件目录：`./gui-experimental` 导出指向 `gui/plugin.toml`（contract `1.21`，entry `init.js`），窗口半 `gui/init.js` 是由 esbuild 从 `src/gui/*.ts` 打包出的单文件 CommonJS。contract `1.21` 只接受 `.js` 入口；当最低支持版本提升到 Desktop 2.6.4+ 后，可迁移到 contract `1.22` 的零构建 `.ts/.tsx` 入口。宿主 API 见 [GUI plugins](https://opencode.ai/docs/build/plugins/gui/)。

## 开发

```bash
bun install
bun run typecheck     # server/TUI tsc + GUI Psychoscript 类型检查（src/gui/tsconfig.json）
bun run build:gui     # 用 esbuild 将 src/gui/init.ts 打包为 gui/init.js
bun test              # 纯解析/格式化测试 + TUI 无头帧 + GUI 清单/产物校验
npm pack --dry-run    # 构建后检查发布产物
```

把本地配置指向仓库目录（必须是目录，不是文件）：

```jsonc
{
  "plugins": ["C:/path/to/opencode-go-usage"]
}
```

使用本地目录前先执行 `bun run build:gui`，否则 `gui/init.js` 不存在。TUI part 直接从源码加载，Desktop part 是 `gui/plugin.toml` 声明的预构建 CommonJS bundle。发布到 npm 的包已内置构建产物。

`bun run build:gui` 还会用桩模块快速加载产物：若 `module.exports` 不是 `plugin.defineWindow(...)` 的直接返回值、打包进了旧 SolidJS 运行时，或文件超过加载器 2 MiB 上限，构建会直接失败。

### 目录

```text
src/
  index.ts          inert server part（仅注册包）
  lib/types.ts      UsageState / UsageInfo 契约
  lib/usage.ts      limits 请求/响应映射 + 轮询延迟
  lib/format.ts     百分比、字符条、颜色分级、倒计时
  tui/index.tsx     Plugin.define + sidebar.content slot + 轮询
  tui/panel.tsx     纯 props TUI 面板（OpenTUI）
  tui/theme.ts      主题 token 子集与回退
  gui/tsconfig.json Psychoscript GUI 类型检查配置
  gui/init.ts       defineWindow + AddPanel/AddCommand + i18n 接线
  gui/store.ts      Desktop 轮询状态机与 Server.RequestAsync 请求
  gui/panel.ts      基于 ui.* 节点的纯 props Desktop 面板
gui/
  plugin.toml       Psychoscript 清单（contract 1.21，entry init.js）
  locales/          en.json / zh.json 面板文案
  init.js           生成的 Desktop 入口（gitignore，发布前构建）
scripts/
  build-gui.mjs     esbuild 打包 + 产物形态自检
tests/              bun test
```

## 已知限制

- Desktop GUI 插件 contract 仍标注为 experimental，可能随 OpenCode 版本变化。本版本面向 contract `1.21`（Desktop 2.6.3）；`1.21` 没有 `ui.progressBar`，面板用 `ui.box` 填充绘制进度条。Desktop 2.6.4 的 contract `1.22` 向下兼容。
- Desktop 2.6.x 已不再加载 0.1.0 的旧 Electron `.cjs` GUI part；请升级到 0.2.0 及以上。
- Desktop 插件没有常驻左侧 sidebar slot；面板落在会话右侧 side region（pinned tab），窄窗口在 **More** 抽屉中；Home 屏没有 side region。
- TUI 的 `sidebar.content` 只在侧栏展开时渲染；窄终端/图标 rail（`cli.json` 的 `session.sidebar` 为 `auto` 且宽度不足）不会显示。加宽终端或设为 `"show"` 可见。
- 只展示百分比、`limited`、`resetsAt`；不展示美元金额、credits、Console budgets。
- TUI 面板在挂载时取当前 location 的 directory；同一 TUI 实例内切换目录不会自动重拉（GUI 会）。用量是 workspace 级，实际影响很小；需要时执行 `/go-usage-refresh`。
- `percent` 是宿主返回的用量百分比（上游向下取整），不是精确美元额度。

## 常见问题

- **Desktop 没有面板**：确认 Desktop 为 2.6.0 及以上、插件为 0.2.0 及以上（`opencode plugin list`；用 `opencode plugin update @qthinker/opencode-go-usage` 更新）。本地目录需要先执行 `bun run build:gui`，然后重新加载 Desktop 窗口。若 Desktop 请求启用插件，请在 **Settings > Extensions > Plugins** 批准；`opencode-desktop --plugin-index` 可打印插件状态与贡献项。
- **TUI 没有面板**：展开侧栏，或把 `cli.json` 的 `session.sidebar` 设为 `"show"`。
- **`Sign in to OpenCode Console`**：在应用中登录 OpenCode Console。
- **`No Go subscription`**：当前登录账号没有 OpenCode Go 套餐。

## 许可证

[MIT](./LICENSE)
