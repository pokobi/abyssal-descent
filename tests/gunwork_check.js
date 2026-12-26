'use strict';
// The guns worked by hand (js/gunwork.js) - checked without a browser (some seconds): the page's own scripts in a bare node vm.
//   1 which are: every shotgun but the side by side by its pump, every sniper rifle but the self-loading one by its bolt, no other gun
//   2 for each, at its own rate of fire and at 1.5 and 2.5 times that: worked and shut again before the next shot; the sound asked for when the part
//     moves (audio.js goes by the same plan); one case out for each shot, while the action is open; everything back where it was after
//   3 a reload shell by shell: from empty it ends with a pump, home before the reload is over; with rounds left it does not - unless the last shot
//     was not worked yet: then its case comes out at that pump. The side by side: open, two cases, shut before the end
//   4 a bolt opened and shut in a reload; put away before it was worked: nothing more of it is heard
//   node tests/gunwork_check.js            (exit code 0 = all fine; REPO=<dir>: another copy)
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.env.REPO ? path.resolve(process.env.REPO) : process.cwd();
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : k === Symbol.iterator ? function* () {} : stub()), set: () => true, apply: () => stub(), construct: () => stub() });
const store = { getItem: () => null, setItem() {}, removeItem() {} };
const ctx = {
  THREE: stub(), document: stub(), console: { log() {}, warn() {}, error() {}, info() {} }, Math, JSON, Date, Promise, Map, Set, WeakMap, Symbol, Proxy, Reflect, Object, Array, Number, String, RegExp,
  setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, requestAnimationFrame() {}, performance: { now: () => 0 },
  localStorage: store, sessionStorage: store, navigator: { userAgent: '' }, location: { search: '', href: '', hostname: 'localhost' },
  addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720, Image: function () {}, AudioContext: function () {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
vm.createContext(ctx);
const src = (f) => { const s = read('js/' + f + '.js'); if (f !== 'weapons') return s; const k = 'W.recoilStance = function (s) {'; if (s.split(k).length !== 2) throw new Error('mark'); return s.replace(k, 'W._setP = (x) => { P = x; }; ' + k); };
for (const f of [...read('index.html').matchAll(/<script src="js\/([^"?]+)\.js/g)].map((m) => m[1])) { try { vm.runInContext(src(f), ctx, { filename: 'js/' + f + '.js', timeout: 8000 }); } catch (e) { /* (a script that wants a real page) */ } }
const G = ctx.G, W = G.weapons, GW = G.GunWork, fails = [];
const check = (ok, what) => { if (!ok) fails.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

let T = 100; G.game = G.game || {}; G.game.time = T; G.buffs = { emit() {} };
const heard = []; let stopped = 0; G.sfx = { reloadPart: (n) => heard.push([n, G.game.time]), mech: (n) => heard.push([n, G.game.time]), workStop: () => stopped++ };
const cases = []; GW.eject = () => cases.push([G.game.time, GW.where().slide, GW.where().back]);
const P = { handsBlocked: () => false, beginHands() {}, has: () => false, stats: {}, weapons: [] }; W._setP(P); G.player = P; P.stats = {};
const near = (a, b, e) => Math.abs(a - b) < (e || 1e-6);
const model = (d) => ({ gw: { kind: GW.of(d), L0: {}, R0: {}, lw: 0, brk: 0 } });
const DT = 1 / 240;
const kinds = { pump: [], bolt: [], break: [] };
for (const d of G.WEAPONS) { const k = GW.of(d); if (k) kinds[k].push(d); }

// ---- 1
check(kinds.pump.length === G.WEAPONS.filter((d) => d.arch === 'shotgun').length - 1 && kinds.pump.every((d) => d.arch === 'shotgun'), `1 the pump guns: ${kinds.pump.map((d) => d.id).join(' ')}`);
check(kinds.bolt.length === G.WEAPONS.filter((d) => d.arch === 'sniper').length - 1 && kinds.bolt.every((d) => d.arch === 'sniper'), `1 the bolt rifles: ${kinds.bolt.map((d) => d.id).join(' ')}`);
check(kinds.break.length === 1 && kinds.break[0].id === 'g_widow' && !GW.of(G.WEAPON_BY_ID.n_phantom), '1 the side by side is broken open; the self-loading rifle works itself');
{ const up = G.upWeapon && G.upWeapon(G.WEAPON_BY_ID.g_widow, 'epic'); if (up) check(GW.of(up) === 'break', '1 the side by side raised to another rarity is one still'); }

// ---- 2
for (const d of [...kinds.pump, ...kinds.bolt]) for (const f of [1, 1.5, 2.5]) {
  const iv = 60 / d.rpm / f, M = model(d), w = { def: d, reloading: false }; cases.length = 0; T = G.game.time = T + 20;
  const plan = GW.shot(w, M, iv), S = GW.where(); let first = null, last = 0, open = 0, end = null;
  for (let t = 0; t < iv - 1e-9; t += DT) { G.game.time = T + t; GW.body(M, w, 0, false); const v = Math.max(S.slide, S.back, S.lift); if (v > 0.02) { if (first === null) first = t; last = t; } open = Math.max(open, S.slide, S.back); if (v < 0.02 && last && end === null) end = t; }
  const tail = Math.max(S.slide, S.back, S.lift), at = plan.kind === 'pump' ? plan.at : plan.at, lead = plan.kind === 'pump' ? first - plan.at : plan.at - first;
  const n1 = cases.length; for (let t = iv; t < iv + 2; t += DT) { G.game.time = T + t; GW.body(M, w, 0, false); }
  const O = GW.body(M, w, 0, false), still = Object.values(O).every((v) => Math.abs(v) < 0.002);
  const ok = open > 0.97 && tail < 0.02 && end !== null && end < iv && lead > -DT && lead < 0.09 && n1 === 1 && cases.length === 1 && Math.max(cases[0][1], cases[0][2]) > 0.4 && still;
  check(ok, `2 ${d.id} x${f}: the next shot ${iv.toFixed(3)} s off, worked ${first === null ? '-' : first.toFixed(3)}..${end === null ? '-' : end.toFixed(3)} (heard at ${at.toFixed(3)}, ${plan.k.toFixed(2)} times as fast), cases ${cases.length}`);
}

// ---- 3
const reload = (d, left, before, o) => {
  o = o || {}; const M = model(d), w = { def: d, atts: {}, mag: left, reloading: false }, s = { mag: d.mag, reload: d.reload * (o.k || 1), reloadSeq: 'shells', rpm: d.rpm }; T = G.game.time = T + 20; heard.length = cases.length = 0; stopped = 0;
  W.stats = () => s; if (before !== undefined) { GW.shot(w, M, 60 / d.rpm); for (let t = 0; t < before; t += DT) { G.game.time += DT; GW.body(M, w, 0, false); } }
  const n0 = cases.length; W.startReload(w, s); const T0 = G.game.time, r = { slides: 0, home: null, openAt: null, shut: null, dur: w.reloadDur, stopped: 0, w }; let was = 0;
  for (let t = 0; t < w.reloadDur + 0.5; t += DT) {
    G.game.time = T0 + t; if (w.reloading) { w.reloadT = Math.max(0, w.reloadDur - t); W.shellsIn(w, s); if (w.reloadT <= 0) { w.reloading = false; w.mag = s.mag; } }
    GW.body(M, w, 0, false); const S = GW.where(), v = Math.max(S.slide, S.open);
    if (v > 0.9 && was <= 0.9) { r.slides++; if (r.openAt === null) r.openAt = t; } if (v < 0.02 && was >= 0.02) r.home = t; was = v;
  }
  r.cases = cases.length - n0; r.stopped = stopped; return r;
};
for (const d of kinds.pump) for (const k of [1, 0.35]) {
  const a = reload(d, 0, undefined, { k }), pumps = heard.filter((h) => h[0] === 'rl_g_pump').length;
  check(a.slides === 1 && pumps === 1 && a.home < a.dur + 0.06 && a.cases === 1, `3 ${d.id}, reload x${k} from empty: ${a.dur.toFixed(2)} s, pumped once, home at ${a.home && a.home.toFixed(2)}`);
}
for (const d of kinds.pump.slice(0, 2)) {
  const b = reload(d, d.mag - 2), p1 = heard.filter((h) => h[0] === 'rl_g_pump').length; check(b.slides === 0 && p1 === 0 && b.cases === 0, `3 ${d.id} with rounds left: no pump`);
  const c = reload(d, d.mag - 2, 0.1), p2 = heard.filter((h) => h[0] === 'rl_g_pump').length; check(c.slides === 1 && p2 === 1 && c.cases === 1 && c.stopped >= 1, `3 ${d.id} loaded before its last shot was worked: pumped at the end, that shot's case out then, the first pump not heard`);
  const e = reload(d, d.mag - 2, 0.7), p3 = heard.filter((h) => h[0] === 'rl_g_pump').length; check(e.slides === 0 && p3 === 0 && e.cases === 0, `3 ${d.id} loaded after it was worked: no pump`);
}
for (const [left, n] of [[0, 2], [1, 1]]) for (const k of [1, 0.35]) {
  const d = kinds.break[0], r = reload(d, left, undefined, { k }), o = heard.filter((h) => h[0] === 'rl_c_open').length, c = heard.filter((h) => h[0] === 'rl_c_close').length;
  check(r.slides === 1 && o === 1 && c === 1 && r.cases === n && r.home < r.dur + 0.06, `3 ${d.id} with ${left} left, reload x${k}: ${r.dur.toFixed(2)} s, open at ${r.openAt && r.openAt.toFixed(2)}, ${r.cases} cases, shut at ${r.home && r.home.toFixed(2)}`);
}

// ---- 4
for (const d of kinds.bolt.slice(0, 2)) for (const plan of [null, [1]]) {
  const M = model(d), w = { def: d, reloading: true, reloadDur: 2.4, reloadT: 2.4, reloadPlan: plan }; T = G.game.time = T + 20; let o = null, s = null, was = 0;
  for (let t = 0; t < 3; t += DT) { G.game.time = T + t; w.reloadT = Math.max(0, 2.4 - t); if (!w.reloadT) w.reloading = false; GW.body(M, w, 0, false); const v = GW.where().back; if (v > 0.9 && o === null) o = t; if (v < 0.1 && was >= 0.1) s = t; was = v; }
  const a = (plan ? 0.1 : 0.12) * 2.4, b = (plan ? 0.8 : 0.85) * 2.4; check(o !== null && s !== null && Math.abs(o - a) < 0.12 && Math.abs(s - b) < 0.12, `4 ${d.id}'s bolt in a reload: open at ${o && o.toFixed(2)} (heard at ${a.toFixed(2)}), shut at ${s && s.toFixed(2)} (${b.toFixed(2)})`);
}
{
  const d = kinds.bolt[0], M = model(d), w = { def: d, reloading: false }; T = G.game.time = T + 20; stopped = 0; GW.shot(w, M, 2); G.game.time = T + 0.1; GW.body(M, w, 0, false); GW.drop(); const S = GW.where(); GW.body(M, w, 0, false);
  check(stopped === 1 && w.spent === true && S.back === 0, '4 put away before it was worked: its sound called off, nothing moves');
  stopped = 0; GW.shot(w, M, 2); G.game.time = T + 0.1 + 0.5; GW.drop(); check(stopped === 0 && !w.spent, '4 put away while it was worked: heard to its end');
}
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall fine'); process.exit(fails.length ? 1 : 0);
