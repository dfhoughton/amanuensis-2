/**
 * Replace every macOS deployment target in either Xcode project format.
 * Supporting both formats lets the sync command enforce the configured minimum
 * instead of silently retaining a converter's current-OS default.
 */
export function replaceMacosDeploymentTarget(contents, target) {
  if (!/^\d+(?:\.\d+){0,2}$/.test(target)) {
    throw new Error(`Invalid macOS deployment target: ${target}`)
  }
  const patterns = [
    /("MACOSX_DEPLOYMENT_TARGET"\s*:\s*")[^"]+(")/g,
    /(MACOSX_DEPLOYMENT_TARGET\s*=\s*)[^;]+(;)/g,
  ]
  let replacements = 0
  let updated = contents
  for (const pattern of patterns) {
    updated = updated.replace(pattern, (_match, prefix, suffix) => {
      replacements += 1
      return `${prefix}${target}${suffix}`
    })
  }
  if (replacements === 0) {
    throw new Error("No MACOSX_DEPLOYMENT_TARGET build settings found")
  }
  return updated
}
