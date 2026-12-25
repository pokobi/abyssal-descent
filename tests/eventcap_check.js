'use strict';
// No meeting on the road lays a curse, a boon or a familiar past what it stacks to (js/areas.js AR.EVENTS): every choice of every one of
// them is taken again and again - with nothing held, with the curses at their most, with everything at its most. No browser.
//   - 迷える魂's 狩られる者: at its most the choice stays and pays its coins as ever, says （最大）, and lays no more
//   - 囚われた精霊: the owl, the wolf, the owl's second; then the choice is shut and takes no HP
//   node tests/eventcap_check.js            (exit code 0 = all fine)
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');
const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
// whatever else the files ask for: something that can be called, read and gone through, and is nothing
const nothing = () => { const p = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : k in t && k !== 'name' && k !== 'length' ? t[k] : p), set: (t, k, v) => { t[k] = v; return true; }, apply: () => p, construct: () => p }); return p; };
const or = (o) => { const n = nothing(); return new Proxy(o, { get: (t, k) => (k in t || typeof k === 'symbol' ? t[k] : n) }); };
const store = { getItem: () => null, setItem() {}, removeItem() {} };
const ctx = { THREE: nothing(), document: nothing(), console, Math, JSON, localStorage: store, sessionStorage: store, navigator: { userAgent: '' }, location: { search: '', hostname: 'localhost' }, performance: { now: () => 0 }, setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, addEventListener() {}, removeEventListener() {}, requestAnimationFrame() {}, innerWidth: 1280, innerHeight: 720 };
ctx.window = ctx; vm.createContext(ctx);
const load = (f) => vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: 'js/' + f + '.js' });
for (const f of ['util', 'nums', 'data_weapons', 'data_items', 'data_armor', 'inventory', 'data_buffs']) load(f);
const G = ctx.G;
let paid = 0, cards = 0;
const P = or({ buffs: new Map(), skills: [null, null], weapons: [], equip: {}, hp: 100, permMaxHp: 0, stats: { maxHp: 100, luck: 0 }, has: (id) => P.buffs.has(id), freeSkill: () => 1, recalc() {},
  addBuff(id) { P.buffs.set(id, (P.buffs.get(id) || 0) + 1); } });
const GM = or({ area: 4, seed: 7, run: { coins: 1e6 }, buffPool: (f) => G.BUFFS.filter((b) => b.cat !== 'curse' && b.cat !== 'relic' && !b.skill && (P.buffs.get(b.id) || 0) < b.max && (f ? f(b) : true)), giveSkill() {}, giveWeapon() {} });
Object.assign(G, { player: P, game: GM, combat: or({ coins: (n) => { paid += n; }, coinsOf: (n) => n, payout() {}, temp() {} }), ui: or({ itemCard: () => { cards++; }, toast() {} }), sfx: nothing(), fx: nothing(), Classes: or({ hpK: () => 1 }), Run: or({ CYCLE: 5 }), MidSave: null, input: nothing(), weapons: nothing(), world: null, Areas: null });
load('areas'); const AR = G.Areas; AR.init();
const over = () => [...P.buffs].filter(([id, n]) => n > G.BUFF_BY_ID[id].max).map(([id, n]) => `${id} ${n}/${G.BUFF_BY_ID[id].max}`);
const ev = (id) => AR.EVENTS.find((e) => e.id === id), hold = (l) => { P.buffs.clear(); for (const b of l) P.buffs.set(b.id, b.max); };
const CURSES = G.BUFFS.filter((b) => b.cat === 'curse');
check(CURSES.length > 10 && AR.EVENTS.length > 8, `${CURSES.length} curses, ${AR.EVENTS.length} meetings`);
for (const [name, held] of [['nothing held', []], ['the curses at their most', CURSES], ['everything at its most', G.BUFFS]]) for (const e of AR.EVENTS) {
  const bad = new Set(); hold(held);
  for (let i = 0; i < 120; i++) { P.hp = 100; GM.run.coins = 1e6; GM.run.bx = null; for (const o of e.opts()) if (!o.disabled) o.run(); for (const s of over()) bad.add(s); }
  check(!bad.size, `${e.id}, ${name}: nothing past its most${bad.size ? ' - ' + [...bad].slice(0, 4).join(', ') : ''}`);
}
{ // 狩られる者 by name
  hold([]); const cut = () => ev('lost_soul').opts()[1], seen = [];
  for (let i = 0; i < 5; i++) { const o = cut(); paid = 0; cards = 0; o.run(); seen.push({ mark: o.sub.includes('（最大）'), off: !!o.disabled, paid, cards, n: P.buffs.get('c_hunted') }); }
  check(seen.map((s) => s.n).join() === '1,2,3,3,3', `魂を斬り払う five times: ${seen.map((s) => s.n).join()}`);
  check(seen.map((s) => (s.mark ? 1 : 0)).join('') === '00011' && seen.map((s) => s.cards).join('') === '11100', `said to be at its most then, and no card of it shown (${cut().sub})`);
  check(seen.every((s) => !s.off && s.paid === seen[0].paid && s.paid > 0), `the choice stays and pays as ever (${seen.map((s) => s.paid).join()})`);
}
{ // 囚われた精霊
  hold([]); const got = [];
  for (let i = 0; i < 5; i++) { P.hp = 100; const o = ev('spirit').opts()[0]; if (!o.disabled) o.run(); got.push(`${o.disabled ? 'shut' : 'open'} hp${P.hp} owl${P.buffs.get('z_owl') || 0} wolf${P.buffs.get('z_wolf') || 0}`); }
  check(got.join(' / ') === 'open hp60 owl1 wolf0 / open hp60 owl1 wolf1 / open hp60 owl2 wolf1 / shut hp100 owl2 wolf1 / shut hp100 owl2 wolf1', `the familiars: ${got.join(' / ')}`);
}
console.log(fails.length ? `${fails.length} failed` : 'all fine'); process.exit(fails.length ? 1 : 0);
