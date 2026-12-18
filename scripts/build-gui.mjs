import { build } from "esbuild"
import { mkdir, readFile, stat } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const outfile = resolve(root, "gui/init.js")

await mkdir(dirname(outfile), { recursive: true })
await build({
  absWorkingDir: root,
  entryPoints: ["src/gui/init.ts"],
  outfile,
  bundle: true,
  format: "cjs",
  target: "es2021",
  platform: "neutral",
  external: ["@opencode/*", "@rune/*"],
  footer: { js: "module.exports = module.exports.default;" },
  logLevel: "silent",
})

const code = await readFile(outfile, "utf8")
const size = (await stat(outfile)).size
const maxSize = 2 * 1024 * 1024

if (size > maxSize) {
  throw new Error(`gui/init.js is ${size} bytes; the Desktop plugin loader caps files at ${maxSize} bytes`)
}
for (const marker of ['require("@opencode/plugin")', 'require("@opencode/ui")']) {
  if (!code.includes(marker)) {
    throw new Error(`gui/init.js is missing expected runtime import: ${marker}`)
  }
}
if (code.includes("solid-js")) {
  throw new Error("gui/init.js must not bundle the legacy SolidJS runtime")
}

// Verify the host's required CommonJS shape without loading the real host modules.
const module = { exports: {} }
const fakeRequire = (id) => {
  if (id === "@opencode/plugin") {
    return { contract: "1.21", defineWindow: (setup) => ({ half: "window", setup }) }
  }
  if (id === "@opencode/ui") return {}
  throw new Error(`Unexpected runtime import in gui/init.js: ${id}`)
}
new Function("require", "module", "exports", code)(fakeRequire, module, module.exports)
if (module.exports?.half !== "window" || typeof module.exports.setup !== "function") {
  throw new Error("gui/init.js must export the plugin.defineWindow(...) result directly from module.exports")
}
console.log(`gui/init.js built (${size} bytes)`)
