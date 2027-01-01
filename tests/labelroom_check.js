'use strict';
// What a foe counts as, beside its name, gives way to another foe's name there (js/enemies.js labelRoom), with no page: the real
// E.updateBars over elements that have places - the text centred on where the bar was put, 14 px a letter, 20 px high.
//   node tests/labelroom_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P, E = G.enemies, ctx = H.ctx;
let bad = 0, reads = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
const el = (kind, bar) => ({ kind, bar, style: { setProperty() {} }, cl: new Set(), textContent: '', _h: '', get innerHTML() { return this._h; }, set innerHTML(v) { this._h = v; }, get firstChild() { return this._h || null; }, prepend() {}, remove() {},
  classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
  kid: {}, querySelector(s) { const k = s.split('.').pop(); if (k === 'tg') return null; return this.kid[k + s.length] || (this.kid[k + s.length] = this.kid[k + s.length] || (this.parts[k] = this.parts[k] || el(k, this))); }, parts: {},
  getBoundingClientRect() {
    reads++; const b = this.bar, x = parseFloat(b.style.left), y = parseFloat(b.style.top), t = (k) => (b.parts[k] ? String(b.parts[k].textContent).length * 14 : 0), w = t('lv') + t('nm'), box = (l, r) => ({ left: l, right: r, width: r - l, top: y - 40, bottom: y - 20 });
    if (this.kind === 'lv') return box(x - w / 2, x - w / 2 + t('lv')); if (this.kind === 'nm') return box(x - w / 2 + t('lv'), x + w / 2); if (this.kind === 'lbs') return b.aim ? box(x + w / 2 + 8, x + w / 2 + 8 + String(this._h).replace(/<u.*?<\/u>|<[^>]*>/g, '').length * 12) : box(0, 0); return box(x, x);
  } });
try {
  H.enter(H.area(1, 'combat', H.keys[0], 7)); E.list.length = 0; E.bars.length = 0; E.barRoot = { appendChild() {} };
  ctx.document = { createElement: () => { const e = el('bar'); e.bar = e; e.classList = { toggle(c, on) { if (c === 'aim') e.aim = on; }, add() {}, remove() {}, contains: () => false }; return e; }, documentElement: { classList: { contains: () => false } } };
  const at = new Map(); G.fx.project = (v, o) => { const e = E.list.find((q) => q.pos.x === v.x && q.pos.z === v.z), p = at.get(e); o.x = p[0]; o.y = p[1]; return true; };
  const undead = G.ENEMY_BY_ID.skeleton_normal, mk = (x, y, i) => { const pos = P.pos.clone(); pos.x += 5 + i; const e = { def: undead, pos, alive: true, hasLOS: true, height: 1.8, hp: 10, maxHp: 10, st: {}, level: 3, maxShield: 0, lastHitT: -99 }; at.set(e, [x, y]); E.list.push(e); return e; };
  const step = (n) => { for (let i = 0; i < (n || 1); i++) { ctx.NOW += 1000 / 60; G.game.time += 1 / 60; E.updateBars(); } };
  const a = mk(640, 360, 0), shown = () => a.bar.lb.style.visibility !== 'hidden';
  step(3); check(a.bar.el.aim && /アンデッド/.test(a.bar.lb.innerHTML) && shown(), 'alone: the words are shown');
  const b = mk(800, 362, 1); step(12); check(!shown(), 'another name right of it, under the words: they are away'); check(b.bar.nm.style.visibility === undefined, 'the other name stays');
  at.set(b, [800, 300]); step(12); check(shown(), 'that one higher up: shown again');
  at.set(b, [480, 362]); step(12); check(shown(), 'one to the left, clear of them: shown');
  at.set(b, [1000, 362]); step(12); check(shown(), 'one farther to the right: shown');
  at.set(b, [800, 372]); step(12); check(!shown(), 'half over them: away');
  let flips = 0, was = shown(); for (let i = 0; i < 120; i++) { at.set(b, [800 + (i % 2), 372]); step(); if (shown() !== was) { flips++; was = !was; } } check(flips === 0, 'no flicker with a bar that trembles');
  reads = 0; step(60); check(reads <= 8 * 4, `a second of it: ${reads} places read`); at.set(b, [100, 100]); step(10); reads = 0; step(60); check(reads === 0, 'nobody near: none');
  at.set(b, [650, 420]); at.set(a, [500, 360]); step(20); check(b.bar.el.aim && !a.bar.el.aim, 'the other one aimed at'); check(b.bar.lb.style.visibility !== 'hidden', 'and its words shown, with room');
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
