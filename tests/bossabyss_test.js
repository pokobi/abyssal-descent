'use strict';
// The deep form of a guardian on the last field (js/bossabyss.js): the last guardian of extra, every level, is the draw's guardian made deep.
//  1. each of three (迷宮の牛頭王, 冥府の番犬ケルベロス, 不死王リッチ, put there by ?abyss=<id>) is met on the last field (the falling tiles)
//     at the last area of the run, named 深淵の…, its health the deep share over its own;
//  2. its body, its hit spheres and the radius it is struck by are its size times its own; a blade swung level from beside it reaches it;
//  3. the floor falls away by itself as it fights and comes back; the tiles it stands on stay; it never stands over the dark nor sinks;
//  4. it can be killed: the floor all comes back and the rift of the last guardian opens;
//  5. no shader is made in the fight;
//  6. a run of extra: its last area draws from the fields' own guardians, any of them evenly (no sovereign; one met earlier too), 1 / 2 / 3 of them by its
//     level (1-5 / 6-10 / 11: the extra, the nightmare, the abyss); the group all deep, each its share of the health x the deep share, standing apart on whole tiles, one
//     falling floor for all of them, all of them killed -> the rift;
//  7. the other difficulties are as they were: their last area is an ordinary hall; a guardian met in an ordinary area is its own size,
//     colour and health;
//  8. the codex (codex.js): each deep guardian an entry of its own on the guardians' tab - met in a run, only its entry is marked (not the
//     guardian it was made from; one put there by ?abyss= marks nothing); unmet ones hidden altogether until extra is open, then shown as
//     ？？？; the sovereign and its avatar never listed nor counted, even in a save that met them; a met one opens on its deep model;
//  9. no errors on the page.
//   node tests/bossabyss_test.js
//   ALL=<from>-<to> node tests/bossabyss_test.js   every guardian (G.BOSSES, the sovereign's two forms left out) from index from to to,
//     one by one in its deep form, fought for SEC seconds (default 20): met, no errors, never off the tiles nor sunk, its hit spheres on
//     its body, a blade reaches it, it can be killed
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9874;
const ALL = process.env.ALL || '';
const SEC = +process.env.SEC || 20;

const PAGE = `
window.T = {
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  // stand at (x, z) looking at a point at height th
  look(x, z, t, th) { const P = G.player; P.pos.set(x, 0.05, z); P.vel.set(0, 0, 0); P.grounded = true; const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz); P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(th - 1.7, d); },
  // the last area entered anew (pick: one guardian put there; null: the run's own draw at extra lv)
  async enter(pick, lv) {
    const GM = G.game, R = G.Run;
    G.BossAbyss.pick = pick; if (lv) R.set('extra', lv);
    const n = R.areas();
    G.bosses.clear(); GM.rewardPending = null; GM.transitioning = false; G.ui.clearScreen(); GM.state = 'playing'; GM.won = false;
    if (G.Rift && G.Rift.clear) try { G.Rift.clear(); } catch (e) { /* none open */ }
    GM.area = n; GM.enterArea(n, 'boss');
    const ids = G.bosses.setFor(n);
    for (let i = 0; i < 160 && !(G.world && G.world.abyssIds && G.world.abyssIds.join() === ids.join() && GM.stage === 'boss' && !GM.transitioning && !GM._warming); i++) await T.wait(100);
    // (the shader of its light shell: made with the field, behind the fade)
    T.sp0 = G.renderer.info.programs.filter((q) => q.name === 'abyssShell').length;
    await T.wait(500);
    const w = G.world; T.look(w.arenaCenter.x, w.ledgeZ - 4, w.arenaCenter, 4);
    for (let i = 0; i < 120 && G.bosses.all().length < ids.length; i++) await T.wait(100);
    return { ids, n, got: G.bosses.all().map((b) => b.def.id) };
  },
  async meet(id) { const r = await T.enter(id); return !!G.bosses.active && r.got[0] === id; },
  // what is measured of its body against the same guardian built as ever
  body(b) {
    b = b || G.bosses.active; const ab = b.aby, o = G.bosses.buildModelOnly(b.def.id, b.level || 5).boss; // (a model of it as ever: buildModelOnly's own)
    const M = (q) => q.main || q.parts.find((x) => x.hitW && x.hitW.length) || { hitW: [], radius: 0 }; // (a guardian of its own kind without a main part: its first)
    const hr = (pp) => M(pp).hitW.slice(0, M(o).hitW.length).map((h) => h.r);
    // (how light its surfaces are, all told: those that light themselves left out)
    const lum = (root) => { let t = 0; root.traverse((m) => { if (!m.material) return; for (const x of [].concat(m.material)) if (x.color && !(x.emissive && Math.max(x.emissive.r, x.emissive.g, x.emissive.b) * (x.emissiveIntensity ?? 1) > 0.3) && x.blending !== THREE.AdditiveBlending) t += x.color.r * 0.3 + x.color.g * 0.55 + x.color.b * 0.15; }); return t; };
    const col = lum(b.root), col0 = lum(o.root);
    // (its hit spheres on its body: each sphere's middle within the box of its drawn body, grown by the sphere)
    const box = new THREE.Box3().setFromObject(b.root);
    let hitOut = 0; for (const p of b.parts) for (const h of p.hitW || []) { const bb = box.clone().expandByScalar(h.r + 0.5); if (!bb.containsPoint(h.w)) hitOut++; }
    const r = { id: b.def.id, name: b.def.name, k: ab && ab.k, sc: b.root.scale.x, sc0: o.root.scale.x, hr: hr(b), hr0: hr(o), rad: M(b).radius, rad0: M(o).radius,
      hp: b.maxHp, hp0: ab && ab.hp0, hpK: G.BossAbyss.HP_K, mhp0: o.maxHp, col, col0, final: !!G.world.final, abyss: G.world.abyss, rr: ab && ab.rr, x: b.pos.x, z: b.pos.z,
      hint: b.phaseText(), hint0: o.phaseText ? o.phaseText() : '', glow: ab && ab.shells ? ab.shells.filter((s) => s.sh.visible && s.sh.parent).length : 0, sp0: T.sp0, hitOut,
      onTile: ab ? G.BossAbyss.stands(ab, b.pos.x, b.pos.z) : false, foot: +box.min.y.toFixed(2), y0: +b.root.position.y.toFixed(2) };
    try { o.dispose && o.dispose(); } catch (e) { /* only a model */ }
    return r;
  },
  async glowWait() { for (let i = 0; i < 40 && !G.bosses.all().every((b) => b.aby && b.aby.shells && b.aby.shells.some((s) => s.sh.visible)); i++) await T.wait(100); },
  // a blade swung level from beside its body: the line from your eye a few metres long, as melee.js tries it
  reach() {
    const b = G.bosses.active, rr = b.aby.rr, out = [];
    for (const d of [rr * 0.5 + 1.2, rr * 0.75 + 1.2]) {
      const x = b.pos.x, z = b.pos.z + d; T.look(x, z, b.pos, 1.7);
      const o = new THREE.Vector3(x, 1.7, z), fw = G.player.forward();
      const hit = G.enemies.raycastAll(o, fw, 2.6, null, 0.45).some((h) => h.e && h.e.boss);
      out.push([+d.toFixed(2), hit]);
    }
    return out;
  },
  // fight a while, close by (no harm to you), the floor made to fall now: watched every tenth of a second, every guardian of the fight
  async fight(sec) {
    const TR = G.bosses.terrain, A = G.BossAbyss, L = G.bosses.all();
    G.game.dev = Object.assign(G.game.dev || {}, { god: true, speed: 1 });
    const p0 = G.renderer.info.programs.length, e0 = T.errs();
    if (G.world.abyssFl) G.world.abyssFl.ft = 0.2;
    const r = { p0, minY: 99, offTile: 0, outBox: 0, samples: 0, down: 0, falls0: A.stat.falls, acts: {}, near: 99 };
    const t0 = performance.now();
    while (performance.now() - t0 < sec * 1000) {
      await T.wait(100);
      const live = L.filter((b) => !b.dead); if (!live.length) break;
      const b = live[0], P = G.player, dx = P.pos.x - b.pos.x, dz = P.pos.z - b.pos.z, d = Math.hypot(dx, dz) || 1;
      if (d > 22 + b.aby.rr) T.look(b.pos.x + dx / d * (14 + b.aby.rr), b.pos.z + dz / d * (14 + b.aby.rr), b.pos, 3);
      if (P.pos.y < -2 || !P.grounded && P.pos.y < 0) T.look(G.world.arenaCenter.x, G.world.ledgeZ + 3, b.pos, 3);
      r.samples++;
      for (const q of live) {
        const ab = q.aby;
        // (its own going under left out: the coffin bearer climbs up out of a grave as it comes in, the mine's queen digs; yOff)
        r.minY = Math.min(r.minY, q.root.position.y - Math.min(0, q.yOff || 0)); r.dug = Math.min(r.dug || 0, q.yOff || 0);
        if (!A.stands(ab, q.pos.x, q.pos.z)) r.offTile++;
        const B = ab.box; if (q.pos.x < B.x0 || q.pos.x > B.x1 || q.pos.z < B.z0 || q.pos.z > B.z1) r.outBox++;
        if (q.act) r.acts[q.act.k || q.act.name || q.act.id || '?'] = 1;
      }
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) r.near = Math.min(r.near, Math.hypot(live[i].pos.x - live[j].pos.x, live[i].pos.z - live[j].pos.z) / (live[i].aby.rr + live[j].aby.rr));
      r.down = Math.max(r.down, TR.tiles().filter((t) => t.state !== 'up').length);
    }
    r.falls = A.stat.falls - r.falls0; r.p1 = G.renderer.info.programs.length; r.errs = T.errs().slice(e0.length);
    return r;
  },
  _errs: [], errs() { return T._errs.slice(); },
  // a guardian that duels, brought to its first duel: the duel called, the floor all under it, it on the tiles and at its own reach
  async duel() {
    const b = G.bosses.active, D = G.Duel, TR = G.bosses.terrain; if (!D || !D.has(b.def.id)) return null;
    G.game.bossEngaged = true; T.look(b.pos.x, b.pos.z + b.aby.rr + 8, b.pos, 3);
    b.hp = b.maxHp * 0.68;
    for (let i = 0; i < 60 && !D.cur; i++) await T.wait(100);
    const on = !!D.cur; await T.wait(5000);
    const P = G.player, r = { on, up: TR.tiles().filter((t) => t.state === 'up').length, all: TR.tiles().length, stands: G.BossAbyss.stands(b.aby, b.pos.x, b.pos.z), d: +Math.hypot(P.pos.x - b.pos.x, P.pos.z - b.pos.z).toFixed(2), rr: b.aby.rr, still: !!D.cur };
    if (D.cur) D.abort();
    return r;
  },
  async kill() {
    const TR = G.bosses.terrain, L = G.bosses.all();
    // (every part of it struck hard, again and again; one that will not fall to blows - a guardian whose health is in pieces it must lose first - is put to death as its last part would: forced)
    const hit = (b) => { if (b.duelSt) b.duelSt.wg = 0; for (const q of b.parts) if (q.alive !== false && q.hitW && q.hitW.length) G.combat.damageEnemy(q, Math.max(b.hp, q.hp || 0) + 10, { src: 'bullet', pos: q.centerRef.clone() }); };
    for (const b of L) { if (!b.dead) hit(b); await T.wait(300); }
    for (let i = 0; i < 30 && L.some((b) => !b.dead); i++) { for (const b of L) if (!b.dead) hit(b); await T.wait(200); }
    let forced = 0; for (const b of L) if (!b.dead) { forced++; b.hp = 0; b.kill(); }
    for (let i = 0; i < 150 && !(G.Rift && G.Rift.active()); i++) await T.wait(100);
    await T.wait(600);
    return { forced, dead: L.every((b) => b.dead), left: G.world.group.children.filter((o) => o.userData.abyssShell).length, rift: !!(G.Rift && G.Rift.active()), up: TR.tiles().filter((t) => t.state === 'up').length, all: TR.tiles().length };
  },
};
window.addEventListener('error', (e) => T._errs.push(String(e.message).slice(0, 300)));
1`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1&abyss=minotaur&lv=1`);
    await p.booted();
    await p.until("G.game.stage === 'boss' && G.world && G.world.abyss === 'minotaur'", 120000);
    await p.running();
    await p.eval(PAGE);
    await p.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.game.dev = { god: true, speed: 1 }; 1");
    const n = await p.eval('G.Run.areas()');
    if (ALL) {
      // ---- every guardian, one by one, in its deep form ----
      const [a, z] = ALL.split('-').map(Number);
      const ids = JSON.parse(await p.eval("JSON.stringify(G.BOSSES.map((d) => d.id).filter((id) => G.BossAbyss.can(id)))"));
      console.log('    guardians', ids.length, ids.slice(a, z + 1).join(','));
      for (const id of ids.slice(a, z + 1)) {
        const e0 = p.errs.length;
        let met = false; try { met = await p.eval(`T.meet('${id}')`); } catch (e) { console.log('    ', String(e).slice(0, 300)); }
        check(met, `${id}: met in its deep form`);
        if (!met) continue;
        await p.eval('T.glowWait()');
        const B = JSON.parse(await p.eval('JSON.stringify(T.body())'));
        console.log('    ', JSON.stringify({ id: B.id, name: B.name, k: B.k, rr: B.rr, sc: B.sc / B.sc0, hp: B.hp, hp0: B.hp0, glow: B.glow, hitOut: B.hitOut, onTile: B.onTile, foot: B.foot, col: +(B.col / B.col0).toFixed(2) }));
        check(Math.abs(B.sc / B.sc0 - B.k) < 0.01 && B.hp === Math.round(B.hp0 * B.hpK), `${id}: ${B.k}x, health x${B.hpK}`);
        check(B.hitOut === 0, `${id}: its hit spheres on its body (${B.hitOut} off it)`);
        check(B.glow > 0, `${id}: its light on it (${B.glow})`);
        check(B.onTile, `${id}: stands on whole tiles at the start`);
        const R = JSON.parse(await p.eval('JSON.stringify(T.reach())'));
        check(B.foot > 0.8 || B.y0 > 2 || R.some((x) => x[1]), `${id}: a blade swung level from beside it reaches it, unless it floats up out of reach as ever (${JSON.stringify(R)}; its feet at ${B.foot}, it at ${B.y0})`);
        const Du = JSON.parse(await p.eval('T.duel().then(JSON.stringify)'));
        if (Du) { console.log('     duel', JSON.stringify(Du)); check(Du.on && Du.up === Du.all && Du.stands && Du.d > Du.rr, `${id}: its duel called on the deep field, the floor all under it, it on the tiles, you outside its body (${JSON.stringify(Du)})`); }
        const F = JSON.parse(await p.eval(`T.fight(${SEC}).then(JSON.stringify)`));
        console.log('    ', JSON.stringify(F));
        check(F.offTile === 0 && F.outBox === 0 && F.minY > -0.5, `${id}: on the tiles all the fight (off ${F.offTile}, out ${F.outBox} of ${F.samples}, lowest ${F.minY.toFixed(2)})`);
        const K = JSON.parse(await p.eval('T.kill().then(JSON.stringify)'));
        check(K.dead && K.rift && K.left === 0, `${id}: killed, the rift opened, no light left (${JSON.stringify(K)})`);
        check(p.errs.length === e0, `${id}: no errors ` + p.errs.slice(e0, e0 + 2).join(' | ').slice(0, 400));
      }
    } else {
      for (const id of ['minotaur', 'cerberus', 'lich']) {
        const met = await p.eval(`T.meet('${id}')`);
        check(met, `${id}: met at the last area (${n}) on the last field`);
        if (!met) continue;
        // (its glow starts once it is drawn: waited for, up to a few seconds of a busy machine)
        await p.eval('T.glowWait()');
        const B = JSON.parse(await p.eval('JSON.stringify(T.body())'));
        console.log('    ', JSON.stringify(B));
        check(B.final && B.abyss === id, `${id}: the field is the last field`);
        check(/^深淵の/.test(B.name), `${id}: named ${B.name}`);
        check(B.hp === Math.round(B.hp0 * B.hpK), `${id}: health ${B.hp} = its own ${B.hp0} x ${B.hpK}`);
        check(B.k === 1 && Math.abs(B.sc / B.sc0 - 1) < 0.01, `${id}: drawn ${(B.sc / B.sc0).toFixed(2)}x, its own size (${B.k})`);
        check(B.hr.length && B.hr.every((r, i) => Math.abs(r / B.hr0[i] - B.k) < 0.01), `${id}: its hit spheres ${B.k}x (${B.hr.map((r) => r.toFixed(2))} / ${B.hr0.map((r) => r.toFixed(2))})`);
        check(Math.abs(B.rad / B.rad0 - B.k) < 0.01, `${id}: its radius ${B.k}x`);
        check(B.col0 > 0 && B.col < B.col0 * 0.8, `${id}: its surface darker, still readable (how light, all told: ${B.col.toFixed(2)} / ${B.col0.toFixed(2)})`);
        check(!/[壁柱]|遮蔽/.test(B.hint), `${id}: the hints under its bar hold on this field (${B.hint} / its own: ${B.hint0})`);
        check(B.glow > 0, `${id}: its light shell is on it (${B.glow} shells shown)`);
        check(B.sp0 >= 1, `${id}: the shell's shader made with the field, before it came (${B.sp0})`);
        const R = JSON.parse(await p.eval('JSON.stringify(T.reach())'));
        check(R.some((x) => x[1]), `${id}: a blade swung level from beside it reaches it (${JSON.stringify(R)})`);
        const F = JSON.parse(await p.eval('T.fight(16).then(JSON.stringify)'));
        console.log('    ', JSON.stringify(F));
        check(F.falls >= 1 && F.down > 0, `${id}: the floor fell away as it fought (${F.falls} times, ${F.down} tiles at most)`);
        check(F.offTile === 0, `${id}: it never stood over the dark (${F.offTile} of ${F.samples})`);
        check(F.outBox === 0 && F.minY > -0.5, `${id}: it stayed on the field, not sunk (lowest ${F.minY.toFixed(2)})`);
        check(F.p1 === F.p0, `${id}: no shader made in the fight (${F.p0} -> ${F.p1})`);
        const K = JSON.parse(await p.eval('T.kill().then(JSON.stringify)'));
        check(K.dead && K.rift, `${id}: killed, and the rift opened (${JSON.stringify(K)})`);
        check(K.left === 0, `${id}: no shell left behind when it fell (${K.left})`);
        check(K.up === K.all, `${id}: the floor all came back (${K.up} / ${K.all})`);
      }
      // ---- the draw of extra's last area ----
      const D = JSON.parse(await p.eval(`(() => {
        const R = G.Run, A = G.BossAbyss, c0 = R.cur, s0 = G.game.seed, pk = A.pick, out = { lv: {}, bad: [], met: [] };
        A.pick = null;
        try {
          for (const lv of [1, 5, 6, 10, 11]) {
            R.set('extra', lv); const n = R.areas(), pool = Object.values(R.FIELD_BOSS || {}); // (any field's own guardian, evenly, one met earlier too: pokobi 2026-12-18)
            for (let s = 0; s < 30; s++) {
              G.game.seed = 5000 + s * 17;
              const ids = R.bossSetFor(n), early = new Set(); for (let m = R.CYCLE; m < n; m += R.CYCLE) for (const id of R.bossSetFor(m)) early.add(id);
              (out.lv[lv] = out.lv[lv] || new Set()).add(ids.length);
              for (const id of ids) { if (id === 'sovereign' || !pool.includes(id)) out.bad.push(lv + ':' + id); if (!out.met.includes(id)) out.met.push(id); }
              if (!A.on(n, ids)) out.bad.push(lv + ': not deep ' + ids);
            }
            out.lv[lv] = [...out.lv[lv]];
          }
          // the other difficulties: their last area is not deep
          out.other = {};
          for (const d of ['easy', 'normal', 'hard']) { if (!R.DIFFS[d]) continue; R.set(d, 0); const n = R.areas(); out.other[d] = { n, on: A.on(n, R.bossSetFor(n)) }; }
        } finally { R.cur = c0; G.game.seed = s0; A.pick = pk; }
        return JSON.stringify(out);
      })()`));
      console.log('    ', JSON.stringify(D));
      check(String(D.lv[1]) === '1' && String(D.lv[5]) === '1' && String(D.lv[6]) === '2' && String(D.lv[10]) === '2' && String(D.lv[11]) === '3', `draw: 1 / 2 / 3 guardians by the extra / nightmare / abyss (${JSON.stringify(D.lv)})`);
      check(!D.bad.length, `draw: from the fields' own guardians, never the sovereign, always deep (${D.bad.slice(0, 4)})`);
      check(D.met.length >= 10, `draw: any of them, whatever the run's fields (${D.met.length} different in 150 draws)`);
      check(Object.values(D.other).length && Object.values(D.other).every((o) => !o.on), `other difficulties: their last area as it was (${JSON.stringify(D.other)})`);
      // ---- a run of extra, its own draw: one, two, three ----
      const drawn = new Set();
      for (const lv of [1, 6, 11]) {
        const E = JSON.parse(await p.eval(`T.enter(null, ${lv}).then(JSON.stringify)`));
        console.log('    ', lv, JSON.stringify(E));
        for (const id of E.got) drawn.add(id);
        const want = lv >= 11 ? 3 : lv >= 6 ? 2 : 1;
        check(E.ids.length === want && E.got.length === want && E.got.join() === E.ids.join(), `extra ${lv}: ${want} drawn and met (${E.ids} / ${E.got})`);
        if (E.got.length !== want) continue;
        await p.eval('T.glowWait()');
        const Bs = JSON.parse(await p.eval('JSON.stringify(G.bosses.all().map((b) => T.body(b)))'));
        for (const B of Bs) console.log('      ', JSON.stringify({ id: B.id, name: B.name, k: B.k, rr: +B.rr.toFixed(2), hp: B.hp, hp0: B.hp0, mhp0: B.mhp0, x: +B.x.toFixed(1), z: +B.z.toFixed(1), glow: B.glow, onTile: B.onTile, hitOut: B.hitOut }));
        check(Bs.every((B) => B.final && /^深淵の/.test(B.name) && Math.abs(B.sc / B.sc0 - B.k) < 0.01 && B.k === 1), `extra ${lv}: all deep, their own size on the last field (${Bs.map((B) => B.name)})`);
        check(Bs.every((B) => B.hp === Math.round(B.hp0 * B.hpK) && Math.abs(B.hp0 * want / B.mhp0 - 1) < 0.05), `extra ${lv}: each its share (1/${want}) x ${Bs[0].hpK} (${Bs.map((B) => B.hp + '=' + B.hp0 + 'x' + B.hpK + ', own ' + B.mhp0)})`);
        check(Bs.every((B) => B.glow > 0 && B.onTile && B.hitOut === 0), `extra ${lv}: each lit, on whole tiles, its hit spheres on it`);
        let apart = 99; for (let i = 0; i < Bs.length; i++) for (let j = i + 1; j < Bs.length; j++) apart = Math.min(apart, Math.hypot(Bs[i].x - Bs[j].x, Bs[i].z - Bs[j].z) / (Bs[i].rr + Bs[j].rr));
        if (want > 1) check(apart >= 1, `extra ${lv}: they start apart (closest ${apart.toFixed(2)} of their radii together)`);
        const F = JSON.parse(await p.eval('T.fight(16).then(JSON.stringify)'));
        console.log('      ', JSON.stringify(F));
        check(F.falls >= 1 && F.falls <= 3 && F.down > 0, `extra ${lv}: one falling floor for the fight (${F.falls} falls in 16 s, ${F.down} tiles at most)`);
        check(F.offTile === 0 && F.outBox === 0 && F.minY > -0.5, `extra ${lv}: all on the tiles (off ${F.offTile}, out ${F.outBox} of ${F.samples}, lowest ${F.minY.toFixed(2)})`);
        check(F.p1 === F.p0, `extra ${lv}: no shader made in the fight (${F.p0} -> ${F.p1})`);
        // (pushed hard from outside its update - as the group's easing apart does, multiboss.js spread - each way: it stops at the floor's edge)
        const Pu = JSON.parse(await p.eval(`(() => { const A = G.BossAbyss, out = []; for (const b of G.bosses.all().filter((q) => !q.dead)) for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { b.groundMove(ux, uz, 400, 0.1, b.aby.rr); out.push(A.stands(b.aby, b.pos.x, b.pos.z) ? 1 : 0); } return JSON.stringify(out); })()`));
        check(Pu.every((x) => x === 1), `extra ${lv}: a push from outside stops at the floor's edge (${Pu.join('')})`);
        const K = JSON.parse(await p.eval('T.kill().then(JSON.stringify)'));
        check(K.dead && K.rift && K.left === 0 && K.up === K.all, `extra ${lv}: all killed, the rift opened, no light left, the floor back (${JSON.stringify(K)})`);
      }
      // ---- the codex: the deep guardians met in the runs above ----
      const C = JSON.parse(await p.eval(`(async () => {
        const A = G.BossAbyss, CX = G.codex, S = G.save.data, cb = S.codex.bosses, GM = G.game;
        const drawn = ${JSON.stringify([...drawn])}, ents = A.entries();
        const own = Object.values(G.Run.FIELD_BOSS || {}), plain = G.BOSSES.filter((b) => own.includes(b.id) && !(G.RETIRED_BOSSES || []).includes(b.id) && !b.codexHide); // (the guardians' tab: the fields' own; the hunt's have a tab of theirs, codex.js)
        const r = { n: ents.length, ids: ents.map((e) => e.abyss), drawn, plainN: plain.length, plainUnmet: plain.filter((b) => !cb[b.id]).length,
          noDeepMark: drawn.filter((id) => !cb[A.CODEX_ID(id)]), plainMarked: drawn.filter((id) => cb[id]), pickMarked: ['minotaur', 'cerberus', 'lich'].filter((id) => !drawn.includes(id) && (cb[A.CODEX_ID(id)] || cb[id])),
          notEntry: drawn.filter((id) => !ents.some((e) => e.abyss === id)),
          // (each its own name: none the same as another entry's or a guardian's own, none 深淵の深淵の…)
          names: ents.map((e) => e.name).filter((nm, i, L) => L.indexOf(nm) !== i || G.BOSSES.some((b) => b.name === nm) || /深淵の深淵/.test(nm)) };
        const tabEl = () => [...document.querySelectorAll('.cx-tab')].find((e) => e.dataset.t === 'boss');
        const view = () => {
          GM.state = 'paused'; CX.open(() => {}); tabEl().click();
          const items = [...document.querySelectorAll('#cx-grid .cx-item')].map((e) => e.querySelector('.cn').textContent);
          return { items, count: +tabEl().querySelector('.cx-count').textContent, found: document.querySelector('.cx-found').textContent.replace(/\\s+/g, ' ').trim(),
            sov: /真紅の王|虚無の化身/.test(document.querySelector('.codex').textContent), deep: items.filter((t) => ents.some((e) => e.name === t)), unk: items.filter((t) => t === '？？？').length };
        };
        const c0 = S.records.clears, sov0 = [cb.sovereign, cb.sovereign2];
        try {
          S.records.clears = {}; r.closed = view();
          S.records.clears = { hard: 1 }; r.open = view();
          cb.sovereign = 1; cb.sovereign2 = 1; r.old = view();
          // a met one opened: its deep model (BossAbyss.dress) under its own name
          const nm = A.nameOf(drawn[0]), el = [...document.querySelectorAll('#cx-grid .cx-item')].find((e) => e.querySelector('.cn').textContent === nm);
          const dr = A.dress, dressed = []; A.dress = function (m, id) { dressed.push(id); return dr.apply(this, arguments); };
          try { if (el) el.click(); await new Promise((ok) => setTimeout(ok, 400)); } finally { A.dress = dr; }
          const d = document.getElementById('cx-detail');
          r.detail = { clicked: !!el, name: (d.querySelector('.cd-name') || {}).textContent, canvas: !!d.querySelector('#cx-3d canvas'), where: /エクストラの最終エリア/.test(d.textContent), mech: /HP\\+\\d+%。/.test(d.textContent) && !/大きさ\\+0%/.test(d.textContent), dressed };
        } finally {
          S.records.clears = c0; if (sov0[0] === undefined) delete cb.sovereign; else cb.sovereign = sov0[0]; if (sov0[1] === undefined) delete cb.sovereign2; else cb.sovereign2 = sov0[1];
          CX.close(); G.ui.clearScreen(); GM.state = 'playing';
        }
        return JSON.stringify(r);
      })()`));
      console.log('    ', JSON.stringify(Object.assign({}, C, { closed: Object.assign({}, C.closed, { items: C.closed.items.length }), open: Object.assign({}, C.open, { items: C.open.items.length }), old: Object.assign({}, C.old, { items: C.old.items.length }) })));
      check(C.n >= 10 && !C.notEntry.length, `codex: an entry for each guardian extra's last area can draw (${C.n}; drawn but no entry: ${C.notEntry})`);
      check(!C.noDeepMark.length && !C.plainMarked.length, `codex: meeting one deep marks its own entry, not the guardian it was made from (unmarked ${C.noDeepMark}; plain marked ${C.plainMarked})`);
      check(!C.names.length, `codex: each deep one a name of its own (clashing: ${C.names})`);
      check(!C.pickMarked.length, `codex: one put there by ?abyss= marks nothing (${C.pickMarked})`);
      check(C.closed.count === C.closed.items.length && C.closed.items.length === C.plainN + C.drawn.length && C.closed.deep.length === C.drawn.length, `codex, extra not open: the met deep ones listed, the others not at all (${C.closed.items.length} = ${C.plainN} + ${C.drawn.length}; ${C.closed.deep})`);
      check(C.open.count === C.open.items.length && C.open.items.length === C.plainN + C.n && C.open.deep.length === C.drawn.length && C.open.unk === C.plainUnmet + C.n - C.drawn.length, `codex, extra open: every deep one listed, the unmet as ？？？ (${C.open.items.length} = ${C.plainN} + ${C.n}; ？？？ ${C.open.unk})`);
      check(!C.closed.sov && !C.open.sov && !C.old.sov, 'codex: the sovereign and its avatar nowhere on the page');
      check(C.old.found === C.open.found && C.old.count === C.open.count, `codex: a save that met the sovereign counts the same (${C.old.found} / ${C.open.found})`);
      check(C.detail.clicked && /^深淵の/.test(C.detail.name) && C.detail.canvas && C.detail.where && C.detail.mech && C.detail.dressed.includes(C.drawn[0]), `codex: a met deep one opens on its deep model, named and placed (${JSON.stringify(C.detail)})`);
      // ---- an ordinary area ----
      const O = JSON.parse(await p.eval(`(async () => {
        const A = G.BossAbyss; A.pick = null; G.Run.set('extra', 1);
        const r = {};
        const f0 = G.bosses.forArea; G.bosses.forArea = () => 'minotaur';
        try { G.bosses.clear(); G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.area = 7; G.game.enterArea(7, 'boss');
          for (let i = 0; i < 160 && !(G.game.stage === 'boss' && !G.game.transitioning && G.world && !G.world.final); i++) await T.wait(100);
          await T.wait(500); const w = G.world; T.look(w.arenaCenter.x, (w.ledgeZ || w.arenaD || 60) - 6, w.arenaCenter, 3);
          for (let i = 0; i < 100 && !G.bosses.active; i++) await T.wait(100);
        } finally { G.bosses.forArea = f0; }
        const b = G.bosses.active; if (!b) return JSON.stringify(Object.assign(r, { none: true }));
        const o = G.bosses.buildModelOnly('minotaur', b.level || 5).boss;
        let col = null, col0 = null;
        b.root.traverse((m) => { if (!col && m.isMesh && m.material && m.material.color) col = m.material.color.getHex(); });
        o.root.traverse((m) => { if (!col0 && m.isMesh && m.material && m.material.color) col0 = m.material.color.getHex(); });
        return JSON.stringify(Object.assign(r, { id: b.def.id, aby: !!b.aby, name: b.def.name, sc: b.root.scale.x, sc0: o.root.scale.x, r: b.main.hitW[0].r, r0: o.main.hitW[0].r, col, col0, final: !!G.world.final, abyss: G.world.abyss || null }));
      })()`));
      console.log('    ', JSON.stringify(O));
      check(O.id === 'minotaur' && !O.aby && !/深淵/.test(O.name) && !O.final && !O.abyss, `ordinary area: the guardian as ever (${O.name})`);
      check(Math.abs(O.sc - O.sc0) < 1e-6 && Math.abs(O.r - O.r0) < 1e-6, `ordinary area: its own size (${O.sc} / ${O.sc0}, ${O.r} / ${O.r0})`);
      check(O.col === O.col0, `ordinary area: its own colour (${(O.col || 0).toString(16)} / ${(O.col0 || 0).toString(16)})`);
    }
    check(!p.errs.length, 'no errors on the page ' + p.errs.slice(0, 2).join(' | ').slice(0, 400));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nBOSS ABYSS TEST FAILED (${fails.length})` : '\nBOSS ABYSS TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
