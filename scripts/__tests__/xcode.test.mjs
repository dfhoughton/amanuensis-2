import assert from "node:assert/strict"
import test from "node:test"
import { replaceMacosDeploymentTarget } from "../xcode.mjs"

test("modern Xcode projects use the configured target at every level", () => {
  const contents = `{
    "targets": [
      { "build-settings": { "MARKETING_VERSION": "2.2.0" } },
      { "build-settings": { "MACOSX_DEPLOYMENT_TARGET": "12.0" } },
    ],
    "build-settings": { "MACOSX_DEPLOYMENT_TARGET": "27.2" },
  }`
  const updated = replaceMacosDeploymentTarget(contents, "15.0")
  assert.equal((updated.match(/"MACOSX_DEPLOYMENT_TARGET": "15.0"/g) ?? []).length, 2)
  assert(!updated.includes('"27.2"'))
  assert(!updated.includes('"12.0"'))
  assert(updated.includes('"MARKETING_VERSION": "2.2.0"'))
})

test("classic Xcode projects retain their syntax", () => {
  const updated = replaceMacosDeploymentTarget(
    "MACOSX_DEPLOYMENT_TARGET = 27.2;\nMARKETING_VERSION = 2.2.0;",
    "15.0",
  )
  assert.equal(
    updated,
    "MACOSX_DEPLOYMENT_TARGET = 15.0;\nMARKETING_VERSION = 2.2.0;",
  )
})

test("invalid or missing deployment targets are rejected", () => {
  assert.throws(
    () => replaceMacosDeploymentTarget("MACOSX_DEPLOYMENT_TARGET = 27.2;", "latest"),
    /Invalid macOS deployment target/,
  )
  assert.throws(
    () => replaceMacosDeploymentTarget("MARKETING_VERSION = 2.2.0;", "15.0"),
    /No MACOSX_DEPLOYMENT_TARGET/,
  )
})
