import * as esbuild from "esbuild"
import { transformAsync } from "@babel/core"
import reactCompiler from "babel-plugin-react-compiler"
import * as fs from "fs"
import * as path from "path"
import { fileURLToPath } from "url"

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

// Safari and Firefox do not need Chrome's newest language target. The
// extension's minimum browser versions are documented in docs/deployment.md.
export const targetByBrowser = {
  chrome: "es2024",
  firefox: "es2022",
  safari: "es2022",
}

/** Integrate React Compiler before esbuild bundles TSX entry points. */
function reactCompilerPlugin(development) {
  return {
    name: "react-compiler",
    setup(build) {
      build.onLoad({ filter: /\.(tsx|jsx)$/ }, async (args) => {
        const source = await fs.promises.readFile(args.path, "utf8")
        try {
          const result = await transformAsync(source, {
            filename: args.path,
            presets: [
              ["@babel/preset-typescript", {
                isTSX: true,
                allExtensions: true,
              }],
              ["@babel/preset-react", {
                runtime: "automatic",
                development,
              }],
            ],
            plugins: [reactCompiler],
            sourceMaps: true,
          })
          if (!result?.code) return { contents: source, loader: "tsx" }
          return { contents: result.code, loader: "js" }
        } catch (error) {
          console.warn(`React Compiler failed for ${args.path}:`, error.message)
          return { contents: source, loader: "tsx" }
        }
      })
    },
  }
}

/** Build the three extension entry points into one target directory. */
export async function buildScripts({
  browser = "chrome",
  outDir,
  release = false,
  sourcemap = release ? false : "inline",
}) {
  if (!outDir) throw new Error("outDir is required")
  const commonConfig = {
    bundle: true,
    platform: "browser",
    target: targetByBrowser[browser] ?? "es2022",
    minify: release,
    sourcemap,
    treeShaking: release,
    plugins: [reactCompilerPlugin(!release)],
  }
  const entries = {
    content: "content.ts",
    background: "background.ts",
    foreground: "foreground.tsx",
  }

  await Promise.all(
    Object.entries(entries).map(([name, entry]) =>
      esbuild.build({
        ...commonConfig,
        entryPoints: [path.join(rootDir, entry)],
        outfile: path.join(outDir, `${name}.js`),
      })
    ),
  )
}

// Keep the old direct `node scripts/esbuild.config.mjs` invocation useful for
// developers who used it before the target-aware build script was introduced.
const isMain = process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const buildArg = process.env.BUILD_ARG ?? ""
  const release = buildArg.includes("--minify")
  buildScripts({
    browser: "chrome",
    outDir: path.join(rootDir, "dist"),
    release,
    sourcemap: buildArg.includes("--sourcemap") ? "inline" : false,
  }).catch((error) => {
    console.error("Build failed:", error)
    process.exitCode = 1
  })
}
