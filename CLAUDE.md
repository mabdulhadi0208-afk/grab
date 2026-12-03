# Grab: standing rules

- No emojis anywhere in the app.
- Every full release (a `package.json` version bump) rewrites `WHATS_NEW` in `src/ui/app.js` with only that version's changes.
- Tests: `npm test` (unit, sounds, live UI) and `xvfb-run -a npx electron scripts/ui-test.js --no-sandbox`.

## Live UI updates (2.4)

Screens ship like a website deploy: the moment they are pushed, with no build, no Apple notarization and no restart.

- **How a UI-only change ships:** change files under `src/ui/` and push to `main`. No version bump, and no `WHATS_NEW`
  rewrite: the What's new rule applies to full releases only. `.github/workflows/live-ui.yml` runs
  `scripts/liveui-test.js`, packs the interface with `scripts/liveui-pack.js` (`ui-<n>.zip` plus `manifest.json`: `n` =
  the workflow run number, `sha256`, `size`, `minShell`, `appVersion`, `files`) and uploads the zip, then the manifest,
  to the rolling prerelease `ui-live` (never Latest: the updater reads releases/latest). Note: build.yml still runs on
  every push to `main` (its paths-ignore only skips docs), so a UI push also rebuilds and republishes the current
  version's release; users see no update prompt from that (same version).
- It only publishes when everything changed since the tag of the current `package.json` version (`v<version>`) is live
  interface, docs, scripts or workflows (`--base-check`, `HARMLESS` in `src/uiapi.js`). If `src/main.js`, the preload,
  any other `src/*.js`, `build/` or `package.json` changed too, or the version is not released yet, it skips and the
  change ships with the next full release.
- **Never live:** `src/main.js`, `src/preload.js`, the installers (`src/mac.js`, `src/win.js`), the updater, every other
  main-process module, `build/` and anything that is not an interface file type (`src/liveui.js` `safeEntry`).
- **The interface API:** `UI_API` in `src/uiapi.js` (the manifest's `minShell`). Bump it whenever the preload's calls or
  events change, or what main answers on them changes in a way the screens rely on, and update `PRELOAD_SHA256`
  (`sha256sum src/preload.js`); `scripts/liveui-test.js` fails until you do. A bundle with a higher `minShell` only goes
  to apps that have the new preload; a bundle built for an older version than the app is ignored.
- **App side:** `src/liveui.js` (the client: manifest with If-None-Match, size + sha256 + exact file list + CRC, atomic
  unpack to `userData/ui/<n>`, the last 2 kept) and the "live interface" block in `src/main.js`. It asks 5 s after the
  window first loads, every 10 minutes (unref'd), and when Grab is activated or focused (at most once per 2 minutes).
- **Apply rule:** a closed window opens on the new interface. Otherwise main polls `window.__liveState()` (app.js) every
  15 s and reloads the window only when nothing is in progress (no download, install or update queued or running, no
  sheet, dialog or restart card open, no self-update in progress, nothing typed) and, if the window is visible, after 60 s
  without input; it comes back on the same screen (`route` query: view, search, pack and scroll) with no intro and no
  App Management sheet (`live=1`).
- **Safety:** a load of a live bundle that fails, crashes, or throws an uncaught error in its first 10 s is a strike; two
  strikes mark it bad (`userData/ui/live.json`) and the window reloads on the built-in interface. Settings shows
  "Interface n (live)", Use the built-in interface (and back) and the privacy line.
- **No network in tests or dev runs:** only an unpackaged build reads `GRAB_LIVEUI_BASE`, `GRAB_LIVEUI_IDLE_MS`,
  `GRAB_LIVEUI_POLL_MS`. `scripts/liveui-test.js` (fake ui-live server) and `scripts/liveui-e2e-run.js` (the real app)
  are in `npm test`.
