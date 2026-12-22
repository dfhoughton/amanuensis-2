import assert from "node:assert/strict"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { strFromU8, unzipSync } from "fflate"
import { manifestFor, selectedTargets } from "../common.mjs"
import { zipDirectory } from "../zip.mjs"

test("each target receives only its own manifest settings", async () => {
  const chrome = await manifestFor("chrome")
  assert.equal(chrome.minimum_chrome_version, "148")
  assert.equal(chrome.background.service_worker, "background.js")
  assert.equal(chrome.background.scripts, undefined)

  const firefox = await manifestFor("firefox")
  assert.deepEqual(firefox.background.scripts, ["background.js"])
  assert.equal(firefox.background.service_worker, undefined)
  assert.equal(
    firefox.browser_specific_settings.gecko.id,
    "amanuensis@dfhoughton.github.io",
  )
  assert.deepEqual(
    firefox.browser_specific_settings.gecko.data_collection_permissions.required,
    ["none"],
  )
  assert.equal(firefox.browser_specific_settings.gecko.strict_min_version, "140.0")
  assert.equal(
    firefox.browser_specific_settings.gecko_android.strict_min_version,
    "142.0",
  )

  const safari = await manifestFor("safari")
  assert.deepEqual(safari.background.scripts, ["background.js"])
  assert.equal(safari.background.service_worker, undefined)
  assert.equal(safari.background.type, undefined)
  assert.equal(safari.browser_specific_settings, undefined)
})

test("target selection supports all and rejects unknown browsers", () => {
  assert.deepEqual(selectedTargets(["--target", "all"]), [
    "chrome",
    "firefox",
    "safari",
  ])
  assert.deepEqual(selectedTargets(["--target=firefox"]), ["firefox"])
  assert.throws(() => selectedTargets(["--target", "edge"]), /Unknown target/)
})

test("ZIP archives contain files at the root and omit .DS_Store", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "amanuensis-zip-"))
  t.after(() => fs.rm(directory, { recursive: true, force: true }))
  await fs.mkdir(path.join(directory, "images"))
  await fs.writeFile(path.join(directory, "manifest.json"), '{"version":"2.2.0"}')
  await fs.writeFile(path.join(directory, "images", "icon.png"), "icon")
  await fs.writeFile(path.join(directory, ".DS_Store"), "ignored")

  const first = await zipDirectory(directory)
  const second = await zipDirectory(directory)
  assert.deepEqual(first, second, "identical inputs must produce identical ZIP bytes")
  const archive = unzipSync(first)
  assert.deepEqual(Object.keys(archive).sort(), [
    "images/icon.png",
    "manifest.json",
  ])
  assert.equal(strFromU8(archive["manifest.json"]), '{"version":"2.2.0"}')
})
