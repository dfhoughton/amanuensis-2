import fs from "node:fs/promises"
import path from "node:path"
import { readJson, rootDir } from "./common.mjs"

try {
  const pkg = await readJson("package.json")
  const lock = await readJson("package-lock.json")
  if (
    lock.version !== pkg.version ||
    lock.packages?.[""]?.version !== pkg.version
  ) {
    throw new Error(
      "package-lock.json does not match package.json. Run `npm version --no-git-tag-version <version> --legacy-peer-deps` first.",
    )
  }

  const manifestPath = path.join(rootDir, "manifest.json")
  const manifest = await readJson("manifest.json")
  if (manifest.version !== pkg.version) {
    manifest.version = pkg.version
    await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
  }
  console.log(`Version synchronized to ${pkg.version}`)
} catch (error) {
  console.error("Version synchronization failed:", error)
  process.exitCode = 1
}
