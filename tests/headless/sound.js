'use strict';
// js/audio.js without a page and without a sound: a stand-in for Web Audio that works nothing out, but keeps count of the parts there are and
// of how they hang together, and a model of the audio thread and the sound card after them.
//   const { lab } = require('./headless/sound.js'), L = await lab(ROOT);  L.A.gun(...);  await L.run(1000)   (ms of the page's time)
// The thread: every part at work weighs something (COST), L.cap is what the thread can do in time (0: anything). What it does not get done is
// owed (L.lag): all that comes out is too late, and silence, until it is worked off. L.slip (0 .. 1): that much is left out by the card for good.
// L.frozen: the page stands still (no timers) while the sound goes on. L.wake: how long a context takes to wake, ms.
// What it cannot tell: what a real PC can do, and what is heard.
const fs = require('fs'), path = require('path');
const COST = { gain: 1, src: 2, osc: 2, biquad: 2, swept: 8, panner: 1.5, shaper: 2, comp: 8, conv: 60, analyser: 0, wait: 0.3 };
function secsOf(file) { const b = fs.readFileSync(file), i = b.lastIndexOf('OggS'); if (i < 0) return 1; const v = b.indexOf('vorbis'), o = b.indexOf('OpusHead'); return Number(b.readBigInt64LE(i + 6)) / (o >= 0 && (v < 0 || o < v) ? 48000 : b.readUInt32LE(v + 11)); }
exports.lab = async function (ROOT, opts) {
  const L = { now: 0, lag: 0, cap: 0, slip: 0, frozen: false, wake: 600, silent: 0, hush: 0, most: 0, flushes: 0, made: 0, dead: false, nan: false, stop: false, errs: [], cost: 0 }, TM = []; let id = 1;
  const later = (f, ms, every) => { TM.push({ id, at: L.now + Math.max(0, +ms || 0), f, every }); return id++; }, clear = (i) => { const k = TM.findIndex((t) => t.id === i); if (k >= 0) TM.splice(k, 1); };
  class Param {
    constructor(v) { this.v = v; this.ev = 0; this.last = 0; } get value() { return this.v; } set value(x) { this.ok(x); this.v = x; }
    ok(...a) { for (const x of a) if (!Number.isFinite(x)) throw new TypeError('AudioParam: not a finite number'); }
    setValueAtTime(x, t) { this.ok(x, t); this.v = x; return this; }
    linearRampToValueAtTime(x, t) { this.ok(x, t); this.v = x; this.ev++; this.last = Math.max(this.last, t); return this; }
    exponentialRampToValueAtTime(x, t) { return this.linearRampToValueAtTime(x, t); }
    setTargetAtTime(x, t, c) { this.ok(c); return this.linearRampToValueAtTime(x, t + c * 6); }
    setValueCurveAtTime(c, t, d) { return this.linearRampToValueAtTime(c[c.length - 1], t + d); }
    cancelScheduledValues() { return this; }
  }
  class Buf { constructor(c, l, sr) { this.numberOfChannels = c; this.length = Math.floor(l); this.sampleRate = sr; this.duration = l / sr; this.ch = []; } getChannelData(i) { return this.ch[i] || (this.ch[i] = new Float32Array(this.length)); } copyToChannel(a, i) { this.getChannelData(i).set(a); } }
  class Node {
    constructor(c, kind, o) { this.context = c; this.kind = kind; this.out = new Set(); this.ins = new Set(); this.end = -1; this.ear = []; if (c.real) L.made++; Object.assign(this, o); }
    connect(to) { if (to instanceof Node) { this.out.add(to); to.ins.add(this); } return to; }
    disconnect(to) { for (const o of to ? [to] : [...this.out]) { this.out.delete(o); o.ins.delete(this); } }
    addEventListener(n, f) { if (n === 'ended') this.ear.push(f); }
  }
  class Src extends Node {
    constructor(c, kind, o) { super(c, kind, o); this.t0 = this.t1 = Infinity; this.loop = false; this.buffer = null; }
    start(t, off) { this.t0 = Math.max(t || 0, this.context.currentTime); if (this.buffer && !this.loop) this.t1 = this.t0 + (this.buffer.duration - (off || 0)) / Math.max(0.01, this.playbackRate.v); this.context.srcs.add(this); }
    stop(t) { this.t1 = Math.min(this.t1, Math.max(t || 0, this.context.currentTime)); }
  }
  const P = (v) => new Param(v);
  class Base {
    constructor(sr, real) { this.sampleRate = sr; this.currentTime = 0; this.real = real; this.srcs = new Set(); this.state = 'running'; this.destination = new Node(this, 'dest'); }
    createGain() { return new Node(this, 'gain', { gain: P(1) }); } createBiquadFilter() { return new Node(this, 'biquad', { type: 'lowpass', frequency: P(350), Q: P(1), gain: P(0), detune: P(0) }); }
    createStereoPanner() { return new Node(this, 'panner', { pan: P(0) }); } createWaveShaper() { return new Node(this, 'shaper', { curve: null }); } createConvolver() { return new Node(this, 'conv', { buffer: null }); }
    createDynamicsCompressor() { const n = new Node(this, 'comp', { threshold: P(0), knee: P(0), ratio: P(1), attack: P(0), release: P(0) }); Object.defineProperty(n, 'reduction', { get: () => (L.nan === n.context && n.born === L.nanOf ? NaN : 0) }); n.born = L.built = (L.built || 0) + 1; return n; }
    createAnalyser() { const n = new Node(this, 'analyser', { fftSize: 2048 }); n.getFloatTimeDomainData = (a) => a.fill(L.dead && L.deadOf === n.at ? 0 : 0.01); n.at = L.built; return n; }
    createBufferSource() { return new Src(this, 'src', { playbackRate: P(1), detune: P(0) }); } createOscillator() { return new Src(this, 'osc', { frequency: P(440), detune: P(0), type: 'sine' }); } createBuffer(c, l, sr) { return new Buf(c, l, sr); }
  }
  class AC extends Base {
    constructor() { super(48000, true); L.ctx = this; let at = -1e9, v = 0; this.playbackStats = { get underrunDuration() { if (L.now - at >= 1000) { at = L.now; v = L.silent; } return v; } }; }
    suspend() { return new Promise((ok) => later(() => { this.state = 'suspended'; L.flushes++; ok(); }, 20)); } resume() { return new Promise((ok) => later(() => { this.state = 'running'; ok(); }, L.wake)); } close() { this.state = 'closed'; return Promise.resolve(); }
    decodeAudioData(ab, ok) { ok(new Buf(1, Math.max(1, ab.secs * 48000), 48000)); }
  }
  class OC extends Base { constructor(c, l, sr) { super(sr, false); this.a = [c, l, sr]; } startRendering() { return Promise.resolve(new Buf(...this.a)); } }
  const win = { addEventListener() {}, removeEventListener() {}, AudioContext: AC, OfflineAudioContext: OC, requestIdleCallback: (f) => later(() => f({ timeRemaining: () => 8 }), 5),
    fetch: (u) => { const f = path.join(ROOT, u); return Promise.resolve(fs.existsSync(f) ? { ok: true, arrayBuffer: () => Promise.resolve({ secs: secsOf(f) }) } : { ok: false }); } };
  const G = (win.G = { save: { data: { settings: { volume: 0.8 } } }, world: { field: 'halls', biome: 'halls', indoor: true, mats: { biome: {} } }, player: { weapons: [] }, game: {}, weapons: {} }); win.window = win;
  for (const f of ['js/sndbank.js', (opts && opts.audio) || 'js/audio.js']) new Function('window', 'document', 'G', 'performance', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'navigator', 'fetch', 'OfflineAudioContext', 'AudioContext', fs.readFileSync(path.resolve(ROOT, f), 'utf8'))(win, { hidden: false, addEventListener() {} }, G, { now: () => L.now }, (f2, ms) => later(f2, ms, 0), (f2, ms) => later(f2, ms, Math.max(1, ms || 1)), clear, clear, { userAgent: '' }, win.fetch, OC, AC);
  // (how long a filter rings on after what goes into it)
  const ring = (n) => (n.kind === 'biquad' ? Math.min(30, 10.4 * Math.max(0.5, n.Q.v) / (Math.PI * Math.max(20, n.frequency.v))) : n.kind === 'conv' ? 3 : 0);
  const light = (n, e) => { e += ring(n); if (n.end >= e - 1e-3) return; n.end = e; for (const o of n.out) light(o, e); };
  const weigh = (c) => {
    const t = c.currentTime, held = new Set(), q = []; for (const s of c.srcs) { if (t >= s.t1) { c.srcs.delete(s); for (const f of s.ear) f({}); if (s.onended) s.onended({}); } else if (t >= s.t0) light(s, t + 0.011); else { held.add(s); q.push(s); } }
    while (q.length) for (const o of q.pop().out) if (!held.has(o)) { held.add(o); q.push(o); }
    let all = 0; const seen = new Set([c.destination]), d = [c.destination];
    while (d.length) for (const i of d.pop().ins) { if (seen.has(i)) continue; seen.add(i); d.push(i); const on = i.end > t || i.fixed; if (!on && !held.has(i)) continue; all += !on ? COST.wait : i.kind === 'biquad' && i.frequency.ev && i.frequency.last > t ? COST.swept : COST[i.kind] || 0; }
    L.parts = seen.size; return all;
  };
  const sound = (d) => {
    const c = L.ctx; if (!c) return; let out = false;
    if (c.state !== 'running') L.lag = 0; else if (L.stop) { /* its clock stands */ }
    else if (L.slip) { c.currentTime += d * (1 - L.slip); weigh(c); }
    else { L.cost = weigh(c); const r = L.cap ? L.cap / Math.max(1, L.cost) : 1e3; if (r < 1) { L.lag += d * (1 - r); c.currentTime += d * r; } else { const b = Math.min(L.lag, d * (Math.min(r, 30) - 1)); L.lag -= b; c.currentTime += d + b; } out = L.lag < 0.02; }
    const s = d * (L.slip && c.state === 'running' ? L.slip : 1); if (out) L.hush = 0; else { L.silent += s; L.hush += s; L.most = Math.max(L.most, L.hush); }
    L.out = out || !!(L.slip && c.state === 'running');
  };
  L.run = async (ms, each) => {
    for (const end = L.now + ms; L.now < end - 1e-6;) {
      L.now += 10; sound(0.01);
      if (!L.frozen) { for (let g = 0; g < 500; g++) { let k = -1; for (let i = 0; i < TM.length; i++) if (TM[i].at <= L.now && (k < 0 || TM[i].at < TM[k].at)) k = i; if (k < 0) break; const t = TM[k]; if (t.every) t.at = Math.max(L.now, t.at + t.every); else TM.splice(k, 1); try { t.f(); } catch (e) { L.errs.push(String(e.stack).slice(0, 300)); } } if (each) each(L.now); }
      if (L.now % 20 < 10) await new Promise((r) => setImmediate(r));
    }
  };
  L.fresh = () => { L.silent = L.hush = L.most = L.flushes = 0; };
  L.A = G.sfx; L.G = G; G.sfx.init(); for (const k of Object.values(G.sfx._stage)) if (k instanceof Node) k.fixed = true; await L.run((opts && opts.boot) || 6000); return L;
};
