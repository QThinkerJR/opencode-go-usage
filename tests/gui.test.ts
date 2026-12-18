import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

const root = join(import.meta.dir, "..")
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  version: string
  exports: Record<string, string>
  files: string[]
}
const toml = readFileSync(join(root, "gui/plugin.toml"), "utf8")

function tomlString(name: string): string | undefined {
  const match = toml.match(new RegExp(`^${name}\\s*=\\s*"([^"]*)"`, "m"))
  return match?.[1]
}

describe("Desktop Psychoscript plugin layout", () => {
  test("package export points at the plugin.toml manifest and ships the gui folder", () => {
    expect(pkg.exports["./gui-experimental"]).toBe("./gui/plugin.toml")
    expect(pkg.exports["./tui"]).toBe("./src/tui/index.tsx")
    expect(pkg.exports["."]).toBe("./src/index.ts")
    expect(pkg.files).toContain("gui")
  })

  test("plugin.toml targets contract 1.21 and matches the package version", () => {
    expect(tomlString("id")).toBe("opencode-go-usage")
    expect(tomlString("name")).toBe("OpenCode Go Usage")
    expect(tomlString("version")).toBe(pkg.version)
    expect(tomlString("contract")).toBe("1.21")
    expect(tomlString("entry")).toBe("init.js")
    expect(toml).toMatch(/^capabilities\s*=\s*\[\s*\]\s*$/m)
  })

  test("locale catalogs are flat JSON objects with the same keys", () => {
    const en = JSON.parse(readFileSync(join(root, "gui/locales/en.json"), "utf8")) as Record<string, string>
    const zh = JSON.parse(readFileSync(join(root, "gui/locales/zh.json"), "utf8")) as Record<string, string>
    expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort())
    for (const [key, value] of Object.entries(en)) {
      expect(key.length).toBeGreaterThan(0)
      expect(value.length).toBeGreaterThan(0)
      expect(zh[key]!.length).toBeGreaterThan(0)
    }
    for (const key of [
      "tab.title",
      "command.open",
      "panel.title",
      "refresh",
      "loading",
      "unavailable",
      "signedOut",
      "noGo",
      "stale",
      "limited",
      "resets.now",
      "resets.in",
      "meter.used",
    ]) {
      expect(en[key]).toBeDefined()
    }
  })

  const bundlePath = join(root, "gui/init.js")
  if (existsSync(bundlePath)) {
    test("built gui/init.js exports the plugin window half directly", () => {
      const code = readFileSync(bundlePath, "utf8")
      expect(code).toContain('require("@opencode/plugin")')
      expect(code).toContain('require("@opencode/ui")')
      expect(code).not.toContain("solid-js")

      const module = { exports: {} as Record<string, unknown> }
      const fakeRequire = (id: string) => {
        if (id === "@opencode/plugin") {
          return { contract: "1.21", defineWindow: (setup: unknown) => ({ half: "window", setup }) }
        }
        if (id === "@opencode/ui") return {}
        throw new Error(`Unexpected runtime import: ${id}`)
      }
      new Function("require", "module", "exports", code)(fakeRequire, module, module.exports)
      expect(module.exports.half).toBe("window")
      expect(typeof module.exports.setup).toBe("function")
    })
  }
})
