'use strict';
// The recoil of the guns (player.js addRecoil / updateRecoil, weapons.js W.RECOIL / recoilShot), checked without a browser (some seconds):
// the page's own scripts in a bare node vm, each kind of gun fired for real.
//   1 each round of a string is felt as a push on the view (never one even pull), and none of them makes the view skip
//   2 a long string climbs, then levels off and goes side to side: not one straight line to the end of the magazine
//   3 the firing over, the view is back where it was aimed; what was pulled down by hand meanwhile does not come back
//   4 the same at 30, 60, 144 and 240 frames a second
//   5 every part against it takes a clear share off; looking straight up leaves the aim where it was
//   node tests/recoil_check.js [-t]            (-t: the table of every gun too; exit code 0 = all fine; REPO=<dir>: another copy)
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
// (game.js keeps the player it made at the start in a variable of its own: here it is the one made below)
const src = (f) => { const s = read('js/' + f + '.js'); if (f === 'weapons') { const k = 'W.recoilStance = function (s) {'; if (s.split(k).length !== 2) throw new Error('mark'); return s.replace(k, 'W._setP = (x) => { P = x; }; ' + k); } return f === 'game' ? s.replace('GM.price = function (base, noVisits) {', 'GM._do = doInteract; $& P = G.player;') : s; };
for (const f of [...read('index.html').matchAll(/<script src="js\/([^"?]+)\.js/g)].map((m) => m[1])) { try { vm.runInContext(src(f), ctx, { filename: 'js/' + f + '.js', timeout: 8000 }); } catch (e) { /* (a script that wants a real page) */ } }
const G = ctx.G, IV = G.Inv, W = G.weapons, GM = G.game, fails = [];
const check = (ok, what) => { if (!ok) fails.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const real = G.save.mark; G.save = { data: { settings: {}, armStars: [], records: {}, codex: { items: {}, enemies: {}, kills: {}, buffs: {}, bosses: {} } }, write() {}, mark: real };
G.sfx = stub(); G.fx = stub(); G.scene = stub(); G.Meta = null; G.world = stub(); G.combat = stub();
G.ui = new Proxy({ toastSmall() {}, toast() {}, choice: (t, d, o) => o[0].onPick() }, { get: (t, k) => (k in t ? t[k] : stub()) });
const Pl = G.Player || G.player.constructor, P = Object.create(Pl.prototype), items = () => G.save.data.codex.items, has = (id) => !!items()[id];
Object.assign(P, { cls: 'soldier', buffs: new Map(), temps: new Map(), hp: 100, skills: [null], perks: [], weapons: [], wIdx: 0, meleeMode: false, isel: {}, st: {}, stats: { maxHp: 100, weaponSlots: 2 }, pos: { clone: () => ({ add: () => ({}) }) }, recalc() {} });
G.player = P; W.equip = () => {}; W.melee = stub(); W.switchTo = () => {}; W.gunsInOrder = () => P.weapons.slice();
GM.run = { coins: 1e6 }; GM.state = 'playing';
const wipe = () => { for (const k in items()) delete items()[k]; };
const fresh = (gun, blade) => { P.weapons = gun ? [W.make(gun)] : []; P.melee = W.makeMelee(blade || 'fists'); P.equip = { head: null, chest: null, legs: null, hands: null, feet: null }; P.spec = { g: IV.container(3, 1, 'x', 'spec'), c1: IV.container(3, 1, 'x', 'spec'), h: IV.container(1, 1, 'x', 'spec') }; P.spec.g.accept = P.spec.c1.accept = P.spec.h.accept = () => false; P.bag = IV.container(10, 8, 'x', 'bag'); wipe(); };
ctx.THREE = { MathUtils: { degToRad: (x) => x * Math.PI / 180, clamp: (x, a, b) => Math.max(a, Math.min(b, x)) } }; W._setP(P); P.grounded = true; P.crouching = false; P.sliding = false; P.speedH = 0; W.adsT = 1; G.world = null;
const DEG = 180 / Math.PI, st0 = Object.assign({ fireRate: 0, reloadSpeed: 0, magSize: 0, spread: 0, recoil: 0, adsSpeed: 0, range: 0, headMul: 0, pierce: 0, ricochet: 0, ammoSave: 0, critChance: 0, crouchRecoil: 0 }, P.stats);
P.has = () => false; P.lv = () => 0;
// (as in the game: the clock first, then the view; the shots after it in the same frame)
const step = (dt) => { GM.time += dt; Pl.prototype.updateRecoil.call(P, dt); };
// n shots of a gun (o.atts on it), aimed; o.pull: degrees a second pulled down by hand; -> the view's path in degrees
function fire(id, n, o) {
  o = o || {}; const w = W.make(id); w.atts = Object.assign({}, o.atts); w.ver = (w.ver || 0) + 1; P.stats = Object.assign({}, st0); const s = W.stats(w), iv = 60 / s.rpm, dt = 1 / (o.fps || 240), burst = s.burst || 1;
  P.pitch = o.from || 0; P.yaw = 0; P.rc = null; P.lastShotT = -99; GM.time = 100; w.rcSide = 1;
  const at = [], low = [], side = [], all = []; let t = 0, next = 0, k = 0, peak = -9, lo = 9, hand = 0;
  while (k < n || t < next - 1e-9) {
    if (t >= next - 1e-9 && k < n) { if (k) { low.push(P.pitch * DEG); side.push(P.yaw * DEG); } W.recoilShot(w, s); P.lastShotT = GM.time; k++; next += burst > 1 && k % burst === 0 ? s.burstDelay || 0.3 : iv; at.push(-9); }
    step(dt); t += dt; at[k - 1] = Math.max(at[k - 1], P.pitch * DEG); peak = Math.max(peak, P.pitch * DEG); all.push(P.pitch * DEG);
    if (o.pull) { const dp = -o.pull / DEG * dt; hand += dp; P.pitch += dp; if (P.rc && P.rc.x > 0) P.rc.x = Math.max(0, P.rc.x + dp); }
  }
  low.push(P.pitch * DEG); side.push(P.yaw * DEG); const path = []; for (let i = 0; i < 1.5 / dt; i++) { step(dt); path.push(P.pitch * DEG); }
  return { at, low, side, all, peak, path, rest: P.pitch * DEG, restY: P.yaw * DEG, s, iv, hand: hand * DEG };
}
const mean = (n, f) => { let a = 0; for (let i = 0; i < n; i++) a += f(); return a / n; };
const first = (arch) => G.WEAPONS.find((x) => x.arch === arch && !x.legacy), f1 = (x) => x.toFixed(1).padStart(6);
if (process.argv.includes('-t')) {
  console.log('aimed: arch      gun         1 shot | after 1 s | whole magazine | down between shots | side: widest | left after');
  for (const arch of Object.keys(W.RECOIL)) {
    const d = first(arch); if (!d) continue; const s = fire(d.id, 1).s, n1 = Math.min(s.mag, s.burst > 1 ? 9 : Math.max(1, Math.round(s.rpm / 60)));
    const m = (n, g) => mean(24, () => g(fire(d.id, n)));
    console.log('  ' + arch.padEnd(12) + d.id.padEnd(12) + f1(m(1, (r) => r.peak)) + ' |' + f1(m(n1, (r) => r.peak)) + ` (${n1})`.padEnd(5) + '|' + f1(m(s.mag, (r) => r.peak)) + ` (${s.mag})`.padEnd(6) + '|' + f1(m(n1, (r) => r.at.slice(0, 6).reduce((a, x, i) => a + x - r.low[i], 0) / Math.min(6, r.at.length))) + ' |' + f1(m(Math.min(s.mag, 40), (r) => Math.max(...r.side) - Math.min(...r.side))) + ' |' + f1(m(n1, (r) => r.rest)));
  }
}
const AUTO = ['smg', 'rifle', 'lmg', 'minigun', 'nail'], ALL = Object.keys(W.RECOIL).filter(first);
{ const bad = []; for (const a of ['smg', 'rifle', 'lmg']) { const id = first(a).id, q = [0, 0, 0]; for (let k = 0; k < 8; k++) { const r = fire(id, 10, { fps: 120 }), d = r.all.map((x, i) => x - (i ? r.all[i - 1] : 0)), m = r.low[8] / 9; q[0] += Math.max(...d) / 8; q[1] += Math.max(...d) / (d.reduce((t, x) => t + x, 0) / d.length) / 8; q[2] += r.at.slice(1, 8).reduce((t, x, i) => t + x - r.low[i + 1], 0) / 7 / m / 8; } if (q[0] > 0.5 || q[1] < 1.9 || q[1] > 4 || q[2] < 0.02 || q[2] > 0.3) bad.push(`${a} ${q[0].toFixed(2)} deg, ${q[1].toFixed(1)}x, back ${Math.round(q[2] * 100)}%`); } check(!bad.length, 'each round of a string is felt as a push, and none makes the view skip' + (bad.length ? ': ' + bad.join('; ') : '')); }
{ const r = fire('g_breacher', 1, { fps: 120 }), d = r.all.map((x, i) => x - (i ? r.all[i - 1] : 0)); check(Math.max(...d) < r.peak * 0.3, `a single heavy shot heaves, it does not skip (${Math.max(...d).toFixed(2)} deg in its fastest frame, ${r.peak.toFixed(1)} in all)`); }
{ const up = (id, n) => mean(30, () => fire(id, n).peak), r = up('r_judge', 1), bad = G.WEAPONS.filter((x) => x.arch === 'burst').map((d) => [d.id, up(d.id, fire(d.id, 1).s.burst)]).filter((q) => !(q[1] > 1.2 && q[1] < r * 0.8)); check(!bad.length, `one pull of a burst rifle's trigger climbs well under a revolver's shot (${r.toFixed(1)} deg) ${bad.map((q) => q[0] + ' ' + q[1].toFixed(1)).join(', ')}`); }
{ const bad = []; for (const a of AUTO) { const n = fire(first(a).id, 1).s.mag, q = Math.min(n, a === 'minigun' ? 60 : 30), h = Math.floor(q / 2), up = mean(12, () => { const l = fire(first(a).id, q).low; return (l[q - 1] - l[h]) / Math.max(0.01, l[h]); }); if (!(up < 0.45)) bad.push(a + ' ' + up.toFixed(2)); } check(!bad.length, 'the second half of a long string climbs far less than the first' + (bad.length ? ': ' + bad.join(', ') : '')); }
{ const sd = mean(12, () => { const x = fire('a_ranger', 30).side, a = x.slice(0, 8), b = x.slice(10); return (Math.max(...b) - Math.min(...b)) / Math.max(0.3, Math.max(...a) - Math.min(...a)); }); check(sd > 1.4, `and goes side to side instead (${sd.toFixed(1)}x as wide as over the first shots)`); }
{ const c = []; for (let i = 0; i < 8; i++) c.push(fire('a_ranger', 30).side); const m = c[0].map((x, i) => c.reduce((a, q) => a + q[i], 0) / 8), own = Math.max(...m) - Math.min(...m), off = Math.sqrt(c.reduce((a, q) => a + q.reduce((e, x, i) => e + (x - m[i]) ** 2, 0) / 30, 0) / 8); check(own > off * 1.5, `the gun's own path shows through the wander (${own.toFixed(1)} deg of it, ${off.toFixed(1)} of wander)`); }
{ const bad = []; for (const a of ALL) { const r = fire(first(a).id, Math.min(20, fire(first(a).id, 1).s.mag)); if (Math.abs(r.rest) > 0.12 || Math.abs(r.restY) > 0.12) bad.push(`${a} ${r.rest.toFixed(2)}/${r.restY.toFixed(2)}`); if (Math.min(...r.path) < -0.05) bad.push(a + ' under the aim'); } check(!bad.length, 'the firing over, the view is back where it was aimed' + (bad.length ? ': ' + bad.join(', ') : '')); }
{ const r = fire('a_ranger', 10, { pull: 4 }), h = r.path[r.path.length - 1]; check(h > -0.15 && h < 0.15, `pulled down by hand while firing (${(-r.hand).toFixed(1)} deg): it does not sink under the aim afterwards (${h.toFixed(2)})`); const q = fire('a_ranger', 10, { pull: 20 }); check(Math.abs(q.rest - q.low[q.low.length - 1]) < 1.2, `pulled down past it: it stays where the hand left it (${q.low[q.low.length - 1].toFixed(1)} -> ${q.rest.toFixed(1)})`); }
{ const bad = []; const r0 = Math.random; for (const a of ['rifle', 'smg', 'shotgun', 'minigun', 'pistol']) { Math.random = () => 0.5; const n = a === 'shotgun' ? 1 : 10, v = [30, 60, 144, 240].map((fps) => fire(first(a).id, n, { fps }).low[n - 1]); Math.random = r0; if (Math.max(...v) - Math.min(...v) > Math.max(0.35, v[3] * 0.12)) bad.push(a + ' ' + v.map((x) => x.toFixed(1)).join('/')); } check(!bad.length, 'the same at 30, 60, 144 and 240 frames a second' + (bad.length ? ': ' + bad.join(', ') : '')); }
{ const up = (atts) => mean(40, () => fire('a_ranger', 11, { atts }).peak), b = up({}), g = up({ under: 'u_vgrip' }), all = up({ under: 'u_vgrip', muzzle: 'm_brake', stock: 'k_heavy' }); check(g < b * 0.8 && all < b * 0.6 && all > b * 0.3, `the parts against it: ${b.toFixed(1)} deg bare, ${g.toFixed(1)} with a vertical grip, ${all.toFixed(1)} with a grip, a brake and a heavy stock`);
  const back = (atts) => { const p = fire('a_ranger', 10, { atts }).path, a = p[0]; return p.findIndex((x) => x < a * 0.3) / 240; }; const t0 = mean(8, () => back({})), t1 = mean(8, () => back({ stock: 'k_heavy' })); check(t1 < t0 * 0.85, `a heavy stock brings it back sooner (${t0.toFixed(2)} s -> ${t1.toFixed(2)} s)`); }
{ const r = fire('g_breacher', 1, { from: 1.53 }); check(Math.abs(r.rest - 1.53 * DEG) < 0.2, `looking straight up: the aim is where it was afterwards (${(1.53 * DEG).toFixed(1)} -> ${r.rest.toFixed(1)})`); }
console.log(fails.length ? `\nRECOIL CHECK FAILED (${fails.length})` : '\nRECOIL CHECK PASSED');
process.exit(fails.length ? 1 : 0);
