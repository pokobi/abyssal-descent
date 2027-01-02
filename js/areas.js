'use strict';
// Area types, branching gate choice, post-clear mini shop, aim trial, NPC events, shrine, forge, trapped vaults.
(function () {
  const AR = (G.Areas = {});
  const U = G.U;
  const V = G.U.V;
  let P, GM;
  AR.init = function () { P = G.player; GM = G.game; };

  // ---------------- area type catalogue ----------------
  AR.TYPES = {
    combat: { name: '戦闘', icon: '⚔️', hint: '敵の波・報酬は加護', color: '#d0703a', w: 5, min: 1 },
    elite: { name: '精鋭狩り', icon: '👑', hint: '強敵を倒すとコイン・報酬は上位の加護', color: '#e0b040', w: 2.2, min: 2 },
    trial: { name: '射的の試練', icon: '🎯', hint: '制限時間内に的を撃つ・スコアで報酬', color: '#5ab0e0', w: 1.4, min: 2, off: true },
    event: { name: '遭遇', icon: '❓', hint: '誰かが待つ・危険もある', color: '#a880e0', w: 1.6, min: 2 },
    shop: { name: 'ショップ', icon: '🛒', hint: '武器・スキル・アイテムを購入', color: '#7acb6a', w: 0.9, min: 2 },
    vault: { name: '宝物庫', icon: '💰', hint: '大量の宝箱・ミミックに注意', color: '#f0c040', w: 1.0, min: 3, off: true },
    shrine: { name: '祈りの祠', icon: '⛩️', hint: '全回復・呪いを解く＋強化を1つ', color: '#60d0c0', w: 1.2, min: 3 },
    forge: { name: '防具工房', icon: '⚒️', hint: 'リロール・修理・初回リロール無料', color: '#e08040', w: 2.0, min: 3 },
    alchemy: { name: '練成所', icon: '⚗️', hint: '防具・アイテムを掛け合わせて練成', color: '#58d898', w: 0.85, min: 3 },
    cursed: { name: '呪いの闘技場', icon: '☠️', hint: '強化された敵・報酬は加護×2', color: '#d0405a', w: 0.8, min: 4 },
    boss: { name: '守護者の間', icon: '👿', hint: '守護者が待ち構える', color: '#ff5030', w: 0, min: 5 },
  };
  AR.ARENA = ['combat', 'elite', 'cursed', 'vault', 'trial', 'defense', 'feast']; // (射的の試練 and 宝物庫 kept but off the gates; 防衛 and 狂宴: arena2.js)
  AR.ROOMS = ['event', 'shrine', 'forge', 'alchemy', 'casino', 'bank', 'auction', 'merc', 'offering'];

  AR.rollGates = function (nextArea) {
    // (open already: what they lead to, not a draw of its own - having been offered they weigh less now, noteGates)
    const was = G.world && G.world.gateDraw; if (was && was.n === nextArea) return was.l.slice();
    if (G.Run.isBoss(nextArea)) return ['boss'];
    if (G.Run.isPrep(nextArea)) return ['shop']; // the area before a guardian is always a single merchant hall
    const rg = new G.RNG((GM.seed ^ U.hashStr('gates' + nextArea)) >>> 0), r = () => rg.next(); // from the run's own random key: the same doors after a restart
    // (the auction house, 競売所, is not offered: pokobi, 2026-12-01. The room itself stays - the dev menu still opens it)
    const keys = Object.keys(AR.TYPES).filter((k) => k !== 'boss' && k !== 'auction' && !AR.TYPES[k].off && AR.TYPES[k].min <= nextArea); // (off: a room kept in the game but not offered at the gates)
    const out = [];
    // always offer at least one fight so the build keeps growing
    const fights = keys.filter((k) => k === 'combat' || k === 'elite' || k === 'cursed');
    out.push(U.weighted(fights, (k) => AR.TYPES[k].w, r));
    while (out.length < 3) {
      const k = U.weighted(keys.filter((x) => !out.includes(x)), (k) => AR.gateWeight(k, nextArea), r);
      out.push(k);
    }
    return U.shuffle(out, r);
  };
  // A kind of room that has not been at a gate for a while comes up more often: its weight x(1 + GATE_FRESH x the ordinary areas since
  // its gate was last offered), at most GATE_FRESH_MAX times. The fights keep their own weight. What each gate offered is kept in the run
  // (GM.run.gateSeen: kind -> the area that gate led to; _from: the first area counted - a run saved before it was kept starts there), so
  // a run picked up again draws the same gates. rollGates only reads it; openGates writes it.
  AR.GATE_FRESH = 0.4; AR.GATE_FRESH_MAX = 3;
  AR.FIGHTS = ['combat', 'elite', 'cursed'];
  AR.unseen = function (k, nextArea) {
    const S = GM.run && GM.run.gateSeen, T = AR.TYPES[k]; if (!S || !T) return 0;
    const last = S[k] != null ? S[k] : Math.max(T.min - 1, (S._from || 2) - 1);
    let n = 0; for (let a = last + 1; a < nextArea; a++) if (!G.Run.isBoss(a) && !G.Run.isPrep(a)) n++; // (the merchant's area and the guardian draw no gates of their own)
    return n;
  };
  AR.gateWeight = function (k, nextArea) {
    const T = AR.TYPES[k];
    let w = (k === 'bank' ? T.w + 0.3 * ((GM.run && GM.run.bankUp) || 0) : T.w) * (k === 'combat' ? 0.8 : 1);
    if (!AR.FIGHTS.includes(k)) w *= Math.min(AR.GATE_FRESH_MAX, 1 + AR.GATE_FRESH * AR.unseen(k, nextArea));
    return w;
  };
  AR.noteGates = function (types, n) { if (!GM.run) return; const S = GM.run.gateSeen || (GM.run.gateSeen = { _from: n }); for (const k of types) S[k] = n; };

  // ---------------- gates ----------------
  function labelTex(t) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 220;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(14,11,8,0.88)'; g.fillRect(8, 8, 496, 204);
    g.strokeStyle = t.color; g.lineWidth = 6; g.strokeRect(8, 8, 496, 204);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '86px "Segoe UI Emoji","Noto Color Emoji",sans-serif'; if (G.Icons && G.Icons.split(t.icon).some((q) => typeof q !== 'string')) G.Icons.fillText(g, t.icon, 256, 70, { iconScale: 1.05 }); else g.fillText(t.icon, 256, 70);
    g.font = '900 44px "Noto Sans JP",sans-serif'; g.fillStyle = t.color; g.fillText(t.name, 256, 140);
    g.font = '500 24px "Noto Sans JP",sans-serif'; g.fillStyle = '#e8dcc4'; g.fillText(t.hint, 256, 186);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.userData.sign = 1;
    return tex;
  }
  // The face of each kind of gate's sign is the same every time: drawn once a session and shared by every sign of that kind (drawn at
  // the clear, three of them held its frame for some 15 ms). Nothing disposes them: a world's dispose leaves materials and textures be.
  const FACES = {};
  const faceOf = (k) => FACES[k] || (FACES[k] = labelTex(AR.TYPES[k]));
  // drawn ahead (AR.prepClear) once the letters it writes are loaded: a canvas writes letters whose font has not come yet in a
  // stand-in font, and the face would keep it. Sent to the GPU then too, so its first sight does not wait on the upload.
  const FACE_FONTS = ['900 44px "Noto Sans JP"', '500 24px "Noto Sans JP"'];
  const facing = new Set(); // (the kinds whose letters are being loaded)
  function drawFaceAhead(k) {
    const T = AR.TYPES[k]; if (!T || FACES[k] || facing.has(k)) return;
    const make = () => { facing.delete(k); if (FACES[k]) return; const t = faceOf(k); try { if (G.renderer && G.renderer.initTexture) G.renderer.initTexture(t); } catch (e) { /* sent at its first sight */ } };
    const fs = document.fonts; let ready = true;
    try { if (fs && fs.check) ready = fs.check(FACE_FONTS[0], T.name) && fs.check(FACE_FONTS[1], T.hint); } catch (e) { ready = true; }
    if (ready || !fs || !fs.load) { make(); return; }
    facing.add(k);
    Promise.all([fs.load(FACE_FONTS[0], T.name), fs.load(FACE_FONTS[1], T.hint)]).then(make, make);
  }
  // Worked out while an area is being readied (game.js enterArea, behind the black fade, while its shaders are made): where each gate's
  // sign will hang (AR.signPlace: some 70 rays a gate, 5 - 30 ms each - it reads only what is built and never moves) and the faces of the
  // signs this area's gates will show (the same draw of rollGates as at the clear). At the clear they all fell in one frame. One gate a
  // task, so the page goes on drawing the fade; the promise is settled when every sign has its place (the faces may come later).
  AR.prepClear = function (w) {
    if (!w || !w.exits || !w.exits.some((ex) => !ex.open)) return Promise.resolve();
    const list = w.exits.filter((ex) => !ex.open && !ex.signAt), n = GM.area + 1;
    return new Promise((done) => {
      let faces = true;
      const step = () => {
        if (faces) {
          faces = false;
          if (G.world === w) { try { for (const k of AR.rollGates(n)) drawFaceAhead(k); } catch (e) { /* drawn at the clear */ } }
          // (the clear's tolling, made ahead into its buffer and not played, where audio.js offers it: G.sfx.prime)
          try { if (G.sfx && G.sfx.prime) G.sfx.prime('clear'); } catch (e) { /* made when it is first played */ }
          setTimeout(step, 0); return;
        }
        const ex = list.shift();
        if (!ex || G.world !== w) { done(); return; }
        try { if (!ex.open) ex.signAt = AR.signPlace(w, ex); } catch (e) { /* placed at the clear */ }
        setTimeout(step, 0);
      };
      setTimeout(step, 0);
    });
  };
  // the sounds of the clear (game.js clearArea, the gates here), each in a frame of its own a few frames on: made in the clear's frame,
  // they added to it (the clear's tolling 20 ms the first time, the grinding stone 10 ms every time)
  AR.later = function (n, fn) { let k = n; const f = () => { if (--k <= 0) { try { fn(); } catch (e) { console.warn(e); } } else requestAnimationFrame(f); }; requestAnimationFrame(f); };
  AR.openGates = function (instant, preset) {
    const w = G.world;
    if (!w.exits) return;
    let types = preset && preset.length && preset.every((t) => t && AR.TYPES[t]) ? preset : AR.rollGates(GM.area + 1);
    // fewer exits than choices: the fight is the one that must survive
    const nEx = w.exits.filter((ex) => !ex.open).length;
    if (!preset && nEx < types.length) { const pri = (t) => (t === 'combat' || t === 'elite' || t === 'cursed' ? 0 : 1); types = types.slice().sort((a, b) => pri(a) - pri(b)); }
    w.gateDraw = { n: GM.area + 1, l: types.slice() };
    const shown = [];
    w.exits.forEach((ex, i) => {
      if (ex.open) return;
      ex.type = types[i % types.length]; shown.push(ex.type);
      const T = AR.TYPES[ex.type];
      ex.open = true; ex.openT = instant ? 1.999 : 0;
      ex.col.alive = false;
      ex.light.on = true; ex.light.intensity = 30; ex.light.color = T.color;
      if (ex.glow) ex.glow.material.color.set(T.color);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: faceOf(ex.type), transparent: true, depthWrite: false }));
      const sg = ex.signAt || AR.signPlace(w, ex); // over the frame, under whatever ceiling is above it (worked out ahead: AR.prepClear)
      ex.labelY = sg.y; ex.lowSign = sg.low;
      sp.scale.set(SIGN_W * sg.k, SIGN_H * sg.k, 1); sp.position.set(ex.x, ex.labelY, sg.z);
      w.group.add(sp); ex.label = sp; ex.signRoom = signRoom(w, ex.x, sg.y, sg.z, sg.k, 'z', 1);
      // (a gate out of the main hall's sight: the same sign and light at the door that leads to it, ex.door set by its field)
      if (ex.door) {
        const q = ex.door, s2 = new THREE.Sprite(sp.material); s2.scale.set(SIGN_W * q.k, SIGN_H * q.k, 1); s2.position.set(q.x, q.y, q.z); w.group.add(s2); ex.doorLabel = s2; q.room = signRoom(w, q.x, q.y, q.z, q.k, 'x', -1);
        if (q.light) { q.light.on = true; q.light.intensity = 20; q.light.color = T.color; }
      }
    });
    AR.noteGates(shown, GM.area + 1);
    if (!instant) { const at = V(w.W / 2, 2, 0); AR.later(3, () => G.sfx.stoneGrind(at, 2)); AR.later(4, () => G.sfx.bell()); }
  };

  // ---------------- the sign over an open gate ----------------
  // It hangs at 11.5 m (12.8 on the stacked-storey fields), over the gate's frame (8.9 m), and it must be read from the floor in front
  // of the gate. So it is hung at the highest place, from there down, that most of the places in front of the gate see (the floors you
  // walk to, 6-20 m out, from where the gate itself is in sight): under a vault, a ceiling, the arch of a passage, the slab of the storey
  // above. Where nothing over the frame will do (a low room), a smaller sign hangs in front of the frame's lintel, and the gate gets its
  // screen marker too (AR.exitMarks). What counts as in the way is what is drawn (solid boxes, w.visual boxes); the frame's own parts
  // never do (w._gateFrame, levelgen.js gateFrame). tests/geom_audit.js '... signs' checks every gate of every field and room by its triangles.
  const SIGN_W = 5.6, SIGN_H = 2.4, FRAME_TOP = 8.9;
  const drawnCol = (c) => c.vis && !c.gateFrame;
  // The sign turns to face whoever looks at it: seen from along the wall it would stand with half of it in the wall. So it comes out from
  // the wall as far as it is turned into it: wall, the furthest out that anything drawn stands behind it; far, how far out there is room.
  // (out: the way off the wall, +1 or -1 along z, or along x for the sign at a door in a side wall; all distances along it)
  const _so = new THREE.Vector3(), _sz = new THREE.Vector3(), _sr = new THREE.Vector3(), _su = new THREE.Vector3();
  function signRoom(w, x, y, z, k, ax, out) {
    const hw = SIGN_W * k / 2, hh = SIGN_H * k / 2, all = { filter: (c) => c.vis && c.alive !== false }, reach = hw + 0.6, at = (ax === 'x' ? x : z) * out;
    const ray = (s, L) => w.raycast(_so, ax === 'x' ? _sz.set(s * out, 0, 0) : _sz.set(0, 0, s * out), L, all);
    let far = reach, wall = ax === 'x' ? at - 1.5 : 0;
    for (const u of [-0.9, 0, 0.9]) for (const v of [-0.9, 0, 0.9]) {
      if (ax === 'x') _so.set(x, y + v * hh, z + u * hw); else _so.set(x + u * hw, y + v * hh, z);
      const f = ray(1, reach), b = ray(-1, 4); if (f) far = Math.min(far, f.t); if (b) wall = Math.max(wall, at - b.t);
    }
    return { ax, out, at, wall, far: at + Math.max(0, far - 0.1), hw, hh };
  }
  // (where there is not the room for the whole of it, it is that much smaller while it is seen so)
  AR.signOut = function (q, cam, sp) {
    _sr.setFromMatrixColumn(cam.matrixWorld, 0); _su.setFromMatrixColumn(cam.matrixWorld, 1);
    const ext = Math.abs(_sr[q.ax]) * q.hw + Math.abs(_su[q.ax]) * q.hh, d = Math.max(q.at, Math.min(q.far, q.wall + 0.12 + ext)), k = Math.min(1, Math.max(0.5, (d - q.wall - 0.02) / ext));
    sp.position[q.ax] = q.out * d; sp.scale.set(q.hw * 2 * k, q.hh * 2 * k, 1); return d;
  };
  AR.signRoom = signRoom;
  const _sd = new THREE.Vector3();
  function signLine(w, o, x, y, z) {
    _sd.set(x - o.x, y - o.y, z - o.z); const L = _sd.length(); if (L < 0.1) return true; _sd.divideScalar(L);
    if (w.raycast(o, _sd, L - 0.15, { filter: drawnCol })) return false;
    const ix = 1 / _sd.x, iy = 1 / _sd.y, iz = 1 / _sd.z, M = L - 0.15;
    for (const b of w.visBoxes || []) {
      let t1 = (b[0] - o.x) * ix, t2 = (b[3] - o.x) * ix, tn = Math.min(t1, t2), tf = Math.max(t1, t2);
      t1 = (b[1] - o.y) * iy; t2 = (b[4] - o.y) * iy; tn = Math.max(tn, Math.min(t1, t2)); tf = Math.min(tf, Math.max(t1, t2));
      t1 = (b[2] - o.z) * iz; t2 = (b[5] - o.z) * iz; tn = Math.max(tn, Math.min(t1, t2)); tf = Math.min(tf, Math.max(t1, t2));
      if (tf >= Math.max(tn, 0) && tn > 0.05 && tn < M) return false;
    }
    return true;
  }
  // where the sign is read from: the floors you walk to at the gate's own level, 6-20 m in front of it and within 9 m to either side,
  // from where the gate itself is in sight (a dozen of them)
  function signViews(w, ex) {
    const out = []; if (!w.nf || !w.reachMask || !w.N) return out;
    for (let z = 6.5; z <= 20; z += 1) for (let x = Math.floor(ex.x - 9) + 0.5; x <= ex.x + 9; x += 1) {
      const xi = Math.floor(x) + w.xo, zi = Math.floor(z) + w.zo; if (xi < 0 || zi < 0 || xi >= w.Wn || zi >= w.Dn) continue;
      for (let k = 0; k < (w.L || 1); k++) { const i = k * w.N + zi * w.Wn + xi; const f = w.nf[i]; if (w.reachMask[i] && !w.nb[i] && f > -1.5 && f < 1.5) { out.push(new THREE.Vector3(x, f + 1.6, z)); break; } }
    }
    const seen = out.filter((v) => signLine(w, v, ex.x, 2.5, 1.4));
    const step = Math.max(1, Math.floor(seen.length / 12));
    return seen.filter((v, i) => i % step === 0).slice(0, 14);
  }
  AR.signPlace = function (w, ex) {
    const base = w.strata ? 12.8 : 11.5, pad = 0.3, x0 = ex.x - SIGN_W / 2 - 0.3, x1 = ex.x + SIGN_W / 2 + 0.3, z0 = 0.3, z1 = 2.8, lo = 6.4, hi = base + SIGN_H / 2 + pad;
    // the lowest thing drawn right over the sign's place
    let ceil = Infinity;
    const take = (bx0, by0, bz0, bx1, by1, bz1) => { if (bx1 > x0 && bx0 < x1 && bz1 > z0 && bz0 < z1 && by1 > lo && by0 < hi) ceil = Math.min(ceil, Math.max(lo, by0)); };
    for (const c of w.query(x0, lo, z0, x1, hi, z1)) if (drawnCol(c) && c.alive !== false) take(c.x0, c.y0, c.z0, c.x1, c.y1, c.z1);
    for (const b of w.visBoxes || []) take(b[0], b[1], b[2], b[3], b[4], b[5]);
    const room = ceil - pad;
    const cands = [];
    for (let y = Math.min(base, room - SIGN_H / 2); y >= FRAME_TOP + 0.2 + SIGN_H / 2 - 1e-6; y -= 0.5) cands.push({ y, k: 1, z: 1.2, low: false });
    for (let y = Math.min(FRAME_TOP - 0.2, room - SIGN_H * 0.35); y >= 4.4 - 1e-6; y -= 0.5) cands.push({ y, k: 0.7, z: 1.9, low: true });
    if (!cands.length) return { y: 4.4, k: 0.7, z: 1.9, low: true };
    const views = signViews(w, ex);
    if (!views.length) return cands[0];
    let best = cands[0], bv = -1;
    for (const c of cands) {
      let ok = 0;
      for (const v of views) { let n = 0; for (const u of [-0.3, 0, 0.3]) if (signLine(w, v, ex.x + u * SIGN_W * c.k, c.y, c.z)) n++; if (n >= 2) ok++; }
      const f = ok / views.length;
      if (f >= 0.75) return c;
      if (f > bv + 1e-6) { bv = f; best = c; }
    }
    return Object.assign({}, best, { low: true }); // (nowhere quite in sight: the best there is, and the screen marker)
  };

  // ---------------- mini shop (appears after each cleared arena) ----------------
  // ---------------- where the mini shop stands ----------------
  // It stands by the north gates (w.miniSlots: a row of three stands, w.miniHeal: a place kept bare at its end, where a basin stood once), where the old fields keep the
  // ground bare for it. A field that does not (a cave's rock, a pillar, a pit, a pool) could have it half buried: so before it is raised,
  // each place is checked (floor you walk to, level, free of anything solid or drawn up to above the head, room in front of it to stand)
  // and, where it fails, the row moves to the nearest place that holds it whole (along x or along z), else each piece to the nearest
  // free place near where it was meant to be. Nothing random: the same area always puts it in the same place (a reload, every co-op screen).
  const MINI = { hs: 0.75, top: 2.6, front: 1.8 }; // (a stand's half width with room round it; how high it must be free; the room in front)
  function miniSpot(w, x, z, taken, ref) {
    if (x < 2 || z < 3 || x > w.W - 2 || z > w.D - 3) return null;
    if (taken && taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < 2.4)) return null;
    const i = w.navIdx(x, z, ref + 2.5); if (i < 0 || w.nb[i] || !(w.nf[i] > -50) || (w.reachMask && !w.reachMask[i])) return null;
    const f = w.nf[i];
    for (const q of w.deepWater || []) if (x > q.x0 - 1 && x < q.x1 + 1 && z > q.z0 - 1 && z < q.z1 + 1) return null;
    for (const q of w.fields || []) if ((q.kind === 'lava' || q.kind === 'poison' || q.kind === 'vent') && x > q.x0 - 1 && x < q.x1 + 1 && z > q.z0 - 1 && z < q.z1 + 1) return null;
    // level: the floor under its four corners where it is under its middle
    for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { const g = w.groundAt(V(x + a, f + 0.3, z + b), 0.05, 0.6); if (!(g > f - 0.15)) return null; }
    const free = (x0, y0, z0, x1, y1, z1) => {
      if (!w.boxFree(x0, y0, z0, x1, y1, z1)) return false;
      for (const b of w.visBoxes || []) if (b[3] > x0 && b[0] < x1 && b[4] > y0 && b[1] < y1 && b[5] > z0 && b[2] < z1) return false;
      return true;
    };
    if (!free(x - MINI.hs, f + 0.15, z - MINI.hs, x + MINI.hs, f + MINI.top, z + MINI.hs)) return null;
    if (!free(x - 0.6, f + 0.15, z + MINI.hs, x + 0.6, f + 1.9, z + MINI.hs + MINI.front)) return null; // (where you stand to buy)
    return f;
  }
  AR.freeSpot = miniSpot; // (the same test for the box of what did not fit in the bag: haul.js)
  AR.miniPlace = function (w) {
    if (w.miniPlaced || !w.miniSlots || !w.miniSlots.length || !w.nf) return;
    w.miniPlaced = true;
    const pts = w.miniSlots.map((q) => [q.x, q.z]).concat(w.miniHeal ? [[w.miniHeal.x, w.miniHeal.z]] : []), ref = (w.miniSlots[0].y || 1.15) - 1.15; // (the level it was laid at)
    const set = (out) => { out.forEach(([x, z, f], k) => { if (k < w.miniSlots.length) Object.assign(w.miniSlots[k], { x, z, y: f + 1.15 }); else w.miniHeal.set(x, f, z); }); };
    const at = (list) => { const out = []; for (const [x, z] of list) { const f = miniSpot(w, x, z, null, ref); if (f == null) return null; out.push([x, z, f]); } return out; };
    // where it was meant to be
    let got = at(pts); if (got) { set(got); return; }
    // the whole row moved (along x as laid, or turned along z), the nearest place first
    const bx = pts[0][0], bz = pts[0][1], rel = pts.map(([x, z]) => [x - bx, z - bz]), cx = pts.reduce((s, q) => s + q[0], 0) / pts.length, cz = pts.reduce((s, q) => s + q[1], 0) / pts.length;
    const cand = [];
    for (let dz = -24; dz <= 24; dz++) for (let dx = -30; dx <= 30; dx++) cand.push([dx, dz, Math.hypot(dx, dz * 1.3)]);
    cand.sort((p, q) => p[2] - q[2] || p[1] - q[1] || p[0] - q[0]);
    for (const [dx, dz, dist] of cand) {
      if (dist > 26) break;
      for (const turn of [false, true]) {
        const list = rel.map(([rx, rz]) => (turn ? [cx + dx - rz, cz + dz + rx - (rel[rel.length - 1][0]) / 2] : [cx + dx + rx - (rel[rel.length - 1][0]) / 2, cz + dz + rz]));
        got = at(list); if (got) { set(got); return; }
      }
    }
    // no room for a row: each piece on its own, as near where it was meant to be as there is room
    const out = [], taken = [];
    for (const [x0, z0] of pts) {
      let best = null;
      for (const [dx, dz, dist] of cand) { if (dist > 26) break; const x = x0 + dx, z = z0 + dz, f = miniSpot(w, x, z, taken, ref); if (f != null) { best = [x, z, f]; break; } }
      if (!best) return; // (nowhere at all: left where it was)
      out.push(best); taken.push([best[0], best[1]]);
    }
    set(out);
  };
  // ---------------- the road's shop on a guardian's road ----------------
  // Three stands in a row beside the road (the places the road laid: fieldgen.js, w.miniSlots), set out as the mini shop's and bought as
  // its are (one of each; in co-op one for everyone, coop/shop.js), there from the moment the road is entered. What is on them is the
  // run's seed and the area's: two of the three wares that guard you (アーマープレート, 透明薬, 聖水: G.ITEMS sub 'guard') and a
  // throwable (no legendary one: 強酸瓶 is found, or bought at a shop by its rarity); now and then (8%, where the lanterns are
  // allowed) a soul lantern in the throwable's place. Each at the merchant's price and 15% on (AR.miniPrice).
  // What is sold out is kept with the run (GM.run.road = { a: area, s: [1 / 0 a stand] }: written as a save is taken, midsave.js, and
  // put back by AR.roadSync), so a page loaded again finds the same wares and the same stands empty. (A save from before the stands
  // has { a, n: [what was left] } there: not read, the stands are set out full.)
  AR.ROAD_MUL = 1.15;
  AR.miniPrice = (kind, obj, road) => (kind === 'revive' ? Math.round(GM.revivePrice() * (road ? AR.ROAD_MUL : 1.1) / 10) * 10 : road ? GM.price(obj.price * AR.ROAD_MUL) : GM.offerPrice(kind, obj));
  AR.roadStock = function () {
    const rng = new G.RNG((GM.seed ^ U.hashStr('road' + GM.area)) >>> 0);
    const guard = rng.shuffle(G.ITEMS.filter((x) => x.sub === 'guard')).slice(0, 2);
    const gren = rng.pick(G.ITEMS.filter((x) => x.cat === 'grenade' && x.rarity !== 'legendary'));
    const out = guard.concat([gren]).map((obj) => ({ kind: 'item', obj }));
    if (G.Run.revivesAllowed() && rng.next() < 0.08) out[2] = { kind: 'revive', obj: GM.REVIVE };
    return out;
  };
  const roadSold = () => { const R = GM.run && GM.run.road; return R && R.a === GM.area && Array.isArray(R.s) ? R.s : null; };
  AR.roadKeep = function () { const S = GM.shop; if (S && S.road && GM.run) GM.run.road = { a: GM.area, s: S.offers.map((o) => (o.sold ? 1 : 0)) }; };
  // (the stands as the run has them: a save taken midway put back after the road was set out - midsave.js applyBoss)
  AR.roadSync = function () {
    const S = GM.shop, s = roadSold(); if (!S || !S.road || !s) return;
    S.offers.forEach((o, i) => { if (s[i] && !o.sold) { o.sold = true; if (o.mesh) o.mesh.visible = false; } });
  };
  AR.spawnRoadShop = function () {
    const w = G.world;
    if (!w || !w.road || !w.miniSlots || w.miniSlots.length < 3) return;
    AR.spawnMiniShop('road', null, true);
  };
  AR.spawnMiniShop = function (roadside, preset, quiet) {
    const w = G.world;
    if (!w.miniSlots || GM.shop) return;
    const road = roadside === 'road' && !!w.road;
    if (!w.road) AR.miniPlace(w); // (the post-clear stall: by the north gates, never buried; a guardian's road keeps the places it laid)
    if (preset) {
      // restore a mini shop exactly as it was
      GM.shop = { offers: preset, rerolls: 0, w, mini: true, road };
      for (const o of preset) { buildStand(w, o.slot.x, o.slot.z, (o.slot.y || 1.15) - 1.15); GM.buildPedestal(o, w); if (o.sold) o.mesh.visible = false; }
      return;
    }
    if (road) {
      const S = GM.shop = { offers: [], rerolls: 0, w, mini: true, road: true }, sold = roadSold();
      AR.roadStock().forEach((o, i) => {
        const slot = w.miniSlots[i];
        buildStand(w, slot.x, slot.z, (slot.y || 1.15) - 1.15);
        S.offers.push({ kind: o.kind, obj: o.obj, price: AR.miniPrice(o.kind, o.obj, true), sold: !!(sold && sold[i]), slot });
      });
      for (const o of S.offers) { GM.buildPedestal(o, w); if (o.sold) o.mesh.visible = false; }
      return;
    }
    const S = GM.shop = { offers: [], rerolls: 0, w, mini: true };
    // (goods only: the enchantment re-roll is the armour workshop's and the merchant's hall's work, not a stall's. The skill tome is a
    // book, so it stays - at the merchant's hall's price, game.js GM.tomeRange)
    const kinds = U.shuffle(['weapon', 'melee', 'skill', 'attachment', 'item', 'item', 'buff', 'tech', 'tome', GM.area >= 3 && Math.random() < 0.3 ? 'ult' : 'item'].slice()).slice(0, 3);
    const used = new Set();
    kinds.forEach((k, i) => {
      const obj = GM.pickOffer(k, used);
      if (!obj) return;
      used.add(obj.id);
      const slot = w.miniSlots[i];
      buildStand(w, slot.x, slot.z, (slot.y || 1.15) - 1.15);
      S.offers.push({ kind: k === 'pile' || k === 'tech' ? 'buff' : k, obj, price: GM.offerPrice(k === 'pile' || k === 'tech' ? 'buff' : k, obj), sold: false, slot });
    });
    // very rarely the travelling merchant carries a revive charm
    if (Math.random() < 0.05) { const o = S.offers.find((x) => x.kind !== 'weapon'); if (o) { o.kind = 'revive'; o.obj = GM.REVIVE; o.price = Math.round(GM.revivePrice() * 1.1 / 10) * 10; } }
    for (const o of S.offers) GM.buildPedestal(o, w);
    if (w.roadMerchant) { const m = (S.keeper = G.KeepFigs.model('road', { yaw: Math.PI / 2, turn: 1.4 })); m.group.position.copy(w.roadMerchant); w.group.add(m.group); AR.keeperCol(w, m); (w.keepers || (w.keepers = [])).push(m); }
    if (quiet) return;
    if (!roadside) { const s0 = w.miniSlots[1] || w.miniSlots[0]; G.fx.smoke(s0 ? V(s0.x, s0.y - 0.65, s0.z) : V(w.W / 2, 0.5, 12), 14, 1.5, 0x5a4a30, 0.6, 1.2); G.ui.toast('🛒 北の門の前に旅の商人が店を広げた', 'good'); }
    else setTimeout(() => G.ui.toastSmall('🛒 道の脇に商人がいる'), 3200);
  };
  function buildStand(w, x, z, y) {
    y = y || 0;
    w.addCollider(x - 0.55, y, z - 0.55, x + 0.55, y + 1.15, z + 0.55);
    const g = new THREE.Group(); g.position.set(x, y, z);
    const a = new THREE.Mesh(G.Props.PG.box, w.mats.trim); a.scale.set(1.1, 0.25, 1.1); a.position.y = 0.125; g.add(a);
    const b = new THREE.Mesh(G.Props.PG.box, w.mats.block); b.scale.set(0.8, 0.8, 0.8); b.position.y = 0.65; g.add(b);
    const c = new THREE.Mesh(G.Props.PG.box, w.mats.trim); c.scale.set(1.0, 0.1, 1.0); c.position.y = 1.1; g.add(c);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.userData.shopPiece = true; // (the stall's own, not the room's: tests/geom_audit.js 'mini')
    w.group.add(g);
  }

  // ---------------- aim trial ----------------
  // 25 s of targets after a 3 s count. Every target appears inside your view (never behind you or above the screen) and flashes red for its last
  // moments; one that escapes breaks the combo, nothing else does. A hit scores (base + centre + speed + small + moving) x combo multiplier (up to x3)
  // x the gun's fire-rate factor (a slow gun scores more per hit, so every gun can reach every rank). The final score is that total x the accuracy
  // factor (0.7 + 0.3 x hits per shot). With no gun left in your hands you are lent a pistol for the round.
  const TR = (AR.TRIAL = {
    DUR: 25, COUNT: 3,
    LIFE: 3.4, LIFE_SMALL: 2.7, WARN: 0.75, // seconds a target stays; it flashes red for the last WARN
    MAX_ALIVE: [2, 3, 3, 4], // targets up at once, by quarter of the round
    GAP: [0.22, 0.45], // seconds between targets
    // the final score needed (C below). Set from simulated rounds (tests/trial_test.js): a beginner lands C-B, an average player B-A, a good one A-S, an expert S
    RANKS: [['S', 40000], ['A', 15000], ['B', 6000]],
    NEED_RATE: 4.5, WF_MAX: 4, // shots per second the round asks for; a gun's factor = NEED_RATE / its sustained rate (1 .. WF_MAX)
    ACC_BASE: 0.7,
  });
  TR.rankOf = (s) => { for (const [r, v] of TR.RANKS) if (s >= v) return r; return 'C'; };
  TR.nextOf = (s) => { const up = TR.RANKS.slice().reverse().find(([, v]) => s < v); return up || null; };
  // the shots per second a gun keeps up (a burst counts as its rounds, a charge adds to every shot; the trial's magazine never runs dry)
  TR.sustained = function (w) {
    if (!w) return TR.NEED_RATE;
    const s = G.weapons.stats(w);
    if (s.flame) return TR.NEED_RATE;
    let per = 60 / Math.max(1, s.rpm) + (s.charge || 0);
    if (s.burst > 1) per = (s.burst * 60 / Math.max(1, s.rpm) + (s.burstDelay || 0)) / s.burst;
    return 1 / per;
  };
  TR.factor = (w) => U.clamp(TR.NEED_RATE / Math.max(0.05, TR.sustained(w)), 1, TR.WF_MAX);
  TR.accF = (O) => TR.ACC_BASE + (1 - TR.ACC_BASE) * (O.shots ? Math.min(1, O.gunHits / O.shots) : 1);
  TR.final = (O) => Math.round(O.score * TR.accF(O));

  AR.setupTrial = function () {
    const O = GM.objective = { kind: 'trial', t: 0, dur: TR.DUR, score: 0, combo: 0, best: 0, hits: 0, misses: 0, shots: 0, gunHits: 0, spawnT: 1.0, started: false, countdown: TR.COUNT };
    O.title = '射的の試練'; O.icon = '🎯';
    O.text = () => O.countdown > 0 ? `構えろ… <b>${Math.ceil(O.countdown)}</b>` : `スコア <b>${U.fmt(TR.final(O))}</b>　ランク <b>${TR.rankOf(TR.final(O))}</b>　コンボ ×<b>${O.combo}</b>`;
    O.progress = () => O.t / O.dur;
    AR.targets = [];
    // nothing to shoot with: a pistol is lent for the round (taken back at the end)
    if (!P.weapons.length) { const w = G.weapons.make('starter'); w.mag = G.weapons.stats(w).mag; w.trialLoan = true; P.weapons.push(w); G.weapons.switchTo(P.weapons.length - 1); G.weapons.order(); G.ui.refreshWeapon(); G.ui.toastSmall('🔫 試練中は拳銃を貸し出す'); }
    else if (P.meleeMode) G.weapons.switchTo(P.wIdx);
    for (const w of G.Dual.all(P)) { w.reloading = false; w.mag = Math.max(w.mag, G.weapons.stats(w).mag); } // (every gun full: no reloading in the round)
    G.ui.toast('🎯 的を撃ち抜け！ 中心ほど高得点・連続で倍率UP', 'good');
    AR.trialHud(O);
  };
  // shots fired in the round (for the accuracy; a flamethrower's stream is not counted), and the magazine never runs dry in the round (a reload would
  // only punish the guns with small magazines)
  const trialOn = () => { const O = GM && GM.objective; return !!(O && O.kind === 'trial' && !GM.areaCleared && G.game.stage === 'trial'); };
  const shoot0 = G.weapons.shoot;
  G.weapons.shoot = function (w, s) {
    const O = GM.objective, on = trialOn(), m = w && w.mag;
    if (on && O.countdown <= 0 && !(s && s.flame)) O.shots++;
    try { return shoot0.apply(this, arguments); } finally { if (on && w) w.mag = Math.max(w.mag, m); }
  };
  const flame0 = G.weapons.fireFlame;
  if (flame0) G.weapons.fireFlame = function (w) { const on = trialOn(), m = w && w.mag; try { return flame0.apply(this, arguments); } finally { if (on && w) w.mag = Math.max(w.mag, m); } };
  // where a new target may go: inside the view (a margin from its edges, room for a moving one's swing), in the open, in sight
  function spawnSpot() {
    const w = G.world, cam = G.camera, eye = cam.position;
    const vh = THREE.MathUtils.degToRad(cam.fov) / 2, hh = Math.atan(Math.tan(vh) * cam.aspect);
    const fl = w.floorBelow ? w.floorBelow(P.pos.x, P.pos.y + 1, P.pos.z) : P.pos.y;
    const ok = (p) => p.x > 2 && p.z > 2 && p.x < w.W - 2 && p.z < w.D - 2 && p.y > fl + 0.8 && p.y < fl + 8.5 && w.los(eye, p) && w.boxFree(p.x - 0.7, p.y - 0.7, p.z - 0.7, p.x + 0.7, p.y + 0.7, p.z + 0.7);
    for (let k = 0; k < 24; k++) {
      const yaw = P.yaw + U.rand(-1, 1) * Math.min(0.6, hh * 0.55), pitch = U.clamp(P.pitch + U.rand(-1, 1) * Math.min(0.3, vh * 0.5), -0.25, 0.55);
      const d = V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      const p = eye.clone().addScaledVector(d, U.rand(10, 26));
      if (ok(p)) return p;
    }
    // looking at a wall: somewhere over the middle of the hall instead (the arrow at the edge of the screen shows where)
    for (let k = 0; k < 16; k++) { const p = V(U.rand(6, w.W - 6), fl + U.rand(1.5, 6), U.rand(6, w.D - 10)); if (ok(p) && p.distanceTo(eye) > 8) return p; }
    return null;
  }
  function makeTarget() {
    const p = spawnSpot(); if (!p) return null;
    const small = Math.random() < 0.25, moving = Math.random() < Math.min(0.6, 0.35 + GM.area * 0.01);
    const s = small ? 0.65 : 1;
    const g = new THREE.Group();
    const ringM = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.4, emissive: c, emissiveIntensity: 0.25 });
    const disc = (r, c, z) => { const m = new THREE.Mesh(G.Props.PG.cyl, ringM(c)); m.scale.set(r, 0.05, r); m.rotation.x = Math.PI / 2; m.position.z = z; g.add(m); return m; };
    disc(0.6 * s, 0x8a6a3a, 0); disc(0.42 * s, 0xe8dcc0, 0.02); disc(0.26 * s, 0xa02818, 0.04); disc(0.12 * s, 0xffd060, 0.06);
    // the warning: a red halo behind it that blinks in its last moments
    const halo = new THREE.Mesh(G.Props.PG.cyl, new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(0.8 * s, 0.03, 0.8 * s); halo.rotation.x = Math.PI / 2; halo.position.z = -0.03; halo.visible = false; g.add(halo);
    g.position.copy(p); g.lookAt(G.camera.position);
    g.scale.setScalar(0.01);
    G.scene.add(g);
    G.fx.sparks(p, null, 8, 0xffd070, 3);
    const life = small ? TR.LIFE_SMALL : TR.LIFE;
    const T = {
      isEnemy: true, custom: true, alive: true, noBar: true, ignoreCount: true, noReward: true, isTarget: true,
      def: { id: 'target', name: '的', plan: 'target' }, st: {}, level: 1, hp: 1, maxHp: 1, shield: 0, maxShield: 0, radius: 0.6 * s, height: 1, pos: p.clone(), centerRef: p.clone(),
      hitW: [{ w: p.clone(), r: 0.6 * s, part: 'body' }, { w: p.clone(), r: 0.16 * s, part: 'head' }], bloodColor: 0xd0a040, lastHitT: -10, flinch: 0,
      life, maxLife: life, base: p.clone(), ph: Math.random() * 6, moving, small, mesh: g, halo,
      centerPos() { return this.centerRef.clone(); }, knockback() {},
      update(dt) {
        this.life -= dt;
        const k = Math.min(1, (this.maxLife - this.life) * 6);
        const warn = this.life < TR.WARN;
        this.mesh.scale.setScalar(Math.max(0.01, k * Math.min(1, 0.55 + this.life * 0.6)));
        this.halo.visible = warn && Math.floor(this.life * 10) % 2 === 0;
        if (this.moving) { this.pos.copy(this.base); this.pos.x += Math.sin(G.game.time * 2.2 + this.ph) * 2.2; this.pos.y += Math.sin(G.game.time * 3.1 + this.ph) * 0.6; }
        this.mesh.position.copy(this.pos); this.mesh.lookAt(G.camera.position);
        this.centerRef.copy(this.pos); for (const h of this.hitW) h.w.copy(this.pos);
        if (this.life <= 0 && this.alive) { this.alive = false; this.removeMesh(); AR.onTargetMiss(this); }
      },
      removeMesh() { G.scene.remove(this.mesh); this.removed = true; },
      remove() { this.removeMesh(); },
      die(info) { if (!this.alive) return false; this.alive = false; AR.onTargetHit(this, info); this.removeMesh(); return false; },
    };
    G.enemies.add(T); AR.targets.push(T);
    return T;
  }
  AR.onTargetHit = function (T, info) {
    const O = GM.objective;
    if (!O || O.kind !== 'trial' || GM.areaCleared) return;
    const speed = Math.max(0, T.life / T.maxLife);
    const center = info && info.head;
    const gun = info && (info.src === 'bullet' || info.weapon) && P.weapon && !P.meleeMode;
    O.combo++; O.best = Math.max(O.best, O.combo); O.hits++;
    if (gun) O.gunHits++;
    const wf = gun ? TR.factor((info.weapon && G.Dual && G.Dual.on() && info.weapon) || P.weapon) : 1, mult = TR.mult(O.combo); // (a gun in each hand: by the one that hit)
    const pts = Math.round((100 + (center ? 120 : 0) + speed * 120 + (T.small ? 80 : 0) + (T.moving ? 60 : 0)) * mult * wf);
    O.score += pts;
    G.fx.dmgNum(T.pos.clone().add(V(0, 0.6, 0)), '+' + pts, center ? 'head' : 'crit');
    G.fx.sparks(T.pos, null, 18, center ? 0xffe070 : 0xffb050, 6);
    G.fx.debris(T.pos, G.world.mats.wood, 6, 0.12, 5);
    G.sfx.breakObj(T.pos, 'wood'); if (center) G.sfx.ui('ready');
    if (O.combo % 10 === 0) G.ui.feed(`🎯 ${O.combo} コンボ！`, 'big');
    // a rank reached in the round is announced
    const r = TR.rankOf(TR.final(O));
    if (r !== 'C' && r !== O.rankNow) { O.rankNow = r; G.ui.feed(`🏅 ランク ${r} 到達！`, 'big'); G.sfx.ui('rare'); }
  };
  AR.onTargetMiss = function () {
    const O = GM.objective; if (!O || O.kind !== 'trial' || GM.areaCleared) return;
    if (O.combo >= 3) G.ui.toastSmall(`的を逃した — コンボ ${O.combo} が途切れた`);
    O.combo = 0; O.misses++;
  };
  AR.updateTrial = function (dt) {
    const O = GM.objective;
    if (!O || O.kind !== 'trial' || GM.areaCleared) return;
    if (O.countdown > 0) { const prev = Math.ceil(O.countdown); O.countdown -= dt; if (Math.ceil(O.countdown) !== prev) G.sfx.ui(O.countdown <= 0 ? 'select' : 'click'); AR.trialHud(O); return; }
    O.t += dt;
    O.spawnT -= dt;
    const alive = AR.targets.filter((t) => t.alive).length;
    // (a slow gun's targets come only somewhat slower, by the square root of its factor: it still has to hurry)
    const pace = Math.sqrt(TR.pace());
    const maxAlive = Math.max(1, Math.round(TR.MAX_ALIVE[Math.min(TR.MAX_ALIVE.length - 1, Math.floor(O.t / O.dur * TR.MAX_ALIVE.length))] / pace));
    if (O.spawnT <= 0 && alive < maxAlive) { const T = makeTarget(); if (T) { T.life = T.maxLife = T.maxLife * pace; } O.spawnT = U.rand(...TR.GAP) * pace; }
    AR.targets = AR.targets.filter((t) => t.alive);
    // the clock: ticks in the last 10 seconds, faster and higher in the last 5, a gong at the end
    const left = O.dur - O.t, sec = Math.ceil(left);
    if (sec !== O.lastSec) {
      O.lastSec = sec;
      if (sec <= 10 && sec > 0) G.sfx.tick && G.sfx.tick(sec <= 5 ? 1 : 0, sec);
    }
    const half = Math.floor(left * 2);
    if (left <= 5 && left > 0 && half !== O.lastHalf) { O.lastHalf = half; if (half % 2 === 1 && G.sfx.tick) G.sfx.tick(2, sec); }
    G.ui.trialClock && G.ui.trialClock(left, O.dur);
    AR.trialHud(O);
    if (O.t >= O.dur) { G.sfx.bell(); G.ui.trialClock && G.ui.trialClock(-1); AR.finishTrial(); }
  };
  // a slow gun gets the round at its own pace: fewer targets up at once, more time between them and on each (and more per hit: TR.factor),
  // so it can hold a combo as a quick gun can
  TR.pace = () => (P.weapon && !P.meleeMode ? TR.factor(P.weapon) : 1);
  // the combo multiplier: +0.1 a hit (faster with a slow gun, which lands fewer), x3 at most
  TR.mult = (combo) => Math.min(3, 1 + combo * 0.1 * TR.pace());
  // ---- the round's panel: the score, a bar with the ranks on it and how far the next one is, combo / accuracy / the gun's factor; arrows to targets off screen
  let tHud = null, tArrows = null;
  AR.trialHud = function (O) {
    if (!O) { if (tHud) tHud.remove(); if (tArrows) tArrows.remove(); tHud = tArrows = null; return; }
    if (!tHud) {
      tHud = document.createElement('div'); tHud.id = 'trial-hud';
      tHud.innerHTML = '<div class="th-top"><span class="th-rank"></span><b class="th-score"></b></div><div class="th-bar"><i></i></div><div class="th-next"></div><div class="th-row"></div>';
      const bar = tHud.querySelector('.th-bar'), top = TR.RANKS[0][1] * 1.15;
      for (const [r, v] of TR.RANKS) { const m = document.createElement('u'); m.style.left = (v / top * 100).toFixed(1) + '%'; m.textContent = r; bar.appendChild(m); }
      G.ui.el.hud.appendChild(tHud);
      tArrows = document.createElement('div'); tArrows.id = 'trial-arrows'; G.ui.el.hud.appendChild(tArrows);
    }
    const fin = TR.final(O), rank = TR.rankOf(fin), nx = TR.nextOf(fin), top = TR.RANKS[0][1] * 1.15;
    const set = (sel, html) => { const el = tHud.querySelector(sel); if (el._h !== html) { el.innerHTML = html; el._h = html; } };
    set('.th-rank', rank); tHud.querySelector('.th-rank').dataset.r = rank;
    set('.th-score', U.fmt(fin));
    tHud.querySelector('.th-bar i').style.width = Math.min(100, fin / top * 100).toFixed(1) + '%';
    tHud.querySelector('.th-bar i').dataset.r = rank;
    set('.th-next', nx ? `次のランク <b>${nx[0]}</b> まで あと <b>${U.fmt(nx[1] - fin)}</b>` : '<b>最高ランク S！</b>');
    const acc = O.shots ? Math.round(Math.min(1, O.gunHits / O.shots) * 100) : 100, wf = P.weapon && !P.meleeMode ? TR.factor(P.weapon) : 1;
    set('.th-row', `コンボ <b>${O.combo}</b>（×${TR.mult(O.combo).toFixed(1)}）　命中率 <b>${acc}%</b>${wf > 1.01 ? `　連射補正 <b>×${wf.toFixed(1)}</b>` : ''}`);
    // arrows for targets that are not on the screen
    const cam = G.camera, live = AR.targets.filter((t) => t.alive), html = [];
    if (live.length) cam.updateMatrixWorld(); // (the view as it is this frame, not as it was last drawn)
    for (const t of live) {
      const behind = t.pos.clone().applyMatrix4(cam.matrixWorldInverse).z > 0, v = t.pos.clone().project(cam); // (behind the eye: judged in the camera's own space, the depth after projection is no use with a far view)
      if (!behind && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.9) continue;
      let x = behind ? -v.x : v.x, y = behind ? -v.y : v.y; const m = Math.max(Math.abs(x), Math.abs(y)) || 1; x /= m; y /= m;
      const ang = Math.atan2(-y, x) * 180 / Math.PI, warn = t.life < TR.WARN;
      html.push(`<i class="${warn ? 'w' : ''}" style="left:${(50 + x * 45).toFixed(1)}%;top:${(50 - y * 42).toFixed(1)}%;transform:translate(-50%,-50%) rotate(${ang.toFixed(0)}deg)">➤</i>`);
    }
    const h = html.join(''); if (tArrows._h !== h) { tArrows.innerHTML = h; tArrows._h = h; }
  };
  AR.finishTrial = function () {
    const O = GM.objective;
    for (const t of AR.targets) if (t.alive) { t.alive = false; t.removeMesh(); }
    AR.targets = [];
    AR.trialHud(null);
    // the lent pistol goes back
    const loan = P.weapons.find((w) => w.trialLoan);
    if (loan) { P.weapons.splice(P.weapons.indexOf(loan), 1); P.wIdx = Math.max(0, Math.min(P.wIdx, P.weapons.length - 1)); if (!P.weapons.length) G.weapons.setMelee(); G.weapons.order(); G.ui.refreshWeapon(); }
    const raw = O.score, acc = O.shots ? Math.min(1, O.gunHits / O.shots) : 1;
    O.raw = raw; O.score = TR.final(O);
    const rank = TR.rankOf(O.score);
    O.rank = rank;
    const coins = Math.round(Math.min(O.score / 150, 260 + GM.area * 35)); // (about the same coins as before the scores grew with the denser round)
    G.ui.banner(`RANK ${rank}`, `スコア ${U.fmt(O.score)}（${U.fmt(raw)} × 命中率 ${Math.round(acc * 100)}%）／ 命中 ${O.hits} ／ 最大コンボ ${O.best}`, false, true);
    G.combat.coins(Math.round(G.Run.income(coins)), null, '射的報酬');
    if (rank === 'B') { const it = U.pick(G.ITEMS.filter((x) => G.RARITY[x.rarity].tier <= 2)); if (P.addItem(it.id, 1)) { G.ui.toast(`${it.icon} ${it.name} を入手`, 'good'); G.ui.gain(it); } }
    GM.clearArea({ reward: rank === 'S' ? 'boost' : rank === 'A' ? 'buff' : 'none', noBase: true });
  };

  // ---------------- curses helpers ----------------
  // (a curse held as many times as it stacks is laid no more, one asked for by its id either; AR.stackFull: what a choice that names one goes by)
  AR.stackFull = (id) => (P.buffs.get(id) || 0) >= G.BUFF_BY_ID[id].max;
  AR.addCurse = function (id, pick) {
    const pool = G.BUFFS.filter((b) => b.cat === 'curse' && !AR.stackFull(b.id));
    const c = id ? pool.find((b) => b.id === id) : (pick || U.pick)(pool);
    if (!c) return null;
    P.addBuff(c.id);
    G.ui.itemCard(c, '[呪い]');
    G.ui.toast(`🕯️ 呪い「${c.name}」を受けた`, 'warn');
    G.sfx.magic(P.pos, 'dark');
    return c;
  };
  AR.curses = () => [...P.buffs.keys()].filter((id) => G.BUFF_BY_ID[id] && G.BUFF_BY_ID[id].cat === 'curse');
  AR.removeCurse = function (id) {
    const n = P.buffs.get(id); if (!n) return;
    if (n > 1) P.buffs.set(id, n - 1); else P.buffs.delete(id);
    P.recalc();
    G.ui.toast(`✨ 呪い「${G.BUFF_BY_ID[id].name}」が解けた`, 'good');
  };
  // every curse held, all its stacks, in one go (祈りの祠's prayer)
  AR.clearCurses = function () {
    const cs = AR.curses(); if (!cs.length) return 0;
    const names = cs.map((id) => `「${G.BUFF_BY_ID[id].name}」`).join('');
    for (const id of cs) P.buffs.delete(id);
    P.recalc(); G.ui._itemsDirty = true;
    G.ui.toast(`✨ 呪い${names}が解けた`, 'good');
    return cs.length;
  };
  // (from what any draw may bring: none for a skill you do not have, no relic)
  AR.goodBuffs = (minTier) => GM.buffPool().filter((b) => G.RARITY[b.rarity].tier >= (minTier || 0));
  AR.randomGoodBuff = function (minTier) {
    const pool = AR.goodBuffs(minTier);
    const b = U.pick(pool); if (!b) return null;
    P.addBuff(b.id); G.ui.itemCard(b, '[加護]'); G.ui.toast(`${b.icon} ${b.name} を入手`, 'good');
    return b;
  };

  // ---------------- NPC events ----------------
  const cost = (base) => Math.round((base + GM.area * base * 0.12) / 10) * 10;
  // armour repair: price follows the missing durability (see G.Inv.repairCost)
  const repairPrice = (which, frac) => Math.max(10, Math.round(GM.price(G.Inv.repairCost(P, which, frac)) / 10) * 10);
  AR.EVENTS = [
    { id: 'armorer', npc: '旅の鎧職人', icon: '🛡️', text: '「傷んだ鎧は命取りだ。腕のいい職人が直してやろう」',
      opts: () => { const eq = G.Inv.damaged(P, 'equip').length, all = G.Inv.damaged(P, 'all').length, c1 = repairPrice('equip', 1), c2 = repairPrice('all', 1), ch = repairPrice('equip', 0.5);
        return [{ icon: '🛡️', label: `装備中の防具を全て修理（${c1}🪙）`, sub: eq ? `傷んでいる防具 ${eq}点 → 耐久を全回復` : '傷んでいる防具はない', get: eq && `傷んでいる防具 ${eq}点 → 耐久を全回復`, disabled: !eq || GM.run.coins < c1, run: () => { GM.run.coins -= c1; G.Inv.repair(P, 'equip', 1); G.ui.toast('🛡️ 装備中の防具を修理した', 'good'); } },
          { icon: '🎒', label: `持っている防具を全て修理（${c2}🪙）`, sub: all ? `インベントリ内も含む ${all}点 → 耐久を全回復` : '傷んでいる防具はない', get: all && `インベントリ内も含む ${all}点 → 耐久を全回復`, disabled: !all || GM.run.coins < c2, run: () => { GM.run.coins -= c2; G.Inv.repair(P, 'all', 1); G.ui.toast('🎒 持っている防具を修理した', 'good'); } },
          { icon: '🔧', label: `応急処置（${ch}🪙）`, sub: eq ? '装備中の防具の減った耐久を半分回復' : '傷んでいる防具はない', get: eq && '装備中の防具の減った耐久を半分回復', disabled: !eq || GM.run.coins < ch, run: () => { GM.run.coins -= ch; G.Inv.repair(P, 'equip', 0.5); G.ui.toast('🔧 応急処置をした', 'good'); } }]; } },
    { id: 'blood_altar', npc: '血の司祭', icon: '🩸', text: '「血を捧げよ。さすれば力を授けよう」',
      opts: () => [{ icon: '🩸', label: '血を捧げる', sub: '最大HP -10%（永続） → 上位の加護を選択', pay: '最大HP -10%（永続）', get: '上位の加護を選択', run: () => { P.permMaxHp -= Math.round(P.stats.maxHp * 0.1 / G.Classes.hpK(P)); P.recalc(); return { boon: 'boost' }; } }] },
    { id: 'gambler', npc: '骸骨の賭博師', icon: '🎲', text: '「賭けをしないか？ 所持金の3割を賭けて、勝てば倍だ」',
      opts: () => { const bet = Math.floor(GM.run.coins * 0.3); return [{ icon: '🎲', label: `${bet}🪙 賭ける`, sub: '勝率50%：勝てば賭け金×2', get: '勝率50%：勝てば賭け金×2', disabled: bet < 20, run: () => { if (Math.random() < 0.5) { G.combat.payout(bet, '賭けに勝利', bet); G.ui.toast('🎲 勝った！', 'good'); return { word: '賭けに勝った' }; } GM.run.coins -= bet; G.ui.toast(`🎲 負けた… -${bet}🪙`, 'warn'); return { word: '賭けに負けた' }; } }]; } },
    { id: 'cursed_spring', npc: '泉の番人', icon: '⛲', text: '「この泉の水は力を授ける。だが、時に呪いも運ぶ」',
      opts: () => [{ icon: '🥤', label: '泉の水を飲む', sub: '50%で加護 / 50%で呪い', pay: '50%で呪い', get: '50%で加護', run: () => { G.sfx.drink(); return { got: Math.random() < 0.5 ? AR.randomGoodBuff(1) : AR.addCurse() }; } }] },
    { id: 'lost_soul', npc: '迷える魂', icon: '👻', text: '「…さむい…なにか…わけて…」\n施せば何かを返してくれそうだ。',
      opts: () => [{ icon: '🪙', label: `${cost(250)}🪙 施す`, sub: 'レア以上の加護を1つ入手', get: 'レア以上の加護を1つ入手', disabled: GM.run.coins < cost(250) || !AR.goodBuffs(2).length, run: () => { GM.run.coins -= cost(250); return { got: AR.randomGoodBuff(2) }; } },
        { icon: '🗡️', label: '魂を斬り払う', sub: '+' + G.combat.coinsOf(cost(150)) + '🪙 ／ 呪い「狩られる者」' + (AR.stackFull('c_hunted') ? '（最大）' : ''), pay: '呪い「狩られる者」' + (AR.stackFull('c_hunted') ? '（最大）' : ''), get: '+' + G.combat.coinsOf(cost(150)) + '🪙', run: () => { G.combat.coins(cost(150), null, '魂の残り香'); AR.addCurse('c_hunted'); } }] },
    // a worn piece of armour forged anew: every enchantment on it at the top of what its rarity draws (G.enchantBand), for a curse
    { id: 'ghost_smith', npc: '亡霊の鍛冶師', icon: '⚒️', text: '「その鎧、鍛え直してやろう。代価は…お前の運だ」',
      opts: () => { const hi = (it, E) => G.enchantBand(E, G.ARMOR_BY_ID[it.id].rarity)[1]; // (the top of what the piece's rarity draws)
        const top = (it) => (it.ench || []).some((e) => { const E = G.ENCHANT_BY_ID[e.id]; return E && e.v < hi(it, E); });
        const worn = G.ARMOR_SLOTS.map((S) => P.equip && P.equip[S.id]).filter((it) => it && G.ARMOR_BY_ID[it.id] && !it.broken && top(it));
        if (!worn.length) return [{ icon: '⚒️', label: '鍛えてもらう', sub: '鍛え直せる防具を装備していない', disabled: true, run: () => {} }];
        return worn.map((it) => { const d = G.ARMOR_BY_ID[it.id]; return { icon: G.NuShop ? d.icon : G.armorIcon(d), label: `${d.name} を鍛えてもらう`, sub: `エンチャントの値が全て最大になる（${it.ench.map((e) => U.esc(G.enchantText(e))).join('・')}） ／ ランダムな呪い`, pay: 'ランダムな呪い', get: `エンチャントの値が全て最大になる（${it.ench.map((e) => U.esc(G.enchantText(e))).join('・')}）`,
          run: () => { for (const e of it.ench) { const E = G.ENCHANT_BY_ID[e.id]; if (E && e.v < hi(it, E)) e.v = hi(it, E); } P.recalc(); G.ui.toast(`⚒️ ${d.name} を鍛え直した`, 'good'); return { got: AR.addCurse() }; } }; }); } },
    { id: 'peddler', npc: '怪しい行商人', icon: '🎁', text: '「中身は開けてのお楽しみさ。損はさせない…たぶんね」',
      opts: () => [{ icon: '🎁', label: `謎の箱を買う（${cost(160)}🪙）`, sub: GM.run.bx ? '前の箱のスキルが未選択' : '武器／スキル／アイテム／呪い のどれか', get: !GM.run.bx && '武器／スキル／アイテム／<span class="nu-red">呪い</span> のどれか', disabled: GM.run.coins < cost(160) || !!GM.run.bx, run: () => {
        const run = GM.run, c = cost(160), rnd = AR.boxRnd(), pick = (l) => l[Math.floor(rnd() * l.length)];
        run.coins -= c;
        // (a box handed back with others about, its seller still there: bought again it is the same box, not another draw)
        const kept = run.box && run.box[0] === GM.area && !P.skills.some((s) => s && s.id === run.box[1]) ? G.SKILL_BY_ID[run.box[1]] : null;
        const r = kept ? 0.3 : rnd();
        if (r < 0.20) {
          const rw = rnd();
          const tier = rw < 0.05 ? 4 : rw < 0.30 ? 3 : 2;
          const pool = G.WEAPONS.filter((x) => G.RARITY[x.rarity].tier === tier);
          const wd = pick(pool.length ? pool : G.WEAPONS.filter((x) => G.RARITY[x.rarity].tier >= 2));
          GM.giveWeapon(wd.id);
          return { got: wd };
        } else if (r < 0.70) {
          // a skill you don't have yet (an item once you have them all)
          const sk = kept || r < 0.40 && pick(G.SKILLS.filter((x) => !x.ult && !x.own && !P.skills.some((s) => s && s.id === x.id)));
          // (every slot full: which to give up is asked, the box written down as paid for and saved so at once)
          if (sk && !P.freeSkill()) { const q = run.bx = { n: GM.area, id: sk.id, c }; if (G.MidSave) G.MidSave.tick(); return { sub: () => boxShow(q) }; }
          if (sk) { GM.giveSkill(sk.id); return { got: sk }; }
          const it = pick(G.ITEMS.filter((x) => !x.noLoot && G.RARITY[x.rarity].tier >= 1)); P.addItem(it.id, 1); G.ui.itemCard(it, '[謎の箱]');
          return { got: it };
        }
        return { got: AR.addCurse(null, pick) };
      } }] },
    { id: 'ambush', npc: '物乞いの老人', icon: '🧓', text: '「…近う寄れ…」\nどこか様子がおかしい',
      opts: () => [{ icon: '⚔️', label: '近づく', sub: '???', run: () => { G.ui.toast('罠だ！ 魔物が現れた！', 'warn'); for (let i = 0; i < 2 + Math.floor(GM.area / G.Run.CYCLE); i++) GM.spawnEnemy({ elite: true, near: true }); GM.ambushReward = true; } }] },
    { id: 'spirit', npc: '囚われた精霊', icon: '🧚', text: '「封印を解いて…あなたの力を少しだけ分けて…」',
      // (the owl, then the wolf, then the owl's second: with all of them held there is none left to give)
      opts: () => { const left = () => (P.has('z_owl') ? ['z_wolf', 'z_owl'] : ['z_owl']).find((id) => !AR.stackFull(id));
        return [{ icon: '💔', label: 'HPを分け与える', sub: left() ? '現在HPの40%を失う → 使い魔を入手' : '使い魔は最大', pay: left() && '現在HPの40%を失う', get: left() && '使い魔を入手', disabled: !left(), run: () => { const b = left(); if (!b) return; P.hp = Math.max(1, P.hp * 0.6); P.addBuff(b); G.ui.itemCard(G.BUFF_BY_ID[b], '[使い魔]'); } }]; } },
    { id: 'purifier', npc: '浄化の僧', icon: '📿', text: '「呪いに蝕まれておるな。祓ってしんぜよう」',
      opts: () => { const cs = AR.curses(); return [{ icon: '✨', label: `全ての呪いを祓う（${cost(140)}🪙）`, sub: cs.length ? `呪い ${cs.length}種` : '呪いはない', disabled: !cs.length || GM.run.coins < cost(140), run: () => { GM.run.coins -= cost(140); for (const id of cs) { P.buffs.delete(id); } P.recalc(); G.ui.toast('✨ 全ての呪いが祓われた', 'good'); } }]; } },
    { id: 'veteran', npc: '老兵', icon: '🪖', text: '「その技…まだ甘い。稽古をつけてやる」',
      opts: () => [{ icon: '🔨', label: '稽古を受ける', sub: 'HP30を失う → スキル・アルティメットの強化を1つ選ぶ', pay: 'HP30を失う', get: 'スキル・アルティメットの強化を1つ選ぶ', run: () => { P.hp = Math.max(1, P.hp - 30); return { boon: 'pile' }; } }] },
    { id: 'bard', npc: '吟遊詩人', icon: '🪕', text: '「一曲いかが？ 次の戦いで力が湧くよ」',
      opts: () => [{ icon: '🎵', label: `歌を聴く（${cost(60)}🪙）`, sub: '120秒間 与ダメージ+25%・移動速度+10%', get: '120秒間 与ダメージ+25%・移動速度+10%', disabled: GM.run.coins < cost(60), run: () => { GM.run.coins -= cost(60); G.combat.temp('bard', 120, { dmg: 0.25, moveSpeed: 0.1 }, '🪕', undefined, 'event'); } }] }, // (its time stands still in here: it is for the fight to come)
    { id: 'cartographer', npc: '地図描き', icon: '🗺️', text: '「この先に隠し宝がある。地図、要るかい？」',
      opts: () => [{ icon: '🗺️', label: `地図を買う（${cost(200)}🪙）`, sub: 'この場に宝箱が出現する', get: 'この場に宝箱が出現する', disabled: GM.run.coins < cost(200), run: () => { GM.run.coins -= cost(200); GM.spawnChestNear(1, undefined, true); } }] },
  ];
  // What is in the peddler's box is drawn from the run's seed and the area (and, with others about, whose box it is): an area begun again
  // brings the same box. Its skill, with every slot full, stands in the book of the run from the moment it is paid for - GM.run.bx: { n: the
  // area, id: the skill, c: what was paid } - till a slot is given up for it or the box is handed back, its price with it. Null then, never
  // deleted (on GM.run.alch, below); its screen gone any other way, it comes up again by itself (owedTick)
  AR.boxRnd = () => { const g = new G.RNG((GM.seed ^ U.hashStr(`box${GM.area}:${GM.run.shopOwn || ''}`)) >>> 0); return () => g.next(); };
  function boxShow(q) {
    const run = GM.run, sk = G.SKILL_BY_ID[q.id];
    // (the deal with the peddler, who may stand there still, is settled with it. r: what came of it, null: handed back)
    const settle = (r) => {
      run.bx = null;
      const it = q.n === GM.area && ((G.world && G.world.folk) || []).find((f) => f.ev.id === 'peddler');
      if (it && AR.shared()) { if (r) it.used = true; AR.onDeal(it, { label: '謎の箱を買う' }, r); }
    };
    const back = () => { run.coins += q.c; G.ui.toastSmall(`🎁 箱を返品（${q.c}🪙 返金）`); if (AR.shared()) run.box = [q.n, q.id]; settle(null); };
    if (!sk || P.skills.some((s) => s && s.id === q.id)) { back(); return; } // (out of the game, or come by some other way since)
    GM.giveSkill(q.id, { owed: true, onTaken: () => settle({ got: sk }), onKeep: back, keepSub: `箱を返品・${q.c}🪙 返金` });
  }
  // The people of an encounter (w.folk): each makes one deal and goes. Two stand there for a lone player; with others about (AR.shared) two for
  // each (AR.folkN), and a word with one is asked for first - AR.talkGate says true: held, had later by AR.talk or not at all - as each
  // talks with one alone. AR.onDeal is told what came of it (r: what run returned; null: handed back, no deal made and they stay),
  // AR.folkNote says why one cannot be spoken to just now ('': they can). Alone nothing is asked of anybody. (set by: coop/event.js)
  AR.folkN = () => 2; AR.shared = () => false; AR.talkGate = null; AR.onDeal = null; AR.folkNote = () => '';
  AR.isFolk = (it) => !!(G.world && G.world.folk && G.world.folk.includes(it));
  AR.folkOf = (area, n) => { const er = new G.RNG((GM.seed ^ U.hashStr('events' + area)) >>> 0); return U.shuffle(AR.EVENTS.slice(), () => er.next()).slice(0, n); };
  AR.setupEvents = function () {
    const w = G.world;
    if (GM.run) { delete GM.run.deals; delete GM.run.box; } // (the deals made and the box handed back in an area: [area, n], [area, the skill in it])
    // seeded so that a resumed area has the same visitors
    const evs = AR.folkOf(GM.area, w.npcSpots.length);
    w.folk = w.npcSpots.map((pos, i) => {
      const ev = evs[i];
      const m = G.KeepFigs.model(ev.id, { quick: ev.id === 'ambush' }); // (each a person of his own: keepfolk.js)
      m.group.position.copy(pos); w.group.add(m.group); AR.keeperCol(w, m);
      const it = { type: 'npc', ev, pos: pos.clone().add(V(0, 1.4, 0)), model: m, used: false };
      w.interactables.push(it); return it;
    });
    // (a light over each of the two; more of them, one for each group: levelgen.js)
    const L = w.npcLamps;
    for (const pos of L || w.npcSpots.map((p) => p.clone().add(V(0, 2.6, 0.6)))) w.lightSources.push({ pos, color: '#d0a0ff', intensity: L ? 10 : 6, range: L ? 9 : 7, flame: 0, emit: false, ph: 0, prio: 2, steady: true });
  };
  // a keeper of a room (or the merchant on the road) stands where it is drawn: a round body you walk round, gone with it when it goes
  AR.keeperCol = function (w, m, gone) {
    if (!w || !m || !m.group) return;
    for (const c of m.cols || []) c.alive = false;
    m.cols = gone ? [] : w.roundCollider(m.group.position.x, m.group.position.z, 0.42, m.group.position.y, m.group.position.y + 1.8, { surf: 'wood' });
    if (w.navPatch && w.nf) { const p = m.group.position; w.navPatch(p.x - 1, p.z - 1, p.x + 1, p.z + 1); w._vn = null; }
  };
  // ---------------- transmutation hall (練成所) ----------------
  const ALCH_MAX = 2; // transmutations allowed per hall
  const alchCauldron = () => G.world && G.world.interactables.find((i) => i.type === 'cauldron');
  AR.setupAlchemy = function () {
    const w = G.world;
    const m = G.KeepFigs.model('alch', { yaw: 0, turn: 1.3 });
    m.group.position.copy(w.npcSpots[0]); w.group.add(m.group); AR.keeperCol(w, m); m.group.position.y = Math.max(0.2, w.npcSpots[0].y); // (on the hearth's step)
    const light = { pos: w.cauldronPos.clone().add(V(0, 1.1, 0)), color: '#58ff98', intensity: 9, range: 10, flame: 0, emit: false, ph: 0, prio: 3, steady: true };
    w.lightSources.push(light);
    w.interactables.push({ type: 'cauldron', pos: w.cauldronPos.clone(), used: 0, model: m, light });
  };
  function alchExtinguish(cz) {
    if (!cz || cz.dead) return;
    cz.dead = true;
    if (cz.light) { cz.light.on = false; cz.light.intensity = 0; }
    const vis = G.world && G.world.cauldronVis;
    if (vis) {
      if (vis.brew && vis.brew.material) {
        vis.brew.material = vis.brew.material.clone();
        vis.brew.material.color.setHex(0x1e2422);
        vis.brew.material.blending = THREE.NormalBlending;
        vis.brew.material.opacity = 0.92;
        vis.brew.material.needsUpdate = true;
      }
      for (const r of vis.rings || []) { r.sp = 0; if (r.m) r.m.visible = false; }
    }
    const p = (G.world && G.world.cauldronPos) ? G.world.cauldronPos.clone() : P.pos.clone().add(V(0, 1, 0));
    G.fx.smoke(p.clone().add(V(0, 0.9, 0)), 14, 1.2, 0x3b4440, 0.6, 2);
  }
  AR.extinguishAlchemy = alchExtinguish;
  // one more left: the transmutation panel comes straight back (the second use was easy to miss), unless you have left it meanwhile
  AR._alchAgain = function () { const w = G.world; setTimeout(() => { if (G.world === w && GM.state === 'modal' && !P.dead) AR.useAlchemy(); }, 350); };
  // (q: the brew one of whose results was picked; its hall may have been left since)
  function alchFx(q) {
    const cz = q.n === GM.area ? alchCauldron() : null;
    if (cz && cz.model && cz.model.act) cz.model.act('deal');
    if (cz && cz.used >= ALCH_MAX) alchExtinguish(cz);
    if (cz && cz.used < ALCH_MAX) { GM._keepModal = true; AR._alchAgain(); }
    const p = cz && G.world.cauldronPos ? G.world.cauldronPos.clone() : P.pos.clone().add(V(0, 1, 0));
    G.sfx.magic(p, 'holy'); G.sfx.ui('rare');
    G.fx.sparks(p.clone().add(V(0, 0.3, 0)), V(0, 1, 0), 32, 0x58ff98, 7);
    G.fx.ring(p.clone(), 2.2, 0x58ff98, 0.55);
  }
  const ALCH_CATS = {
    armor: { name: '🛡️ 防具', short: '防具' },
    weapon: { name: '🔫 武器', short: '武器' },
    att: { name: '🔩 アタッチメント', short: 'アタッチメント' },
    item: { name: '🧪 消耗品', short: '消耗品' },
    valuable: { name: '💎 金品', short: '金品' },
  };
  const RAR_BY_TIER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
  // what a piece has, as the inventory's hover card shows it: its main large in gold (◆), enchantments in purple (✦), one per line
  const fxLine = (it) => (it.main ? [`<span class="cd-line cd-main">◆ ${U.esc(G.mainText(it))}</span>`] : []).concat((it.ench || []).map((e) => `<span class="cd-line cd-en">✦ ${U.esc(G.enchantText(e))}</span>`)).join('');
  const fxInline = (it) => (it.main ? [`<span class="cd-main">◆${U.esc(G.mainText(it))}</span>`] : []).concat((it.ench || []).map((e) => `<span class="cd-en">✦${U.esc(G.enchantText(e))}</span>`)).join(' ');
  const armorCard = (d, it) => `<span class="cd-line cd-dim">${U.esc(G.ARMOR_SLOT_BY_ID[d.slot].name)}（${U.esc(G.ARMOR_MAT_BY_ID[d.mat].name)}）</span><span class="cd-line">🛡️ 防御力 <b class="cd-n">${d.def}</b></span>${fxLine(it)}`;
  const r1 = (v) => Math.round(v * 10) / 10;
  const gunCard = (d) => { const tr = G.traitInfo(d); return `<span class="cd-line cd-dim">🔫 ${U.esc(d.cat || '')}</span><span class="cd-line">ダメージ <b class="cd-n">${r1(d.dmg)}</b></span><span class="cd-line">連射 <b class="cd-n">${r1(d.rpm)}</b>　${G.heatGun(d) ? `過熱まで <b class="cd-n">${G.weapons.heatText().fill}</b>` : `装弾 <b class="cd-n">${r1(d.mag)}</b>`}</span>${tr ? `<span class="cd-line cd-fx">◆ ${U.esc(tr.name)}：${U.esc(tr.desc)}</span>` : ''}${d.desc ? `<span class="cd-line cd-dim">${U.esc(d.desc)}</span>` : ''}`; };
  AR.gunCard = (d) => gunCard(d); AR.meleeCard = (d) => meleeCard(d);
  // the same cards set against what you hold, as the shop does (game.js describeOffer): each number as you would hold the result - with
  // your own stats - with the one in your hand after it in brackets, green where it is better, red where worse
  const cmpLine = (label, a, b, fmt, low) => { const c = b == null || Math.abs(a - b) < 1e-6 ? '' : (low ? a < b : a > b) ? ' cd-up' : ' cd-down'; return `<span class="cd-line">${label} <b class="cd-n${c}">${fmt(a)}</b>${b == null ? '' : ` <span class="cd-was">(${fmt(b)})</span>`}</span>`; };
  const moreLines = (d) => G.armPoints(d).map((p) => `<span class="cd-line cd-fx">◆ ${U.esc(p.t)}</span>`).join('');
  const gunCmpCard = (d) => {
    const tr = G.traitInfo(d), W = G.weapons;
    // (the numbers come from weapons.js gunView, the same as the shop, inventory and status screens)
    const s = W.gunView({ id: d.id, def: d, atts: {}, ver: 0 }), c = P.weapon ? W.gunView(P.weapon) : null, R0 = (v) => Math.round(v);
    return `<span class="cd-line cd-dim">🔫 ${U.esc(d.cat || '')}</span>` + cmpLine('ダメージ', s.shot, c && c.shot, R0) + cmpLine('連射', s.rpm, c && c.rpm, R0)
      + cmpLine('DPS', s.dps, c && c.dps, R0)
      // (無尽 has no magazine and no reload: its heat instead, and nothing set against it - nor against it in hand)
      + (G.heatGun(d) ? `<span class="cd-line">過熱まで <b class="cd-n">${W.heatText().fill}</b>　過熱で停止 <b class="cd-n">${W.heatText().lock}</b></span>`
        : (() => { const ch = c && !G.heatGun(P.weapon) ? c : null; return cmpLine('装弾', s.mag, ch && ch.mag, R0) + cmpLine('リロード', s.reload, ch && ch.reload, (v) => v.toFixed(1) + '秒', true); })())
      + (tr ? `<span class="cd-line cd-fx">◆ ${U.esc(tr.name)}：${U.esc(tr.desc)}</span>` : '') + moreLines(d) + (d.desc ? `<span class="cd-line cd-dim">${U.esc(d.desc)}</span>` : '');
  };
  AR.gunCmpCard = (d) => gunCmpCard(d);
  AR.meleeCmpCard = (d) => meleeCmpCard(d);
  AR.alchItems = () => alchAllItems(); // (the materials the hall offers, for the tests)
  const meleeCmpCard = (d) => {
    const W = G.weapons, s = W.meleeView({ id: d.id, def: d, atts: {} }), c = P.melee ? W.meleeView(P.melee) : null, R0 = (v) => Math.round(v);
    return `<span class="cd-line cd-dim">🗡️ 近接武器（${U.esc(d.cat || '')}）</span>` + cmpLine('ダメージ', s.dmg, c && c.dmg, R0) + cmpLine('間隔', s.swing, c && c.swing, (v) => v.toFixed(2) + '秒', true)
      + cmpLine('DPS', s.dps, c && c.dps, R0) + cmpLine('リーチ', s.range, c && c.range, (v) => +v.toFixed(1) + 'm')
      + (d.traitDesc ? `<span class="cd-line cd-fx">◆ ${U.esc(d.traitDesc)}</span>` : '') + moreLines(d) + (d.desc ? `<span class="cd-line cd-dim">${U.esc(d.desc)}</span>` : '');
  };
  const meleeCard = (d) => `<span class="cd-line cd-dim">🗡️ 近接武器（${U.esc(d.cat || '')}）</span><span class="cd-line">ダメージ <b class="cd-n">${r1(d.dmg)}</b></span><span class="cd-line">間隔 <b class="cd-n">${r1(d.swing)}</b>秒　リーチ <b class="cd-n">${r1(d.range)}</b>m</span>${d.traitDesc ? `<span class="cd-line cd-fx">◆ ${U.esc(d.traitDesc)}</span>` : ''}${d.desc ? `<span class="cd-line cd-dim">${U.esc(d.desc)}</span>` : ''}`;
  // "A+15%、B+8%、C-15%。" -> one gold line per effect
  const effLines = (txt) => String(txt || '').split(/[、。]/).map((t) => t.trim()).filter(Boolean).map((t) => `<span class="cd-line cd-fx">◆ ${U.esc(t)}</span>`).join('');
  const attCard = (d) => `<span class="cd-line cd-dim">${U.esc(G.ATT_SLOTS[d.slot].name)}</span>${effLines(d.desc)}`;
  const itemCard = (d) => `<span class="cd-line">${U.descHTML(d.desc || '')}</span>`;
  function alchAllItems() {
    const out = [];
    for (const sl of G.ARMOR_SLOTS) {
      const it = P.equip && P.equip[sl.id];
      const d = it && G.ARMOR_BY_ID[it.id];
      if (!d) continue;
      const S = G.ARMOR_SLOT_BY_ID[d.slot], M = G.ARMOR_MAT_BY_ID[d.mat], dur = Math.round(G.Inv.durFrac(it) * 100);
      const fx = fxInline(it);
      out.push({ uid: 'eq:' + sl.id, cat: 'armor', rarity: d.rarity, tier: G.RARITY[d.rarity].tier, icon: G.armorIcon(d), name: d.name, badge: '装備中',
        sub: `${S.name}（${M.name}）・防御力${d.def}・${it.broken ? '破損' : `耐久${dur}%`}`, subHTML: fx, d, it, eq: sl.id,
        consume: () => { if (P.equip[sl.id] === it) G.Inv.unworn(P, sl.id); } }); // (its lock goes with it)
    }
    for (const it of (P.bag ? P.bag.items : [])) {
      if (it.type === 'armor' && G.ARMOR_BY_ID[it.id]) {
        const d = G.ARMOR_BY_ID[it.id], S = G.ARMOR_SLOT_BY_ID[d.slot], M = G.ARMOR_MAT_BY_ID[d.mat], dur = Math.round(G.Inv.durFrac(it) * 100);
        const fx = fxInline(it);
        out.push({ uid: 'bag:' + it.uid, cat: 'armor', rarity: d.rarity, tier: G.RARITY[d.rarity].tier, icon: G.armorIcon(d), name: d.name, badge: '',
          sub: `${S.name}（${M.name}）・防御力${d.def}・${it.broken ? '破損' : `耐久${dur}%`}`, subHTML: fx, d, it, eq: null,
          consume: () => { G.Inv.remove(P.bag, it); } });
      }
    }
    for (const pw of G.weapons.gunsInOrder()) {
      const d = pw.def;
      out.push({ uid: 'wep:' + P.weapons.indexOf(pw), cat: 'weapon', rarity: d.rarity, tier: G.RARITY[d.rarity].tier, icon: d.icon, name: d.name, badge: G.Dual.tag(pw) ? G.Dual.tag(pw) + 'に装備中' : '装備中',
        sub: `銃（${d.cat}）`, d, w: pw, gun: true,
        consume: () => { GM.stashAtts(pw); GM.releaseGun(pw); } });
    }
    for (const it of (P.bag ? P.bag.items : [])) {
      if (!G.Inv.isArm(it) || !G.Inv.def(it)) continue;
      const d = G.Inv.def(it), gun = it.type === 'gun';
      out.push({ uid: 'bagw:' + it.uid, cat: 'weapon', rarity: d.rarity, tier: G.RARITY[d.rarity].tier, icon: d.icon, name: d.name, badge: '',
        sub: gun ? `銃（${d.cat}）` : '近接武器', d, it, gun,
        consume: () => {
          G.Inv.remove(P.bag, it);
          for (const a of Object.values((it.gun && it.gun.atts) || {})) if (G.ATT_BY_ID[a]) GM.attOff(a); // its attachments (a melee weapon's 属性コア) come off into the bag first
        } });
    }
    if (P.melee && P.melee.id !== (G.BARE_MELEE || 'fists')) {
      const d = P.melee.def;
      out.push({ uid: 'wep:melee', cat: 'weapon', rarity: d.rarity, tier: G.RARITY[d.rarity].tier, icon: d.icon, name: d.name, badge: '装備中',
        sub: '近接武器', d, w: P.melee, gun: false,
        consume: () => { const c = P.melee.atts && P.melee.atts.core; P.melee = G.weapons.makeMelee(G.BARE_MELEE || 'fists'); if (c && G.ATT_BY_ID[c]) GM.attOff(c); } });
    }
    for (const pw of G.weapons.gunsInOrder()) for (const sl in pw.atts) {
      const id = pw.atts[sl], d = G.ATT_BY_ID[G.attBase(id)]; // (a starting kit's part is the part it is here)
      if (!d) continue;
      out.push({ uid: 'att:w:' + P.weapons.indexOf(pw) + ':' + sl, cat: 'att', rarity: d.rarity, tier: G.RARITY[d.rarity].tier, icon: d.icon, name: d.name, badge: '装着中',
        sub: `${G.ATT_SLOTS[d.slot].name}（${G.Dual.tag(pw) ? G.Dual.tag(pw) + 'の ' : ''}${pw.def.name}） — ${d.desc}`, d, w: pw, sl,
        consume: () => { delete pw.atts[sl]; pw.ver++; GM.capMag(pw); if (!P.meleeMode && pw === P.weapon) G.weapons.equip(true); } });
    }
    for (const it of (P.bag ? P.bag.items : [])) {
      if (it.type === 'att' && G.ATT_BY_ID[it.id]) {
        const d = G.ATT_BY_ID[G.attBase(it.id)];
        out.push({ uid: 'att:b:' + it.uid, cat: 'att', rarity: d.rarity, tier: G.RARITY[d.rarity].tier, icon: d.icon, name: d.name, badge: '',
          sub: `${G.ATT_SLOTS[d.slot].name} — ${d.desc}`, d, it,
          consume: () => { G.Inv.remove(P.bag, it); } });
      }
    }
    for (const c of G.Inv.pcs(P)) for (const o of c.items) {
      if (o.type === 'item' && G.ITEM_BY_ID[o.id]) {
        const d = G.ITEM_BY_ID[o.id];
        for (let k = 0; k < (o.n || 1); k++) {
          out.push({ uid: `itm:${o.uid}:${k}`, cat: 'item', rarity: d.rarity, tier: G.RARITY[d.rarity].tier, icon: d.icon, name: d.name, badge: '',
            sub: d.desc || '', d, itemId: o.id,
            consume: () => { P.takeItem(o.id); } });
        }
      }
    }
    for (const it of (P.bag ? P.bag.items : [])) {
      if (it.type === 'valuable' && G.VALUABLE_BY_ID[it.id]) {
        const d = G.VALUABLE_BY_ID[it.id];
        out.push({ uid: 'val:' + it.uid, cat: 'valuable', rarity: d.rarity, tier: G.RARITY[d.rarity].tier, icon: d.icon, name: d.name, badge: '',
          sub: `価値 ${G.Inv.value(it)}🪙 — ${d.desc}`, d, it,
          consume: () => { G.Inv.remove(P.bag, it); } });
      }
    }
    return out;
  }
  // the result is picked on cards like a boon (the two materials on the left); a label's trailing （rarity） becomes the card's rarity line
  function alchChoiceModal(title, desc, opts, rar, a, b) {
    GM.state = 'modal';
    G.input.exitLock();
    if (!rar) { G.ui.choice(title, desc, opts.map((o) => Object.assign({}, o, { onPick: () => { o.onPick(); if (GM._keepModal) { GM._keepModal = false; return; } GM.resume(); } })), null); return; } // a plain confirmation
    const wrap = opts.map((o) => {
      const m = /^(.*)（([^（）]*)）$/.exec(o.label);
      return Object.assign({}, o, { label: m ? m[1] : o.label, rar: o.rar || rar, rarName: m ? m[2] : null, onPick: () => { o.onPick(); if (GM._keepModal) { GM._keepModal = false; return; } GM.resume(); } });
    });
    const mat = (x) => { const r = RAR_BY_TIER[x.tier] || 'common'; return `<div class="si-stat"><span>${x.d.icon} ${U.esc(x.d.name)}</span><b style="color:${G.ui.R(r)}">${G.RARITY[r].name}</b></div>`; };
    const side = a && b ? `<h3 style="margin-top:0">⚗️ 練成の素材</h3>${mat(a)}${mat(b)}<div style="margin-top:10px;font-size:12px;color:var(--dim);line-height:1.6">${desc}</div>` : '';
    G.ui.cardSelect(wrap, { title: 'TRANSMUTATION', sub: title, side, mats: a && b ? [a, b] : null });
  }
  // a ミシック pair's remake: how many things other than the two materials it could give, from the pools alchOpenResult draws on. None
  // (妖精の小瓶 with 金剛砥石, the two consumables of that rarity) and the pair cannot be chosen. Valuables always
  // have something else.
  function alchRemakeOthers(a, b) {
    const t = a.tier, not = (x) => x.id !== a.d.id && x.id !== b.d.id, at = (x) => G.RARITY[x.rarity].tier === t, low = Math.max(2, t - 1);
    if (a.cat === 'armor') return G.ARMOR.filter((x) => at(x) && not(x)).length;
    if (a.cat === 'weapon') {
      const my = (x) => !!(x.mythic || x.rarity === 'mythic');
      let g = G.WEAPONS.filter((x) => x.id !== 'starter' && not(x) && my(x));
      if (!g.length) g = G.WEAPONS.filter((x) => x.id !== 'starter' && !x.mythic && at(x) && not(x));
      const m = !a.gun || !b.gun ? G.MELEE.filter((x) => !G.isDefaultMelee(x.id) && not(x) && my(x)) : [];
      return g.length + m.length;
    }
    if (a.cat === 'att') {
      const p = G.ATTACHMENTS.filter((x) => at(x) && not(x));
      return p.length || G.ATTACHMENTS.filter((x) => G.RARITY[x.rarity].tier >= low && not(x)).length;
    }
    if (a.cat === 'item') {
      const gren = a.d.cat === 'grenade' && b.d.cat === 'grenade';
      const pool = G.ITEMS.filter((x) => (gren || x.cat !== 'grenade') && !x.noLoot && at(x));
      let all = pool.length < 3 ? pool.concat(G.ITEMS.filter((x) => !x.noLoot && at(x) && !pool.includes(x))) : pool;
      if (!all.length) all = G.ITEMS.filter((x) => (gren || x.cat !== 'grenade') && !x.noLoot && G.RARITY[x.rarity].tier >= low);
      return all.filter(not).length;
    }
    return 1;
  }
  const alchDead = (x, y) => x.tier >= 5 && alchRemakeOthers(x, y) === 0;
  // ---- what a brew brings ----
  // Its results are drawn once, and the two materials are paid there and then. From that moment the brew stands in the book of the run
  // (GM.run.alch), in plain words, till one of its results is picked: it goes wherever the book goes - the save midway, an area's
  // checkpoint, what is kept of a player in a shared game - together with the bag that has the two no longer, and its cards come up
  // again by themselves (owedTick). Set to null, never deleted, once picked: a save midway is laid over the checkpoint's book.
  // { n: its area, cat, t: the rarity's tier, a, b: the two (G.Inv.ser), w: how worn a weapon comes out, o: [{ k: type, id, e, m: an
  // armour's enchantments and main }] }
  // (Drawn from the run's seed, the area, how many were brewed there and the two: an area begun again from its checkpoint, the two back in
  // the bag, brings the same results of them)
  const alchSer = (x) => {
    const it = x.it || (x.cat === 'weapon' ? (x.gun ? GM.gunItem(x.w) : GM.meleeItem(x.w)) : x.cat === 'att' ? G.Inv.make('att', x.w.atts[x.sl], 1) : G.Inv.make('item', x.itemId, 1));
    const s = G.Inv.ser(it);
    if (s.g) s.g = Object.assign({}, s.g, { atts: {} }); // (a weapon's parts come off into the bag)
    return s;
  };
  const alchDef = (s) => (s && G.Inv.def({ type: s.t || s.k, id: (s.t || s.k) === 'att' ? G.attBase(s.id) : s.id, gun: s.g })) || null;
  function alchOpenResult(a, b) {
    const tA = a.tier, targetTier = tA >= 5 ? tA : tA + 1; // (two of a rarity make one of the next - legendary + legendary: ミシック; ミシック + ミシック: another ミシック)
    const cz = alchCauldron(), run = GM.run, sa = alchSer(a), sb = alchSer(b);
    const g = new G.RNG((GM.seed ^ U.hashStr(`alch${GM.area}:${(cz && cz.used) | 0}:${run.shopOwn || ''}:${[sa.id, sb.id].sort().join('+')}`)) >>> 0), rnd = () => g.next();
    const pick = (l) => l[Math.floor(rnd() * l.length)], mix = (l) => U.shuffle(l.slice(), rnd), of = (d) => ({ k: a.cat, id: d.id });
    const q = { n: GM.area, cat: a.cat, t: targetTier, a: sa, b: sb, o: [] };
    const armour = (d, rar) => {
      const inst = G.Inv.makeArmor(d.id, rnd);
      if (targetTier >= 4 && (!inst.ench || inst.ench.length < 2)) inst.ench = G.rollEnchants(rar, rnd, inst.main);
      return { k: 'armor', id: d.id, e: inst.ench, m: inst.main };
    };
    if (a.cat === 'armor') {
      let pool = G.ARMOR.filter((x) => G.RARITY[x.rarity].tier === targetTier && (tA < 5 || (x.id !== a.d.id && x.id !== b.d.id)));
      if (!pool.length) pool = G.ARMOR.filter((x) => G.RARITY[x.rarity].tier === targetTier);
      const cands = [];
      const sameSlot = pool.filter((x) => x.slot === a.d.slot || x.slot === b.d.slot);
      const sameMat = pool.filter((x) => (x.mat === a.d.mat || x.mat === b.d.mat) && !cands.includes(x));
      if (sameSlot.length) cands.push(pick(sameSlot));
      const sm = sameMat.filter((x) => !cands.includes(x));
      if (sm.length) cands.push(pick(sm));
      for (const x of mix(pool)) { if (cands.length >= 3) break; if (!cands.includes(x)) cands.push(x); }
      q.o = cands.map((d) => armour(d, d.rarity === 'mythic' ? 'mythic' : 'legendary'));
    } else if (a.cat === 'weapon') {
      const allowMythic = targetTier >= 5;
      let gunPool = G.WEAPONS.filter((x) => x.id !== 'starter' && x.id !== a.d.id && x.id !== b.d.id && (allowMythic ? !!(x.mythic || x.rarity === 'mythic') : (!x.mythic && G.RARITY[x.rarity].tier === targetTier)));
      if (!gunPool.length) gunPool = G.WEAPONS.filter((x) => x.id !== 'starter' && !x.mythic && G.RARITY[x.rarity].tier === targetTier);
      const meleePool = G.MELEE.filter((x) => !G.isDefaultMelee(x.id) && x.id !== a.d.id && x.id !== b.d.id && (allowMythic ? !!(x.mythic || x.rarity === 'mythic') : (!x.mythic && G.RARITY[x.rarity].tier === targetTier)));
      const pool = (!a.gun || !b.gun) && meleePool.length ? gunPool.concat(meleePool) : gunPool;
      q.o = mix(pool).slice(0, 3).map((d) => ({ k: d.kind === 'melee' ? 'melee' : 'gun', id: d.id }));
    } else if (a.cat === 'att') {
      let pool = G.ATTACHMENTS.filter((x) => G.RARITY[x.rarity].tier === targetTier && (tA < 5 || (x.id !== a.d.id && x.id !== b.d.id)));
      // (what is made is of the rarity the heading says, never of another: where there are fewer than three of it the row is short.
      // Only with none at all - no such rarity of this kind - is the nearest rarity taken)
      if (!pool.length) pool = mix(G.ATTACHMENTS.filter((x) => G.RARITY[x.rarity].tier >= Math.max(2, targetTier - 1) && x.id !== a.d.id && x.id !== b.d.id));
      const comp = pool.filter((x) => [...P.weapons, P.melee].some((pw) => G.attOk(x, pw)));
      q.o = mix(comp.length >= 3 ? comp : pool).slice(0, 3).map(of);
    } else if (a.cat === 'item') {
      const bothGren = a.d.cat === 'grenade' && b.d.cat === 'grenade';
      const own = (x) => tA >= 5 && (x.id === a.d.id || x.id === b.d.id); // (ミシック + ミシック: another one, not what went in)
      const pool = G.ITEMS.filter((x) => (bothGren ? true : x.cat !== 'grenade') && !x.noLoot && !own(x) && G.RARITY[x.rarity].tier === targetTier);
      // (what is made is of the rarity the heading says, never of another - two rare ones once showed a legendary and a rare under
      // "epic", the few consumables left at a rarity being filled up from every rarity above the one below. Fewer than three of the
      // kind: the grenades of the rarity fill the row, and a row still short is shown short. Only with none at all is the nearest taken)
      let cands = mix(pool).slice(0, 3);
      if (cands.length < 3) cands = cands.concat(mix(G.ITEMS.filter((x) => !x.noLoot && !own(x) && G.RARITY[x.rarity].tier === targetTier && !pool.includes(x))).slice(0, 3 - cands.length));
      if (!cands.length) cands = mix(G.ITEMS.filter((x) => (bothGren ? true : x.cat !== 'grenade') && !x.noLoot && G.RARITY[x.rarity].tier >= Math.max(2, targetTier - 1))).slice(0, 3);
      q.o = cands.map(of);
    } else if (a.cat === 'valuable') {
      const arD = pick(G.ARMOR.filter((x) => G.RARITY[x.rarity].tier === targetTier)) || pick(G.ARMOR.filter((x) => G.RARITY[x.rarity].tier >= 2));
      const ar = armour(arD, RAR_BY_TIER[targetTier]);
      const attPool = G.ATTACHMENTS.filter((x) => G.RARITY[x.rarity].tier === targetTier && [...P.weapons, P.melee].some((pw) => G.attOk(x, pw)));
      const attAny = G.ATTACHMENTS.filter((x) => G.RARITY[x.rarity].tier === targetTier); // (none your weapons take at the rarity: any of the rarity, never one of another)
      const attD = pick(attPool.length ? attPool : attAny.length ? attAny : G.ATTACHMENTS.filter((x) => G.RARITY[x.rarity].tier >= Math.max(2, targetTier - 1)));
      const cons = G.ITEMS.filter((x) => x.cat !== 'grenade' && !x.noLoot && G.RARITY[x.rarity].tier === targetTier);
      const itD = pick(targetTier >= 5 ? G.mythPool(cons, rnd()) : cons) || pick(G.ITEMS.filter((x) => x.cat !== 'grenade' && !x.noLoot && G.RARITY[x.rarity].tier >= Math.max(2, targetTier - 1)));
      q.o = [ar, { k: 'att', id: attD.id }, { k: 'item', id: itD.id }];
    }
    // (the two are paid only once the cards are up: a worn one of them is no part of the sets the cards count)
    if (!alchShow(q, Object.fromEntries(Object.entries(P.equip || {}).filter(([, it]) => it && it !== a.it && it !== b.it)))) return;
    // paid, written down and saved at once
    const bare = P.melee && P.melee.id;
    a.consume(); b.consume();
    if (P.meleeMode && P.melee && P.melee.id !== bare) G.weapons.melee.equip(false); // (the one in the hands went into the cauldron)
    run.alch = q; if (cz) cz.used = (cz.used || 0) + 1;
    P.recalc(); G.ui.refreshWeapon(); G.ui.refreshItems();
    if (G.MidSave) G.MidSave.tick();
  }
  const ALCH_WORD = { armor: ['🛡️', '[防具練成]'], weapon: ['🔫', '[武器練成]'], att: ['🔩', '[アタッチメント練成]'], item: ['🧪', '[消耗品練成]'], valuable: ['💎', '[練成した]'] };
  const alchStash = (it) => { if (G.Inv.stow(P, it) > 0) { G.Inv.dropToGround(it, P.pos.clone().add(V(0, 0.4, 0))); G.ui.toastSmall('🎒 インベントリに空きがない — 足元に置いた'); } };
  // the cards of a brew: as it is drawn, and again for one taken up from the book of the run. false: none of its results is in the game any more
  function alchShow(q, worn) {
    const run = GM.run, any = q.cat === 'valuable', [ic, word] = ALCH_WORD[q.cat] || ALCH_WORD.valuable;
    const mat = (s) => { const d = alchDef(s) || { icon: '⚗️', name: '—', rarity: RAR_BY_TIER[q.t] }; return { d, tier: G.RARITY[d.rarity].tier }; };
    const A = mat(q.a), B = mat(q.b);
    const KIND = {
      armor: { name: '【防具】', icon: (d) => G.armorIcon(d), sub: (d, c) => armorCard(d, { id: d.id, ench: c.e, main: c.m }), give: (d, c) => {
        const own = { ench: c.e, main: c.m };
        if (!any && P.equip && !P.equip[d.slot]) { P.equip[d.slot] = G.Inv.make('armor', d.id, 1, own); P.recalc(); }
        else { P.recalc(); G.Inv.give(P, 'armor', d.id, 1, own); }
      } },
      gun: { sub: (d) => gunCmpCard(d), give: (d) => {
        const nw = G.weapons.make(d.id); nw.ver++; nw.mag = G.weapons.stats(nw).mag;
        if (P.weapons.length < P.stats.weaponSlots) { P.weapons.push(nw); G.weapons.switchTo(P.weapons.length - 1); }
        else alchStash(GM.gunItem(nw));
        G.weapons.order(); G.ui.refreshWeapon(); P.recalc();
      } },
      melee: { sub: (d) => meleeCmpCard(d), give: (d) => {
        if (P.melee && P.melee.id !== (G.BARE_MELEE || 'fists')) alchStash(GM.meleeItem(P.melee)); // the one in hand was not a material: it goes into the bag
        P.melee = G.weapons.makeMelee(d.id);
        if (P.meleeMode) G.weapons.melee.equip(false);
        G.weapons.order(); G.ui.refreshWeapon(); P.recalc();
      } },
      att: { name: '【アタッチメント】', sub: (d) => attCard(d), give: (d) => { G.Inv.give(P, 'att', d.id, 1); G.ui.refreshWeapon(); } },
      item: { name: '【消耗品】', sub: (d) => itemCard(d), give: (d) => { P.addItem(d.id, 1); } },
    };
    const opts = [];
    for (const c of q.o || []) {
      const K = KIND[c.k], d = K && alchDef(c); if (!d) continue;
      opts.push({ icon: K.icon ? K.icon(d) : d.icon, label: `${any ? K.name : ''}${d.name}（${G.RARITY[d.rarity].name}）`, sub: K.sub(d, c), d, inst: c.k === 'armor' ? { id: d.id, ench: c.e, main: c.m } : undefined, worn, onPick: () => {
        if (GM.run !== run || run.alch !== q) return; // (picked from already)
        run.alch = null;
        K.give(d, c); G.ui.refreshItems();
        alchFx(q); G.ui.toast(`⚗️ ${A.d.name} ＋ ${B.d.name} → ${d.icon} ${d.name}`, 'good'); G.ui.itemCard(d, word);
      } });
    }
    if (!opts.length) return false;
    alchChoiceModal(`${ic} 練成結果の選択（${G.RARITY[RAR_BY_TIER[q.t]].name}）`, `${A.d.icon} ${A.d.name} ＋ ${B.d.icon} ${B.d.name}${q.cat === 'weapon' ? ' — （ ）内は今の武器の値' : ''}`, opts, RAR_BY_TIER[q.t], A, B);
    return true;
  }
  // one taken up from the book of the run: its cards, or - its results gone from the game since - the two materials back
  function alchBack(q) {
    if (alchShow(q)) return;
    GM.run.alch = null;
    for (const s of [q.a, q.b]) if (s && alchDef(s)) alchStash(G.Inv.de(s));
    G.ui.toast('⚗️ 練成の素材を返却', 'warn');
  }
  const ALCH_CAT_ORDER = { armor: 0, weapon: 1, att: 2, item: 3, valuable: 4 };
  function alchDurBar(it) {
    const f = G.Inv.durFrac(it), col = f > 0.5 ? '#6ee06a' : f > 0.2 ? '#f0b040' : '#ff4a3a';
    return `<i class="iv-dur" style="--f:${f.toFixed(3)};--dc:${col}"></i>`;
  }
  AR.useAlchemy = function (arg) {
    if (GM.run && GM.run.alch) return alchBack(GM.run.alch); // (one brewed and not picked from yet: that first)
    const cz = alchCauldron(), used = cz ? cz.used || 0 : 0, left = ALCH_MAX - used;
    if (left <= 0) { G.ui.toast('⚗️ 練成の釜はもう冷え切っている（練成は2回まで）', 'warn'); return; }
    const keepState = arg && arg.keep ? arg : null;
    GM.state = 'modal';
    G.input.exitLock();
    const items = alchAllItems();
    const pairableUids = new Set();
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        if (items[i].cat === items[j].cat && items[i].rarity === items[j].rarity && !alchDead(items[i], items[j])) {
          pairableUids.add(items[i].uid); pairableUids.add(items[j].uid);
        }
      }
    }
    if (G.NuShop) return G.NuShop.alchemy({ items, pair: pairableUids, left, max: ALCH_MAX, cats: ALCH_CATS, dead: alchDead, result: alchOpenResult, keep: keepState });
    let tab = keepState ? keepState.tab : 'all';
    let sel = keepState && keepState.selUids ? keepState.selUids.map((u) => items.find((x) => x.uid === u)).filter(Boolean) : [];
    const dots = Array.from({ length: ALCH_MAX }, (_, i) => `<i class="alch-dot ${i < left ? 'on' : 'off'}"></i>`).join('');
    const s = G.ui.screen(`<div class="panel alch-panel">
      <div class="alch-ph">
        <b>⚗️ 練成所</b><span></span>
        <div class="alch-uses"><span>釜の魔力</span><div class="alch-dots">${dots}</div><b>残り ${left} / ${ALCH_MAX}回</b></div>
      </div>
      <div class="pw-tabs alch-tabs"></div>
      <div class="alch-body">
        <div class="alch-inv"><div class="alch-grid"></div></div>
        <div class="alch-work"></div>
      </div>
    </div>`, 'dim');
    const m = s.querySelector('.alch-panel');
    const tabsEl = m.querySelector('.alch-tabs');
    const invEl = m.querySelector('.alch-inv');
    const gridEl = m.querySelector('.alch-grid');
    const workEl = m.querySelector('.alch-work');

    const syncSelection = () => {
      const s1 = sel[0] || null, s2 = sel[1] || null;
      gridEl.querySelectorAll('.alch-item').forEach((b) => {
        const x = items.find((it) => it.uid === b.dataset.uid);
        if (!x) return;
        const idx = sel.indexOf(x);
        const isSel = idx >= 0;
        let state = '';
        if (isSel) state = 'sel';
        else if (s1 && !s2) {
          const ok = x.cat === s1.cat && x.rarity === s1.rarity && !alchDead(s1, x);
          state = ok ? 'match' : 'dim';
        } else if (s1 && s2) state = 'dim';
        else if (!pairableUids.has(x.uid)) state = 'dim no-pair';
        b.className = 'alch-item' + (state ? ' ' + state : '');
        const numEl = b.querySelector('.ai-num');
        if (numEl) {
          if (isSel) { numEl.textContent = String(idx + 1); numEl.style.display = ''; }
          else numEl.style.display = 'none';
        }
      });
      const slotHtml = (st, n) => {
        if (!st) return `<div class="alch-slot empty"><span class="as-num">素材 ${n}</span><div class="as-ph">${n === 1 ? '左の一覧から1つ目を選択' : s1 ? `同じ【${G.RARITY[s1.rarity].name}・${ALCH_CATS[s1.cat].short}】を選択` : '2つ目の素材'}</div></div>`;
        const rc = G.ui.R(st.rarity);
        return `<button class="alch-slot filled" data-unel="${n - 1}" style="--rc:${rc}" title="クリックで選択解除">
          <span class="as-num">${n}</span>
          <span class="as-rm">× 解除</span>
          <div class="as-ic">${st.icon}</div>
          <div class="as-info">
            <div class="as-nm">${U.esc(st.name)}</div>
            <div class="as-rar" style="color:${rc}">${G.RARITY[st.rarity].name} · ${ALCH_CATS[st.cat].short}</div>
          </div>
        </button>`;
      };
      let prevHtml = `<div class="alch-prev wait"><div class="ap-ic">？</div><div class="ap-txt">同じ種類・同じレアリティの素材2つで<br><b>1段階上のレアリティ</b>の候補から選択</div></div>`;
      const dead = !!(s1 && s2 && alchDead(s1, s2));
      if (dead) prevHtml = `<div class="alch-prev wait"><div class="ap-ic">✕</div><div class="ap-txt">この2つでは素材と同じアイテムしか出ないため練成できない</div></div>`;
      else if (s1 && s2) {
        const isReroll = s1.tier >= 5;
        const tTier = s1.tier >= 5 ? s1.tier : s1.tier + 1;
        const tRar = G.RARITY[RAR_BY_TIER[tTier]];
        const catLabel = s1.cat === 'valuable' ? '防具・アタッチメント・消耗品' : ALCH_CATS[s1.cat].short;
        prevHtml = `<div class="alch-prev ready ${isReroll ? 'reroll' : ''}" style="--rc:${G.ui.R(RAR_BY_TIER[tTier])}">
          <div class="ap-ic">？</div>
          <div class="ap-info">
            <div class="ap-tag">${isReroll ? '⚠ 同レアリティ再練成' : '✦ レアリティ +1 確定'}</div>
            <div class="ap-main" style="color:${G.ui.R(RAR_BY_TIER[tTier])}">【${tRar.name}】の${catLabel}</div>
            <div class="ap-sub">${isReroll ? `${G.RARITY[RAR_BY_TIER[s1.tier]].name}同士ではレアリティは上がらず別の候補へ作り変える` : '候補から1つを選択'}</div>
          </div>
        </div>`;
      }
      G.ui.put(workEl, `${slotHtml(s1, 1)}
        <div class="alch-op">＋</div>
        ${slotHtml(s2, 2)}
        <div class="alch-op">⬇</div>
        ${prevHtml}
        <button class="btn primary alch-go" id="alch-go" ${s1 && s2 && !dead ? '' : 'disabled'}>⚗️ 練成する</button>
        <button class="btn small alch-close" id="alch-close">🚶 立ち去る</button>`);
      workEl.querySelectorAll('button').forEach((b) => { b.onmouseenter = () => G.sfx.ui('hover'); });
      workEl.querySelectorAll('[data-unel]').forEach((b) => {
        b.onclick = () => { G.sfx.ui('click'); sel.splice(+b.dataset.unel, 1); syncSelection(); };
      });
      const goBtn = workEl.querySelector('#alch-go');
      if (goBtn) goBtn.onclick = () => {
        if (sel.length < 2) return;
        const [a, b] = sel;
        if (alchDead(a, b)) { G.sfx.ui('deny'); G.ui.toast('⚗️ この2つでは素材と同じアイテムしか出ないため練成できない', 'warn'); return; }
        if (a.tier >= 5) {
          const snap = { keep: true, tab, scrollTop: invEl.scrollTop, selUids: sel.map((x) => x.uid) };
          const rn = G.RARITY[RAR_BY_TIER[a.tier]].name;
          alchChoiceModal(`⚠ ${rn}同士の練成確認`, `これ以上レアリティは上がりません。<br>【${U.esc(a.name)}】と【${U.esc(b.name)}】を消費して同じ${rn}の別アイテムに作り変えます。よろしいですか？`, [
            { icon: '⚗️', label: '練成を実行', sub: `素材2つを消費して${rn}の候補を開く`, onPick: () => { GM._keepModal = true; alchOpenResult(a, b); } },
            { icon: '↩', label: '素材選択へ戻る', onPick: () => { GM._keepModal = true; AR.useAlchemy(snap); } },
          ]);
          return;
        }
        G.sfx.ui('select');
        alchOpenResult(a, b);
      };
      const clBtn = workEl.querySelector('#alch-close');
      if (clBtn) clBtn.onclick = () => { G.sfx.ui('click'); GM.resume(); };
    };

    const renderGrid = (resetScroll) => {
      G.ui.put(tabsEl, [['all', '全て']].concat(Object.entries(ALCH_CATS).map(([k, c]) => [k, c.name]))
        .map(([k, lbl]) => {
          const cnt = k === 'all' ? items.length : items.filter((x) => x.cat === k).length;
          return `<span class="pw-tab${tab === k ? ' on' : ''}${cnt ? '' : ' none'}" data-tab="${k}">${lbl} <small>${cnt}</small></span>`;
        }).join(''));
      tabsEl.querySelectorAll('.pw-tab').forEach((b) => {
        b.onmouseenter = () => G.sfx.ui('hover');
        b.onclick = () => {
          if (tab === b.dataset.tab) return;
          G.sfx.ui('click');
          tab = b.dataset.tab;
          renderGrid(true);
        };
      });
      const shown = items.filter((x) => tab === 'all' || x.cat === tab).sort((a, b) => {
        const pA = pairableUids.has(a.uid) ? 0 : 1, pB = pairableUids.has(b.uid) ? 0 : 1;
        if (pA !== pB) return pA - pB;
        const cA = ALCH_CAT_ORDER[a.cat] ?? 9, cB = ALCH_CAT_ORDER[b.cat] ?? 9;
        if (cA !== cB) return cA - cB;
        if (b.tier !== a.tier) return b.tier - a.tier;
        return String(a.d.id || a.name).localeCompare(String(b.d.id || b.name));
      });
      G.ui.put(gridEl, shown.length ? shown.map((x) => {
        const rc = G.ui.R(x.rarity);
        const dur = x.cat === 'armor' && x.it ? alchDurBar(x.it) : '';
        return `<button class="alch-item" data-uid="${x.uid}" style="--rc:${rc}">
          <span class="ai-num" style="display:none"></span>
          ${x.badge ? `<span class="ai-badge">${x.badge}</span>` : ''}
          <div class="ai-ic">${x.icon}${dur}${G.Elem.badge(x.w ? x.w : x.it ? G.Elem.itemTag(x.it) : x.d)}</div>
          <div class="ai-tx">
            <div class="ai-nm">${U.esc(x.name)}</div>
            <div class="ai-rar" style="color:${rc}">${G.RARITY[x.rarity].name} · ${ALCH_CATS[x.cat].short}</div>
            <div class="ai-sub">${U.esc(x.sub)}${x.subHTML ? ' ' + x.subHTML : ''}</div>
          </div>
        </button>`;
      }).join('') : `<div class="alch-empty">練成できるアイテムがない</div>`);
      gridEl.querySelectorAll('.alch-item').forEach((b) => {
        b.onmouseenter = () => G.sfx.ui('hover');
        b.onclick = () => {
          const it = items.find((x) => x.uid === b.dataset.uid);
          if (!it) return;
          const idx = sel.indexOf(it);
          if (idx >= 0) { G.sfx.ui('click'); sel.splice(idx, 1); syncSelection(); return; }
          if (sel.length === 0) {
            if (!pairableUids.has(it.uid)) { G.sfx.ui('deny'); G.ui.toast(items.some((x) => x !== it && x.cat === it.cat && x.rarity === it.rarity) ? '⚗️ この2つでは素材と同じアイテムしか出ないため練成できない' : '⚗️ 同じ種類・同じレアリティの素材がもう1つ必要', 'warn'); return; }
            G.sfx.ui('click'); sel.push(it); syncSelection(); return;
          }
          if (sel.length === 1) {
            const first = sel[0];
            if (it.cat !== first.cat || it.rarity !== first.rarity) {
              G.sfx.ui('deny');
              G.ui.toast(`⚗️ 1つ目と同じ【${G.RARITY[first.rarity].name}・${ALCH_CATS[first.cat].short}】しか選べない`, 'warn');
              return;
            }
            if (alchDead(first, it)) { G.sfx.ui('deny'); G.ui.toast('⚗️ この2つでは素材と同じアイテムしか出ないため練成できない', 'warn'); return; }
            G.sfx.ui('click'); sel.push(it); syncSelection();
          }
        };
      });
      if (resetScroll) invEl.scrollTop = 0;
      syncSelection();
    };

    renderGrid(false);
    if (keepState && keepState.scrollTop) invEl.scrollTop = keepState.scrollTop;
  };
  AR.runEvent = function (it) { if (!(AR.talkGate && AR.talkGate(it))) AR.talk(it); };
  AR.talk = function (it) {
    AR._alchIt = it;
    const ev = it.ev, shared = AR.isFolk(it) && AR.shared();
    if (ev.raise && G.NuShop) return ev.raise(() => { if (it.model && it.model.act) it.model.act('deal'); });
    const opts = ev.opts();
    const choices = opts.map((o) => ({ icon: o.icon, label: o.label, sub: o.sub || '', pay: o.pay, get: o.get, disabled: o.disabled, nums: o.nums, brief: o.brief, terms: o.terms, once: o.once, onPick: () => {
      if (o.disabled) { G.sfx.ui('error'); return; }
      if (!ev.repeat) it.used = true;
      if (ev.repeat && it.model && it.model.act) it.model.act('deal');
      const c0 = GM.run.coins, res = o.run() || {}, done = (r) => { if (shared) { it.used = !!r; AR.onDeal(it, o, r); } };
      G.sfx.ui('select');
      if (res.offer || res.boon || (res.sub && GM.run.coins < c0)) GM.boonSoon(); // (paid for, and what it brings chosen in a moment)
      if (!res.sub) done(res); else if (shared) it.used = false; // (what is asked next can still undo it: settled then)
      // keep the dialog open for repeat purchases (no mouse-lock round trip)
      if (res.reopen) { GM._keepModal = true; setTimeout(() => AR.runEvent(it), 0); }
      if (res.sub) { GM._keepModal = true; setTimeout(() => res.sub(() => AR.runEvent(it), done), 0); } // a sub-menu of this dialog; its back button reopens the dialog
      if (res.offer) setTimeout(() => GM.offerPaid(res.offer, () => setTimeout(() => { if (!G.player.dead && G.world && G.world.interactables.includes(it)) AR.runEvent(it); }, 120)), 60);
      if (res.boon) setTimeout(() => GM.offerPaid(res.boon), 50);
    } }));
    // (a one-off meeting offers leaving as one of its choices; a counter you come back to - a shop, the bank, the stele - is left by
    // its cancel button alone)
    if (!ev.repeat) choices.push({ icon: '🚶', label: '立ち去る', sub: '何もしない', out: true, onPick: () => {} });
    GM.modal(`${ev.icon} ${ev.npc}`, ev.text.replace(/\n/g, '<br>'), choices, { coins: !!ev.repeat, pick: !ev.repeat || !!ev.pick, note: AR.folkLeft && shared ? AR.folkLeft() : '' });
  };

  // ---------------- shrine / forge ----------------
  AR.setupShrine = function () {
    const w = G.world;
    w.interactables.push({ type: 'shrine', pos: w.altarPos.clone(), used: false });
    w.lightSources.push({ pos: w.altarPos.clone().add(V(0, 1.5, 0)), color: '#80ffe0', intensity: 10, range: 10, flame: 0, emit: false, ph: 0, prio: 3, steady: true });
  };
  // (祈る: the HP full again - the one place on the road that mends, a rest room met from the third area on, once; the flask is not filled.
  // The prayer lifts every curse held as well: it was a choice of its own that took the place of the prayer, and nobody took it)
  // what the offerings hold and how often each (of 100), and how often there are two of them
  AR.SHRINE_GIFT = { pool: [['h_brew', 40], ['h_snake', 30], ['h_dragon', 15], ['h_medkit', 15]], two: 0.25 };
  function shrineGift() {
    const K = G.Medkit, pool = AR.SHRINE_GIFT.pool.filter((q) => q[0] !== K.ID || K.count() < K.MAX);
    let r = Math.random() * pool.reduce((a, q) => a + q[1], 0), id = pool[0][0];
    for (const q of pool) { r -= q[1]; if (r < 0) { id = q[0]; break; } }
    if (id === K.ID) { K.take(); return; }
    const d = G.ITEM_BY_ID[id];
    if (P.addItem(id, 1)) { G.ui.toast(`${d.icon} ${d.name} を入手`, 'good'); G.ui.gain(d); }
  }
  AR.useShrine = function (it) {
    const cs = AR.curses();
    const opts = [{ icon: '🙏', label: '祈る', sub: 'HPを全回復 ＋ 装備中の武器と防具の耐久を全回復 ＋ ' + (cs.length ? `呪いを全て解く（${cs.map((id) => G.BUFF_BY_ID[id].name).join('・')}） ＋ ` : '') + 'スキル・アルティメット／グラップル／防御の強化を1つ選ぶ', get: ['HPを全回復', '装備中の武器と防具の耐久を全回復', cs.length ? `呪いを全て解く（${cs.map((id) => G.BUFF_BY_ID[id].name).join('・')}）` : '', 'スキル・アルティメット／グラップル／防御の強化を1つ選ぶ'], onPick: () => { it.used = true; AR.clearCurses(); /* (first: a curse may hold the max HP down) */ P.hp = P.stats.maxHp; G.ui.healFlash(); G.Inv.repair(P, 'equip', 1); G.Dur.mendHeld(); G.sfx.bell(); GM.boonSoon(); setTimeout(() => { AR.shrineOffer = true; GM.offerBuffs(false, { filter: (b) => G.isTech(b) || b.cat === 'defense' || b.shrine || (b.cat === 'mobility' && /グラップル|鉤/.test(b.desc + b.name)), title: 'BLESSING', sub: '祠の加護 — 1つを選べ', after: () => { AR.shrineOffer = false; } }); }, 50); } }];
    // (the offerings, in place of the prayer: one thing that mends, carried away - AR.SHRINE_GIFT, the kit left out of the draw when as
    // many as may be are carried - and one time in four a second, drawn anew)
    opts.push({ icon: '🍷', label: '供え物を持ち帰る', sub: '回復アイテム1個（25%で2個）', get: '回復アイテム1個（25%で2個）', onPick: () => { it.used = true; G.sfx.bell(); const n = Math.random() < AR.SHRINE_GIFT.two ? 2 : 1; for (let i = 0; i < n; i++) shrineGift(); G.ui.refreshItems(); } });
    opts.push({ icon: '🚶', label: '立ち去る', out: true, onPick: () => {} });
    GM.modal('⛩️ 祈りの祠', '静かな祠だ。選べるのは1つだけ。', opts, { pick: true });
  };
  AR.setupForge = function () {
    const w = G.world;
    const m = G.KeepFigs.model('forge', { yaw: 0, turn: 1.2 });
    m.group.position.copy(w.npcSpots[0]); w.group.add(m.group); AR.keeperCol(w, m);
    w.interactables.push({ type: 'anvil', pos: w.anvilPos.clone(), used: 0, model: m });
  };
  // skill levels (they were the forge's; the armour workshop no longer raises them): +1 for a chosen skill / ultimate / the pile
  // driver; the price follows that skill's own level
  AR.SKILL_BASE = 1500; // (the coins weapon upgrades took are gone: skill levels take more of them)
  AR.skillLvCost = (lv) => GM.price(AR.SKILL_BASE * Math.pow(1.25, lv));
  // the price of a skill's next level (s: one of P.skills, or 'pile' for the pile driver); null at the top level
  AR.skillUpCost = (s) => { const lv = s === 'pile' ? P.pileLevel() : (s && s.lv) || 0; return lv >= G.abilities.MAXLV ? null : AR.skillLvCost(lv); };
  // raise it by one, paid (i: the index in P.skills, or 'pile'); false when it is at the top or the coins are short. The room that
  // calls it shows its own sparks and sounds; icon: the one its toast carries (the room's own, ⚒️ when none is given); free: this one
  // costs nothing (the training hall's first, rooms3.js - the price itself is left as it is)
  AR.skillUp = function (i, icon, free) {
    const pile = i === 'pile', s = pile ? 'pile' : P.skills[i];
    if (!s) return false;
    const c0 = AR.skillUpCost(s), c = c0 == null ? null : free ? 0 : c0;
    if (c == null || GM.run.coins < c) return false;
    GM.run.coins -= c;
    const ic = icon || '⚒️';
    if (pile) { P.pileTome = (P.pileTome || 0) + 1; G.ui.toast(`${ic} パイルドライバー Lv${P.pileLevel() + 1}`, 'good'); } else { s.lv = (s.lv || 0) + 1; G.ui.toast(`${ic} ${s.def.name} Lv${s.lv + 1}`, 'good'); }
    return true;
  };
  // the armour workshop itself (forge.js): re-rolling armour enchantments, repairs
  AR.useForge = () => G.Forge.open();

  // ---------------- vault: some chests bite ----------------
  AR.setupVault = function () {
    const w = G.world;
    for (const it of w.interactables) if (it.type === 'chest' && GM.arng.next() < 0.3 + GM.area * 0.005) it.trap = true; // seeded: the same chests bite after a restart
  };
  AR.springTrap = function (it) {
    if (it.mesh) it.mesh.visible = false;
    const e = G.enemies.spawn(G.ENEMY_BY_ID.mimic_trap, G.Run.enemyLv(GM.area) + 1, it.pos.clone().setY(it.pos.y - 0.5), { elite: GM.area > 8 });
    e.state = 'chase'; e.stateT = 0; e.atkCd = 0.6;
    G.sfx.monster(it.pos, 'chitter', 0.8, 1.2); G.sfx.monster(it.pos, 'roar', 1.2, 0.7);
    G.ui.toast('📦 ミミックだ！', 'warn');
    P.addShake(0.3);
  };

  // ---------------- exit markers (the stacked-storey fields, where the slabs above hide the hanging sign, every gate of a room too low for it, a gate out of the main hall's sight, and the station, whose modules stand in front of its gates) ----------------
  // a small screen marker per open gate: icon, name, distance; at the edge of the screen when the gate is out of view
  const _em = new THREE.Vector3();
  AR.exitMarks = function (w) {
    const root = document.getElementById('worldui');
    const on = root && w.exits && GM.state === 'playing';
    for (const ex of w.exits || []) {
      let m = ex.mark;
      if (!on || !ex.open || !ex.type || !(w.strata || ex.lowSign || ex.door || w.biome === 'station')) { if (m) m.style.display = 'none'; continue; }
      if (!m) {
        m = ex.mark = document.createElement('div'); m.className = 'exit-mark';
        const T = AR.TYPES[ex.type]; m.style.setProperty('--c', typeof T.color === 'string' ? T.color : '#' + (+T.color).toString(16).padStart(6, '0'));
        m.innerHTML = `<span>${T.icon}</span><em>${T.name || ''}</em><b></b>`; root.appendChild(m);
        ex.markD = m.querySelector('b');
      }
      if (ex.door && P.pos.x < ex.door.x) _em.set(ex.door.x + 1, 2.2, ex.door.z); else _em.set(ex.x, 3.2, 0.5); // (from the hall, at the door that leads to it)
      _em.project(G.camera);
      const W = innerWidth, H = innerHeight;
      let sx = _em.x, sy = _em.y;
      if (_em.z > 1) { sx = -sx; sy = -sy; } // behind: mirror so it points the way round
      let out = _em.z > 1 || Math.abs(sx) > 0.9 || Math.abs(sy) > 0.85;
      if (out) { const k = Math.max(Math.abs(sx) / 0.9, Math.abs(sy) / 0.85, 0.001); sx /= k; sy /= k; if (_em.z > 1) sy = Math.max(sy, 0.85) * 1; }
      let px = (sx * 0.5 + 0.5) * W, py = (-sy * 0.5 + 0.5) * H;
      if (G.ui.markClamp) { const c = G.ui.markClamp(px, py, 38, 30, m); px = c[0]; py = c[1]; out = out || c[2]; } // (clear of the HUD's columns, the buttons and the other marks)
      m.style.display = ''; m.style.left = Math.round(px) + 'px'; m.style.top = Math.round(py) + 'px';
      m.classList.toggle('edge', out);
      const d = Math.round(Math.hypot(P.pos.x - ex.x, P.pos.z - 0.5, (P.pos.y - 1.5)));
      if (ex.markDv !== d) { ex.markDv = d; ex.markD.textContent = d + 'm'; }
    }
  };

  // ---------------- paid for and not chosen from yet ----------------
  // A brew (GM.run.alch), a re-roll's three candidates (GM.run.rrl, forge.js) and the skill in the peddler's box (GM.run.bx, above) stand in
  // the book of the run till one is chosen. The screen gone without that - the page closed on it and the run taken up again, a line cut, the
  // others gone on through the gate - it comes up again by itself, once nothing is fought here
  let owedT = 0, owedSaid = 0;
  function owedTick(dt) {
    const r = GM.run, due = r && (r.alch || r.rrl || r.bx);
    // (a boon owed comes first; so do a bout, and the hall)
    const boon = GM.rewardPending || (GM._boonUp && GM._boonUp.run === r) || GM._boonDue > performance.now();
    if (!due || r.lobby || GM.bout || boon || GM.state !== 'playing' || GM.transitioning || P.dead || performance.now() < (G.ui.bannerHold || 0)) { owedT = 0; return; }
    if ((owedT += dt) < 1.2) return;
    if (!GM.areaCleared) { if (owedSaid !== GM.area) { owedSaid = GM.area; G.ui.toastSmall(r.alch ? '⚗️ 練成結果はエリアクリア後に選択' : r.rrl ? '✦ リロールの候補はエリアクリア後に選択' : '🎁 箱のスキルはエリアクリア後に選択'); } return; }
    if (GM.stage === 'event' && G.enemies.aliveCount() > 0) return; // (the old man's ambush)
    owedT = 0;
    if (r.alch) alchBack(r.alch); else if (!(r.rrl && G.Forge.again(r.rrl)) && r.bx) boxShow(r.bx);
  }

  // ---------------- per-frame ----------------
  AR.update = function (dt) {
    AR.updateTrial(dt); owedTick(dt);
    const w = G.world; G.KeepFigs.tick(dt);
    for (const it of w.interactables) {
      if (it.model && it.model.animate) it.model.animate({ walk: 0, mv: 0, atk: 0, wind: Math.max(0, Math.sin(GM.time * 0.9)) * 0.25, flinch: 0, t: GM.time });
      if (it.model && it.type === 'npc') { const to = P.pos.clone().sub(it.model.group.position); if (!it.model.turns) it.model.group.rotation.y = Math.atan2(to.x, to.z); if (it.model.group.visible && (it.model.leave ? it.model.leave(it.used, GM.time) : it.used)) { it.model.group.visible = false; AR.keeperCol(G.world, it.model, true); G.fx.smoke(it.pos, 12, 1, 0x4a3a5a, 0.6, 1.2); } }
    }
    for (const ex of w.exits || []) if (ex.label) { const dy = Math.sin(GM.time * 1.5 + ex.idx) * 0.12; ex.label.position.y = (ex.labelY || 10.4) + dy; if (ex.signRoom) AR.signOut(ex.signRoom, G.camera, ex.label); if (ex.doorLabel) { ex.doorLabel.position.y = ex.door.y + dy * 0.5; ex.doorLabel.visible = P.pos.x < ex.door.x; if (ex.door.room) AR.signOut(ex.door.room, G.camera, ex.doorLabel); } }
    AR.exitMarks(w);
    if (GM.ambushReward && G.enemies.aliveCount() === 0) { GM.ambushReward = false; GM.spawnChestNear(1, undefined, true); G.ui.toast('👑 待ち伏せを退けた！ 宝箱が残された', 'good'); }
  };
})();
