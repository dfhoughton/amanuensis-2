# Cross-browser development and deployment

Amanuensis uses one TypeScript/React codebase and produces separate Chrome, Firefox, and Safari (macOS) packages. Store submission is deliberately manual: the npm scripts build and package artifacts, but never upload them or access store credentials.

## Targets and artifacts

| Target | Minimum / container | Background | Release artifact |
| --- | --- | --- | --- |
| Chrome | Chrome 148+ | MV3 service worker | `artifacts/amanuensis-chrome-<version>.zip` |
| Firefox | Firefox 140+ on desktop | MV3 event page (`background.scripts`) | `artifacts/amanuensis-firefox-<version>.zip` and `artifacts/amanuensis-firefox-<version>-source.zip` |
| Safari | macOS 15.0+ app containing a Safari web extension | Non-persistent background scripts | `artifacts/amanuensis-safari-<version>.zip` is converter input, **not** an App Store package |

Firefox's manifest also declares Firefox for Android 142+ because Mozilla validates that separately. Android has not been tested; select desktop only in AMO until an Android test pass is performed.

Chrome 148 is required for the native `browser.*` namespace and promise-returning `runtime.onMessage` listeners. Raising `minimum_chrome_version` prevents older Chrome installations from receiving updates, so treat any future increase as a staged-rollout decision.

## Source layout

- `manifest.json` contains shared manifest fields and the version used for artifacts.
- `manifests/chrome.json`, `manifests/firefox.json`, and `manifests/safari.json` contain target overrides. An override replaces a complete top-level key.
- `util/extension.ts` contains shared active-tab/messaging helpers. `util/locale.ts` contains locale detection: native `i18n.detectLanguage` is used where available, while Safari uses the bundled `franc` fallback. The fallback returns `und` when franc cannot identify the text, including very short input, and the existing manual language picker remains available. Keeping these modules separate avoids bundling the detector into the popup.
- `scripts/build.mjs` creates `dist/<target>/`.
- `scripts/package.mjs` creates ZIPs in `artifacts/`; archive contents start at `manifest.json`, not at a containing directory.
- `scripts/safari.mjs` creates and refreshes the Safari Xcode container.
- `safari.config.json` contains the Safari app name, bundle identifier, project location, and minimum macOS deployment target.
- `safari/` contains the native Xcode project. Generated web resources under `Amanuensis Extension/Resources/` are ignored by Git and must be refreshed with `npm run safari:sync`.
- `assets/` contains store-listing screenshots. It is intentionally excluded from extension packages.

## Development builds

### Prerequisites

- Node.js and npm (verified with Node 26.15.1).
- Firefox validation is installed locally as `web-ext` (verified with 10.10.0).
- Safari packaging requires macOS and Xcode (verified with Xcode 27.3). The generated project uses Xcode 27's `project.xcproj` format; use a compatible Xcode or regenerate the project with the Xcode version you intend to support.

The repository currently has an ESLint 10 / `eslint-plugin-react` peer-dependency conflict. Install without changing unrelated dependency versions:

```sh
npm install --legacy-peer-deps
```

### Commands

```sh
npm run build:chrome       # dist/chrome, inline sourcemaps
npm run build:firefox      # dist/firefox, inline sourcemaps
npm run build:safari       # dist/safari, inline sourcemaps
npm run build:all          # all three development builds

npm run release:chrome     # minified Chrome build and ZIP
npm run release:firefox    # minified Firefox build, ZIP, and source ZIP
npm run release:safari     # minified Safari build and converter-input ZIP
npm run release:all        # all release artifacts
```

`npm run build` remains an alias for the Chrome development build. `npm run release-build` retains the old behavior of making a minified Chrome build without creating a ZIP. The package-only commands (`package:chrome`, `package:firefox`, `package:safari`, and `package:all`) reuse an existing **release** build after checking its build-mode metadata and verifying that its manifest matches the current source manifest. Development builds are rejected. Use the release commands for a clean release build, especially after source or version changes.

### Load a development build

**Chrome**

1. Open `chrome://extensions` in Chrome 148 or later.
2. Enable Developer mode.
3. Choose **Load unpacked** and select `dist/chrome`.

**Firefox**

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on**.
3. Select `dist/firefox/manifest.json`.
4. Run `npm run lint:firefox` after a release build. Validation must have zero errors; review every warning before submission.

**Safari**

```sh
npm run build:safari
npm run safari:sync
open safari/Amanuensis/Amanuensis.xcodeproj
```

Set the Apple Developer team and signing options in Xcode, run the app, then enable Amanuensis in Safari's Settings/Preferences under **Extensions**. A clean checkout needs `safari:sync` because generated web resources are not committed.

`safari:project` is only for initial project creation or deliberate regeneration. It reads `safari.config.json`. Do not use `npm run safari:project -- --force` unless you intend to replace the existing native project and its customizations.

## Release checklist

1. Review the intended branch and preserve unrelated work. Update `CHANGES.md`.
2. Bump the version and synchronize the manifest:

   ```sh
   npm version --no-git-tag-version X.Y.Z --legacy-peer-deps
   npm run version:sync
   ```

   Builds fail if `manifest.json`, `package.json`, and `package-lock.json` disagree. Store versions must always increase.
3. Run and record the results of:

   ```sh
   npm test
   npm run lint
   npm run typecheck
   npm audit
   npm run release:all
   npm run lint:firefox
   ```

   Do not describe a check as passing when it failed. Investigate new failures before submitting.
4. Inspect every ZIP with `unzip -l`. Confirm that `manifest.json` is at the root, the version is correct, release JS has no sourcemap, and no files from `assets/`, `node_modules/`, `dist/`, or `artifacts/` are included.
5. Smoke-test each target:
   - Capture a selected phrase and save a note.
   - Open the popup with no selection and use page search.
   - Open documentation and follow a citation link.
   - Confirm language detection, or manual assignment when the result is `und`.
   - Reload the browser/background context and confirm IndexedDB data persists.
   - Test the keyboard shortcut and popup/background/content messaging after navigation.
6. For Safari, run `npm run safari:sync`, complete the Xcode steps below, and test the signed app in Safari.
7. Submit each store package independently. Record the submitted version, build number, date, and review result.

## Chrome Web Store

1. Open the [Chrome Developer Dashboard](https://chrome.google.com/webstore/devconsole).
2. Select the existing Amanuensis item so the upload is recognized as an update.
3. Open **Package** and upload `artifacts/amanuensis-chrome-<version>.zip`.
4. Review **Store listing**, **Privacy**, **Distribution**, and **Test instructions**. Confirm the single-purpose description, permission justifications, and data-practice answers still match the code.
5. Submit for review. Use deferred publishing if a coordinated release is required, and note the dashboard's publication deadline.
6. After approval, publish and install the store version for a final smoke test. Use the dashboard's rollback process if a released build must be withdrawn.

Official guide: <https://developer.chrome.com/docs/webstore/publish>.

## Firefox Add-ons (AMO)

1. Open the [AMO Developer Hub](https://addons.mozilla.org/developers/) and select the existing Amanuensis add-on. Preserve the Gecko ID `amanuensis@dfhoughton.github.io`; changing it can make an update look like a different add-on. If the existing AMO listing uses another ID, correct `manifests/firefox.json` before building.
2. Choose **Upload New Version** and upload `artifacts/amanuensis-firefox-<version>.zip`.
3. Resolve all validator errors. Select desktop only until Firefox for Android has been tested.
4. When asked for source code, upload `artifacts/amanuensis-firefox-<version>-source.zip`. It contains the web-extension sources, lockfile, and build scripts, but no `node_modules`, generated bundles, store screenshots, or Safari project.
5. Complete the listing, support, license, privacy, and reviewer-note fields. Submit the version and monitor the review result.
6. Install the signed/listed version and run the smoke test again.

The manifest declares:

```json
"data_collection_permissions": { "required": ["none"] }
```

This is accurate only while note text, URLs, settings, and browsing activity remain local and are not transmitted. If analytics, crash reporting, synchronization, or any other transmission is added, update this declaration and every store privacy disclosure before release.

Official guides: <https://extensionworkshop.com/documentation/publish/submitting-an-add-on/> and <https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/>.

### Current validator warnings

The release build currently validates with zero errors and six warnings. Four `DANGEROUS_EVAL` warnings point to dependency code using `Function("return this")`; two `UNSAFE_VAR_ASSIGNMENT` warnings point to React DOM's `dangerouslySetInnerHTML` implementation. These are not new messaging APIs, but they must be reviewed rather than ignored. Development builds with inline sourcemaps can additionally exceed the validator's file-size limit; validate the release build.

## Safari and App Store Connect

### One-time account and project setup

- Join the [Apple Developer Program](https://developer.apple.com/programs/) and create the app record in [App Store Connect](https://appstoreconnect.apple.com/).
- Confirm that `com.github.dfhoughton.Amanuensis` and `com.github.dfhoughton.Amanuensis.Extension` match the intended App Store Connect identifiers. If different identifiers are required, change `safari.config.json` before initial project creation and update the existing targets in Xcode. Bundle identifier prefix matching is case-sensitive; `scripts/safari.mjs` validates it during create and sync.
- Set the team, signing certificate, app icon, display name, and privacy details in Xcode. The supported minimum is **macOS 15.0**, stored as `macosDeploymentTarget` in `safari.config.json`; project creation and every `safari:sync` apply it to all Xcode target levels so a converter's current-OS default cannot silently replace it. Changing that minimum is a support decision: test the oldest macOS/Safari combination you intend to ship before distribution.

Apple packaging guide: <https://developer.apple.com/documentation/safariservices/packaging-a-web-extension-for-safari>.

### Every Safari release

```sh
npm run release:safari
npm run safari:sync
open safari/Amanuensis/Amanuensis.xcodeproj
```

`safari:sync` refreshes generated resources, sets both targets' `MARKETING_VERSION` from `dist/safari/manifest.json`, and enforces `macosDeploymentTarget` from `safari.config.json` at every Xcode target level. In Xcode:

1. Confirm both bundle identifiers and signing teams.
2. Increment `CURRENT_PROJECT_VERSION` (the Apple build number) for both app and extension targets. Use a new, monotonically increasing build number for every upload; this is intentionally not inferred from the extension version.
3. Select **Product > Archive**.
4. Choose **Distribute App > App Store Connect > Upload**, then follow the signing and upload prompts.
5. In App Store Connect, select the uploaded build and complete export-compliance, privacy, and review information before submitting.

Do not upload `artifacts/amanuensis-safari-<version>.zip` as the app. It is only a portable copy of the web-extension input used by the converter/sync workflow.

An unsigned compile check is available on macOS:

```sh
xcodebuild \
  -project safari/Amanuensis/Amanuensis.xcodeproj \
  -scheme Amanuensis \
  -configuration Debug \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO \
  build
```

This checks the app and extension compile and link; it does not replace a signed run in Safari or App Store review.

## Credentials and future automation

No store credentials belong in `package.json`, scripts, documentation, or generated archives. `artifacts/` and generated Safari web resources are Git-ignored. If uploads are automated later, use a separate CI workflow with protected secrets, short-lived credentials where supported, and a manual approval step. Useful references are the Chrome publishing API documentation and `web-ext sign` documentation; neither is required for the manual process above.
