import fs from "node:fs/promises"
import path from "node:path"
import { isDeepStrictEqual } from "node:util"
import {
  expandFiles,
  hasFlag,
  manifestFor,
  readBuildInfo,
  rootDir,
  selectedTargets,
} from "./common.mjs"
import { writeArchive, writeZip, zipFiles } from "./zip.mjs"

const sourcePaths = [
  "background.ts",
  "content.ts",
  "foreground.tsx",
  "popup.html",
  "manifest.json",
  "manifests",
  "safari.config.json",
  "docs/deployment.md",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "jest.config.ts",
  "eslint.config.mjs",
  "talisman.d.ts",
  "components",
  "hooks",
  "types",
  "util",
  "images",
  "scripts",
  "README.md",
  "LICENSE",
  "CHANGES.md",
]

const args = process.argv.slice(2)
if (hasFlag(args, "help")) {
  console.log("Usage: node scripts/package.mjs [--target chrome|firefox|safari|all]")
} else {
  try {
    for (const target of selectedTargets(args)) {
      const manifest = await manifestFor(target)
      const sourceDir = path.join(rootDir, "dist", target)
      let buildInfo
      try {
        buildInfo = await readBuildInfo(target)
      } catch {
        throw new Error(
          `No build metadata for ${target}. Run npm run release:${target} before packaging.`,
        )
      }
      if (
        buildInfo.target !== target ||
        buildInfo.mode !== "release" ||
        buildInfo.version !== manifest.version
      ) {
        throw new Error(
          `dist/${target} is not a current release build. Run npm run release:${target} before packaging.`,
        )
      }
      const builtManifestPath = path.join(sourceDir, "manifest.json")
      await fs.access(builtManifestPath)
      const builtManifest = JSON.parse(await fs.readFile(builtManifestPath, "utf8"))
      if (!isDeepStrictEqual(builtManifest, manifest)) {
        throw new Error(
          `dist/${target}/manifest.json is stale. Run the release build for ${target} before packaging.`,
        )
      }
      const destination = path.join(
        rootDir,
        "artifacts",
        `amanuensis-${target}-${manifest.version}.zip`,
      )
      await writeZip(sourceDir, destination)
      console.log(`Packaged ${target}: ${path.relative(rootDir, destination)}`)

      if (target === "firefox") {
        // AMO requests source when a release contains minified code.
        const files = await expandFiles(sourcePaths)
        const sourceDestination = path.join(
          rootDir,
          "artifacts",
          `amanuensis-firefox-${manifest.version}-source.zip`,
        )
        await writeArchive(await zipFiles(rootDir, files), sourceDestination)
        console.log(`Packaged Firefox source: ${path.relative(rootDir, sourceDestination)}`)
      }
    }
  } catch (error) {
    console.error("Packaging failed:", error)
    process.exitCode = 1
  }
}
