'use strict';
// Live UI updates, end to end: the real main process (src/main.js) against a local HTTP server that stands in for the
// ui-live release, with a cached catalog and every other fetch refused (no network). A bad hash changes nothing; a good
// interface is downloaded and verified, and the window waits while a sheet is open or the person is using it, then
// reloads quietly once idle, back on the same screen; Settings says "Interface n (live)"; Use the built-in interface
// switches back and forth; a broken bundle is loaded once more, marked bad, and the window comes back on the built-in
// interface.
// Run: node scripts/liveui-e2e-run.js   (or: xvfb-run -a npx electron scripts/liveui-e2e.js --no-sandbox); log /tmp/grab-liveui.log
const electron = require('electron'), { app } = electron;
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), { execFileSync } = require('child_process');
const LOGF = '/tmp/grab-liveui.log'; try { fs.unlinkSync(LOGF); } catch {}
let fails = 0; const log = m => { console.log(m); fs.appendFileSync(LOGF, m + '\n'); };
const ok = (c, m) => { log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { try { const v = await fn(); if (v) return v; } catch {} await wait(100); } return null; };
const ROOT = path.join(__dirname, '..');
const Live = require('../src/liveui.js');
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'grab-liveui-'));
app.setPath('userData', prof); app.setPath('logs', path.join(prof, 'logs'));
app.on('window-all-closed', () => {});
// no network: a cached catalog (fresh, so it is never downloaded) and every net.fetch refused (the updater, icons)
const items = Array.from({ length: 1500 }, (_, i) => ({ id: 'Test.App' + i, name: 'Test App ' + i, ver: '1.0.' + i, moniker: 'testapp' + i }));
for (const f of ['catalog-win.json', 'catalog-mac.json']) fs.writeFileSync(path.join(prof, f), JSON.stringify({ v: 2, ts: Date.now(), items }));
electron.net.fetch = async () => { throw new Error('offline in the live UI test'); };
process.env.GRAB_LIVEUI_IDLE_MS = '1500';
process.env.GRAB_LIVEUI_POLL_MS = '250';

const PK = fs.mkdtempSync(path.join(os.tmpdir(), 'grab-live-pack-'));
function bundle(n, change) {
  const out = path.join(PK, String(n)); execFileSync(process.execPath, [path.join(ROOT, 'scripts/liveui-pack.js'), String(n), out], { stdio: 'ignore', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
  const m = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8')); const files = Live.readZip(fs.readFileSync(path.join(out, m.zip)));
  for (const [k, fn] of Object.entries(change)) files.set(k, Buffer.from(fn(files.get(k).toString('utf8'))));
  const zip = Live.writeZip([...files.entries()]); return { zip, manifest: { ...m, sha256: Live.sha256(zip), size: zip.length } };
}
let serve = {};
const live = http.createServer((req, res) => { const m = /\/releases\/download\/ui-live\/(.+)$/.exec(req.url); const b = m && serve[m[1]]; if (!b) { res.writeHead(404); return res.end(); } res.writeHead(200); res.end(b); });

setTimeout(() => { log('FAIL timed out'); app.exit(1); }, 170000);
live.listen(0, '127.0.0.1', () => {
  process.env.GRAB_LIVEUI_BASE = 'http://127.0.0.1:' + live.address().port;
  const M = require('../src/main.js');
  app.whenReady().then(async () => {
    try {
      const Lv = M.Live;
      ok(!!Lv && !Lv.info().live && Lv.info().network, 'the app starts on the built-in interface, with only the fake release to ask');
      const win = await until(() => M.win, 10000);
      const js = (c) => win.webContents.executeJavaScript(c);
      ok(!!(await until(() => js('typeof window.__liveState === "function" && !!document.querySelector(".nav-btn")'), 20000)), 'the window loads');
      ok(win.webContents.getURL().includes(encodeURI(path.join(ROOT, 'src/ui/index.html').replace(/\\/g, '/'))), 'from the built-in src/ui');
      await wait(1500);
      ok(!!(await until(() => js('window.__liveState().route.view === "discover"'))), 'the page tells main how idle it is and where it is (__liveState)');

      // a hash mismatch first: nothing changes
      const A = bundle(5, { 'src/ui/index.html': s => s.replace('<head>', '<head><meta name="live-test" content="5">'), 'src/ui/app.js': s => s + '\nwindow.__liveTest = 5;\n' });
      serve = { 'manifest.json': JSON.stringify({ ...A.manifest, sha256: '0'.repeat(64) }), 'ui-5.zip': A.zip };
      let res = await Lv.check('test'); ok(!res.ok && !Lv.info().live && !Lv.isStale(win), `a bundle that fails its hash changes nothing (${res.why})`);

      // the person is in Settings with the What's new sheet open: the new interface waits
      await js(`document.querySelector('.nav-btn[data-view="settings"]').click(); 1`); await wait(500);
      await js(`document.querySelector('[data-whatsnew]').click(); 1`); await wait(400);
      serve = { 'manifest.json': JSON.stringify(A.manifest), 'ui-5.zip': A.zip };
      res = await Lv.check('test'); ok(res.ok && Lv.info().n === 5 && fs.existsSync(path.join(prof, 'ui', '5', 'src', 'ui', 'index.html')), 'interface 5 is downloaded, verified and unpacked to userData/ui/5');
      ok(Lv.isStale(win), 'the window still runs the built-in interface');
      await wait(2500);
      ok(!/\/ui\/5\//.test(win.webContents.getURL()) && await js('window.__liveState().busy'), 'with a sheet open (busy) the window does not reload, even when idle');
      win.webContents.sendInputEvent({ type: 'mouseMove', x: 290, y: 300 }); await wait(50);
      await js(`document.querySelector('#dlg [data-dlg]').click(); 1`); await wait(200);
      for (let i = 0; i < 9; i++) { win.webContents.sendInputEvent({ type: 'mouseMove', x: 300 + i * 5, y: 300 }); await wait(300); }
      ok(!/\/ui\/5\//.test(win.webContents.getURL()), 'while the person keeps moving the pointer it does not reload');
      ok(!!(await until(() => /\/ui\/5\/src\/ui\/index\.html/.test(win.webContents.getURL()), 8000)), 'once idle, the window reloads quietly on interface 5');
      ok(!!(await until(() => js('!!document.querySelector(\'meta[name="live-test"][content="5"]\') && window.__liveTest === 5'))), 'the new page runs');
      ok(!!(await until(() => js('document.querySelector(".nav-btn.active") && document.querySelector(".nav-btn.active").dataset.view === "settings"'))), 'and comes back on the same screen (Settings)');
      ok(!(await js('!document.getElementById("dlg").hidden')), 'with no sheet popping up on its own after the reload');
      ok(!!(await until(() => js('document.fonts.check("16px Geist")'))), 'the fonts resolve from the bundle');
      ok(!!(await until(() => js('document.querySelector("#liverow b").textContent === "Interface 5 (live)" && !!document.querySelector("[data-live-builtin]")'))), 'Settings says "Interface 5 (live)" and offers the built-in interface');
      ok(!!(await until(() => js('/asks GitHub every few minutes for new screens; it sends nothing about you/.test(document.querySelector("#liverow span").textContent)'))), 'with the privacy line');
      // LIVEUI_SHOTS=<dir>: pictures of the Settings row, light and dark (for review)
      if (process.env.LIVEUI_SHOTS) {
        await js('document.getElementById("liverow").scrollIntoView({ block: "center" }); 1'); await wait(700);
        for (const t of ['light', 'dark']) { electron.nativeTheme.themeSource = t; await wait(900); fs.writeFileSync(path.join(process.env.LIVEUI_SHOTS, `grab-live-${t}.png`), (await win.webContents.capturePage()).toPNG()); }
        electron.nativeTheme.themeSource = 'system'; await wait(500);
      }

      // Use the built-in interface, then back
      await js(`document.querySelector('[data-live-builtin]').click(); 1`);
      ok(!!(await until(() => !/\/ui\/5\//.test(win.webContents.getURL()) && /src\/ui\/index\.html/.test(win.webContents.getURL()))), 'Use the built-in interface reloads the window from the app at once');
      ok(!!(await until(() => js('document.querySelector("#liverow b").textContent === "Built-in interface (chosen)" && !!document.querySelector("[data-live-on]")'))), 'back on Settings, which offers live interface updates again');
      await js(`document.querySelector('[data-live-on]').click(); 1`);
      ok(!!(await until(() => /\/ui\/5\//.test(win.webContents.getURL()) && Lv.info().live)), 'and live interface updates come back on');
      await until(() => js('!!document.querySelector(".nav-btn")'));

      // a broken bundle: the page throws on load. It is loaded once more, then marked bad; the built-in interface is back.
      const B = bundle(6, { 'src/ui/app.js': s => 'throw new Error("broken live bundle");\n' + s });
      serve = { 'manifest.json': JSON.stringify(B.manifest), 'ui-6.zip': B.zip };
      res = await Lv.check('test'); ok(res.ok && Lv.info().n === 6, 'a broken interface 6 downloads (its hash is fine)');
      ok(!!(await until(() => /\/ui\/6\//.test(win.webContents.getURL()), 8000)), 'the idle window reloads on it');
      ok(!!(await until(() => Lv.info().bad.includes(6), 12000)), 'its uncaught errors (two loads) mark it bad');
      ok(!Lv.info().live && Lv.root() === ROOT, 'the built-in interface is back');
      ok(!!(await until(() => !/\/ui\/6\//.test(win.webContents.getURL()) && js('typeof window.__liveState === "function" && !!document.querySelector(".nav-btn.active")'), 8000)), 'the window reloads on the built-in interface at once and draws');
      const st = JSON.parse(fs.readFileSync(path.join(prof, 'ui', 'live.json'), 'utf8'));
      ok(st.bad.includes(6) && st.active === 0, 'the bad mark is saved for the next launch');
      res = await Lv.check('again'); ok(!res.ok && (res.why === 'older' || res.why === 'unchanged'), 'the bad bundle is not taken again');
      const logText = fs.readFileSync(path.join(prof, 'logs', 'grab.log'), 'utf8');
      ok(/interface 6 marked bad/.test(logText) && /interface 5 is ready/.test(logText) && /reloading the window/.test(logText), 'the log tells the story');
    } catch (e) { ok(false, 'crashed: ' + (e.stack || e)); }
    live.close(); try { fs.rmSync(PK, { recursive: true, force: true }); } catch {}
    log(fails ? `LIVEUI FAIL ${fails}` : 'LIVEUI PASS');
    app.exit(fails ? 1 : 0);
  });
});
