'use strict';
// A guardian made to go through its moves, on the page of the one who hosts (boss_through_test, boss_mark_test). Its own draw stands (choose:
// the form it is in, one big move at a time), but of the moves it may make now it takes the one made least: all of them once, then again those
// whose blows are looked for. As it draws, it is stood at the distance that move asks for, its face to the one it goes for. The game is stepped
// at 60 a second as fast as the page can: nothing hangs on how busy the machine is, or on what the dice bring within so many seconds.
// Whom a move is for is drawn as it begins, host.js BS.update: here it is the one asked for. (A strong foe of the hunt goes for whom it sees, the
// other is unseen; and it has a draw of its own in one with its moves: that one is only let go.)
// Used after the test has pinned everyone (window.__at) and keeps the blows it counts in window.__blows: [whom, when, ...].
const page = function () {
  const BS = G.bosses, K = G.Coop, DT = 1 / 60, R0 = BS.reach, idOf = (a) => a.id || a.k;
  // (the molten mass keeps no list: which it may make in its first form, and from how far)
  const HEAP = { slam: [0, 12.8], swipe: [0, 10.5], spit: [6, 40], river: [0, 40], wave: [0, 26] };
  const aimed = () => { const D = window.__D, t = D.aim === 'guest' ? K.players.get(1).to : null; return t ? [t.x, t.z] : [window.__at[0], window.__at[2]]; };
  const take = (b, L) => {
    const D = window.__D, n = (a) => D.n[a.id] || 0; for (const a of L) D.seen[a.id] = 1;
    const fresh = L.filter((a) => !n(a)), hot = L.filter((a) => D.hit[a.id]), of = fresh.length ? fresh : hot.length ? hot : L, a = of.reduce((p, q) => (n(q) < n(p) ? q : p));
    const [x, z] = aimed(), c = G.world.arenaCenter, l = Math.hypot(c.x - x, c.z - z) || 1, d = Math.max(a.min + 0.6, Math.min(a.max - 0.8, 5.5));
    b.pos.x = x + (c.x - x) / l * d; b.pos.z = z + (c.z - z) / l * d; b.yaw = Math.atan2(x - b.pos.x, z - b.pos.z);
    D.n[a.id] = n(a) + 1; D.cur = a.id;
    return a;
  };
  BS.reach = function (list) {
    const D = window.__D, b = BS.active; if (!D || !D.on || !list.length) return R0.apply(BS, arguments);
    const own = list.filter((a) => !a.minions && a.k !== 'dispatch'), L = own.length ? own : list; // (nobody else called in: theirs are not its blows)
    const a = take(b, L.map((q) => ({ id: idOf(q), min: q.min || 0, max: q.max || 40 }))); return [L.find((q) => idOf(q) === a.id)];
  };
  window.__drill = (secs, aim, goal) => {
    const b = BS.active, P = G.player; let D = window.__D;
    if (!D || D.b !== b || aim !== undefined) {
      D = window.__D = { b, aim, goal, on: true, t: 0, n: {}, hit: {}, seen: {}, to: [0, 0], act: b.act, cur: '', own: /^fb_/.test(b.def.id) }; __blows.length = 0;
      b.graceT = 0; b.state = 'fight'; delete b.update;
      if (b.def.id === 'fb_foundry') b.choose = function () { const w = b.attackList(), a = take(b, w.filter((k) => HEAP[k]).map((k) => ({ id: k, min: HEAP[k][0], max: HEAP[k][1] }))); b.forceAttack(w.indexOf(a.id)); };
    }
    const want = D.aim === 'guest' ? 1 : 0;
    for (let i = 0; i < secs / DT; i++) {
      if (b.act && !b.hu) { b._cpT = want; b._cpHad = true; }
      b.hp = b.maxHp; P.hp = P.stats.maxHp; if (b.cd > 0.3) b.cd = 0.3; P.smokeT = D.aim === 'guest' ? 1 : 0; P.pos.set(...window.__at); P.vel.set(0, 0, 0);
      const n0 = __blows.length; G.game.step(DT, 1); D.t += DT;
      if (b.act && b.act === D.act && D.told !== b.act) { D.told = b.act; D.to[b._cpRp ? 1 : 0]++; } // (whom it goes for, a step into the move)
      D.act = b.act;
      if (__blows.length > n0) D.hit[D.cur] = (D.hit[D.cur] || 0) + __blows.length - n0;
    }
    const left = Object.keys(D.seen).filter((k) => !D.n[k]);
    return JSON.stringify({ t: D.t, done: __blows.length >= D.goal && !left.length && (!D.own || Object.keys(D.n).length > 0) });
  };
  window.__drillEnd = () => { const D = window.__D; D.on = false; delete D.b.choose; D.b.update = () => {}; G.player.smokeT = 0; return JSON.stringify({ t: +D.t.toFixed(0), n: D.n, hit: D.hit, to: D.to }); };
  return 1;
};
// h: the host's page. goal: so many blows, and every move it has made once - then it is over; most: the game's seconds it is given at most.
// Returns the blows; what it did is said in a line
module.exports = (h) => {
  let put = false;
  return async (name, aim, goal, most) => {
    if (!put) { await h.eval(`(${page.toString()})()`); put = true; }
    let r = JSON.parse(await h.eval(`__drill(2, '${aim || ''}', ${goal})`));
    while (!r.done && r.t < (most || 100)) r = JSON.parse(await h.eval('__drill(2)'));
    const s = JSON.parse(await h.eval('__drillEnd()')), L = JSON.parse(await h.eval('JSON.stringify(__blows)'));
    console.log(`      ${name}: ${s.t} s, moves at the host ${s.to[0]}, at the guest ${s.to[1]}: ` + (Object.keys(s.n).map((k) => `${k} x${s.n[k]}: ${s.hit[k] || 0}`).join(', ') || `${L.length} blows`));
    return L;
  };
};
