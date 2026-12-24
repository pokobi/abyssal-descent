'use strict';
// The 擲弾兵 (js/classes.js 'grenadier'): its kit (サンパー GL, サバイバルナイフ, 磁力弾, 絨毯爆撃), 火薬庫 (fragmentation grenades never
// run out - thrown or fired, with none in the pockets -, blasts 25% wider, none of its own blasts hurts it), no weakness by distance (only its
// low 基礎HP), and its four perks: 誘導弾 (throws and launcher rounds turn a little towards a foe near them), 着発信管 (the
// launcher's rounds burst on what they meet instead of bouncing), クラスター弾 (three little ones of the same kind, 35% / 55%, not with 拡散),
// 爆風 (knocked twice as far; a foe flung into a wall is stunned 1 s and takes half the blast again; you are thrown twice as high).
// Also, for every class: your own grenade, launcher round or rocket throws you about three times as high as a jump (combat.js
// C.selfKnock), the pile driver, a skill's blast and a friend's do not; a soldier's own grenade hurts it G.GRENADE_SELF (5%).
//   node tests/grenadier_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9873;

const PAGE = `
window.T = {
  pj: [],
  V: (x, y, z) => new THREE.Vector3(x, y, z),
  fwd() { const P = G.player; return T.V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); },
  // a dummy foe that never moves (its own update off)
  mk(at, id) {
    const e = G.enemies.spawn(G.ENEMY_BY_ID[id || 'brute_normal'], 5, at, { noSplit: true });
    e.maxHp = e.hp = 1e6; e.shield = e.maxShield = 0; e.update = () => {}; e.state = 'chase';
    e.model.group.position.copy(e.pos); e.updateHits(); e.hasLOS = true;
    return e;
  },
  // a live one (it walks, it is thrown), risen already
  live(at) { const e = G.enemies.spawn(G.ENEMY_BY_ID.skeleton_normal, 5, at, { noSplit: true }); e.maxHp = e.hp = 1e6; e.shield = e.maxShield = 0; e.state = 'chase'; e.stateT = 0; return e; },
  clean() { for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0; G.combat.clear(); T.pj.length = 0; },
  // (the area kept a fight: with every foe cleared away it would count as won, and the sweep after a win takes any foe put down later)
  as(cls, perks) { const P = G.player, GM = G.game; GM.areaCleared = false; GM.clearSweep = false; GM.rewardPending = null; G.Classes._offering = false; P.cls = cls; P.resetRun(); P.perks = (perks || []).slice(); P._cs = null; P.recalc(); P.hp = P.stats.maxHp; P.os = 0; P.invulnT = 0; P.stats.critChance = 0; G.game.state = 'playing'; G.game.dev = { speed: 1 }; T.clean(); P.vel.set(0, 0, 0); return P; },
  step(sec) { const n = Math.max(1, Math.round(sec / 0.02)); G.game.step(0.02, n); },
  gl(id, have, sel) {
    const P = G.player, W = G.weapons, w = W.make(id); w.glg = true;
    P.weapons[0] = w; P.wIdx = 0; P.meleeMode = false; W.equip(true);
    G.Inv.clearItems(P, true); for (const k in P.grenades) P.grenades[k] = 0;
    for (const k in have || {}) G.Inv.give(P, 'item', k, have[k]);
    P.grenadeSel = sel || 'g_frag'; return w;
  },
  fire() { const P = G.player, W = G.weapons, w = P.weapon, n = T.pj.length; w.mag = Math.max(w.mag, 3); W.shoot(w, W.stats(w)); const o = T.pj.length > n ? T.pj[T.pj.length - 1] : null; T.dropPj(); return o; },
  dropPj() { const C = G.combat; for (const q of C.projectiles) if (q.mesh && q.mesh.parent) q.mesh.parent.remove(q.mesh); C.projectiles.length = 0; },
  // the way with the most open floor ahead (no wall for 14 m at knee and chest height, the floor level)
  openWay() {
    const P = G.player, w = G.world;
    for (let a = 0; a < 48; a++) {
      const ang = a / 48 * Math.PI * 2, d = T.V(-Math.sin(ang), 0, -Math.cos(ang)); let ok = true;
      for (const hy of [0.4, 1.2]) { const o = P.pos.clone(); o.y += hy; if (w.raycast(o, d, 14)) ok = false; }
      for (let s = 1; ok && s <= 12; s += 1) { const y = w.floorBelow(P.pos.x + d.x * s, P.pos.y + 1.5, P.pos.z + d.z * s); if (!(Math.abs(y - P.pos.y) < 0.3)) ok = false; }
      if (ok) { P.yaw = ang; return true; }
    }
    return false;
  },
  // a flat wall 5-8.5 m off (three heights and a hand to each side meet it alike)
  flatWall() {
    const P = G.player, w = G.world; let wv = null;
    for (let k = 0; k < 144; k++) {
      const a = k / 144 * 6.283, d = T.V(Math.cos(a), 0, Math.sin(a)), r = T.V(-d.z, 0, d.x); let tt = 99;
      for (const hy of [0.35, 1.0, 1.6]) { const o = P.pos.clone(); o.y += hy; const h = w.raycast(o, d, 12); tt = Math.min(tt, h ? h.t : 99); }
      if (!(tt > 5 && tt < 8.5)) continue;
      let ok = true; for (const sx of [-0.4, 0.4]) { const o = P.pos.clone().addScaledVector(r, sx); o.y += 1.0; const h = w.raycast(o, d, 12); if (!h || Math.abs(h.t - tt) > 0.6) ok = false; }
      if (ok && (!wv || tt < wv.t)) wv = { d, t: tt };
    }
    return wv;
  },
  // how high the player goes after a blast at its feet (0.4 m behind), and its first upward speed (info: what the blast is marked as)
  launch(perks, cls, info) {
    const P = T.as(cls || 'grenadier', perks); P.vel.set(0, 0, 0); T.step(0.4); const y0 = P.pos.y, f = T.fwd(), hp = P.hp;
    G.combat.explode(P.pos.clone().addScaledVector(f, -0.4).add(T.V(0, 0.15, 0)), 4, 60, info || { grenade: true });
    const vy = P.vel.y; let top = y0; for (let i = 0; i < 150; i++) { T.step(0.02); top = Math.max(top, P.pos.y); if (P.grounded && i > 5) break; }
    return { vy, h: top - y0, hurt: hp - P.hp };
  },
};
{ const C = G.combat, sp = C.spawnProjectile; C.spawnProjectile = function (o) { T.pj.push(o); return sp.call(this, o); }; }
1;`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    // (battlefield: open ground and walls; debug: no pause when the page gets no pointer lock - a test cannot click)
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.debug = true; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await p.eval(PAGE);

    // ---- the class
    const c = await J(p, "const c = G.Classes.BY.grenadier; return c && { col: c.col, kit: [c.gun, c.melee, c.skill, c.ult].join(' '), role: c.role, grapple: c.grapple, perks: (G.Classes.PERKS.grenadier || []).flat().map((x) => x.id).join(' ') };");
    console.log('      ' + JSON.stringify(c));
    check(!!c && c.col === '#d9d05a' && c.kit === 'q_thumper m_basic magnet ult_bandolier' && c.role === '爆発で群れを崩す', '擲弾兵: its colour, kit (サンパー GL, サバイバルナイフ, 磁力弾, 絨毯爆撃) and role');
    check(!!c && /grenadier_1a/.test(c.perks) && /grenadier_1b/.test(c.perks) && /grenadier_2a/.test(c.perks) && /grenadier_2b/.test(c.perks), 'four perks: 誘導弾, 着発信管 (一の巻), クラスター弾, 爆風 (二の巻)');

    // ---- 火薬庫: never out of fragmentation grenades, thrown or fired; the other kinds still run out; blasts 25% wider
    {
      const r = await J(p, `const P = T.as('grenadier'); const A = G.abilities; T.gl('q_thumper', { g_fire: 2 }, 'g_frag');
        const a = [A.grenHave('g_frag'), A.grenOwned()[0]]; const o = T.fire(); const b = A.grenHave('g_frag'); A.grenSpend('g_frag'); const c2 = A.grenHave('g_frag');
        P.grenadeSel = 'g_fire'; T.fire(); const d = A.grenHave('g_fire');
        const rad = P.stats.explosionRadius; T.as('soldier'); const rad0 = G.player.stats.explosionRadius, inf0 = Number.isFinite(A.grenHave('g_frag'));
        return { a, look: o && o.look, b, c2, d, rad, rad0, inf0 };`);
      console.log('      ' + JSON.stringify(r).replace(/null/g, '∞'));
      check(r.a[0] === null && r.a[1] === 'g_frag' && r.look === 'gl_g_frag' && r.b === null && r.c2 === null, 'fragmentation grenades never run out (none in the pockets): fired from サンパー GL and thrown, still ∞'); // (Infinity comes through JSON as null)
      check(r.d === 1 && r.inf0 === true, 'the other kinds are used up as ever; another class has no endless ones');
      check(Math.abs(r.rad - 0.25) < 1e-6 && !r.rad0, 'its blasts are 25% wider');
    }
    // ---- a launcher's shot that costs no round costs no throwable either
    {
      const r = await J(p, `const P = T.as('soldier'), A = G.abilities, w = T.gl('q_thumper', { g_frag: 9 }, 'g_frag'); const go = (inf) => { P.stats.infAmmo = inf; w.mag = 3; const n = A.grenHave('g_frag'); T.fire(); return [3 - w.mag, n - A.grenHave('g_frag')]; };
        const r = [go(0), go(1), go(0)]; P.recalc(); return r;`);
      check(JSON.stringify(r) === '[[1,1],[0,0],[1,1]]', `a round and a grenade a shot, neither while rounds are free [rounds, grenades] (${JSON.stringify(r)})`);
    }
    // ---- none of its own blasts hurts it (a soldier's does a little)
    {
      const r = await J(p, `const hurt = (cls) => { const P = T.as(cls); const hp = P.hp; G.combat.explode(P.pos.clone().add(T.V(0, 0.3, 0)), 4, 500, { grenade: true }); return hp - P.hp; };
        return { g: hurt('grenadier'), s: hurt('soldier') };`);
      console.log('      ' + JSON.stringify(r));
      check(r.g === 0 && r.s > 0, `its own blast at its feet: 擲弾兵 0, a soldier ${r.s}`);
    }
    // ---- no weakness by distance: a foe near hurts as much as one far off
    {
      const r = await J(p, `const hit = (cls, dz, src) => { const P = T.as(cls); const e = T.mk(P.pos.clone().addScaledVector(T.fwd(), dz), 'skeleton_normal'); P.hp = P.stats.maxHp; P.invulnT = 0; const hp = P.hp; G.combat.damagePlayer(20, { src, attacker: e, pos: e.pos.clone() }); const d = hp - P.hp; T.clean(); return d; };
        return { near: hit('grenadier', 2.5, 'melee'), far: hit('grenadier', 12, 'melee'), dot: hit('grenadier', 2.5, 'dot'), dotFar: hit('grenadier', 12, 'dot'), sNear: hit('soldier', 2.5, 'melee'), sFar: hit('soldier', 12, 'melee') };`);
      console.log('      ' + JSON.stringify(r));
      check(r.far > 0 && Math.abs(r.near / r.far - 1) < 0.03 && Math.abs(r.sNear / r.sFar - 1) < 0.03 && r.dotFar > 0 && Math.abs(r.dot / r.dotFar - 1) < 0.03, 'no weakness by distance: the same near and far (a soldier too)');
    }
    // ---- 誘導弾: a launcher's round turns a little (sideways) towards a foe near it
    {
      const r = await J(p, `const turn = (perks) => { const P = T.as('grenadier', perks); T.gl('q_thumper', {}, 'g_frag'); const f = T.fwd(), side = T.V(-f.z, 0, f.x); T.mk(P.pos.clone().addScaledVector(f, 6).addScaledVector(side, 2.5), 'skeleton_normal');
          const w = P.weapon; w.mag = Math.max(w.mag, 3); G.weapons.shoot(w, G.weapons.stats(w)); const q = G.combat.projectiles[G.combat.projectiles.length - 1]; if (!q) return null;
          const h0 = Math.atan2(q.vel.x, q.vel.z); T.step(0.1); let d = Math.atan2(q.vel.x, q.vel.z) - h0; d = Math.atan2(Math.sin(d), Math.cos(d)); const c = q.curve || 0; T.clean(); return { c, d: Math.round(Math.abs(d) * 1000) / 1000 }; };
        return { a: turn([]), b: turn(['grenadier_1a']) };`);
      console.log('      ' + JSON.stringify(r));
      check(!!r.a && !!r.b && r.a.c === 0 && r.a.d < 0.01 && r.b.c === 1.6 && r.b.d > 0.04, `誘導弾: the round turns towards the foe beside its way (${r.b && r.b.d} rad in 0.1 s; without it ${r.a && r.a.d})`);
    }
    // ---- your own grenade throws you (every class): about three times as high as a jump; the 擲弾兵 unhurt, a soldier hurt a little;
    // with 爆風, twice as high again; a little one half as hard; a rocket's round too; a skill's blast, the pile driver and a friend's not
    {
      const r = await J(p, `const P = T.as('grenadier'); const ok = !G.world.raycast(P.pos.clone().add(T.V(0, 2, 0)), T.V(0, 1, 0), 12);
        const a = T.launch([]), s = T.launch([], 'soldier'), b = T.launch(['grenadier_2b']), sm = T.launch([], 'soldier', { grenade: true, isCluster: true, small: true });
        const rk = T.launch([], 'soldier', { src: 'explosion', launcher: true }), sk = T.launch([], 'soldier', { src: 'skill' }), ex = T.launch([], 'soldier', { src: 'explosion' });
        const pl = T.launch([], 'soldier', { src: 'skill', pile: true, grenade: true }), al = T.launch([], 'soldier', { grenade: true, ally: true });
        const Q = T.as('soldier'); Q.vel.set(0, 0, 0); T.step(0.4); Q.pileStartY = Q.pos.y; Q.vel.set(0, 0, 0); Q.pileImpact(); const pd = Q.vel.y;
        T.as('grenadier'); return { ok, a, s, b, sm, rk, sk, ex, pl, al, pd };`);
      console.log('      ' + JSON.stringify(r));
      check(r.a.vy > 0 && r.a.hurt === 0 && r.s.vy > 0 && Math.abs(r.s.vy / r.a.vy - 1) < 0.02 && r.s.hurt > 0, `your own grenade throws you up, whatever your class (擲弾兵 ${r.a.vy.toFixed(2)} m/s unhurt, a soldier ${r.s.vy.toFixed(2)} m/s, hurt ${r.s.hurt.toFixed(1)})`);
      check(Math.abs((r.b.vy * r.b.vy) / (r.a.vy * r.a.vy) - 2) < 0.15, `with 爆風: thrown twice as high (speed up ${r.a.vy.toFixed(2)} -> ${r.b.vy.toFixed(2)} m/s)`);
      check(Math.abs(r.sm.vy / r.s.vy - 0.5) < 0.05 && Math.abs(r.rk.vy / r.s.vy - 1) < 0.02, `a little one half as hard (${r.sm.vy.toFixed(2)}); a launcher's (a rocket's) round as a grenade (${r.rk.vy.toFixed(2)})`);
      check(r.sk.h < 0.4 && r.sk.vy < 0.5 && r.ex.vy < 0.5 && r.pl.vy < 0.5 && r.al.vy < 0.5 && r.pd < 0.5, `none from a skill's blast, an unmarked one, the pile driver (even marked a grenade), a friend's (${[r.sk.vy, r.ex.vy, r.pl.vy, r.al.vy, r.pd].map((v) => v.toFixed(2)).join(' ')})`);
      if (r.ok) check(r.a.h > 3.2 && r.a.h < 4.8 && r.b.h > r.a.h * 1.7, `the heights: ${r.a.h.toFixed(2)} m (a jump: about 1.3 m), ${r.b.h.toFixed(2)} m with 爆風`);
      else console.log('      (a roof over the start: the heights are not measured)');
    }
    // ---- the rounds as fired: a rocket's and a grenade launcher's are marked to throw you
    {
      const r = await J(p, `const P = T.as('soldier'); const W = G.weapons;
        const mk = (id) => { const w = W.make(id); w.glg = true; P.weapons[0] = w; P.wIdx = 0; P.meleeMode = false; W.equip(true); return w; };
        G.Inv.give(P, 'item', 'g_frag', 4); P.grenadeSel = 'g_frag';
        mk('k_bastion'); const rk = T.fire(); mk('q_thumper'); const gl = T.fire();
        return { rk: !!(rk && rk.info && rk.info.launcher), gl: !!(gl && gl.info && (gl.info.launcher || gl.info.grenade)) };`);
      console.log('      ' + JSON.stringify(r));
      check(r.rk && r.gl, 'a rocket launcher\'s and a grenade launcher\'s rounds carry the mark that throws you');
    }
    // ---- the launcher's rounds bounce on to their fuse: fired at the floor at your feet one is still there 0.3 s on. With 着発信管 it
    // bursts the moment it meets the floor and throws you up at once, unhurt. A sticky grenade fired from it sticks; with 着発信管 it bursts
    {
      const r = await J(p, `const C = G.combat, W = G.weapons;
        const one = (perks) => {
          const P = T.as('grenadier', perks); T.gl('q_thumper', {}, 'g_frag'); P.vel.set(0, 0, 0); T.step(0.4);
          const w = P.weapon, hp0 = P.hp; w.mag = Math.max(w.mag, 3); W.shoot(w, W.stats(w));
          const q = C.projectiles[C.projectiles.length - 1], spec = T.pj[T.pj.length - 1]; if (!q || !spec) return null;
          const fl = G.world.floorBelow(P.pos.x, P.pos.y + 1, P.pos.z);
          q.pos.set(P.pos.x, fl + 1.2, P.pos.z).addScaledVector(T.fwd(), 0.4); q.vel.set(0, -12, 0); q.prev = null; q.acc = 0;
          let gone = -1; for (let i = 0; i < 15; i++) { T.step(0.02); if (C.projectiles.indexOf(q) < 0) { gone = (i + 1) * 0.02; break; } }
          const vy = P.vel.y; T.dropPj(); return { bounce: !!spec.bounce, gone, vy, hurt: hp0 - P.hp };
        };
        const n = one([]), a = one(['grenadier_1b']);
        const stk = (perks) => { T.as('grenadier', perks); T.gl('q_thumper', { g_sticky: 2 }, 'g_sticky'); const o = T.fire(); return o ? { bounce: !!o.bounce, sticky: !!o.sticky } : null; };
        const st = stk([]), sti = stk(['grenadier_1b']);
        T.as('grenadier'); return { n, a, st, sti };`);
      console.log('      ' + JSON.stringify(r));
      check(!!r.n && r.n.bounce && (r.n.gone < 0 || r.n.gone > 0.25) && r.n.vy < 0.5, `without 着発信管 the launcher's round bounces on the floor (still there ${r.n && r.n.gone < 0 ? '0.3 s on' : 'until ' + (r.n && r.n.gone) + 's'}) and does not throw you at once`);
      check(!!r.a && !r.a.bounce && r.a.gone > 0 && r.a.gone <= 0.2 && r.a.vy > 3 && r.a.hurt === 0, `with 着発信管: the round bursts the moment it meets the floor (${r.a && r.a.gone}s) and throws you up at once (${r.a && r.a.vy.toFixed(1)} m/s), unhurt`);
      check(!!r.st && r.st.sticky && !r.st.bounce && !!r.sti && !r.sti.sticky && !r.sti.bounce, 'a sticky grenade fired from it sticks; with 着発信管 it bursts where it meets');
      // (without the perk a round that strikes a foe bursts there: a brute 4 m ahead, straight on)
      const h = await J(p, `const C = G.combat, W = G.weapons, P = T.as('soldier'); if (!T.openWay()) return null; P.pitch = 0; G.Inv.give(P, 'item', 'g_frag', 4); T.gl('q_thumper', { g_frag: 4 }, 'g_frag');
        const e = T.mk(P.pos.clone().addScaledVector(T.fwd(), 4)); const w = P.weapon; w.mag = Math.max(w.mag, 3); W.shoot(w, W.stats(w));
        const q = C.projectiles[C.projectiles.length - 1]; let gone = -1; for (let i = 0; i < 30; i++) { T.step(0.02); if (C.projectiles.indexOf(q) < 0) { gone = (i + 1) * 0.02; break; } }
        const hurt = Math.round(1e6 - e.hp); T.clean(); return { gone, hurt };`);
      console.log('      ' + JSON.stringify(h));
      if (!h) console.log('      (no open floor about the start: the strike on a foe is not tried)');
      else check(h.gone > 0 && h.gone <= 0.4 && h.hurt > 0, `a round that strikes a foe bursts there (${h.gone}s, ${h.hurt} damage)`);
    }
    // ---- クラスター弾: three little ones of the kind, 35% of the damage, 55% of the radius; never with 拡散 on top; the launcher's round scatters none of its own
    {
      const r = await J(p, `const P = T.as('grenadier', ['grenadier_2a']); P.buffs.set('g_cluster', 1); P.recalc(); const at = P.pos.clone().addScaledVector(T.fwd(), 8).add(T.V(0, 0.4, 0));
        const n0 = T.pj.length; G.abilities.grenadeEffect('g_cryo', at, 100, {}); const kids = T.pj.slice(n0);
        const R = G.ITEM_BY_ID.g_cryo.data.r; T.gl('q_thumper', {}, 'g_frag'); const o = T.fire(); const m0 = T.pj.length; G.combat.explode(at, 4, 100, { grenade: true }); const plain = T.pj.length - m0;
        T.clean(); return { n: kids.length, looks: [...new Set(kids.map((k) => k.look))].join(' '), dmg: kids.map((k) => Math.round(k.dmg)).join(' '), rr: kids.length ? kids[0].explode / R : 0, cl: o && o.cluster, plain };`);
      console.log('      ' + JSON.stringify(r));
      check(r.n === 3 && r.looks === 'gl_g_cryo' && r.dmg === '35 35 35' && Math.abs(r.rr - 0.55) < 0.01, 'クラスター弾: three little cryo grenades, 35% of the damage and 55% of the radius');
      check(r.plain === 0 && !r.cl, 'with 拡散 too: no plain little ones on top (and the launcher\'s round makes none of its own)');
    }
    // ---- 爆風: thrown twice as far; flung into a wall: stunned 1 s, half the blast's damage again, once; its own steps held while it flies
    {
      const r = await J(p, `const far = (perks) => { const P = T.as('grenadier', perks); if (!T.openWay()) return -1; const f = T.fwd(); const e = T.live(P.pos.clone().addScaledVector(f, 5)); T.step(0.05); G.combat.stun(e, 3); T.step(0.05); const x0 = e.pos.clone();
          G.combat.explode(e.pos.clone().addScaledVector(f, -1.5).add(T.V(0, 0.3, 0)), 4, 100, { grenade: true }); T.step(1.2); const d = Math.hypot(e.pos.x - x0.x, e.pos.z - x0.z); T.clean(); return d; };
        const a = far([]), b = far(['grenadier_2b']); return { a, b };`);
      console.log('      ' + JSON.stringify(r));
      if (r.a < 0) console.log('      (no open floor about the start: the distances are not measured)');
      else check(r.a > 0.5 && Math.abs(r.b / r.a - 2) < 0.3, `爆風: a foe is thrown twice as far (${r.a.toFixed(2)} -> ${r.b.toFixed(2)} m)`);
      const s = await J(p, `const P = T.as('grenadier', ['grenadier_2b']); const C = G.combat; const e = T.mk(P.pos.clone().addScaledVector(T.fwd(), 6), 'skeleton_normal');
        e.vel.set(6, 0, 0); e.hitWallFlag = true; C.slamWatch(e, 50, { grenade: true }); const held = C.speedMul(e) === 0; T.step(0.1); const a = [!!e._slamT, Math.round(1e6 - e.hp), +(e.st.stun || 0).toFixed(2)];
        e.vel.set(6, 0, 0); T.step(0.2); const again = Math.round(1e6 - e.hp);
        T.as('grenadier'); const e2 = T.mk(P.pos.clone().addScaledVector(T.fwd(), 4), 'skeleton_normal'); C.explode(e2.pos.clone().add(T.V(0, 0.3, 0)), 4, 100, { grenade: true }); const w0 = C.slams.length;
        T.clean(); return { held, a, again, w0 };`);
      console.log('      ' + JSON.stringify(s));
      check(s.held && s.a[0] && s.a[1] > 0 && s.a[2] > 0.8 && s.again === s.a[1], '爆風: flung into a wall it is stunned for 1 s and takes the half again, once; it cannot walk while it flies');
      check(s.w0 === 0, 'without 爆風 nothing is watched for a wall');
      // (against a real wall: a skeleton 0.95 m before it, the blast 1.5 m behind it)
      const wv = await J(p, `const P = T.as('grenadier', ['grenadier_2b']); const wv = T.flatWall(); if (!wv) return null; const at = P.pos.clone().addScaledVector(wv.d, wv.t - 0.95); at.y = G.world.floorBelow(at.x, P.pos.y + 2, at.z);
        const e = T.live(at); T.step(0.05); e.pos.x = at.x; e.pos.z = at.z; e.vel.set(0, 0, 0); G.combat.explode(e.pos.clone().addScaledVector(wv.d, -1.5).add(T.V(0, 0.3, 0)), 4, 200, { grenade: true });
        const hp = e.hp; T.step(0.5); const r = { wall: +wv.t.toFixed(1), slam: !!e._slamT, extra: Math.round(hp - e.hp) }; T.clean(); return r;`);
      console.log('      ' + JSON.stringify(wv));
      if (!wv) console.log('      (no flat wall 5-8.5 m from the start: the real wall is not tried)');
      else check(wv.slam && wv.extra > 0, 'a walking skeleton 0.95 m before a real wall is flung into it and slammed');
    }
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nGRENADIER TEST FAILED (${fails.length})` : '\nGRENADIER TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
