'use strict';
// How high the guardians' blows go: twelve guardians, solo, the game stepped by hand, silent. Each move of each of them against one who
// stands on the hall's floor, on a piece of cover about a metre high, and on the highest ledge of the hall; standing still, and - a move one
// is told to jump - with a plain jump no sooner than 0.3 s after its warning, and with the low jump of the heavy one (0.86 m at its top).
// Asked: standing it lands, jumped it does not, by either, the same from the cover as from the floor; what lands up there has its warning
// up there too; and from the highest ledge something still reaches you.
//   node tests/boss_height_test.js [guardian ...]     (mine gate ...; all twelve: some 35 minutes, one: two to four)
const path = require('path');
const ALL = ['backroom', 'battlefield', 'castle', 'catacombs', 'dusk', 'foundry', 'frozen', 'gate', 'grave', 'hamlet', 'library', 'mine', 'plant', 'shaft', 'fightpit', 'station', 'jukai', 'mall', 'glitch', 'twister', 'neon', 'highrise', 'snowpeak', 'shroom'];

// in the page. step(dt, you, vy): one step of the game, you held there; rest(): a breath for the page between two moves
async function probe(G, step, field, rest) {
  // the moves to jump; ring: only what runs out from where it lands (it lands on you, and is left by walking: here it comes down 6 m short)
  const JUMP = { backroom: ['swipe', 'slam', 'wires', 'lurk'], battlefield: ['sweep'], castle: ['sweep'], catacombs: ['lash'], dusk: ['drop'], foundry: ['swipe', 'wave'], frozen: ['sweep', 'pulse'], gate: ['sweep'], grave: ['slam', 'whirl'], hamlet: ['furrow'], library: ['swipe', 'slam'], mine: ['burrow', 'dive'], plant: ['swipe', 'hook', 'stomp', 'overload'], shaft: ['rings'], fightpit: ['sweep', 'slam', 'spin'], station: ['swipe', 'wire', 'drop', 'cross'], jukai: ['sweep', 'stomp'], mall: ['swipe', 'slam', 'leap'], glitch: ['swipe', 'slam', 'all'], twister: ['swipe', 'slam', 'rings', 'house'], neon: ['swipe', 'slam'], highrise: ['drop', 'stamp', 'beam'], snowpeak: ['rake', 'slam', 'wave'], shroom: ['swipe', 'slam'] }[field];
  const RING = { backroom: ['lurk'], dusk: ['drop'], plant: ['hook'], mine: ['burrow', 'dive'], fightpit: ['slam'], jukai: ['stomp'], station: ['drop'], mall: ['leap'], twister: ['house'], highrise: ['drop'], snowpeak: ['slam'] }[field] || [], FAR = ['slam', 'furrow', 'wave', 'rings', 'overload', 'pulse'];
  // what hurts by what it leaves or calls up, or not at all: not counted as a blow here
  const SOFT = ['horn', 'summon', 'eggs', 'dispatch', 'pits', 'river', 'cable', 'drones', 'hush'];
  // a foundry's heap keeps its list by itself: from which stage each of its moves comes
  const HEAP = { slam: 1, swipe: 1, spit: 1, river: 1, wave: 1, throw: 2, sink: 2, geyser: 3 };
  const BS = G.bosses, P = G.player, w = G.world, FX = G.fx, b = BS.active, AD = w.arenaD || w.D, DT = 1 / 60, V0 = 7.676, GR = 22, VH = Math.sqrt(2 * GR * 0.86);
  if (!b) return { err: 'nobody here' }; if (b.def.id !== 'fb_' + field) return { err: 'here stands ' + b.def.id };
  // its blows (a pool's bite is not one, nor what the hall itself burns you with), its shocks; shot: struck by a stone or a bolt itself on its way, which is seen coming, mark or no mark
  let hits = 0, shot = false, by = ''; const novas = [], C = G.combat, dp = C.damagePlayer, nv = G.vfx.nova;
  C.damagePlayer = function (n, o) { const st = new Error().stack; if (n > 0 && !/updateZones/.test(st) && !/\/(player|game|gimmick\w*|field\w*)\.js/.test(st.split('\n')[2] || '')) { hits++; by = st.split('\n').slice(2, 5).map((l) => (/(\w+\.js)[^:]*:(\d+)/.exec(l) || [0, '?', '?']).slice(1).join(':')).join('<'); shot = !!o && o.src === 'ranged' && /updateProjectiles/.test(st); } return dp.apply(this, arguments); };
  let now = 0; G.vfx.nova = function (c, r, d) { novas.push({ y: c.y, x: c.x, z: c.z, r, t: now, d: d || 1 }); return nv.apply(this, arguments); };
  const drop = () => { if (b.act) { if (b.end) b.end(1e9); else if (b.endAct) b.endAct(b.act); else b.act = null; } b.act = null; b.cd = 1e9; if (C.purgeHostile) C.purgeHostile(); C.muteHostileUntil = 0; FX.clearTelegraphs(); if (b.minions) for (const e of b.minions) e.alive = false; };
  // (the same dice for a move stood through and for the same one jumped)
  if (field === 'fightpit') b.fallWho = 1; // (of the two, which one falls: the test wants the same every time)
  const dice = Math.random; let sd = 1; const roll = () => { sd = sd + 0x6D2B79F5 | 0; let q = Math.imul(sd ^ sd >>> 15, 1 | sd); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; };
  // to a later stage as it goes there itself
  const stage = (p, you) => { for (let n = 0; n < 60 * 40 && (b.phase < p || b.state !== 'fight'); n++) { if (b.phase < p && b.state === 'fight') { b.hp = Math.min(b.hp, b.maxHp * (p === 2 ? (n < 600 ? 0.55 : 0.4) : 0.2)); drop(); } step(DT, you); } b.hp = b.maxHp * [1, 1, 0.5, 0.2][p]; return b.phase >= p; };
  // where to stand
  const open = (x, z, r) => x > 5 && z > 5 && x < w.W - 5 && z < AD - 5 && w.floorBelow(x, 0.3, z) < 0.05 && w.floorBelow(x, 0.3, z) > -1 && w.boxFree(x - r, 0.35, z - r, x + r, 3.5, z + r);
  const from = (t, D, i0 = 0) => { const r = []; for (const d of D || [3, 4.5, 6, 8, 10, 13]) for (let i = 0; i < 16; i++) { const an = (i + i0) * Math.PI / 8 + 0.1, x = t.x + Math.sin(an) * d, z = t.z + Math.cos(an) * d; if (open(x, z, 2.4)) { r.push({ d, x, z, yaw: Math.atan2(t.x - x, t.z - z) }); break; } } return r; };
  // (a brazier's basket is no cover, and its fire no blow of the guardian's)
  const fires = w.fireSpots || [], hot = (x, z) => fires.some((q) => Math.hypot(q.x - x, q.z - z) < 1.2); w.fireSpots = [];
  // (nor is a height the hall keeps on fire a place to stand: game.js updateHighFire)
  const burns = (x, y, z) => (w.fireY && y >= w.fireY && z < w.fireZ) || (w.fireRects || []).some((r) => x > r.x0 - 0.3 && x < r.x1 + 0.3 && z > r.z0 - 0.3 && z < r.z1 + 0.3 && Math.abs(y - r.y) < 0.6);
  const tops = [], seen = new Set();
  for (let z = 3; z < AD - 3; z += 0.5) for (let x = 3; x < w.W - 3; x += 0.5) for (const c of w.query(x - 0.05, 0.3, z - 0.05, x + 0.05, 9, z + 0.05)) {
    if (seen.has(c) || c.enemyOnly || c.ghost || c.alive === false) continue; seen.add(c); const y = c.y1; if (y < 0.8 || y > 8 || c.x1 - c.x0 < 0.9 || c.z1 - c.z0 < 0.9) continue;
    const cx = Math.max(3, Math.min(w.W - 3, (c.x0 + c.x1) / 2)), cz = Math.max(3, Math.min(AD - 3, (c.z0 + c.z1) / 2));
    if (!hot(cx, cz) && !burns(cx, y, cz) && Math.abs(w.floorBelow(cx, y + 0.1, cz) - y) < 0.02 && w.boxFree(cx - 0.3, y + 0.05, cz - 0.3, cx + 0.3, y + 2.2, cz + 0.3)) tops.push({ y, x: cx, z: cz });
  }
  const pick = (lo, hi, k) => { let best = null; for (const t of tops) if (t.y >= lo && t.y <= hi) { const n = from(t).length; if (n >= 4 && (!best || n + t.y * k > best.n)) best = Object.assign({ n: n + t.y * k }, t); } return best; };
  let ground = null; for (let i = 0; i < 400 && !ground; i++) { const t = { x: 12 + (i * 7.3) % (w.W - 24), z: 12 + (i * 3.1) % (AD - 24), y: 0 }; if (open(t.x, t.z, 3) && from(t).length >= 5) ground = t; }
  if (field === 'fightpit') ground = { x: w.arenaCenter.x, z: w.arenaCenter.z, y: 0 }; // (away from its pillars: a chain is caught on them)
  const floors = [['floor', ground], ['cover', pick(0.95, 1.35, 0)], ['ledge', pick(1.6, 8, 100)]].filter((f) => f[1]);
  // one move, from s against one at t; jump: when they do (seconds from its start), v0: how fast off the floor
  const run = (id, t, s, ring, jump, upto, v0 = V0) => {
    drop(); for (let i = 0; i < 24 || (i < 240 && (b._ringL || []).some((q) => q.r > 0)); i++) { b.pos.x = s.x; b.pos.z = s.z; b.yaw = s.yaw + (id === 'kick' ? Math.PI : 0); b.cd = 1e9; b.act = null; step(DT, [t.x, t.y, t.z]); } hits = 0; novas.length = 0; now = 0; b._low = null; sd = 1; Math.random = roll;
    if (field === 'fightpit' && !b.solo) b.W.forEach((q, i) => { q.pos.set(s.x + (i ? 2.8 : 0), 0, s.z); q.lx = q.pos.x; q.lz = q.pos.z; q.open = q.stun = 0; }); // (the second of them from the same place every time)
    if (field === 'foundry') b.forceAttack(b.attackList().indexOf(id)); else { const q = b.S.attacks.find((a) => (a.id || a.k) === id); if (b.startAct) b.startAct(field === 'fightpit' ? Object.assign({ hi: false }, q) : q); else { const a = Object.assign({ t: 0, step: 0 }, q); if (q.winds) a.wind = q.winds[Math.min(b.phase, q.winds.length) - 1]; b.act = BS.fair(a, b); if (b.last !== undefined && !Array.isArray(b.last)) b.last = id; } }
    const top = t.y > 0.2 ? BS.topBox(t.x, t.y, t.z) : null, a = b.act, out = { hit: null, warn: null, mark: false }; let end = null, moved = !ring, on = -9;
    for (; now < (upto || 9); now += DT) {
      if (!moved) { const c = field === 'mine' ? a.mark : a.c; if (c) { moved = true; c.x -= Math.sin(s.yaw) * 6; c.z -= Math.cos(s.yaw) * 6; if (field === 'mine') { b.pos.x = c.x; b.pos.z = c.z; } } }
      const j = jump === undefined ? -1 : now - jump, h = j > 0 ? Math.max(0, v0 * j - GR / 2 * j * j) : 0; b.cd = 1e9; const n0 = hits; step(DT, [t.x, t.y + h, t.z], h > 0 ? v0 - GR * j : 0);
      const L = FX.teleAll().filter((o) => o.active); if (out.warn === null && L.length) out.warn = now;
      if (L.some((o) => { const m = o.m, u = m.material.uniforms, dx = t.x - m.position.x, dz = t.z - m.position.z, sy = Math.sin(m.rotation.y), cy = Math.cos(m.rotation.y); return Math.abs(m.position.y - 0.065 - t.y) < 0.12 && (u.uLane.value > 0.5 ? Math.abs(dx * cy - dz * sy) < u.uHW.value + 0.6 && Math.abs(dx * sy + dz * cy) < u.uHL.value + 0.6 : Math.hypot(dx, dz) < o.r + 0.6); })) on = now;
      // (a round on the hall's floor that ends right at the foot of what they stand on, none of it over its top: there is nothing to draw up there)
      if (top && L.some((o) => { const m = o.m, u = m.material.uniforms; return u.uLane.value < 0.5 && m.position.y < 0.2 && Math.hypot(t.x - m.position.x, t.z - m.position.z) < o.r + 0.6 && Math.hypot(Math.max(0, Math.abs(top[0] - m.position.x) - top[2]), Math.max(0, Math.abs(top[1] - m.position.z) - top[3])) > o.r - 0.05; })) on = now;
      if (hits > n0 && out.hit === null) { out.hit = now; out.by = by; out.mark = shot || (field === 'twister' && id === 'scatter' && t.y < 0.3) || now - on < 1.4 || FX.shocks.some((q) => !q.dead && Math.abs(q.m.position.y - t.y) < 0.2 && Math.hypot(q.m.position.x - t.x, q.m.position.z - t.z) > q.m.material.uniforms.uR.value - 1.5) || novas.some((q) => Math.abs(q.y - t.y) < 0.12 && now - q.t < q.d + 0.1 && Math.hypot(q.x - t.x, q.z - t.z) < q.r + 1); if (!out.mark) out.why = 'marks ' + L.map((o) => (o.m.material.uniforms.uLane.value > 0.5 ? 'line' : 'round') + ' y' + (o.m.position.y - 0.065).toFixed(2) + ' ' + Math.hypot(t.x - o.m.position.x, t.z - o.m.position.z).toFixed(1) + '/' + (o.r || 0).toFixed(1)).join(',') + '; kept ' + (b._low || []).map((n) => [n.y.toFixed(2), n.hi.toFixed(2), n.tops.length].join('/')).join(',') + '; top ' + JSON.stringify((BS.topBox(t.x, t.y, t.z) || []).map((v) => +v.toFixed(2))) + ' stood on ' + b.floorOf().toFixed(2) + ' of ' + t.y.toFixed(3) + ', swing over ' + (a.fy === undefined ? '-' : a.fy.toFixed(2)); if (jump !== undefined) break; }
      if (b.act !== a && end === null) end = now; if (end !== null && now > end + 0.6) break;
    }
    Math.random = dice; return out;
  };
  // the same one jumped `lead` s before it lands (as measured standing: a move that went another way round this time is measured again)
  const leap = (id, t, s, ring, hit, first, lead, after, v0) => { for (let n = 0; n < 6; n++) { const at = Math.max(first, hit - lead), k = run(id, t, s, ring, at, hit + after, v0).hit; if (k === null || k > at) return k === null ? null : k - hit; hit = run(id, t, s, ring).hit ?? hit; } return 0; };
  // (the backroom's comes down no farther than 6.6 m off and is 3.3 m round: from 10 m one stood right on its edge, and was struck by the
  // hands themselves in one of two goes; the mall's board comes down 9 m off at the most, and is 2.5 m round; the shroom's cap 6.1 m off, and is 3.2 m
  // round: its shock is what is jumped. Its net is no move to jump: the roots stand up to twice as high as a jump, the dark ground between is the way;
  // the broken world's fist 7.6 m off and 3.2 m round, its last lumps 10.2 m off: farther than that only the shock comes; the twister's car 9 m off, 3.4 m round)
  const list = field === 'foundry' ? Object.keys(HEAP).map((id) => [id, HEAP[id]]) : b.S.attacks.map((a) => [a.id || a.k, a.phase || (a.m === 2 ? 2 : 1), a.m === 1 || a.p1 || (field === 'fightpit' && a.who === 1)]);
  const rows = []; let late = null;
  for (const p of [1, 2, 3]) {
    const L = list.filter((q) => q[1] === p && !(q[2] && p > 1)); if (!L.length) continue; if (p > 1 && !stage(p, [ground.x, 0, ground.z])) { late = p; break; }
    for (const [id] of L) for (const [name, t] of floors) {
      if (rest) await rest();
      const jumps = JUMP.includes(id), ring = RING.includes(id), S = ((field === 'backroom' || field === 'library' || field === 'shroom') && id === 'slam' ? from(t, [10.8, 11.6, 12.4]) : (field === 'mall' || field === 'glitch') && id === 'slam' ? from(t, [12.2, 13, 14]) : field === 'glitch' && id === 'all' ? from(t, [13.6, 14.6, 15.6]) : field === 'twister' && id === 'slam' ? from(t, [13, 13.6, 14.2]) : field === 'neon' && id === 'slam' ? from(t, [11, 12, 13.5]) : field === 'highrise' && id === 'stamp' ? from(t, [6, 8, 10, 13]) : field === 'highrise' && id === 'charge' ? from(t, [8.5, 10, 13], 4) : from(t)).filter((s) => (ring || (jumps && FAR.includes(id)) ? s.d >= (id === 'slam' ? 8 : 6) : true)), r = { id, p, name, y: t.y, n: 0, hit: 0, marked: 0, jumps, over: 0, heavy: 0, tried: 0, lead: null, bad: [] };
      for (const s of S) { const q = run(id, t, s, ring); r.n++; if (q.hit === null) continue; r.hit++; if (q.mark) r.marked++; const w0 = q.warn ?? 0; r.lead = Math.min(r.lead ?? 99, q.hit - w0); if (jumps) { r.tried++; const g = leap(id, t, s, ring, q.hit, w0 + 0.3, 0.35, 0.1), h = leap(id, t, s, ring, q.hit, 0, 0.24, 0.16, VH); if (g === null) r.over++; else r.bad.push('jump ' + s.d + ' m, ' + g.toFixed(2)); if (h === null) r.heavy++; else r.bad.push('low jump ' + s.d + ' m, ' + h.toFixed(2)); } if (!q.mark) r.bad.push('no mark ' + s.d + ' m by ' + q.by + ' {' + q.why + '}'); }
      rows.push(r);
    }
  }
  drop(); C.damagePlayer = dp; G.vfx.nova = nv;
  return { id: b.def.id, floors: floors.map((f) => [f[0], f[1].y]), rows, late, soft: SOFT, apex: V0 * V0 / 2 / GR };
}
// what one guardian's rows must say
function judge(f, R, check) {
  if (R.err || !R.rows) { check(false, `${f}: ${R.err || 'nothing measured'}`); return; }
  console.log(`      ${f}: ` + R.floors.map(([n, y]) => `${n} ${y.toFixed(2)} m`).join(', ')); check(!R.late, `${f}: goes on to stage ${R.late || 'the last'}`);
  const of = (id, n) => R.rows.find((r) => r.id === id && r.name === n);
  for (const id of new Set(R.rows.map((r) => r.id))) {
    const F = of(id, 'floor'), K = of(id, 'cover'), T = of(id, 'ledge'), soft = R.soft.includes(id); if (!F) continue;
    console.log(`      ${f} ${id}${F.jumps ? ' (jump)' : ''}: ` + [F, K, T].filter(Boolean).map((r) => `${r.name} ${r.hit}/${r.n}${r.hit ? ` marked or seen ${r.marked}` : ''}${r.tried ? ` jumped ${r.over}/${r.tried}, by the heavy one ${r.heavy}/${r.tried}` : ''}${r.hit && r.bad.length ? ` (${r.bad.join('; ')})` : ''}`).join(' | ') + (F.lead !== null ? ` | ${F.lead.toFixed(2)} s from its warning` : ''));
    if (soft) continue; check(F.hit > 0, `${f} ${id}: lands on one who stands on the floor`); if (K) check(K.hit > 0, `${f} ${id}: and on one who stands on the cover`);
    for (const r of [F, K, T]) if (r && r.tried) check(r.over === r.tried, `${f} ${id}: a plain jump from the ${r.name} goes over it (${r.over}/${r.tried})`), check(r.heavy === r.tried, `${f} ${id}: and the heavy one's low jump (${r.heavy}/${r.tried})`);
    for (const r of [K, T]) if (r && r.hit && F.marked >= F.hit) check(r.marked >= r.hit * 0.8, `${f} ${id}: what lands on the ${r.name} is marked there (${r.marked}/${r.hit})`);
  }
  // (the frozen one's first stage has nothing of its own that gets there: it takes its icicles from the second, js/fboss_frozen.js choose)
  if (R.floors.some((q) => q[0] === 'ledge')) check(R.rows.some((r) => r.name === 'ledge' && r.p === 1 && r.hit > 0) || f === 'frozen', `${f}: the highest ledge is not out of its reach`);
}
module.exports = { probe, judge, ALL };
if (require.main === module) (async () => {
  const { serve, launch } = require('./coop/cdp'), ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9971;
  const want = process.argv.slice(2).map((s) => s.replace(/^fb_/, '')).filter((s) => ALL.includes(s)), ids = want.length ? want : ALL;
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 120000);
    await p.booted(360000);
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000);
    await p.running(undefined, 120000);
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    await J(`
      // one step of the game, you held where you are to stand (on your feet, or in the air: vy)
      window.__step = (dt, you, vy) => { const P = G.player, GM = G.game; if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } P.pos.set(you[0], you[1], you[2]); P.vel.set(0, vy || 0, 0); P.hp = P.stats.maxHp; P.dead = false; P.st = {}; P.invulnT = 0; GM.step(dt, 1); };
      window.__probe = ${probe.toString()}; return 1;`);
    for (const [i, f] of ids.entries()) {
      await J(`const GM = G.game; G.Run.field = () => '${f}'; GM.seed = ${7300 + i}; GM.area = 4; GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; GM.enterArea(5, 'boss'); return 1;`);
      await p.until("G.world && G.game.stage === 'boss' && G.game.area === 5 && !G.game.transitioning && !G.game._warming", 120000);
      const woke = await J(`
        const w = G.world, c = w.arenaCenter; G.Duel.want = G.Duel.begin = () => {};
        for (let i = 0; i < 700 && !(G.bosses.active && G.bosses.active.state === 'fight'); i++) __step(0.05, [c.x, 0.05, c.z + 9]);
        return G.bosses.active && G.bosses.active.state === 'fight' ? 1 : 0;`);
      check(!!woke, `${f}: its guardian is awake`); if (!woke) continue;
      await J(`window.__out = null; __probe(G, __step, '${f}', () => new Promise((r) => setTimeout(r, 0))).then((r) => { window.__out = r; }, (e) => { window.__out = { err: String(e && e.stack).slice(0, 400) }; }); return 1;`);
      await p.until('!!window.__out', 900000);
      judge(f, await J('return window.__out;'), check);
    }
    check(!p.errs.length, 'no error ' + p.errs.slice(0, 2).join(' / '));
  } catch (e) { fails.push(e.message); console.log('FAIL', e.message); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `BOSS HEIGHT TEST FAILED (${fails.length})` : 'BOSS HEIGHT TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
