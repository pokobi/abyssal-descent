'use strict';
// The mercenaries (js/rooms2.js spawnMerc, js/mercfigs.js), solo, the game stepped by hand:
//  - each of the five is a figure of its own with its marks, goes to a foe and strikes it: what a blow does and the time from one to the
//    next as its table says (R2.mercStats, MERCS cd), never sooner than its range allows;
//  - down for 10 s, lying, then up with half its HP; the bowman's arrow and the others' blows leave from their weapon;
//  - 衛生兵 gives back its share of your HP every few seconds, and takes the bandage out for it; the next area: it is there beside you;
//  - an elite area, on a field of one storey and on one of storeys: it comes up to the great foe and strikes it, and does not stand in it;
//  - the captain at his post is a person who turns to you;
//  - what the foes' blows leave on you they leave on it (ONLY=st: this part alone): the same stacks, time and ticks as yours - the shield
//    bearer's 30% off them too -, slowed as you are, no run under a shock, gone when it falls; the marks of it on its line of the HUD; a
//    foe of each element at it; the foes' fields hurt it as they hurt you, it steps out of them, goes round them, and fights on all the
//    same; a foe's blast still passes it by; a guardian aiming at it lays nothing on you.
//   (the phone's screen, for pictures: PHONE=1 COOP_W=844 COOP_H=390)
//   COOP_PORT=9955 [SHOTS=<folder>] [ONLY=st] node tests/merc_test.js [flat field, default grave] [field of storeys, default foundry]      (about 2.5 min, ONLY=st 1 min; the sound off)
const path = require('path'), fs = require('fs');
const { serve, launch } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9955, SHOTS = process.env.SHOTS || '';
const FLAT = process.argv[2] || 'grave', TALL = process.argv[3] || 'foundry', ALL = process.env.ONLY !== 'st';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(+process.env.CDP_PORT || PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?${process.env.PHONE ? 'mobile=1' : 'pc=1'}`);
    await p.until("window.G && G.game && G.game.state === 'title'", 120000);
    await p.booted(360000);
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    const shot = async (n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.shot(path.join(SHOTS, 'merc_' + n + '.png')); } };
    await p.eval("window.ABYSS_NOARR = 1; G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world && !G.game.transitioning && !G.game._warming', 90000);
    await p.running(undefined, 120000);
    await J(`
      const GM = G.game, P = G.player, C = G.combat, R2 = G.Rooms2;
      GM.dev = { god: true, speed: 1 };
      window.__hits = []; const de = C.damageEnemy; C.damageEnemy = function (e, d, i) { if (i && i.src === 'ally') __hits.push({ t: GM.time, e, d, x: R2.mercAlly ? R2.mercAlly.ent.pos.x : 0, z: R2.mercAlly ? R2.mercAlly.ent.pos.z : 0 }); return de.apply(this, arguments); };
      window.__shots = []; const sh = G.MercFigs.shot; G.MercFigs.shot = function (t, a, b) { const w = R2.mercAlly.mdl.fig.tip(new THREE.Vector3()); __shots.push(w.distanceTo(a)); return sh.apply(this, arguments); };
      // secs of play by hand; hold: you stay where you are; each: every step
      window.__run = (secs, each) => { for (let t = 0; t < secs; t += 1 / 30) { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } P.dead = false; P.st = {}; if (each) { if (each(t) === false) return t; } GM.step(1 / 30, 1); } return secs; };
      window.__enter = async (n, kind, f, seed) => { G.Run.field = () => f; GM.seed = seed; GM.area = n - 1; GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.enterArea(n, kind); for (let i = 0; i < 1200 && (GM._warming || GM.transitioning); i++) await new Promise((r) => setTimeout(r, 50)); await new Promise((r) => setTimeout(r, 500)); return !!G.world; };
      window.__hire = (type) => { GM.run.merc = { type, lv: 1, xp: 0, left: 8, downs: 0, dArea: GM.area }; if (R2.mercAlly) { R2.mercAlly.dead = true; __run(0.1); } __hits.length = 0; __shots.length = 0; return R2.spawnMerc(); };
      // an open cell some way off you, in your sight
      window.__spot = (d0, d1) => { const w = G.world, a = new THREE.Vector3(P.pos.x, P.pos.y + 1.2, P.pos.z); let best = null, bs = 1e9; for (let i = 0; i < w.N; i++) { if (w.nb[i] || (w.reachMask && !w.reachMask[i])) continue; const x = (i % w.Wn) - w.xo + 0.5, z = ((i / w.Wn) | 0) - w.zo + 0.5, d = Math.hypot(x - P.pos.x, z - P.pos.z); if (d < d0 || d > d1 || Math.abs(w.nf[i] - P.pos.y) > 1) continue; const s = Math.abs(d - (d0 + d1) / 2) + w.npen[i] * 4; if (s < bs && w.los(a, new THREE.Vector3(x, w.nf[i] + 1.2, z))) { bs = s; best = new THREE.Vector3(x, w.nf[i], z); } } return best; };
      return 1;`);
    // ---- the five, each at an ordinary foe that stands still
    await J(`await __enter(2, 'combat', '${FLAT}', 4242); return 1;`);
    const kinds = await J('return Object.keys(G.Rooms2.MERCS);');
    check(kinds.join() === 'sword,bow,shield,mage,medic', 'the five of them: ' + kinds.join());
    for (const k of ALL ? kinds : []) {
      const r = await J(`const GM = G.game, P = G.player, R2 = G.Rooms2, d = R2.MERCS.${k};
        for (const e of G.enemies.list) if (e.alive) { e.alive = false; e.removed = true; }
        const a = __hire('${k}'); const s = __spot(8, 13) || P.pos.clone(), e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, s, { noSplit: true }); e.maxHp = e.hp = 1e9; e.knockback = () => {}; for (let i = 0; i < 120 && e.spawning; i++) e.update(1 / 30); e.pos.copy(s); e.spawning = false; if (e.updateHits) e.updateHits(); e.update = () => {};
        let marks = 0, meshes = 0; a.mdl.group.traverse((o) => { if (o.userData.allyFx) marks++; else if (o.isMesh) meshes++; });
        const yaw = [], feet = a.ent.pos.y; __run(9, () => { P.hp = P.stats.maxHp; });
        const h = __hits.filter((q) => q.e === e), gaps = h.slice(1).map((q, i) => q.t - h[i].t), far = Math.max(...h.map((q) => Math.hypot(q.x - e.pos.x, q.z - e.pos.z) - e.radius));
        const st = R2.mercStats(GM.run.merc), out = { name: d.name, n: h.length, first: h[0] && h[0].t, dmg: [...new Set(h.map((q) => q.d))], want: st.dmg, lo: Math.min(...gaps), hi: Math.max(...gaps), cd: d.cd, range: d.range, far, marks, meshes, tip: Math.max(...__shots), near: Math.hypot(a.ent.pos.x - e.pos.x, a.ent.pos.z - e.pos.z) };
        // down, lying, and up again
        a.hurt(1e9); const down = a.down; __run(5); const lie = a.mdl.fig.lie, d5 = a.down; __run(5.3); out.down = [down, lie, +d5.toFixed(1), a.down <= 0, +(a.hp / R2.mercStats(GM.run.merc).cap).toFixed(2), GM.run.merc.downs];
        // (the page loaded afresh while it lies there: it is put in the area again, and lies there still)
        a.hurt(1e9); __run(3); R2.spawnMerc(); const b = R2.mercAlly; out.back = [b !== a, b.down, b.hp]; __run(10.3); out.back.push(b.down <= 0, b.hp > 0, 'lies' in GM.run.merc);
        e.alive = false; e.removed = true; return out;`);
      console.log('  ', JSON.stringify(r));
      check(r.n >= 3 && r.meshes > 10 && r.marks > 10, `${r.name}: a figure with its marks, strikes (${r.n} blows, ${r.meshes} pieces)`);
      check(r.dmg.length === 1 && Math.abs(r.dmg[0] - r.want) < 1e-6, `${r.name}: a blow does ${r.want} (${r.dmg.join('/')})`);
      check(r.lo >= r.cd - 0.05 && r.hi <= r.cd + (k === 'bow' ? 0.2 : 0.08), `${r.name}: one every ${r.cd} s (${r.lo.toFixed(2)} - ${r.hi.toFixed(2)})`);
      check(r.far <= r.range + 1.05, `${r.name}: from within its reach (${r.far.toFixed(1)} of ${r.range} m)`);
      check(r.tip < 0.6, `${r.name}: out of its weapon (${r.tip.toFixed(2)} m off its end)`);
      check(r.down[0] === 10 && r.down[1] > 0.5 && r.down[3] && Math.abs(r.down[4] - 0.5) < 0.12 && r.down[5] === 1, `${r.name}: down 10 s, lying, up with half (${r.down.join(' ')})`);
      check(r.back.join() === 'true,10,0,true,true,false', `${r.name}: down over a reload (${r.back.join(' ')})`);
      await shot('foe_' + k);
    }
    // ---- what the foes' blows leave on them, against the same laid on a bare record of yours and worn by the same rule
    await J(`const GM = G.game, C = G.combat, P = G.player, R2 = G.Rooms2;
      window.__bare = () => { G.enemies.clear(); C.zones.length = 0; C.projectiles.length = 0; };
      // (no aim to the area from here on: with its foes gone the next wave came in and struck the mercenary, and with the last of them gone
      // the area was over, and every foe set down for the test was swept away in the same step)
      __bare(); GM.objective = null; GM.waves = null; GM.areaCleared = GM.clearSweep = false;
      // you 5 m behind it in the open; it is held at its spot (stay) or let go
      window.__home = __spot(6, 10) || P.pos.clone(); P.pos.copy(__home); P.vel.set(0, 0, 0);
      window.__field = (x, z, r, dur, kind, dps, o) => C.zone(new THREE.Vector3(x, __home.y, z), r, dur, kind, dps, Object.assign({ enemy: true }, o));
      window.__foe = (x, z) => { const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, new THREE.Vector3(x, __home.y, z), { noSplit: true }); e.maxHp = e.hp = 1e9; e.knockback = () => {}; e.spawning = false; e.pos.set(x, __home.y, z); if (e.updateHits) e.updateHits(); e.update = () => {}; return e; };
      // a run of open floor through home: the way of the 8 with the most of it
      { const w = G.world, V = (x, y, z) => new THREE.Vector3(x, y, z); let best = null, bn = -1; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, d = [Math.sin(a), Math.cos(a)]; let n = 0; for (const s of [1, -1]) for (let r = 1; r < 12; r++) { const x = __home.x + d[0] * r * s, z = __home.z + d[1] * r * s, j = w.navIdx(x, z, __home.y); if (j < 0 || w.nb[j] || Math.abs(w.nf[j] - __home.y) > 0.4) break; n++; } if (n > bn) { bn = n; best = d; } } window.__way = best; window.__wayN = bn; }
      return 1;`);
    for (const k of kinds) {
      const r = await J(`const GM = G.game, P = G.player, C = G.combat, R2 = G.Rooms2, d = R2.MERCS.${k}, PS = G.PStatus, out = {}; __bare();
        for (const el of ['poison', 'fire']) {
          const a = __hire('${k}'), st = {}, mine = [], its = [], h0 = a.hurt, u0 = a.update, seen = []; let t = 0, end = 0, same = true;
          a.hurt = function (v, e, s) { if (s && !e) its.push(v); return h0.call(this, v, e, s); };
          a.update = function (dt) { u0.call(this, dt); C.wearStatus(st, dt, dt, 1, 1, (q, v) => mine.push(v)); t += dt; if (PS.pack(st) !== PS.pack(this.st)) same = false; if (PS.pack(st)) end = t; };
          for (let i = 0; i < 7; i++) { a.hurt(0.01, el); C.layStatus(st, el, 1, ''); }
          const hp0 = a.hp, fl0 = a.ent.flinches; __run(1); G.HudX.update(1); const el0 = document.querySelector('#pallies .pa-ail'), mark = el0 ? [el0.querySelectorAll('span').length, el0.textContent.trim()] : null, tag = a.info().ail; __run(3.6); G.HudX.update(1);
          out[el] = { n: its.length, v: its[0], even: its.every((v) => v === its[0]), like: JSON.stringify(mine) === JSON.stringify(its), same, end: +end.toFixed(2), lost: hp0 - a.hp, reel: a.ent.flinches - fl0, mark, tag, gone: !document.querySelector('#pallies .pa-ail') };
        }
        out.red = d.reduce || 0; out.name = d.name; out.k = 1 + 0.1 * (GM.area - 1); out.b5 = C.burnK(5); return out;`);
      console.log('  ', JSON.stringify(r));
      for (const [el, n, v, s] of [['poison', 8, 0.8 * 5 * r.k, 4], ['fire', 6, 1.6 * r.k * r.b5, 3]]) { const q = r[el];
        check(q.n === n && q.even && q.like && q.same && Math.abs(q.v - v) < 1e-6 && Math.abs(q.end - s) < 0.12 && Math.abs(q.lost - n * v * (1 - r.red)) < 0.01 * n + 0.1, `${r.name}: ${el} of five, ${n} ticks of ${v.toFixed(2)} in ${s} s as on you${r.red ? ', 30% off' : ''} (${q.n} of ${q.v && q.v.toFixed(2)} in ${q.end} s, lost ${q.lost.toFixed(1)})`);
        check(q.mark && q.mark[0] === 1 && q.mark[1].includes('Ⅴ') && q.tag > 0 && q.gone && q.reel === 0, `${r.name}: ${el} shown on its line while it lasts, and it does not reel under each tick (${JSON.stringify([q.mark, q.tag, q.gone, q.reel])})`); }
    }
    const S1 = await J(`const GM = G.game, P = G.player, C = G.combat, R2 = G.Rooms2, w = __way; __bare(); const out = { room: __wayN };
      const pace = (st) => { const a = __hire('sword'); a.ent.pos.set(__home.x - w[0] * 7, __home.y, __home.z - w[1] * 7); const p = a.ent.pos.clone(); let v = 0; const u0 = a.update; a.update = function (dt) { Object.assign(this.st, st); const q = this.ent.pos.clone(); u0.call(this, dt); v = Math.max(v, q.distanceTo(this.ent.pos) / dt); }; __run(0.7, () => { P.pos.copy(__home); P.vel.set(0, 0, 0); }); return v; };
      const v0 = pace({}); out.v0 = v0; out.s1 = pace({ slow: 2, slowLv: 1 }) / v0; out.s3 = pace({ slow: 2, slowLv: 3 }) / v0; out.sh = pace({ shock: 0.5, shockLv: 1 }) / v0; out.run = G.MOVE_BASE.walk / G.MOVE_BASE.sprint;
      const a = __hire('mage'); for (const el of ['fire', 'poison', 'frost', 'shock']) a.hurt(0.1, el); out.four = G.PStatus.marks(G.PStatus.pack(a.st)).map((q) => q.k).join(); a.hurt(1e9, 'fire'); out.fell = [a.down > 0, G.PStatus.pack(a.st)]; a.hurt(1, 'fire'); a.lay('slow', 3); out.still = G.PStatus.pack(a.st); return out;`);
    check(Math.abs(S1.s1 - 0.7) < 0.03 && Math.abs(S1.s3 - 0.5) < 0.03 && Math.abs(S1.sh - S1.run) < 0.03, `slowed as you are, at a walk under a shock (${JSON.stringify(S1)})`);
    check(S1.four === 'burn,poison,shock,slow' && S1.fell[0] && S1.fell[1] === 0 && S1.still === 0, 'four at once; none of it left when it falls, none laid on it as it lies');
    // ---- a foe of each element, let loose on it, you out of the way. The spider's slow is its web's, and near by it leaps as often as it spits: none
    // spat of its own accord in 12 s, one is asked of it. A web that flew and slowed nothing is a fault
    for (const [id, el] of [['hound_fire', 'burn'], ['hound_venom', 'poison'], ['hound_frost', 'slow'], ['hound_storm', 'shock'], ['spider_venom', 'slow']]) {
      const r = await J(`const P = G.player, C = G.combat, R2 = G.Rooms2; __bare(); const a = __hire('shield'); const f = __spot(24, 60) || P.pos.clone(), e = G.enemies.spawn(G.ENEMY_BY_ID.${id}, 5, a.ent.pos.clone().add(new THREE.Vector3(3, 0, 1)), { noSplit: true }); e.maxHp = e.hp = 1e9; let got = 0, t = 0, webs = 0, asked = false; const web = ${id.startsWith('spider')}, sp = C.spawnProjectile;
        C.spawnProjectile = function (o) { if (o.kind === 'web' && o.owner === 'enemy') webs++; return sp.apply(this, arguments); };
        for (; t < 20 && !got; t += 0.1) { if (t > 12) { if (!web || (webs && !asked && t > 13.5)) break; if ((!webs || asked) && e._mv && !e.attackState) { asked = true; e._mv.force = 'web'; } }
          __run(0.1, () => { P.pos.copy(f); P.vel.set(0, 0, 0); a.ent.pos.copy(__home); a.hp = 500; }); if (a.st.${el} > 0) got = +t.toFixed(1); } C.spawnProjectile = sp; const you = G.PStatus.pack(P.st); __bare(); P.pos.copy(__home); return { got, you, webs, asked };`);
      check(r.got > 0 && !r.you, `${id}: ${el} on it after ${r.got} s, none on you${id.startsWith('spider') ? ` (webs spat: ${r.webs}${r.asked ? ', asked for' : ''})` : ''}`);
    }
    // ---- the foes' fields
    const F = await J(`const P = G.player, C = G.combat, R2 = G.Rooms2, w = __way, H = __home, out = {};
      const go = (type, set, secs) => { __bare(); const a = __hire(type); a.ent.pos.copy(H); set(a); let inn = 0, cross = 0, was = null; __hits.length = 0; const you = P.pos.clone(); __run(secs, () => { P.pos.copy(you); P.vel.set(0, 0, 0); a.hp = 300; const p = a.ent.pos, now = C.zones.some((z) => z.enemy && Math.hypot(z.pos.x - p.x, z.pos.z - p.z) < z.r); if (now) inn += 1 / 30; if (was !== null && now !== was) cross++; was = now; }); return { inn: +inn.toFixed(2), cross, blows: __hits.length, you: +a.ent.pos.distanceTo(P.pos).toFixed(1), fell: a.ent.pos.y < H.y - 3 }; };
      { __bare(); const a = __hire('sword'), h0 = a.hurt, u0 = a.update; let n = 0, sum = 0; a.ent.pos.copy(H); a.hurt = function (v, e, s) { if (e) { n++; sum += v; } return h0.call(this, v, e, s); }; a.update = function (dt) { u0.call(this, dt); this.ent.pos.copy(H); }; P.pos.copy(H).add(new THREE.Vector3(w[0] * 8, 0, w[1] * 8)); __field(H.x, H.z, 3, 6, 'acid', 10); __run(2.2, () => { P.vel.set(0, 0, 0); a.hp = 300; }); out.held = [n, sum, a.st.poisonStacks]; C.zones.length = 0; __field(H.x, H.z, 3, 6, 'web', 0); a.st = {}; __run(0.6); out.web = a.st.slow > 0 && !(a.st.poison > 0); }
      out.under = go('sword', () => { P.pos.copy(H).add(new THREE.Vector3(w[0], 0, w[1])); __field(H.x, H.z, 2.5, 8, 'fire', 10, { elem: 'fire' }); }, 4);
      out.round = go('sword', (a) => { P.pos.set(H.x + w[0] * 7, H.y, H.z + w[1] * 7); a.ent.pos.set(H.x - w[0] * 6, H.y, H.z - w[1] * 6); __field(H.x, H.z, 2, 12, 'fire', 10); }, 5);
      out.foe = go('sword', (a) => { P.pos.set(H.x - w[0] * 7, H.y, H.z - w[1] * 7); a.ent.pos.set(H.x - w[0] * 5, H.y, H.z - w[1] * 5); __foe(H.x, H.z); __field(H.x, H.z, 2.5, 14, 'fire', 10); }, 12);
      { __bare(); const a = __hire('sword'); const hp = a.hp; P.pos.set(H.x + w[0] * 9, H.y, H.z + w[1] * 9); C.explode(a.ent.pos.clone(), 4, 50, { enemy: true, elem: 'fire' }); out.blast = a.hp === hp && !G.PStatus.pack(a.st); }
      { __bare(); const a = __hire('sword'), BS = G.bosses, own = P.st = {}, y = P.pos.set(H.x + w[0] * 6, H.y, H.z + w[1] * 6).clone(); a.ent.pos.copy(H); const b = { act: {}, dmgScale: 1, dead: false, parts: [{ pos: H }], pos: H.clone(), def: { id: 'x', name: 'x' }, hurtPlayer: BS.Boss.prototype.hurtPlayer, update() { this.hurtPlayer(4, 'melee', this.pos, 'poison'); P.st.slow = Math.max(P.st.slow || 0, 1.5); C.explode(P.pos.clone(), 3, 10, { enemy: true, elem: 'fire' }); } }, r = Math.random, was = BS.active;
        BS.active = b; Math.random = () => 0.01; try { BS.update(1 / 60); } finally { Math.random = r; BS.active = was; } out.aim = [G.PStatus.marks(G.PStatus.pack(a.st)).map((q) => q.k).join(), P.st === own && !G.PStatus.pack(P.st) && P.pos.distanceTo(y) < 1e-6]; }
      return out;`);
    console.log('  ', JSON.stringify(F));
    check(F.held[0] === 5 && Math.abs(F.held[1] - 25) < 1e-6 && F.held[2] === 5 && F.web, `held in a field: struck every 0.5 s with half its DPS and poisoned, slowed by a web (${JSON.stringify(F.held)})`);
    check(F.under.inn < 1 && F.under.cross <= 2 && !F.under.fell, `a fire opening under it: out of it in ${F.under.inn} s, and not back in (${F.under.cross})`);
    check(F.round.inn < 0.3 && F.round.you < 5, `a fire on its way to you: round it (${JSON.stringify(F.round)})`);
    check(F.foe.blows >= 3 && F.foe.cross <= 8, `its foe standing in a fire: it does not stand about nor run in and out (${JSON.stringify(F.foe)})`);
    check(F.blast, 'a foe\'s blast passes it by, as before');
    check(F.aim[0] === 'poison,slow' && F.aim[1], `a guardian aiming at it: what it lays is on the mercenary, nothing on you (${JSON.stringify(F.aim)})`);
    // (its look: all four at once, from 3.5 m)
    if (SHOTS) for (const [n, els] of [['burn', ['fire']], ['poison', ['poison']], ['all', ['fire', 'poison', 'shock', 'frost']]]) {
      await J(`const P = G.player; __bare(); P.pos.copy(__home); P.yaw = Math.atan2(-__way[0], -__way[1]); P.pitch = -0.05; const a = __hire('sword'); const at = new THREE.Vector3(__home.x + __way[0] * 3.5, __home.y, __home.z + __way[1] * 3.5); __run(1.6, () => { P.pos.copy(__home); P.vel.set(0, 0, 0); a.ent.pos.copy(at); a.ent.yaw = P.yaw + 2.6; a.hp = 300; a.lastHurt = G.game.time; for (const e of ${JSON.stringify(els)}) for (let i = 0; i < 3; i++) G.combat.layStatus(a.st, e, 1, ''); }); return 1;`);
      await shot('st_' + n);
    }
    await J('__bare(); return 1;');
    // ---- 衛生兵: your HP
    if (ALL) { const M = await J(`const GM = G.game, P = G.player, R2 = G.Rooms2; for (const e of G.enemies.list) if (e.alive) { e.alive = false; e.removed = true; }
      const s = __spot(20, 30) || __spot(8, 20), e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, s, { noSplit: true }); e.maxHp = e.hp = 1e9; e.update = () => {}; e.untargetable = true;
      const a = __hire('medic'), heal = G.combat.heal; let got = []; G.combat.heal = function (v) { got.push([+GM.time.toFixed(2), v]); return heal.apply(this, arguments); }; __run(9, () => { P.hp = P.stats.maxHp * 0.5; }); G.combat.heal = heal;
      const out = { got, want: P.stats.maxHp * R2.mercStats(GM.run.merc).healPct, tends: a.ent.tends }; got = []; e.alive = false; e.removed = true; return out;`);
    check(M.got.length === 2 && M.got.every((g) => Math.abs(g[1] - M.want) < 1e-6) && Math.abs(M.got[1][0] - M.got[0][0] - 4) < 0.1 && M.tends === 2, `傭兵衛生兵: ${M.want} HP every 4 s, the bandage out each time (${JSON.stringify(M)})`); }
    // ---- the next area, and the great foes of an elite one: one storey, storeys
    for (const [f, what] of ALL ? [[FLAT, 'one storey'], [TALL, 'storeys']] : []) {
      const A = await J(`const R2 = G.Rooms2, P = G.player; G.game.run.merc = { type: 'sword', lv: 1, xp: 0, left: 8, downs: 0, dArea: 0 }; const old = R2.mercAlly, H = G.Hunt; H.pick = () => [H.OK[0]]; H.count = () => 1; await __enter(9, 'elite', '${f}', 7100);
        const a = R2.mercAlly; return { there: !!a && a !== old && !a.dead, d: a ? Math.hypot(a.ent.pos.x - P.pos.x, a.ent.pos.z - P.pos.z) : null, L: G.world.navLayers || 1, id: H.OK[0] };`);
      check(A.there && A.d < 12, `the next area (${f}): it is there with you (${A.d && A.d.toFixed(1)} m)`); check((A.L > 1) === (what === 'storeys'), `${f}: ${what}`);
      for (const k of kinds) {
        const r = await J(`const GM = G.game, P = G.player, R2 = G.Rooms2, H = G.Hunt; for (const e of G.enemies.list) if (e.alive && !e.boss) { e.alive = false; e.removed = true; }
          for (let i = 0; i < 40 && !(H.plan && H.plan.done); i++) __run(0.1); const b = G.bosses.list.find((x) => x && x.hu) || G.bosses.active; if (!b) return null;
          const a = __hire('${k}'), d = R2.MERCS.${k}, S = {}; let into = 0, all = 0, n = 0;
          const secs = __run(30, () => { P.hp = P.stats.maxHp; b.hp = b.maxHp * 0.95; a.hp = R2.mercStats(GM.run.merc).cap; for (const e of G.enemies.list) if (e.alive && !e.boss) { e.alive = false; e.removed = true; }
            all++; for (const q of b.parts) if (q.alive) { const o = R2.mercSpan(q, a.ent.pos, S); if (!o.up && o.gap < -0.45) { into++; break; } } n = __hits.length; return n < 6; });
          return { id: b.def.id, secs: +secs.toFixed(1), n, on: __hits.every((q) => q.e.boss), into: +(into / Math.max(1, all)).toFixed(2), dist: +Math.hypot(a.ent.pos.x - b.pos.x, a.ent.pos.z - b.pos.z).toFixed(1), dmg: [...new Set(__hits.map((q) => q.d))], want: R2.mercStats(GM.run.merc).dmg };`);
        console.log('  ', f, k, JSON.stringify(r));
        check(r && r.n >= 3 && r.on, `${f}: ${k} comes up to the great foe and strikes it (${r && r.n} in ${r && r.secs} s)`);
        check(r && r.into < 0.25, `${f}: ${k} does not stand inside it (${r && r.into})`);
      }
      await shot('elite_' + f);
    }
    // ---- the captain at his post
    if (ALL) { const C = await J(`const P = G.player; await __enter(4, 'merc', '${FLAT}', 4242); const it = G.world.interactables.find((x) => x.type === 'npc' && x.ev && x.ev.id === 'merc'); if (!it) return null; const m = it.model.group.position;
      P.pos.set(m.x + 2.5, P.pos.y, m.z + 1.5); __run(2, () => { P.pos.x = m.x + 2.5; P.pos.z = m.z + 1.5; P.vel.set(0, 0, 0); }); const f = it.model.fig; let n = 0; f.group.traverse((o) => { if (o.isMesh) n++; });
      return { type: f.type, off: Math.abs(G.U.wrapAngle(f.group.rotation.y - Math.atan2(P.pos.x - m.x, P.pos.z - m.z))), n, left: G.MercFigs.needed().length, names: Object.values(G.Rooms2.MERCS).map((d) => d.name) };`);
    check(C && C.type === 'captain' && C.n > 10 && C.off < 0.2 && C.left === 0, `the captain, turned to you, and all he has to hire made ready behind the black (${JSON.stringify(C)})`);
    check(C && C.names.includes('傭兵術士') && !C.names.includes('傭兵魔術師'), 'their names');
    await shot('captain'); }
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | '));
  } catch (e) { fails.push(e.message); console.log('FAIL', e.message); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `MERC TEST FAILED (${fails.length})` : 'MERC TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
