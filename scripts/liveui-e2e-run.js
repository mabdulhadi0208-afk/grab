'use strict';
// node scripts/liveui-e2e-run.js: the live UI end-to-end test (scripts/liveui-e2e.js) in Electron, under xvfb-run on
// Linux without a display. Passes only when it prints LIVEUI PASS.
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const electron = require('electron');
const args = [path.join(__dirname, 'liveui-e2e.js'), '--no-sandbox'];
const needX = process.platform === 'linux' && !process.env.DISPLAY;
const o = { env: process.env, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 200000 };
const r = needX ? spawnSync('xvfb-run', ['-a', '-s', '-screen 0 1920x1200x24', electron, ...args], o) : spawnSync(electron, args, o);
let out = String(r.stdout || ''); try { out = fs.readFileSync('/tmp/grab-liveui.log', 'utf8'); } catch {}
for (const line of out.split('\n')) if (/^(PASS|FAIL|LIVEUI)/.test(line)) console.log(line);
const ok = /LIVEUI PASS/.test(out);
if (!ok && !/LIVEUI FAIL/.test(out)) console.log('FAIL the live UI test did not finish (exit ' + r.status + ')\n' + String(r.stderr || '').slice(-2000));
process.exit(ok ? 0 : 1);
