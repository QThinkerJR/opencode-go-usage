import type { LimitsHttpResponse } from "../lib/usage"
import { computeRefreshDelay, errorMessage, usageStateFromHttpResponse } from "../lib/usage"
import type { UsageInfo, UsageState } from "../lib/types"

/** Countdown refresh: only text, never a request. */
const NOW_TICK = 30_000
/** Selecting the panel again refetches when the cached snapshot is older than this. */
const FOCUS_REFRESH_AGE = 30_000

interface UsageEntry {
  state: UsageState
  updatedAt: number
  version: number
  refreshing: boolean
  rerun: boolean
}

function snapshotOf(state: UsageState): UsageInfo | undefined {
  if (state.status === "ready") return state.info
  if (state.status === "error") return state.previous
  return undefined
}

export interface UsageStore {
  /** Reactive version for `view.Memo`; increments on state, clock and locale changes. */
  readonly version: () => number
  readonly now: () => number
  readonly stateFor: (directory: string) => UsageState
  /** Marks the panel for `directory` as the visible one and starts its polling loop. */
  readonly present: (directory: string) => void
  /** Selection/focus change: refreshes a cached directory when it is stale. */
  readonly focus: (directory: string) => void
  readonly close: (directory: string) => void
  readonly refreshNow: (directory: string) => void
  readonly reconnect: () => void
  readonly invalidate: () => void
  readonly dispose: () => void
}

/**
 * Polling state machine for one Desktop window. One active directory is polled
 * at a time; snapshots stay cached per workspace directory across session switches.
 */
export function createUsageStore(ctx: WindowContext): UsageStore {
  const server = ctx.GetService("Server")
  const changed = ctx.CreateSignal()
  const entries = Object.create(null) as Record<string, UsageEntry>

  let activeDirectory: string | undefined
  let timer: number | undefined
  let ticker: number | undefined
  let now = Date.now()
  let disposed = false

  const entryFor = (directory: string): UsageEntry => {
    let entry = entries[directory]
    if (!entry) {
      entry = {
        state: { status: "loading" },
        updatedAt: 0,
        version: 0,
        refreshing: false,
        rerun: false,
      }
      entries[directory] = entry
    }
    return entry
  }

  const clearTimer = () => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }

  const schedule = (directory: string, delay: number) => {
    clearTimer()
    if (disposed || activeDirectory !== directory) return
    timer = setTimeout(() => {
      timer = undefined
      task.spawn(() => refresh(directory))
    }, delay)
  }

  const requestLimits = (directory: string): Promise<LimitsHttpResponse> => {
    const path = `/api/experimental/usage/limits?location[directory]=${server.EncodeUri(directory)}`
    return server.RequestAsync("GET", path)
  }

  const refresh = async (directory: string): Promise<void> => {
    if (disposed) return
    const entry = entryFor(directory)
    if (entry.refreshing) {
      entry.rerun = true
      return
    }
    if (activeDirectory === directory) clearTimer()
    entry.refreshing = true
    let next: UsageState
    try {
      const response = await requestLimits(directory)
      next = usageStateFromHttpResponse(response, snapshotOf(entry.state))
    } catch (error) {
      next = { status: "error", message: errorMessage(error), previous: snapshotOf(entry.state) }
    } finally {
      entry.refreshing = false
    }
    if (disposed) return
    entry.state = next
    entry.updatedAt = Date.now()
    entry.version += 1
    now = entry.updatedAt
    changed.Fire()
    if (directory === activeDirectory) {
      if (entry.rerun) {
        entry.rerun = false
        task.spawn(() => refresh(directory))
      } else {
        schedule(directory, computeRefreshDelay(snapshotOf(next), Date.now()))
      }
    } else {
      entry.rerun = false
    }
  }

  const present = (directory: string) => {
    if (disposed || activeDirectory === directory) return
    activeDirectory = directory
    clearTimer()
    const entry = entryFor(directory)
    if (entry.refreshing) {
      entry.rerun = true
    } else {
      schedule(directory, 0)
    }
  }

  const focus = (directory: string) => {
    const wasActive = activeDirectory === directory
    present(directory)
    if (!wasActive || disposed) return
    const entry = entryFor(directory)
    if (entry.refreshing) return
    if (Date.now() - entry.updatedAt > FOCUS_REFRESH_AGE) schedule(directory, 0)
  }

  const close = (directory: string) => {
    if (activeDirectory !== directory) return
    activeDirectory = undefined
    clearTimer()
  }

  const refreshNow = (directory: string) => {
    if (disposed) return
    if (activeDirectory === directory) clearTimer()
    task.spawn(() => refresh(directory))
  }

  const reconnect = () => {
    if (disposed || activeDirectory === undefined) return
    refreshNow(activeDirectory)
  }

  const invalidate = () => {
    if (disposed) return
    now = Date.now()
    changed.Fire()
  }

  const dispose = () => {
    disposed = true
    clearTimer()
    if (ticker !== undefined) {
      clearInterval(ticker)
      ticker = undefined
    }
  }

  ticker = setInterval(() => {
    if (disposed || activeDirectory === undefined) return
    now = Date.now()
    changed.Fire()
  }, NOW_TICK)

  return {
    version: () => changed.Version(),
    now: () => now,
    stateFor: (directory) => entryFor(directory).state,
    present,
    focus,
    close,
    refreshNow,
    reconnect,
    invalidate,
    dispose,
  }
}
