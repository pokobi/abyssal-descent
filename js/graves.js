'use strict';
// Spawn graves: a mound with a headstone, wrapped in a pale unholy glow. Stand near one for about three seconds and something climbs out:
// one random foe (the area's usual pool) rises in its place and the grave is gone. While you linger it stirs (the stone shakes, wisps climb, the
// ground rumbles) so you can leave in time; step away and it settles again.
// They do not care about the area's foe cap or its waves, they keep working after the area is cleared, and the foe a grave raises does not count
// towards the objective (see GM.onEnemyKilled / GM.spawnEnemy in game.js). Stay away from a grave and nothing happens.
// Rare on the first two fields, fairly common on the third (mostly inside the barred rooms), a little more on the fourth (strata.js).
(function () {
  const Gr = (G.Graves = { list: [], TRIGGER: 7.5, DWELL: 3 });
  const V = G.U.V;
  let heap = null, rift = null, ringTex = null, hazeTex = null, earthM = null, outMats = {};

  // ---- generation: only a record on the world; the meshes are made when the world is set up ----
  Gr.add = function (w, x, y, z, ry) { (w.graves = w.graves || []).push({ x, y, z, ry: ry || 0 }); };
  // tier 1 / 2: the first two fields, where a grave is a rare find
  Gr.scatter = function (w, rng, occ, W, D, tier) {
    if (!rng.chance(tier === 1 ? 0.2 : 0.25)) return;
    const n = rng.chance(0.15) ? 2 : 1;
    for (let i = 0; i < n; i++) { const r = occ.place(rng, 2, 2, 1.5, 30); if (!r) continue; const y = G.Terrain ? G.Terrain.flat(w, r.x0, r.z0, r.x1, r.z1, 0.3) : 0; if (y != null) Gr.add(w, r.x0 + 1, y, r.z0 + 1, rng.range(0, 6)); } // (on ground of its own, only where it lies flat)
  };

  // a soft ring on the ground (made once)
  function makeRing() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 18, 64, 64, 62); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  // the haze over it: it stands on the ground and is gone before it touches it (one cut by the ground showed a straight edge there)
  function makeHaze() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 78, 4, 64, 78, 62); gr.addColorStop(0, 'rgba(255,255,255,0.8)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.42)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.globalCompositeOperation = 'destination-in'; const f = g.createLinearGradient(0, 128, 0, 76); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(0.1, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  // thin back-face shells: a faint outline (hidden by anything in front of it, like any other mesh)
  const outlineMat = (col) => outMats[col] || (outMats[col] = new THREE.MeshBasicMaterial({ color: col, side: THREE.BackSide, transparent: true, opacity: 0.34, depthWrite: false }));

  // A grave laid out on a deck before the chest that came to stand there: it goes to the nearest place about it that is level, clear and away
  // from what is opened or worked (its headstone stood in the chest). No dice: the same on every screen
  const byIt = (w, x, y, z, m) => (w.interactables || []).some((q) => q.pos && Math.abs(q.pos.y - y) < 2.5 && Math.hypot(q.pos.x - x, q.pos.z - z) < m);
  function settle(w, d) {
    const hx = d.x - 0.715 * Math.sin(d.ry), hz = d.z - 0.715 * Math.cos(d.ry); // (the headstone, at its head)
    if (!byIt(w, hx, d.y, hz, 1.25) && !byIt(w, d.x, d.y, d.z, 1.4)) return;
    const flat = (x, z) => { for (const [a, b] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2], [0.9, 0.9], [-0.9, 0.9], [0.9, -0.9], [-0.9, -0.9]]) if (Math.abs(w.floorBelow(x + a, d.y + 0.4, z + b) - d.y) > 0.12) return false; return true; };
    for (let r = 1; r <= 6; r += 0.5) for (let k = 0; k < 16; k++) {
      const x = d.x + Math.cos(k * Math.PI / 8) * r, z = d.z + Math.sin(k * Math.PI / 8) * r;
      if (byIt(w, x, d.y, z, 2.5) || w.graves.some((q) => q !== d && Math.abs(q.y - d.y) < 2 && Math.hypot(q.x - x, q.z - z) < 2.5)) continue;
      if (!w.boxFree(x - 1.1, d.y + 0.13, z - 1.1, x + 1.1, d.y + 1.7, z + 1.1) || !flat(x, z)) continue;
      d.x = x; d.z = z; return;
    }
  }

  // The heap of earth over it, in metres about its middle: trodden down unevenly, its foot under the ground; and the split that runs down it.
  const HX = 0.8, HY = 0.3, HZ = 1.35;
  const lump = (x, z) => 0.5 * Math.sin(5.1 * x + 1.3 * z + 0.7) * Math.sin(4.3 * z - 2.1 * x + 2) + 0.3 * Math.sin(11 * x + 3) * Math.sin(9 * z + 1) + 0.2 * Math.sin(19 * x - 7 * z) * Math.sin(17 * z + 5 * x);
  const high = (x, z) => HY * Math.pow(Math.max(0, 1 - x * x - z * z), 0.55) * (1 + 0.3 * lump(x, z)) - 0.02;   // (x, z: -1..1 across it)
  function heapGeo() {
    const R = 14, N = 36, p = [], uv = [], ix = [];
    for (let i = 0; i <= R; i++) for (let j = 0; j < N; j++) {
      const a = j / N * Math.PI * 2, r = i / R, x = Math.cos(a) * r, z = Math.sin(a) * r, k = 1 + 0.07 * r * Math.sin(3 * a + 1) + 0.05 * r * Math.sin(7 * a);
      p.push(x * HX * k, i === R ? -0.08 : high(x, z), z * HZ * k); uv.push(x * HX * k * 0.8, z * HZ * k * 0.8);
      if (i < R) { const q = i * N + j, e = i * N + (j + 1) % N; ix.push(q, e, q + N, e, e + N, q + N); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
  function riftGeo() {
    const p = [], ix = [], LN = [[[0.02, -0.72], [0.1, -0.5], [-0.06, -0.3], [0.07, -0.08], [-0.05, 0.14], [0.09, 0.36], [-0.02, 0.56], [0.03, 0.74]], [[-0.06, -0.3], [-0.24, -0.2], [-0.36, -0.24]], [[0.07, -0.08], [0.26, 0.02], [0.4, -0.02]], [[-0.05, 0.14], [-0.22, 0.26], [-0.31, 0.4]], [[0.09, 0.36], [0.25, 0.42]]];
    LN.forEach((L, l) => {
      const P = []; for (let i = 0; i < L.length - 1; i++) for (let k = 0; k < 4; k++) P.push([L[i][0] + (L[i + 1][0] - L[i][0]) * k / 4, L[i][1] + (L[i + 1][1] - L[i][1]) * k / 4]); P.push(L[L.length - 1]);
      P.forEach(([x, z], i) => {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = (b[0] - a[0]) * HX, dz = (b[1] - a[1]) * HZ, d = Math.hypot(dx, dz) || 1, u = i / (P.length - 1), w = (l ? 0.016 * (1 - u) : 0.026 * Math.sin(Math.PI * (0.06 + 0.88 * u))) + 0.002;
        for (const s of [-1, 1]) { const X = x + s * -dz / d * w / HX, Z = z + s * dx / d * w / HZ; p.push(X * HX, high(X, Z) + 0.012, Z * HZ); }
        if (i) { const q = p.length / 3 - 4; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      });
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
  }

  // ---- the world is up: build the little grave meshes ----
  Gr.build = function (w) {
    for (const g of Gr.list) Gr.drop(g);
    Gr.list = [];
    if (!w || !w.graves || !w.graves.length) return;
    heap = heap || heapGeo(); rift = rift || riftGeo(); ringTex = ringTex || makeRing(); hazeTex = hazeTex || makeHaze();
    // (turned earth: the field's mud gone dry)
    if (earthM) earthM.dispose(); earthM = (w.mats.mud || w.mats.rock).clone(); earthM.roughnessMap = null; earthM.roughness = 1; earthM.metalness = 0; earthM.color.set(0x665a4a);
    const ruin = w.biome === 'ruin', tint = ruin ? 0x4a78ff : 0x9a50ff, wisp = ruin ? [0.35, 0.6, 1] : [0.62, 0.4, 1];
    let gi = 0;
    for (const d of w.graves) {
      settle(w, d);
      const g = new THREE.Group(); g.position.set(d.x, d.y, d.z); g.rotation.y = d.ry; g.scale.setScalar(1.3);
      // (the stone: one of the field's own, gfx.js; it leans and shakes about its foot. A shell round what is outermost, in its own space)
      const shell = (m, x, y, z) => { const o = new THREE.Mesh(m.geometry, outlineMat(tint)); o.scale.set(x, y, z); o.position.y = -0.02; m.add(o); };
      const mound = new THREE.Mesh(heap, earthM); mound.castShadow = mound.receiveShadow = true; mound.position.set(0, 0.02, 0.5); g.add(mound); shell(mound, 1.05, 1.07, 1.03);
      const crack = new THREE.Mesh(rift, new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); mound.add(crack);
      const stone = new THREE.Group(); stone.position.set(0, 0, -0.55); stone.rotation.z = 0.05; g.add(stone);
      for (const q of G.GFX.propGeo(G.Props.hsh(d.x, d.z, 7) < 0.5 ? 'grave0' : 'grave2') || []) {
        const m = new THREE.Mesh(q.g, w.mats[q.m] || w.mats.rock); m.castShadow = m.receiveShadow = true; stone.add(m); if (q.m === 'block' || q.m === 'trim') shell(m, 1.05, 1.035, 1.25);
      }
      // a pale glow on the stone, a ring breathing on the ground
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: hazeTex, color: tint, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.center.set(0.5, 0); glow.scale.set(2.3, 2.3, 1); glow.position.set(0, 0, -0.2); g.add(glow);
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ringTex, color: tint, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.04, 0.2); ring.scale.set(3.2, 3.2, 1); g.add(ring);
      w.group.add(g);
      // the headstone is solid (gone with the grave)
      const lz = -0.55 * 1.3, cols = G.Props.slab(w, d.x + lz * Math.sin(d.ry), d.z + lz * Math.cos(d.ry), d.y, d.y + 1.38, 0.46, 0.15, d.ry, { surf: 'stone' });
      patch(w, cols);
      Gr.list.push({ i: gi++, x: d.x, y: d.y, z: d.z, g, glow, ring, crack, stone, cols, wisp, tint, ph: Math.random() * 6, used: false, dwell: 0, wT: 0, sT: 0, dT: 0, base: g.position.clone() });
    }
  };
  // mid-area save: which graves are still there (the rest have already raised their foe) and which have given their warning
  Gr.save = () => ({ left: Gr.list.map((o) => o.i), warned: Gr.list.filter((o) => o.warned).map((o) => o.i) });
  Gr.restore = function (S) {
    if (!S) return;
    for (const o of Gr.list) { if (!S.left.includes(o.i)) { o.used = true; Gr.drop(o); } else if ((S.warned || []).includes(o.i)) o.warned = true; }
    Gr.list = Gr.list.filter((o) => !o.used);
  };
  const patch = (w, L) => { if (!w || !w.navPatch || !L.length) return; const m = (k, f) => f(...L.map((c) => c[k])); w.navPatch(m('x0', Math.min), m('z0', Math.min), m('x1', Math.max), m('z1', Math.max)); w._vn = null; };
  // its stone no longer in the way
  Gr.bare = function (o) { const L = o.cols; if (!L) return; o.cols = null; const w = G.world; for (const c of L) c.alive = false; if (w && w.colliders.includes(L[0])) patch(w, L); };
  Gr.drop = function (o) { Gr.bare(o); if (o.g && o.g.parent) o.g.parent.remove(o.g); if (o.glow) o.glow.material.dispose(); if (o.crack) o.crack.material.dispose(); if (o.ring) { o.ring.geometry.dispose(); o.ring.material.dispose(); } };

  // ---- the grave opens and something climbs out ----
  Gr.trigger = function (o) {
    o.used = true;
    Gr.drop(o);
    const pos = V(o.x, o.y, o.z), w = G.world;
    G.fx.dust(pos.clone().setY(o.y + 0.1), V(0, 1, 0), 0x3a2a48, 20);
    G.fx.debris(pos.clone().setY(o.y + 0.4), w.mats.rock, 10, 0.22, 6);
    G.fx.ring && G.fx.ring(pos.clone().setY(o.y + 0.1), 3.2, o.tint, 0.5);
    for (let i = 0; i < 18; i++) G.fx.add.spawn(o.x + (Math.random() - 0.5) * 1.2, o.y + 0.3, o.z + (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 2.4, 2 + Math.random() * 3.5, (Math.random() - 0.5) * 2.4, 0.9 + Math.random() * 0.8, 0.16, 0.02, o.wisp[0], o.wisp[1], o.wisp[2], 0.9, 1.2, 0.8);
    G.sfx.graveRise ? G.sfx.graveRise(pos) : G.sfx.breakObj(pos, 'stone');
    G.game.spawnEnemy({ at: pos, grave: true });
  };
  // the foe a grave raised keeps a pale haze and a ring of the grave's colour, so it can be told from the area's own foes
  function aura(e) {
    const ruin = G.world && G.world.biome === 'ruin', col = ruin ? 0x4a78ff : 0x9a50ff, h = e.height || 1.8, r = e.radius || 0.5;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: col, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.scale.set(Math.max(h, r * 3) * 1.5, h * 1.5, 1); sp.position.y = h * 0.5;
    const ring = new THREE.Mesh(new THREE.RingGeometry(r * 1.25, r * 1.8, 18), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07;
    e.model.group.add(sp, ring); e.graveAura = { sp, ring, t: 0, wisp: ruin ? [0.35, 0.6, 1] : [0.62, 0.4, 1] };
  }
  function auraTick(dt) {
    const t = G.game.time;
    for (const e of G.enemies.list) {
      if (!e.graveSpawn || !e.alive || !e.model) continue;
      if (!e.graveAura) aura(e);
      const a = e.graveAura; a.sp.material.opacity = 0.3 + 0.1 * Math.sin(t * 3 + (e.id || 0)); a.ring.rotation.z += dt * 1.2; a.ring.material.opacity = 0.34 + 0.1 * Math.sin(t * 2.2);
      a.t -= dt;
      if (a.t <= 0 && e.pos.distanceTo(G.player.pos) < 45) { a.t = 0.28; G.fx.add.spawn(e.pos.x + (Math.random() - 0.5) * e.radius * 2, e.pos.y + 0.2, e.pos.z + (Math.random() - 0.5) * e.radius * 2, 0, 0.6 + Math.random() * 0.6, 0, 1.0, 0.1, 0.02, a.wisp[0], a.wisp[1], a.wisp[2], 0.7, -0.1, 0.5); }
    }
  }
  Gr.update = function (dt) {
    const P = G.player;
    if (G.game.state === 'playing') auraTick(dt);
    if (!Gr.list.length || G.game.state !== 'playing' || P.dead) return;
    const t = G.game.time, cam = G.camera ? G.camera.position : P.pos;
    for (const o of Gr.list) {
      if (o.used) continue;
      const dxz = Math.hypot(P.pos.x - o.x, P.pos.z - o.z), inR = dxz < Gr.TRIGGER && Math.abs(P.pos.y - o.y) < 2.8;
      o.dwell = inR ? o.dwell + dt : Math.max(0, o.dwell - dt * 1.5);
      if (inR && !o.warned) { o.warned = true; G.ui.toast(o.say || '⚰️ 墓がうごめいている… 範囲にとどまると敵が湧く', 'warn'); } // once per grave
      const k = Math.min(1, o.dwell / Gr.DWELL);
      // idle shimmer, stronger as it stirs
      o.glow.material.opacity = 0.3 + 0.12 * Math.sin(t * 2.4 + o.ph) + k * 0.55;
      o.glow.scale.setScalar(2.3 + k * 1.6 + 0.2 * Math.sin(t * 5 + o.ph));
      // (it faces you: kept half a metre past the stone, or the stone would be cut across by it)
      { const wx = o.x - cam.x, wz = o.z - cam.z, h = 0.4 / (Math.hypot(wx, wz) || 1), c = Math.cos(o.g.rotation.y), s = Math.sin(o.g.rotation.y); o.glow.position.set((c * wx - s * wz) * h, 0, (s * wx + c * wz) * h - 0.55); }
      o.ring.material.opacity = 0.32 + 0.1 * Math.sin(t * 1.7 + o.ph) + k * 0.55;
      o.ring.scale.setScalar(3.2 + k * 1.8 + 0.3 * Math.sin(t * 3 + o.ph));
      o.ring.rotation.z += dt * (0.4 + k * 3);
      o.crack.material.opacity = 0.45 + 0.15 * Math.sin(t * 2.4 + o.ph) + k * 0.4;
      // it shakes as it wakes
      if (k > 0) { o.g.position.set(o.base.x + (Math.random() - 0.5) * 0.05 * k, o.base.y, o.base.z + (Math.random() - 0.5) * 0.05 * k); o.stone.rotation.z = 0.05 + (Math.random() - 0.5) * 0.18 * k; } else if (o.stone.rotation.z !== 0.05) { o.g.position.copy(o.base); o.stone.rotation.z = 0.05; }
      // wisps (only while it can be seen at all)
      const near = Math.hypot(cam.x - o.x, cam.z - o.z) < 45;
      if (near) {
        o.wT -= dt;
        if (o.wT <= 0) {
          o.wT = 1 / (1.6 + k * 14);
          G.fx.add.spawn(o.x + (Math.random() - 0.5) * 1.1, o.y + 0.25, o.z + (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 0.3, 0.7 + Math.random() * 0.9 + k * 1.5, (Math.random() - 0.5) * 0.3, 1.2 + Math.random() * 0.9, 0.12 + k * 0.1, 0.02, o.wisp[0], o.wisp[1], o.wisp[2], 0.75, -0.1, 0.5);
          if (k > 0.2 && Math.random() < 0.5) G.fx.norm.spawn(o.x + (Math.random() - 0.5), o.y + 0.1, o.z + (Math.random() - 0.5), (Math.random() - 0.5) * 0.4, 0.5 + Math.random(), (Math.random() - 0.5) * 0.4, 1.4, 0.2, 0.8, o.wisp[0] * 0.3, o.wisp[1] * 0.3, o.wisp[2] * 0.4, 0.4, -0.2, 1);
        }
      }
      // the ground rumbles and it whispers, faster and louder the longer you stay
      if (k > 0) {
        o.sT -= dt;
        if (o.sT <= 0) { o.sT = Math.max(0.2, 0.62 - k * 0.42); G.sfx.graveStir && G.sfx.graveStir(k, V(o.x, o.y + 0.4, o.z)); G.player.addShake && G.player.addShake(0.04 + k * 0.12); }
        o.dT -= dt;
        if (o.dT <= 0) { o.dT = 0.25; G.fx.dust(V(o.x + (Math.random() - 0.5) * 1.6, o.y + 0.05, o.z + (Math.random() - 0.5) * 1.6), V(0, 1, 0), 0x2a2030, 2 + Math.round(k * 3)); }
      }
      if (o.dwell >= Gr.DWELL) { Gr.trigger(o); break; }
    }
    Gr.list = Gr.list.filter((o) => !o.used);
  };
})();
