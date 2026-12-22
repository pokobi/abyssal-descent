'use strict';
// 敵の技 (js/foeskill.js) and the stone it drops (js/skillstone.js): in one area of every few, one elite of the waves uses a skill of
// the players' and always drops it when it falls; taken up, the skill is learned.
//   - the table: every skill a foe may use is a real one, none ミシック, at least ten of them; every foe named in it is a real foe; each
//     warns at least 0.6 s; a foe uses it every 6 - 10 s
//   - which areas: the same from the same seed, one or two in a run of the normal difficulty, and with the shrines of trial three to
//     five ways to a skill without coins; the foe made one comes from the waves' own draw (GM.arng draws the same, with it or without)
//   - the foe: its name says what it uses (地裂使い・…), a chip 技 on its bar; it winds up with a warning on the floor, strikes, then
//     waits 6 - 10 s
//   - its fall: a stone of that skill before it, on the floor, clear of the body; the run's record says it has dropped; swept away
//     unbeaten by the area's clear, none; the stone taken: the skill is learned into a free slot; dropped high in the air (8 m, 24 m,
//     over rock, over ground no one walks) it still lies on a walked floor and lands; a place kept in the air is moved to a floor
//   - every skill used for real (each of them by a foe on foot, and by a flyer the ones a flyer may use): warned of at least 0.6 s,
//     cast, struck, ended; stood where it strikes it hurts, stepped out of it as it is warned of it does not; after it nothing of it is
//     left; no page error. Stunned in its wind-up, its warnings go at once and it does not strike. What the host tells the others of
//     each ('fsc') drawn as a guest draws it (FS.remote), with the guest's copy of the foe and without: no error, nothing left
//   node tests/foeskill_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9853;
// (node tests/foeskill_test.js [skill ...]: only those skills used for real; the rest as always)
const ONLY = process.argv.slice(2).filter((a) => !a.startsWith('--'));

// ---------------------------------------------------------------- in the page: a foe made to use one skill, for real
// (window._FT. What it hurts is told apart from anything else that might: only what that foe deals (its sweep, its circle, its shot
// and the blast of it) or what its ground does (the ground's own place) is counted)
function ftSetup() {
  const FS = G.FoeSkill, FX = G.fx, C = G.combat, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const FT = (window._FT = { tl: [], msgs: {}, rec: null, hits: [], zp: new Set(), gerr: {} });
  const t0 = FX.telegraph, l0 = FX.teleLine, dp0 = C.damagePlayer, z0 = C.zone;
  FX.telegraph = function () { const o = t0.apply(this, arguments); if (FT.rec) FT.tl.push(o); return o; };
  FX.teleLine = function () { const o = l0.apply(this, arguments); if (FT.rec) FT.tl.push(o); return o; };
  C.zone = function (pos, r, dur, kind, dps, opts) { const z = z0.apply(this, arguments); if (FT.rec && opts && opts.enemy && z && z.pos) FT.zp.add(z.pos); return z; };
  C.damagePlayer = function (amount, info) {
    if (G.player && !G.player.dead && G.player.stats) G.player.hp = G.player.stats.maxHp; // (stood in a lasting one to its end: never to die of it)
    if (FT.rec && FT.e && info && (info.attacker === FT.e || (info.pos && FT.zp.has(info.pos)))) FT.hits.push(Math.round(amount * 10) / 10);
    return dp0.apply(this, arguments);
  };
  // (what the host would tell the others of each cast: coop/sync.js 'fsc')
  FS.net = (m) => { if (FT.rec) (FT.msgs[FT.rec] = FT.msgs[FT.rec] || []).push(JSON.parse(JSON.stringify(m))); };
  const plain = (plan) => G.ENEMIES.find((e) => e.plan === plan && e.variant === 'normal' && !e.fields) || G.ENEMIES.find((e) => e.plan === plan);
  FT.ground = plain('brute'); FT.flyer = plain('bat');
  // how far from you it stands for each way of casting, and how long what it leaves may last after the cast has ended
  const DIST = { rush: 6, leap: 7, bolt: 9, strike: 9, zone: 9, nova: 3, lanes: 6 };
  const SETTLE = { rush: 1.0, leap: 1.0, bolt: 3.3, strike: 0.8, nova: 0.8, lanes: 1.2 };
  // what is seen in the scene that was not in it before the cast (the floor's marks left out: scorches and cracks fade away by
  // themselves, fx.js FX.decal). What was there before and comes and goes (the weather's rain, the pools of sparks and dust) is not
  // its: its warnings are watched one by one (FT.tl)
  let dg = null;
  { const P0 = V(0, -500, 0); FX.decal(P0, V(0, 1, 0), 'scorch', 0.01, true); G.scene.traverse((o) => { if (!dg && o.isMesh && o.position.y < -499 && o.position.y > -501) dg = o.geometry; }); }
  const isNew = (o) => FT.preAll && !FT.preAll.has(o) && (!dg || o.geometry !== dg);
  FT.seen = () => { let v = 0; G.scene.traverseVisible((o) => { if (isNew(o)) v++; }); return v; };
  const W = () => G.world;
  const lvl = (x, z, y) => { const w = W(), i = w.navIdx(x, z, y + 1); return i >= 0 && !w.nb[i] && w.nf[i] > -50 && Math.abs(w.nf[i] - y) < 0.6 && (!w.reachMask || w.reachMask[i]) && !(w.npen && w.npen[i] > 0.2); };
  const free = (x, y, z) => W().boxFree(x - 0.45, y + 0.3, z - 0.45, x + 0.45, y + 1.8, z + 0.45);
  const open = (x0, z0, y, d, len) => { for (let s = 0.5; s <= len; s += 0.5) { const x = x0 + d.x * s, z = z0 + d.z * s; if (!lvl(x, z, y) || !free(x, y, z)) return false; } return true; };
  // where you stand (near where you come in), the way to it, and a place 9 m to its side clear of everything it casts
  FT.room = function (dist) {
    const w = W(), sp = w.spawn, y0 = sp.y || 0;
    for (let r = 0; r <= 33; r += 3) {
      for (let k = 0, n = Math.max(1, r * 2); k < n; k++) {
        const a = k / n * Math.PI * 2, hx = sp.x + Math.cos(a) * r, hz = sp.z + Math.sin(a) * r, hi = w.navIdx(hx, hz, y0 + 1);
        if (hi < 0 || !(w.nf[hi] > -50)) continue;
        const hy = w.nf[hi]; if (!lvl(hx, hz, hy) || !free(hx, hy, hz)) continue;
        for (let j = 0; j < 16; j++) {
          const b = j / 16 * Math.PI * 2, d = V(Math.sin(b), 0, Math.cos(b));
          if (!open(hx, hz, hy, d, dist + 1.5) || !open(hx, hz, hy, d.clone().negate(), 2)) continue;
          for (const sg of [1, -1]) { const ox = hx + d.z * sg * 9, oz = hz - d.x * sg * 9; if (lvl(ox, oz, hy) && free(ox, hy, oz)) return { home: V(hx, hy, hz), f: d, out: V(ox, hy, oz) }; }
        }
      }
    }
    return null;
  };
  FT.set = function (id, fly) {
    const P = G.player, w = W(), S = FS.SK[id];
    G.enemies.clear(); FT.rec = null; FT.e = null; FT.tl.length = 0; FT.hits.length = 0; FT.zp.clear();
    // (anything a cast before left, gone: told of by the cast before)
    for (const z of C.zones) if (z.enemy) z.t = z.dur + 1;
    for (const q of C.projectiles) if (q.owner !== 'player') q.life = 0;
    const R = FT.room(DIST[S.a]); if (!R) return { ok: false, why: 'no room for it' };
    P.pos.copy(R.home); P.vel.set(0, 0, 0); P.yaw = Math.atan2(-R.f.x, -R.f.z); P.pitch = 0;
    P.hp = P.stats.maxHp; P.invulnT = 0; if (P.st) P.st.slow = 0;
    G.game.dev = { god: false, speed: 1 };
    const at = R.home.clone().addScaledVector(R.f, DIST[S.a]), fy = w.floorBelow(at.x, R.home.y + 1.5, at.z); at.y = fy > -50 ? fy : R.home.y;
    const e = G.game.spawnEnemy({ at, def: fly ? FT.flyer : FT.ground, elite: true, noMut: true });
    if (!e) return { ok: false, why: 'no foe' };
    FS.arm(e, id); e.aware = true; e.fsk.cd = 999; e.atkCd = 999; e.speed = 0;
    FT.e = e; FT.S = S; FT.id = id; FT.key = id + (fly ? '/fly' : ''); FT.R = R; FT.msgs[FT.key] = FT.msgs[FT.key] || [];
    return { ok: true, flyer: !!e.flyer, def: e.def.id };
  };
  // (once it stands: what is seen before it casts)
  FT.base = function () { FT.preAll = new Set(); G.scene.traverse((o) => FT.preAll.add(o)); return FT.preAll.size; };
  // (what is seen now that was not before it: told, when anything is)
  FT.added = function () {
    const out = []; if (!FT.preAll) return out;
    G.scene.traverseVisible((o) => { if (out.length < 4 && isNew(o)) out.push([o.type, o.name || '-', o.geometry ? o.geometry.type : '-', o.parent ? o.parent.type + ':' + (o.parent.name || '-') : '-', [o.position.x, o.position.y, o.position.z].map((v) => Math.round(v * 10) / 10).join(',')].join(' ')); });
    return out;
  };
  // let it cast (only its skill: its own blows held back until it does)
  FT.poke = function () {
    const e = FT.e; if (!e || !e.alive) return 'gone';
    const A = e.attackState; if (A && A.kind === 'fsk') return 'began';
    if (!A) { e.fsk.cd = 0; e.atkCd = 0.6; }
    FT.rec = FT.key;
    return 'wait ' + e.state + (A ? ' ' + A.kind : '');
  };
  // it has begun: what is warned of (looked at so late that the wind-up is over, on a busy machine: what was warned of); out: you step 9 m aside
  FT.atBegin = function (out) {
    const e = FT.e, A = e.attackState, P = G.player;
    FT.d0 = G.game.run.dmgTaken || 0;
    const r = { wind: A.wind, warn: A.t > A.wind * 0.8 ? FT.tl.length : FT.tl.filter((o) => o.active).length, cd: Math.round(e.fsk.cd * 10) / 10 };
    if (out) { P.pos.copy(FT.R.out); P.vel.set(0, 0, 0); }
    return r;
  };
  FT.ended = () => !FT.e || !FT.e.alive || !FT.e.attackState;
  // (you back where you stood once all it left is over: what is seen is counted from where it was before)
  FT.back = function () { const P = G.player; if (FT.R) { P.pos.copy(FT.R.home); P.vel.set(0, 0, 0); } return 1; };
  // its cast over: it does nothing more; how long what it left may last
  FT.hold = function () { const e = FT.e; if (e) { e.fsk.cd = 999; e.atkCd = 999; } return SETTLE[FT.S.a] ?? (FT.S.dur || 0) + 0.6; };
  FT.left = function () {
    const e = FT.e;
    return { live: FS.live.length, winds: FS.winds.length, warn: FT.tl.filter((o) => o.active).length + (e && e.tele && e.tele.active ? 1 : 0),
      zones: C.zones.filter((z) => z.enemy && z.t < z.dur).length, shots: C.projectiles.filter((q) => q.owner !== 'player').length, seen: FT.seen() };
  };
  FT.clean = function () { const l = FT.left(); return !l.live && !l.winds && !l.warn && !l.zones && !l.shots && l.seen <= 0; };
  FT.result = function () {
    const e = FT.e, P = G.player;
    const r = { hits: FT.hits.length, dealt: Math.round(FT.hits.reduce((a, b) => a + b, 0)), took: Math.round(((G.game.run.dmgTaken || 0) - FT.d0) * 10) / 10, cast: e ? e.fsk.cast : 0, left: FT.left(), dead: !!P.dead };
    if (r.left.seen > 0) r.added = FT.added();
    FT.rec = null;
    if (e) { e.alive = false; e.noReward = true; if (e.remove) e.remove(); }
    G.enemies.clear();
    return r;
  };
  // ---- a guest's screen: what it is told of each cast drawn as it draws it (FS.remote), with its copy of the foe there or without
  FT.guest = function (withFoe) {
    G.enemies.clear(); G.game.dev = { god: true, speed: 1 };
    const R = FT.room(9), P = G.player; if (R) { P.pos.copy(R.out); P.vel.set(0, 0, 0); }
    FT.gq = []; FT.gerr = {}; let k = 0;
    for (const key of Object.keys(FT.msgs)) {
      const ms = FT.msgs[key]; if (!ms.length) continue;
      let nid = 0;
      if (withFoe && R) {
        const fly = /\/fly$/.test(key), at = R.home.clone().add(V((k % 6) * 2 - 5, 0, Math.floor(k / 6) * 2 - 3)), fy = W().floorBelow(at.x, at.y + 1.5, at.z); at.y = fy > -50 ? fy : R.home.y;
        const e = G.game.spawnEnemy({ at, def: fly ? FT.flyer : FT.ground, noMut: true });
        if (e) { FS.mark(e, key.split('/')[0]); e._nid = 7000 + k; e.atkCd = 999; e.speed = 0; nid = e._nid; }
      }
      for (const m of ms) FT.gq.push(Object.assign({}, m, { i: nid, key }));
      k++;
    }
    return FT.send('w');
  };
  FT.send = function (ph) {
    let n = 0;
    for (const m of FT.gq) if (m.p === ph) { try { FS.remote(m); } catch (er) { FT.gerr[m.key] = String((er && er.stack) || er).slice(0, 300); } n++; }
    return n;
  };
  FT.guestLeft = function () { const r = { live: FS.live.length, winds: FS.winds.length, err: FT.gerr }; G.enemies.clear(); G.game.dev = { god: false, speed: 1 }; return r; };
  // ---- a cast stopped before it strikes: stunned in its wind-up
  FT.stun = function () { const e = FT.e; if (!e || !e.attackState) return null; e.st.stun = 1.2; return 1; };
  return 1;
}

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.debug = true; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    const gt = () => p.eval('G.game.time');
    const waitT = async (dt) => { const t0 = await gt(); await p.until(`G.game.time - ${t0} > ${dt}`, 60000); };

    // ---------------- the table
    const t = await J(p, `const FS = G.FoeSkill, ids = Object.keys(FS.SK), used = new Set(); for (const k in FS.TABLE) for (const id of FS.TABLE[k]) used.add(id);
      const plans = new Set(G.ENEMIES.map((e) => e.plan).filter(Boolean));
      return { n: ids.length, used: used.size, missing: ids.filter((id) => !G.SKILL_BY_ID[id]), mythic: ids.filter((id) => G.SKILL_BY_ID[id] && G.SKILL_BY_ID[id].rarity === 'mythic'),
        notUsed: [...used].filter((id) => !FS.SK[id]), foes: Object.keys(FS.TABLE).filter((k) => !G.ENEMY_BY_ID[k] && !plans.has(k)),
        fast: ids.filter((id) => !(FS.SK[id].wind >= 0.6)), cd: FS.CD, prefix: ids.filter((id) => !/使い・$/.test(FS.prefix(id))) };`);
    check(t.missing.length === 0 && t.notUsed.length === 0, `every skill a foe may use is a real skill (${t.n}; missing ${t.missing.join(',') || 'none'})`);
    check(t.mythic.length === 0 && t.used >= 10, `none ミシック (${t.mythic.join(',') || 'none'}), ${t.used} of them in the foes' table (at least 10)`);
    check(t.foes.length === 0, `every foe in the table is a real foe or a kind of one (${t.foes.join(',') || 'all'})`);
    check(t.fast.length === 0 && t.cd[0] >= 6 && t.cd[1] <= 10, `each warns at least 0.6 s (${t.fast.join(',') || 'all'}); used every ${t.cd[0]} - ${t.cd[1]} s`);
    check(t.prefix.length === 0, 'each has its name for the foe (〇〇使い・)');

    // ---------------- which areas (the route taken as ordinary fights all the way)
    const plan = await J(p, `const GM = G.game, R = G.Run, s0 = GM.seed, r0 = GM.route, out = [];
      try {
        for (let k = 0; k < 8; k++) {
          GM.seed = (777 + k * 7919) >>> 0; GM.route = [];
          const fs = [], sh = [];
          for (let n = 1; n <= R.areas(); n++) { const kind = R.isBoss(n) ? 'boss' : 'combat'; if (G.FoeSkill.planned(n, kind)) fs.push(n); if (G.Shrine && G.Shrine.planned(n, kind)) sh.push(n); GM.route.push(kind); }
          const again = []; GM.route = []; for (let n = 1; n <= R.areas(); n++) { const kind = R.isBoss(n) ? 'boss' : 'combat'; if (G.FoeSkill.planned(n, kind)) again.push(n); GM.route.push(kind); }
          out.push({ fs, sh, same: fs.join() === again.join(), both: fs.filter((n) => sh.includes(n)).length });
        }
      } finally { GM.seed = s0; GM.route = r0; }
      return out;`);
    console.log('     ', plan.map((q) => `foes ${q.fs.join(',')} / shrines ${q.sh.join(',')}`).join(' | '));
    check(plan.every((q) => q.same), 'the same areas from the same seed');
    check(plan.every((q) => q.fs.length >= 1 && q.fs.length <= 3), `one to three skilled foes in a run of the normal difficulty (${plan.map((q) => q.fs.length).join(',')})`);
    check(plan.every((q) => q.fs.length + q.sh.length >= 3 && q.fs.length + q.sh.length <= 5), `with the shrines, three to five ways to a skill without coins (${plan.map((q) => q.fs.length + q.sh.length).join(',')})`);

    // ---------------- the waves' draw is not changed by it
    const d = await J(p, `const GM = G.game, FS = G.FoeSkill, P = G.player, p0 = FS.planned, O0 = GM.objective, run = (on) => {
        FS.planned = () => on; FS._resetPlan(); GM.run.fsk = null; GM.arng = new G.RNG(424242); GM.objective = { kind: 'exterminate', total: 6, spawned: 5, killed: 0 };
        const got = [];
        for (let i = 0; i < 4; i++) { const e = GM.spawnEnemy({ wave: true }); if (e) { got.push([e.def.id.replace(/^.*?・/, ''), Math.round(e.pos.x * 10), Math.round(e.pos.z * 10), e.level - (e.elite ? 2 : 0), !!e.fsk]); e.alive = false; e.noReward = true; e.remove && e.remove(); } }
        return { s: GM.arng.s, got };
      };
      let a, b;
      try { a = run(true); b = run(false); } finally { FS.planned = p0; FS._resetPlan(); GM.objective = O0; GM.run.fsk = null; }
      return { same: a.s === b.s, foes: JSON.stringify(a.got.map((q) => q.slice(0, 4))) === JSON.stringify(b.got.map((q) => q.slice(0, 4))), armed: a.got.filter((q) => q[4]).length, none: b.got.filter((q) => q[4]).length };`);
    check(d.armed === 1 && d.none === 0, `in its area one wave foe is made it (${d.armed}), elsewhere none (${d.none})`);
    check(d.same && d.foes, "the waves' draw (GM.arng) and the foes it gives are the same with it or without");

    // ---------------- the foe: its name, its warning, its blow, its wait
    // (d m before you, the way the floor runs on level and open toward the middle of the area: you are turned to face it)
    const spawn = (id, pl, dist) => `(() => { const P = G.player, w = G.world, V = (x, y, z) => new THREE.Vector3(x, y, z);
      const lvl = (x, z) => { const i = w.navIdx(x, z, P.pos.y + 1); return i >= 0 && !w.nb[i] && w.nf[i] > -50 && Math.abs(w.nf[i] - P.pos.y) < 0.6 && (!w.reachMask || w.reachMask[i]); };
      const a0 = Math.atan2(w.W / 2 - P.pos.x, w.D / 2 - P.pos.z); let f = null;
      for (let k = 0; k < 24 && !f; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.26, d = V(Math.sin(a), 0, Math.cos(a)); let ok = true; for (let s = 1; s <= ${dist} + 1 && ok; s += 0.5) ok = lvl(P.pos.x + d.x * s, P.pos.z + d.z * s) && w.boxFree(P.pos.x + d.x * s - 0.4, P.pos.y + 0.3, P.pos.z + d.z * s - 0.4, P.pos.x + d.x * s + 0.4, P.pos.y + 1.8, P.pos.z + d.z * s + 0.4); if (ok) f = d; }
      if (!f) return 0;
      P.yaw = Math.atan2(-f.x, -f.z); P.pitch = 0;
      const x = P.pos.x + f.x * ${dist}, z = P.pos.z + f.z * ${dist}, y = w.floorBelow(x, P.pos.y + 1.5, z);
      const def = G.ENEMIES.find((e) => e.plan === '${pl}' || e.id === '${pl}');
      const e = G.game.spawnEnemy({ at: V(x, y > -50 ? y : P.pos.y, z), def, elite: true, noMut: true });
      if (!e) return 0; G.FoeSkill.arm(e, '${id}'); e.aware = true; e.fsk.cd = 999; window._fe = e; return 1; })()`;
    // (the spawn: you stand where you come in)
    await p.eval("(() => { const w = G.world, P = G.player; G.enemies.clear(); G.game.objective = null; G.game.waves = null; G.game.dev = { god: false, speed: 1 }; P.pos.set(w.spawn.x, w.spawn.y || 0, w.spawn.z); P.vel.set(0, 0, 0); return 1; })()");
    await waitT(0.3);
    const ok = await p.eval(spawn('groundpound', 'brute', 7));
    check(!!ok, 'an elite brute armed with 地割れ');
    if (ok) {
      await waitT(0.6);
      const n = await J(p, "const e = window._fe, c = G.FoeSkill.chip(e); return { name: e.def.name, chip: c, fsk: e.fsk && e.fsk.id, rec: G.game.run.fsk };");
      check(/^地裂使い・/.test(n.name) && n.chip && n.chip[0] === '技' && /を使う$/.test(n.chip[2]), `its name says what it uses (${n.name}), a chip on its bar (${n.chip && n.chip[2]})`);
      check(n.rec && n.rec.id === 'groundpound' && n.rec.got === 0, "the run's record of this area's one");
      // the cast: from the moment it begins
      await p.eval("(() => { const P = G.player; P.hp = P.stats.maxHp; P.invulnT = 0; window._d0 = G.game.run.dmgTaken || 0; window._fe.fsk.cd = 0; window._fe.atkCd = 0; return 1; })()");
      let began = false;
      for (let i = 0; i < 60 && !began; i++) { began = await p.eval("!!(window._fe.attackState && window._fe.attackState.kind === 'fsk')"); if (!began) await sleep(60); }
      check(began, 'it begins its skill with you before it');
      if (began) {
        const w0 = await J(p, "const e = window._fe, A = e.attackState; return { wind: A.wind, t: A.t, warn: !!(e.tele && e.tele.active) || !!(A.tl && A.tl.some((o) => o.active)), cd: e.fsk.cd };");
        check(w0.wind >= 0.6 && w0.warn, `a warning on the floor from the start of its wind-up (${w0.wind} s)`);
        check(w0.cd >= 5.5 && w0.cd <= 10, `its next one in ${w0.cd.toFixed(1)} s (6 - 10)`);
        for (let i = 0; i < 40; i++) { await waitT(0.1); if (await p.eval('(G.game.run.dmgTaken || 0) > window._d0 || !window._fe.attackState')) break; }
        await waitT(0.6);
        const hit = await J(p, "const e = window._fe; return { took: (G.game.run.dmgTaken || 0) - window._d0, power: Math.round(G.FoeSkill.power(e, G.FoeSkill.SK.groundpound.k)), blow: Math.round(e.dmg) };");
        check(hit.took > 0, `standing in its lane, it hits (${Math.round(hit.took)} taken; its blow ${hit.power}, its own ${hit.blow})`);
        check(hit.power >= hit.blow * 0.8 && hit.power <= hit.blow * 4, 'its blow is of the strength of a strong foe here');
      }
      // its fall
      await p.eval("(() => { const P = G.player; P.hp = P.stats.maxHp; G.game.dev = { god: true, speed: 1 }; const e = window._fe; window._fp = [e.pos.x, e.pos.z, e.radius || 0.6]; e.hp = 0; G.combat.killEnemy(e, { src: 'bullet', pos: e.centerPos() }, 0); return 1; })()");
      await waitT(1.0);
      const s = await J(p, "const t = G.SkillStone.list.find((q) => q.src === 'foe' && !q.gone), f = window._fp; return t ? { id: t.id, off: Math.hypot(t.pos.x - f[0], t.pos.z - f[1]), r: f[2], rec: G.game.run.fsk, n: G.game.run.foeSkills || 0, floor: Math.abs(G.world.floorBelow(t.pos.x, t.pos.y + 1, t.pos.z) - t.pos.y) } : null;");
      check(!!s && s.id === 'groundpound' && s.floor < 0.2, `its fall: a stone of 地割れ on the floor (${s && s.id})`);
      check(!!s && s.off >= s.r + 0.3, `before it, clear of the body (${s && s.off.toFixed(2)} m from where it stood)`);
      check(!!s && s.rec && s.rec.got === 1 && s.n >= 1, "the run's record: dropped");
      // taken
      await p.eval("(() => { const P = G.player; P.skills[2] = null; P.skills[3] = null; for (let i = 1; i < P.skills.length; i++) if (P.skills[i] && P.skills[i].id === 'groundpound') P.skills[i] = null; return 1; })()");
      const took = await p.eval("G.SkillStone.take(G.SkillStone.list.find((q) => q.src === 'foe' && !q.gone))");
      await waitT(1.4);
      const l = await J(p, "return { has: G.player.skills.some((s, i) => i > 0 && s && s.id === 'groundpound'), left: G.SkillStone.list.filter((q) => q.src === 'foe' && !q.gone).length };");
      check(took && l.has && l.left === 0, 'taken: 地割れ learned into a free slot, the stone gone');
    }
    // swept away unbeaten by the area's clear: no stone
    const ok2 = await p.eval(spawn('fireball', 'imp', 9));
    if (ok2) {
      await waitT(0.3);
      await p.eval("(() => { const e = window._fe; e.hp = 0; G.combat.killEnemy(e, { src: 'clear', pos: e.centerPos() }, 0); return 1; })()");
      await waitT(1.0);
      const none = await p.eval("G.SkillStone.list.filter((q) => q.src === 'foe' && !q.gone).length");
      check(none === 0, `swept away by the area's clear, unbeaten: no stone (${none})`);
    } else check(false, 'an elite imp armed with 火球');

    // ---------------- a stone dropped high in the air (a flyer shot down high up, over rock, over ground no one walks): it lies on a
    // floor you can walk to all the same (SS.drop never leaves it where the foe was), falls the whole way, and lands
    {
      const a = await J(p, `const SS = G.SkillStone, w = G.world, P = G.player, V = (x, y, z) => new THREE.Vector3(x, y, z), id = G.SKILLS.find((d) => d.rarity !== 'mythic').id;
        for (const q of SS.list.slice()) SS.remove(q);
        const N = w.N, L = w.L || 1, xz = (n) => { const j = n % N; return [(j % w.Wn) - w.xo + 0.5, Math.floor(j / w.Wn) - w.zo + 0.5]; };
        let nb = -1, un = -1; for (let n = 0; n < N * L; n++) { if (n < N && w.nb[n] && nb < 0) nb = n; if (w.nf[n] > -50 && !w.nb[n] && w.reachMask && !w.reachMask[n] && un < 0) un = n; }
        const at = [V(P.pos.x, P.pos.y + 8, P.pos.z), V(P.pos.x, P.pos.y + 24, P.pos.z)];
        if (nb >= 0) { const [x, z] = xz(nb); at.push(V(x, (w.nf[nb] > -50 ? w.nf[nb] : P.pos.y) + 5, z)); }
        if (un >= 0) { const [x, z] = xz(un); at.push(V(x, w.nf[un] + 6, z)); }
        const r = at.map((q) => { const t = SS.drop(id, q); return t ? { on: SS.onFloor(t.pos), dy: +(q.y - t.pos.y).toFixed(1), fall: +t.fall.toFixed(1) } : null; });
        return { r, n: at.length };`);
      check(a.r.every((q) => q && q.on), `dropped high in the air (${a.n} places: 8 m and 24 m up, over rock, over ground no one walks): each on a walked floor (${JSON.stringify(a.r)})`);
      check(a.r.every((q) => q && q.fall >= 0.6 && q.fall <= 14.01), 'each falls from up to 14 m, not from where it lies');
      await waitT(2.4);
      const l = await J(p, "return G.SkillStone.list.filter((q) => q.src === 'foe' && !q.gone).map((q) => q.landed);");
      check(l.length >= 2 && l.every(Boolean), `and each has landed within 2.4 s (${l.length})`);
      // (one kept with the run in the air, from before: put back on the floor when the area is entered again)
      const b = await J(p, `const SS = G.SkillStone, P = G.player, q = new THREE.Vector3(P.pos.x, P.pos.y + 15, P.pos.z), s = SS.onFloor(q) ? null : SS.spot(q, true);
        const r = { air: !SS.onFloor(q), on: !!s && SS.onFloor(s) }; for (const t of SS.list.slice()) SS.remove(t); return r;`);
      check(b.air && b.on, 'a place kept in the air is not taken as a floor, and is moved to one');
    }

    // ---------------- every skill, used for real by a foe: on foot, and by a flyer the ones a flyer may use. Warned of, cast, what it
    // strikes, its end - stood where it strikes, it hurts; stepped out of it (9 m aside) as it is warned of, it does not; after it,
    // nothing of it is left (its warnings, its strikes, its ground, its shots, nothing more seen in the scene than before it).
    // Then what the others are told of every one (coop/sync.js 'fsc') drawn here as a guest draws it (FS.remote), with the guest's copy
    // of the foe and without
    await p.eval(`(${ftSetup.toString()})()`);
    const waitJs = async (js, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { if (await p.eval(js)) return true; await sleep(60); } return false; };
    const begun = async () => { let st = ''; for (let i = 0; i < 120; i++) { st = await p.eval('window._FT.poke()'); if (st === 'began' || st === 'gone') break; await sleep(50); } return st; };
    const castOne = async (c, out) => {
      const s = await J(p, `return window._FT.set('${c.id}', ${c.fly});`);
      if (!s.ok) return { why: s.why };
      await waitT(0.4); await p.eval('window._FT.base()');
      const st = await begun();
      if (st !== 'began') return { why: 'it never cast (' + st + ')' };
      const w = await J(p, `return window._FT.atBegin(${out});`);
      const ended = await waitJs('window._FT.ended()', 9000);
      await waitT(await p.eval('window._FT.hold()'));
      await p.eval('window._FT.back()');
      const clean = await waitJs('window._FT.clean()', 9000);
      const r = await J(p, 'return window._FT.result();');
      return Object.assign({ w, ended, clean }, r);
    };
    const skills = await J(p, 'return Object.keys(G.FoeSkill.SK).map((id) => [id, G.FoeSkill.SK[id].a, !!G.FoeSkill.SK[id].fly]);');
    const cases = [];
    for (const [id, a, fly] of skills) { if (ONLY.length && !ONLY.includes(id)) continue; cases.push({ id, a, fly: false }); if (fly) cases.push({ id, a, fly: true }); }
    const lf = (r) => (r && r.left ? Object.entries(r.left).filter(([, v]) => v > 0).map(([k, v]) => k + ' ' + v).join(', ') || 'nothing' : '?');
    for (const c of cases) {
      const e0 = p.errs.length;
      const hit = await castOne(c, false), miss = await castOne(c, true);
      const errs = p.errs.slice(e0);
      const ok = !hit.why && !miss.why && hit.ended && miss.ended && hit.w.wind >= 0.6 && hit.w.warn > 0 && miss.w.warn > 0 && hit.hits > 0 && hit.took > 0 && miss.hits === 0
        && hit.clean && miss.clean && hit.cast >= 1 && miss.cast >= 1 && !errs.length;
      check(ok, `${c.id}${c.fly ? ' (a flyer)' : ''} [${c.a}]: warned ${hit.w ? hit.w.wind : '-'} s (${hit.w ? hit.w.warn : 0} on the floor); stood in it, hit ${hit.hits || 0} time(s) (${hit.took || 0} taken); stepped out, ${miss.hits ?? '-'}; left after: ${lf(hit)} / ${lf(miss)}`
        + (hit.why || miss.why ? ' — ' + (hit.why || miss.why) : '') + (errs.length ? ' — ' + errs[0].slice(0, 300) : '')
        + (hit.added || miss.added ? ' — still seen: ' + [...(hit.added || []), ...(miss.added || [])].join(' | ') : ''));
    }
    // a cast stopped before it strikes (stunned in its wind-up): its warnings, every lane of them, go at once; it does not strike
    {
      const s = await J(p, "return window._FT.set('groundpound', false);");
      let st = '';
      if (s.ok) { await waitT(0.4); await p.eval('window._FT.base()'); st = await begun(); }
      if (st === 'began') {
        const w = await J(p, 'return window._FT.atBegin(false);');
        await waitT(0.25); await p.eval('window._FT.stun()'); await waitT(0.2);
        const mid = await J(p, 'return window._FT.left();');
        await waitT(1.6);
        const r = await J(p, 'return window._FT.result();');
        check(w.warn >= 2 && mid.warn === 0 && r.hits === 0, `stunned in its wind-up: its ${w.warn} lanes' warnings gone at once (${mid.warn} left), no blow (${r.hits})`);
      } else check(false, 'a brute with 地割れ to be stunned in its wind-up (' + (s.why || st) + ')');
    }
    // the guest's drawing of them all
    for (const withFoe of [true, false]) {
      const e0 = p.errs.length;
      const nw = await p.eval(`window._FT.guest(${withFoe})`);
      await waitT(1.5);
      const nh = await p.eval("window._FT.send('h')");
      await waitT(6.0);
      const g = await J(p, 'return window._FT.guestLeft();');
      const errs = p.errs.slice(e0), keys = await J(p, 'return Object.keys(window._FT.msgs).filter((k) => window._FT.msgs[k].length);');
      const ge = Object.entries(g.err);
      const told = cases.filter((c) => keys.includes(c.id + (c.fly ? '/fly' : ''))).length;
      check(told === cases.length && nw >= cases.length && !ge.length && !errs.length && !g.live && !g.winds,
        `a guest's screen ${withFoe ? 'with its copy of the foe' : 'without the foe'}: all ${told} of ${cases.length} told (${nw} warnings, ${nh} strikes) drawn, no error${ge.length ? ' (' + ge[0].join(': ') + ')' : ''}${errs.length ? ' (' + errs[0].slice(0, 300) + ')' : ''}, nothing left (${g.live} strikes, ${g.winds} wind-ups)`);
    }

    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nFOESKILL TEST FAILED (${fails.length})` : '\nFOESKILL TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
