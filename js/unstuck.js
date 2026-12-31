'use strict';
// A way on where a run stands still. What each thing here answers to never happens in ordinary play (tests/unstuck_check.js,
// tests/coop/unstuck_test.js): whatever brings it about is a fault of its own, to be mended where it is, and is written into the measuring
// report as it is found (perfmon.js PF.note) - nothing is shown. Nothing of what an area pays, how hard it is or how long it takes is
// changed: what is done here goes the game's own way (GM.clearArea, the gates, the guardian's fall), once.
//  - The gates of a cleared area (US.GATE s): none of them open - they are opened; everyone who is up stands inside the same open one and
//    nobody has a choice left to make, and still nothing comes of it - they go through.
//  - The guardian's hall (US.GATE s): everyone up stands before its shut door - it opens; everyone up is past it and the fight has not
//    begun - it begins. Once it is on, one who is up and still out on the road, the way in shut behind the others (US.GATE s) - is brought in.
//  - Foes nobody can get at (US.FOES s): of those the area waits for not one is struck, seen, or on ground there is a way to - they go.
//    The great foes of an elite area all gone and not all of them counted (US.FELL s) - they are.
//  - One whose own frame fails again and again (enemies.js, multiboss.js: _bad) stands where it is for good, it may be where no blow lands: it
//    is there only as long as somebody strikes it now and then (US.FOES s) - a foe goes as those above, a guardian counts as down.
//  - The guardian's fall (US.FELL s): all of them down, or none there to fight, and nothing has come of it - its fall is played out; the
//    last one's, with no rift to leave by - it opens.
//  - A boon owed and its screen never up (US.FELL s): it comes up. (This and being brought into the hall are each page's own; all the others
//    are the host's in a shared game, and the guests follow it as they always do.)
// Hooks for a shared game (coop/sync.js): US.auth () => whether this page decides, US.standing () => those who are up, as { pos, busy }
// (busy: a choice of theirs still open, or a 秘伝の書 of theirs still to be picked up, US.held: the gates keep them back for it, tome.js),
// US.pass (kind) => through a gate of that kind, US.openHall () => the hall's door open for everyone. A world with quiet set is left alone.
(function () {
  const US = (G.Unstuck = {});
  US.GATE = 10; US.FOES = 60; US.FELL = 20; US.DRY = 15;
  US.on = true;
  US.done = []; // (what was done here since the page was opened, for the tests and the report)
  const GM = () => G.game, P = () => G.player;
  US.auth = () => true;
  US.held = () => !!(G.Tome && G.Tome.mustPick && G.Tome.mustPick()) || GM().boonAway().length > 0; // (nor with a boon's cards put aside)
  // (alone the gates take nobody through but in play itself: not with a boon to choose or the bag open, walking about as one may)
  US.standing = () => (P().dead ? [] : [{ pos: P().pos, busy: GM().state !== 'playing' || US.held() }]);
  // (the shrine's trial under way: its veil may stand between those inside it and every foe of the area, for as long as it lasts)
  const trial = () => { const s = G.Shrine && G.Shrine.st; return !!s && s.w === G.world && (s.phase === 'call' || s.phase === 'fight'); };
  US.pass = null; US.openHall = null;
  const T = {};
  let world = null, look = 0, sawGuardian = null, fellIn = null;
  const zero = () => { for (const k in T) T[k] = 0; };
  // how long, in the game's own time (or the wall's: US.tick), a thing has stood so without a break
  const long = (k, is, dt, lim) => { T[k] = is ? (T[k] || 0) + dt : 0; if (T[k] < lim) return false; T[k] = 0; return true; };
  const told = (what) => {
    const g = GM(), s = `unstuck: ${what} (area ${g.area} ${g.stage}, ${G.world && (G.world.field || G.world.biome) || '-'})`;
    US.done.push(s); if (US.done.length > 40) US.done.shift();
    if (G.Perf && G.Perf.note) G.Perf.note(s);
    console.warn(s);
  };

  // ---------------- the gates ----------------
  // the box a gate is gone through by (a shared game keeps it aside: _r), a little wider
  const boxOf = (t) => t._r || t;
  const inGate = (p) => {
    for (const t of G.world.triggers) {
      if (t.kind !== 'exit' || !t.exit || !t.exit.open) continue;
      const r = boxOf(t); if (p.x > r.x0 - 0.4 && p.x < r.x1 + 0.4 && p.z > r.z0 - 0.4 && p.z < r.z1 + 0.4) return t;
    }
    return null;
  };
  function gates(dt) {
    const g = GM(), w = G.world, ex = w.exits || [];
    if (!g.areaCleared || !ex.length || (g.stage === 'boss' && G.Run.isLast(g.area))) { T.shut = T.gate = 0; return; }
    if (long('shut', !ex.some((e) => e.open), dt, US.GATE)) { told('a cleared area had no gate open: opened'); G.Areas.openGates(true); return; }
    const L = US.standing(), at = L.map((q) => (q.busy ? null : inGate(q.pos)));
    if (long('gate', L.length > 0 && !!at[0] && at.every((t) => t === at[0]), dt, US.GATE)) {
      const kind = at[0].exit.type || 'combat';
      told(`everyone stood in the open gate (${kind}) and nothing came of it: gone through`);
      if (US.pass) US.pass(kind); else through(kind);
    }
  }
  function through(kind) {
    const g = GM(), f = document.getElementById('fade'); g.transitioning = true; f.classList.add('on');
    if (G.Haul) G.Haul.settle();
    const w = G.world;
    setTimeout(() => {
      const end = () => { g.transitioning = false; f.classList.remove('on'); };
      if (g.state === 'dead' || G.world !== w || !g.run || g.run._quit) { end(); return; }
      try { g.enterArea(g.area + 1, kind); } catch (e) { console.error(e); }
      (g._warmP || Promise.resolve()).then(end);
    }, 650);
  }

  // ---------------- the guardian's hall ----------------
  function hall(dt) {
    const g = GM(), w = G.world, b = w.bossGate;
    if (g.stage !== 'boss' || g.bossEngaged || g.areaCleared || !b || !w.arenaD) { T.door = T.past = 0; return; }
    const L = US.standing(), dz = w.slideDoor ? w.slideDoor.z : b.z1, dx = w.slideDoor ? w.slideDoor.x : b.x;
    // (measured from the door itself, not from where the shared game has everyone gather)
    const before = (p) => p.z > dz - 0.5 && p.z - dz < 9 && Math.abs(p.x - dx) < 9, past = (p) => p.z < (w.ledgeZ || w.arenaD) - 5;
    if (long('door', !!w.hallShut && L.length > 0 && L.every((q) => !q.busy && before(q.pos)), dt, US.GATE) && US.openHall) { told('everyone stood before the shut door of the hall: opened'); US.openHall(); }
    if (long('past', L.length > 0 && L.every((q) => past(q.pos)), dt, US.GATE)) { told('everyone was in the hall and the fight had not begun: begun'); g.engage(); }
  }

  // (the way in is never opened again, not after the fight either, and what leads on lies in the hall: out here one could neither fight nor leave)
  function outside(dt) {
    const g = GM(), w = G.world, b = w.bossGate, p = P();
    if (!long('out', g.stage === 'boss' && !!g.bossEngaged && !!b && !!w.arenaCenter && !p.dead && p.pos.z > (w.ledgeZ || b.z0), dt, US.GATE)) return;
    told(`left outside the hall at ${[p.pos.x, p.pos.y, p.pos.z].map((v) => Math.round(v * 10) / 10)}, the way in shut: brought in`);
    p.pos.copy(g.hallSpot(w)); p.vel.set(0, 0, 0); p.lastSafe.copy(p.pos);
  }

  // ---------------- foes nobody can get at ----------------
  const counts = (e) => e.alive && !e.boss && !e.ignoreCount && !e.ally && e.def.id !== 'mimic_gold';
  const E1 = new THREE.Vector3(), broken = (e) => (e._bad | 0) > 60;
  // seen by someone who is up. (One that goes under the ground is not to be hit there, seen across a pit or not: only the ground over it counts)
  function seen(w, p, up, o, L) {
    if (o.burrowed || !Number.isFinite(p.x + p.y + p.z)) return false;
    for (const q of L) { E1.set(q.pos.x, q.pos.y + 1.5, q.pos.z); if (w.los(E1, up)) return true; }
    return false;
  }
  // on ground there is a way to: by the level's own word (w.reachMask), and with m by a look at the ground as it is now as well
  function within(w, p, o, m) {
    if (!Number.isFinite(p.x + p.y + p.z)) return false;
    if (!w.nf || !w.navIdx) return true;
    const i = w.navIdx(p.x, p.z, p.y + 0.6); if (i < 0 || w.nb[i]) return false;
    return (!w.reachMask || !!w.reachMask[i]) && (!m || m.some((r) => r[i])) && Math.abs(w.nf[i] - p.y) < (o.flyer ? 14 : 2.6);
  }
  function foes(dt) {
    const g = GM(), w = G.world, O = g.objective, k = O && O.kind;
    if (g.areaCleared || !O || O.done || (k !== 'exterminate' && k !== 'hunt' && k !== 'elite') || trial()) { T.foes = T.gone = T.dry = 0; return; }
    look += dt; if (look < 1) return; const d = look; look = 0;
    const L = US.standing(); if (!L.length) return; // (all down: nobody to get at anything)
    let list;
    if (k === 'elite') list = G.Hunt.plan && G.Hunt.plan.w === w ? G.Hunt.plan.list.filter((e) => !e.down && e.b && !e.b.dead).map((e) => e.b) : [];
    else { list = G.enemies.list.filter(counts); if (k === 'hunt' && O.wave >= O.waves.length) list = list.filter((e) => e.marked); }
    // (struck since the last look: somebody can)
    let hit = false; for (const e of list) if (e._usHp !== e.hp) { e._usHp = e.hp; hit = true; }
    hit = hit || list.some((e) => !broken(e) && seen(w, e.pos, e.centerPos ? e.centerPos() : E1.clone().set(e.pos.x, e.pos.y + 1.6, e.pos.z), e, L));
    // (not one of them struck nor seen for a while: the level's word that there is a way to them is looked into)
    T.dry = hit || !list.length ? 0 : (T.dry || 0) + d;
    const m = T.dry > US.DRY && w.nf && w.waysFrom ? w.waysFrom(L.map((k) => k.pos)) : null;
    // (the great foes of an elite area all gone, and it does not have them so)
    if (long('gone', k === 'elite' && !list.length && O.placed > 0 && O.down < O.placed && !!(G.Hunt.plan && G.Hunt.plan.w === w && G.Hunt.plan.done), d, US.FELL)) { told(`the elite foes were gone and ${O.placed - O.down} of them not counted: over`); O.down = O.placed; return; }
    if (!long('foes', list.length > 0 && !hit && !list.some((e) => !broken(e) && within(w, e.pos, e, m)), d, US.FOES)) return;
    told(`${list.length} foe(s) nobody could get at (${list.map((e) => `${(e.def || {}).id} ${e.state || ''} ${[e.pos.x, e.pos.y, e.pos.z].map((v) => Math.round(v * 10) / 10)}`).slice(0, 4).join('; ')}): gone`);
    for (const e of list) {
      if (!Number.isFinite(e.pos.x + e.pos.y + e.pos.z)) e.pos.copy(w.spawn || P().pos);
      if (k === 'elite') { e.hp = 0; e.kill(); continue; }
      e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: 'clear', proc: true }, 0);
    }
  }

  // ---------------- the guardian's fall ----------------
  function up(b, dt) {
    if (b.dead) return false;
    if (!broken(b) || b._usHp !== b.hp) { b._usHp = b.hp; b._usT = 0; } else b._usT += dt;
    return b._usT < US.FOES;
  }
  function fall(dt) {
    const g = GM(), w = G.world;
    if (g.stage !== 'boss' || !g.bossEngaged || g.won) { T.fell = T.rift = 0; return; }
    const L = G.bosses.all(); if (L.length) sawGuardian = L[0];
    if (!g.areaCleared) {
      let n = 0; for (const b of L) if (up(b, dt)) n++;
      if (!long('fell', !(g.bossStartT > 0) && !n, dt, US.FELL)) return;
      // (played out here once a hall, and what still lies there of the guardians goes first: its own end, come after all, would pay a second
      // time. Played out and the area not cleared by it all the same: cleared)
      if (fellIn === w) { told('the guardian\'s fall was played out and the area not cleared: cleared'); g.clearArea({ boss: true }); }
      else if (sawGuardian) { told('the guardian was down and nothing came of it: its fall played out'); fellIn = w; try { G.bosses.clear(); } catch (e) { console.error(e); } g.onBossDefeated(sawGuardian); }
      else { told('no guardian came to the hall: called again'); G.bosses.startArea(g.area, w); }
    } else if (G.Run.isLast(g.area) && long('rift', !G.Rift.target() && !document.getElementById('rift-fade') && US.standing().length > 0, dt, US.FELL)) { told('no rift after the last guardian: opened'); G.Rift.open(w.arenaCenter.clone().setY(0), false); }
  }

  // ---------------- a boon owed ----------------
  function boon(dt) {
    const g = GM(), rp = g.rewardPending;
    if (long('boon', !!rp && !P().dead && !g.boonAside(rp), dt, US.FELL)) { told('a boon owed had not come up: brought up'); g.giveReward(rp); }
  }

  US.tick = function (dt) {
    const g = GM(), w = G.world;
    if (w !== world) { world = w; sawGuardian = null; look = 0; zero(); }
    if (!US.on || !w || w.quiet || !g.run || g.run.lobby || g.bout || g.won || g.transitioning || g._warming) { zero(); return; }
    if (g.state === 'playing') boon(dt);
    // (the gates and the hall's door by the clock on the wall: what they wait for in ordinary play, a count and the others' word over the line,
    // is no shorter where the developer's panel or a test has the game run faster)
    const rt = dt / ((g.dev && g.dev.speed) || 1);
    outside(rt);
    if (!US.auth()) return;
    gates(rt); hall(rt); foes(dt); fall(dt);
  };
  US.times = T;
})();
