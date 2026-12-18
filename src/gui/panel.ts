/**
 * Presentational Desktop panel built from Psychoscript `ui.*` nodes.
 * Pure inputs: the host owns state, polling and time.
 */
import ui from "@opencode/ui"
import { clampPercent, formatReset, toneOf } from "../lib/format"
import type { GoUsage, Meter, UsageInfo, UsageState } from "../lib/types"

interface WindowSpec {
  readonly key: keyof GoUsage
  readonly label: string
}

const WINDOWS: readonly WindowSpec[] = [
  { key: "rolling", label: "5h" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
]

export interface UsagePanelInput {
  readonly state: UsageState
  readonly now: number
  readonly t: (key: string, args?: Record<string, any>) => string
  readonly onRefresh: () => void
}

interface PanelNotice {
  readonly tone: "error" | "plain"
  readonly title: string
  readonly detail?: string
}

/** Last known snapshot: ready data, or the previous data kept by a failed refresh. */
function lastInfo(state: UsageState): UsageInfo | undefined {
  if (state.status === "ready") return state.info
  if (state.status === "error") return state.previous
  return undefined
}

/** A stale marker means "these numbers are the last known ones", never an empty guess. */
function isStale(state: UsageState): boolean {
  if (state.status === "ready") return state.stale
  if (state.status === "error") return state.previous !== undefined
  return false
}

function oneLine(text: string | undefined): string | undefined {
  const value = text?.replace(/\s+/g, " ").trim()
  return value ? value : undefined
}

function resetLabel(resetsAt: number, now: number, t: UsagePanelInput["t"]): string | undefined {
  if (!Number.isFinite(resetsAt) || resetsAt <= 0) return undefined
  const value = formatReset(resetsAt, now)
  return value === "now" ? t("resets.now") : t("resets.in", { time: value })
}

function noticeOf(state: UsageState, t: UsagePanelInput["t"]): PanelNotice | undefined {
  if (state.status === "loading") return undefined
  if (state.status === "error") {
    return { tone: "error", title: t("unavailable"), detail: oneLine(state.message) }
  }
  if (state.status === "empty") {
    return {
      tone: "plain",
      title: state.reason === "signed-out" ? t("signedOut") : t("noGo"),
    }
  }
  return lastInfo(state)?.go ? undefined : { tone: "plain", title: t("noGo") }
}

function toneColor(tone: "success" | "warning" | "error"): "status-success" | "status-warning" | "status-danger" {
  if (tone === "error") return "status-danger"
  if (tone === "warning") return "status-warning"
  return "status-success"
}

function meterView(meter: Meter, label: string, now: number, t: UsagePanelInput["t"]): UiNode {
  const used = clampPercent(meter.percent)
  const percent = Math.round(used)
  const tone = toneOf(used, meter.limited)
  const reset = resetLabel(meter.resetsAt, now, t)
  const aria = t("meter.used", { label, percent })

  return ui.col({ key: `meter-${label}`, w: "full", gap: 6 }, [
    ui.row({ w: "full", align: "center", gap: 8, minH: 17 }, [
      ui.text(label, { size: 12, weight: "medium", color: "text-weak", noWrap: true, truncate: true }),
      meter.limited ? ui.badge({ text: t("limited") }) : null,
      ui.spacer(),
      ui.text(`${percent}%`, {
        size: 12,
        weight: "semibold",
        color: meter.limited ? "status-danger" : "text-base",
        tabular: true,
        noWrap: true,
      }),
    ]),
    ui.col({ w: "full", h: 8, fill: "surface-3", radius: 999, role: "group", label: aria }, [
      ui.box({ h: "full", w: `${percent}%`, fill: toneColor(tone), radius: 999 }),
    ]),
    ui.row({ w: "full", minH: 15, align: "center" }, [
      ui.text(reset ?? "", { size: 11, color: "text-weak", tabular: true, noWrap: true, truncate: true }),
    ]),
  ])
}

function headerView(
  view: View,
  loading: boolean,
  stale: boolean,
  input: UsagePanelInput,
): UiNode {
  return ui.col({ w: "full", gap: 12, pb: 12 }, [
    ui.row({ w: "full", align: "center", gap: 6 }, [
      ui.text(input.t("panel.title"), {
        size: 13,
        weight: "semibold",
        color: "text-strong",
        noWrap: true,
        truncate: true,
      }),
      stale ? ui.badge({ text: input.t("stale"), help: input.t("stale.help") }) : null,
      ui.spacer(),
      ui.iconButton({
        icon: "refresh",
        label: input.t("refresh"),
        help: input.t("refresh"),
        size: "small",
        variant: "ghost",
        disabled: loading,
        onPress: view.Handler(() => input.onRefresh()),
      }),
    ]),
    ui.divider(),
  ])
}

function loadingView(t: UsagePanelInput["t"]): UiNode {
  return ui.col({ w: "full", gap: 16, role: "status", label: t("loading") }, WINDOWS.map((spec) =>
    ui.col({ key: `loading-${spec.key}`, w: "full", gap: 6 }, [
      ui.row({ w: "full", align: "center", gap: 8, minH: 17 }, [
        ui.text(spec.label, { size: 12, weight: "medium", color: "text-weak", noWrap: true }),
        ui.spacer(),
        ui.box({ w: 26, h: 9, fill: "surface-2", radius: 3 }),
      ]),
      ui.col({ w: "full", h: 8, fill: "surface-1", radius: 999 }, [
        ui.box({ h: "full", w: "36%", fill: "surface-2", radius: 999 }),
      ]),
      ui.row({ w: "full", minH: 15, align: "center" }, [
        ui.box({ w: 78, h: 8, fill: "surface-2", radius: 3 }),
      ]),
    ]),
  ))
}

function noticeView(notice: PanelNotice): UiNode {
  const children: (UiNode | null)[] = [
    ui.text(notice.title, {
      size: 12,
      weight: "semibold",
      color: notice.tone === "error" ? "status-danger" : "text-base",
    }),
    notice.detail
      ? ui.text(notice.detail, { size: 11, color: "text-weak", maxLines: 2, wrap: true })
      : null,
  ]

  if (notice.tone === "error") {
    return ui.col(
      {
        w: "full",
        gap: 3,
        pad: 10,
        radius: 8,
        fill: "status-danger-bg",
        border: "status-danger",
        borderWidth: 1,
        role: "alert",
      },
      children,
    )
  }

  return ui.col(
    { w: "full", gap: 3, pad: 10, radius: 8, fill: "surface-1", role: "status" },
    children,
  )
}

export function renderUsagePanel(view: View, input: UsagePanelInput): UiNode {
  const loading = input.state.status === "loading"
  const stale = isStale(input.state)
  const notice = noticeOf(input.state, input.t)
  const go = !loading ? lastInfo(input.state)?.go : undefined
  const rows = go ? WINDOWS.map((spec) => meterView(go[spec.key], spec.label, input.now, input.t)) : []

  const body: UiNode[] = []
  if (loading) body.push(loadingView(input.t))
  if (!loading && notice) body.push(noticeView(notice))
  if (!loading && rows.length > 0) {
    body.push(ui.col({ w: "full", gap: 16 }, rows))
  }

  return ui.col({ w: "full", pad: 14, gap: 12, fill: "bg-base" }, [
    headerView(view, loading, stale, input),
    ui.col({ w: "full", gap: 14 }, body),
  ])
}
