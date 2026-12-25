'use strict';
// 試練の祠 (js/shrine.js, with the stones of js/skillstone.js): a small old shrine with three skills on an iron stand, in one area of
// every few; one chosen, a veil of smoke closes round the square before it (walked into from outside, never out; nothing crosses it either way), foes of the area come in three waves, all killed in time and
// the chosen skill stands on the stand to be taken; out of time, it is lost, the foes go, the shrine goes dark for good.
//   1. Where it stands, in every field a run can draw (runplan.js R.TIERS, the blue of the deep segments too), over several seeds:
//      - it is placed at all (an ordinary area of the field has room for it)
//      - from where you come in you walk (no jump: the player's box, a step of 0.5 m, falling anywhere, swimming up deep water, as
//        tests/door_test.js works it out) to the stand, near enough to take a stone from it (3.2 m from the eye)
//      - every exit of the area is still walked to with the shrine standing
//      - its fence up: from the floor before the stand you walk to the middle of the square (the fight's floor is one), and how much of
//        the floor outside the fence you would get to is told (not failed: the fence stands only where the floor is)
//      - built twice from the same seed, it is the same (where it stands, every collider); the area's own colliders are the ones built
//        without it (it is added after them), and the area's draw of foes (GM.arng) is not drawn from
//   2. The trial, in a running game (one field): the stand's three skills (none ミシック, none you have, no two the same), the bell on
//      the compass; the stone of a skill you have at its highest level by then says so and is not to be chosen; begun: the fence's walls up, the foes marked as the shrine's (outside the area's count and its save), the timer;
//      killed in time: won, the chosen stone on the stand, the fence down, taken into a free slot; out of time: lost, its foes gone, no
//      stone, dark; a run resumed with the trial won and the stone not taken: it stands on the stand again.
//      The last wave's elite is given a skill that shoots (火球, js/foeskill.js) and made to use it before it falls: a skilled foe in
//      the fence (one of the area's own may walk in) is fought through every time. The areas' own skilled foe is not drawn here (it
//      would come in some runs and not others, by the seed): only that one.
//   node tests/shrine_test.js [field ...] [--seeds=N] [--v]
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9851;
const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((s) => s.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const only = argv.filter((a) => !a.startsWith('--')), VERB = argv.includes('--v');
const SEEDS = +opt('seeds', 3);

// ---------------------------------------------------------------- in the page
function inPage() {
  const T = (window.ShT = {});
  const HW = 0.35, CH = 1.15, STEP = 0.5, S = 0.25, L = 8;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // build an ordinary area of field f (as tests/door_test.js DoorT.build)
  T.build = function (f, kind, seed, blue) {
    const R = G.Run, LG = G.LevelGen, f0 = R.field;
    R.field = () => f; R._blueGen = !!blue;
    try { return LG.generate(9, seed, { gates: 3, kind }); } finally { R.field = f0; R._blueGen = false; }
  };
  // the shrine built into it, as game.js enterArea does (SH.setup): the run's record of a shrine set aside meanwhile
  T.shrine = function (w) {
    const SH = G.Shrine, GM = G.game, p0 = SH.planned, rec = GM.run.ordeal, s0 = GM.arng ? GM.arng.s : 0, keep = SH.st;
    SH.planned = () => true; GM.run.ordeal = null;
    try { SH.setup(w, 9, 'combat'); } finally { SH.planned = p0; GM.run.ordeal = rec; }
    const st = SH.st; SH.st = keep;
    return { st, arngSame: !GM.arng || GM.arng.s === s0 };
  };
  // (a collider as co-op's fingerprint of an area reads it: its corners on the ground and its top, to the centimetre; and whether it stands)
  const colKey = (c) => [c.x0, c.z0, c.x1, c.y1].map((v) => Math.round(v * 100)).join(',') + (c.alive === false ? '-' : '+');
  T.cols = (w, from, to) => w.colliders.slice(from || 0, to).map(colKey).join(';');
  // Where you get to from (start, or the spawn), over a grid of 0.25 m: each column's surfaces you can stand on (crouched), which of
  // them are reached (the same reckoning as tests/door_test.js DoorT.reach, walking: up a step of 0.5 m, down anything)
  T.reach = function (w, up, start) {
    const pad = 8, x0 = -pad, z0 = -14, NX = Math.ceil((w.W + 2 * pad) / S), NZ = Math.ceil((w.D + 14 + pad) / S);
    const tops = new Array(NX * NZ), vis = new Uint8Array(NX * NZ * L), q = new Int32Array(NX * NZ * L);
    const kill = w.killY ?? -12;
    const free = (ax, ay, az, bx, by, bz) => w.boxFree(ax, ay, az, bx, by, bz);
    const X = (i) => x0 + ((i % NX) + 0.5) * S, Z = (i) => z0 + (((i / NX) | 0) + 0.5) * S;
    const col = (i) => {
      let t = tops[i]; if (t) return t;
      const cx = X(i), cz = Z(i), ys = [];
      for (const c of w.query(cx - HW + 0.003, kill, cz - HW + 0.003, cx + HW - 0.003, 90, cz + HW - 0.003)) {
        if (c.tg && !(cx >= c.x0 && cx < c.x1 && cz >= c.z0 && cz < c.z1)) continue;
        const y = c.tg ? w.tTop(c, cx, cz) : c.y1; if (y > kill && !ys.some((v) => Math.abs(v - y) < 0.005)) ys.push(y);
      }
      ys.sort((a, b) => a - b);
      t = []; for (const y of ys) if (t.length < L && free(cx - HW, y + 0.02, cz - HW, cx + HW, y + CH, cz + HW)) t.push(y);
      return (tops[i] = t);
    };
    const deep = (x, z, y) => { if (!w.deepWater) return null; for (const d of w.deepWater) if (x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1 && y < d.y - 0.1) return d; return null; };
    let n = 0, h = 0;
    const s = start || w.spawn;
    const sx = Math.floor((s.x - x0) / S), sz = Math.floor((s.z - z0) / S), si = sz * NX + sx, st = col(si);
    let sk = -1, bd = 1e9; st.forEach((y, k) => { const d = Math.abs(y - (s.y || 0)); if (d < bd) { bd = d; sk = k; } });
    if (sk >= 0) { vis[si * L + sk] = 1; q[n++] = si * L + sk; }
    const D4 = [1, 0, -1, 0, 0, 1, 0, -1];
    w.pp = true;
    try {
      while (h < n) {
        const a = q[h++], ia = (a / L) | 0, ya = tops[ia][a % L], ax = X(ia), az = Z(ia), xi = ia % NX, zi = (ia / NX) | 0;
        const dq = deep(ax, az, ya), base = dq ? Math.max(ya, dq.y) : ya, lim = dq ? 0.9 : STEP;
        for (let d = 0; d < 8; d += 2) {
          const xx = xi + D4[d], zz = zi + D4[d + 1]; if (xx < 0 || zz < 0 || xx >= NX || zz >= NZ) continue;
          const ib = zz * NX + xx, tb = col(ib), bx = X(ib), bz = Z(ib);
          let kw = -1; for (let k = tb.length - 1; k >= 0; k--) if (tb[k] <= base + lim + 1e-3) { kw = k; break; }
          if (kw >= 0 && !vis[ib * L + kw]) { const yb = tb[kw]; if (yb >= ya - 0.01 || free(bx - HW, yb + 0.02, bz - HW, bx + HW, ya + CH, bz + HW)) { vis[ib * L + kw] = 1; q[n++] = ib * L + kw; } }
          if (up > lim) for (let k = kw + 1; k < tb.length; k++) { const yb = tb[k]; if (yb > base + up + 1e-3) break; if (vis[ib * L + k]) continue; if (free(ax - HW, ya + 0.1, az - HW, ax + HW, yb + CH, az + HW)) { vis[ib * L + k] = 1; q[n++] = ib * L + k; } }
        }
      }
    } finally { w.pp = false; }
    return { vis, tops, NX, NZ, x0, z0, n, col };
  };
  // the reached surface within r of (x, z) for which ok(y, x, z) holds; null if there is none
  T.near = function (R, x, z, r, ok) {
    const { vis, tops, NX, NZ, x0, z0 } = R;
    const a = Math.max(0, Math.floor((x - r - x0) / S)), b = Math.min(NX - 1, Math.floor((x + r - x0) / S));
    const c = Math.max(0, Math.floor((z - r - z0) / S)), e = Math.min(NZ - 1, Math.floor((z + r - z0) / S));
    let best = null, bd = 1e9;
    for (let zi = c; zi <= e; zi++) for (let xi = a; xi <= b; xi++) {
      const i = zi * NX + xi, t = tops[i]; if (!t) continue;
      const nx = x0 + (xi + 0.5) * S, nz = z0 + (zi + 0.5) * S, d = Math.hypot(nx - x, nz - z); if (d > r || d >= bd) continue;
      for (let k = 0; k < t.length; k++) if (vis[i * L + k] && (!ok || ok(t[k], nx, nz))) { best = { x: +nx.toFixed(2), y: +t[k].toFixed(2), z: +nz.toFixed(2) }; bd = d; break; }
    }
    return best;
  };
  // the reached surfaces at (about) the square's height outside its fence by more than a metre
  T.outside = function (R, C, FH) {
    const { vis, tops, NX, NZ, x0, z0 } = R; let n = 0; const at = [];
    for (let zi = 0; zi < NZ; zi++) for (let xi = 0; xi < NX; xi++) {
      const i = zi * NX + xi, t = tops[i]; if (!t) continue;
      const x = x0 + (xi + 0.5) * S, z = z0 + (zi + 0.5) * S;
      if (Math.abs(x - C.x) <= FH + 1 && Math.abs(z - C.z) <= FH + 1) continue;
      for (let k = 0; k < t.length; k++) if (vis[i * L + k] && Math.abs(t[k] - C.y) < 2.5) { n++; if (at.length < 3) at.push([+x.toFixed(1), +t[k].toFixed(1), +z.toFixed(1)]); break; }
    }
    return { n, at };
  };
  // one area: placed; the stand, the exits walked to; the fence; the same twice; the area's own colliders kept
  T.check = function (f, kind, seed, blue) {
    const w0 = T.build(f, kind, seed, blue), plain = T.cols(w0), n0 = w0.colliders.length;
    const w = T.build(f, kind, seed, blue);
    const r = T.shrine(w), st = r.st;
    const out = { field: w.field, placed: !!st, arngSame: r.arngSame, ownKept: T.cols(w, 0, n0) === plain };
    if (!st) return out;
    const { S: Sp, C, F, FH } = st.spot;
    out.FH = FH;
    // (what opens as you go: the exits' portcullises; the fence's walls are down while it is idle)
    const shut = [];
    for (const ex of w.exits || []) if (ex.col && ex.col.alive !== false) { ex.col.alive = false; shut.push(ex.col); }
    try {
      out.fenceDown = st.fence.cols.every((c) => c.alive === false);
      const walk = T.reach(w, STEP);
      const sp = V(Sp.x - F.x * 0.75, st.standY + 0.24, Sp.z - F.z * 0.75);
      const at = T.near(walk, sp.x, sp.z, 3.2, (y, x, z) => Math.hypot(x - sp.x, y + 1.62 - sp.y, z - sp.z) <= 3.2);
      out.stand = !!at;
      out.exits = (w.exits || []).length;
      out.exitsBad = (w.exits || []).filter((ex) => !T.near(walk, ex.x, -5.5, 2)).map((ex) => ex.idx);
      // the fence up: from where you stood by the stand
      G.Shrine._walls(st, true);
      try {
        const inside = at ? T.reach(w, STEP, at) : null;
        out.middle = !!inside && !!T.near(inside, C.x, C.z, 1.5, (y) => Math.abs(y - C.y) < 1.7);
        out.leak = inside ? T.outside(inside, C, FH) : null;
      } finally { G.Shrine._walls(st, false); }
    } finally { for (const c of shut) c.alive = true; }
    // the same twice
    const w2 = T.build(f, kind, seed, blue), r2 = T.shrine(w2), s2 = r2.st;
    out.same = !!s2 && s2.spot.S.x === Sp.x && s2.spot.S.z === Sp.z && s2.spot.FH === FH && T.cols(w2) === T.cols(w) && (s2.offers || []).join() === (st.offers || []).join();
    if (!out.same) out.diff = s2 ? [s2.spot.S.x, s2.spot.S.z, w2.colliders.length, w.colliders.length] : 'none';
    return out;
  };
}

// ---------------------------------------------------------------- the run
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
    await p.eval('(' + inPage.toString() + ')(); 1');

    // ---------------- 1. where it stands, every field
    const all = await p.eval('JSON.stringify([...new Set(G.Run.TIERS.flat())].filter((f) => G.Run.isField(f)))').then(JSON.parse);
    const list = only.length ? all.filter((k) => only.includes(k)) : all;
    console.log('fields:', list.join(' '), '| seeds', SEEDS);
    for (const f of list) {
      const S = { n: 0, placed: 0, stand: 0, exits: 0, middle: 0, same: 0, kept: 0, arng: 0, fence: 0, bad: [], leak: 0, leakAt: null, FH: {} };
      for (let s = 0; s < SEEDS; s++) {
        const seed = (20261129 + s * 7919 + f.length * 131) >>> 0, blue = s % 2 === 1, kind = s % 3 === 2 ? 'elite' : 'combat';
        const r = await p.eval(`(() => { try { return JSON.stringify(ShT.check('${f}', '${kind}', ${seed}, ${blue})); } catch (e) { return JSON.stringify({ err: e.message + ' ' + String(e.stack).split('\\n')[1] }); } })()`).then(JSON.parse);
        S.n++;
        if (r.err) { S.bad.push(seed + ': ' + r.err); continue; }
        if (r.placed) S.placed++; else { S.bad.push(seed + ': not placed'); continue; }
        S.FH[r.FH] = (S.FH[r.FH] || 0) + 1;
        if (r.stand) S.stand++; else S.bad.push(seed + ': the stand not walked to');
        if (!r.exitsBad.length) S.exits++; else S.bad.push(seed + ': exits not walked to with it standing ' + r.exitsBad.join(','));
        if (r.middle) S.middle++; else S.bad.push(seed + ': the fence up, the square not walked from the stand');
        if (r.same) S.same++; else S.bad.push(seed + ': not the same twice ' + JSON.stringify(r.diff));
        if (r.ownKept) S.kept++; else S.bad.push(seed + ": the area's own colliders changed");
        if (r.arngSame) S.arng++; else S.bad.push(seed + ': drew from the area\'s draw of foes');
        if (r.fenceDown) S.fence++; else S.bad.push(seed + ': the fence\'s walls up while it is idle');
        if (r.leak && r.leak.n > S.leak) { S.leak = r.leak.n; S.leakAt = seed + ' ' + JSON.stringify(r.leak.at); }
        if (VERB) console.log('   ', f, seed, kind, blue ? 'blue' : '', JSON.stringify(r));
      }
      console.log(`${f.padEnd(11)} ${S.n} built: placed ${S.placed} (fence half-sides ${JSON.stringify(S.FH)}), stand walked to ${S.stand}, exits ${S.exits}, square inside the fence ${S.middle}, same twice ${S.same}${S.leak ? ` — the fence up, ${S.leak} cells of the floor outside it still walked to (${S.leakAt}; told, not failed)` : ''}`);
      check(S.placed === S.n, `${f}: the shrine is placed in every area built${S.bad.length ? '' : ''}`);
      check(S.stand === S.placed && S.exits === S.placed, `${f}: from the way in, the stand is walked to and every exit still is`);
      check(S.middle === S.placed && S.fence === S.placed, `${f}: its fence down while idle; up, the square's floor is one with the stand`);
      check(S.same === S.placed && S.kept === S.placed && S.arng === S.placed, `${f}: the same from the same seed; the area's own colliders and its draw of foes untouched`);
      if (S.bad.length) console.log('     ', S.bad.slice(0, 6).join(' | '));
    }

    // ---------------- 2. the trial, in a running game
    const gt = () => p.eval('G.game.time');
    const waitT = async (dt) => { const t0 = await gt(); await p.until(`G.game.time - ${t0} > ${dt}`, 60000); };
    const waitJs = async (js, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { if (await p.eval(js)) return true; await sleep(150); } return false; };
    const enter = async (field, n, kind) => {
      await p.eval(`G.Shrine.planned = () => true; G.FoeSkill.planned = () => false; G.FoeSkill._resetPlan(); G.Run.field = () => '${field}'; G.bosses.clear && G.bosses.clear(); G.game.area = ${n - 1}; G.game.transitioning = false; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(${n}, '${kind}'); 1`);
      await p.until(`G.world && G.world.biome === '${field}' && !G.game.transitioning`, 60000);
      await p.running(); await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.dev = { god: true, speed: 1 }; 1"); await waitT(0.3);
    };
    const killAll = "(() => { let n = 0; for (const e of G.Shrine.st.foes.slice()) if (e.alive && !e.dying) { e.hp = 0; G.combat.killEnemy(e, { src: 'bullet', pos: e.centerPos() }, 0); n++; } return n; })()";
    // (a player put by the stand, before its middle stone)
    const toStand = "(() => { const st = G.Shrine.st, { S, F } = st.spot, P = G.player; P.pos.set(S.x + F.x * 0.9, S.y + 0.5, S.z + F.z * 0.9); P.vel.set(0, 0, 0); return 1; })()";

    await enter('battlefield', 9, 'combat');
    const a = await J(p, `const st = G.Shrine.st, P = G.player; if (!st) return null; const own = new Set(P.skills.filter(Boolean).map((s) => s.id));
      return { phase: st.phase, offers: st.offers, mythic: (st.offers || []).filter((id) => (G.SKILL_BY_ID[id] || {}).rarity === 'mythic').length, owned: (st.offers || []).filter((id) => own.has(id)).length,
        ults: (st.offers || []).filter((id) => !G.SKILL_BY_ID[id]).length, bell: G.Shrine.compass().some((c) => c[2] === '🔔'), stones: st.stones.length, clear: G.game.objective && G.game.objective.total };`);
    check(!!a && a.phase === 'idle' && a.offers && a.offers.length === 3 && new Set(a.offers).size === 3, `a shrine in the area, idle, three skills on its stand (${a && a.offers})`);
    check(!!a && a.mythic === 0 && a.owned === 0 && a.ults === 0, 'none of them ミシック, none you have, none an ultimate');
    check(!!a && a.bell && a.stones === 3, 'its bell on the compass, its three stones on the stand');
    const k0 = await J(p, 'const O = G.game.objective; return { killed: O ? O.killed : 0, total: O ? O.total : 0 };');
    // begun: the call, then the fence and the first foes
    await p.eval(toStand);
    // a skill you have at its highest level: its card says so and holds no key, and its trial is not to be begun; one level below it, it is asked
    const mx = await J(p, `const SH = G.Shrine, st = SH.st, P = G.player, GM = G.game, A = G.abilities, was = P.skills[1], out = {};
      for (const lv of [A.MAXLV, A.MAXLV - 1]) { P.skills[1] = A.makeSlot(st.offers[0]); P.skills[1].lv = lv; G.ui.showInteract(null); SH.prompt({ s: st.stones[0] }, { hit: () => true });
        const el = G.ui.el.interact; out[lv === A.MAXLV ? 'top' : 'below'] = { key: !!el.querySelector('.ip-key'), says: el.textContent.includes('最大レベル'), asked: GM.state === 'modal' }; G.ui.clearScreen(); GM.state = 'playing'; }
      P.skills[1].lv = A.MAXLV; SH.request(0); out.phase = st.phase; P.skills[1] = was || null; G.ui.showInteract(null); return out;`);
    check(!mx.top.key && mx.top.says && !mx.top.asked && mx.phase === 'idle' && mx.below.key && !mx.below.says && mx.below.asked, `the stone of a skill at its highest level is not to be chosen, one level below it is (${JSON.stringify(mx)})`);
    await p.eval('G.Shrine.begin(1, G.Shrine.me()); 1');
    const b0 = await J(p, "const st = G.Shrine.st; return { phase: st.phase, rec: G.game.run.ordeal && G.game.run.ordeal.s, hud: !!document.getElementById('ordeal-hud') };");
    check(b0.phase === 'call' && b0.rec === 'fight', `chosen: the bell, the call (${b0.phase}), the run's record says the trial is on (${b0.rec})`);
    // (the veil rises the moment a stone is chosen, not after the call)
    // (its walls stand at once; its drawing is shown by the next frame's update: waited for, a frame may not have come between two readings)
    const b0v = await J(p, 'const st = G.Shrine.st; return { k: +st.fence.k.toFixed(2), up: st.fence.cols.length > 0 && st.fence.cols.every((c) => c.alive && c.veil), seen: !!st.fence.mesh.visible, inMe: !!st.inMe };');
    check(b0v.up && b0v.seen && b0v.inMe, `the veil up the moment the stone is chosen (walls ${b0v.up}, seen ${b0v.seen} at once, ${b0v.k} of the way in), you counted inside it (${b0v.inMe})`);
    await waitT(await p.eval('G.Shrine.CALL') + 1.2);
    const b1 = await J(p, `const st = G.Shrine.st, f = st.foes.filter((e) => e.alive); const hud = document.getElementById('ordeal-hud');
      const snap = G.MidSave && G.MidSave.snapshot ? G.MidSave.snapshot() : null, reg = G.enemies.list.filter((e) => e.alive && !e.custom && !e.ally && !e.stalker && e.def && G.ENEMY_BY_ID[e.def.id] && !e.ordeal).length;
      return { phase: st.phase, walls: st.fence.cols.every((c) => c.alive), foes: f.length, marked: f.every((e) => e.ordeal && e.ignoreCount), hud: !!hud && hud.style.display !== 'none', left: st.left, time: G.Shrine.timeFor(st.n),
        snap: snap && snap.enemies ? snap.enemies.length : -1, reg, plan: st.plan };`);
    check(b1.phase === 'fight' && b1.walls && b1.foes > 0 && b1.marked, `the fence's walls up, the first wave in (${b1.foes} of ${b1.plan}), each the shrine's own (outside the area's count)`);
    check(b1.hud && b1.time >= 40 && b1.time <= 50 && b1.left < b1.time, `the timer shown: ${b1.time} s, ${b1.left.toFixed(1)} s left`);
    check(b1.snap === -1 || b1.snap === b1.reg, `the area's save leaves the shrine's foes out (${b1.snap} saved of ${b1.reg} of the area's own)`);
    // the veil: from outside nothing reaches its foes (a shot, a grenade, a rocket, a blast, a burning zone, chained lightning), they stop on
    // the veil itself (the damage-side guard, G.Shrine.leaks, is not needed by any of them); walked into from outside; never left from inside
    {
      // (a lane across the veil with nothing else in it: floor at the square's height all along, from 3.5 m outside the line to 3 m
      // inside it, no box but the veil's in a player's way - the area is a new one every run, a rock or a step may stand on the line)
      const V0 = await J(p, `const st = G.Shrine.st, w = G.world, { C, FH, F } = st.spot; G.Shrine.leaks = {}; window._vleft = st.left; st.left = 1e4; // (the trial's clock held while this is tried)
        const why = [], clear = (a, o) => { const R = [-a[1], a[0]]; let last = null;
          for (let d = FH + 3.5; d >= FH - 3; d -= 0.25) { const x = C.x + a[0] * d + R[0] * o, z = C.z + a[1] * d + R[1] * o, i = w.navIdx(x, z, C.y + 1.2);
            if (Math.abs(d - FH) < 0.75) continue; // (the ground plan reads the veil's own top as the floor on its line)
            if (i < 0 || w.nb[i] || !(w.nf[i] > -50) || Math.abs(w.nf[i] - C.y) > 1.5 || (last !== null && Math.abs(w.nf[i] - last) > 0.45)) { why.push(a + '/' + o + ' floor at ' + d.toFixed(2) + ': ' + (i < 0 ? 'none' : w.nb[i] + ' ' + w.nf[i].toFixed(2) + ' last ' + last)); return false; } last = w.nf[i];
            const hit = w.query(x - 0.45, w.nf[i] + 0.55, z - 0.45, x + 0.45, w.nf[i] + 1.8, z + 0.45).filter((c) => !c.veil && !c.tg); if (hit.length) { why.push(a + '/' + o + ' box at ' + d.toFixed(2) + ': ' + hit.map((c) => c.surf + ' ' + [c.x0, c.y0, c.z0, c.x1, c.y1, c.z1].map((v) => v.toFixed(1)).join(',')).join(' | ')); return false; } }
          return true; };
        let a = null, o = 0; for (const q of [[F.x, F.z], [-F.z, F.x], [F.z, -F.x], [-F.x, -F.z]]) { for (const k of [0, 2, -2, 4, -4, 6, -6, 8, -8]) if (clear(q, k)) { a = q; o = k; break; } if (a) break; }
        if (!a) return { ok: false, why: why.filter((q, k) => k % 9 === 0).join(' ;; ') + ' C.y ' + C.y.toFixed(2) }; window._vs = { a, o }; const R = [-a[1], a[0]]; let k = 0;
        // the trial's foes held inside the line on the lane (still, 5000 hp): 1.4 m, one with long arms or a shield's bubble round it farther in,
        // all of it inside - what stands out through the veil is struck before the veil is, and only the guard lets it off
        const kinds = [];
        for (const e of st.foes) if (e.alive) { const far = Math.max(e.shield > 0 ? e.radius * G.enemies.shieldK : e.radius, ...e.hitW.map((h) => Math.hypot(h.w.x - e.pos.x, h.w.z - e.pos.z) + h.r)), D = FH - Math.min(2.9, Math.max(1.4, far + 0.4)); kinds.push(e.def.id + ' ' + far.toFixed(2));
          const x = C.x + a[0] * D + R[0] * (o + (k - 1) * 1.6), z = C.z + a[1] * D + R[1] * (o + (k - 1) * 1.6), i = w.navIdx(x, z, C.y + 1.2); e.pos.set(x, (i >= 0 && w.nf[i] > -50 ? w.nf[i] : C.y) + (e.flyer ? 1.2 : 0), z); e.vel && e.vel.set(0, 0, 0); e.speed = 0; e.atkCd = 99; e.hp = e.maxHp = 5000; k++; }
        // you, out of it: put 3.5 m outside on the lane (the veil let go of you: as if you had never been in)
        const P = G.player, x = C.x + a[0] * (FH + 3.5) + R[0] * o, z = C.z + a[1] * (FH + 3.5) + R[1] * o, i = w.navIdx(x, z, C.y + 1.2); P.pos.set(x, w.nf[i] + 0.02, z); P.vel.set(0, 0, 0); st.inMe = false; w.veilPass = true; G.Shrine.tick(0);
        return { ok: true, held: k, inMe: !!st.inMe, a, o, kinds };`);
      check(V0.ok && V0.held > 0 && !V0.inMe, `outside the veil (a clear lane across it found ${V0.ok}${V0.ok ? `: side ${V0.a}, ${V0.o} m along` : ''}), ${V0.held} of its foes held just inside (how far out each reaches: ${(V0.kinds || []).join(', ')})${V0.why ? ' — ' + V0.why : ''}`);
      if (V0.ok) {
        const hit = await J(p, `const st = G.Shrine.st, P = G.player, V = (x, y, z) => new THREE.Vector3(x, y, z), C = st.spot.C, FH = st.spot.FH, { a, o } = window._vs, R = [-a[1], a[0]];
          const e = st.foes.find((q) => q.alive && !q.dying), eye = () => P.pos.clone().add(V(0, 1.6, 0)), hp = () => st.foes.filter((q) => q.alive).reduce((s, q) => s + q.hp, 0), h0 = hp(), out = {};
          const w = P.weapons.find(Boolean); if (w) { const s = G.weapons.stats(w), o = eye(), d = e.centerPos().sub(o).normalize(); for (let k = 0; k < 4; k++) G.weapons.traceShot(w, s, o, d, o.clone(), 1); } out.shot = h0 - hp();
          const at = (d, y) => V(C.x + a[0] * d + R[0] * o, y, C.z + a[1] * d + R[1] * o);
          G.combat.explode(at(FH + 0.6, e.pos.y + 1), 5, 400, { src: 'explosion' }); out.blast = h0 - hp();
          G.combat.zone(at(FH + 1, e.pos.y), 5, 3, 'fire', 200, {}); G.combat.chain(P.chestPos(), 3, 300, 30, {});
          const p0 = eye(), d = e.centerPos().sub(p0); d.y = 0; d.normalize();
          G.combat.spawnProjectile({ kind: 'grenade', pos: p0.clone().addScaledVector(d, 0.6), vel: d.clone().multiplyScalar(13).add(V(0, 3, 0)), grav: 18, owner: 'player', dmg: 300, explode: 4, fuse: 2.2, bounce: true, info: { src: 'explosion', grenade: true } });
          G.combat.spawnProjectile({ kind: 'rocket', pos: p0.clone().addScaledVector(d, 0.6), vel: e.centerPos().sub(p0).normalize().multiplyScalar(30), grav: 0, owner: 'player', dmg: 300, explode: 4, info: { src: 'explosion' } });
          window._vh0 = h0; return out;`);
        await waitT(3);
        const hit2 = await J(p, `const st = G.Shrine.st; return { lost: Math.round(window._vh0 - st.foes.filter((q) => q.alive).reduce((s, q) => s + q.hp, 0)), leaks: JSON.stringify(G.Shrine.leaks || {}), burn: st.foes.some((q) => q.alive && q.st && (q.st.burn || 0) > 0), killed: G.game.objective ? G.game.objective.killed : 0 };`);
        check(hit.shot === 0 && hit.blast === 0 && hit2.lost === 0 && !hit2.burn, `from outside: shots, a blast on the line, a burning zone, chained lightning, a grenade, a rocket: the foes inside took nothing (${hit.shot} / ${hit.blast} / ${hit2.lost}, burning ${hit2.burn})`);
        check(hit2.leaks === '{}', `none of them reached the damage-side guard: they stopped on the veil (${hit2.leaks})`);
        // walked in from outside, the player's own moving (its box, a step of 0.5 m, the frames run between steps)
        const wi = await J(p, `const P = G.player, w = G.world, st = G.Shrine.st, { a } = window._vs, v = new THREE.Vector3(-a[0] * 6, 0, -a[1] * 6);
          for (let k = 0; k < 90; k++) { G.Shrine.tick(0); w.pp = true; try { w.moveBox(P.pos, v, 1 / 60, P.hw, P.height, { canStep: true, stepH: 0.5 }); } finally { w.pp = false; } } G.Shrine.tick(0);
          const { C, FH } = st.spot, q = P.pos.clone().addScaledVector(v.clone().normalize(), 0.3), blk = w.query(q.x - P.hw, P.pos.y + 0.05, q.z - P.hw, q.x + P.hw, P.pos.y + P.height, q.z + P.hw).map((c) => (c.veil ? 'veil' : c.surf) + ' ' + c.y1.toFixed(1)).join(' | ');
          return { inMe: !!st.inMe, inside: G.Shrine._inSq(st, P.pos.x, P.pos.z, 0), off: Math.max(Math.abs(P.pos.x - C.x), Math.abs(P.pos.z - C.z)), FH, vp: !!w.veilPass, blk };`);
        check(wi.inMe && wi.inside, `walked in through the veil from outside (in ${wi.inMe}, ${wi.off.toFixed(1)} m from the middle, half side ${wi.FH})${wi.inMe ? '' : ` — passing ${wi.vp}, in the way: ${wi.blk || 'nothing'}`}`);
      }
      // from inside it never lets you out: on every side and at every corner with floor to stand on both sides of it, in the game's own
      // frames (the player's own moving): a sprint, a slide, 盾突進, a blast jump with 爆風 (thrown hard out and up), falling onto it from
      // high up going outward; and the grapple's hook strikes it (it takes no hold on it, nor on anything past it)
      const tries = await J(p, `const st = G.Shrine.st, w = G.world, { C, FH } = st.spot, out = [];
        const fl = (x, z) => { const i = w.navIdx(x, z, C.y + 1.2); return i >= 0 && !w.nb[i] && w.nf[i] > -50 && Math.abs(w.nf[i] - C.y) < 1.5 ? w.nf[i] : null; };
        const ways = [[0, -1], [1, 0], [0, 1], [-1, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]];
        for (const [sx, sz] of ways) { const n = Math.hypot(sx, sz), inn = [C.x + sx * (FH - 2), C.z + sz * (FH - 2)], far = [C.x + sx * (FH + 2), C.z + sz * (FH + 2)];
          if (fl(inn[0], inn[1]) === null || fl(far[0], far[1]) === null) continue; out.push([sx, sz]); }
        return out;`);
      check(tries.length >= 2, `sides and corners with floor both sides of the veil to try leaving by: ${tries.length} (${tries.map((t) => t.join(',')).join(' ')})`);
      const KINDS = ['sprint', 'slide', 'rush', 'blast', 'fall'];
      const bad = [], done = [];
      for (const [sx, sz] of tries) for (const kind of KINDS) {
        await J(p, `const st = G.Shrine.st, w = G.world, P = G.player, { C, FH } = st.spot, sx = ${sx}, sz = ${sz}, n = Math.hypot(sx, sz), dx = sx / n, dz = sz / n;
          const x = C.x + sx * (FH - 2), z = C.z + sz * (FH - 2), i = w.navIdx(x, z, C.y + 1.2);
          P.pos.set(x, w.nf[i] + 0.02 + (${JSON.stringify(kind)} === 'fall' ? 7 : 0), z); P.vel.set(0, 0, 0); P.sliding = false; P.yaw = Math.atan2(-dx, -dz); P.pitch = 0; st.inMe = true; G.Shrine.tick(0);
          window._vo = { max: 0, dx, dz, kind: ${JSON.stringify(kind)}, t: 0 };
          const k = window._vo.kind;
          if (k === 'slide') { P.vel.x = dx * 9; P.vel.z = dz * 9; P.sprinting = true; P.startSlide(dx, dz); }
          if (k === 'rush') { const sk = G.abilities.makeSlot('sk_shieldrush'); G.abilities.cast(sk); }
          if (k === 'blast') { P.vel.set(dx * 26, 11, dz * 26); P.grounded = false; }
          clearInterval(window._voI); window._voI = setInterval(() => { const o = window._vo; o.t++;
            if (o.kind === 'sprint' || o.kind === 'fall') { P.vel.x = o.dx * (o.kind === 'fall' ? 12 : 9.5); P.vel.z = o.dz * (o.kind === 'fall' ? 12 : 9.5); }
            if (o.kind === 'blast' && o.t < 20) { P.vel.x = o.dx * 26; P.vel.z = o.dz * 26; }
            o.max = Math.max(o.max, Math.max(Math.abs(P.pos.x - C.x), Math.abs(P.pos.z - C.z))); }, 8);
          return 1;`);
        await waitT(1.4);
        const r = await J(p, `clearInterval(window._voI); const st = G.Shrine.st, P = G.player, { C, FH } = st.spot, o = window._vo; P.vel.set(0, 0, 0); P.sliding = false;
          return { max: +o.max.toFixed(2), inMe: !!st.inMe, inside: G.Shrine._inSq(st, P.pos.x, P.pos.z, 0), FH };`);
        done.push(`${sx},${sz} ${kind} ${r.max}`);
        if (!(r.inMe && r.inside && r.max <= r.FH + 0.05)) bad.push(`${sx},${sz} ${kind}: ${r.max} m from the middle at most, in ${r.inMe}, inside ${r.inside}`);
      }
      check(!bad.length && done.length >= 10, `from inside it does not let you out: ${done.length} tries (${KINDS.join(', ')}; at ${tries.length} sides and corners), the farthest any got ${Math.max(...done.map((d) => +d.split(' ').pop())).toFixed(2)} m from the middle (half side ${await p.eval('G.Shrine.st.spot.FH')})${bad.length ? ' — out: ' + bad.join('; ') : ''}`);
      const hook = await J(p, `const st = G.Shrine.st, w = G.world, { C, FH } = st.spot, out = [];
        for (const [sx, sz] of ${JSON.stringify(tries)}) { const n = Math.hypot(sx, sz), o = new THREE.Vector3(C.x + sx * (FH - 2), C.y + 1.6, C.z + sz * (FH - 2)), d = new THREE.Vector3(sx / n, 0.15, sz / n).normalize();
          const h = w.raycast(o, d, 40, { bars: true, filter: (c) => !c.hookThrough }); out.push(!h || (!!h.c && !!h.c.veil && h.c.noGrapple) || G.Shrine._inSq(st, h.point.x, h.point.z, 0)); } // (or it struck something inside first)
        return out;`);
      check(hook.length && hook.every(Boolean), `the grapple's hook, cast outward from inside, takes no hold past the veil (it strikes the veil, or something inside before it) (${hook.filter(Boolean).length} of ${hook.length})`);
      // and its foes never step out of it either; you, back by the stand
      const fo = await J(p, `const st = G.Shrine.st, w = G.world, { C, FH } = st.spot; let worst = 0;
        for (const [sx, sz] of ${JSON.stringify(tries)}) for (const e of st.foes) if (e.alive && !e.flyer) { const x = C.x + sx * (FH - 2), z = C.z + sz * (FH - 2), i = w.navIdx(x, z, C.y + 1.2); e.pos.set(x, w.nf[i] + 0.02, z);
          const v = new THREE.Vector3(sx * 8, 0, sz * 8); for (let k = 0; k < 60; k++) { w.moveBox(e.pos, v, 1 / 60, e.radius || 0.4, e.height || 1.6, { canStep: true, stepH: 0.5 }); G.Shrine.tick(1 / 60); } worst = Math.max(worst, Math.abs(e.pos.x - C.x), Math.abs(e.pos.z - C.z)); }
        return { worst, FH };`);
      check(fo.worst <= fo.FH, `its foes pushed outward stay inside it (${fo.worst.toFixed(2)} m from the middle, half side ${fo.FH})`);
      await p.eval(toStand); await p.eval('(() => { for (const e of G.Shrine.st.foes) if (e.alive) { e.speed = e.def.speed || 3; e.atkCd = 1; } G.Shrine.st.left = window._vleft; G.Shrine.tick(0); return 1; })()');
    }
    // (the blasts and the burning outside the veil above may have killed some of the area's own foes, then or a while later: counted from
    // here on, what the kills below add is the shrine's foes only)
    Object.assign(k0, await J(p, 'const O = G.game.objective; return { killed: O ? O.killed : 0 };'));
    // all killed, wave on wave; the last wave's elite given 火球 first and let use it (its shot loosed at you, the cast over)
    let sk = null;
    for (let i = 0; i < 40; i++) {
      if (await p.eval("G.Shrine.st.phase !== 'fight'")) break;
      if (!sk && await p.eval('G.Shrine.st.wave >= G.Shrine.st.plan.length')) {
        const e0 = p.errs.length;
        sk = await J(p, `const st = G.Shrine.st, P = G.player, w = G.world, FS = G.FoeSkill, C = st.spot.C;
          const e = st.foes.find((q) => q.alive && !q.dying && q.elite) || st.foes.find((q) => q.alive && !q.dying); if (!e) return { ok: false };
          // (across the square from you, on the line through its middle: in sight of you before the stand, 6 m and more away (a shot
          // is loosed from 4.5 m on), inside the fence)
          const dx = C.x - P.pos.x, dz = C.z - P.pos.z, d0 = Math.hypot(dx, dz) || 1, FH = st.spot.FH, k = Math.min(Math.max(6, d0), d0 + FH - 1.5);
          let x = P.pos.x + dx / d0 * k, z = P.pos.z + dz / d0 * k, i = w.navIdx(x, z);
          if (!(i >= 0 && w.nf[i] > -50 && Math.abs(w.nf[i] - C.y) < 1)) { x = C.x; z = C.z; i = w.navIdx(x, z); }
          const y = w.nf[i] > -50 ? w.nf[i] : C.y; e.pos.set(x, y + (e.flyer ? 1.4 : 0), z); e.vel.set(0, 0, 0);
          FS.arm(e, 'fireball'); e.aware = true; e.fsk.cd = 0; e.atkCd = 0.6; e.speed = 0; window._sk = e;
          return { ok: true, id: e.def.id, elite: !!e.elite, d: Math.round(Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z) * 10) / 10, shrine: !!(e.ordeal && st.foes.includes(e)) };`);
        let r = 'wait';
        if (sk.ok) for (let k = 0; k < 160 && r === 'wait'; k++) {
          r = await p.eval(`(() => { const e = window._sk; if (!e.alive) return 'fell'; const A = e.attackState;
            if (A && A.kind === 'fsk') { window._skShot = window._skShot || !!A.shot; return 'wait'; }
            if (e.fsk.cast >= 1) return window._skShot ? 'shot' : 'ended unshot'; e.fsk.cd = 0; e.atkCd = 0.6; return 'wait'; })()`);
          if (r === 'wait') await sleep(60);
        }
        sk.r = r; sk.errs = p.errs.slice(e0);
      }
      await p.eval(killAll); await waitT(0.4);
    }
    check(!!sk && sk.ok && sk.shrine && sk.r === 'shot' && !sk.errs.length, `the last wave's elite given 火球 (${sk && sk.id}, ${sk && sk.d} m off): it cast at you and loosed its shot (${sk && sk.r}), no page error from it${sk && sk.errs && sk.errs.length ? ' — ' + sk.errs[0].slice(0, 300) : ''}`);
    await waitT(0.8);
    const c = await J(p, `const st = G.Shrine.st, t = G.SkillStone.list.find((q) => q.shrine && !q.gone), O = G.game.objective;
      return { phase: st.phase, stone: t ? t.id : null, want: st.offers[1], walls: st.fence.cols.some((c) => c.alive), rec: G.game.run.ordeal && G.game.run.ordeal.s, killed: O ? O.killed : 0, left: G.enemies.list.filter((e) => e.alive && e.ordeal).length,
        lo: G.enemies.list.filter((e) => e.alive && e.ordeal).map((e) => [e.def.id, e.state, Math.round(e.hp), !!e.dying, st.foes.includes(e), !!e.revived, !!e.mutRevived, e.waveNo || 0].join(':')) };`);
    check(c.phase === 'won' && c.stone === c.want && !c.walls && c.rec === 'won', `all killed in time: won, the chosen stone (${c.stone}) on the stand, the fence down, the run's record kept (${c.rec})`);
    check(c.killed === k0.killed && c.left === 0, `the shrine's foes did not count toward the area's own (${k0.killed} -> ${c.killed})${c.left ? `, ${c.left} of them left after it was won: ${c.lo.join(' ')}` : ''}`);
    // taken
    await p.eval("(() => { const P = G.player; P.skills[2] = null; P.skills[3] = null; return 1; })()");
    await waitT(1.2);
    // (the blasts outside the veil above may have killed the area's own foes and cleared it: its boon screen comes up a moment later,
    // over the won trial. The stone waits on the stand through it - taken once the boon is chosen)
    await waitT(2.2);
    let boon = 0;
    for (let k = 0; k < 30; k++) {
      const s = await p.eval("(() => { const GM = G.game; if (GM.state === 'buff') { const c = document.querySelector('#screens :is(.card, .nu-card)'); if (c) { c.click(); c.click(); }; return 'buff'; } return GM.state === 'playing' && GM.rewardPending ? 'pending' : GM.state; })()");
      if (s === 'buff') { boon++; await sleep(400); continue; }
      if (s === 'playing') break;
      // (chosen, the game waits for the pointer to be locked again, which a page driven like this one never gets: as tests/bot.js does)
      if (boon && (s === 'resuming' || s === 'paused')) await p.eval("(() => { G.ui.clearScreen(); G.game.state = 'playing'; return 1; })()");
      await sleep(300);
    }
    const stay = await J(p, "const t = G.SkillStone.list.find((q) => q.shrine && !q.gone); return { state: G.game.state, stone: t ? t.id : null };");
    check(stay.state === 'playing' && !!stay.stone, `the stone waits on the stand${boon ? ' through the boon screen of the area clear (it came up over the won trial)' : ''} (${stay.stone}, ${stay.state})`);
    const took = await p.eval('G.SkillStone.take(G.SkillStone.list.find((q) => q.shrine && !q.gone))');
    await waitT(1.4);
    const d = await J(p, `const st = G.Shrine.st, P = G.player; return { sk: P.skills.map((q) => q && q.id).join(','), gs: G.game.state, rd: !!G.SkillStone.reading, took: ${took}, has: P.skills.some((s, i) => i > 0 && s && s.id === st.offers[1]), phase: st.phase, rec: G.game.run.ordeal && G.game.run.ordeal.s, bell: G.Shrine.compass().some((c) => c[2] === '🔔') };`);
    check(d.took && d.has && d.phase === 'done' && d.rec === 'taken' && !d.bell, `taken: the skill is yours (${d.has}), the shrine done, its bell off the compass (took ${d.took}, skills ${d.sk}, state ${d.gs}, reading ${d.rd})`);

    // out of time
    await enter('battlefield', 10, 'combat');
    const e0 = await p.eval('!!G.Shrine.st');
    check(e0, 'a shrine in the next area too (the test asks for one)');
    if (e0) {
      await p.eval(toStand);
      // (its first wave all of a foe that comes in packs (人喰いの村人, fieldfoes.js), each bringing its second along: those are the shrine's too)
      await p.eval(`(() => { const GM = G.game, sp0 = GM.spawnEnemy, pk = (window._shPack = { calls: 0, sp0 });
        GM.spawnEnemy = function (o) {
          const st = G.Shrine.st;
          if (!(o && o.at && st && st.phase === 'fight' && st.wave === 1)) return sp0.apply(this, arguments);
          pk.calls++; const R = Math.random; Math.random = () => 0.2;
          try { return sp0.call(this, Object.assign({}, o, { def: G.ENEMY_BY_ID.ff_ghoul })); } finally { Math.random = R; }
        }; return 1; })()`);
      await p.eval('G.Shrine.begin(0, G.Shrine.me()); 1');
      await waitT(await p.eval('G.Shrine.CALL') + 1.5);
      const pk = await J(p, `const st = G.Shrine.st, g = G.enemies.list.filter((e) => e.alive && e.def.id === 'ff_ghoul'); G.game.spawnEnemy = window._shPack.sp0;
        return { calls: window._shPack.calls, n: g.length, theirs: g.filter((e) => e.ordeal && e.ignoreCount && st.foes.includes(e)).length };`);
      check(pk.calls > 0 && pk.n > pk.calls && pk.theirs === pk.n, `a wave of foes in packs: ${pk.calls} called up, ${pk.n} came (their seconds with them), ${pk.theirs} of them the shrine's`);
      await p.eval('G.Shrine.st.left = 0.05; 1');
      await waitT(1.0);
      const e1 = await J(p, `const st = G.Shrine.st; return { phase: st.phase, foes: G.enemies.list.filter((e) => e.alive && e.ordeal).length, pack: G.enemies.list.filter((e) => e.alive && e.def.id === 'ff_ghoul').length, stone: G.SkillStone.list.some((q) => q.shrine && !q.gone), walls: st.fence.cols.some((c) => c.alive), rec: G.game.run.ordeal && G.game.run.ordeal.s, dark: !!st.dark, bell: G.Shrine.compass().some((c) => c[2] === '🔔') };`);
      check(e1.phase === 'lost' && e1.foes === 0 && e1.pack === 0 && !e1.stone && !e1.walls && e1.rec === 'lost' && e1.dark && !e1.bell, `out of time: lost, its foes gone (${e1.foes}, of the packs ${e1.pack}), no stone, the fence down, dark, off the compass`);
      const again = await J(p, 'const st = G.Shrine.st; G.Shrine.begin(1, G.Shrine.me()); return st.phase;');
      check(again === 'lost', 'and it cannot be tried again');
    }

    // a run resumed with the trial won and its stone not taken
    await enter('battlefield', 11, 'combat');
    const f0 = await J(p, 'const st = G.Shrine.st; return st ? st.offers : null;');
    if (f0) {
      await p.eval(`G.game.run.ordeal = { a: G.game.area, s: 'won', k: '${f0[2]}', o: ${JSON.stringify(f0)} }; 1`);
      await waitT(1.0);
      const g = await J(p, `const st = G.Shrine.st, t = G.SkillStone.list.find((q) => q.shrine && !q.gone); return { phase: st.phase, stone: t ? t.id : null };`);
      check(g.phase === 'won' && g.stone === f0[2], `resumed with it won and the stone not taken: the stone (${g.stone}) on the stand again`);
    } else check(false, 'a shrine in the area for the resume');

    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nSHRINE TEST FAILED (${fails.length})` : '\nSHRINE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
