'use strict';
// The fields' own foes and their variants (js/fieldvars.js), checked without a browser (a second or two): the page's own list of
// scripts is loaded into a bare node vm (THREE and the page stubbed out) and asked
//   - that every foe of a field has the variants the table there leaves it, and only those, each with an id and a name of its own
//   - that a variant comes to the same sum as the common foes' (hp, blow, speed, size, shield, element ...), and fights as the foe it is of
//   - how much of a pool they are (game.js enemyPool): a field's own foes the share they always had, however many variants there are;
//     a variant from its depth on
//   - that what is looked up by a foe's id finds the foe a variant is of: its moves, their names, its skills
//   node tests/ffvar_check.js            (exit code 0 = all fine)
//   node tests/ffvar_check.js --table    (and what the pools come to, field by field)
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.env.DATA_ROOT ? path.resolve(process.env.DATA_ROOT) : path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// ---- a page that is not there (as in data_check.js) ----
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : stub()), apply: () => stub(), construct: () => stub() });
const store = { getItem: () => null, setItem() {}, removeItem() {} };
const ctx = {
  THREE: stub(), document: stub(), console: { log() {}, warn() {}, error() {}, info() {} }, Math, JSON, Date, Promise, Map, Set, WeakMap, Symbol, Proxy, Reflect, Object, Array, Number, String, RegExp, Error,
  setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, requestAnimationFrame() {}, performance: { now: () => 0 },
  localStorage: store, sessionStorage: store, navigator: { userAgent: '' }, location: { search: '', href: '', hostname: 'localhost' },
  addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720, Image: function () {}, AudioContext: function () {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
vm.createContext(ctx);
const FILES = [...read('index.html').matchAll(/<script src="js\/([^"?]+)\.js/g)].map((m) => m[1]);
for (const f of FILES) { try { vm.runInContext(read('js/' + f + '.js'), ctx, { filename: 'js/' + f + '.js', timeout: 8000 }); } catch (e) { /* (a script that wants a real page: not asked here) */ } }
const G = ctx.G, fails = [], fail = (what) => fails.push(what);
const done = () => { console.log(fails.length ? fails.slice(0, 40).map((f) => 'FAIL ' + f).join('\n') + `\nFFVAR CHECK FAILED (${fails.length})` : 'FFVAR CHECK PASSED'); process.exit(fails.length ? 1 : 0); };
for (const [k, v] of Object.entries({ 'the foes': G.ENEMIES, 'their variants': G.FieldVars, 'the pool': G.game && G.game.enemyPool, 'the moves': G.FoeMoves && G.FoeMoves.keyOf, 'the skills': G.FoeSkill && G.FoeSkill.choose, 'the names of the moves': G.Blame && G.Blame.moves })) if (!v) fail(k + ' did not load');
if (fails.length) done();

const FV = G.FieldVars, L = G.ENEMIES, BY = G.ENEMY_BY_ID, plain = L.filter((d) => d.fieldFoe && !d.base), vars = L.filter((d) => d.base), KEYS = G.ENEMY_VARIANTS.filter((v) => v.key !== 'normal');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- the list ----
{ const ids = L.map((d) => d.id), names = L.map((d) => d.name);
  for (const i of new Set(ids.filter((d, k) => ids.indexOf(d) !== k))) fail(`two foes called ${i}`);
  for (const n of new Set(names.filter((d, k) => names.indexOf(d) !== k))) fail(`two foes named ${n}`);
  for (const d of L) if (BY[d.id] !== d) fail(`${d.id}: not the one found by its id`);
  for (const id of Object.keys(FV.BODY)) if (!plain.some((d) => d.id === id)) fail(`the table of bodies knows ${id}, which is no foe`);
  if (plain.length < 2 || !vars.length) fail('no foes of the fields, or none of their variants');
}
for (const d of plain) for (const v of KEYS) {
  const q = BY[d.id + '_' + v.key], left = FV.left.some(([a, b]) => a === d.id && b === v.key);
  if (!!q === left) fail(`${d.id} ${v.key}: ${q ? 'made and left out' : 'neither made nor left out'}`);
  if (!!q !== FV.fits(d, v.key)) fail(`${d.id} ${v.key}: not as the table says`);
  if (q && q.revive && d.revive && v.revive) fail(`${q.id}: gets up twice over`);
  if (q && v.el && d.el) fail(`${q.id}: a second element`);
}

// ---- the sum: against the common foes, worked out here from what those came to ----
const near = (a, b, e) => Math.abs(a - b) <= e;
for (const q of vars) {
  const d = BY[q.base], v = KEYS.find((k) => k.key === q.variant), c = BY['brute_' + q.variant], n = BY.brute_normal; if (!d || !v) { fail(`${q.id}: of no foe, or no variant`); continue; }
  if (q.name !== v.prefix + d.name) fail(`${q.id}: named ${q.name}`);
  if (!near(q.hp, d.hp * v.hp, 0.51)) fail(`${q.id}: hp ${q.hp}`); if (!near(q.dmg, d.dmg * v.dmg, 0.51)) fail(`${q.id}: dmg ${q.dmg}`);
  for (const k of ['speed', 'size']) if (!near(q[k] / d[k], c[k] / n[k], 1e-6)) fail(`${q.id}: ${k} x${(q[k] / d[k]).toFixed(3)}, a common one's x${(c[k] / n[k]).toFixed(3)}`);
  if (q.shield !== Math.max(d.shield || 0, c.shield || 0)) fail(`${q.id}: shield ${q.shield}`);
  for (const k of ['revive', 'dodge', 'aura', 'blink']) if (!!q[k] !== (!!d[k] || !!c[k])) fail(`${q.id}: ${k} ${q[k]}`);
  if (q.el !== (c.el || d.el || null) || q.elem !== (c.elem || d.elem || null)) fail(`${q.id}: element ${q.el} ${q.elem}`);
  if (!same(q.elRes, c.el ? c.elRes : d.elRes)) fail(`${q.id}: resists ${JSON.stringify(q.elRes)}`);
  if (q.color !== c.color || q.eye !== c.eye || q.orn !== c.orn || q.vicon !== c.vicon) fail(`${q.id}: not marked as a common one`);
  if (q.unlockK !== c.unlockK) fail(`${q.id}: from ${q.unlockK}, a common one from ${c.unlockK}`);
  for (const k of ['plan', 'attack', 'skills', 'range', 'cd', 'ai', 'fields', 'fieldFoe', 'flyer', 'hover', 'plantFx', 'pack', 'sound', 'frontArmor', 'fromArea', 'cloak']) if (!same(q[k], d[k])) fail(`${q.id}: its ${k} is not ${d.id}'s`);
  if (!q.desc || /undefined|NaN|null/.test(q.desc + q.name) || !q.desc.startsWith(d.desc.split('\n')[0])) fail(`${q.id}: what is said of it: ${q.desc}`);
  if (!G.RARITY[q.rarity] || G.RARITY[q.rarity].tier < (G.RARITY[d.rarity] || { tier: 0 }).tier) fail(`${q.id}: rarity ${q.rarity}`);
}

// ---- the pools ----
const R = G.Run, deep0 = R.depthArea, sum = (a) => a.reduce((s, q) => s + q[1], 0), VK = Object.fromEntries(KEYS.map((v) => [v.key, BY['brute_' + v.key].unlockK])), TABLE = process.argv.includes('--table');
R.depthArea = (n) => n;
for (const f of new Set(R.TIERS.flat())) for (const n of [1, 10, 20, 30, 45]) {
  const p = G.game.enemyPool(n, f), own = p.filter((q) => q[0].fields), T = sum(p); if (!own.length) continue;
  const kin = new Map(); for (const q of own) { const b = q[0].base || q[0].id; if (!kin.has(b)) kin.set(b, []); kin.get(b).push(q); }
  const want = kin.size > 1 ? 0.4 : 0.25, have = sum(own) / T; if (!near(have, want, 1e-6)) fail(`${f} at ${n}: its own foes are ${(have * 100).toFixed(1)}% of what comes, not ${want * 100}%`);
  // (one the field favours weighs twice the other, one just come to its depth half as much again: three to one at the most)
  const fav = [...kin].map(([, l]) => sum(l)); if (Math.max(...fav) / Math.min(...fav) > 3 + 1e-6) fail(`${f} at ${n}: one of its foes crowds out the other (${fav.map((x) => (x / T * 100).toFixed(1)).join(' / ')})`);
  for (const [b, l] of kin) if (!l.some((q) => q[0].id === b)) fail(`${f} at ${n}: ${b} itself does not come`);
  for (const [d, w] of own) { if (!d.fields.includes(f)) fail(`${d.id} comes in ${f}`); if (d.base && VK[d.variant] > Math.floor((n - 1) / 5)) fail(`${d.id} comes at ${n}, before its depth`); if (!(w > 0)) fail(`${d.id}: weight ${w}`); }
  for (const d of vars) if (d.fields.includes(f) && VK[d.variant] <= Math.floor((n - 1) / 5) && !(d.fromArea > n) && !own.some((q) => q[0] === d)) fail(`${d.id} does not come in ${f} at ${n}`);
  if (TABLE) { const pc = (x) => (x * 100).toFixed(1); console.log(f.padEnd(10), String(n).padStart(2), `own ${pc(have)}%`, [...kin].map(([b, l]) => { const s = sum(l), of = (g) => sum(l.filter((q) => g(q[0]))) / s; return `${b} ${pc(s / T)}% (itself ${pc(of((d) => !d.base))}, variants ${pc(of((d) => d.base && d.variant !== 'abyss'))}, 深淵の ${pc(of((d) => d.variant === 'abyss'))})`; }).join('  ')); }
}
R.depthArea = deep0;

// ---- what is looked up by a foe's id ----
for (const q of vars) {
  const d = BY[q.base];
  if (G.FoeMoves.keyOf(q) !== G.FoeMoves.keyOf(d)) fail(`${q.id}: moves of ${G.FoeMoves.keyOf(q)}, not of ${G.FoeMoves.keyOf(d)}`);
  if (!same(G.Blame.moves(q), G.Blame.moves(d))) fail(`${q.id}: its blows are named ${JSON.stringify(G.Blame.moves(q))}, not ${JSON.stringify(G.Blame.moves(d))}`);
}
// (and no script asks for one of them by its own id alone: 'ff_x' compared with, or a table read by, a def's id without its .base)
for (const f of fs.readdirSync(path.join(ROOT, 'js')).filter((n) => n.endsWith('.js')).map((n) => 'js/' + n)) read(f).split('\n').forEach((l, i) => {
  if (/\.id\)? *(===|!==) *'ff_/.test(l) && !/\.base \|\| [\w.]+\.id\) *(===|!==) *'ff_/.test(l)) fail(`${f}:${i + 1} asks for a field's foe by .id alone (its variants have another): ${l.trim().slice(0, 100)}`);
});
{ const t = G.FoeSkill.TABLE || {}; for (const id of Object.keys(t)) if (id.startsWith('ff_') && !BY[id]) fail(`foeskill.js knows ${id}, which is no foe`); }

console.log(`${plain.length} foes of the fields, ${vars.length} variants of them, ${FV.left.length} left out`);
done();
