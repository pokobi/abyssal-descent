'use strict';
// How the bodies of the common foes move (the plans of enemies.js), laid over what each plan's own animate does with its joints:
//   - a second way of making its blow, taken in turn with the first by chance, and more life in a walk, a flight, a wait
//   - a blow winds up and falls off again (its wind and strike used to end from one frame to the next, and the arm jumped)
//   - struck, it gives the way the blow came: over, round, and its head with it
//   - it falls the way the last blow sent it, in two to four ways to a kind
// Only what is seen: how strong a blow is, when it lands, how far it reaches, how fast a foe walks are not touched. The places to be
// hit ride on the joints, as they always have. The foes of a field (fieldfoes*.js, fieldbody_*.js) have their own movement and falls.
(function () {
  const E = G.enemies, EP = E.Enemy.prototype, U = G.U, V = U.V;
  const FM = G.FoeMotion = {};
  const PLANS = new Set(['hound', 'imp', 'skeleton', 'slime', 'bat', 'spider', 'brute', 'gargoyle', 'beetle', 'wraith', 'mushroom', 'golem', 'shaman', 'mantis', 'worm', 'mimic']);
  const mine = (e) => !!e.model && !!e.model.J && !e.model.die && !e.custom && !e.boss && !e.def.fieldFoe && PLANS.has(e.def.plan);
  const c01 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x), sm = (x) => { x = c01(x); return x * x * (3 - 2 * x); };
  const sin = Math.sin, cos = Math.cos, exp = Math.exp, abs = Math.abs;
  const big = (e) => e.radius > 0.8;

  // ---------------- what is laid over a pose, and taken back before the next ----------------
  // [the vector it was added to, its axis, how much], one after another. (Everything added goes through here: a joint its plan sets anew
  // each frame and one it never touches are then the same to us)
  let cur = null;
  const add = (o, ax, v) => { if (o && v && isFinite(v)) { o[ax] += v; cur.push(o, ax, v); } };
  const strip = (e) => { const L = e._ly; if (!L || !L.length) return; for (let i = L.length - 3; i >= 0; i -= 3) L[i][L[i + 1]] -= L[i + 2]; L.length = 0; };
  FM.strip = strip;

  // ---------------- the blow taken ----------------
  // three springs: over (x forward, z sideways) and round (y); the head has one of its own, looser
  const HW = 17, HZ = 0.5;
  const spring = (s, k, dt, w, z) => { const v = k + 'v'; s[v] += (-w * w * s[k] - 2 * z * w * s[v]) * dt; s[k] += s[v] * dt; };
  EP.struck = function (info, dealt) {
    if (!mine(this) || !this.alive || !(dealt > 0)) return;
    let dx = 0, dz = 0; const d = info && info.dir, p = info && info.pos;
    if (d) { dx = d.x; dz = d.z; } else { const f = G.player.pos; dx = this.pos.x - f.x; dz = this.pos.z - f.z; }
    const l = Math.hypot(dx, dz); if (!(l > 1e-4)) return; dx /= l; dz /= l;
    const s = this._hr || (this._hr = { x: 0, xv: 0, z: 0, zv: 0, y: 0, yv: 0, h: 0, hv: 0, j: 0, jv: 0 });
    const hd = !!(info && info.head), k = (0.3 + 0.7 * c01(dealt / (this.maxHp * 0.14))) * (big(this) ? 0.45 : 1) * (hd ? 1.15 : 1);
    const sy = sin(this.yaw), cy = cos(this.yaw), f = dx * sy + dz * cy, r = dx * cy - dz * sy; // (the way of the blow, before it / to its +x side)
    const cap = (v, m) => U.clamp(v, -m, m);
    s.xv = cap(s.xv + f * 3.1 * k, 4.2); s.zv = cap(s.zv - r * 3.1 * k, 4.2);
    if (p && this.centerRef) s.yv = cap(s.yv + ((p.z - this.centerRef.z) * dx - (p.x - this.centerRef.x) * dz) * 9 * k, 4.5);
    s.hv = cap(s.hv + (hd ? 7 : 2.4) * f * k, 9); s.jv = cap(s.jv - 7 * k, 12);
  };
  function tickHit(e, dt) {
    const s = e._hr; if (!s) return null;
    // (in steps short enough for the springs to hold at any frame rate)
    let t = Math.min(dt, 0.1); while (t > 1e-6) { const q = Math.min(t, 1 / 90); t -= q; spring(s, 'x', q, HW, HZ); spring(s, 'z', q, HW, HZ); spring(s, 'y', q, HW, HZ); spring(s, 'h', q, 21, 0.42); spring(s, 'j', q, 19, 0.2); }
    if (abs(s.x) + abs(s.z) + abs(s.y) + abs(s.h) + abs(s.j) < 1e-3 && abs(s.xv) + abs(s.zv) + abs(s.yv) + abs(s.hv) + abs(s.jv) < 0.02) { e._hr = null; return null; }
    return s;
  }

  // ---------------- each plan's own ----------------
  // q: w the wind-up 0..1, k the strike 0..1, tk the time since it began to strike, alt which of its two ways, mv, t (its own clock), wl
  // (the stride), ph (a number of its own), dt, turn (how fast it turns, rad/s, eased), vy, s (the springs, or null)
  const pulse = (t, a, b) => (t < 0 || t > b ? 0 : t < a ? sm(t / a) : 1 - sm((t - a) / (b - a)));
  const LAY = {
    // the heap leans into its creeping and shivers where it was hit. 0: it draws up tall and throws itself; 1: it flattens, then springs
    slime(e, J, q) {
      const b = J.body, j = (q.s ? q.s.j : 0) + 0.02 * sin(q.t * 3.1 + q.ph);
      let y = j * 0.5, xz = -j * 0.28;
      if (q.alt) { y += -0.4 * q.w + 0.34 * q.k; xz += 0.2 * q.w - 0.1 * q.k; } else { y += 0.12 * q.w; xz -= 0.05 * q.w; add(b.rotation, 'x', -0.16 * q.w); }
      add(b.scale, 'y', y); add(b.scale, 'x', xz); add(b.scale, 'z', xz);
      add(b.rotation, 'x', q.mv * (0.1 + 0.08 * sin(q.wl * 0.9 + 1.2)) - U.clamp(q.vy * 0.05, -0.35, 0.35) * (e.grounded ? 0 : 1));
      add(J.face.rotation, 'y', 0.3 * sin(q.t * 0.8 + q.ph));
    },
    // it banks as it turns, rests on its wings now and then, looks about. 0: wings thrown up, then folded and down; 1: it drops its nose
    // and comes in turning over once
    bat(e, J, q) {
      const b = J.body, g = q.w > 0 || q.k > 0 ? 0 : sm((sin(q.t * 0.85 + q.ph) - 0.55) / 0.25);
      add(b.rotation, 'z', U.clamp(-q.turn * 0.16, -0.65, 0.65));
      add(b.rotation, 'x', q.alt ? 0.45 * q.w : -0.5 * q.w);
      if (q.alt && q.tk >= 0 && q.tk < 0.7) add(b.rotation, 'z', Math.PI * 2 * sm(q.tk / 0.6));
      for (const w of J.wings) {
        if (g > 0) { add(w.sh.rotation, 'z', (w.s * (0.16 + 0.05 * sin(q.t * 5)) - w.sh.rotation.z) * g); add(w.tip.rotation, 'z', (w.s * 0.12 - w.tip.rotation.z) * g); }
        if (q.w > 0) add(w.sh.rotation, 'z', w.s * (q.alt ? -0.75 : 0.65) * q.w);
        if (q.k > 0) { add(w.sh.rotation, 'y', w.s * -0.7 * q.k); add(w.tip.rotation, 'y', w.s * -0.9 * q.k); }
      }
      add(J.head.rotation, 'y', 0.4 * sin(q.t * 1.7 + q.ph) * (1 - q.k)); add(J.head.rotation, 'x', -0.25 * q.k);
      for (const l of J.L || []) { add(l.hip.rotation, 'x', 0.7 - 1.7 * q.k + 0.12 * sin(q.t * 9)); add(l.kn.rotation, 'x', 0.8 - 0.6 * q.k); }
    },
    // the cap nods after the stalk. 0: it squats, swells, and pops up as the spores go; 1: it leans far back and flings them off its cap
    mushroom(e, J, q) {
      const st = J.stem, cp = J.cap;
      add(st.rotation, 'x', 0.03 * sin(q.t * 1.1 + q.ph) + 0.09 * q.mv + 0.05 * sin(q.wl) * q.mv);
      add(st.rotation, 'z', 0.025 * sin(q.t * 0.8 + q.ph));
      add(cp.rotation, 'z', -0.13 * sin(q.wl * 0.5 - 0.7) * q.mv - 0.03 * sin(q.t * 0.8 + q.ph - 0.8)); add(cp.rotation, 'x', -0.08 * sin(q.wl - 0.8) * q.mv - 0.04 * sin(q.t * 1.1 + q.ph - 0.8));
      if (q.alt) { add(st.rotation, 'x', -0.4 * q.w + 0.5 * q.k); add(cp.rotation, 'x', -0.28 * q.w + 0.42 * q.k); }
      else { add(st.position, 'y', -0.13 * q.w + 0.03 * q.k); add(cp.position, 'y', -0.07 * q.w - 0.1 * q.k); add(st.rotation, 'z', 0.04 * sin(q.t * 31) * q.w); }
      J.roots.forEach((r, i) => { const s = i === 0 || i === 3 ? 1 : -1; add(r.rotation, 'z', s * (0.5 * q.w * (q.alt ? 0.6 : 1) - 0.2 * q.k)); });
    },
    // a wave runs down it, its head sways and casts about, up as it breaks out and down as it falls back. Its bite has no wind-up. 0: a
    // straight thrust; 1: it rears and comes down
    worm(e, J, q) {
      const h = J.head, b0 = pulse(q.tk, 0.07, 0.42), up = pulse(q.tk, 0.1, 0.26), dn = pulse(q.tk - 0.14, 0.09, 0.42);
      add(h.rotation, 'y', 0.24 * sin(q.t * 1.15 + q.ph) * (1 - 0.5 * q.mv) + 0.1 * sin(q.wl * 0.8) * q.mv);
      add(h.rotation, 'z', 0.14 * sin(q.t * 0.7 + q.ph) + (q.alt ? 0 : 0.5 * b0));
      add(h.rotation, 'x', 0.1 * sin(q.t * 1.4) - U.clamp(q.vy * 0.075, -0.8, 0.75) + (q.alt ? -0.75 * up + 0.5 * dn : 0.12 * b0));
      add(h.position, 'y', 0.05 * sin(q.t * 1.4) + (q.alt ? 0.42 * up - 0.16 * dn : 0)); add(h.position, 'z', q.alt ? 0.3 * dn - 0.15 * up : 0.55 * b0);
      add(J.mouth.rotation, 'z', 0.2 * sin(q.t * 0.9) + 1.1 * b0);
      J.segs.forEach((s, i) => { const p = 0.075 * sin(q.t * 5.5 - i * 0.85) * (0.35 + 0.65 * q.mv); add(s.scale, 'x', p); add(s.scale, 'y', p); add(s.scale, 'z', -p); add(s.rotation, 'z', 0.1 * sin(q.t * 1.3 - i * 0.6)); });
    },
    // 0: it gathers and leaps stretched out, all four legs; 1: it goes low, weaving, and tears sideways
    hound(e, J, q) {
      const n = J.head.parent;
      add(n.rotation, 'y', 0.16 * sin(q.t * 0.9 + q.ph) * (1 - q.mv) * (1 - q.w));
      add(J.body.rotation, 'z', U.clamp(-q.turn * 0.06, -0.22, 0.22));
      if (q.alt) { add(n.rotation, 'x', 0.35 * q.w - 0.15 * q.k); add(J.body.rotation, 'z', 0.07 * sin(q.t * 17) * q.w - 0.22 * q.k); add(J.head.rotation, 'z', 0.75 * q.k); add(n.rotation, 'y', 0.35 * q.k); }
      else { add(n.rotation, 'x', -0.3 * q.w + 0.1 * q.k); }
      for (let i = 0; i < 4; i++) { const f = i < 2; add(J.L[i].hip.rotation, 'x', (f ? -0.95 : 0.85) * q.k + (f ? -0.25 : 0.3) * q.w); add(J.L[i].kn.rotation, 'x', (f ? 0.6 : 0.45) * q.w); }
      add(J.tail.rotation, 'x', 0.8 * e.flinch - 0.4 * q.k);
    },
    // 0: a throw with the whole body turned into it; 1: both hands up over its head and down
    imp(e, J, q) {
      const T = J.torso, A = J.arms;
      add(T.rotation, 'z', 0.05 * sin(q.t * 3 + q.ph)); add(T.parent.position, 'y', 0.05 * abs(sin(q.t * 2.2 + q.ph)) * (1 - q.mv) * (1 - q.w));
      if (q.alt) { add(A[0].sh.rotation, 'x', -2.6 * q.w - 0.8 * q.k); add(T.rotation, 'x', -0.3 * q.w + 0.45 * q.k); add(A[0].sh.rotation, 'z', -0.25 * q.w); add(A[1].sh.rotation, 'z', 0.25 * q.w); }
      else { add(T.rotation, 'y', 0.6 * q.w - 0.7 * q.k); add(A[0].sh.rotation, 'x', -0.7 * q.w); add(A[0].sh.rotation, 'z', -0.4 * q.k); }
      add(A[1].sh.rotation, 'x', -3.9 * q.k); // (the plan's own throw ends behind its back: it ends before it)
      add(J.L[0].hip.rotation, 'x', -0.35 * q.k); add(J.L[1].hip.rotation, 'x', 0.3 * q.k);
    },
    // 0: the chop from over its head, a foot put forward; 1: the sword out to the side and across, the hips turned into it
    skeleton(e, J, q) {
      const A = J.arms, S = J.spine;
      if (q.alt) {
        add(A[1].sh.rotation, 'x', 1.35 * q.w - 1.9 * q.k); add(A[1].sh.rotation, 'z', 1.3 * q.w - 0.5 * q.k); add(A[1].el.rotation, 'x', 0.45 * q.k);
        add(S.rotation, 'y', 1.05 * q.w - 1.5 * q.k); add(S.rotation, 'x', 0.1 * q.w - 0.1 * q.k); add(J.head.rotation, 'y', -0.6 * q.w + 0.7 * q.k);
      } else { add(A[1].sh.rotation, 'x', -1.95 * q.k); add(A[1].el.rotation, 'x', 0.45 * q.k); add(A[0].sh.rotation, 'x', -0.3 * q.w + 0.5 * q.k); } // (the plan's own chop ends behind its back)
      add(J.L[0].hip.rotation, 'x', -0.45 * q.k); add(J.L[0].kn.rotation, 'x', 0.35 * q.k); add(J.L[1].hip.rotation, 'x', 0.35 * q.k);
      add(J.head.rotation, 'z', 0.09 * sin(q.t * 0.9 + q.ph)); add(A[0].sh.rotation, 'x', -0.6 * e.flinch);
    },
    // 0: both fists; 1: the club alone, hauled round from behind the shoulder, the other arm out for balance
    brute(e, J, q) {
      const T = J.torso, A = J.arms, w = q.wl * 0.8;
      add(T.rotation, 'y', 0.1 * sin(w) * q.mv); add(J.head.rotation, 'y', -0.08 * sin(w) * q.mv + 0.15 * sin(q.t * 0.7 + q.ph) * (1 - q.mv)); add(T.scale, 'z', 0.015 * sin(q.t * 1.6 + q.ph));
      if (q.alt) { add(A[0].sh.rotation, 'x', 2.3 * q.w - 2.5 * q.k); add(A[0].sh.rotation, 'z', -0.8 * q.w - 0.5 * q.k); add(T.rotation, 'y', 0.6 * q.w - 0.75 * q.k); add(A[1].sh.rotation, 'z', 0.35 * q.w - 0.3 * q.k); }
      else { add(A[0].sh.rotation, 'x', -3.6 * q.k); add(T.rotation, 'x', -0.15 * q.w); add(J.hips.position, 'y', 0.07 * q.w); add(J.head.rotation, 'x', -0.3 * q.w + 0.2 * q.k); }
      add(A[1].sh.rotation, 'x', -4.0 * q.k); // (down before it, not on round behind its back)
      for (const l of J.L) { add(l.hip.rotation, 'x', -0.3 * q.k); add(l.kn.rotation, 'x', 0.5 * q.k); }
    },
    // it banks and draws its legs up. 0: it arches back with its wings wide; 1: it turns half away to throw round itself
    gargoyle(e, J, q) {
      const b = J.body;
      add(b.rotation, 'z', U.clamp(-q.turn * 0.14, -0.5, 0.5)); add(b.rotation, 'x', 0.22 * q.mv);
      if (q.alt) add(b.rotation, 'y', 0.65 * q.w - 0.6 * q.k); else add(b.rotation, 'x', -0.35 * q.w + 0.4 * q.k);
      for (const w of J.wings) { add(w.sh.rotation, 'z', w.s * 0.35 * q.w); add(w.sh.rotation, 'y', w.s * (-0.25 * q.mv - 0.3 * q.k)); }
      for (const l of J.L || []) { add(l.hip.rotation, 'x', 0.45 * q.mv - 0.6 * q.w + 0.08 * sin(q.t * 2.3)); add(l.kn.rotation, 'x', 0.6 + 0.3 * q.w); }
    },
    // its shell works as it breathes. 0: it drops its head and rakes the ground with its fore legs; 1: it rears up on the hind ones
    beetle(e, J, q) {
      const b = J.body;
      add(J.head.rotation, 'y', 0.18 * sin(q.t * 1.3 + q.ph) * (1 - q.w)); add(b.rotation, 'z', 0.04 * sin(q.wl * 1.4) * q.mv);
      if (q.alt) { add(b.rotation, 'x', -0.26 * q.w + 0.12 * q.k); add(b.position, 'y', 0.12 * q.w); add(J.head.rotation, 'x', -0.55 * q.w); for (let i = 0; i < 2; i++) { add(J.legs[i].up.rotation, 'z', 0.55 * q.w); add(J.legs[i].hip.rotation, 'x', 0.3 * sin(q.t * 15 + i * 2) * q.w); } }
      else { add(b.position, 'y', -0.1 * q.w); add(b.rotation, 'x', 0.18 * q.w); for (let i = 0; i < 2; i++) { const s = sin(q.t * 15 + i * Math.PI); add(J.legs[i].hip.rotation, 'x', 0.45 * s * q.w); add(J.legs[i].up.rotation, 'z', 0.25 * Math.max(0, s) * q.w); } }
      add(J.head.rotation, 'x', -0.4 * q.k);
    },
    // it leans into its way and drifts. 0: both arms gather the orb; 1: one arm sweeps it out, the body turning, risen a little
    wraith(e, J, q) {
      const b = J.body, A = J.arms;
      add(b.rotation, 'z', U.clamp(-q.turn * 0.12, -0.35, 0.35) + 0.05 * sin(q.t * 1.1 + q.ph)); add(J.head.rotation, 'z', 0.12 * sin(q.t * 0.9 + q.ph)); add(J.head.rotation, 'x', 0.1 * sin(q.t * 0.6) - 0.25 * q.w + 0.3 * q.k);
      if (q.alt) { add(A[0].sh.rotation, 'x', 1.7 * q.w - 1.8 * q.k); add(A[0].sh.rotation, 'z', -0.5 * q.w - 0.5 * q.k); add(b.rotation, 'y', 0.7 * q.w - 0.9 * q.k); add(b.position, 'y', 0.22 * q.w); add(A[1].sh.rotation, 'z', 0.7 * q.w - 0.7 * q.k); }
      else { add(A[0].sh.rotation, 'x', -2.8 * q.k); add(b.rotation, 'x', -0.2 * q.w + 0.35 * q.k); add(b.position, 'y', -0.08 * q.w); }
      add(A[1].sh.rotation, 'x', -2.8 * q.k); // (sent off before it)
      J.rags.forEach((r, i) => add(r.rotation, 'z', 0.18 * sin(q.t * 2.3 + i * 1.7) + U.clamp(q.turn * 0.1, -0.4, 0.4)));
    },
    // 0: both fists; 1: one, from high behind it (its boulder is always thrown with both)
    golem(e, J, q) {
      const T = J.torso, A = J.arms, w = q.wl * 0.7, th = !!(e.attackState && e.attackState.throwing);
      add(T.rotation, 'y', 0.07 * sin(w) * q.mv); add(T.rotation, 'z', 0.05 * sin(w) * q.mv); add(J.head.rotation, 'y', 0.2 * sin(q.t * 0.5 + q.ph) * (1 - q.mv));
      if (q.alt && !th) { add(A[0].sh.rotation, 'x', 2.3 * q.w - 2.4 * q.k); add(T.rotation, 'y', 0.5 * q.w - 0.65 * q.k); add(A[1].sh.rotation, 'z', 0.35 * q.w); }
      else { add(A[0].sh.rotation, 'x', -3.6 * q.k); add(T.rotation, 'x', -0.14 * q.w); add(A[0].sh.rotation, 'z', 0.18 * q.w); add(A[1].sh.rotation, 'z', -0.18 * q.w); }
      add(A[1].sh.rotation, 'x', -3.8 * q.k); // (as the brute's)
      for (const l of J.L) { add(l.hip.rotation, 'x', -0.25 * q.k); add(l.kn.rotation, 'x', 0.45 * q.k); }
    },
    // 0: the staff raised and brought down; 1: he bends over it, both hands to it, and throws his arms wide
    shaman(e, J, q) {
      const T = J.torso, A = J.arms;
      add(T.rotation, 'z', 0.05 * sin(q.t * 1.2 + q.ph)); add(T.rotation, 'x', 0.12 * q.mv);
      if (q.alt) { add(T.rotation, 'x', 0.4 * q.w - 0.55 * q.k); add(A[1].sh.rotation, 'x', 0.9 * q.w - 1.9 * q.k); add(A[0].sh.rotation, 'x', 0.3 * q.w - 1.2 * q.k); add(A[1].sh.rotation, 'z', -0.35 * q.w + 1.1 * q.k); add(A[0].sh.rotation, 'z', 0.35 * q.w - 1.1 * q.k); add(J.head.rotation, 'x', 0.25 * q.w - 0.4 * q.k); }
      else { add(T.rotation, 'x', -0.2 * q.w + 0.3 * q.k); add(J.head.rotation, 'x', -0.3 * q.w + 0.2 * q.k); add(T.rotation, 'y', 0.25 * q.w - 0.35 * q.k); }
    },
    // 0: both blades down together; 1: spread wide and scissored across, the body thrown sideways
    mantis(e, J, q) {
      const T = J.thorax, A = J.arms;
      add(T.rotation, 'z', 0.05 * sin(q.t * 1.6 + q.ph)); add(T.rotation, 'x', 0.03 * sin(q.t * 2.1));
      if (q.alt) { A.forEach((a, i) => { const s = i ? 1 : -1; add(a.sh.rotation, 'z', s * (0.95 * q.w - 1.35 * q.k)); add(a.sh.rotation, 'x', 0.5 * q.w); }); add(T.rotation, 'y', 0.4 * q.w - 0.55 * q.k); add(T.rotation, 'x', -0.12 * q.w); }
      else { add(T.rotation, 'x', -0.12 * q.w + 0.1 * q.k); add(J.head.rotation, 'x', -0.2 * q.w); }
      for (const a of A) { add(a.sh.rotation, 'x', -2.7 * q.k); add(a.el.rotation, 'x', -2.4 * q.k); } // (the blades end out before it, not behind)
      J.legs.forEach((l, i) => add(l.hip.rotation, 'x', (i < 2 ? -0.35 : 0.3) * q.k));
    },
    // 0: it sinks and leaps with its legs drawn in; 1: it rears with its two front pairs up
    spider(e, J, q) {
      const b = J.body;
      add(J.head.rotation, 'y', 0.12 * sin(q.t * 1.5 + q.ph) * (1 - q.w));
      if (q.alt) add(b.rotation, 'x', -0.28 * q.w); else add(b.position, 'y', -0.08 * q.w);
      for (const l of J.legs) {
        const fr = l.ph % Math.PI, i = J.legs.indexOf(l) % 4;
        if (q.alt && i < 2) { add(l.up.rotation, 'z', (i ? 0.45 : 0.8) * q.w); add(l.hip.rotation, 'x', 0.2 * sin(q.t * 11 + fr * 3) * q.w); }
        add(l.up.rotation, 'z', 0.45 * q.k + (q.alt ? 0 : 0.18 * q.w)); add(l.kn.rotation, 'z', -0.35 * q.k);
      }
    },
    mimic(e, J, q) {
      add(J.body.rotation, 'x', -0.2 * q.w + 0.25 * q.k); add(J.body.rotation, 'z', 0.07 * sin(q.wl * 1.5) * q.mv); add(J.lid.rotation, 'x', -0.7 * q.w + 0.45 * q.k); add(J.tongue.rotation, 'y', 0.4 * sin(q.t * 4.3 + q.ph));
      if (q.alt) add(J.body.rotation, 'z', 0.35 * q.w - 0.3 * q.k);
    },
  };
  // (the head's own joint, where a snap back is read: a plan without one gives with its whole body only)
  const HEADED = { hound: 1, imp: 1, skeleton: 1, brute: 1, gargoyle: 1, beetle: 0.5, wraith: 1, golem: 0.6, shaman: 1, mantis: 1, bat: 1, spider: 0.6, worm: 0.7 };

  // ---------------- each frame ----------------
  // the wind-up and the strike as they are seen: up as they come, down over a moment (the logic drops both to nothing at once, and an arm
  // over the head was at its side in the next frame). The gargoyle's stone is in its hand for as long as its wind-up: it keeps the logic's
  const OFF_W = 11, OFF_K = 5;
  const anim0 = EP.animate;
  EP.animate = function (dt) {
    if (!mine(this)) return anim0.call(this, dt);
    strip(this);
    const w = this.wind || 0, k = this.atk || 0, s = this._fm || (this._fm = { w: 0, k: 0, pw: 0, pk: 0, tk: -1, alt: 0, yaw: this.yaw, turn: 0, ph: Math.random() * 6.283 });
    const frozen = this.st.frozen > 0, plan = this.def.plan, d = frozen ? 0 : dt;
    if (w > 0 && !(s.pw > 0) || k > s.pk + 0.4 && !(s.pw > 0) && !(s.pk > 0.3)) s.alt = Math.random() < 0.5 ? 0 : 1;
    if (k > 0 && !(s.pk > 0) || k > s.pk + 0.4) s.tk = 0; else if (s.tk >= 0) { s.tk += d; if (s.tk > 2) s.tk = -1; }
    s.pw = w; s.pk = k;
    s.w = w >= s.w || plan === 'gargoyle' ? w : Math.max(w, s.w - d * OFF_W); s.k = k >= s.k ? k : Math.max(k, s.k - d * OFF_K);
    this.wind = s.w; this.atk = s.k;
    anim0.call(this, dt);
    this.wind = w; this.atk = k > 0 && !this.attackState ? Math.max(0, k - dt * 3) : k; // (as enemies.js animate lets it fall)
    if (!this.alive || this.dying || this.getUp || this.dyingVisual || this.state === 'undying') return;
    const m = this.model, J = m.J, L = this._ly || (this._ly = []); cur = L;
    const ty = dt > 1e-5 ? U.wrapAngle(this.yaw - s.yaw) / dt : 0; s.yaw = this.yaw; s.turn += (U.clamp(ty, -7, 7) - s.turn) * Math.min(1, dt * 6);
    const h = tickHit(this, d), g = Math.max(0, 1 - 3 * (this._sk || 0)); // (stunned: it sags and sways, enemies.js pose; ours lets go)
    const q = { w: s.w * g, k: s.k * g, tk: s.tk, alt: s.alt, mv: U.clamp(this.mv || 0, 0, 1) * g, t: this.animT || 0, wl: this.walk || 0, ph: s.ph, dt: d, turn: s.turn * g, vy: this.vel ? this.vel.y : 0, s: h };
    if (this.state !== 'spawn') LAY[plan](this, J, q);
    if (h) {
      const I = m.inner; add(I.rotation, 'x', h.x); add(I.rotation, 'z', h.z); add(I.rotation, 'y', h.y);
      const hk = HEADED[plan]; if (hk && J.head) add(J.head.rotation, 'x', h.h * hk);
    }
    cur = null;
  };

  // ---------------- how it falls ----------------
  // over: 0 to 1 in D s, faster and faster, and a small bounce off the floor
  const over = (t, D) => { if (t <= 0) return 0; if (t < D) return (t / D) * (t / D); const u = t - D; return 1 - 0.07 * exp(-u * 9) * abs(sin(u * 14)); };
  // a joint from where it was when the foe died to v (k 0..1). (They are asked for in the same order every frame: each keeps its number)
  let F = null;
  const to = (o, ax, v, k) => { if (!o) return; const i = F.n++; if (F.v[i] === undefined) F.v[i] = o[ax]; o[ax] = F.v[i] + (v - F.v[i]) * k; };
  const inner = (rx, ry, rz, px, py, pz) => { const I = F.I, S = F.S; I.rotation.set(rx, ry, rz); I.position.set(px * S, py * S, pz * S); };

  // two legs. th: half the depth of its trunk, lg: its leg, D: how long it takes to go over
  const TWO = {
    imp: { th: 0.17, sd: 0.2, lg: 0.55, D: 0.4 }, skeleton: { th: 0.13, sd: 0.2, lg: 0.92, D: 0.52 }, shaman: { th: 0.22, sd: 0.3, lg: 0.9, D: 0.55 },
    brute: { th: 0.5, sd: 0.62, lg: 1.1, D: 0.78 }, golem: { th: 0.52, sd: 0.7, lg: 1.15, D: 0.9 }, mantis: { th: 0.24, sd: 0.2, lg: 1.0, D: 0.6 },
  };
  const parts = (e) => { const J = e.model.J; return { trunk: J.torso || J.spine || J.thorax, hips: J.hips || (J.torso || J.spine || J.thorax).parent, head: J.head, A: J.arms || [], L: J.L || [] }; };
  const arm = (a, x, z, e, k) => { to(a.sh.rotation, 'x', x, k); to(a.sh.rotation, 'z', z, k); if (a.el) to(a.el.rotation, 'x', e, k); };
  const FALL = {
    // struck from the front: its feet go from under it, on to its back
    back(e, t) {
      const b = TWO[e.def.plan], p = parts(e), q = over(t - 0.05, b.D), k = sm(t / (b.D * 0.8));
      inner(-1.5 * q, 0.12 * F.side * q, 0.05 * F.side * q, 0, b.th * q, 0.3 * b.lg * sm(t / b.D));
      to(p.trunk.rotation, 'x', 0.02, k); to(p.trunk.rotation, 'y', 0.1 * F.side, k); to(p.trunk.rotation, 'z', 0, k);
      p.A.forEach((a, i) => arm(a, (i ? -0.35 : -1.0) * (1 - 0.6 * q), (i ? 1 : -1) * (i ? 1.35 : 1.0), -0.35, k));
      p.L.forEach((l, i) => { const f = F.side > 0 ? i : 1 - i; to(l.hip.rotation, 'x', f ? -0.12 : -0.75, k); to(l.kn.rotation, 'x', f ? 0.18 : 1.3, k); to(l.hip.rotation, 'z', (i ? 1 : -1) * 0.18, k); });
      to(p.head.rotation, 'x', -0.35 * (1 - q) + 0.12 * q, k); to(p.head.rotation, 'y', 0.65 * F.side, sm((t - b.D) / 0.3)); to(p.head.rotation, 'z', 0, k);
    },
    // from behind, or worn down: on to its knees, and from them on to its face
    front(e, t) {
      const b = TWO[e.def.plan], p = parts(e), T1 = b.D * 0.62, k = sm(t / T1), q = over(t - T1 * 0.95, b.D * 0.8), rx = 1.46 * q, h = b.lg * 0.5 * (p.L.length ? 1 : 0.7);
      // (turning about its knees, which stay where they came down)
      inner(rx, 0.1 * F.side * q, 0, 0, -h * k * cos(rx) + b.th * q, -h * k * sin(rx));
      to(p.trunk.rotation, 'x', 0.42 * (1 - q) + 0.02, k); to(p.trunk.rotation, 'y', -0.14 * F.side, k); to(p.trunk.rotation, 'z', 0.08 * F.side, k);
      p.A.forEach((a, i) => { const f = F.side > 0 ? i : 1 - i; arm(a, 0.1 * (1 - q) + (f ? -2.3 : 0.25) * q, (i ? 1 : -1) * (0.12 + (f ? 0.25 : 0.4) * q), f ? -0.5 : -0.25, k); });
      p.L.forEach((l, i) => { to(l.hip.rotation, 'x', 0.02, k); to(l.kn.rotation, 'x', Math.max(0.08, 1.52 - rx), k); to(l.hip.rotation, 'z', (i ? 1 : -1) * 0.12, k); });
      to(p.head.rotation, 'x', 0.55 * (1 - q) - 0.1 * q, k); to(p.head.rotation, 'y', 0.85 * F.side * q, k); to(p.head.rotation, 'z', 0, k);
    },
    // the mantis: its legs slide out before and behind it, the belly comes down on the floor and the long neck folds forward over it
    bow(e, t) {
      const J = e.model.J, q = over(t - 0.1, 0.42), k = sm((t - 0.16) / 0.55), n = over(t - 0.24, 0.5);
      inner(0.04 * q, 0.25 * F.side * q, 0.1 * F.side * q, 0, -0.76 * q, 0.15 * q);
      J.legs.forEach((l, i) => to(l.hip.rotation, 'x', (i < 2 ? -1.34 : 1.34) + 0.06 * (i % 2), q));
      to(J.thorax.rotation, 'x', 1.4, n); to(J.thorax.rotation, 'y', 0.18 * F.side, k); to(J.thorax.rotation, 'z', 0.05 * F.side, k);
      J.arms.forEach((a, i) => arm(a, i ? -2.35 : -1.9, (i ? 1 : -1) * (i ? 0.35 : 0.6), -3.9 + (i ? 0.1 : -0.3), k));
      to(J.head.rotation, 'x', -0.2, k); to(J.head.rotation, 'y', 0.7 * F.side, sm((t - 0.6) / 0.3)); to(J.head.rotation, 'z', 0.1 * F.side, k);
    },
    // from the side: over, drawn up on its flank
    side(e, t) {
      const b = TWO[e.def.plan], p = parts(e), q = over(t - 0.08, b.D), k = sm(t / b.D);
      inner(0.06 * q, 0, 1.47 * F.side * q, 0.15 * b.lg * F.side * q, b.sd * q, 0);
      to(p.trunk.rotation, 'x', 0.38, k); to(p.trunk.rotation, 'y', 0.12 * F.side, k); to(p.trunk.rotation, 'z', 0.1 * F.side, k);
      p.A.forEach((a, i) => arm(a, i ? -0.75 : -1.2, (i ? 1 : -1) * 0.1, -0.9, k));
      p.L.forEach((l, i) => { to(l.hip.rotation, 'x', i ? -0.4 : -0.85, k); to(l.kn.rotation, 'x', i ? 0.75 : 1.25, k); to(l.hip.rotation, 'z', 0, k); });
      to(p.head.rotation, 'x', 0.4, k); to(p.head.rotation, 'z', 0.25 * F.side, k); to(p.head.rotation, 'y', 0, k);
    },
    // what held the bones together lets go: straight down in a heap, the skull last, rolling
    heap(e, t) {
      const p = parts(e), J = e.model.J, q = over(t, 0.4), k = sm(t / 0.42), k2 = sm((t - 0.12) / 0.45), r = over(t - 0.2, 0.5), rl = sm((t - 0.55) / 0.7);
      inner(0, 0.35 * F.side * k2, 0, 0, 0, 0);
      to(p.hips.position, 'y', 0.13, q); to(p.hips.rotation, 'z', 0.25 * F.side, k2);
      to(p.trunk.rotation, 'x', 1.42, k2); to(p.trunk.rotation, 'y', 0.35 * F.side, k2); to(p.trunk.rotation, 'z', 0.12 * F.side, k2);
      p.L.forEach((l, i) => { const s = i ? 1 : -1; to(l.hip.rotation, 'x', i ? -1.35 : -0.9, k); to(l.hip.rotation, 'z', s * (i ? 0.55 : 1.15), k); to(l.kn.rotation, 'x', i ? 0.5 : 1.5, k); });
      p.A.forEach((a, i) => arm(a, i ? -1.9 : -0.8, (i ? 1 : -1) * (i ? 0.7 : 1.2), i ? -0.2 : -1.1, k2));
      // (the skull in the frame of the spine, which now lies forward: its "back" is up, its "up" is ahead)
      to(J.head.position, 'y', 0.72, r); to(J.head.position, 'z', 0.03, r); to(J.head.position, 'x', 0.34 * F.side, rl);
      to(J.head.rotation, 'x', -1.0, r); to(J.head.rotation, 'z', -1.9 * F.side, rl); to(J.head.rotation, 'y', 0.5 * F.side, rl);
    },
    // ---- four legs
    // on its flank, the legs still running
    flank(e, t) {
      const J = e.model.J, q = over(t - 0.04, 0.42), run = exp(-t * 3.2) * (t < 1.6 ? 1 : 0);
      inner(0, 0.3 * F.side * sm(t / 0.5), 1.5 * F.side * q, 0.5 * F.side * q, 0.12 * q, 0.35 * sm(t / 0.5));
      J.L.forEach((l, i) => { to(l.hip.rotation, 'x', (i < 2 ? -0.35 : 0.3) + (i % 2 ? 0.15 : -0.1) + 0.55 * run * sin(t * 21 + i * 1.6), sm(t / 0.2)); to(l.kn.rotation, 'x', 0.45 + 0.3 * run, sm(t / 0.3)); });
      const n = J.head.parent; to(n.rotation, 'x', 0.35, sm(t / 0.5)); to(n.rotation, 'z', -0.15 * F.side, sm(t / 0.5)); to(J.jaw.rotation, 'x', 0.42, sm(t / 0.6)); to(J.tail.rotation, 'x', 0.1, sm(t / 0.6)); to(J.head.rotation, 'x', 0.05, sm(t / 0.5));
      to(J.body.rotation, 'x', 0, sm(t / 0.4)); to(J.body.position, 'y', 0.78, sm(t / 0.4));
    },
    // its fore legs give: it ploughs in on its chest and slides
    plough(e, t) {
      const J = e.model.J, k = sm(t / 0.3), k2 = sm((t - 0.16) / 0.34), sl = 1 - exp(-t * 4);
      inner(0.32 * k * (1 - k2) + 0.02, 0.35 * F.side * sl, 0.16 * F.side * k2, 0, -0.27 * k - 0.21 * k2, 0.75 * sl);
      J.L.forEach((l, i) => { const f = i < 2, s = i % 2 ? 1 : -1; to(l.hip.rotation, 'x', f ? 1.25 : -0.5, f ? k : k2); to(l.hip.rotation, 'z', s * (f ? 0.5 : 1.0), f ? k : k2); to(l.kn.rotation, 'x', f ? 0.3 : 1.5, f ? k : k2); });
      const n = J.head.parent; to(n.rotation, 'x', 0.62, k); to(J.head.rotation, 'x', -0.5, k); to(J.head.rotation, 'z', 0.4 * F.side, k2); to(J.jaw.rotation, 'x', 0.35, k2); to(J.tail.rotation, 'x', 0.35, k2);
      to(J.body.rotation, 'x', 0, k); to(J.body.position, 'y', 0.78, k);
    },
    // ---- many legs
    // on to its back, the legs drawn in over the belly, twitching
    flip(e, t) {
      const J = e.model.J, bt = e.def.plan === 'beetle', D = bt ? 0.75 : 0.45, q = over(t, D), a = (Math.PI - 0.18) * q, tw = exp(-t * 1.6) * (t < 3 ? 1 : 0), k = sm(t / (D * 1.3));
      const top = bt ? 1.05 : 0.8, cy = bt ? 0.6 : 0.5, sd = bt ? 0.8 : 0.45; // (how high it rides turned over; its middle; half its breadth)
      const half = sin(Math.min(a, Math.PI)), c = sd * half + (top - cy) * Math.max(0, -cos(a)) + cy * Math.max(0, cos(a));
      inner(0, 0.25 * F.side * k, a * F.side, cy * F.side * sin(a), c - cy * cos(a), 0);
      J.legs.forEach((l, i) => { to(l.up.rotation, 'z', (bt ? 1.45 : 1.7) + 0.22 * tw * sin(t * 17 + i * 2.1), k); to(l.hip.rotation, 'x', 0.2 * tw * sin(t * 13 + i), k); if (l.kn) to(l.kn.rotation, 'z', -2.45, k); });
      to(J.head.rotation, 'x', -0.3, k);
    },
    // the legs go out from under it
    splay(e, t) {
      const J = e.model.J, bt = e.def.plan === 'beetle', q = over(t, bt ? 0.42 : 0.28), k = sm(t / 0.35);
      inner(0.05 * q, 0.2 * F.side * k, 0.07 * F.side * q, 0, -(bt ? 0.24 : 0.34) * q, 0);
      J.legs.forEach((l, i) => { to(l.up.rotation, 'z', (bt ? 0.72 : 0.92) + 0.08 * (i % 3), k); to(l.hip.rotation, 'x', (i % 2 ? 0.25 : -0.2), k); if (l.kn) to(l.kn.rotation, 'z', -1.55, k); });
      to(J.head.rotation, 'x', bt ? 0.3 : 0.2, k); to(J.head.rotation, 'y', 0.25 * F.side, k); to(J.body.rotation, 'x', 0, k); to(J.body.position, 'y', bt ? 0.6 : 0.5, k);
    },
    // ---- out of the air: over and over till it meets the floor (enemies.js settleBody lets it down), then one of three ways of lying
    drop(e, t) {
      const J = e.model.J, pl = e.def.plan, gr = e.pos.y <= (e._bodyFl ?? -Infinity) + 0.05; if (gr && F.tg === undefined) { F.tg = t; F.a = Math.min(t, 3) * 7.5; }
      const a = F.tg === undefined ? Math.min(t, 3) * 7.5 : F.a, k = F.tg === undefined ? 0 : sm((t - F.tg) / 0.22), b = F.tg === undefined ? 0 : t - F.tg, hop = 0.16 * exp(-b * 6) * abs(sin(b * 13)) * k;
      const w = a % (Math.PI * 2), th = pl === 'bat' ? 0.15 : 0.3, o = -0.3 / F.S + th, up = F.lie === 1 ? 1 : 0;
      // (a gargoyle hangs upright in the air, a bat lies along it)
      const g = pl === 'gargoyle' ? (F.lie === 1 ? -1.42 : F.lie === 2 ? 0.1 : 1.42) : F.lie === 1 ? Math.PI - 0.2 : 0.08, z = F.lie === 2 ? 1.35 * F.side : 0.12 * F.side;
      const rx = w > Math.PI ? w - Math.PI * 2 : w;
      inner(rx * (1 - k) + g * k, a * 0.6 * F.side, 0.5 * F.side * sin(a) * (1 - k) + z * k, 0, (o + hop) * k, 0);
      const ks = sm(t / 0.2);
      for (const wg of J.wings) { to(wg.sh.rotation, 'z', wg.s * ((1 - k) * 1.0 + k * (F.lie === 2 ? (wg.s * F.side > 0 ? 1.25 : -1.1) : up ? 0.12 : -0.1)), ks); to(wg.tip.rotation, 'z', wg.s * ((1 - k) * 0.5 + k * (F.lie === 2 ? 0.5 : up ? 0.1 : -0.06)), ks); to(wg.sh.rotation, 'y', wg.s * (F.lie === 2 ? -0.6 : wg.s * F.side * 0.3) * k, ks); }
      to(J.head.rotation, 'x', pl === 'bat' ? 0.3 : 0.2, ks); to(J.head.rotation, 'y', 0.5 * F.side, k); to(J.body.rotation, 'x', 0, ks); to(J.body.rotation, 'z', 0, ks); to(J.body.position, 'y', 0, ks);
      if (J.rock) J.rock.visible = false;
      for (const l of J.L || []) { to(l.hip.rotation, 'x', -0.5, ks); to(l.kn.rotation, 'x', 1.0, ks); }
    },
    // ---- no legs
    // the slime runs out flat over the floor, and what it had in it comes to lie in the pool. bursts: it swells first, and goes at once
    melt(e, t) { slack(e, t, 0.08, 0.95); },
    burst(e, t) {
      if (t > 0.13 && !F.pop) { F.pop = true; G.fx.blood(e.centerPos(), null, e.bloodColor, 16); if (G.sfx.monster) G.sfx.monster(e.pos, 'slosh', (e.def.pitch || 1) * 0.8, 0.8); }
      slack(e, t, 0.13, 0.3, 0.24);
    },
    // the fungus: over like a post, its cap's rim on the floor; or it wilts, the stalk folding under the cap
    topple(e, t) {
      const J = e.model.J, q = over(t - 0.1, 0.65), k = sm(t / 0.6), f = F.way; // (0 back, 1 front, 2 to its side)
      inner(f === 0 ? -1.12 * q : f === 1 ? 1.12 * q : 0, 0, f === 2 ? 1.12 * F.side * q : 0, 0, 0.2 * q, 0);
      to(J.stem.rotation, 'x', 0, k); to(J.stem.rotation, 'z', 0, k); to(J.cap.rotation, 'x', f === 0 ? 0.18 : f === 1 ? -0.18 : 0, sm((t - 0.6) / 0.3)); to(J.cap.rotation, 'z', f === 2 ? -0.18 * F.side : 0, sm((t - 0.6) / 0.3));
      to(J.capM.scale, 'y', 0.34, sm((t - 0.6) / 0.5)); J.roots.forEach((r, i) => to(r.rotation, 'x', (i % 2 ? 0.6 : -0.5), k));
    },
    wilt(e, t) {
      const J = e.model.J, k = sm(t / 0.95), k2 = sm((t - 0.35) / 0.8);
      inner(0, 0.2 * F.side * k, 0, 0, -0.05 * k, 0);
      to(J.stem.scale, 'y', 0.36, k); to(J.stem.scale, 'x', 1.35, k); to(J.stem.scale, 'z', 1.35, k); to(J.stem.position, 'y', 0.14, k); to(J.stem.rotation, 'z', 0.22 * F.side, k); to(J.stem.rotation, 'x', 0.12, k);
      to(J.cap.rotation, 'z', 0.34 * F.side, k2); to(J.cap.rotation, 'x', 0.2, k2); to(J.cap.scale, 'y', 1.15 / 0.5 * 0.62, k); to(J.capM.scale, 'y', 0.25, k2); to(J.capM.scale, 'x', 0.84, k2); to(J.capM.scale, 'z', 0.84, k2);
      J.roots.forEach((r, i) => to(r.rotation, 'x', (i % 2 ? 0.9 : -0.8), k));
    },
    // the worm: down along its whole length; or it thrashes first; or its fore end rears once more and comes down
    slump(e, t) { coil(e, t, 0, 0); },
    thrash(e, t) { coil(e, t, 1, 0); },
    rear(e, t) { coil(e, t, 0, 1); },
    // the wraith: nothing in the shroud: it comes down empty; or it is borne back and settles
    sink(e, t) {
      const J = e.model.J, k = sm(t / 0.85), k2 = sm((t - 0.25) / 0.8);
      inner(0.1 * k, 0.9 * F.side * k, 0, 0, 0, 0);
      to(J.body.position, 'y', 0.33, k); to(J.body.scale, 'y', 0.3, k2); to(J.body.scale, 'x', 1.3, k2); to(J.body.scale, 'z', 1.35, k2); to(J.body.rotation, 'x', 0.1, k); to(J.body.rotation, 'z', 0.08 * F.side, k);
      to(J.head.rotation, 'x', 0.8, k); to(J.head.rotation, 'z', 0.35 * F.side, k2); to(J.head.position, 'z', 0.22, k2);
      J.arms.forEach((a, i) => { to(a.sh.rotation, 'x', -0.9, k); to(a.sh.rotation, 'z', (i ? 1 : -1) * 0.9, k2); });
      J.rags.forEach((r, i) => { to(r.rotation, 'x', 0.8 * sin(i * 0.785) + 0.2 * exp(-t * 2) * sin(t * 9 + i), k); to(r.rotation, 'z', 0.8 * cos(i * 0.785), k); });
    },
    drift(e, t) {
      const J = e.model.J, k = sm(t / 1.0), q = sm((t - 0.05) / 0.95), f = F.way === 1 ? 1 : -1;
      inner(f * 1.46 * q, 0.35 * F.side * k, 0.05 * F.side, 0, 0.22 * q + 0.14 * sin(Math.min(t, 1) * Math.PI), -f * (0.55 * k));
      to(J.body.position, 'y', 1.2, k); to(J.body.scale, 'z', 0.55, sm((t - 0.6) / 0.6)); to(J.body.rotation, 'x', 0, k); to(J.head.rotation, 'x', -0.1, k); to(J.head.rotation, 'y', 0.6 * F.side, k);
      J.arms.forEach((a, i) => { to(a.sh.rotation, 'x', -0.2, k); to(a.sh.rotation, 'z', (i ? 1 : -1) * (i ? 1.5 : 1.1), k); });
      J.rags.forEach((r, i) => to(r.rotation, 'x', 0.25 * sin(i * 2.1) + 0.45 * exp(-t * 1.6) * sin(t * 8 + i), k));
    },
    // the chest: it falls open, its legs flat about it; or over on its face, the lid under it
    gape(e, t) {
      const J = e.model.J, q = over(t, 0.32), k = sm(t / 0.35);
      inner(0, 0, 0.05 * F.side * q, 0, -0.33 * q, 0);
      to(J.body.position, 'y', 0.35, k); to(J.body.rotation, 'x', 0, k); to(J.body.rotation, 'z', 0, k); to(J.lid.rotation, 'x', -1.95, over(t - 0.15, 0.3)); to(J.tongue.rotation, 'x', 0.35, k); to(J.tongue.rotation, 'y', 0.5 * F.side, k); to(J.tongue.scale, 'z', 1.5, k);
      J.L.forEach((l, i) => { to(l.hip.rotation, 'z', (i % 2 ? 1 : -1) * 0.75, k); to(l.hip.rotation, 'x', i < 2 ? -0.3 : 0.3, k); });
    },
    tip(e, t) {
      const J = e.model.J, q = over(t - 0.05, 0.5), a = 1.5 * F.side * q, k = sm(t / 0.4);
      inner(0, 0, a, 0.28 * F.side * q, 0.56 * q - 0.05 * q, 0);
      to(J.body.rotation, 'x', 0, k); to(J.body.rotation, 'z', 0, k); to(J.lid.rotation, 'x', -0.95, over(t - 0.45, 0.3)); to(J.tongue.rotation, 'y', 0.4 * F.side, k); to(J.tongue.rotation, 'x', 0.1, k);
      J.L.forEach((l, i) => { to(l.hip.rotation, 'x', (i < 2 ? -0.5 : 0.5) + 0.3 * exp(-t * 3) * sin(t * 18 + i), k); to(l.kn.rotation, 'z', (i % 2 ? 1 : -1) * -0.7, k); });
    },
  };
  // the slime let go from t0 over D s (sw: how much it swells before): the heap flat, everything in it dropping to the floor
  function slack(e, t, t0, D, sw) {
    const J = e.model.J, b = J.blob, B = J.body, k = c01((t - t0) / D), q = 1 - (1 - k) * (1 - k), up = sw && t < t0 ? sm(t / t0) * sw : 0;
    inner(0, 0, 0, 0, 0, 0);
    to(B.scale, 'x', 1 + up, sm(t / 0.1)); to(B.scale, 'y', 1 + up, sm(t / 0.1)); to(B.scale, 'z', 1 + up, sm(t / 0.1)); to(B.rotation, 'x', 0, sm(t / 0.2)); to(B.rotation, 'z', 0, sm(t / 0.2));
    to(b.scale, 'x', sw ? 1.12 : 0.98, q); to(b.scale, 'z', sw ? 1.05 : 0.9, q); to(b.scale, 'y', 0.075, q); to(b.position, 'y', 0.05, q);
    for (const c of B.children) {
      if (c === b) continue;
      const i = F.n++, y0 = F.v[i] === undefined ? (F.v[i] = c.position.y) : F.v[i]; if (y0 < 0.08) continue;
      const f = Math.max(0, t - t0 - 0.05), y = Math.max(0.055 + (y0 * 37 % 0.05), y0 - 3.2 * f * f); c.position.y = y;
      if (!c.isMesh && y < 0.12) { const r = c.rotation; r.x = Math.PI / 2 * Math.round(r.x / (Math.PI / 2)) * 0.9 + 0.1; } // (a bone lies down)
    }
  }
  // the worm's length: wr it thrashes, rr its fore end rears
  function coil(e, t, wr, rr) {
    const J = e.model.J, T0 = rr ? 0.42 : 0, q = over(t - T0, 0.36), u = rr && t < 0.62 ? sin(c01(t / 0.62) * Math.PI) : 0, w = wr * exp(-t * 1.9);
    inner(0, 0, 0, 0, 0, 0);
    to(J.head.position, 'y', 0.4, q); J.head.position.y += u * 0.85; to(J.head.position, 'x', 0.25 * F.side, sm(t / 0.8)); J.head.position.x += w * 0.5 * sin(t * 15);
    to(J.head.rotation, 'x', 0.16, q); J.head.rotation.x -= u * 0.8; to(J.head.rotation, 'z', 0.75 * F.side, sm((t - T0 - 0.2) / 0.7)); to(J.head.rotation, 'y', 0.3 * F.side, q); J.head.rotation.y += w * 0.5 * cos(t * 15);
    to(J.mouth.scale, 'x', 0.86, q); to(J.mouth.scale, 'y', 0.7, q);
    J.segs.forEach((s, i) => {
      const r = 0.5 - i * 0.035, k = over(t - T0 - i * 0.035, 0.34), a = Math.max(0, 1 - i / 4);
      to(s.position, 'y', r * 0.8, k); s.position.y += u * 0.7 * a * a; to(s.rotation, 'z', (0.6 - i * 0.12) * F.side, sm((t - T0 - 0.2) / 0.8));
      const x = F.n++; if (F.v[x] === undefined) F.v[x] = s.position.x; s.position.x = F.v[x] + w * 0.42 * sin(t * 15 - i * 0.75);
      to(s.scale, 'x', 1.06, k); to(s.scale, 'y', 0.9, k); to(s.scale, 'z', 1, k);
    });
  }

  // which way it falls: by where the last blow came from (0 thrown back, 1 forward, 2 to a side) and, now and then, another
  const WAYS = {
    imp: [['back'], ['front'], ['side'], 'front'], skeleton: [['back', 'heap'], ['front', 'heap'], ['side', 'heap'], 'heap'], shaman: [['back'], ['front'], ['side'], 'front'],
    brute: [['back'], ['front'], ['side'], 'front'], golem: [['back'], ['front'], ['side'], 'front'], mantis: [['back'], ['bow'], ['side'], 'bow'],
    hound: [['flank'], ['plough'], ['flank'], 'plough'], beetle: [['flip', 'splay'], ['splay'], ['flip'], 'splay'], spider: [['flip'], ['splay', 'flip'], ['flip'], 'splay'],
    bat: [['drop'], ['drop'], ['drop'], 'drop'], gargoyle: [['drop'], ['drop'], ['drop'], 'drop'],
    slime: [['melt', 'burst'], ['melt', 'burst'], ['melt', 'burst'], 'melt'], mushroom: [['topple', 'wilt'], ['topple', 'wilt'], ['topple', 'wilt'], 'wilt'],
    worm: [['rear', 'thrash'], ['slump', 'thrash'], ['thrash', 'slump'], 'slump'], wraith: [['drift', 'sink'], ['drift', 'sink'], ['sink'], 'sink'], mimic: [['gape'], ['gape'], ['tip'], 'gape'],
  };
  FM.WAYS = WAYS;
  // (kind, way: asked for by name - the pictures of the check)
  FM.fall = function (e, info, kind, way) {
    if (!mine(e)) return;
    const d = info && info.dir, P = G.player.pos; let dx = d ? d.x : e.pos.x - P.x, dz = d ? d.z : e.pos.z - P.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const sy = sin(e.yaw), cy = cos(e.yaw), f = dx * sy + dz * cy, r = dx * cy - dz * sy;
    const w = way !== undefined ? way : f < -0.55 ? 0 : f > 0.55 ? 1 : 2, W = WAYS[e.def.plan], src = info && info.src;
    const L = W[w], k = kind || (src === 'dot' ? W[3] : L[Math.floor(Math.random() * L.length)]);
    e._fall = { kind: k, way: w, side: w === 2 ? (r > 0 ? -1 : 1) : Math.random() < 0.5 ? -1 : 1, lie: Math.floor(Math.random() * 3), v: [], n: 0, I: e.model.inner, S: e.model.scale };
  };
  const die0 = EP.die;
  EP.die = function (info) {
    if (mine(this)) strip(this); // (also for one that only lies down for a while: what lays it out sets its frame anew)
    const r = die0.call(this, info);
    if (r && this.dying && mine(this) && !(info && info.src === 'clear')) FM.fall(this, info);
    return r;
  };
  const rise0 = E.riseShow;
  E.riseShow = function (e) { if (e && e._ly && e._ly.length) strip(e); return rise0.apply(this, arguments); };
  const dead0 = EP.updateDeath;
  EP.updateDeath = function (dt) {
    dead0.call(this, dt);
    const s = this._fall; if (!s || this.removed) return;
    const t = this.deathT;
    // (lying still: only its frame is set, over what enemies.js sets each frame)
    if (s.end) { const I = s.I, z = s.end; I.rotation.set(z[0], z[1], z[2]); I.position.set(z[3], z[4], z[5]); return; }
    F = s; s.n = 0;
    try { FALL[s.kind](this, t); } finally { F = null; }
    if (!s.thud && big(this) && t > 0.75) { s.thud = true; G.fx.dust(this.pos.clone(), V(0, 1, 0), 0x8a7a60, 12); }
    if (t > 4.5 && (s.tg === undefined || t - s.tg > 2.5)) { const I = s.I; s.end = [I.rotation.x, I.rotation.y, I.rotation.z, I.position.x, I.position.y, I.position.z]; s.v = null; }
  };
})();
