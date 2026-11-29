'use strict';
// Interface sounds (uisounds.js): a hover and a click call the sound, the hover throttle holds (one tick per 45 ms),
// no sound while scrolling or on text fields, the setting off means silence, and no AudioContext exists before a real
// gesture. Runs in plain Node with a stub AudioContext and a stub document. Prints PASS and FAIL lines; exits 1 on a failure.
const path = require('path');
const FILE = process.argv[2] || path.join(__dirname, '..', 'src/ui/uisounds.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + 'sounds: ' + m); if (!c) fails++; };
let T = 1000; Object.defineProperty(globalThis, 'performance', { value: { now: () => T }, configurable: true, writable: true });
let made = 0, oscs = 0;
const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} });
const node = () => ({ connect() {}, disconnect() {}, start() {}, stop() {}, frequency: param(), gain: param(), Q: param() });
globalThis.AudioContext = class { constructor() { made++; this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; }
  createOscillator() { oscs++; return node(); } createGain() { return node(); } createBiquadFilter() { return node(); } createBufferSource() { return node(); }
  createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; } resume() { return Promise.resolve(); } };
const H = {}; const doc = { activeElement: null, addEventListener(t, f) { (H[t] = H[t] || []).push(f); } };
globalThis.document = doc;
const fire = (t, e) => (H[t] || []).forEach(f => f(Object.assign({ isTrusted: true, button: 0, pointerType: 'mouse' }, e)));
const el = (tag, cls) => { const x = { tagName: tag, cls, disabled: false, contains: (o) => o === x, getBoundingClientRect: () => ({ width: 90, height: 34 }),
  matches: (s) => s.split(',').some(p => (p.trim() === tag.toLowerCase()) || (p.trim() === '.' + cls) || (/input/.test(p) && tag === 'INPUT')),
  closest: (s) => (x.matches(s) ? x : null) }; return x; };
const U = require(FILE);
let enabled = true;
U.init({ hover: '.btn', press: '.btn, button', enabled: () => enabled, volume: () => 1 });
const btn = el('BUTTON', 'btn'), field = el('INPUT', 'field');
fire('pointerover', { target: btn, relatedTarget: null });
ok(made === 0, 'no AudioContext is made before a real gesture, even when the pointer moves over buttons');
fire('pointerdown', { target: btn, isTrusted: false });
ok(made === 0, 'a programmatic (untrusted) press makes no AudioContext');
const before = oscs; fire('pointerdown', { target: btn });
ok(made === 1 && oscs > before && U._st.played.slice(-1)[0] === 'click', 'a click plays the click sound (and makes the one AudioContext)');
T += 100; let o = oscs; fire('pointerover', { target: btn, relatedTarget: null });
ok(oscs > o && U._st.played.slice(-1)[0] === 'hover', 'pointing at a flow button plays the hover tick');
T += 10; o = oscs; const btn2 = el('BUTTON', 'btn'); fire('pointerover', { target: btn2, relatedTarget: null });
ok(oscs === o, 'a second hover 10 ms later is throttled');
T += 40; o = oscs; fire('pointerover', { target: btn2, relatedTarget: null });
ok(oscs > o, 'a hover 50 ms after the last tick plays again');
T += 100; fire('wheel', {}); T += 20; o = oscs; fire('pointerover', { target: btn, relatedTarget: null });
ok(oscs === o, 'no hover tick while the page scrolls');
T += 400; o = oscs; fire('pointerdown', { target: field }); fire('pointerover', { target: field, relatedTarget: null });
ok(oscs === o, 'text fields make no sound');
o = oscs; doc.activeElement = btn; fire('keydown', { key: 'Enter' });
ok(oscs > o, 'Enter on a focused button plays the click');
o = oscs; U.sheet(true); ok(oscs > o && U._st.played.slice(-1)[0] === 'open', 'opening an app page plays the soft open cue');
o = oscs; U.success(); ok(oscs - o === 3 && U._st.played.slice(-1)[0] === 'success', 'a finished install plays the three-note success cue');
enabled = false; T += 400; o = oscs; fire('pointerdown', { target: btn }); T += 100; fire('pointerover', { target: btn2, relatedTarget: null }); fire('keydown', { key: ' ' });
U.sheet(false); U.success();
ok(oscs === o && made === 1, 'with Interface sounds off everything is silent (the open and success cues too)');
console.log(fails ? 'SOUNDS FAIL' : 'SOUNDS PASS'); process.exit(fails ? 1 : 0);
