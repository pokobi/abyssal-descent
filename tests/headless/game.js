'use strict';
// The game without a page, for the checks that need its areas and nothing drawn: every script of index.html in a bare node vm, THREE and the
// page stood in for (three.js, math3.js here), an area made by the game's own GM.enterArea.
//   const S = require('./headless/game.js');  w = S.area(n, kind, field, seed, { shrine });  S.enter(w);  S.frame(1 / 60)   (S.K: the keys held)
// S.errs: what threw on the way (pictures and sounds mostly). Runs of 20 or 30 areas, then a new process: a page's worth of things stays held
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.env.DATA_ROOT ? path.resolve(process.env.DATA_ROOT) : path.resolve(__dirname, '..', '..');
const THREE = require('./three.js');
const { dummy } = THREE;
const load = function (upto) {
  const store = { getItem: () => null, setItem() {}, removeItem() {} };
  const DOMS = []; const doc0 = dummy(); const doc = new Proxy(doc0, { get: (t, k) => (k === 'getElementById' ? (id) => (['dev-panel', 'free-markers', 'inv', 'inv-ui'].includes(id) ? null : dummy()) : k === 'hidden' ? false : k === 'readyState' ? 'loading' : k === 'addEventListener' ? (ev, f) => { if (ev === 'DOMContentLoaded') DOMS.push([ctx.FILE, f]); } : t[k]) });
  const ctx = { THREE, document: doc, console, Math, JSON, Date, Promise, Map, Set, WeakMap, WeakSet, Symbol, Proxy, Reflect, Object, Array, Number, String, RegExp, Error, TypeError, Float32Array, Uint8Array, Int32Array, Uint32Array, Uint16Array, Int16Array, Uint8ClampedArray, Int8Array, Float64Array, ArrayBuffer, DataView, isFinite, isNaN, parseInt, parseFloat, BigInt, Intl, TextEncoder, TextDecoder, URLSearchParams, URL,
    setTimeout: (f, t) => { ctx.TM.push([ctx.NOW + (t || 0), f, ++ctx.TI]); return ctx.TI; }, clearTimeout: (i) => { const k = ctx.TM.findIndex((q) => q[2] === i); if (k >= 0) ctx.TM.splice(k, 1); }, TM: [], TI: 0, setInterval() {}, clearInterval() {}, requestAnimationFrame() {}, performance: { now: () => ctx.NOW }, NOW: 0, queueMicrotask() {}, atob: (s) => Buffer.from(s, 'base64').toString('binary'), btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    localStorage: globalThis.__keep || store, sessionStorage: store, navigator: { userAgent: '', getGamepads: () => [] }, location: { search: '', href: '', hostname: 'localhost' }, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }), getComputedStyle: () => dummy(), fetch: () => new Promise(() => {}),
    addEventListener: (t, f) => { if (t === 'load') ctx.LOADS.push([ctx.FILE, f]); }, LOADS: [], removeEventListener() {}, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720, Image: function () {}, AudioContext: function () { return dummy(); }, ImageData: function (w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; }, OffscreenCanvas: function () { return dummy(); }, Worker: function () { return dummy(); }, Blob: function () {}, MutationObserver: function () { return dummy(); }, ResizeObserver: function () { return dummy(); }, history: dummy(), screen: dummy(), CSS: dummy(), HTMLElement: function () {}, Node: function () {}, Event: function () {}, FontFace: function () { return dummy(); } };
  ctx.Path2D = function () { return dummy(); };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx; vm.createContext(ctx);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), L = [...html.matchAll(/<script src="(js\/[^"]+)"/g)].map((m) => m[1]), bad = [];
  for (const f of L) { ctx.FILE = f;
    try { let src = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n'); if (f === 'js/game.js') src = src.replace("window.addEventListener('load', () => boot()", (m) => "window.__p = (p) => { P = p; scene = G.scene; camera = G.camera; if (window.__area) { const D = window.__area; hemi = D(); amb = D(); moon = D(); setSky = () => {}; GM.qualityMaterials = () => {}; } }; " + m).replace("window.addEventListener('load', boot);", "window.__p = (p) => { P = p; scene = G.scene; camera = G.camera; if (window.__area) { const D = window.__area; hemi = D(); amb = D(); moon = D(); setSky = () => {}; GM.qualityMaterials = () => {}; } };"); vm.runInContext(src, ctx, { filename: f, timeout: 60000 }); } catch (e) { bad.push(f + ': ' + String(e.message).slice(0, 140) + ' ' + (String(e.stack).split('\n').find((l) => l.includes('js/') || l.includes('js\\')) || '').trim().slice(0, 90)); }
    if (f === upto) break;
  }
  for (const [f, h] of DOMS) { ctx.FILE = f; try { h(); } catch (e) { bad.push('DOM ' + f + ': ' + String(e.stack).split('\n').slice(0, 3).join(' | ')); } }
  { const S = ctx.G.GFX && ctx.G.GFX.S; if (process.env.FINE) { } else if (S && S.mesh) { const m = S.mesh; S.mesh = (f, a, b, c) => m(f, a, b, Math.max(c, Math.min(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 5)); } else bad.push('no sdf'); }
  return { ctx, G: ctx.G, bad };
};

// the game's own halls, built without a page
let SEED = 1; Math.random = () => { SEED |= 0; SEED = SEED + 0x6D2B79F5 | 0; let t = Math.imul(SEED ^ SEED >>> 15, 1 | SEED); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const mk = function () {
  const { G, ctx, bad } = load(); if (bad.length) console.log('threw', bad.join('\n').slice(0, 1500));
  const T = G.Tex; T.tex = T.tex || dummy(); T.spr = T.spr || dummy();
  const errs = new Map();
  const err = (at, e) => { const k = at + ': ' + String((e && e.stack) || e).split('\n').slice(0, 4).join(' | ').slice(0, 420); errs.set(k, (errs.get(k) || 0) + 1); };
  ctx.console = { log: console.log, warn: (...a) => err('warn ' + a[0] + ' ' + a[1], a[2] || ''), info() {}, error: (...a) => err('console', a.map((e) => (e && e.stack) || e).join(' ')) };
  if (!process.env.STUB) { try { G.Props.init(); } catch (e) { err('props', e); } }
  G.scene = new THREE.Scene(); G.camera = new THREE.PerspectiveCamera(); G.initTmp(); const P = G.player = new G.Player(); if (ctx.__p) ctx.__p(P);
  const tryit = (n, f) => { try { return f(); } catch (e) { err(n, e); } };
  for (const [n, f] of Object.entries({ fx: () => G.fx.init(G.scene, G.camera), vfx: () => G.vfx.init(G.scene), weapons: () => G.weapons.init(dummy()), avatar: () => G.avatar.init(G.scene), combat: () => { G.combat.init(); G.bindBuffs(); } })) tryit(n, f);
  const GM = G.game, R = G.Run;
  GM.state = 'title'; for (const [f, h] of ctx.LOADS) if (f !== 'js/game.js') tryit('load ' + f, h);
  const S = { G, P, ctx, errs, dummy, THREE, err };
  return S;
};

const S = mk(), { G } = S, P = G.player, GM = G.game, I = G.input;
const pr = G.Batch.prototype, b0 = {}; for (const k of Object.getOwnPropertyNames(pr)) if (k !== 'constructor') { b0[k] = pr[k]; pr[k] = () => S.dummy(); }
S.keys = Object.keys(G.FieldGen.gen).filter((k) => k !== 'ruin');
S.setup = (field, area, seed, stage) => { const GM = G.game; G.Run.field = () => field; GM.run = GM.run && GM.run.dev ? GM.run : { coins: 0, kills: 0, dev: true, diff: { id: 'normal', lv: 0 } }; GM.rng = new G.RNG(seed); GM.seed = seed; GM.area = area; GM.stage = stage || 'combat'; GM.state = 'playing'; GM.dev = { speed: 1 }; };
S.gen = (field, area, seed, o) => { S.setup(field, area, seed, (o && o.kind) || 'combat'); return (G.world = G.LevelGen.generate(area, seed >>> 0, Object.assign({ gates: 3, kind: 'combat' }, o || {}))); };
const K = { down: new Set(), hit: new Set() }; I.down = (k) => K.down.has(k); I.hit = (k) => K.hit.has(k); I.hold = () => {};
S.damagePlayer = G.combat.damagePlayer; S.K = K; G.ui = new Proxy({ el: S.dummy() }, { get: (t, k) => (k in t ? t[k] : S.dummy()) }); G.sfx = new Proxy({ listener: {} }, { get: (t, k) => (k in t ? t[k] : S.dummy()), set: (t, k, v) => { t[k] = v; return true; } }); G.save.data.settings.bob = 0; G.abilities.updateRope = () => {}; G.avatar.update = () => {}; G.avatar.handWorld = () => P.chestPos(); G.camera.updateMatrixWorld = () => {}; G.camera.localToWorld = (v) => v.add(G.camera.position); G.combat.damagePlayer = (a, o) => { S.hurt = [a, o && o.src]; }; S.foes = { raycast: G.enemies.raycast, inRadius: G.enemies.inRadius }; G.enemies.raycast = () => null; G.enemies.inRadius = () => [];
try { P.cls = 'soldier'; P.resetRun(); } catch (e) { console.log('resetRun', e.stack.split('\n').slice(0, 3).join('|')); }
S.enter = (w) => { G.world = w; if (G.Strata.enter) { try { G.Strata.enter(w); } catch (e) { S.err('strata', e); } } P.dead = false; P.temps.clear(); P.recalc(); P.hp = P.stats.maxHp; P.spawnAt(w); };
S.frame = (dt) => { const w = G.world; G.game.time += dt; w.pp = true; try { G.Player.prototype.update.call(P, dt); } finally { w.pp = false; } K.hit.clear(); };
S.embed = (pad) => { const w = G.world; pad = pad === undefined ? 0.03 : pad; const pp = w.pp; w.pp = true; try { return !w.boxFree(P.pos.x - P.hw + pad, P.pos.y + 0.06, P.pos.z - P.hw + pad, P.pos.x + P.hw - pad, P.pos.y + P.height - pad, P.pos.z + P.hw - pad); } finally { w.pp = pp; } };
S.put = (x, y, z) => { P.dead = false; P.pos.set(x, y + 0.002, z); P.vel.set(0, 0, 0); P.grounded = true; P.coyote = 0; P.jumpBuf = 0; P.jumps = 0; P.mantle = null; P.pileState = null; P.sliding = false; P.sprintToggle = false; P.sprinting = false; P.crouchToggle = false; P.grapple.state = 'none'; P.grappleCd = 99; P._corr && P._corr.set(0, 0, 0); P._swY = undefined; P._stuckT = 0; P.inWater = false; P.st = {}; P.hp = P.stats.maxHp; P.dragT = 0; P.pullT = 0; P._safeT = 99; P.lastSafe.set(x, y, z); K.down.clear(); K.hit.clear(); P.crouching = false; P.height = P.standH; const w = G.world, pp = w.pp; w.pp = true; if (!P.headRoom()) { P.crouching = true; P.height = P.crouchH; } w.pp = pp; };
G.Warm = null; if (G.Areas) G.Areas.prepClear = null; if (G.Perf) for (const k of Object.keys(G.Perf)) if (typeof G.Perf[k] === 'function') { const f = G.Perf[k]; G.Perf[k] = function () { try { return f.apply(this, arguments); } catch (e) { return undefined; } }; }
G.enemies.bars = G.enemies.bars || [];
for (const [n, f] of Object.entries({ elem: () => G.Elem.init(), enemies: () => G.enemies.init(), areas: () => G.Areas.init(), depth: () => G.Depth.init(), rooms2: () => G.Rooms2.init(), midsave: () => G.MidSave.init(), types: () => Object.assign(G.Areas.TYPES, G.Rooms2.TYPES), abil: () => G.abilities.init(), bosses: () => G.bosses.init() })) { try { f(); } catch (e) { S.err('init ' + n, e); } }
// (nothing drawn: what an area leaves to be made as it is finished is called only for what it may still lay down)
{ const W = G.World.prototype; W.finalize = function () { const n = this.colliders.length, d = this.deferred; this.deferred = []; for (const f of d) { try { f(this.group); } catch (e) { /* a picture */ } }  if (this.colliders.length !== n) S.late = (S.late || 0) + this.colliders.length - n; }; W.dispose = () => {}; }
G.scene.fog = S.dummy(); S.ctx.__area = S.dummy; S.ctx.__p(P);
for (const k of ['Sky', 'Weather', 'Water']) G[k] = null;
if (!GM.lights) GM.lights = { hemi: S.dummy(), amb: S.dummy(), moon: S.dummy() }; for (const k of ['hemi', 'amb', 'moon']) GM.lights[k].intensity = 1; if (!GM.setDarkness) GM.setDarkness = () => {}; GM.saveRun = () => {}; S.giveReward = GM.giveReward; G.weapons.equip = () => {}; G.weapons.hidden = () => {}; GM.giveReward = () => {};
const R0 = G.Run.field;
S.area = (n, kind, field, seed, o) => {
  o = o || {}; const di = o.diff || { id: 'normal', lv: 0 };
  GM.run = { coins: 500, kills: 0, dev: false, diff: di, prevField: null, hunted: [] }; if (G.Run.cur !== undefined) { try { G.Run.cur = Object.assign({}, G.Run.cur, di); } catch (e) { /* as it is */ } }
  G.Run.field = (a) => (a === n || a === undefined ? field : R0(a)); GM.seed = seed; GM.rng = new G.RNG(seed); GM.slot = null; GM.transitioning = false; GM.rewardPending = null; GM.dev = { speed: 1 }; GM.route = []; GM.state = 'playing';
  if (G.enemies) { G.enemies.list.length = 0; }
  G.scene.children.length = 0; // (the last area's, let go: nothing here is ever taken down)
  const p0 = G.Shrine.planned; if (o.shrine !== undefined) G.Shrine.planned = () => !!o.shrine;
  try { GM.enterArea(n, kind); } finally { G.Shrine.planned = p0; }
  return G.world;
};
module.exports = S;
