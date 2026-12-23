'use strict';
// The rooms of the fights between players (versus.js): the first bout is fought where the last guardian fell, each one after it in a guardian's
// room of this run the host has drawn. No guardian in it, nothing of its tricks, the way in shut; the pillars stand, and what cover.js puts there.
//
//   who      the host draws (draw) as the pause between two bouts begins, and says it in 'vsg' (vn: the guardian's area the room is of). Everyone
//            makes that room out of the run's own seed, as it was when they came through it, so it is the same one for all.
//   when     while the scores are up: made and laid out for drawing a step a frame (job), then put in the place of the one before it behind
//            them. Told to the host ('vsw'): the next bout is not begun before the two who fight have it - LATE seconds at the most.
//   late     one who comes in, or is behind, as a bout begins has it made on the spot.
// The run's own area stays what it was (GM.area: what is dealt and suffered goes by it). A room says which it is with w.venue.
(function () {
  const K = G.Coop, U = G.U, V = U.V, GM = G.game;
  const VN = (K.Venue = {});
  const LATE = 12, ON = { ready: 1, fight: 1, end: 1, rest: 1 };
  const now = () => performance.now(), host = () => K.role === 'host';
  // the area whose room this is
  const at = (VN.at = (w) => { w = w || G.world; return (w && w.venue) || GM.area; });
  // the guardians' rooms of the run, all of them come through by the time it is won
  VN.pool = () => { const R = G.Run, L = []; for (let n = 1, m = R.areas(); n <= m; n++) if (R.isBoss(n)) L.push(n); return L; };
  // the host's draw for the next bout. With three rooms or more never the same twice running
  VN.draw = (was) => { const L = VN.pool(), C = L.length >= 3 ? L.filter((n) => n !== was) : L; return C.length ? C[Math.floor(Math.random() * C.length)] : was; };

  // ================================================================ a room made again
  function gen(n) {
    const R = G.Run, seed = (GM.seed ^ U.hashStr('area' + n + 'boss')) >>> 0;
    R._blueGen = !!(R.blue && R.blue(n));
    let w; try { w = G.LevelGen.boss(n, seed, G.bosses.setFor(n)); } finally { R._blueGen = false; }
    w.venue = n; return w;
  }
  // what belongs to its guardian and its fight: gone; the way in: shut
  VN.shut = function (w) {
    const g = w.bossGate;
    for (const k in w) if (/^fb[A-Z]\w*Props$/.test(k) && Array.isArray(w[k])) for (const m of w[k]) if (m && m.isObject3D) m.visible = false;
    if (w.ledgeZ) G.bosses.terrain.seal(w);
    if (g && !g.shut) { g.shut = true; w.addCollider(g.x - g.w / 2, 0, g.z0, g.x + g.w / 2, 7, g.z1 + 0.2, { surf: 'metal' }); if (g.pc) g.pc.position.y = 0; }
  };
  // in the place of the one that is there. The bag may be open meanwhile, and stays so
  function enter(w) {
    const IU = G.InvUI, cl = IU && IU.close;
    w.finalize = (sc) => sc.add(w.group);
    if (IU) IU.close = () => {};
    try { GM.setWorld(w); } finally { if (IU) IU.close = cl; delete w.finalize; }
    GM.applyMood('boss'); VN.shut(w);
    GM.gateDrop = 0; GM.objective = null; if (GM.clearMarkers) GM.clearMarkers();
    const P = G.player, c = w.arenaCenter || V(w.W / 2, 0, w.D / 2), y = w.floorBelow(c.x, c.y + 3, c.z);
    P.pos.set(c.x, (y > -50 ? y : 0) + 0.02, c.z); P.vel.set(0, 0, 0); w.depenetrate(P.pos, P.hw, 1.8);
  }
  // the steps to room n, one a frame: made; laid out for drawing; its pictures sent up a few at a time; gone into; its shaders made
  // (they are there already where the run came through it) and drawn once, unseen
  function start(n) {
    const j = { n, w: null, t: now(), L: [], ms: [] }, Q = G.save.data.settings.quality;
    j.L.push(() => { j.w = gen(n); }, () => { const it = j.w.finalizing(Q), on = () => { const t0 = now(); let r = it.next(); while (!r.done && now() - t0 < 4) r = it.next(); if (!r.done) j.L.unshift(on); }; j.L.unshift(on); });
    j.L.push(() => {
      const seen = new Set(), T = []; j.w.group.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'aoMap', 'alphaMap']) { const t = m[k]; if (t && t.isTexture && t.image && !seen.has(t)) { seen.add(t); T.push(t); } } });
      const up = () => { const t0 = now(); while (T.length && now() - t0 < 4) { try { G.renderer.initTexture(T.pop()); } catch (e) { /* sent up as it is drawn */ } } if (T.length) j.L.unshift(up); }; j.L.unshift(up);
    });
    j.L.push(() => { enter(j.w); }, () => { if (G.Warm && G.Warm.worldAsync) { j.warm = 1; G.Warm.worldAsync(8000).then(() => { j.warm = 0; }, () => { j.warm = 0; }); } });
    return j;
  }
  let job = null, want = 0, told = '', wait = 0;
  const step = () => { const t0 = now(), f = job.L.shift(); try { f(); } catch (e) { console.error(e); } job.ms.push(Math.round(now() - t0)); };
  VN.job = () => job;
  // here(n): room n is the one there is, ready to be fought in
  const here = () => (!want || at() === want) && !job;
  VN.busy = () => !here();
  // (a bout begins: what is left of it now)
  function rush() { if (!job || job.n !== want) job = start(want); while (job.L.length > 1) step(); job = null; }

  // ================================================================ the host's word (versus.js hear), each frame (tick)
  VN.hear = function (m) {
    if (!ON[m.ph] || !(m.vn > 0)) return;
    if (m.vn !== want) { want = m.vn; if (job && job.n !== want) job = null; wait = 0.35; }
    if (m.ph !== 'rest' && at() !== want) rush();
  };
  VN.tick = function (dt) {
    if (!want || !GM.bout) return;
    if (at() !== want && !job && (wait -= dt) <= 0) job = start(want);
    else if (job) { if (job.L.length) step(); else if (!job.warm) { VN.last = job.ms; job = null; } }
    const k = K.VS.S.n + ':' + want; if (here() && told !== k) { told = k; if (!host()) K.send({ t: 'vsw', n: K.VS.S.n, v: want }); }
  };
  const have = new Map();
  K.handlers.vsw = function (m, from) { if (host()) have.set(from, m.n + ':' + m.v); };
  // (the host: have those two the room of the next bout? over: the seconds the pause has gone on past its end)
  VN.all = (ids, n, v, over) => over > LATE || (ids || []).every((id) => (id === K.id ? here() : K.cpu || have.get(id) === n + ':' + v));
  // the fights are over, or left
  VN.clear = function () { job = null; want = 0; told = ''; have.clear(); };
  // the run goes on from here (the fight against the machine, vsbot.js): its own room again
  VN.home = function () { const n = GM.area, w0 = G.world; if (!w0 || !w0.venue || w0.venue === n || GM.stage !== 'boss') return; const j = start(n); while (j.L.length > 1) { const f = j.L.shift(); try { f(); } catch (e) { console.error(e); } } G.world.venue = 0; };
})();
