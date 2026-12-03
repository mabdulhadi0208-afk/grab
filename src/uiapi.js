// The interface API: what a live interface bundle (src/liveui.js) may rely on in Grab's preload and main process.
// Bump UI_API whenever the preload's calls or events change (src/preload.js), or what the main process answers on them
// changes in a way the screens rely on; a live bundle built after the bump then only goes to apps that have it (its
// minShell). PRELOAD_SHA256 is the preload this UI_API was set for: scripts/liveui-test.js fails when src/preload.js
// changes without updating both (bump UI_API, then: sha256sum src/preload.js).
module.exports = {
  UI_API: 1,   // 1 (2.4.0): the first live interface; liveUI / liveUIBuiltIn for Settings
  PRELOAD_SHA256: '512c6139436a5ccd18dbacbfe1d15bc5226e1993fa4f45f4c8bc1523d281a9b1',
  // what a live bundle carries: the window's page, styles, scripts and fonts (src/ui). Never src/main.js, the preload,
  // the installers (src/mac.js, src/win.js), the updater or anything else the main process runs.
  LIVE_PATHS: ['src/ui'],
  EXCLUDE: [],
  FROZEN: [],
  // changes that never ship to users (tools, tests, docs, workflows), so they do not hold a live interface back
  HARMLESS: [/^scripts\//, /^docs\//, /^\.github\//, /^\.gitignore$/],
  REQUIRED: ['src/ui/index.html', 'src/ui/app.js', 'src/ui/app.css', 'src/ui/jelly.js', 'src/ui/uisounds.js'],
  REPO: 'mabdulhadi0208-afk/grab',
};
