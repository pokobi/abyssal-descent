'use strict';
// 降下口: the look of the walkable lobby before a run (game_rework_spec.md 13). A stone and iron outpost built on the rim of the shaft
// that goes down into the abyss: the hall, the shaft and its cage at the north, the shooting range through the east wall. Only how it
// looks is here: what works (the stations opening, the departure, the damage numbers, every collider) is js/lobby.js (G.Lobby).
// Coordinates: the origin is the middle of the hall, its floor y = 0, north is -z (G.Lobby moves it all by LAYOUT.origin). Every station
// is drawn about its own foot with its front to -z and handed out by station(id) turned half round, its front to +z (as G.Lobby places
// them: LL.RY, the turn that faces each to where it is used from); dummy() and lever() face +z as they are.
(function () {
  const LL = (G.LobbyLook = {});
  const TAU = Math.PI * 2, HX = Math.PI / 2;
  const GX = () => G.GFX, GEO = () => G.GFX.Geo;
  // a number from 0 to 1 by where a thing is (the looks never throw dice: the same lobby every time)
  const hs = (a, b, c) => { const v = Math.sin(a * 12.9898 + b * 78.233 + (c || 0) * 37.719) * 43758.5453; return v - Math.floor(v); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------------- the layout (the same numbers as G.Lobby.LAYOUT, kept here too for when it is not given) ----------------
  const DEF = {
    hall: { x0: -18, x1: 18, z0: -14, z1: 14, h: 11 },
    lift: { x: 0, z: -17.5, w: 6, d: 6 },
    st: { lift: [0, -17.5], stele: [-6.5, -11.5], armory: [-16.5, -2], merit: [-16.5, 7], codex: [16.5, 7.5], training: [-10, 14], bell: [9.5, 10.5], range: [20.2, -0.25] },
    entry: [0, 10],
    range: { x0: 18, x1: 92, z0: -13, z1: 3, gz0: -8, gz1: -2, gh: 4.6, line: 24.5, tx: [34.5, 49.5, 64.5, 84.5], tz: [-3, -9, -4.5, -7], forms: ['man', 'big', 'small', 'man'], h: 8.5 },
    // (what G.Lobby.LAYOUT has besides: the pillars of the hall, the lift's ring and sign, the range's board, levers, booths, trusses and
    // the targets that move)
    pillars: [[-9, -5.5], [9, -5.5], [-9, 5.5], [9, 5.5]], pillarS: 1.4,
    ring: 2.35, sign: { x: 0, y: 6, z: -13.93, w: 4.4 },
    board: { x: 31, y: 4.5, z: -5, w: 4.8 },
    rack: { x0: 19, x1: 22.3, z1: 6.4, h: 3.2, ox0: 19.35, ox1: 22, oh: 2.75 },
    levers: { kind: { x: 20.2, z: -9.75, face: 'pz' }, power: { x: 20.2, z: -0.25, face: 'nz' } },
    booths: { x0: 24.5, x1: 25.1, h: 1.0, at: [[-12.6, -9.7], [-8.3, -5.7], [-4.3, -1.7], [-0.3, 2.6]], walls: [-9, -1], wx0: 21.6, wx1: 23.2, wh: 1.9 },
    trusses: [22.6, 28, 34, 40, 46, 52, 58, 64, 70, 76, 82, 88],
    movers: [{ kind: 'slide', x: 42, z0: -9.5, z1: 1.5 }, { kind: 'come', z: -11.4, x0: 79, x1: 31 }, { kind: 'fly', z: -5.5, x0: 40, x1: 77, y: 5.9 }],
  };
  // the turn about y that faces each station's front (+z, as G.Lobby places them: its 'face' pz 0, nz PI, px PI/2, nx -PI/2) to where
  // it is used from
  const FACE = { pz: 0, nz: Math.PI, px: HX, nx: -HX };
  LL.RY = { lift: 0, stele: 0, armory: HX, merit: HX, codex: -HX, training: Math.PI, bell: Math.PI, range: Math.PI };
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  // a place on the floor, however it is written: [x, z], [x, y, z], {x, z}, {pos: ...}
  const pt = (v) => {
    if (!v) return null;
    if (Array.isArray(v)) return v.length >= 3 ? [v[0], v[2]] : v.length === 2 ? [v[0], v[1]] : null;
    if (v.pos) return pt(v.pos);
    if (typeof v.x === 'number' && typeof v.z === 'number') return [v.x, v.z];
    return null;
  };
  // the layout read from L (G.Lobby.LAYOUT when not given), every number it lacks taken from DEF
  function lay(L) {
    L = L || (G.Lobby && G.Lobby.LAYOUT) || {};
    const h = L.hall || {}, li = L.lift || {}, r = L.range || {}, S = L.stations || L.st || {}, gp = r.gap || {}, o = L.origin || {};
    const A = {
      ox: num(o.x, 0), oz: num(o.z, 0),
      hall: { x0: num(h.x0, DEF.hall.x0), x1: num(h.x1, DEF.hall.x1), z0: num(h.z0, DEF.hall.z0), z1: num(h.z1, DEF.hall.z1), h: num(h.h ?? h.ceil ?? h.y1, DEF.hall.h) },
      lift: { x: num(li.x ?? (pt(li) || [])[0], DEF.lift.x), z: num(li.z ?? (pt(li) || [])[1], DEF.lift.z), w: num(li.w, DEF.lift.w), d: num(li.d, DEF.lift.d), ring: num(li.ring, DEF.ring), sign: Object.assign({}, DEF.sign, li.sign || {}) },
      st: {}, entry: pt(L.entry) || DEF.entry,
      range: { x0: num(r.x0, DEF.range.x0), x1: num(r.x1, DEF.range.x1), z0: num(r.z0, DEF.range.z0), z1: num(r.z1, DEF.range.z1), gz0: num(r.gz0 ?? gp.z0, DEF.range.gz0), gz1: num(r.gz1 ?? gp.z1, DEF.range.gz1),
        gh: num(r.gh ?? gp.h, DEF.range.gh), line: num(r.line, DEF.range.line), h: num(r.h, DEF.range.h), tx: DEF.range.tx.slice(), tz: DEF.range.tz.slice(), forms: DEF.range.forms.slice(),
        board: Object.assign({}, DEF.board, r.board || {}), rack: Object.assign({}, DEF.rack, r.rack || {}), levers: [], booths: Object.assign({}, DEF.booths, r.booths || {}), trusses: (r.trusses || DEF.trusses).slice(),
        movers: (r.movers || DEF.movers).map((m) => Object.assign({}, m)) },
      pillars: (Array.isArray(L.pillars) ? L.pillars : DEF.pillars).map((p) => pt(p)).filter(Boolean), pillarS: num(L.pillarS, DEF.pillarS),
      face: {},
    };
    if (Array.isArray(r.targets) && r.targets.length) {
      A.range.tx = r.targets.map((t, i) => (typeof t === 'number' ? t : (pt(t) || [DEF.range.tx[i] || 28])[0]));
      A.range.tz = r.targets.map((t, i) => { const q = typeof t === 'number' ? null : pt(t); return q ? q[1] : num(r.tz, DEF.range.tz[i] ?? -5); });
      A.range.forms = r.targets.map((t) => (t && t.form) || 'man');
    }
    // (the middle of the lane, across)
    A.range.zm = (A.range.z0 + A.range.z1) / 2;
    const lv = r.levers || DEF.levers;
    for (const k in lv) { const q = pt(lv[k]); if (q) A.range.levers.push({ id: k, x: q[0], z: q[1], ry: FACE[lv[k].face] ?? 0 }); }
    for (const id in DEF.st) {
      A.st[id] = pt(S[id]) || pt(L[id]) || DEF.st[id].slice();
      const f = (S[id] && S[id].face) || (L[id] && L[id].face); A.face[id] = f && FACE[f] !== undefined ? FACE[f] : LL.RY[id];
    }
    A.st.lift = [A.lift.x, A.lift.z];
    return A;
  }
  LL.layout = lay;

  // ---------------- a kit of shapes (gfx.js keeps its own to itself) ----------------
  // lay the texture on by position, from the side each face looks to (every part then carries it at one grain)
  function boxUV(g, k) {
    const p = g.attributes.position, n = g.attributes.normal; let uv = g.attributes.uv;
    if (!uv) { uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2); g.setAttribute('uv', uv); }
    for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i) * k, y = p.getY(i) * k, z = p.getZ(i) * k; if (ax >= ay && ax >= az) uv.setXY(i, z, y); else if (ay >= az) uv.setXY(i, x, z); else uv.setXY(i, x, y); }
    return g;
  }
  const xf = (g, p, r, s) => GEO().xf(g, p, r, s);
  const cb = (w, h, d, r, x, y, z, rot) => xf(GX().makeCbox(w, h, d, r), [x, y, z], rot);
  const bx = (w, h, d, x, y, z, rot) => xf(new THREE.BoxGeometry(w, h, d), [x, y, z], rot);
  const cy = (r, len, at, rot, seg, r2, open) => xf(new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, len, seg || 10, 1, !!open), at, rot);
  const rod = (a, b, r, seg, r2) => GEO().rod(a, b, r, seg, r2);
  const ball = (r, at, s, ws, hs2) => { const g = new THREE.SphereGeometry(r, ws || 8, hs2 || 6); if (s) g.scale(s[0], s[1], s[2]); g.translate(at[0], at[1], at[2]); return g; };
  const lathe = (pts, seg) => GEO().lathe(pts, seg);
  const tor = (R, r, at, rot, rs, ts, arc) => xf(new THREE.TorusGeometry(R, r, rs || 6, ts || 16, arc === undefined ? TAU : arc), at, rot);
  const merge = (list) => GEO().merge(list);
  // an outline (x, y) pushed out to a depth along z, about z = 0
  const ext = (pts, depth, bevel, holes) => {
    const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    if (holes) for (const h of holes) sh.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
    bevel = Math.max(0, Math.min(bevel === undefined ? 0.0015 : bevel, depth / 2 - 1e-5));
    const g = new THREE.ExtrudeGeometry(sh, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 10, steps: 1 });
    g.translate(0, 0, -(depth - bevel * 2) / 2); return g;
  };
  // a round bar along a smooth line through the points; rf: its radius, or a function of 0..1 along it
  const tube = (pts, rf, seg, sm) => {
    const V3 = THREE.Vector3;
    const P = sm === false ? pts.map((p) => new V3(p[0], p[1], p[2])) : new THREE.CatmullRomCurve3(pts.map((p) => new V3(p[0], p[1], p[2]))).getPoints(sm || pts.length * 4);
    const n = P.length, sg = seg || 8, pos = [], idx = [], t = new V3(), b = new V3(), nn = new V3(); let pb = null;
    for (let i = 0; i < n; i++) {
      t.copy(P[Math.min(i + 1, n - 1)]).sub(P[Math.max(i - 1, 0)]).normalize();
      if (!pb) pb = Math.abs(t.x) < 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0);
      b.copy(pb).addScaledVector(t, -pb.dot(t)).normalize(); pb.copy(b); nn.crossVectors(t, b);
      const r = typeof rf === 'function' ? rf(i / (n - 1)) : rf;
      for (let k = 0; k < sg; k++) { const a = k / sg * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r; pos.push(P[i].x + b.x * c + nn.x * s, P[i].y + b.y * c + nn.y * s, P[i].z + b.z * c + nn.z * s); }
    }
    for (let i = 0; i + 1 < n; i++) for (let k = 0; k < sg; k++) { const a = i * sg + k, a2 = i * sg + (k + 1) % sg, c = a + sg, c2 = a2 + sg; idx.push(a, a2, c, a2, c2, c); }
    const c0 = pos.length / 3; pos.push(P[0].x, P[0].y, P[0].z, P[n - 1].x, P[n - 1].y, P[n - 1].z);
    for (let k = 0; k < sg; k++) { idx.push(c0, (k + 1) % sg, k); idx.push(c0 + 1, (n - 1) * sg + k, (n - 1) * sg + (k + 1) % sg); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  // a part: geometries merged, the texture laid on at k repeats a metre, one material of the world's (m), a tint over it
  const part = (m, list, k, tint) => ({ g: boxUV(merge(Array.isArray(list) ? list : [list]), k || 0.8), m, tint: tint || null });
  // what a hand weapon or a foe's gear is made of (gfx.js parts), in the materials here
  const WM = { wood: ['woodDark'], iron: ['iron'], steel: ['iron', [1.15, 1.15, 1.18]], blade: ['iron', [1.4, 1.4, 1.45]], leather: ['leather'], wrap: ['leather', [0.8, 0.75, 0.7]], dark: ['dark'], cloth: ['cloth2', [0.55, 0.2, 0.15]], paint: ['wood', [0.5, 0.26, 0.22]], gold: ['brass'], goldBr: ['brass'], trim: ['iron'], bone: ['bone'] };
  const borrow = (out, parts, p, r, s) => { for (const q of parts || []) { if (!q || !q.g) continue; const g = q.g.clone(); if (q.at) g.translate(q.at[0], q.at[1], q.at[2]); xf(g, p, r, s); const k = WM[q.m] || ['iron'], key = k[0] + '|' + (k[1] || ''); (out[key] = out[key] || { m: k[0], tint: k[1] || null, list: [] }).list.push(g); } };
  const sorted = (out, k) => Object.values(out).map((o) => part(o.m, o.list, k || 2, o.tint));
  // shapes made once and kept (each world copies them into its own mesh: never disposed with a world)
  const SH = {};
  LL._shapes = SH;   // (seen by the checks: what the boot's warm-up has made)
  const once =(key, f) => { if (SH[key] !== undefined) return SH[key]; let r = null; try { r = f(); } catch (e) { console.warn('lobby_look: no shape', key, e); r = null; } return (SH[key] = r); };
  const M4 = (x, y, z, s, rx, ry, rz) => G.Props.M(x, y, z, s === undefined ? 1 : Array.isArray(s) ? s[0] : s, s === undefined ? 1 : Array.isArray(s) ? s[1] : s, s === undefined ? 1 : Array.isArray(s) ? s[2] : s, rx || 0, ry || 0, rz || 0);
  // parts set down into a batch (a world's, or one of a station's own) at a matrix
  const lay3 = (B, parts, m, tint) => { if (!parts) return; for (const q of parts) { const t = tint && q.tint ? [tint[0] * q.tint[0], tint[1] * q.tint[1], tint[2] * q.tint[2]] : tint || q.tint; B.geo(q.m, q.g, m, { tint: t || undefined }); } };

  // ---------------- the place's stone, light and materials ----------------
  // (dark grey-brown stone, raw rock above, lantern light, a cold light from the shaft: no field's colours)
  // (kept under a key of its own, lobby_look: G.Lobby may set a plainer 'lobby' of its own; the world built for the hall is still 'lobby')
  const LOOKB = { name: '降下口', stone: '#7c756c', stone2: '#7a7268', floor: '#726b63', trim: '#8a8276', rock: '#59524b', wood: '#6a5646', fog: '#16130f', fogD: 0.0095, hemiS: '#807a7e', hemiG: '#4a3e32', amb: 0.84, moon: '#d8b888', moonI: 0.55, torch: '#ff9c50', cloth: '#4a1c16', accent: 'none', grates: false };
  const biome = () => G.Tex.BIOMES.lobby_look || (G.Tex.BIOMES.lobby_look = Object.assign({}, G.Tex.BIOMES.gate || {}, LOOKB));
  if (!G.Tex.BIOMES.lobby) G.Tex.BIOMES.lobby = biome();
  let MATS = null;
  LL.mats = function () {
    if (MATS) return MATS;
    biome();
    const M = G.Tex.materials('lobby_look'), t = G.Tex.tex, X = GX();
    const tx = (n) => { try { return X && X.tex ? X.tex(n) : null; } catch (e) { return null; } };
    const std = (tex, color, rough, metal, ns, extra) => {
      const m = new THREE.MeshStandardMaterial(Object.assign({ map: tex.map, normalMap: tex.normalMap, color: new THREE.Color(color), roughness: rough, metalness: metal || 0 }, tex.orm ? { roughnessMap: tex.orm, aoMap: tex.orm } : null, extra || {}));
      m.normalScale.set(ns || 1, ns || 1); m.envMapIntensity = 0.35; return m;
    };
    const add = (k, m) => { M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; };
    const wv = tx('weave') || t.cloth, lt = tx('leather') || t.cloth;
    add('earth', std(t.rock, '#5d4d3e', 0.97, 0, 1.5));
    add('sack', std(wv, '#8a7556', 0.97, 0, 1.2));
    add('rope', std(wv, '#76644a', 0.95, 0, 1.5));
    add('bronze', std(t.metal, '#7c5c36', 0.4, 0.9, 0.5));
    add('leather', std(lt, '#5a3b25', 0.7, 0, 0.9));
    add('paper', std(t.smooth, '#c9bb96', 0.93, 0, 0.25));
    add('lamp', new THREE.MeshStandardMaterial({ color: 0x2a1a0a, emissive: 0xffa24a, emissiveIntensity: 1.3, roughness: 0.6 }));
    add('ember', new THREE.MeshBasicMaterial({ color: 0xd88a3a }));
    // (the iron here is old and worked, not polished: under a lamp a hand away it took a steel's shine)
    for (const m of [M.iron, M.vc && M.vc.iron]) if (m) { m.roughness = 0.74; m.metalness = 0.6; }
    MATS = M;
    return M;
  };

  // ---------------- small things used in many places ----------------
  // a lantern of iron and horn, standing on its foot at the origin (its flame at y 0.17), a ring on top to hang it by
  const lanternParts = () => once('lantern', () => {
    const ir = [cy(0.1, 0.03, [0, 0.015, 0], null, 12), lathe([[0.0005, 0.3], [0.112, 0.3], [0.118, 0.312], [0.07, 0.36], [0.03, 0.39], [0.0005, 0.4]], 12)];
    for (let i = 0; i < 4; i++) { const a = i * HX + Math.PI / 4, c = Math.cos(a) * 0.098, s = Math.sin(a) * 0.098; ir.push(rod([c, 0.03, s], [c, 0.305, s], 0.008, 5)); }
    ir.push(tor(0.042, 0.008, [0, 0.43, 0], null, 5, 12), tor(0.101, 0.006, [0, 0.17, 0], [HX, 0, 0], 4, 16), tor(0.101, 0.006, [0, 0.065, 0], [HX, 0, 0], 4, 16));
    return [part('iron', ir, 3), part('lamp', cy(0.086, 0.24, [0, 0.17, 0], null, 8), 3)];
  });
  // an iron arm out of a wall (the wall at z = 0, the arm out to -z), a hook at its end 0.5 out, 0.12 below its root
  const bracketParts = () => once('bracket', () => {
    const ir = [cb(0.07, 0.24, 0.016, 0.004, 0, 0, -0.008), tube([[0, 0.06, -0.01], [0, 0.07, -0.25], [0, 0.03, -0.5]], 0.013, 6, 10), tube([[0, -0.09, -0.01], [0, -0.02, -0.22], [0, 0.05, -0.33]], 0.009, 5, 8)];
    for (const y of [-0.08, 0.08]) ir.push(ball(0.012, [0, y, -0.018], [1, 1, 0.6]));
    ir.push(tube([[0, 0.03, -0.5], [0, -0.06, -0.5], [0, -0.1, -0.47], [0, -0.08, -0.44]], 0.007, 5, 8));
    return [part('iron', ir, 3)];
  });
  // a hung chain from (0, 0, 0) down to y = -len: links turned in turn
  const chainGeo = () => once('link', () => { const g = new THREE.TorusGeometry(1, 0.15, 5, 12); g.scale(1, 1.55, 1); return g; });
  const chainDown = (B, x, y, z, len, s, tint) => {
    s = s || 0.05; const step = s * 3.1, n = Math.max(1, Math.floor(len / step));
    for (let i = 0; i < n; i++) B.geo('iron', chainGeo(), M4(x, y - i * step - step / 2, z, [s, s, s], 0, i % 2 ? HX : 0, 0), { tint: tint || [0.72, 0.68, 0.64] });
  };
  const chainLine = (B, a, b, s, tint) => {
    s = s || 0.05; const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), step = s * 3.1, n = Math.max(1, Math.floor(L / step)); d.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), qt = new THREE.Quaternion(), m = new THREE.Matrix4(), sc = new THREE.Vector3(s, s, s), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) { qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i % 2 ? HX : 0); p.set(a[0] + d.x * (i + 0.5) * step, a[1] + d.y * (i + 0.5) * step, a[2] + d.z * (i + 0.5) * step); m.compose(p, q.clone().multiply(qt), sc); B.geo('iron', chainGeo(), m, { tint: tint || [0.72, 0.68, 0.64] }); }
  };
  // a wire rope from a to b: a twisted bar (two strands wound round each other show as a spiral at the distance it is seen from)
  const ropeGeo = (a, b, r) => {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), n = Math.max(6, Math.round(L / 0.05)), g = new THREE.CylinderGeometry(r, r, L, 7, n, true).toNonIndexed();
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a0 = Math.atan2(z, x), k = 1 + 0.16 * Math.sin(a0 * 3 + y * 72); p.setXYZ(i, x * k, y, z * k); }
    g.computeVertexNormals(); g.translate(0, L / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.applyQuaternion(q); g.translate(a[0], a[1], a[2]);
    return g;
  };
  // a coil of rope lying on the floor (or on a peg): turns stacked, the loose end trailing
  const coilParts = () => once('coil', () => {
    const l = [];
    for (let i = 0; i < 6; i++) l.push(tor(0.25 - (i % 3) * 0.012, 0.022, [hs(i, 1) * 0.02, 0.024 + i * 0.034, hs(i, 2) * 0.02], [HX + (hs(i, 3) - 0.5) * 0.12, 0, (hs(i, 4) - 0.5) * 0.1], 6, 22));
    l.push(tube([[0.24, 0.2, 0], [0.32, 0.12, 0.08], [0.42, 0.03, 0.06], [0.6, 0.022, -0.06]], 0.021, 6, 12));
    return [part('rope', l, 4)];
  });
  // a sack of sand or grain: a soft pillow, its top tied off, slumped
  const sandbagGeo = () => once('sandbag', () => {
    const g = GX().makeRbox(0.62, 0.2, 0.36, 0.08, 3), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), sag = 1 - 0.28 * Math.pow(Math.abs(x) / 0.31, 3), bul = 1 + 0.08 * Math.cos(x * 5); p.setXYZ(i, x, y * sag * bul + (y < 0 ? 0 : -0.01 * Math.abs(x) / 0.31), z * (0.92 + 0.08 * sag)); }
    g.computeVertexNormals(); g.translate(0, 0.1, 0); boxUV(g, 3); g.userData.shared = true; return g;
  });
  // a barrel (props.js PG.barrel) and its hoops, one high, 0.36 in radius
  const barrelParts = () => once('barrel', () => {
    const PG = G.Props.PG, st = PG.barrel.clone(), hp = [];
    for (const y of [0.1, 0.3, 0.7, 0.9]) { const r = 0.36 + Math.sin(y * Math.PI) * 0.06 + 0.006; hp.push(xf(PG.hoop.clone(), [0, y, 0], null, [r, 0.04, r])); }
    return [{ g: boxUV(st.index ? st.toNonIndexed() : st, 1.2), m: 'wood', tint: [0.85, 0.78, 0.7] }, part('iron', hp, 2, [0.6, 0.56, 0.52])];
  });

  // a canvas texture (made once for the key) and a plain material over it
  const TEXC = {};
  const canvasTex = (key, w, h, draw) => {
    if (TEXC[key]) return TEXC[key];
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return (TEXC[key] = t);
  };
  const FONT = (px, wgt) => (wgt || 700) + ' ' + px + 'px "Noto Serif JP","Yu Mincho","Noto Sans JP",serif';
  // paint that has dried, flaked and been rubbed: a mottled mask drawn over a picture
  const weather = (g, w, h, k, seed) => {
    g.save(); g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 260 * k; i++) { const x = hs(i, seed, 1) * w, y = hs(i, seed, 2) * h, r = 1 + hs(i, seed, 3) * 7 * k; g.globalAlpha = 0.25 + hs(i, seed, 4) * 0.6; g.beginPath(); g.ellipse(x, y, r * (1 + hs(i, seed, 5)), r, hs(i, seed, 6) * 3, 0, TAU); g.fill(); }
    g.restore();
  };

  // ---------------- the hall, the shaft and the range: build(w, L) ----------------
  // Into w's batch only (drawn, no colliders: G.Lobby lays those), with the lift (its station, placed here: userData.setDepth), the
  // pillars, the banners of the difficulties cleared (banners()) and the frames for G.Lobby's sign and board. The other stations are
  // placed by the one who calls (station(id)); their lights are lit when the world is finished (finalize: every object under w.group
  // with userData.lights), and a ticker made then moves what sways and plays the place's sounds.
  // L.origin {x, z}: where the layout's (0, 0) is in the world (G.Lobby puts the hall's middle at (17, 21): the world starts at 0).
  LL.build = function (w, L) {
    const A = lay(L), M = LL.mats();
    if (w.mats !== M) w.mats = M;
    LL._A = A;
    const ww = shifted(w, A.ox, A.oz);
    buildAt(ww, A);
    // the lift: its station stands about the cage's floor, in the hall's own frame
    const lift = LL.station('lift'); lift.position.set(A.lift.x + A.ox, 0, A.lift.z + A.oz); w.group.add(lift);
    w.lobbyLift = lift;   // (kept: the world's merge leaves what it keeps a reference to as it is)
    LL.banners(null, w);
    w.deferred.push((grp) => { finish(w, grp); });
    return w;
  };
  // the world seen from the layout's frame: what is laid into its batch, drawn, lit or added later is moved by the origin
  function shifted(w, ox, oz) {
    if (!ox && !oz) return w;
    const b = w.batch, T = new THREE.Matrix4().makeTranslation(ox, 0, oz), I = new THREE.Matrix4(), tm = new THREE.Matrix4(), p = Object.create(w);
    let sub = null;
    p.batch = {
      box: (mk, x0, y0, z0, x1, y1, z1, o) => b.box(mk, x0 + ox, y0, z0 + oz, x1 + ox, y1, z1 + oz, o),
      geo: (mk, g, m, o) => b.geo(mk, g, tm.multiplyMatrices(T, m || I), o),
    };
    p.visual = (mk, x0, y0, z0, x1, y1, z1, o) => w.visual(mk, x0 + ox, y0, z0 + oz, x1 + ox, y1, z1 + oz, o);
    p.addLight = (x, y, z, o) => { if (o && o.fp) o = Object.assign({}, o, { fp: o.fp.clone().add(new THREE.Vector3(ox, 0, oz)) }); return w.addLight(x + ox, y, z + oz, o); };
    p.deferred = { push: (f) => w.deferred.push((grp) => { if (!sub || sub.parent !== grp) { sub = new THREE.Group(); sub.name = 'lobby_look'; sub.position.set(ox, 0, oz); grp.add(sub); } f(sub); }) };
    return p;
  }
  // the buttresses: [the wall (the hall's side it stands on), where along it, width, how far out of it] (solids() stands them up too)
  const BUTT = [['z1', -15.5, 0.82, 0.38], ['z1', -6.4, 0.7, 0.32], ['z1', 6.7, 0.74, 0.34], ['z1', 13.4, 0.82, 0.38],
    ['x0', -11.0, 0.8, 0.36], ['x0', 3.9, 0.7, 0.32], ['x0', 10.1, 0.78, 0.36],
    ['x1', -11.6, 0.78, 0.36], ['x1', 2.4, 0.7, 0.32], ['x1', 11.4, 0.8, 0.36],
    ['z0', -8.45, 0.6, 0.3], ['z0', 14.4, 0.76, 0.34]];
  // the string course's height (the dressed stone under it), the pillars' capitals, the roof of oak over the hall: the beams along the
  // hall over each row of pillars, the cross beams over them, both let into the walls on stone corbels
  const STRC = 5.4, PCAP = 7.7;
  const ROOF = { y0: 8.34, y1: 8.94, y2: 9.5, w: 0.5, w2: 0.46 };
  function buildAt(w, A) {
    const B = w.batch, H = A.hall, R = A.range, Lf = A.lift;
    const box = (mk, x0, y0, z0, x1, y1, z1, o) => { if (Math.abs(x1 - x0) < 1e-3 || Math.abs(y1 - y0) < 1e-3 || Math.abs(z1 - z0) < 1e-3) return; B.box(mk, Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), o); };
    const plate = (mk, x0, y0, z0, x1, y1, z1, o) => w.visual(mk, Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), o);
    const T = 0.5, TS = 0.6;   // the north wall (the shaft behind it) and the others
    const STR = STRC, STR1 = STRC + 0.22;   // the string course between the dressed stone below and the raw rock above
    const lg = { x0: Lf.x - Lf.w / 2, x1: Lf.x + Lf.w / 2, z0: Lf.z - Lf.d / 2, z1: Lf.z + Lf.d / 2 };   // the cage's floor
    const sh = { x0: lg.x0 - 2, x1: lg.x1 + 2, z0: lg.z0 - 1.5, z1: H.z0 - T };   // the shaft round it
    // -- the floor: a field of flags in big slabs (each its own shade, the way to the lift worn darker), a kerb round it, setts to the walls
    const fx0 = H.x0 + 1.7, fx1 = H.x1 - 1.7, fz0 = H.z0 + 1.5, fz1 = H.z1 - 1.5;
    const pX = Math.max(...A.pillars.map((q) => Math.abs(q[0]))), pZ = Math.max(...A.pillars.map((q) => Math.abs(q[1])));
    const xs = [fx0, -pX - 0.1, Lf.x - 3, Lf.x + 3, pX - 0.1, fx1], zs = [fz0, -pZ - 0.1, 0.3, pZ - 0.1, fz1];
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
      const path = i === 2, k = 0.93 + hs(i, j, 3) * 0.12, wk = path ? 0.88 : 1;
      box('floor', xs[i], -0.4, zs[j], xs[i + 1], 0, zs[j + 1], { uv: 2.2, tint: [k * wk, k * wk * 0.985, k * wk * 0.95] });
    }
    const KB = 0.26;
    box('trim', fx0 - KB, -0.4, fz0 - KB, fx1 + KB, 0, fz0, { uv: 1.5 }); box('trim', fx0 - KB, -0.4, fz1, fx1 + KB, 0, fz1 + KB, { uv: 1.5 });
    box('trim', fx0 - KB, -0.4, fz0, fx0, 0, fz1, { uv: 1.5 }); box('trim', fx1, -0.4, fz0, fx1 + KB, 0, fz1, { uv: 1.5 });
    const ex0 = fx0 - KB, ex1 = fx1 + KB, ez0 = fz0 - KB, ez1 = fz1 + KB;
    // (setts: along the walls; the lift's iron deck takes their place before the shaft)
    box('cobble', H.x0, -0.4, H.z0, ex0, 0, H.z1, { uv: 1.6, tint: [0.92, 0.9, 0.86] }); box('cobble', ex1, -0.4, H.z0, H.x1, 0, H.z1, { uv: 1.6, tint: [0.92, 0.9, 0.86] });
    box('cobble', ex0, -0.4, ez1, ex1, 0, H.z1, { uv: 1.6, tint: [0.9, 0.88, 0.84] });
    box('cobble', ex0, -0.4, H.z0, lg.x0 - 0.2, 0, ez0, { uv: 1.6, tint: [0.9, 0.88, 0.84] }); box('cobble', lg.x1 + 0.2, -0.4, H.z0, ex1, 0, ez0, { uv: 1.6, tint: [0.9, 0.88, 0.84] });
    // the deck before the cage: riveted plates, worn bright where the boots go (top 4 mm over the floor)
    box('trim', lg.x0 - 0.2, -0.4, H.z0, lg.x1 + 0.2, -0.02, ez0, { uv: 1.5 });
    for (let i = 0, pw = (lg.x1 - lg.x0 + 0.4) / 3; i < 3; i++) {
      const a = lg.x0 - 0.2 + i * pw, b = a + pw - 0.012;
      plate('iron', a, -0.02, H.z0, b, 0.004, ez0 - 0.01, { uv: 1.2, tint: [0.5 + hs(i, 1) * 0.06, 0.47, 0.44], grad: false });
    }
    // the sill of the shaft: an iron-faced beam the cage's floor comes up against
    box('iron', lg.x0 - 0.9, -0.55, H.z0 - T, lg.x1 + 0.9, 0.004, H.z0, { uv: 1, tint: [0.46, 0.43, 0.4], grad: false });
    // -- the walls: dressed stone to the string course, raw rock above; a plinth at the foot; buttresses where nothing stands
    // run(axis, p, out, a0, a1, ops): a wall whose inner face is at p (x = p for axis 'x', z = p for 'z'), going outward by out (+1 / -1),
    // from a0 to a1 along it; ops: [a0, a1, top] the openings in it
    const wallBox = (axis, p, out, t, a0, a1, y0, y1, mk, o) => { if (axis === 'z') box(mk, a0, y0, p, a1, y1, p + out * t, o); else box(mk, p, y0, a0, p + out * t, y1, a1, o); };
    const runs = (a0, a1, ops) => { const r = []; let a = a0; for (const op of ops.slice().sort((u, v) => u[0] - v[0])) { if (op[0] > a) r.push([a, op[0]]); a = Math.max(a, op[1]); } if (a < a1) r.push([a, a1]); return r; };
    const wall = (axis, p, out, t, a0, a1, ops, seed) => {
      for (const [u, v] of runs(a0, a1, ops)) {
        wallBox(axis, p, out, t, u, v, 0, STR, 'block', { uv: 2.4 });
        wallBox(axis, p, -out, 0.12, u, v, 0, 0.42, 'trim', { uv: 1.6 });   // the plinth stands out of it
      }
      for (const op of ops) if (op[2] < STR) wallBox(axis, p, out, t, op[0], op[1], op[2], STR, 'block', { uv: 2.4 });
      // the string course, broken by the openings that rise through it
      for (const [u, v] of runs(a0, a1, ops.filter((op) => op[2] >= STR))) wallBox(axis, p, -out, 0.16, u, v, STR, STR1, 'trim', { uv: 1.4 });
      for (const op of ops) if (op[2] >= STR) wallBox(axis, p, out, t, op[0], op[1], op[2], STR1, 'block', { uv: 2.4 });
      // raw rock above, in uneven reaches standing out of the line and back
      let a = a0, i = 0;
      while (a < a1 - 0.01) {
        const len = Math.min(a1 - a, 2.1 + hs(a, seed, 1) * 1.8), pr = hs(a, seed, 2) * 0.34, top = H.h + 0.6 + hs(a, seed, 3) * 0.8, k = 0.86 + hs(a, seed, 4) * 0.2;
        wallBox(axis, p - out * pr, out, t + pr, a, a + len, STR1, top, 'rock', { uv: 3, tint: [k, k * 0.97, k * 0.93] });
        a += len; i++;
      }
    };
    const lw0 = lg.x0 - 0.9, lw1 = lg.x1 + 0.9;   // the lift's mouth, with its jambs
    wall('z', H.z0, -1, T, H.x0 - TS, H.x1 + TS, [[lg.x0, lg.x1, 4.6]], 1);
    wall('z', H.z1, 1, TS, H.x0 - TS, H.x1 + TS, [[-2.6, 2.6, 4.25]], 2);
    wall('x', H.x0, -1, TS, H.z0, H.z1, [], 3);
    wall('x', H.x1, 1, TS, H.z0, H.z1, [[R.gz0 - 0.6, R.gz1 + 0.6, R.gh - 0.4]], 4);
    // buttresses of dressed stone, set where nothing stands against the wall, each its own width
    const butt = (axis, p, out, a, wd, dp) => {
      wallBox(axis, p, -out, dp, a - wd / 2, a + wd / 2, 0, STR - 0.3, 'block', { uv: 2 });
      wallBox(axis, p, -out, dp + 0.08, a - wd / 2 - 0.06, a + wd / 2 + 0.06, STR - 0.3, STR - 0.06, 'trim', { uv: 1.4 });
      wallBox(axis, p, -out, dp + 0.1, a - wd / 2 - 0.08, a + wd / 2 + 0.08, 0, 0.5, 'trim', { uv: 1.4 });
    };
    for (const [k, a, wd, dp] of BUTT) butt(k[0], H[k], k === 'z1' || k === 'x1' ? 1 : -1, a, wd, dp);
    // -- the ceiling: raw rock hanging lower here and higher there
    {
      const nx = 8, nz = 6;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const x0 = H.x0 - TS + i * (H.x1 - H.x0 + 2 * TS) / nx, x1 = x0 + (H.x1 - H.x0 + 2 * TS) / nx, z0 = H.z0 - T + j * (H.z1 - H.z0 + T + TS) / nz, z1 = z0 + (H.z1 - H.z0 + T + TS) / nz;
        const yb = H.h - 0.12 + hs(i, j, 7) * 0.55 + (Math.abs(x0 + x1) < 8 && j === 0 ? 0.3 : 0), k = 0.78 + hs(i, j, 8) * 0.2;
        box('rock', x0, yb, z0, x1, H.h + 1.6, z1, { uv: 3.2, tint: [k, k * 0.96, k * 0.92] });
      }
      // a rib of harder rock left standing across it, over the middle
      box('rock', H.x0, H.h - 0.5, -0.7, H.x1, H.h + 0.2, 0.6, { uv: 3, tint: [0.72, 0.69, 0.66] });
    }
    buildRoof(w, B, A, box);
    buildMouth(w, B, A, box, plate, lg, sh);
    buildShaft(w, B, A, box, lg, sh);
    buildSouth(w, B, A, box, plate);
    buildRange(w, B, A, box, plate);
    buildRack(w, B, A, box);
    buildHallThings(w, B, A, box, plate);
    buildPillars(w, B, A, box);
    banners0(w, B, A, box);
  }

  // the winding gear, about the middle of the cage's floor (x to the east, z to the south: the lift station's own inner frame).
  // The drum stands in the hall to the east of the mouth; its rope goes up through a slot in the wall to the head sheave hung over
  // the cage, and down from it to the cage. The sheave hangs on a swivel, so it lies in the plane of the rope to the drum.
  function winchGeom(A) {
    const Lf = A.lift, H = A.hall;
    const D = new THREE.Vector3(7.2, 1.15, 5.1), RD = 0.53, RS = 0.9, CY = 11.6;
    const dh = new THREE.Vector3(D.x, 0, D.z).normalize(), C = new THREE.Vector3(dh.x * RS, CY, dh.z * RS);
    // (the rope's line from the sheave to the drum: the tangent on the upper side of both, in the plane through them)
    const s = (p) => p.x * dh.x + p.z * dh.z, cs = s(C), ds = s(D), dx = ds - cs, dy = D.y - C.y, dl = Math.hypot(dx, dy), ux = dx / dl, uy = dy / dl;
    let nx = -uy, ny = ux; if (ny < 0) { nx = -nx; ny = -ny; }
    const sb = (RS - RD) / dl, cb2 = Math.sqrt(1 - sb * sb), mx = nx * cb2 + ux * sb, my = ny * cb2 + uy * sb;
    const at = (sv, y) => new THREE.Vector3(dh.x * sv, y, dh.z * sv);
    const T1 = at(cs + RS * mx, C.y + RS * my), T2 = at(ds + RD * mx, D.y + RD * my);
    const zw = (H.z0 - 0.25) - Lf.z, k = (zw - T1.z) / (T2.z - T1.z), slot = T1.clone().lerp(T2, k);
    return { D, RD, RS, C, dh, T1, T2, slot, ang: Math.atan2(dh.x, dh.z), hook: new THREE.Vector3(0, 4.95, 0) };
  }
  LL.winchGeom = winchGeom;

  // the mouth of the shaft in the north wall: quoined jambs, a riveted iron lintel, a headwall of big stones over it carrying the plate
  // the difficulty is written on (G.Lobby: its middle at LL.plaque), and the slot the winding rope runs through
  function buildMouth(w, B, A, box, plate, lg, sh) {
    const H = A.hall, z0 = H.z0, Lf = A.lift;
    // jambs: courses of big stones, long and short in turn, standing out of the wall
    for (const sx of [-1, 1]) {
      const xi = sx < 0 ? lg.x0 : lg.x1;
      let y = 0, i = 0;
      while (y < 4.59) {
        const hh = Math.min(4.6 - y, 0.78 + hs(i, sx, 1) * 0.22), long = i % 2 === 0, wd = long ? 0.95 : 0.72, pr = long ? 0.34 : 0.26, k = 0.92 + hs(i, sx, 2) * 0.12;
        box('block', xi + sx * 0.0, y, z0 - 0.5, xi + sx * wd, y + hh, z0 + pr, { uv: 1.6, tint: [k, k * 0.98, k * 0.95] });
        y += hh; i++;
      }
      // the angle iron along the inner arris, against the cage's knocks; rivets down it
      box('iron', xi - sx * 0.0, 0.08, z0 - 0.5, xi + sx * 0.012, 2.6, z0 + 0.36, { uv: 1, tint: [0.42, 0.4, 0.38], grad: false });
      box('iron', xi, 0.08, z0 + 0.348, xi + sx * 0.14, 2.6, z0 + 0.36, { uv: 1, tint: [0.42, 0.4, 0.38], grad: false });
      for (let r = 0; r < 9; r++) B.geo('iron', G.Props.PG.sph, M4(xi + sx * 0.07, 0.25 + r * 0.29, z0 + 0.362, [0.014, 0.014, 0.008]), { tint: [0.5, 0.48, 0.45] });
    }
    // the lintel: a box girder of riveted plate, its flanges standing a little proud
    const lx0 = lg.x0 - 1.0, lx1 = lg.x1 + 1.0;
    box('iron', lx0, 4.6, z0 - 0.55, lx1, 5.25, z0 + 0.38, { uv: 1.2, tint: [0.45, 0.42, 0.39] });
    box('iron', lx0 - 0.04, 4.57, z0 - 0.55, lx1 + 0.04, 4.62, z0 + 0.42, { uv: 1, tint: [0.4, 0.37, 0.35], grad: false });
    box('iron', lx0 - 0.04, 5.23, z0 - 0.55, lx1 + 0.04, 5.28, z0 + 0.42, { uv: 1, tint: [0.4, 0.37, 0.35], grad: false });
    for (let x = lx0 + 0.09; x < lx1 - 0.05; x += 0.155) for (const y of [4.67, 5.17]) B.geo('iron', G.Props.PG.sph, M4(x, y, z0 + 0.382, [0.017, 0.017, 0.01]), { tint: [0.52, 0.49, 0.46] });
    // (where the stiffeners are behind the web, rivets up it)
    for (let x = lx0 + 0.4; x < lx1; x += 1.18) for (const y of [4.79, 4.92, 5.05]) B.geo('iron', G.Props.PG.sph, M4(x, y, z0 + 0.382, [0.017, 0.017, 0.01]), { tint: [0.5, 0.47, 0.44] });
    // a lantern on an iron arm out of each jamb's face, lighting the mouth from the hall's side
    for (const sx of [-1, 1]) {
      const x = sx < 0 ? lg.x0 - 0.47 : lg.x1 + 0.47;
      lay3(B, bracketParts(), M4(x, 3.62, z0 + 0.34, 1, 0, Math.PI, 0));
      lay3(B, lanternParts(), M4(x, 3.06, z0 + 0.84, 1.05));
      w.addLight(x, 3.28, z0 + 0.9, { flame: 0, emit: false, intensity: 7, range: 10, prio: 4, color: '#ffa452', card: 1, halo: 0.7 });
    }
    // the headwall over it: three courses of big dressed stones, a cornice under the rock
    const hx0 = lg.x0 - 1.3, hx1 = lg.x1 + 1.3;
    for (let c = 0, y = 5.25; c < 3; c++) {
      const hh = [0.62, 0.58, 0.55][c]; let x = hx0, i = 0;
      while (x < hx1 - 0.01) { const len = Math.min(hx1 - x, 1.05 + hs(c, i, 3) * 0.9), k = 0.9 + hs(c, i, 4) * 0.14; box('block', x, y, z0 - 0.5, x + len, y + hh, z0 + 0.45, { uv: 1.8, tint: [k, k * 0.97, k * 0.93] }); x += len; i++; }
      y += hh;
    }
    box('trim', hx0 - 0.12, 7.0, z0 - 0.5, hx1 + 0.12, 7.22, z0 + 0.55, { uv: 1.4 });
    // the plate for the difficulty's name (G.Lobby's sign is set on its face, at this size: finish): an iron frame, a dark field, a bolt
    // at each corner. As wide as the headwall lets it be under the cornice (its second line is read from the hall's middle)
    const sg = Lf.sign, sw = Math.max(num(sg.w, 4.4), 5.2), shh = sw * 0.25, pw = sw / 2 + 0.18, ph = shh / 2 + 0.15, py = Math.max(num(sg.y, 6), 6.1);
    const P = LL.plaque = { x: num(sg.x, Lf.x), y: py, z: z0 + 0.505, w: sw, h: shh, ry: 0 };
    box('iron', P.x - pw, py - ph, z0 + 0.45, P.x + pw, py + ph, z0 + 0.49, { uv: 1, tint: [0.36, 0.33, 0.3], grad: false });
    box('dark', P.x - pw + 0.1, py - ph + 0.09, z0 + 0.46, P.x + pw - 0.1, py + ph - 0.09, z0 + 0.495, { grad: false });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) B.geo('iron', G.Props.PG.sph, M4(P.x + sx * (pw - 0.05), py + sy * (ph - 0.045), z0 + 0.5, [0.03, 0.03, 0.018]), { tint: [0.56, 0.5, 0.42] });
    // the slot the winding rope goes through (above the headwall's east end), an iron plate round it
    const W = winchGeom(A), sx = Lf.x + W.slot.x, sy = W.slot.y;
    box('dark', sx - 0.16, sy - 0.16, z0 - 0.52, sx + 0.16, sy + 0.16, z0 + 0.02, { grad: false });
    box('iron', sx - 0.3, sy - 0.28, z0 + 0.0, sx - 0.16, sy + 0.28, z0 + 0.03, { uv: 1, tint: [0.42, 0.39, 0.36], grad: false });
    box('iron', sx + 0.16, sy - 0.28, z0 + 0.0, sx + 0.3, sy + 0.28, z0 + 0.03, { uv: 1, tint: [0.42, 0.39, 0.36], grad: false });
    box('iron', sx - 0.16, sy + 0.16, z0 + 0.0, sx + 0.16, sy + 0.28, z0 + 0.03, { uv: 1, tint: [0.42, 0.39, 0.36], grad: false });
    box('iron', sx - 0.16, sy - 0.28, z0 + 0.0, sx + 0.16, sy - 0.16, z0 + 0.03, { uv: 1, tint: [0.42, 0.39, 0.36], grad: false });
  }

  // the shaft: rock walls going down out of sight (darker the deeper), guide timbers and their buntons, a ladderway with landings on
  // the north wall, pipes, the head beams the sheave hangs from, and far up, a cleft with the cold light of the surface in it
  function buildShaft(w, B, A, box, lg, sh) {
    const H = A.hall, Lf = A.lift, W = winchGeom(A), TOP = 27, BOT = -64;
    const dk = (y) => (y >= 0 ? 1 : Math.max(0.16, Math.exp(y / 24)));
    // the rock: reaches of a few metres, each standing in or back, darker with the depth
    const rockWall = (axis, p, out, a0, a1, seed) => {
      for (let y = BOT; y < TOP - 0.01;) {
        const hh = Math.min(TOP - y, 3.6 + hs(y, seed, 1) * 2.8);
        for (let a = a0; a < a1 - 0.01;) {
          const len = Math.min(a1 - a, 3.2 + hs(a, y + seed, 2) * 2.2), pr = hs(a, y, seed + 3) * 0.42, k = (0.8 + hs(a, y, seed + 4) * 0.22) * dk(y + hh / 2);
          if (axis === 'x') box('rock', p - out * pr, y, a, p + out * 1.1, y + hh, a + len, { uv: 3.4, tint: [k, k * 0.96, k * 0.92], grad: false });
          else box('rock', a, y, p - out * pr, a + len, y + hh, p + out * 1.1, { uv: 3.4, tint: [k, k * 0.96, k * 0.92], grad: false });
          a += len;
        }
        y += hh;
      }
    };
    rockWall('x', sh.x0, -1, sh.z0 - 1.1, sh.z1, 11); rockWall('x', sh.x1, 1, sh.z0 - 1.1, sh.z1, 12);
    rockWall('z', sh.z0, -1, sh.x0, sh.x1, 13);
    // (the south face: under the hall's floor, and over its ceiling)
    for (let y = BOT; y < -0.56;) { const hh = Math.min(-0.55 - y, 4 + hs(y, 9) * 2), k = (0.8 + hs(y, 9, 2) * 0.2) * dk(y + hh / 2); box('rock', sh.x0, y, sh.z1 - hs(y, 9, 3) * 0.3, sh.x1, y + hh, sh.z1 + 1.2, { uv: 3.4, tint: [k, k * 0.96, k * 0.92], grad: false }); y += hh; }
    box('rock', sh.x0, H.h + 1.0, sh.z1 - 0.2, sh.x1, TOP, sh.z1 + 1.2, { uv: 3.4, tint: [0.8, 0.77, 0.73] });
    box('dark', sh.x0 - 1, BOT - 1, sh.z0 - 1, sh.x1 + 1, BOT, sh.z1 + 1, { grad: false });
    // the roof of the shaft, a cleft through it
    const cx0 = Lf.x - 1.3, cx1 = Lf.x + 1.9, cz0 = Lf.z - 2.2, cz1 = Lf.z - 0.4;
    box('rock', sh.x0 - 1, TOP - 0.4, sh.z0 - 1, sh.x1 + 1, TOP + 1.4, cz0, { uv: 3.4, tint: [0.62, 0.6, 0.58] });
    box('rock', sh.x0 - 1, TOP - 0.6, cz1, sh.x1 + 1, TOP + 1.4, sh.z1 + 1.2, { uv: 3.4, tint: [0.62, 0.6, 0.58] });
    box('rock', sh.x0 - 1, TOP - 0.2, cz0, cx0, TOP + 1.4, cz1, { uv: 3.4, tint: [0.6, 0.58, 0.56] });
    box('rock', cx1, TOP - 0.5, cz0, sh.x1 + 1, TOP + 1.4, cz1, { uv: 3.4, tint: [0.6, 0.58, 0.56] });
    // the guide timbers the cage runs between, and the buntons that hold them off the rock
    for (const sx of [-1, 1]) {
      const xi = sx < 0 ? lg.x0 - 0.25 : lg.x1 + 0.25, xo = sx < 0 ? sh.x0 : sh.x1;
      box('woodDark', xi, BOT, Lf.z - 0.11, xi + sx * 0.2, W.C.y - 0.6, Lf.z + 0.11, { uv: 1.4, tint: [0.78, 0.74, 0.7] });
      box('iron', xi - sx * 0.012, BOT, Lf.z - 0.115, xi, W.C.y - 0.6, Lf.z + 0.115, { uv: 1, tint: [0.4, 0.38, 0.36], grad: false });
      for (let y = BOT + 1.6, i = 0; y < W.C.y - 1; i++) {
        const k = 0.72 + hs(i, sx, 5) * 0.16;
        box('woodDark', xi + sx * 0.2, y, Lf.z - 0.13, xo + sx * 0.3, y + 0.24, Lf.z + 0.13, { uv: 1.4, tint: [k, k * 0.95, k * 0.9] });
        if (i % 2 === 0) B.geo('woodDark', G.Props.PG.box, M4((xi + sx * 0.2 + xo) / 2, y - 0.62, Lf.z + 0.0, [0.12, 1.5, 0.14], 0, 0, sx * 0.72), { tint: [k * 0.9, k * 0.85, k * 0.8] });
        y += 2.6 + hs(i, sx, 6) * 1.1;
      }
    }
    // the ladderway on the north wall: two stiles and rungs, an iron landing every few metres with its rail
    const lz = sh.z0 + 0.2, lx0 = Lf.x + 2.55, lx1 = Lf.x + 3.05;
    for (const x of [lx0, lx1]) box('woodDark', x - 0.035, -40, lz - 0.04, x + 0.035, 0.9, lz + 0.05, { uv: 1, tint: [0.7, 0.66, 0.62] });
    { const rg = []; for (let y = -39.7; y < 0.8; y += 0.3) rg.push(cy(0.018, lx1 - lx0, [(lx0 + lx1) / 2, y, lz], [0, 0, HX], 6)); B.geo('woodDark', boxUV(merge(rg), 2), new THREE.Matrix4(), { tint: [0.66, 0.6, 0.55] }); }
    for (let y = -3.4, i = 0; y > -40; i++) {
      const k = dk(y);
      box('iron', Lf.x + 1.3, y - 0.05, sh.z0 - 0.1, Lf.x + 4.7, y, sh.z0 + 1.2, { uv: 0.6, tint: [0.45 * k, 0.42 * k, 0.4 * k], grad: false });
      box('iron', Lf.x + 1.3, y - 0.14, sh.z0 + 1.15, Lf.x + 4.7, y - 0.05, sh.z0 + 1.2, { uv: 1, tint: [0.4 * k, 0.38 * k, 0.36 * k], grad: false });
      box('iron', Lf.x + 1.3, y + 0.98, sh.z0 + 1.13, Lf.x + 4.7, y + 1.02, sh.z0 + 1.17, { uv: 1, tint: [0.42 * k, 0.4 * k, 0.38 * k], grad: false });
      for (const x of [Lf.x + 1.32, Lf.x + 2.4, Lf.x + 3.6, Lf.x + 4.68]) box('iron', x - 0.02, y, sh.z0 + 1.13, x + 0.02, y + 1.0, sh.z0 + 1.17, { uv: 1, tint: [0.42 * k, 0.4 * k, 0.38 * k], grad: false });
      y -= 5.6 + hs(i, 3) * 1.4;
    }
    // pipes down the north-east corner, clamped to the rock
    for (const [px, pz, r] of [[sh.x1 - 0.32, sh.z0 + 0.42, 0.075], [sh.x1 - 0.55, sh.z0 + 0.26, 0.05]]) {
      B.geo('iron', G.Props.PG.cyl8, M4(px, (BOT + H.h) / 2, pz, [r, H.h - BOT, r]), { tint: [0.4, 0.33, 0.27] });
      for (let y = BOT + 1; y < H.h; y += 2.4) B.geo('iron', G.Props.PG.cyl8, M4(px, y, pz, [r + 0.018, 0.07, r + 0.018]), { tint: [0.34, 0.3, 0.27] });
    }
    // the head beams across the shaft, an iron saddle on them for the sheave's swivel
    const hb = W.C.y + RS_TOP;
    for (const dz of [-0.48, 0.48]) {
      box('woodDark', sh.x0 - 0.9, hb, Lf.z + W.C.z + dz - 0.24, sh.x1 + 0.9, hb + 0.58, Lf.z + W.C.z + dz + 0.24, { uv: 1.6, tint: [0.7, 0.65, 0.6] });
      for (const ex of [sh.x0 + 0.5, sh.x1 - 0.5]) box('iron', ex - 0.05, hb - 0.01, Lf.z + W.C.z + dz - 0.25, ex + 0.05, hb + 0.59, Lf.z + W.C.z + dz + 0.25, { uv: 1, tint: [0.36, 0.34, 0.32], grad: false });
    }
    box('iron', Lf.x + W.C.x - 0.4, hb - 0.06, Lf.z + W.C.z - 0.78, Lf.x + W.C.x + 0.4, hb, Lf.z + W.C.z + 0.78, { uv: 1, tint: [0.42, 0.39, 0.36], grad: false });
    // light from far above: a cold glow in the cleft, a shaft of it falling on the cage
    w.addLight(Lf.x, 9.4, Lf.z, { color: '#a9bcdc', intensity: 20, range: 24, flame: 0, emit: false, steady: true, prio: 12 });
    // (and where it falls on the cage: over its open top, a little behind, so the bars stand cold against the dark and it spills out of
    // the mouth onto the deck)
    w.addLight(Lf.x + 0.4, 5.3, Lf.z - 0.8, { color: '#9cb0d4', intensity: 13, range: 13, flame: 0, emit: false, steady: true, prio: 14, far: 13 });
    w.deferred.push((grp) => {
      const sky = canvasTex('lobby_sky', 64, 128, (g, cw, ch) => { const gr = g.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, '#0c1424'); gr.addColorStop(0.6, '#3a4c6c'); gr.addColorStop(1, '#8aa0c4'); g.fillStyle = gr; g.fillRect(0, 0, cw, ch); });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(cx1 - cx0 + 1, cz1 - cz0 + 1), new THREE.MeshBasicMaterial({ map: sky, fog: false, color: 0x9aaac4 }));
      m.rotation.x = HX; m.position.set((cx0 + cx1) / 2, TOP + 2.5, (cz0 + cz1) / 2); grp.add(m);
      const a = new THREE.Vector3((cx0 + cx1) / 2 + 0.3, TOP - 0.5, (cz0 + cz1) / 2), b = new THREE.Vector3(Lf.x, 3.4, Lf.z + 0.3), L2 = a.distanceTo(b);
      // (three cones one in another, each faint: no one edge of it stands out hard against the dark)
      for (const [k, op] of [[1, 0.07], [0.74, 0.08], [0.5, 0.09]]) {
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.9 * k, 2.6 * k, L2, 24, 1, true), new THREE.MeshBasicMaterial({ map: G.Tex.spr.lightshaft, color: 0x8ea4cc, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
        cone.position.copy(a).add(b).multiplyScalar(0.5); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), b.clone().sub(a).normalize()); cone.renderOrder = 8; grp.add(cone);
      }
    });
  }
  const RS_TOP = 1.5;   // how far over the sheave's middle the head beams' undersides are (its block, the swivel and the shackle between)

  // the south wall's great gate (barred: the way back up), its arch, the torches either side
  function buildSouth(w, B, A, box, plate) {
    const H = A.hall, z1 = H.z1, M = LL.mats();
    // the arch: voussoirs on a segment of a circle, the keystone standing proud
    const R0 = 3.2, R1 = 3.95, cyA = 1.2, a0 = Math.acos(2.6 / R0), n = 11;
    const vs = [];
    for (let i = 0; i < n; i++) {
      const t0 = a0 + (Math.PI - 2 * a0) * i / n, t1 = a0 + (Math.PI - 2 * a0) * (i + 1) / n, key = i === (n - 1) / 2, ro = R1 + (key ? 0.14 : (hs(i, 2) - 0.5) * 0.12);
      const pts = [[Math.cos(t0) * R0, cyA + Math.sin(t0) * R0], [Math.cos(t0) * ro, cyA + Math.sin(t0) * ro], [Math.cos(t1) * ro, cyA + Math.sin(t1) * ro], [Math.cos(t1) * R0, cyA + Math.sin(t1) * R0]].reverse();
      const g = ext(pts, key ? 0.5 : 0.42, 0.02); g.translate(0, 0, -(key ? 0.25 : 0.21));
      vs.push(g);
    }
    B.geo('trim', boxUV(merge(vs), 1.2), M4(0, 0, z1 - 0.01), { tint: [0.95, 0.93, 0.9] });
    // the jambs under the springing
    for (const sx of [-1, 1]) {
      let y = 0, i = 0;
      while (y < 3.06) { const hh = Math.min(3.07 - y, 0.7 + hs(i, sx, 7) * 0.2), wd = i % 2 ? 0.62 : 0.86, k = 0.9 + hs(i, sx, 8) * 0.12; box('block', sx * 2.6, y, z1 - 0.4, sx * (2.6 + wd), y + hh, z1 + 0.2, { uv: 1.6, tint: [k, k * 0.97, k * 0.93] }); y += hh; i++; }
    }
    // the threshold, a hand's breadth proud of the setts
    box('trim', -2.7, 0, z1 - 0.55, 2.7, 0.012, z1 + 0.05, { uv: 1.4 });
    // the two leaves: planks of oak, iron straps with studs, rings, a bar dropped across them in its brackets
    const pl = [], st = [], ir = [];
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const xa = sx * (0.02 + i * 0.425), xb = sx * (0.02 + (i + 1) * 0.425 - 0.012), dz = (hs(i, sx, 9) - 0.5) * 0.012;
        pl.push(bx(Math.abs(xb - xa), 4.14, 0.1, (xa + xb) / 2, 2.09, z1 + 0.13 + dz));
      }
      for (const y of [0.62, 2.12, 3.62]) {
        ir.push(bx(2.5, 0.1, 0.014, sx * 1.29, y, z1 + 0.072));
        for (let x = 0.15; x < 2.5; x += 0.28) st.push(ball(0.018, [sx * (0.03 + x), y, z1 + 0.06], [1, 1, 0.7], 6, 4));
      }
      ir.push(tor(0.11, 0.014, [sx * 0.42, 1.42, z1 + 0.04], null, 5, 14), cy(0.04, 0.03, [sx * 0.42, 1.54, z1 + 0.07], [HX, 0, 0], 8));
      ir.push(cb(0.12, 0.3, 0.12, 0.01, sx * 2.25, 1.42, z1 - 0.02), cb(0.12, 0.3, 0.12, 0.01, sx * 0.9, 1.42, z1 - 0.02));
    }
    B.geo('woodDark', boxUV(merge(pl), 1.1), new THREE.Matrix4(), { tint: [0.78, 0.72, 0.66] });
    B.geo('woodDark', boxUV(cb(5.1, 0.24, 0.2, 0.03, 0, 1.42, z1 - 0.15), 1.2), new THREE.Matrix4(), { tint: [0.9, 0.82, 0.72] });
    B.geo('iron', boxUV(merge(ir), 2), new THREE.Matrix4(), { tint: [0.46, 0.43, 0.4] });
    B.geo('iron', boxUV(merge(st), 2), new THREE.Matrix4(), { tint: [0.54, 0.5, 0.46] });
    // (the dark over the leaves, under the arch: the wall's own opening is square)
    box('dark', -2.6, 4.2, z1 + 0.05, 2.6, 4.25, z1 + 0.6, { grad: false });
    // torches either side, in iron sconces; a lantern on an arm out of the keystone, over the way you came in
    for (const sx of [-1, 1]) {
      const x = sx * 3.95;
      G.Props.put(w, 'sconce', x, 2.45, z1, Math.PI, 1);
      w.addLight(x, 2.95, z1 - 0.4, { flame: 0.75, intensity: 6.5, range: 9, prio: 1.2, fp: new THREE.Vector3(x, 2.92, z1 - 0.39), card: 1 });
    }
    lay3(B, bracketParts(), M4(0, 4.78, z1 - 0.51));
    lay3(B, lanternParts(), M4(0, 4.22, z1 - 1.01, 1.1));
    w.addLight(0, 4.4, z1 - 1.05, { flame: 0, emit: false, intensity: 8, range: 12, prio: 1.6, color: '#ffa452', card: 1, halo: 0.75 });
  }

  // the range's distance boards: the nearest one's size, the height of its foot, how far its near edge keeps off the lane's side.
  // rangeBoard(R, tx, i): the one beside the i-th target at tx, bigger the farther it is (it is read from the line), each on the south
  // side of the gallery (the north side has the rail of the target that comes at you): its middle, size, turn about y (its face to the
  // middle of the firing line)
  const RANGE_BOARD = { w: 1.7, h: 0.96, foot: 0.88, side: 0.45 };
  const rangeBoard = (R, tx, i) => {
    const k = clamp(1 + (tx - R.line - 10) / 30 * 0.5, 1, 1.7), w = RANGE_BOARD.w * k, h = RANGE_BOARD.h * k, dz = RANGE_BOARD.side + w / 2;
    const x = tx - 0.3, z = R.z1 - dz;
    void i;
    return { x, z, w, h, y: RANGE_BOARD.foot + h / 2, ry: Math.atan2(R.line - x, R.zm - z) };
  };
  // the tie beams' underside in the range (the trusses), and the rails the moving targets ride
  const rangeTie = (R) => R.h - 2.1;
  // the range: a long gallery of its own, not dressed like the hall - raw rock cut square, a roof of oak trusses on posts down both
  // sides; at its near end a deck of planks with booths (a counter at the line in each, screens between them behind you), boards with
  // the distances, a berm of sandbags behind each target that stands, rails for the targets that move (one across the lanes, one along the
  // north side toward the line, one hung under the trusses), a backstop of baulks and sand at the far end, lamps over the booths and the
  // targets
  function buildRange(w, B, A, box, plate) {
    const H = A.hall, R = A.range, gx = H.x1 + 0.6, rh = R.h, TIE = rangeTie(R), bo = R.booths, M = LL.mats();
    // the mouth in the hall's wall: quoined jambs, an oak lintel with iron straps; on the range's side a frame of oak round it
    const lt = R.gh - 0.4;
    for (const [za, zb] of [[R.gz0 - 0.6, R.gz0], [R.gz1, R.gz1 + 0.6]]) {
      let y = 0, i = 0;
      while (y < lt - 0.01) { const hh = Math.min(lt - y, 0.68 + hs(i, za, 7) * 0.24), pr = i % 2 ? 0.22 : 0.32, k = 0.9 + hs(i, za, 8) * 0.12; box('block', H.x1 - pr, y, za, gx, y + hh, zb, { uv: 1.6, tint: [k, k * 0.97, k * 0.93] }); y += hh; i++; }
    }
    box('woodDark', H.x1 - 0.36, lt, R.gz0 - 0.7, gx + 0.2, lt + 0.52, R.gz1 + 0.7, { uv: 1.3, tint: [0.82, 0.75, 0.68] });
    for (const z of [R.gz0 - 0.35, (R.gz0 + R.gz1) / 2, R.gz1 + 0.35]) box('iron', H.x1 - 0.375, lt - 0.02, z - 0.05, H.x1 - 0.355, lt + 0.54, z + 0.05, { uv: 1, tint: [0.42, 0.4, 0.37], grad: false });
    box('trim', H.x1, 0, R.gz0, gx, 0.012, R.gz1, { uv: 1.4 });
    for (const z of [R.gz0 - 0.32, R.gz1 + 0.32]) box('woodDark', gx, 0, z - 0.16, gx + 0.26, lt + 0.3, z + 0.16, { uv: 1.3, tint: [0.66, 0.6, 0.52] });
    box('woodDark', gx, lt + 0.3, R.gz0 - 0.5, gx + 0.3, lt + 0.72, R.gz1 + 0.5, { uv: 1.3, tint: [0.62, 0.56, 0.48] });
    // the deck: planks across the gallery, flush with the hall's floor, as far as a little past the counters
    const dx1 = bo.x1 + 0.5;
    box('earth', gx, -0.5, R.z0 - 0.7, dx1, -0.06, R.z1 + 0.7, { uv: 2.5, grad: false });
    for (let x = gx, i = 0; x < dx1 - 0.01; i++) {
      const wd = Math.min(dx1 - x, 0.23 + hs(i, 6) * 0.04), k = 0.8 + hs(i, 7) * 0.22;
      box('woodDark', x + 0.006, -0.06, R.z0, x + wd - 0.006, 0, R.z1, { uv: 1.2, tint: [k * 0.86, k * 0.8, k * 0.72], grad: false });
      x += wd;
    }
    // (the deck's edge: a sill of oak)
    box('woodDark', dx1 - 0.14, -0.06, R.z0, dx1, 0.02, R.z1, { uv: 1.2, tint: [0.55, 0.5, 0.44] });
    // the field: sand raked over beaten earth, in reaches of their own shade
    for (let x = dx1, i = 0; x < R.x1 + 0.7; i++) { const len = Math.min(R.x1 + 0.7 - x, 6 + hs(i, 4) * 5), k = 0.9 + hs(i, 5) * 0.14; box('earth', x, -0.5, R.z0 - 0.7, x + len, 0, R.z1 + 0.7, { uv: 2.6, tint: [k * 1.08, k * 1.0, k * 0.86], grad: false }); x += len; }
    // the lanes: faint lines of lime along the field from each booth's middle
    for (const [z0, z1] of bo.at) { const z = (z0 + z1) / 2; box('bone', dx1, 0, z - 0.03, R.x1 - 1, 0.003, z + 0.03, { uv: 1, tint: [0.42, 0.38, 0.3], grad: false }); }
    // the rock of its sides and roof: square-cut low down (to the line of the colliders), rougher higher up; the end wall
    // (the south side has the way into the rack in it: what lies across that is cut round it - buildRack draws the opening's own stone)
    const ra = R.rack, gap = (zz, a, b, f) => { if (zz !== R.z1 || b <= ra.x0 || a >= ra.x1) return f(a, b); if (a < ra.x0) f(a, ra.x0); if (b > ra.x1) f(ra.x1, b); };
    const gapL = (zz, a, b, f) => { const q0 = ra.ox0 - 0.36, q1 = ra.ox1 + 0.36; if (zz !== R.z1 || b <= q0 || a >= q1) return f(a, b); if (a < q0) f(a, q0); if (b > q1) f(q1, b); };
    for (const [zz, out, seed] of [[R.z0, -1, 21], [R.z1, 1, 22]]) {
      for (let x = gx, i = 0; x < R.x1 + 0.6; i++) {
        const len = Math.min(R.x1 + 0.6 - x, 2.4 + hs(i, seed) * 2.4), k = 0.74 + hs(i, seed, 2) * 0.2;
        gap(zz, x, x + len, (a, b) => box('rock', a, 0, zz - out * hs(i, seed, 3) * 0.04, b, 3.2, zz + out * 1.0, { uv: 3, tint: [k, k * 0.95, k * 0.9] }));
        box('rock', x, 3.2, zz - out * (0.08 + hs(i, seed, 4) * 0.3), x + len, rh + 0.8, zz + out * 1.0, { uv: 3, tint: [k * 0.94, k * 0.9, k * 0.86] });
        x += len;
      }
      // (the deck's walls lined with planks to the height of a man and a half)
      for (let x = gx, i = 0; x < dx1 - 0.3; i++) { const wd = Math.min(dx1 - 0.3 - x, 0.3 + hs(i, seed, 9) * 0.06), k = 0.72 + hs(i, seed, 8) * 0.2; gapL(zz, x + 0.008, x + wd - 0.008, (a, b) => box('woodDark', a, 0, zz - out * 0.07, b, 2.7, zz, { uv: 1.2, tint: [k * 0.86, k * 0.8, k * 0.72], grad: false })); x += wd; }
      gapL(zz, gx, dx1 - 0.3, (a, b) => box('woodDark', a, 2.7, zz - out * 0.12, b, 2.86, zz, { uv: 1.2, tint: [0.58, 0.52, 0.46] }));
    }
    for (let x = gx, i = 0; x < R.x1 + 0.6; i++) { const len = Math.min(R.x1 + 0.6 - x, 3 + hs(i, 23) * 3), yb = rh - 0.05 + hs(i, 24) * 0.45, k = 0.66 + hs(i, 25) * 0.18; box('rock', x, yb, R.z0 - 1, x + len, rh + 1.6, R.z1 + 1, { uv: 3.2, tint: [k, k * 0.96, k * 0.92] }); x += len; }
    box('rock', R.x1 + 0.6, 0, R.z0 - 1, R.x1 + 1.6, rh + 1.6, R.z1 + 1, { uv: 3, tint: [0.7, 0.67, 0.63] });
    // the trusses: a post up each side on a stone pad, a tie beam across, rafters up to a ridge under the rock, a king post and its struts;
    // purlins along the gallery from truss to truss, the rock over them
    const ts = R.trusses.filter((x) => x > gx + 1 && x < R.x1), wdT = [], irT = [];
    ts.forEach((x, i) => {
      const k = 0.62 + hs(i, 26) * 0.16, ap = rh - 0.2;
      for (const [zp, s2] of [[R.z0 + 0.16, 1], [R.z1 - 0.16, -1]]) {
        box('block', x - 0.3, 0, zp - s2 * 0.16 - 0.22, x + 0.3, 0.3, zp - s2 * 0.16 + 0.22, { uv: 1.4, tint: [0.78, 0.75, 0.7] });
        wdT.push(bx(0.32, TIE - 0.3, 0.3, x, 0.3 + (TIE - 0.3) / 2, zp));
        wdT.push(rod([x, TIE - 1.3, zp], [x, TIE, zp + s2 * 1.1], 0.08, 6));
      }
      wdT.push(bx(0.34, 0.4, R.z1 - R.z0 + 0.5, x, TIE + 0.2, R.zm));
      for (const s2 of [-1, 1]) wdT.push(rod([x, TIE + 0.38, R.zm + s2 * ((R.z1 - R.z0) / 2 + 0.1)], [x, ap, R.zm + s2 * 0.12], 0.13, 6));
      wdT.push(bx(0.26, ap - TIE - 0.4, 0.26, x, (TIE + 0.4 + ap) / 2, R.zm));
      for (const s2 of [-1, 1]) wdT.push(rod([x, TIE + 0.45, R.zm + s2 * 0.15], [x, TIE + 0.4 + (ap - TIE - 0.4) * 0.55, R.zm + s2 * (R.z1 - R.z0) * 0.27], 0.07, 6));
      // (iron stirrups at the king post's foot, bolts through the tie beam's ends)
      irT.push(bx(0.3, 0.5, 0.04, x, TIE + 0.25, R.zm - 0.15), bx(0.3, 0.5, 0.04, x, TIE + 0.25, R.zm + 0.15));
      for (const z of [R.z0 + 0.16, R.z1 - 0.16]) irT.push(cy(0.04, 0.4, [x, TIE + 0.2, z], [0, 0, HX], 8));
      if (i + 1 < ts.length) for (const f of [0.22, 0.52, 0.8]) for (const s2 of [-1, 1]) { const z = R.zm + s2 * f * (R.z1 - R.z0) / 2, y = TIE + 0.38 + (ap - TIE - 0.38) * (1 - f) + 0.18; box('woodDark', x + 0.15, y - 0.12, z - 0.1, ts[i + 1] - 0.15, y + 0.12, z + 0.1, { uv: 1.4, tint: [k * 0.9, k * 0.85, k * 0.78] }); }
    });
    B.geo('woodDark', boxUV(merge(wdT), 1.4), new THREE.Matrix4(), { tint: [0.6, 0.54, 0.47] });
    B.geo('iron', boxUV(merge(irT), 2), new THREE.Matrix4(), { tint: [0.38, 0.36, 0.33] });
    // the booths: a counter of oak at the line in each (a shelf under its top, a plate with its number on the front), the screens between
    // them behind you (planks in a frame)
    bo.at.forEach(([z0, z1], i) => {
      const wd = [], k = 0.74 + hs(i, 41) * 0.12;
      wd.push(cb(bo.x1 - bo.x0 + 0.16, 0.07, z1 - z0, 0.012, (bo.x0 + bo.x1) / 2, bo.h - 0.035, (z0 + z1) / 2));
      wd.push(cb(0.05, bo.h - 0.07, z1 - z0 - 0.06, 0.01, bo.x1 - 0.03, (bo.h - 0.07) / 2, (z0 + z1) / 2));
      for (const z of [z0 + 0.06, z1 - 0.06]) wd.push(cb(bo.x1 - bo.x0, bo.h - 0.07, 0.07, 0.01, (bo.x0 + bo.x1) / 2, (bo.h - 0.07) / 2, z));
      wd.push(cb(bo.x1 - bo.x0 - 0.1, 0.04, z1 - z0 - 0.16, 0.008, (bo.x0 + bo.x1) / 2 - 0.02, 0.5, (z0 + z1) / 2));
      B.geo('woodDark', boxUV(merge(wd), 1.3), new THREE.Matrix4(), { tint: [k * 0.9, k * 0.8, k * 0.68] });
      const tex = canvasTex('lobby_booth' + (i + 1), 128, 96, (g, cw, ch) => { g.fillStyle = '#7a5e34'; g.fillRect(0, 0, cw, ch); g.strokeStyle = '#2e2010'; g.lineWidth = 5; g.strokeRect(5, 5, cw - 10, ch - 10); g.fillStyle = '#20160a'; g.font = FONT(64, 900); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), cw / 2, ch / 2 + 3); weather(g, cw, ch, 0.4, i + 40); });
      w.deferred.push((grp) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.18), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.6 })); m.position.set(bo.x1 + 0.006, bo.h - 0.26, (z0 + z1) / 2); m.rotation.y = HX; grp.add(m); });
      // (boxes of rounds and a spent cartridge or two on the counter)
      B.geo('woodDark', boxUV(cb(0.26, 0.14, 0.4, 0.012, 0, 0.07, 0), 2), M4((bo.x0 + bo.x1) / 2 - 0.05, bo.h, z0 + 0.45 + hs(i, 43) * 0.3, 1, 0, 0.1 + hs(i, 44) * 0.3, 0), { tint: [0.42, 0.44, 0.36] });
    });
    for (const z of bo.walls) {
      const fr = [], pl = [];
      for (const x of [bo.wx0, bo.wx1]) fr.push(cb(0.1, bo.wh, 0.1, 0.012, x, bo.wh / 2, z));
      fr.push(cb(bo.wx1 - bo.wx0 + 0.1, 0.08, 0.12, 0.01, (bo.wx0 + bo.wx1) / 2, bo.wh - 0.04, z));
      for (let y = 0.12, j = 0; y < bo.wh - 0.12; j++) { const hh = Math.min(bo.wh - 0.1 - y, 0.2); pl.push(cb(bo.wx1 - bo.wx0 - 0.1, hh - 0.012, 0.05, 0.006, (bo.wx0 + bo.wx1) / 2, y + hh / 2, z + (hs(j, z) - 0.5) * 0.01)); y += hh; }
      B.geo('woodDark', boxUV(merge(fr), 1.3), new THREE.Matrix4(), { tint: [0.6, 0.53, 0.46] });
      B.geo('woodDark', boxUV(merge(pl), 1.3), new THREE.Matrix4(), { tint: [0.7, 0.62, 0.52] });
    }
    // the backstop: baulks of timber laid one on another against the rock, iron dogs holding them, sand heaped at their foot
    for (let j = 0; j < 12; j++) { const y = j * 0.36, k = 0.6 + hs(j, 28) * 0.2, dz = (hs(j, 29) - 0.5) * 0.3; box('woodDark', R.x1 - 0.55 + (j % 2) * 0.05, y, R.z0 - 0.1 + dz, R.x1 + 0.6, y + 0.35, R.z1 + 0.1 + dz, { uv: 1.4, tint: [k, k * 0.92, k * 0.85] }); }
    for (let z = R.z0 + 1.2; z < R.z1 - 0.6; z += 3.4) box('iron', R.x1 - 0.57, 0.1, z - 0.04, R.x1 - 0.55, 4.2, z + 0.04, { uv: 1, tint: [0.36, 0.34, 0.32], grad: false });
    for (let i = 0; i < 4; i++) box('earth', R.x1 - 0.55 - (4 - i) * 0.5, 0, R.z0 + 0.1, R.x1 - 0.55, 0.14 + i * 0.16, R.z1 - 0.1, { uv: 2.4, tint: [1.04, 0.96, 0.82], grad: false });
    // a berm of sandbags behind each target that stands, laid like bricks, bowed round it (wider behind the big one)
    const sg = sandbagGeo();
    for (let t = 0; t < R.tx.length; t++) {
      const tx = R.tx[t], tz = R.tz[t], big = R.forms[t] === 'big', bx0 = Math.min(tx + (big ? 1.3 : 1.0), R.x1 - 3.4);
      for (let c = 0; c < (big ? 5 : 4); c++) {
        const n = (c < 2 ? 6 : c < 3 ? 5 : 4) + (big ? 1 : 0), deep = c < 2 ? 2 : 1, y = c * 0.182;
        for (let d = 0; d < deep; d++) for (let i = 0; i < n; i++) {
          const j = hs(i, c * 3 + d, t), j2 = hs(i, c * 5 + d, t + 3), j3 = hs(i + 7, c, d + t * 2);
          if (c >= 2 && j3 < 0.18) continue;
          const end = i === 0 ? -1 : i === n - 1 ? 1 : 0, zz = tz + (i - (n - 1) / 2) * 0.6 + (c % 2) * 0.3 - 0.15 + (j2 - 0.5) * 0.1, bow = 0.08 * Math.pow((zz - tz) / 1.6, 2);
          const sq = 0.9 + j * 0.2, sl = 0.92 + j2 * 0.16;
          B.geo('sack', sg, M4(bx0 + d * 0.38 + bow + (c >= 2 ? 0.18 : 0) + (j3 - 0.5) * 0.09, y - (end && c > 0 ? 0.035 : 0) - (1 - sq) * 0.05, zz, [1.04 - j * 0.08, sq, sl], (j - 0.5) * 0.08 + end * (c > 0 ? 0.16 : 0), HX + (j2 - 0.5) * 0.42, (hs(i, c, t + 7) - 0.5) * 0.12), { tint: [0.8 + j * 0.2, 0.75 + j * 0.17, 0.65 + j * 0.12] });
        }
      }
    }
    // the distance boards (metres from the firing line): a board of planks on two posts beside each target that stands, turned to the
    // middle of the firing line, the number painted large in lime; a line of lime across the floor at each
    for (let ti = 0; ti < R.tx.length; ti++) {
      const tx = R.tx[ti], d = Math.round(tx - R.line), q = rangeBoard(R, tx, ti), bw = q.w, bh = q.h, by = q.y;
      const tex = canvasTex('lobby_dist2_' + d, 512, 288, (g, cw, ch) => {
        g.fillStyle = '#3e3126'; g.fillRect(0, 0, cw, ch);
        for (let i = 0; i < 40; i++) { const y = hs(i, d, 3) * ch; g.fillStyle = 'rgba(' + (hs(i, 4) < 0.5 ? '0,0,0,' : '120,96,70,') + (0.05 + hs(i, d) * 0.08) + ')'; g.fillRect(0, y, cw, 1 + hs(i, 5) * 2); }
        for (const y of [96, 192]) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, y - 3, cw, 6); }
        const n = String(d); g.textBaseline = 'alphabetic'; g.fillStyle = '#e4d8bc';
        g.font = FONT(236, 900); const wn = g.measureText(n).width; g.font = FONT(120, 800); const wm = g.measureText('m').width, x0 = (cw - wn - wm - 10) / 2;
        g.font = FONT(236, 900); g.textAlign = 'left'; g.fillText(n, x0, ch * 0.83);
        g.font = FONT(120, 800); g.fillText('m', x0 + wn + 10, ch * 0.83);
        weather(g, cw, ch, 0.7, d);
      });
      const pl = [], ps = [];
      for (let i = 0; i < 3; i++) pl.push(cb(bw - 0.03 * (i % 2), bh / 3 - 0.012, 0.045, 0.006, (hs(i, d) - 0.5) * 0.02, by - bh / 2 + (i + 0.5) * bh / 3, -0.03));
      for (const sx of [-1, 1]) ps.push(cb(0.09, by + bh / 2 + 0.08, 0.09, 0.01, sx * (bw / 2 - 0.16), (by + bh / 2 + 0.08) / 2, -0.09));
      ps.push(cb(bw + 0.08, 0.06, 0.1, 0.01, 0, by + bh / 2 + 0.04, -0.05));
      const mx = M4(q.x, 0, q.z, 1, 0, q.ry, 0);
      B.geo('woodDark', boxUV(merge(pl), 1.4), mx, { tint: [0.5, 0.44, 0.38] });
      B.geo('woodDark', boxUV(merge(ps), 1.4), mx, { tint: [0.62, 0.55, 0.47] });
      B.geo('iron', boxUV(merge([-1, 1].map((sx) => cb(0.13, 0.05, 0.012, 0.003, sx * (bw / 2 - 0.16), by + bh * 0.2, -0.002))), 3), mx, { tint: [0.4, 0.37, 0.34] });
      for (const sx of [-1, 1]) { const c = Math.cos(q.ry), s = Math.sin(q.ry), lx = sx * (bw / 2 - 0.16), lz = -0.09; B.geo('sack', sandbagGeo(), M4(q.x + lx * c + lz * s, 0, q.z - lx * s + lz * c, [0.9, 1, 0.9], 0, q.ry + HX + sx * 0.3, 0), { tint: [0.78, 0.72, 0.62] }); }
      w.deferred.push((grp) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(bw - 0.02, bh - 0.02), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, color: 0xc4b8a4 }));
        m.position.set(q.x, by, q.z); m.rotation.y = q.ry; m.receiveShadow = true; grp.add(m);
      });
      box('bone', tx - 0.06, 0, R.z0 + 0.25, tx + 0.06, 0.004, R.z1 - 0.25, { uv: 1, tint: [0.55, 0.47, 0.32], grad: false });
    }
    // the rails of the targets that move: on the floor, iron rails on oak sleepers (the one across the lanes, the one along the north
    // side); under the trusses, a girder of riveted plate hung from each tie beam on rods
    const railFloor = (x0, z0, x1, z1) => {
      const along = Math.abs(x1 - x0) > Math.abs(z1 - z0), L0 = along ? Math.abs(x1 - x0) : Math.abs(z1 - z0), sl = [], rl = [];
      for (let t = 0.3; t < L0; t += 0.62) { const x = along ? Math.min(x0, x1) + t : x0, z = along ? z0 : Math.min(z0, z1) + t; sl.push(along ? cb(0.2, 0.08, 1.1, 0.01, x, 0.04, z) : cb(1.1, 0.08, 0.2, 0.01, x, 0.04, z)); }
      for (const s2 of [-0.36, 0.36]) rl.push(along ? bx(L0, 0.07, 0.05, (x0 + x1) / 2, 0.115, z0 + s2) : bx(0.05, 0.07, L0, x0 + s2, 0.115, (z0 + z1) / 2));
      B.geo('woodDark', boxUV(merge(sl), 1.6), new THREE.Matrix4(), { tint: [0.5, 0.44, 0.38] });
      B.geo('iron', boxUV(merge(rl), 2), new THREE.Matrix4(), { tint: [0.52, 0.5, 0.48] });
      // (buffers of oak at the rail's ends)
      for (const [x, z] of [[x0, z0], [x1, z1]]) B.geo('woodDark', boxUV(cb(along ? 0.24 : 1.0, 0.34, along ? 1.0 : 0.24, 0.02, 0, 0.17, 0), 2), M4(x + (along ? Math.sign(x - (x0 + x1) / 2) * 0.12 : 0), 0, z + (along ? 0 : Math.sign(z - (z0 + z1) / 2) * 0.12)), { tint: [0.6, 0.42, 0.3] });
    };
    for (const m of R.movers) {
      if (m.kind === 'slide') railFloor(m.x, m.z0 - 0.9, m.x, m.z1 + 0.9);
      else if (m.kind === 'come') railFloor(Math.max(m.x0, m.x1) + 0.9, m.z, Math.min(m.x0, m.x1) - 0.9, m.z);
      else if (m.kind === 'fly') {
        const a = Math.min(m.x0, m.x1) - 1.4, b = Math.max(m.x0, m.x1) + 1.4, y = m.y, ir = [];
        ir.push(bx(b - a, 0.022, 0.2, (a + b) / 2, y + 0.011, m.z), bx(b - a, 0.022, 0.2, (a + b) / 2, y + 0.3, m.z), bx(b - a, 0.27, 0.028, (a + b) / 2, y + 0.155, m.z));
        for (let x = a + 0.2; x < b; x += 0.4) ir.push(cy(0.014, 0.024, [x, y + 0.31, m.z - 0.07], null, 6), cy(0.014, 0.024, [x, y + 0.31, m.z + 0.07], null, 6));
        for (const x of ts) if (x > a && x < b) ir.push(cy(0.026, TIE - y - 0.3, [x, (TIE + y + 0.3) / 2, m.z], null, 6), bx(0.12, 0.04, 0.28, x, y + 0.33, m.z));
        for (const x of [a, b]) ir.push(bx(0.08, 0.36, 0.3, x, y + 0.1, m.z));
        B.geo('iron', boxUV(merge(ir), 2), new THREE.Matrix4(), { tint: [0.44, 0.41, 0.38] });
      }
    }
    // lamps: two over the booths, one by each target that stands, toward the gallery's middle so as to light the movers' lanes too (hooded, hung from the tie beams), the rest of the gallery in the dark
    const hood = hoodLampParts();
    const RL = (LL._rangeLights = []);
    const lamp = (x0, z, o, yy) => { const x = ts.reduce((u, v) => (Math.abs(v - x0) < Math.abs(u - x0) ? v : u), ts[0]), y = yy || TIE - 1.2; lay3(B, hood, M4(x, y, z)); chainDown(B, x, TIE, z, TIE - y - 0.52, 0.035); w.addLight(x, y + 0.02, z, Object.assign({ flame: 0.22, intensity: 24, range: 16, prio: 0.6, color: '#ffc68e', fp: new THREE.Vector3(x, y + 0.18, z), card: 1, halo: 0.6 }, o)); const s = w.lightSources[w.lightSources.length - 1]; if (s) { s._range = true; RL.push(s); } };
    for (const z of [R.zm - 4, R.zm + 4]) lamp(bo.wx1 + 0.4, z, { intensity: 15, range: 12 }, 3.6);
    for (let t = 0; t < R.tx.length; t++) lamp(R.tx[t] - 1.5, (R.tz[t] + R.zm) / 2, { range: 18 });
    // ammunition: crates stacked by the deck's back wall, a barrel of sand by the mouth
    G.Props.put(w, 'crate', gx + 0.55, 0, R.z0 + 0.6, 0.06, 0.72); G.Props.put(w, 'crate', gx + 0.55, 0.72 * 0.985, R.z0 + 0.62, -0.1, 0.62);
    G.Props.put(w, 'crate', gx + 1.3, 0, R.z0 + 0.55, -0.08, 0.7); // (the south side is the rack's way in)
    // the frame G.Lobby's board of the targets hangs in (it faces back to the line): a backing of planks, an iron edge, two chains up to
    // the tie beam
    { const bd = R.board, bw = num(bd.w, 4.8) / 2 + 0.12, bh = num(bd.w, 4.8) * 0.095 + 0.1, x = num(bd.x, 27.5), y = num(bd.y, 4.4), z = num(bd.z, R.zm);
      for (let i = 0, n = 4; i < n; i++) { const y0 = y - bh + i * (2 * bh / n), k = 0.5 + hs(i, 31) * 0.12; box('woodDark', x + 0.03, y0 + 0.004, z - bw, x + 0.09, y0 + 2 * bh / n - 0.004, z + bw, { uv: 1.2, tint: [k, k * 0.92, k * 0.85], grad: false }); }
      box('iron', x + 0.02, y + bh - 0.03, z - bw - 0.02, x + 0.1, y + bh + 0.03, z + bw + 0.02, { uv: 1, tint: [0.38, 0.36, 0.33], grad: false });
      box('iron', x + 0.02, y - bh - 0.03, z - bw - 0.02, x + 0.1, y - bh + 0.03, z + bw + 0.02, { uv: 1, tint: [0.38, 0.36, 0.33], grad: false });
      for (const sz of [-1, 1]) { box('iron', x + 0.02, y - bh - 0.03, z + sz * bw - 0.03, x + 0.1, y + bh + 0.03, z + sz * bw + 0.03, { uv: 1, tint: [0.38, 0.36, 0.33], grad: false }); chainDown(B, x + 0.06, TIE, z + sz * (bw - 0.25), TIE - (y + bh + 0.03), 0.03); } }
    void plate; void M;
  }
  // -- the rack (武器棚): a small armoury let into the range's south wall beside the way in (G.Lobby LAYOUT.range.rack; js/armory.js is
  // what it opens). A way through the wall under an oak lintel between quoins of dressed stone, an iron plate with its name on the lintel;
  // inside, walls of dressed stone, a floor and a ceiling of planks on oak beams, one hooded lamp. On the back wall a board of oak with
  // long guns hung across it on iron pegs, a shelf of ammunition tins under them, crates under that; on the west wall an upright rack of
  // guns stood on their butts; on the east a bench (a vice, a pistol laid down, an oil can, a rag, a box of rounds) and a barrel
  const RACK = {
    // what stands in it (G.Lobby's colliders: LL.solids): the upright rack, the bench, the barrel, the shelf and the crates under it
    solids: (ra) => [
      [ra.x0, 0, ra.z1 - 2.42, ra.x0 + 0.45, 1.2, ra.z1 - 0.68, 'rack'],
      [ra.x1 - 0.72, 0, ra.z1 - 2.47, ra.x1, 0.95, ra.z1 - 0.93, 'rack_bench'],
      [ra.x1 - 0.74, 0, ra.z1 - 0.76, ra.x1 - 0.04, 0.82, ra.z1 - 0.04, 'rack_barrel'],
      [ra.x0 + 0.3, 0, ra.z1 - 0.4, ra.x1 - 0.3, 0.9, ra.z1, 'rack'],
    ],
    // the long guns on the back wall: three rows, [arch, length]
    rows: [[['rifle', 0.95], ['dmr', 1.05]], [['shotgun', 0.95], ['lmg', 1.1]], [['smg', 0.7], ['burst', 0.9]]],
    // the guns stood on the west wall's rack, along it from the front
    stood: [['autoshotgun', 0.96], ['sniper', 1.1], ['rocket', 1.0], ['gl', 0.9]],
  };
  function buildRack(w, B, A, box) {
    const R = A.range, ra = R.rack, t0 = R.z1 + 0.6, zf = R.z1, cx = (ra.x0 + ra.x1) / 2;
    // the floor: beaten earth under planks running in from the range's deck (through the way in, then the whole room)
    box('earth', ra.x0, -0.5, zf, ra.x1, -0.06, ra.z1, { uv: 2.5, grad: false });
    for (let x = ra.x0, i = 0; x < ra.x1 - 0.01; i++) {
      const wd = Math.min(ra.x1 - x, 0.22 + hs(i, 61) * 0.05), k = 0.78 + hs(i, 62) * 0.2, a = x + 0.006, b = x + wd - 0.006;
      const z0 = b <= ra.ox0 || a >= ra.ox1 ? t0 : zf;
      box('woodDark', a, -0.06, z0, b, 0, ra.z1, { uv: 1.2, tint: [k * 0.84, k * 0.78, k * 0.7], grad: false });
      x += wd;
    }
    box('iron', ra.ox0, -0.06, zf - 0.02, ra.ox1, 0.012, zf + 0.1, { uv: 1, tint: [0.4, 0.38, 0.35], grad: false });
    // the way in: quoins of dressed stone each side through the wall, standing a little proud of the range's lining in turn
    for (const [xa, xb, sd] of [[ra.ox0 - 0.36, ra.ox0, 63], [ra.ox1, ra.ox1 + 0.36, 64]]) {
      let y = 0, i = 0;
      while (y < ra.oh - 0.01) { const hh = Math.min(ra.oh - y, 0.5 + hs(i, sd) * 0.2), pr = i % 2 ? 0.03 : 0.09, k = 0.88 + hs(i, sd, 2) * 0.12; box('block', xa, y, zf - 0.07 - pr, xb, y + hh, t0 + 0.02, { uv: 1.6, tint: [k, k * 0.97, k * 0.93] }); y += hh; i++; }
    }
    // the lintel: a baulk of oak across the top, iron straps round it
    box('woodDark', ra.ox0 - 0.46, ra.oh, zf - 0.16, ra.ox1 + 0.46, ra.h, t0 + 0.02, { uv: 1.3, tint: [0.7, 0.63, 0.56] });
    for (const x of [ra.ox0 - 0.24, ra.ox1 + 0.24, cx - 0.9, cx + 0.9]) box('iron', x - 0.045, ra.oh - 0.015, zf - 0.175, x + 0.045, ra.h, zf - 0.155, { uv: 1, tint: [0.4, 0.38, 0.35], grad: false });
    // the walls: courses of dressed stone (west, east, back), each course its own shade
    const courses = (f, sd) => { for (let y = 0, i = 0; y < ra.h - 0.01; i++) { const hh = Math.min(ra.h - y, 0.42 + hs(i, sd) * 0.16), k = 0.74 + hs(i, sd, 3) * 0.14; f(y + 0.004, y + hh - 0.004, [k, k * 0.96, k * 0.91]); y += hh; } };
    courses((y0, y1, tn) => box('block', ra.x0 - 0.3, y0, t0, ra.x0, y1, ra.z1 + 0.3, { uv: 1.7, tint: tn }), 65);
    courses((y0, y1, tn) => box('block', ra.x1, y0, t0, ra.x1 + 0.3, y1, ra.z1 + 0.3, { uv: 1.7, tint: tn }), 66);
    courses((y0, y1, tn) => box('block', ra.x0, y0, ra.z1, ra.x1, y1, ra.z1 + 0.3, { uv: 1.7, tint: tn }), 67);
    // (the inside of the front wall, either side of the way in and over it)
    box('block', ra.x0, 0, t0 - 0.02, ra.ox0 - 0.36, ra.h, t0, { uv: 1.7, tint: [0.8, 0.77, 0.72] });
    box('block', ra.ox1 + 0.36, 0, t0 - 0.02, ra.x1, ra.h, t0, { uv: 1.7, tint: [0.8, 0.77, 0.72] });
    // the ceiling: two beams of oak across, planks over them, the rock over all
    for (const z of [t0 + 0.75, t0 + 1.95]) box('woodDark', ra.x0, ra.h - 0.26, z - 0.13, ra.x1, ra.h, z + 0.13, { uv: 1.3, tint: [0.6, 0.54, 0.47] });
    for (let x = ra.x0, i = 0; x < ra.x1 - 0.01; i++) { const wd = Math.min(ra.x1 - x, 0.26 + hs(i, 68) * 0.06), k = 0.6 + hs(i, 69) * 0.16; box('woodDark', x + 0.006, ra.h, t0, x + wd - 0.006, ra.h + 0.05, ra.z1, { uv: 1.2, tint: [k * 0.84, k * 0.78, k * 0.7], grad: false }); x += wd; }
    box('rock', ra.x0 - 0.3, ra.h + 0.05, t0 - 0.4, ra.x1 + 0.3, ra.h + 0.7, ra.z1 + 0.3, { uv: 3, tint: [0.66, 0.63, 0.6] });
    // the back wall's rack: a board of oak (rails at its top and foot), iron pegs for each gun, a shelf under it on brackets, tins on it
    const bx0 = ra.x0 + 0.3, bx1 = ra.x1 - 0.3, bz = ra.z1, wd = [], ir = [], tin = [];
    for (let x = bx0, i = 0; x < bx1 - 0.01; i++) { const q = Math.min(bx1 - x, 0.24 + hs(i, 71) * 0.04); wd.push(cb(q - 0.01, 1.66, 0.04, 0.006, x + q / 2, 1.0 + 0.83, bz - 0.02)); x += q; }
    const rails = [cb(bx1 - bx0 + 0.12, 0.09, 0.07, 0.01, (bx0 + bx1) / 2, 2.7, bz - 0.04), cb(bx1 - bx0 + 0.12, 0.09, 0.07, 0.01, (bx0 + bx1) / 2, 1.0, bz - 0.04)];
    for (const x of [bx0 - 0.02, bx1 + 0.02]) rails.push(cb(0.09, 1.78, 0.07, 0.01, x, 1.84, bz - 0.04));
    const pegs = [];
    RACK.rows.forEach((row, r) => {
      const y = 2.34 - r * 0.56, sum = row.reduce((s, q) => s + q[1], 0), gap = (bx1 - bx0 - sum) / (row.length + 1);
      let x = bx0 + gap;
      for (const [arch, len] of row) {
        for (const f of [0.22, 0.74]) { const px = x + len * f; ir.push(rod([px, y - 0.07, bz - 0.03], [px, y - 0.07, bz - 0.17], 0.011, 6), rod([px, y - 0.07, bz - 0.17], [px, y - 0.01, bz - 0.19], 0.009, 5)); }
        pegs.push({ arch, len, x, y, z: bz - 0.105 });
        x += len + gap;
      }
    });
    wd.push(cb(bx1 - bx0, 0.05, 0.36, 0.008, (bx0 + bx1) / 2, 0.855, bz - 0.18));
    for (const x of [bx0 + 0.3, (bx0 + bx1) / 2, bx1 - 0.3]) ir.push(rod([x, 0.83, bz - 0.01], [x, 0.83, bz - 0.3], 0.012, 5), rod([x, 0.5, bz - 0.01], [x, 0.82, bz - 0.28], 0.012, 5));
    for (let i = 0; i < 6; i++) { const x = bx0 + 0.25 + i * 0.42 + hs(i, 72) * 0.1; if (hs(i, 73) < 0.2) continue; tin.push(cb(0.22, 0.14, 0.12, 0.012, x, 0.88 + 0.07, bz - 0.2 + (hs(i, 74) - 0.5) * 0.06, [0, (hs(i, 75) - 0.5) * 0.3, 0])); if (hs(i, 76) > 0.6) tin.push(cb(0.22, 0.14, 0.12, 0.012, x + 0.02, 0.88 + 0.21, bz - 0.2, [0, (hs(i, 77) - 0.5) * 0.4, 0])); }
    // the upright rack on the west wall: a trough of oak at the foot, a notched bar at shoulder height, posts at its ends
    const ux = ra.x0, uz0 = ra.z1 - 2.4, uz1 = ra.z1 - 0.7;
    wd.push(cb(0.44, 0.12, uz1 - uz0, 0.01, ux + 0.22, 0.06, (uz0 + uz1) / 2), cb(0.3, 0.07, uz1 - uz0, 0.01, ux + 0.15, 1.02, (uz0 + uz1) / 2));
    for (const z of [uz0 + 0.04, uz1 - 0.04]) wd.push(cb(0.08, 1.16, 0.08, 0.01, ux + 0.06, 0.58, z));
    for (let i = 0; i < RACK.stood.length; i++) { const z = uz0 + 0.3 + i * (uz1 - uz0 - 0.6) / (RACK.stood.length - 1); ir.push(cb(0.32, 0.02, 0.025, 0.004, ux + 0.16, 1.065, z - 0.06), cb(0.32, 0.02, 0.025, 0.004, ux + 0.16, 1.065, z + 0.06)); }
    // the bench on the east wall: a thick top, legs, a shelf under it; a vice at its front end; a shelf on the wall over it, tins on it
    const ex = ra.x1, ez0 = ra.z1 - 2.45, ez1 = ra.z1 - 0.95, em = (ez0 + ez1) / 2;
    wd.push(cb(0.7, 0.08, ez1 - ez0, 0.012, ex - 0.35, 0.87, em), cb(0.6, 0.04, ez1 - ez0 - 0.12, 0.008, ex - 0.33, 0.22, em));
    for (const x of [ex - 0.64, ex - 0.06]) for (const z of [ez0 + 0.06, ez1 - 0.06]) wd.push(cb(0.07, 0.83, 0.07, 0.01, x, 0.415, z));
    wd.push(cb(0.24, 0.04, ez1 - ez0, 0.006, ex - 0.12, 1.72, em));
    for (const z of [ez0 + 0.25, ez1 - 0.25]) ir.push(rod([ex - 0.01, 1.7, z], [ex - 0.2, 1.7, z], 0.011, 5), rod([ex - 0.01, 1.45, z], [ex - 0.2, 1.69, z], 0.011, 5));
    for (let i = 0; i < 4; i++) tin.push(cb(0.15, 0.12 + hs(i, 78) * 0.05, 0.22, 0.01, ex - 0.13, 1.74 + 0.07, ez0 + 0.3 + i * 0.3, [0, (hs(i, 79) - 0.5) * 0.3, 0]));
    // (the vice: its body bolted to the top, a jaw, the screw and its bar)
    ir.push(cb(0.2, 0.12, 0.14, 0.01, ex - 0.36, 0.97, ez0 + 0.12), cb(0.2, 0.1, 0.04, 0.006, ex - 0.36, 0.98, ez0 + 0.01), cy(0.016, 0.2, [ex - 0.36, 0.97, ez0 - 0.06], [HX, 0, 0], 8), cy(0.008, 0.22, [ex - 0.36, 0.97, ez0 - 0.16], [0, 0, HX], 6));
    // (an oil can, a box of rounds, a rag)
    ir.push(lathe([[0.0005, 0], [0.06, 0], [0.065, 0.01], [0.065, 0.09], [0.04, 0.12], [0.012, 0.13], [0.0005, 0.13]], 12).translate(ex - 0.2, 0.91, ez1 - 0.22), rod([ex - 0.2, 1.03, ez1 - 0.22], [ex - 0.33, 1.16, ez1 - 0.26], 0.006, 5));
    tin.push(cb(0.18, 0.09, 0.12, 0.008, ex - 0.48, 0.955, ez1 - 0.2, [0, 0.35, 0]));
    B.geo('cloth2', boxUV(cb(0.22, 0.02, 0.17, 0.008, ex - 0.42, 0.92, em + 0.28, [0, 0.5, 0]), 3), new THREE.Matrix4(), { tint: [0.42, 0.38, 0.33] });
    B.geo('woodDark', boxUV(merge(wd), 1.3), new THREE.Matrix4(), { tint: [0.74, 0.64, 0.52] });
    B.geo('woodDark', boxUV(merge(rails), 1.3), new THREE.Matrix4(), { tint: [0.52, 0.46, 0.4] });
    B.geo('iron', boxUV(merge(ir), 2.5), new THREE.Matrix4(), { tint: [0.46, 0.43, 0.4] });
    B.geo('iron', boxUV(merge(tin), 3), new THREE.Matrix4(), { tint: [0.56, 0.58, 0.44] });
    // crates under the shelf, a barrel in the east corner
    G.Props.put(w, 'crate', bx0 + 0.4, 0, bz - 0.3, 0.05, 0.52); G.Props.put(w, 'crate', bx0 + 1.15, 0, bz - 0.29, -0.1, 0.5);
    lay3(B, barrelParts(), M4(ra.x1 - 0.39, 0, ra.z1 - 0.4, 0.82, 0, 0.8));
    // the lamp: a lantern under its hood, hung on a chain from the beam over the middle
    { const y = 2.3, z = t0 + 1.35; lay3(B, hoodLampParts(), M4(cx, y, z)); chainDown(B, cx, ra.h - 0.26, z, ra.h - 0.26 - y - 0.52, 0.03);
      w.addLight(cx, y + 0.02, z, { flame: 0.22, intensity: 6.5, range: 7.5, prio: 0.6, color: '#ffc68e', fp: new THREE.Vector3(cx, y + 0.18, z), card: 1, halo: 0.6 });
      const s = w.lightSources[w.lightSources.length - 1]; if (s) { s._range = true; (LL._rangeLights || (LL._rangeLights = [])).push(s); } }
    // the name on an iron plate on the lintel
    const tex = canvasTex('lobby_rack_plate', 512, 128, (g, cw, ch) => { g.fillStyle = '#2a2420'; g.fillRect(0, 0, cw, ch); g.strokeStyle = '#8a7650'; g.lineWidth = 6; g.strokeRect(8, 8, cw - 16, ch - 16); g.fillStyle = '#d8c294'; g.font = FONT(78, 900); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('武 器 棚', cw / 2, ch / 2 + 4); weather(g, cw, ch, 0.6, 7); });
    // the guns: the game's own, kept oiled and dull (standGun), hung across the back wall and stood in the upright rack
    w.deferred.push((grp) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.23), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.6 }));
      m.position.set(cx, (ra.oh + ra.h) / 2, zf - 0.17); m.rotation.y = Math.PI; grp.add(m);
      const g = new THREE.Group(); g.name = 'lobby_rack_guns'; grp.add(g);
      for (const q of pegs) { const h = standGun(g, q.arch, q.x + q.len, q.y, q.z, q.len, 0); if (h) h.rotation.z = HX; }
      const gw = new THREE.Group(); gw.position.set(ux + 0.2, 0.1, uz0); gw.rotation.y = -HX; g.add(gw);
      RACK.stood.forEach(([arch, len], i) => standGun(gw, arch, 0.3 + i * (uz1 - uz0 - 0.6) / (RACK.stood.length - 1), 0, 0, len, 0.1));
      { const h = standGun(g, 'pistol', ex - 0.3, 0.91, em - 0.05, 0.24, 0, true); if (h) h.rotation.y = 0.5; }
      // (small, against a wall, under one lamp: they throw no shadow; drawn only when in view - a held gun's parts are drawn always)
      g.traverse((c) => { if (c.isMesh) { c.castShadow = false; c.frustumCulled = true; } });
    });
  }
  // the hall's pillars (G.Lobby's colliders stand there, pillarS square): a plinth, courses of dressed stone, a capital, a bolster of oak
  // under the rock, an iron band where the lamps' brackets would go
  function buildPillars(w, B, A, box) {
    const H = A.hall, s = A.pillarS / 2;
    A.pillars.forEach(([x, z], j) => {
      box('trim', x - s - 0.13, 0, z - s - 0.13, x + s + 0.13, 0.36, z + s + 0.13, { uv: 1.4 });
      box('trim', x - s - 0.06, 0.36, z - s - 0.06, x + s + 0.06, 0.48, z + s + 0.06, { uv: 1.4 });
      for (let y = 0.48, i = 0; y < PCAP; i++) {
        const hh = Math.min(PCAP - y, 0.62 + hs(i, j, 41) * 0.2), k = 0.88 + hs(i, j, 42) * 0.14, e = i % 2 ? 0 : 0.012;
        box('block', x - s - e, y + 0.006, z - s + e, x + s + e, y + hh - 0.006, z + s - e, { uv: 1.7, tint: [k, k * 0.97, k * 0.93] });
        y += hh;
      }
      box('trim', x - s - 0.1, PCAP, z - s - 0.1, x + s + 0.1, PCAP + 0.2, z + s + 0.1, { uv: 1.4 });
      box('trim', x - s - 0.18, PCAP + 0.2, z - s - 0.18, x + s + 0.18, PCAP + 0.34, z + s + 0.18, { uv: 1.4 });
      // (the oak bolster across the capital, under the beam along the hall)
      box('woodDark', x - 0.3, PCAP + 0.34, z - s - 0.5, x + 0.3, ROOF.y0, z + s + 0.5, { uv: 1.3, tint: [0.62, 0.56, 0.5] });
      for (const y of [3.1, 6.2]) box('iron', x - s - 0.012, y, z - s - 0.012, x + s + 0.012, y + 0.1, z + s + 0.012, { uv: 1, tint: [0.36, 0.34, 0.32], grad: false });
    });
  }
  // a lantern under a wide iron hood that throws its light down
  const hoodLampParts = () => once('hoodlamp', () => {
    const L = lanternParts(), ir = [lathe([[0.0005, 0.52], [0.06, 0.52], [0.09, 0.5], [0.3, 0.38], [0.33, 0.36], [0.325, 0.35], [0.29, 0.37], [0.085, 0.49], [0.0005, 0.5]], 18)];
    return [L[0], L[1], part('iron', ir, 2, [0.5, 0.46, 0.42])];
  });
  // a pick: an ash haft, an iron head drawn to a point one way and a chisel the other (lying along +y from its butt)
  const pickParts = () => once('pick', () => [
    part('woodDark', tube([[0, 0, 0], [0.006, 0.45, 0], [0, 0.88, 0]], (t) => 0.019 + t * 0.006, 7, 8), 3, [0.95, 0.82, 0.66]),
    part('iron', [tube([[-0.34, 0.8, 0], [-0.17, 0.87, 0], [0, 0.885, 0], [0.17, 0.87, 0], [0.33, 0.81, 0]], (t) => 0.012 + 0.02 * Math.sin(t * Math.PI), 6, 14), cy(0.032, 0.09, [0, 0.885, 0], null, 8)], 3, [0.55, 0.52, 0.5]),
  ]);
  // a shovel: a haft with a D grip, a blade of iron plate, dished
  const shovelParts = () => once('shovel', () => {
    const bl = new THREE.PlaneGeometry(0.25, 0.3, 4, 4), p = bl.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.04 * (x / 0.125) * (x / 0.125) - 0.01); p.setY(i, y - (y < -0.1 ? 0.05 * (1 - Math.abs(x) / 0.125) : 0)); }
    bl.computeVertexNormals(); bl.translate(0, -0.12, 0);
    const back = bl.clone(); back.scale(-1, 1, 1); back.translate(0, 0, -0.004);
    return [part('woodDark', [tube([[0, 0.05, 0], [0, 0.6, 0.01], [0, 1.0, 0]], 0.018, 7, 6), tor(0.06, 0.012, [0, 1.07, 0], null, 5, 12)], 3, [0.95, 0.82, 0.66]), part('iron', [bl, back, cy(0.024, 0.12, [0, 0.03, 0], null, 8)], 3, [0.5, 0.47, 0.44])];
  });

  // the cross beams' places along the hall (one over each row of pillars), and how far the south-west corner's stores are moved from where
  // they were laid out (the hall's corner at -15, 12)
  const CROSS = (A) => [...new Set(A.pillars.map((q) => q[1]))].sort((a, b) => a - b);
  const SW = (A) => [A.hall.x0 + 15, A.hall.z1 - 12 + 0.4];
  // the roof of oak: a beam along the hall over each row of pillars (on the pillars' bolsters), a cross beam over them at each row, their
  // ends on stone corbels let into the walls; a post from each crossing up into the rock, braced; iron rods holding the cross beams up
  // over the middle (the wheels hang from them)
  function buildRoof(w, B, A, box) {
    const H = A.hall, R = ROOF, xs = [...new Set(A.pillars.map((q) => q[0]))], zs = CROSS(A), wd = [], ir = [];
    for (const x of xs) {
      box('woodDark', x - R.w / 2, R.y0, H.z0 - 0.3, x + R.w / 2, R.y1, H.z1 + 0.3, { uv: 1.6, tint: [0.6, 0.54, 0.48] });
      for (const zw of [H.z0, H.z1]) { const s2 = zw < 0 ? 1 : -1; box('trim', x - 0.42, R.y0 - 0.32, zw, x + 0.42, R.y0, zw + s2 * 0.62, { uv: 1.4 }); box('block', x - 0.36, R.y0 - 0.95, zw, x + 0.36, R.y0 - 0.32, zw + s2 * 0.46, { uv: 1.4 }); }
    }
    for (const z of zs) {
      box('woodDark', H.x0 - 0.3, R.y1, z - R.w2 / 2, H.x1 + 0.3, R.y2, z + R.w2 / 2, { uv: 1.6, tint: [0.56, 0.5, 0.44] });
      for (const xw of [H.x0, H.x1]) { const s2 = xw < 0 ? 1 : -1; box('trim', xw, R.y1 - 0.32, z - 0.4, xw + s2 * 0.62, R.y1, z + 0.4, { uv: 1.4 }); box('block', xw, R.y1 - 0.95, z - 0.34, xw + s2 * 0.46, R.y1 - 0.32, z + 0.34, { uv: 1.4 }); }
      // (iron straps round the beam where it lies over the other, and the rods up to the rock over the middle)
      for (const x of xs) ir.push(bx(0.08, R.y2 - R.y1 + 0.03, R.w2 + 0.03, x - R.w / 2 - 0.1, (R.y1 + R.y2) / 2, z), bx(0.08, R.y2 - R.y1 + 0.03, R.w2 + 0.03, x + R.w / 2 + 0.1, (R.y1 + R.y2) / 2, z));
      for (const x of [-xs[xs.length - 1] / 2, 0, xs[xs.length - 1] / 2]) ir.push(cy(0.03, H.h + 0.2 - R.y1, [x, (H.h + 0.2 + R.y1) / 2, z], null, 6), bx(0.18, 0.05, R.w2 + 0.06, x, R.y1 - 0.02, z));
      for (const x of xs) {
        // (the post from the crossing into the rock, two braces from it out along the cross beam)
        wd.push(bx(0.34, H.h + 0.25 - R.y2, 0.34, x, (H.h + 0.25 + R.y2) / 2, z));
        for (const sx of [-1, 1]) wd.push(rod([x + sx * 0.12, R.y2 + 1.2, z], [x + sx * 1.5, R.y2 + 0.02, z], 0.09, 6));
      }
    }
    B.geo('woodDark', boxUV(merge(wd), 1.4), new THREE.Matrix4(), { tint: [0.56, 0.5, 0.44] });
    B.geo('iron', boxUV(merge(ir), 2), new THREE.Matrix4(), { tint: [0.38, 0.36, 0.33] });
  }

  // the things of the hall that are not stations: the wheel of lanterns, hanging lanterns, stores in the corners, benches, tools
  function buildHallThings(w, B, A, box, plate) {
    const H = A.hall, L = lanternParts();
    // the wheel: an old cartwheel of iron hung by three chains from a ring, four lanterns on its rim
    // the wheels: old cartwheels of iron hung by three chains from a ring, four lanterns on each rim, one under each cross beam over the
    // middle of the hall
    for (const wz of CROSS(A)) {
      const wx = 0, wy = 5.6, r = 1.15, ir = [];
      ir.push(tor(r, 0.036, [0, 0, 0], [HX, 0, 0], 6, 44), tor(r - 0.06, 0.017, [0, 0.02, 0], [HX, 0, 0], 5, 44), cy(0.1, 0.22, [0, 0, 0], null, 12));
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; ir.push(rod([Math.cos(a) * 0.09, 0, Math.sin(a) * 0.09], [Math.cos(a) * (r - 0.03), 0, Math.sin(a) * (r - 0.03)], 0.019, 6)); }
      lay3(B, [part('iron', ir, 2, [0.5, 0.47, 0.44])], M4(wx, wy, wz));
      for (let i = 0; i < 4; i++) { const a = i * HX + 0.4; lay3(B, L, M4(wx + Math.cos(a) * r, wy + 0.03, wz + Math.sin(a) * r, 0.95)); }
      for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 1.2; chainLine(B, [wx + Math.cos(a) * (r - 0.02), wy, wz + Math.sin(a) * (r - 0.02)], [wx, wy + 1.35, wz], 0.03); }
      lay3(B, [part('iron', tor(0.07, 0.014, [0, 0, 0], null, 5, 12), 3)], M4(wx, wy + 1.4, wz));
      chainDown(B, wx, ROOF.y1, wz, ROOF.y1 - (wy + 1.46), 0.04);
      w.addLight(wx, wy + 0.25, wz, { flame: 0, emit: false, intensity: 16, range: 23, prio: 1.5, color: '#ffa858', card: 1 });
    }
    // two lanterns hung on chains from the cross beams, each over a side of the hall: the west one between the class stands and the
    // merit table, the east one between the codex and the range's mouth (the few lights lit at once light the stations by these from afar)
    for (const [x, z, y] of [[-14.2, CROSS(A)[1], 4.2], [14.2, CROSS(A)[1], 4.3]]) {
      lay3(B, L, M4(x, y, z, 1.2)); chainDown(B, x, ROOF.y1, z, ROOF.y1 - (y + 0.5), 0.035);
      w.addLight(x, y + 0.22, z, { flame: 0, emit: false, intensity: 11, range: 15, prio: 2.2, color: '#ffa452', card: 1, halo: 0.8 });
    }
    // stores in the north-east corner: crates, barrels, a coil of rope, spare chain in a heap
    { const cx = H.x1 - 1.05, cz = H.z0 + 0.85, X = (x) => cx + x - 13.95, Z = (z) => cz + z + 11.15;
      G.Props.put(w, 'crate', X(13.95), 0, Z(-11.15), 0.08, 0.95); G.Props.put(w, 'crate', X(13.9), 0.95 * 0.985, Z(-11.1), -0.14, 0.8); G.Props.put(w, 'crate', X(12.85), 0, Z(-11.35), -0.05, 0.78);
      lay3(B, barrelParts(), M4(X(14.25), 0, Z(-9.85), 0.95, 0, 0.6)); lay3(B, barrelParts(), M4(X(13.55), 0, Z(-9.45), 0.92, 0, 2.1));
      lay3(B, coilParts(), M4(X(12.85), 0.78 * 0.985, Z(-11.35), 0.85, 0, 0.9));
      for (let i = 0; i < 26; i++) { const a = i * 0.9, rr = 0.05 + (i % 7) * 0.035; B.geo('iron', chainGeo(), M4(X(12.1) + Math.cos(a) * rr, 0.035 + (i > 13 ? 0.06 : 0), Z(-11.55) + Math.sin(a) * rr * 0.8, [0.04, 0.04, 0.04], HX + (hs(i, 1) - 0.5) * 0.6, a, (hs(i, 2) - 0.5) * 0.5), { tint: [0.55, 0.5, 0.46] }); } }
    // the south-west corner: sandbags in a stack, a crate, picks and a shovel against the wall
    { const sg = sandbagGeo(), X = (x) => x + SW(A)[0], Z = (z) => z + SW(A)[1];
      for (let c = 0; c < 4; c++) for (let i = 0; i < 4 - c; i++) for (let d = 0; d < 2; d++) { const j = hs(i, c, d); B.geo('sack', sg, M4(X(-14.55) + d * 0.38 + c * 0.04, c * 0.19, Z(10.0) + (i - (3 - c) / 2) * 0.62 + (c % 2) * 0.1, [1, 0.95 + j * 0.1, 1], (j - 0.5) * 0.05, HX + (j - 0.5) * 0.18, 0), { tint: [0.86 + j * 0.15, 0.8 + j * 0.13, 0.7 + j * 0.1] }); }
      G.Props.put(w, 'crate', X(-13.2), 0, Z(11.35), 0.3, 0.75);
      lay3(B, pickParts(), M4(X(-14.82), 0, Z(8.55), 1, 0.0, 0, 0.3)); lay3(B, pickParts(), M4(X(-14.8), 0, Z(8.95), 1, 0.05, 0.4, 0.27)); lay3(B, shovelParts(), M4(X(-14.85), 0, Z(9.3), 1, -0.02, HX, -0.28)); }
    // the north wall east of the winch: tools on pegs, a coil of rope on a hook
    for (let i = 0; i < 4; i++) B.geo('woodDark', G.Props.PG.cyl8, M4(10.7 + i * 0.42, 1.78, H.z0 + 0.09, [0.022, 0.18, 0.022], HX), { tint: [0.7, 0.62, 0.52] });
    box('woodDark', 10.4, 1.68, H.z0, 12.2, 1.86, H.z0 + 0.05, { uv: 1, tint: [0.6, 0.54, 0.48] });
    lay3(B, pickParts(), M4(10.75, 0.02, H.z0 + 0.16, 1, 0.12, HX * 0.0, 0.02)); lay3(B, shovelParts(), M4(11.2, 0.02, H.z0 + 0.14, 1, 0.12, 0, 0.0)); lay3(B, pickParts(), M4(11.62, 0.02, H.z0 + 0.17, 1, 0.12, 0.3, -0.03));
    lay3(B, coilParts(), M4(11.95, 2.05, H.z0 + 0.26, 0.8, HX * 0.92, 0, 0));
    // a bench by the gate, a barrel the other side of it
    G.Props.put(w, 'bench', -4.2, 0, H.z1 - 0.45, 0, 1, { sx: 0.7, sy: 1, sz: 1 });
    lay3(B, barrelParts(), M4(4.05, 0, H.z1 - 0.48, 0.85, 0, 1.3));
    // iron rings let into the walls, a chain in a loop from two of them
    for (const [x, z, ry] of [[H.x0, -8.5, HX], [H.x0, 5.2, HX], [H.x1, 4.6, -HX], [-12.6, H.z1, Math.PI]]) lay3(B, [part('iron', [tor(0.07, 0.013, [0, -0.07, 0.03], null, 5, 12), cy(0.032, 0.05, [0, 0, 0.02], [HX, 0, 0], 8)], 3, [0.5, 0.46, 0.42])], M4(x, 1.9, z, 1, 0, ry, 0));
  }

  // the rods the banners of the cleared difficulties hang from (banners(): the cloths), north wall, west of the stele
  const BAN = { xs: [-17.15, -15.7, -14.25, -12.8, -11.35, -9.9], y: 4.6, len: 2.2 };
  function banners0(w, B, A, box) {
    const z = A.hall.z0;
    for (let i = 0; i < BAN.xs.length; i++) {
      const x = BAN.xs[i];
      B.geo('iron', G.Props.PG.cyl8, M4(x, BAN.y, z + 0.16, [0.02, 1.3, 0.02], 0, 0, HX), { tint: [0.45, 0.42, 0.38] });
      for (const e of [-1, 1]) { B.geo('iron', G.Props.PG.sph, M4(x + e * 0.67, BAN.y, z + 0.16, [0.035, 0.035, 0.035]), { tint: [0.55, 0.48, 0.38] }); lay3(B, [part('iron', [rod([0, 0, 0], [0, 0, 0.17], 0.012, 5), cb(0.05, 0.1, 0.012, 0.003, 0, 0, 0.006)], 3, [0.45, 0.42, 0.38])], M4(x + e * 0.52, BAN.y, z)); }
      // the plate under each: blank iron until the banner over it is earned (banners() writes on it)
      box('iron', x - 0.36, 1.86, z, x + 0.36, 2.1, z + 0.025, { uv: 1, tint: [0.3, 0.28, 0.26], grad: false });
    }
  }

  // ---------------- the stations: station(id) -> an Object3D about its foot, its front to -z ----------------
  // Each is drawn from its own batch: what moves is in its own group, its meshes marked (userData.ll) so that a world's merge
  // (world.js mergeStatic) never takes them into its own mesh. userData.lights: the lights it wants (place: about its root; o: the
  // world's addLight options; move: carried by something that moves) - LL.attach(w, obj) adds them once the object stands in place.
  const bake = (B, parent, move) => { const out = B.build(LL.mats(), parent, true, null); if (move) for (const m of out) m.userData.ll = 1; return out; };
  const markMove = (o) => { o.traverse((c) => { if (c.isMesh) c.userData.ll = 1; }); return o; };
  const ST = {};
  LL.station = function (id) {
    const f = ST[id]; if (!f) { console.warn('lobby_look: no station', id); return null; }
    LL.mats();
    // (drawn with its front to -z: held in a root turned half round, so that the root's front is +z; its lights turned with it)
    const o = f(), ud = o.userData, root = new THREE.Group();
    ud.lights = ud.lights || []; ud.id = id;
    for (const l of ud.lights) l.p = [-l.p[0], l.p[1], -l.p[2]];
    o.rotation.y += Math.PI; root.add(o); root.userData = ud; root.name = 'lobby_' + id;
    if (ud._step) ticking(root);
    return root;
  };

  // -- the lift: the cage (it rides the shaft; userData.cage), its floor ring (userData.ring: set(0..1)), the winch in the hall, the
  // head sheave and the ropes. Built in the hall's own frame about the cage's middle (inner group turned half round: the station's
  // front is to -z like every other, and set with LL.RY.lift = PI it is the hall's frame again). userData.setDepth(d): the cage d
  // metres down, the drum, gear, sheave and dial turned to match, the rope paid out
  ST.lift = function () {
    const A = lay(), W = winchGeom(A), root = new THREE.Group(), inner = new THREE.Group(); inner.rotation.y = Math.PI; root.add(inner);
    const lights = [];
    // the cage
    const cage = new THREE.Group(); inner.add(cage);
    { const B = new G.Batch(), hw = 3.0, top = 3.5, bars = [], ir = [], wd = [];
      for (let i = 0; i < 25; i++) { const x0 = -hw + 0.04 + i * 0.237, k = 0.78 + hs(i, 31) * 0.2; B.box('wood', x0, -0.085, -hw + 0.1, x0 + 0.23, 0, hw - 0.1, { uv: 1.2, tint: [k, k * 0.92, k * 0.82], grad: false }); }
      // (the frame round the deck, the girders and cross-members under it, the tie rods)
      for (const s of [-1, 1]) { ir.push(bx(2 * hw, 0.3, 0.1, 0, -0.15, s * (hw - 0.05)), bx(0.1, 0.3, 2 * hw - 0.2, s * (hw - 0.05), -0.15, 0)); }
      for (const x of [-1.6, 1.6]) ir.push(bx(0.06, 0.5, 2 * hw - 0.2, x, -0.34, 0), bx(0.2, 0.04, 2 * hw - 0.2, x, -0.6, 0), bx(0.2, 0.04, 2 * hw - 0.2, x, -0.1, 0));
      for (const z of [-2.2, 0, 2.2]) ir.push(bx(2 * hw - 0.2, 0.36, 0.05, 0, -0.27, z));
      for (const s of [-1, 1]) ir.push(rod([-2.8, -0.55, s * 2.6], [2.8, -0.55, -s * 2.6], 0.016, 5));
      // (the posts at the corners, angle iron; the ones between on the barred sides)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (hw - 0.08), z = sz * (hw - 0.08); ir.push(bx(0.16, top, 0.03, x, top / 2, z + sz * 0.065), bx(0.03, top, 0.16, x + sx * 0.065, top / 2, z)); }
      for (const t of [-1, 1]) { ir.push(bx(0.06, top, 0.1, t, top / 2, -(hw - 0.05))); for (const sx of [-1, 1]) ir.push(bx(0.1, top, 0.06, sx * (hw - 0.05), top / 2, t)); }
      // (the top frame, the crosshead over it)
      for (const s of [-1, 1]) { ir.push(bx(2 * hw, 0.18, 0.14, 0, top - 0.09, s * (hw - 0.07)), bx(0.14, 0.18, 2 * hw, s * (hw - 0.07), top - 0.09, 0)); }
      ir.push(bx(2 * hw - 0.2, 0.3, 0.2, 0, top + 0.12, 0), bx(0.2, 0.3, 2 * hw - 0.2, 0, top + 0.12, 0), cy(0.14, 0.12, [0, top + 0.33, 0], null, 12));
      for (const s of [-1, 1]) ir.push(rod([s * 2.2, top + 0.1, -2.2], [-s * 0.3, top + 0.12, 0.3], 0.025, 6));
      // (the barred sides: east, west and north; a plate at the foot, two flat rails across, a handrail of oak inside east and west)
      for (let i = 1; i < 26; i++) { const t = -hw + i * (2 * hw / 26); bars.push(cy(0.015, top - 0.5, [t, 0.33 + (top - 0.5) / 2, -(hw - 0.05)], null, 6, undefined, true)); for (const sx of [-1, 1]) bars.push(cy(0.015, top - 0.5, [sx * (hw - 0.05), 0.33 + (top - 0.5) / 2, t], null, 6, undefined, true)); }
      ir.push(bx(2 * hw - 0.1, 0.32, 0.012, 0, 0.16, -(hw - 0.05)));
      for (const sx of [-1, 1]) ir.push(bx(0.012, 0.32, 2 * hw - 0.1, sx * (hw - 0.05), 0.16, 0));
      for (const y of [1.15, 2.3]) { ir.push(bx(2 * hw - 0.1, 0.06, 0.014, 0, y, -(hw - 0.05))); for (const sx of [-1, 1]) ir.push(bx(0.014, 0.06, 2 * hw - 0.1, sx * (hw - 0.05), y, 0)); }
      for (const sx of [-1, 1]) { wd.push(cy(0.04, 2 * hw - 0.5, [sx * (hw - 0.2), 1.02, 0], [HX, 0, 0], 8)); for (const z of [-2.2, -0.4, 1.4]) ir.push(rod([sx * (hw - 0.05), 0.96, z], [sx * (hw - 0.2), 0.98, z], 0.012, 5)); }
      // (the guide shoes riding the timbers either side, top and bottom)
      for (const sx of [-1, 1]) for (const y of [0.25, top - 0.25]) { const x = sx * hw; ir.push(bx(0.08, 0.36, 0.42, x + sx * 0.04, y, 0)); for (const sz of [-1, 1]) ir.push(bx(0.42, 0.36, 0.03, x + sx * 0.25, y, sz * 0.145)); }
      // (the folding gate drawn back against the west post, the track it runs in across the front)
      ir.push(bx(2 * hw - 0.1, 0.06, 0.08, 0, 3.0, hw - 0.04));
      for (let i = 0; i < 9; i++) { const x = -hw + 0.12 + i * 0.034; ir.push(bx(0.012, 2.85, 0.03, x, 1.5, hw - 0.04)); }
      for (let j = 0; j < 7; j++) for (const s of [-1, 1]) ir.push(bx(0.3, 0.025, 0.01, -hw + 0.26, 0.35 + j * 0.4, hw - 0.01 + s * 0.0, [0, 0, s * 0.9]));
      // (the bridle chains from the corners to the ring the rope is made off to)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) chainLine(B, [sx * (hw - 0.12), top + 0.02, sz * (hw - 0.12)], [W.hook.x + sx * 0.05, W.hook.y - 0.12, W.hook.z + sz * 0.05], 0.045, [0.62, 0.58, 0.54]);
      ir.push(tor(0.13, 0.03, [W.hook.x, W.hook.y, W.hook.z], null, 6, 16), cy(0.05, 0.3, [W.hook.x, W.hook.y + 0.2, W.hook.z], null, 8));
      B.geo('iron', boxUV(merge(ir), 1.4), new THREE.Matrix4(), { tint: [0.44, 0.41, 0.38] });
      B.geo('iron', boxUV(merge(bars), 2), new THREE.Matrix4(), { tint: [0.4, 0.38, 0.36] });
      B.geo('wood', boxUV(merge(wd), 2), new THREE.Matrix4(), { tint: [0.8, 0.66, 0.5] });
      // (two lanterns on brackets at the front posts, facing in: one light between them stands for both)
      const L = lanternParts(), br = bracketParts();
      for (const sx of [-1, 1]) {
        const x = sx * (hw - 0.12), z = hw - 0.16;
        lay3(B, br, M4(x, 2.62, z, 1, 0, sx < 0 ? -HX : HX, 0));
        lay3(B, L, M4(x - sx * 0.47, 2.06, z, 1.05));
      }
      lights.push({ p: [0, 2.26, hw - 0.3], o: { flame: 0, emit: false, intensity: 9, range: 11, prio: 3, color: '#ffae5a', far: 14 }, move: true });
      bake(B, cage, true);
    }
    // the ring let into the cage's floor: glowing grooves that fill as the cage is made ready (userData.set(0..1))
    const RR = A.lift.ring, ring = ringMesh(RR); ring.position.set(0, 0.006, 0); cage.add(ring);
    { const B = new G.Batch(), ir = [];
      ir.push(xf(new THREE.RingGeometry(RR - 0.24, RR + 0.07, 72, 1), [0, 0.003, 0], [-HX, 0, 0]));
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; ir.push(bx(0.025, 0.006, 0.14, Math.cos(a) * (RR + 0.0), 0.004, Math.sin(a) * (RR + 0.0), [0, -a, 0])); }
      B.geo('iron', boxUV(merge(ir), 1.5), new THREE.Matrix4(), { tint: [0.36, 0.33, 0.3] });
      bake(B, cage, true); }
    // the rope down from the sheave to the cage's ring (its length set by setDepth)
    const rope = new THREE.Mesh(ropeGeo([0, 0, 0], [0, -1, 0], 0.024), LL.mats().vc.iron); rope.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(rope.geometry.attributes.position.count * 3).fill(0.42), 3));
    rope.position.set(0, W.C.y, 0); rope.scale.y = W.C.y - W.hook.y - 0.32; rope.userData.ll = 1; rope.castShadow = true; inner.add(rope);
    // the head sheave in its block, hung on a swivel from the beams (it turns with the rope)
    const sheave = new THREE.Group(); sheave.position.copy(W.C); sheave.rotation.y = Math.atan2(-W.dh.z, W.dh.x); inner.add(sheave);
    const wheel = new THREE.Group(); sheave.add(wheel);
    { const B = new G.Batch(), B2 = new G.Batch(), R = W.RS, ir = [], wh = [];
      wh.push(lathe([[R - 0.1, -0.07], [R + 0.05, -0.07], [R + 0.06, -0.05], [R - 0.0, -0.02], [R - 0.03, 0], [R - 0.0, 0.02], [R + 0.06, 0.05], [R + 0.05, 0.07], [R - 0.1, 0.07]].map((q) => [q[0], q[1]]), 48));
      wh[0].rotateX(HX);
      wh.push(cy(0.14, 0.2, [0, 0, 0], [HX, 0, 0], 14));
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; wh.push(rod([Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0], [Math.cos(a) * (R - 0.08), Math.sin(a) * (R - 0.08), 0], 0.026, 6, 0.02)); }
      B2.geo('iron', boxUV(merge(wh), 2), new THREE.Matrix4(), { tint: [0.5, 0.46, 0.42] });
      // (the cheeks: a strap down each side from the swivel to the axle's ends, the axle, the swivel and its shackle)
      for (const s of [-1, 1]) { ir.push(tube([[0, R + 0.32, s * 0.03], [0.45, R + 0.1, s * 0.16], [0.62, 0.3, s * 0.17], [0.15, 0.0, s * 0.17], [0, 0, s * 0.17]], 0.028, 6, 18), tube([[0, R + 0.32, s * 0.03], [-0.45, R + 0.1, s * 0.16], [-0.62, 0.3, s * 0.17], [-0.15, 0.0, s * 0.17], [0, 0, s * 0.17]], 0.028, 6, 18)); ir.push(cy(0.07, 0.04, [0, 0, s * 0.17], [HX, 0, 0], 10)); }
      ir.push(cy(0.04, 0.4, [0, 0, 0], [HX, 0, 0], 10), cy(0.07, 0.12, [0, R + 0.36, 0], null, 10), tor(0.07, 0.022, [0, R + 0.52, 0], null, 6, 14));
      ir.push(tor(0.09, 0.024, [0, RS_TOP - 0.15, 0], [0, HX, 0], 6, 14), cy(0.06, 0.08, [0, RS_TOP - 0.04, 0], null, 8));
      B.geo('iron', boxUV(merge(ir), 2), new THREE.Matrix4(), { tint: [0.42, 0.39, 0.36] });
      bake(B, sheave, true); bake(B2, wheel, true); }
    // the rope from the sheave over to the drum (it does not change: the drum takes up and pays out where it is wound)
    { const g = ropeGeo([W.T1.x, W.T1.y, W.T1.z], [W.T2.x, W.T2.y, W.T2.z], 0.024), m = new THREE.Mesh(g, LL.mats().vc.iron);
      g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.42), 3)); m.castShadow = true; inner.add(m); }
    // the winch
    const wn = winchParts(W); wn.group.position.set(W.D.x, 0, W.D.z); wn.group.rotation.y = W.ang; inner.add(wn.group);
    lights.push({ p: [W.D.x + wn.lamp[0] * Math.cos(W.ang) + wn.lamp[2] * Math.sin(W.ang), wn.lamp[1], W.D.z - wn.lamp[0] * Math.sin(W.ang) + wn.lamp[2] * Math.cos(W.ang)], o: { flame: 0, emit: false, intensity: 6, range: 9, prio: 1.6, color: '#ffa850', card: 1, halo: 0.6 } });
    // (the lights were reckoned in the hall's frame: about the root they are turned half round)
    for (const l of lights) l.p = [-l.p[0], l.p[1], -l.p[2]];
    let depth = 0;
    root.userData = {
      lights, cage, ring, rope, sheave: wheel, drum: wn.drum, inner, winch: W,
      setDepth(d) {
        depth = Math.max(0, d || 0);
        cage.position.y = -depth; rope.scale.y = W.C.y - (W.hook.y + 0.32 - depth);
        wheel.rotation.z = depth / W.RS; wn.drum.rotation.x = -depth / W.RD; wn.pinion.rotation.x = depth / W.RD * (44 / 12); wn.ratchet.rotation.x = -depth / W.RD;
        wn.pointer.rotation.z = -Math.min(depth, 300) / 300 * TAU * 0.9;
        for (const s of root.userData.srcs || []) if (s.move) s.src.pos.y = s.y0 - depth;
        return depth;
      },
      depth: () => depth,
    };
    // (meshes that turn or ride: never merged into the world's mesh)
    markMove(cage); markMove(sheave); markMove(wn.drum); markMove(wn.pinion); markMove(wn.ratchet); markMove(wn.pointer);
    return root;
  };
  // the glowing ring in the cage's floor: 40 segments of a groove, lit one after another (drawRange) as it fills
  function ringMesh(R) {
    const N = 40, r1 = R || 2.35, r0 = r1 - 0.16, pos = [], idx = [];
    for (let i = 0; i < N; i++) {
      const a0 = (i + 0.08) / N * TAU - HX, a1 = (i + 0.92) / N * TAU - HX, b = pos.length / 3;
      pos.push(Math.cos(a0) * r0, 0, Math.sin(a0) * r0, Math.cos(a0) * r1, 0, Math.sin(a0) * r1, Math.cos(a1) * r1, 0, Math.sin(a1) * r1, Math.cos(a1) * r0, 0, Math.sin(a1) * r0);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((v, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xd8863a, toneMapped: true }));
    m.userData.ll = 1; m.userData.p = 0;
    m.userData.set = (p) => { p = clamp(p || 0, 0, 1); m.userData.p = p; g.setDrawRange(0, Math.round(p * N) * 6); m.visible = p > 0; return p; };
    m.userData.set(0);
    return m;
  }
  // the winch: stone piers, cast side frames, the drum with its turns of rope, the great gear and the pinion, the cranks, a ratchet
  // and its pawl, a band brake with its lever and weight, the depth dial on its post, a lamp. About the drum's foot; the rope leaves
  // it to -z (toward the sheave)
  function winchParts(W) {
    const g = new THREE.Group(), B = new G.Batch(), ay = W.D.y, RD = W.RD;
    const drum = new THREE.Group(); drum.position.set(0, ay, 0); g.add(drum);
    const pinion = new THREE.Group(), pz = 0.62, py = ay - 0.5; pinion.position.set(0, py, pz); g.add(pinion);
    const ratchet = new THREE.Group(); ratchet.position.set(-1.13, ay, 0); g.add(ratchet);
    // piers
    for (const sx of [-1, 1]) { B.box('block', sx * 1.05 - 0.28, 0, -0.75, sx * 1.05 + 0.28, 0.42, 0.95, { uv: 1.4, tint: [0.88, 0.85, 0.8] }); }
    B.box('block', -0.9, 0, 0.55, 0.9, 0.2, 0.95, { uv: 1.4, tint: [0.82, 0.79, 0.75] });
    // side frames: a cast A with a hole, a boss at the bearing, bolts to the pier
    const fr = [];
    for (const sx of [-1, 1]) {
      const pts = [[-0.62, 0], [0.92, 0], [0.92, 0.08], [0.2, ay - 0.42 + 0.14], [0.14, ay - 0.42 + 0.24], [-0.14, ay - 0.42 + 0.24], [-0.5, 0.08], [-0.62, 0.08]], hole = [[-0.28, 0.14], [0.5, 0.14], [0.1, ay - 0.42 - 0.12], [-0.08, ay - 0.42 - 0.12]];
      const f = ext(pts.map((p) => [-p[0], p[1]]), 0.05, 0.008, [hole.map((p) => [-p[0], p[1]])]); f.rotateY(HX); f.translate(sx * 0.93, 0.42, 0); fr.push(f);
      fr.push(cy(0.13, 0.1, [sx * 0.93, ay, 0], [0, 0, HX], 14), cy(0.08, 0.12, [sx * 0.93, py, pz], [0, 0, HX], 12));
      for (const z of [-0.5, 0.75]) fr.push(cy(0.03, 0.06, [sx * 0.93, 0.47, z], null, 6));
    }
    fr.push(cy(0.05, 2.5, [0, ay, 0], [0, 0, HX], 10), cy(0.045, 2.6, [0, py, pz], [0, 0, HX], 10));
    // the band brake on the west flange, its lever up and back, a weight on its end
    fr.push(tor(RD + 0.17, 0.02, [-0.78, ay, 0], [0, HX, 0], 5, 36, Math.PI * 1.5));
    fr.push(rod([-0.86, 0.5, 0.75], [-0.86, ay + 0.95, -0.55], 0.03, 6), cb(0.14, 0.2, 0.22, 0.02, -0.86, ay + 0.95, -0.55));
    // the pawl on the west frame
    fr.push(rod([-1.0, ay + 0.45, 0.1], [-1.13, ay + 0.33, -0.05], 0.022, 6), cy(0.035, 0.08, [-1.02, ay + 0.46, 0.11], [0, 0, HX], 8));
    B.geo('iron', boxUV(merge(fr), 1.6), new THREE.Matrix4(), { tint: [0.38, 0.36, 0.34] });
    // the cranks at both ends of the pinion's shaft
    const ck = [];
    for (const sx of [-1, 1]) ck.push(bx(0.04, 0.42, 0.07, sx * 1.33, py - 0.17, pz), cy(0.03, 0.12, [sx * 1.33, py, pz], [0, 0, HX], 8));
    B.geo('iron', boxUV(merge(ck), 2), new THREE.Matrix4(), { tint: [0.42, 0.39, 0.36] });
    B.geo('woodDark', boxUV(merge([cy(0.026, 0.3, [-1.5, py - 0.36, pz], [0, 0, HX], 8), cy(0.026, 0.3, [1.5, py - 0.36, pz], [0, 0, HX], 8)]), 3), new THREE.Matrix4(), { tint: [0.9, 0.75, 0.58] });
    // the depth dial on an oak post beside the drum (its face to -z), a lamp on an arm over the gear
    const dx = -1.5, dz = -0.25;
    B.geo('woodDark', boxUV(cy(0.07, 1.9, [dx, 0.95, dz], null, 8), 2), new THREE.Matrix4(), { tint: [0.75, 0.66, 0.56] });
    B.geo('iron', boxUV(merge([cy(0.24, 0.05, [dx - 0.09, 1.75, dz], [0, 0, HX], 24), tor(0.235, 0.018, [dx - 0.115, 1.75, dz], [0, HX, 0], 5, 28)]), 2), new THREE.Matrix4(), { tint: [0.5, 0.45, 0.38] });
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.215, 32), new THREE.MeshStandardMaterial({ map: dialTex(), roughness: 0.75, metalness: 0.2 }));
    dial.position.set(dx - 0.117, 1.75, dz); dial.rotation.y = -HX; dial.userData.ll = 1; g.add(dial);
    const pointer = new THREE.Group(); pointer.position.set(dx - 0.125, 1.75, dz); pointer.rotation.y = -HX; g.add(pointer);
    { const pm = new THREE.Mesh(boxUV(merge([bx(0.014, 0.17, 0.006, 0, 0.07, 0), cy(0.02, 0.012, [0, 0, 0], [HX, 0, 0], 10)]), 2), LL.mats().brass); pointer.add(pm); }
    // (on the hall's side of it and out past the west flange, so the gear, the flange's face and the dial are seen by its light and
    // not against it)
    const lamp = [-1.18, 2.35, 0.8];
    B.geo('iron', boxUV(merge([cy(0.035, 2.2, [-1.0, 1.1, 1.15], null, 8), tube([[-1.0, 2.15, 1.15], [-1.06, 2.3, 1.04], [lamp[0], lamp[1] + 0.48, lamp[2]]], 0.018, 6, 10), cb(0.3, 0.06, 0.3, 0.01, -1.0, 0.03, 1.15)]), 2), new THREE.Matrix4(), { tint: [0.42, 0.39, 0.36] });
    lay3(B, lanternParts(), M4(lamp[0], lamp[1] - 0.04, lamp[2]));
    // a grease pot and an oil can by the east pier
    B.geo('iron', boxUV(merge([cy(0.11, 0.2, [1.42, 0.1, -0.5], null, 12, 0.12), cy(0.115, 0.012, [1.42, 0.2, -0.5], null, 12)]), 2), new THREE.Matrix4(), { tint: [0.35, 0.33, 0.3] });
    B.geo('dark', boxUV(cy(0.1, 0.01, [1.42, 0.2, -0.5], null, 12), 2), new THREE.Matrix4(), { tint: [0.2, 0.17, 0.1] });
    bake(B, g, false);
    // the drum: a barrel of iron between two flanges, the turns of rope wound on half its width; bolts round the flanges
    { const D = new G.Batch(), pr = [[0.06, -0.86], [RD + 0.2, -0.86], [RD + 0.22, -0.82], [RD + 0.2, -0.78], [RD - 0.03, -0.76], [RD - 0.03, 0.76], [RD + 0.2, 0.78], [RD + 0.22, 0.82], [RD + 0.2, 0.86], [0.06, 0.86]];
      const bar = lathe(pr, 40); bar.rotateZ(-HX);
      const rp = [[RD - 0.03, -0.75]], bo = [];
      for (let x = -0.74; x < 0.3; x += 0.046) rp.push([RD + 0.004, x], [RD + 0.03, x + 0.023]);
      rp.push([RD + 0.004, 0.31], [RD - 0.03, 0.33]);
      for (const sx of [-1, 1]) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; bo.push(cy(0.022, 0.03, [sx * 0.88, Math.cos(a) * (RD + 0.1), Math.sin(a) * (RD + 0.1)], [0, 0, HX], 6)); }
      D.geo('iron', boxUV(merge([bar].concat(bo)), 1.5), new THREE.Matrix4(), { tint: [0.42, 0.4, 0.38] });
      D.geo('iron', boxUV(lathe(rp, 40).rotateZ(-HX), 4), new THREE.Matrix4(), { tint: [0.56, 0.53, 0.48] });
      // the great gear on the east end of the drum's shaft
      D.geo('iron', boxUV(gearGeo(0.74, 0.62, 44, 0.07, 6), 1.5), M4(1.08, 0, 0, 1, 0, HX, 0), { tint: [0.4, 0.38, 0.36] });
      bake(D, drum, true); }
    { const P2 = new G.Batch(); P2.geo('iron', boxUV(gearGeo(0.165, 0.0, 12, 0.09, 0), 2), M4(1.08, 0, 0, 1, 0, HX, 0), { tint: [0.46, 0.43, 0.4] }); bake(P2, pinion, true); }
    { const R2 = new G.Batch(); R2.geo('iron', boxUV(ratchetGeo(0.3, 16, 0.05), 2), M4(0, 0, 0, 1, 0, HX, 0), { tint: [0.42, 0.4, 0.37] }); bake(R2, ratchet, true); }
    return { group: g, drum, pinion, ratchet, pointer, lamp };
  }
  // a spur gear in the xy plane about the origin: tip radius R, rim inner radius ri (0: solid), n teeth, thickness t, spokes
  function gearGeo(R, ri, n, t, spokes) {
    const pts = [], rr = R - 0.045 * Math.max(0.5, R);
    for (let i = 0; i < n; i++) { const a = i / n * TAU, da = TAU / n; pts.push([Math.cos(a) * rr, Math.sin(a) * rr], [Math.cos(a + da * 0.18) * R, Math.sin(a + da * 0.18) * R], [Math.cos(a + da * 0.45) * R, Math.sin(a + da * 0.45) * R], [Math.cos(a + da * 0.62) * rr, Math.sin(a + da * 0.62) * rr]); }
    const holes = ri > 0 ? [Array.from({ length: 48 }, (_, i) => [Math.cos(-i / 48 * TAU) * ri, Math.sin(-i / 48 * TAU) * ri])] : null;
    const l = [ext(pts, t, 0.006, holes)];
    if (ri > 0) { l.push(cy(0.12, t * 1.6, [0, 0, 0], [HX, 0, 0], 14)); for (let i = 0; i < spokes; i++) { const a = i / spokes * TAU; l.push(rod([Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0], [Math.cos(a) * (ri + 0.02), Math.sin(a) * (ri + 0.02), 0], 0.032, 6, 0.024)); } }
    return merge(l);
  }
  // a ratchet wheel: teeth like a saw's, a boss
  function ratchetGeo(R, n, t) {
    const pts = [];
    for (let i = 0; i < n; i++) { const a = -i / n * TAU, da = -TAU / n; pts.push([Math.cos(a) * R, Math.sin(a) * R], [Math.cos(a + da * 0.85) * (R - 0.05), Math.sin(a + da * 0.85) * (R - 0.05)]); }
    return merge([ext(pts, t, 0.004), cy(0.08, t * 1.8, [0, 0, 0], [HX, 0, 0], 12)]);
  }
  // a smooth noise from sines (for carving: the same at every boot)
  const sn = (x, y, z) => Math.sin(x * 23.1 + y * 7.3 + 1.7) * Math.sin(z * 19.7 - y * 11.3 + 0.4) * Math.sin(x * 5.1 + z * 6.7 + y * 3.1);
  const seg2 = (px, py, ax, ay, bx2, by) => { const dx = bx2 - ax, dy = by - ay, h = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(px - ax - dx * h, py - ay - dy * h); };
  // -- the stele of the depths: a standing stone in layers (the four difficulties, the deepest darkest at its foot), each carved with
  // chevrons pointing down (one to three), the deepest with eleven notches (the levels of the extra: five, five and a tall one - the
  // extra's, the nightmare's, the abyss's), on a plinth of two steps, a brazier
  const STELE = { y0: 0.38, H: 2.62, bands: [0.12, 0.74, 1.24, 1.74, 2.24] };
  // where notch lv (1 .. 11) is cut: [x as you face it, half its height, half its width] in m (lobby_stele.js lights them there).
  // The stone is meshed in steps of STELE.cell and drawn turned half round: each notch is centred on a column of those steps (its x
  // mirrored), three steps apart, so that its sides come out straight and whole. The extra's five, a gap, the nightmare's five, a gap,
  // the abyss's one: twice as wide and taller (the top of the ladder)
  const STELE_SNAP = (v) => -(-0.68 + Math.round((-v + 0.68) / 0.024) * 0.024);
  const STELE_NOTCH = (lv) => (lv <= 5 ? [STELE_SNAP(-0.5 + (lv - 1) * 0.072), 0.12, 0.012] : lv <= 10 ? [STELE_SNAP(-0.07 + (lv - 6) * 0.072), 0.12, 0.012] : [STELE_SNAP(0.37), 0.2, 0.03]);
  LL.STELE_NOTCH = STELE_NOTCH;
  const steleGeo = () => once('stele', () => {
    const S = GX().S, Hh = STELE.H, hw0 = 0.58, hd0 = 0.25, bands = STELE.bands;
    const body0 = (x, y, z) => { const t = y / Hh, sx = 1 - 0.07 * t, sz = 1 - 0.12 * t; return S.box(x / sx, y, z / sz, 0, Hh / 2, 0, hw0, Hh / 2, hd0, 0.04) * Math.min(sx, sz); };
    const fn = (x, y, z) => {
      const d0 = body0(x, y, z);
      let d = S.smax(d0, y - (2.5 + 0.1 * Math.sin(x * 6.1 + 0.5) + 0.06 * Math.sin(x * 13.7 + z * 9) + 0.05 * Math.sin(z * 17 - x * 4)), 0.03);
      const bi = y < bands[0] ? 0 : y < bands[1] ? 1 : y < bands[2] ? 2 : y < bands[3] ? 3 : y < bands[4] ? 4 : 5;
      d += [0.0, 0.004, -0.002, 0.003, -0.003, 0.0][bi] + [0.004, 0.0045, 0.003, 0.0022, 0.0016, 0.005][bi] * sn(x * (1 + bi * 0.2), y, z);
      for (const yb of bands) { const gR = Math.max(Math.abs(y - yb) - 0.013, -d0 - 0.014); d = S.smax(d, -gR, 0.006); }
      if (z < -0.08) {
        // the chevrons, the notches: cut into the front four centimetres (deeper than a step of the mesh, or the cut breaks up)
        let c = 1e9;
        // (the chevrons cut as a V: sloping sides come out smooth along a slant, where square ones step with the mesh)
        let v = 1e9;
        const chev = (cx, cy2) => { v = Math.min(v, seg2(x, y, cx - 0.13, cy2 + 0.07, cx, cy2 - 0.05), seg2(x, y, cx, cy2 - 0.05, cx + 0.13, cy2 + 0.07)); };
        const mid = (i) => (bands[i] + bands[i + 1]) / 2;
        chev(-0.3, mid(1)); chev(0, mid(1)); chev(0.3, mid(1));
        chev(-0.16, mid(2)); chev(0.16, mid(2));
        chev(0, mid(3));
        for (let lv = 1; lv <= 11; lv++) { const [nx, hh, hw] = STELE_NOTCH(lv); c = Math.min(c, Math.max(Math.abs(x + nx) - hw, Math.abs(y - 0.43) - hh)); }
        d = S.smax(d, -Math.max(c, -d0 - 0.04), 0.005);
        d = S.smax(d, -(v - 0.03 - 0.75 * d0), 0.004);
      }
      return d;
    };
    const g = S.mesh(fn, [-0.68, -0.03, -0.34], [0.68, 2.72, 0.34], 0.024);
    // (the colour of each layer, darker in the cuts, mottled)
    const p = g.attributes.position, col = new Float32Array(p.count * 3), TN = [[0.62, 0.6, 0.58], [0.5, 0.48, 0.48], [0.74, 0.7, 0.66], [0.88, 0.85, 0.8], [1.0, 0.97, 0.92], [0.92, 0.9, 0.86]];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), bi = y < bands[0] ? 0 : y < bands[1] ? 1 : y < bands[2] ? 2 : y < bands[3] ? 3 : y < bands[4] ? 4 : 5;
      let k = 0.9 + 0.12 * Math.sin(x * 3.1 + y * 2.3) * Math.sin(z * 4.7 + y * 1.3) + 0.05 * sn(x * 2, y * 2, z * 2);
      for (const yb of bands) if (Math.abs(y - yb) < 0.022) k *= 0.6;
      if (z < -0.08 && body0(x, y, z) < -0.02) k *= 0.5; // (the floor and sides of a cut: in shadow)
      if (z < -0.22 && bi > 0 && bi < 5) k *= 0.94;
      col[i * 3] = TN[bi][0] * k; col[i * 3 + 1] = TN[bi][1] * k; col[i * 3 + 2] = TN[bi][2] * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); boxUV(g, 0.9); g.userData.shared = true;
    return g;
  });
  ST.stele = function () {
    const root = new THREE.Group(), B = new G.Batch(), lights = [];
    B.box('block', -1.0, 0, -0.72, 1.0, 0.18, 0.72, { uv: 1.6, tint: [0.84, 0.81, 0.77] });
    B.box('block', -0.8, 0.18, -0.52, 0.8, 0.38, 0.52, { uv: 1.6, tint: [0.9, 0.87, 0.82] });
    // iron cramps across a crack on its east side
    const ir = [];
    for (const y of [0.92, 1.08]) ir.push(bx(0.02, 0.05, 0.26, 0.56, STELE.y0 + y, 0.0), bx(0.03, 0.05, 0.02, 0.555, STELE.y0 + y, -0.13), bx(0.03, 0.05, 0.02, 0.555, STELE.y0 + y, 0.13));
    B.geo('iron', boxUV(merge(ir), 2), new THREE.Matrix4(), { tint: [0.4, 0.33, 0.27] });
    // the brazier at its front corner, its coals alight
    G.Props.put({ batch: B }, 'brazier', 1.18, 0, -1.05, 0.4, 0.92);
    lights.push({ p: [1.18, 0.98, -1.05], o: { flame: 0.85, intensity: 4.5, range: 8.5, prio: 2.0, card: 1 } });
    bake(B, root, false);
    const m = new THREE.Mesh(steleGeo(), LL.mats().vc.trim); m.position.y = STELE.y0; m.castShadow = m.receiveShadow = true; root.add(m);
    root.userData.lights = lights;
    return root;
  };

  // -- the armory: a rack of oak against the wall (long guns stood in it, a pistol and a revolver on its shelf, boxes of rounds at its
  // foot) and a stand with a cuirass, a helm and a shield. Its back to the wall at z = +1.5
  const cuirassGeo = () => once('cuirass', () => {
    const S = GX().S, sm = S.smin;
    const fn = (x, y, z) => {
      const ax = Math.abs(x);
      let d = S.ell(x, y, z, 0, 1.2, 0.0, 0.205, 0.27, 0.14);
      d = sm(d, S.ell(x, y, z, 0, 1.39, 0.0, 0.23, 0.11, 0.13), 0.06);
      d = sm(d, S.ell(x, y, z, 0, 0.98, 0.0, 0.2, 0.07, 0.135), 0.05);   // the flare at the waist
      d = sm(d, S.cap(x, y, z, 0, 1.0, -0.13, 0, 1.38, -0.15, 0.012), 0.03);   // the ridge down the breast
      d = S.cut(d, S.sph(ax, y, z, 0.265, 1.38, 0, 0.085), 0.02);   // arm holes
      d = S.cut(d, S.ell(x, y, z, 0, 1.53, 0.01, 0.1, 0.06, 0.09), 0.02);   // the neck
      d = S.smax(d, 0.93 - y, 0.02);
      d = sm(d, S.tor(x, y, z, 0, 1.475, 0.01, 0, 1, 0, 0.1, 0.012), 0.01);   // the rolled rim at the neck
      return d - 0.002 * Math.sin(y * 60 + ax * 8);
    };
    const g = S.mesh(fn, [-0.3, 0.88, -0.2], [0.3, 1.56, 0.2], 0.011); boxUV(g, 3); g.userData.shared = true; return g;
  });
  // a gun of the game stood on its butt (barrel up, its side to -z), sized to len; out: where its meshes go
  const DULL = new WeakMap(); // (every gun built has materials of its own: held by them, not by this - a hall's went on in memory after it, some two dozen more a visit)
  const standGun =(out, arch, x, y, z, len, lean, flat) => {
    const all = G.WEAPONS || Object.values(G.WEAPON_BY_ID || {}), def = typeof arch === 'object' ? arch : all.find((d) => d.arch === arch && d.rarity === 'common') || all.find((d) => d.arch === arch);
    if (!def || !G.weapons || !G.weapons.displayModel) return null;
    let m; try { m = G.weapons.displayModel(def, {}); } catch (e) { return null; }
    // (its muzzle is to -z: turned up on its butt, or laid on its side with the muzzle to -x; then sized, its foot put at the pivot,
    // and the pivot leant back so the top rests toward the wall)
    const h = new THREE.Group(); h.add(m);
    m.rotation.order = flat ? 'YZX' : 'YXZ';
    if (flat) m.rotation.set(0, HX, HX); else m.rotation.set(HX, HX, 0);
    // (its size by what of it is seen: a gun carries hidden parts - its flash, its sights' marks - that would make it seem bigger)
    const bb = new THREE.Box3(), tb = new THREE.Box3(), seen = (c) => { for (let o = c; o && o !== h; o = o.parent) if (!o.visible) return false; return true; };
    const fit = () => { h.updateMatrixWorld(true); bb.makeEmpty(); m.traverse((c) => { if (c.isMesh && c.geometry && seen(c) && !(c.material && (c.material.transparent || c.material.blending === THREE.AdditiveBlending))) { if (!c.geometry.boundingBox) c.geometry.computeBoundingBox(); tb.copy(c.geometry.boundingBox).applyMatrix4(c.matrixWorld); bb.union(tb); } }); if (bb.isEmpty()) bb.setFromObject(m); };
    fit(); const sz = bb.getSize(new THREE.Vector3()), k = len / Math.max(flat ? sz.x : sz.y, 1e-3);
    m.scale.multiplyScalar(k); fit();
    m.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
    h.position.set(x, y, z); h.rotation.x = lean || 0;
    m.traverse((c) => { if (c.geometry) c.geometry.userData.shared = true; if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    // (the gun's materials are made for the view of the held gun, with a strong reflection of the surroundings that in the hall's lamp
    // light washes them pale, like a toy's: the rack's guns are kept oiled and dull - the reflection as the hall's own, their light parts
    // darkened (the colour is linear: 0.07 is about a quarter grey on the screen); one copy of each material for all of them)
    const dull = (mt) => {
      if (!mt || !mt.color || mt.transparent || mt.blending === THREE.AdditiveBlending || !mt.isMeshStandardMaterial) return mt;
      const got = DULL.get(mt); if (got) return got;
      const k = mt.clone(); k.onBeforeCompile = mt.onBeforeCompile; k.customProgramCacheKey = mt.customProgramCacheKey;
      const c = k.color, l = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b; if (l > 0.07) c.multiplyScalar(0.07 / l);
      k.envMapIntensity = Math.min(k.envMapIntensity, 0.6); k.roughness = Math.max(k.roughness, 0.5);
      DULL.set(mt, k); return k;
    };
    m.traverse((c) => { if (c.isMesh && c.material) c.material = Array.isArray(c.material) ? c.material.map(dull) : dull(c.material); });
    out.add(h);
    return h;
  };
  LL.standGun = standGun; // (the rack's guns use it too: buildRack)
  // -- the class stands (クラス選びの台): an alcove of dressed stone in the wall - two piers, a lintel with the place's name cut into an
  // iron plate on it - and in it a stand of oak for each class on a low dais, each dressed in the class's gear (a cuirass, a cloak, a
  // helm, a shield, a blade or a staff), the class's own gun stood beside it, the class's banner over it on the wall, its name painted
  // on the cloth. The class worn is marked: its banner lit and a glow on the dais at its foot (userData.setCur(id)). Its back to the wall
  // at z = +1.5
  const ARM = { zb: 1.5, z: 0.78, yk: 1.4, pier: 4.62, lint: 4.3, dais: 0.16 };
  // (as many stands as there are classes, closer together the more there are. Under ARM_MIN apart they stand in one another: the alcove has to grow)
  const ARM_MIN = 0.78, armStep = (n) => Math.min(0.87, (2 * ARM.pier - 1.36) / Math.max(1, n - 1));
  const CLASS_GEAR = {
    soldier: { cuirass: [0.74, 0.72, 0.7], helm: 1 },
    assault: { cuirass: [0.6, 0.52, 0.46] },
    sniper: { cape: [0.34, 0.38, 0.3] },
    blade: { cuirass: [0.82, 0.8, 0.78], sword: 1 },
    heavy: { cuirass: [0.56, 0.55, 0.54], helm: 1, shield: 1 },
    mage: { cape: [0.3, 0.22, 0.4], staff: 1 },
    grenadier: { cuirass: [0.62, 0.6, 0.5], pouch: 1 },
    priest: { cape: [2.5, 2.2, 1.65], shield: 1, stole: 1 },
    engineer: { apron: [0.95, 0.62, 0.4], wrench: 1 },
    para: { jet: [2.3, 2.1, 1.7] },
    rider: { jacket: [0.3, 0.27, 0.26], wheel: 1 },
  };
  // a class's banner: the cloth in the class's colour, darkened and worn, its name across it, a band of old gold at the head and the hem
  const classBannerTex = (c) => canvasTex('lobby_clsban_' + c.id, 192, 384, (g, w, h) => {
    const col = new THREE.Color(c.col || '#887766'), dk = col.clone().lerp(new THREE.Color('#5a4838'), 0.4).multiplyScalar(0.46), hex = '#' + dk.getHexString();
    g.fillStyle = hex; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) { g.fillStyle = 'rgba(0,0,0,' + (0.04 + hs(y, c.id.length) * 0.05) + ')'; g.fillRect(0, y, w, 1); }
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0.3)'); gr.addColorStop(0.2, 'rgba(0,0,0,0)'); gr.addColorStop(0.85, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.5)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const gold = '#b8975a'; g.strokeStyle = gold; g.lineWidth = 5; g.strokeRect(10, 8, w - 20, h - 46); g.lineWidth = 1.5; g.strokeRect(18, 16, w - 36, h - 62);
    // (the name down the cloth, a letter under another)
    const nm = [...c.name], fs = Math.min(64, Math.floor((h - 120) / Math.max(2, nm.length)));
    g.fillStyle = '#e8d6a8'; g.font = FONT(fs, 800); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 6;
    const y0 = (h - 38) / 2 - (nm.length - 1) * fs * 0.55;
    nm.forEach((ch, i) => g.fillText(ch, w / 2, y0 + i * fs * 1.1));
    g.shadowBlur = 0;
    // (a swallowtail cut out of the hem)
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(w * 0.28, h); g.lineTo(w / 2, h - 30); g.lineTo(w * 0.72, h); g.fill(); g.globalCompositeOperation = 'source-over';
    weather(g, w, h, 0.22, c.id.length * 7 + 3);
  });
  // the plate on the lintel: the place's name cut in, gilded, on dark iron
  const armPlateTex = (name) => canvasTex('lobby_armplate_' + name, 1024, 160, (g, w, h) => {
    g.fillStyle = '#26221e'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,240,210,0.08)'); gr.addColorStop(1, 'rgba(0,0,0,0.35)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8a7446'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
    g.font = FONT(92, 800); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillText(name, w / 2 + 3, h / 2 + 5);
    g.fillStyle = '#d2b06a'; g.fillText(name, w / 2, h / 2 + 2);
    for (const x of [34, w - 34]) { g.fillStyle = '#6a5a3a'; g.beginPath(); g.arc(x, h / 2, 9, 0, TAU); g.fill(); }
    weather(g, w, h, 0.35, 11);
  });
  ST.armory = function () {
    const root = new THREE.Group(), B = new G.Batch(), lights = [], A = ARM, zb = A.zb;
    const LIST = (G.Classes && G.Classes.LIST) || [];
    const name = (G.Lobby && G.Lobby.LAYOUT && G.Lobby.LAYOUT.stations.armory && G.Lobby.LAYOUT.stations.armory.name) || '';
    const step = armStep(LIST.length), xOf = (i) => (LIST.length - 1) / 2 * step - i * step;
    // the alcove: the piers (a plinth, courses of dressed stone, a cap), the lintel, the dais of flags with a kerb
    for (const sx of [-1, 1]) {
      const x0 = sx * A.pier - 0.25, x1 = sx * A.pier + 0.25;
      B.box('trim', x0 - 0.06, 0, 0.84, x1 + 0.06, 0.42, zb, { uv: 1.4 });
      for (let y = 0.42, i = 0; y < A.lint - 0.01; i++) { const hh = Math.min(A.lint - y, 0.62 + hs(i, sx, 51) * 0.18), k = 0.88 + hs(i, sx, 52) * 0.12, e = i % 2 ? 0.03 : 0; B.box('block', x0 - e, y, 0.9 - e, x1 + e, y + hh, zb, { uv: 1.6, tint: [k, k * 0.97, k * 0.93] }); y += hh; }
    }
    B.box('block', -A.pier - 0.3, A.lint, 0.92, A.pier + 0.3, A.lint + 0.46, zb, { uv: 1.8, tint: [0.92, 0.89, 0.85] });
    B.box('trim', -A.pier - 0.38, A.lint + 0.46, 0.86, A.pier + 0.38, A.lint + 0.6, zb, { uv: 1.4 });
    B.box('trim', -A.pier + 0.25, A.lint - 0.08, 0.98, A.pier - 0.25, A.lint, zb, { uv: 1.4 });
    B.box('block', -A.pier + 0.25, 0, 0.1, A.pier - 0.25, A.dais, zb, { uv: 1.6, tint: [0.82, 0.8, 0.76] });
    B.box('trim', -A.pier + 0.25, 0, 0.04, A.pier - 0.25, A.dais + 0.01, 0.16, { uv: 1.4 });
    // (the back wall of the alcove a darker stone, the banners' rail across it)
    B.box('block', -A.pier + 0.25, A.dais, zb - 0.04, A.pier - 0.25, A.lint - 0.08, zb, { uv: 2, tint: [0.6, 0.58, 0.55] });
    B.geo('iron', boxUV(merge([cy(0.022, 2 * A.pier - 0.5, [0, 3.98, zb - 0.16], [0, 0, HX], 8)].concat([-1, 0, 1].map((t) => cb(0.04, 0.12, 0.16, 0.006, t * (A.pier - 0.6), 3.98, zb - 0.08)))), 2), new THREE.Matrix4(), { tint: [0.42, 0.39, 0.36] });
    // the stands, the gear on them, the guns beside them, the banners over them
    const wd = [], gear = {}, foe = GX().foeGear ? (n) => GX().foeGear(n) : () => null, yk = A.yk, banners = {};
    LIST.forEach((c, i) => {
      const ax = xOf(i), az = A.z, y0 = A.dais, G0 = CLASS_GEAR[c.id] || { cuirass: [0.7, 0.68, 0.66] };
      // (the stand: a square platform on four feet, a post, a shoulder yoke with turned knobs at its ends, a waist bar)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) wd.push(cb(0.08, 0.05, 0.08, 0.01, ax + sx * 0.21, y0 + 0.025, az + sz * 0.21));
      wd.push(cb(0.52, 0.05, 0.52, 0.012, ax, y0 + 0.075, az));
      wd.push(cb(0.07, 1.5 - 0.1, 0.07, 0.012, ax, y0 + 0.1 + (1.4) / 2, az));
      wd.push(cb(0.74, 0.065, 0.06, 0.012, ax, y0 + yk, az), cb(0.4, 0.05, 0.05, 0.01, ax, y0 + 0.74, az));
      for (const sx of [-1, 1]) wd.push(ball(0.036, [ax + sx * 0.385, y0 + yk, az], [1, 1, 1], 10, 7));
      if (G0.cuirass) B.geo('iron', cuirassGeo(), M4(ax, y0 + yk - 1.48, az, 0.94, 0, 0, 0), { tint: G0.cuirass });
      if (G0.cape) {
        // (a cloak hung from the yoke: a hood thrown back, its folds falling to the shins)
        const cl = [], N = 9;
        for (let k = 0; k < N; k++) { const a = -1.15 + k / (N - 1) * 2.3, r0 = 0.2 + 0.03 * Math.cos(k * 1.7); cl.push(tube([[ax + Math.sin(a) * 0.17, y0 + yk + 0.02, az - Math.cos(a) * 0.06], [ax + Math.sin(a) * r0, y0 + yk - 0.5, az + Math.cos(a) * 0.14], [ax + Math.sin(a) * (r0 + 0.06), y0 + 0.36, az + Math.cos(a) * 0.18]], 0.05 - Math.abs(a) * 0.008, 6, 8)); }
        cl.push(ball(0.15, [ax, y0 + yk + 0.06, az + 0.1], [1.1, 0.8, 0.9], 10, 7));
        B.geo('cloth2', boxUV(merge(cl), 3), new THREE.Matrix4(), { tint: G0.cape });
      }
      // (a stole laid over the yoke: two falls of wine-red cloth, a band of old gold at each end)
      if (G0.stole) {
        const st = [], ends = [];
        for (const sx of [-1, 1]) { const x = ax + sx * 0.115; st.push(cb(0.09, 0.8, 0.012, 0.004, x, y0 + yk - 0.36, az - 0.058), cb(0.09, 0.012, 0.13, 0.004, x, y0 + yk + 0.04, az)); ends.push(cb(0.094, 0.018, 0.016, 0.004, x, y0 + yk - 0.66, az - 0.059), cb(0.094, 0.045, 0.016, 0.004, x, y0 + yk - 0.735, az - 0.059), cb(0.02, 0.1, 0.016, 0.003, x, y0 + yk - 0.55, az - 0.06), cb(0.06, 0.02, 0.016, 0.003, x, y0 + yk - 0.535, az - 0.06)); }
        B.geo('cloth2', boxUV(merge(st), 3), new THREE.Matrix4(), { tint: [2.2, 0.42, 0.4] }); B.geo('cloth2', boxUV(merge(ends), 3), new THREE.Matrix4(), { tint: [3, 2, 0.7] });
      }
      // (a leather apron hung from the yoke by its two straps, a pocket on it, a belt with two pouches; a big pipe wrench leant by it)
      if (G0.apron) {
        const z = az - 0.07, y = y0 + yk;
        B.geo('leather', boxUV(merge([cb(0.32, 0.4, 0.014, 0.005, ax, y - 0.32, z), cb(0.5, 0.5, 0.014, 0.005, ax, y - 0.74, z - 0.004), cb(0.18, 0.13, 0.02, 0.006, ax, y - 0.34, z - 0.012)]), 3), new THREE.Matrix4(), { tint: G0.apron });
        B.geo('leather', boxUV(merge([-1, 1].flatMap((sx) => [cb(0.045, 0.2, 0.012, 0.004, ax + sx * 0.13, y - 0.07, z - 0.006), cb(0.045, 0.012, 0.14, 0.004, ax + sx * 0.13, y + 0.036, az), cb(0.12, 0.13, 0.07, 0.015, ax + sx * 0.21, y - 0.62, z - 0.04)]).concat([cb(0.54, 0.055, 0.03, 0.006, ax, y - 0.55, z - 0.008)])), 3), new THREE.Matrix4(), { tint: [0.55, 0.4, 0.28] });
      }
      if (G0.wrench) B.geo('iron', boxUV(merge([cb(0.045, 0.72, 0.026, 0.008, 0, 0.36, 0), cb(0.07, 0.16, 0.04, 0.008, 0, 0.76, 0), cb(0.13, 0.05, 0.036, 0.008, 0.045, 0.86, 0), cb(0.1, 0.05, 0.036, 0.008, 0.06, 0.755, 0)]), 3), M4(ax - 0.3, y0 + 0.02, az - 0.12, 1, 0.12, 0, 0.06), { tint: [0.8, 0.42, 0.3] });
      // (two tanks on a frame of iron hung on the yoke, a nozzle under each, the harness's two straps over it)
      if (G0.jet) {
        const y = y0 + yk, z = az - 0.16;
        B.geo('iron', boxUV(merge([-1, 1].map((sx) => lathe([[0.0005, -0.72], [0.06, -0.71], [0.088, -0.66], [0.092, -0.6], [0.092, -0.2], [0.085, -0.13], [0.05, -0.08], [0.02, -0.07], [0.02, -0.03], [0.0005, -0.03]], 14).translate(ax + sx * 0.1, y, z))), 2), new THREE.Matrix4(), { tint: G0.jet });
        B.geo('iron', boxUV(merge([-1, 1].flatMap((sx) => [cy(0.095, 0.03, [ax + sx * 0.1, y - 0.24, z], [0, 0, 0], 14), cy(0.095, 0.03, [ax + sx * 0.1, y - 0.6, z], [0, 0, 0], 14), lathe([[0.03, -0.71], [0.035, -0.77], [0.026, -0.8], [0.058, -0.93], [0.05, -0.93], [0.0005, -0.82]], 12).translate(ax + sx * 0.1, y, z)]).concat([cb(0.3, 0.05, 0.05, 0.01, ax, y - 0.4, az - 0.05)])), 2), new THREE.Matrix4(), { tint: [0.4, 0.38, 0.36] });
        B.geo('leather', boxUV(merge([-1, 1].flatMap((sx) => [cb(0.05, 0.8, 0.012, 0.004, ax + sx * 0.24, y - 0.36, az - 0.05), cb(0.05, 0.012, 0.12, 0.004, ax + sx * 0.24, y + 0.036, az)]).concat([cb(0.54, 0.05, 0.014, 0.004, ax, y - 0.75, az - 0.05)])), 3), new THREE.Matrix4(), { tint: [0.6, 0.42, 0.3] });
      }
      // (a jacket of black leather, a long red scarf wound over the yoke, and a wheel off the machine stood against the post)
      if (G0.jacket) {
        const y = y0 + yk, z = az - 0.2, sc = [];
        B.geo('leather', cuirassGeo(), M4(ax, y - 1.48, az, 0.96, 0, 0, 0), { tint: G0.jacket });
        sc.push(cb(0.44, 0.075, 0.2, 0.03, ax, y + 0.05, az), cb(0.1, 0.62, 0.016, 0.006, ax - 0.1, y - 0.28, z + 0.01), cb(0.09, 0.42, 0.016, 0.006, ax + 0.015, y - 0.18, z + 0.002));
        B.geo('cloth2', boxUV(merge(sc), 3), new THREE.Matrix4(), { tint: [2.4, 0.3, 0.22] });
      }
      if (G0.wheel) {
        const at = M4(ax - 0.02, y0 + 0.4, az - 0.34, 1, 0.14, 0, 0), sp = [];
        B.geo('leather', boxUV(tor(0.235, 0.055, [0, 0, 0], [0, 0, 0], 10, 32), 4), at, { tint: [0.16, 0.15, 0.15] });
        for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI; sp.push(cy(0.007, 0.37, [0, 0, k % 2 ? 0.012 : -0.012], [0, 0, a], 6)); }
        B.geo('iron', boxUV(merge(sp.concat([tor(0.186, 0.014, [0, 0, 0], [0, 0, 0], 8, 32), cy(0.045, 0.1, [0, 0, 0], [HX, 0, 0], 14), tor(0.1, 0.008, [0, 0, -0.03], [0, 0, 0], 6, 24)])), 3), at, { tint: [1.5, 1.15, 0.62] });
      }
      // (what is set on its post's top and leant against it)
      if (G0.helm) { const hl = foe('helm'); if (hl) borrow(gear, hl, [ax, y0 + yk + 0.12, az + 0.02], [0, Math.PI, 0], 0.9); }
      else wd.push(lathe([[0.0005, y0 + 1.5], [0.04, y0 + 1.5], [0.045, y0 + 1.53], [0.03, y0 + 1.57], [0.038, y0 + 1.6], [0.0005, y0 + 1.62]], 10).translate(ax, 0, az));
      if (G0.shield) { const kt = foe('kite'); if (kt) borrow(gear, kt, [ax - 0.28, y0 + 0.06, az - 0.32], [-0.16, Math.PI + 0.25, 0.04], 0.78); }
      if (G0.sword) { const sw = foe('greatsword'); if (sw) borrow(gear, sw, [ax - 0.3, y0 + 0.05, az + 0.28], [0.18, 0.4, 0.1], 0.82); }
      if (G0.staff) { const st = foe('staff'); if (st) borrow(gear, st, [ax - 0.3, y0 + 0.05, az + 0.3], [0.16, 0.3, 0.06], 0.95); }
      if (G0.pouch) { B.geo('leather', boxUV(merge([cb(0.2, 0.16, 0.08, 0.02, ax + 0.2, y0 + yk - 0.62, az - 0.16), cb(0.2, 0.16, 0.08, 0.02, ax - 0.2, y0 + yk - 0.62, az - 0.16)]), 3), new THREE.Matrix4(), { tint: [0.55, 0.4, 0.28] }); B.geo('leather', boxUV(tube([[ax - 0.22, y0 + yk + 0.01, az - 0.1], [ax, y0 + yk - 0.45, az - 0.2], [ax + 0.24, y0 + yk - 0.6, az - 0.18]], 0.022, 5, 10), 4), new THREE.Matrix4(), { tint: [0.5, 0.36, 0.26] }); }
      banners[c.id] = { x: ax, i };
    });
    B.geo('woodDark', boxUV(merge(wd), 1.2), new THREE.Matrix4(), { tint: [0.7, 0.58, 0.48] });
    lay3(B, sorted(gear), new THREE.Matrix4());
    // two lanterns hung from the lintel on iron arms, one light between them for both
    for (const sx of [-1, 1]) { lay3(B, bracketParts(), M4(sx * 1.9, A.lint - 0.2, 0.92, 1, 0, Math.PI, 0)); lay3(B, lanternParts(), M4(sx * 1.9, A.lint - 0.76, 0.42, 1.05)); }
    lights.push({ p: [0, A.lint - 0.9, -0.6], o: { flame: 0, emit: false, intensity: 6, range: 10, prio: 2.2, color: '#ffa850', card: 1, halo: 0.6 } });
    bake(B, root, false);
    // the guns: each class's own, stood on its butt beside its stand, leant back toward the wall
    const guns = new THREE.Group(); root.add(guns);
    LIST.forEach((c, i) => { const def = G.WEAPON_BY_ID && G.WEAPON_BY_ID[c.gun]; if (def) standGun(guns, def, xOf(i) + 0.33, A.dais, A.z + 0.36, def.arch === 'pistol' || def.arch === 'revolver' ? 0.5 : 0.98, 0.16); });
    // the banners (their own materials: the worn class's is lit), the glow at the worn class's foot, the plate on the lintel
    const bmats = {};
    for (const id in banners) {
      const c = LIST.find((q) => q.id === id), tex = classBannerTex(c), b = banners[id];
      const m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.95, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
      const geo = new THREE.PlaneGeometry(Math.min(0.72, step - 0.08), 1.44, 1, 6), p = geo.attributes.position;
      for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setZ(k, 0.025 * Math.sin(p.getX(k) * 9 + y * 3) * (0.6 - y / 1.44)); }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, m); mesh.position.set(b.x, 3.2, zb - 0.2); mesh.rotation.y = Math.PI; mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh);
      bmats[id] = m;
    }
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffb060, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    glow.rotation.x = -HX; glow.position.set(0, A.dais + 0.012, A.z); glow.visible = false; glow.renderOrder = 2; glow.userData.ll = 1; root.add(glow);
    // the worn class's candle: a pricket stand of black iron on the dais at its stand's side, a thick candle burning on it - the one flame
    // among the stands, its light on that class's gear and banner, seen across the hall. Moved to the stand of the class worn (setCur);
    // its light is the second of the station's (moved with it)
    const CAN = { dx: 0.32, z: 0.24, h: 1.12 };
    const cand = new THREE.Group(); cand.position.set(xOf(0), A.dais, 0); root.add(cand);
    {
      const C = new G.Batch(), cs = [], x = CAN.dx, z = CAN.z, h = CAN.h;
      for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; cs.push(tube([[x + Math.cos(a) * 0.13, 0.0, z + Math.sin(a) * 0.13], [x + Math.cos(a) * 0.08, 0.07, z + Math.sin(a) * 0.08], [x, 0.2, z]], 0.012, 5, 8)); }
      cs.push(lathe([[0.0005, 0.18], [0.03, 0.18], [0.034, 0.22], [0.02, 0.26], [0.0005, 0.26]], 10).translate(x, 0, z));
      cs.push(cy(0.016, h - 0.26, [x, 0.26 + (h - 0.26) / 2, z], null, 8), tor(0.024, 0.008, [x, h * 0.62, z], [HX, 0, 0], 4, 10));
      cs.push(lathe([[0.0005, h - 0.02], [0.09, h - 0.02], [0.1, h + 0.01], [0.085, h + 0.012], [0.0005, h]], 14).translate(x, 0, z));
      C.geo('iron', boxUV(merge(cs), 3), new THREE.Matrix4(), { tint: [0.34, 0.31, 0.29] });
      const wx = lathe([[0.0005, 0], [0.034, 0], [0.032, 0.15], [0.028, 0.165], [0.012, 0.158], [0.0005, 0.155]], 12).translate(x, h + 0.01, z);
      C.geo('candle', boxUV(wx, 6), new THREE.Matrix4(), { tint: [0.9, 0.85, 0.74] });
      bake(C, cand, true);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0xffb468, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.set(0.42, 0.42, 1); halo.position.set(x, h + 0.24, z); halo.renderOrder = 3; halo.userData.ll = 1; cand.add(halo);
    }
    const canAt = () => [cand.position.x + CAN.dx, A.dais + CAN.h + 0.2, CAN.z];
    const canLight = { p: canAt(), move: true, o: { flame: 0.3, intensity: 4.2, range: 6.5, prio: 2.4, color: '#ffae58', card: 0, halo: 0 } };
    if (name) {
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.72), new THREE.MeshStandardMaterial({ map: armPlateTex(name), roughness: 0.55, metalness: 0.5 }));
      pm.position.set(0, A.lint + 0.23, 0.9); pm.rotation.y = Math.PI; root.add(pm);
    }
    lights.push(canLight);
    root.userData.lights = lights;
    // the class worn: its banner lit and the others dimmed, the glow at its foot, the candle at its side (and its light, once lit: the
    // station's lights as LL.attach keeps them, in the same order; before that, the place it is to be lit at - LL.station has turned it)
    const v3 = new THREE.Vector3();
    root.userData.stands = { at: banners, gear: Object.keys(CLASS_GEAR), min: ARM_MIN, half: A.pier - 0.25 }; // (tests/hallstand_check.js)
    root.userData.setCur = (id) => {
      root.userData.cur = banners[id] ? id : null;
      for (const k in bmats) { bmats[k].emissiveIntensity = k === id ? 0.75 : 0; bmats[k].color.setScalar(k === id || !banners[id] ? 1 : 0.5); }
      const b = banners[id]; glow.visible = !!b; cand.visible = !!b; if (b) { glow.position.x = b.x; cand.position.x = b.x; }
      const sr = root.userData.srcs && root.userData.srcs[lights.indexOf(canLight)], at = canAt();
      if (sr && sr.src) { cand.updateWorldMatrix(true, false); v3.set(at[0] - cand.position.x, at[1] - A.dais, at[2]); cand.localToWorld(v3); sr.src.pos.copy(v3); sr.src.on = !!b; sr.src.intensity = b ? canLight.o.intensity : 0; }
      else canLight.p = [-at[0], at[1], -at[2]];
    };
    return root;
  };

  // -- the merit table: a clerk's slanted desk with the ledger open on it, a quill in its pot, a candle; on the wall behind, a board of
  // medals on their ribbons under a carved badge of the outpost (two picks crossed over a shaft-head), papers pinned up
  const scrawlTex = (key, w, h, o) => canvasTex(key, w, h, (g) => {
    g.fillStyle = o.bg || '#d6c9a6'; g.fillRect(0, 0, w, h);
    const gr = g.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.75); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(80,50,20,0.35)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = o.ink || 'rgba(40,28,18,0.85)'; g.lineWidth = o.lw || 1.6; g.lineCap = 'round';
    const rows = o.rows || 22, mx = w * 0.08;
    for (let r = 0; r < rows; r++) {
      const y = h * 0.08 + r * (h * 0.84 / rows); let x = mx + (r % 5 === 0 ? 0 : hs(r, 1, o.seed) * 10);
      const end = w - mx - hs(r, 2, o.seed) * w * 0.25;
      g.beginPath(); g.moveTo(x, y);
      while (x < end) { const s = 4 + hs(x, r, o.seed) * 9; g.quadraticCurveTo(x + s / 2, y - 3 - hs(r, x, 3) * 4, x + s, y + (hs(x, r, 5) - 0.5) * 3); x += s; if (hs(x, r, 7) < 0.14) { x += 6; g.moveTo(x, y); } }
      g.stroke();
      if (o.cols && r % 3 === 1) { g.beginPath(); g.moveTo(w * 0.72, y - 2); g.lineTo(w * 0.72 + 18 + hs(r, 9) * 20, y - 2); g.stroke(); }
    }
    if (o.rule) { g.strokeStyle = 'rgba(120,30,20,0.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(w * 0.7, 6); g.lineTo(w * 0.7, h - 6); g.stroke(); }
    if (o.fig) o.fig(g, w, h);
  });
  ST.merit = function () {
    const root = new THREE.Group(), B = new G.Batch(), lights = [], wd = [], zb = 1.5;
    // the desk: four legs, rails, the slanted top with a ledge to keep the book on, a shelf at its back for the pot and the candle
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) wd.push(cb(0.07, sz < 0 ? 0.92 : 1.06, 0.07, 0.01, sx * 0.62, (sz < 0 ? 0.92 : 1.06) / 2, sz * 0.27));
    for (const sz of [-1, 1]) wd.push(cb(1.3, 0.08, 0.04, 0.008, 0, 0.82, sz * 0.27), cb(1.24, 0.05, 0.04, 0.008, 0, 0.16, sz * 0.27));
    for (const sx of [-1, 1]) wd.push(cb(0.04, 0.05, 0.5, 0.008, sx * 0.62, 0.16, 0));
    wd.push(cb(1.24, 0.03, 0.5, 0.008, 0, 0.3, 0));
    const tilt = 0.24;
    wd.push(xf(GX().makeCbox(1.42, 0.04, 0.62, 0.012), [0, 1.0, -0.02], [tilt, 0, 0]), xf(GX().makeCbox(1.42, 0.045, 0.03, 0.008), [0, 0.95, -0.33], [tilt, 0, 0]));
    wd.push(cb(1.42, 0.035, 0.2, 0.008, 0, 1.085, 0.38), cb(1.42, 0.1, 0.03, 0.008, 0, 1.13, 0.47));
    B.geo('woodDark', boxUV(merge(wd), 1.2), new THREE.Matrix4(), { tint: [0.82, 0.68, 0.54] });
    // the ledger: boards in leather, two blocks of leaves bowed up from the gutter, the leaves' faces written over
    const bk = new THREE.Group(); bk.position.set(0, 1.03, -0.03); bk.rotation.x = tilt; root.add(bk);
    { const B2 = new G.Batch(), lw = 0.31, ld = 0.43;
      B2.geo('leather', boxUV(cb(0.7, 0.018, 0.46, 0.006, 0, 0.0, 0), 3), new THREE.Matrix4(), { tint: [0.6, 0.32, 0.22] });
      for (const s of [-1, 1]) { const pr = [[0, 0.004]]; for (let i = 0; i <= 8; i++) { const t = i / 8; pr.push([s * (0.012 + t * lw), 0.004 + 0.028 * Math.sin(Math.min(1, t * 1.4) * HX) - 0.006 * t]); } pr.push([s * (lw + 0.012), 0.004]); const g = ext(s < 0 ? pr.reverse() : pr, ld, 0.002); g.rotateY(0); B2.geo('paper', boxUV(g, 4), M4(0, 0.006, 0), { tint: [0.95, 0.9, 0.8] }); }
      bake(B2, bk, false);
      for (const s of [-1, 1]) {
        const tex = scrawlTex('lobby_ledger' + s, 256, 352, { seed: s + 3, rows: 24, cols: true, rule: true }), pg = new THREE.PlaneGeometry(lw - 0.01, ld - 0.02, 8, 1), p = pg.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i) + (lw - 0.01) / 2, t = x / lw; p.setZ(i, 0); p.setX(i, s * (0.012 + x)); p.setY(i, p.getY(i)); p.setZ(i, -(0.0345 + 0.028 * Math.sin(Math.min(1, t * 1.4) * HX) - 0.006 * t)); }
        pg.rotateX(-HX); pg.computeVertexNormals(); if (s < 0) { const ix = pg.index.array; for (let i = 0; i < ix.length; i += 3) { const a = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = a; } pg.computeVertexNormals(); }
        pg.scale(1, -1, 1); if (s < 0) { const ix = pg.index.array; for (let i = 0; i < ix.length; i += 3) { const a = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = a; } } pg.computeVertexNormals();
        const m = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 })); m.receiveShadow = true; bk.add(m);
      }
    }
    // the ink pot and the quill, the candle in its pan, a stack of papers
    const ink = [lathe([[0.0005, 0], [0.04, 0], [0.045, 0.012], [0.042, 0.04], [0.02, 0.055], [0.022, 0.068], [0.014, 0.068], [0.0005, 0.06]], 12)];
    B.geo('ceramic', boxUV(merge(ink), 6), M4(0.42, 1.103, 0.36), { tint: [0.35, 0.3, 0.28] });
    { const q = new THREE.PlaneGeometry(0.035, 0.24, 1, 6), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 0.12, t = y / 0.24; p.setX(i, p.getX(i) * Math.sin(Math.min(1, t * 1.3) * Math.PI) * (t > 0.2 ? 1 : 0.3)); p.setZ(i, 0.02 * t * t); } q.computeVertexNormals(); q.translate(0, 0.12, 0);
      B.geo('bone', boxUV(merge([q, cy(0.003, 0.26, [0, 0.13, 0], null, 4)]), 4), M4(0.43, 1.12, 0.36, 1, -0.35, 0.4, 0.25), { tint: [0.9, 0.86, 0.78] }); }
    B.geo('iron', boxUV(merge([cy(0.06, 0.012, [0, 0.006, 0], null, 14), tor(0.025, 0.005, [0.07, 0.02, 0], null, 4, 10)]), 3), M4(-0.5, 1.103, 0.36), { tint: [0.5, 0.42, 0.32] });
    { const c = lathe([[0.0005, 0], [0.022, 0], [0.021, 0.12], [0.017, 0.135], [0.006, 0.13], [0.0005, 0.128]], 10); B.geo('candle', boxUV(c, 6), M4(-0.5, 1.115, 0.36), { tint: [0.9, 0.86, 0.76] }); }
    lights.push({ p: [-0.5, 1.27, 0.36], o: { flame: 0.3, intensity: 3.6, range: 7, prio: 1.8, color: '#ffb060', card: 1, halo: 0.3 } });
    for (let i = 0; i < 5; i++) B.geo('paper', boxUV(cb(0.21, 0.004, 0.29, 0.001, 0, 0, 0), 4), M4(0.05 + hs(i, 3) * 0.03, 1.106 + i * 0.005, 0.38, 1, 0, (hs(i, 4) - 0.5) * 0.2, 0), { tint: [0.85 + hs(i, 5) * 0.1, 0.8, 0.68] });
    // the strongbox under the desk's end
    B.geo('woodDark', boxUV(cb(0.42, 0.3, 0.3, 0.02, 0, 0.15, 0), 2), M4(0.95, 0, 0.1, 1, 0, 0.12, 0), { tint: [0.62, 0.52, 0.44] });
    B.geo('iron', boxUV(merge([bx(0.44, 0.03, 0.32, 0, 0.29, 0), bx(0.03, 0.3, 0.32, -0.18, 0.15, 0), bx(0.03, 0.3, 0.32, 0.18, 0.15, 0), bx(0.07, 0.08, 0.01, 0, 0.2, -0.155)]), 3), M4(0.95, 0, 0.1, 1, 0, 0.12, 0), { tint: [0.4, 0.37, 0.34] });
    // the board of medals on the wall
    const by0 = 1.32, by1 = 2.52, bw = 0.92;
    wd.length = 0;
    wd.push(cb(bw * 2, by1 - by0, 0.04, 0.006, 0, (by0 + by1) / 2, zb - 0.02));
    for (const [w2, h2, x, y] of [[bw * 2 + 0.1, 0.07, 0, by1 + 0.02], [bw * 2 + 0.1, 0.07, 0, by0 - 0.02], [0.07, by1 - by0 + 0.1, -bw - 0.02, (by0 + by1) / 2], [0.07, by1 - by0 + 0.1, bw + 0.02, (by0 + by1) / 2]]) wd.push(cb(w2, h2, 0.07, 0.01, x, y, zb - 0.045));
    B.geo('woodDark', boxUV(merge(wd), 1.2), new THREE.Matrix4(), { tint: [0.55, 0.44, 0.36] });
    B.geo('cloth2', boxUV(cb(bw * 2 - 0.08, by1 - by0 - 0.08, 0.008, 0.002, 0, (by0 + by1) / 2, zb - 0.045), 2), new THREE.Matrix4(), { tint: [0.32, 0.1, 0.08] });
    // (the badge: a shield of oak, two picks crossed on it, a little wheel over them)
    { const sh = ext([[-0.2, 0.18], [0.2, 0.18], [0.2, -0.02], [0.12, -0.16], [0, -0.22], [-0.12, -0.16], [-0.2, -0.02]], 0.04, 0.008); B.geo('wood', boxUV(sh, 3), M4(0, by1 + 0.27, zb - 0.06), { tint: [0.8, 0.62, 0.42] });
      const pk = []; for (const s of [-1, 1]) { pk.push(rod([s * -0.13, -0.13, 0], [s * 0.13, 0.13, 0], 0.012, 5), tube([[s * 0.05, 0.2, 0], [s * 0.13, 0.13, 0], [s * 0.2, 0.05, 0]], 0.01, 5, 6)); }
      pk.push(tor(0.055, 0.009, [0, 0.07, 0], null, 4, 16)); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; pk.push(rod([0, 0.07, 0], [Math.cos(a) * 0.055, 0.07 + Math.sin(a) * 0.055, 0], 0.004, 4)); }
      B.geo('brass', boxUV(merge(pk), 4), M4(0, by1 + 0.25, zb - 0.09), { tint: [0.85, 0.72, 0.5] }); }
    // (the medals: a ribbon hung from a bar, the piece under it; crosses, stars and plain discs in gold, silver, iron and bronze)
    const RIB = [[0.42, 0.12, 0.1], [0.14, 0.2, 0.36], [0.2, 0.3, 0.16], [0.5, 0.4, 0.14], [0.3, 0.3, 0.32], [0.4, 0.16, 0.3]];
    const MED = [['gold', [0.95, 0.82, 0.55]], ['iron', [0.82, 0.82, 0.84]], ['bronze', [1, 1, 1]], ['iron', [0.5, 0.48, 0.46]], ['brass', [0.9, 0.78, 0.55]]];
    const spots = [[-0.66, 2.24], [-0.36, 2.28], [-0.05, 2.23], [0.28, 2.27], [0.6, 2.22], [-0.52, 1.86], [-0.2, 1.9], [0.12, 1.84], [0.46, 1.89], [-0.62, 1.5], [-0.3, 1.52]];
    spots.forEach(([x, y], i) => {
      const rc = RIB[i % RIB.length], md = MED[(i * 3 + 1) % MED.length], kind = i % 3, zz = zb - 0.055;
      B.geo('cloth2', boxUV(merge([bx(0.055, 0.1, 0.004, 0, -0.04, 0), bx(0.012, 0.1, 0.005, 0, -0.04, -0.0012)]), 6), M4(x, y, zz), { tint: rc });
      B.geo('brass', boxUV(cb(0.07, 0.012, 0.01, 0.002, 0, 0.012, -0.004), 6), M4(x, y, zz), { tint: [0.8, 0.68, 0.48] });
      let g;
      if (kind === 0) g = merge([cy(0.034, 0.008, [0, 0, 0], [HX, 0, 0], 16), tor(0.034, 0.0035, [0, 0, -0.004], null, 4, 16)]);
      else if (kind === 1) { const pts = []; for (let k = 0; k < 10; k++) { const a = k / 10 * TAU + HX, r = k % 2 ? 0.017 : 0.042; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } g = ext(pts, 0.007, 0.0015); }
      else g = merge([bx(0.022, 0.07, 0.007, 0, 0, 0), bx(0.07, 0.022, 0.007, 0, 0.006, 0)]);
      B.geo(md[0], boxUV(g, 8), M4(x, y - 0.13, zz - 0.006), { tint: md[1] });
    });
    // (papers pinned up beside the medals)
    for (const [x, y, r, s] of [[0.66, 1.56, 0.06, 1], [0.24, 1.5, -0.08, 2]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.28), new THREE.MeshStandardMaterial({ map: scrawlTex('lobby_note' + s, 128, 170, { seed: s * 7, rows: 12, lw: 1.3 }), roughness: 0.95 }));
      m.position.set(x, y, zb - 0.052); m.rotation.set(0, Math.PI, r); m.receiveShadow = true; root.add(m);
    }
    bake(B, root, false);
    root.userData.lights = lights;
    return root;
  };

  // -- the codex: a lectern of stone with a great book open on it, chained; a case of books against the wall behind, a candle stand
  const tomeTex = (s) => canvasTex('lobby_tome' + s, 320, 420, (g, w, h) => {
    g.fillStyle = '#d2c39c'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(s < 0 ? w : 0, 0, s < 0 ? 0 : w, 0); gr.addColorStop(0, 'rgba(60,40,20,0.45)'); gr.addColorStop(0.12, 'rgba(60,40,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(40,26,16,0.85)'; g.lineWidth = 1.5;
    if (s < 0) {
      // a drawing of something of the deep: a body hunched, long arms, rings round it; notes beside
      g.save(); g.translate(w * 0.5, h * 0.42); g.lineWidth = 2.2;
      g.beginPath(); g.ellipse(0, -60, 22, 26, 0, 0, TAU); g.stroke();
      g.beginPath(); g.moveTo(-18, -38); g.quadraticCurveTo(-60, 10, -40, 70); g.moveTo(18, -38); g.quadraticCurveTo(64, 0, 52, 80); g.stroke();
      g.beginPath(); g.moveTo(-14, -36); g.quadraticCurveTo(0, 30, -10, 95); g.moveTo(14, -36); g.quadraticCurveTo(10, 30, 14, 95); g.stroke();
      for (let i = 0; i < 8; i++) { const a = -2.4 + i * 0.25; g.beginPath(); g.moveTo(Math.cos(a) * 30, -60 + Math.sin(a) * 34); g.lineTo(Math.cos(a) * 40, -60 + Math.sin(a) * 44); g.stroke(); }
      g.fillStyle = 'rgba(120,20,16,0.85)'; g.beginPath(); g.arc(-8, -64, 3.2, 0, TAU); g.arc(8, -64, 3.2, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(40,26,16,0.5)'; g.setLineDash([4, 5]); g.beginPath(); g.arc(0, 0, 120, 0, TAU); g.stroke(); g.setLineDash([]);
      g.restore();
      g.strokeStyle = 'rgba(40,26,16,0.8)'; g.lineWidth = 1.3;
      for (let r = 0; r < 6; r++) { const y = h * 0.8 + r * 12; g.beginPath(); g.moveTo(26, y); for (let x = 26; x < w - 30; x += 8) g.lineTo(x + 8, y + (hs(x, r, 2) - 0.5) * 3); g.stroke(); }
    } else {
      g.fillStyle = 'rgba(110,22,16,0.85)'; g.font = FONT(44, 800); g.fillText('深', 24, 58);
      for (let r = 0; r < 26; r++) { const y = 40 + r * 14 + (r > 2 ? 0 : 30), x0 = r < 3 ? 76 : 24; g.beginPath(); g.moveTo(x0, y); for (let x = x0; x < w - 26 - hs(r, 3) * 40; x += 7) g.lineTo(x + 7, y + (hs(x, r, 4) - 0.5) * 2.6); g.stroke(); }
    }
    weather(g, w, h, 0.35, s + 11);
  });
  ST.codex = function () {
    const root = new THREE.Group(), B = new G.Batch(), lights = [], zb = 1.5, W2 = { batch: B };
    // the lectern: a stepped base, a turned shaft, a slanted desk of stone, a lip along its foot
    B.box('block', -0.36, 0, -0.32, 0.36, 0.12, 0.32, { uv: 1.2, tint: [0.66, 0.63, 0.59] });
    B.geo('trim', boxUV(lathe([[0.0005, 0.12], [0.2, 0.12], [0.22, 0.16], [0.17, 0.22], [0.13, 0.3], [0.12, 0.55], [0.11, 0.8], [0.14, 0.86], [0.2, 0.92], [0.0005, 0.94]], 20), 2), new THREE.Matrix4(), { tint: [0.7, 0.67, 0.63] });
    const tilt = 0.42, dy = 1.02;
    B.geo('trim', boxUV(merge([cb(0.86, 0.08, 0.6, 0.02, 0, 0, 0), cb(0.86, 0.05, 0.04, 0.01, 0, 0.05, -0.28)]), 2), M4(0, dy, 0, 1, tilt, 0, 0), { tint: [0.68, 0.65, 0.61] });
    // the book: boards in leather with bosses at the corners, the leaves bowed, the chain to a ring on the lectern
    const bk = new THREE.Group(); bk.position.set(0, dy + 0.045, 0.0); bk.rotation.x = tilt; root.add(bk);
    { const B2 = new G.Batch(), lw = 0.36, ld = 0.5;
      B2.geo('leather', boxUV(cb(0.8, 0.026, 0.54, 0.008, 0, 0.0, 0), 3), new THREE.Matrix4(), { tint: [0.42, 0.2, 0.15] });
      const bo = []; for (const sx of [-1, 1]) for (const sz of [-1, 1]) bo.push(ball(0.018, [sx * 0.36, 0.012, sz * 0.24], [1, 0.5, 1], 8, 5));
      B2.geo('brass', boxUV(merge(bo), 6), new THREE.Matrix4(), { tint: [0.75, 0.6, 0.4] });
      for (const s of [-1, 1]) { const pr = [[0, 0.01]]; for (let i = 0; i <= 10; i++) { const t = i / 10; pr.push([s * (0.012 + t * lw), 0.01 + 0.05 * Math.sin(Math.min(1, t * 1.25) * HX) - 0.012 * t]); } pr.push([s * (lw + 0.012), 0.01]); B2.geo('paper', boxUV(ext(s < 0 ? pr.reverse() : pr, ld, 0.002), 5), M4(0, 0.012, 0), { tint: [0.9, 0.85, 0.72] }); }
      bake(B2, bk, false);
      for (const s of [-1, 1]) {
        const pg = new THREE.PlaneGeometry(lw - 0.01, ld - 0.02, 10, 1), p = pg.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i) + (lw - 0.01) / 2, t = x / lw; p.setXYZ(i, s * (0.012 + x), -p.getY(i), 0.0225 + 0.05 * Math.sin(Math.min(1, t * 1.25) * HX) - 0.012 * t); }
        // (lay the sheet down: its z is the height over the board; turned so that it faces up)
        const pos = p.array; for (let i = 0; i < p.count; i++) { const yy = pos[i * 3 + 1], zz = pos[i * 3 + 2]; pos[i * 3 + 1] = zz; pos[i * 3 + 2] = yy; }
        if (s > 0) { const ix = pg.index.array; for (let i = 0; i < ix.length; i += 3) { const a = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = a; } }
        pg.computeVertexNormals();
        const uv = pg.attributes.uv; if (s < 0) for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
        const m = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: tomeTex(s), roughness: 0.92 })); m.receiveShadow = true; bk.add(m);
      }
    }
    chainLine(B, [0.0, dy + 0.02, 0.3], [0.0, dy - 0.2, 0.33], 0.02); chainLine(B, [0.0, dy - 0.2, 0.33], [0.06, 0.84, 0.15], 0.02);
    // the case of books: shelves (props.js), the books stood in rows (some leaning, some lying), each its own size and colour
    G.Props.put(W2, 'shelf', 0, 0, zb - 0.25, Math.PI, 1, { sx: 0.95, sy: 0.96, sz: 1 });
    // (each book a block of leather in its own colour, over the leather's own brown: oxblood, tan, green, black, buff, plum, blue)
    const COL = [[1.25, 0.6, 0.5], [0.95, 0.8, 0.6], [0.6, 0.85, 0.6], [0.5, 0.48, 0.45], [1.35, 1.15, 0.85], [0.85, 0.6, 0.85], [0.55, 0.65, 0.95]];
    const bk1 = once('codexbook', () => { const g = GX().makeCbox(1, 1, 1, 0.1); g.translate(0, 0.5, 0); boxUV(g, 2); g.userData.shared = true; return g; });
    const book = (x, y, z, ry, sx, sy, sz, rz, c, k) => B.geo('leather', bk1, M4(x, y, z, [sx, sy, sz], 0, ry, rz), { tint: [c[0] * k, c[1] * k, c[2] * k] });
    for (let s = 0; s < 4; s++) {
      const y = (0.12 + s * 0.58) * 0.96 + 0.02; let x = -0.85, i = 0;
      while (x < 0.83) {
        const r = hs(s, i, 1), th = 0.035 + r * 0.05, ht = 0.22 + hs(s, i, 2) * 0.17, dp = 0.2 + hs(s, i, 3) * 0.1, c = COL[Math.floor(hs(s, i, 4) * COL.length)];
        if (hs(s, i, 5) < 0.1) { x += 0.06 + r * 0.08; i++; continue; }
        if (hs(s, i, 6) < 0.08 && x < 0.55) { for (let k = 0; k < 3; k++) book(x + 0.16, y + k * 0.05, zb - 0.3, Math.PI + (hs(k, s) - 0.5) * 0.2, 0.3, 0.05, 0.24, 0, COL[(k + i) % COL.length], 0.75 + hs(k, i) * 0.3); x += 0.36; i++; continue; }
        const lean = hs(s, i, 7) < 0.12 ? 0.22 : 0;
        book(x + th / 2 + lean * ht * 0.5, y, zb - 0.32 + (0.3 - dp) / 2, Math.PI, th, ht, dp, lean, c, 0.7 + hs(s, i, 8) * 0.35);
        x += th + 0.004 + lean * ht * 0.9; i++;
      }
    }
    // the candle stand: three feet, a stem, a cross-arm with three candles
    const cs = [], cx = 0.85, cz = -0.2;
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.3; cs.push(tube([[cx + Math.cos(a) * 0.2, 0.0, cz + Math.sin(a) * 0.2], [cx + Math.cos(a) * 0.12, 0.08, cz + Math.sin(a) * 0.12], [cx, 0.22, cz]], 0.014, 5, 8)); }
    cs.push(cy(0.018, 1.2, [cx, 0.8, cz], null, 8), rod([cx - 0.18, 1.38, cz], [cx + 0.18, 1.38, cz], 0.012, 5), rod([cx - 0.18, 1.38, cz], [cx - 0.18, 1.44, cz], 0.012, 5), rod([cx + 0.18, 1.38, cz], [cx + 0.18, 1.44, cz], 0.012, 5));
    for (const dx of [-0.18, 0, 0.18]) cs.push(cy(0.04, 0.012, [cx + dx, dx ? 1.445 : 1.405, cz], null, 10));
    B.geo('iron', boxUV(merge(cs), 3), new THREE.Matrix4(), { tint: [0.38, 0.35, 0.32] });
    const wx = [];
    for (const dx of [-0.18, 0, 0.18]) { const h = dx ? 0.11 + hs(dx, 1) * 0.05 : 0.18; wx.push(xf(lathe([[0.0005, 0], [0.019, 0], [0.018, h], [0.012, h + 0.012], [0.0005, h + 0.008]], 10), [cx + dx, dx ? 1.451 : 1.411, cz])); }
    B.geo('candle', boxUV(merge(wx), 6), new THREE.Matrix4(), { tint: [0.92, 0.88, 0.78] });
    lights.push({ p: [cx, 1.64, cz], o: { flame: 0.3, intensity: 3.4, range: 7, prio: 1.8, color: '#ffb060', card: 1, halo: 0.4 } });
    bake(B, root, false);
    root.userData.lights = lights;
    return root;
  };

  // -- the guide's board (手引き): an oak notice board on two posts against the south wall, under a little pent roof of boards; sheets
  // of the guide pinned to it (drawings in ink: a figure running, a gun, a rope and hook, the three gates, the lift; lines of writing),
  // a shelf along its foot with a bound book, rolled sheets and a pot of pins, a lantern on an arm out of the wall beside it.
  // Its foot on the wall's face; +z comes out into the hall
  const guideSheet = (n) => canvasTex('lobby_guide' + n, 256, 340, (g, w, h) => {
    const base = ['#d6c8a2', '#cbbb92', '#d9cda8', '#c8b68c', '#d2c49c', '#cfc099'][n % 6];
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    // the paper's foxing and a darker edge
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(110,80,40,${0.03 + hs(i, n, 1) * 0.06})`; g.beginPath(); g.arc(hs(i, n, 2) * w, hs(i, n, 3) * h, 4 + hs(i, n, 4) * 22, 0, TAU); g.fill(); }
    const eg = g.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.8); eg.addColorStop(0, 'rgba(60,40,20,0)'); eg.addColorStop(1, 'rgba(60,40,20,0.4)'); g.fillStyle = eg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(36,24,14,0.88)'; g.fillStyle = 'rgba(36,24,14,0.88)'; g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round';
    const lines = (y0, rows, x0, x1) => { g.save(); g.lineWidth = 1.3; g.strokeStyle = 'rgba(36,24,14,0.7)'; for (let r = 0; r < rows; r++) { const y = y0 + r * 13, e = x1 - hs(r, n, 5) * 50; g.beginPath(); g.moveTo(x0, y); for (let x = x0; x < e; x += 7) g.lineTo(x + 7, y + (hs(x, r, n) - 0.5) * 2.4); g.stroke(); } g.restore(); };
    // a heading struck in red
    g.fillStyle = 'rgba(112,24,16,0.85)'; g.font = FONT(30, 800); g.fillText(['一', '二', '三', '四', '五', '六'][n % 6], 18, 44);
    g.fillStyle = 'rgba(36,24,14,0.88)';
    g.save(); g.translate(w / 2, 150);
    if (n === 0) {
      // a figure running, then leaping: the lines of the moves
      const fig = (x, y, lean, legs) => { g.beginPath(); g.arc(x, y - 52, 9, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(x, y - 43); g.lineTo(x + lean, y - 8); g.moveTo(x + lean * 0.3, y - 34); g.lineTo(x - 16, y - 20); g.moveTo(x + lean * 0.3, y - 34); g.lineTo(x + 18, y - 30); g.moveTo(x + lean, y - 8); g.lineTo(x + lean - legs, y + 22); g.moveTo(x + lean, y - 8); g.lineTo(x + lean + legs, y + 18); g.stroke(); };
      fig(-55, 40, 8, 16); fig(30, 4, 12, 20);
      g.setLineDash([5, 6]); g.beginPath(); g.moveTo(-40, 50); g.quadraticCurveTo(-5, -40, 40, 20); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.moveTo(-100, 64); g.lineTo(100, 64); g.stroke();
    } else if (n === 1) {
      // a long gun from the side: stock, grip, receiver, barrel; the sight's ring above
      g.beginPath(); g.moveTo(-100, 6); g.lineTo(-62, -6); g.lineTo(-20, -8); g.lineTo(-20, -20); g.lineTo(50, -20); g.lineTo(50, -12); g.lineTo(100, -12); g.lineTo(100, -6); g.lineTo(50, -6); g.lineTo(30, -4); g.lineTo(22, 26); g.lineTo(8, 26); g.lineTo(10, -2); g.lineTo(-20, 0); g.lineTo(-62, 22); g.lineTo(-100, 26); g.closePath(); g.stroke();
      g.beginPath(); g.arc(14, -40, 13, 0, TAU); g.moveTo(14, -58); g.lineTo(14, -22); g.moveTo(-4, -40); g.lineTo(32, -40); g.stroke();
      g.beginPath(); g.moveTo(-6, 8); g.lineTo(-14, 40); g.lineTo(0, 40); g.lineTo(4, 10); g.stroke();
    } else if (n === 2) {
      // the rope: a hook bitten into a beam, the line down to a hand
      g.beginPath(); g.rect(-100, -70, 200, 16); g.stroke();
      g.beginPath(); g.moveTo(-10, -54); g.quadraticCurveTo(-24, -40, -12, -30); g.moveTo(10, -54); g.quadraticCurveTo(24, -40, 12, -30); g.moveTo(0, -54); g.lineTo(0, -28); g.stroke();
      g.beginPath(); g.moveTo(0, -28); g.bezierCurveTo(10, 10, -16, 40, -4, 74); g.stroke();
      g.beginPath(); g.ellipse(-4, 82, 10, 8, 0.3, 0, TAU); g.stroke();
      g.beginPath(); g.moveTo(40, 40); g.lineTo(40, 80); g.moveTo(30, 70); g.lineTo(40, 82); g.lineTo(50, 70); g.stroke();
    } else if (n === 3) {
      // the three gates at the far wall, a sign over each
      for (let i = -1; i <= 1; i++) { const x = i * 66; g.beginPath(); g.moveTo(x - 22, 50); g.lineTo(x - 22, -6); g.arc(x, -6, 22, Math.PI, 0); g.lineTo(x + 22, 50); g.stroke(); g.strokeRect(x - 18, -58, 36, 16); }
      g.beginPath(); g.moveTo(-110, 50); g.lineTo(110, 50); g.stroke();
      g.beginPath(); g.moveTo(0, 104); g.lineTo(0, 66); g.moveTo(-9, 76); g.lineTo(0, 64); g.lineTo(9, 76); g.stroke();
    } else if (n === 4) {
      // the lift in its shaft: the cage, its chains, an arrow down
      g.strokeRect(-46, -20, 92, 70); g.beginPath(); for (let x = -30; x <= 30; x += 15) { g.moveTo(x, -20); g.lineTo(x, 50); } g.stroke();
      g.beginPath(); g.moveTo(-40, -20); g.lineTo(-20, -80); g.moveTo(40, -20); g.lineTo(20, -80); g.stroke();
      g.beginPath(); g.moveTo(70, -30); g.lineTo(70, 60); g.moveTo(58, 46); g.lineTo(70, 62); g.lineTo(82, 46); g.stroke();
    } else {
      // a page of writing only
      g.restore(); lines(70, 18, 22, w - 20); weather(g, w, h, 0.4, n + 31); return;
    }
    g.restore();
    lines(238, 6, 22, w - 20);
    weather(g, w, h, 0.4, n + 31);
  });
  ST.training = function () {
    const root = new THREE.Group(), B = new G.Batch(), lights = [];
    const PX = 1.18, Y0 = 0.98, Y1 = 2.5, ZB = 0.3;   // the posts' x, the board's foot and head, the board's face out of the wall
    // the posts on their footings of dressed stone, each a little out of true
    for (const sx of [-1, 1]) {
      B.box('block', sx * PX - 0.17, 0, ZB - 0.2, sx * PX + 0.17, 0.2, ZB + 0.16, { uv: 1.2, tint: [0.82, 0.79, 0.74] });
      B.geo('woodDark', boxUV(cb(0.15, 2.66, 0.15, 0.018, 0, 0, 0), 1.4), M4(sx * PX, 0.2 + 1.33, ZB - 0.02, 1, 0, 0, sx * 0.008), { tint: [0.66, 0.56, 0.47] });
    }
    // the board: upright planks, each its own width and shade, the joints a little open; a batten across the back top and foot
    { let x = -PX + 0.08, i = 0; while (x < PX - 0.09) { const wd = Math.min(PX - 0.08 - x, 0.3 + hs(i, 2, 1) * 0.16), k = 0.8 + hs(i, 2, 2) * 0.22;
        B.geo('woodDark', boxUV(cb(wd - 0.012, Y1 - Y0 + (hs(i, 2, 3) - 0.5) * 0.03, 0.045, 0.006, 0, 0, 0), 1.6), M4(x + wd / 2, (Y0 + Y1) / 2, ZB - 0.07), { tint: [0.74 * k, 0.63 * k, 0.52 * k] }); x += wd; i++; } }
    for (const y of [Y0 + 0.1, Y1 - 0.1]) B.geo('woodDark', boxUV(cb(2 * PX + 0.06, 0.09, 0.04, 0.008, 0, 0, 0), 1.6), M4(0, y, ZB - 0.115), { tint: [0.55, 0.47, 0.4] });
    // a frame of thin oak round its face, iron corner plates with nails
    const fr = [cb(2 * PX - 0.04, 0.05, 0.035, 0.006, 0, Y1 - 0.025, ZB - 0.03), cb(2 * PX - 0.04, 0.05, 0.035, 0.006, 0, Y0 + 0.025, ZB - 0.03)];
    B.geo('woodDark', boxUV(merge(fr), 1.6), new THREE.Matrix4(), { tint: [0.5, 0.42, 0.35] });
    const ir = [], nl = [];
    for (const sx of [-1, 1]) for (const y of [Y0 + 0.06, Y1 - 0.06]) { ir.push(bx(0.14, 0.12, 0.006, sx * (PX - 0.16), y, ZB - 0.008)); for (const d of [-0.04, 0.04]) nl.push(ball(0.009, [sx * (PX - 0.16) + d, y, ZB - 0.003], [1, 1, 0.5], 6, 4)); }
    B.geo('iron', boxUV(merge(ir), 3), new THREE.Matrix4(), { tint: [0.4, 0.37, 0.34] });
    B.geo('iron', boxUV(merge(nl), 3), new THREE.Matrix4(), { tint: [0.5, 0.46, 0.42] });
    // the pent roof over it: boards on two brackets, sloping out from the wall, its edge dripped dark
    { const rz = 0.62, ry0 = Y1 + 0.34, tilt = 0.32;
      for (let i = 0; i < 6; i++) { const x = -PX - 0.14 + i * (2 * PX + 0.28) / 6 + (2 * PX + 0.28) / 12, k = 0.72 + hs(i, 4) * 0.2;
        B.geo('woodDark', boxUV(cb((2 * PX + 0.28) / 6 - 0.01, 0.035, rz, 0.006, 0, 0, 0), 1.6), M4(x, ry0 - Math.sin(tilt) * rz / 2 + 0.06, ZB - 0.12 + rz / 2, 1, tilt, 0, (hs(i, 5) - 0.5) * 0.02), { tint: [0.5 * k, 0.43 * k, 0.37 * k] }); }
      for (const sx of [-1, 1]) B.geo('woodDark', boxUV(merge([tube([[sx * PX, Y1 + 0.02, ZB - 0.02], [sx * PX, Y1 + 0.12, ZB + 0.2], [sx * PX, ry0 - 0.02, ZB + 0.34]], 0.03, 6, 6)]), 1.6), new THREE.Matrix4(), { tint: [0.5, 0.43, 0.37] });
    }
    // the shelf along its foot, on two iron knees, and what lies on it
    B.geo('woodDark', boxUV(cb(2 * PX - 0.1, 0.045, 0.24, 0.008, 0, 0, 0), 1.6), M4(0, Y0 - 0.03, ZB + 0.08), { tint: [0.6, 0.5, 0.42] });
    for (const sx of [-0.7, 0.7]) B.geo('iron', boxUV(merge([tube([[sx, Y0 - 0.06, ZB - 0.07], [sx, Y0 - 0.2, ZB - 0.05], [sx, Y0 - 0.06, ZB + 0.17]], 0.011, 5, 6)]), 3), new THREE.Matrix4(), { tint: [0.4, 0.37, 0.34] });
    B.geo('leather', boxUV(cb(0.26, 0.06, 0.18, 0.012, 0, 0, 0), 4), M4(-0.62, Y0 + 0.022, ZB + 0.09, 1, 0, 0.18, 0), { tint: [0.55, 0.3, 0.22] });
    B.geo('leather', boxUV(cb(0.24, 0.045, 0.17, 0.012, 0, 0, 0), 4), M4(-0.6, Y0 + 0.074, ZB + 0.08, 1, 0, -0.1, 0), { tint: [0.38, 0.34, 0.3] });
    B.geo('paper', boxUV(merge([cy(0.022, 0.34, [0.1, Y0 + 0.022, ZB + 0.06], [0, 0, HX], 10), cy(0.02, 0.3, [0.16, Y0 + 0.06, ZB + 0.1], [0, 0.3, HX], 10), cy(0.024, 0.32, [0.22, Y0 + 0.024, ZB + 0.13], [0, -0.2, HX], 10)]), 5), new THREE.Matrix4(), { tint: [0.86, 0.8, 0.66] });
    B.geo('iron', boxUV(lathe([[0.0005, 0], [0.045, 0], [0.05, 0.05], [0.04, 0.08], [0.0005, 0.075]], 10), 3), M4(0.72, Y0 - 0.008, ZB + 0.1), { tint: [0.34, 0.31, 0.28] });
    bake(B, root, false);
    // the sheets: each its own size, a little turned, pinned at the top (some at the corners), one curling off its lower pin
    const SH2 = [[-0.66, 2.02, 0.5, 0.62, 0.04, 0], [0.02, 2.06, 0.46, 0.6, -0.03, 1], [0.66, 1.98, 0.48, 0.6, 0.05, 3], [-0.36, 1.38, 0.44, 0.56, -0.05, 2], [0.34, 1.4, 0.42, 0.52, 0.02, 4], [0.86, 1.4, 0.3, 0.4, -0.08, 5]];
    const pins = [];
    SH2.forEach(([x, y, w, h, rz, n], i) => {
      const pg = new THREE.PlaneGeometry(w, h, 6, 6), p = pg.attributes.position;
      // (the paper bows off the boards a little, more toward its free foot)
      for (let j = 0; j < p.count; j++) { const yy = p.getY(j) / h + 0.5, xx = p.getX(j) / w; p.setZ(j, (1 - yy) * (1 - yy) * (i === 4 ? 0.06 : 0.012) + Math.abs(xx) * 0.004); }
      pg.computeVertexNormals();
      const m = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: guideSheet(n), roughness: 0.94, side: THREE.DoubleSide }));
      m.position.set(x, y, ZB - 0.04 + 0.004 * i); m.rotation.z = rz; m.receiveShadow = true; root.add(m);
      const c = Math.cos(rz), s = Math.sin(rz), at = (u, v) => [x + u * c - v * s, y + u * s + v * c, ZB - 0.03 + 0.004 * i];
      pins.push(ball(0.013, at(0, h / 2 - 0.035), [1, 1, 0.7], 8, 5));
      if (hs(i, 9) > 0.5) pins.push(ball(0.011, at(-w / 2 + 0.03, h / 2 - 0.035), [1, 1, 0.7], 6, 4), ball(0.011, at(w / 2 - 0.03, h / 2 - 0.035), [1, 1, 0.7], 6, 4));
    });
    { const B2 = new G.Batch(); B2.geo('brass', boxUV(merge(pins), 6), new THREE.Matrix4(), { tint: [0.7, 0.56, 0.38] }); bake(B2, root, false); }
    // the lantern on its arm out of the wall, beside the board
    { const B3 = new G.Batch();
      lay3(B3, bracketParts(), M4(PX + 0.5, 2.42, 0, 1, 0, Math.PI, 0));
      lay3(B3, lanternParts(), M4(PX + 0.5, 1.88, 0.5));
      bake(B3, root, false); }
    // (built with its face to +z: turned half round inside, so that it is drawn with its front to -z as every station is; its light too)
    lights.push({ p: [-(PX + 0.5), 2.1, -0.55], o: { flame: 0, emit: false, intensity: 5.5, range: 8.5, prio: 1.6, color: '#ffa850', card: 1, halo: 0.6 } });
    const outer = new THREE.Group(); root.rotation.y = Math.PI; outer.add(root);
    outer.userData.lights = lights;
    return outer;
  };

  // -- the bell: a frame of oak on stone footings, a bronze bell on a headstock swinging about an axle, its clapper, the rope from an
  // arm on the headstock with a woollen grip; userData.swing(power) rings it (userData.tick(dt) moves it)
  const bellGeo = () => once('bell', () => {
    const out = [[0.4, 0], [0.412, 0.018], [0.4, 0.05], [0.37, 0.1], [0.338, 0.17], [0.31, 0.27], [0.296, 0.4], [0.29, 0.52], [0.282, 0.6], [0.268, 0.66], [0.236, 0.72], [0.17, 0.765], [0.08, 0.782], [0.0005, 0.785]];
    const inn = [[0.0005, 0.735], [0.15, 0.72], [0.22, 0.67], [0.245, 0.58], [0.255, 0.45], [0.27, 0.3], [0.31, 0.15], [0.355, 0.05], [0.382, 0.0]];
    const g = lathe(out.concat(inn), 40); g.translate(0, -0.785, 0);
    const bands = [tor(0.3, 0.008, [0, -0.785 + 0.44, 0], [HX, 0, 0], 4, 40), tor(0.288, 0.006, [0, -0.785 + 0.6, 0], [HX, 0, 0], 4, 40), tor(0.36, 0.01, [0, -0.785 + 0.12, 0], [HX, 0, 0], 4, 40)];
    const can = []; for (let i = 0; i < 3; i++) can.push(tor(0.045, 0.016, [0, 0.025, 0], [0, i * Math.PI / 3, 0], 5, 10));
    return merge([g].concat(bands, can));
  });
  ST.bell = function () {
    const root = new THREE.Group(), B = new G.Batch(), lights = [], ay = 3.1;
    for (const sx of [-1, 1]) B.box('block', sx * 1.15 - 0.22, 0, -0.22, sx * 1.15 + 0.22, 0.3, 0.22, { uv: 1.2, tint: [0.84, 0.81, 0.76] });
    const wd = [];
    for (const sx of [-1, 1]) { wd.push(cb(0.2, ay + 0.14 - 0.3, 0.2, 0.02, sx * 1.15, 0.3 + (ay + 0.14 - 0.3) / 2, 0)); wd.push(xf(GX().makeCbox(0.12, 1.05, 0.12, 0.012), [sx * 0.82, ay - 0.36, 0], [0, 0, sx * 0.72])); wd.push(cb(0.12, 0.18, 0.5, 0.012, sx * 1.15, 0.38, 0)); }
    wd.push(cb(2.76, 0.26, 0.28, 0.025, 0, ay + 0.27, 0), cb(2.9, 0.08, 0.34, 0.02, 0, ay + 0.44, 0));
    B.geo('woodDark', boxUV(merge(wd), 1.2), new THREE.Matrix4(), { tint: [0.54, 0.48, 0.43] });
    const ir = [];
    for (const sx of [-1, 1]) ir.push(bx(0.1, 0.16, 0.16, sx * 0.4, ay + 0.06, 0), cy(0.05, 0.12, [sx * 0.4, ay, 0], [0, 0, HX], 10), bx(0.24, 0.03, 0.29, sx * 1.15, ay + 0.15, 0));
    B.geo('iron', boxUV(merge(ir), 2), new THREE.Matrix4(), { tint: [0.4, 0.37, 0.34] });
    lay3(B, bracketParts(), M4(-1.15, 2.42, -0.1));
    lay3(B, lanternParts(), M4(-1.15, 1.86, -0.6));
    lights.push({ p: [-1.15, 2.08, -0.65], o: { flame: 0, emit: false, intensity: 5.5, range: 8.5, prio: 1.6, color: '#ffa850', card: 1, halo: 0.6 } });
    bake(B, root, false);
    // the swinging part: headstock, straps, the bell, the arm and the rope; the clapper inside on its own pivot
    const sw = new THREE.Group(); sw.position.set(0, ay, 0); root.add(sw);
    const cl = new THREE.Group(); cl.position.set(0, -0.2, 0); sw.add(cl);
    { const S2 = new G.Batch();
      S2.geo('woodDark', boxUV(cb(0.7, 0.16, 0.22, 0.02, 0, 0.0, 0), 2), new THREE.Matrix4(), { tint: [0.6, 0.5, 0.42] });
      S2.geo('iron', boxUV(merge([cy(0.035, 0.86, [0, 0, 0], [0, 0, HX], 8), bx(0.05, 0.22, 0.24, -0.16, -0.08, 0), bx(0.05, 0.22, 0.24, 0.16, -0.08, 0), rod([0, 0.04, -0.1], [0, 0.18, -0.52], 0.02, 6), tor(0.03, 0.008, [0, 0.18, -0.54], [0, HX, 0], 4, 10)]), 2), new THREE.Matrix4(), { tint: [0.38, 0.35, 0.32] });
      S2.geo('bronze', bellGeo(), M4(0, -0.16, 0), { tint: [0.95, 0.9, 0.82] });
      S2.geo('rope', boxUV(tube([[0, 0.16, -0.54], [0.01, -0.6, -0.55], [0.0, -1.5, -0.56]], 0.016, 6, 10), 5), new THREE.Matrix4(), { tint: [0.9, 0.82, 0.7] });
      const sally = lathe([[0.0005, -1.95], [0.035, -1.93], [0.05, -1.86], [0.052, -1.6], [0.045, -1.52], [0.018, -1.5], [0.0005, -1.49]], 12); sally.translate(0, 0, -0.56);
      S2.geo('sack', boxUV(sally, 5), new THREE.Matrix4(), { tint: [0.62, 0.22, 0.18] });
      S2.geo('rope', boxUV(tube([[0, -1.95, -0.56], [0.005, -2.1, -0.56], [0.0, -2.2, -0.565]], 0.014, 6, 6), 5), new THREE.Matrix4(), { tint: [0.9, 0.82, 0.7] });
      bake(S2, sw, true);
      const C2 = new G.Batch(); C2.geo('iron', boxUV(merge([cy(0.018, 0.48, [0, -0.24, 0], null, 6), ball(0.06, [0, -0.5, 0], [1, 1.2, 1], 10, 8)]), 3), new THREE.Matrix4(), { tint: [0.35, 0.33, 0.3] }); bake(C2, cl, true); }
    let th = 0, om = 0, ct = 0, co = 0;
    const ud = root.userData; ud.lights = lights; ud.bell = sw;
    ud.swing = (p) => { om += (p === undefined ? 1 : p) * 1.6; ud._wake = 3; };
    ud._step = (dt) => { if (!(ud._wake > 0) && Math.abs(th) < 1e-4 && Math.abs(om) < 1e-4) return; ud._wake = (ud._wake || 0) - dt; const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n; for (let i = 0; i < n; i++) { om += (-14 * Math.sin(th) - 0.5 * om) * h; th += om * h; co += (-30 * Math.sin(ct - th) - 1.2 * co) * h; ct += co * h; } sw.rotation.x = th; cl.rotation.x = ct - th; };
    ud.tick = (dt) => { ud._ext = performance.now(); ud._step(dt); };
    return root;
  };

  // -- the range's lever stand: a cast column on a plate, a head with two notched quadrants, two levers with oak grips; brass plates
  // under them (I, II). userData.setLever(i, f): lever i (0 / 1) from upright-back (0) to pulled (1)
  ST.range = function () {
    const root = new THREE.Group(), B = new G.Batch(), lights = [];
    const ir = [cb(0.56, 0.05, 0.44, 0.01, 0, 0.025, 0)];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) ir.push(cy(0.022, 0.03, [sx * 0.22, 0.06, sz * 0.16], null, 6));
    ir.push(lathe([[0.0005, 0.05], [0.13, 0.05], [0.13, 0.08], [0.095, 0.12], [0.08, 0.2], [0.072, 0.7], [0.08, 0.76], [0.1, 0.8], [0.0005, 0.8]], 16));
    ir.push(cb(0.42, 0.14, 0.28, 0.02, 0, 0.86, 0));
    for (const sx of [-1, 1]) {
      const pts = [[0, 0]]; for (let i = 0; i <= 12; i++) { const a = -0.62 + i / 12 * 1.24, r = 0.34 - (i % 2 ? 0.02 : 0); pts.push([Math.sin(a) * r, Math.cos(a) * r]); }
      const q = ext(pts.map((p) => [p[0], p[1]]), 0.02, 0.003); q.rotateY(HX); q.translate(sx * 0.1, 0.93, 0); ir.push(q);
      ir.push(cy(0.045, 0.06, [sx * 0.1, 0.93, 0], [0, 0, HX], 12));
    }
    ir.push(cy(0.022, 0.32, [0, 0.93, 0], [0, 0, HX], 8));
    // (the wires out of its back, down into the pulley box at its foot, and away along the wall)
    ir.push(cb(0.3, 0.2, 0.16, 0.015, 0, 0.12, 0.26), rod([-0.06, 0.8, 0.12], [-0.06, 0.2, 0.26], 0.008, 4), rod([0.06, 0.8, 0.12], [0.06, 0.2, 0.26], 0.008, 4));
    B.geo('iron', boxUV(merge(ir), 2), new THREE.Matrix4(), { tint: [0.4, 0.37, 0.34] });
    // brass plates with the levers' numbers
    for (const [sx, t] of [[-1, 'Ⅰ'], [1, 'Ⅱ']]) {
      const tex = canvasTex('lobby_lever' + t, 96, 64, (g, w, h) => { g.fillStyle = '#8a6c3c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3a2a14'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6); g.fillStyle = '#2a1c0c'; g.font = FONT(44, 800); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2 + 2); });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.07), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.7 }));
      m.position.set(sx * 0.1, 0.86, -0.142); m.rotation.y = Math.PI; root.add(m);
    }
    bake(B, root, false);
    const levers = [];
    for (const sx of [-1, 1]) {
      const lv = new THREE.Group(); lv.position.set(sx * 0.1 + sx * 0.035, 0.93, 0); root.add(lv);
      const L2 = new G.Batch();
      L2.geo('iron', boxUV(merge([bx(0.022, 0.7, 0.03, 0, 0.35, 0), rod([0.0, 0.55, -0.025], [0.0, 0.32, -0.03], 0.006, 4), bx(0.03, 0.05, 0.02, 0, 0.58, -0.03)]), 3), new THREE.Matrix4(), { tint: [0.42, 0.4, 0.37] });
      L2.geo('woodDark', boxUV(lathe([[0.0005, 0.66], [0.022, 0.66], [0.027, 0.7], [0.03, 0.77], [0.025, 0.82], [0.0005, 0.83]], 10), 4), new THREE.Matrix4(), { tint: [0.95, 0.8, 0.6] });
      bake(L2, lv, true);
      levers.push(lv);
    }
    const ud = root.userData; ud.lights = lights; ud.levers = levers;
    ud.setLever = (i, f) => { const lv = levers[i]; if (!lv) return; lv.rotation.x = lerp(0.52, -0.52, clamp(f || 0, 0, 1)); };
    ud.setLever(0, 0); ud.setLever(1, 0);
    return root;
  };

  // the dial's face: iron, a scale of depth in ticks, a mark at the top
  const dialTex = () => canvasTex('lobby_dial', 256, 256, (g, w, h) => {
    const cx = w / 2, cyy = h / 2; g.fillStyle = '#2a2622'; g.fillRect(0, 0, w, h);
    const gr = g.createRadialGradient(cx, cyy, 10, cx, cyy, 128); gr.addColorStop(0, '#5a524a'); gr.addColorStop(1, '#2e2a26'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cyy, 124, 0, TAU); g.fill();
    g.strokeStyle = '#c9b892'; g.lineCap = 'round';
    for (let i = 0; i <= 36; i++) { const a = -HX + i / 40 * TAU, big = i % 6 === 0, r0 = big ? 84 : 96; g.lineWidth = big ? 5 : 2.5; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cyy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * 112, cyy + Math.sin(a) * 112); g.stroke(); }
    g.fillStyle = '#c9b892'; g.beginPath(); g.moveTo(cx, cyy - 122); g.lineTo(cx - 9, cyy - 104); g.lineTo(cx + 9, cyy - 104); g.fill();
    g.font = FONT(34, 800); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('深', cx, cyy + 44);
    weather(g, w, h, 0.5, 9);
  });

  // ---------------- the targets of the range: dummy(kind) ----------------
  // A sack man on a post set in a round stone on a coil spring: struck, he rocks and comes back. Faces +z (G.Lobby turns him to the
  // line). kind: 'plain'; 'armored' ('armor'): a cuirass and a helm over the sack; 'weak': a ring painted on his chest round a glowing
  // core (userData.weak: its middle; userData.weakMesh: the core, its own material, which G.Lobby makes pulse).
  // userData: h (his height), head (the middle of his head), hit(dir, power) (he rocks away from the blow: dir the way the shot went,
  // in the world - a Vector3 or {x, z}), tick(dt) (else the ticker moves him), pivot (the group that rocks)
  const DUMMY = { h: 1.78, head: 1.645, pivot: 0.32 };
  // (the sack man's shape: the body a sack stuffed full, squared at the shoulders by the bar through it, its belly pushed out, slumped
  // at its foot, tied in at the waist and under the arms; the neck twisted narrow; the head a smaller sack, its mouth gathered and tied
  // off at the neck, squarish like a pillow with the seam sewn across its top; lumps of the straw inside, the weave's ridges)
  const sackFn = (x, y, z) => {
    const S = GX().S, sm = S.smin;
    let d = S.box(x, y, z, 0, 1.2, -0.005, 0.185, 0.235, 0.095, 0.075);
    d = sm(d, S.ell(x, y, z, 0, 1.19, 0.012, 0.2, 0.25, 0.135), 0.05);
    d = sm(d, S.ell(x, y, z, 0, 0.99, 0.0, 0.205, 0.085, 0.13), 0.05);
    d += 0.015 * Math.exp(-Math.pow((y - 1.04) / 0.022, 2)) + 0.013 * Math.exp(-Math.pow((y - 1.39) / 0.022, 2));
    d = sm(d, S.cap(x, y, z, 0, 1.43, 0, 0, 1.56, 0, 0.058), 0.04);
    d = sm(d, S.ell(x, y, z, 0, 1.64, 0.004, 0.112, 0.112, 0.104), 0.04);
    d = sm(d, S.box(x, y, z, 0, 1.665, 0.004, 0.098, 0.082, 0.078, 0.05), 0.03);
    d = sm(d, S.cap(x, y, z, -0.092, 1.742, 0.004, 0.09, 1.748, 0.004, 0.011), 0.018);
    return d + 0.007 * sn(x * 1.3, y * 1.1, z * 1.4) + 0.0016 * Math.sin(y * 260 + Math.atan2(z, x) * 3);
  };
  const sackGeo = () => once('dummy_sack', () => {
    const g = GX().S.mesh(sackFn, [-0.26, 0.88, -0.18], [0.26, 1.9, 0.18], 0.015); boxUV(g, 3.2); g.userData.shared = true; return g;
  });
  // (the front of the body's sack, for what is painted on it: the z of its surface at x, y, found along the shape)
  const sackZ = (x, y) => { let a = 0, b = 0.3; if (sackFn(x, y, a) > 0) return 0; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (sackFn(x, y, m) > 0) b = m; else a = m; } return (a + b) / 2; };
  const decal = (r, cy0, seg) => {
    const g = new THREE.CircleGeometry(r, seg || 28), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + cy0; p.setXYZ(i, x, y, sackZ(x, y) + 0.009); }
    g.computeVertexNormals(); return g;
  };
  // form (G.Lobby.LAYOUT.range: targets and movers): 'man' as he is; 'big' and 'small' the same man larger and smaller (userData.s);
  // 'cart' on a rail cart (userData.y0: its bed's height); 'fly' hung by a chain from a trolley on the girder under the trusses, with
  // wings of leather spread (the root at the rail; userData.hang: the joint it swings from, userData.body: the man under it)
  const FORMS = { man: 1, big: 1.35, small: 0.68, cart: 1, fly: 1 };
  const CART = { h: 0.34, l: 1.0, w: 0.86 };
  LL.dummy = function (kind, form) {
    kind = kind === 'armor' ? 'armored' : kind || 'plain';
    form = FORMS[form] ? form : 'man';
    LL.mats();
    const root = new THREE.Group(), B = new G.Batch(), pv = new THREE.Group(), inner = new THREE.Group(), S2 = new G.Batch();
    root.name = 'lobby_dummy_' + kind;
    // the foot: a round stone, an iron collar, the coil spring he stands on (on a cart: the spring bolted to its bed; hung: none)
    if (form !== 'fly') B.geo(form === 'cart' ? 'iron' : 'block', boxUV(lathe([[0.0005, 0], [0.3, 0], [0.312, 0.03], [0.3, 0.15], [0.25, 0.21], [0.0005, 0.215]], 20), 2), new THREE.Matrix4(), { tint: [0.52, 0.5, 0.47] });
    if (form !== 'fly') { const hx = []; for (let i = 0; i <= 72; i++) { const a = i / 72 * 4 * TAU; hx.push([Math.cos(a) * 0.066, 0.25 + i / 72 * 0.17, Math.sin(a) * 0.066]); }
      B.geo('iron', boxUV(merge([cy(0.1, 0.05, [0, 0.235, 0], null, 14), tube(hx, 0.011, 6, false)]), 3), new THREE.Matrix4(), { tint: [0.42, 0.39, 0.36] }); }
    bake(B, root, false);
    pv.position.y = DUMMY.pivot; inner.position.y = -DUMMY.pivot; root.add(pv); pv.add(inner);
    // the post and the crossbar, the sack, its ropes, sleeves of sacking on the bar and straw out of their ends
    S2.geo('iron', boxUV(merge([cy(0.075, 0.03, [0, 0.43, 0], null, 12), cy(0.052, 0.12, [0, 0.5, 0], null, 10)]), 3), new THREE.Matrix4(), { tint: [0.42, 0.39, 0.36] });
    S2.geo('woodDark', boxUV(merge([cy(0.042, 1.1, [0, 1.0, 0], null, 9), cy(0.03, 1.02, [0, 1.36, 0.01], [0, 0, HX], 8)]), 2), new THREE.Matrix4(), { tint: [0.78, 0.68, 0.56] });
    const tw = kind === 'weak' ? [0.98, 0.9, 0.76] : [0.92, 0.86, 0.74];
    S2.geo('sack', sackGeo(), new THREE.Matrix4(), { tint: tw });
    const rp = [];
    for (const [y, R, k] of [[1.04, 0.186, 0.66], [1.39, 0.174, 0.62]]) { const g = tor(R, 0.013, [0, y, 0], [HX, 0, 0], 5, 28); g.scale(1, 1, k); rp.push(g); }
    rp.push(tor(0.06, 0.013, [0, 1.515, 0], [HX, 0, 0], 5, 14), tube([[0.05, 1.515, 0.03], [0.07, 1.47, 0.06], [0.075, 1.41, 0.07]], 0.007, 5, 8));
    for (const sx of [-1, 1]) {
      const sl = cy(0.052, 0.24, [sx * 0.33, 1.36, 0.01], [0, 0, HX], 9); S2.geo('sack', boxUV(sl, 3), new THREE.Matrix4(), { tint: [tw[0] * 0.9, tw[1] * 0.88, tw[2] * 0.85] });
      rp.push(tor(0.055, 0.01, [sx * 0.44, 1.36, 0.01], [0, HX, 0], 5, 12), tor(0.055, 0.01, [sx * 0.23, 1.36, 0.01], [0, HX, 0], 5, 12));
      const st = []; for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, r = 0.018 + hs(i, sx) * 0.03, l = 0.07 + hs(i, sx, 2) * 0.08; st.push(rod([sx * 0.45, 1.36 + Math.sin(a) * r, 0.01 + Math.cos(a) * r], [sx * (0.45 + l), 1.36 + Math.sin(a) * r * 2.2 - l * 0.25, 0.01 + Math.cos(a) * r * 2.2], 0.004, 3)); }
      S2.geo('sack', boxUV(merge(st), 4), new THREE.Matrix4(), { tint: [1.2, 1.06, 0.6] });
    }
    S2.geo('rope', boxUV(merge(rp), 5), new THREE.Matrix4(), { tint: [0.85, 0.76, 0.6] });
    const ud = root.userData;
    if (kind === 'armored') {
      // (a cuirass of plate over the sack, a great helm on his head, its mail on his shoulders)
      S2.geo('iron', cuirassGeo(), M4(0, -0.02, 0, [1.15, 1.0, 1.25], 0, Math.PI, 0), { tint: [0.78, 0.76, 0.74] });
      const gear = {}; if (GX().foeGear) borrow(gear, GX().foeGear('helm'), [0, 1.53, 0.004], [0, 0, 0], 0.93);
      lay3(S2, sorted(gear), new THREE.Matrix4());
    }
    bake(S2, inner, true);
    if (kind === 'weak') {
      // (a ring painted on his chest in red and bone, worn; at its middle a core that glows)
      const tex = canvasTex('lobby_weakring', 256, 256, (g, w, h) => {
        const cx = w / 2, cyy = h / 2;
        for (const [r, c] of [[124, '#d6cbb0'], [104, '#7c2016'], [80, '#d6cbb0'], [58, '#7c2016']]) { g.fillStyle = c; g.beginPath(); g.arc(cx, cyy, r, 0, TAU); g.fill(); }
        weather(g, w, h, 1.1, 33);
      });
      const ring = new THREE.Mesh(decal(0.15, 1.24, 36), new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2 }));
      inner.add(ring);
      const core = new THREE.Mesh(decal(0.06, 1.24, 20), new THREE.MeshStandardMaterial({ color: 0x401008, emissive: 0xff5a20, emissiveIntensity: 1.6, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -4 }));
      core.position.z = 0.002; inner.add(core);
      ud.weakMesh = core; ud.weak = new THREE.Vector3(0, 1.24, sackZ(0, 1.24) + 0.02);
    }
    markMove(pv);
    if (form === 'fly' && GX().foeGear) {
      // (wings of leather on a frame of rods spread from his shoulders: a thing that flies, at a glance)
      const gear = {}, W2 = new G.Batch(); borrow(gear, GX().foeGear('batwing'), [0, 1.36, -0.08], [0, 0, 0], 1.25); lay3(W2, sorted(gear), new THREE.Matrix4());
      bake(W2, inner, true);
    }
    let tx = 0, tz = 0, vx = 0, vz = 0;
    const q = new THREE.Quaternion(), d = new THREE.Vector3();
    Object.assign(ud, {
      h: DUMMY.h, head: DUMMY.head, kind, pivot: pv,
      hit(dir, power) {
        if (!dir) return; d.set(dir.x || 0, 0, dir.z || 0); if (d.lengthSq() < 1e-8) return; d.normalize();
        root.getWorldQuaternion(q); d.applyQuaternion(q.invert()); d.y = 0; d.normalize();
        const k = 1.6 * clamp(power === undefined ? 1 : power, 0, 4);
        vx += d.z * k; vz -= d.x * k; ud._wake = 4;
      },
      _step(dt) {
        if (!(ud._wake > 0)) return; ud._wake -= dt;
        const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
        for (let i = 0; i < n; i++) { vx += (-70 * tx - 3.2 * vx) * h; vz += (-70 * tz - 3.2 * vz) * h; tx = clamp(tx + vx * h, -0.55, 0.55); tz = clamp(tz + vz * h, -0.55, 0.55); }
        pv.rotation.set(tx, 0, tz);
      },
      tick(dt) { ud._ext = performance.now(); ud._step(dt); },
    });
    root.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    ticking(root);
    const k = FORMS[form];
    if (k !== 1) { root.scale.setScalar(k); ud.s = k; }
    if (form === 'cart') return onCart(root);
    if (form === 'fly') return hung(root);
    return root;
  };
  // the man on a rail cart: a bed of oak planks on an iron frame, four flanged wheels, buffers at its ends (its length across the rail's
  // way: G.Lobby turns it as the man)
  function onCart(man) {
    const out = new THREE.Group(), B = new G.Batch(), C = CART, ir = [], wd = [];
    for (let i = 0; i < 4; i++) wd.push(cb(C.w, 0.05, C.l / 4 - 0.02, 0.008, 0, C.h - 0.025, -C.l / 2 + (i + 0.5) * C.l / 4));
    for (const sx of [-1, 1]) ir.push(bx(0.06, 0.12, C.l, sx * 0.36, C.h - 0.11, 0));
    for (const sz of [-1, 1]) ir.push(bx(C.w + 0.06, 0.1, 0.06, 0, C.h - 0.1, sz * (C.l / 2 - 0.02)));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { ir.push(cy(0.11, 0.05, [sx * 0.36, 0.11, sz * 0.3], [0, 0, HX], 14), cy(0.125, 0.012, [sx * 0.36 - sx * 0.025, 0.11, sz * 0.3], [0, 0, HX], 14), cy(0.03, 0.08, [sx * 0.33, 0.11, sz * 0.3], [0, 0, HX], 8)); }
    for (const sz of [-1, 1]) ir.push(cy(0.022, C.w - 0.1, [0, 0.11, sz * 0.3], [0, 0, HX], 6));
    B.geo('woodDark', boxUV(merge(wd), 1.6), new THREE.Matrix4(), { tint: [0.62, 0.52, 0.42] });
    B.geo('iron', boxUV(merge(ir), 2), new THREE.Matrix4(), { tint: [0.4, 0.38, 0.35] });
    bake(B, out, true);
    man.position.y = C.h; out.add(man);
    out.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    out.userData = Object.assign({}, man.userData, { y0: C.h, s: 1, form: 'cart' });
    out.name = man.name + '_cart';
    return out;
  }
  // the man hung from a trolley: its wheels on the girder's lower flange (the root at the flange's underside), a plate down from them,
  // a swivel; under it the joint he swings from, a chain to the ring on his head
  function hung(man) {
    const out = new THREE.Group(), hang = new THREE.Group(), B = new G.Batch(), B2 = new G.Batch(), ir = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) ir.push(cy(0.05, 0.03, [sx * 0.16, 0.06, sz * 0.07], [HX, 0, 0], 12));
    for (const sz of [-1, 1]) ir.push(bx(0.46, 0.2, 0.014, 0, 0.02, sz * 0.105));
    ir.push(bx(0.08, 0.2, 0.22, 0, -0.1, 0), cy(0.04, 0.08, [0, -0.22, 0], null, 10));
    B.geo('iron', boxUV(merge(ir), 2), new THREE.Matrix4(), { tint: [0.44, 0.41, 0.38] });
    bake(B, out, true);
    hang.position.y = -0.26; out.add(hang);
    chainDown(B2, 0, 0, 0, 0.95, 0.04, [0.6, 0.56, 0.52]);
    B2.geo('iron', boxUV(tor(0.06, 0.014, [0, -0.98, 0], null, 6, 14), 3), new THREE.Matrix4(), { tint: [0.5, 0.47, 0.44] });
    bake(B2, hang, true);
    man.position.y = -1.0 - DUMMY.h; hang.add(man);
    out.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    out.userData = Object.assign({}, man.userData, { body: man, hang, s: 1, form: 'fly' });
    out.name = man.name + '_fly';
    return out;
  }

  // ---------------- the range's levers: lever() ----------------
  // A post of cast iron with a head of two notched quadrants; the handle (G.Lobby's: its arm turns about x at (0, 1.08, 0.12), from
  // -0.9 to 0.9) swings between them. Faces +z. userData.arm: a handle of this look, not yet added (to be used in the place of a plain
  // one: add it to the post and turn its rotation.x the same way)
  const LEVER = { y: 1.08, z: 0.12, R: 0.21 };
  LL.lever = function () {
    LL.mats();
    const root = new THREE.Group(), B = new G.Batch(), ir = [], { y: py, z: pz, R } = LEVER;
    root.name = 'lobby_lever';
    ir.push(cb(0.38, 0.045, 0.38, 0.008, 0, 0.0225, 0.03));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) ir.push(cy(0.022, 0.025, [sx * 0.14, 0.055, 0.03 + sz * 0.14], null, 6));
    ir.push(lathe([[0.0005, 0.045], [0.11, 0.045], [0.11, 0.075], [0.085, 0.11], [0.068, 0.2], [0.058, 0.72], [0.066, 0.78], [0.085, 0.84], [0.0005, 0.86]], 16));
    ir.push(cb(0.16, 0.13, 0.22, 0.015, 0, 0.92, 0.06));
    for (const sx of [-1, 1]) {
      const pts = [[0, 0]], a0 = -1.06, a1 = 1.06;
      for (let i = 0; i <= 42; i++) { const a = a0 + (a1 - a0) * i / 42, nk = Math.abs(((a + 0.9) / 0.3) - Math.round((a + 0.9) / 0.3)) * 0.3, notch = nk < 0.035 && a > -0.95 && a < 0.95; const r = notch ? R - 0.028 : R; pts.push([Math.sin(a) * r, Math.cos(a) * r]); }
      const g = ext(pts, 0.014, 0.003); g.rotateY(-HX); g.translate(sx * 0.047, py, pz); ir.push(g);
      ir.push(cy(0.036, 0.02, [sx * 0.058, py, pz], [0, 0, HX], 12));
    }
    ir.push(cy(0.014, 0.15, [0, py, pz], [0, 0, HX], 8));
    B.geo('iron', boxUV(merge(ir), 2.5), new THREE.Matrix4(), { tint: [0.4, 0.37, 0.34] });
    // (the brass plate with the notches' marks on the head's front)
    B.geo('brass', boxUV(cb(0.12, 0.07, 0.008, 0.002, 0, 0.92, 0.172), 6), new THREE.Matrix4(), { tint: [0.8, 0.66, 0.44] });
    bake(B, root, false);
    // the handle: a flat bar, a latch rod down its side, a grip of oak in a brass ferrule
    const arm = new THREE.Group(); arm.position.set(0, py, pz); arm.name = 'lobby_lever_arm';
    { const A2 = new G.Batch();
      A2.geo('iron', boxUV(merge([cb(0.026, 0.46, 0.034, 0.006, 0, 0.23, 0), rod([0.0, 0.42, 0.024], [0.0, 0.16, 0.026], 0.005, 4), cb(0.034, 0.05, 0.02, 0.004, 0, 0.43, 0.028)]), 3), new THREE.Matrix4(), { tint: [0.44, 0.42, 0.39] });
      A2.geo('brass', boxUV(cy(0.026, 0.03, [0, 0.475, 0], null, 10), 5), new THREE.Matrix4(), { tint: [0.85, 0.7, 0.46] });
      A2.geo('woodDark', boxUV(lathe([[0.0005, 0.49], [0.022, 0.49], [0.027, 0.53], [0.03, 0.6], [0.025, 0.65], [0.0005, 0.66]], 10), 4), new THREE.Matrix4(), { tint: [0.95, 0.8, 0.6] });
      bake(A2, arm, true); }
    root.userData.arm = arm; root.userData.lights = [];
    root.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    return root;
  };

  // ---------------- the banners of the difficulties cleared: banners(clears, w) ----------------
  // One cloth on each rod of the north wall for each difficulty cleared (clears: G.Run.rec(); extra, nightmare and abyss hang apart, each
  // with the highest of its own levels cleared, G.Run.look: its cloth, its crowns, the notches of its levels and the level), its name let into the iron plate under it. Called again, it puts up
  // the ones cleared since. Returns the group (w._lookBanners)
  const DIFF = { easy: { bg: '#38452f', k: 1 }, normal: { bg: '#6a5124', k: 2 }, hard: { bg: '#5a1c15', k: 3 }, extra: { bg: '#1e2738', k: 0 } };
  const xlook = (lv) => (G.Run && G.Run.look ? G.Run.look({ id: 'extra', lv }) : null);
  // (the extra's three by R.look(d).t: the cloth, the frame, the name's colour; the abyss black over crimson, framed twice in gold)
  const XBAN = { 1: { bg: '#1d3456', fr: '#78b0f0', nm: '#b8d2f0' }, 2: { bg: '#33204e', fr: '#b48cf0', nm: '#d8c4f6' }, 3: { bg: '#0e0808', inner: '#3a0e0c', fr: '#f1c862', nm: '#f1c862' } };
  // a crown filled in gold (one for each guardian at once), its foot at (x, y), w wide
  const crownAt = (g, x, y, w) => {
    const h = w * 0.62;
    g.save(); g.beginPath();
    g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y - h * 0.28);
    g.lineTo(x + w * 1.02, y - h); g.lineTo(x + w * 0.74, y - h * 0.5); g.lineTo(x + w * 0.5, y - h * 1.08); g.lineTo(x + w * 0.26, y - h * 0.5); g.lineTo(x - w * 0.02, y - h);
    g.lineTo(x, y - h * 0.28); g.closePath();
    const gr = g.createLinearGradient(0, y - h, 0, y); gr.addColorStop(0, '#fbe6a2'); gr.addColorStop(0.55, '#e0b452'); gr.addColorStop(1, '#9a7428');
    g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 4; g.shadowOffsetY = 2; g.fillStyle = gr; g.fill();
    g.shadowColor = 'transparent'; g.lineWidth = 1.5; g.strokeStyle = '#5a4316'; g.stroke();
    g.fillStyle = 'rgba(40,24,6,0.55)'; g.fillRect(x + w * 0.08, y - h * 0.2, w * 0.84, h * 0.08);
    g.restore();
  };
  const bannerTex = (id, lv) => canvasTex('lobby_ban2_' + id + (lv || ''), 256, 448, (g, w, h) => {
    const D = DIFF[id], gold = '#a8894c', xl = id === 'extra' ? xlook(lv) : null, xb = xl ? XBAN[xl.t] : null;
    g.fillStyle = (xb && xb.bg) || D.bg; g.fillRect(0, 0, w, h);
    if (xb && xb.inner) { const gr = g.createLinearGradient(0, 30, 0, h - 60); gr.addColorStop(0, xb.inner); gr.addColorStop(0.6, '#1a0706'); gr.addColorStop(1, '#0e0808'); g.fillStyle = gr; g.fillRect(30, 26, w - 60, h - 112); }
    // (the weave and the fading: darker toward the hem and the edges)
    for (let y = 0; y < h; y += 3) { g.fillStyle = 'rgba(0,0,0,' + (0.03 + hs(y, 1) * 0.05) + ')'; g.fillRect(0, y, w, 1); }
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(0.15, 'rgba(0,0,0,0)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.1)'); gr.addColorStop(1, 'rgba(0,0,0,0.5)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const fr = (xb && xb.fr) || gold;
    g.strokeStyle = fr; g.lineWidth = 6; g.strokeRect(14, 10, w - 28, h - 60);
    g.lineWidth = 2; g.strokeRect(24, 20, w - 48, h - 80);
    if (xl && xl.t === 3) { g.strokeStyle = xl.col; g.lineWidth = 2; g.strokeRect(31, 27, w - 62, h - 94); }
    // (the name across its head)
    g.fillStyle = (xb && xb.nm) || gold; g.font = FONT(xl ? 36 : 34, 800); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(xl ? xl.name : G.Run && G.Run.DIFFS && G.Run.DIFFS[id] ? G.Run.DIFFS[id].name : id, w / 2, 62);
    g.fillStyle = fr; g.fillRect(48, 92, w - 96, 3);
    // (the device: chevrons pointing down, one for each step deeper - the same as on the stele)
    g.strokeStyle = gold; g.lineWidth = 16; g.lineCap = 'butt'; g.lineJoin = 'miter';
    if (D.k) for (let i = 0; i < D.k; i++) { const y = 160 + i * 58 - (D.k - 1) * 16; g.beginPath(); g.moveTo(w / 2 - 62, y - 26); g.lineTo(w / 2, y + 26); g.lineTo(w / 2 + 62, y - 26); g.stroke(); }
    else if (xl) {
      // (the crowns: one for each guardian at once; under them the notches of its levels, those reached lit, and the level; the
      // abyss: its one tall notch, gold in red)
      const cs = 48, gap = 8, cx0 = w / 2 - (xl.crowns * cs + (xl.crowns - 1) * gap) / 2;
      for (let i = 0; i < xl.crowns; i++) crownAt(g, cx0 + i * (cs + gap), 150, cs);
      if (xl.n) {
        for (let i = 0; i < 5; i++) {
          const x = w / 2 - 2 * 28 - 6 + i * 28, on = i < xl.n;
          g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x - 1, 170, 14, 96);
          g.save(); if (on) { g.shadowColor = xl.col; g.shadowBlur = 10; } g.fillStyle = on ? xl.col2 : 'rgba(168,137,76,0.22)'; g.fillRect(x + 1, 172, 10, 92); g.restore();
        }
        g.fillStyle = xb.nm; g.font = FONT(64, 800); g.fillText(String(xl.n), w / 2, 312);
      } else {
        g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(w / 2 - 15, 172, 30, 156);
        g.save(); g.shadowColor = xl.col; g.shadowBlur = 14; g.fillStyle = xl.col; g.fillRect(w / 2 - 12, 174, 24, 152); g.restore();
        g.fillStyle = xl.col2; g.fillRect(w / 2 - 5, 178, 10, 144);
      }
    }
    weather(g, w, h, 0.9, (D.k + 3) * 7 + (lv || 0));
  });
  const plateTex = (id, lv) => canvasTex('lobby_banplate_' + id + (lv || ''), 256, 72, (g, w, h) => {
    g.fillStyle = '#2c2925'; g.fillRect(0, 0, w, h);
    const nm = id === 'extra' && xlook(lv) ? xlook(lv).label : G.Run && G.Run.DIFFS && G.Run.DIFFS[id] ? G.Run.DIFFS[id].name : id;
    g.font = FONT(38, 800); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillText(nm, w / 2 + 1.5, h / 2 + 2.5);
    g.fillStyle = '#b89a5c'; g.fillText(nm, w / 2, h / 2 + 1);
    weather(g, w, h, 0.35, 5);
  });
  LL.banners = function (clears, w) {
    w = w || G.world; if (!w || !w.group) return null;
    const A = LL._A || lay(), z0 = A.hall.z0;
    if (!clears) { try { clears = G.Run && G.Run.rec ? G.Run.rec() : {}; } catch (e) { clears = {}; } }
    clears = clears || {};
    // (a difficulty counts as cleared when a harder one is: runplan.js R.clearView fills in the ones below)
    if (G.Run && G.Run.clearView) { const v = G.Run.clearView(clears); clears = {}; for (const k in v) clears[k] = 1; }
    if (w._lookBanners) { const o = w._lookBanners; if (o.parent) o.parent.remove(o); w.animated = (w.animated || []).filter((a) => !o.userData.cloth.includes(a.m)); }
    const grp = new THREE.Group(); grp.name = 'lobby_banners'; grp.position.set(A.ox, 0, A.oz); grp.userData.cloth = [];
    let ex = 0; for (let n = 1; n <= ((G.Run && G.Run.XMAX) || 11); n++) if (clears['extra' + n]) ex = n;
    const pg = G.GFX && G.GFX.propGeo ? G.GFX.propGeo('banner') : null;
    const hung = ['easy', 'normal', 'hard'].map((id) => (clears[id] ? [id, 0] : null));
    for (const [from, to] of [[1, 5], [6, 10], [11, 99]]) hung.push(ex >= from ? ['extra', Math.min(ex, to)] : null);
    hung.forEach((f, i) => {
      if (!f) return; const id = f[0], lv = f[1];
      const x = BAN.xs[i], geo = pg ? pg[0].g : new THREE.PlaneGeometry(1.1, 1, 1, 8).translate(0, -0.5, 0);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: bannerTex(id, lv), roughness: 0.96, side: THREE.DoubleSide }));
      // (the abyss's hangs longer, down to its plate, and a little wider: the top of the wall)
      const top = id === 'extra' && G.Run && lv >= (G.Run.XMAX || 11);
      m.position.set(x, BAN.y - 0.03, z0 + 0.2); m.scale.y = top ? BAN.len * 1.12 : BAN.len; if (top) m.scale.x = 1.1; m.castShadow = true; m.receiveShadow = true; m.userData.noAudit = true; m.userData.ll = 1;
      grp.add(m); grp.userData.cloth.push(m);
      (w.animated || (w.animated = [])).push({ kind: 'banner', m, ph: i * 2.3 });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.19), new THREE.MeshStandardMaterial({ map: plateTex(id, lv), roughness: 0.6, metalness: 0.5 }));
      p.position.set(x, 1.98, z0 + 0.027); p.userData.ll = 1; grp.add(p);
    });
    w.group.add(grp); w._lookBanners = grp;
    return grp;
  };

  // ---------------- lights, the ticker, the sounds ----------------
  // attach(w, obj): obj's userData.lights lit in w where obj now stands (once; those carried by what moves are kept in userData.srcs)
  LL.attach = function (w, obj) {
    const ud = obj && obj.userData; if (!w || !ud || ud._lit === w) return obj;
    ud._lit = w; obj.updateWorldMatrix(true, false);
    const v = new THREE.Vector3(); ud.srcs = [];
    for (const l of ud.lights || []) {
      v.set(l.p[0], l.p[1], l.p[2]); obj.localToWorld(v);
      w.addLight(v.x, v.y, v.z, Object.assign({}, l.o));
      ud.srcs.push({ move: !!l.move, src: w.lightSources[w.lightSources.length - 1], y0: v.y });
    }
    return obj;
  };
  // ---------------- the light the lamps throw, where the few lights lit cannot reach ----------------
  // Only a few of the place's lamps are lit at once (world.js LightPool: 8 at most, the nearest over their prio); the others would leave
  // their corners black. Each lamp marked card lays a soft pool of its light on the floor under it and on the wall it stands by (within
  // 2.6 m), drawn over what is there and multiplying it (the colour under it times 1 + the pool's): the stone keeps its grain, and what
  // stands before the pool is not lightened - it stands dark against it. While the lamp's own light is lit its pools give way to it
  // (lampFx, each frame, by that light's fade). A lamp marked halo has a faint glow round its flame, seen as a lamp across the hall.
  let GLOW = null;
  const glowTex = () => {
    if (GLOW) return GLOW;
    const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), d = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = Math.hypot(x - (N - 1) / 2, y - (N - 1) / 2) / ((N - 1) / 2), v = r >= 1 ? 0 : Math.pow(1 - r * r, 2.2) * (1 - 0.35 * r), i = (y * N + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.round(v * 255); d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0); GLOW = new THREE.CanvasTexture(c); return GLOW;
  };
  const CARD_COL = new THREE.Color(1.0, 0.6, 0.3);
  const cardMat = () => new THREE.MeshBasicMaterial({ map: glowTex(), color: CARD_COL.clone(), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  function lampCards(w, grp) {
    const A = LL._A || lay(), H = A.hall, X0 = H.x0 + A.ox, X1 = H.x1 + A.ox, Z0 = H.z0 + A.oz, Z1 = H.z1 + A.oz, R = A.range, lf = A.lift;
    const out = (w._lampCards = w._lampCards || []);
    const plane = once('cardplane', () => { const g = new THREE.PlaneGeometry(1, 1); g.userData.shared = true; return g; });
    const card = (ent, k, at, ry, rx, sx, sy) => { const m = new THREE.Mesh(plane, cardMat()); m.position.copy(at); m.rotation.set(rx || 0, ry || 0, 0, 'YXZ'); m.scale.set(sx, sy, 1); m.renderOrder = 2; m.userData.ll = 1; m.userData.k = k; m.name = 'lobby_lamp_pool'; grp.add(m); ent.m.push(m); };
    for (const s of w.lightSources) {
      if (s._lamp) continue;
      const p = s.pos;
      if (s.halo) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0xffb468, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
        sp.scale.set(s.halo, s.halo, 1); sp.position.copy(p); sp.renderOrder = 3; grp.add(sp);
      }
      if (!s.card) continue;
      const ent = (s._lamp = { s, m: [], k: clamp((s.intensity || 6) / 7, 0.55, 1.3) }); out.push(ent);
      const rr = clamp((s.range || 9) * 0.3, 1.7, 3.4);
      // (on the floor under it: wider the higher it hangs, weaker too)
      { const r = rr * (1 + Math.max(0, p.y - 2.5) * 0.18); card(ent, clamp(1.5 - p.y / 4, 0.45, 1.1), new THREE.Vector3(p.x, 0.012, p.z), 0, -HX, r * 2, r * 2); }
      // (on the wall beside it, in the hall: not across the shaft's mouth, nor the range's; set a little off the wall, so that what
      // hangs on it and the plinth at its foot are lightened with it)
      if (!(p.x > X0 - 0.3 && p.x < X1 + 0.3 && p.z > Z0 - 0.3 && p.z < Z1 + 0.3)) continue;
      const [d, side] = [[p.x - X0, 'x0'], [X1 - p.x, 'x1'], [p.z - Z0, 'z0'], [Z1 - p.z, 'z1']].sort((a, b) => a[0] - b[0])[0], lx = p.x - A.ox, lz = p.z - A.oz;
      if (d > 2.6 || (side === 'z0' && Math.abs(lx - lf.x) < lf.w / 2 + 0.2) || (side === 'x1' && lz > R.gz0 - 0.2 && lz < R.gz1 + 0.2)) continue;
      const off = 0.32, r = rr * 1.05, y = p.y - 0.25, k = clamp(1.25 - d / 2.4, 0.35, 1.1);
      if (side === 'x0') card(ent, k, new THREE.Vector3(X0 + off, y, p.z), HX, 0, r * 2, r * 1.8);
      else if (side === 'x1') card(ent, k, new THREE.Vector3(X1 - off, y, p.z), -HX, 0, r * 2, r * 1.8);
      else if (side === 'z0') card(ent, k, new THREE.Vector3(p.x, y, Z0 + off), 0, 0, r * 2, r * 1.8);
      else card(ent, k, new THREE.Vector3(p.x, y, Z1 - off), Math.PI, 0, r * 2, r * 1.8);
    }
  }
  // each frame: a lamp's pools as strong as its own light is not
  function lampFx(w) {
    const L = w._lampCards; if (!L || !L.length) return;
    const lit = G.LightPool && G.LightPool.lights;
    for (const e of L) {
      let f = 0; if (lit) for (const l of lit) if (l.visible && l.userData.src === e.s) { f = l.userData.fade || 0; break; }
      const k = e.k * (1 - f) * (e.s.on === false ? 0 : 1);
      if (e.last !== undefined && Math.abs(e.last - k) < 0.004) continue;
      e.last = k;
      for (const m of e.m) { m.material.color.copy(CARD_COL).multiplyScalar(k * m.userData.k); m.visible = k * m.userData.k > 0.01; }
    }
  }
  // ---------------- the stations' names (LL.noLabels: G.Lobby hangs none of its own) ----------------
  // Over each station its icon and name on a dark plate edged in old gold, turned to you and kept the same size on the screen from
  // across the hall as from a few steps (never smaller in the hall than LABEL.min); within LABEL.near, where the prompt to use the
  // station comes up and says the same, it is gone (the two stood one behind the other); while a pillar or a wall stands between it and
  // you it fades out (drawn over the place, it would show through them). y: the height of its middle; out: how far before the station
  LL.noLabels = true;
  const LABEL = { near: 3.9, fade: 1.5, k: 0.046, min: 0.36, y: { stele: 3.5, armory: 5.45, merit: 3.3, codex: 3.1, training: 3.45, bell: 4.2 }, out: { armory: 0.9, merit: 0.8, codex: 0.8, training: 1.0 } };
  const LFONT = (px) => '700 ' + px + 'px "Shippori Mincho","Noto Serif JP","Yu Mincho","Hiragino Mincho ProN",serif';
  // The sign's mark: the same line drawing as the hall's row of menus (js/lobby_bar.js G.Lobby.ICON) - an id with none of its own borrows
  // one (ICON_AS) - drawn in the plate's gold over a dark edge, its lines thicker than on the screen so that it reads across the hall.
  // The picture loads after the plate is first written: the plate is written again with it (done(): the texture told)
  const ICON_AS = { guide: 'training' };
  const ICON_IMG = {};
  function iconImg(id, done) {
    const I = G.Lobby && G.Lobby.ICON, src = I && (I[id] || I[ICON_AS[id]]); if (!src) return null;
    let e = ICON_IMG[id];
    if (!e) {
      const inner = src.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
      const css = '.o{fill:none;stroke:#080604;stroke-width:3.9;stroke-linecap:round;stroke-linejoin:round}.o .f{fill:#080604}' +
        '.i{fill:none;stroke:#efdcaa;stroke-width:2.15;stroke-linecap:round;stroke-linejoin:round}.i .f{fill:#efdcaa;stroke:none}';
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 28 28" width="168" height="168"><style>${css}</style><g class="o">${inner}</g><g class="i">${inner}</g></svg>`;
      const im = new Image(); e = ICON_IMG[id] = { im, ok: false, wait: [] };
      im.onload = () => { e.ok = true; for (const f of e.wait.splice(0)) f(); };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
    if (!e.ok && done) e.wait.push(done);
    return e;
  }
  function drawLabel(c, id, name, done) {
    const g = c.getContext('2d'), W = c.width, H = c.height; g.clearRect(0, 0, W, H);
    const ic = iconImg(id, done ? () => { drawLabel(c, id, name); done(); } : null), IS = ic ? 132 : 0, GAP = ic ? 14 : 0;
    g.font = LFONT(92); const nw = g.measureText(name).width, tw = IS + GAP + nw, pw = Math.min(W - 16, tw + 110), x0 = (W - pw) / 2;
    const rr = (x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
    c._k = pw / W; // (how much of the picture's width the plate takes)
    rr(x0, 10, pw, H - 20, 30); const gr = g.createLinearGradient(0, 10, 0, H - 10); gr.addColorStop(0, 'rgba(34,27,20,0.9)'); gr.addColorStop(1, 'rgba(9,7,5,0.92)'); g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(190,158,94,0.9)'; g.lineWidth = 3.5; g.stroke();
    rr(x0 + 9, 19, pw - 18, H - 38, 22); g.strokeStyle = 'rgba(190,158,94,0.32)'; g.lineWidth = 1.5; g.stroke();
    const tx = (W - tw) / 2;
    if (ic && ic.ok) g.drawImage(ic.im, tx - 6, H / 2 - IS / 2 - 4, IS, IS);
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(8,6,4,0.95)'; g.lineWidth = 9; g.fillStyle = '#efdcaa';
    g.strokeText(name, tx + IS + GAP, H / 2 + 4); g.fillText(name, tx + IS + GAP, H / 2 + 4);
  }
  function stationLabels(w, grp) {
    const A = LL._A || lay(), S = (G.Lobby && G.Lobby.LAYOUT && G.Lobby.LAYOUT.stations) || {}, have = (w.lobbyRefs && w.lobbyRefs.stations) || w.lobbyLookStations || {};
    const out = (w._lookLabels = []);
    for (const id in S) {
      const s = S[id]; if (!have[id] || !s.name) continue;
      const c = document.createElement('canvas'); c.width = 1024; c.height = 192;
      let tex = null; drawLabel(c, id, s.name, () => { if (tex) tex.needsUpdate = true; });
      tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.userData.own = true; tex.userData.sign = 2; // (goes under a whole screen: nuisigns.js)
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, opacity: 0 }));
      const f = FACE[s.face] || 0, o = LABEL.out[id] || 0;
      sp.position.set(s.x + A.ox + Math.sin(f) * o, LABEL.y[id] || (s.h || 2) + 0.8, s.z + A.oz + Math.cos(f) * o);
      sp.renderOrder = 20; sp.visible = false; sp.name = 'lobby_label_' + id; sp.userData = { id, c, tex, name: s.name, vis: 1, t: 0 };
      grp.add(sp); out.push(sp);
    }
    // (the hall's serif may come after the hall is built: the plates written again once it is in)
    if (document.fonts && document.fonts.load) document.fonts.load(LFONT(92)).then(() => { for (const sp of out) { drawLabel(sp.userData.c, sp.userData.id, sp.userData.name); sp.userData.tex.needsUpdate = true; } }).catch(() => {});
  }
  const lv = new THREE.Vector3();
  // (LL.keepOff() -> a box on the screen, in px, or null: a name that would come under it fades out - the room's panel, js/coop/nuiroom.js)
  const lq = new THREE.Vector3();
  function under(sp, h, box) {
    const cam = G.camera; if (!cam || !cam.isCamera) return false;
    const z = -lq.copy(sp.position).applyMatrix4(cam.matrixWorldInverse).z; if (z < 0.1) return false; lq.copy(sp.position).project(cam);
    const x = (lq.x + 1) / 2 * innerWidth, y = (1 - lq.y) / 2 * innerHeight, hh = h / (2 * z * Math.tan(cam.fov * Math.PI / 360)) * innerHeight / 2, hw = hh * 1024 / 192 * (sp.userData.c._k || 1), m = innerHeight * 0.028;
    return x + hw > box.left - m && x - hw < box.right + m && y + hh > box.top - m && y - hh < box.bottom + m;
  }
  function labelsFx(w, cp, d) {
    const L = w._lookLabels; if (!L || !L.length) return;
    const P = G.player, eye = P && P.pos ? lv.set(P.pos.x, P.pos.y + 1.6, P.pos.z) : cp;
    // (a phone's screen is low: its signs a third larger, to be read from as far)
    const K = document.documentElement.classList.contains('m') ? LABEL.k * 1.35 : LABEL.k;
    // (behind the title and behind a screen of the new parts - ui.js nu-up, js/coop/nuiroom.js nr-up - the hall is a backdrop: no names over
    // its stations)
    const ttl = !!(G.game && G.game.state === 'title') || /\bn[ur]-up\b/.test(document.documentElement.className), box = LL.keepOff && !ttl ? LL.keepOff() : null;
    // (a phone's middle is small: while the place's own name is written there, the signs and the lift's plate go faint behind it)
    let nk = 1;
    if (G.SP) { nk = w._nameK = clamp((w._nameK === undefined ? 1 : w._nameK) + (G.ui.bannerOn() ? -1 : 1) * d * 4, 0.1, 1); const sg = w.lobbyRefs && w.lobbyRefs.sign; if (sg && sg.m) sg.m.material.opacity = nk; }
    for (const sp of L) {
      const u = sp.userData, dd = sp.position.distanceTo(cp);
      u.t -= d; if (u.t <= 0) { u.t = 0.2 + Math.random() * 0.05; u.see = w.los ? w.los(eye, sp.position) : true; }
      const h = Math.max(LABEL.min, dd * K);
      u.vis = ttl ? 0 : clamp(u.vis + (u.see && !(box && under(sp, h, box)) ? 1 : -1) * d * 4, 0, 1);
      const k = clamp((dd - LABEL.near) / LABEL.fade, 0, 1) * u.vis * nk;
      sp.material.opacity = k; sp.visible = k > 0.01; sp.scale.set(h * 1024 / 192, h, 1);
    }
  }
  // what moves by itself (the bell, the dummies): stepped by the ticker unless its own tick(dt) was called lately
  const TICK = new Set();
  function ticking(o) { o.userData._born = performance.now(); TICK.add(o); return o; }
  // (the hall w is left, lobby.js L.left: what of it moved by itself and its range's lights let go - through them the whole hall stayed
  // in memory for the run. The next hall may stand already, not shown yet: its own are kept)
  LL.leave = function (w) {
    for (const o of TICK) for (let p = o; p; p = p.parent) if (p === w.group) { TICK.delete(o); break; }
    if (w._lookRange && LL._rangeLights === w._lookRange) LL._rangeLights = null;
  };
  // (when the world is finished: the stations' lights, G.Lobby's sign onto the plate, the ticker)
  function finish(w, grp) {
    grp.traverse((o) => { const ud = o.userData; if (ud && ud.id && ud.lights && ud.lights.length) LL.attach(w, o); });
    try { lampCards(w, grp); } catch (e) { console.warn('lobby_look: no lamp pools', e); }
    try { stationLabels(w, grp); } catch (e) { console.warn('lobby_look: no names over the stations', e); }
    const A = LL._A || lay(), P = LL.plaque, sg = w.lobbyRefs && w.lobbyRefs.sign;
    if (P && sg && sg.m) { sg.m.position.set(P.x + A.ox, P.y, P.z + A.oz + 0.008); sg.m.scale.set(P.w, P.h, 1); }
    w._lookRange = LL._rangeLights || [];
    ticker(w, grp);
  }
  // an empty mesh drawn every frame (nothing of it shows): what it does is done before it is drawn
  function ticker(w, grp) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }));
    m.frustumCulled = false; m.userData.ll = 1; m.name = 'lobby_ticker';
    let last = performance.now(); const S = { wind: 1.5, creak: 3, drip: 1 };
    const fw = new THREE.Vector3(), cp = new THREE.Vector3(), tv = new THREE.Vector3();
    m.onBeforeRender = (rr, sc, cam) => {
      const now = performance.now(), dt = (now - last) / 1000; if (dt < 0.004) return; last = now;
      const d = Math.min(0.1, dt);
      for (const o of TICK) {
        const ud = o.userData; let r = o; while (r.parent) r = r.parent;
        if (r !== G.scene) { if (now - ud._born > 4000) TICK.delete(o); continue; }
        if (ud._ext && now - ud._ext < 250) continue;
        try { ud._step(d); } catch (e) { TICK.delete(o); }
      }
      const A2 = LL._A, P = G.player;
      if (A2 && P && P.pos && G.world === w) {
        // (which of the place's lights come first among the few that are lit (world.js LightPool: the nearest, over its prio): those
        // round you, then those before your eyes (the nearer the middle of the view, the more), those to the side less, those behind you
        // hardly at all - a lamp at your back lights nothing you see; the range's lamps while you are in it, and not in the hall;
        // the shaft's strong lights are put first only while they can be seen - behind you they would take the lights from what you face;
        // a light marked far (the shaft's second, the cage's lanterns) gives way beyond that distance: the shaft's first stands for it)
        const inR = P.pos.x - A2.ox > A2.hall.x1 + 0.2;
        if (cam && cam.isCamera) { cam.getWorldDirection(fw); cp.setFromMatrixPosition(cam.matrixWorld); } else { fw.set(0, 0, 0); cp.copy(P.pos); }
        for (const s of w.lightSources) {
          if (s._p0 === undefined) s._p0 = s.prio || 1;
          tv.copy(s.pos).sub(cp); const dd = tv.length(), a = dd > 1e-3 ? tv.dot(fw) / dd : 1;
          let p0 = s._range ? (inR ? 40 : 0.6) : s._p0;
          if (s.far && dd > s.far) p0 = Math.min(p0, 0.7);
          s.prio = dd < 3 ? p0 * 1.6 : a > 0.55 ? p0 * 1.6 : a > 0.25 ? p0 * 1.25 : a > -0.2 ? p0 * 0.8 : Math.min(p0, 1.5) * 0.1;
        }
        lampFx(w); labelsFx(w, cp, d);
        try { motes(A2, P, d); } catch (e) { /* no dust */ }
      }
      if (G.world === w && G.game && G.game.state === 'playing') { try { sounds(d, S); } catch (e) { /* the place stays quiet */ } }
    };
    grp.add(m); w.lobbyTicker = m;
  }
  // dust in the cold light that falls down the shaft, carried up by its draught
  function motes(A, P, d) {
    const fx = G.fx && G.fx.norm, Lf = A.lift, x0 = Lf.x + A.ox, z0 = Lf.z + A.oz; if (!fx) return;
    if (Math.hypot(P.pos.x - x0, P.pos.z - z0) > 26) return;
    for (let n = d * 8; n > 0; n -= 1) {
      if (n < 1 && Math.random() > n) break;
      fx.spawn(x0 + (Math.random() - 0.5) * 2.4, 0.4 + Math.random() * 7.5, z0 + 0.3 + (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 0.05, 0.05 + Math.random() * 0.08, (Math.random() - 0.5) * 0.05, 7, 0.02, 0.02, 0.72, 0.8, 0.95, 0.5, 0, 0);
    }
  }
  // the place's own sounds (audio.js): the draught up the shaft (louder the nearer), a rope or chain creaking now and then, drips
  function sounds(d, S) {
    const A = LL._A, P = G.player, sf = G.sfx; if (!A || !P || !P.pos || !sf) return;
    const ox = A.ox, oz = A.oz, px = P.pos.x - ox, pz = P.pos.z - oz, Lf = A.lift, dl = Math.hypot(px - Lf.x, pz - Lf.z);
    S.wind -= d;
    if (S.wind <= 0) { S.wind = 2.6 + Math.random() * 3; if (dl < 36 && sf.shaftWind) sf.shaftWind({ x: Lf.x + ox, y: 2.5 + Math.random() * 5, z: Lf.z + oz }, Math.max(0.2, 1 - dl / 36)); }
    S.creak -= d;
    if (S.creak <= 0) {
      S.creak = 4 + Math.random() * 7; const W = winchGeom(A);
      const cz = CROSS(A), at = [[Lf.x, 3.8, Lf.z, 'chain'], [Lf.x + W.C.x, W.C.y, Lf.z + W.C.z, 'rope'], [0, 6.4, cz[Math.floor(Math.random() * cz.length)], 'chain'], [Lf.x + W.D.x, 1.2, Lf.z + W.D.z, 'rope']][Math.floor(Math.random() * 4)];
      if (sf.lobbyCreak && Math.hypot(px - at[0], pz - at[2]) < 30) sf.lobbyCreak({ x: at[0] + ox, y: at[1], z: at[2] + oz }, at[3]);
    }
    S.drip -= d;
    if (S.drip <= 0) {
      S.drip = 1.4 + Math.random() * 3.2; const a = Math.random() * TAU, r = 3 + Math.random() * 8, H = A.hall;
      const x = clamp(px + Math.cos(a) * r, H.x0 + 0.5, H.x1 - 0.5), z = clamp(pz + Math.sin(a) * r, H.z0 + 0.5, H.z1 - 0.5);
      if (sf.drip) sf.drip({ x: x + ox, y: 0.05, z: z + oz });
    }
  }

  // ---------------- every station set out (for preview, or for whoever wants them as they are laid out) ----------------
  // stations(w, L): each station of the layout at its place, turned to face where it is used from, its lights lit; the levers of the
  // range, with their handles. Returns { id: object }
  LL.stations = function (w, L) {
    const A = lay(L), out = {};
    for (const id of ['stele', 'armory', 'merit', 'codex', 'training', 'bell']) {
      const o = LL.station(id); if (!o) continue; const p = A.st[id];
      o.position.set(p[0] + A.ox, 0, p[1] + A.oz); o.rotation.y = A.face[id]; w.group.add(o); LL.attach(w, o); out[id] = o;
    }
    for (const v of A.range.levers) { const o = LL.lever(); o.position.set(v.x + A.ox, 0, v.z + A.oz); o.rotation.y = v.ry; o.add(o.userData.arm); w.group.add(o); out['lever_' + v.id] = o; }
    w.lobbyLookStations = out;
    return out;
  };
  // solids(L): where what is drawn here would want a collider ([x0, y0, z0, x1, y1, z1, name], in the layout's frame, before the origin):
  // the pillars, each station's footprint as it is drawn (turned as placed), the winch, the stores and the benches, the berms and the
  // backstop of the range, what stands out of the walls. G.Lobby lays the colliders (from these, when this file draws the hall)
  const FOOT = {
    // (about each station's foot, its front to +z, before it is turned: [x0, z0, x1, z1, height, from the height (0 when left out)])
    // the stele: its plinth, the stone, the brazier at its corner
    stele: [[-1.0, -0.72, 1.0, 0.72, 0.38], [-0.7, -0.36, 0.7, 0.36, 3.0], [-1.5, 0.68, -0.7, 1.32, 1.2]],
    // the class stands: the stands on their dais with what leans on them, the dais before them, the alcove's piers and its lintel
    armory: [[-4.32, -1.5, 4.32, -0.3, 2.05], [-4.37, -1.5, 4.37, -0.1, 0.16], [-4.93, -1.5, -4.31, -0.84, 4.9], [4.31, -1.5, 4.93, -0.84, 4.9], [-4.97, -1.5, 4.97, -0.86, 4.9, 4.3]],
    // the merit table: the desk, the stool before it
    merit: [[-0.85, -0.45, 0.8, 0.4, 1.4], [-1.15, -0.35, -0.7, 0.1, 0.6]],
    // the codex: the lectern, the candle on its stand beside it, the shelves against the wall
    codex: [[-0.5, -0.4, 0.5, 0.3, 1.4], [-1.0, 0.12, -0.8, 0.32, 1.85], [-1.0, -1.5, 1.0, -1.0, 2.4]],
    // the bell: its two posts on their footings, the beam over them, the bell (you can walk between the posts, under it)
    // the guide's board: its posts and the board, the roof over them (from the wall's face out into the hall)
    training: [[-1.36, 0, 1.36, 0.5, 2.9]],
    bell: [[-1.37, -0.22, -0.93, 0.22, 3.56], [0.93, -0.22, 1.37, 0.22, 3.56], [-0.93, -0.17, 0.93, 0.17, 3.56, 3.24], [-0.42, -0.42, 0.42, 0.42, 3.24, 2.15]],
    lever: [[-0.2, -0.17, 0.2, 0.23, 1.15]],
  };
  LL.solids = function (L) {
    const A = lay(L), out = [], H = A.hall, R = A.range;
    const turned = (x, z, ry, f, name) => { const c = Math.cos(ry), s = Math.sin(ry), xs = [], zs = []; for (const [u, v] of [[f[0], f[1]], [f[2], f[1]], [f[0], f[3]], [f[2], f[3]]]) { xs.push(x + u * c + v * s); zs.push(z - u * s + v * c); } out.push([Math.min(...xs), f[5] || 0, Math.min(...zs), Math.max(...xs), f[4], Math.max(...zs), name].map((q) => (typeof q === 'number' ? Math.round(q * 100) / 100 : q))); };
    for (const [x, z] of A.pillars) turned(x, z, 0, [-A.pillarS / 2, -A.pillarS / 2, A.pillarS / 2, A.pillarS / 2, H.h], 'pillar');
    for (const id in FOOT) if (A.st[id]) for (const f of FOOT[id]) turned(A.st[id][0], A.st[id][1], A.face[id], f, id);
    for (const v of R.levers) turned(v.x, v.z, v.ry, FOOT.lever[0], 'lever_' + v.id);
    // (the winch stands at a slant, in its own frame (u along the drum, v across): its frame and drum, the sill and the feet under all,
    // the crank at the one end. Each piece is cut into squares and each square's box set in the hall, so that none stands far out of it)
    { const W = winchGeom(A), wx = A.lift.x + W.D.x, wz = A.lift.z + W.D.z;
      for (const f of [[-1.0, -0.65, 1.25, 0.75, 2.6], [-1.7, -0.8, 1.65, 1.0, 0.6], [-1.7, -0.65, -1.35, 0.05, 1.8]]) {
        const nu = Math.ceil((f[2] - f[0]) / 0.35 - 1e-6), nv = Math.ceil((f[3] - f[1]) / 0.35 - 1e-6);
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) turned(wx, wz, W.ang, [f[0] + (f[2] - f[0]) * i / nu, f[1] + (f[3] - f[1]) * j / nv, f[0] + (f[2] - f[0]) * (i + 1) / nu, f[1] + (f[3] - f[1]) * (j + 1) / nv, f[4]], 'winch');
      } }
    const ne = [H.x1 - 15, H.z0 + 12], sw = SW(A);
    for (const b of [[13.4, -11.75, 14.5, -10.6, 1.75, 'crates'], [12.4, -11.85, 13.35, -10.85, 1.0, 'crates'], [13.1, -10.3, 14.7, -9.0, 0.95, 'barrels']]) out.push([b[0] + ne[0], 0, b[1] + ne[1], b[2] + ne[0], b[4], b[3] + ne[1], b[5]]);
    out.push([-13.62 + sw[0], 0, 10.95 + sw[1], -12.78 + sw[0], 0.75, 11.78 + sw[1], 'crate']);
    out.push([-4.75, 0, H.z1 - 0.7, -3.65, 0.5, H.z1 - 0.15, 'bench'], [3.72, 0, H.z1 - 0.82, 4.38, 0.85, H.z1 - 0.12, 'barrel']);
    // the sandbags in the south-west corner, course by course (each shorter than the one under it: buildHallThings)
    for (let c = 0; c < 4; c++) { const zc = 10.0 + (c % 2) * 0.1 + sw[1], hz = (3 - c) / 2 * 0.62 + 0.3; out.push([-14.95 + sw[0], c * 0.19, zc - hz, -13.75 + c * 0.04 + sw[0], c < 3 ? (c + 1) * 0.19 : 0.78, zc + hz, 'sandbags']); }
    // the hall's roof: the beams along it and across it, their corbels, the posts up from the crossings
    { const RF = ROOF, xs = [...new Set(A.pillars.map((q) => q[0]))], zs = CROSS(A);
      for (const x of xs) { out.push([x - RF.w / 2, RF.y0, H.z0, x + RF.w / 2, RF.y1, H.z1, 'beam']); for (const zw of [H.z0, H.z1]) out.push([x - 0.42, RF.y0 - 0.95, Math.min(zw, zw + (zw < 0 ? 0.62 : -0.62)), x + 0.42, RF.y0, Math.max(zw, zw + (zw < 0 ? 0.62 : -0.62)), 'corbel']); }
      for (const z of zs) { out.push([H.x0, RF.y1, z - RF.w2 / 2, H.x1, RF.y2, z + RF.w2 / 2, 'beam']); for (const xw of [H.x0, H.x1]) out.push([Math.min(xw, xw + (xw < 0 ? 0.62 : -0.62)), RF.y1 - 0.95, z - 0.4, Math.max(xw, xw + (xw < 0 ? 0.62 : -0.62)), RF.y1, z + 0.4, 'corbel']); for (const x of xs) out.push([x - 0.17, RF.y2, z - 0.17, x + 0.17, H.h, z + 0.17, 'beam']); } }
    // the range: its booths, the planks lining the deck's walls, the trusses (posts, pads, tie beams), the rails' buffers and the girder,
    // the crates on the deck, the frame round the mouth on its side
    { const bo = R.booths, gx = H.x1 + 0.6, dx1 = bo.x1 + 0.5, TIE = rangeTie(R), lt = R.gh - 0.4;
      for (const [z0, z1] of bo.at) out.push([bo.x0 - 0.08, 0, z0, bo.x1 + 0.08, bo.h, z1, 'booth']);
      for (const z of bo.walls) out.push([bo.wx0 - 0.05, 0, z - 0.06, bo.wx1 + 0.05, bo.wh, z + 0.06, 'screen']);
      const ra = R.rack;
      out.push([gx, 0, R.z0, dx1 - 0.3, 2.86, R.z0 + 0.12, 'booth'], [gx, 0, R.z1 - 0.12, ra.ox0 - 0.36, 2.86, R.z1, 'booth'], [ra.ox1 + 0.36, 0, R.z1 - 0.12, dx1 - 0.3, 2.86, R.z1, 'booth']);
      // (the rack: the quoins of its way in, standing out of the wall's face; the upright rack, the bench, the crates, the shelf under the wall rack)
      out.push([ra.ox0 - 0.36, 0, R.z1 - 0.12, ra.ox0, ra.oh, R.z1, 'rack_jamb'], [ra.ox1, 0, R.z1 - 0.12, ra.ox1 + 0.36, ra.oh, R.z1, 'rack_jamb']);
      for (const b of RACK.solids(ra)) out.push(b);
      for (const x of R.trusses.filter((q) => q > gx + 1 && q < R.x1)) {
        for (const zp of [R.z0 + 0.16, R.z1 - 0.16]) out.push([x - 0.3, 0, zp - 0.24, x + 0.3, 0.3, zp + 0.24, 'pier'], [x - 0.16, 0.3, zp - 0.15, x + 0.16, TIE, zp + 0.15, 'truss']);
        out.push([x - 0.17, TIE, R.z0, x + 0.17, TIE + 0.4, R.z1, 'truss']);
      }
      for (const m of R.movers) {
        if (m.kind === 'slide') for (const z of [m.z0 - 0.9, m.z1 + 0.9]) { const zz = z + Math.sign(z - (m.z0 + m.z1) / 2) * 0.12; out.push([m.x - 0.5, 0, zz - 0.12, m.x + 0.5, 0.34, zz + 0.12, 'rail']); }
        else if (m.kind === 'come') for (const x of [Math.max(m.x0, m.x1) + 0.9, Math.min(m.x0, m.x1) - 0.9]) { const xx = x + Math.sign(x - (m.x0 + m.x1) / 2) * 0.12; out.push([xx - 0.12, 0, m.z - 0.5, xx + 0.12, 0.34, m.z + 0.5, 'rail']); }
        else if (m.kind === 'fly') out.push([Math.min(m.x0, m.x1) - 1.4, m.y, m.z - 0.1, Math.max(m.x0, m.x1) + 1.4, m.y + 0.32, m.z + 0.1, 'rail']);
      }
      out.push([gx + 0.15, 0, R.z0 + 0.2, gx + 0.95, 1.4, R.z0 + 1.0, 'range_crate'], [gx + 0.92, 0, R.z0 + 0.2, gx + 1.68, 0.7, R.z0 + 0.9, 'range_crate']);
      for (const z of [R.gz0 - 0.32, R.gz1 + 0.32]) out.push([gx, 0, z - 0.16, gx + 0.26, lt + 0.3, z + 0.16, 'range_jamb']);
      for (let i = 0; i < 4; i++) out.push([R.x1 - 0.55 - (4 - i) * 0.5, 0, R.z0 + 0.1, R.x1 - 0.55, 0.14 + i * 0.16, R.z1 - 0.1, 'backstop']); }
    // the berm behind each target that stands: its two deep courses, the shorter ones over them (buildRange)
    for (let ti = 0; ti < R.tx.length; ti++) {
      const tx = R.tx[ti], tz = R.tz[ti], big = R.forms[ti] === 'big', bx0 = Math.min(tx + (big ? 1.3 : 1.0), R.x1 - 3.4), e = big ? 0.3 : 0;
      out.push([bx0 - 0.27, 0, tz - 1.85 - e, bx0 + 0.8, 0.364, tz + 1.85 + e, 'berm'], [bx0 - 0.05, 0.364, tz - 1.65 - e, bx0 + 0.5, 0.546, tz + 1.35 + e, 'berm'], [bx0 - 0.05, 0.546, tz - 1.05 - e, bx0 + 0.5, big ? 0.93 : 0.75, tz + 1.35 + e, 'berm']);
      // (the distance board beside it, on its posts: a box round it as it is turned)
      const q = rangeBoard(R, tx, ti), c = Math.cos(q.ry), s = Math.sin(q.ry), hw = q.w / 2 + 0.06, xs = [], zs = [];
      for (const [u, v] of [[-hw, -0.16], [hw, -0.16], [-hw, 0.02], [hw, 0.02]]) { xs.push(q.x + u * c + v * s); zs.push(q.z - u * s + v * c); }
      out.push([Math.min(...xs), 0, Math.min(...zs), Math.max(...xs), q.y + q.h / 2 + 0.08, Math.max(...zs), 'range_board']);
    }
    out.push([R.x1 - 0.55, 0, R.z0, R.x1, 4.32, R.z1, 'backstop']);
    // what stands out of the walls into the hall: the buttresses, the jambs of the shaft's mouth, of the gate and of the range's mouth
    // (each to the wall's inner face, where G.Lobby's wall begins)
    for (const [k, a, wd, dp] of BUTT) {
      const p = H[k], q = k === 'z1' || k === 'x1' ? p - dp : p + dp, u0 = Math.min(p, q), u1 = Math.max(p, q);
      out.push(k[0] === 'z' ? [a - wd / 2, 0, u0, a + wd / 2, STRC - 0.06, u1, 'buttress'] : [u0, 0, a - wd / 2, u1, STRC - 0.06, a + wd / 2, 'buttress']);
    }
    const lx0 = A.lift.x - A.lift.w / 2, lx1 = A.lift.x + A.lift.w / 2;
    out.push([lx0 - 0.95, 0, H.z0, lx0, 4.6, H.z0 + 0.34, 'mouth_jamb'], [lx1, 0, H.z0, lx1 + 0.95, 4.6, H.z0 + 0.34, 'mouth_jamb']);
    out.push([-3.46, 0, H.z1 - 0.4, -2.6, 3.07, H.z1, 'gate_jamb'], [2.6, 0, H.z1 - 0.4, 3.46, 3.07, H.z1, 'gate_jamb']);
    out.push([H.x1 - 0.32, 0, R.gz0 - 0.6, H.x1, R.gh - 0.4, R.gz0, 'range_jamb'], [H.x1 - 0.32, 0, R.gz1, H.x1, R.gh - 0.4, R.gz1 + 0.6, 'range_jamb']);
    return out.map((b) => b.map((q) => (typeof q === 'number' ? Math.round(q * 100) / 100 : q)));
  };

  // ---------------- preview(): only what is drawn here, set out to walk round (for the pictures and the checks) ----------------
  // A world of its own (G.Lobby's layout when there is one, else this file's, at G.Lobby's origin), rough colliders where the walls and
  // the things stand, every station, the levers, the three kinds of target at the three places, the banners of every difficulty. You
  // stand at the entry. go(name) moves you to look at one thing (LL.VIEWS)
  LL.preview = function (o) {
    o = o || {};
    const L0 = (G.Lobby && G.Lobby.LAYOUT) || { origin: { x: 17, z: 21 } }, A = lay(L0), X = (x) => x + A.ox, Z = (z) => z + A.oz;
    const w = new G.World(80, 36, 'lobby');
    LL.build(w, L0);
    const col = (x0, y0, z0, x1, y1, z1) => w.addCollider(X(Math.min(x0, x1)), Math.min(y0, y1), Z(Math.min(z0, z1)), X(Math.max(x0, x1)), Math.max(y0, y1), Z(Math.max(z0, z1)));
    const H = A.hall, t = 0.6, lf = A.lift, R = A.range, lx0 = lf.x - lf.w / 2, lx1 = lf.x + lf.w / 2, lz0 = lf.z - lf.d / 2;
    col(H.x0 - 2, -3, lz0 - 2, R.x1 + 2, -0.4, H.z1 + 2);
    col(H.x0, -0.4, H.z0, H.x1, 0, H.z1); col(lx0, -0.4, H.z0 - t, lx1, 0, H.z0); col(lx0, -0.4, lz0, lx1, 0, H.z0 - t); col(H.x1, -0.4, R.gz0, H.x1 + t, 0, R.gz1); col(H.x1 + t, -0.4, R.z0, R.x1, 0, R.z1);
    col(H.x0 - t, 0, H.z0 - t, H.x0, H.h, H.z1 + t); col(H.x0 - t, 0, H.z1, H.x1 + t, H.h, H.z1 + t);
    col(H.x0 - t, 0, H.z0 - t, lx0, H.h, H.z0); col(lx1, 0, H.z0 - t, H.x1 + t, H.h, H.z0); col(lx0, 4.6, H.z0 - t, lx1, H.h, H.z0);
    col(H.x1, 0, H.z0 - t, H.x1 + t, H.h, R.gz0); col(H.x1, 0, R.gz1, H.x1 + t, H.h, H.z1 + t); col(H.x1, R.gh, R.gz0, H.x1 + t, H.h, R.gz1);
    col(H.x0 - t, H.h, H.z0 - t, H.x1 + t, H.h + 0.6, H.z1 + t);
    col(lx0 - t, 0, lz0 - t, lx0, 12, H.z0 - t); col(lx1, 0, lz0 - t, lx1 + t, 12, H.z0 - t); col(lx0 - t, 0, lz0 - t, lx1 + t, 12, lz0);
    col(H.x1 + t, 0, R.z0 - t, R.x1 + t, R.h, R.z0); col(H.x1 + t, 0, R.z1, R.x1 + t, R.h, R.z1 + t); col(R.x1, 0, R.z0, R.x1 + t, R.h, R.z1); col(H.x1 + t, R.h, R.z0 - t, R.x1 + t, R.h + 0.5, R.z1 + t);
    for (const b of LL.solids(L0)) col(b[0], b[1], b[2], b[3], b[4], b[5]);
    const st = LL.stations(w, L0);
    // the three kinds of target, one at each place (turned to the line, as G.Lobby turns them)
    const kinds = o.kinds || ['plain', 'armored', 'weak'];
    const dummies = R.tx.map((tx, i) => { const h = new THREE.Group(), d = LL.dummy(kinds[i % kinds.length], R.forms[i]); h.position.set(X(tx), 0, Z(R.tz[i])); h.rotation.y = -HX; h.add(d); w.group.add(h); return d; });
    for (const m of R.movers) { const h = new THREE.Group(), d = LL.dummy(kinds[0], m.kind === 'fly' ? 'fly' : 'cart'); h.position.set(X(m.kind === 'come' ? (m.x0 + m.x1) / 2 : m.kind === 'fly' ? m.x0 : m.x), m.kind === 'fly' ? m.y : 0, Z(m.kind === 'slide' ? (m.z0 + m.z1) / 2 : m.z)); h.rotation.y = -HX; h.add(d); w.group.add(h); dummies.push(d); }
    if (o.banners !== false) LL.banners(o.clears || { easy: 1, normal: 1, hard: 1, extra7: 1 }, w);
    if (o.signs !== false) previewSigns(w, A);
    const en = A.entry; w.spawn = { x: X(en[0]), y: 0, z: Z(en[1]), yaw: 0 };
    w.buildNav();
    LL._prev = { w, A, st, dummies, tmp: null };
    const LG = G.LevelGen, gen = LG.generate; LG.generate = () => w;
    try { G.game.titleWorld(false); } finally { LG.generate = gen; }
    G.game.objective = null;
    if (G.game.state !== 'playing') G.game.state = 'playing';
    G.player.spawnAt(w);
    return 'lobby preview: ' + Object.keys(st).join(',') + ' lights ' + w.lightSources.length;
  };
  // (in the preview, G.Lobby's two signs as it draws them - the difficulty over the lift, the target's board in the range - so that the
  // plate and the frame are seen with what they hold)
  function previewSigns(w, A) {
    const mk = (wm, hm, pw, ph, draw) => {
      const c = document.createElement('canvas'); c.width = pw; c.height = ph; const g = c.getContext('2d');
      g.fillStyle = 'rgba(10,8,6,0.72)'; g.beginPath(); if (g.roundRect) g.roundRect(4, 4, pw - 8, ph - 8, 18); else g.rect(4, 4, pw - 8, ph - 8); g.fill();
      g.strokeStyle = '#b89a5a'; g.globalAlpha = 0.65; g.lineWidth = 3; g.stroke(); g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle';
      const text = (s, y, size, col) => { g.font = '800 ' + size + 'px "Noto Sans JP",sans-serif'; const wd = g.measureText(s).width; if (wd > pw - 56) g.font = '800 ' + Math.floor(size * (pw - 56) / wd) + 'px "Noto Sans JP",sans-serif'; g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 10; g.fillText(s, pw / 2, y); g.shadowBlur = 0; };
      draw(text, pw, ph);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(wm, hm), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }));
      w.group.add(m); return m;
    };
    const P = LL.plaque, R = A.range, bd = R.board;
    if (P) { const m = mk(P.w, P.h, 1024, 256, (text, pw, ph) => { text('昇降機 — ノーマル', ph * 0.42, 96, '#e8c878'); text('乗って 5秒で降下　全 8 エリア', ph * 0.78, 40, '#d8c8a8'); }); m.position.set(P.x + A.ox, P.y, P.z + A.oz + 0.008); }
    { const bw = num(bd.w, 4.8), m = mk(bw, bw * 0.19, 1024, 196, (text, pw, ph) => { text('的：ふつう　強さ：エリア 1 相当（ノーマル）', ph * 0.38, 54, '#f0d890'); text('HP 1,200　—　撃つと揺れて戻る', ph * 0.74, 34, '#d8c8a8'); });
      m.position.set(num(bd.x, 31) + A.ox, num(bd.y, 4.5), num(bd.z, R.zm) + A.oz); m.rotation.y = -HX; }
  }
  // the places to look from: [x, z, eye height over the floor (a hidden floor is put under you when it is more than standing), the
  // point looked at x, y, z] in the layout's frame (functions of the layout)
  LL.VIEWS = {
    entry: (A) => [A.entry[0], A.entry[1], 1.62, A.entry[0], 2.2, A.lift.z],
    title: (A) => [-6, 7.5, 3.1, 0, 2.6, A.lift.z + 2],
    hall: (A) => [11.5, 9.5, 2.4, -6, 2.0, -6],
    lift: (A) => [A.lift.x + 2.2, -6.2, 1.62, A.lift.x, 2.4, A.lift.z],
    mouth: (A) => [A.lift.x - 0.8, -9.2, 1.62, A.lift.x, 5.4, A.hall.z0],
    shaftUp: (A) => [A.lift.x - 1.6, A.lift.z + 1.8, 1.62, A.lift.x + 0.6, 14, A.lift.z - 0.6],
    shaftDown: (A) => [A.lift.x + 4.2, A.lift.z + 2.4, 5.2, A.lift.x + 0.4, -6, A.lift.z - 0.8],
    sheave: (A) => [A.lift.x - 1.2, A.lift.z + 2.6, 8.6, A.lift.x + 0.8, 11.8, A.lift.z + 0.4],
    winch: (A) => { const W = winchGeom(A), x = A.lift.x + W.D.x, z = A.lift.z + W.D.z; return [x - 2.6, z + 3.0, 1.62, x, 1.0, z]; },
    stele: (A) => { const p = A.st.stele; return [p[0] + 0.6, p[1] + 3.2, 1.62, p[0], 1.6, p[1]]; },
    armory: (A) => { const p = A.st.armory; return [p[0] + 3.2, p[1] + 0.4, 1.62, p[0], 1.2, p[1]]; },
    merit: (A) => { const p = A.st.merit; return [p[0] + 2.8, p[1] + 0.3, 1.62, p[0], 1.3, p[1]]; },
    codex: (A) => { const p = A.st.codex; return [p[0] - 2.7, p[1] - 0.4, 1.62, p[0], 1.1, p[1]]; },
    training: (A) => { const p = A.st.training; return [p[0] + 0.5, p[1] - 3.6, 1.62, p[0], 1.6, p[1]]; },
    bell: (A) => { const p = A.st.bell; return [p[0] - 0.8, p[1] - 3.8, 1.62, p[0], 2.3, p[1]]; },
    banners: (A) => [-9.4, -6.6, 1.62, -10, 3.2, A.hall.z0],
    range: (A) => [A.range.line - 1.2, A.range.zm + 0.6, 1.62, A.range.x1, 1.4, A.range.zm],
    levers: (A) => [A.range.line - 2.6, A.range.zm, 1.62, A.range.levers[0] ? A.range.levers[0].x : 20.2, 1.0, A.range.levers[0] ? A.range.levers[0].z : -9.75],
    d0: (A) => [A.range.tx[0] - 2.6, A.range.tz[0] + 0.9, 1.62, A.range.tx[0], 1.2, A.range.tz[0]],
    d1: (A) => [A.range.tx[1] - 3.2, A.range.tz[1] + 0.9, 1.62, A.range.tx[1], 1.4, A.range.tz[1]],
    d2: (A) => [A.range.tx[2] - 2.6, A.range.tz[2] + 0.9, 1.62, A.range.tx[2], 0.9, A.range.tz[2]],
    ceiling: (A) => [2, 4, 1.62, -2, A.hall.h, -5],
    floor: (A) => [-3, 3, 1.62, 1, 0, -2],
    south: (A) => [1.5, -4, 1.62, -1, 2.2, A.hall.z1],
  };
  LL.go = function (name, look) {
    const pv = LL._prev, P = G.player; if (!pv || !P || !LL.VIEWS[name]) return 'no view ' + name;
    const A = pv.A, w = pv.w, v = look || LL.VIEWS[name](A), x = v[0] + A.ox, z = v[1] + A.oz, eye = v[2];
    if (pv.tmp) { w.removeCollider(pv.tmp); pv.tmp = null; }
    let y = 0;
    if (eye > 1.7) { y = eye - 1.62; pv.tmp = w.addCollider(x - 0.4, y - 0.2, z - 0.4, x + 0.4, y, z + 0.4); }
    P.pos.set(x, y + 0.001, z); if (P.vel) P.vel.set(0, 0, 0);
    const tx = v[3] + A.ox, ty = v[4], tz = v[5] + A.oz, cy0 = y + 1.62;
    P.yaw = Math.atan2(x - tx, z - tz); P.pitch = Math.atan2(ty - cy0, Math.hypot(tx - x, tz - z));
    return name + ' at ' + [x, y, z].map((q) => q.toFixed(1)).join(',');
  };

  // ---------------- warm(): the carved shapes made behind the loading screen (warmup.js warmShapes) ----------------
  LL.warm = async function () {
    const step = () => new Promise((r) => setTimeout(r, 0));
    for (const f of [steleGeo, cuirassGeo, sackGeo, bellGeo, lanternParts, bracketParts, sandbagGeo, glowTex, hoodLampParts, barrelParts, coilParts]) { f(); await step(); }
  };
})();
