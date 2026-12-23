'use strict';
// The ways of the skills and ultimates held to gather: what bursts round you - and the last blows of the ultimates that go on round you.
// Their entries (skillcast.js SC.T) and the arms while they are in hand (castanim_hold.js CH.move), each skill's together.
(function () {
  const SC = G.SkillCast, CH = G.CastHold, CA = G.CastAnim, KIT = CA.KIT, A = G.abilities, C = G.combat, U = G.U, V = U.V, R = SC.R;
  const { pOf, spot, zone, level } = SC.H, { fist, gather, mk, quiet } = CH;
  const P = () => G.player, VX = G.vfx, FX = G.fx, rnd = U.rand, RQ = [-0.4, 0.1, 0.5];

  // ================================================ what is shown on the floor
  // how far it reaches at the step it has come to, going out to the next one over a tenth of a second or so
  const reach = (sk, S) => { const r = pOf(sk).r * R[S.lv - 1], dt = Math.max(0, S.t - (S.rt === undefined ? S.t : S.rt)); S.rt = S.t; S.rr = S.rr === undefined ? r : S.rr + (r - S.rr) * Math.min(1, dt * 12); return S.rr; };
  // a fan ahead of you, half the angle to each side, and all of what stands within `near` of you (the very shape the blow asks of a foe)
  function fanAt(c, r, half, near) {
    const f = level(), a0 = Math.atan2(f.z, f.x), o = [], arc = (from, to, d, n) => { for (let i = 0; i <= n; i++) { const a = from + (to - from) * i / n; o.push([c.x + Math.cos(a) * d, c.z + Math.sin(a) * d]); } };
    arc(a0 + half, a0 - half, r, Math.max(8, Math.round(r * half * 1.4)));
    const m = Math.max(2, Math.round((r - near) / 1.4)), leg = (a, from, to) => { for (let i = 1; i < m; i++) { const d = from + (to - from) * i / m; o.push([c.x + Math.cos(a) * d, c.z + Math.sin(a) * d]); } };
    leg(a0 - half, r, near); arc(a0 - half, a0 + half - Math.PI * 2, near, 10); leg(a0 + half, near, r);
    return { ok: true, at: c, loops: [{ pts: o, y: c.y, closed: true, fade: 0.5 }] };
  }
  const fanOf = (half, near) => (sk, S) => (A.skm(sk.id).x_full ? SC.ringAt(P().pos, reach(sk, S)) : fanAt(P().pos, reach(sk, S), half, near));
  const ring = (sk, w) => pOf(sk).r * w.up.r[w.n];
  // round you, and a ring at the feet of those it would take (test: which)
  const picked = (test) => (sk, S) => {
    const p = P(), r = reach(sk, S), o = SC.ringAt(p.pos, r); o.marks = [];
    const L = G.enemies.inRadius(p.pos, r).filter((e) => e.alive && !e.ally && test(e, sk, S)); L.sort((a, b) => a.pos.distanceToSquared(p.pos) - b.pos.distanceToSquared(p.pos));
    for (const e of L.slice(0, 24)) { const f = G.world.floorBelow(e.pos.x, e.pos.y + 0.5, e.pos.z); o.marks.push([e.pos.x, e.pos.z, Math.max(0.6, (e.radius || 0.5) * 1.4), f > -50 ? f : e.pos.y]); }
    S.foes = L; return o;
  };

  // ================================================ what gathers about you (each frame while it is held)
  // n times a second (S keeps the count)
  const every = (S, dt, n, k, fn) => { k = '_e' + k; S[k] = (S[k] || 0) + dt * n; while (S[k] >= 1) { S[k] -= 1; fn(); } };
  // a point of the view (right, up, ahead) in the world
  const eyeAt = (x, y, z) => G.camera.localToWorld(V(x, y, -z));
  // a point on the floor d from you at the angle a, null over a drop
  const ground = (a, d) => { const p = P().pos, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, f = G.world.floorBelow(x, p.y + 1.2, z); return f > -50 && Math.abs(f - p.y) < 2 ? V(x, f, z) : null; };
  // the dust of the floor stirred up between d0 and d1 from you, within `half` of where you look (none: all round)
  const stir = (d0, d1, half, up, size) => {
    const f = level(), a = half ? Math.atan2(f.z, f.x) + rnd(-half, half) : rnd(0, 6.283), q = ground(a, rnd(d0, d1)); if (!q) return;
    FX.norm.spawn(q.x, q.y + 0.05, q.z, rnd(-0.2, 0.2), rnd(0.3, 1) * up, rnd(-0.2, 0.2), rnd(0.5, 0.9), 0.08, size || 0.4, 0.42, 0.38, 0.32, 0.34, -0.05, 2);
  };
  // a chip of stone that jumps where the floor shakes
  const chip = (d0, d1, half, up) => {
    const f = level(), a = half ? Math.atan2(f.z, f.x) + rnd(-half, half) : rnd(0, 6.283), q = ground(a, rnd(d0, d1)); if (!q) return;
    FX.norm.spawn(q.x, q.y + 0.04, q.z, rnd(-0.3, 0.3), rnd(0.7, 1.3) * up, rnd(-0.3, 0.3), 0.5, 0.045, 0.04, 0.2, 0.18, 0.16, 1, 9.8, 0.3);
  };
  // the floor breaking a little round you (or ahead of you) at a step
  const crack = (S, lv, half) => {
    const f = level(), a0 = Math.atan2(f.z, f.x), n = lv > 2 ? 1 + 2 * lv : 4, L = [];
    for (let i = 0; i < n; i++) { const a = half ? a0 + (n > 1 ? (i / (n - 1) - 0.5) * 2 * half : 0) : (i / n) * 6.283 + rnd(-0.3, 0.3), q = ground(a, half ? rnd(1.6, 1.4 + lv) : rnd(1.5, 1.2 + lv * 0.6)); if (q) L.push(q); }
    if (L.length) VX.spikes(L, { kind: 'rock', r: 0.26, h: 0.09 + 0.07 * lv, n: 2, dur: 0.5 });
  };
  // frost over the floor round your feet, for as long as it is held: out to r0 at the first and r1 by the last
  const rime = (r0, r1) => ({
    fx(S) { if (!S.fr) S.fr = VX.area(P().pos.clone(), 0.2, 'frost', Infinity, { follow: P(), fadeIn: 0.3 }); const w = r0 + (r1 - r0) * (S.p + 0.3 * S.q); S.fr.r += (w - S.fr.r) * 0.12; },
    off(S) { if (S.fr) { S.fr.end(0.3); S.fr = null; } },
  });
  // the cold air that comes off the hands and sinks (y: how high they are held)
  const mist = (S, dt, y, z, n) => every(S, dt, n, 'm', () => { const s = Math.random() < 0.5 ? -1 : 1, q = eyeAt(s * rnd(0.2, 0.36), y + rnd(-0.03, 0.03), z), v = P().vel; FX.norm.spawn(q.x, q.y, q.z, v.x + rnd(-0.1, 0.1), rnd(-0.5, -0.2), v.z + rnd(-0.1, 0.1), rnd(0.5, 0.9), 0.05, rnd(0.2, 0.34), 0.8, 0.85, 0.9, 0.13, 0.15, 1.2); });
  // your breath, seen in the cold
  const breath = (S, dt) => { if (S.lv < 2) return; S._br = (S._br === undefined ? 0.3 : S._br) - dt; if (S._br > 0) return; S._br = 1.5; const f = P().forward(), v = P().vel; for (let i = 0; i < 7; i++) { const q = eyeAt(rnd(-0.03, 0.03), -0.13, 0.35 + i * 0.03), k = rnd(0.5, 1); FX.norm.spawn(q.x, q.y, q.z, v.x + f.x * k, v.y * 0.5 + f.y * k + 0.08, v.z + f.z * k, rnd(0.6, 1), 0.04, rnd(0.18, 0.3), 0.8, 0.83, 0.86, 0.1, -0.05, 1.8); } };

  // ================================================ things in the hands
  // a thing between the two palms: set midway between them, whatever the hands do (PC: a point before the palm, in the hand's space)
  const PC = new THREE.Vector3(0.004, -0.05, -0.085), _a = new THREE.Vector3(), _b = new THREE.Vector3();
  const midway = (rig, o) => {
    const L = rig.L.hand, Q = rig.R.hand; if (!o.parent) return;
    L.updateWorldMatrix(true, false); Q.updateWorldMatrix(true, false);
    _a.copy(PC).applyMatrix4(L.matrixWorld); _b.copy(PC).applyMatrix4(Q.matrixWorld); _a.add(_b).multiplyScalar(0.5);
    o.position.copy(o.parent.worldToLocal(_a));
  };
  // the same thing in the other hand too (the main hand's is the move's own prop): put in as it is shown, out as the skill is let go (off)
  const others = new Set();
  const inOther = (rig, o, on) => { const h = rig.R.hand; if (on) { if (o.parent !== h) h.add(o); others.add(o); } else if (o.parent) o.parent.remove(o); };
  const emptyOther = () => { for (const o of others) if (o.parent) o.parent.remove(o); others.clear(); };
  const lvNow = () => (A.chg ? A.chg.lv : 1);

  // ---- 衝撃波: the palms brought together before the breast with the air between them, pressed nearer and drawn in to the breast step by
  // step, dust drawn in between them; let go, they are thrust out from there
  let grit = null;
  function heldGrit() {
    if (grit) return grit;
    const PG = G.Props && G.Props.PG; if (!PG) return null;
    grit = new THREE.Group(); const m = mk('gritD', { color: 0xb4a68c, roughness: 0.9 });
    for (let i = 0; i < 16; i++) { const b = new THREE.Mesh(PG.dode, m); b.userData = { a: i * 2.4, w: 5 + (i % 5) * 1.3, r: 0.45 + ((i * 5) % 8) / 8 * 0.75, y: ((i * 7) % 16) / 16 - 0.5, s: 0.0024 + (i % 4) * 0.001 }; grit.add(b); }
    // (the air itself: a ball of it thick with dust, churning)
    const h = new THREE.Group(); h.userData.bits = grit; h.add(grit);
    if (VX && VX.geo && VX.shellMat) { const am = VX.shellMat(0xffffff, 0xffffff, 'spiral'), u = am.uniforms; if (u && u.uC2) { u.uC.value.set(0x6e6656); u.uC2.value.set(0xb8ac92); } h.add(h.userData.air = new THREE.Mesh(VX.geo.sph, am)); }
    return (grit = quiet(h));
  }
  CH.move('shockwave_ch', () => ({ take: 0.24, prop: heldGrit, off: true,
    from: { p: [0.17, -0.34, -0.4], q: [0.4, 0.1, -1.2], f: 'relax' },
    a: { p: [0.1, -0.255, -0.44], q: [0.5, -0.05, -1.5], f: 'flat', el: [0.36, -0.42, -0.2] }, b: { p: [0.074, -0.235, -0.4], q: [0.62, -0.04, -1.53], el: [0.4, -0.38, -0.16] }, c: { p: [0.05, -0.215, -0.355], q: [0.75, -0.03, -1.56], el: [0.43, -0.33, -0.12] },
    shake: [0.0008, 0.002, 0.0042], sway: 0.003,
    tick: (c, t, rig) => {
      const o = c.prop; if (!o) return; const g = gather(t), up = Math.min(1, Math.max(0, (t - 0.12) / 0.2)); midway(rig, o);
      const n = 5 + Math.round(11 * g.p), r = 0.062 - 0.03 * g.p; let i = 0;
      const air = o.userData.air; if (air) { air.scale.setScalar(Math.max(0.0001, up * (0.052 - 0.022 * g.p) * (1 + 0.03 * Math.sin(t * 31)))); air.rotation.set(t * 5, 0, t * 3); }
      for (const b of o.userData.bits.children) { const d = b.userData, on = i++ < n; b.visible = on; if (!on) { d.in = 0; continue; } d.in = Math.min(1, (d.in || 0) + 0.06); const a = d.a + t * d.w * (1 + 1.6 * g.p), q = r * d.r + (1 - d.in) * 0.08; b.position.set(d.y * 0.06, Math.cos(a) * q, Math.sin(a) * q); b.rotation.set(a, a * 1.3, 0); b.scale.setScalar(d.s * up * (0.5 + 0.5 * d.in)); }
    },
    body: { a: { d: 0.014, f: -0.004 }, b: { d: 0.028, f: -0.016 }, c: { d: 0.05, f: -0.034, p: -0.012, s: 0.0007 } } }));
  CA.move('shockwave_go', () => {
    const w = lvNow() - 1, h = 0.09;
    const k = (d) => [
      { t: 0, p: [0.05, -0.215, -0.355], q: [0.75, -0.03, -1.56], f: 'flat' },
      { t: 0.035 + d, p: [0.075, -0.225, -0.35], q: [0.85, 0, -1.0], e: 's' },
      { t: h + d, p: [0.14, -0.2, -0.59], q: [0.66, -0.14, -0.22], f: 'splay', e: 'i', on: true },
      { t: h + 0.07 + d, p: [0.146, -0.206, -0.572], e: 'b', s: 0.002 + 0.0015 * w },
      { t: 0.42, p: [0.16, -0.24, -0.53], q: [0.55, -0.05, -0.32], f: 'relax', e: 's' },
      { t: 0.72, p: 'rest', q: RQ, f: 'rest', e: 'i' }];
    return { dur: 0.72, hit: h, both: true, main: k(0), off: k(0.01),
      body: [{ t: 0 }, { t: 0.04, f: -0.03, d: 0.03 }, { t: h + 0.03, f: 0.07 + 0.015 * w, p: -0.014, d: 0.014 }, { t: 0.42, f: 0.026, d: 0.006 }, { t: 0.72 }],
      jolt: [[h, 0.1 + 0.05 * w]], snd: [[0, 'cl', 1], [0.03, 'sw', 0.36 + 0.06 * w, 0.2]] };
  });

  // ---- EMPバースト: the charge held between the two palms, crushed smaller and brighter step by step, arcs jumping from it to the hands; let go,
  // the hands clap it out
  let cell = null;
  function heldCell() {
    if (cell) return cell;
    if (!VX || !VX.geo || !VX.shellMat) return null;
    const PG = G.Props && G.Props.PG; if (!PG) return null;
    cell = new THREE.Group();
    cell.add(new THREE.Mesh(VX.geo.sph, VX.shellMat(0x4a88e0, 0xd8ecff, 'emp')), new THREE.Mesh(VX.geo.sph, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 1.1, 1.8), toneMapped: false })));
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.9, 2.8), toneMapped: false });
    for (let i = 0; i < 14; i++) { const b = new THREE.Mesh(PG.box, m); b.userData = { t: 0 }; cell.add(b); }
    return quiet(cell);
  }
  const _z = new THREE.Vector3(0, 0, 1);
  const seg = (b, p, q, w) => { b.position.copy(p).add(q).multiplyScalar(0.5); const l = p.distanceTo(q); b.scale.set(w, w, Math.max(0.0001, l)); b.quaternion.setFromUnitVectors(_z, q.clone().sub(p).normalize()); };
  CH.move('emp_ch', () => ({ take: 0.24, prop: heldCell, off: true,
    from: { p: [0.19, -0.36, -0.36], q: [0.3, 0.1, -1.1], f: 'relax' },
    a: { p: [0.125, -0.25, -0.43], q: [0.42, 0.05, -1.42], f: 'relax', el: [0.36, -0.44, -0.18] }, b: { p: [0.106, -0.235, -0.425], q: [0.48, 0.02, -1.48], f: 'clawOpen', el: [0.38, -0.4, -0.16] }, c: { p: [0.088, -0.22, -0.415], q: [0.55, 0, -1.54], f: 'claw', el: [0.41, -0.35, -0.14] },
    shake: [0.0012, 0.0028, 0.005], sway: 0.003,
    tick: (c, t, rig) => {
      const o = c.prop; if (!o) return; const g = gather(t), up = Math.min(1, Math.max(0, (t - 0.12) / 0.16)), pop = Math.max(0, 1 - (t - g.at) / 0.14) * (g.lv > 1 ? 0.5 : 0); midway(rig, o);
      const r = (0.05 - 0.028 * g.p) * up * (1 + pop * 0.6), k = o.children[1], hot = 0.55 + 0.75 * g.p + pop;
      o.children[0].scale.setScalar(Math.max(0.0001, r)); k.scale.setScalar(Math.max(0.0001, r * (0.36 + 0.34 * g.p) * (1 + 0.12 * Math.sin(t * 43)))); k.material.color.setRGB(0.9 * hot, 1.35 * hot, 2.1 * hot);
      const u = o.children[0].material.uniforms; if (u && u.uA) u.uA.value = 0.55 + 0.45 * g.p;
      const n = 2 + 5 * g.p;
      for (let i = 0; i < 7; i++) {
        const b0 = o.children[2 + i * 2], b1 = o.children[3 + i * 2], d = b0.userData; if (t < d.t && d.t - t < 0.2) continue;
        d.t = t + rnd(0.03, 0.07); const on = up > 0.9 && i < n && Math.random() < 0.8; b0.visible = b1.visible = on; if (!on) continue;
        const v = V(rnd(-1, 1), rnd(-0.6, 0.6), rnd(-0.6, 0.6)).normalize(), p0 = v.clone().multiplyScalar(r * 0.7), p2 = v.clone().multiplyScalar(r + rnd(0.02, 0.045)), p1 = p0.clone().add(p2).multiplyScalar(0.5).add(V(rnd(-0.01, 0.01), rnd(-0.01, 0.01), rnd(-0.01, 0.01)));
        seg(b0, p0, p1, 0.0014); seg(b1, p1, p2, 0.0009);
      }
    },
    body: { a: { d: 0.012 }, b: { d: 0.024, f: -0.006 }, c: { d: 0.04, f: -0.014, p: -0.008, s: 0.0011 } } }));

  // ---- 寒波: sunk down over the floor, both palms spread low above it, nearer to it at each step; the frost runs out from the feet, the
  // hands' own backs white with it; let go, they are pressed onto the ground
  // ice grown on the back of a hand (n crystals, up to s long, thick about the knuckles): the main hand's and the other's
  const rimes = {}, _m = new THREE.Matrix4(), _s = new THREE.Vector3();
  function rimeOn(key, n, s) {
    if (rimes[key]) return rimes[key];
    if (!rimes.geo) { rimes.geo = new THREE.ConeGeometry(1, 1, 5); rimes.geo.translate(0, 0.5, 0); }
    const o = new THREE.InstancedMesh(rimes.geo, mk('rime', { color: 0xb4ccdc, roughness: 0.12, metalness: 0, flatShading: true, transparent: true, opacity: 0.62 }), n), L = (o.userData.L = []);
    let z = key.length * 7 + n; const r = () => { z = (z * 16807) % 2147483647; return z / 2147483647; }, e = new THREE.Euler();
    for (let i = 0; i < n; i++) {
      const u = r(), near = 1 - Math.abs(u - 0.72) * 1.3, x = (r() - 0.5) * 0.07;
      e.set(-0.35 + (r() - 0.5) * 0.7, r() * 6.28, -x * 9 + (r() - 0.5) * 0.6);
      L.push({ p: new THREE.Vector3(x, 0.011 - x * x * 5, -0.012 - 0.094 * u), q: new THREE.Quaternion().setFromEuler(e), s: s * (0.3 + 0.7 * r() * Math.max(0.3, near)), w: 0.16 + 0.12 * r(), at: 0.72 * r() * (1.3 - near * 0.5) });
    }
    o.frustumCulled = false; o.castShadow = false; return (rimes[key] = o);
  }
  const grow = (o, p) => { const L = o.userData.L; for (let i = 0; i < L.length; i++) { const d = L[i], k = Math.min(1, Math.max(0, (p - d.at) / 0.22)), h = Math.max(0.00001, d.s * k); o.setMatrixAt(i, _m.compose(d.p, d.q, _s.set(d.w * h, h, d.w * h))); } o.instanceMatrix.needsUpdate = true; };
  const rimed = (key, n, s) => ({ prop: () => rimeOn(key + 'L', n, s), tick: (c, t, rig) => { const p = gather(t).p, o = rimeOn(key + 'R', n, s); if (c.prop) grow(c.prop, p); inOther(rig, o, true); grow(o, p); } });
  CH.move('frostnova_ch', () => Object.assign({ take: 0.26, off: true,
    from: { p: [0.19, -0.33, -0.36], q: [0.2, 0.05, 0], f: 'relax' },
    a: { p: [0.17, -0.2, -0.46], q: [0.22, 0.04, 0.12], f: 'relax' }, b: { p: [0.16, -0.21, -0.485], q: [0.17, 0.04, 0.12], f: 'splay' }, c: { p: [0.148, -0.222, -0.505], q: [0.12, 0.05, 0.1], f: 'splay' },
    shake: [0.0008, 0.0016, 0.003], sway: 0.005,
    body: { a: { d: 0.05, p: -0.03, f: 0.01 }, b: { d: 0.085, p: -0.055, f: 0.016 }, c: { d: 0.12, p: -0.08, f: 0.022, s: 0.0005 } } }, rimed('nova', 34, 0.014)));

  // ---- 魂の収穫: the left arm drawn back wide with the edge of the hand to the front, further and higher step by step, the shoulder turned
  // away behind it; let go, it reaps across
  CH.move('harvest_ch', () => ({ take: 0.24, from: { p: [0.26, -0.24, -0.42], q: [0.4, -0.1, -1.4], f: 'relax' },
    a: { p: [0.28, -0.07, -0.43], q: [0.72, -0.25, -1.45], f: 'blade', el: [0.44, -0.24, -0.16] }, b: { p: [0.3, -0.015, -0.385], q: [0.82, -0.36, -1.45], el: [0.46, -0.16, -0.08] }, c: { p: [0.295, 0.035, -0.36], q: [0.92, -0.46, -1.42], el: [0.47, -0.08, -0.02] },
    shake: [0.0008, 0.0016, 0.0032], sway: 0.004,
    body: { a: { y: 0.03, r: -0.006, f: -0.004 }, b: { y: 0.06, r: -0.014, f: -0.014, d: 0.008 }, c: { y: 0.095, r: -0.024, f: -0.026, d: 0.02, s: 0.0005 } } }));

  // ---- 地震: both fists taken up over the head, higher and nearer together step by step, the body stretched up under them and the floor
  // shaking; let go, they come straight down with all of it
  CH.move('quake_ch', () => ({ take: 0.28, off: true, from: { p: [0.24, -0.2, -0.36], q: [0.9, 0.15, -0.7], f: 'fist', el: [0.4, -0.34, -0.16] },
    a: { p: [0.215, -0.01, -0.42], q: [1.25, 0.2, -0.45], f: 'fist', el: [0.4, -0.2, -0.18] }, b: { p: [0.185, 0.075, -0.4], q: [1.4, 0.2, -0.35], el: [0.44, -0.06, -0.12] }, c: { p: [0.13, 0.145, -0.37], q: [1.6, 0.2, -0.22], el: [0.45, 0.08, -0.08] },
    shake: [0.001, 0.0024, 0.005], sway: 0.003,
    body: { a: { d: -0.012, p: 0.016 }, b: { d: -0.024, p: 0.032, f: -0.01 }, c: { d: -0.036, p: 0.05, f: -0.02, s: 0.0014 } } }));
  // (straight down from over the head: the knuckles on the ground at the moment its own blow has them there)
  const downOn = (h, w) => ({ body: [{ t: 0 }, { t: h * 0.35, p: 0.02, d: -0.02 }, { t: h + 0.03, d: 0.1 + 0.014 * w, p: -0.12 - 0.012 * w, f: 0.034 }, { t: 0.42, d: 0.082, p: -0.095, f: 0.022, s: 0.0006 * w }, { t: 0.78 }],
    jolt: [[h, 0.18 + 0.06 * w]], snd: [[0, 'cl', 1], [0.01, 'sw', 0.34 + 0.06 * w, 0.12], [h, 'th', 0.42 + 0.08 * w]] });
  CA.move('quake_go', () => {
    const h = 0.085, w = lvNow() - 1, k = (d) => [
      { t: 0, p: [0.13, 0.145, -0.37], q: [1.6, 0.2, -0.22], f: 'fist', el: [0.45, 0.08, -0.08] },
      { t: h * 0.5 + d, p: [0.13, -0.02, -0.46], q: [0.6, 0.15, -0.35], e: 'i', el: [0.38, -0.12, -0.2] },
      { t: h + d, p: [0.115, -0.265, -0.475], q: [-1.2, 0.1, -0.5], e: 'l', el: [0.33, -0.19, -0.3], on: true },
      { t: h + 0.05 + d, p: [0.115, -0.256, -0.47], e: 'o', s: 0.004 },
      { t: 0.42, p: [0.12, -0.262, -0.47], e: 's', el: [0.33, -0.2, -0.3] },
      { t: 0.78, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return Object.assign({ dur: 0.78, hit: h, both: true, main: k(0), off: k(0.008) }, downOn(h, w));
  });

  // ---- 地割れ: the left arm raised with the hand open over the shoulder, higher and further back step by step, the fingers spreading, the
  // body turned up under it; let go, the palm comes straight down onto the ground ahead
  CH.move('groundpound_ch', () => ({ take: 0.26, from: { p: [0.26, -0.22, -0.38], q: [0.8, 0.1, -0.6], f: 'relax', el: [0.42, -0.34, -0.14] },
    a: { p: [0.235, -0.045, -0.43], q: [1.15, 0.05, 0.0], f: 'relax', el: [0.42, -0.24, -0.16] }, b: { p: [0.25, 0.02, -0.395], q: [1.4, 0.05, 0.05], f: 'flat', el: [0.45, -0.16, -0.1] }, c: { p: [0.243, 0.055, -0.36], q: [1.7, 0.05, 0.1], f: 'splay', el: [0.46, -0.06, -0.02] },
    shake: [0.0008, 0.002, 0.004], sway: 0.003,
    body: { a: { y: 0.02, p: 0.01, d: -0.006 }, b: { y: 0.04, r: -0.012, p: 0.022, d: -0.014, f: -0.008 }, c: { y: 0.062, r: -0.022, p: 0.036, d: -0.022, f: -0.018, s: 0.001 } } }));
  CA.move('groundpound_go', () => {
    const h = 0.085, w = lvNow() - 1;
    return Object.assign({ dur: 0.78, hit: h, main: [
      { t: 0, p: [0.243, 0.055, -0.36], q: [1.7, 0.05, 0.1], f: 'splay', el: [0.46, -0.06, -0.02] },
      { t: h * 0.5, p: [0.19, -0.04, -0.47], q: [0.9, 0.05, 0.1], e: 'i', el: [0.4, -0.14, -0.2] },
      { t: h, p: [0.13, -0.262, -0.5], q: [-0.05, 0.05, 0.08], e: 'l', el: [0.34, -0.2, -0.28], on: true },
      { t: h + 0.05, p: [0.13, -0.256, -0.496], f: 'press', e: 'o', s: 0.004 },
      { t: 0.42, p: [0.135, -0.262, -0.5], e: 's' },
      { t: 0.78, p: 'grip', f: 'grip', e: 's' }] }, downOn(h, w));
  });

  // ---- 絶対零度: both hands raised open beside the head, higher step by step, the cold pouring off them and ice growing over their backs; let go,
  // they are slammed down (castanim_ults.js u_cryo, from there)
  CH.move('ult_cryo_ch', () => Object.assign({ take: 0.3, t2: 0.7, t3: 1.4, off: true, from: { p: [0.22, -0.3, -0.38], q: [0.7, 0.1, -0.3], f: 'relax' },
    a: { p: [0.205, -0.15, -0.46], q: [0.95, 0.12, 0.12], f: 'relax', el: [0.38, -0.36, -0.2] }, b: { p: [0.215, -0.085, -0.435], q: [1.1, 0.12, 0.12], f: 'clawOpen', el: [0.42, -0.28, -0.16] }, c: { p: [0.248, -0.03, -0.42], q: [1.22, 0.02, 0.1], f: 'splay', el: [0.46, -0.2, -0.12] },
    shake: [0.0012, 0.0026, 0.0048], sway: 0.005,
    body: { a: { d: 0.004, p: 0.004 }, b: { d: -0.01, p: 0.016, s: 0.0004 }, c: { d: -0.024, p: 0.032, f: -0.008, s: 0.001 } } }, rimed('cryo', 64, 0.026)));

  // ---- 断罪: the left hand reached up to the lever by the shoulder and closed on it, drawn up against its weight step by step, the whole
  // body behind it; let go, it goes on straining at it until the blades come down
  const LEV = [0.4, 0, -1.57];
  CH.move('ult_execution_ch', () => ({ take: 0.34, t2: 0.7, t3: 1.4, from: { p: [0.2, -0.16, -0.45], q: LEV, f: 'clawOpen' },
    a: { p: [0.2, -0.1, -0.48], q: LEV, f: 'fist', el: [0.36, -0.4, -0.22] }, b: { p: [0.2, -0.058, -0.478], q: [0.5, 0, -1.57], el: [0.39, -0.34, -0.2] }, c: { p: [0.2, -0.012, -0.47], q: [0.62, 0.03, -1.55], el: [0.42, -0.26, -0.18] },
    shake: [0.0007, 0.002, 0.0042], sway: 0.003,
    body: { a: { p: 0.012, d: -0.004 }, b: { p: 0.024, d: -0.012, r: -0.008, s: 0.0004 }, c: { p: 0.036, d: -0.022, r: -0.016, s: 0.0012 } } }));
  CA.move('ult_execution_go', () => {
    const H = A.skm('ult_execution').x_quick ? 1 : 2, w = lvNow() - 1;
    return { dur: H + 0.5, hit: H, both: false, main: [
      { t: 0, p: [0.2, -0.012, -0.47], q: [0.62, 0.03, -1.55], f: 'fist', el: [0.42, -0.26, -0.18] },
      { t: H * 0.4, p: [0.2, -0.03, -0.475], q: [0.52, 0, -1.57], e: 's', s: 0.002 },
      { t: H - 0.18, p: [0.2, -0.002, -0.465], e: 's', s: 0.0034 },
      { t: H, p: [0.19, -0.2, -0.45], q: [0, 0, -1.57], e: 'i' },
      { t: H + 0.07, p: [0.19, -0.205, -0.448], e: 'b', s: 0.003 },
      { t: H + 0.2, e: 'l' },
      { t: H + 0.5, p: 'grip', f: 'grip', e: 's' }],
      body: [{ t: 0 }, { t: H * 0.4, p: 0.028, d: -0.012, s: 0.0006 }, { t: H - 0.16, p: 0.04, d: -0.02, s: 0.0013 }, { t: H + 0.03, p: -0.065, d: 0.05, f: 0.032 }, { t: H + 0.2, p: -0.05, d: 0.036, f: 0.02 }, { t: H + 0.5 }],
      jolt: [[H, 0.18 + 0.04 * w]], snd: [[0, 'cl', 1.2], [H * 0.5, 'cl', 0.8], [H - 0.1, 'sw', 0.4, 0.14]] };
  });

  CA.table({
    shockwave_ch: { m: 'shockwave_ch' }, shockwave_go: { m: 'shockwave_go' }, emp_ch: { m: 'emp_ch' }, frostnova_ch: { m: 'frostnova_ch' }, harvest_ch: { m: 'harvest_ch' },
    quake_ch: { m: 'quake_ch' }, quake_go: { m: 'quake_go' }, groundpound_ch: { m: 'groundpound_ch' }, groundpound_go: { m: 'groundpound_go' },
    ult_cryo_ch: { m: 'ult_cryo_ch' }, ult_execution_ch: { m: 'ult_execution_ch' }, ult_execution_go: { m: 'ult_execution_go' },
  });

  const novaRime = rime(0.9, 3.2), cryoRime = rime(1.4, 6), FANS = Math.acos(0.35), FANG = Math.acos(0.4), longest = (id, bare) => `凍結時間最大${SC.longest(id, bare)}倍`;
  SC.set({
    shockwave: { k: 'charge', loop: 'air', up: { r: R }, spot: fanOf(FANS, 2), go: 'shockwave_go',
      // (the dust of the floor drawn in to the hands from ahead)
      fx: (S, dt) => { every(S, dt, 8 + 34 * S.p, 'a', () => { const f = level(), a = Math.atan2(f.z, f.x) + rnd(-0.9, 0.9), q = ground(a, rnd(1.6, 3.4)); if (!q) return; q.y += rnd(0.1, 1); const to = eyeAt(0, -0.24, 0.5), T = rnd(0.35, 0.5), v = P().vel; FX.norm.spawn(q.x, q.y, q.z, (to.x - q.x) / T + v.x, (to.y - q.y) / T, (to.z - q.z) / T + v.z, T, rnd(0.16, 0.3), 0.03, 0.62, 0.57, 0.49, 0.42, 0, 0.2); }); } },
    emp: { k: 'charge', loop: 'spark', dmg: false, time: true, up: { r: R }, ring,
      fx: (S, dt) => { every(S, dt, 1 + 7 * S.p, 'a', () => { const q = eyeAt(rnd(-0.12, 0.12), -0.24, 0.5), g = ground(rnd(0, 6.283), rnd(0.8, 1.6 + S.p)); if (g) FX.arcBolt(q, g, { col: 0xc0d8ff, w: 0.03, life: 0.07, branches: 0, minSeg: 0.1, rough: 0.28, restrike: 0, k: 0.7 }); }); } },
    frostnova: { k: 'charge', loop: 'ice', dmg: false, time: true, up: { r: R }, ring, say: longest,
      fx: (S, dt) => { novaRime.fx(S); mist(S, dt, -0.26, 0.55, 5 + 14 * S.p); breath(S, dt); }, off: (S) => { novaRime.off(S); emptyOther(); } },
    harvest: { k: 'charge', loop: 'dark', dmg: false, kills: true, up: { r: R }, spot: picked((e, sk, S) => (!e.boss && !e.elite && !(e.hp > e.maxHp * (A.skm(sk.id).x_thresh ? 0.45 : 0.3))) || !!(S.lv >= 3 && A.skm(sk.id).x_named && A.fullB.canName(e))),
      // (what is left of those it would take, drawn off them toward you)
      fx: (S, dt) => { const L = S.foes; if (L && L.length) every(S, dt, 14 + 20 * S.p, 'a', () => { const e = L[(Math.random() * Math.min(L.length, 12)) | 0], q = e.centerPos(), to = P().chestPos().sub(q), l = to.length() || 1; to.multiplyScalar(rnd(2, 4) / l); FX.add.spawn(q.x + rnd(-0.25, 0.25), q.y + rnd(-0.4, 0.5), q.z + rnd(-0.25, 0.25), to.x, to.y + 0.3, to.z, rnd(0.5, 0.9), 0.05, 0.012, 0.36, 0.52, 0.62, 0.7, -0.05, 0.3); });
        every(S, dt, 6 + 16 * S.p, 'b', () => { const q = eyeAt(-rnd(0.3, 0.44), rnd(-0.1, 0.06), 0.45), v = P().vel; FX.norm.spawn(q.x, q.y, q.z, v.x, rnd(-0.1, 0.25), v.z, rnd(0.4, 0.7), 0.05, 0.2, 0.03, 0.035, 0.045, 0.3, -0.1, 1); }); } },
    quake: { k: 'charge', loop: 'stone', up: { r: R }, ring, go: 'quake_go',
      fx: (S, dt) => { every(S, dt, 6 + 40 * S.p, 'a', () => stir(0.8, 1.5 + 4 * S.p, 0, 0.5 + 0.8 * S.p, 0.45)); every(S, dt, 30 * Math.max(0, S.p - 0.25), 'b', () => chip(0.8, 1.5 + 4 * S.p, 0, 1 + S.p)); }, step: (S, lv) => crack(S, lv, 0) },
    groundpound: { k: 'charge', loop: 'stone', up: { r: R }, spot: fanOf(FANG, 0.5), go: 'groundpound_go',
      fx: (S, dt) => { every(S, dt, 5 + 30 * S.p, 'a', () => stir(1, 2 + 4 * S.p, FANG * 0.8, 0.5 + 0.7 * S.p, 0.4)); every(S, dt, 24 * Math.max(0, S.p - 0.25), 'b', () => chip(1, 2 + 4 * S.p, FANG * 0.8, 1 + S.p)); }, step: (S, lv) => crack(S, lv, FANG * 0.7) },
    ult_cryo: { k: 'charge', loop: 'ice', time: true, up: { r: [1, 1, 1] }, ring, say: longest,
      fx: (S, dt) => { cryoRime.fx(S); mist(S, dt, -0.02, 0.5, 10 + 26 * S.p); breath(S, dt); }, off: (S) => { cryoRime.off(S); emptyOther(); } },
    ult_execution: { k: 'charge', loop: 'steel', dmg: false, up: { r: R }, spot: picked(() => true), go: 'ult_execution_go' },
  });

  // ================================================ standing flame, and blood drawn through the air
  // One flame for both: tongues along a root (aRoot), each rising by aOff, its body eaten away toward its tip by a noise that runs up it.
  // aF: across it, up it (0 root, 1 tip), its own number (1 and more: a tongue by itself, thin at its sides), when it comes up (s after the first). uAge under 0: it burns on (the wings)
  const FIRE = [`uniform float uT, uAge, uBeat; attribute vec3 aRoot, aOff; attribute vec4 aF; varying vec4 vF; varying float vDie, vDepth;
    void main() {
      vF = aF; float age = uAge - aF.w, up = uAge < 0.0 ? 1.0 : smoothstep(0.0, 0.16, age) * (0.8 + 0.5 * smoothstep(0.1, 0.8, age));
      vDie = uAge < 0.0 ? 0.0 : smoothstep(0.22, 0.85, age) + step(age, 0.0) * 2.0;
      vec3 p = aRoot + aOff * vec3(1.0, up, up);
      float w = aF.y * aF.y; p.x += sin(uT * 9.0 + aF.z * 11.0 + aF.y * 4.0) * 0.12 * w; p.z += cos(uT * 7.3 + aF.z * 17.0 + aF.y * 3.0) * 0.12 * w;
      if (uAge < 0.0) p.y += uBeat * abs(p.x) * 0.3;
      vec4 mv = modelViewMatrix * vec4(p, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv;
    }`, `uniform float uT, uFogD; varying vec4 vF; varying float vDie, vDepth;
    float h21(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fb(vec2 p) { return vn(p) * 0.55 + vn(p * 2.1 + 3.1) * 0.29 + vn(p * 4.4 + 7.7) * 0.16; }
    void main() {
      float n = fb(vec2(vF.x * 5.0 + vF.z * 17.0, vF.y * 2.2 - uT * 3.4 + vF.z * 5.0)), s = abs(vF.x * 2.0 - 1.0), e = n * 1.7 - 0.18 - vF.y * 0.95 - vDie * 1.1 - step(1.0, vF.z) * (0.12 + s * s * (0.55 + vF.y * 0.5));
      if (e <= 0.0) discard;
      float h = clamp(e, 0.0, 1.0);
      vec3 col = mix(vec3(0.3, 0.035, 0.008), vec3(1.0, 0.3, 0.045), smoothstep(0.03, 0.38, h)); col = mix(col, vec3(1.0, 0.66, 0.24), smoothstep(0.42, 0.95, h));
      gl_FragColor = vec4(col * exp(-uFogD * uFogD * vDepth * vDepth), smoothstep(0.0, 0.22, h) * smoothstep(0.0, mix(0.14, 0.05, step(1.0, vF.z)), vF.y));
    }`];
  const flameMat = (age) => { const u = VX.fireMat().uniforms; return new THREE.ShaderMaterial({ uniforms: { uT: u.uT, uFogD: u.uFogD, uAge: { value: age }, uBeat: { value: 0 } }, vertexShader: FIRE[0], fragmentShader: FIRE[1], transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }); };
  // sheets: [columns, rows, (u, v) => [root, offset], its number, when]
  function flameGeo(sheets) {
    const R0 = [], O = [], F = [], I = []; let k = 0;
    for (const [nu, nv, at, id, w] of sheets) {
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [r, o] = at(i / nu, j / nv); R0.push(...r); O.push(...o); F.push(i / nu, j / nv, id, w || 0); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = k + j * (nu + 1) + i, b = a + nu + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
      k += (nu + 1) * (nv + 1);
    }
    const g = new THREE.BufferGeometry(), at = (n, L, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(L), s));
    at('position', R0, 3); at('aRoot', R0, 3); at('aOff', O, 3); at('aF', F, 4); g.setIndex(I); return g;
  }
  // the wings of 鳳凰: a line of fire from tip to tip, swept back, tall flames rising off it and blown back; its body between them (nose to +z)
  let wingG = null, wingM = null;
  VX.fireWings = function () {
    if (!wingG) {
      const S = [], line = (s, u) => [s * (0.1 + 2.95 * u), -0.3 + 0.75 * u * u, 0.55 - 1.35 * u * u];
      for (const s of [1, -1]) for (const [h, b, o, id] of [[1.45, 0.55, 0.35, 0.13], [1.15, 1.3, 0.2, 0.47], [0.7, 0.2, 0.1, 0.81]]) S.push([18, 7, (u, v) => { const H = h * (0.2 + 0.8 * Math.pow(1 - u, 0.7)); return [line(s, u), [s * o * H * v, H * v, -b * H * v]]; }, id + (s > 0 ? 0 : 0.29)]);
      for (let i = 0; i < 2; i++) S.push([12, 8, (u, v) => { const a = u * 6.283, r = (i ? 0.26 : 0.44) * Math.sin(Math.min(1, 0.18 + v * 1.1) * Math.PI); return [[0, -0.05, 1.0], [Math.cos(a) * r, Math.sin(a) * r + v * 0.35, -v * (i ? 2.2 : 3.0)]]; }, 0.35 + i * 0.3]);
      wingG = flameGeo(S); wingM = flameMat(-1);
    }
    const m = new THREE.Mesh(wingG, wingM); m.frustumCulled = false; m.renderOrder = 8; m.onBeforeRender = () => { wingM.uniforms.uBeat.value = Math.sin(wingM.uniforms.uT.value * 8); }; return m;
  };
  // what of these goes on by itself, with the rest of the world's effects
  const goes = [], up0 = VX.update, clr0 = VX.clear;
  VX.update = function (dt) { const r = up0.apply(VX, arguments); for (let i = goes.length - 1; i >= 0; i--) { let on = false; try { on = goes[i].step(dt); } catch (e) { console.error(e); } if (!on) { const g = goes.splice(i, 1)[0]; if (g.end) g.end(); } } return r; };
  VX.clear = function () { const r = clr0.apply(VX, arguments); for (const g of goes) if (g.end) g.end(); goes.length = 0; return r; };
  // the floor round c gone up in tongues of flame as tall as a man and more, out to r within dur s (煉獄's last blow). The meshes are kept
  const tongues = [];
  const TN = 36, tongueGeo = () => {
    const S = [];
    for (let i = 0; i < TN * 3; i++) { const n = (i / 3) | 0, a = (i % 3) * 1.047 + n, h = 2.5 + 1.2 * Math.sin(n * 7.4), w = 0.95 + 0.25 * Math.sin(n * 4.1); S.push([4, 7, (u, v) => { const x = (u - 0.5) * 2 * w * (1 - v * 0.35); return [[0, 0, 0], [Math.cos(a) * x, v * h, Math.sin(a) * x]]; }, 1 + ((i * 0.377) % 1)]); }
    return flameGeo(S);
  };
  function tongueMesh() {
    let m = tongues.find((x) => !x.visible); if (m) return m;
    m = new THREE.Mesh(tongueGeo(), flameMat(0)); m.frustumCulled = false; m.renderOrder = 8; m.visible = false; tongues.push(m); return m;
  }
  VX.flameBurst = function (c, r, dur) {
    const m = tongueMesh(), g = m.geometry, A0 = g.attributes.aRoot, F = g.attributes.aF, per = 3 * 5 * 8; let t = 0;
    for (let i = 0; i < TN; i++) {
      const an = i * 2.39996, d = Math.max(2.6, r * Math.sqrt((i + 1.5) / (TN + 1))), x = Math.cos(an) * d, z = Math.sin(an) * d, f = G.world.floorBelow(c.x + x, c.y + 1.6, c.z + z);
      const ok = f > -50 && Math.abs(f - c.y) < 4 && G.world.los(V(c.x, c.y + 1.2, c.z), V(c.x + x, f + 1, c.z + z)), w = ok ? VX.novaTime(d, r, dur) + rnd(0, 0.05) : 99;
      for (let k = i * per; k < (i + 1) * per; k++) { A0.setXYZ(k, x, ok ? f - c.y : 0, z); F.setW(k, w); }
    }
    A0.needsUpdate = F.needsUpdate = true; m.position.copy(c); m.visible = true; m.material.uniforms.uAge.value = 0; G.renderer && (m.parent || FX.add.pts.parent.add(m));
    goes.push({ step(dt) { t += dt; m.material.uniforms.uAge.value = t; return t < dur + 1; }, end() { m.visible = false; if (m.parent) m.parent.remove(m); } });
  };
  // blood torn out of each of those places and drawn through the air to someone's hands, for dur s (血の雨's last blow)
  VX.bloodDraw = function (from, follow, dur) {
    let t = 0;
    goes.push({ step(dt) {
      t += dt; const me = follow === P(), to = me ? P().eyePos().addScaledVector(P().forward(), 0.6).add(V(0, -0.24, 0)) : follow.pos.clone().add(V(0, 1.15, 0));
      for (const q of from) for (let i = 0; i < 5; i++) {
        if (Math.random() < 0.45) continue;
        const T = rnd(0.3, 0.6), k = 1 / T, s = V(q.x + rnd(-0.35, 0.35), q.y + rnd(-0.8, 0.6), q.z + rnd(-0.35, 0.35)), g = rnd(9, 17), vx = (to.x - s.x) * k, vy = (to.y - s.y) * k + g * T * 0.5, vz = (to.z - s.z) * k;
        if (i < 1) FX.norm.spawn(s.x, s.y, s.z, vx, vy, vz, T, 0.1, 0.16, 0.13, 0.006, 0.006, 0.42, g, 0);
        else FX.drops.spawn(s.x, s.y, s.z, vx, vy, vz, T * 1.25, rnd(0.012, 0.035), 0.16, 0.006, 0.008, g, 0, rnd(0.015, 0.035));
      }
      return t < dur;
    } });
  };
  // (made and drawn once before they are wanted: warmup.js)
  const kit0 = SC.kitObj;
  SC.kitObj = function () { const g = kit0.apply(SC, arguments); g.add(VX.fireWings()); return g; };

  // ================================================ the last blows
  // what goes on round you (ultimates.js A.auras) of the ultimate `id`, once its own first 0.6 s are over; null when there is none
  const auraOf = (id) => A.auras.find((a) => a.sk === id && a.t > 0.05 && !(G.game.time - (a.at === undefined ? -9 : a.at) < 0.6)) || null;
  const restOf = (id) => () => { const a = auraOf(id); return a ? a.t : 0; };
  const spend = (a) => { VX.auraEnd(a); if (a.mt) a.mt.end(); const i = A.auras.indexOf(a); if (i >= 0) A.auras.splice(i, 1); return a.dps * a.t; };
  // (the same blow as its ticks deal, all that was left of them at once)
  const blow = (a) => ({ src: 'skill', ult: true, proc: true, sk: a.sk, burn: !!a.burn });

  // ---- 煉獄: the fire round you scooped up in both hands and thrown up: all of it goes up at once, out to where it burned
  function infernoEnd() {
    const a = auraOf('ult_inferno'); if (!a) return;
    const dmg = spend(a), p = P(); C.untemp('ult_inferno_heal'); CA.play('ult_inferno_end');
    A.task(() => {
      if (p.dead) return;
      const c = p.pos.clone(), dur = 0.32, info = blow(a);
      VX.nova(c, a.r, dur, { style: 'fire' }); G.sfx.explosion(c, 1.3); if (G.sfx.fire) G.sfx.fire(c, true); p.addShake(0.45);
      VX.flameBurst(c, a.r, dur);   // (the flames standing up out of the floor as its front goes over it)
      for (let i = 0; i < 5; i++) { const q = ground(i * 1.257 + rnd(0, 1), a.r * rnd(0.35, 0.8)); if (q) FX.fireBurst(q, 1.4); }
      A.radial(c, a.r, dur, (e) => C.damageEnemy(e, dmg, info));
      if (a.onEnd) a.onEnd();   // (大爆炎: it goes up at its end, whenever that is)
    }, 0.17);
  }
  // ---- 血の雨: the hands sunk into the air ahead and wrenched in to the breast: what it would still have drawn, out of all of them at once
  function bloodEnd() {
    const a = auraOf('ult_bloodstorm'); if (!a) return;
    const dmg = spend(a), p = P(); CA.play('ult_bloodstorm_end');
    A.task(() => {
      if (p.dead) return;
      const c = p.pos.clone(), info = blow(a), from = []; let dealt = 0;
      VX.area(c, a.r, 'blood', 0.7, { fadeIn: 0.05 }); G.sfx.magic(c, 'dark'); G.sfx.whoosh(0.7, 0.5); p.addShake(0.3);
      for (const e of G.enemies.inRadius(c, a.r)) {
        if (!e.alive || e.ally) continue;
        const q = e.centerPos(), d = C.damageEnemy(e, dmg, info) || 0; dealt += d; if (d > 0 && from.length < 10) from.push(q);
      }
      if (from.length) VX.bloodDraw(from, p, 0.42);
      if (dealt) { const room = p.stats.maxHp - p.hp, h = C.leech(dealt * a.ls, false, a.big); if (a.over && h > room) C.timedShield(h - room, 8, 120); }
    }, 0.2);
  }
  // ---- 鳳凰: the coat of fire thrown off with both arms: a mass of flame with its wings out goes the way you look and burns what it passes,
  // once each. The life it would have given back is spent with it
  const PHX = { sp: 26, r: 3, life: 1.15, wind: 0.2 }, NONE = { has: () => true, add() {} };   // (NONE: the shot itself strikes nobody - what passes near it is burned below)
  function phoenixEnd() {
    const a = auraOf('ult_phoenix'); if (!a) return;
    const dmg = spend(a), p = P(); C.untemp('ult_phoenix'); p.phoenixFull = false; CA.play('ult_phoenix_end');
    A.task(() => {
      if (p.dead) return;
      const from = p.chestPos(), aim = A.aim(PHX.sp * PHX.life, true), dir = aim.e ? aim.e.centerPos().sub(from).normalize() : p.forward();
      if (!aim.e && dir.y < -0.03) { dir.y = -0.03; dir.normalize(); }   // (looking down at the floor ahead sends it along the floor)
      const pr = C.spawnProjectile({ kind: 'phoenix', pos: from.clone().addScaledVector(dir, 0.9), vel: dir.clone().multiplyScalar(PHX.sp), owner: 'player', dmg: 0, radius: 0.4, pierce: 999, life: PHX.life, hit: NONE, info: blow(a) });
      if (!pr) return;
      const hit = new Set(), info = blow(a), last = from.clone();
      VX.nova(p.pos.clone(), 3.5, 0.25, { style: 'fire', dome: false }); G.sfx.whoosh(0.9, 0.5); if (G.sfx.fire) G.sfx.fire(from, true); p.addShake(0.35);
      A.flow(() => {
        const on = C.projectiles.includes(pr), c = pr.pos, mid = last.clone().add(c).multiplyScalar(0.5), rr = PHX.r + last.distanceTo(c) * 0.5;
        for (const e of G.enemies.inRadius(mid, rr)) {
          if (!e.alive || e.ally || hit.has(e) || !(G.world.los(mid, e.centerPos()) || G.world.los(from, e.centerPos()))) continue;
          hit.add(e); FX.fireBurst(e.pos.clone(), 0.8); C.damageEnemy(e, dmg, Object.assign({ knock: 6, dir: dir.clone().setY(0.25) }, info));
        }
        last.copy(c);
        if (!on) { FX.explosion(c.clone(), 3, 0xff7a28, { decal: false, noRing: true }); G.sfx.explosion(c, 0.8); }
        return on;
      });
    }, PHX.wind);
  }

  // ---- 弔いの鐘: it tolls as it goes off, and once more each time its key is pressed, until it has tolled as often as it can or its time
  // (A.BELL_T s from the first) is up. No sooner after the last toll than `gap`; a press a little early is kept for it
  const bellNow = (sk) => { const b = A.bell; return b && b.sk === sk.id && b.left > 0 && b.area === G.game.area && G.game.time < b.until ? b : null; };
  const bellWait = (b) => Math.max(b.gap, b.left === b.n - 1 ? 0.6 : 0) - (G.game.time - b.at);
  function bellRing(b) {
    const now = G.game.time; b.left--; b.at = now; b.want = false;
    if (!b.left) { const sk = P().skills.find((q) => q && q.id === b.sk); if (sk) SC.early(sk, b.until - now); }   // (早上がり: the last toll rung before its time is up)
    A.bellPlan = { n: 1, gap: b.gap, last: !b.left };
    VX.bell(P(), b.left ? b.until - now : 1.5, [0]); CA.play('ult_bell'); A.task(b.ring, 0, b.sk);
  }
  function bellEnd(sk) {
    const b = bellNow(sk); if (!b || b.want) return;
    const w = bellWait(b);
    if (w <= 0) bellRing(b);
    else if (w < 0.3) { b.want = true; A.flow(() => { if (A.bell !== b || !b.want || P().dead) return false; if (bellWait(b) > 0) return true; bellRing(b); return false; }, b.sk); }
    else { G.sfx.ui('deny'); G.ui.abilityDeny(sk); }
  }
  const bellLeft = (sk) => { const b = bellNow(sk); return b ? { n: b.left, of: b.n, t: (b.until - G.game.time) / A.BELL_T } : null; };

  // ---- the arms of them
  // 煉獄: both hands down and open, brought up under the fire and flung high and apart, the body rising with them
  CA.move('ult_inferno_end', () => {
    const h = 0.17, k = (d) => [
      { t: 0, p: [0.27, -0.2, -0.46], q: [-0.2, -0.37, -0.07], f: 'relax' },
      { t: 0.085 + d, p: [0.13, -0.33, -0.42], q: [-0.1, 0.1, -2.9], f: 'cup', e: 'o' },
      { t: h + d, p: [0.23, -0.09, -0.52], q: [0.55, -0.25, -2.9], f: 'relax', e: 'i', el: [0.46, -0.42, -0.3], on: true },
      { t: h + 0.07 + d, p: [0.33, -0.05, -0.54], q: [0.7, -0.45, -2.9], f: 'splay', e: 'o', el: [0.56, -0.42, -0.3], s: 0.003 },
      { t: 0.5, p: [0.345, -0.075, -0.53], e: 'l', el: [0.56, -0.44, -0.3], s: 0.0018 },
      { t: 1.05, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.05, hit: h, both: true, main: k(0), off: k(0.01),
      body: [{ t: 0 }, { t: 0.09, d: 0.075, p: -0.05, f: 0.01 }, { t: h + 0.06, d: -0.03, p: 0.05, f: -0.02 }, { t: 0.62, d: -0.02, p: 0.032, s: 0.0008 }, { t: 1.05 }],
      jolt: [[h, 0.2]], snd: [[0, 'cl', 1.1], [0.09, 'sw', 0.5, 0.2], [0.66, 'cl', 0.8]] };
  });
  // 血の雨: both hands thrown out wide, the fingers hooked into it, and wrenched in together against the breast, clenched and shaking
  CA.move('ult_bloodstorm_end', () => {
    const h = 0.2, k = (d) => [
      { t: 0, p: [0.18, -0.27, -0.4], q: [0.6, 0.05, -0.6], f: 'relax' },
      { t: 0.1 + d, p: [0.29, -0.11, -0.5], q: [0.8, -0.35, -0.2], f: 'clawOpen', e: 'o' },
      { t: 0.135 + d, p: [0.285, -0.115, -0.495], q: [0.85, -0.2, -0.5], f: 'claw', e: 'l' },
      { t: h + d, p: [0.075, -0.17, -0.4], q: [1.2, 0.35, -0.35], f: 'fist', e: 'i', on: true },
      { t: h + 0.07 + d, p: [0.068, -0.178, -0.39], e: 'b', s: 0.005 },
      { t: 0.72, p: [0.07, -0.18, -0.392], e: 'l', s: 0.0036 },
      { t: 1.1, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.1, hit: h, both: true, main: k(0), off: k(0.012),
      body: [{ t: 0 }, { t: 0.11, f: 0.045, p: 0.008 }, { t: h + 0.03, f: -0.05, d: 0.035, p: -0.02 }, { t: 0.72, f: -0.03, d: 0.03, p: -0.014, s: 0.0018 }, { t: 1.1 }],
      jolt: [[h, 0.18]], snd: [[0, 'cl', 1], [0.03, 'sw', 0.25, 0.12], [0.14, 'sw', 0.45, 0.14], [h, 'cl', 1.6], [0.75, 'cl', 0.8]] };
  });
  // 鳳凰: both arms swept up and back like wings, and beaten forward and down together with the whole body behind them
  CA.move('ult_phoenix_end', () => {
    const h = PHX.wind, k = (d) => [
      { t: 0, p: [0.24, -0.26, -0.4], q: [0.6, -0.1, -0.2], f: 'relax' },
      { t: 0.1 + d, p: [0.34, 0.03, -0.34], q: [1.35, -0.4, -0.3], f: 'splay', e: 'o', el: [0.5, -0.1, -0.02] },
      { t: h + d, p: [0.15, -0.09, -0.56], q: [0.72, -0.1, -0.1], e: 'i', on: true },
      { t: h + 0.08 + d, p: [0.13, -0.2, -0.56], q: [0.25, 0.0, 0.0], e: 'o', s: 0.003 },
      { t: 0.6, p: [0.135, -0.215, -0.55], f: 'relax', e: 'l', s: 0.0015 },
      { t: 1.0, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.0, hit: h, both: true, main: k(0), off: k(0.01),
      body: [{ t: 0 }, { t: 0.11, d: -0.03, p: 0.045, f: -0.035 }, { t: h + 0.05, d: 0.04, p: -0.05, f: 0.08 }, { t: 0.6, d: 0.025, p: -0.03, f: 0.05 }, { t: 1.0 }],
      jolt: [[h, 0.2]], snd: [[0, 'cl', 1.1], [0.02, 'sw', 0.3, 0.14], [0.13, 'sw', 0.6, 0.2], [0.65, 'cl', 0.8]] };
  });
  // 弔いの鐘: the bell's rope caught high at the left and hauled down hard, the body's weight on it; the last toll the hardest. It is let go
  // and runs up out of the hand as the bell swings back
  let cord = null;
  function heldCord() {
    if (cord) return cord;
    cord = new THREE.Group(); const m = mk('cord', { color: 0x7d6a4c, roughness: 0.95 }), pt = new THREE.Vector3();
    for (let i = 0; i < 3; i++) {
      class Lay extends THREE.Curve { getPoint(u, o) { const a = u * 60 + i * 2.094; return (o || pt.clone()).set(Math.cos(a) * 0.0062, -0.34 + u * 1.7, Math.sin(a) * 0.0062); } }
      cord.add(new THREE.Mesh(new THREE.TubeGeometry(new Lay(), 260, 0.0064, 5, false), m));
    }
    const tail = new THREE.Mesh((G.Props && G.Props.PG && G.Props.PG.sph) || new THREE.SphereGeometry(1, 10, 8), m); tail.scale.set(0.017, 0.022, 0.017); tail.position.y = -0.345; cord.add(tail);
    return quiet(cord);
  }
  const GRIP = new THREE.Vector3(0.008, -0.052, -0.076), UPV = new THREE.Vector3(0, 1, 0), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
  CA.move('u_bell', () => {
    const pl = A.bellPlan || {}, w = pl.last ? 1.35 : 1, h = 0.09, OFF = 0.4, FG = KIT.gripFist();
    const T = [0.3, 0.2, -0.26], B = [0.19, -0.12 - 0.03 * w, -0.44], EL = [0.42, -0.02, -0.18];
    return { dur: 0.86, hit: h, both: false, prop: heldCord, main: [
      { t: 0, p: T, q: [1.5, 0, -1.57], f: FG, el: EL },
      { t: h, p: B, q: [0.4, 0, -1.57], e: 'i', on: true },
      { t: h + 0.07, p: [B[0], B[1] - 0.012 * w, B[2]], e: 'b', s: 0.0025 * w },
      { t: 0.3, p: [B[0], B[1] + 0.012, B[2]], e: 's', s: 0.0012 },
      { t: OFF, p: [B[0] + 0.01, B[1] + 0.055, B[2]], q: [0.55, 0, -1.5], e: 's' },
      { t: OFF + 0.06, f: 'release', e: 'o' },
      { t: 0.86, p: 'grip', f: 'grip', e: 's' }],
      tick: (c, t) => {
        const o = c.prop; if (!o || !o.parent) return; const up = Math.max(0, t - OFF); o.visible = up < 0.25; if (!o.visible) return;
        // (it hangs straight up from the hand to the bell over you, whatever way the wrist is turned)
        const hd = o.parent, root = hd.parent; hd.updateWorldMatrix(true, false); void root;
        _c.copy(GRIP).applyMatrix4(hd.matrixWorld); _d.copy(_c).addScaledVector(UPV, 0.1).add(_a.set(0.01, 0, 0.012)); hd.worldToLocal(_d).sub(GRIP).normalize();
        o.quaternion.copy(_q.setFromUnitVectors(UPV, _d)); o.position.copy(GRIP).addScaledVector(_d, up * up * 22);
      },
      body: [{ t: 0, p: 0.03, d: -0.01 }, { t: h + 0.03, p: -0.032 * w, d: 0.026 * w, f: 0.012 * w }, { t: 0.32, p: -0.01, d: 0.01 }, { t: OFF + 0.05, p: 0.008 }, { t: 0.86 }],
      jolt: [[h, 0.12 * w]], snd: [[0, 'cl', 1.2], [0.02, 'sw', 0.22 * w, 0.12], [OFF, 'cl', 0.8]] };
  });
  CA.table({ ult_inferno_end: { m: 'ult_inferno_end' }, ult_bloodstorm_end: { m: 'ult_bloodstorm_end' }, ult_phoenix_end: { m: 'ult_phoenix_end' }, ult_bell: { m: 'u_bell' } });
  SC.set({
    ult_inferno: { k: 'finish', on: () => !!auraOf('ult_inferno'), rest: restOf('ult_inferno'), end: infernoEnd, say: '残り時間分のダメージを一度に与える' },
    ult_bloodstorm: { k: 'finish', on: () => !!auraOf('ult_bloodstorm'), rest: restOf('ult_bloodstorm'), end: bloodEnd, say: '残り時間分を一度に吸い上げる' },
    ult_phoenix: { k: 'finish', on: () => !!auraOf('ult_phoenix'), rest: restOf('ult_phoenix'), end: phoenixEnd, say: '残り時間分の炎を前方へ放つ。復活は失う' },
    ult_bell: { k: 'finish', on: (sk) => !!bellNow(sk), end: bellEnd, left: bellLeft, say: () => `${A.BELL_T}秒以内に残りの鐘を鳴らす` },
  });
})();
