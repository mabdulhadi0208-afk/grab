'use strict';
// UI checks with sample data (scripts/demo-preload.js), light and dark:
//  1. the flow hover never hides a label: on every screen, every flow control is hovered (DevTools protocol), and its
//     label, icons and key caps must contrast at least 3:1 with the colour that flowed in (faint tints are skipped);
//     2.2.1 (the Koi giant-disc bug): at full fill, no painted fill escapes the control's own rounded box (a pixel diff
//     outside it, with the fill and with only that fill hidden; a probe button without clipping must fail it);
//  2. the 2.2 quality-of-life features behave: right-click menu, Undo, shortcut sheet, recent searches, sort, filters,
//     dropping a link, Enter opening the first visible result, the update row in Settings, no console errors.
// Run: xvfb-run -a npx electron scripts/ui-test.js --no-sandbox   (prints PASS/FAIL lines, exits 1 on any FAIL)
const { app, BrowserWindow, ipcMain, nativeTheme } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'grab-ui-')));
app.on('window-all-closed', () => {});
ipcMain.handle('appearance', (_e, m) => { nativeTheme.themeSource = m; });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const FLOW = '.btn, .chip, .seg-b, .nav-btn, .clear, .ctx-i, .lnk-b';

const PROBE = `(() => {
  const cv = document.createElement('canvas').getContext('2d');
  window.__rgba = c => { const m = String(c).match(/^color\\(srgb ([\\d.e-]+) ([\\d.e-]+) ([\\d.e-]+)(?: \\/ ([\\d.]+))?\\)/); if (m) return [m[1] * 255, m[2] * 255, m[3] * 255, m[4] === undefined ? 1 : +m[4]];
    const n = String(c).match(/rgba?\\(([^)]+)\\)/); if (n) { const p = n[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
    cv.fillStyle = '#000'; cv.fillStyle = c; const h = cv.fillStyle; if (h[0] === '#') return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 1]; return window.__rgba(h); };
  window.__lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  window.__cr = (a, b) => { const x = __lum(a), y = __lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  if (!document.getElementById('__still')) { const s = document.createElement('style'); s.id = '__still'; s.textContent = 'html:root body *, html:root body *::before, html:root body *::after { transition-duration: 0s !important; transition-delay: 0s !important; animation-duration: 0s !important; animation-delay: 0s !important; }'; document.head.appendChild(s); }
  return true; })()`;
const CHECK = (i) => `(() => {
  const e = document.querySelector('[data-fi="${i}"]'); if (!e) return null;
  const f = __rgba(getComputedStyle(e, '::before').backgroundColor); if (f[3] < .5) return { skip: true };
  const name = '.' + String(e.className).trim().split(/\\s+/).join('.') + ' "' + (e.textContent || e.title || '').trim().slice(0, 24) + '"';
  const bad = [];
  const look = (el, what) => { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
    const c = __rgba(cs.color); if (c[3] < .3) return;
    let bg = f; for (let n = el; n && n !== e; n = n.parentElement) { const b = __rgba(getComputedStyle(n).backgroundColor); if (b[3] >= .5) { bg = b; break; } } // a badge sits on its own fill
    const cr = __cr(c, bg); if (cr < 3) bad.push(what + ' ' + cr.toFixed(2)); };
  if ([...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) look(e, 'label');
  e.querySelectorAll('span, b, kbd, svg, small, em, i').forEach(k => { if (k.closest('svg') && k.tagName.toLowerCase() !== 'svg') return; if (k.classList.contains('fill')) return; if (k.tagName.toLowerCase() === 'svg' || [...k.childNodes].some(n => n.nodeType === 3 && n.data.trim())) look(k, k.tagName.toLowerCase()); });
  return { name, bad }; })()`;

// is a point inside a rounded box (with a small antialiasing margin)
const inside = (b, px, py, tol = 1.5) => {
  const x = px - b.x, y = py - b.y;
  if (x < -tol || y < -tol || x > b.w + tol || y > b.h + tol) return false;
  const corner = (cx, cy, r) => Math.hypot(x - cx, y - cy) <= r + tol, [tl, tr, br, bl] = b.rr;
  if (x < tl && y < tl) return corner(tl, tl, tl);
  if (x > b.w - tr && y < tr) return corner(b.w - tr, tr, tr);
  if (x > b.w - br && y > b.h - br) return corner(b.w - br, b.h - br, br);
  if (x < bl && y > b.h - bl) return corner(bl, b.h - bl, bl);
  return true;
};
const BOX = (sel) => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e), m = Math.min(r.width, r.height);
  const rad = v => { const f = String(v).split(' ')[0], n = parseFloat(f) || 0; return Math.min(m / 2, /%$/.test(f) ? n / 100 * m : n); };
  return { x: r.left, y: r.top, w: r.width, h: r.height, rr: [rad(cs.borderTopLeftRadius), rad(cs.borderTopRightRadius), rad(cs.borderBottomRightRadius), rad(cs.borderBottomLeftRadius)] }; })()`;
// pixels of this control's fill painted outside its rounded box: with the fill (A), with only this fill hidden (B), with
// the fill again (A2); a pixel counts when A and A2 agree and both differ from B (a caret or spinner nearby is not a leak)
async function leak(w, sel) {
  const b = await w.webContents.executeJavaScript(BOX(sel)); if (!b) return 0;
  const [W, H] = w.getContentSize(), pad = 40;
  const x0 = Math.max(0, Math.floor(b.x - pad)), y0 = Math.max(0, Math.floor(b.y - pad));
  const rect = { x: x0, y: y0, width: Math.min(W, Math.ceil(b.x + b.w + pad)) - x0, height: Math.min(H, Math.ceil(b.y + b.h + pad)) - y0 };
  if (rect.width < 2 || rect.height < 2) return 0;
  const shot = async () => { await wait(40); return w.webContents.capturePage(rect); };
  const A = await shot();
  await w.webContents.executeJavaScript(`(() => { const s = document.createElement('style'); s.id = '__hide'; s.textContent = ${JSON.stringify(sel + '::before { visibility: hidden !important; }')}; document.head.appendChild(s); })()`);
  const B = await shot();
  await w.webContents.executeJavaScript(`document.getElementById('__hide') && document.getElementById('__hide').remove(); 1`);
  const A2 = await shot();
  const sz = A.getSize(); if (!sz.width || B.getSize().width !== sz.width || A2.getSize().width !== sz.width) return 0;
  const k = sz.width / rect.width, a = A.toBitmap(), bb = B.toBitmap(), a2 = A2.toBitmap();
  const diff = (p, q, i) => Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 30;
  let n = 0;
  for (let py = 0; py < sz.height; py++) for (let px = 0; px < sz.width; px++) {
    if (inside(b, rect.x + (px + .5) / k, rect.y + (py + .5) / k)) continue;
    const i = (py * sz.width + px) * 4; if (diff(a, bb, i) && diff(a2, bb, i) && !diff(a, a2, i)) n++;
  }
  return Math.round(n / (k * k));
}
let clipsChecked = 0;
async function audit(w, where) {
  const wc = w.webContents;
  await wc.executeJavaScript(PROBE);
  const n = await wc.executeJavaScript(`(() => { let i = 0; document.querySelectorAll('[data-fi]').forEach(x => x.removeAttribute('data-fi')); for (const e of document.querySelectorAll(${JSON.stringify(FLOW)})) { const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight) continue; e.setAttribute('data-fi', i++); } return i; })()`);
  const d = wc.debugger; if (!d.isAttached()) d.attach('1.3');
  await d.sendCommand('DOM.enable'); await d.sendCommand('CSS.enable');
  const { root } = await d.sendCommand('DOM.getDocument', { depth: -1 });
  const bad = []; let checked = 0;
  for (let i = 0; i < n; i++) {
    const { nodeId } = await d.sendCommand('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-fi="${i}"]` }); if (!nodeId) continue;
    await d.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] }); await wait(20);
    const r = await wc.executeJavaScript(CHECK(i)).catch(() => null);
    let px = 0; if (r && !r.skip) { px = await leak(w, `[data-fi="${i}"]`).catch(() => 0); clipsChecked++; }
    await d.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
    if (!r || r.skip) continue; checked++;
    if (r.bad.length) bad.push(r.name + ': ' + r.bad.join(', '));
    if (px > 6) bad.push(r.name + `: its fill paints ${px} px outside it`);
  }
  ok(!bad.length && checked > 0, `${where}: ${checked} flow fills checked, every label and icon contrasts with its fill, and every fill stays inside its control` + (bad.length ? '\n   ' + bad.join('\n   ') : ''));
}

async function open(theme, q = {}) {
  nativeTheme.themeSource = theme;
  const w = new BrowserWindow({ width: 1440, height: 900, show: true, webPreferences: { preload: path.join(__dirname, 'demo-preload.js'), contextIsolation: false, sandbox: false, backgroundThrottling: false } });
  const errs = [];
  w.webContents.on('console-message', (_e, level, msg) => { if (level >= 3 && !/Failed to load resource|ERR_|net::/.test(msg)) errs.push(msg); });
  const ready = new Promise(r => w.webContents.once('dom-ready', r));
  w.loadFile(path.join(__dirname, '..', 'src', 'ui', 'index.html'), { query: { theme, ...q } }).catch(() => {});
  await ready; await wait(1400); w.focus();
  w.errs = errs;
  w.js = (s) => w.webContents.executeJavaScript(s);
  return w;
}
const click = (s) => `document.querySelector(${JSON.stringify(s)}).click()`;

app.whenReady().then(async () => {
  for (const theme of ['light', 'dark']) {
    const w = await open(theme, { upd: 'ready' });
    const steps = [['Discover', ''], ['search results', `(() => { const q = document.querySelector('#q'); q.value = 'code'; q.dispatchEvent(new Event('input')); })()`], ['Updates', click('[data-view="updates"]')],
      ['Installed', click('[data-view="installed"]')], ['Downloads', click('[data-view="downloads"]')], ['Saved', click('[data-view="saved"]')], ['Settings', click('[data-view="settings"]')],
      ['detail sheet', `${click('[data-view="discover"]')}; document.querySelector('#q').value = ''; document.querySelector('#q').dispatchEvent(new Event('input')); setTimeout(() => document.querySelector('[data-open="figma"]').click(), 300)`],
      ['right-click menu', `document.querySelector('[data-close]') && document.querySelector('[data-close]').click(); setTimeout(() => { const c = document.querySelector('.grid [data-open="discord"]'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: r.left + 40, clientY: r.top + 40 })); }, 600)`],
      ['shortcut sheet', `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); document.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }))`],
      ["What's new", `document.querySelector('[data-dlg]') && document.querySelector('[data-dlg]').click(); ${click('[data-view="settings"]')}; setTimeout(() => document.querySelector('[data-whatsnew]').click(), 400)`]];
    for (const [where, s] of steps) { if (s) await w.js(s + ';1'); await wait(1300); await audit(w, `${theme} ${where}`); }
    ok(!w.errs.length, `${theme}: no console errors` + (w.errs.length ? ': ' + w.errs.join(' | ') : ''));
    w.destroy();
  }
  // App Management and the restart screen
  for (const theme of ['light', 'dark']) {
    const w = await open(theme, { access: 'denied' }); await wait(1500);
    ok(await w.js(`!!document.querySelector('.dlg .acc-demo') && document.querySelectorAll('.acc-steps li').length === 2`), `${theme}: App Management asks on open when it is off, with the switch and two steps`);
    await audit(w, `${theme} App Management`);
    w.destroy();
  }

  // ---------- 2.2.1: the leak check can see a leak, the timing, and the interface sounds ----------
  { const w = await open('light'); await w.webContents.executeJavaScript(PROBE);
    await w.js(`(() => { const b = document.createElement('button'); b.className = 'btn'; b.id = 'probe'; b.textContent = 'Probe'; b.style.cssText = 'position:fixed;z-index:999;left:600px;top:400px;overflow:visible'; document.body.appendChild(b); })()`);
    const d = w.webContents.debugger; if (!d.isAttached()) d.attach('1.3'); await d.sendCommand('DOM.enable'); await d.sendCommand('CSS.enable');
    const { root } = await d.sendCommand('DOM.getDocument', { depth: -1 }); const { nodeId } = await d.sendCommand('DOM.querySelector', { nodeId: root.nodeId, selector: '#probe' });
    await d.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] }); await wait(100);
    const px = await leak(w, '#probe');
    ok(px > 50, `the leak check sees an unclipped fill (${px} px outside a probe button); ${clipsChecked} real fills were checked`);
    await d.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] }); await w.js(`document.getElementById('probe').remove(); 1`);
    const t = await w.js(`(() => { const c = getComputedStyle(document.documentElement); return ['--flow-in', '--flow-out', '--flow-flip-at', '--flow-flip'].map(k => c.getPropertyValue(k).trim()).join(' '); })()`);
    ok(t === '.7s .45s .21s .25s', `the flow fills in over .7s, drains over .45s, and labels flip at .21s over .25s (${t})`);
    const sw = await w.js(`(() => { const U = window.UISounds; if (!U || !U._st.opts) return null; return { hover: /\.btn/.test(U._st.opts.hover) && /\.nav-btn/.test(U._st.opts.hover), on: U._st.opts.enabled() }; })()`);
    ok(sw && sw.hover && sw.on, `interface sounds: wired to every flow control, on by default (${JSON.stringify(sw)})`);
    await w.js(`${click('[data-view="settings"]')}; 1`); await wait(600); await w.js(`document.querySelector('[data-sounds]').click(); 1`); await wait(300);
    ok(await w.js(`window.UISounds._st.opts.enabled() === false && window.UISounds.play('click') === false && !document.querySelector('[data-sounds]').classList.contains('on')`), 'Settings, Interface sounds off: silent');
    await w.js(`document.querySelector('[data-sounds]').click(); 1`);
    w.destroy(); }

  // ---------- behaviour ----------
  const w = await open('light', { upd: 'ready' });
  const J = w.js;
  // right-click menu
  await J(`(() => { const c = document.querySelector('.grid [data-open="discord"]'); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: r.left + 40, clientY: r.top + 40 })); })()`); await wait(300);
  const items = await J(`[...document.querySelectorAll('.ctx .ctx-i span')].map(x => x.textContent)`);
  ok(items.includes('Details') && items.includes('Open website') && items.includes('Copy name') && items.some(x => /Save for later|Remove from Saved/.test(x)), `right-click menu offers ${items.join(', ')}`);
  await J(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))`);
  ok(await J(`!!document.querySelector('.ctx .ctx-i.kb')`), 'arrow keys move through the menu');
  await J(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); await wait(100);
  ok(await J(`!document.querySelector('.ctx')`), 'Escape closes the menu');
  // save from the menu, then remove and undo
  await J(`(() => { const c = document.querySelector('.grid [data-open="discord"]'); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 300, clientY: 300 })); document.querySelector('[data-ctx="save"]').click(); })()`); await wait(200);
  ok(await J(`JSON.parse(localStorage.getItem('grab-saved')).includes('discord')`), 'Save for later from the menu saves the app');
  await J(`(() => { const c = document.querySelector('.grid [data-open="discord"]'); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 300, clientY: 300 })); document.querySelector('[data-ctx="save"]').click(); })()`); await wait(200);
  ok(await J(`!JSON.parse(localStorage.getItem('grab-saved')).includes('discord') && /removed from Saved/.test(document.querySelector('#toasts').textContent)`), 'removing it says so, with Undo');
  await J(`[...document.querySelectorAll('.toast .btn')].pop().click()`); await wait(200);
  ok(await J(`JSON.parse(localStorage.getItem('grab-saved')).includes('discord')`), 'Undo puts it back on the saved list');
  // recent searches: remove one, clear all, undo
  const rc0 = await J(`JSON.parse(localStorage.getItem('grab-recent')).length`);
  await J(`document.querySelector('[data-recent-x]').click()`); await wait(200);
  ok(await J(`JSON.parse(localStorage.getItem('grab-recent')).length`) === rc0 - 1, 'one recent search can be removed on its own');
  await J(`document.querySelector('[data-recent-clear]').click()`); await wait(200);
  ok(await J(`JSON.parse(localStorage.getItem('grab-recent')).length`) === 0, 'Clear empties recent searches');
  await J(`[...document.querySelectorAll('.toast .btn')].pop().click()`); await wait(300);
  ok(await J(`JSON.parse(localStorage.getItem('grab-recent')).length`) === rc0 - 1, 'Undo brings the recent searches back');
  // shortcut sheet
  await J(`document.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }))`); await wait(300);
  ok(await J(`document.querySelectorAll('.dlg .keys div').length >= 12`), '? opens the shortcut sheet');
  await J(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); await wait(200);
  await J(`document.dispatchEvent(new KeyboardEvent('keydown', { key: ',', metaKey: true, ctrlKey: true, bubbles: true }))`); await wait(400);
  ok(await J(`document.querySelector('.nav-btn.active').dataset.view === 'settings'`), 'Cmd , opens Settings');
  ok(await J(`/Restart now/.test(document.querySelector('#upd-acts').textContent) && /downloaded and checked/.test(document.querySelector('#upd-line').textContent)`), 'Settings shows a ready update with Restart now');
  ok(await J(`!document.querySelector('[data-accent]')`), 'the colour picker is gone: one accent');
  // arrow keys through the cards
  await J(click('[data-view="discover"]')); await wait(500);
  await J(`document.activeElement.blur(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))`);
  const f1 = await J(`document.activeElement.dataset.open || document.activeElement.dataset.pack || ''`);
  await J(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))`);
  const f2 = await J(`document.activeElement.dataset.open || document.activeElement.dataset.pack || ''`);
  ok(f1 && f2 && f1 !== f2, `arrow keys walk the apps (${f1} then ${f2})`);
  // installed: sort and filter with an empty state
  await J(click('[data-view="installed"]')); await wait(500);
  await J(click('[data-inst-sort="updates"]')); await wait(300);
  const firstUp = await J(`!!document.querySelector('#inst-list .rowi .pill.up') && document.querySelector('#inst-list .rowi').contains(document.querySelector('#inst-list .rowi .pill.up'))`);
  ok(firstUp && await J(`localStorage.getItem('grab-inst-sort') === 'updates'`), 'Updates first puts apps with an update on top, and is remembered');
  await J(`(() => { const f = document.querySelector('#inst-filter'); f.value = 'zzzz'; f.dispatchEvent(new Event('input', { bubbles: true })); })()`); await wait(200);
  ok(await J(`!document.querySelector('#inst-none').hidden`), 'a filter with no match says so');
  await J(click('[data-filter-clear]')); await wait(200);
  ok(await J(`document.querySelector('#inst-none').hidden && document.querySelector('#inst-filter').value === ''`), 'Clear the filter brings the list back');
  // saved filter
  await J(click('[data-view="saved"]')); await wait(800);
  await J(`(() => { const f = document.querySelector('#saved-filter'); f.value = 'fig'; f.dispatchEvent(new Event('input', { bubbles: true })); })()`); await wait(200);
  ok(await J(`[...document.querySelectorAll('#saved-grid .card')].filter(c => !c.hidden).length === 1`), 'the saved list filters by name');
  // drop a link
  await J(`(() => { const dt = new DataTransfer(); dt.setData('text/uri-list', 'https://example.com/App-1.2.dmg'); document.body.dispatchEvent(new DragEvent('dragenter', { bubbles: true, dataTransfer: dt })); })()`); await wait(100);
  ok(await J(`!!document.querySelector('.drop-hint')`), 'dragging a link shows where to drop it');
  await J(`(() => { const dt = new DataTransfer(); dt.setData('text/uri-list', 'https://example.com/App-1.2.dmg'); document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: dt })); })()`); await wait(400);
  ok(await J(`!document.querySelector('.drop-hint') && !!document.querySelector('[data-url="https://example.com/App-1.2.dmg"]')`), 'dropping a link opens the paste-a-link card');
  // Enter opens the first result you can see (Free apps only hides paid ones)
  await J(`(() => { const q = document.querySelector('#q'); q.value = 'bartender'; q.dispatchEvent(new Event('input')); })()`); await wait(400);
  await J(click('[data-free]')); await wait(300);
  ok(await J(`!!document.querySelector('.chip.tog.on') && !document.querySelector('.grid [data-open="bartender"]')`), 'Free apps only hides the paid result');
  await J(`document.querySelector('#q').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`); await wait(600);
  ok(await J(`document.querySelector('#sheet').hidden`), 'Enter does not open a paid app that Free apps only hides');
  // clicking the section you are on scrolls back to the top
  await J(`(() => { const q = document.querySelector('#q'); q.value = ''; q.dispatchEvent(new Event('input')); })()`); await wait(400);
  await J(`document.querySelector('#view').scrollTop = 900`); await wait(100);
  await J(click('[data-view="discover"]')); await wait(900);
  ok(await J(`document.querySelector('#view').scrollTop < 5`), 'clicking the section you are on goes back to its top');
  // ---------- 2.3, the immersive round ----------
  ok(await J(`(() => { const g = document.querySelector('.nav-glide'), a = document.querySelector('.nav-btn.active'); return !!g && new DOMMatrix(getComputedStyle(g).transform).m42 === a.offsetTop; })()`), 'the rail selection is one gliding pill under the active section');
  await J(click('[data-view="installed"]')); await wait(700);
  ok(await J(`(() => { const g = document.querySelector('#view .seg-glide'), on = document.querySelector('#view .seg-b.on'); return !!g && Math.abs(g.offsetLeft - on.offsetLeft) < 1 && Math.abs(g.offsetWidth - on.offsetWidth) < 1; })()`), 'every switch has a gliding pill under its choice');
  await J(`(() => { window.__fl = 0; const o = Element.prototype.animate; Element.prototype.animate = function (...a) { if (this.matches && this.matches('#inst-list .rowi')) window.__fl++; return o.apply(this, a); }; document.querySelector('[data-inst-sort="name"]').click(); })()`); await wait(800);
  ok(await J(`window.__fl > 0 && localStorage.getItem('grab-inst-sort') === 'name'`), `sorting Installed glides the rows to their new places (FLIP, ${await J('window.__fl')} rows moved)`);
  await J(click('[data-view="updates"]')); await wait(600);
  ok(await J(`!document.querySelector('button[data-act="slack"]') && !!document.querySelector('span.inst[data-act="slack"] .ring') && /Checked, installing/.test(document.querySelector('span.inst[data-act="slack"]').textContent)`), 'installing shows a calm status with a ring, not a disabled-looking button (G-07)');
  await J(click('[data-view="discover"]')); await wait(800);
  await J(`document.querySelector('.grid [data-open="figma"]').click()`); await wait(1300);
  ok(await J(`(() => { const s = document.querySelector('#sheet'); const r = s.getBoundingClientRect(); return !s.hidden && s.classList.contains('on') && r.width >= innerWidth - 1 && r.height >= innerHeight - 1 && !!s.querySelector('.ap-hero h1') && !!s.querySelector('.ap-ic .ic') && !!s.querySelector('[data-act="figma"]'); })()`), 'an app opens as a full-window page with a big icon, a cover and its buttons');
  ok(await J(`!document.querySelector('[style*="view-transition-name"]') || [...document.querySelectorAll('[style*="view-transition-name"]')].every(e => !e.style.viewTransitionName)`), 'no view-transition names are left behind after the morph');
  await J(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); await wait(1000);
  ok(await J(`document.querySelector('#sheet').hidden && !document.body.classList.contains('page-open')`), 'Esc closes the app page and Grab comes back');
  ok(await J(`(() => { const L = [...document.querySelectorAll('.pack .ic .letter')]; return L.length > 0 && L.every(l => getComputedStyle(l).fontStyle === 'italic'); })()`), 'apps without an icon get the ink monogram (G-04)');
  ok(!w.errs.length, 'no console errors during the feature checks' +(w.errs.length ? ': ' + w.errs.join(' | ') : ''));
  w.destroy();

  console.log(fails ? `FAILED ${fails}` : 'ALL PASS');
  app.exit(fails ? 1 : 0);
}).catch(e => { console.log('FAIL the test itself crashed: ' + (e && e.stack || e)); console.log('FAILED'); app.exit(1); });
