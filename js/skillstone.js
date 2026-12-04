'use strict';
// 刻石 (skill stones): a skill cut into a small slab of dark stone, its sign and its name laid in with old gold. The two ways to a skill
// that cost no coin both give one: the shrine of trial's iron stand holds them (shrine.js), and a foe that used a skill drops it where
// it fell (foeskill.js). A stone is told apart from the shop's scrolls and the 秘伝の書 at a glance: it stands upright, half a hand sunk
// in the floor, leaning back a little, the gold of its sign catching the light.
// Taken up, it is read: lifted toward you, the gold warms, and it falls to dust as what is cut in it passes to you. The skill goes into
// a free slot; with none free, which one to give up is asked (as the shop asks), and the stone is left where it stood if none is.
// A skill you already have: that skill's level goes up by one instead (a co-op player can be given one they have).
// Each player's stones are their own: in co-op each screen drops its own where a skilled foe fell (as each screen opens its own body),
// and the shrine's are shared out by the host (shrine.js). Another's are shown faint, with their name, and cannot be taken.
(function () {
  const SS = (G.SkillStone = {});
  const V3 = THREE.Vector3;
  const V = (x, y, z) => new V3(x, y, z);
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ------------------------------------------------ sizes (m)
  // the slab: its width, the height of its straight sides, the arch on top (a half circle as wide as the slab), its thickness
  const SW = 0.3, SH = 0.3, SR = SW / 2, SD = 0.075, STOT = SH + SR;
  const TW = 256, TH = Math.round(TW * STOT / SW);   // (the face's picture: 256 x 384)

  // ------------------------------------------------ the face of a stone (one set of pictures for each skill)
  const FACE = new Map();
  const muted = (hex, k) => { const c = new THREE.Color(hex), g = new THREE.Color(0x6a5a40); return '#' + c.lerp(g, k).getHexString(); };
  // the skill's sign drawn alone (an emoji or one of the game's own drawn icons), to be read for its light and dark only
  function iconCanvas(icon, S) {
    const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = (S * 0.8) + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    const key = G.Icons && G.Icons.split ? G.Icons.split(String(icon)).find((q) => typeof q !== 'string') : null;
    if (key) G.Icons.drawIcon(g, key.key, S * 0.06, S * 0.06, S * 0.88); else g.fillText(String(icon), S / 2, S / 2 + S * 0.05);
    return c;
  }
  // the outline of the slab's face on the picture (the arch, the sides, the foot), inset by m pixels
  function facePath(g, m) {
    const r = TW / 2 - m, cy = TW / 2;
    g.beginPath(); g.moveTo(m, TH - m); g.lineTo(m, cy); g.arc(TW / 2, cy, r, Math.PI, 0); g.lineTo(TW - m, TH - m); g.closePath();
  }
  function face(id) {
    if (FACE.has(id)) return FACE.get(id);
    const def = G.SKILL_BY_ID[id] || { icon: '?', name: id, rarity: 'common' };
    const N = G.Tex.pn;
    const mk = () => { const c = document.createElement('canvas'); c.width = TW; c.height = TH; return c; };
    const col = mk(), bump = mk(), mr = mk(), glow = mk();
    const gc = col.getContext('2d'), gb = bump.getContext('2d'), gm = mr.getContext('2d'), gg = glow.getContext('2d');
    // the stone: a dark, close-grained rock, mottled, pitted, its edges worn paler; the bump: its grain
    {
      const im = gc.createImageData(TW, TH), d = im.data, ib = gb.createImageData(TW, TH), db = ib.data;
      for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
        const u = x / TW * 3, v = y / TW * 3;
        let k = 0.82 + 0.26 * N.fb(u * 1.3, v * 1.3, 301, 4);
        k *= 0.94 + 0.1 * N.fb(u * 7, v * 7, 302, 3);
        const pit = N.vn(u * 34, v * 34, 303); if (pit > 0.8) k *= 1 - (pit - 0.8) * 1.6;
        const vein = Math.abs(N.fb(u * 2.2 + 9, v * 0.9, 304, 4) - 0.5); if (vein < 0.018) k *= 1.1;
        const i = (y * TW + x) * 4;
        d[i] = 74 * k; d[i + 1] = 69 * k; d[i + 2] = 63 * k; d[i + 3] = 255;
        const b = 128 + (k - 0.95) * 160 - (pit > 0.8 ? (pit - 0.8) * 300 : 0);
        db[i] = db[i + 1] = db[i + 2] = clamp(b, 0, 255); db[i + 3] = 255;
      }
      gc.putImageData(im, 0, 0); gb.putImageData(ib, 0, 0);
    }
    gm.fillStyle = 'rgb(0,232,0)'; gm.fillRect(0, 0, TW, TH);   // (G: rough stone; B: no metal)
    gg.fillStyle = '#000'; gg.fillRect(0, 0, TW, TH);
    // the cut panel: a border groove a little in from the edge, its lower lip lit, its upper in shadow
    gc.lineJoin = gb.lineJoin = 'round';
    facePath(gb, 15); gb.strokeStyle = 'rgb(40,40,40)'; gb.lineWidth = 6; gb.stroke();
    facePath(gc, 15); gc.strokeStyle = 'rgba(18,15,12,0.75)'; gc.lineWidth = 5; gc.stroke();
    gc.save(); gc.translate(1.5, 1.5); facePath(gc, 15); gc.strokeStyle = 'rgba(150,140,120,0.25)'; gc.lineWidth = 1.5; gc.stroke(); gc.restore();
    // (inside the groove the panel is a hair lower and smoother)
    facePath(gb, 20); gb.fillStyle = 'rgba(100,100,100,0.35)'; gb.fill();
    // the gold: worn old gold, darker in its hollows, rubbed bright on its raised parts, with the dirt of years in the cuts
    const gold = (x, y, l) => { const w = 0.75 + 0.35 * N.fb(x / 22, y / 22, 311, 3); return [clamp((96 + 120 * l) * w, 0, 255), clamp((74 + 96 * l) * w, 0, 255), clamp((38 + 50 * l) * w, 0, 255)]; };
    // lay a mask (alpha + light of what is drawn) in as gold: a cut shadow below-right, the gold, a lit edge above-left; the bump raised
    // where it lies, the metal map metal there, the glow map its shape (the light it is given on the stand)
    const inlay = (src, ox, oy) => {
      const sw = src.width, sh = src.height, sd = src.getContext('2d').getImageData(0, 0, sw, sh).data;
      const im = gc.getImageData(ox - 2, oy - 2, sw + 4, sh + 4), d = im.data, W2 = sw + 4;
      const ib = gb.getImageData(ox - 2, oy - 2, sw + 4, sh + 4), db = ib.data;
      const imr = gm.getImageData(ox - 2, oy - 2, sw + 4, sh + 4), dm = imr.data;
      const ig = gg.getImageData(ox - 2, oy - 2, sw + 4, sh + 4), dg = ig.data;
      const A = (x, y) => (x < 0 || y < 0 || x >= sw || y >= sh ? 0 : sd[(y * sw + x) * 4 + 3] / 255);
      for (let y = -2; y < sh + 2; y++) for (let x = -2; x < sw + 2; x++) {
        const i = ((y + 2) * W2 + (x + 2)) * 4, a = A(x, y);
        const sh0 = A(x - 2, y - 2), sh1 = A(x + 1, y + 1);
        if (a < 0.5 && sh0 > 0.5) { d[i] *= 0.45; d[i + 1] *= 0.45; d[i + 2] *= 0.45; db[i] = db[i + 1] = db[i + 2] = Math.max(0, db[i] - 60); }   // (the cut's shadow)
        if (a <= 0.02) continue;
        const si = (y * sw + x) * 4, lum = (sd[si] * 0.3 + sd[si + 1] * 0.55 + sd[si + 2] * 0.15) / 255;
        const edge = a > 0.5 && sh1 < 0.5 ? 1 : 0;
        const [r, gr, b] = gold(x + ox, y + oy, clamp(0.35 + lum * 0.75 + edge * 0.3, 0, 1.3));
        d[i] = d[i] * (1 - a) + r * a; d[i + 1] = d[i + 1] * (1 - a) + gr * a; d[i + 2] = d[i + 2] * (1 - a) + b * a;
        db[i] = db[i + 1] = db[i + 2] = clamp(db[i] * (1 - a) + (150 + lum * 60) * a, 0, 255);
        dm[i + 1] = dm[i + 1] * (1 - a) + 105 * a; dm[i + 2] = 215 * a;
        dg[i] = dg[i + 1] = dg[i + 2] = clamp(255 * a * (0.45 + 0.55 * lum), 0, 255);
      }
      gc.putImageData(im, ox - 2, oy - 2); gb.putImageData(ib, ox - 2, oy - 2); gm.putImageData(imr, ox - 2, oy - 2); gg.putImageData(ig, ox - 2, oy - 2);
    };
    // the sign, large in the arch
    const IS = 132; inlay(iconCanvas(def.icon, IS), Math.round(TW / 2 - IS / 2), 58);
    // the name, cut under it (shrunk to fit)
    {
      const c = document.createElement('canvas'); c.width = TW - 44; c.height = 46; const g = c.getContext('2d');
      let fs = 34; g.textAlign = 'center'; g.textBaseline = 'middle';
      do { g.font = `700 ${fs}px "Noto Serif JP","Noto Sans JP",serif`; if (g.measureText(def.name).width <= c.width - 8) break; fs -= 2; } while (fs > 16);
      g.fillStyle = '#d0d0d0'; g.fillText(def.name, c.width / 2, c.height / 2 + 1);
      inlay(c, 22, 222);
    }
    // the grade: a short rule under the name, a lozenge at its middle in the grade's colour (held down: an old enamel, not a glow)
    {
      const c = document.createElement('canvas'); c.width = 150; c.height = 16; const g = c.getContext('2d');
      g.fillStyle = '#bbb'; g.fillRect(4, 7, 52, 2); g.fillRect(94, 7, 52, 2);
      g.beginPath(); g.moveTo(75, 1); g.lineTo(87, 8); g.lineTo(75, 15); g.lineTo(63, 8); g.closePath(); g.fill();
      inlay(c, TW / 2 - 75, 280);
      const rc = muted(G.RARITY[def.rarity] ? G.RARITY[def.rarity].color : '#aaa', 0.35);
      gc.fillStyle = rc; gc.beginPath(); gc.moveTo(TW / 2, 283); gc.lineTo(TW / 2 + 9, 288); gc.lineTo(TW / 2, 293); gc.lineTo(TW / 2 - 9, 288); gc.closePath(); gc.fill();
      gm.fillStyle = 'rgb(0,80,40)'; gm.beginPath(); gm.moveTo(TW / 2, 283); gm.lineTo(TW / 2 + 9, 288); gm.lineTo(TW / 2, 293); gm.lineTo(TW / 2 - 9, 288); gm.closePath(); gm.fill();
    }
    // (the foot of the face: chipped and darker where it stood in the earth)
    { const gr = gc.createLinearGradient(0, TH - 70, 0, TH); gr.addColorStop(0, 'rgba(20,16,12,0)'); gr.addColorStop(1, 'rgba(20,16,12,0.55)'); gc.fillStyle = gr; gc.fillRect(0, TH - 70, TW, 70); }
    const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    const f = { map: tex(col, true), bump: tex(bump), mr: tex(mr), glow: tex(glow, true), def };
    FACE.set(id, f);
    return f;
  }

  // ------------------------------------------------ the slab
  let GEO = null, SIDE = null;
  function geo() {
    if (GEO) return GEO;
    const s = new THREE.Shape();
    s.moveTo(-SW / 2, 0); s.lineTo(SW / 2, 0); s.lineTo(SW / 2, SH); s.absarc(0, SH, SR, 0, Math.PI, false); s.lineTo(-SW / 2, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: SD, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 18 });
    g.translate(0, 0, -SD / 2);
    // (each corner a little knocked: the slab is old)
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 61 + y * 37) * Math.cos(y * 53 - z * 29);
      p.setXYZ(i, x + n * 0.003, y + n * 0.002, z + n * 0.002);
    }
    g.computeVertexNormals();
    // the face's picture on the front, laid by where each point is on the face; the back and the sides take a plain corner of it
    const uv = g.attributes.uv, nr = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const nz = nr.getZ(i), x = p.getX(i), y = p.getY(i);
      if (nz > 0.6) uv.setXY(i, clamp((x + SW / 2) / SW, 0, 1), clamp(y / STOT, 0, 1));
      else uv.setXY(i, 0.02 + ((x + SW) * 0.05 + p.getZ(i) * 0.3) % 0.05, 0.02 + (y * 0.12) % 0.04);
    }
    GEO = g;
    return g;
  }
  // stone, gold, light: one material per skill (shared by every stone of it)
  const MATS = new Map();
  function mat(id) {
    if (MATS.has(id)) return MATS.get(id);
    const f = face(id);
    const m = new THREE.MeshStandardMaterial({ map: f.map, bumpMap: f.bump, bumpScale: 1.6, roughnessMap: f.mr, metalnessMap: f.mr, roughness: 1, metalness: 1, emissive: 0xffc98a, emissiveMap: f.glow, emissiveIntensity: 0.12 });
    m.envMapIntensity = 1.8;
    MATS.set(id, m);
    return m;
  }
  // a stone of this skill: its foot at the origin, its face to +z
  SS.mesh = function (id, o) {
    o = o || {};
    const g = new THREE.Group(), m = new THREE.Mesh(geo(), o.mat || mat(id));
    m.castShadow = true; m.receiveShadow = true;
    g.add(m); g.userData.slab = m;
    return g;
  };
  SS.mat = mat;
  SS.face = face;
  SS.size = { w: SW, h: STOT, d: SD };

  // ------------------------------------------------ learning what is cut in a stone
  // done(taken): told whether it was taken (a choice of slot can be turned down: then the stone stays)
  SS.learn = function (id, done, o) {
    o = o || {};
    const P = G.player, GM = G.game, def = G.SKILL_BY_ID[id];
    if (!def) { if (done) done(false); return; }
    const finish = (slot, up) => {
      SS._ask = null;
      G.ui.itemCard(def, up ? `[${G.input.skillKey(slot)}] Lv+1` : `[${G.input.skillKey(slot)}] ${o.src === 'foe' ? '奪ったスキル' : '試練で得たスキル'}`);
      if (G.ui.buildAbilityRow) G.ui.buildAbilityRow();
      G.ui.refreshWeapon(); G.ui.refreshItems();
      G.save.mark('items', id);
      if (GM.run) GM.run.stonesTaken = (GM.run.stonesTaken || 0) + 1;
      if (G.sfx.stone) G.sfx.stone('learn');
      if (done) done(true);
    };
    const have = P.skills.findIndex((s, i) => i > 0 && s && s.id === id);
    if (have > 0) {
      const s = P.skills[have], A = G.abilities;
      if ((s.lv || 0) < A.MAXLV) { s.lv = (s.lv || 0) + 1; s.maxCd = A.cdOf(s); G.ui.toast(`${def.icon} ${def.name} は覚えている — Lv+1`, 'good'); }
      else G.ui.toast(`${def.icon} ${def.name} はもう極めている`, 'good');
      finish(have, true);
      return;
    }
    const free = P.freeSkill();
    if (free) { P.skills[free] = G.abilities.makeSlot(id); finish(free, false); return; }
    // (no free slot: which one to give up, as the shop asks; turned down, nothing is lost and the stone stays)
    GM.modal('交換するスキルスロットを選択', `${def.icon} <b>${def.name}</b> を覚えるスロットを選んでください（${G.input.skillKey(0)}はアルティメット専用）。選ばずに閉じると、刻石はその場に残ります。`,
      P.skills.map((s, i) => [s, i]).filter(([s, i]) => i > 0 && s).map(([s, i]) => ({ icon: s.def.icon, label: G.input.skillKey(i) + ': ' + s.def.name + ' ' + G.abilities.lvText(s), sub: G.Pawn ? G.Pawn.tradeText(s) : '交換すると失われます', onPick: () => { if (G.Pawn) G.Pawn.tradeIn(s); P.skills[i] = G.abilities.makeSlot(id); finish(i, false); } })));
    // (closing the choice without a pick: GM.resume runs; the stone is put back by the caller's watch below)
    SS._ask = { id, done, t: performance.now() };
  };

  // ------------------------------------------------ stones lying in the world
  SS.list = [];     // (yours: { id, pos, g, ... })
  SS.ghosts = [];   // (co-op: the others')
  let world = null;
  // co-op is told of the ones you have and take (sync.js); the slot of this player among the players
  SS.onTake = null;
  const shaftMat = () => new THREE.MeshBasicMaterial({ map: G.Tex.spr.soft, color: 0xb89a68, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  // What makes a stone seen from across an area (as the chests' and the 秘伝の書's are): a shaft of dusty light standing over it (a
  // sheet turned to the eye), a ring cut in old gold on the floor round it turning slowly, its grade's colour (taken down toward old
  // gold) in both and in a thin edge of light round the slab, breathing. Each its own material (their strength is the stone's own)
  let BTX = null;
  function beamTex() {
    if (BTX) return BTX;
    const N = G.Tex.pn, W = 64, H = 256;
    const sh = document.createElement('canvas'); sh.width = W; sh.height = H; const g = sh.getContext('2d'), im = g.createImageData(W, H), d = im.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / (W - 1), up = 1 - y / (H - 1);
      const across = Math.pow(Math.max(0, 1 - Math.abs(u - 0.5) * 2), 1.8);
      const along = Math.pow(1 - up, 1.6) * Math.min(1, up * 14 + 0.15);
      const streak = 0.75 + 0.35 * N.fb(u * 9, up * 1.2, 811, 3);
      const k = Math.max(0, Math.min(1, across * along * streak));
      const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = k * 255;
    }
    g.putImageData(im, 0, 0);
    const S = 256, rc = document.createElement('canvas'); rc.width = rc.height = S; const q = rc.getContext('2d');
    q.translate(S / 2, S / 2);
    // (a ring of light with a cut line in it, four short notches across it, a soft glow inside fading to the stone)
    const gr = q.createRadialGradient(0, 0, S * 0.18, 0, 0, S * 0.46); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.9, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.96, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    q.fillStyle = gr; q.beginPath(); q.arc(0, 0, S * 0.46, 0, Math.PI * 2); q.fill();
    q.strokeStyle = 'rgba(255,255,255,0.9)'; q.lineWidth = 3; q.beginPath(); q.arc(0, 0, S * 0.36, 0, Math.PI * 2); q.stroke();
    q.lineWidth = 5; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.3; q.beginPath(); q.moveTo(Math.cos(a) * S * 0.33, Math.sin(a) * S * 0.33); q.lineTo(Math.cos(a) * S * 0.45, Math.sin(a) * S * 0.45); q.stroke(); }
    const tx = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    BTX = { beam: tx(sh), ring: tx(rc) };
    return BTX;
  }
  // the grade's colour for the light: its hue kept, taken down toward old gold
  function gradeCol(id) {
    const def = G.SKILL_BY_ID[id], c = new THREE.Color(G.RARITY[def && def.rarity] ? G.RARITY[def.rarity].color : '#c8a060');
    const out = G.fx && G.fx.tone ? G.fx.tone(c.getHex()) : c;
    return out.lerp(new THREE.Color(0xc89a58), 0.4);
  }
  let RIMG = null, BEAMG = null, RINGG = null;
  function markGeo() {
    if (!RIMG) { RIMG = geo().clone(); RIMG.translate(0, -STOT / 2, 0); BEAMG = new THREE.PlaneGeometry(1.2, 6); BEAMG.translate(0, 3, 0); RINGG = new THREE.PlaneGeometry(1.5, 1.5); RINGG.rotateX(-Math.PI / 2); }
    return { rim: RIMG, beam: BEAMG, ring: RINGG };
  }
  function marks(t, id, root, w, pos) {
    const T = beamTex(), Gm = markGeo(), col = gradeCol(id);
    const add = { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false };
    const fx = new THREE.Group(); fx.position.copy(pos);
    const beam = new THREE.Mesh(Gm.beam, new THREE.MeshBasicMaterial(Object.assign({ map: T.beam, color: col.clone().lerp(new THREE.Color(0xd8c090), 0.45), side: THREE.DoubleSide }, add)));
    beam.renderOrder = 4; fx.add(beam);
    const ring = new THREE.Mesh(Gm.ring, new THREE.MeshBasicMaterial(Object.assign({ map: T.ring, color: col, polygonOffset: true, polygonOffsetFactor: -3 }, add)));
    ring.position.y = 0.03; if (t.shrine) ring.scale.setScalar(0.62); fx.add(ring);
    w.group.add(fx);
    const rim = new THREE.Mesh(Gm.rim, new THREE.MeshBasicMaterial(Object.assign({ color: col, side: THREE.BackSide }, add)));
    rim.position.set(0, STOT / 2, 0); rim.scale.set(1.12, 1.08, 1.6); rim.renderOrder = 3;
    t.g.add(rim);
    t.mk = { fx, beam, ring, rim };
    void root;
  }
  // their strength (k: 0 to 1) this frame, breathing
  function markTick(t, k, time) {
    const M = t.mk; if (!M) return;
    const br = 0.82 + 0.18 * Math.sin(time * 1.6 + t.pos.x * 3);
    M.beam.material.opacity = 0.34 * k * br; M.ring.material.opacity = 0.55 * k * br; M.rim.material.opacity = 0.32 * k * (0.7 + 0.3 * Math.sin(time * 2.3 + t.pos.z));
    M.ring.rotation.y = time * 0.25;
    if (G.camera) M.beam.rotation.y = Math.atan2(G.camera.position.x - t.pos.x, G.camera.position.z - t.pos.z);
    M.fx.visible = M.rim.visible = k > 0.005;
  }
  // a stone standing in the floor: its foot sunk a few cm, leaning back, turned by where it is; a little warm light on the floor
  // before it and a small lamp of the world's light pool. o: { ghost, name, col, fall (from that height, toppling as it comes), src,
  // shrine (on the stand: no lamp of its own, no floor light), yaw }
  SS.place = function (id, pos, o) {
    o = o || {};
    const w = G.world; if (!w) return null;
    const g = SS.mesh(id, o.ghost ? { mat: ghostMat(id) } : null);
    const root = new THREE.Group(); root.position.copy(pos);
    root.rotation.y = o.yaw !== undefined ? o.yaw : Math.atan2(G.player.pos.x - pos.x, G.player.pos.z - pos.z) + (Math.random() - 0.5) * 0.5;
    const lean = new THREE.Group(); lean.add(g); root.add(lean);
    g.position.y = -0.035; lean.rotation.x = o.shrine ? -0.08 : -0.2;
    const t = { id, pos: pos.clone(), root, lean, g, ghost: !!o.ghost, owner: o.owner, name: o.name, src: o.src || 'foe', shrine: !!o.shrine, fall: o.fall || 0, ft: 0, landed: !o.fall, born: G.game.time, glow: 0 };
    if (!t.ghost && !t.shrine) {
      const pool = new THREE.Mesh(new THREE.CircleGeometry(0.7, 24), shaftMat()); pool.rotation.x = -Math.PI / 2; pool.position.set(pos.x, pos.y + 0.025, pos.z); w.group.add(pool); t.pool = pool;
      if (w.lightSources) { t.light = { pos: pos.clone().add(V(0, 0.6, 0)), color: '#d6b57c', intensity: 0, range: 3.6, flame: 0, emit: false, ph: 0, prio: 1.2, steady: true }; w.lightSources.push(t.light); }
    }
    if (t.ghost) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64; const gx = c.getContext('2d');
      gx.font = '700 28px "Noto Sans JP", sans-serif'; gx.textAlign = 'center'; gx.textBaseline = 'middle'; gx.lineWidth = 6; gx.strokeStyle = 'rgba(0,0,0,.85)'; gx.strokeText(o.name || '', 128, 34); gx.fillStyle = o.col || '#e8d6b0'; gx.fillText(o.name || '', 128, 34);
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, opacity: 0.85 })); sp.scale.set(1.3, 0.33, 1); sp.position.y = 0.85; root.add(sp);
    }
    if (t.fall) { lean.position.y = t.fall; lean.rotation.set(0.9, 0, 0.6); }
    if (!t.ghost) marks(t, id, root, w, pos);
    w.group.add(root);
    (t.ghost ? SS.ghosts : SS.list).push(t);
    if (!t.ghost && !t.shrine) keep();
    return t;
  };
  // made before the first one is needed (warmup.js): a stone, its floor light, a faint one, the sign over a foe, the shrine's own things
  SS.warm = function (r) {
    try {
      if (!r || !G.scene || !G.camera) return;
      const id = (G.SKILLS.find((d) => d.rarity === 'rare') || G.SKILLS[0]).id;
      const g = new THREE.Group(); g.position.set(0, -50, 0);
      g.add(SS.mesh(id));
      const gm = SS.mesh(id, { mat: ghostMat(id) }); gm.position.x = 1; g.add(gm);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(0.7, 24), shaftMat()); pool.rotation.x = -Math.PI / 2; g.add(pool);
      g.add(markSample());
      if (G.FoeSkill && G.FoeSkill.warmObj) g.add(G.FoeSkill.warmObj(id));
      if (G.Shrine && G.Shrine.warmObj) g.add(G.Shrine.warmObj());
      G.scene.add(g);
      try { r.compile(G.scene, G.camera); } catch (e) { /* made at the first sight */ }
      G.scene.remove(g);
      pool.geometry.dispose(); pool.material.dispose();
    } catch (e) { console.warn('stone warm', e); }
  };
  // the same samples for the late kit of each area (warmup.js): made there under the area's own lights (made at boot, under the
  // title's, the first stone of an area was made again); built once, parked with the kit again each area
  let kitG = null;
  SS.kitObj = function () {
    if (!kitG) {
      const id = (G.SKILLS.find((d) => d.rarity === 'rare') || G.SKILLS[0]).id;
      kitG = new THREE.Group();
      kitG.add(SS.mesh(id));
      const gm = SS.mesh(id, { mat: ghostMat(id) }); gm.position.x = 1; kitG.add(gm);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(0.7, 24), shaftMat()); pool.rotation.x = -Math.PI / 2; kitG.add(pool);
      kitG.add(markSample());
      if (G.FoeSkill && G.FoeSkill.warmObj) kitG.add(G.FoeSkill.warmObj(id));
    }
    return kitG;
  };
  // (the marks of a stone, for warmup.js: a shaft, a ring, an edge, faint)
  function markSample() {
    const T = beamTex(), Gm = markGeo(), g = new THREE.Group(), add = { transparent: true, opacity: 0.01, blending: THREE.AdditiveBlending, depthWrite: false };
    g.add(new THREE.Mesh(Gm.beam, new THREE.MeshBasicMaterial(Object.assign({ map: T.beam, side: THREE.DoubleSide }, add))));
    g.add(new THREE.Mesh(Gm.ring, new THREE.MeshBasicMaterial(Object.assign({ map: T.ring, polygonOffset: true, polygonOffsetFactor: -3 }, add))));
    g.add(new THREE.Mesh(Gm.rim, new THREE.MeshBasicMaterial(Object.assign({ side: THREE.BackSide }, add))));
    return g;
  }
  const GHOST = new Map();
  function ghostMat(id) {
    if (GHOST.has(id)) return GHOST.get(id);
    const m = mat(id).clone(); m.transparent = true; m.opacity = 0.45; m.depthWrite = false; GHOST.set(id, m); return m;
  }
  function dispose(t) {
    if (t.root.parent) t.root.parent.remove(t.root);
    if (t.pool) { if (t.pool.parent) t.pool.parent.remove(t.pool); t.pool.geometry.dispose(); t.pool.material.dispose(); }
    if (t.light) { t.light.intensity = 0; t.light.range = 0; }
    if (t.mk) { if (t.mk.fx.parent) t.mk.fx.parent.remove(t.mk.fx); for (const m of [t.mk.beam, t.mk.ring, t.mk.rim]) m.material.dispose(); t.mk = null; }
    t.gone = true;
  }
  SS.remove = function (t) {
    dispose(t);
    for (const L of [SS.list, SS.ghosts]) { const i = L.indexOf(t); if (i >= 0) L.splice(i, 1); }
    keep();
  };
  SS.unghost = function (owner, id) {
    for (const t of SS.ghosts.slice()) if (t.owner === owner && (id === undefined || t.id === id)) SS.remove(t);
  };
  // (the ones lying loose, kept with the run: a run resumed in this area puts them back)
  function keep() {
    const GM = G.game; if (!GM.run) return;
    GM.run.stones = { a: GM.area, l: SS.list.filter((t) => !t.shrine && !t.gone).map((t) => [+t.pos.x.toFixed(2), +t.pos.y.toFixed(2), +t.pos.z.toFixed(2), t.id, t.src]) };
  }
  // a foe that used a skill fell: its stone drops out of it (foeskill.js)
  // It always lies on a floor you can walk to: never where the foe was in the air (a flyer shot down high in the shaft, over a pit,
  // over rock). From where it fell it drops the whole way down to that floor (to 14 m at most, and not through a roof over it).
  SS.drop = function (id, at) {
    const w = G.world; if (!w || !G.SKILL_BY_ID[id]) return null;
    // (a floor near it in height: the short drop it always had; else the floor below or the nearest walked one, from the real height)
    const p0 = SS.spot(at), p = p0 || SS.spot(at, true);
    const t = SS.place(id, p, { fall: p0 ? Math.max(0.6, Math.min(2.2, at.y - p.y + 0.9)) : SS.fallFrom(at, p), src: 'foe' });
    SS.announced = false;
    return t;
  };
  // how far it falls to p from at: from at's height when p is under it (or near), else a short drop; never from inside
  // the thing over p (a roof, a ledge above)
  SS.fallFrom = function (at, p) {
    const w = G.world, near = Math.hypot(at.x - p.x, at.z - p.z) < 6;
    let h = near ? at.y - p.y + 0.9 : 2.2;
    h = Math.max(0.6, Math.min(14, h));
    if (w && w.query) for (const c of w.query(p.x - 0.2, p.y + 0.5, p.z - 0.2, p.x + 0.2, p.y + h + 0.4, p.z + 0.2)) if (c.alive !== false && c.y0 > p.y + 0.5) h = Math.min(h, c.y0 - p.y - 0.4);
    return Math.max(0.6, h);
  };
  // the nearest floor to at a stone may stand on (walked, level, clear, not in a hazard or a gate), or null.
  // far: never null. When no floor is near at in height (a foe that fell high in the air), the floor under it at any depth, then the
  // walked floor nearest it anywhere in the area, then the floor you stand on
  SS.spot = function (at, far) {
    const w = G.world; if (!w || !w.nf) return far ? feet() : null;
    // i: the cell (its storey); lim: how far from at's height it may be
    const okAt = (x, z, i, lim) => {
      if (i < 0 || w.nb[i] || !(w.nf[i] > -50) || (w.reachMask && !w.reachMask[i])) return null;
      const f = w.nf[i]; if (Math.abs(f - at.y) > lim || f < (w.killY || -9) + 1) return null;
      for (const q of w.deepWater || []) if (x > q.x0 - 0.6 && x < q.x1 + 0.6 && z > q.z0 - 0.6 && z < q.z1 + 0.6) return null;
      for (const q of w.fields || []) if ((q.kind === 'lava' || q.kind === 'poison' || q.kind === 'vent') && x > q.x0 - 0.6 && x < q.x1 + 0.6 && z > q.z0 - 0.6 && z < q.z1 + 0.6) return null;
      const g = w.groundAt(V(x, f + 0.4, z), 0.05, 0.8); if (!(Math.abs(g - f) < 0.15)) return null;
      if (w.voidBelow && w.voidBelow(x, g + 0.2, z)) return null;
      if (!w.boxFree(x - 0.25, g + 0.08, z - 0.25, x + 0.25, g + 1.2, z + 0.25)) return null;
      for (const t of SS.list) if (Math.hypot(t.pos.x - x, t.pos.z - z) < 0.8) return null;
      return g;
    };
    const ring = (r0, r1, lim) => {
      for (let r = r0; r <= r1; r += 0.5) {
        const m = Math.max(1, Math.round(r * 5));
        for (let j = 0; j < m; j++) { const a = j / m * Math.PI * 2 + r, x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r, y = okAt(x, z, w.navIdx(x, z, at.y + 1.2), lim); if (y !== null) return V(x, y, z); }
      }
      return null;
    };
    const p = ring(0, 6, 4); if (p || !far) return p;
    // (under it, at any depth: the floor below at, then round it)
    const q = ring(0, 10, Infinity); if (q) return q;
    // (over a pit, over rock or ground no one walks: the walked floor nearest it, the nearer in height the better, any storey)
    const N = w.N, L = w.L || 1;
    const cand = [];
    for (let n = 0; n < N * L; n++) {
      const f = w.nf[n]; if (!(f > -50) || w.nb[n] || (w.reachMask && !w.reachMask[n])) continue;
      const j = n % N, x = (j % w.Wn) - w.xo + 0.5, z = Math.floor(j / w.Wn) - w.zo + 0.5;
      cand.push([Math.hypot(x - at.x, z - at.z) + Math.max(0, Math.abs(f - at.y) - 4) * 0.6, x, z, n]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < cand.length && k < 600; k++) { const c = cand[k], y = okAt(c[1], c[2], c[3], Infinity); if (y !== null) return V(c[1], y, c[2]); }
    return feet();
  };
  // p lies on the drawn floor of a walked cell
  SS.onFloor = function (p) {
    const w = G.world; if (!w || !w.nf) return true;
    const g = w.groundAt(V(p.x, p.y + 0.4, p.z), 0.05, 0.8); if (!(Math.abs(g - p.y) < 0.15)) return false;
    const i = w.navIdx(p.x, p.z, p.y + 0.5);
    return i >= 0 && !w.nb[i] && (!w.reachMask || !!w.reachMask[i]);
  };
  // the floor you stand on (the last way out: it is somewhere you are)
  function feet() {
    const P = G.player, w = G.world, p = P.pos.clone();
    if (w) { const g = w.groundAt(V(p.x, p.y + 0.4, p.z), 0.05, 3); if (g > -50) p.y = g; else if (w.nearestGround) { const n = w.nearestGround(p.x, p.y, p.z, 40); if (n) p.copy(n); } }
    return p;
  }

  // ------------------------------------------------ taking one up (game.js updateInteraction)
  SS.consider = function (consider) {
    if (SS.reading) return;
    for (const t of SS.list) if (t.landed && !t.gone && !t.locked) consider(t.pos.clone().setY(t.pos.y + 0.25), 0.55, { type: 'stone', t, prompt: SS.prompt }, 3.2);
    for (const t of SS.ghosts) if (t.landed) consider(t.pos.clone().setY(t.pos.y + 0.25), 0.45, { type: 'stone', t, prompt: SS.prompt }, 3.2);
    if (G.Shrine && G.Shrine.consider) G.Shrine.consider(consider);
  };
  const RN = (r) => (G.RARITY[r] ? G.RARITY[r].name : r);
  SS.prompt = function (best, I) {
    const t = best.t, def = G.SKILL_BY_ID[t.id], P = G.player;
    if (!def) return;
    const rc = G.ui.R(def.rarity);
    if (t.ghost) { G.ui.showInteract({ key: 'stg' + t.owner + t.id, icon: def.icon, name: `${t.name || '仲間'} の刻石 — ${def.name}`, rc, cat: '拾えるのは本人だけ', desc: def.desc, action: null }); return; }
    const own = P.skills.find((s, i) => i > 0 && s && s.id === t.id);
    const full = !P.freeSkill();
    const cat = `刻石 — スキル（${RN(def.rarity)}）${t.src === 'foe' ? '・魔物から奪った技' : '・試練の褒美'}`;
    const note = own ? `<br><small>覚えている技：拾うと Lv+1</small>` : full ? `<br><small>スロットが埋まっている：拾うと入れ替える技を選ぶ</small>` : '';
    G.ui.showInteract({ key: 'st' + t.id + (own ? 'o' : full ? 'f' : ''), icon: def.icon, name: def.name, rc, cat, desc: def.desc + note, action: '拾う' });
    if (I.hit('interact')) SS.take(t);
  };
  // read: the stone being read ({ t, at })
  SS.reading = null;
  SS.take = function (t) {
    const P = G.player, GM = G.game;
    if (SS.reading || !t || t.ghost || t.gone || t.locked || P.dead || GM.state !== 'playing') return false;
    G.ui.showInteract(null);
    if (G.sfx.stone) G.sfx.stone('lift', t.pos);
    t.locked = true;
    SS.learn(t.id, (ok) => {
      t.locked = false;
      if (!ok) return;
      SS.reading = { t, at: 0, from: t.root.position.clone(), q0: t.root.quaternion.clone(), l0: t.lean.rotation.x };
      const q = [+t.pos.x.toFixed(2), +t.pos.y.toFixed(2), +t.pos.z.toFixed(2)];
      const i = SS.list.indexOf(t); if (i >= 0) SS.list.splice(i, 1);
      keep();
      if (t.onTaken) { try { t.onTaken(t); } catch (e) { console.error(e); } }
      if (SS.onTake) { try { SS.onTake(t.id, q, t.src); } catch (e) { console.warn(e); } }
    }, { src: t.src });
    return true;
  };
  // a choice of slot turned down: the stone stands again where it was
  function watchAsk() {
    const A = SS._ask; if (!A) return;
    const GM = G.game;
    if (GM.state === 'modal') return;
    SS._ask = null;
    for (const t of SS.list) if (t.locked && t.id === A.id) t.locked = false;
  }
  // the stone in front of you: lifted toward your eye and turned to it, its gold warming; then it falls to dust
  const _e = new V3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
  function readTick(dt) {
    const R = SS.reading; if (!R) return;
    R.at += dt;
    const t = R.t, cam = G.camera, D = 0.75, k = ss(0, D, R.at);
    cam.getWorldDirection(_e);
    const to = cam.position.clone().addScaledVector(_e, 0.75).add(V(0, -0.32, 0));
    t.root.position.lerpVectors(R.from, to, k * 0.85);
    _m.lookAt(cam.position, t.root.position, V(0, 1, 0)); _q.setFromRotationMatrix(_m);
    const qf = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(t.root.position, cam.position, V(0, 1, 0)));
    // (lookAt points -z at the eye: the face is +z, so it is turned about y)
    qf.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI));
    t.root.quaternion.copy(R.q0).slerp(qf, k);
    t.lean.rotation.x = R.l0 * (1 - k);
    const m = t.g.userData.slab.material;
    if (!R.mat) { R.mat = m.clone(); t.g.userData.slab.material = R.mat; }
    R.mat.emissiveIntensity = 0.12 + 1.1 * ss(0.25, D, R.at);
    if (R.at > D && !R.dust) {
      R.dust = true;
      const p = t.root.position.clone().add(V(0, STOT * 0.5, 0));
      if (G.fx.dust) G.fx.dust(p, V(0, 1, 0), 0x6a6258, 16);
      if (G.fx.debris && G.world && G.world.mats && G.world.mats.rock) G.fx.debris(p, G.world.mats.rock, 6, 0.05, 2.2);
      for (let i = 0; i < 22; i++) { const a = Math.random() * 6.283, s = 0.3 + Math.random() * 0.9; G.fx.add.spawn(p.x + (Math.random() - 0.5) * 0.2, p.y + (Math.random() - 0.5) * 0.3, p.z + (Math.random() - 0.5) * 0.2, Math.cos(a) * s, 0.2 + Math.random() * 0.6, Math.sin(a) * s, 0.9 + Math.random() * 0.6, 0.03, 0.012, 0.95, 0.78, 0.45, 0.8, -0.1, 1.2); }
      if (G.sfx.stone) G.sfx.stone('crumble', p);
      dispose(t); R.mat.dispose();
      SS.reading = null;
    }
  }

  // ------------------------------------------------ every frame (game.js update)
  SS.tick = function (dt) {
    const GM = G.game, P = G.player;
    if (G.world !== world) {
      for (const t of SS.list.concat(SS.ghosts)) dispose(t);
      SS.list.length = 0; SS.ghosts.length = 0; SS.reading = null; SS._ask = null;
      world = G.world;
      // (a run resumed in the area its stones lay in: they stand again)
      const K = GM.run && GM.run.stones;
      // (one kept where no floor is, from before stones were always put on one: laid on the walked floor nearest it)
      if (world && K && K.a === GM.area && GM.state !== 'title') for (const q of K.l || []) { let p = V(q[0], q[1], q[2]); if (!SS.onFloor(p)) p = SS.spot(p, true); SS.place(q[3], p, { src: q[4] || 'foe', yaw: (q[0] * 7 + q[2] * 3) % 6.283 }); }
    }
    if (world) {
      watchAsk();
      readTick(dt);
      const time = GM.time;
      for (const t of SS.list.concat(SS.ghosts)) {
        if (!t.landed) {
          t.ft += dt;
          const y = t.fall - 4.9 * t.ft * t.ft;
          if (y <= 0) {
            t.landed = true; t.lean.position.y = 0; t.lean.rotation.set(t.shrine ? -0.08 : -0.2, 0, 0);
            if (!t.ghost) { if (G.sfx.stone) G.sfx.stone('land', t.pos); if (G.fx.dust) G.fx.dust(t.pos.clone().add(V(0, 0.05, 0)), V(0, 1, 0), 0x6a6052, 8); }
          } else { t.lean.position.y = y; const k = 1 - clamp(t.ft / 0.7, 0, 1); t.lean.rotation.set(-0.2 + 1.1 * k + Math.sin(t.ft * 11) * 0.15 * k, 0, 0.6 * k); }
          continue;
        }
        if (t.ghost) continue;
        // (the shrine's: its marks come up as it stands clear of the stand, and stay while it waits there)
        if (t.shrine) { if (t.rise) { markTick(t, 0, time); continue; } t.upK = Math.min(1, (t.upK || 0) + dt / 1.2); markTick(t, ss(0, 1, t.upK), time); continue; }
        // (the light comes up after it lands and breathes slowly; dust motes drift up in it near enough to be seen)
        const age = time - (t.landT === undefined ? (t.landT = time) : t.landT), up = ss(0, 1.2, age), br = 0.85 + 0.15 * Math.sin(time * 1.4 + t.pos.x);
        markTick(t, up, time);
        if (t.pool) t.pool.material.opacity = 0.2 * up * br;
        if (t.light) t.light.intensity = 2.2 * up * br;
        const dd = t.pos.distanceToSquared(P.pos);
        if (dd < 900 && Math.random() < dt * 3 * up) { const a = Math.random() * 6.283, r = Math.random() * 0.3; G.fx.add.spawn(t.pos.x + Math.cos(a) * r, t.pos.y + 0.1 + Math.random() * 0.5, t.pos.z + Math.sin(a) * r, 0, 0.12 + Math.random() * 0.1, 0, 2.2, 0.02, 0.014, 0.95, 0.8, 0.55, 0.5, -0.02, 0.2); }
      }
      markers();
    }
    if (G.FoeSkill && G.FoeSkill.tick) G.FoeSkill.tick(dt);
    if (G.Shrine && G.Shrine.tick) G.Shrine.tick(dt);
  };

  // ------------------------------------------------ where your stones lie (screen marks, through walls)
  let markEl = null;
  function markers() {
    const GM = G.game, P = G.player, list = SS.list.filter((t) => t.landed && !t.gone && (!t.shrine || !t.rise));
    const show = GM.state === 'playing' && list.length > 0;
    if (!show) { if (markEl) markEl.style.display = 'none'; return; }
    if (!markEl) { markEl = document.createElement('div'); markEl.id = 'ss-marks'; (G.ui.el.hud || document.body).appendChild(markEl); }
    markEl.style.display = '';
    if (!SS.announced) { SS.announced = true; G.ui.toast('🪨 刻石が落ちた — 拾うとそのスキルを覚える', 'good'); }
    const W = window.innerWidth, Hh = window.innerHeight, v = new V3(), cam = G.camera;
    list.forEach((t, i) => {
      let el = markEl.children[i];
      if (!el) { el = document.createElement('div'); el.className = 'sm'; markEl.appendChild(el); }
      v.set(t.pos.x, t.pos.y + 0.9, t.pos.z).project(cam);
      let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * Hh;
      const behind = v.z > 1; if (behind) { x = W - x; y = Hh - 40; }
      let offs = behind || x < 30 || x > W - 30 || y < 60 || y > Hh - 60;
      if (G.ui.markClamp) { const c = G.ui.markClamp(x, y, 26, 20); x = c[0]; y = c[1]; offs = offs || c[2]; } // (a mark at the screen's edge stays clear of the HUD's columns and band: ui.js UI.markClamp)
      else { x = clamp(x, 30, W - 30); y = clamp(y, 60, Hh - 60); }
      const d = Math.round(Math.hypot(P.pos.x - t.pos.x, P.pos.z - t.pos.z));
      el.style.display = d < 2 ? 'none' : ''; el.style.transform = `translate(${x}px, ${y}px)`;
      el.className = 'sm' + (offs ? ' off' : '');
      const def = G.SKILL_BY_ID[t.id], h = `<span>${def ? def.icon : '?'}</span><b>${d}m</b>`; if (el._h !== h) { el.innerHTML = h; el._h = h; }
    });
    while (markEl.children.length > list.length) markEl.lastChild.remove();
  }

  // ------------------------------------------------ the look of the marks and the trial's panel (shrine.js), kept with these files
  const css = document.createElement('style');
  css.textContent = `
  #ss-marks{position:fixed;inset:0;pointer-events:none;z-index:5}
  #ss-marks .sm{position:absolute;left:0;top:0;margin:-22px 0 0 -20px;width:40px;display:flex;flex-direction:column;align-items:center;animation:omBob 1.3s ease-in-out infinite alternate}
  #ss-marks .sm span{font-size:17px;width:28px;height:30px;display:flex;align-items:center;justify-content:center;background:linear-gradient(180deg,#2a2620,#15120e);border:1px solid #8e7448;border-radius:12px 12px 3px 3px;box-shadow:0 0 0 1px #000,0 2px 6px rgba(0,0,0,.7)}
  #ss-marks .sm b{font-size:11px;color:#e4d2a8;text-shadow:0 0 3px #000,0 0 3px #000;margin-top:1px}
  #ss-marks .sm.off span{opacity:.85;transform:scale(.85)}
  `;
  document.head.appendChild(css);
})();
