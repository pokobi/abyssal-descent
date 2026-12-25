'use strict';
// The armoury (武器庫): an old store of arms where one weapon of three is taken, free, and the other two go down into their plinths.
//  - ARS.TYPES: the room's gate. Out of the gates' draw for now (off: true, areas.js AR.rollGates): the room is kept whole for a later use
//  - ARS.weights / ARS.roll: what lies on the three plinths, drawn from the run's seed (the same three on a restart). The rarity is the
//    shops' own draw (util.js rarityWeightD at the depth the shops use, runplan.js) taken ARS.LIFT areas deeper and every tier up
//    ARS.TILT times likelier; common and ミシック never come
//  - its furniture (G.GFX.PROP, set down by props.js P.put): the plinths, racks of guns and of blades on the side walls, barred cupboards,
//    ammunition crates, a barrel of polearms, a cleaning table; the guns and blades on the racks are the game's own models, laid into the
//    world's mesh. ARS.build: sets it all down (levelgen.js LG.room). Nothing here draws on the level's dice
//  - ARS.setup (game.js enterArea): the three weapons on their cradles; ARS.consider (game.js updateInteraction): the cradle nearest you
//    rises, the weapon is named and compared with yours (game.js describeOffer), taken with the interact key - the right hand reaches
//    for it (castanim.js) - and the other two sink into their plinths, their hatches closing. What was taken is kept in GM.run.ars (the
//    mid-area save restores it after the setup: ARS.consider puts the room back as it was)
(function () {
  const ARS = (G.Arsenal = {});
  ARS.KINDS = ['arsenal'];
  ARS.TYPES = { arsenal: { name: '武器庫', icon: '🗃️', hint: '武器を1つ選んで持って行く', color: '#9fb0bc', w: 1.0, min: 3, off: true } };
  Object.assign(G.Areas.TYPES, ARS.TYPES);
  for (const k of ARS.KINDS) if (!G.Areas.ROOMS.includes(k)) G.Areas.ROOMS.push(k);

  // ---------------------------------------------------------------- what lies on the plinths
  // The rarity: the draw the shops make at this area (runplan.js depthArea + shopRarityBonus), as if LIFT areas deeper, each tier then
  // TILT^tier as likely again. Common (tier 0) and ミシック (tier 5) are left out. This is the only place the armoury's rarity is decided
  ARS.LIFT = 4; ARS.TILT = 1.3;
  ARS.depth = (n) => G.Run.depthArea(n) + G.Run.shopRarityBonus(n) + ARS.LIFT;
  ARS.weights = function (n, luck) {
    const d = ARS.depth(n), out = {};
    for (const k of G.RARITY_ORDER) { const t = G.RARITY[k].tier; out[k] = t <= 0 || t >= 5 ? 0 : G.rarityWeightD(k, d, luck || 0) * Math.pow(ARS.TILT, t); }
    return out;
  };
  // the three of area n: [{ kind: 'weapon' | 'melee', id }]. One gun and one hand weapon always; the third a hand weapon one time in four
  // (a class of blades: one time in two, classes.js meleeShelf), else a gun. Nothing you carry already, never the same twice
  ARS.roll = function (n) {
    const GM = G.game, P = G.player, r = new G.RNG((GM.seed ^ G.U.hashStr('arsenal' + n)) >>> 0), Wt = ARS.weights(n, (P.stats && P.stats.luck) || 0);
    const ms = G.Classes && G.Classes.meleeShelf ? G.Classes.meleeShelf() : null;
    const kinds = ['weapon', 'melee', r.chance(ms ? ms[0] : 0.25) ? 'melee' : 'weapon'];
    const used = new Set(), out = [];
    for (const k of kinds) {
      const pool = (k === 'melee' ? G.MELEE.filter((x) => !G.isDefaultMelee(x.id) && x.id !== (P.melee && P.melee.id)) : G.WEAPONS.filter((x) => x.id !== 'starter' && !P.weapons.some((pw) => pw.id === x.id)))
        .filter((x) => !x.mythic && Wt[x.rarity] > 0 && !used.has(x.id));
      if (!pool.length) continue;
      const rar = r.weighted(G.RARITY_ORDER.filter((q) => Wt[q] > 0 && pool.some((x) => x.rarity === q)), (q) => Wt[q]);
      const c = pool.filter((x) => x.rarity === rar);
      const obj = G.Classes ? G.Classes.pick(r, c) : r.pick(c);
      if (!obj) continue;
      used.add(obj.id); out.push({ kind: k, id: obj.id });
    }
    return r.shuffle(out);
  };
  const objOf = (q) => (q.kind === 'melee' ? G.MELEE_BY_ID[q.id] : G.WEAPON_BY_ID[q.id]);

  // ---------------------------------------------------------------- shaping tools (as forgeroom.js's)
  const HX = Math.PI / 2, TAU = Math.PI * 2;
  const GX = () => G.GFX, GEO = () => G.GFX.Geo;
  const hs = (a, b, k) => { const v = Math.sin(a * 12.9898 + b * 78.233 + (k || 0) * 37.719) * 43758.5453; return v - Math.floor(v); };
  function boxUV(g, k) {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    if (!uv || !n) return g;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i) * k, y = p.getY(i) * k, z = p.getZ(i) * k;
      if (ax >= ay && ax >= az) uv.setXY(i, z, y); else if (ay >= az) uv.setXY(i, x, z); else uv.setXY(i, x, y);
    }
    return g;
  }
  const part = (m, list, k, tint) => ({ g: boxUV(GEO().merge(Array.isArray(list) ? list : [list]), k || 1), m, tint: tint || null });
  const cbx = (w, h, d, r, x, y, z, rot) => GEO().xf(GX().makeCbox(w, h, d, r), [x, y, z], rot);
  const LA = (pts, seg) => { let a = 0; const q = pts.concat([[0, pts[pts.length - 1][1]], [0, pts[0][1]]]); for (let i = 0; i < q.length; i++) { const p = q[i], n = q[(i + 1) % q.length]; a += p[0] * n[1] - n[0] * p[1]; } return GEO().lathe(a < 0 ? pts.slice().reverse() : pts, seg); };
  const ball = (r, at, s, ws, hs2) => { const g = new THREE.SphereGeometry(r, ws || 8, hs2 || 6); if (s) g.scale(s[0], s[1], s[2]); g.translate(at[0], at[1], at[2]); return g; };
  const xf = (g, p, r, s) => GEO().xf(g, p, r, s);
  const ext = (pts, depth, bevel, holes) => {
    const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    if (holes) for (const h of holes) sh.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
    bevel = Math.max(0, Math.min(bevel === undefined ? 0.0015 : bevel, depth / 2 - 1e-5));
    const g = new THREE.ExtrudeGeometry(sh, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 8, steps: 1 });
    g.translate(0, 0, -(depth - bevel * 2) / 2); return g;
  };
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  // a round bar through points, its radius rf (a number, or by how far along)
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
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return g;
  };
  const bucket = (out, m, tint, list) => { const key = m + '|' + (tint || ''); (out[key] = out[key] || { m, tint, list: [] }).list.push(...list); };
  const flush = (out, k) => Object.values(out).filter((o) => o.list.length).map((o) => part(o.m, o.list, k || 2, o.tint));
  // the tints the world's materials are worn with here
  const T = {
    oak: [0.86, 0.78, 0.7], oakD: [0.56, 0.5, 0.46], oakL: [1.08, 0.96, 0.82], iron: [1.4, 1.37, 1.33], black: [0.82, 0.79, 0.76], worn: [1.6, 1.57, 1.56],
    stone: [0.66, 0.64, 0.6], stoneD: [0.48, 0.46, 0.43], leather: [0.42, 0.3, 0.22], rope: [0.95, 0.84, 0.64], brass: [0.75, 0.64, 0.46], green: [0.42, 0.46, 0.36],
  };

  // ---------------------------------------------------------------- the game's own arms, laid into the world's mesh
  // a weapon's model (weapons.js / melee.js) taken apart into the world's materials: its surfaces by what they are (gunmetal, steel,
  // polymer, walnut, brass ...), placed by M4 after the model's own transforms. Returns [{ m, tint, g }] (no part that is glass or a glow)
  function wmap() {
    const M = G.weapons && G.weapons.mats; if (!M) return null;
    return new Map([[M.gun, ['iron', [1.6, 1.6, 1.68]]], [M.steel, ['iron', [2.1, 2.1, 2.2]]], [M.iron, ['iron', [1.6, 1.55, 1.5]]], [M.poly, ['iron', [0.78, 0.76, 0.74]]],
      [M.wood, ['woodDark', [1.3, 0.95, 0.7]]], [M.brass, ['brass', null]], [M.coil, ['brass', [0.8, 0.7, 0.55]]], [M.tank, ['iron', [0.62, 0.32, 0.24]]],
      [M.glove, ['woodDark', T.leather]], [M.gloveDk, ['woodDark', T.leather]], [M.bracer, ['woodDark', T.leather]], [M.sleeve, ['cloth', [0.6, 0.58, 0.52]]]]);
  }
  const KEEP = ['position', 'normal', 'uv'];
  function bake(root, M4) {
    const out = [], map = wmap(), tmp = new THREE.Matrix4();
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.visible || !o.geometry || !o.geometry.attributes.position || o.geometry.attributes.position.isInterleavedBufferAttribute) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.transparent || m.isMeshBasicMaterial) return;
      let k = map && map.get(m);
      if (!k) { const c = m.color || new THREE.Color(0.4, 0.4, 0.4), metal = (m.metalness || 0) > 0.45; k = [metal ? 'iron' : 'woodDark', [Math.min(2.2, c.r * 3.2), Math.min(2.2, c.g * 3.2), Math.min(2.2, c.b * 3.2)]]; }
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const a of Object.keys(g.attributes)) if (!KEEP.includes(a)) g.deleteAttribute(a);
      if (!g.attributes.normal) g.computeVertexNormals();
      tmp.multiplyMatrices(M4, o.matrixWorld);
      g.applyMatrix4(tmp);
      if (tmp.determinant() < 0) {
        // (a mirrored part: its triangles turned back round so they face out)
        for (const a of Object.values(g.attributes)) { const s = a.itemSize, arr = a.array; for (let i = 0; i + 2 < a.count; i += 3) for (let j = 0; j < s; j++) { const t = arr[(i + 1) * s + j]; arr[(i + 1) * s + j] = arr[(i + 2) * s + j]; arr[(i + 2) * s + j] = t; } }
      }
      out.push({ m: k[0], tint: k[1], g });
    });
    return out;
  }
  // how a model lies: R (a turn) that lays its length along x with its grip (the model's origin) toward +x of its middle, its breadth
  // (a guard, a head, a gun's grip and magazine) up and down; a gun as it is drawn (barrel to -z, up +y) turned barrel to -x.
  // { R, min, max, len }: its extent after R
  function orient(root, kind) {
    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.set(1, 1, 1); root.updateMatrixWorld(true);
    const V3 = THREE.Vector3, pts = [];
    root.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (m && m.transparent) return;
      const p = o.geometry.attributes.position; if (!p) return;
      const st = Math.max(1, Math.floor(p.count / 400));
      for (let i = 0; i < p.count; i += st) pts.push(new V3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
    });
    const R = new THREE.Matrix4();
    if (kind === 'weapon') R.makeRotationY(HX);
    else if (pts.length > 2) {
      const c = new V3(); for (const p of pts) c.add(p); c.multiplyScalar(1 / pts.length);
      const far = (from) => { let b = pts[0], bd = -1; for (const p of pts) { const d = p.distanceToSquared(from); if (d > bd) { bd = d; b = p; } } return b; };
      const A = far(c), B = far(A), ax = B.clone().sub(A).normalize();
      let wd = null, wb = 1e-8;
      for (const p of pts) { const d = p.clone().sub(A); d.addScaledVector(ax, -d.dot(ax)); const l = d.lengthSq(); if (l > wb) { wb = l; wd = d; } }
      if (!wd) { wd = Math.abs(ax.y) < 0.9 ? new V3(0, 1, 0) : new V3(1, 0, 0); wd.addScaledVector(ax, -wd.dot(ax)); }
      wd.normalize();
      const z = new V3().crossVectors(ax, wd).normalize(), y = new V3().crossVectors(z, ax);
      R.makeBasis(ax, y, z).invert();
    }
    const min = new V3(1e9, 1e9, 1e9), max = new V3(-1e9, -1e9, -1e9), q = new V3();
    const span = () => { min.set(1e9, 1e9, 1e9); max.set(-1e9, -1e9, -1e9); for (const p of pts) { q.copy(p).applyMatrix4(R); min.min(q); max.max(q); } };
    span();
    // (the grip to +x: the model's origin is where the hand holds it)
    if (pts.length && (min.x + max.x) / 2 > 0) { R.premultiply(new THREE.Matrix4().makeRotationY(Math.PI)); span(); }
    if (!pts.length) { min.set(-0.3, -0.05, -0.05); max.set(0.3, 0.05, 0.05); }
    return { R, min, max, len: max.x - min.x };
  }
  // the arms the furniture holds: the same for every armoury (the long guns and the long blades of the game, a few of them by a fixed
  // hash). kind 'weapon' | 'melee'; n of them; salt: which few
  function armsFor(kind, n, salt, test) {
    const list = (kind === 'melee' ? G.MELEE || [] : G.WEAPONS || []).filter((d) => !d.mythic && d.id !== 'starter' && d.id !== (G.BARE_MELEE || 'fists') && d.model !== 'fists' && (!test || test(d)));
    const sorted = list.slice().sort((a, b) => hs(a.id.length, a.id.charCodeAt(1) || 0, salt) - hs(b.id.length, b.id.charCodeAt(1) || 0, salt) || (a.id < b.id ? -1 : 1));
    return sorted.slice(0, n);
  }
  // a model of def, its own (the model is made and let go)
  function modelOf(kind, def) {
    try { return kind === 'melee' ? G.weapons.meleeDisplayModel(def) : G.weapons.displayModel(def); } catch (e) { return null; }
  }
  // an arm laid into out (a bucket), placed: P (a Matrix4) after it has been laid flat (orient), its middle at the origin, scaled s
  function layArm(out, kind, def, P, s, anchor) {
    const root = modelOf(kind, def); if (!root || !root.children.length) return null;
    const O = orient(root, kind), c = new THREE.Vector3().addVectors(O.min, O.max).multiplyScalar(0.5);
    if (anchor === 'end') c.x = O.max.x;   // (placed by its grip end)
    if (anchor === 'foot') c.x = O.max.x;
    const M = new THREE.Matrix4().copy(P).multiply(new THREE.Matrix4().makeScale(s || 1, s || 1, s || 1)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)).multiply(O.R);
    for (const q of bake(root, M)) bucket(out, q.m, q.tint, [q.g]);
    return O;
  }
  const dimsOf = (() => { const memo = {}; return (kind, def) => { if (memo[def.id]) return memo[def.id]; const r = modelOf(kind, def); const O = r && r.children.length ? orient(r, kind) : null; return (memo[def.id] = O ? { len: O.len, wid: O.max.y - O.min.y } : { len: 0, wid: 0 }); }; })();
  const lenOf = (kind, def) => dimsOf(kind, def).len;
  const M4 = (x, y, z, rx, ry, rz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(1, 1, 1));

  // ---------------------------------------------------------------- the furniture
  const PROP = {};
  // the plinth: dressed stone, long side to the front (+z), 1.4 by 0.72, its top 0.84 high with a slot through it (1.2 by 0.34) where the
  // cradle rises; angle irons up its corners, riveted; an iron plate on its front; the crank of its windlass on its east end. Inside the
  // slot, dark iron; the hatches that close it slide out from under the top (ARS.setup makes them, and the cradle)
  ARS.PL = { w: 1.4, d: 0.72, top: 0.84, slab: 0.09, sw: 1.2, sd: 0.34 };
  PROP.ar_plinth = () => {
    const L = ARS.PL, o = {}, st = [];
    const hw = L.w / 2, hd = L.d / 2;
    st.push(cbx(L.w + 0.14, 0.12, L.d + 0.14, 0.018, 0, 0.06, 0));
    st.push(cbx(L.w - 0.02, 0.6, L.d - 0.02, 0.01, 0, 0.42, 0));
    for (const y of [0.145, 0.722]) st.push(cbx(L.w + 0.05, 0.045, L.d + 0.05, 0.012, 0, y, 0));
    // the front and the back, a sunk panel each side of the iron plate: frames a finger proud
    for (const sz of [1, -1]) for (const sx of [-1, 1]) {
      const cx = sx * 0.43, z = sz * (hd - 0.002);
      st.push(cbx(0.38, 0.03, 0.02, 0.005, cx, 0.62, z), cbx(0.38, 0.03, 0.02, 0.005, cx, 0.24, z), cbx(0.03, 0.4, 0.02, 0.005, cx - 0.175, 0.43, z), cbx(0.03, 0.4, 0.02, 0.005, cx + 0.175, 0.43, z));
    }
    const top = ext(rect(-hw - 0.02, -hd - 0.02, hw + 0.02, hd + 0.02), L.slab, 0.01, [rect(-L.sw / 2, -L.sd / 2, L.sw / 2, L.sd / 2)]);
    top.rotateX(-HX); top.translate(0, L.top - L.slab / 2, 0);
    bucket(o, 'block', T.stone, st); bucket(o, 'block', [0.74, 0.72, 0.68], [top]);
    // the slot: dark iron walls inside it, its floor a hand under the top
    const dk = [];
    dk.push(cbx(L.sw - 0.01, 0.02, L.sd - 0.01, 0.002, 0, L.top - 0.08, 0));
    for (const sz of [-1, 1]) dk.push(cbx(L.sw, 0.08, 0.01, 0.002, 0, L.top - 0.04, sz * (L.sd / 2 - 0.004)));
    for (const sx of [-1, 1]) dk.push(cbx(0.01, 0.08, L.sd, 0.002, sx * (L.sw / 2 - 0.004), L.top - 0.04, 0));
    for (const sx of [-1, 1]) dk.push(cbx(0.05, 0.012, L.sd - 0.04, 0.003, sx * 0.41, L.top - 0.066, 0));
    bucket(o, 'block', [0.3, 0.29, 0.28], dk);
    // the slot's iron lip, and the angle irons, riveted
    const ir = [];
    for (const sz of [-1, 1]) ir.push(cbx(L.sw + 0.08, 0.014, 0.04, 0.003, 0, L.top + 0.005, sz * (L.sd / 2 + 0.02)));
    for (const sx of [-1, 1]) ir.push(cbx(0.04, 0.014, L.sd + 0.08, 0.003, sx * (L.sw / 2 + 0.02), L.top + 0.005, 0));
    const rv = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (hw - 0.012), z = sz * (hd - 0.012);
      ir.push(cbx(0.075, 0.58, 0.012, 0.003, x - sx * 0.026, 0.45, z + sz * 0.006), cbx(0.012, 0.58, 0.075, 0.003, x + sx * 0.006, 0.45, z - sz * 0.026));
      for (let k = 0; k < 4; k++) { const y = 0.21 + k * 0.155; rv.push(ball(0.009, [x - sx * 0.04, y, z + sz * 0.014], [1, 1, 0.6]), ball(0.009, [x + sx * 0.014, y, z - sz * 0.04], [0.6, 1, 1])); }
    }
    // the front plate: iron, riveted, a ring of old brass round the boss that tells the rarity (ARS.setup), a ring pull under it; on the
    // back a plain one
    const pl = [], bz = [];
    for (const sz of [1, -1]) {
      const z = sz * (hd - 0.002);
      pl.push(cbx(0.36, 0.03, 0.03, 0.006, 0, 0.6, z), cbx(0.36, 0.03, 0.03, 0.006, 0, 0.28, z), cbx(0.03, 0.29, 0.03, 0.006, -0.165, 0.44, z), cbx(0.03, 0.29, 0.03, 0.006, 0.165, 0.44, z));
      if (sz > 0) { bz.push(xf(new THREE.TorusGeometry(0.045, 0.009, 6, 26), [0, 0.465, hd + 0.004]), xf(LA([[0.06, 0], [0.064, 0.006], [0.06, 0.012]], 26), [0, 0.465, hd - 0.004], [HX, 0, 0])); ir.push(xf(new THREE.TorusGeometry(0.026, 0.005, 5, 14), [0, 0.355, hd + 0.03], [0.25, 0, 0])); rv.push(ball(0.012, [0, 0.382, hd + 0.006], [1, 1, 0.7])); }
    }
    bucket(o, 'block', [0.8, 0.78, 0.74], pl); bucket(o, 'brass', T.brass, bz);
    // the windlass's crank on the east end: a boss, a wheel of four spokes, a handle; the pawl over its ratchet
    {
      const x = hw + 0.012;
      ir.push(xf(LA([[0.05, 0], [0.055, 0.01], [0.05, 0.03], [0.03, 0.04]], 12), [x, 0.48, 0], [0, 0, -HX]));
      ir.push(xf(new THREE.TorusGeometry(0.12, 0.012, 5, 22), [x + 0.06, 0.48, 0], [0, HX, 0]));
      for (let k = 0; k < 4; k++) { const a = k * HX + 0.4; ir.push(tube([[x + 0.06, 0.48, 0], [x + 0.06, 0.48 + Math.sin(a) * 0.12, Math.cos(a) * 0.12]], 0.008, 5, false)); }
      ir.push(tube([[x + 0.06, 0.48 + Math.sin(0.4) * 0.12, Math.cos(0.4) * 0.12], [x + 0.14, 0.48 + Math.sin(0.4) * 0.12, Math.cos(0.4) * 0.12]], 0.007, 5, false));
      bucket(o, 'woodDark', T.oakD, [xf(LA([[0.014, 0], [0.018, 0.02], [0.018, 0.07], [0.012, 0.09]], 8), [x + 0.14, 0.48 + Math.sin(0.4) * 0.12, Math.cos(0.4) * 0.12], [0, 0, -HX])]);
      const teeth = []; for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; teeth.push(cbx(0.012, 0.018, 0.012, 0.002, x + 0.025, 0.48 + Math.sin(a) * 0.065, Math.cos(a) * 0.065, [a, 0, 0])); }
      ir.push(...teeth, tube([[x + 0.02, 0.62, -0.08], [x + 0.025, 0.57, -0.04], [x + 0.025, 0.545, -0.02]], 0.007, 5));
    }
    bucket(o, 'iron', T.black, ir); bucket(o, 'iron', T.iron, rv);
    return flush(o, 2.2);
  };
  // the cradle that carries a weapon up out of a plinth: an iron bar across the slot, two forks on it padded with leather, two guide rods
  // down into the plinth. Its bar's top at y 0 (the hatches meet over it when it is down)
  ARS.cradleGeo = function () {
    const ir = [], le = [];
    ir.push(cbx(1.02, 0.03, 0.16, 0.006, 0, -0.015, 0));
    for (const sx of [-1, 1]) {
      const x = sx * 0.34;
      // (a post, a saddle on it sloping back, a tall prong behind and a low lip in front: the weapon lies back against the prong)
      ir.push(tube([[x, 0, 0], [x, 0.1, 0]], 0.014, 7, false), ball(0.02, [x, 0.1, 0], [1, 0.7, 1]));
      ir.push(tube([[x, 0.1, 0.005], [x, 0.16, -0.03], [x, 0.215, -0.085], [x, 0.225, -0.1]], 0.011, 6), tube([[x, 0.1, 0], [x, 0.12, 0.045], [x, 0.145, 0.065]], 0.01, 6));
      for (const y of [0.012, 0.03]) ir.push(cbx(0.06, 0.012, 0.05, 0.004, x, y, 0));
      le.push(cbx(0.055, 0.022, 0.13, 0.01, x, 0.118, -0.008, [-0.5, 0, 0]));
      ir.push(tube([[x * 1.2, -0.02, 0.05], [x * 1.2, -0.62, 0.05]], 0.012, 6, false), tube([[x * 1.2, -0.02, -0.05], [x * 1.2, -0.62, -0.05]], 0.012, 6, false));
    }
    for (let k = 0; k < 6; k++) ir.push(ball(0.008, [-0.45 + k * 0.18, 0.002, 0.06], [1, 0.6, 1]));
    return { iron: boxUV(GEO().merge(ir), 3), leather: boxUV(GEO().merge(le), 3) };
  };
  // a hatch of the slot: an iron plate with a ridge along its edge (its edge toward +z, where it meets the other)
  ARS.hatchGeo = function () {
    const L = ARS.PL, g = [cbx(L.sw - 0.02, 0.012, L.sd / 2 + 0.01, 0.003, 0, 0, 0), cbx(L.sw - 0.06, 0.02, 0.025, 0.004, 0, 0.012, L.sd / 4 - 0.01)];
    for (let k = 0; k < 5; k++) g.push(ball(0.008, [-0.48 + k * 0.24, 0.008, -L.sd / 4 + 0.02], [1, 0.6, 1]));
    return boxUV(GEO().merge(g), 3);
  };

  // a rack of guns against a wall: a sill with a trough for the butts, two posts, a back of planks, a rail with notches for the barrels,
  // two pegs with pistols hung on them; four long guns standing in it, leaning back. Its front to +z, 1.9 wide, 2.05 high
  function gunRack(salt) {
    const o = {}, wd = [], dk = [], ir = [];
    wd.push(cbx(1.9, 0.1, 0.48, 0.012, 0, 0.05, -0.02));
    wd.push(cbx(1.82, 0.07, 0.04, 0.008, 0, 0.135, 0.19), cbx(1.82, 0.07, 0.04, 0.008, 0, 0.135, -0.02));
    for (const sx of [-1, 1]) wd.push(cbx(0.11, 2.05, 0.13, 0.012, sx * 0.9, 1.025, -0.17));
    for (let k = 0; k < 6; k++) { const x = -0.75 + k * 0.3, v = 0.85 + 0.25 * hs(k, salt, 3); dk.push(cbx(0.295, 1.86, 0.03, 0.006, x, 1.03, -0.215, [0, 0, (hs(k, salt, 4) - 0.5) * 0.004])); if (v > 1) wd.push(cbx(0.06, 0.06, 0.01, 0.003, x + 0.05, 0.4 + hs(k, salt, 5) * 1.2, -0.2)); }
    wd.push(cbx(1.92, 0.1, 0.16, 0.012, 0, 1.98, -0.15));
    // the barrels' rail, its notches cut as separate blocks between them
    const RY = 1.02;
    wd.push(cbx(1.8, 0.035, 0.11, 0.006, 0, RY - 0.035, -0.12));
    for (let k = 0; k <= 4; k++) wd.push(cbx(0.12, 0.07, 0.11, 0.008, -0.84 + k * 0.42, RY + 0.015, -0.12));
    // iron straps where the posts take the sill and the top, riveted
    for (const sx of [-1, 1]) for (const y of [0.16, 1.9]) { ir.push(cbx(0.13, 0.12, 0.012, 0.003, sx * 0.9, y, -0.098)); for (const dy of [-0.035, 0.035]) ir.push(ball(0.008, [sx * 0.9, y + dy, -0.09], [1, 1, 0.6])); }
    // two pegs on the back with pistols hung on them
    for (const sx of [-1, 1]) ir.push(tube([[sx * 0.42, 1.62, -0.2], [sx * 0.42, 1.62, -0.12], [sx * 0.42, 1.65, -0.1]], 0.008, 5));
    bucket(o, 'woodDark', T.oak, wd); bucket(o, 'wood', [0.98, 0.9, 0.8], dk); bucket(o, 'iron', T.black, ir);
    const long = armsFor('weapon', 4, salt, (d) => lenOf('weapon', d) > 0.72);
    long.forEach((d, i) => {
      const x = -0.63 + i * 0.42, lean = -0.13 - hs(i, salt, 6) * 0.05;
      // (standing on its butt in the trough: barrel up, its side to the front, leaning back to the rail)
      const root = modelOf('weapon', d); if (!root) return;
      const O = orient(root, 'weapon'), Lh = O.len;
      const P = M4(x, 0.17 + Lh / 2 * Math.cos(lean), 0.1 + Math.sin(lean) * Lh / 2, lean, 0, 0).multiply(M4(0, 0, 0, 0, 0, -HX));
      const c = new THREE.Vector3().addVectors(O.min, O.max).multiplyScalar(0.5);
      const M = P.multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)).multiply(O.R);
      for (const q of bake(root, M)) bucket(o, q.m, q.tint, [q.g]);
    });
    const short = armsFor('weapon', 2, salt + 7, (d) => { const L = lenOf('weapon', d); return L > 0.15 && L < 0.42; });
    short.forEach((d, i) => { const sx = i ? 1 : -1; layArm(o, 'weapon', d, M4(sx * 0.42, 1.64, -0.13, 0, 0, HX + sx * 0.12), 1, 'end'); });
    return flush(o, 2.2);
  }
  PROP.ar_gunrack_a = () => gunRack(1);
  PROP.ar_gunrack_b = () => gunRack(2);

  // a rack of blades (刀掛け): two uprights on feet, three pairs of arms with their ends turned up; a long blade lies across each pair, its
  // grip to the east. Its front to +z, 1.3 wide
  function swordRack(salt) {
    const o = {}, wd = [], ir = [];
    for (const sx of [-1, 1]) {
      const x = sx * 0.56;
      wd.push(cbx(0.12, 0.09, 0.56, 0.015, x, 0.045, 0.02), cbx(0.1, 1.5, 0.1, 0.012, x, 0.8, -0.08));
      wd.push(cbx(0.06, 0.03, 0.12, 0.006, x, 0.105, 0.2));
      for (let k = 0; k < 3; k++) {
        const y = 0.52 + k * 0.38;
        wd.push(xf(ext([[-0.03, 0], [0.22, 0.0], [0.26, 0.012], [0.27, 0.06], [0.24, 0.07], [0.225, 0.03], [-0.03, 0.035]], 0.05, 0.004), [x, y, -0.06], [0, -HX, 0]));
        ir.push(cbx(0.056, 0.012, 0.03, 0.003, x, y + 0.04, -0.06));
      }
    }
    wd.push(cbx(1.28, 0.08, 0.12, 0.012, 0, 1.58, -0.08), cbx(1.2, 0.06, 0.05, 0.008, 0, 0.22, -0.08));
    bucket(o, 'woodDark', [0.42, 0.3, 0.24], wd); bucket(o, 'iron', T.black, ir);
    const arms = armsFor('melee', 3, salt, (d) => { const D = dimsOf('melee', d); return D.len > 0.7 && D.len < 1.5 && D.wid < 0.26; });
    arms.forEach((d, k) => { layArm(o, 'melee', d, M4(0.02, 0.52 + k * 0.38 + 0.075, 0.12, 0.15, 0, 0), 1); });
    return flush(o, 2.2);
  }
  PROP.ar_swordrack_a = () => swordRack(3);
  PROP.ar_swordrack_b = () => swordRack(4);

  // a cupboard of oak with a front of iron bars, two leaves meeting at a hasp and a padlock; inside on its shelves: guns laid down, tins of
  // cartridges, a box of grenades. Its front to +z, 1.9 wide, 0.62 deep, 2.15 high
  PROP.ar_cage = () => {
    const o = {}, wd = [], dk = [], ir = [], br = [];
    const W2 = 0.95, D2 = 0.31, H = 2.15;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) wd.push(cbx(0.1, H, 0.1, 0.012, sx * (W2 - 0.05), H / 2, sz * (D2 - 0.05)));
    wd.push(cbx(2 * W2 + 0.06, 0.1, 2 * D2 + 0.06, 0.014, 0, H + 0.03, 0), cbx(2 * W2, 0.12, 2 * D2, 0.01, 0, 0.06, 0));
    for (let k = 0; k < 7; k++) dk.push(cbx(0.27, H - 0.2, 0.025, 0.005, -W2 + 0.14 + k * 0.272, H / 2, -D2 + 0.02));
    for (const sx of [-1, 1]) for (let k = 0; k < 2; k++) dk.push(cbx(0.025, H - 0.2, 0.27, 0.005, sx * (W2 - 0.02), H / 2, -0.13 + k * 0.27));
    for (const y of [0.78, 1.42]) wd.push(cbx(2 * W2 - 0.12, 0.04, 2 * D2 - 0.1, 0.006, 0, y, -0.02));
    // the bars: two leaves, flat bands across them riveted at each bar
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 8; k++) { const x = sx * (0.06 + k * 0.105); ir.push(cbx(0.022, H - 0.22, 0.022, 0.004, x, H / 2, D2 - 0.02)); }
      for (const y of [0.3, 1.1, 1.9]) { ir.push(cbx(0.86, 0.045, 0.012, 0.003, sx * 0.47, y, D2 + 0.0)); for (let k = 0; k < 8; k++) ir.push(ball(0.008, [sx * (0.06 + k * 0.105), y, D2 + 0.008], [1, 1, 0.6])); }
      ir.push(cbx(0.04, H - 0.2, 0.016, 0.003, sx * 0.9, H / 2, D2 + 0.0));
      for (const y of [0.4, 1.75]) ir.push(xf(LA([[0.016, 0], [0.018, 0.05], [0.012, 0.07]], 8), [sx * 0.93, y, D2 + 0.012]));
    }
    // the hasp and the padlock
    ir.push(cbx(0.05, 0.16, 0.014, 0.003, 0.03, 1.1, D2 + 0.012), xf(new THREE.TorusGeometry(0.022, 0.005, 5, 12, Math.PI), [0, 1.04, D2 + 0.03], [0, 0, 0]));
    br.push(cbx(0.06, 0.07, 0.025, 0.008, 0, 1.0, D2 + 0.03));
    // inside: the guns on the middle shelf, tins and a crate below, a row of shells on the top
    const guns = armsFor('weapon', 2, 11, (d) => { const L = lenOf('weapon', d); return L > 0.6 && L < 1.25; });
    guns.forEach((d, i) => { layArm(o, 'weapon', d, M4(-0.38 + i * 0.78, 0.86 + i * 0.01, -0.06 + i * 0.05, -HX * 0.92, 0.05 * (i ? 1 : -1), 0), 0.9); });
    for (let k = 0; k < 5; k++) { const x = -0.75 + k * 0.17 + hs(k, 1, 12) * 0.03; ir.push(cbx(0.14, 0.12, 0.2, 0.012, x, 0.18, -0.08 + hs(k, 2, 12) * 0.05)); }
    wd.push(cbx(0.55, 0.32, 0.4, 0.012, 0.48, 0.28, -0.04));
    for (let k = 0; k < 7; k++) br.push(xf(LA([[0.022, 0], [0.024, 0.01], [0.024, 0.13], [0.016, 0.16], [0.004, 0.2]], 10), [-0.6 + k * 0.08, 1.44, -0.12 + (k % 2) * 0.04]));
    bucket(o, 'woodDark', T.oakD, wd); bucket(o, 'woodDark', [0.4, 0.34, 0.3], dk); bucket(o, 'iron', T.black, ir); bucket(o, 'brass', T.brass, br);
    return flush(o, 2.2);
  };

  // a crate for cartridges: boards on a frame, iron corners, rope handles at its ends, its lid on (0.8 x 0.42 x 0.46). open: the lid
  // off and leaning on it, the cartridges inside in their rows
  function crate(open) {
    const o = {}, wd = [], dk = [], ir = [], rp = [], br = [];
    const w = 0.8, h = 0.42, d = 0.46;
    dk.push(cbx(w - 0.03, h - 0.04, d - 0.03, 0.004, 0, h / 2, 0));
    for (let k = 0; k < 3; k++) { const y = 0.07 + k * 0.135; for (const sz of [-1, 1]) wd.push(cbx(w - 0.1, 0.125, 0.025, 0.006, 0, y, sz * (d / 2 - 0.0125), [0, 0, (hs(k, sz, 21) - 0.5) * 0.006])); for (const sx of [-1, 1]) wd.push(cbx(0.025, 0.125, d - 0.1, 0.006, sx * (w / 2 - 0.0125), y, 0)); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) wd.push(cbx(0.06, h, 0.06, 0.008, sx * (w / 2 - 0.03), h / 2, sz * (d / 2 - 0.03)));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0.02, h - 0.02]) ir.push(cbx(0.075, 0.05, 0.075, 0.006, sx * (w / 2 - 0.03), y, sz * (d / 2 - 0.03)));
    for (const sx of [-1, 1]) rp.push(tube([[sx * (w / 2 + 0.005), 0.3, -0.1], [sx * (w / 2 + 0.05), 0.26, -0.06], [sx * (w / 2 + 0.06), 0.24, 0], [sx * (w / 2 + 0.05), 0.26, 0.06], [sx * (w / 2 + 0.005), 0.3, 0.1]], 0.011, 6));
    const lid = [];
    for (let k = 0; k < 4; k++) lid.push(cbx(w - 0.01, 0.025, d / 4 - 0.006, 0.006, 0, 0, -d / 2 + d / 8 + k * d / 4));
    lid.push(cbx(0.04, 0.03, d - 0.04, 0.005, -w / 2 + 0.1, -0.025, 0), cbx(0.04, 0.03, d - 0.04, 0.005, w / 2 - 0.1, -0.025, 0));
    if (!open) wd.push(...lid.map((g) => xf(g, [0, h + 0.0125, 0])));
    else {
      wd.push(...lid.map((g) => xf(g, [0, 0, 0], [-1.25, 0, 0])).map((g) => xf(g, [0, 0.27, d / 2 + 0.16], [0, 0, 0])));
      // the cartridges: a tray of them standing, their heads up, and a few loose on top
      const one = LA([[0.0055, 0], [0.006, 0.004], [0.006, 0.05], [0.0045, 0.058], [0.0045, 0.064], [0.002, 0.075], [0.0005, 0.077]], 8);
      for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) br.push(one.clone().translate(-0.3 + i * 0.075, h - 0.11, -0.16 + j * 0.08));
      for (let k = 0; k < 6; k++) br.push(one.clone().rotateZ(HX).rotateY(hs(k, 1, 23) * 3).translate(-0.25 + hs(k, 2, 23) * 0.5, h - 0.03, -0.15 + hs(k, 3, 23) * 0.3));
      dk.push(cbx(w - 0.08, 0.01, d - 0.08, 0.002, 0, h - 0.11, 0));
    }
    bucket(o, 'woodDark', T.green, wd); bucket(o, 'woodDark', [0.3, 0.3, 0.25], dk); bucket(o, 'iron', T.black, ir); bucket(o, 'cloth2', T.rope, rp); bucket(o, 'brass', T.brass, br);
    return flush(o, 2.4);
  }
  PROP.ar_crate = () => crate(false);
  PROP.ar_crate_open = () => crate(true);

  // a barrel of polearms and blades standing, points up: staves and four hoops, the arms leaning out of it every way
  PROP.ar_barrel = () => {
    const o = {}, ir = [];
    const st = LA([[0.0005, 0.02], [0.27, 0.02], [0.29, 0.1], [0.31, 0.45], [0.29, 0.82], [0.275, 0.86], [0.255, 0.86], [0.27, 0.82], [0.29, 0.45], [0.27, 0.12], [0.0005, 0.12]], 26);
    bucket(o, 'woodDark', T.oak, [st]);
    for (const y of [0.1, 0.3, 0.62, 0.8]) { const r = 0.29 + 0.02 * Math.sin((y / 0.86) * Math.PI) + 0.004; ir.push(LA([[r, y - 0.022], [r + 0.006, y - 0.016], [r + 0.006, y + 0.016], [r, y + 0.022]], 26)); }
    bucket(o, 'iron', T.black, ir);
    const arms = armsFor('melee', 4, 5, (d) => lenOf('melee', d) > 0.8);
    arms.forEach((d, k) => {
      const a = k / arms.length * TAU + 0.4, r = 0.12;
      // (from laid flat: its blade to -x, its grip to +x; stood up, the grip down in the barrel)
      layArm(o, 'melee', d, M4(Math.cos(a) * r, 0.2, Math.sin(a) * r, Math.sin(a) * 0.14, a, -Math.cos(a) * 0.14).multiply(M4(0, 0, 0, 0, 0, -HX)), 1, 'foot');
    });
    return flush(o, 2.4);
  };

  // the cleaning table: a top of thick boards on two trestles; on it a gun laid down, an oil can, a rag, a rod, a tin of cartridges
  PROP.ar_table = () => {
    const o = {}, wd = [], ir = [], cl = [], br = [];
    const W2 = 0.85, D2 = 0.36, H = 0.82;
    for (let k = 0; k < 3; k++) wd.push(cbx(2 * W2, 0.06, 2 * D2 / 3 - 0.006, 0.008, 0, H - 0.03, -D2 + D2 / 3 + k * 2 * D2 / 3, [(hs(k, 1, 31) - 0.5) * 0.008, 0, 0]));
    for (const sx of [-1, 1]) {
      const x = sx * (W2 - 0.22);
      for (const sz of [-1, 1]) wd.push(cbx(0.07, 0.86, 0.07, 0.01, x, H / 2 - 0.03, sz * (D2 - 0.12), [sz * 0.14, 0, 0]));
      wd.push(cbx(0.09, 0.06, 2 * D2 - 0.06, 0.008, x, H - 0.09, 0));
    }
    wd.push(cbx(2 * W2 - 0.5, 0.05, 0.05, 0.006, 0, 0.22, 0));
    const g = armsFor('weapon', 1, 17, (d) => { const L = lenOf('weapon', d); return L > 0.6 && L < 1.2; })[0];
    if (g) layArm(o, 'weapon', g, M4(-0.12, H + 0.04, -0.02, -HX, 0.12, 0), 1);
    ir.push(xf(LA([[0.0005, 0], [0.05, 0], [0.055, 0.02], [0.055, 0.08], [0.035, 0.11], [0.012, 0.12], [0.012, 0.16], [0.005, 0.2]], 14), [0.55, H, 0.12]));
    ir.push(tube([[0.3, H + 0.01, -0.22], [-0.6, H + 0.01, -0.26]], 0.005, 5, false));
    cl.push(xf(new THREE.SphereGeometry(0.09, 9, 6).scale(1.4, 0.3, 1), [0.62, H + 0.02, -0.14], [0, 0.4, 0]));
    br.push(cbx(0.16, 0.08, 0.1, 0.01, -0.68, H + 0.04, 0.17));
    const one = LA([[0.0055, 0], [0.006, 0.004], [0.006, 0.05], [0.0045, 0.058], [0.0045, 0.064], [0.002, 0.075], [0.0005, 0.077]], 8);
    for (let k = 0; k < 5; k++) br.push(one.clone().rotateZ(HX).rotateY(hs(k, 4, 31) * 3).translate(-0.45 + hs(k, 5, 31) * 0.3, H + 0.006, 0.12 + hs(k, 6, 31) * 0.12));
    bucket(o, 'woodDark', T.oakD, wd); bucket(o, 'iron', T.black, ir); bucket(o, 'cloth', [0.55, 0.5, 0.42], cl); bucket(o, 'brass', T.brass, br);
    return flush(o, 2.2);
  };
  // the gunsmith's bench (the merchant's hall, levelgen.js LG.shop), 2.4 by 0.8, its top at 0.92, its front to +z: thick boards on square
  // legs, a shelf under them with tins and a crate; at its west end a vise with a barrel held in it; an oiled mat with a gun laid open to
  // work on, its pins and springs set out beside it, a screwdriver, a file, a brush, an oil can and a rag; behind it a board on two posts
  // with the spanners in their sizes, pliers, a hammer, a hacksaw, a coil of wire and a roll of tape
  PROP.ar_bench = () => {
    const o = {}, wd = [], lg = [], ir = [], wn = [], br = [], cl = [];
    const L = 2.4, D = 0.8, H = 0.92, rod = (a, b, r, s, r2) => GEO().rod(a, b, r, s || 8, r2), ring = (R, t, at, rot, arc) => GEO().xf(new THREE.TorusGeometry(R, t, 6, 18, arc || TAU), at, rot);
    for (let k = 0; k < 4; k++) wd.push(cbx(L - (k % 2) * 0.03, 0.08, D / 4 - 0.006, 0.01, (hs(k, 1, 51) - 0.5) * 0.03, H - 0.04 + (hs(k, 2, 51) - 0.5) * 0.004, -D / 2 + D / 8 + k * D / 4, [(hs(k, 3, 51) - 0.5) * 0.006, 0, 0]));
    // (its front edge bound with an angle iron, screwed on)
    ir.push(cbx(L - 0.02, 0.05, 0.008, 0.002, 0, H - 0.03, D / 2 + 0.002), cbx(L - 0.02, 0.006, 0.04, 0.002, 0, H + 0.002, D / 2 - 0.018));
    for (let k = 0; k < 7; k++) wn.push(ball(0.009, [-L / 2 + 0.15 + k * 0.35, H - 0.03, D / 2 + 0.006], [1, 1, 0.5], 7, 5));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) lg.push(cbx(0.11, H - 0.08, 0.11, 0.012, sx * (L / 2 - 0.14), (H - 0.08) / 2, sz * (D / 2 - 0.1)));
      lg.push(cbx(0.06, 0.1, D - 0.24, 0.01, sx * (L / 2 - 0.14), H - 0.14, 0), cbx(0.06, 0.08, D - 0.24, 0.01, sx * (L / 2 - 0.14), 0.2, 0));
    }
    lg.push(cbx(L - 0.3, 0.1, 0.05, 0.01, 0, H - 0.14, D / 2 - 0.1), cbx(L - 0.3, 0.1, 0.05, 0.01, 0, H - 0.14, -D / 2 + 0.1));
    for (let k = 0; k < 3; k++) lg.push(cbx(L - 0.24, 0.028, 0.18, 0.005, (hs(k, 4, 51) - 0.5) * 0.02, 0.254, -0.19 + k * 0.19));
    // under it: two cartridge tins with their lids clamped, a low crate of stocks and odds
    for (const [x, z, ry] of [[-0.72, 0.02, 0.12], [-0.42, -0.05, -0.2]]) { const g = [cbx(0.14, 0.18, 0.28, 0.012, 0, 0.36, 0), cbx(0.15, 0.03, 0.29, 0.008, 0, 0.455, 0), cbx(0.05, 0.05, 0.012, 0.003, 0, 0.43, 0.148)]; bucket(o, 'iron', T.green, g.map((q) => xf(q, [x, 0, z], [0, ry, 0]))); ir.push(xf(ring(0.04, 0.005, [0, 0, 0], [0, HX, 0], Math.PI), [x, 0.47, z], [0, ry, 0])); }
    wd.push(cbx(0.6, 0.02, 0.36, 0.004, 0.55, 0.285, 0), cbx(0.6, 0.2, 0.02, 0.005, 0.55, 0.37, 0.18), cbx(0.6, 0.2, 0.02, 0.005, 0.55, 0.37, -0.18), cbx(0.02, 0.2, 0.36, 0.005, 0.25, 0.37, 0), cbx(0.02, 0.2, 0.36, 0.005, 0.85, 0.37, 0));
    lg.push(xf(ext([[-0.2, -0.05], [-0.02, -0.015], [0.08, -0.04], [0.12, 0.0], [0.2, 0.01], [0.2, 0.045], [-0.2, 0.05]], 0.04, 0.004), [0.55, 0.45, 0.05], [0.3, 0.5, 0.5])); ir.push(rod([0.35, 0.34, -0.1], [0.78, 0.52, -0.02], 0.013), rod([0.4, 0.33, 0.1], [0.74, 0.47, 0.12], 0.009));

    // the vise at the west end: a base bolted down, the body and its jaws, the slide and the screw to the front with its bar; a barrel in it
    const vx = -0.86, vz = 0.12, vy = H;
    ir.push(cbx(0.2, 0.03, 0.24, 0.006, vx, vy + 0.015, vz - 0.02), LA([[0.0005, 0], [0.08, 0], [0.08, 0.02], [0.055, 0.04], [0.055, 0.07], [0.0005, 0.07]], 16).translate(vx, vy + 0.03, vz - 0.02));
    ir.push(cbx(0.13, 0.1, 0.15, 0.014, vx, vy + 0.13, vz - 0.05), cbx(0.18, 0.055, 0.05, 0.008, vx, vy + 0.2, vz - 0.02), cbx(0.18, 0.055, 0.05, 0.008, vx, vy + 0.2, vz + 0.065), cbx(0.11, 0.11, 0.05, 0.01, vx, vy + 0.13, vz + 0.075), cbx(0.07, 0.05, 0.2, 0.006, vx, vy + 0.115, vz + 0.06));
    wn.push(cbx(0.17, 0.04, 0.008, 0.001, vx, vy + 0.2, vz + 0.008), cbx(0.17, 0.04, 0.008, 0.001, vx, vy + 0.2, vz + 0.038), rod([vx, vy + 0.115, vz + 0.1], [vx, vy + 0.115, vz + 0.2], 0.013), rod([vx - 0.1, vy + 0.13, vz + 0.19], [vx + 0.11, vy + 0.1, vz + 0.19], 0.007, 7), ball(0.013, [vx - 0.1, vy + 0.13, vz + 0.19]), ball(0.013, [vx + 0.11, vy + 0.1, vz + 0.19]));
    bucket(o, 'iron', T.worn, [xf(LA([[0.004, -0.36], [0.011, -0.36], [0.0115, -0.3], [0.0125, 0.0], [0.0145, 0.2], [0.0145, 0.26], [0.012, 0.262], [0.004, 0.262]], 14), [vx + 0.05, vy + 0.206, vz + 0.023], [0, 0, HX - 0.03])]);

    // the mat, a gun on it, its small parts by it in their order
    bucket(o, 'cloth', [0.36, 0.42, 0.32], [cbx(1.12, 0.008, 0.6, 0.003, 0.12, H + 0.004, 0.04, [0, 0.03, 0])]);
    bucket(o, 'cloth', [0.16, 0.16, 0.14], [xf(new THREE.CircleGeometry(0.07, 14), [0.5, H + 0.0095, 0.2], [-HX, 0, 0]), xf(new THREE.CircleGeometry(0.045, 12), [-0.28, H + 0.0095, -0.1], [-HX, 0, 0])]);
    const gun = armsFor('weapon', 1, 23, (d) => { const q = lenOf('weapon', d); return q > 0.6 && q < 1.05; })[0];
    if (gun) layArm(o, 'weapon', gun, M4(0.1, H + 0.045, -0.04, -HX, 0.05, 0), 1);
    for (let k = 0; k < 4; k++) wn.push(rod([-0.3 + k * 0.05, H + 0.013, 0.23 + hs(k, 5, 51) * 0.02], [-0.3 + k * 0.05 + 0.012, H + 0.013, 0.27 + hs(k, 6, 51) * 0.03], 0.004, 6));
    { const p = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU * 7; p.push([0.0 + i / 60 * 0.12, H + 0.018 + Math.cos(a) * 0.009, 0.25 + Math.sin(a) * 0.009]); } wn.push(tube(p, 0.0016, 4, false)); }
    for (let k = 0; k < 5; k++) br.push(LA([[0.0005, 0], [0.008, 0], [0.008, 0.004], [0.0035, 0.005], [0.0035, 0.016], [0.0005, 0.016]], 8).rotateZ(hs(k, 7, 51) * 1.4).translate(0.2 + k * 0.032, H + 0.013, 0.25 + hs(k, 8, 51) * 0.03));
    // a screwdriver, a file, a brush, the oil can and the rag
    wn.push(rod([0.42, H + 0.02, 0.27], [0.58, H + 0.014, 0.23], 0.0045, 6)); lg.push(rod([0.33, H + 0.022, 0.293], [0.43, H + 0.02, 0.268], 0.014, 8, 0.011));
    ir.push(cbx(0.2, 0.007, 0.024, 0.001, -0.5, H + 0.008, 0.3, [0, 0.25, 0])); lg.push(rod([-0.6, H + 0.014, 0.326], [-0.69, H + 0.014, 0.35], 0.012, 8, 0.015));
    lg.push(cbx(0.16, 0.012, 0.022, 0.003, 0.82, H + 0.016, 0.3, [0, -0.3, 0])); cl.push(cbx(0.06, 0.016, 0.02, 0.002, 0.755, H + 0.008, 0.28, [0, -0.3, 0]));
    ir.push(xf(LA([[0.0005, 0], [0.055, 0], [0.058, 0.008], [0.058, 0.06], [0.05, 0.075], [0.018, 0.11], [0.012, 0.12], [0.011, 0.14], [0.003, 0.26], [0.0005, 0.26]], 18), [0.92, H, 0.06], [0, 0, -0.0]), tube([[0.975, H + 0.02, 0.06], [1.015, H + 0.03, 0.06], [1.01, H + 0.075, 0.06], [0.965, H + 0.07, 0.06]], 0.004, 5, 10));
    cl.push(xf(new THREE.SphereGeometry(0.1, 12, 7).scale(1.3, 0.26, 0.9), [0.9, H + 0.018, -0.14], [0, 0.5, 0.05]), xf(new THREE.SphereGeometry(0.06, 9, 6).scale(1.2, 0.35, 0.8), [0.8, H + 0.022, -0.18], [0.1, 1.2, 0]));

    // the board behind it, and what hangs on it
    const bz = -D / 2 - 0.05, fz = bz + 0.03, bd = [];
    for (const sx of [-1, 1]) bd.push(cbx(0.09, 2.2, 0.08, 0.012, sx * (L / 2 - 0.06), 1.1, bz - 0.02));
    for (let i = 0; i < 6; i++) bd.push(cbx(0.375 + (hs(i, 1, 52) - 0.5) * 0.03, 0.98, 0.024, 0.004, -L / 2 + 0.24 + i * 0.385, 1.6, bz, [0, 0, (hs(i, 2, 52) - 0.5) * 0.006]));
    bd.push(cbx(L - 0.06, 0.07, 0.04, 0.008, 0, 2.11, bz + 0.012), cbx(L - 0.06, 0.06, 0.04, 0.008, 0, 1.09, bz + 0.012));
    const peg = (x, y) => ir.push(rod([x, y, bz], [x, y + 0.012, bz + 0.075], 0.006, 6));
    // (a spanner with both ends open: long s, its jaws w)
    const spanner = (s, w) => [cbx(s, w * 0.95, 0.007, 0.002, 0, 0, 0), ...[-1, 1].flatMap((sg) => { const cx = sg * (s / 2 + w * 0.55), k = w * 1.15; return [cbx(k * 0.9, w * 0.62, 0.009, 0.002, cx + sg * k * 0.5, w * 0.72, 0, [0, 0, sg * 0.12]), cbx(k * 0.9, w * 0.62, 0.009, 0.002, cx + sg * k * 0.5, -w * 0.72, 0, [0, 0, -sg * 0.12]), cbx(k * 0.7, w * 2.0, 0.009, 0.003, cx - sg * k * 0.1, 0, 0)]; })];
    for (let k = 0; k < 6; k++) { const x = -1.02 + k * 0.105, s = 0.3 - k * 0.03, w = 0.024 - k * 0.002; peg(x, 1.98); wn.push(...spanner(s, w).map((g) => xf(g, [x, 1.98 - s / 2 + 0.01, fz + 0.012], [0, 0, HX + (hs(k, 3, 52) - 0.5) * 0.06]))); }
    // pliers: two arms crossed at a pin
    peg(-0.28, 1.93);
    for (const s of [-1, 1]) { ir.push(tube([[-0.28 + s * 0.045, 1.7, fz + 0.012], [-0.28 + s * 0.04, 1.8, fz + 0.012], [-0.28 + s * 0.008, 1.9, fz + 0.012], [-0.28 - s * 0.012, 1.94, fz + 0.012], [-0.28 - s * 0.005, 1.99, fz + 0.012]], (t) => 0.008 - 0.002 * Math.abs(t - 0.6), 6, 14)); }
    wn.push(rod([-0.28, 1.91, fz], [-0.28, 1.91, fz + 0.026], 0.011, 10));
    // a hammer, head up on two pegs
    peg(-0.06, 1.96); peg(0.02, 1.96);
    lg.push(rod([-0.02, 1.6, fz + 0.02], [-0.02, 1.97, fz + 0.02], 0.015, 8, 0.011)); ir.push(cbx(0.13, 0.035, 0.035, 0.006, -0.02, 1.985, fz + 0.02), rod([0.045, 1.985, fz + 0.02], [0.062, 1.985, fz + 0.02], 0.021, 10));
    // a hacksaw: its frame, its blade, its grip
    peg(0.2, 1.95); peg(0.44, 1.95);
    ir.push(tube([[0.14, 1.79, fz + 0.016], [0.14, 1.93, fz + 0.016], [0.16, 1.945, fz + 0.016], [0.5, 1.945, fz + 0.016], [0.52, 1.93, fz + 0.016], [0.52, 1.79, fz + 0.016]], 0.007, 6, 26)); wn.push(cbx(0.38, 0.014, 0.0025, 0.0005, 0.33, 1.795, fz + 0.016)); lg.push(rod([0.525, 1.86, fz + 0.016], [0.6, 1.75, fz + 0.016], 0.015, 8, 0.013));
    // a coil of wire and a roll of tape, for the ones past mending
    peg(0.72, 1.98); for (let k = 0; k < 6; k++) wn.push(ring(0.085 + (k % 3) * 0.004, 0.0028, [0.72, 1.9, fz + 0.012 + k * 0.005], [0, 0, hs(k, 4, 52) * 3]));
    peg(0.96, 1.96); bucket(o, 'cloth', [0.72, 0.68, 0.58], [xf(LA([[0.03, -0.022], [0.06, -0.022], [0.062, -0.018], [0.062, 0.018], [0.06, 0.022], [0.03, 0.022]], 20), [0.96, 1.925, fz + 0.03], [HX, 0, 0]), cbx(0.044, 0.09, 0.002, 0.0005, 1.02, 1.89, fz + 0.03, [0, HX, 0.05])]);
    // files and drivers in a drilled rail under them
    lg.push(cbx(1.0, 0.03, 0.06, 0.006, 0.5, 1.5, fz + 0.03));
    for (let k = 0; k < 8; k++) { const x = 0.08 + k * 0.12, h = 0.12 + hs(k, 5, 52) * 0.08; (k % 2 ? ir : wn).push(k % 3 ? rod([x, 1.5 - h, fz + 0.03], [x, 1.5, fz + 0.03], 0.0045, 6) : cbx(0.014, h, 0.005, 0.001, x, 1.5 - h / 2, fz + 0.03)); lg.push(rod([x, 1.51, fz + 0.03], [x, 1.6 + hs(k, 6, 52) * 0.02, fz + 0.03], 0.011, 8, 0.014)); }
    bucket(o, 'woodDark', T.oak, wd); bucket(o, 'woodDark', T.oakD, lg); bucket(o, 'woodDark', [0.72, 0.65, 0.57], bd); bucket(o, 'iron', T.black, ir); bucket(o, 'iron', T.worn, wn); bucket(o, 'brass', T.brass, br); bucket(o, 'cloth', [0.55, 0.5, 0.42], cl);
    return flush(o, 2.2);
  };
  ARS.PROPS = Object.keys(PROP);
  if (G.GFX && G.GFX.PROP) Object.assign(G.GFX.PROP, PROP);

  // ---------------------------------------------------------------- setting it down
  // the dais and the three plinths on it (their spots: ARS.SPOTS, x, z, turn), the lamps, the racks along the side walls, the barred
  // cupboards behind the dais, crates by the walls. The walks from the way in to the three gates stay open
  ARS.DAIS = { x0: 13.2, x1: 26.8, z0: 11.4, z1: 17.4, y: 0.16 };
  ARS.SPOTS = [[15.4, 14.7, 0.3], [20, 14.1, 0], [24.6, 14.7, -0.3]];
  ARS.build = function (w, kind, W, D, cz) {
    const Pr = G.Props, put = Pr.put, PG = Pr.PG, Geo = G.GFX.Geo, DS = ARS.DAIS;
    const col = (x0, y0, z0, x1, y1, z1, surf) => w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'wood' });
    // a turned thing's box: its half sizes hx, hz turned by ry
    const colR = (x, z, hx, hz, ry, y0, y1, surf) => { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), ax = hx * c + hz * s, az = hx * s + hz * c; return col(x - ax, y0, z - az, x + ax, y1, z + az, surf); };
    // -- the dais: two courses of dressed stone, an iron edge round its top
    w.solid('block', DS.x0, 0, DS.z0, DS.x1, DS.y, DS.z1, { uv: 1.2, tint: [0.5, 0.48, 0.46] });
    for (const [x0, z0, x1, z1] of [[DS.x0, DS.z1 - 0.06, DS.x1, DS.z1], [DS.x0, DS.z0, DS.x1, DS.z0 + 0.06], [DS.x0, DS.z0, DS.x0 + 0.06, DS.z1], [DS.x1 - 0.06, DS.z0, DS.x1, DS.z1]]) w.visual('iron', x0 - 0.01, DS.y - 0.01, z0 - 0.01, x1 + 0.01, DS.y + 0.012, z1 + 0.01, { uv: 0.6, tint: T.black });
    // its slabs: joints cut across it
    for (let k = 1; k < 9; k++) { const x = DS.x0 + k * (DS.x1 - DS.x0) / 9 + (hs(k, 1, 41) - 0.5) * 0.3; w.visual('dark', x - 0.008, DS.y, DS.z0 + 0.07, x + 0.008, DS.y + 0.003, DS.z1 - 0.07, { uv: 1 }); }
    for (const z of [DS.z0 + 2, DS.z0 + 4]) w.visual('dark', DS.x0 + 0.07, DS.y, z - 0.008, DS.x1 - 0.07, DS.y + 0.003, z + 0.008, { uv: 1 });
    // -- the plinths
    const A = w.arsenal = { pads: [] };
    for (const [x, z, ry] of ARS.SPOTS) {
      put(w, 'ar_plinth', x, DS.y, z, ry);
      colR(x, z, ARS.PL.w / 2 + 0.07, ARS.PL.d / 2 + 0.07, ry, DS.y, DS.y + ARS.PL.top, 'stone');
      A.pads.push({ x, y: DS.y, z, ry });
      w.addLight(x + Math.sin(ry) * 1.0, 2.5, z + Math.cos(ry) * 1.0, { flame: 0, intensity: 1.5, range: 4.2, color: '#ffcf98', emit: false, prio: 1.2, steady: true });
    }
    // -- lamps at the dais's corners: an iron shaft on three feet, a fire basket on top
    const lamp = (x, z, y0, top, s) => {
      w.batch.geo('iron', Geo.lathe([[0.075, 0], [0.06, 0.06], [0.04, 0.12], [0.035, top - 0.2], [0.05, top - 0.12], [0.03, top - 0.06], [0.06, top]], 10), Pr.M(x, y0, z, 1, 1, 1, 0, 0, 0), { tint: [0.6, 0.58, 0.56] });
      for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.3; w.batch.geo('iron', Geo.rod([Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36], [Math.cos(a) * 0.05, 0.3, Math.sin(a) * 0.05], 0.022, 6), Pr.M(x, y0, z, 1, 1, 1, 0, 0, 0), { tint: [0.55, 0.53, 0.5] }); }
      Pr.brazier(w, x, y0 + top, z, s, false);
      w.roundCollider(x, z, 0.24, y0, y0 + top + 0.5, { surf: 'metal' }); // (its shaft and the basket on top: the feet spread under it are only ankle-high)
    };
    for (const [x, z] of [[DS.x0 + 0.45, DS.z0 + 0.45], [DS.x1 - 0.45, DS.z0 + 0.45], [DS.x0 + 0.45, DS.z1 - 0.45], [DS.x1 - 0.45, DS.z1 - 0.45]]) lamp(x, z, DS.y, 1.5, 0.36);
    // -- the side walls: a rack of guns, a rack of blades, a rack of guns; turned to the room
    for (const sx of [-1, 1]) {
      const x = sx < 0 ? 8.4 : W - 8.4, ry = sx < 0 ? HX : -HX;
      // (a rack's front is the room's side: its own +z, turned. A gun rack is solid from its boards to the line of the guns standing in it;
      // a rack of blades is an open frame, seen through between its arms and stopping you as a grate does)
      const out = (z0, z1) => (sx < 0 ? [x + z0, x + z1] : [x - z1, x - z0]);
      for (const z of [12.6, 21.2]) { const [a, b] = out(-0.26, 0.08); col(a, 0, z - 0.97, b, 2.08, z + 0.97); }
      put(w, sx < 0 ? 'ar_gunrack_a' : 'ar_gunrack_b', x, 0, 12.6, ry);
      put(w, sx < 0 ? 'ar_gunrack_b' : 'ar_gunrack_a', x, 0, 21.2, ry);
      put(w, sx < 0 ? 'ar_swordrack_a' : 'ar_swordrack_b', x - sx * 0.05, 0, 16.9, ry);
      { const [a, b] = out(-0.14, 0.22); w.addCollider(a - sx * 0.05, 0, 16.9 - 0.62, b - sx * 0.05, 1.62, 16.9 + 0.62, { surf: 'wood', tag: 'grate' }); }
      for (const z of [14.85, 18.95]) lamp(x, z, 0, 1.6, 0.34);
      w.addLight(x - sx * 1.6, 2.8, 16.9, { flame: 0, intensity: 1.4, range: 7, color: '#ffd2a0', emit: false, prio: 0.8, steady: true });
    }
    // -- the barred cupboards behind the dais, turned to it
    // (its body of boards; in front of it the leaves of bars, seen through and stopping you as a grate does)
    for (const [x, ry] of [[15.0, 0.1], [25.0, -0.1]]) {
      put(w, 'ar_cage', x, 0, 8.4, ry);
      const zc = 8.4 - 0.045 * Math.cos(ry), xc = x - 0.045 * Math.sin(ry); colR(xc, zc, 0.98, 0.3, ry, 0, 2.23);
      const zb = 8.4 + 0.3 * Math.cos(ry), xb = x + 0.3 * Math.sin(ry), c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), ax = 0.96 * c + 0.05 * s, az = 0.96 * s + 0.05 * c;
      w.addCollider(xb - ax, 0, zb - az, xb + ax, 2.23, zb + az, { surf: 'metal', tag: 'grate' });
    }
    // -- crates: stacked by the cupboards and by the gates' walls, one open near the way in; a barrel of polearms, the cleaning table
    const crates = [[17.15, 8.3, 0.06, 0], [17.1, 8.32, -0.1, 1], [22.85, 8.3, -0.05, 0], [7.2, 8.6, 0.3, 0], [7.0, 9.3, -0.2, 0], [7.15, 8.95, 0.12, 1], [32.8, 8.8, -0.25, 0], [33.0, 9.6, 0.2, 0],
      [5.3, 14.9, 1.5, 0], [5.25, 15.0, 1.62, 1], [5.4, 18.9, 1.4, 0], [34.7, 14.6, -1.5, 0], [34.6, 19.1, -1.62, 0], [34.65, 19.0, -1.5, 1]];
    for (const [x, z, ry, lv] of crates) { put(w, 'ar_crate', x, lv * 0.43, z, ry, 1, { tint: [0.9 + hs(x, z, 1) * 0.2, 0.9 + hs(x, z, 2) * 0.15, 0.9 + hs(x, z, 3) * 0.1] }); if (!lv) colR(x, z, 0.42, 0.25, ry, 0, 0.43 * (crates.some((c) => c[3] && Math.abs(c[0] - x) < 0.3 && Math.abs(c[1] - z) < 0.3) ? 2 : 1)); }
    put(w, 'ar_crate_open', 6.6, 0, 26.4, 0.35); colR(6.6, 26.4, 0.42, 0.25, 0.35, 0, 0.45); col(6.4, 0, 26.6, 6.9, 0.6, 27.0);
    put(w, 'ar_barrel', 33.6, 0, 26.6, 0.2); w.roundCollider(33.6, 26.6, 0.34, 0, 0.9, { surf: 'wood' });
    put(w, 'ar_table', 31.2, 0, 24.6, -0.25); colR(31.2, 24.6, 0.86, 0.37, -0.25, 0.7, 0.88); // (its top: open under it between the trestles)
    // spent cartridges and scraps of oiled rag about the table and the crates
    for (let i = 0; i < 26; i++) {
      const t = i < 14, a = hs(i, 1, 51) * TAU, r = 0.3 + hs(i, 2, 51) * 1.3, x = (t ? 31.2 : 7.1) + Math.cos(a) * r, z = (t ? 24.6 : 9.0) + Math.sin(a) * r * 0.8;
      Pr.inst(w, 'brass', PG.cyl8 || PG.cyl, Pr.M(x, 0.006, z, 0.006, 0.026, 0.006, HX, a, 0), T.brass);
    }
    // a warm light over the room
    w.addLight(20, 5.2, 17, { flame: 0, intensity: 4, range: 14, color: '#ffd9a8', emit: false, prio: 1 });
    // no grass on the dais and round the furniture
    const bare = [[DS.x0 - 0.4, DS.z0 - 0.4, DS.x1 + 0.4, DS.z1 + 0.4], [13.5, 7.5, 26.5, 9.4]];
    if (w._inst) for (const q of w._inst.values()) {
      if (!/^tuft/.test(q.mk)) continue;
      for (let i = q.m.length - 1; i >= 0; i--) { const e = q.m[i].elements, x = e[12], z = e[14]; if (bare.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3])) { q.m.splice(i, 1); q.c.splice(i, 1); } }
    }
  };

  // ---------------------------------------------------------------- the three weapons on their cradles
  let S = null;   // { w, rec, offers: [{ i, kind, obj, pad, g, lift, disp, cradle, hatch: [a, b], plate, pos, up, sink, shut, gone }], lastT, take }
  const mats = {};
  const TX = (n) => (G.GFX && G.GFX.tex ? G.GFX.tex(n) : null);
  // the moving iron and leather (their own: the world's materials are drawn with each part's tint, which a mesh of its own has not)
  const matOf = (w, k) => {
    if (mats[k]) return mats[k];
    const o = k === 'leather' ? { color: 0x4a3222, roughness: 0.85, metalness: 0, tex: 'leather', uvk: 5 } : { color: 0x6c6862, roughness: 0.55, metalness: 0.75, tex: 'steel', uvk: 3 };
    const m = new THREE.MeshStandardMaterial({ color: o.color, roughness: o.roughness, metalness: o.metalness });
    const t = TX(o.tex); if (t) { m.map = t.map; m.normalMap = t.normalMap; m.roughnessMap = t.orm; m.aoMap = t.orm; m.userData.uvk = o.uvk; }
    return (mats[k] = m);
  };
  const enamel = (rc) => mats['en' + rc] || (mats['en' + rc] = new THREE.MeshStandardMaterial({ color: new THREE.Color(rc).multiplyScalar(0.7), emissive: new THREE.Color(rc).multiplyScalar(0.06), metalness: 0.25, roughness: 0.3 }));
  let geoC = null;
  const geos = () => geoC || (geoC = { cradle: ARS.cradleGeo(), hatch: ARS.hatchGeo(), boss: new THREE.SphereGeometry(0.034, 18, 8, 0, TAU, 0, Math.PI / 2).rotateX(HX).scale(1, 1, 0.45) });
  // a weapon's model laid on its cradle: its length across, its side to the front and up, leaning back; made no longer than 1.12
  ARS.LEAN = 1.08;
  function display(kind, obj) {
    const root = modelOf(kind, obj); if (!root) return new THREE.Group();
    const O = orient(root, kind), c = new THREE.Vector3().addVectors(O.min, O.max).multiplyScalar(0.5);
    const rot = new THREE.Group(); rot.add(root); rot.quaternion.setFromRotationMatrix(O.R); rot.position.copy(c).negate();
    const sc = new THREE.Group(); sc.add(rot);
    let k = Math.min(1.5, Math.max(1, 0.75 / Math.max(0.05, O.len))); if (O.len * k > 1.12) k = 1.12 / O.len;
    sc.scale.setScalar(k);
    const lean = new THREE.Group(); lean.add(sc); lean.rotation.x = -ARS.LEAN;
    lean.position.y = 0.14 + Math.max(0.02, (O.max.y - O.min.y) * k * 0.5 * Math.cos(ARS.LEAN) + (O.max.z - O.min.z) * k * 0.5 * Math.sin(ARS.LEAN)) * 0.45;
    lean.userData.len = O.len * k; lean.userData.O = O;
    root.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    return lean;
  }
  function makeOffer(w, pad, i, q) {
    const obj = objOf(q); if (!obj) return null;
    const G0 = geos(), rc = G.ui.R(obj.rarity);
    const g = new THREE.Group(); g.position.set(pad.x, pad.y, pad.z); g.rotation.y = pad.ry;
    const lift = new THREE.Group(); lift.position.y = ARS.PL.top - 0.03; g.add(lift);
    const cradle = new THREE.Group();
    cradle.add(new THREE.Mesh(G0.cradle.iron, matOf(w, 'iron')), new THREE.Mesh(G0.cradle.leather, matOf(w, 'leather')));
    cradle.children.forEach((m) => { m.castShadow = true; m.receiveShadow = true; });
    lift.add(cradle);
    const disp = display(q.kind, obj); lift.add(disp);
    const hatch = [-1, 1].map((sz) => { const h = new THREE.Mesh(G0.hatch, matOf(w, 'iron')); h.rotation.y = sz > 0 ? 0 : Math.PI; h.position.set(0, ARS.PL.top - 0.012, 0); h.userData.sz = sz; h.visible = false; h.receiveShadow = true; g.add(h); return h; });
    // the rarity: an enamelled boss on the front plate, in its colour (no light of its own)
    const plate = new THREE.Mesh(G0.boss, enamel(rc)); plate.position.set(0, 0.465, ARS.PL.d / 2 + 0.002); g.add(plate);
    w.group.add(g);
    const pos = new THREE.Vector3(pad.x, pad.y + ARS.PL.top + 0.18, pad.z);
    return { i, kind: q.kind, id: q.id, obj, pad, g, lift, disp, cradle, hatch, plate, pos, up: 0, sink: 0, shut: 0, gone: false, upSnd: false };
  }
  function clearOffers() { if (S) for (const o of S.offers) if (o && o.g && o.g.parent) o.g.parent.remove(o.g); }
  function place(w, rec) {
    clearOffers();
    const A = w.arsenal; S = { w, rec, offers: [], lastT: G.game.time, take: null };
    rec.ids.forEach((q, i) => { const pad = A.pads[i]; if (!pad) return; const o = makeOffer(w, pad, i, q); if (o) S.offers.push(o); });
    if (rec.took >= 0) settle();
  }
  // the room as it is once a weapon was taken: every cradle down, every hatch shut
  function settle() {
    for (const o of S.offers) { o.sink = 1; o.shut = 1; o.up = 0; o.gone = true; if (o.i === S.rec.took) o.disp.visible = false; pose(o); }
  }
  ARS.setup = function (kind) {
    const w = G.world, GM = G.game;
    if (!w || !w.arsenal || !ARS.KINDS.includes(kind)) return;
    let rec = GM.run.ars;
    if (!rec || rec.a !== GM.area || !Array.isArray(rec.ids)) rec = GM.run.ars = { a: GM.area, ids: ARS.roll(GM.area), took: -1, got: true };
    place(w, rec);
    GM.objective = { icon: '🗃️', text: () => (S && S.rec.took >= 0 ? '武器を受け取った ／ 準備ができたら門へ' : `${G.KDo('interact', '台座の武器を1つ選んで持って行け')} ／ 準備ができたら門へ`), done: true };
    addMove();
  };

  // ---------------------------------------------------------------- each frame (from game.js updateInteraction)
  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  function pose(o) {
    const L = ARS.PL;
    // up: risen to the hand (a hand's breadth and tilted toward you); sink: down through the slot; shut: the hatches across it
    const u = ease(o.up), s = ease(o.sink);
    o.lift.position.y = L.top - 0.03 + u * 0.17 - s * 0.66;
    o.disp.rotation.x = -ARS.LEAN + u * 0.28;
    o.disp.position.z = u * 0.03;
    const h = ease(o.shut);
    for (const m of o.hatch) { m.visible = h > 0.001; m.position.z = m.userData.sz * (L.sd / 4 + 0.005 + (1 - h) * (L.sd / 2 - 0.01)); }
  }
  ARS.consider = function (consider) {
    const w = G.world, GM = G.game, P = G.player;
    if (!S || S.w !== w || !w || !w.arsenal) return;
    // the mid-area save put back what was taken (its record is a new object): the room laid out again as it was
    if (GM.run.ars !== S.rec && GM.run.ars && GM.run.ars.a === GM.area) {
      const r = GM.run.ars, same = r.ids && r.ids.length === S.rec.ids.length && r.ids.every((q, i) => q.id === S.rec.ids[i].id);
      if (!same) place(w, r); else { S.rec = r; if (r.took >= 0) settle(); }
      S.take = null;
      if (r.took >= 0 && !r.got) give(S.offers.find((o) => o.i === r.took), true);
    }
    const dt = Math.max(0, Math.min(0.1, GM.time - S.lastT)); S.lastT = GM.time;
    tick(dt);
    if (S.rec.took >= 0) return;
    for (const o of S.offers) consider(o.pos, 0.75, { type: 'arsenal', o, prompt }, 3.6);
  };
  function tick(dt) {
    const P = G.player, now = G.game.time;
    // the cradle you stand nearest (within 2.6 m) rises
    let near = null, nd = 2.6;
    if (S.rec.took < 0 && P && P.pos) for (const o of S.offers) { const d = Math.hypot(P.pos.x - o.pad.x, P.pos.z - o.pad.z); if (d < nd) { nd = d; near = o; } }
    for (const o of S.offers) {
      if (!o.gone) {
        const tgt = o === near ? 1 : 0;
        o.up += Math.sign(tgt - o.up) * Math.min(Math.abs(tgt - o.up), dt * (tgt ? 2.6 : 1.8));
        if (tgt && !o.upSnd) { o.upSnd = true; if (G.sfx.mech) G.sfx.mech('boltBack', 0, 0.35); if (G.sfx.chain) G.sfx.chain(0.32, 0.18); }
        if (!tgt && o.up < 0.3) o.upSnd = false;
      } else if (o.t0 !== undefined) {
        // going down: the cradle first (1.3 s), then the hatches slide shut (0.45 s)
        const t = now - o.t0;
        o.up = Math.max(0, o.up - dt * 2.5);
        o.sink = Math.min(1, Math.max(0, t / 1.3));
        o.shut = Math.min(1, Math.max(0, (t - 1.3) / 0.45));
        if (o.shut >= 1 && !o.shutSnd) { o.shutSnd = true; if (G.sfx.impact) G.sfx.impact(o.pos.clone().setY(o.pad.y + ARS.PL.top), 'metal'); if (G.fx && G.fx.dust) G.fx.dust(o.pos.clone().setY(o.pad.y + ARS.PL.top + 0.02), new THREE.Vector3(0, 1, 0), 0x6e665a, 5); }
        if (o.shut >= 1) delete o.t0;
      }
      pose(o);
    }
    // the hand closing on the weapon: it leaves the cradle; at the motion's end it is yours (by the motion's own clock: a motion cut
    // short - a weapon switched, a skill - hands it over at once)
    const tk = S.take;
    if (tk) {
      const c = G.CastAnim && G.CastAnim.current(), t = c && c.id === 'arsenal_take' ? c.t : null;
      if (!tk.gripped && (t === null || t >= tk.hit)) { tk.gripped = true; tk.o.disp.visible = false; if (G.sfx.mech) G.sfx.mech('grab', 0, 0.8); lowerAll(tk.o); }
      if (t === null || t >= tk.dur - 0.04) { S.take = null; give(tk.o); }
    }
  }
  // the others (and the chosen one's empty cradle) go down into their plinths
  function lowerAll(chosen) {
    const now = G.game.time;
    for (const o of S.offers) {
      if (o.gone) continue;
      o.gone = true; o.t0 = now + (o === chosen ? 0.35 : 0);
    }
    const mid = S.offers.find((o) => o !== chosen) || chosen;
    if (G.sfx.stoneGrind) G.sfx.stoneGrind(mid.pos, 1.3);
    if (G.sfx.chain) G.sfx.chain(1.2, 0.32);
  }

  // ---------------------------------------------------------------- choosing
  const handsFree = (o) => { const P = G.player; return o.kind === 'melee' ? !P.melee || P.melee.id === (G.BARE_MELEE || 'fists') : P.weapons.length < P.stats.weaponSlots; };
  const itemOf = (o) => (o.kind === 'melee' ? G.game.meleeItem(G.weapons.makeMelee(o.id)) : G.game.gunItem(G.weapons.make(o.id)));
  const roomFor = (o) => { if (handsFree(o)) return true; const P = G.player; const it = itemOf(o); return !!(P.bag && G.Inv.findSpot(P.bag, it)); };
  function prompt(best, I) {
    const o = best.o, ob = o.obj, P = G.player, GM = G.game;
    const info = GM.describeOffer({ kind: o.kind, obj: ob });
    const free = handsFree(o), room = free || roomFor(o);
    // (its own effect on a line of its own, then where it goes and what becomes of the other two: each on its line, as the shop's
    // notes are put under what it says of the ware - game.js withShopNote)
    const lines = [];
    if (o.kind === 'weapon' && G.traitInfo(ob)) { const t = G.traitInfo(ob); lines.push(`${t.icon} ${t.name}: ${t.desc}`); }
    if (o.kind === 'melee' && ob.traitDesc) lines.push('✦ ' + ob.traitDesc);
    if (!room) lines.push('⚠ インベントリに空きがない');
    else if (free) lines.push(o.kind === 'melee' ? '素手の代わりにそのまま持つ' : '空いている武器枠にそのまま持つ');
    else lines.push(`インベントリへ入れる`);
    lines.push('選ばなかった2つは台座に沈む');
    const note = lines.join('<br>');
    G.ui.showInteract({ offer: { kind: o.kind, obj: ob, bare: true }, own: lines.slice(-2).join('<br>'), key: 'ars' + o.i + ob.id + P.wIdx + P.weapons.length + (P.melee && P.melee.id) + G.Inv.ver + (room ? 1 : 0), icon: ob.icon, el: G.Elem && G.Elem.tagOf ? G.Elem.tagOf(ob) : '', name: ob.name, rc: G.ui.R(ob.rarity), cat: info.cat, desc: G.U.esc(ob.desc || ''), stats: info.stats, note, action: '持って行く' });
    if (I.hit('interact')) take(o);
  }
  function take(o) {
    if (!S || S.rec.took >= 0 || S.take) return false;
    if (!roomFor(o)) { G.ui.toastSmall('🎒 インベントリに空きがない'); G.sfx.ui('deny'); return false; }
    S.rec.took = o.i; S.rec.got = false;
    ARS._prop = held(o);
    const played = addMove() && G.CastAnim.play('arsenal_take');
    if (played) { const inf = G.CastAnim.info('arsenal_take'); S.take = { o, hit: inf.hit, dur: inf.dur, gripped: false }; }
    else { o.disp.visible = false; lowerAll(o); give(o); }
    G.save.mark && G.save.mark('items', o.id);
    return true;
  }
  ARS.take = (i) => { const o = S && S.offers.find((x) => x.i === i); return o ? take(o) : false; };
  // the weapon into your hands when they are free, else into the bag (the way a weapon on the ground is picked up: inventory.js pickUp)
  function give(o, quiet) {
    if (!o || !S) return;
    S.rec.got = true;
    const GM = G.game, P = G.player, it = itemOf(o);
    if (handsFree(o)) { if (o.kind === 'melee') GM.takeMelee(it, true); else GM.takeGun(it, true); }
    else if (G.Inv.stow(P, it) > 0) { G.Inv.dropToGround(it, o.pos.clone()); G.ui.toastSmall('🎒 インベントリに空きがない'); }
    else { const d = G.Inv.def(it); G.ui.toastSmall(`🎒 ${d.icon} ${d.name} をインベントリへ`); }
    if (!quiet) G.sfx.ui('select');
  }

  // ---------------------------------------------------------------- the hand that takes it (一人称)
  // The right hand goes out and down to the cradle, open, closes on the weapon at its middle, lifts it and draws it back to you, and
  // lowers out of sight; the weapon you hold is lowered for it. The weapon in the hand is its own model, laid across the palm
  const REST_Q = [-0.4, 0.1, 0.5];
  ARS._prop = null;
  function held(o) {
    const root = modelOf(o.kind, o.obj); if (!root) return null;
    const O = orient(root, o.kind);
    const rot = new THREE.Group(); rot.add(root); rot.quaternion.setFromRotationMatrix(O.R);
    const g = new THREE.Group(); g.add(rot);
    // (held where the hand holds it - the model's origin, a grip or a hilt - under the palm, its length out ahead and to the left)
    g.position.set(0.0, -0.045, -0.07); g.rotation.set(0.15, -1.0, 0.1);
    g.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; m.castShadow = false; } });
    g.visible = false;
    return g;
  }
  function addMove() {
    const CA = G.CastAnim; if (!CA) return false;
    if (ARS._moved) return true;
    ARS._moved = true;
    CA.move('ars_take', () => {
      const a = 0.34, g = a + 0.09, back = g + 0.36, end = back + 0.4;
      return { dur: end, hit: g, main: [
        { t: 0, p: [0.2, -0.33, -0.3], q: [-0.2, 0, 0.3], f: 'relax' },
        { t: a * 0.65, p: [0.12, -0.3, -0.56], q: [0.2, 0, 0.1], f: 'clawOpen', e: 'o' },
        { t: a, p: [0.08, -0.34, -0.64], q: [0.32, 0, 0.04], f: 'clawOpen', e: 'q' },
        { t: g, p: [0.08, -0.335, -0.635], q: [0.32, 0, 0.04], f: 'hold', e: 'o' },
        { t: g + 0.06, p: [0.085, -0.32, -0.62], f: 'hold', e: 'b' },
        { t: back, p: [0.17, -0.25, -0.44], q: [0.05, 0.25, 0.3], f: 'hold', e: 'q' },
        { t: end, p: 'rest', q: REST_Q, f: 'hold', e: 'i' }],
        body: [{ t: 0 }, { t: a, d: 0.035, p: -0.11, f: 0.12 }, { t: g + 0.05, d: 0.036, p: -0.1, f: 0.1 }, { t: back, d: 0.01, p: -0.03 }, { t: end }],
        jolt: [[g, 0.03]],
        snd: [[0, 'cl', 0.7], [back, 'sw', 0.18, 0.12]],
        tick: (c, t) => { if (c.prop) c.prop.visible = t >= g; },
        prop: () => ARS._prop };
    });
    CA.table({ arsenal_take: { m: 'ars_take', side: 'R' } });
    return true;
  }
  ARS.addMove = addMove;
  ARS.state = () => S;

  // ---------------------------------------------------------------- the merchant's hall (levelgen.js LG.shop)
  // Its weapons stall is a wall rack of this armoury's make: the guns and blades for sale lie across iron pegs on it, and the one bought
  // is taken off it by the same hand as a plinth's (arsenal_take). The armoury itself stays as it is (off in the gates' draw).
  //  - ARS.kit: the shaping tools above, for the hall's stalls (levelgen.js builds them turned to the middle of the hall)
  //  - 'ar_shoprack' (G.GFX.PROP): the bare rack, its front to +z, ARS.RACK wide; its three bays' pegs at ARS.RACK.peg high
  //  - ARS.rackDisplay(kind, obj): a ware as it lies on the pegs (its length along x, its side to the front)
  //  - ARS.rackTake(kind, obj, mesh, after): the hand reaches for it; at the grip the ware leaves the rack (mesh hidden); after() when
  //    the move is done (or at once when it cannot be played): the weapon is put in the hand only then, as a plinth's is
  ARS.kit = { cbx, boxUV, part, bucket, flush, xf, ext, tube, ball, LA, rect, hs, T, HX, TAU };
  ARS.RACK = { w: 5.4, h: 2.75, sill: 0.55, sd: 0.5, board: 0.14, bays: [-1.65, 0, 1.65], peg: 1.42, pz: 0.3 };
  PROP.ar_shoprack = () => {
    const R = ARS.RACK, o = {}, wd = [], dk = [], ir = [], br = [], rv = [];
    const hw = R.w / 2;
    // the sill: a low chest of drawers the length of the rack, a moulded top, iron corners
    wd.push(cbx(R.w, R.sill - 0.06, R.sd - 0.02, 0.012, 0, (R.sill - 0.06) / 2, R.sd / 2 - 0.01));
    wd.push(cbx(R.w + 0.08, 0.06, R.sd + 0.05, 0.014, 0, R.sill - 0.03, R.sd / 2));
    for (let k = 0; k < 6; k++) { const x = -hw + 0.47 + k * (R.w - 0.94) / 5; dk.push(cbx(0.72, 0.3, 0.02, 0.006, x, 0.25, R.sd - 0.005)); br.push(xf(new THREE.TorusGeometry(0.03, 0.006, 5, 12, Math.PI), [x, 0.27, R.sd + 0.012], [0, 0, Math.PI])); rv.push(ball(0.012, [x, 0.3, R.sd + 0.008], [1, 1, 0.6])); }
    for (const sx of [-1, 1]) ir.push(cbx(0.06, R.sill - 0.08, 0.06, 0.006, sx * (hw - 0.02), (R.sill - 0.08) / 2, R.sd - 0.02));
    // the back: boards on end, a little uneven, between two stout posts and a post at each bay's side
    for (let k = 0; k < 18; k++) { const x = -hw + 0.15 + k * (R.w - 0.3) / 17; dk.push(cbx((R.w - 0.3) / 17 - 0.006, R.h - R.sill - 0.1, 0.035, 0.006, x, R.sill + (R.h - R.sill - 0.1) / 2, 0.02, [0, 0, (hs(k, 3, 61) - 0.5) * 0.006])); }
    for (const x of [-hw + 0.06, -0.82, 0.82, hw - 0.06]) wd.push(cbx(0.13, R.h - R.sill, 0.13, 0.014, x, R.sill + (R.h - R.sill) / 2, 0.065));
    // the head: a cornice board over it, a carved rail under it; the bays' rails at the pegs' foot and over them
    wd.push(cbx(R.w + 0.16, 0.12, 0.22, 0.016, 0, R.h + 0.02, 0.09), cbx(R.w, 0.08, 0.06, 0.01, 0, R.h - 0.1, 0.07));
    for (const y of [R.peg - 0.42, R.peg + 0.62]) wd.push(cbx(R.w - 0.12, 0.05, 0.05, 0.008, 0, y, 0.06));
    // each bay: two iron hooks, their ends turned up; a backing plate under each, riveted; a brass plate under the bay
    for (const bx of R.bays) {
      for (const sx of [-1, 1]) {
        const x = bx + sx * 0.36;
        ir.push(cbx(0.06, 0.16, 0.012, 0.003, x, R.peg - 0.04, 0.045));
        for (const dy of [-0.09, 0.03]) rv.push(ball(0.008, [x, R.peg + dy, 0.053], [1, 1, 0.6]));
        ir.push(tube([[x, R.peg - 0.04, 0.05], [x, R.peg - 0.05, R.pz - 0.06], [x, R.peg - 0.03, R.pz], [x, R.peg + 0.04, R.pz + 0.01]], 0.011, 6));
      }
      br.push(cbx(0.34, 0.07, 0.012, 0.004, bx, R.peg - 0.36, 0.06));
    }
    // iron straps where the posts take the sill and the head, riveted
    for (const x of [-hw + 0.06, hw - 0.06]) for (const y of [R.sill + 0.1, R.h - 0.12]) { ir.push(cbx(0.15, 0.12, 0.012, 0.003, x, y, 0.135)); for (const dy of [-0.035, 0.035]) rv.push(ball(0.008, [x, y + dy, 0.143], [1, 1, 0.6])); }
    // (its wood a shade darker than the armoury's own: under the stall's warm lamp it stood out light against the stall's dark posts)
    bucket(o, 'woodDark', [0.55, 0.49, 0.44], wd); bucket(o, 'wood', [0.4, 0.355, 0.32], dk); bucket(o, 'iron', T.black, ir); bucket(o, 'brass', T.brass, br); bucket(o, 'iron', T.iron, rv);
    return flush(o, 2.2);
  };
  if (G.GFX && G.GFX.PROP) G.GFX.PROP.ar_shoprack = PROP.ar_shoprack;
  ARS.PROPS = Object.keys(PROP);
  // a ware as it lies across the pegs: its length along x (the grip to +x), its side to the front, its middle at the origin; a short one
  // shown larger (a pistol is not lost on the rack), none longer than 1.3
  ARS.rackDisplay = function (kind, obj) {
    const root = modelOf(kind, obj); if (!root) return new THREE.Group();
    const O = orient(root, kind), c = new THREE.Vector3().addVectors(O.min, O.max).multiplyScalar(0.5);
    // (the turn applied first, then the middle - found after the turn - taken back)
    const rot = new THREE.Group(); rot.add(root); rot.quaternion.setFromRotationMatrix(O.R);
    const inner = new THREE.Group(); inner.add(rot); inner.position.copy(c).negate();
    const g = new THREE.Group(); g.add(inner);
    let k = Math.min(1.6, Math.max(1, 0.8 / Math.max(0.05, O.len))); if (O.len * k > 1.3) k = 1.3 / O.len;
    g.scale.setScalar(k);
    g.userData.len = O.len * k; g.userData.lo = (O.min.y - c.y) * k;
    root.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    return g;
  };
  // the hand that takes a ware off the rack. One at a time: a second while one is under way finishes the first at once
  let R = null;
  ARS.rackTake = function (kind, obj, mesh, after) {
    if (R) { const r = R; R = null; if (r.mesh) r.mesh.visible = false; try { r.after(); } catch (e) { console.error(e); } }
    ARS._prop = held({ kind, obj });
    const played = addMove() && G.CastAnim.play('arsenal_take');
    if (!played) { if (mesh) mesh.visible = false; after(); return false; }
    const inf = G.CastAnim.info('arsenal_take');
    R = { mesh, after, hit: inf.hit, dur: inf.dur, gripped: false, seen: false };
    if (G.sfx.mech) G.sfx.mech('boltBack', 0, 0.35);
    return true;
  };
  // each frame (game.js updateInteraction, through ARS.consider): the ware leaves the rack at the grip, the weapon is yours at the end
  function rackTick() {
    const r = R; if (!r) return;
    const c = G.CastAnim && G.CastAnim.current(), t = c && c.id === 'arsenal_take' ? c.t : null;
    if (t !== null) r.seen = true;
    if (!r.gripped && (t === null || t >= r.hit)) { r.gripped = true; if (r.mesh) r.mesh.visible = false; if (G.sfx.mech) G.sfx.mech('grab', 0, 0.8); }
    if (t === null || t >= r.dur - 0.04) { R = null; try { r.after(); } catch (e) { console.error(e); } }
  }
  ARS.rackBusy = () => !!R;
  const cons0 = ARS.consider;
  ARS.consider = function (consider) { rackTick(); return cons0(consider); };
})();
