'use strict';
// The last foe of an area falls: for a moment the world all but stops, the sight swells out from where it fell and swings back, everything
// is heard as from under a hood; then the lot comes back. Looks, sound and time only: nothing of the clear, its pay or its rewards.
//  LB.fell(e)      a foe has died (enemies.js die): where, for LB.clear
//  LB.clear(o)     the area is cleared (game.js clearArea): was it by a foe's fall just now? If so it plays, and its length in ms before
//                  the words of the clear come up is given back; else 0
//  LB.watch()      each frame (game.js update): the guardians, who go on dying some seconds before the area counts as cleared - it plays
//                  with the blow itself, once the last of them is down
//  LB.timeK()      the world's pace (game.js update, as duel.js's). Playing with others it stays 1 (hooks.slow: js/coop): sight and sound only
//  LB.view(cam)    for post.js: where on the screen, how long since, or null
// All of it runs on the wall clock: the frames of the clear are heavy, and a menu opened in the middle of it leaves nothing standing.
(function () {
  const G = window.G, LB = (G.LastBlow = { hooks: { slow: true, at: null }, n: 0 }); // (at: held at this moment of it, for pictures)
  // how long it is, when the pace begins to come back and in how long, when the words come (ms). Two seconds of it where the world's pace is
  // yours; where it is not (hooks.slow) the sight and the sound are over sooner, nothing stands still under them
  const LONG = { dur: 2.4, hold: 1.6, back: 0.55, words: 1800 }, SHORT = { dur: 1.25, hold: 0.42, back: 0.5, words: 640 };
  const sm = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
  let F = LONG, t0 = -1e9, spot = null, last = null, seen = new WeakSet();
  const sec = () => performance.now() / 1000;
  LB.on = () => !(G.save && G.save.data && G.save.data.settings.lastBlow === false);
  LB.t = () => { if (LB.hooks.at != null) return LB.hooks.at; const t = sec() - t0; return t >= 0 && t < F.dur ? t : -1; };
  LB.timeK = () => {
    if (!LB.hooks.slow) return 1;
    const t = LB.t();
    // (it all but stops, then creeps on, so that the fall itself is seen, and comes back)
    if (t < 0) return 1;
    if (t < 0.05) return 1 - 0.86 * sm(t / 0.05);
    const k = 0.14 + 0.12 * Math.min(1, (t - 0.05) / (F.hold - 0.05));
    return t < F.hold ? k : k + (1 - k) * sm((t - F.hold) / F.back);
  };
  const mid = (e) => (e.centerPos ? e.centerPos() : e.pos.clone().setY(e.pos.y + 1.5));
  LB.fell = (e) => { last = { t: sec(), at: mid(e), w: G.world }; };
  // the sight's swing (post.js) is 1.25 s of its own: its first blow as fast as ever, the rest drawn out over what is left of this
  const HIT = 0.3, swing = (t) => (t < HIT ? t : HIT + ((t - HIT) * (SHORT.dur - HIT)) / (F.dur - HIT));
  const when = (s) => (s < HIT ? s : HIT + ((s - HIT) * (F.dur - HIT)) / (SHORT.dur - HIT)) / F.dur; // (a moment of the swing, as a part of the whole)
  function play(at) {
    if (!LB.on() || (LB.hooks.at == null && LB.t() >= 0)) return false;
    F = LB.hooks.slow ? LONG : SHORT; t0 = sec(); spot = at; LB.n++;
    G.sfx.lastBlow(F === LONG);
    // (no last pass over the picture on the plainest settings: the picture itself, drawn a little larger and back)
    if (!(G.Post && G.Post.active)) {
      const c = G.renderer && G.renderer.domElement;
      if (c && c.animate) c.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.09)', offset: when(0.175) }, { transform: 'scale(1.015)', offset: when(0.525) }, { transform: 'scale(1.04)', offset: when(0.825) }, { transform: 'scale(1)' }], { duration: F.dur * 1000, easing: 'ease-in-out' });
    }
    return true;
  }
  LB.clear = (o) => {
    const l = last, k = G.game.objective && G.game.objective.kind; last = null;
    // (an area held to the end of its time, or its rite, is not cleared by the foe that happened to fall then)
    if (!l || l.w !== G.world || sec() - l.t > 0.6 || !o || o.boss || o.noPay || k === 'survive' || k === 'ritual') return 0;
    return play(l.at) ? F.words : 0;
  };
  LB.watch = () => {
    const BS = G.bosses, L = BS && (BS.list && BS.list.length ? BS.list : BS.active ? [BS.active] : null);
    if (!L) return;
    let fresh = null, up = false;
    for (const b of L) { if (!b) continue; if (!b.dead) { if (!b._gone) up = true; } else if (!seen.has(b)) { seen.add(b); fresh = b; } }
    if (!fresh || !fresh.pos) return;
    if (G.game.stage === 'boss') { if (!up) play(mid(fresh)); } else LB.fell(fresh);
  };
  const v = { x: 0.5, y: 0.5, t: 0 };
  LB.view = (cam) => {
    const t = LB.t(); if (t < 0 || !spot || !cam) return null;
    const p = LB._p || (LB._p = new THREE.Vector3()); p.copy(spot).project(cam);
    // (behind you or off the screen: from the middle)
    const ok = p.z < 1 && Math.abs(p.x) < 0.9 && Math.abs(p.y) < 0.9;
    v.x = ok ? p.x * 0.5 + 0.5 : 0.5; v.y = ok ? p.y * 0.5 + 0.5 : 0.5; v.t = swing(t); return v;
  };
})();
