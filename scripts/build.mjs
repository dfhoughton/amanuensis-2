import fs from "node:fs/promises"
import path from "node:path"
import { buildScripts } from "./esbuild.config.mjs"
import {
  copyRuntimeFiles,
  hasFlag,
  manifestFor,
  option,
  rootDir,
  selectedTargets,
  writeBuildInfo,
  writeManifest,
} from "./common.mjs"

const args = process.argv.slice(2)

if (hasFlag(args, "help")) {
  console.log(`Usage: node scripts/build.mjs [--target chrome|firefox|safari|all] [--mode development|release]

Development builds include inline sourcemaps. Release builds minify and tree-shake.`)
} else {
  try {
    const mode = option(
      args,
      "mode",
      process.env.BUILD_ARG?.includes("--minify") ? "release" : "development",
    )
    if (!['development', 'release'].includes(mode)) {
      throw new Error(`Unknown mode "${mode}". Expected development or release.`)
    }
    const release = hasFlag(args, "release") || mode === "release"
    for (const target of selectedTargets(args)) {
      const outDir = path.join(rootDir, "dist", target)
      await fs.rm(
        path.join(rootDir, "dist", ".build-info", `${target}.json`),
        { force: true },
      )
      await fs.rm(outDir, { recursive: true, force: true })
      await fs.mkdir(outDir, { recursive: true })
      const manifest = await manifestFor(target)
      await writeManifest(outDir, manifest)
      await copyRuntimeFiles(outDir)
      await buildScripts({
        browser: target,
        outDir,
        release,
        sourcemap: release ? false : "inline",
      })
      await writeBuildInfo(
        target,
        release ? "release" : "development",
        manifest.version,
      )
      console.log(`Built ${target} (${release ? "release" : "development"}) in ${path.relative(rootDir, outDir)}`)
    }
  } catch (error) {
    console.error("Build failed:", error)
    process.exitCode = 1
  }
}
