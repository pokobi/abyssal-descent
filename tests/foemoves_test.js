'use strict';
// The moves of the foes (js/foemoves*.js), every one of every kind, the game's clock stepped by hand and nothing drawn: each begins when it is
// asked for from some place it can be made, comes to its end, throws no error and leaves no warning on the floor; one that is gathered for is
// broken off by a hard blow; each has its name in the codex. Then what they share: a warning is taken away only while it is still its own, and
// two strengthenings that each give a shield do not take each other's.
//   node tests/foemoves_test.js [foe id ...]
//   node tests/foemoves_test.js --vars [foe id ...]   the variants of the fields' own foes (js/fieldvars.js; of these foes): the same moves
//                                                    on each, once to their end, then felled (a 骨の one twice)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9887;
const VARS = process.argv.includes('--vars'), only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
// (made only from a roof or a ledge above you, or at who floats well over the floor: not on this flat ground)
const ABOVE = new Set(['ff_ghoul drop', 'ff_icehawk darts']);

function setup() {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), GM = G.game, P = G.player, MV = G.FoeMoves, H = MV.H, E = G.enemies, C = G.combat;
  window.requestAnimationFrame = () => 0; G.renderer.render = () => {}; G.renderer.compile = () => {};
  GM.dev = { god: true, speed: 1 };
  if (G.FieldFoes && G.FieldFoes.MALL) G.FieldFoes.MALL.SEE.self = () => false;   // (a マネキン moves only while it is not looked at: nffoes_mall.js)
  const FT = (window.FT = {}), FIRST = { 'ff_gravecaller bonebomb': 'raise' };
  // an open flat place, L long
  const place = (L) => {
    const w = G.world; let best = null, bs = -1;
    for (let i = 0; i < 160; i++) {
      const p = w.randomOpenCell(GM.arng, (x, z, k) => !w.reachMask || w.reachMask[k]); if (!p) continue;
      for (let a = 0; a < 8; a++) { const d = V(Math.cos(a * Math.PI / 4), 0, Math.sin(a * Math.PI / 4)), l = H.run(V(p.x, p.y, p.z), d, L); if (l > bs) { bs = l; best = { p: V(p.x, p.y, p.z), d, l }; } }
      if (bs >= L - 0.1) break;
    }
    return best;
  };
  const step = (n) => { for (let i = 0; i < n; i++) { GM.step(1 / 60, 1); if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } } };
  // (what one wants of the ground: a low fence between)
  const GROUND = { 'ff_dog vault': { fence: 0.9 } }; let built = [];
  const clean = () => { for (const c of built) G.world.removeCollider(c); built = []; E.clear(); G.fx.clearTelegraphs(); C.projectiles.length = 0; GM.objective = null; GM.waves = null; };
  const put = (def, D, o) => {
    clean(); const q = (FT.q = place(D + 4)); if (!q) return null;
    P.pos.copy(q.p).addScaledVector(q.d, Math.min(D, q.l)); P.vel.set(0, 0, 0); P.dead = false; P.hp = P.stats.maxHp; P.yaw = Math.atan2(q.d.x, q.d.z);
    const e = E.spawn(def, 9, q.p.clone(), { noLoot: true, packChild: true }); if (!e) return null;
    e.state = 'chase'; e.stateT = 0; e.aware = true; e.atkCd = 9; e.yaw = Math.atan2(q.d.x, q.d.z); if (e.flyer) e.pos.y += 2.4;
    if (o.hp) { e.hp = e.maxHp * o.hp; e.shield = 0; }
    if (o.friend) { const f = E.spawn(G.ENEMY_BY_ID[o.friend], 9, q.p.clone().add(V(-q.d.z * 2, 0, q.d.x * 2)), { noLoot: true, packChild: true }); if (f) { f.state = 'chase'; f.stateT = 0; f.atkCd = 1e9; f.hp = f.maxHp * 0.6; } }
    if (o.fence) for (let i = -2; i <= 2; i++) { const c = q.p.clone().addScaledVector(q.d, D / 2).add(V(-q.d.z * i * 0.5, 0, q.d.x * i * 0.5)); built.push(G.world.addCollider(c.x - 0.3, q.p.y, c.z - 0.3, c.x + 0.3, q.p.y + o.fence, c.z + 0.3)); }
    step(30); return e;
  };
  // asked for by name from one place after another until it is begun. what: 'run' to its end, 'break' a hard blow while it gathers
  FT.go = (id, move, what) => {
    const def = G.ENEMY_BY_ID[id], r = { begun: false, over: false, errs: [], marks: 0, broken: false }; let own = [];
    for (const o of [{}, { friend: 'skeleton_normal' }, { friend: 'skeleton_normal', hp: 0.45 }, { turned: true }]) for (const D of [2, 3.5, 5.5, 8, 11, 15]) {
      let e; try { e = put(def, D, Object.assign({}, o, GROUND[(def.base || id) + ' ' + move])); } catch (er) { r.errs.push(String(er.stack || er).slice(0, 240)); } if (!e) continue;
      const s = e._mv || {}; if (!e._mv) { r.errs.push('no moves on it'); return r; }
      if (o.turned) e.yaw += Math.PI;
      // (one that keeps its distance has backed away from you by now: close to it again for what it does close by)
      if (D <= 3.5 && !GROUND[(def.base || id) + ' ' + move]) { P.pos.x = e.pos.x + FT.q.d.x * D; P.pos.z = e.pos.z + FT.q.d.z * D; }
      // (one of those made only at somebody who stays up in the air, foemoves_air.js: 8 m over the floor, or under the roof)
      const air = (MV.of(e) || []).some((m) => m.id === move && m.k === 'a'), y0 = P.pos.y + Math.min(8, G.Air.roof(P.pos, 20) - P.pos.y - 2.2), hang = () => { if (air) { P.pos.y = y0; P.vel.set(0, 0, 0); P.grounded = false; } }; G.Air.T = air ? 0.1 : 1.5; if (air && y0 - e.pos.y < 4) continue;
      e.atkCd = 0; s.seen = 99; s.force = move;
      // (one that needs another of its own first: the bones it blows up are those it has raised)
      const first = FIRST[(def.base || id) + ' ' + move];
      if (first) { s.force = first; for (let i = 0; i < 600 && (s.force || e.attackState || s.i); i++) step(1); step(90); s.force = move; e.atkCd = 0; }
      for (let i = 0; i < 60 * 22; i++) {
        try { hang(); step(1); } catch (er) { r.errs.push(String(er.stack || er).slice(0, 240)); if (r.errs.length > 2) return r; }
        const A = e.attackState;
        // (up out of the floor beside you: you have stepped away from it)
        if (!r.begun && def.plan === 'worm' && !e.burrowed && D > 5 && e.pos.distanceTo(P.pos) < 5.2) P.pos.copy(FT.q.p);
        if (!r.begun) { if (!s.force) { r.begun = true; r.at = D; } else if (i > (D > 5 ? 600 : 75)) break; else { P.hp = P.stats.maxHp; continue; } }
        // (past the shield, armorPierce: a quarter of its health and no more, a crit half as much again - the shield's worth on top felled one in twenty)
        if (what === 'break' && s.chg && A && A.t > 0.4) { C.damageEnemy(e, e.maxHp * 0.25, { src: 'bullet', proc: true, noBuffs: true, silent: true, pos: e.centerPos(), armorPierce: true }); what = ''; if (!e.alive) r.killed = true; }
        if (r.begun && A && A.marks && A.marks.length) own = A.marks.slice();
        if (s.reel > 0 && !r.broken) { r.broken = true; r.marks = left(own); }
        if ((!A && !s.i) || !e.alive) { if (!e.alive) r.fell = true; r.over = true; e.atkCd = 1e9; r.t = i / 60; break; }
      }
      if (r.begun) { try { step(150); } catch (er) { r.errs.push(String(er.stack || er).slice(0, 240)); } r.marks += left(own); clean(); return r; }
    }
    clean(); return r;
  };
  // felled: down for good, or down, up again and down; its body is taken away
  FT.fall = (id) => {
    const def = G.ENEMY_BY_ID[id], r = { errs: [], up: false, down: false, gone: false };
    try {
      const e = put(def, 9, {}); if (!e) { r.errs.push('not brought out'); return r; }
      const hit = () => { for (let i = 0; i < 6 && e.alive && e.state !== 'revive'; i++) { C.damageEnemy(e, e.maxHp * 4 + (e.shield || 0), { src: 'bullet', proc: true, noBuffs: true, silent: true, pos: e.centerPos(), armorPierce: true }); step(6); } };
      hit(); if (e.state === 'revive') { step(60 * 5); r.up = e.alive && e.state !== 'revive'; P.hp = P.stats.maxHp; hit(); }
      r.down = !e.alive; step(60 * 8); r.gone = !E.list.includes(e);
    } catch (er) { r.errs.push(String(er.stack || er).slice(0, 240)); }
    clean(); return r;
  };
  // (of the warnings a move put down, how many still stand as its own)
  const left = (L) => L.filter(({ o, n }) => o.active && o.gen === n).length;
  FT.shared = () => {
    const out = {}, F = G.fx, at = V(P.pos.x, P.pos.y, P.pos.z);
    // one warning runs out, its circle goes to another foe's; the first foe is broken off after that
    clean(); const L1 = [], L2 = [], a = MV.mark(L1, F.telegraph(at, 2, 1, 0xff4020)); F.endTelegraph(a);
    const b = MV.mark(L2, F.telegraph(at, 3, 1, 0xff4020)); let sent = 0; const n0 = MV.net; MV.net = () => { sent++; };
    MV.wipe(L1, true); out.again = a.m === b.m; out.kept = b.active && !sent; MV.wipe(L2, true); out.gone = !b.active && sent === 1; MV.net = n0;
    // two shields at once: whichever runs out first leaves the other's
    const sh = (first) => {
      const e = put(G.ENEMY_BY_ID.golem_normal, 6, {}); e.shield = 0; e.maxShield = 0; const X = { x: 0.3, y: 0.2 };
      for (const k of ['x', 'y']) MV.B['_t' + k] = { T: 99, on(o, real, q) { MV.shield(o, o.maxHp * X[k], q); }, off(o, real, q) { MV.unshield(o, q); } };
      MV.buff(e, '_ty'); MV.buff(e, '_tx'); MV.unbuff(e, '_t' + first); const other = first === 'x' ? 'y' : 'x', mid = [e.shield / e.maxHp, e.maxShield / e.maxHp];
      MV.unbuff(e, '_t' + other); const ok = Math.abs(mid[0] - X[other]) < 0.01 && Math.abs(mid[1] - X[other]) < 0.01 && !e.shield && !e.maxShield; delete MV.B._tx; delete MV.B._ty; clean(); return ok;
    };
    out.sh1 = sh('x'); out.sh2 = sh('y'); return out;
  };
  return 1;
}

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { if (!ok) { console.log('FAIL ' + what); fails.push(what); } else if (!/^ /.test(what)) console.log('ok   ' + what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`); await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); await p.running(undefined, 120000);
    const kinds = JSON.parse(await p.eval("JSON.stringify((() => { const MV = G.FoeMoves, seen = new Set(), out = []; for (const d of G.ENEMIES) { const k = MV.keyOf(d); if (!k || !MV.T[k] || (VARS ? !d.base : seen.has(k))) continue; seen.add(k); out.push([d.id, d.name, (d.fields || ['grave'])[0], MV.T[k].map((m) => [m.id, !!m.charge]), G.Blame.moves(d) || [], d.base || d.id, !!d.revive]); } return out; })())".replace('VARS', VARS)));
    const list = kinds.filter((k) => !only.length || only.includes(k[0]) || only.includes(k[5])); check(list.length > 0, `${list.length} kinds with moves of their own`);
    const fields = [...new Set(list.map((k) => k[2]))]; let set = false, n = 0;
    for (const f of fields) {
      await p.eval(`(async () => { G.Run._f0 = G.Run._f0 || G.Run.field; G.Run.field = () => '${f}'; G.enemies.clear(); G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(3, 'combat'); return 1; })()`);
      if (set) await p.eval('(async () => { for (let k = 0; k < 400 && (G.game._warming || G.game.transitioning); k++) { try { G.game.step(1 / 60, 1); } catch (e) { /* being made */ } await new Promise((r) => setTimeout(r, 50)); } return 1; })()');
      else { await sleep(500); await p.running(undefined, 120000); await p.eval(`(${setup})()`); set = true; }
      for (const [id, name, , moves, names, base, revive] of list.filter((k) => k[2] === f)) {
        check(names.length >= moves.length || id.startsWith('core_'), ` ${id} ${name}: each of its moves is named in the codex (${names.join('・')} / ${moves.map((m) => m[0]).join(', ')})`);
        for (const [m, charge] of moves) {
          if (ABOVE.has(base + ' ' + m)) continue;
          const r = JSON.parse(await p.eval(`JSON.stringify(FT.go('${id}', '${m}', 'run'))`)); n++;
          check(r.begun, ` ${id} ${m}: begins when it can`); if (!r.begun) { if (r.errs.length) console.log(r.errs[0]); continue; }
          check(r.over, ` ${id} ${m}: comes to its end`); check(!r.errs.length, ` ${id} ${m}: no error ${r.errs[0] || ''}`); check(!r.marks, ` ${id} ${m}: no warning left on the floor (${r.marks})`);
          if (charge && !VARS) { const b = JSON.parse(await p.eval(`JSON.stringify(FT.go('${id}', '${m}', 'break'))`)); check(!b.killed, ` ${id} ${m}: a blow of a quarter of its health does not fell it ${JSON.stringify(b)}`); if (!b.killed) check(b.broken && !b.errs.length && !b.marks, ` ${id} ${m}: a hard blow breaks it off ${JSON.stringify(b)}`); }
        }
        if (VARS) { const f = JSON.parse(await p.eval(`JSON.stringify(FT.fall('${id}'))`)); check(f.down && f.gone && f.up === revive && !f.errs.length, ` ${id} ${name}: falls${revive ? ', gets up once and falls' : ''} and is gone ${JSON.stringify(f)}`); }
      }
    }
    check(n > 0, `${n} moves gone through`);
    const s = JSON.parse(await p.eval('JSON.stringify(FT.shared())'));
    check(s.again && s.kept, "a warning's circle used again by another is let be " + JSON.stringify(s)); check(s.gone, 'its own is taken away, everywhere'); check(s.sh1 && s.sh2, 'two shields at once: the one still on keeps its own');
    check(!p.errs.length, 'no page error ' + p.errs.slice(0, 2).join(' / '));
  } catch (e) { fails.push(e.message); console.log('FAIL', e.message); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `FOEMOVES TEST FAILED (${fails.length})` : 'FOEMOVES TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
