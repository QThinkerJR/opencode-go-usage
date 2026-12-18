import plugin from "@opencode/plugin"
import { renderUsagePanel } from "./panel"
import { createUsageStore } from "./store"

export default plugin.defineWindow((ctx) => {
  const i18n = ctx.GetService("I18n")
  const layout = ctx.GetService("Layout")
  const server = ctx.GetService("Server")
  const store = createUsageStore(ctx)

  const translate = (key: string, args?: Record<string, any>) => i18n.T(key, args)
  const title = () => translate("tab.title")

  const panel = ctx.AddPanel({
    id: "usage",
    title: title(),
    tabTitle: () => title(),
    first: true,
    fallback: true,
    launcher: true,
    width: 300,
    mobile: { title: title(), order: 50, kind: "drawer", cached: true },
    render: (view, props) => {
      store.present(props.directory)
      const version = store.version()
      return view.Memo("usage", `${props.directory}:${version}`, () =>
        renderUsagePanel(view, {
          state: store.stateFor(props.directory),
          now: store.now(),
          t: translate,
          onRefresh: () => store.refreshNow(props.directory),
        }),
      )
    },
    onFocus: (props) => store.focus(props.directory),
    onClose: (props) => store.close(props.directory),
  })

  const command = ctx.AddCommand({
    id: "open",
    title: translate("command.open"),
    bind: "mod+shift+g",
    slash: { name: "go-usage" },
    requiresSession: true,
    run: () => layout.OpenPanel("usage"),
  })

  i18n.Changed.Connect(() => {
    store.invalidate()
    panel.Refresh()
    command.Refresh()
  })

  server.Connected.Connect((connected) => {
    if (connected) store.reconnect()
  })

  ctx.Disposing.Connect(() => store.dispose())
})
