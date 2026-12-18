import { describe, expect, test } from "bun:test"
import type { UsageInfo } from "../src/lib/types"
import { usageStateFromData, usageStateFromHttpResponse } from "../src/lib/usage"

function info(): UsageInfo {
  return {
    workspace: { id: "ws", usageURL: "https://opencode.ai/usage" },
    go: {
      rolling: { percent: 0, limited: false, resetsAt: 1_000_000_000 },
      weekly: { percent: 11, limited: false, resetsAt: 2_000_000_000 },
      monthly: { percent: 96, limited: false, resetsAt: 3_000_000_000 },
    },
    budgets: [],
  }
}

const previous: UsageInfo = {
  workspace: { id: "old", usageURL: "https://opencode.ai/usage" },
  budgets: [],
}

describe("usageStateFromData", () => {
  test("null maps to signed-out while keeping the previous workspace", () => {
    expect(usageStateFromData(null, previous)).toEqual({
      status: "empty",
      reason: "signed-out",
      workspace: previous.workspace,
    })
  })

  test("missing go maps to no-go with the returned workspace", () => {
    const data: UsageInfo = {
      workspace: { id: "ws", usageURL: "https://opencode.ai/usage" },
      budgets: [],
    }
    expect(usageStateFromData(data, previous)).toEqual({
      status: "empty",
      reason: "no-go",
      workspace: data.workspace,
    })
  })

  test("go data maps to a fresh ready state", () => {
    const data = info()
    const state = usageStateFromData(data)
    expect(state.status).toBe("ready")
    if (state.status !== "ready") return
    expect(state.info).toBe(data)
    expect(state.stale).toBe(false)
    expect(state.updatedAt).toBeGreaterThan(0)
  })
})

describe("usageStateFromHttpResponse", () => {
  test("parses the limits endpoint envelope", () => {
    const data = info()
    const state = usageStateFromHttpResponse({ ok: true, status: 200, json: { location: {}, data } })
    expect(state.status).toBe("ready")
  })

  test("null data means signed-out", () => {
    const state = usageStateFromHttpResponse({ ok: true, status: 200, json: { data: null } })
    expect(state.status).toBe("empty")
    if (state.status === "empty") expect(state.reason).toBe("signed-out")
  })

  test("keeps the previous snapshot on HTTP errors and uses the server message", () => {
    const state = usageStateFromHttpResponse(
      {
        ok: false,
        status: 401,
        json: { _tag: "UnauthorizedError", message: "Authentication required" },
        text: '{"_tag":"UnauthorizedError","message":"Authentication required"}',
      },
      previous,
    )
    expect(state).toEqual({
      status: "error",
      message: "Authentication required",
      previous,
    })
  })

  test("falls back to response text and then the status line", () => {
    const textState = usageStateFromHttpResponse({ ok: false, status: 503, text: "service unavailable\nretry later" })
    expect(textState.status).toBe("error")
    if (textState.status === "error") expect(textState.message).toBe("service unavailable")

    const statusState = usageStateFromHttpResponse({ ok: false, status: 0, text: "" })
    expect(statusState.status).toBe("error")
    if (statusState.status === "error") expect(statusState.message).toBe("Usage request failed")

    const httpState = usageStateFromHttpResponse({ ok: false, status: 502, text: "" })
    if (httpState.status === "error") expect(httpState.message).toBe("Usage request failed (HTTP 502)")
  })

  test("malformed successful payloads become errors", () => {
    const state = usageStateFromHttpResponse({ ok: true, status: 200, json: {} }, previous)
    expect(state).toEqual({
      status: "error",
      message: "Malformed usage response",
      previous,
    })
  })
})
