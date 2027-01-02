'use strict';
// The elite hunt's guardians (js/hunt.js), solo:
//  (a) an elite area holds two guardians (three from area 15 on), each a different one, the same for the same run and area, none met in
//      the run's earlier hunts while there are others;
//  (b) a big guardian stands at about half its hall size (H.SIZE), a small one as it is; its hit spheres with it;
//  (c) no duel and no ward: brought low, it calls none, and it is hurt from the first shot;
//  (d) all of them felled: the area is cleared, each paid its share of H.PAY in coins and there is no chest; a mid-area save brings them back as they were;
//  (e) every guardian of H.OK, put in an elite area, goes through every one of its moves with no error and stays on its own ground (never
//      outside the field, never inside a wall);
//  (f) every live field (two seeds each) has room for three;
//  (g) what holds a foe still holds a guardian of the hunt (stun, freezing, a knock) and not one of a hall; held in the middle of any of
//      its moves it puts the move away (no warning of it left, not in the air, under the floor or in a wall) and goes on afterwards;
//  (h) whom it goes for, as any foe: all up and coming as the area begins (nobody near them); one unseen is lost and looked for; a decoy
//      or the mercenary drawn to; a hall's guardian none of this.
//   node tests/hunt_boss_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9571;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 120000);
    await p.booted(360000);
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000);
    await p.running(undefined, 120000);
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    await J(`window.__errs = []; const oe = console.error; console.error = function (...a) { __errs.push(a.map((x) => (x && x.stack ? x.stack.split('\\n').slice(0, 3).join(' | ') : String(x))).join(' ').slice(0, 300)); oe.apply(console, a); };
      window.addEventListener('error', (e) => __errs.push('WIN ' + e.message + ' ' + (e.filename || '') + ':' + e.lineno));
      window.__rf0 = G.Run.field; window.__pick0 = G.Hunt.pick; return 1;`);
    // enter area n of field f as an elite hunt; resolves once its guardians stand
    const enter = async (n, f, seed, diff) => {
      await J(`const GM = G.game, R = G.Run; ${diff ? `R.set('${diff}', 0);` : ''} R.field = () => '${f}'; GM.seed = ${seed}; GM.area = ${n - 1}; GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; GM.enterArea(${n}, 'elite'); return 1;`);
      await p.until(`G.world && G.game.stage === 'elite' && G.game.area === ${n} && !G.game.transitioning && !G.game._warming`, 90000);
      await J(`const GM = G.game; for (let k = 0; k < 40 && !(G.Hunt.plan && G.Hunt.plan.done); k++) { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } GM.step(0.05, 1); } return 1;`);
    };
    const live = `G.bosses.list.filter((b) => b && b.hu && !b._gone)`;

    // ---------------- (f) room in every field ----------------
    const F = await J(`const R = G.Run, out = {}; const fs = [...new Set(R.TIERS.flat())].filter((f) => !R.RETIRED.has(f) && R.isField(f)); return fs;`);
    const room = { n: 0, three: 0, want: 0, rows: [] };
    for (const f of F) for (const seed of [7001, 9113]) {
      await enter(9, f, seed);
      const r = await J(`const w = G.world, s = G.Hunt.spots(w, 3, w.spawn || G.player.pos); return { n: s.length, a: s.map((q) => q.a) };`);
      room.n++; if (r.n === 3) room.three++; if (r.n === 3 && r.a.every((v) => v >= 200)) room.want++;
      room.rows.push(f + '/' + seed + ':' + r.a.join(','));
    }
    console.log('      ' + room.rows.join('  '));
    check(room.three === room.n, `(f) every field has open ground for three guardians (${room.three}/${room.n})`);
    console.log(`      ${room.want}/${room.n} with every ground 200 square metres or more`);

    // ---------------- (a) how many, which ----------------
    await enter(9, 'grave', 4242);
    const A1 = await J(`return ${live}.map((b) => b.def.id);`);
    await enter(9, 'grave', 4242);
    const A2 = await J(`return ${live}.map((b) => b.def.id);`);
    check(A1.length === 2 && new Set(A1).size === 2, `(a) two different guardians at area 9 (${A1})`);
    check(A1.join() === A2.join(), `(a) the same two for the same run and area (${A2})`);
    await enter(10, 'grave', 4242);
    const A3 = await J(`return ${live}.map((b) => b.def.id);`);
    check(!A3.some((id) => A1.includes(id)), `(a) the next hunt meets others (${A3})`);
    await enter(16, 'foundry', 5150);
    const A4 = await J(`return { ids: ${live}.map((b) => b.def.id), ok: ${live}.every((b) => G.Hunt.OK.includes(b.def.id)), obj: G.game.objective.targets };`);
    check(A4.ids.length === 3 && new Set(A4.ids).size === 3 && A4.ok && A4.obj === 3, `(a) three different guardians from area 15 on, all of H.OK (${JSON.stringify(A4)})`);
    const A5 = await J(`const w = G.world; return ${live}.map((b) => { const hu = b.hu; return { id: b.def.id, in: G.Hunt.inside(b, b.pos.x, b.pos.z), a: hu.m.reduce((s, v) => s + (v === 1), 0), bar: !!(b.main && b.main.showBar && b.main.hunt), top: document.getElementById('boss') ? document.getElementById('boss').classList.contains('hidden') : true }; });`);
    check(A5.every((x) => x.in && x.bar && x.top), `(a) each on its own ground, its bar over it framed for the hunt, none across the top (${JSON.stringify(A5)})`);

    // ---------------- (b) sizes ----------------
    const B = await J(`const BS = G.bosses, H = G.Hunt, w = G.world, out = [];
      const hOf = (r) => { r.updateMatrixWorld(true); const bb = new THREE.Box3(); r.traverse((o) => { if (o.isMesh && o.visible && o.geometry && !(o.material && (o.material.transparent || o.material.blending === THREE.AdditiveBlending))) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); bb.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } }); return bb.max.y - bb.min.y; };
      for (const id of H.OK) {
        const m = BS.buildModelOnly(id, 5), r0 = m.root || m, h0 = hOf(r0); if (r0.parent) r0.parent.remove(r0);
        const sc = G.sfx.bell, sm = G.sfx.monster; G.sfx.bell = G.sfx.monster = () => {}; let b; try { b = BS.start(id, 9, w); } finally { G.sfx.bell = sc; G.sfx.monster = sm; }
        b.root.position.set(0, -200, 0); const h1 = hOf(b.root), r1 = b.main.hitW[0].r;
        const b0 = new BS.CLS[id](G.BOSS_BY_ID[id], 9, Object.assign(Object.create(w), { arenaCenter: new THREE.Vector3(0, 0, 0) })), r00 = b0.main.hitW[0].r; b0.dispose();
        out.push({ id, k: H.kOf(id), h0: +h0.toFixed(2), h1: +h1.toFixed(2), rr: +(r1 / r00).toFixed(2) });
        b.dispose(); BS.active = null;
      }
      G.enemies.list.splice(0, G.enemies.list.length, ...G.enemies.list.filter((e) => !e.removed));
      return out;`);
    console.log('      ' + B.map((x) => `${x.id} ${x.h0}m->${x.h1}m (x${x.k})`).join('  '));
    check(B.every((x) => Math.abs(x.h1 / x.h0 - x.k) < 0.08 && Math.abs(x.rr - x.k) < 0.02), '(b) every guardian at its size of H.SIZE (big ones half, small ones as they are), its hit spheres with it');
    check(B.filter((x) => x.k === 1).every((x) => x.h0 < 2.6) && B.filter((x) => x.k === 0.5).every((x) => x.h0 >= 2.6), '(b) halved: those 2.6 m and taller; kept: the shorter ones');

    // ---------------- (e) every guardian, every move ----------------
    const OK = process.env.HUNT_IDS ? process.env.HUNT_IDS.split(',') : await J('return G.Hunt.OK.slice();'); // (HUNT_IDS: only these, two by two)
    const E = [];
    for (let i = 0; i < OK.length; i += 2) {
      const ids = [OK[i], OK[(i + 1) % OK.length]];
      await J(`G.Hunt.pick = () => ${JSON.stringify(ids)}; return 1;`);
      const f = F[(i / 2) % F.length];
      await enter(9, f, 3000 + i);
      const r = await J(`const GM = G.game, P = G.player, BS = G.bosses, w = G.world, out = [];
        const e0 = __errs.length;
        for (const b of ${live}) {
          const hu = b.hu, list = b.S.attacks, res = { id: b.def.id, moves: 0, stuck: 0, out: 0, wall: 0, field: 0, duel: 0, ward: 0, hurt: 0 };
          // brought low: no duel, no ward; hurt from the first shot
          // (not in the middle of a move that hides it: they are up from the area's start, so one may be at it already)
          for (let k = 0; k < 80 && ((b.root && !b.root.visible) || b.main.invuln); k++) { P.hp = P.stats.maxHp; if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } GM.step(0.05, 1); }
          const hp0 = b.hp; G.combat.damageEnemy(b.main, 5, { src: 'bullet', pos: b.main.centerPos() }); res.hurt = hp0 - b.hp > 0 ? 1 : 0;
          for (let a = 0; a < list.length; a++) {
            const at = list[a]; BS.active = b; b.hu.awake = true;
            b.act = Object.assign({ t: 0, step: 0 }, at); b.pose = b.S.build ? b.pose : { n: at.pose || null, k: 0, head: at.head };
            let t = 0;
            while (b.act && t < 14) {
              P.hp = P.stats.maxHp; P.invulnT = 0;
              const an = t * 0.4, px = hu.c.x + Math.cos(an) * 6, pz = hu.c.z + Math.sin(an) * 6; P.pos.set(px, Math.max(0, w.floorBelow(px, 3, pz)) + 0.05, pz); P.vel.set(0, 0, 0);
              if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; }
              GM.step(0.05, 1); t += 0.05;
              // (in the air in a leap it does not go back on itself: held on its ground it shook in the place it had left)
              { const q = res.fl || (res.fl = { n: 0, back: 0, x: 0, z: 0, ux: 0, uz: 0, on: false }), up = !!b.act && G.Hunt.kind(b.act) === 'leap' && G.Hunt.hop(b) > 0.3, ux = b.pos.x - q.x, uz = b.pos.z - q.z;
                if (up && q.on) { q.n++; if (q.two && ux * q.ux + uz * q.uz < -0.01) { q.back++; if (!q.at) q.at = [b.act.k || b.act.id, +t.toFixed(2), +b.pos.x.toFixed(2), +b.pos.z.toFixed(2)]; } q.two = true; } else q.two = false;
                // (each leap: from where, how far it went, how far from you it came down, how high)
                if (up && !q.on) { q.x0 = b.pos.x; q.z0 = b.pos.z; q.h = 0; } if (up) q.h = Math.max(q.h, G.Hunt.hop(b)); if (!up && q.on) (q.leaps = q.leaps || []).push([+Math.hypot(b.pos.x - q.x0, b.pos.z - q.z0).toFixed(1), +Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z).toFixed(1), +q.h.toFixed(1), +G.Hunt.inside(b, P.pos.x, P.pos.z)]); q.on = up; q.ux = ux; q.uz = uz; q.x = b.pos.x; q.z = b.pos.z; }
              { const s = b.act && b.act.s, v = (o) => (o ? [+o.x.toFixed(2), +o.z.toFixed(2)] : 0); (window.__way = window.__way || []).push([+t.toFixed(2), s && s.ph, v(b.pos), +(b.hYbase || 0).toFixed(2), +(b.hY || 0).toFixed(2), s && v(s.from), s && v(s.c), s && s.c && s.c.arc !== undefined ? +s.c.arc.toFixed(2) : '']); if (__way.length > 34) __way.shift(); }
              // (between two floors, in a leap or on the stairs, it is over neither: huntup.js)
              // (nor in the air in a leap: it goes over a fence or a crate to its ground on the other side)
              if (b.hu.airY == null && !(b.hu.run && b.hu.run.nav) && !(b.act && G.Hunt.kind(b.act) === 'leap' && G.Hunt.hop(b) >= 0.3) && !G.Hunt.inside(b, b.pos.x, b.pos.z)) res.out++;
              if (b.pos.x < 0 || b.pos.z < 0 || b.pos.x > w.W || b.pos.z > w.D) res.field++;
              // (at the height it is at: a leap goes over a low block, its place on the ground under it is in the block for a frame; a roof or a beam
              // overhead, its foot 2.5 m up or more, is counted apart and only printed: a leap is not cut short for one, BS.leapTo)
              // (its floor may be a high one, or it is between two: over that, or what the floor is made of was taken for a wall it stood in. high: how often
              // it was on one, and of those how often there was something at the height of the ground's own)
              const r = 0.3, fl = b.hu.airY != null ? b.hu.airY : b.hu.fy || 0, up = fl + Math.max(0, b.hYbase || 0), box = (y) => w.query(b.pos.x - r, y + 0.9, b.pos.z - r, b.pos.x + r, y + 1.6, b.pos.z + r), hit = box(up);
              if (fl > 0.3) { res.high = res.high || [0, 0]; res.high[0]++; if (box(up - fl).some((c) => c.y0 < 2.5)) res.high[1]++; }
              if (hit.length && !hit.some((c) => c.y0 < fl + 2.5)) res.roof = (res.roof || 0) + 1; else if (hit.length) { res.wall++; if (!res.way) res.way = __way.slice(); if ((res.at = res.at || []).length < 4) res.at.push([at.k, +t.toFixed(2), +up.toFixed(2), +b.pos.x.toFixed(2), +b.pos.z.toFixed(2), b.hu.airY != null ? 'air' : 'floor ' + fl.toFixed(1), hit.slice(0, 2).map((q) => q.surf + ' ' + [q.x0, q.y0, q.z0, q.x1, q.y1, q.z1].map((v) => v.toFixed(2)).join(',')).join(' ; ')]); }
            }
            res.moves++; if (b.act) { res.stuck++; G.Hunt.stop(b, 1); }
          }
          // held in the middle of each move: stun, freezing and a knock in turn
          const C = G.combat, cc = { n: 0, fold: 0, tele: 0, air: 0, off: 0, on: 0, knock: 0, skip: [] };
          // (off its floor: where, and whether it was on its way back to it)
          const offIt = (mv) => { cc.off++; (cc.at = cc.at || []).push([mv, b.pos.x.toFixed(1) + ',' + b.pos.z.toFixed(1), 'last on it ' + (b.hu.lx || 0).toFixed(1) + ',' + (b.hu.lz || 0).toFixed(1), b.hu.nav ? 'nav' : '', b.hu.run ? 'run' : '', b.hu.airY != null ? 'air' : '', 'floor ' + (b.hu.fy || 0)].join(' ')); };
          const free = () => { for (const p of b.parts) { p.stunImmuneUntil = 0; p.stunRes = 0; p.freezeImmuneUntil = 0; if (p.st) { p.st.stun = 0; p.st.frozen = 0; } G.Elem.setAura(p, null); } };
          const step = (s) => { for (let q = 0; q < s / 0.05; q++) { P.hp = P.stats.maxHp; P.invulnT = 0; const an = (GM.time || 0) * 0.4, px = hu.c.x + Math.cos(an) * 6, pz = hu.c.z + Math.sin(an) * 6; P.pos.set(px, Math.max(0, w.floorBelow(px, 3, pz)) + 0.05, pz); P.vel.set(0, 0, 0); if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } GM.step(0.05, 1); } };
          for (let a = 0; a < list.length; a++) {
            // (no move of its own in the gap: one begun there - a blink - would hide it while the next is looked at)
            free(); G.Hunt.stop(b, 0); b.cd = 9; step(0.2);
            BS.active = b; b.act = Object.assign({ t: 0, step: 0 }, list[a]); step(0.45);
            if (!b.act) continue;
            const kind = cc.n % 3; cc.n++; // (by those tried, not by its place in the list: a move already over is passed by)
            if (kind === 2) { const x0 = b.pos.x, z0 = b.pos.z; b.main.knockback(new THREE.Vector3(1, 0, 0), 12); step(0.4); if (Math.hypot(b.pos.x - x0, b.pos.z - z0) > 0.05 || b.act) cc.knock++; for (let k = 0; k < 240 && (b.hu.airY != null || (b.hu.run && b.hu.run.nav)); k++) step(0.05); /* (between two floors, as in (e): looked at once it is down; a long way up takes it more than 3 s) */ if (!G.Hunt.inside(b, b.pos.x, b.pos.z)) offIt('knock'); continue; }
            if (kind === 0) C.stun(b.main, 1.6); else { G.Elem.give(b.main, 'water'); G.Elem.give(b.main, 'ice'); }
            const mv = b.act.id || b.act.k || a, hid = (b.root && !b.root.visible) || !!(b.main && b.main.invuln);
            step(0.1);
            // (only a held one is looked at: one hidden or not to be hurt is not held, hunt.js, and its move runs on)
            if (!b.act && b.hu.cc) {
              cc.fold++;
              if (G.fx.teleAll().some((o) => o.active && o.mbOwner === b)) cc.tele++;
              if ((b.hY || 0) > 0.05 || (b.hYbase || 0) > 0.05 || b.hu.airY != null || Math.abs((b.pos.y || 0) - G.Hunt.feet(b)) > 0.05) cc.air++; // (its floor may be a high one)
              if (!G.Hunt.inside(b, b.pos.x, b.pos.z)) offIt(mv);
            } else cc.skip.push(mv + (hid ? '(h)' : ''));
            // (or, carried far off by the moves it was made to do one after the other, on its way back to you: 4 m of it)
            let went = 0, d0 = 0; const away = () => Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z);
            for (let q = 0; q < 140 && !went; q++) { step(0.05); if (b.hu.cc) d0 = away(); else if (b.act || (d0 > 14 && away() < d0 - 4)) went = 1; }
            cc.on += went; if (!went) (cc.why = cc.why || []).push([mv, b.state || '', b.hu.aim, 'cc' + b.hu.cc, 'cd' + (b.cd || 0).toFixed(1), b.dead ? 'dead' : '', P.dead ? 'you dead' : '', 'from ' + d0.toFixed(1) + ' to ' + away().toFixed(1), 'at ' + b.pos.x.toFixed(1) + ',' + (b.hu.fy || 0).toFixed(1) + ',' + b.pos.z.toFixed(1), b.hu.airY != null ? 'air' : '', b.hu.run ? 'run' : '', 'give' + (b.hu.giveT || 0).toFixed(1), 'pen' + (b.hu.penT || 0).toFixed(1)].join(' '));
          }
          res.cc = cc;
          // set down in the middle of what stands on its floor, or against it (as a leap or a blink may leave it): out of it at once
          {
            const wd = (res.wedge = { n: 0, left: 0, at: [] }), hit = () => { const y = b.hu.fy || 0, x = b.pos.x, z = b.pos.z; return w.query(x - 0.29, y + 0.9, z - 0.29, x + 0.29, y + 1.6, z + 0.29).filter((c) => c.y0 < y + 2.5); };
            for (let k = 0; k < 600 && wd.n < 12; k++) {
              free(); G.Hunt.stop(b, 0); b.cd = 9; if (b.hu.airY != null || (b.hu.run && b.hu.run.nav) || (b.root && !b.root.visible)) { step(0.1); continue; }
              const x = hu.c.x + (Math.random() - 0.5) * 24, z = hu.c.z + (Math.random() - 0.5) * 24; if (!G.Hunt.inside(b, x, z)) continue;
              const px = b.pos.x, pz = b.pos.z; b.pos.x = x; b.pos.z = z; const c = hit(); if (!c.length) { b.pos.x = px; b.pos.z = pz; continue; }
              // (over it in a hop of its own, or out of sight: it goes on, and is out of it when it has come down)
              const over = () => b.pos.y - (b.hu.fy || 0) > 0.3 || G.Hunt.hop(b) > 0.3 || !!(b.root && !b.root.visible);
              wd.n++; step(0.1); if (hit().length && over()) wd.over = (wd.over || 0) + 1; for (let i = 0; i < 30 && hit().length && over(); i++) step(0.1);
              if (hit().length) { wd.slow = (wd.slow || 0) + 1; step(0.2); }
              if (hit().length) { wd.left++; if (wd.at.length < 3) wd.at.push([x, z, b.pos.x, b.pos.z, b.pos.y - (b.hu.fy || 0), G.Hunt.hop(b)].map((v) => +v.toFixed(2)).concat(c.slice(0, 2).map((q) => q.surf + ' ' + [q.x0, q.y0, q.z0, q.x1, q.y1, q.z1].map((v) => v.toFixed(1)).join(',')))); }
            }
          }
          b.hp = b.maxHp * 0.2;
          for (let k = 0; k < 60; k++) { P.hp = P.stats.maxHp; if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } GM.step(0.05, 1); if (G.Duel && G.Duel.cur) res.duel = 1; if ((b.totems && b.totems.length) || b.main.invuln && !(b.act)) res.ward = 1; }
          out.push(res);
        }
        return { res: out, errs: __errs.slice(e0, e0 + 4) };`);
      E.push(r);
      console.log('      ' + JSON.stringify(r));
    }
    await J('G.Hunt.pick = __pick0; return 1;');
    const all = E.flatMap((r) => r.res);
    check(all.length >= OK.length && E.every((r) => !r.errs.length), `(e) every guardian of H.OK went through its moves with no error (${all.length})`);
    check(all.every((x) => !x.wedge.left) && all.some((x) => x.wedge.n), `(e) set down in or against what stands on its floor it is out of it at once (${all.reduce((s, x) => s + x.wedge.n, 0)} tried, ${all.reduce((s, x) => s + (x.wedge.over || 0), 0)} over it in a hop; ${all.filter((x) => x.wedge.left).map((x) => x.id + ' ' + JSON.stringify(x.wedge))})`);
    { const h = all.filter((x) => x.high); console.log('      on a high floor or between two: ' + h.map((x) => x.id + ' ' + x.high.join('/')).join(', ')); }
    check(all.every((x) => !x.stuck), `(e) no move hung (${all.filter((x) => x.stuck).map((x) => x.id)})`);
    if (all.some((x) => x.roof)) console.log('      up into a roof overhead (frames): ' + all.filter((x) => x.roof).map((x) => x.id + ' ' + x.roof).join('  '));
    check(all.every((x) => !x.fl.back) && all.some((x) => x.fl.n), `(e) a leap goes one way through the air (${all.reduce((s, x) => s + x.fl.n, 0)} steps; ${all.filter((x) => x.fl.back).map((x) => x.id + ' ' + x.fl.back + '/' + x.fl.n + ' ' + JSON.stringify(x.fl.at))})`);
    check(all.every((x) => !x.out && !x.field && !x.wall), `(e) none left its ground, the field or stood in a wall (${all.filter((x) => x.out || x.field || x.wall).map((x) => x.id + ':' + x.out + '/' + x.field + '/' + x.wall + (x.at ? ' ' + JSON.stringify(x.at) : ''))})`);
    check(all.every((x) => !x.duel && !x.ward), `(c) no duel and no ward brought low (${all.filter((x) => x.duel || x.ward).map((x) => x.id)})`);
    check(all.every((x) => x.hurt), `(c) every one hurt from the first shot (${all.filter((x) => !x.hurt).map((x) => x.id)})`);
    const held = all.map((x) => Object.assign({ id: x.id }, x.cc));
    console.log('      held: ' + held.map((x) => `${x.id} ${x.fold}/${x.n - x.knock} ${x.knock}k t${x.tele} a${x.air} o${x.off} on${x.on}${x.skip.length ? ' not:' + x.skip.join(',') : ''}`).join('  '));
    check(held.every((x) => x.n > 0 && x.fold > 0), `(g) every guardian held by a stun or freezing in the middle of its moves (${held.filter((x) => !x.fold).map((x) => x.id)})`);
    check(held.every((x) => !x.tele && !x.air && !x.off), `(g) held: no warning of its move left, not in the air or off its floor (${held.filter((x) => x.tele || x.air || x.off).map((x) => x.id + ':' + x.tele + '/' + x.air + '/' + x.off + (x.at ? ' ' + x.at.join(' | ') : ''))})`);
    check(held.every((x) => x.on >= Math.max(1, x.fold - 1)), `(g) free again it goes on with its next move (${held.filter((x) => x.on < Math.max(1, x.fold - 1)).map((x) => x.id + ' ' + x.on + '/' + x.fold + ' ' + JSON.stringify(x.why || ''))})`);
    check(held.every((x) => x.knock >= 1 || x.n < 3), `(g) a knock moves it (${held.filter((x) => !x.knock && x.n >= 3).map((x) => x.id)})`);
    // a hall's guardian: none of it
    const HB = await J(`const BS = G.bosses, C = G.combat, w = G.world, b = BS.start('houndlord', 9, Object.assign(Object.create(w), { isBoss: true, arenaCenter: new THREE.Vector3(w.W / 2, 0, w.D / 2) }));
      C.stun(b.main, 2); G.Elem.give(b.main, 'water'); G.Elem.give(b.main, 'ice'); const r = { stun: b.main.st.stun || 0, frozen: b.main.st.frozen || 0, cc: C.ccBoss(b.main), hu: !!b.hu };
      b.dispose(); BS.active = null; G.enemies.list.splice(0, G.enemies.list.length, ...G.enemies.list.filter((e) => !e.removed)); return r;`);
    check(HB.cc && !HB.hu && !(HB.stun > 0) && !(HB.frozen > 0), `(g) a hall's guardian is not held (${JSON.stringify(HB)})`);

    // ---------------- (h) whom it goes for ----------------
    await J(`G.Hunt.pick = () => ['houndlord', 'cerberus']; return 1;`);
    await enter(9, 'grave', 6161);
    await J(`G.Hunt.pick = __pick0; return 1;`);
    const H1 = await J(`const GM = G.game, P = G.player, l = ${live}, d = () => l.map((b) => +Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z).toFixed(1));
      const d0 = d(), aw = l.map((b) => (b.hu.awake ? 1 : 0));
      for (let k = 0; k < 120; k++) { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } P.hp = P.stats.maxHp; P.invulnT = 0; GM.step(0.05, 1); }
      return { aw, d0, d1: d(), aim: l.map((b) => b.hu.aim), sub: G.game.objective.sub() };`);
    check(H1.aw.every((x) => x === 1) && H1.d1.every((x, i) => x < H1.d0[i] - 3), `(h) all up as the area begins and coming at once, nobody near (${JSON.stringify(H1)})`);
    const H2 = await J(`const GM = G.game, P = G.player, C = G.combat, w = G.world, l = ${live}, b = l[0], V = (x, y, z) => new THREE.Vector3(x, y, z);
      GM.run.arrOut = true; G.Rooms2.mercAlly = null;
      const run = (s, f) => { for (let k = 0; k < s / 0.05; k++) { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } if (f) f(); P.hp = P.stats.maxHp; P.invulnT = 0; GM.step(0.05, 1); } };
      const place = () => { const x = b.pos.x + 9, z = b.pos.z; if (G.Hunt.inside(b, x, z)) P.pos.set(x, 0.05, z); else P.pos.set(b.pos.x - 9, 0.05, b.pos.z); P.vel.set(0, 0, 0); };
      place(); run(0.6, place); const seen = b.hu.aim;
      const at = P.pos.clone(); run(0.3, () => { place(); P.smokeT = 2; }); const lost = b.hu.aim;
      P.pos.set(at.x + 30, 0.05, at.z + 30);
      const mv = b.state, off = () => Math.hypot(b.pos.x - b.hu.seen.x, b.pos.z - b.hu.seen.z); let took = 0; // (a blow already begun is struck out first: it walks after)
      while (took < 10 && off() >= 5.5) { run(0.25, () => { P.smokeT = 2; }); took += 0.25; }
      const toSeen = +off().toFixed(1), seenAt = +Math.hypot(b.hu.seen.x - at.x, b.hu.seen.z - at.z).toFixed(1);
      P.smokeT = 0; place(); run(0.3, place);
      const dp = V(b.pos.x - 6, 0, b.pos.z); C.addDecoy(dp, 8, 0); run(0.3, place); const dec = b.hu.aim;
      for (const q of C.decoys) q.t = 0; run(0.3, place);
      const mc = { ent: { pos: V(b.pos.x + 2, 0, b.pos.z) }, dead: false, st: {}, targetable: () => true, hurt() {}, lay() {} };
      G.Rooms2.mercAlly = mc; const t = G.Hunt.aim(b, 0.05); G.Rooms2.mercAlly = null;
      return { seen, lost, mv, took, toSeen, seenAt, dec, merc: t.ally === mc ? 'ally' : b.hu.aim };`);
    check(H2.seen === 'player' && H2.lost === 'lost', `(h) one unseen is lost (${JSON.stringify(H2)})`);
    check(H2.seenAt < 1.5 && H2.toSeen < 6, `(h) lost: it goes to where it saw them last (${JSON.stringify(H2)})`);
    check(H2.dec === 'decoy' && H2.merc === 'ally', `(h) a decoy and the mercenary draw it (${JSON.stringify(H2)})`);
    // (its floor had ended short of them far off, it paced about; they are within its reach again, as far off still: it comes)
    const H4 = await J(`const GM = G.game, P = G.player, C = G.combat, w = G.world, b = ${live}[0]; for (const q of C.decoys) q.t = 0; P.smokeT = 0; G.Rooms2.mercAlly = null; let at = null, bd = 0;
      for (let x = 2; x < w.W - 2; x += 2) for (let z = 2; z < w.D - 2; z += 2) { const d = Math.hypot(x - b.pos.x, z - b.pos.z); if (d > bd && G.Hunt.inside(b, x, z)) { bd = d; at = [x, z]; } }
      const run = (s) => { for (let k = 0; k < s / 0.05; k++) { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } P.hp = P.stats.maxHp; P.invulnT = 0; P.pos.set(at[0], 0.05, at[1]); P.vel.set(0, 0, 0); GM.step(0.05, 1); } };
      run(0.5); b.hu.way2 = { t: 0, x: b.pos.x, z: b.pos.z, n: 0, side: 1, sT: 0, v: 3, hold: 1.5, a: 0 }; const d = () => +Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z).toFixed(1), d0 = d(); run(9); return { id: b.id, d0, d1: d() };`);
    check(H4.d0 > 25 && H4.d1 < H4.d0 - 10, `(h) far off and within its reach: it comes, it does not pace about for good (${JSON.stringify(H4)})`);
    const H3 = await J(`const BS = G.bosses, w = G.world, b = BS.start('houndlord', 9, Object.assign(Object.create(w), { isBoss: true, arenaCenter: new THREE.Vector3(w.W / 2, 0, w.D / 2) }));
      const r = { hu: !!b.hu, plain: G.Hunt.plain(b) || G.Hunt.plain(b.main) };
      b.dispose(); BS.active = null; G.enemies.list.splice(0, G.enemies.list.length, ...G.enemies.list.filter((e) => !e.removed)); return r;`);
    check(!H3.hu && !H3.plain, `(h) a hall's guardian goes on as before (${JSON.stringify(H3)})`);

    // ---------------- (d) a mid-area save, then all felled ----------------
    await J(`G.Hunt.pick = () => ['houndlord', 'cerberus']; return 1;`);
    await enter(9, 'grave', 6060);
    await J(`G.Hunt.pick = __pick0; return 1;`);
    const D0 = await J(`const l = ${live}; l[0].hp = l[0].maxHp * 0.4; G.Hunt.wake(l[0]); G.game.dev = null; G.game.run.dev = false; G.MidSave.tick(); return { slot: G.game.slot, ids: l.map((b) => b.def.id) };`);
    await p.eval(`G.game.state = 'title'; G.game.continueRun(${JSON.stringify(D0.slot)}); 1`);
    await p.until("!!G.world && G.game.area === 9 && G.game.stage === 'elite' && !G.game.transitioning", 60000);
    await J(`const GM = G.game; for (let k = 0; k < 40 && !(G.Hunt.plan && G.Hunt.plan.done); k++) { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } GM.step(0.05, 1); } return 1;`);
    const D1 = await J(`return ${live}.map((b) => [b.def.id, +(b.hp / b.maxHp).toFixed(2), b.hu.awake ? 1 : 0]);`);
    check(D1.length === 2 && D1[0][0] === D0.ids[0] && Math.abs(D1[0][1] - 0.4) < 0.02 && D1[0][2] === 1 && D1[1][1] === 1, `(d) a mid-area save: back as they were (${JSON.stringify(D1)})`);
    const D2 = await J(`const GM = G.game, w = G.world, c0 = GM.run.coins, n0 = w.interactables.filter((i) => i.type === 'chest').length; GM.dev = { god: true, speed: 1 };
      for (const b of ${live}) { b.hu.awake = true; G.combat.damageEnemy(b.main, b.maxHp * 10, { src: 'bullet', pos: b.main.centerPos() }); }
      for (let k = 0; k < 140 && !GM.areaCleared; k++) { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } GM.step(0.05, 1); }
      await new Promise((r) => setTimeout(r, 2600));
      const ch = w.interactables.filter((i) => i.type === 'chest');
      return { cleared: !!GM.areaCleared, down: GM.objective.down, chests: ch.length - n0, paid: Math.round(GM.run.coins - c0), pay: G.Hunt.PAY[G.Run.seg(9)], left: G.bosses.list.length };`);
    check(D2.cleared && D2.down === 2 && D2.chests === 0 && D2.paid >= D2.pay * 0.5, `(d) all felled: the area is cleared, paid in coins, no chest (${JSON.stringify(D2)})`);
    const errs = await J('return __errs.slice(0, 6);');
    check(!errs.length, `no errors (${errs.join(' || ')})`);
  } catch (e) { check(false, 'ran to the end: ' + (e && e.stack || e)); }
  finally { try { ch.close(); } catch (e) { /* gone */ } try { srv.close(); } catch (e) { /* gone */ } }
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL OK');
  process.exit(fails.length ? 1 : 0);
})();
