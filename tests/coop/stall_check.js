'use strict';
// The stand of the shared stall (js/coop/shop.js) while a guest asks for it: held for the one who chooses, let go when nobody does. The host's
// page and a guest's, both stand-ins, the messages carried by hand between them. No browser (under a second).
//   - answered in time: bought once, sold on the host's page, the stand held by nobody
//   - answered later than the guest waits (5 s): not bought, and the stand held by nobody (it stayed held from the others)
//   - asked for again after that and answered twice, the choice open: held still
// In a real shared game: tests/coop/minishop_test.js
//   node tests/coop/stall_check.js            (exit code 0 = all fine)
const fs = require('fs'), vm = require('vm'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'coop', 'shop.js'), 'utf8');
const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const at = { clone: () => ({ setY: () => at }) };
function page(role, id) {
  const timers = [], out = [], slots = [{ x: 0, y: 1, z: 0 }, { x: 2, y: 1, z: 0 }];
  const ware = (n, k) => ({ kind: 'item', obj: { id: n, icon: '', name: n }, price: 10, sold: false, slot: slots[k], pos: at, mesh: { visible: true } });
  const GM = { area: 3, state: 'playing', run: { coins: 100 }, shop: { mini: true, offers: [ware('a', 0), ware('b', 1)] }, bought: 0, resume() { GM.state = 'playing'; } };
  GM.buyOffer = (o) => { if (GM.choose) { GM.state = 'modal'; return; } GM.run.coins -= o.price; o.sold = true; GM.bought++; };
  const K = { id, role, live: true, players: new Map([0, 1, 2].map((i) => [i, { id: i, name: 'p' + i }])), handlers: {}, installSync() {}, send: (m) => out.push(m), feed() {} };
  const G = { Coop: K, U: { V: () => at, esc: (s) => s }, game: GM, Areas: { spawnMiniShop() {}, roadSync() {}, miniPrice: () => 10 }, player: { dead: false }, sfx: { ui() {} }, ui: { shakeInteract() {}, toastSmall() {}, toast() {} }, fx: { sparks() {}, ring() {}, smoke() {} }, world: { miniSlots: slots }, MidSave: {} };
  const ctx = { G, console, setTimeout: (f, ms) => timers.push([f, ms]), setInterval: () => 0, clearInterval() {}, performance: { now: () => 0 } }; ctx.window = ctx;
  vm.createContext(ctx); vm.runInContext(SRC, ctx); K.installSync();
  return { K, GM, out, late: () => timers.splice(0).forEach(([f, ms]) => { if (ms === 5000) f(); }) };
}
const pair = () => { const H = page('host', 0), A = page('guest', 1); return { H, A, up: () => A.out.splice(0).forEach((m) => H.K.handlers[m.t](Object.assign({}, m), 1)), down: () => H.out.splice(0).forEach((m) => A.K.handlers[m.t](Object.assign({}, m), 0)), held: () => (H.GM.shop._locks || {})[0], ask: () => A.GM.offerGate(A.GM.shop.offers[0]) }; };
{ const q = pair(); q.ask(); q.up(); q.down(); q.up(); check(q.A.GM.bought === 1 && q.H.GM.shop.offers[0].sold && q.held() === undefined, 'answered in time: bought once, sold for everyone, nobody holds it'); }
{ const q = pair(); q.ask(); q.up(); q.A.late(); q.down(); q.up(); check(q.A.GM.bought === 0 && !q.H.GM.shop.offers[0].sold && q.held() === undefined, 'answered too late: not bought, nobody holds it'); }
{ const q = pair(); q.A.GM.choose = true; q.ask(); q.A.late(); q.ask(); q.up(); q.down(); q.up(); check(q.A.GM.state === 'modal' && q.held() === 1, 'asked twice, answered twice, choosing now: held still'); }
console.log(fails.length ? `${fails.length} failed` : 'all fine'); process.exit(fails.length ? 1 : 0);
