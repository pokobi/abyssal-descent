'use strict';
// The people of the rooms and of the road (areas.js, rooms2.js, pawn.js, casino.js): each a person of his own, on the bones the
// mercenaries walk on (mercfigs.js) and made with their tools. This file: what they have in common, and those who keep a room;
// keepfolk.js: those met in an encounter.
//   KF.model(type, o) -> what a room puts where an foe's body stood: { group, animate({ t }), turns, act(n) } - it works at its trade with its
//     own hands, looks up at who comes near and greets them ('greet'), and has a small thing to do when a deal is made ('deal').
//     o: { yaw: the way it faces, turn: how far to each side of that it turns itself (0: seated; undefined: all the way round) }
//   KF.prep(type): the same shapes made a little at a time (a generator), so that they are there when the room is entered
// The shapes of one person are made once and kept while his room stands (KF.sweep); nothing here gives off light.
(function () {
  const U = G.U, MF = G.MercFigs, KF = (G.KeepFigs = {}); if (!MF || !MF.T) return;
  const T0 = MF.T, { V3, ss, mix, lin, nz, nz2, MATS, carveG, dye, WHITE, thigh, shin, bootD, GRIP, add, sub, sc, nrm, cross, pose, Figure, KIT, steelDye, woodDye, ring, hug, BODY, build, drawn, settle } = T0;
  // (dry: a kit gone through for what is not a shape - how it stands, moves, what cloth hangs on it - its shapes having come from keepwork.js)
  let DRY = false; const NIL = { attributes: {}, clone: () => NIL, applyMatrix4: () => NIL, translate: () => NIL, rotateX: () => NIL, rotateY: () => NIL, rotateZ: () => NIL, dispose() {} }, wet = (f) => function () { return DRY ? NIL : f.apply(this, arguments); };
  const [tone, put, along, box, cyl, ball, lathe, tube, strap, plate, buckle, rivet, tint, cat, mirror, handG, loft] = ['tone', 'put', 'along', 'box', 'cyl', 'ball', 'lathe', 'tube', 'strap', 'plate', 'buckle', 'rivet', 'tint', 'cat', 'mirror', 'handG', 'loft'].map((n) => wet(T0[n]));
  const onto = (fn, p) => (DRY ? { p: V3(), n: V3(0, 1, 0) } : T0.onto(fn, p)), lids = (K, P, sk) => { if (!DRY) T0.lids(K, P, sk); };
  const PI = Math.PI, hyp = Math.hypot, S = () => G.GFX.S;
  const MAKE = (KF.MAKE = {}); // type -> the function that makes its kit

  // ==== a kit, made in steps ========================================================================================================
  // K.on(bone, surface, ...shapes): there and then; K.both(bone, ...): made for the left and mirrored to the right ('ha1' -> 'ha0');
  // K.cut(bone, surface, fn, lo, hi, cell, col, o): carved in its turn (o.both, o.right: mirrored; o.same: the key under which its white
  // shape is shared by everyone); K.later(function*): anything else that takes a while
  const blank = () => ({ bones: {}, cloths: [], shares: [], flat: true, wepIn: 0 });
  function* make(type) {
    const parts = {}, jobs = [], K = blank();
    K.on = (bone, surf, ...gs) => { const b = parts[bone] || (parts[bone] = {}); (b[surf] || (b[surf] = [])).push(...gs.filter(Boolean)); };
    K.both = (bone, surf, ...gs) => { for (const g of gs) { K.on(bone + '1', surf, g); K.on(bone + '0', surf, mirror(g)); } };
    K.later = (fn) => jobs.push(fn);
    K.cut = (bone, surf, fn, lo, hi, cell, col, o) => { o = o || {}; K.later(function* () {
      let g; if (o.same) { let w = SAME[o.same]; if (!w) w = SAME[o.same] = yield* carveG(fn, lo, hi, cell, WHITE, o); g = tint(w, col); } else g = yield* carveG(fn, lo, hi, cell, col, o);
      if (o.put) o.put(g); if (o.both) { K.on(bone + '1', surf, g); K.on(bone + '0', surf, mirror(g)); } else K.on(bone, surf, o.right ? mirror(g) : g);
    }); };
    MAKE[type](K); if (K.build) K.build.id = 'keep_' + type; yield;
    for (const j of jobs) { yield* j(); yield; }
    for (const b in parts) { const o = (K.bones[b] = {}); for (const q in parts[b]) { o[q] = drawn(K, b, cat(parts[b][q])); finish(K, b, q, o[q]); } yield; }
    return ready(type, K);
  }
  // The lamp of a room hangs over its keeper, a metre from his head, and falls on it some three times as strong as on his boots: what is
  // higher is dyed darker for it, so that a face keeps its colours under it (K.even: he stands under none). high: how high a point of a bone is as he stands (or sits)
  const LAMP = 0.46, GRAIN = 12, high = (K, b, y) => { const h = K.P.idle.y; switch (b.replace(/[01]$/, '')) { case 'head': return h + 0.7 + y; case 'chest': return h + 0.12 + y; case 'sh': return h + 0.58 + y; case 'el': return h + 0.26; case 'ha': return h + 0.2; case 'kn': return h - 0.42 + y; case 'ft': return 0.1; case 'wep': return h + 0.42; case 'off': return K.hold ? h + 0.42 : y; default: return h + y; } };
  const lamp = (K, Y) => { if (K.even) return 0.95; const d = 2.6 / (K.size || 1) - Y; return Math.min(1, (K.lamp || LAMP) * Math.pow((d * d + 0.36) / 1.08, 0.6)); };
  // (cloth is laid on finer than on the mercenaries: one stands before these and talks. Bare hands, held out into the light, are darkened more)
  function finish(K, b, q, g) {
    if (b === 'head' && K.skull) bend(K, g);
    const P = g.attributes.position.array, C = g.attributes.color.array, m = q === 'skin' && !K.even && /^(el|ha)/.test(b) ? 0.72 : 1; for (let i = 0; i < P.length; i += 3) { const f = lamp(K, high(K, b, P[i + 1])) * m; C[i] *= f; C[i + 1] *= f; C[i + 2] *= f; }
    if (q !== 'cloth') return; const N = g.attributes.normal.array, U2 = g.attributes.uv.array; for (let i = 0, j = 0; i < P.length; i += 3, j += 2) { const ax = Math.abs(N[i]), ay = Math.abs(N[i + 1]), az = Math.abs(N[i + 2]), v = ay > ax && ay > az; U2[j] = (v || az >= ax ? P[i] : P[i + 2]) * GRAIN; U2[j + 1] = (v ? P[i + 2] : P[i + 1]) * GRAIN; }
  }
  function ready(type, K) {
    delete K.on; delete K.both; delete K.cut; delete K.later; if (K.build) K.build.id = 'keep_' + type; settle(type, K);
    if (!K.P.blow) K.P.blow = [[[0, null], [1, null]]]; for (const n of ['ready', 'run']) if (!K.P[n]) K.P[n] = K.P.idle; if (K.P.rest === undefined) K.P.rest = null;
    if (!K.mind) K.mind = mind;
    const eb = (K.elb || 1) * (K.build ? 0.72 : 1); if (eb !== 1) for (const p of new Set([K.P.idle, K.P.ready, K.P.run])) for (const e of ['re', 'le']) p[e] = [p[e][0] * eb, p[e][1], p[e][2]]; // (K.elb: how far out he carries his elbows)
    if (K.skull) { const W = bent(K.skull); for (const d of K.cloths) if (d.bone === 'head') { const t = d.top; d.top = (u) => W(...t(u)); } } // (what hangs from the head hangs from where it is now)
    for (const d of K.cloths) { const c0 = d.col, o = d.over ? K.cloths[d.over.of] : d; if (d.mat === 'cloth') d.grain = GRAIN; d.col = (u, v) => { const c = c0(u, v), f = lamp(K, high(K, o.bone, o.top(0.5)[1] - (d.over ? (d.over.r0 || 0) / o.m * o.len(0.5) : 0) - v * d.len(0.5))); return [c[0] * f, c[1] * f, c[2] * f]; }; }
    late(type); return (KIT[type] = K);
  }
  const SAME = {};
  KF.prep = function* (type) { return KIT[type] || (MAKE[type] ? yield* make(type) : null); };
  KF.kitOf = (type) => { if (KIT[type]) return KIT[type]; const q = JOBS[type] || make(type); let r; do r = q.next(); while (!r.done); delete JOBS[type]; return r.value; };
  KF.build = (type) => { KF.kitOf(type); return new Figure(type); };

  // ==== made ahead, and put into a room =============================================================================================
  // One person is some four seconds' work. It is done beside the game by a worker (keepwork.js, the same files over there), for those who may
  // be met behind the next gates (KF.ahead) as well as for those who are wanted now (KF.want(list, true)); where no worker can be had,
  // a little of it in each frame (KF.pump). A room opened before its people are ready waits for them behind its black (KF.warm), not for
  // ever: who is late then steps in when he is ready.
  const JOBS = {}, QUE = [], WAIT = new Set(); let W1 = null, busy = null, noW = typeof Worker === 'undefined', idle = 0;
  KF.pack = function (type) { // (in the worker: a kit's shapes as plain arrays)
    const K = KF.kitOf(type), out = {}, move = []; delete KIT[type];
    for (const b in K.bones) { out[b] = {}; for (const q in K.bones[b]) { const g = K.bones[b][q], A = g.attributes, r = (out[b][q] = { p: A.position.array, n: A.normal.array, u: A.uv.array, c: A.color.array, i: g.index.array }); for (const k in r) move.push(r[k].buffer); } } return [out, move];
  };
  KF.unpack = unpack; function unpack(type, B) {
    const K = blank(), no = () => {}; K.on = K.both = K.cut = K.later = no; DRY = true; try { MAKE[type](K); } finally { DRY = false; }
    for (const b in B) { K.bones[b] = {}; for (const q in B[b]) { const r = B[b][q], g = (K.bones[b][q] = new THREE.BufferGeometry()); for (const [k, a, n] of [['position', 'p', 3], ['normal', 'n', 3], ['uv', 'u', 2], ['color', 'c', 3]]) g.setAttribute(k, new THREE.BufferAttribute(r[a], n)); g.setIndex(new THREE.BufferAttribute(r.i, 1)); } }
    return ready(type, K);
  }
  function hire() {
    if (W1 || noW) return W1; const me = [...document.scripts].map((s) => s.src), th = me.find((s) => /three(\.min)?\.js/.test(s)), at = me.find((s) => /js\/keepfigs\.js/.test(s)); if (!th || !at) { noW = true; return null; }
    try { W1 = new Worker(at.replace('keepfigs.js', 'keepwork.js') + (at.includes('?') ? '&' : '?') + 'three=' + encodeURIComponent(th)); } catch (e) { noW = true; return null; }
    W1.onmessage = (e) => { const { t, parts, err } = e.data; busy = null; if (err) { console.warn('keeper', t, err); lose(); } else if (!KIT[t]) { try { unpack(t, parts); } catch (x) { console.warn('keeper', t, x); KF.kitOf(t); } } send(); };
    W1.onerror = (e) => { if (e.preventDefault) e.preventDefault(); console.warn('keeper worker', e.message); lose(); }; return W1;
  }
  const lose = () => { if (W1) W1.terminate(); W1 = null; noW = true; if (busy && !KIT[busy]) QUE.unshift(busy); busy = null; };
  function send() { while (QUE.length && KIT[QUE[0]]) QUE.shift(); if (busy || !QUE.length || noW) return; const w = hire(); if (w) { busy = QUE.shift(); idle = 0; w.postMessage(busy); } }
  KF.want = function (list, now) { for (const t of now ? list.slice().reverse() : list) { if (!MAKE[t] || KIT[t] || busy === t) continue; const i = QUE.indexOf(t); if (i >= 0) { if (!now) continue; QUE.splice(i, 1); } if (now) QUE.unshift(t); else QUE.push(t); } send(); };
  KF.pump = function (ms) { const e = performance.now() + ms; while (noW && QUE.length && performance.now() < e) { const t = QUE[0], q = KIT[t] ? null : JOBS[t] || (JOBS[t] = make(t)); let r = null; try { r = q && q.next(); } catch (x) { console.warn('keeper', t, x); } if (!r || r.done) { delete JOBS[t]; QUE.shift(); } } };
  // who may be met next: read off the gates to come, as they will be drawn (areas.js)
  const ROOM = { shop: ['pawn'], alchemy: ['alch'], bank: ['bank'], auction: ['auction'], offering: ['offering'], casino: ['dealer'], forge: ['forge'] };
  KF.ahead = function () { const GM = G.game, AR = G.Areas, out = []; if (!GM || !GM.run) return out; try { for (const k of AR.rollGates(GM.area + 1)) out.push(...(k === 'event' ? AR.folkOf(GM.area + 1, AR.folkN()).map((e) => e.id) : ROOM[k] || [])); } catch (e) { /* met when they are met */ } return out; };
  let W0 = null, at0 = 0;
  // each frame of the game (areas.js AR.update)
  KF.tick = function (dt) {
    const w = G.world; if (w !== W0) { W0 = w; at0 = 0; for (const m of WAIT) if (m.world && m.world !== w) WAIT.delete(m); }
    const a = at0; at0 += dt; if (a < 5 && at0 >= 5) { const L = KF.ahead(); keep(L); KF.want(L); }
    if (QUE.length && noW) KF.pump(dt < 0.02 ? 3 : 1); if (W1 && !busy && !QUE.length && (idle += dt) > 20) { W1.terminate(); W1 = null; }
    if (w && w.keepers) for (const m of w.keepers) m.animate({ t: G.game.time });
  };
  // (the shapes of those met longest ago, or made ahead and never met, are let go of; what the card held of them went with their room)
  const LAST = [], late = (t) => { const i = LAST.indexOf(t); if (i >= 0) LAST.splice(i, 1); LAST.push(t); }, keep = (L) => { const w = G.world, here = new Set(L); for (const m of (w && w.keepers) || []) here.add(m.type); for (const i of (w && w.interactables) || []) if (i.model && i.model.type) here.add(i.model.type); const old = LAST.filter((t) => KIT[t] && !here.has(t)); while (old.length > 5) { const t = old.shift(); delete KIT[t]; LAST.splice(LAST.indexOf(t), 1); } };
  KF.needed = () => [...WAIT].filter((m) => !m.fig);
  KF.warm = async function (most) { const e = performance.now() + (most || 9000); KF.want(KF.needed().map((m) => m.type), true); while (performance.now() < e && KF.needed().some((m) => !KIT[m.type])) { if (noW) KF.pump(14); await new Promise((r) => setTimeout(r, noW ? 0 : 20)); } for (const m of KF.needed()) m.fit(); };

  // one who is not all there: seen through, more at the middle than at the edges, and gone toward the ground (K.ghost: from y1 down to y0;
  // solid: the bones that carry what is of this world). First the depth of it alone, then its colour once.
  const DIM = {}; let PRE = null;
  function dim(type, y0, y1) {
    if (DIM[type]) return DIM[type]; const m = new THREE.MeshStandardMaterial({ color: 0xc4d6e0, vertexColors: true, roughness: 0.9, transparent: true, depthWrite: false, emissive: 0x3c4e5a, emissiveIntensity: 0.35 }), at = (m.userData.at = { value: new THREE.Vector3(0, y0, y1) }); m.name = 'keep_ghost';
    m.onBeforeCompile = (q) => { q.uniforms.gAt = at; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying float vGy;').replace('#include <project_vertex>', '#include <project_vertex>\nvGy = (modelMatrix * vec4(transformed, 1.0)).y;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGy;\nuniform vec3 gAt;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n{ float gE = 1.0 - abs(dot(normalize(vViewPosition), normalize(vNormal))); gl_FragColor.a *= mix(0.42, 0.95, gE * gE) * smoothstep(gAt.y, gAt.z, vGy - gAt.x); }'); };
    m.customProgramCacheKey = () => 'keep_ghost'; return (DIM[type] = m);
  }
  const pre = () => PRE || (PRE = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.FrontSide }));
  function fade(f, type, H) {
    const g = f.K.ghost, m = dim(type, g.y0, g.y1), keep = new Set((g.solid || []).map((n) => f.N[n])), L = []; f.group.traverse((o) => { if (!o.isMesh) return; for (let p = o; p; p = p.parent) if (keep.has(p)) return; L.push(o); });
    for (const o of L) { const d = new THREE.Mesh(o.geometry, pre()); d.renderOrder = 2; d.frustumCulled = o.frustumCulled; o.material = m; o.castShadow = false; o.renderOrder = 3; o.add(d); } f.floor = () => { m.userData.at.value.x = H.getWorldPosition(_g).y; };
  }
  const _g = V3();
  // (their shader, made with the mercenaries' own: mercfigs.js MF.warmKit)
  KF.warmKit = (put1, b) => { put1(b, pre()); put1(b, dim('warm', 0, 1)); };

  KF.model = function (type, o) {
    o = o || {}; const H = new THREE.Group(), M = { group: H, type, turns: true, fig: null, world: G.world, tagY: 2.3 }; let f = null, t0 = 0, base = o.yaw, yaw = o.yaw || 0, was = null, greet = -99, hail = 0, gone = 0;
    M.fit = () => { if (f || !KIT[type]) return !!f; f = M.fig = new Figure(type); if (f.K.ghost) fade(f, type, H); if (f.K.tagY) M.tagY = f.K.tagY; H.scale.setScalar(f.K.size || 1); H.add(f.group); WAIT.delete(M); late(type); f.step(1 / 60, { pos: ZERO, yaw, foe: null }); return true; }; // (at his stand from the first: what he holds is in his hands)
    if (!M.fit()) { WAIT.add(M); KF.want([type], true); }
    M.act = (n) => { if (f) KF.act(f, n); };
    // (a deal made with one who makes only one: a moment for what he does at that, then he is gone)
    M.leave = (used, t) => { if (!used) { gone = 0; return false; } if (!f || o.quick) return true; if (!gone) { gone = t + 1.2; KF.act(f, 'deal'); } return t >= gone; };
    M.animate = function (q) {
      const dt = U.clamp(q.t - t0, 0, 0.05), P = G.player; if (!M.fit()) { t0 = q.t; return; }
      const k = H.scale.x, dx = (P.pos.x - H.position.x) / k, dz = (P.pos.z - H.position.z) / k, dy = (P.pos.y - H.position.y) / k, l = hyp(dx, dz), near = l < 6 && Math.abs(dy) < 3; if (l > 16 && was !== null && q.t - t0 < 0.045) return; t0 = q.t;
      if (base === undefined) yaw = base = Math.atan2(dx, dz);
      const tn = o.turn === undefined ? f.K.turn : o.turn; if (tn !== 0) { const T = tn === undefined ? PI : tn, a = near ? U.clamp(U.wrapAngle(Math.atan2(dx, dz) - base), -T, T) : 0; yaw += U.wrapAngle(base + a - yaw) * Math.min(1, dt * (near ? 3 : 0.8)); }
      if (near && !was && q.t - greet > 25) { greet = q.t; hail = 0.45; } if (hail > 0 && (hail -= dt) <= 0 && !f.doing) KF.act(f, 'greet'); was = near;
      if (f.floor) f.floor(); f.step(dt, { pos: ZERO, yaw, foe: near ? (f._eye || (f._eye = V3())).set(dx, dy + 1.55 / k, dz) : null });
    };
    return M;
  };
  const ZERO = V3(0, 0, 0);

  // ==== what it is doing ============================================================================================================
  // over the way it stands (P.idle; P.ready with somebody before it): K.work(p, f, w, t): its hands at their work, w: how much of its
  // mind is on it (0 with somebody near); K.acts[name] = [seconds, (p, k, e, f)]: k 0..1 how far through, e a swell up and down again
  function mind(f, p, o, dt) {
    const K = f.K, w = 1 - ss(0, 1, f.rd); p = Object.assign({}, p); f.nod = 0; f.wt = (f.wt || 0) + dt * (0.15 + 0.85 * w);
    if (K.twist) { const a = o.foe ? U.clamp(U.wrapAngle(Math.atan2(o.foe.x - o.pos.x, o.foe.z - o.pos.z) - o.yaw), -1.5, 1.5) : 0; f.tw = U.damp(f.tw || 0, a * K.twist, 3, dt); p.t += f.tw; }
    if (K.work) K.work(p, f, w, f.wt);
    const a = f.doing; if (a) { a.t += dt; const k = a.t / a.d; if (k >= 1) f.doing = null; else a.fn(p, k, Math.sin(PI * k) ** 0.8, f); }
    return p;
  }
  KF.act = (f, n) => { const A = f.K.acts && f.K.acts[n]; if (A) f.doing = { t: 0, d: A[0], fn: A[1] }; };
  // the build of one laid out x0 broad at the shoulders' joints and x1 when drawn in (at the height y); waist: how much of its breadth there stays, arm: of the arms'
  const slim = (x0, x1, y, o) => { o = o || {}; const k = x1 / x0, w = o.waist || 0.97, a = o.arm || 0.93, h = (k + 1) / 2; return build(Object.assign({ at: [x1, y], C: [[-0.6, 1, 1], [-0.2, 1, 1], [0.05, w, 0.98], [0.2, (w + h) / 2, 0.97], [0.4, h, 0.95], [0.5, (h + k) / 2, 0.95], [0.62, k - 0.02, 0.95], [0.72, 0.97, 1]], S: [[0.1, a - 0.03, a - 0.03], [-0.1, a, a], [-0.3, a + 0.02, a + 0.02]], E: [[0.06, a + 0.02, a + 0.02], [-0.12, (a + 1) / 2, (a + 1) / 2], [-0.27, 1, 1]], T: null, fall: 0.02, round: 0.01 }, o)); };
  // points moved about in a pose
  const mv = (p, n, x, y, z) => { const a = p[n]; p[n] = [a[0] + x, a[1] + y, a[2] + z]; };
  const to = (p, n, v, k) => { const a = p[n]; p[n] = [a[0] + (v[0] - a[0]) * k, a[1] + (v[1] - a[1]) * k, a[2] + (v[2] - a[2]) * k]; };
  const bow = (p, e, k, f) => { p.b += 0.1 * e * k; p.c += 0.22 * e * k; f.nod = 0.28 * e * k; };

  // ==== the body and what is worn ===================================================================================================
  // a trunk down to the hips, in the chest's frame: half breadth and depth at the breast (cw, cd), the waist (ww, wd), the hips (hw, hd);
  // sx the shoulders' joints, sl how far they fall, k how thick they are (1: a smith's), belly and bust how far those stand out. -> d(x, y, z, thickness of what is worn)
  function trunk(o) {
    o = Object.assign({ cw: 0.174, cd: 0.113, ww: 0.146, wd: 0.106, hw: 0.166, hd: 0.122, sx: 0.225, sl: 0, belly: 0, bust: 0, nk: 0.06, k: 1 }, o);
    const s = S(), n = o.sx - 0.022 * o.k, yl = 0.464 - o.sl, B = o.belly;
    return (x, y, z, g) => {
      const ax = Math.abs(x); let d = s.ell(ax, y, z, 0, 0.3, 0.002, o.cw + g, 0.23, o.cd + g);
      d = s.smin(d, s.ell(ax, y, z, 0, 0.05, 0, o.ww + g, 0.2, o.wd + g), 0.09);
      if (y < 0.16) d = s.smin(d, s.ell(ax, y, z, 0, -0.13, -0.004, o.hw + g, 0.16, o.hd + g), 0.09);
      if (B && z > -0.12) d = s.smin(d, s.ell(ax, y, z, 0, 0.03, B * 0.9, o.ww * 0.94 + B * 0.45 + g, 0.165, o.wd * 0.8 + B * 0.55 + g), 0.08);
      if (o.bust && z > 0) d = s.smin(d, s.ell(ax, y, z, 0.066, 0.315, 0.058, 0.066 + g, 0.066 + g, 0.034 + o.bust + g), 0.05);
      d = s.smin(d, s.cone(ax, y, z, 0.045, 0.494, -0.012, n, yl, -0.002, 0.02 + 0.036 * o.k + g, 0.056 * o.k + g), 0.05);
      return s.smin(d, s.cap(ax, y, z, 0, 0.5, -0.012, 0, 0.56, -0.008, o.nk + g * 0.4), 0.04);
    };
  }
  // the point of a front (or a back: way -1) straight behind (x, y), and lines and straps laid through such points
  const front = (fn, x, y, way) => { if (DRY) return [x, y, 0.1]; const k = way || 1; let z = 0.36; for (let i = 0; i < 90 && z > 0; i++) { const d = fn(x, y, z * k); if (d < 0.0006) break; z -= Math.max(0.0012, d * 0.7); } return [x, y, z * k]; };
  // the point of a shape at the height y, out at the angle a from the front
  const rad = (fn, a, y, z0) => { if (DRY) return [0, y, 0.1]; const sn = Math.sin(a), cs = Math.cos(a); let r = 0.42; for (let i = 0; i < 110 && r > 0; i++) { const d = fn(sn * r, y, cs * r + (z0 || 0)); if (d < 0.0006) break; r -= Math.max(0.001, d * 0.6); } return [sn * r, y, cs * r + (z0 || 0)]; };
  const onFront = (fn, pts, w, th, col, o) => strap(fn, pts.map((q) => front(fn, q[0], q[1], o && o.way)), w, th, col, o);
  // cloth that has been lived in: creases drawn across the waist and up to the shoulders, k deep
  const fold = (x, y, z, k, q) => k * (Math.sin(y * 52 + 9 * x + 2.4 * Math.sin(z * 17 + (q || 0)) + (q || 0)) * ss(0.3, 0.04, y) + 0.8 * Math.sin(y * 24 - 30 * Math.abs(x) + 1.7 * Math.sin(z * 11 + (q || 0))) * ss(0.12, 0.3, y) * ss(0.5, 0.4, y));
  // a skin's colour: uneven, redder at the knuckles and the finger ends (hand: in a hand's frame)
  const flesh = (hex, o) => { const c = lin(hex); o = o || {}; return (x, y, z) => { const n = nz(x * 38 + (o.s || 0), y * 24, z * 38); let r = sc(c, 0.94 + 0.09 * n); if (o.hand) r = mix(r, [c[0] * 1.02, c[1] * 0.82, c[2] * 0.78], 0.7 * ss(-0.105, -0.14, y) + 0.4 * Math.exp(-(((y + 0.078) / 0.012) ** 2)) * ss(0.0, 0.02, Math.abs(x))); if (o.dirt) r = mix(r, lin(0x2c241c), o.dirt * ss(0.35, 0.8, n) + (o.hand ? 0.6 * o.dirt * ss(-0.12, -0.15, y) : 0)); return r; }; };

  // ---- hands. fist: round a rod; open: at rest; flat: the palm up under something; pinch: something small between the thumb and the first finger
  const HANDS = {
    grip: { f: (z, k, i) => [[0.012, -0.073, z], [0.003, -0.105 * k, z * 0.95], [-0.024, -0.121 * k, z * 0.92], [-0.05, -0.108, z * 0.9]], t: [[0.002, -0.028, 0.032], [-0.026, -0.036, 0.05], [-0.054, -0.052, 0.046]] },
    flat: { f: (z, k, i) => [[0.008, -0.075, z], [0.004, -0.106 * k, z * 1.12], [-0.004, -0.132 * k, z * 1.2], [-0.017, -0.152 * k, z * 1.24]], t: [[0.0, -0.026, 0.03], [-0.012, -0.05, 0.056], [-0.026, -0.07, 0.074]] },
    pinch: { f: (z, k, i) => (i === 3 ? [[0.008, -0.076, z], [-0.004, -0.108, z * 0.98], [-0.03, -0.121, z * 0.86], [-0.051, -0.107, z * 0.8]] : [[0.008, -0.077, z], [-0.004, -0.106 + 0.004 * i, z], [-0.034, -0.108 + 0.007 * i, z], [-0.049, -0.086 + 0.006 * i, z]]), t: [[0.002, -0.03, 0.032], [-0.022, -0.05, 0.048], [-0.046, -0.088, 0.036]] },
    point: { f: (z, k, i) => (i === 3 ? [[0.008, -0.076, z], [0.005, -0.11, z], [0.0, -0.135, z], [-0.006, -0.156, z]] : [[0.01, -0.08, z], [0.0, -0.101, z], [-0.027, -0.1, z], [-0.046, -0.081, z], [-0.041, -0.062, z]]), t: [[0.004, -0.032, 0.032], [-0.02, -0.048, 0.05], [-0.04, -0.07, 0.046]] },
  };
  const PINCH = [-0.0485, -0.0985, 0.031]; // (where what is pinched is held, in the left hand's frame)
  function handFn(kind, bare) {
    const s = S(), H = HANDS[kind], F = []; for (let i = 0; i < 4; i++) F.push(H.f(-0.031 + i * 0.0205, [0.92, 1, 1.03, 0.98][i], i));
    if (bare) { // (nothing on the bones)
      const run = (x, y, z, L, r) => { let d = 9; for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1]; d = Math.min(d, s.cone(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], r * 0.8, r * 0.62), s.sph(x, y, z, a[0], a[1], a[2], r * 1.12)); } const e = L[L.length - 1]; return Math.min(d, s.sph(x, y, z, e[0], e[1], e[2], r * 0.8)); };
      return (x, y, z) => { let d = s.ell(x, y, z, 0.002, -0.004, 0, 0.0125, 0.017, 0.026); for (let i = 0; i < 4; i++) d = s.smin(d, run(x, y, z, [[0.004, -0.014, -0.018 + i * 0.012], ...F[i]], 0.0072), 0.003); d = s.smin(d, run(x, y, z, [[0.002, -0.008, 0.02], ...H.t], 0.0082), 0.003); return s.smin(d, s.cap(x, y, z, 0.003, 0.012, -0.008, 0.002, 0.05, -0.008, 0.0085), 0.006); };
    }
    return (x, y, z) => { let d = s.box(x, y, z, 0.007, -0.05, 0, 0.0165, 0.04, 0.041, 0.015); d = s.smin(d, s.cone(x, y, z, 0, 0.03, 0, 0.002, -0.02, 0, 0.03, 0.031), 0.02); for (const f of F) d = s.smin(d, s.chain(x, y, z, f, 0.0113, 0.0092, 0.0035), 0.005); d = s.smin(d, s.chain(x, y, z, H.t, 0.0142, 0.0108, 0.004), 0.008); return s.smax(d, y - 0.046, 0.004); };
  }
  // o: kind [right, left], col, surf ('skin', or 'hide' for a glove); wrap: the colour of cloth wound round the palm
  function hands(K, o) {
    for (const i of [0, 1]) {
      const kd = o.kind[i], c = Array.isArray(o.col) ? o.col[i] : o.col; if (!kd) continue;
      if (kd === 'fist' || kd === 'open') K.later(function* () { const h = tint(handG(kd === 'open', !!o.cuff), c); K.on('ha' + i, o.surf || 'skin', i ? h : mirror(h)); });
      else K.cut('ha' + i, o.surf || 'skin', handFn(kd, o.bare), [-0.075, -0.17, -0.06], [0.05, 0.055, 0.09], o.bare ? 0.0056 : 0.0078, c, { same: 'hand' + kd + (o.bare ? 'B' : ''), uv: 7, ao: 0.8, right: !i });
      if (o.wrap) { const s = S(), w = dye(o.wrap, { wear: 0.2, s: i * 5 }); K.cut('ha' + i, 'cloth', (x, y, z) => s.smax(s.box(x, y, z, 0.007, -0.046, 0, 0.0205, 0.052, 0.0445, 0.017) - 0.0016 * Math.abs(Math.sin((y + 0.25 * z) * 260)), Math.max(-0.078 - y, y - 0.02), 0.003), [-0.03, -0.09, -0.06], [0.045, 0.03, 0.06], 0.0085, w, { right: !i, uv: 9 }); }
    }
  }
  // ---- sleeves. g: how loose at the shoulder, gl: at the wrist, wide: how much wider at the cuff, len: how far down the forearm
  // (0: none of it), roll: turned up below the elbow, deep: the creases'; side: which arms. K.arm: how thick the arms are in them (1: a smith's)
  function sleeves(K, o) {
    const s = S(), g = o.g === undefined ? 0.01 : o.g, gl = o.gl === undefined ? g : o.gl, w = o.wide || 0, L = o.len === undefined ? 0.262 : o.len, k = o.deep === undefined ? 0.0032 : o.deep, q = o.s || 0, surf = o.surf || 'cloth', side = o.side || [0, 1], A = K.arm || 1, kw = 1 - (1 - A) * 0.45, r0 = 0.047 * A + g;
    const fu = (x, y, z) => { const a = Math.atan2(x, z); return s.smin(s.ell(x, y, z, 0, -0.02, 0, 0.055 * A + g, 0.028 + 0.041 * A + g, 0.06 * A + g), s.cone(x, y, z, 0, -0.03, 0, 0, -0.3, 0, 0.05 * A + g, 0.0455 * A + g), 0.05) + k * Math.sin(y * 64 + 2.4 * Math.sin(a + y * 11 + q) + q) * ss(-0.06, -0.24, y) + 0.5 * k * Math.sin(y * 30 + 3 * a) * ss(0, -0.1, y); };
    const cuffR = 0.034 * kw + gl + w, fl = (x, y, z) => { const a = Math.atan2(x, z); let d = s.smin(s.sph(x, y, z, 0, 0, 0, 0.0465 * A + g), s.cone(x, y, z, 0, 0, 0, 0, -L, -w * 0.35, r0, cuffR), 0.03) + k * Math.sin(y * 72 + 2 * Math.sin(a + q)) * ss(-0.18, -0.02, y) + (w ? 0.25 * w * Math.sin(a * 5 + q) * ss(-0.1, -L, y) : 0.4 * k * Math.sin(y * 34 + 2 * a)); d = s.smax(d, -L - y, 0.005); return s.smax(d, -s.cone(x, y, z, 0, -L + 0.06, -w * 0.25, 0, -L - 0.03, -w * 0.4, 0.028 * kw + gl * 0.6 + w * 0.55, cuffR - 0.004), 0.004); };
    const lo = (x, y, z) => { const a = Math.atan2(x, z); return s.cone(x, y, z, 0, 0, 0, 0, -L - 0.08, -w * 0.35 * (1 + 0.08 / L), r0, cuffR + (cuffR - r0) * 0.08 / L) + (w ? 0.25 * w * Math.sin(a * 5 + q) * ss(-0.1, -L, y) : 0); };
    const each = (f) => { if (side.length === 2) f({ both: true }, ''); else f({ right: !side[0] }, side[0]); };
    each((e, n) => K.cut('sh' + n, surf, fu, [-0.11, -0.36, -0.11], [0.11, 0.1, 0.11], 0.0135, o.col, Object.assign({ uv: 5 }, e)));
    if (o.roll) each((e, n) => K.cut('el' + n, surf, (x, y, z) => s.smin(s.smax(s.cone(x, y, z, 0, 0.02, 0, 0, -0.06, 0, 0.045 * A + g, 0.05 * A + g), Math.abs(y) - 0.05, 0.006), s.tor(x, y, z, 0, -0.045, 0.002, 0, 1, 0, 0.05 * A + g * 0.5, 0.0125), 0.008) + 0.0016 * Math.sin(y * 210 + 3 * Math.atan2(x, z)), [-0.1, -0.08, -0.1], [0.1, 0.07, 0.1], 0.0115, o.col, Object.assign({ ao: 0.6 }, e)));
    else if (w > 0.02 && L > 0.08) { // (a wide one: to the forearm's middle as the rest, from there on a bell of cloth, open)
      const y0 = -L * 0.45, lo2 = (x, y, z) => s.smin(s.sph(x, y, z, 0, 0, 0, 0.0465 * A + g), s.smax(lo(x, y, z), y0 - 0.01 - y, 0.004), 0.03) + k * Math.sin(y * 72 + 2 * Math.sin(Math.atan2(x, z) + q)) * ss(y0, -0.02, y), c = o.lcol || o.col, B = 0.08 + g + w * 0.6;
      each((e, n) => K.cut('el' + n, surf, lo2, [-B, y0 - 0.03, -B - w * 0.3], [B, 0.075, B], 0.0125, c, Object.assign({ ao: 0.6 }, e)));
      K.later(function* () { const bell = plate((u, v) => rad(lo, (u - 0.5) * PI * 2, y0 + 0.014 - (L + y0 + 0.014) * v), { nu: 40, nv: 7, th: 0.0035, inner: 'full', inCol: 0.42, edges: { u0: false, u1: false, v0: false }, col: (u, v, p, n) => sc(c(p.x, p.y, p.z, n.x, n.y, n.z), 1 - 0.16 * Math.cos((u - 0.5) * PI * 10 + q) * v) }, V3(0, y0 - 0.05, 0)); for (const i of side) K.on('el' + i, surf, i ? bell.clone() : mirror(bell)); yield; });
    } else if (L) { const B = cuffR + 0.03; each((e, n) => K.cut('el' + n, surf, fl, [-B, -L - 0.02, -B - w * 0.4], [B, 0.075, B], w > 0.03 ? 0.0135 : 0.0122, o.lcol || o.col, Object.assign({ ao: 0.7 }, e))); }
    return { up: fu, lo, L };
  }
  // a band laid round a sleeve's end: h wide, y its middle, on both arms (side: which)
  const cuff = (K, f, y, h, col, o) => { o = o || {}; const up = o.lift === undefined ? 0.004 : o.lift, NU = o.n || 22, R = [-1, 0, 1].map((e) => Array.from({ length: NU }, (_, i) => { const a = i / NU * PI * 2, yy = y + e * h * 0.46; let r = 0.13; if (DRY) return r; for (let k = 0; k < 40; k++) { const d = f(Math.sin(a) * r, yy, Math.cos(a) * r); if (Math.abs(d) < 2e-4) break; r -= d * 0.8; if (r < 0.02) break; } return r; })); for (const e of [0, 2]) for (let i = 0; i < NU; i++) if (R[e][i] < R[1][i] - 0.02) R[e][i] = R[1][i];
    const g = plate((u, v) => { const i = Math.round(u * NU) % NU, a = u * PI * 2, q = v < 0.5 ? mix([R[0][i]], [R[1][i]], v * 2)[0] : mix([R[1][i]], [R[2][i]], v * 2 - 1)[0], r = q + up + (o.crown || 0) * Math.sin(v * PI); return [Math.sin(a) * r, y + (v - 0.5) * h, Math.cos(a) * r]; }, { nu: NU, nv: 2, th: o.th || 0.005, inner: 'full', inCol: 0.6, col: typeof col === 'function' ? (u, v, p) => col(p.x, p.y, p.z, 0, 0) : () => lin(col) }, V3(0, y, 0)); for (const i of o.side || [0, 1]) K.on((o.bone || 'el') + i, o.surf || 'cloth', i ? g.clone() : mirror(g)); };
  // the forearms bare
  const bareArms = (K, col, side) => { const s = S(), A = K.arm || 1, r = 0.045 * A, rw = 0.0305 * (1 - (1 - A) * 0.35); for (const i of side || [0, 1]) K.cut('el' + i, 'skin', (x, y, z) => s.smin(s.cone(x, y, z, 0, 0, 0, 0, -0.12, 0.002, r - 0.001, r), s.cone(x, y, z, 0, -0.12, 0.002, 0, -0.28, 0, r, rw), 0.03), [-0.07, -0.31, -0.07], [0.07, 0.03, 0.07], 0.0115, col, { ao: 0.2, right: !i }); };
  // ---- legs. o.col the trousers' dye; hid: only what shows under a long hem; shoe: 'boot' (to the calf), 'shoe', 'sandal' (o.skin the
  // foot's), 'rag' (cloth wound on); sc the shoe's dye
  function legs(K, o) {
    const s = S(), sd = o.side || [0, 1], e = sd.length === 2 ? { both: true } : { right: !sd[0] }, n = sd.length === 2 ? '' : sd[0], E = (x) => Object.assign({}, e, x), boot = o.shoe === 'boot', rag = o.shoe === 'rag', bare = o.shoe === 'sandal';
    if (!o.hid) K.cut('hip' + n, o.surf || 'cloth', (x, y, z) => thigh(s, x, y, z, 0.007) + 0.0026 * Math.sin(y * 66 + x * 30 + 2 * Math.sin(z * 30)) * ss(-0.08, -0.4, y), [-0.13, -0.5, -0.13], [0.13, 0.13, 0.13], 0.0165, o.col, E({ same: 'kthigh', drop: (x, y, z) => y > 0.085 }));
    const top = -0.13; if ((!bare || !o.hid) && !o.feet) K.cut('kn' + n, o.surf || 'cloth', (x, y, z) => shin(s, x, y, z, 0.009) + (0.0009 + 0.0011 * ss(-0.18, -0.34, y)) * Math.sin(y * 74 + z * 34 + 2.6 * Math.sin(x * 34 + y * 9)) * (boot ? ss(top, top + 0.06, y) : 1) - (boot ? 0.004 * ss(top + 0.04, top, y) : 0.006 * ss(-0.2, -0.36, y)), [-0.1, boot ? top - 0.05 : -0.39, -0.11], [0.1, 0.08, 0.1], 0.0148, o.col, E({ same: boot ? 'kshinB' : 'kshin', drop: (x, y, z) => y < (boot ? top - 0.04 : -0.372) || (o.hid && y > 0.0) }));
    if (boot) K.cut('kn' + n, 'hide', (x, y, z) => { const d = Math.max(shin(s, x, y, z, 0.015) - 0.003 * Math.sin(y * 105 + z * 30) * ss(-0.22, -0.34, y), y - top); return s.smin(s.smin(d, Math.max(shin(s, x, y, z, 0.02), Math.abs(y - top + 0.012) - 0.012), 0.006), s.cone(x, y, z, 0, -0.3, 0, 0, -0.42, -0.004, 0.047, 0.05), 0.02); }, [-0.1, -0.44, -0.11], [0.1, top + 0.03, 0.1], 0.0148, o.sc, E({ same: 'kboot', drop: (x, y, z) => y < -0.415 }));
    const ground = (x, y, z, k) => s.smax(s.smin(s.ell(x, y, z, 0, -0.068, -0.036, 0.041 + k, 0.09, 0.052 + k), s.ell(x, y, z, 0.004, -0.068, 0.07, 0.049 + k, 0.09, 0.088 + k), 0.05), Math.abs(y + 0.0665) - 0.0085, 0.004);
    const shoe = (x, y, z) => { let d = s.cone(x, y, z, 0, 0.045, -0.004, 0, -0.03, -0.012, 0.05, 0.047); d = s.smin(d, s.ell(x, y, z, 0, -0.034, -0.045, 0.041, 0.043, 0.044), 0.03); d = s.smin(d, s.cone(x, y, z, 0, -0.008, 0.012, 0.004, -0.04, 0.115, 0.045, 0.033), 0.03); d = s.smin(d, s.ell(x, y, z, 0.004, -0.046, 0.095, 0.046, 0.026, 0.05), 0.012); return Math.min(s.smax(d, -0.0605 - y, 0.004), ground(x, y, z, 0)); };
    const sole = lin(0x261d15), sh = (x, y, z, a, b) => (y < -0.057 ? sc(sole, 1 + 0.2 * nz(x * 30, y * 30, z * 30)) : o.sc(x, y, z, a, b));
    if (bare) {
      const foot = (x, y, z) => { let d = s.cone(x, y, z, 0, 0.06, -0.006, 0, -0.012, -0.012, 0.034, 0.036); d = s.smin(d, s.ell(x, y, z, 0, -0.03, -0.046, 0.033, 0.035, 0.034), 0.02); d = s.smin(d, s.cone(x, y, z, 0, -0.012, 0.012, 0.004, -0.045, 0.1, 0.034, 0.02), 0.03); d = s.smin(d, s.ell(x, y, z, 0.004, -0.05, 0.09, 0.043, 0.014, 0.05), 0.012); for (let i = 0; i < 5; i++) d = s.smin(d, s.cap(x, y, z, -0.028 + i * 0.0148, -0.05, 0.118 - 0.006 * (i > 0 ? i - 1 : 0), -0.03 + i * 0.0155, -0.054, 0.148 - 0.0085 * i, i ? 0.0074 : 0.0102), 0.004); return s.smax(d, -0.0615 - y, 0.004); };
      K.cut('ft' + n, 'skin', foot, [-0.07, -0.07, -0.1], [0.07, 0.075, 0.18], 0.0092, o.skin, E({ same: 'kfoot' }));
      K.cut('ft' + n, 'hide', (x, y, z) => ground(x, y, z, 0.004), [-0.07, -0.085, -0.11], [0.07, -0.05, 0.19], 0.011, o.sc, E({ same: 'ksole' }));
      const f2 = (x, y, z) => foot(x, y, z) - 0.001, st = (pts, m) => strap(f2, pts, 0.014, 0.0035, o.sc, { n: m || 12 }), gs = [st([[-0.06, -0.05, 0.06], [-0.03, 0.02, 0.08], [0.01, 0.03, 0.085], [0.05, 0.0, 0.07], [0.06, -0.05, 0.05]]), st([[-0.06, -0.045, -0.03], [-0.05, 0.03, 0.01], [0, 0.06, 0.05], [0.05, 0.03, 0.01], [0.06, -0.045, -0.03]]), strap(f2, ring(0.06, 0.022, 10), 0.014, 0.0035, o.sc, { shut: true, n: 18 })];
      if (n === '') K.both('ft', 'hide', ...gs); else K.on('ft' + n, 'hide', ...gs.map((g) => (n ? g : mirror(g))));
    } else if (rag) K.cut('ft' + n, 'cloth', (x, y, z) => shoe(x, y, z) + 0.004 * Math.abs(Math.sin((y * 0.8 + z * 0.55 + 0.12 * Math.sin(x * 30)) * 95)) - 0.003, [-0.075, -0.09, -0.11], [0.075, 0.085, 0.19], 0.0125, o.sc, E({ same: 'krag', uv: 7 }));
    else K.cut('ft' + n, 'hide', (x, y, z) => { let d = shoe(x, y, z); if (!boot) d = s.smax(d, y - 0.022 - 0.25 * Math.max(0, -z), 0.006); return d - 0.0016 * Math.sin(z * 150) * ss(0.02, 0.07, z) * ss(0.11, 0.08, z) * ss(-0.05, -0.02, y); }, [-0.07, -0.09, -0.11], [0.07, 0.08, 0.19], 0.0122, sh, E({ same: boot ? 'kfootB' : 'kshoe', uv: 7 }));
  }
  // the seat of the trousers, down into both legs, under a coat or a waistcoat that ends above it
  const seat = (K, T, col, o) => { const s = S(), hx = K.B.hipx || 0.1; o = o || {}; K.cut('body', o.surf || 'cloth', (x, y1, z) => { const y = y1 - BODY.chest, ax = Math.abs(x); let d = T(x, y, z, 0.004); d = s.smin(d, s.cone(ax, y, z, hx, -0.2, 0, hx + 0.004, -0.34, 0.004, 0.086, 0.066), 0.03); return d + 0.002 * Math.sin(ax * 70 - y * 40) * ss(-0.12, -0.2, y); }, [-0.24, -0.34 + BODY.chest, -0.18], [0.24, (o.top || -0.06) + BODY.chest, 0.26], 0.0175, col, { drop: (x, y, z) => y > (o.top || -0.06) - 0.02 + BODY.chest || y < -0.322 + BODY.chest }); };
  // the tops of the thighs in the chest's frame, as he stands (what is worn over them goes round them)
  const hips = (s, ax, y, z, g, z0) => s.cone(ax, y, z, 0.1, -0.17, z0 || 0, 0.118, -0.37, 0.05 + (z0 || 0), 0.101 + g, 0.091 + g);
  // trousers seen from the waist down, no coat's skirt over them: one front across both legs down to the fork, the fly sewn down it
  function trousers(K, T, col) {
    const s = S(), C = BODY.chest, fn = (x, y1, z) => { const y = y1 - C, ax = Math.abs(x); let d = s.smin(T(x, y, z, 0.004), s.cone(ax, y, z, 0.1, -0.17, 0.001, 0.119, -0.37, 0.056, 0.1045, 0.0885), 0.035); d = s.smin(d, s.ell(ax, y, z, 0, -0.222, 0.002, 0.108, 0.103, 0.106), 0.035); return d + 0.0022 * Math.sin(ax * 62 - y * 48) * ss(-0.18, -0.26, y) * ss(0.012, 0.04, ax) + 0.009 * ss(-0.315, -0.35, y); };
    K.cut('body', 'cloth', fn, [-0.24, -0.37 + C, -0.18], [0.24, -0.04 + C, 0.2], 0.0155, col, { ao: 0.45, drop: (x, y, z) => y > -0.06 + C || y < -0.352 + C });
    const dk = (x, y, z, a, b) => sc(col(x, y, z, a, b), 0.66), at = (L) => L.map(([x, y]) => front(fn, x, y + C));
    K.on('body', 'cloth', strap(fn, at([[0, -0.1], [0, -0.16], [0, -0.22], [0, -0.26], [0, -0.285]]), 0.0045, 0.002, dk, { n: 18 }), strap(fn, at([[0.03, -0.1], [0.03, -0.16], [0.029, -0.21], [0.022, -0.24], [0.004, -0.262]]), 0.003, 0.0016, dk, { n: 18 }));
  }
  // a waistcoat: fn its own shape in the chest's frame, col its cloth. What is below o.y1 is hung from the hips, not the chest, so that it stays over
  // the trousers when he bows, and the upper part runs down inside it: level at the sides and the back (o.side below the chest's middle), in
  // front down to two small points and up again between them. o.hang: how it falls from a belly (how far in for each metre down); o.arc: only so far
  // round to each side; o.bt, o.pip: its buttons and the line it shuts at, [x, what colour]. Gives back the upper part's shape
  const WPT = 0.05, hemAt = (o, ax, z) => { const w = ss(0.03, 0.07, z), k = ax < WPT ? 0.14 + 0.86 * Math.pow(ax / WPT, 0.85) : Math.max(0, 1 - (ax - WPT) / (o.run || 0.085)); return -(o.side + (o.deep || 0.034) * k * w); };
  function waistcoat(K, fn, o, col) {
    const s = S(), y0 = o.y1, C = BODY.chest, fl = (x, y, z) => { let d = s.smin(fn(x, y, z), hips(s, Math.abs(x), y, z, 0.0075), o.k || 0.03); if (o.hang && y < y0) { const r = Math.max(1e-4, hyp(x, z)), q = (r + o.hang * (y0 - y)) / r; d = Math.min(d, fn(x * q, y0, z * q)); } return d; };
    const A0 = o.arc || PI, A = (u) => { const w = (u * 2 - 1), k = 0.5 + 0.5 * w * w; return A0 * w * (o.arc ? 1 : k); };
    const lie = (a, y) => { const p = rad(fl, a, y), sn = Math.sin(a), cs = Math.cos(a); let r = hyp(p[0], p[2]); if (!DRY) for (let i = 0; i < 6; i++) r -= 0.85 * fl(sn * r, y, cs * r); return r; };
    K.on('body', 'cloth', plate((u, v) => { const a = A(u), b = rad(fl, a, -o.side - 0.012), h = hemAt(o, Math.abs(b[0]), b[2]), y = o.y1 + (h - o.y1) * v, r = lie(a, y) - 0.002 + 0.0038 * ss(0, 0.5, v); return [Math.sin(a) * r, y + C, Math.cos(a) * r]; }, { nu: o.nu || 68, nv: o.nv || 8, th: 0.0045, inner: 'full', inCol: 0.45, edges: o.arc ? { v0: false } : { u0: false, u1: false, v0: false }, col: (u, v, p, n) => sc(col(p.x, p.y - C, p.z, n.x, n.y, n.z), v > 0.955 ? 0.72 : 0.92 + 0.08 * v) }, V3(0, (o.y1 - o.side) / 2 + C, 0)));
    const low = (x, y, z) => fl(x, y - C, z) - 0.002; if (o.bt) buttons(K, low, o.bt[0].filter((y) => y < y0).map((y) => [0, y + C]), o.bt[1], o.bt[2], 'steel', 'body'), buttons(K, fn, o.bt[0].filter((y) => y >= y0).map((y) => [0, y]), o.bt[1], o.bt[2]);
    if (o.pip) { const [x, c, y1] = o.pip; K.on('body', 'cloth', onFront((x, y, z) => low(x, y, z) - 0.001, [y0 - 0.002, y0 * 0.6 - o.side * 0.4, y0 * 0.2 - o.side * 0.8, hemAt(o, x, 0.1) - 0.001].map((y) => [x, y + C]), 0.006, 0.003, c, { n: 12 })); K.on('chest', 'cloth', onFront((x, y, z) => fn(x, y, z) - 0.001, [y1, y1 * 0.6 + y0 * 0.4, y1 * 0.25 + y0 * 0.75, y0 - 0.012].map((y) => [x, y]), 0.006, 0.003, c, { n: 14 })); }
    return (x, y, z) => fn(x, y, z) + 0.004 * ss(y0 - 0.004, y0 - 0.04, y);
  }
  // ---- a skirt, a robe's lower half, an apron's panel, a cloak: a sheet hung from the line laid on `fn` at the height y (chest's frame),
  // from the angle a0 round to a1 (0 the front; none given: all the way round)
  function drape(K, o) {
    const at = o.at || hug(o.fn, o.y), shut = o.a0 === undefined, a0 = shut ? 0 : o.a0, a1 = shut ? PI * 2 : o.a1, A = (u) => a0 + (a1 - a0) * u, len = typeof o.len === 'number' ? () => o.len : o.len, L = len(0.5), zk = o.zk || 1;
    const c = o.col, hem = o.hem === undefined ? 0.62 : o.hem, hv = 1 - (o.hemH || 0.02) / L;
    K.cloths.push({ bone: o.bone || 'chest', n: o.n || 30, m: o.m || 7, mat: o.surf || 'cloth', shut, wide: o.wide || 1.3, top: (u) => { const p = at(A(u)); return o.off ? [p[0] * o.off, p[1], p[2] * o.off] : p; }, out: (u) => [Math.sin(A(u)), 0, Math.cos(A(u)) * zk], len, flare: o.flare === undefined ? 0.16 : o.flare, deep: o.deep === undefined ? 0.012 : o.deep, folds: o.folds || 6, fo: o.fo, stiff: o.stiff === undefined ? 0.3 : o.stiff, free: o.free, caps: o.caps,
      col: o.paint || ((u, v) => sc(c(A(u) * 0.2, (o.y || 0) - v * L, 0.13), (v > hv ? hem : 1) * (1 - 0.16 * ss(0.12, 0, v)) * (1 - 0.13 * Math.cos(u * PI * 2 * (o.folds || 6) + PI + (o.fo || 0)) * ss(0.05, 0.5, v)))) });
  }
  // (an apron, a stole: a panel lying on the sheet hung last, from the angle a0 to a1, `rows` of its rows long)
  function panel(K, a0, a1, rows, paint, o) {
    o = o || {}; const of = o.of === undefined ? K.cloths.length - 1 : o.of, B = K.cloths[of], c0 = Math.round(a0 / (PI * 2) * B.n), n = Math.round(a1 / (PI * 2) * B.n) - c0, L = B.len(0.5) * rows / B.m;
    K.cloths.push({ bone: B.bone, n, m: rows, mat: o.surf || 'cloth', over: { of, c0, r0: o.r0 || 0, out: o.out || 0.006 }, top: () => [0, 0, 0], out: () => [0, 0, 1], len: () => L, wide: n / B.n * B.wide, col: (u, v) => paint(u, v, u * n / B.n, v * L) });
  }
  // the hole for the neck: a shape cut level at Y (lower in front)
  const neck = (fn, Y, k) => { const s = S(); return (x, y, z) => s.smax(fn(x, y, z), y + (k === undefined ? 0.2 : k) * z - Y, 0.007); };
  // ---- a cape, a shawl, a hood's shoulders: over the shoulders and the tops of the arms, down to low(angle from the front 0..PI)
  function cape(K, T, o) {
    const s = S(), g = o.g || 0.028, sx = (K.B || BODY).shx, sy = (K.B || BODY).shy, low = typeof o.low === 'number' ? () => o.low : o.low, k = o.deep === undefined ? 0.006 : o.deep, nf = o.folds || 11;
    const f0 = (x, y, z) => { const ax = Math.abs(x), a = Math.atan2(x, z); let d = T(x, y, z, g); d = s.smin(d, s.ell(ax, y, z, sx + 0.002, sy + 0.05 - (o.arm || 0.15), 0, (o.aw || 0.056) * (K.arm || 1) + g, (o.arm || 0.15) + g, 0.064 * (K.arm || 1) + g), 0.05); if (o.roll !== 0) d = s.smin(d, s.tor(x, y, z, 0, 0.53, -0.012, 0, 0.94, 0.34, (o.nr || 0.074), o.roll || 0.015), 0.012); return d + k * Math.sin(a * nf + 1.5 * Math.sin(y * 14)) * ss(0.52, 0.3, y); };
    const nr = (o.nr || 0.074) - 0.007, f = (x, y, z) => s.smax(s.smax(f0(x, y, z), low(Math.abs(Math.atan2(x, z)), x, z) - y, 0.008), Math.min(nr - hyp(x, z + 0.012 - 0.3 * (y - 0.53)), y + 0.2 * z - 0.505), 0.005), lo = o.y0 === undefined ? 0.0 : o.y0;
    K.cut('chest', o.surf || 'cloth', f, [-sx - 0.13, lo, -0.23], [sx + 0.13, o.y1 || 0.6, 0.27], o.cell || 0.0155, o.col, { ao: 0.6 }); if (o.fringe) for (let i = 0; i < 52; i++) { const a = (i + 0.5) / 52 * PI * 2, q = rad(f0, a, low(Math.abs(U.wrapAngle(a))) + 0.01), L = o.fl || 0.042; K.on('chest', o.surf || 'cloth', tone(put(cyl(0.0042, 0.0026, L, 4), q[0] * 0.985, q[1] - L / 2 + 0.004, q[2] * 0.985, 0.12 * Math.sin(i * 2.1), 0, 0.12 * Math.sin(i * 3.7)), o.fringe)); } if (o.hem) K.on('chest', o.surf || 'cloth', strap(f0, Array.from({ length: 37 }, (_, i) => { const a = i / 36 * PI * 2; return [Math.sin(a) * 0.32, low(Math.abs(U.wrapAngle(a))) + 0.012, Math.cos(a) * 0.26]; }), o.hemW || 0.022, 0.006, o.hem, { shut: true, n: 72 })); return f0;
  }
  // a point in the chest's frame in the figure's space, and the way there
  const onChest = (f, v) => { const q = f.qc, r = G.avatar.QM.rot(q, v); return [f.Oc[0] + r[0], f.Oc[1] + r[1], f.Oc[2] + r[2]]; };
  // a staff: h long, its grip at the height gy over the floor
  const staff = (h, gy, r, col, o) => { if (DRY) return NIL; o = o || {}; const g = put(cyl(r * (o.top || 0.85), r, h, 8), 0, h / 2 - gy, 0); if (o.bend) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.array[i * 3] += o.bend * Math.sin((p.array[i * 3 + 1] + gy) * 5); } return tone(g, col); };
  // ---- a belt or a sash on fn at the height y
  const belt = (K, fn, y, w, col, o) => { o = o || {}; K.on(o.bone || 'chest', o.surf || 'hide', strap(fn, ring(0.22, y, 14, o.tilt === undefined ? -0.008 : o.tilt), w, o.th || 0.006, col, { shut: true, n: o.n || 40, lift: o.lift, crown: o.crown })); if (o.buckle !== false) { const q = onto(fn, V3(o.bx || 0, y + (o.tilt === undefined ? -0.008 : o.tilt), 0.25)); K.on(o.bone || 'chest', 'steel', buckle(q.p.addScaledVector(q.n, (o.th || 0.006) + 0.001), q.n, V3(1, 0, 0), w * 1.3, w * 1.05, o.metal || 0xb8a06a)); } };
  // buttons down a front: at [x, y] each
  const buttons = (K, fn, at, r, hex, surf, bone) => { for (const [x, y] of at) { const q = onto(fn, V3(...front(fn, x, y))); K.on(bone || 'chest', surf || 'steel', tone(along(put(ball(1, 8), 0, 0, 0, 0, 0, 0, r, r * 0.5, r), q.p, q.n), hex)); } };
  // a collar standing round the neck: r its radius, y its middle, h half its height, gap how far it stands open in front (metres), out how it leans
  const stand = (s, o) => (x, y, z) => { const cr = hyp(x, (z + 0.008) * (o.zk || 0.97)); let d = Math.max(Math.abs(cr - o.r - (o.out || 0.1) * (y - o.y)) - (o.th || 0.0065), Math.abs(y - o.y - (o.up || 0) * z) - o.h); if (o.gap) d = Math.max(d, o.gap + (o.gk || 0.5) * (y - o.y) - Math.abs(x) - Math.max(0, 0.03 - z) * 4); return d; };

  // a collar as a sheet of cloth: r the neck's room, y its foot, h its height, a0 how far round from the front it begins (0: shut), out how
  // it leans, turn: folded over outwards by so much; edge: the colour of its rim
  const collar = (K, o) => { const a0 = o.a0 === undefined ? 0.02 : o.a0, T = o.turn || 0, H = o.h, zk = o.zk || 1, f = (u, v) => { const a = a0 + (PI * 2 - 2 * a0) * u, fr = Math.cos(a), h = H * (1 - (o.low || 0) * ss(0.2, 1, fr)); let r = o.r, y; const t = v * (1 + T); if (t <= 1) { r += (o.out || 0.12) * t * h; y = t * h; } else { const q = t - 1; r += (o.out || 0.12) * h + 0.008 * Math.sin(Math.min(1, q * 6) * PI / 2) + q * h * 0.5; y = h * (1 - q * 0.92) + 0.003 * Math.sin(Math.min(1, q * 6) * PI); } return [Math.sin(a) * r, o.y + y - (o.dip || 0.2) * fr * r, Math.cos(a) * r * zk - 0.01]; };
    const eg = o.edge === undefined ? null : lin(o.edge), c = o.col; K.on(o.bone || 'chest', o.surf || 'cloth', plate(f, { nu: o.nu || 34, vs: T ? [0, 0.3, 0.6, 1 / (1 + T), 1 / (1 + T) + 0.03, 1 / (1 + T) + 0.08, 0.8, 0.93, 0.95, 1] : [0, 0.35, 0.7, 0.86, 0.88, 1], th: o.th || 0.006, rim: 0.004, inner: 'full', inCol: 0.5, col: (u, v, p) => (eg && v > 0.87 && (!T || v > 0.94) ? eg : sc(c(p.x, p.y, p.z, 0, 0), v > 0.94 ? 0.85 : 1)) })); };
  // a shape turned about up from its outline [[r, y], ...], drawn out to rx, rz (of r), its middle at z, leaning (y rises so much for each metre back)
  function turned(pts, o) { if (DRY) return NIL; o = o || {}; const g = lathe(pts, o.n || 28), k = o.lean || 0; g.applyMatrix4(new THREE.Matrix4().set(o.rx || 1, 0, 0, o.x || 0, 0, 1, -k * (o.rz || 1), o.y || 0, 0, 0, o.rz || 1, o.z || 0, 0, 0, 0, 1)); return o.col ? tone(g, o.col) : g; }

  // ==== heads =======================================================================================================================
  // All heads are cut to one measure, with their hair, hats and beards; then the whole of it is bent to the bones of whose it is (K.skull),
  // eyes and all. wf wc wj wn: how broad at the forehead, the cheekbones, the jaw, the neck; hu hl: how long over and under the eyes;
  // eye: how much larger the eyes; in metres, out from the skull: hol the cheeks' hollow, bone the cheekbones, ang the jaw's angle, tem the
  // temples, brow the ridge over the eyes, chin and nose forward; fore: how far the forehead falls back
  const SKULL = {
    heavy: { wf: 1.01, wc: 1.03, wj: 1.08, wn: 1.08, hu: 0.97, hl: 0.99, eye: -0.07, hol: 0.001, bone: 0.002, ang: 0.005, tem: 0, brow: 0.0035, chin: 0.003, nose: 0, fore: 0.05 },
    slim: { wf: 0.96, wc: 0.94, wj: 0.85, wn: 0.8, hu: 1.0, hl: 0.95, eye: 0.15, hol: -0.001, bone: 0.0015, ang: -0.004, tem: 0, brow: -0.0035, chin: -0.001, nose: -0.002, fore: -0.06 },
    gaunt: { wf: 1.0, wc: 0.94, wj: 0.87, wn: 0.8, hu: 1.03, hl: 1.07, eye: -0.05, hol: -0.0085, bone: 0.0045, ang: 0.001, tem: -0.006, brow: 0.0025, chin: 0.004, nose: 0.001, fore: 0.04 },
    round: { wf: 1.02, wc: 1.07, wj: 1.08, wn: 1.0, hu: 0.97, hl: 0.92, eye: -0.03, hol: 0.005, bone: 0, ang: 0.003, tem: 0.003, brow: -0.001, chin: -0.002, nose: 0, fore: 0 },
    long: { wf: 0.96, wc: 0.95, wj: 0.94, wn: 0.9, hu: 1.03, hl: 1.06, eye: 0.02, hol: -0.003, bone: 0.002, ang: 0.001, tem: -0.001, brow: 0.0005, chin: 0.003, nose: 0.001, fore: 0.02 },
  };
  function bent(k) {
    const lp = (a, b, t) => a + (b - a) * t, gs = (a, y, z, cx, cy, cz, r) => { const q = ((a - cx) * (a - cx) + (y - cy) * (y - cy) + (z - cz) * (z - cz)) / (r * r); return q > 9 ? 0 : Math.exp(-q); }, off = 0.122 * (1 - k.hl);
    return (x, y, z) => {
      const sg = x < 0 ? -1 : 1, y0 = y, z0 = z; let a = Math.abs(x);
      if (z > 0.03) { const q = ((a - 0.034) * (a - 0.034) + (y - 0.122) * (y - 0.122)) / 0.0009, m = q > 5 ? 0 : k.eye * Math.exp(-q * Math.sqrt(q)) * ss(0.03, 0.06, z); a += (a - 0.034) * m; y += (y - 0.122) * m; z += (z - 0.087) * m; }
      const a0 = a, h = gs(a0, y0, z0, 0.062, 0.07, 0.052, 0.025), b = gs(a0, y0, z0, 0.064, 0.103, 0.047, 0.022);
      a += k.hol * h + k.bone * b + k.ang * gs(a0, y0, z0, 0.058, 0.032, 0.008, 0.028) + k.tem * gs(a0, y0, z0, 0.082, 0.155, 0.03, 0.034); z += 0.45 * k.hol * h + 0.5 * k.bone * b;
      if (z0 > 0.04) z += k.brow * Math.exp(-(((y0 - 0.152) / 0.014) ** 2) - ((a0 / 0.06) ** 4)) * ss(0.045, 0.075, z0) + k.chin * gs(a0, y0, z0, 0, 0.014, 0.08, 0.034) + k.nose * Math.exp(-(((y0 - 0.092) / 0.018) ** 2) - ((a0 / 0.016) ** 2)) * ss(0.1, 0.116, z0);
      z -= k.fore * Math.max(0, Math.min(y0, 0.24) - 0.155) * ss(0.0, 0.05, z0);
      a *= y0 > 0.1 ? lp(k.wc, k.wf, ss(0.1, 0.165, y0)) : y0 > 0.02 ? lp(k.wj, k.wc, ss(0.02, 0.1, y0)) : lp(k.wn, k.wj, ss(-0.045, 0.02, y0)); if (y0 < 0) z = -0.018 + (z + 0.018) * lp(k.wn, 1, ss(-0.045, 0, y0));
      const e = y - 0.122; y = e > 0 ? 0.122 + Math.min(e, 0.13) * k.hu + Math.max(e - 0.13, 0) : y > 0 ? 0.122 + e * k.hl : y + off * ss(-0.1, -0.005, y);
      return [a * sg, y, z];
    };
  }
  function bend(K, g) {
    const W = bent(K.skull), P = g.attributes.position.array, N = g.attributes.normal.array, h = 4e-4;
    for (let i = 0; i < P.length; i += 3) {
      const p = [P[i], P[i + 1], P[i + 2]], n = [N[i], N[i + 1], N[i + 2]], t = nrm(cross(n, Math.abs(n[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0])), b = cross(n, t), q = W(p[0], p[1], p[2]), qt = W(p[0] + t[0] * h, p[1] + t[1] * h, p[2] + t[2] * h), qb = W(p[0] + b[0] * h, p[1] + b[1] * h, p[2] + b[2] * h), m = nrm(cross(sub(qt, q), sub(qb, q)));
      for (let e = 0; e < 3; e++) { P[i + e] = q[e]; if (Number.isFinite(m[e])) N[i + e] = m[e]; }
    }
  }
  // o: P the face's measures (avatar.js faceFnB), skin, age 0..1.5, red (of the nose and the cheeks), stub (stubble 0..1) in the colour bh,
  // skull: what his bones are like (SKULL: [one of them, what is his own]), brow, iris, lift, tilt, lips (a colour), lk how much of it, fill: how full the cheeks are (0..1), shape(d, x, y, z): what else the face is, marks(x, y, z, c), whole: the back of the head too
  // (no hair over it), keep(x, y, z): the part that is seen. -> the face as a distance
  function face(K, o) {
    if (o.skull) K.skull = Object.assign({}, SKULL[o.skull[0]], o.skull[1]);
    const B = G.avatar.B, P = Object.assign({ cw: 0.082, ck: 1, jaw: 1, jw: 0.0172, chin: 1, br: 1, nl: 1, nw: 0.9, wing: 0.84, lp: 0.84, hol: 0.25, op: 0.0019, ol: 0.0031, sock: 0.9, iris: 0.86 }, o.P), f0 = B.faceFnB(Object.assign({}, P, { op: 0.009, ol: 0.009 })), fl = o.fill || 0, f1 = fl ? (x, y, z) => S().smin(f0(x, y, z), S().ell(Math.abs(x), y, z, 0.043, 0.068, 0.04, 0.03, 0.044, 0.037) + 0.006 * (1 - fl), 0.022 + 0.012 * fl) : f0, f2 = (x, y, z) => { const d = f1(x, y, z); return z > 0.08 && y > 0.036 && y < 0.072 ? S().smin(S().smin(d, S().ell(x, y, z, 0, 0.0538, 0.064, 0.041, 0.021, 0.0412), 0.004), S().ell(x, y, z, 0, 0.0538, 0.0985, 0.0222, 0.0088, 0.0085), 0.003) : d; }, fn = o.shape ? (x, y, z) => o.shape(f2(x, y, z), x, y, z) : f2; // (f2: the slit between the lips is closed, too fine for the shape's grain; mouth() lays it on as a line)
    const sk = lin(o.skin), bd = lin(o.bh || 0x3a2e26), age = o.age || 0, red0 = o.red === undefined ? 0.6 : o.red, seg = (px, py, ax, ay, bx, by) => { const ex = bx - ax, ey = by - ay, h = U.clamp(((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey), 0, 1); return hyp(px - ax - ex * h, py - ay - ey * h); };
    const col = (x, y, z) => {
      const ax = Math.abs(x), n = nz2(x * 9, y * 9, z * 9); let c = sc(sk, 0.94 + n * 0.08);
      const red = Math.max(Math.exp(-((x / 0.014) ** 2) - (((y - 0.088) / 0.016) ** 2)), 0.8 * Math.exp(-(((ax - 0.05) / 0.02) ** 2) - (((y - 0.098) / 0.016) ** 2)), 0.7 * Math.exp(-(((ax - 0.098) / 0.012) ** 2) - (((y - 0.112) / 0.03) ** 2)));
      c = mix(c, [c[0] * 1.07, c[1] * 0.86, c[2] * 0.81], red * red0);
      const lip = Math.exp(-((x / 0.02) ** 2) - (((y - 0.054) / 0.0075) ** 2)) * ss(0.082, 0.092, z), top = 0.072 + 0.45 * Math.max(0, ax - 0.03);
      if (o.stub) c = mix(c, bd, o.stub * ss(top + 0.007, top - 0.009, y) * ss(-0.03, 0.01, z) * ss(-0.03, 0.0, y) * (1 - lip) * (0.78 + 0.3 * nz(x * 60, y * 60, z * 60)));
      c = o.lips ? mix(c, lin(o.lips), lip * (o.lk || 0.7)) : mix(c, [c[0] * 0.86, c[1] * 0.68, c[2] * 0.66], lip * 0.75);
      // (years: lines over the brow, beside the nose, at the corners of the eyes; the shadow under them)
      if (z > 0.02) { let w = 0; for (const yy of [0.163, 0.173, 0.183]) w = Math.max(w, Math.exp(-(((y - yy - 0.003 * Math.cos(x * 44 + yy * 90)) / 0.0021) ** 2)) * ss(0.055, 0.03, ax)); w = Math.max(w * 0.8, Math.exp(-((seg(ax, y, 0.0205, 0.084, 0.034, 0.048) / 0.0026) ** 2)), 0.7 * Math.exp(-((seg(ax, y, 0.053, 0.121, 0.068, 0.113) / 0.0018) ** 2)), 0.7 * Math.exp(-((seg(ax, y, 0.053, 0.125, 0.069, 0.13) / 0.0018) ** 2)), 0.6 * Math.exp(-((seg(ax, y, 0.02, 0.107, 0.045, 0.104) / 0.0028) ** 2))); c = sc(c, 1 - 0.3 * age * w); c = mix(c, [c[0] * 0.8, c[1] * 0.7, c[2] * 0.72], (0.22 + 0.25 * age) * Math.exp(-(((ax - 0.034) / 0.017) ** 2) - (((y - 0.108) / 0.007) ** 2))); }
      if (z > 0.1) c = sc(c, 1 - 0.66 * Math.exp(-(((ax - 0.007 * P.nw * P.wing) / 0.0058) ** 2) - (((y - 0.0775) / 0.0042) ** 2))); // (the nostrils)
      if (o.dirt) c = mix(c, lin(0x33291f), o.dirt * (ss(0.05, 0.6, n) + 0.5 * ss(0.05, 0.0, y)));
      return o.marks ? o.marks(x, y, z, c) : c;
    };
    // (what one looks at - from the eyes' corners forward - finely, the rest of the head, a hair's breadth under it, less so)
    const keep = o.keep, np = o.nape !== false, z0 = o.whole ? -0.132 : np ? -0.09 : -0.075, y1 = o.whole ? 0.256 : 0.228, zf = 0.034, back = (x, y, z) => { const dn = Math.max(0, -0.05 - y); return fn(x, Math.max(y, -0.05), z + 0.12 * dn) + 0.62 * dn * ss(-0.012, -0.05, z) + 0.0007 * ss(zf - 0.004, zf + 0.006, z); };   // (the neck runs on down into the collar, drawn in behind: a bowed head must not push it out through the coat)
    K.later(function* () {
      K.on('head', 'skin', yield* carveG(fn, [-0.1, -0.022, zf], [0.1, y1 - 0.02, 0.147], o.cell || 0.0047, col, { ao: 0.5, drop: (x, y, z) => z < zf + 0.005 || y < -0.016 || y > y1 - 0.026 || (keep && !keep(x, y, z)) }));
      K.on('head', 'skin', yield* carveG(back, [-0.112, -0.118, z0], [0.112, y1, zf + 0.075], 0.0078, col, { ao: 0.45, drop: (x, y, z) => (!o.whole && z < -0.052 && !(np && y < 0.075)) || y < -0.102 || (z > zf + 0.014 && y > -0.008 && y < y1 - 0.034) || (keep && !keep(x, y, z)) }));
    });
    if (DRY) return fn;
    if (o.eyes !== false) { K.on('head', 'skin', o.eye ? o.eye(B, P) : B.eyesB(o.iris || 0x4a3a28, P, o.skin).clone()); lids(K, P, sk); }
    if (o.mouth !== false && (!keep || keep(0, 0.0537, 0.1))) K.on('head', 'skin', mouth(fn, [sk[0] * 0.24, sk[1] * 0.11, sk[2] * 0.11], o.mc || 0, o.mw || 1));
    if (o.brow !== null) { let br = null; B.browsB({ V3, dm: (g, q) => { br = q; }, plain() {} }, null, fn, 0, o.lift || 0, o.tilt || 0.0004); if (br) { br = br.clone(); const bs = o.bs || 1; if (bs !== 1) { const p = br.attributes.position; for (let i = 0; i < p.count; i += 2) for (let e = 0; e < 3; e++) { const a = p.array[i * 3 + e], b = p.array[i * 3 + 3 + e], m = (a + b) / 2; p.array[i * 3 + e] = m + (a - m) * bs; p.array[i * 3 + 3 + e] = m + (b - m) * bs; } } K.on('head', 'skin', tone(br, lin(o.brow || 0x3a2e26))); } }
    return fn;
  }
  // the line between the lips, laid on the face fn: mc how far its corners turn up, mw how wide it is
  function mouth(fn, c, mc, mw) {
    const N = 16, P = [], C = [], T = [], I = [], g = new THREE.BufferGeometry();
    for (let i = 0; i <= N; i++) { const t = i / N * 2 - 1, q = t * t, x = t * 0.0205 * mw, y = 0.0537 + mc * q + 0.0007 * Math.cos(t * PI * 2) * (1 - q), h = 0.0013 * (1 - 0.8 * q) + 0.0003; const m = onto(fn, V3(...front(fn, x, y))); for (let e = -1; e <= 1; e++) { const s = { p: V3(m.p.x, m.p.y + e * h, m.p.z), n: m.n }, l = 0.0015 - 0.0004 * q; P.push(s.p.x + s.n.x * l, s.p.y + s.n.y * l, s.p.z + s.n.z * l); C.push(c[0], c[1], c[2]); T.push(i / N, (e + 1) / 2); } }
    for (let i = 0; i < N; i++) for (let e = 0; e < 2; e++) { const a = i * 3 + e; I.push(a, a + 3, a + 4, a, a + 4, a + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  // hair: a shell over the scalp, fn its outside (locks: how the strands run)
  const strands = (hex, gray, o) => { o = o || {}; const c0 = lin(hex), g1 = lin(o.gray || 0x9a958c); return (x, y, z) => { const a = Math.atan2(x, z + 0.02), q = o.run ? o.run(x, y, z) : a * 46 + nz(x * 20, y * 20, z * 20) * 3, c = sc(c0, 0.92 + 0.2 * Math.sin(q) + 0.12 * nz(x * 30, y * 30, z * 30)); return gray ? mix(c, g1, U.clamp(gray * (0.7 + 0.5 * Math.sin(q * 0.37 + 2 * nz(x * 9, y * 9, z * 9))), 0, 1)) : c; }; };
  const hair = (K, fc, fn, lo, hi, col, cell) => K.cut('head', 'skin', fn, lo, hi, cell || 0.009, col, { ao: 0.55, drop: (x, y, z) => fc(x, y, z) < -0.007 });
  // the scalp's outside with a hairline: up over the brow, down before the ears, round them, to the nape. o: r the shell's size over the
  // skull, line how high over the brow, side, nape; st(x, y, z, a): its locks
  const scalp = (s, o) => (x, y, z) => { const ax = Math.abs(x), a = Math.abs(Math.atan2(x, z + 0.015)); let d = s.ell(ax, y, z, 0, 0.142 + (o.up || 0), -0.019, 0.1 + o.r, 0.107 + o.r, 0.114 + o.r) + (o.st ? o.st(x, y, z, a) : 0); const hl = (o.line || 0.2) - (o.side === undefined ? 0.06 : o.side) * ss(0.5, 1.05, a) - 0.075 * ss(1.35, 1.8, a) - (o.nape || 0.05) * ss(1.9, 2.5, a); d = s.smax(d, hl - y, 0.006); return s.smax(d, -s.ell(ax, y, z, 0.1, 0.108, 0.012, 0.022, 0.041, 0.03), 0.006); };
  // a beard: what stands off the face below the line of the cheeks; len how far it hangs, w how broad it ends, mo a moustache over the lip
  function beard(K, fc, o) {
    const s = S(), L = o.len || 0, k = o.off || 0.009;
    const fn = (x, y, z) => { const ax = Math.abs(x), top = (o.top || 0.068) + 0.6 * Math.max(0, ax - 0.028); let d = fc(x, y, z) - k * ss(top, top - 0.022, y) * ss(-0.014, 0.026, z) - (o.chin || 0.012) * ss(0.035, -0.01, y) * ss(0.02, 0.07, z); d = Math.max(d, y - top);
      if (L) d = s.smin(d, s.smax(s.cone(ax, y, z * (o.flat || 1), 0, 0.02, 0.068 * (o.flat || 1), 0, 0.0 - L, (0.078 + (o.fwd || 0)) * (o.flat || 1), 0.043, o.w || 0.016), Math.abs(x) - 0.06, 0.01), 0.02);
      if (o.mo !== 0) d = s.smin(d, s.cap(ax, y, z, 0, 0.0755, 0.113, 0.034, 0.063, 0.098, 0.0082 * (o.mo || 1)), 0.004);
      d += 0.0026 * Math.sin(x * 210 + 1.4 * Math.sin(y * 46) + z * 60) + (o.rough || 0.0005) * nz(x * 60, y * 30, z * 60); return Math.max(d, -0.012 - z, -(Math.max(Math.abs(y - 0.0535) - 0.006, ax - 0.019, 0.09 - z))); };
    K.cut('head', 'skin', fn, [-0.1144, -L - 0.05, -0.02], [0.1144, 0.12, 0.15 + (o.fwd || 0)], o.cell || 0.0088, o.col, { ao: 0.45, drop: (x, y, z) => fc(x, y, z) < -0.005 });
  }

  // a ribbon through the air: pts its middle, side the way of its breadth (one, or one at each point), w wide
  function ribbon(pts, side, w, th, col, n) {
    if (DRY) return NIL;
    const c = new THREE.CatmullRomCurve3(pts.map((p) => V3(p[0], p[1], p[2])), false, 'centripetal'), many = Array.isArray(side[0]), M = pts.length - 1, sd = (t) => { if (!many) return side; const x = Math.min(M - 1e-6, Math.max(0, t * M)), i = Math.floor(x); return mix(side[i], side[i + 1], x - i); };
    const f = (u, v) => { const p = c.getPoint(U.clamp(v, 0, 1)), d = nrm(sd(U.clamp(v, 0, 1))), k = (u - 0.5) * w; return [p.x + d[0] * k, p.y + d[1] * k, p.z + d[2] * k]; }, cf = typeof col === 'function' ? col : dye(col, { wear: 0.18 });
    return G.avatar.KC.sheet(f, { us: [0, 0.5, 1], nv: n || pts.length * 5, th, inner: 'full', inCol: 0.8, tile: [0.2, 0.2], col: (u, v, p) => sc(cf(p.x, p.y, p.z, 0, 0), Math.abs(u - 0.5) > 0.4 ? 0.8 : 1) });
  }
  // a bottle standing on its foot: r and h its size, glass and cork their colours, fill: how full, and of what
  function bottle(r, h, glass, o) {
    o = o || {}; const nk = o.neck || r * 0.42, sh = o.sh || 0.66, g = lin(glass), f = o.fill === undefined ? null : lin(o.fill), lv = h * (o.level || 0.5);
    const b = lathe([[0, 0], [r * 0.9, 0], [r, r * 0.12], [r, lv - 1e-4], [r, lv + 1e-4], [r, h * sh], [r * 0.86, h * (sh + 0.06)], [nk, h * (sh + 0.14)], [nk, h * 0.95], [nk * 1.25, h * 0.96], [nk * 1.25, h], [nk * 0.8, h]], o.n || 12);
    const L = [tone(b, (x, y, z) => (f && y < lv ? f : sc(g, 0.85 + 0.5 * ss(h * 0.5, h, y))))]; if (o.cork !== null) L.push(tone(put(cyl(nk * 0.95, nk * 0.8, h * 0.1, 8), 0, h * 1.03, 0), o.cork || 0x8a6a44)); if (o.label) L.push(tone(put(cyl(r * 1.02, r * 1.02, h * 0.24, o.n || 12), 0, h * 0.32, 0), (x, y, z) => sc(lin(o.label), Math.sin(y * 900) > 0.55 && Math.abs(Math.atan2(x, z)) < 0.7 ? 0.5 : 1)));
    return cat(L);
  }
  const coin = (r, t, hex) => tone(lathe([[0, t * 0.8], [r * 0.82, t * 0.8], [r * 0.86, t], [r, t * 0.9], [r, 0], [0, 0]].reverse(), 16), hex || 0xc8a04c);

  // what is hung or held upright whatever the hand does: `bone` (off or wep) put at a point of the figure's own space, turned by yaw about up
  const upright = (f, at, a) => { const o = f.N.off; o.position.set(at[0], at[1], at[2]); o.quaternion.set(0, Math.sin((a || 0) / 2), 0, Math.cos((a || 0) / 2)); };

  KF.T = Object.assign({ PI, hyp, S, trunk, front, rad, onFront, fold, flesh, hands, handFn, PINCH, sleeves, bareArms, legs, seat, drape, panel, neck, cape, onChest, staff, belt, buttons, stand, collar, cuff, turned, ribbon, bottle, coin, face, strands, hair, scalp, beard, upright, mv, to, bow, mind, slim }, T0, { tone, put, along, box, cyl, ball, lathe, tube, strap, plate, buckle, rivet, tint, cat, mirror, handG, loft, onto, lids });

  // ==== those who keep a room =======================================================================================================
  // ---- the abyss bank's guard: a big man in a long dark coat with two rows of brass buttons and a peaked cap, a ring of keys at his
  // belt, the cash box in his left hand
  MAKE.bank = (K) => {
    const s = S(), T = trunk({ cw: 0.188, cd: 0.124, ww: 0.166, wd: 0.124, hw: 0.176, hd: 0.13, sx: 0.222, sl: 0.01, k: 0.9, belly: 0.03 }), CO = 0x55665e, co = dye(CO, { wear: 0.14, s: 3 }), LE = 0x33261c, BR = 0xc09a50, TR = 0x8a7644, SK = 0xb48a70;
    K.build = slim(0.222, 0.198, 0.45);
    K.B = Object.assign({}, BODY, { shx: 0.222, shy: 0.462 }); K.arm = 0.9; K.elb = 0.75; K.size = 0.99;
    legs(K, { col: dye(0x4a4a4c, { wear: 0.1, dirt: 0.5, low: -0.3 }), shoe: 'boot', sc: dye(0x3a2e26, { wear: 0.24, dirt: 0.4, low: -0.07 }), hid: true });
    const wd = (y) => 0.075 + 0.045 * ss(0.08, 0.42, y), dk = (x, y, z, a, b) => sc(co(x, y, z, a, b), 0.6), gold = dye(TR, { wear: 0.2 });
    const fc = (x, y, z) => { let d = T(x, y, z, 0.019) + fold(x, y, z, 0.0026, 1); if (z > 0) d -= 0.0052 * ss(wd(y) + 0.008, wd(y) - 0.008, Math.abs(x)) * ss(0.02, 0.06, z); return d; };
    K.cut('chest', 'cloth', neck(fc, 0.53), [-0.32, -0.12, -0.19], [0.32, 0.6, 0.24], 0.0148, co, { ao: 0.7, drop: (x, y, z) => y < -0.09 });
    for (const e of [-1, 1]) K.on('chest', 'cloth', onFront(fc, [-0.02, 0.08, 0.19, 0.28, 0.37, 0.45, 0.49].map((y) => [e * wd(y), y]), 0.006, 0.0035, dk, { n: 26 }));
    collar(K, { r: 0.077, y: 0.515, h: 0.07, out: 0.14, dip: 0.14, col: co, edge: TR });
    { const at = []; for (let i = 0; i < 5; i++) { const y = 0.01 + i * 0.092; at.push([wd(y) - 0.024, y], [-wd(y) + 0.024, y]); } buttons(K, fc, at, 0.0135, BR); }
    // the shoulder straps, the belt, the coat's long skirt split behind
    for (const e of [-1, 1]) { K.on('chest', 'cloth', strap(fc, [[e * 0.118, 0.6, -0.004], [e * 0.17, 0.57, -0.004], [e * 0.24, 0.55, -0.002]], 0.052, 0.007, dk, { n: 10, crown: 0.003 })); const q = onto(fc, V3(e * 0.135, 0.6, -0.004)); K.on('chest', 'steel', tone(along(put(ball(1, 8), 0, 0.008, 0, 0, 0, 0, 0.01, 0.005, 0.01), q.p, q.n), BR)); }
    const fb = (x, y, z) => T(x, y, z, 0.024); belt(K, fb, -0.035, 0.05, dye(LE, { wear: 0.25 }), { metal: BR });
    drape(K, { fn: (x, y, z) => T(x, y, z, 0.021), y: -0.03, a0: 0.05, a1: PI * 2 - 0.05, len: 0.76, flare: 0.11, folds: 7, deep: 0.017, stiff: 0.3, n: 44, m: 7, col: dye(CO, { wear: 0.14, s: 3, dirt: 0.7, low: -0.66 }) });
    { const sl = sleeves(K, { g: 0.013, gl: 0.012, col: co }); cuff(K, sl.lo, -0.225, 0.07, dk, { th: 0.007, lift: 0.004 }); cuff(K, sl.lo, -0.186, 0.008, gold, { th: 0.009, lift: 0.004 }); }
    hands(K, { kind: ['fist', 'fist'], surf: 'hide', col: dye(0x6e675a, { wear: 0.18 }), cuff: false });
    // the keys: an iron ring as wide as a hand on the belt, eight of them
    { const c = V3(-0.196, -0.125, 0.085), L = [put(new THREE.TorusGeometry(0.052, 0.0036, 6, 26), c.x, c.y, c.z, 0, -1.05, 0)]; for (let i = 0; i < 8; i++) { const a = (i / 7 - 0.5) * 1.9, dx = Math.sin(a) * 0.052, k = [], ln = 0.062 + 0.018 * ((i * 5) % 3) / 2; k.push(put(new THREE.TorusGeometry(0.0085, 0.0022, 5, 12), 0, -0.007, 0)); k.push(put(cyl(0.0024, 0.0024, ln, 6), 0, -0.016 - ln / 2, 0)); k.push(put(box(0.012, 0.012, 0.0028, 0.0008), 0.006, -0.012 - ln, 0)); if (i % 2) k.push(put(box(0.009, 0.005, 0.0028, 0.0008), 0.005, 0.004 - ln, 0)); for (const g of k) { put(g, 0, 0, 0, 0, 1.2 * Math.sin(i * 2.3), a * 0.35); L.push(put(put(g, dx, -Math.cos(a) * 0.052, 0.002 * (i % 3)), c.x, c.y, c.z, 0, -1.05, 0)); } }
      K.on('chest', 'steel', ...L.map((g, i) => tone(g, i % 4 === 2 ? 0xb89a5a : 0x8c8a84))); const q = onto(fb, V3(-0.2, -0.036, 0.09)); K.on('chest', 'hide', tone(along(box(0.03, 0.012, 0.075, 0.004), q.p, q.n), dye(LE))); }
    // ---- the head: heavy, grey at the sides, a moustache brushed out to both sides
    const fn = face(K, { skull: ['long', { wj: 1.03, wn: 1.0, ang: 0.004, brow: 0.003, chin: 0.004, eye: -0.04 }], mc: -0.0014, P: { cw: 0.086, ck: 0.95, jaw: 1.1, jw: 0.0205, chin: 1.15, br: 1.2, nl: 1.05, nw: 1.12, wing: 1, lp: 0.7, hol: 0, op: 0.0013, ol: 0.0028 }, skin: SK, age: 0.8, red: 0.85, stub: 0.22, bh: 0x7a746a, brow: 0x5a5048, bs: 1.5, lift: -0.0022, iris: 0x56666c, shape: (d, x, y, z) => s.smin(d, s.ell(Math.abs(x), y, z, 0, -0.004, 0.036, 0.058, 0.03, 0.05), 0.02) });
    hair(K, fn, scalp(s, { r: 0.002, line: 0.2, nape: 0.045, st: (x, y, z) => 0.0014 * nz(x * 40, y * 40, z * 40) }), [-0.12, 0.02, -0.15], [0.12, 0.215, 0.1], strands(0x6a625a, 0.5));
    { const m = [[0, 0.0745, 0.1135], [0.016, 0.0725, 0.1115], [0.034, 0.066, 0.1], [0.05, 0.0655, 0.084], [0.061, 0.0745, 0.073]]; K.cut('head', 'skin', (x, y, z) => s.chain(Math.abs(x), y, z, m, 0.0105, 0.0032, 0.006) + 0.0012 * Math.sin(Math.abs(x) * 190 + y * 330), [-0.08, 0.05, 0.05], [0.08, 0.095, 0.135], 0.0062, strands(0x6e665c, 0.35, { run: (x, y, z) => y * 700 + Math.abs(x) * 260 }), { ao: 0.3 }); }
    // the cap: a flat crown leaning forward, a band with a gold cord, a stiff black peak, the bank's coin in front
    { const Q = { rx: 1, rz: 1.1, z: -0.016, y: 0.012, lean: 0.12, n: 32 }, cp = (x, y, z) => sc(co(x, y, z, 0, 0.4), 1.05);
      K.on('head', 'cloth', turned([[0.108, 0.172], [0.114, 0.176], [0.114, 0.214]], Object.assign({ col: dk }, Q)), turned([[0.112, 0.21], [0.1145, 0.216], [0.128, 0.236], [0.139, 0.257], [0.1385, 0.266], [0.13, 0.272], [0.1, 0.273], [0.05, 0.27], [0.0001, 0.269]], Object.assign({ col: cp }, Q)), turned([[0.139, 0.2575], [0.1422, 0.2605], [0.139, 0.2635]], Object.assign({ col: gold }, Q)));
      for (const y of [0.179, 0.2105]) K.on('head', 'cloth', turned([[0.113, y - 0.004], [0.117, y - 0.002], [0.117, y + 0.002], [0.113, y + 0.004]], Object.assign({ col: gold }, Q)));
      const pk = (u, v) => { const a = (u * 2 - 1) * 1.05, c = Math.max(0, Math.cos(a)); return [Math.sin(a) * 0.1145 * (1 + 0.1 * v), 0.186 - 0.0145 * c - 0.02 * v * c, Math.cos(a) * 0.125 * (1 + 0.36 * v * c ** 0.5) - 0.016]; }; K.on('head', 'gloss', plate(pk, { nu: 24, nv: 6, th: 0.0045, inner: 'full', inCol: 0.7, col: (u, v) => sc(lin(0x1c1a18), v > 0.86 ? 1.6 : 1) }, V3(0, -1, 0)));
      const cn = lathe([[0, 0.006], [0.0165, 0.006], [0.0185, 0.0085], [0.0215, 0.0085], [0.023, 0.005], [0.023, 0]].reverse(), 20); K.on('head', 'steel', tone(along(cn, V3(0, 0.195, 0.108), V3(0, 0.08, 1)), BR), tone(put(box(0.0045, 0.017, 0.003, 0.001), 0, 0.1955, 0.1155), 0x7a5c2c)); }
    // ---- the cash box: sheet iron with ribs, a hasp and a padlock, hung by its handle
    { const W = 0.27, H = 0.16, D = 0.17, st = steelDye(0x5c635e, 0.3), y0 = -0.045 - H / 2, L = [box(W, H, D, 0.007)]; for (const x of [-0.105, 0, 0.105]) L.push(put(box(0.016, H + 0.006, D + 0.006, 0.002), x, 0, 0)); L.push(put(box(W + 0.006, 0.006, D + 0.006, 0.002), 0, 0.028, 0)); const all = L.map((g, i) => tone(put(g, 0, y0, 0), i ? steelDye(0x474c48, 0.4) : st));
      all.push(tone(put(box(0.034, 0.06, 0.006, 0.002), 0, y0 + 0.02, D / 2 + 0.005), 0x8e8a7e), tone(put(box(0.036, 0.034, 0.016, 0.005), 0, y0 - 0.028, D / 2 + 0.013), 0xb08c48), tone(put(new THREE.TorusGeometry(0.0115, 0.003, 6, 14), 0, y0 - 0.009, D / 2 + 0.013), 0x9a968c), tone(tube([[-0.058, -0.046, 0], [-0.056, -0.012, 0], [-0.04, 0.0, 0], [0.04, 0.0, 0], [0.056, -0.012, 0], [0.058, -0.046, 0]], 0.0065, 24, 7), 0x6c6860)); for (const x of [-0.12, 0.12]) for (const y of [-0.06, 0.06]) all.push(tone(put(ball(0.0055, 6), x, y0 + y, D / 2 + 0.002), 0x9a968c)); K.on('off', 'steel', ...all); }
    K.hold = (f, p, o, dt, a0, a1) => { const w = 0.05 * Math.sin(f.t * 1.1); upright(f, a1.G, PI / 2 + 0.25 + w * 0.5); };
    const ST = { y: 0.94, b: 0.0, c: 0.0, R: [-0.25, -0.5, 0.17], RD: [0.35, 0.35, 0.85], rf: 0, re: [-0.55, -0.2, -0.85], L: [0.3, -0.59, 0.05], LD: [0.25, 0, 1], LK: [0, -1, 0], lk: 0.8, lf: 0, le: [0.45, -0.2, -0.9], f0: [-0.15, -0.02, -0.3], f1: [0.15, 0.05, 0.3] };
    K.P = { idle: pose(Object.assign({}, ST, { hp: 0.05 })), ready: pose(ST) };
    // (now and then he feels for the keys at his belt)
    K.work = (p, f, w, t) => { const k = ss(0.55, 0.75, Math.sin(t * 0.55)) * w; mv(p, 'R', 0.006 * Math.sin(t * 9) * k, 0.02 * k + 0.01 * Math.sin(t * 7) * k, 0.01 * k); p.hp += 0.3 * k; p.hy -= 0.25 * k; p.cr += 0.02 * Math.sin(t * 0.4); };
    K.acts = { greet: [1.5, (p, k, e, f) => { to(p, 'R', [-0.13, 0.2, 0.2], ss(0, 0.35, k) * ss(1, 0.62, k)); to(p, 'RD', [0.5, 0.6, -0.3], ss(0, 0.3, k) * ss(1, 0.7, k)); f.nod = 0.2 * e; }], deal: [1.4, (p, k, e, f) => { mv(p, 'L', -0.04 * e, 0.17 * e, 0.17 * e); to(p, 'R', [0.08, -0.3, 0.38], e); to(p, 're', [-0.9, -0.4, 0.3], e); bow(p, e, 0.5, f); }] };
  };

  // ---- the pawnbroker in the round counter of the merchant hall: a small stout man with a bald crown, a waistcoat, black oversleeves; a
  // loupe pushed up on his brow; he turns a coin before his eye
  MAKE.pawn = (K) => {
    const s = S(), T = trunk({ cw: 0.172, cd: 0.118, ww: 0.166, wd: 0.124, hw: 0.168, hd: 0.128, sx: 0.19, sl: 0.018, k: 0.84, belly: 0.085 }), SH = 0xcbbf9f, VE = 0x86683a, sh = dye(SH, { wear: 0.1, s: 4 }), ve = dye(VE, { wear: 0.16, s: 2 }), BK = 0x3a3632, SK = 0xb88c70, BR = 0xc09a50;
    K.build = slim(0.19, 0.177, 0.446);
    K.B = Object.assign({}, BODY, { shx: 0.19, shy: 0.454, hipx: 0.098 }); K.arm = 0.84; K.elb = 0.7; K.size = 0.92;
    legs(K, { col: dye(0x4e463c, { wear: 0.12, dirt: 0.4, low: -0.3 }), shoe: 'shoe', sc: dye(0x33261c, { wear: 0.2 }) });
    const vee = (x, y, z) => Math.max(Math.abs(x) - 0.014 - 0.36 * (y - 0.27), 0.25 - y, 0.02 - z), fs = (x, y, z) => T(x, y, z, 0.009) + fold(x, y, z, 0.0022, 3), pip = dye(0x4a3820), WC = { y1: 0.0, side: 0.128, hang: 0.5, deep: 0.036, run: 0.1, nv: 9, bt: [[0.235, 0.17, 0.105, 0.04, -0.025, -0.088], 0.0095, BR], pip: [0.017, pip, 0.25] }, fw = waistcoat(K, (x, y, z) => T(x, y, z, 0.018) + fold(x, y, z, 0.0016, 1), WC, ve), fv = (x, y, z) => { const ax = Math.abs(x); return s.smax(fw(x, y, z), -Math.min(s.ell(ax, y, z, 0.256, 0.43, 0, 0.088, 0.155, 0.2), s.ell(ax, y, z, 0, 0.61, 0, 0.088, 0.1, 0.16), vee(x, y, z)), 0.005); };
    K.cut('chest', 'cloth', neck(fs, 0.532), [-0.29, 0.2, -0.17], [0.29, 0.6, 0.2], 0.0155, sh, { drop: (x, y, z) => y < 0.21 });
    K.cut('chest', 'cloth', fv, [-0.27, WC.y1 - 0.085, -0.18], [0.27, 0.58, 0.29], 0.0145, ve, { ao: 0.6, drop: (x, y, z) => y < WC.y1 - 0.06 });
    // (the waistcoat's edges piped, its pockets, its watch chain; what is under it down to the thighs)
    const f2 = (x, y, z) => T(x, y, z, 0.0185); for (const e of [-1, 1]) K.on('chest', 'cloth', onFront(f2, [[e * 0.009, 0.262], [e * 0.045, 0.35], [e * 0.076, 0.43], [e * 0.1, 0.51]], 0.012, 0.004, pip, { n: 16 }), onFront(f2, [[e * 0.05, 0.112], [e * 0.09, 0.105], [e * 0.13, 0.112]], 0.011, 0.004, pip, { n: 8 }));
    { const c = [[0.002, 0.105], [0.03, 0.074], [0.062, 0.068], [0.092, 0.084], [0.108, 0.108]].map(([x, y]) => { const q = front(f2, x, y); return [q[0], q[1], q[2] + 0.006]; }); K.on('chest', 'steel', tone(tube(c, 0.0026, 26, 5), BR)); }
    trousers(K, T, dye(0x4e463c, { wear: 0.12 }));
    collar(K, { r: 0.066, y: 0.522, h: 0.04, turn: 0.85, a0: 0.2, out: 0.06, col: sh }); { const q = front(fs, 0, 0.5), z = q[2] + 0.012, tie = dye(0x6e3430, { wear: 0.12 }), bw = (e) => tone(put(ball(1, 10), e * 0.032, 0.512, z, 0, 0, e * 0.22, 0.03, 0.017, 0.009), tie); K.on('chest', 'cloth', bw(1), bw(-1), tone(put(box(0.017, 0.021, 0.016, 0.005), 0, 0.512, z + 0.003), tie)); for (const e of [-1, 1]) K.on('chest', 'cloth', ribbon([[e * 0.005, 0.507, z], [e * 0.016, 0.47, z + 0.006], [e * 0.022, 0.43, z + 0.01]], [1, 0, 0], 0.017, 0.003, tie, 6)); }
    { const sl = sleeves(K, { g: 0.017, gl: 0.008, deep: 0.005, col: sh, len: 0.1 }); K.cut('el', 'cloth', (x, y, z) => { const a = Math.atan2(x, z); return s.smax(s.cone(x, y, z, 0, -0.05, 0, 0, -0.3, 0, 0.055, 0.041) + 0.0032 * Math.sin(y * 96 + 2 * Math.sin(a * 2)), Math.max(y + 0.058, -0.262 - y), 0.006); }, [-0.09, -0.28, -0.09], [0.09, -0.04, 0.09], 0.0115, dye(BK, { wear: 0.3 }), { both: true, ao: 0.6 }); const fl = (x, y, z) => s.cone(x, y, z, 0, 0, 0, 0, -0.36, 0, 0.0595, 0.037); for (const y of [-0.064, -0.256]) cuff(K, fl, y, 0.014, dye(0x2a2622), { th: 0.004 }); }
    const hc = flesh(SK, { hand: true }); hands(K, { kind: ['pinch', 'open'], col: hc });
    K.on('ha0', 'steel', put(coin(0.0165, 0.003), -PINCH[0] + 0.006, PINCH[1] - 0.006, PINCH[2], 0.35, 0, PI / 2 - 0.5));
    // ---- the head: round and heavy, the crown bare, brown hair left over the ears
    const fn = face(K, { skull: ['round', { hl: 0.93 }], mc: 0.0018, fill: 1.3, P: { cw: 0.085, ck: 0.9, jaw: 1.08, jw: 0.021, chin: 0.92, br: 0.95, nl: 0.94, nw: 1.22, wing: 1.15, lp: 1.02, hol: 0, op: 0.0023, ol: 0.0034 }, skin: SK, age: 0.7, red: 0.95, stub: 0.16, bh: 0x6a5a4c, brow: 0x5a4636, bs: 1.1, lift: 0.0018, iris: 0x4a3a22, whole: true, shape: (d, x, y, z) => s.smin(d, s.ell(Math.abs(x), y, z, 0, -0.006, 0.034, 0.06, 0.03, 0.052), 0.022), marks: (x, y, z, c) => (y > 0.19 ? mix(c, sc(c, 1.12), 0.5) : c) });
    hair(K, fn, (x, y, z) => { const a = Math.abs(Math.atan2(x, z + 0.015)); let d = s.ell(Math.abs(x), y, z, 0, 0.138, -0.02, 0.107, 0.108, 0.121) + 0.0026 * Math.sin(Math.atan2(x, z) * 26 + y * 60) + 0.002 * nz(x * 40, y * 20, z * 40); d = s.smax(d, y - 0.178 - 0.012 * Math.sin(a * 7), 0.012); d = s.smax(d, (1.32 + 1.6 * Math.max(0, y - 0.15) - a) * 0.09, 0.008); d = s.smax(d, 0.13 - 0.075 * ss(1.4, 1.8, a) - 0.02 * ss(1.9, 2.5, a) - y, 0.006); return s.smax(d, -s.ell(Math.abs(x), y, z, 0.1, 0.108, 0.012, 0.022, 0.041, 0.03), 0.006); }, [-0.125, 0.02, -0.155], [0.125, 0.205, 0.04], strands(0x6a5038, 0.3));
    // the loupe on its band
    { K.on('head', 'hide', strap((x, y, z) => fn(x, 0.181, z) - 0.001, ring(0.2, 0.178, 14, 0.004), 0.013, 0.004, dye(0x3a2a1e, { wear: 0.2 }), { shut: true, n: 40 })); const at = V3(-0.034, 0.18, 0.094), n = V3(-0.1, 0.35, 1); K.on('head', 'steel', tone(along(lathe([[0.012, -0.004], [0.0165, -0.002], [0.0165, 0.012], [0.0215, 0.02], [0.0215, 0.034], [0.019, 0.034], [0.017, 0.024]], 16), at, n), 0x3a3834), tone(along(lathe([[0.0216, 0.03], [0.0228, 0.031], [0.0228, 0.035], [0.019, 0.0352]], 16), at, n), BR)); K.on('head', 'gloss', tone(along(put(ball(0.019, 12), 0, 0.022, 0, 0, 0, 0, 1, 0.28, 1), at, n), 0x31383c)); }
    // (leaning on the counter before him: it is as high as his ribs, 0.58 m off)
    const ST = { y: 0.93, pz: 0.17, b: 0.1, c: 0.05, L: [0.25, -0.387, 0.37], LK: [-0.25, -0.12, 1], LD: [-1, 0.12, 0], lk: 1, lf: 0, le: [0.75, -0.2, -0.6], R: [-0.13, -0.202, 0.37], RK: [0.75, 0.25, 0.6], RD: [0.35, 0.75, -0.35], rk: 1, rf: 0, re: [-0.7, -0.6, -0.2], f0: [-0.13, 0.14, -0.2], f1: [0.13, 0.22, 0.25] };
    K.P = { idle: pose(Object.assign({}, ST, { hp: 0.1, hy: -0.18 })), ready: pose(Object.assign({}, ST, { b: 0.07, R: [-0.19, -0.322, 0.37] })) };
    K.twist = 0.25;
    // (up before the eye, turned over; laid down; the next)
    K.work = (p, f, w, t) => { const k = (t / 6.4) % 1, up = ss(0.04, 0.2, k) * ss(0.86, 0.7, k) * w, dn = ss(0.8, 0.9, k) * ss(1, 0.94, k) * w; mv(p, 'R', 0.075 * up, 0.3 * up - 0.13 * dn, -0.04 * up + 0.04 * dn); const r = up * 0.5 * Math.sin(t * 1.9); p.RD = [p.RD[0] + r, p.RD[1], p.RD[2] + r * 0.6]; p.hp += 0.06 * up + 0.32 * (1 - up) * w; p.hy += -0.1 * up; };
    K.acts = { greet: [1.3, (p, k, e, f) => { bow(p, e, 0.55, f); mv(p, 'R', -0.02 * e, 0.06 * e, 0.03 * e); }], deal: [1.5, (p, k, e, f) => { mv(p, 'R', 0.02 * e, -0.02 * e, 0.1 * e); f.nod = 0.22 * Math.sin(k * PI * 3) * e; }] };
  };

  // ---- the medicine seller by the road: a woman of fifty in a madder headscarf and a shawl, a chest of drawers on her back, a tray of
  // bottles hung from her neck; she holds one of them up and turns it
  MAKE.road = (K) => {
    const s = S(), T = trunk({ cw: 0.156, cd: 0.106, ww: 0.142, wd: 0.108, hw: 0.172, hd: 0.13, sx: 0.161, sl: 0.03, k: 0.78, bust: 0.022, belly: 0.03, nk: 0.05 }), SK = 0xa87c5e, BL = dye(0xa89c80, { wear: 0.12, s: 2 }), SW = 0x5c6048, sw = dye(SW, { wear: 0.2, s: 6 }), IN = 0x46526a, WD = woodDye(0x7a5230), LE = dye(0x4a3424, { wear: 0.25 }), RED = 0x8c4232, red = dye(RED, { wear: 0.18, s: 1 });
    K.B = Object.assign({}, BODY, { shx: 0.161, shy: 0.44 }); K.arm = 0.78; K.elb = 0.6; K.size = 0.9; K.even = true;
    legs(K, { col: dye(0x54493c, { wear: 0.1, dirt: 0.5, low: -0.3 }), shoe: 'boot', sc: dye(0x4c3626, { wear: 0.3, dirt: 0.5, low: -0.07 }), hid: true });
    const f1 = (x, y, z) => T(x, y, z, 0.011) + fold(x, y, z, 0.0022, 2); K.cut('chest', 'cloth', f1, [-0.24, -0.12, -0.17], [0.24, 0.4, 0.22], 0.0155, BL, { drop: (x, y, z) => y < -0.09 || y > 0.37, ao: 0.6 });
    // the shawl, crossed and pinned over the breast
    const low = (a) => 0.18 + 0.06 * Math.cos(a * 2) - 0.09 * ss(0.6, 0, a) - 0.07 * ss(2.3, PI, a), f2 = cape(K, T, { g: 0.022, low, arm: 0.17, folds: 9, col: sw, y0: 0.02, fringe: dye(0x8a7a4c, { wear: 0.2 }) });
    K.on('chest', 'cloth', onFront(f2, [[-0.085, 0.51], [-0.04, 0.44], [0.03, 0.35], [0.075, 0.26], [0.09, 0.19]], 0.045, 0.007, sw, { n: 20, crown: 0.003 })); { const q = onto(f2, V3(...front(f2, 0.012, 0.385))); K.on('chest', 'steel', tone(along(lathe([[0, 0.012], [0.008, 0.011], [0.0165, 0.013], [0.019, 0.008], [0.019, 0]].reverse(), 14), q.p, q.n), 0xa8905a)); }
    // the skirt, the apron over it, a sash
    const fw = (x, y, z) => T(x, y, z, 0.016), dk = dye(IN, { wear: 0.16, s: 9, dirt: 0.7, low: -0.72 }); drape(K, { fn: fw, y: -0.03, len: 0.83, flare: 0.19, folds: 9, deep: 0.02, n: 46, m: 8, stiff: 0.25, col: dk });
    { const c = dye(0xa49878, { wear: 0.14, s: 5, dirt: 0.6, low: -0.5 }); panel(K, -0.8, 0.8, 6, (u, v, w, h) => sc(c(w, -h, 0.1), v > 0.97 || u < 0.02 || u > 0.98 ? 0.7 : 1 - 0.1 * Math.cos(w * PI * 2 * 9) * ss(0, 0.3, v))); }
    belt(K, (x, y, z) => T(x, y, z, 0.022), -0.03, 0.055, dye(RED, { wear: 0.2 }), { surf: 'cloth', buckle: false, th: 0.009, crown: 0.004 });
    const sl = sleeves(K, { g: 0.008, gl: 0.012, deep: 0.004, col: BL }); cuff(K, sl.lo, -0.235, 0.04, dye(0x8a7c60)); hands(K, { kind: ['pinch', 'fist'], col: flesh(SK, { hand: true }) });
    // ---- the chest on her back: drawers with brass knobs, a lid, a mat rolled on top, herbs and a gourd at its sides
    { const z = -0.232, y0 = -0.22, H = 0.56, W = 0.38, D = 0.2, L = [], dkw = (x, y, zz) => sc(WD(x, y, zz), 0.62); L.push(tone(put(box(W, H, D, 0.006), 0, y0 + H / 2, z), dkw)); L.push(tone(put(box(W + 0.03, 0.022, D + 0.03, 0.005), 0, y0 + H + 0.008, z), WD), tone(put(box(W + 0.02, 0.02, D + 0.02, 0.005), 0, y0 - 0.006, z), WD));
      const R = [3, 3, 4, 4, 2]; let y = y0 + H - 0.012; for (let r = 0; r < 5; r++) { const h = r === 4 ? 0.15 : 0.092, n = R[r], w = (W - 0.03) / n; for (let c = 0; c < n; c++) { const x = -W / 2 + 0.015 + w * (c + 0.5), g = put(box(w - 0.008, h - 0.01, 0.012, 0.003), x, y - h / 2, z - D / 2 - 0.004 + (r === 1 && c === 2 ? -0.018 : 0)); L.push(tone(g, (a, b, q) => sc(WD(a + c, b + r, q), 1.08))); K.on('chest', 'steel', tone(put(ball(0.0085, 8), x, y - h / 2, z - D / 2 - 0.016 + (r === 1 && c === 2 ? -0.018 : 0)), 0xb89650)); } y -= h + 0.0035; }
      K.on('chest', 'hide', ...L);
      const roll = (r, x, yy, zz, w, col) => { const g = put(cyl(r, r, w, 14), x, yy, zz, 0, 0, PI / 2), e = []; for (let i = 1; i < 4; i++) for (const q of [-1, 1]) e.push(tone(put(new THREE.TorusGeometry(r * i / 4, 0.002, 4, 14), x + q * w / 2, yy, zz, 0, PI / 2, 0), sc(lin(col), 0.5))); return [tone(g, dye(col, { wear: 0.25 })), ...e]; };
      K.on('chest', 'cloth', ...roll(0.055, 0, y0 + H + 0.072, z, 0.4, 0x8a7a54)); for (const x of [-0.12, 0.12]) K.on('chest', 'hide', tone(put(new THREE.TorusGeometry(0.0565, 0.005, 5, 18), x, y0 + H + 0.072, z, 0, PI / 2, 0), LE));
      // (herbs drying, tied by the stalks)
      const herb = (x, yy, zz, col, n, len) => { const out = [tone(put(cyl(0.012, 0.009, 0.03, 7), x, yy, zz), 0x8a7048)]; for (let i = 0; i < n; i++) { const a = i * 2.4, r = 0.006 + 0.02 * (i / n), l = len * (0.75 + 0.25 * Math.sin(i * 3.1)); out.push(tone(put(cyl(0.0015, 0.0022, l * 0.7, 4), x + Math.cos(a) * r * 0.6, yy - l * 0.35, zz + Math.sin(a) * r * 0.6), sc(lin(col), 0.7)), tone(put(ball(1, 6), x + Math.cos(a) * r * 1.5, yy - l * 0.82, zz + Math.sin(a) * r * 1.5, 0.2 * Math.sin(a), a, 0.2, 0.012, l * 0.28, 0.009), sc(lin(col), 0.85 + 0.3 * Math.sin(i * 1.7)))); } return out; };
      K.on('chest', 'cloth', ...herb(0.225, 0.27, z + 0.03, 0x6a7440, 9, 0.17), ...herb(0.222, 0.29, z - 0.06, 0x8a6e7c, 8, 0.14), ...herb(-0.224, 0.28, z - 0.05, 0xa08a48, 8, 0.15));
      K.on('chest', 'hide', tone(put(lathe([[0, -0.075], [0.03, -0.068], [0.044, -0.045], [0.04, -0.015], [0.02, 0.008], [0.026, 0.028], [0.018, 0.05], [0.009, 0.058], [0.009, 0.074]], 14), -0.235, 0.13, z + 0.03), dye(0xa8783c, { wear: 0.3 })), tone(tube([[-0.226, 0.2, z + 0.03], [-0.23, 0.24, z + 0.03], [-0.2, 0.33, z + 0.02]], 0.0028, 8, 5), 0x5a4630));
      for (const e of [-1, 1]) K.on('chest', 'hide', strap((x, yy, zz) => f2(x, yy, zz) - 0.003, [[e * 0.1, 0.33, -0.16], [e * 0.115, 0.52, -0.1], [e * 0.12, 0.58, -0.005], [e * 0.13, 0.5, 0.12], [e * 0.15, 0.36, 0.2], [e * 0.175, 0.24, 0.12], [e * 0.19, 0.16, 0.0]], 0.036, 0.006, LE, { n: 26 }), ribbon([[e * 0.2, 0.17, -0.0], [e * 0.2, 0.08, -0.09], [e * 0.17, -0.02, -0.16]], [0, 1, 0], 0.03, 0.005, LE, 6)); }
    // ---- the tray: its rim, what stands on it, the straps it hangs by
    { const y = -0.005, z = 0.31, W = 0.44, D = 0.23, L = [box(W, 0.012, D, 0.003)]; for (const e of [-1, 1]) L.push(put(box(W + 0.014, 0.042, 0.011, 0.003), 0, 0.017, e * D / 2), put(box(0.011, 0.042, D, 0.003), e * W / 2, 0.017, 0)); K.on('chest', 'hide', ...L.map((g) => tone(put(g, 0, y, z), WD)));
      const B = [[-0.17, -0.06, 0.02, 0.1, 0x5a7048, 0x6a4a20], [-0.115, -0.065, 0.021, 0.085, 0x7a5a34, 0x3c2414], [-0.06, -0.068, 0.018, 0.115, 0x466468, 0x28484c], [-0.005, -0.06, 0.023, 0.078, 0x8a7a50, 0x7a2c20], [0.055, -0.066, 0.019, 0.1, 0x5e6e62, 0xb09a60], [-0.165, 0.005, 0.021, 0.07, 0x70604a, 0x502c1c], [-0.105, 0.002, 0.018, 0.088, 0x6a7848, 0x3a4c20], [-0.045, 0.008, 0.02, 0.066, 0x4a5a6a, 0x202e3c], [-0.16, 0.065, 0.017, 0.06, 0x806a48, 0x642c1a], [-0.112, 0.062, 0.019, 0.062, 0x5a7048, 0x8a8a4a]];
      for (const [x, dz, r, h, g, f] of B) K.on('chest', 'gloss', put(bottle(r, h, g, { fill: f, level: 0.45 + 0.2 * Math.sin(x * 90), label: Math.sin(x * 50 + dz * 70) > 0 ? 0xc8ba94 : 0 }), x, y + 0.006, z + dz, 0, x * 9, 0));
      // (packets folded and tied, a mortar and its pestle)
      const pk = (x, dz, ry, h) => { const w = put(box(0.05, 0.014, 0.036, 0.003), x, y + 0.013 + h, z + dz, 0, ry, 0), t = put(box(0.004, 0.0152, 0.037, 0.0008), x, y + 0.0135 + h, z + dz, 0, ry, 0); K.on('chest', 'cloth', tone(w, dye(0xc4b48c, { wear: 0.2 })), tone(t, 0x8a3c2c)); }; pk(0.012, 0.03, 0.1, 0); pk(0.016, 0.034, -0.15, 0.0145); pk(-0.045, 0.068, 0.05, 0); pk(0.02, 0.078, 0.3, 0); pk(0.024, 0.076, 0.1, 0.0145);
      K.on('chest', 'hide', tone(put(lathe([[0.024, 0], [0.027, 0.004], [0.022, 0.012], [0.036, 0.022], [0.041, 0.05], [0.036, 0.05], [0.03, 0.024], [0, 0.016]], 16), 0.125, y + 0.006, z - 0.02), dye(0x7a7a74, { wear: 0.3 })), tone(put(lathe([[0, 0], [0.008, 0.002], [0.0065, 0.02], [0.005, 0.07], [0.008, 0.082], [0, 0.088]], 9), 0.12, y + 0.025, z - 0.022, 0.1, 0, -0.62), dye(0x8c8a82)));
      for (const e of [-1, 1]) K.on('chest', 'hide', ribbon([[e * (W / 2 - 0.004), y + 0.03, z - 0.08], [e * 0.19, 0.12, 0.215], (() => { const q = front(f2, e * 0.12, 0.42); return [q[0], q[1], q[2] + 0.004]; })()], [1, 0, 0], 0.026, 0.004, LE, 10), strap((x, yy, zz) => f2(x, yy, zz) - 0.002, [front(f2, e * 0.121, 0.41), [e * 0.108, 0.51, 0.1], [e * 0.08, 0.57, -0.01], [e * 0.05, 0.55, -0.09], [0, 0.53, -0.12]], 0.026, 0.005, LE, { n: 16 }));
      K.ed = [W / 2 - 0.004, y + 0.04, z + 0.035]; }
    { const g = bottle(0.0175, 0.1, 0x5a7048, { fill: 0x7a5a1c, level: 0.55 }); K.on('ha0', 'gloss', put(g, -PINCH[0], PINCH[1] - 0.012, PINCH[2] - 0.088, PI / 2, 0, 0)); }
    // ---- the head: broad cheeks, lines about the eyes; the scarf tied at the nape
    const fn = face(K, { skull: ['slim', { wc: 0.99, wj: 0.92, wn: 0.86, hl: 0.92, eye: 0.13, hol: 0.001, brow: -0.002, ang: -0.002 }], mc: 0.0022, P: { sock: 0.66, cw: 0.0805, ck: 0.8, jaw: 0.86, jw: 0.0148, chin: 0.8, br: 0.5, nl: 0.94, nw: 0.84, wing: 0.78, lp: 1.02, hol: 0, op: 0.0024, ol: 0.0036 }, fill: 0.95, skin: SK, age: 0.7, red: 0.9, brow: 0x3c2e26, bs: 0.62, lift: 0.001, iris: 0x3c2a18, lips: 0x8c4a40, lk: 0.5 });
    hair(K, fn, scalp(s, { r: 0.0035, line: 0.186, side: 0.07, nape: 0.0, st: (x, y, z, a) => 0.0012 * Math.sin(x * 190) + Math.max(0, y - 0.215) * 0.6 }), [-0.11, 0.06, -0.04], [0.11, 0.24, 0.12], strands(0x4a3a30, 0.45, { run: (x, y, z) => x * 420 + nz(x * 20, y * 20, z * 20) * 2 }), 0.0085);
    { const line = (a) => 0.207 - 0.055 * ss(0.4, 1.05, a) - 0.115 * ss(0.95, 1.5, a) - 0.02 * ss(2, 2.8, a), sf = (x, y, z) => { const a = Math.atan2(x, z + 0.015), aa = Math.abs(a); let d = s.ell(x, y, z, 0, 0.139, -0.024, 0.1125, 0.115, 0.124); d = s.smin(d, s.ell(x, y, z, 0, 0.035, -0.052, 0.075, 0.07, 0.062), 0.05); d = s.smin(d, s.ell(Math.abs(x), y, z, 0.094, 0.112, -0.014, 0.022, 0.044, 0.036), 0.03); d += 0.0032 * Math.sin((y - 0.05) * 62 + aa * 6.5) * ss(0.6, 1.8, aa) + 0.0012 * nz(x * 30, y * 30, z * 30); return s.smax(d, (line(aa) - y) * 0.9, 0.006); };
      K.cut('head', 'cloth', sf, [-0.13, 0.0, -0.17], [0.13, 0.265, 0.12], 0.0098, red, { ao: 0.5, drop: (x, y, z) => fn(x, y, z) < -0.012 });
      K.on('head', 'cloth', tone(put(ball(1, 9), 0, 0.03, -0.118, 0, 0, 0, 0.026, 0.02, 0.018), red)); for (const e of [-1, 1]) K.on('head', 'cloth', ribbon([[e * 0.006, 0.03, -0.125], [e * 0.03, -0.01, -0.148], [e * 0.045, -0.07, -0.15 + 0.01 * e], [e * 0.042, -0.115, -0.145]], [[0.9, 0.3 * e, 0], [0.9, 0.4 * e, 0], [1, 0, 0.1], [1, 0.1, 0.2]], 0.038, 0.004, red, 12)); }
    K.grab = (f, p, G0, G1) => { const v = onChest(f, K.ed), k = p.on2; if (k > 0) for (let e = 0; e < 3; e++) G1[e] += (v[e] - G1[e]) * k; };
    const ST = { y: 0.93, b: 0.03, c: 0.05, R: [-0.16, -0.2, 0.42], RD: [0.12, 1, -0.1], RK: [0.7, 0, 0.75], rk: 0.8, rf: 0, re: [-0.7, -0.75, -0.2], L: [0.2, -0.45, 0.3], LD: [0, 0.1, 1], LK: [-0.35, -0.9, 0], lk: 0.6, lf: 0, le: [0.75, -0.3, -0.6], f0: [-0.11, 0.0, -0.22], f1: [0.12, 0.05, 0.25] };
    K.P = { idle: Object.assign(pose(Object.assign({}, ST, { hp: 0.12, hy: -0.2 })), { on2: 1 }), ready: Object.assign(pose(Object.assign({}, ST, { R: [-0.14, -0.27, 0.46], c: 0.02 })), { on2: 1 }) };
    // (she turns the bottle against the light, sets it back among the others, takes it up again)
    K.work = (p, f, w, t) => { const k = (t / 7) % 1, up = ss(0.02, 0.16, k) * ss(0.72, 0.58, k) * w, dn = ss(0.66, 0.78, k) * ss(1, 0.9, k) * w; mv(p, 'R', 0.02 * up - 0.02 * dn, 0.17 * up - 0.12 * dn, -0.04 * up - 0.03 * dn); const r = up * Math.sin(t * 1.7); p.RD = [p.RD[0] + 0.45 * r, 1, p.RD[2] + 0.2 * Math.sin(t * 1.1) * up]; p.hp += -0.1 * up + 0.25 * dn; p.hy += -0.05 * up; };
    K.acts = { greet: [1.4, (p, k, e, f) => { bow(p, e, 0.5, f); mv(p, 'R', 0, 0.03 * e, 0.05 * e); }], deal: [1.6, (p, k, e, f) => { mv(p, 'R', 0.05 * e, 0.08 * e, 0.1 * e); f.nod = 0.2 * Math.sin(k * PI * 2.5) * e; }] };
  };

  // ---- the alchemist: a thin stooped old man in a long plum gown, a scorched leather apron, gauntlets to the elbow; goggles pushed up into
  // white hair; the stirring paddle of the cauldron in his left hand, a flask in his right, which he swirls and looks through
  MAKE.alch = (K) => {
    const s = S(), T = trunk({ cw: 0.156, cd: 0.1, ww: 0.13, wd: 0.098, hw: 0.152, hd: 0.112, sx: 0.178, sl: 0.036, k: 0.8, belly: 0.012, nk: 0.052 }), SK = 0xb8967e, PL = 0x564858, pl = dye(PL, { wear: 0.18, s: 7 }), AP = lin(0x6a4a30), LE = dye(0x3c2c20, { wear: 0.3 }), BR = 0xb08a48;
    K.build = slim(0.178, 0.167, 0.428);
    K.B = Object.assign({}, BODY, { shx: 0.178, shy: 0.434 }); K.arm = 0.8; K.elb = 0.7; K.size = 0.95;
    // (burns and splashes on the leather)
    const ap = (x, y, z) => { let c = sc(AP, 0.92 + 0.16 * nz2(x * 9, y * 9, z * 9)); const b = nz2(x * 13 + 5, y * 13 + 2, 0.3), q = nz2(x * 21 + 9, y * 17, 1.7); c = mix(c, lin(0x18120d), 0.85 * ss(0.38, 0.6, b)); c = mix(c, lin(0x8a8a50), 0.45 * ss(0.5, 0.62, q)); c = mix(c, lin(0x4a6a60), 0.4 * ss(-0.5, -0.62, q)); return c; };
    legs(K, { col: dye(0x3e3a38, { wear: 0.1 }), shoe: 'shoe', sc: dye(0x2e241c, { wear: 0.35, dirt: 0.5, low: -0.07 }), hid: true });
    const f1 = (x, y, z) => T(x, y, z, 0.014) + fold(x, y, z, 0.003, 5); K.cut('chest', 'cloth', neck(f1, 0.515), [-0.27, -0.12, -0.16], [0.27, 0.59, 0.19], 0.0152, pl, { drop: (x, y, z) => y < -0.09, ao: 0.6 });
    collar(K, { r: 0.062, y: 0.505, h: 0.055, out: 0.1, dip: 0.2, a0: 0.03, col: dye(0x42363e) }); drape(K, { fn: (x, y, z) => T(x, y, z, 0.016), y: -0.03, len: 0.84, flare: 0.13, folds: 8, deep: 0.017, n: 48, m: 9, stiff: 0.25, col: dye(PL, { wear: 0.18, s: 7, dirt: 0.8, low: -0.7 }) });
    // the apron: a bib with a pocket, held by a strap round the neck; its skirt long
    { const f2 = (x, y, z) => T(x, y, z, 0.021), bib = (u, v) => { const y = -0.05 + v * 0.42, w = 0.128 - 0.045 * ss(0.35, 1, v), q = front(f2, (u - 0.5) * 2 * w, y); return [q[0], q[1], q[2] + 0.002]; }; K.on('chest', 'hide', plate(bib, { nu: 14, nv: 14, th: 0.006, rim: 0.005, inner: 'full', inCol: 0.5, col: (u, v, p) => sc(ap(p.x, p.y, p.z), Math.abs(u - 0.5) > 0.46 || v > 0.96 ? 0.7 : 1) }, V3(0, 0.1, -0.2)));
      const pk = (u, v) => { const q = front(f2, (u - 0.5) * 0.15, 0.03 + v * 0.105); return [q[0], q[1], q[2] + 0.011 + 0.006 * Math.sin(u * PI)]; }; K.on('chest', 'hide', plate(pk, { nu: 8, nv: 5, th: 0.005, inner: 'full', col: (u, v, p) => sc(ap(p.x + 1, p.y, p.z), v > 0.9 || Math.abs(u - 0.5) > 0.44 ? 0.65 : 0.92) }, V3(0, 0.1, -0.2)));
      // (in the pocket: tongs, a glass rod, a folded paper)
      const z = front(f2, 0, 0.13)[2] + 0.012; K.on('chest', 'steel', tone(tube([[-0.035, 0.1, z], [-0.04, 0.16, z + 0.004], [-0.034, 0.21, z + 0.002], [-0.028, 0.16, z + 0.004], [-0.03, 0.1, z]], 0.0028, 16, 5), 0x8a8880)); K.on('chest', 'gloss', tone(put(cyl(0.003, 0.003, 0.13, 6), 0.03, 0.155, z, 0, 0, -0.12), 0x9ab0ac)); K.on('chest', 'cloth', tone(put(box(0.035, 0.05, 0.003, 0.0008), 0.002, 0.143, z, 0, 0, 0.1), 0xc2b48e));
      for (const e of [-1, 1]) K.on('chest', 'hide', strap((x, y, zz) => f1(x, y, zz) - 0.003, [front(f1, e * 0.076, 0.36), front(f1, e * 0.082, 0.44), [e * 0.08, 0.55, 0.03], [e * 0.066, 0.56, -0.05], [e * 0.02, 0.53, -0.12], [0, 0.525, -0.12]], 0.022, 0.005, LE, { n: 18 }));
      panel(K, -1.05, 1.05, 7, (u, v) => sc(ap((u - 0.5) * 0.5, -v * 0.7, 0.1), (v > 0.97 || u < 0.03 || u > 0.97 ? 0.6 : 1) * (1 - 0.35 * ss(0.55, 1, v))), { surf: 'hide', out: 0.008 });
      belt(K, (x, y, zz) => T(x, y, zz, 0.024), -0.035, 0.03, LE, { bx: 0.07, metal: 0x9a8a68 }); }
    { sleeves(K, { g: 0.014, gl: 0.012, deep: 0.0045, col: pl, len: 0.13 }); const gl = (x, y, z) => { const a = Math.atan2(x, z); return s.smax(s.cone(x, y, z, 0, -0.03, 0, 0, -0.29, 0, 0.0615, 0.039) + 0.003 * Math.sin(y * 80 + 2 * Math.sin(a * 2 + 1)) * ss(-0.06, -0.12, y), Math.max(y + 0.055, -0.285 - y), 0.005); }, gc = dye(0x54402c, { wear: 0.35, s: 2, dirt: 0.5, low: -0.2 });
      K.cut('el', 'hide', gl, [-0.1, -0.3, -0.1], [0.1, -0.04, 0.1], 0.0118, gc, { both: true, ao: 0.6 }); cuff(K, (x, y, z) => s.cone(x, y, z, 0, -0.03, 0, 0, -0.29, 0, 0.0615, 0.039), -0.066, 0.02, dye(0x33261a), { surf: 'hide' }); hands(K, { kind: ['pinch', 'fist'], surf: 'hide', col: dye(0x54402c, { wear: 0.3, s: 4 }) }); }
    // ---- the head: hollow cheeks, a long nose, eyebrows like brushes; white hair swept back to the collar, a pointed beard
    const fn = face(K, { skull: ['gaunt', { hl: 1.1, wf: 1.03, fore: 0.1, nose: 0.004 }], mc: -0.0004, P: { cw: 0.079, ck: 1.05, jaw: 0.9, jw: 0.0155, chin: 0.88, br: 1.15, nl: 1.35, nw: 0.96, wing: 0.9, lp: 0.62, hol: 1, op: 0.0021, ol: 0.0034 }, skin: SK, age: 1.3, red: 0.75, brow: null, iris: 0x5a6a5a, marks: (x, y, z, c) => (nz(x * 70, y * 70, z * 70) > 0.62 && y > 0.15 ? mix(c, lin(0x7a5236), 0.4) : c) });
    const wh = strands(0xb4aea2, 0.35, { gray: 0x8a857a, run: (x, y, z) => Math.atan2(x, 0.09 - z * 0.4) * 41 + y * 20 });
    K.cut('head', 'skin', (x, y, z) => { const ax = Math.abs(x); return s.chain(ax, y, z, [[0.013, 0.1475, 0.108], [0.03, 0.154, 0.108], [0.048, 0.152, 0.1], [0.062, 0.142, 0.092]], 0.0062, 0.003, 0.005) + 0.0014 * Math.sin(ax * 420 + y * 500); }, [-0.075, 0.13, 0.07], [0.075, 0.17, 0.125], 0.0058, wh, { ao: 0.3 });
    { const st = (x, y, z, a) => 0.0042 * Math.sin(Math.atan2(x, 0.09 - z * 0.4) * 17 + 1.6 * Math.sin(y * 26) + nz(x * 9, y * 9, z * 9)) + 0.0015 * Math.sin(Math.atan2(x, 0.09 - z * 0.4) * 41 + y * 20); hair(K, fn, (x, y, z) => { const ax = Math.abs(x), a = Math.abs(Math.atan2(x, z + 0.015)); let d = s.ell(ax, y, z, 0, 0.142, -0.022, 0.108, 0.113, 0.121); d = s.smin(d, s.ell(ax, y, z, 0.05, 0.03, -0.075, 0.055, 0.085, 0.04), 0.045); d = s.smin(d, s.ell(ax, y, z, 0.088, 0.09, -0.03, 0.024, 0.055, 0.04), 0.03) + st(x, y, z, a); const hl = 0.207 - 0.0 * a - 0.052 * ss(0.55, 1.15, a) - 0.12 * ss(1.35, 1.75, a) - 0.11 * ss(1.8, 2.5, a); return s.smax(s.smax(d, hl - y, 0.007), -s.ell(ax, y, z, 0.106, 0.112, 0.016, 0.022, 0.034, 0.024), 0.006); }, [-0.14, -0.08, -0.17], [0.14, 0.28, 0.11], wh, 0.0092); }
    beard(K, fn, { col: wh, off: 0.006, len: 0.105, w: 0.007, fwd: 0.012, top: 0.05, chin: 0.01, mo: 1 });
    // the goggles
    { const hr = (x, y, z) => s.ell(x, y, z, 0, 0.142, -0.022, 0.112, 0.117, 0.125); K.on('head', 'hide', strap(hr, ring(0.2, 0.206, 14, 0.012), 0.022, 0.005, LE, { shut: true, n: 40 })); for (const e of [-1, 1]) { const q = onto(hr, V3(e * 0.034, 0.222, 0.12)), n = q.n.clone().lerp(V3(0, 0.1, 1), 0.4).normalize(); K.on('head', 'steel', tone(along(lathe([[0.02, -0.006], [0.0275, -0.004], [0.0285, 0.012], [0.0315, 0.014], [0.0315, 0.024], [0.027, 0.025], [0.025, 0.018]], 18), q.p, n), BR)); K.on('head', 'gloss', tone(along(put(ball(0.0262, 12), 0, 0.016, 0, 0, 0, 0, 1, 0.22, 1), q.p, n), 0x24302e)); } K.on('head', 'hide', tone(put(box(0.022, 0.012, 0.012, 0.003), 0, 0.226, 0.105, -0.5), LE)); }
    // ---- the paddle: ash wood, stained dark where it has been in the brew; the flask, round, a finger of something amber in it
    { const wd = woodDye(0x8a6a44), dk = lin(0x33302a), c = (x, y, z) => mix(wd(x, y, z), dk, 0.85 * ss(0.05, 0.28, y)); K.on('off', 'hide', staff(1.36, 1.12, 0.0165, (x, y, z) => wd(x, y, z), { bend: 0.006, top: 0.95 }), tone(put(box(0.105, 0.24, 0.02, 0.009), 0.0, 0.36, 0), c), tone(put(box(0.05, 0.06, 0.021, 0.008), 0.0, 0.225, 0), c)); }
    { const g = lathe([[0, 0], [0.018, 0.001], [0.034, 0.012], [0.041, 0.032], [0.0405, 0.0335], [0.038, 0.05], [0.026, 0.064], [0.0125, 0.074], [0.0105, 0.13], [0.015, 0.134], [0.015, 0.139], [0.0085, 0.139]], 18); K.on('ha0', 'gloss', put(tone(g, (x, y, z) => (y < 0.033 ? lin(0xa8602a) : sc(lin(0x8aa096), 0.8 + 3 * y))), -PINCH[0], PINCH[1] - 0.012, PINCH[2] - 0.108, PI / 2, 0, 0)); }
    K.hold = (f, p, o, dt, a0, a1) => upright(f, [a1.G[0], 1.1, a1.G[2]], 0.5);
    const ST = { y: 0.935, b: 0.09, c: 0.13, R: [-0.17, -0.18, 0.37], RD: [0.15, 1, -0.05], RK: [0.75, 0, 0.7], rk: 0.8, rf: 0, re: [-0.75, -0.7, -0.2], L: [0.27, -0.33, 0.33], LD: [0, 1, 0], lf: 0, le: [0.75, -0.65, -0.25], f0: [-0.11, 0.0, -0.3], f1: [0.13, 0.08, 0.25] };
    K.P = { idle: pose(Object.assign({}, ST, { hp: 0.15, hy: -0.2 })), ready: pose(Object.assign({}, ST, { R: [-0.17, -0.27, 0.4], b: 0.07, c: 0.1 })) };
    // (a swirl or two, then up against the light)
    K.work = (p, f, w, t) => { const k = (t / 8) % 1, up = ss(0.42, 0.52, k) * ss(0.95, 0.85, k) * w, sw = ss(0.04, 0.1, k) * ss(0.42, 0.34, k) * w, a = t * 7; mv(p, 'R', 0.05 * up + 0.012 * Math.sin(a) * sw, 0.24 * up, 0.012 * Math.cos(a) * sw - 0.03 * up); p.RD = [p.RD[0] + 0.28 * Math.sin(a) * sw + 0.12 * Math.sin(t * 1.3) * up, 1, p.RD[2] + 0.28 * Math.cos(a) * sw]; p.hp += -0.3 * up; p.c -= 0.05 * up; };
    K.acts = { greet: [1.5, (p, k, e, f) => { bow(p, e, 0.45, f); mv(p, 'R', 0, 0.05 * e, 0.04 * e); }], deal: [1.8, (p, k, e, f) => { const a = k * 26; mv(p, 'R', 0.012 * Math.sin(a) * e, 0.14 * e, 0.06 * e); p.RD = [0.15 + 0.35 * Math.sin(a) * e, 1, 0.35 * Math.cos(a) * e]; f.nod = 0.15 * Math.sin(k * PI * 3) * e; }] };
  };

  // ---- the masked auctioneer: tall and thin, a tail coat of midnight blue over a brocade waistcoat, white gloves, the upper half of his face a
  // white mask; a sounding block on his left palm, the gavel in his right hand
  MAKE.auction = (K) => {
    const s = S(), T = trunk({ cw: 0.158, cd: 0.106, ww: 0.13, wd: 0.098, hw: 0.152, hd: 0.114, sx: 0.2, sl: 0.014, k: 0.86, nk: 0.052 }), CO = 0x2f3346, co = dye(CO, { wear: 0.12, s: 3 }), SAT = dye(0x23253a), VE = 0x8a6c3a, SK = 0xc09a82, BR = 0xc09a50, WHT = 0xc4beb0;
    K.build = slim(0.2, 0.177, 0.446);
    K.B = Object.assign({}, BODY, { shx: 0.2, shy: 0.458 }); K.arm = 0.86; K.elb = 0.8; K.size = 1.02;
    const TR = dye(0x3c3c44, { wear: 0.08 }); const stripe = (x, z) => 1 + 0.75 * ss(0.3, 0.95, Math.sin(Math.atan2(x, z) * 14)); legs(K, { col: (x, y, z, a, b) => sc(TR(x, y, z, a, b), stripe(x, z)), shoe: 'shoe', sc: dye(0x1e1a18, { wear: 0.06 }) }); trousers(K, T, (x, y, z, a, b) => { const k = Math.max(0, -0.05 - y) / 0.2; return sc(TR(x, y, z, a, b), stripe(Math.abs(x) - 0.1 - 0.019 * k, z - 0.055 * k)); });
    // the shirt's front and the waistcoat, seen where the coat stands open
    const vee = (x, y, z) => Math.max(Math.abs(x) - 0.012 - 0.33 * (y - 0.3), 0.28 - y, 0.02 - z), fs = (x, y, z) => T(x, y, z, 0.006), br = (x, y, z) => { const c = sc(lin(VE), 0.9 + 0.14 * nz2(x * 9, y * 9, z * 9)), p = Math.sin(x * 150 + 1.2 * Math.sin(y * 90)) * Math.sin(y * 120 + 1.2 * Math.sin(x * 80)); return p > 0.35 ? sc(c, 1.5) : c; };
    K.cut('chest', 'cloth', neck(fs, 0.53), [-0.15, 0.24, 0.0], [0.15, 0.6, 0.17], 0.0155, dye(WHT, { wear: 0.05 }), { drop: (x, y, z) => y < 0.25 || z < 0.01 });
    const WC = { y1: 0.012, side: 0.112, k: 0.015, arc: 1.3, nu: 34, nv: 11, bt: [[0.255, 0.19, 0.125, 0.06, -0.005, -0.07], 0.0085, BR] }, fv0 = (x, y, z) => T(x, y, z, 0.013), fw = waistcoat(K, fv0, WC, br), fv = (x, y, z) => s.smax(fw(x, y, z), -vee(x, y, z), 0.004); { const pp = dye(0x5a4420); for (const e of [-1, 1]) K.on('chest', 'cloth', onFront(fv0, [[e * 0.004, 0.292], [e * 0.028, 0.35], [e * 0.055, 0.43], [e * 0.078, 0.5]], 0.011, 0.0035, pp, { n: 16 })); } K.cut('chest', 'cloth', neck(fv, 0.545), [-0.18, WC.y1 - 0.085, -0.02], [0.18, 0.59, 0.17], 0.0125, br, { ao: 0.5, drop: (x, y, z) => z < 0.0 || y < WC.y1 - 0.06 });
    { const c = [[-0.002, 0.125], [-0.03, 0.09], [-0.062, 0.082], [-0.09, 0.098]].map(([x, y]) => { const q = front(fv0, x, y); return [q[0], q[1], q[2] + 0.005]; }); K.on('chest', 'steel', tone(tube(c, 0.0022, 22, 5), BR)); }
    // the cravat: folds at the throat, a pin
    { const q = front(fs, 0, 0.47)[2]; const B = [[0.51, 0.036, 0.022, 0.01], [0.478, 0.031, 0.026, 0.014], [0.44, 0.029, 0.03, 0.012], [0.4, 0.033, 0.034, 0.006]]; K.cut('chest', 'cloth', (x, y, z) => { let d = 1; for (const [b, w, h, k] of B) d = s.smin(d, s.ell(x, y, z, 0, b, q + k - 0.004, w, h, 0.0125), 0.006); return d + 0.0028 * Math.sin(x * 330 + 0.8 * Math.sin(y * 70)) * ss(0.47, 0.4, y) + 0.0014 * Math.sin(y * 260 + 60 * Math.abs(x)) * ss(0.44, 0.49, y); }, [-0.05, 0.355, q - 0.03], [0.05, 0.545, q + 0.04], 0.0062, dye(0xd0cabb, { wear: 0.05 }), { ao: 0.8 }); K.on('chest', 'steel', tone(put(ball(0.0075, 9), 0, 0.482, q + 0.03), 0x8c2c34), tone(put(new THREE.TorusGeometry(0.0085, 0.002, 6, 14), 0, 0.482, q + 0.028), BR)); collar(K, { r: 0.061, y: 0.51, h: 0.05, out: 0.08, dip: 0.14, a0: 0.24, col: dye(0xd0cabb, { wear: 0.05 }) }); }
    // the coat: cut away in front, wide satin lapels, tails to the calf
    const edge = (y) => 0.1 + 0.028 * ss(0.12, 0.42, y) + 0.05 * ss(0.05, -0.12, y), fo = (x, y, z) => s.smin(T(x, y, z, 0.021) + fold(x, y, z, 0.0018, 2), hips(s, Math.abs(x), y, z, 0.0165), 0.02), fc = neck((x, y, z) => s.smax(fo(x, y, z), z > 0 ? edge(y) + 0.014 * ss(0.13, 0.09, y) - Math.abs(x) : -1, 0.005), 0.54);
    K.cut('chest', 'cloth', fc, [-0.27, -0.12, -0.17], [0.27, 0.6, 0.19], 0.0138, co, { ao: 0.5, drop: (x, y, z) => y < -0.08 });
    // (below the lapels its fronts are cut clean, down to where the tails begin)
    for (const e of [-1, 1]) K.on('chest', 'cloth', plate((u, v) => { const y = 0.125 - 0.225 * v, q = front(fo, edge(y) + 0.022 * ss(-0.035, -0.105, y), y), a0 = Math.atan2(q[0], q[2]), a = a0 + (1.6 - a0) * u, p = rad(fo, a, y), r = hyp(p[0], p[2]), k = 1 + (v < 0.05 ? -0.001 : 0.0014 - 0.003 * ss(0.8, 1, u) - 0.008 * ss(0.68, 0.84, v) * ss(0.3, 0.6, u)) / r; return [e * p[0] * k, y, p[2] * k]; }, { nu: 11, nv: 16, th: 0.004, inner: 'full', inCol: 0.5, edges: { v0: false }, col: (u, v, p, n) => co(p.x, p.y, p.z, n.x, n.y) }, V3(0, 0, 0)));
    for (const e of [-1, 1]) K.on('chest', 'cloth', onFront((x, y, z) => fo(x, y, z) - 0.0025, [0.12, 0.08, 0.04, 0.0, -0.035, -0.065, -0.09, -0.108].map((y) => [e * (edge(y) + 0.001 + 0.022 * ss(-0.035, -0.105, y)), y]), 0.012, 0.004, SAT, { n: 22 }));
    for (const e of [-1, 1]) { const f2 = (x, y, z) => fo(x, y, z) - 0.002, lp = (u, v) => { const y = 0.09 + v * 0.43, wd = 0.012 + 0.056 * Math.sin(Math.min(1, v * 1.25) * PI * 0.5) * (1 - 0.35 * ss(0.85, 1, v)), q = front(f2, e * (edge(y) - 0.004 + u * wd), y); return [q[0], q[1], q[2] + 0.003 + 0.006 * Math.sin(u * PI)]; }; K.on('chest', 'hide', plate(lp, { nu: 6, nv: 16, th: 0.004, inner: 'full', col: (u, v, p) => sc(SAT(p.x, p.y, p.z, 0, 0), u > 0.9 ? 0.7 : 1) }, V3(0, 0.3, -0.3))); buttons(K, f2, [[e * (edge(0.04) + 0.02), 0.04], [e * (edge(-0.02) + 0.022), -0.02]], 0.0095, BR); }
    collar(K, { r: 0.077, y: 0.515, h: 0.05, turn: 0.8, a0: 0.75, out: 0.14, dip: 0.1, col: SAT });
    drape(K, { fn: (x, y, z) => s.smin(T(x, y, z, 0.022), hips(s, Math.abs(x), y, z, 0.0185), 0.02), y: -0.055, a0: 1.05, a1: PI * 2 - 1.05, len: (u) => 0.72 - 0.34 * ss(0.32, 0.5, Math.abs(u - 0.5)), flare: 0.05, folds: 5, deep: 0.008, n: 26, m: 7, stiff: 0.45, col: dye(CO, { wear: 0.12, s: 3 }), hem: 0.75 });
    { const sl = sleeves(K, { g: 0.009, gl: 0.007, deep: 0.0026, col: co }); cuff(K, sl.lo, -0.232, 0.055, SAT, { surf: 'hide' }); cuff(K, sl.lo, -0.268, 0.022, dye(0xd0cabb), { th: 0.003 }); hands(K, { kind: ['fist', 'flat'], surf: 'hide', col: dye(0xc8c2b4, { wear: 0.1 }) }); }
    // the gavel, its block
    { const wd = woodDye(0x6a3a24), h = [cyl(0.0085, 0.0075, 0.24, 9)], hd = lathe([[0, -0.052], [0.024, -0.052], [0.029, -0.046], [0.029, -0.036], [0.0235, -0.03], [0.026, -0.012], [0.026, 0.012], [0.0235, 0.03], [0.029, 0.036], [0.029, 0.046], [0.024, 0.052], [0, 0.052]], 18); put(h[0], 0, 0.07, 0); K.on('wep', 'gloss', tone(h[0], wd), tone(put(ball(0.0125, 9), 0, -0.05, 0), wd), tone(put(hd, 0, 0.185, 0, PI / 2, 0, 0), wd)); K.on('wep', 'steel', tone(put(new THREE.TorusGeometry(0.0262, 0.0022, 6, 20), 0, 0.185, 0), BR)); const b = lathe([[0, 0], [0.05, 0], [0.053, 0.006], [0.046, 0.014], [0.05, 0.022], [0.046, 0.028], [0, 0.028]], 22); K.on('ha1', 'gloss', tone(put(b, -0.012, -0.08, 0, 0, 0, PI / 2), wd)); }
    // ---- the head: a long pale jaw, a thin smile under the mask; black hair oiled back
    const fn = face(K, { skull: ['long', { wf: 0.94, wc: 0.92, wj: 0.86, hl: 1.09, ang: -0.001, chin: 0.006, bone: 0.004 }], mc: 0.0012, P: { cw: 0.0775, ck: 0.98, jaw: 0.94, jw: 0.016, chin: 1.0, br: 0.9, nl: 1.1, nw: 0.9, wing: 0.84, lp: 0.8, hol: 0.5, op: 0.0026, ol: 0.0036 }, skin: SK, age: 0.55, red: 0.35, stub: 0.1, bh: 0x2a2628, brow: null, iris: 0x7a5a2a, lips: 0x8a4a48, lk: 0.5 });
    hair(K, fn, (x, y, z) => { const ax = Math.abs(x), a = Math.abs(Math.atan2(x, z + 0.015)); let d = s.ell(ax, y, z, 0, 0.143, -0.02, 0.1045, 0.1105, 0.119) + 0.0011 * Math.sin(Math.atan2(x, 0.1 + 0.4 * z) * 60); d = s.smin(d, s.ell(ax, y, z, 0, 0.05, -0.085, 0.05, 0.045, 0.03), 0.03); const hl = 0.197 + 0.018 * ss(0.15, 0.55, a) - 0.075 * ss(0.65, 1.15, a) - 0.055 * ss(1.35, 1.8, a) - 0.045 * ss(1.9, 2.5, a); d = s.smax(d, hl - y, 0.005); return s.smax(d, -s.ell(ax, y, z, 0.1, 0.108, 0.012, 0.022, 0.041, 0.03), 0.006); }, [-0.12, 0.0, -0.155], [0.12, 0.27, 0.11], strands(0x221e20, 0.12, { run: (x, y, z) => Math.atan2(x, 0.1 + 0.4 * z) * 120 }), 0.0085);
    { const lowm = (ax) => 0.0745 + 0.012 * ss(0.012, 0.05, ax) + 0.034 * ss(0.052, 0.082, ax), top = (ax) => 0.176 + 0.008 * ss(0.01, 0.05, ax) - 0.02 * ss(0.055, 0.08, ax), ey = (ax, y) => (hyp((ax - 0.0345) / 0.0205, (y - 0.1215 - 0.12 * (ax - 0.034)) / 0.0105) - 1) * 0.0105, sm = (x, y, z) => { const ax = Math.abs(x); let d = s.smin(fn(x, y, z), s.cone(ax, y, z, 0, 0.142, 0.094, 0, 0.09, 0.127, 0.014, 0.0135), 0.02); d = s.smin(d, s.ell(ax, y, z, 0.036, 0.124, 0.07, 0.034, 0.022, 0.03), 0.02); return d - 0.0042; };
      K.cut('head', 'gloss', (x, y, z) => { const ax = Math.abs(x); return s.smax(s.smax(sm(x, y, z), Math.max(lowm(ax) - y, y - top(ax), ax - 0.081, 0.012 - z), 0.0025), -ey(ax, y), 0.002); }, [-0.09, 0.06, 0.0], [0.09, 0.2, 0.16], 0.0052, (x, y, z) => sc(lin(0x2a2228), 0.97 + 0.05 * nz(x * 30, y * 30, z * 30)), { ao: 0.5, drop: (x, y, z) => fn(x, y, z) < -0.003 || z < 0.016 });
      const on = (x, y) => { const q = front(sm, x, y); return [q[0], q[1], q[2] + 0.0004]; }; for (const e of [-1, 1]) { K.on('head', 'steel', tone(tube(Array.from({ length: 18 }, (_, i) => { const a = i / 18 * PI * 2, u = 0.0345 + Math.cos(a) * 0.022, v = 0.1215 + 0.12 * (u - 0.034) + Math.sin(a) * 0.0118; return on(e * u, v); }), 0.0013, 40, 5, true), BR)); const L = []; for (let i = 0; i <= 12; i++) { const u = i / 12 * 0.074; L.push(on(e * u, lowm(u) + 0.0025)); } K.on('head', 'steel', tone(tube(L, 0.0014, 30, 5), BR)); }
      K.on('head', 'hide', strap((x, y, z) => s.ell(x, y, z, 0, 0.143, -0.02, 0.105, 0.111, 0.1195), [[0.081, 0.135, 0.035], [0.104, 0.142, 0.0], [0.1, 0.142, -0.05], [0, 0.145, -0.14], [-0.1, 0.142, -0.05], [-0.104, 0.142, 0.0], [-0.081, 0.135, 0.035]], 0.009, 0.003, dye(0x14100f), { n: 40 })); }
    const ST = { y: 0.955, b: 0.0, c: -0.02, L: [0.13, -0.4, 0.34], LK: [-0.15, 0.05, 1], LD: [1, 0.1, 0.15], lk: 1, lf: 0, le: [0.8, -0.5, -0.4], R: [-0.17, -0.27, 0.33], RD: [0.35, 0.92, 0.1], RK: [0.2, -0.3, 1], rk: 0.4, rf: 0, re: [-0.85, -0.5, -0.25], f0: [-0.1, -0.03, -0.35], f1: [0.12, 0.07, 0.4] };
    K.P = { idle: pose(Object.assign({}, ST, { hp: 0.05, hy: 0.1 })), ready: pose(ST) };
    // (the gavel laid down on the block: k 0 up, 1 down)
    const knock = (p, k) => { to(p, 'R', [-0.02, -0.309, 0.222], k); to(p, 'RD', [0.72, -0.05, 0.62], k); to(p, 'RK', [0, -0.95, 0.1], k); p.rk += (1 - p.rk) * k; };
    K.work = (p, f, w, t) => { const k = (t / 5.5) % 1, a = ss(0.5, 0.56, k) * ss(0.9, 0.78, k), b = 0.35 * Math.max(0, Math.sin((k - 0.56) / 0.2 * PI * 2)) * (k > 0.56 && k < 0.76 ? 1 : 0); knock(p, (a - b) * w); p.t += 0.08 * Math.sin(t * 0.7) * w; };
    K.acts = { greet: [1.6, (p, k, e, f) => { bow(p, e, 1, f); to(p, 'R', [-0.3, -0.2, 0.36], e * 0.8); }], deal: [1.5, (p, k, e, f) => { const q = ss(0, 0.16, k) * ss(1, 0.75, k), up = Math.max(0, Math.sin(k * PI * 6)) * (k < 0.7 ? 1 : 0); knock(p, U.clamp(q - 0.75 * up, 0, 1)); f.nod = 0.12 * e; }] };
  };

  // ---- the priestess of the offering altar: a small old woman, upright, in undyed vestments with a stole of worn cloth of gold, a tall cap
  // and a veil behind; she holds the bowl of offerings before her in both hands
  MAKE.offering = (K) => {
    const s = S(), T = trunk({ cw: 0.146, cd: 0.096, ww: 0.134, wd: 0.1, hw: 0.158, hd: 0.118, sx: 0.165, sl: 0.034, k: 0.76, bust: 0.012, belly: 0.015, nk: 0.05 }), IV = 0xbcae8e, iv = dye(IV, { wear: 0.12, s: 5 }), GO = lin(0xa9813c), SK = 0xb08e78, BR = 0xb8924a;
    K.B = Object.assign({}, BODY, { shx: 0.165, shy: 0.436 }); K.arm = 0.76; K.elb = 0.6; K.size = 0.89; K.lamp = 0.34;
    // (the weave of the stole: lozenges, a border)
    const gold = (u, v) => { const a = Math.abs(((u * 2 + v * 14) % 1 + 1) % 1 - 0.5) + Math.abs(((v * 14 - u * 2) % 1 + 1) % 1 - 0.5); return sc(GO, u < 0.1 || u > 0.9 ? 0.55 : a > 0.62 ? 1.45 : 0.95); };
    legs(K, { col: dye(0x6a604e, { wear: 0.1 }), shoe: 'shoe', sc: dye(0x5a4632, { wear: 0.2 }), hid: true });
    const f1 = (x, y, z) => T(x, y, z, 0.018) + fold(x, y, z, 0.0028, 4); K.cut('chest', 'cloth', neck(f1, 0.515), [-0.26, -0.12, -0.17], [0.26, 0.58, 0.2], 0.0152, iv, { drop: (x, y, z) => y < -0.09, ao: 0.6 });
    drape(K, { fn: (x, y, z) => T(x, y, z, 0.021), y: -0.02, len: 0.98, flare: 0.13, folds: 9, deep: 0.02, n: 54, m: 9, stiff: 0.22, col: dye(IV, { wear: 0.12, s: 5, dirt: 0.5, low: -0.93 }) });
    // the stole: round the neck, down both sides of the front, over the skirt
    { const f2 = (x, y, z) => T(x, y, z, 0.021), cs = (x, y, z) => gold(((x * (x < 0 ? -1 : 1) - 0.06) / 0.066) + 0.5, y); for (const e of [-1, 1]) K.on('chest', 'cloth', strap(f2, [[e * 0.002, 0.47, -0.16], [e * 0.045, 0.505, -0.11], [e * 0.078, 0.535, -0.03], front(f2, e * 0.075, 0.45), front(f2, e * 0.066, 0.3), front(f2, e * 0.062, 0.12), front(f2, e * 0.06, -0.03)], 0.066, 0.006, cs, { n: 44, crown: 0.001 }));
      const fr = (u, v) => (v > 0.94 ? sc(GO, 0.6) : gold(u, -v * 0.75)); panel(K, 0.22, 0.68, 7, fr, { of: 0, out: 0.008 }); panel(K, -0.68, -0.22, 7, fr, { of: 0, out: 0.008 }); }
    belt(K, (x, y, z) => T(x, y, z, 0.027), -0.02, 0.05, dye(0x6e2e2c, { wear: 0.2 }), { surf: 'cloth', buckle: false, th: 0.008, crown: 0.004 }); { const q = front((x, y, z) => T(x, y, z, 0.036), 0, -0.03); for (const e of [-1, 1]) K.on('chest', 'cloth', ribbon([[e * 0.01, -0.02, q[2] + 0.004], [e * 0.024, -0.12, q[2] + 0.03], [e * 0.03, -0.24, q[2] + 0.05]], [1, 0, 0], 0.034, 0.004, dye(0x6e2e2c, { wear: 0.2 }), 8)); K.on('chest', 'cloth', tone(put(ball(1, 9), 0, -0.02, q[2] + 0.006, 0, 0, 0, 0.026, 0.022, 0.014), dye(0x6e2e2c))); }
    collar(K, { r: 0.062, y: 0.505, h: 0.05, out: 0.08, dip: 0.16, col: iv, edge: 0xa9813c });
    { const sl = sleeves(K, { g: 0.012, gl: 0.012, wide: 0.052, len: 0.235, deep: 0.004, col: iv }); cuff(K, sl.lo, -0.215, 0.034, (x, y, z) => gold(0.5, Math.atan2(x, z) * 0.2), { th: 0.005, n: 30 }); hands(K, { kind: ['flat', 'flat'], col: flesh(SK, { hand: true }) }); bareArms(K, flesh(SK)); }
    // the bowl of beaten bronze and what is in it
    { const b = lathe([[0.045, 0], [0.05, 0.004], [0.044, 0.012], [0.07, 0.022], [0.11, 0.05], [0.128, 0.084], [0.133, 0.086], [0.133, 0.09], [0.125, 0.09], [0.104, 0.054], [0.06, 0.03], [0, 0.026]], 26), g = (x, y, z) => { const a = Math.atan2(x, z); return sc(lin(BR), 0.85 + 0.2 * Math.sin(a * 24) * Math.sin(y * 260) * ss(0.02, 0.04, y) + 0.1 * nz(x * 20, y * 20, z * 20)); }; const L = [tone(b, g)]; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.088 * Math.sqrt((i + 0.5) / 26); L.push(put(coin(0.0165, 0.0032, i % 5 === 2 ? 0xa8a49a : 0xc49a44), Math.cos(a) * r, 0.066 + 0.024 * (1 - r / 0.09) + 0.002 * (i % 3), Math.sin(a) * r, 0.5 * Math.sin(i * 1.9), 0, 0.5 * Math.cos(i * 2.7))); } K.on('off', 'steel', ...L); K.on('off', 'gloss', tone(put(ball(0.012, 9), 0.03, 0.088, 0.03), 0x7a2430), tone(put(ball(0.0095, 9), -0.045, 0.082, 0.01), 0x2f5a4a)); }
    // ---- the head: thin, lined, the hair drawn away under a white coif; the cap with its gold bands, the veil
    const fn = face(K, { skull: ['gaunt', { wj: 0.82, hl: 1.0, hol: -0.0065, eye: 0.12, brow: -0.001, ang: -0.003, chin: 0.001 }], mc: 0.0004, P: { sock: 0.75, cw: 0.0775, ck: 1.12, jaw: 0.86, jw: 0.0142, chin: 0.82, br: 0.55, nl: 1.12, nw: 0.86, wing: 0.82, lp: 0.7, hol: 0.7, op: 0.0021, ol: 0.0034 }, fill: 0, skin: SK, age: 1.4, red: 0.5, brow: 0x8a8278, bs: 0.65, iris: 0x54605e, lips: 0x8a5a50, lk: 0.5 });
    { const line = (a) => 0.196 - 0.07 * ss(0.45, 1.05, a) - 0.13 * ss(0.95, 1.4, a) - 0.03 * ss(1.6, 2.4, a), f = (x, y, z) => { const ax = Math.abs(x), a = Math.abs(Math.atan2(x, z + 0.015)); let d = s.ell(ax, y, z, 0, 0.14, -0.02, 0.1065, 0.109, 0.118); d = s.smin(d, s.cone(ax, y, z, 0, 0.08, -0.018, 0, -0.03, -0.014, 0.082, 0.07), 0.04); d = s.smin(d, s.ell(ax, y, z, 0.09, 0.112, -0.012, 0.02, 0.046, 0.034), 0.03); d += 0.0016 * Math.sin(y * 90 + a * 5) * ss(0.8, 1.6, a); const h = a < 1.15 ? line(a) : line(a); d = s.smax(d, h - y, 0.005); return d; };
      const chin = (x, y, z) => { const ax = Math.abs(x); let d = s.smin(fn(x, y, z) - 0.0045, s.cone(ax, y, z, 0, 0.03, 0.0, 0, -0.045, -0.008, 0.07, 0.068), 0.03); d = s.smax(d, y - 0.002 - 0.75 * Math.max(0, ax - 0.012) - 0.06 * ss(0.045, 0.015, z), 0.005); return d + 0.0012 * Math.sin(y * 120 + ax * 30); }; const cf = dye(0xcac2ae, { wear: 0.08 });
      K.cut('head', 'cloth', (x, y, z) => s.smax(Math.min(f(x, y, z), chin(x, y, z)), -0.05 - y, 0.004), [-0.125, -0.06, -0.16], [0.125, 0.27, 0.125], 0.0092, cf, { ao: 0.5, drop: (x, y, z) => fn(x, y, z) < -0.01 || (y > 0.225 && hyp(x, z + 0.02) < 0.08) });
      // (its edge about the face, turned in: laid where the coif meets the skin)
      if (!DRY) { const W = (x, y, z) => Math.min(f(x, y, z), chin(x, y, z)), c0 = new THREE.CatmullRomCurve3([[0.083, 0.19, 0.03], [0.0845, 0.15, 0.022], [0.0845, 0.107, 0.02], [0.071, 0.039, 0.03], [0.0416, 0.019, 0.06], [0.022, 0.006, 0.075], [0, 0, 0.08]].map((q) => V3(...q))), M = 18; let L = []; for (let i = 0; i <= M; i++) { let p = c0.getPoint(i / M); for (let k = 0; k < 14; k++) { p = onto(W, p).p; p = onto(fn, p).p; } L.push(i === M ? V3(0, p.y, p.z) : p); }
        L = L.concat(L.slice(0, M).reverse().map((p) => V3(-p.x, p.y, p.z))); for (let k = 0; k < 2; k++) L = L.map((p, i) => (i && i < L.length - 1 ? p.clone().multiplyScalar(2).add(L[i - 1]).add(L[i + 1]).multiplyScalar(0.25) : p)); K.on('head', 'cloth', tone(tube(L.map((p) => { const q = onto(fn, p); return [q.p.x + q.n.x * 0.0035, q.p.y + q.n.y * 0.0035, q.p.z + q.n.z * 0.0035]; }), 0.0066, 60, 8), cf)); } }
    { const Q = { rx: 0.98, rz: 1.1, z: -0.022, lean: 0.07, n: 32 }, cp = (x, y, z) => iv(x, y, z, 0, 0.3), bd = (x, y, z) => gold(0.5, Math.atan2(x, z) * 0.13); K.on('head', 'cloth', turned([[0.108, 0.187], [0.114, 0.19], [0.119, 0.33], [0.116, 0.342], [0.07, 0.352], [0.0001, 0.355]], Object.assign({ col: cp }, Q)), turned([[0.1145, 0.19], [0.1172, 0.192], [0.1182, 0.222], [0.1155, 0.224]], Object.assign({ col: bd }, Q)), turned([[0.1185, 0.306], [0.1212, 0.308], [0.122, 0.328], [0.1195, 0.33]], Object.assign({ col: bd }, Q))); K.on('head', 'steel', tone(along(lathe([[0, 0.006], [0.0125, 0.006], [0.015, 0.009], [0.0185, 0.0085], [0.0195, 0]].reverse(), 18), V3(0, 0.198 + 0.0, 0.106), V3(0, 0.05, 1)), BR)); }
    drape(K, { bone: 'head', at: (a) => [Math.sin(a) * 0.112, 0.2, Math.cos(a) * 0.125 - 0.02], a0: 1.75, a1: PI * 2 - 1.75, y: 0.2, len: 0.66, flare: 0.1, folds: 5, deep: 0.009, n: 20, m: 9, stiff: 0.12, caps: (f) => { const a = onChest(f, [-0.09, 0.36, 0.01]), b = onChest(f, [0.09, 0.36, 0.01]), c = onChest(f, [0, -0.1, 0]), e = onChest(f, [0, 0.4, 0]); return [[a, b, 0.135, 0.135], [c, e, 0.14, 0.13]]; }, col: dye(0xcac2ae, { wear: 0.08 }), hem: 0.8 });
    K.hold = (f, p, o, dt, a0, a1) => { const m = [0, 1, 2].map((e) => (a0.G[e] + a1.G[e]) / 2); upright(f, [m[0], m[1] + 0.02, m[2]], 0.02 * Math.sin(f.t * 0.7)); };
    const ST = { y: 0.94, b: 0.02, c: 0.03, L: [0.075, -0.36, 0.34], R: [-0.075, -0.36, 0.34], LK: [-0.55, 0.05, 0.75], RK: [0.55, 0.05, 0.75], LD: [0.75, 0.25, 0.5], RD: [-0.75, 0.25, 0.5], lk: 1, rk: 1, lf: 0, rf: 0, le: [0.75, -0.65, -0.15], re: [-0.75, -0.65, -0.15], f0: [-0.09, 0.0, -0.15], f1: [0.09, 0.02, 0.15] };
    K.P = { idle: pose(Object.assign({}, ST, { hp: 0.32 })), ready: pose(ST) }; const lift = (p, y, z) => { mv(p, 'L', 0, y, z); mv(p, 'R', 0, y, z); };
    // (she raises the bowl a little, her eyes going up after it, and brings it down again)
    K.work = (p, f, w, t) => { const k = 0.5 - 0.5 * Math.cos(U.clamp(((t / 9) % 1) * 1.7, 0, 1) * PI * 2); lift(p, 0.15 * k * w, 0.03 * k * w); p.hp -= 0.55 * k * w; p.c -= 0.05 * k * w; };
    K.acts = { greet: [1.8, (p, k, e, f) => { bow(p, e, 0.9, f); lift(p, 0.03 * e, 0.03 * e); }], deal: [2.2, (p, k, e, f) => { lift(p, 0.24 * e, 0.05 * e); f.nod = -0.35 * e; }] };
  };

  // ---- the dealer of the gambling hall: a young man in a white shirt and a green waistcoat, sleeve garters, a bow tie, an eyeshade on his
  // brow; he draws a card off the pack, turns it over and puts it back
  MAKE.dealer = (K) => {
    const s = S(), T = trunk({ cw: 0.166, cd: 0.11, ww: 0.138, wd: 0.102, hw: 0.154, hd: 0.116, sx: 0.202, sl: 0.012, k: 0.86, nk: 0.054 }), SH = 0xccc6b8, sh = dye(SH, { wear: 0.05, s: 4 }), VE = 0x2f5240, ve = dye(VE, { wear: 0.08, s: 2 }), SK = 0xbe967a, BR = 0xc09a50, RED = dye(0x7a2226, { wear: 0.1 });
    K.build = slim(0.202, 0.177, 0.448, { arm: 0.9 });
    K.B = Object.assign({}, BODY, { shx: 0.202, shy: 0.46 }); K.arm = 0.86; K.elb = 0.8; K.size = 0.96;
    legs(K, { col: dye(0x3a3836, { wear: 0.08 }), shoe: 'shoe', sc: dye(0x1e1a18, { wear: 0.06 }) }); trousers(K, T, dye(0x3a3836, { wear: 0.08 }));
    const vee = (x, y, z) => Math.max(Math.abs(x) - 0.012 - 0.36 * (y - 0.25), 0.23 - y, 0.02 - z), fs = (x, y, z) => T(x, y, z, 0.008) + fold(x, y, z, 0.002, 3), pip = dye(0x1c3428), WC = { y1: 0.012, side: 0.118, nv: 11, bt: [[0.215, 0.155, 0.095, 0.035, -0.025, -0.085], 0.0088, BR], pip: [0.0155, pip, 0.23] }, f2 = (x, y, z) => T(x, y, z, 0.0155), fw = waistcoat(K, (x, y, z) => T(x, y, z, 0.0155) + fold(x, y, z, 0.0012, 1), WC, ve), fv = (x, y, z) => { const ax = Math.abs(x); return s.smax(fw(x, y, z), -Math.min(s.ell(ax, y, z, 0.266, 0.43, 0, 0.084, 0.16, 0.2), s.ell(ax, y, z, 0, 0.61, 0, 0.08, 0.095, 0.15), vee(x, y, z)), 0.005); };
    K.cut('chest', 'cloth', neck(fs, 0.53), [-0.28, 0.2, -0.16], [0.28, 0.6, 0.18], 0.0155, sh, { drop: (x, y, z) => y < 0.21 }); K.cut('chest', 'cloth', fv, [-0.26, WC.y1 - 0.085, -0.17], [0.26, 0.58, 0.18], 0.0142, ve, { ao: 0.6, drop: (x, y, z) => y < WC.y1 - 0.06 });
    for (const e of [-1, 1]) K.on('chest', 'cloth', onFront(f2, [[e * 0.009, 0.242], [e * 0.045, 0.33], [e * 0.08, 0.43], [e * 0.098, 0.51]], 0.022, 0.004, pip, { n: 16 }), onFront(f2, [[e * 0.045, 0.092], [e * 0.08, 0.086], [e * 0.115, 0.092]], 0.01, 0.004, pip, { n: 8 }));
    collar(K, { r: 0.063, y: 0.515, h: 0.042, turn: 0.8, a0: 0.22, out: 0.06, col: sh }); { const z = front(fs, 0, 0.5)[2] + 0.012; for (const e of [-1, 1]) K.on('chest', 'cloth', tone(put(ball(1, 10), e * 0.03, 0.506, z, 0, 0, e * 0.12, 0.028, 0.0175, 0.009), RED)); K.on('chest', 'cloth', tone(put(box(0.016, 0.019, 0.016, 0.005), 0, 0.506, z + 0.003), RED)); }
    { const sl = sleeves(K, { g: 0.015, gl: 0.013, deep: 0.0048, col: sh }); for (const [y, h, c, m, sf] of [[-0.19, 0.022, RED, 'sh', 'cloth']]) cuff(K, sl.up, y, h, c, { bone: m, surf: sf }); cuff(K, sl.lo, -0.24, 0.05, sh, { th: 0.006 }); K.both('el', 'steel', tone(put(ball(0.006, 8), 0.0, -0.24, 0.052), BR)); hands(K, { kind: ['pinch', 'flat'], col: flesh(SK, { hand: true }) }); }
    // the pack on his left palm, the card in his right hand
    { const bk = (x, y, z) => { const p = Math.sin(y * 420) * Math.sin(z * 420); return sc(lin(0x7a2428), p > 0.2 ? 1.5 : 1); }, ed = tone(box(0.019, 0.088, 0.063, 0.0015), (x, y, z) => (Math.abs(x) > 0.0085 ? (Math.abs(y) > 0.039 || Math.abs(z) > 0.0265 ? lin(0xd2ccba) : bk(x, y, z)) : sc(lin(0xccc6b2), 0.8 + 0.25 * Math.sin(x * 4000)))); K.on('ha1', 'hide', put(ed, -0.0135, -0.088, 0.004, 0, 0, 0.06)); }
    { const pos = [], w = 0.063, h = 0.088, L = [tone(box(w, h, 0.0012, 0.0004), 0xd6d0be), tone(put(box(w - 0.009, h - 0.009, 0.0004, 0.0001), 0, 0, -0.0007), (x, y, z) => sc(lin(0x7a2428), Math.sin(x * 420) * Math.sin(y * 420) > 0.2 ? 1.5 : 1))]; for (const [x, y] of [[0, 0], [-0.0, 0.026], [0.0, -0.026]]) L.push(tone(put(box(0.0105, 0.0105, 0.0004, 0.0001), x, y, 0.0007, 0, 0, PI / 4), 0x9a2024)); for (const e of [-1, 1]) L.push(tone(put(box(0.005, 0.007, 0.0004, 0.0001), e * 0.024, e * 0.035, 0.0007), 0x9a2024)); K.on('wep', 'hide', ...L.map((g) => put(g, 0.026, 0.034, 0.05, PI / 2 - 0.1, 0, 0.0))); }
    // ---- the head: narrow, clean-shaven, brown hair combed over from a parting, a thin moustache
    const fn = face(K, { skull: ['long', { wj: 0.9, hl: 0.99, eye: 0.1, hol: -0.001, brow: -0.0005 }], mc: 0.0016, P: { sock: 0.78, cw: 0.079, ck: 1.0, jaw: 0.95, jw: 0.0162, chin: 0.98, br: 0.92, nl: 1.04, nw: 0.88, wing: 0.84, lp: 0.84, hol: 0.15, op: 0.0026, ol: 0.0036 }, fill: 0.35, skin: SK, age: 0.2, red: 0.45, stub: 0.12, bh: 0x33261e, brow: 0x33261c, iris: 0x3e5238 });
    hair(K, fn, (x, y, z) => { const ax = Math.abs(x), a = Math.abs(Math.atan2(x, z + 0.015)), side = x - 0.045; let d = s.ell(ax, y, z, 0, 0.1455, -0.018, 0.1055, 0.1115, 0.118) + 0.0018 * Math.sin((z * 1.1 - x * 0.5) * 190 + y * 40) - 0.004 * ss(0.05, 0, Math.abs(side + 0.03)) * ss(0.2, 0.24, y); d += 0.005 * Math.exp(-((side / 0.006) ** 2)) * ss(0.19, 0.21, y) * ss(-0.09, -0.02, z); const hl = 0.193 + 0.012 * ss(0.3, 0.6, a) - 0.07 * ss(0.62, 1.1, a) - 0.055 * ss(1.35, 1.8, a) - 0.05 * ss(1.9, 2.5, a); d = s.smax(d, hl - y, 0.006); return s.smax(d, -s.ell(ax, y, z, 0.1, 0.108, 0.012, 0.022, 0.041, 0.03), 0.006); }, [-0.12, 0.015, -0.155], [0.12, 0.275, 0.12], strands(0x3e2c20, 0, { run: (x, y, z) => (z * 1.1 - x * 0.5) * 380 + y * 80 }), 0.0085);
    K.cut('head', 'skin', (x, y, z) => s.chain(Math.abs(x), y, z, [[0.003, 0.0725, 0.1125], [0.016, 0.0708, 0.1095], [0.03, 0.066, 0.1]], 0.0038, 0.0018, 0.003), [-0.045, 0.055, 0.08], [0.045, 0.085, 0.125], 0.0046, strands(0x33241a, 0), { ao: 0.2 });
    // the eyeshade: a band and a stiff green peak
    { const hr = (x, y, z) => s.ell(x, y, z, 0, 0.1455, -0.018, 0.107, 0.113, 0.1195); K.on('head', 'hide', strap(hr, ring(0.2, 0.186, 14, 0.004), 0.026, 0.004, dye(0x1f2a22), { shut: true, n: 40 })); const pk = (u, v) => { const a = (u * 2 - 1) * 1.15, c = Math.max(0, Math.cos(a)); return [Math.sin(a) * 0.105 * (1 + 0.16 * v), 0.194 - 0.03 * v * c - 0.004 * c, Math.cos(a) * 0.112 * (1 + 0.62 * v * c ** 0.6) - 0.014]; }; K.on('head', 'gloss', plate(pk, { nu: 24, nv: 6, th: 0.0032, inner: 'full', inCol: 0.8, col: (u, v) => sc(lin(0x1a4630), v > 0.86 ? 0.55 : 1) }, V3(0, -1, 0))); }
    const ST = { y: 0.952, b: 0.02, c: 0.03, L: [0.1, -0.34, 0.33], LK: [-0.35, 0.05, 0.9], LD: [0.9, 0.12, 0.35], lk: 1, lf: 0, le: [0.8, -0.55, -0.3], R: [-0.11, -0.3, 0.32], RK: [0.75, -0.25, 0.6], RD: [-0.1, 0.95, 0.1], rk: 0.9, rf: 0, re: [-0.8, -0.55, -0.25], f0: [-0.12, -0.02, -0.3], f1: [0.12, 0.05, 0.3] };
    K.P = { idle: pose(Object.assign({}, ST, { hp: 0.3, hy: 0.05 })), ready: pose(ST) };
    const flip = (f, p, k, w) => { const out = ss(0.08, 0.2, k) * ss(0.92, 0.8, k), up = ss(0.24, 0.4, k) * ss(0.76, 0.64, k); to(p, 'R', [0.045, -0.28, 0.34], (1 - out) * w); to(p, 'R', [-0.13, -0.16, 0.36], up * w); to(p, 'RD', [-0.7, 0.55, 0.45], up * w); f.N.wep.visible = out * w > 0.12; };
    K.work = (p, f, w, t) => { flip(f, p, (t / 3.6) % 1, w); p.hy -= 0.12 * w * Math.sin(t * 0.5); };
    K.acts = { greet: [1.4, (p, k, e, f) => { bow(p, e, 0.6, f); mv(p, 'R', -0.05 * e, 0.04 * e, 0.06 * e); }], deal: [2, (p, k, e, f) => { flip(f, p, k, 1); }] };
  };

  // ---- the master of the armour workshop: a great broad man of fifty, dark, burned about the arms; a hide cap close over the shaven head, a
  // short square beard gone grey at the chin, blue shirt sleeves turned up, a split apron of black hide; a helm on his hand, rubbed with a rag
  MAKE.forge = (K) => {
    const s = S(), T = trunk({ cw: 0.19, cd: 0.13, ww: 0.176, wd: 0.136, hw: 0.178, hd: 0.136, sx: 0.234, sl: 0.004, belly: 0.05, nk: 0.068 }), SK = 0x7a5240, SHC = 0x3c4a58, SH = dye(SHC, { wear: 0.3, s: 2, dirt: 0.25, low: 0.0 }), AP = dye(0x3e2f26, { wear: 0.4, s: 5, dirt: 0.3, low: -0.4 }), LE = dye(0x2a1f18, { wear: 0.35 }), BR = 0xb0925a, ST = steelDye(0x8e9296, 0.4), DK = 0x2c2622;
    const burn = (c, x, y, z) => mix(c, lin(0x9a6650), 0.75 * ss(0.52, 0.66, nz(x * 46, y * 34 + 5, z * 46))), skin = flesh(SK, { hand: true, dirt: 0.3 }), arm = (x, y, z) => burn(skin(x, y, z), x, y, z);
    K.build = slim(0.234, 0.208, 0.452, { arm: 0.9 });
    K.B = Object.assign({}, BODY, { shx: 0.234, shy: 0.462 }); K.size = 1.04; K.twist = 0.3; K.even = true; const TR = dye(0x4a443c, { wear: 0.25, dirt: 0.5, low: -0.3 }); legs(K, { col: TR, shoe: 'boot', sc: dye(0x2e231b, { wear: 0.35, dirt: 0.4, low: -0.07 }) }); seat(K, T, TR);
    const f1 = (x, y, z) => T(x, y, z, 0.013) + fold(x, y, z, 0.003, 4); K.cut('chest', 'cloth', (x, y, z) => s.smax(neck(f1, 0.505)(x, y, z), -0.17 - y, 0.006), [-0.3, -0.2, -0.2], [0.3, 0.58, 0.24], 0.0166, SH, { ao: 0.6 });
    // the apron: the bib with two brass-studded straps, a pocket of punches; the skirt split for the knees
    const f2 = (x, y, z) => T(x, y, z, 0.02); { const wd = (v) => 0.17 - 0.052 * ss(0.35, 1, v), bib = (u, v) => { const q = front(f2, (u - 0.5) * 2 * wd(v), -0.06 + v * 0.44); return [q[0], q[1], q[2] + 0.002]; }; K.on('chest', 'hide', plate(bib, { nu: 12, nv: 13, th: 0.007, rim: 0.005, inner: 'full', inCol: 0.5, col: (u, v, p) => sc(AP(p.x, p.y, p.z, 0, 0), Math.abs(u - 0.5) > 0.46 || v > 0.965 ? 0.6 : 1) }, V3(0, 0.1, -0.2)));
      for (const e of [-1, 1]) { K.on('chest', 'hide', strap((x, y, z) => neck(f1, 0.505)(x, y, z) - 0.002, [front(f1, e * 0.1, 0.355), front(f1, e * 0.12, 0.44), [e * 0.134, 0.505, 0.02], [e * 0.11, 0.46, -0.11], [e * 0.03, 0.34, -0.15], [e * -0.1, 0.16, -0.14], [e * -0.18, 0.0, -0.06]], 0.042, 0.007, LE, { n: 30 })); const q = front(f2, e * 0.1, 0.352); K.on('chest', 'steel', tone(put(ball(1, 9), q[0], q[1], q[2] + 0.009, 0, 0, 0, 0.0115, 0.0115, 0.006), BR)); }
      const pk = (u, v) => { const q = front(f2, -0.02 + u * 0.13, 0.1 + v * 0.11); return [q[0], q[1], q[2] + 0.011 + 0.004 * Math.sin(u * PI)]; }; K.on('chest', 'hide', plate(pk, { nu: 8, nv: 6, th: 0.005, rim: 0.004, inner: 'full', inCol: 0.5, col: (u, v, p) => sc(AP(p.x, p.y, p.z, 0, 0), u < 0.08 || u > 0.92 || v < 0.1 || v > 0.9 ? 0.55 : 0.82) }, V3(0, 0.1, -0.2))); for (const [x, l, r] of [[0.015, 0.055, 0.005], [0.04, 0.075, 0.0062], [0.066, 0.045, 0.005]]) { const q = front(f2, x, 0.2); K.on('chest', 'steel', tone(put(cyl(r, r * 0.8, l, 8), x, 0.2 + l * 0.35, q[2] + 0.012, 0.05, 0, 0.04), 0x6e6c68), tone(put(cyl(r * 1.35, r * 1.2, 0.007, 8), x - l * 0.012, 0.2 + l * 0.85, q[2] + 0.0135, 0.05, 0, 0.04), 0x8a8883)); }
      for (const e of [0, 1]) drape(K, { fn: f2, y: -0.045, a0: e ? -0.05 : -1.3, a1: e ? 1.3 : 0.03, len: 0.62, flare: e ? 0.15 : 0.125, folds: 1, deep: 0.005, n: 10, m: 7, stiff: 0.45, surf: 'hide', wide: 0.55, col: AP }); belt(K, (x, y, z) => T(x, y, z, 0.024), -0.04, 0.05, LE, { bx: 0.0, metal: BR }); }
    // at the belt: the hammer through its loop, a pair of hide gauntlets folded over
    { const wd = woodDye(0x86623c), q = onto(f2, V3(-0.21, -0.04, 0.02)).p, x = q.x - 0.026, z = q.z; K.on('chest', 'hide', tone(put(cyl(0.0125, 0.0145, 0.36, 9), x, -0.13, z, 0.06, 0, 0.07), wd), tone(put(new THREE.TorusGeometry(0.0215, 0.006, 6, 16), x + 0.002, -0.055, z, PI / 2, 0, 0), LE)); K.on('chest', 'steel', tone(put(box(0.048, 0.05, 0.12, 0.008), x - 0.006, 0.055, z + 0.003), steelDye(0x5e6062, 0.6)), tone(put(cyl(0.028, 0.026, 0.022, 14), x - 0.006, 0.055, z + 0.071, PI / 2, 0, 0), 0x8a8c8c));
      const g = onto(f2, V3(0.2, -0.05, 0.06)).p, gl = dye(0x6a4a30, { wear: 0.4 }); for (const i of [0, 1]) { K.cut('chest', 'hide', (x1, y, z1) => { const a = x1 - g.x - 0.018 - 0.014 * i, b = z1 - g.z + 0.03 * i, c = y + 0.13 + 0.015 * i; let d = s.box(a, c, b, 0, 0.055, 0, 0.012, 0.055, 0.04 + 0.008 * ss(0, 0.1, c), 0.01); d = s.smin(d, s.box(a, c, b, 0, -0.03, 0, 0.012, 0.045, 0.036, 0.011), 0.01); for (let k = 0; k < 4; k++) d = s.smin(d, s.cap(a, c, b, 0, -0.06, -0.026 + k * 0.0175, 0.002, -0.105 - 0.006 * (k % 3), -0.03 + k * 0.019, 0.0095), 0.003); d = s.smin(d, s.cap(a, c, b, 0, -0.01, 0.036, 0.004, -0.055, 0.056, 0.0105), 0.008); return d; }, [g.x - 0.01, -0.275, g.z - 0.1], [g.x + 0.07, -0.005, g.z + 0.09], 0.0122, gl, { ao: 0.5 }); } }
    collar(K, { r: 0.076, y: 0.496, h: 0.034, turn: 0.7, a0: 0.5, out: 0.12, dip: 0.24, col: SH }); sleeves(K, { g: 0.017, len: 0, roll: true, deep: 0.004, col: SH }); { const s3 = S(); K.cut('el', 'skin', (x, y, z) => s3.smin(s3.cone(x, y, z, 0, 0, 0, 0, -0.1, 0.002, 0.052, 0.057), s3.cone(x, y, z, 0, -0.1, 0.002, 0, -0.28, 0, 0.057, 0.036), 0.03), [-0.08, -0.31, -0.08], [0.08, 0.04, 0.08], 0.0115, arm, { both: true, ao: 0.2 }); } hands(K, { kind: ['open', 'open'], col: arm });
    // the helm over his left hand, its face to whoever is before him: the bowl with a comb, the slit, the tail drawn out behind, a row of rivets
    { const R = (a, v) => { const c = Math.pow(Math.cos(v * PI / 2), 0.72), bk = ss(1.5, 2.6, Math.abs(a)), lip = Math.exp(-v / 0.1); return [Math.sin(a) * (0.108 * c + 0.012 * lip * (0.5 + bk)), Math.cos(a) * (0.13 * c + (0.01 + 0.032 * bk) * lip) + 0.006]; }, sh = (u, v) => { const a = (u - 0.5) * PI * 2, r = R(a, v), cb = Math.exp(-((r[0] / 0.012) ** 2)) * ss(0.3, 0.6, v); return [r[0], -0.045 + 0.215 * Math.sin(v * PI / 2) - 0.008 * ss(1.6, 2.7, Math.abs(a)) * Math.exp(-v / 0.12) + 0.01 * cb, r[1]]; };
      K.on('off', 'steel', plate(sh, { nu: 36, nv: 15, th: 0.004, inner: 'full', inCol: 0.35, col: (u, v, p) => sc(ST(p.x, p.y, p.z), v < 0.035 ? 1.25 : 1) }, V3(0, 0, 0)));
      const at = (a, v, o) => { const q = sh(a / (PI * 2) + 0.5, v), r = R(a, v), l = hyp(r[0], r[1]) || 1; return [q[0] + r[0] / l * o, q[1], q[2] + r[1] / l * o]; }, bd = (a0, a1, v0, v1, o, col, th) => K.on('off', 'steel', plate((u, v) => at(a0 + (a1 - a0) * u, v0 + (v1 - v0) * v, o), { nu: 24, nv: 1, th: th || 0.002, inner: 'full', col: () => lin(col) }, V3(0, 0, 0)));
      bd(-1.15, 1.15, 0.345, 0.385, 0.0022, 0x0c0b0a); bd(-1.3, 1.3, 0.4, 0.44, 0.0045, 0xa4a6a8, 0.004); bd(-PI, PI, 0.1, 0.125, 0.003, 0x6c6e70); for (let i = 0; i < 13; i++) { const q = at(-2.9 + i * 5.8 / 12, 0.175, 0.002); K.on('off', 'steel', tone(put(ball(0.0056, 7), q[0], q[1], q[2]), BR)); } for (let i = 0; i < 9; i++) for (const e of [-1, 1]) { const q = at(e * (0.2 + (i % 3) * 0.13), 0.24 - 0.035 * Math.floor(i / 3), 0.0018); K.on('off', 'steel', tone(put(ball(1, 6), q[0], q[1], q[2], 0, e * (0.2 + (i % 3) * 0.13), 0, 0.0042, 0.0042, 0.0016), 0x0c0b0a)); } }
    // the rag under his right hand
    { const RG = dye(0xa89a80, { wear: 0.3, dirt: 0.5, low: -0.05, s: 6 }); K.on('wep', 'cloth', tone(put(ball(1, 14), -0.012, -0.012, 0, 0, 0, 0, 0.024, 0.062, 0.058), RG)); const rg = (u, v) => [-0.02 - 0.014 * Math.sin(u * 9) * v - 0.012 * v, -0.045 - 0.11 * v * (0.8 + 0.2 * Math.sin(u * 7)), (u - 0.5) * (0.075 + 0.05 * v) + 0.01 * Math.sin(v * 5)]; K.on('wep', 'cloth', plate(rg, { nu: 14, nv: 8, th: 0.004, inner: 'full', inCol: 0.7, col: (u, v, p) => RG(p.x, p.y, p.z, 0, 0) })); }
    // ---- the head: heavy, a broad nose, the beard cut square; the cap
    const gb = strands(0x302926, 0.22, { gray: 0x6e6860 }), fn = face(K, { skull: ['heavy', { hl: 1.0, wj: 1.05 }], P: { cw: 0.088, ck: 1.08, jaw: 1.14, jw: 0.02, chin: 1.08, br: 1.22, nl: 0.96, nw: 1.42, wing: 1.34, lp: 1.28, hol: 0.05, op: 0.0021, ol: 0.0032 }, skin: SK, age: 0.8, red: 0.35, brow: 0x1e1816, bs: 1.5, lift: 0.001, iris: 0x2a1a10, whole: true, dirt: 0.16, stub: 0.35, bh: 0x2a2422 });
    beard(K, fn, { col: gb, off: 0.0135, len: 0.055, w: 0.04, fwd: 0.012, top: 0.073, chin: 0.018, mo: 1.5 });
    { const CP = dye(0x5a3a26, { wear: 0.4, s: 4 }), cp = (x, y, z) => { const a = Math.atan2(x, z + 0.02); return s.smax(s.ell(x, y, z, 0, 0.142, -0.018, 0.1065, 0.114, 0.12) + 0.0016 * Math.sin(a * 9 + y * 50) - 0.0035 * Math.exp(-(((Math.abs(((a / PI * 3 + 6) % 1) - 0.5) - 0.5) / 0.05) ** 2)) * ss(0.19, 0.21, y), 0.186 - 0.052 * ss(0.9, 2.3, Math.abs(a)) - y, 0.005); }; K.cut('head', 'hide', cp, [-0.125, 0.115, -0.155], [0.125, 0.27, 0.12], 0.0088, CP, { ao: 0.4 }); K.on('head', 'hide', tone(put(ball(1, 9), 0, 0.258, -0.018, 0, 0, 0, 0.012, 0.005, 0.012), LE)); }
    K.hold = (f, p, o, dt, a0, a1) => { const G1 = a1.G, t = f.t; upright(f, G1, 0); f.N.off.quaternion.setFromEuler(EU.set(0.42 + 0.05 * Math.sin(t * 0.7), -0.22 + (f.hy1 || 0) + 0.1 * Math.sin(t * 0.43), -0.04)); };
    const EU = new THREE.Euler(), ST0 = { y: 0.94, b: 0.0, c: 0.02, L: [0.2, -0.19, 0.38], LK: [-0.02, 0.62, 0.78], LD: [-1, 0.05, 0.02], lk: 0.2, lf: 0, le: [0.32, -1, -0.15], R: [0.055, -0.12, 0.39], RD: [0.0, 0.95, -0.3], RK: [0.35, 0.25, 0.95], rk: 0.25, rf: 0, re: [-0.9, -0.5, -0.1], f0: [-0.17, 0.02, -0.35], f1: [0.16, 0.05, 0.3] };
    K.P = { idle: pose(Object.assign({}, ST0, { hp: 0.22, hy: 0.32, c: 0.05 })), ready: pose(Object.assign({}, ST0, { L: [0.22, -0.28, 0.37], R: [0.075, -0.21, 0.38] })) };
    const rub = (p, a, w) => mv(p, 'R', 0.006 * Math.cos(a) * w, 0.04 * Math.sin(a) * w, 0.035 * Math.cos(a) * w);
    K.work = (p, f, w, t) => { const k = (t / 9) % 1, on = ss(0, 0.06, k) * ss(0.7, 0.64, k), see = ss(0.72, 0.8, k) * ss(1, 0.94, k) * w; rub(p, t * 6.2, on * w + 0.15); mv(p, 'L', -0.02 * see, 0.09 * see, 0.02 * see); mv(p, 'R', -0.12 * see, -0.12 * see, -0.04 * see); p.hp -= 0.18 * see; p.t = (p.t || 0) + 0.03 * Math.sin(t * 6.2) * on * w; f.hy1 = 1.1 * see * Math.sin((k - 0.72) * 22); };
    K.acts = { greet: [1.4, (p, k, e, f) => { f.nod = 0.24 * e; mv(p, 'R', -0.1 * e, 0.06 * e, 0.06 * e); }], deal: [1.8, (p, k, e, f) => { f.nod = 0.2 * e; mv(p, 'L', -0.03 * e, 0.06 * e, 0.12 * e); mv(p, 'R', -0.05 * e, 0.06 * e + 0.035 * Math.abs(Math.sin(k * PI * 3)), 0.12 * e); f.hy1 = 0.4 * Math.sin(k * PI * 2); }] };
  };
})();
