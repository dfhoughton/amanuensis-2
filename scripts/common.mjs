import fs from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
)
export const targets = ["chrome", "firefox", "safari"]

// Store listing images live in assets/ and must not be shipped in the extension.
// Add runtime files here deliberately when the extension starts needing them.
export const runtimeFiles = ["popup.html"]
export const runtimeDirectories = ["images"]

export function option(args, name, fallback) {
  const prefix = `--${name}=`
  const inline = args.find((arg) => arg.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback
}

export function hasFlag(args, name) {
  return args.includes(`--${name}`)
}

export function selectedTargets(args) {
  const value = option(args, "target", "chrome")
  if (value === "all") return targets
  if (!targets.includes(value)) {
    throw new Error(`Unknown target "${value}". Expected ${targets.join(", ")}, or all.`)
  }
  return [value]
}

export async function readJson(relativePath) {
  return JSON.parse(
    await fs.readFile(path.join(rootDir, relativePath), "utf8"),
  )
}

/** Manifest overrides replace top-level keys; shared keys stay in manifest.json. */
export async function manifestFor(target) {
  if (!targets.includes(target)) throw new Error(`Unknown target: ${target}`)
  const base = await readJson("manifest.json")
  const override = await readJson(`manifests/${target}.json`)
  const pkg = await readJson("package.json")
  const lock = await readJson("package-lock.json")
  if (
    base.version !== pkg.version ||
    lock.version !== pkg.version ||
    lock.packages?.[""]?.version !== pkg.version
  ) {
    throw new Error(
      `Version mismatch: manifest.json is ${base.version}, package.json is ${pkg.version}, ` +
        `package-lock.json is ${lock.version}. Run npm version and npm run version:sync before building.`,
    )
  }
  return { ...base, ...override }
}

export async function listFiles(directory) {
  const files = []
  async function walk(current, relative = "") {
    const entries = await fs.readdir(current, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.name === ".DS_Store") continue
      const childRelative = relative ? `${relative}/${entry.name}` : entry.name
      const child = path.join(current, entry.name)
      if (entry.isDirectory()) await walk(child, childRelative)
      else files.push(childRelative)
    }
  }
  await walk(directory)
  return files.sort()
}

export async function expandFiles(relativePaths) {
  const files = []
  for (const relative of relativePaths) {
    const absolute = path.join(rootDir, relative)
    const stat = await fs.stat(absolute)
    if (stat.isDirectory()) {
      for (const child of await listFiles(absolute)) {
        files.push(`${relative}/${child}`)
      }
    } else {
      files.push(relative)
    }
  }
  return [...new Set(files)].sort()
}

export async function copyRuntimeFiles(outDir) {
  await fs.mkdir(outDir, { recursive: true })
  for (const relative of runtimeFiles) {
    await fs.copyFile(
      path.join(rootDir, relative),
      path.join(outDir, relative),
    )
  }
  for (const directory of runtimeDirectories) {
    const source = path.join(rootDir, directory)
    for (const relative of await listFiles(source)) {
      const destination = path.join(outDir, directory, relative)
      await fs.mkdir(path.dirname(destination), { recursive: true })
      await fs.copyFile(path.join(source, relative), destination)
    }
  }
}

export async function writeManifest(outDir, manifest) {
  await fs.writeFile(
    path.join(outDir, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  )
}

function buildInfoPath(target) {
  return path.join(rootDir, "dist", ".build-info", `${target}.json`)
}

export async function writeBuildInfo(target, mode, version) {
  const destination = buildInfoPath(target)
  await fs.mkdir(path.dirname(destination), { recursive: true })
  await fs.writeFile(
    destination,
    `${JSON.stringify({ target, mode, version }, null, 2)}\n`,
  )
}

export async function readBuildInfo(target) {
  return JSON.parse(await fs.readFile(buildInfoPath(target), "utf8"))
}
