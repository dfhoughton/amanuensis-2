import fs from "node:fs/promises"
import path from "node:path"
import { spawnSync } from "node:child_process"
import {
  hasFlag,
  listFiles,
  readJson,
  rootDir,
} from "./common.mjs"
import { writeArchive, zipDirectory } from "./zip.mjs"
import { replaceMacosDeploymentTarget } from "./xcode.mjs"

const args = process.argv.slice(2)
const command = args[0]

async function exists(pathname) {
  try {
    await fs.access(pathname)
    return true
  } catch {
    return false
  }
}

async function config() {
  const value = await readJson("safari.config.json")
  return {
    ...value,
    projectRoot: path.join(rootDir, value.projectLocation),
    sourceDir: path.join(rootDir, "dist", "safari"),
  }
}

function runConverter(sourceDir, projectRoot, value, force) {
  if (process.platform !== "darwin") {
    throw new Error("Safari project creation requires macOS and Xcode.")
  }
  const converterArgs = [
    "safari-web-extension-converter",
    sourceDir,
    "--project-location", projectRoot,
    "--app-name", value.appName,
    "--bundle-identifier", value.bundleIdentifier,
    "--macos-only",
    "--swift",
    "--copy-resources",
    "--no-open",
    "--no-prompt",
  ]
  if (force) converterArgs.push("--force")
  const result = spawnSync("xcrun", converterArgs, {
    cwd: rootDir,
    stdio: "inherit",
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`safari-web-extension-converter exited with ${result.status}`)
  }
}

async function xcodeProjectFile(value) {
  const projectDirectory = path.join(
    value.projectRoot,
    value.appName,
    `${value.appName}.xcodeproj`,
  )
  const modernProject = path.join(projectDirectory, "project.xcproj")
  const classicProject = path.join(projectDirectory, "project.pbxproj")
  const projectFile = await exists(modernProject) ? modernProject : classicProject
  if (!await exists(projectFile)) {
    throw new Error(`Xcode project not found at ${projectDirectory}`)
  }
  return projectFile
}

async function validateBundleIdentifiers(value) {
  const projectFile = await xcodeProjectFile(value)
  const contents = await fs.readFile(projectFile, "utf8")
  const patterns = [
    /"PRODUCT_BUNDLE_IDENTIFIER"\s*:\s*"([^"]+)"/g,
    /PRODUCT_BUNDLE_IDENTIFIER\s*=\s*"?([^";\n]+)"?\s*;/g,
  ]
  const identifiers = patterns.flatMap((pattern) =>
    [...contents.matchAll(pattern)].map((match) => match[1].trim()),
  )
  const appIdentifier = identifiers.find(
    (identifier) => identifier === value.bundleIdentifier,
  )
  const extensionIdentifier = identifiers.find((identifier) =>
    identifier.toLowerCase().endsWith(".extension"),
  )
  if (
    !appIdentifier ||
    !extensionIdentifier ||
    !extensionIdentifier.startsWith(`${appIdentifier}.`)
  ) {
    throw new Error(
      `Safari bundle identifiers must be case-sensitive and prefixed. ` +
        `Configured ${value.bundleIdentifier}; found ${identifiers.join(", ") || "none"}.`,
    )
  }
}

async function syncDeploymentTarget(value) {
  const target = value.macosDeploymentTarget
  if (!target) {
    throw new Error(
      "safari.config.json must set macosDeploymentTarget (for example, 15.0).",
    )
  }
  const projectFile = await xcodeProjectFile(value)
  const contents = await fs.readFile(projectFile, "utf8")
  const updated = replaceMacosDeploymentTarget(contents, target)
  if (updated !== contents) await fs.writeFile(projectFile, updated)
}

async function syncMarketingVersion(value) {
  const projectFile = await xcodeProjectFile(value)
  const manifest = await readJson("dist/safari/manifest.json")
  const contents = await fs.readFile(projectFile, "utf8")
  const updated = contents
    .replace(
      /("MARKETING_VERSION"\s*:\s*")[^"]+(")/g,
      `$1${manifest.version}$2`,
    )
    .replace(
      /(MARKETING_VERSION\s*=\s*)[^;]+;/g,
      `$1${manifest.version};`,
    )
  if (updated !== contents) await fs.writeFile(projectFile, updated)
}

async function create() {
  const value = await config()
  if (!await exists(path.join(value.sourceDir, "manifest.json"))) {
    throw new Error("Build Safari first with `npm run build:safari`.")
  }
  if (await exists(value.projectRoot) && !hasFlag(args, "force")) {
    throw new Error(`${value.projectRoot} already exists. Use --force only if you intend to replace it.`)
  }
  runConverter(value.sourceDir, value.projectRoot, value, hasFlag(args, "force"))
  await validateBundleIdentifiers(value)
  await syncDeploymentTarget(value)
  await syncMarketingVersion(value)
  console.log(`Created Safari project in ${path.relative(rootDir, value.projectRoot)}`)
  console.log("Set your Apple Developer team and signing options in Xcode before archiving.")
}

async function sync() {
  const value = await config()
  await validateBundleIdentifiers(value)
  const resources = path.join(
    value.projectRoot,
    value.appName,
    `${value.appName} Extension`,
    "Resources",
  )
  if (!await exists(path.join(value.sourceDir, "manifest.json"))) {
    throw new Error("Build Safari first with `npm run build:safari`.")
  }
  await syncDeploymentTarget(value)
  await syncMarketingVersion(value)

  // This directory is generated by safari-web-extension-converter. Native
  // app files and the Xcode project live outside it and are left untouched.
  // It is Git-ignored, so a clean checkout legitimately has no directory yet.
  const existingFiles = await exists(resources) ? await listFiles(resources) : []
  const auxiliaryZips = existingFiles.filter(
    (relative) => relative.endsWith(".zip") && !relative.includes("/"),
  )
  await fs.rm(resources, { recursive: true, force: true })
  await fs.mkdir(resources, { recursive: true })
  for (const relative of await listFiles(value.sourceDir)) {
    const destination = path.join(resources, relative)
    await fs.mkdir(path.dirname(destination), { recursive: true })
    await fs.copyFile(path.join(value.sourceDir, relative), destination)
  }

  // Some converter versions include an auxiliary ZIP. Refresh only ZIPs that
  // were already present; do not add unreferenced files to the Xcode target.
  for (const zipName of auxiliaryZips) {
    await writeArchive(
      await zipDirectory(value.sourceDir),
      path.join(resources, zipName),
    )
  }
  console.log(`Refreshed Safari extension resources from ${path.relative(rootDir, value.sourceDir)}`)
}

try {
  if (command === "create") await create()
  else if (command === "sync") await sync()
  else if (command === "validate") await validateBundleIdentifiers(await config())
  else {
    console.log("Usage: node scripts/safari.mjs create [--force] | sync | validate")
  }
} catch (error) {
  console.error("Safari packaging failed:", error)
  process.exitCode = 1
}
