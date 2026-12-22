import fs from "node:fs/promises"
import path from "node:path"
import { zipSync } from "fflate"
import { listFiles } from "./common.mjs"

export async function zipFiles(directory, relativePaths) {
  const files = {}
  // Local midnight keeps DOS timestamps stable across runs and timezones.
  const mtime = new Date(1980, 0, 1, 0, 0, 0)
  for (const relative of relativePaths) {
    files[relative] = [
      await fs.readFile(path.join(directory, relative)),
      { mtime },
    ]
  }
  return zipSync(files, { level: 9 })
}

/** Zip the contents of a directory, with manifest.json at the archive root. */
export async function zipDirectory(directory) {
  return zipFiles(directory, await listFiles(directory))
}

export async function writeArchive(archive, destination) {
  await fs.mkdir(path.dirname(destination), { recursive: true })
  await fs.writeFile(destination, archive)
  return destination
}

export async function writeZip(directory, destination) {
  return writeArchive(await zipDirectory(directory), destination)
}
