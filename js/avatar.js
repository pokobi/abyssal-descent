'use strict';
// Player character model, shown only in third-person moments (grapple / pile driver); the same figure is the class screen's preview
// (classes.js) and a team-mate's body in co-op (coop/body.js).
// One figure for everyone (a body in a plain suit: skin, suit, gloves, boots), dressed per class in the class's colours (AV.dress).
// Every figure has its own materials, so a buff's glow on your own body (pstatus.js, AV.mats) never lights up anyone else's.
(function () {
  const AV = (G.avatar = { tpK: 0 });
  const V = G.U.V;
  const U = G.U;
  let root, J = {};

  // ---- shapes made once: a rounded limb, a box narrower at the bottom, a dome, an open hood, flared skirts
  const GEO = {};
  function geo() {
    if (GEO.limb) return GEO;
    GEO.limb = new THREE.CapsuleGeometry(0.5, 1, 4, 10); // (scale (d, h / 2, d): d across, h long with its rounded ends)
    GEO.dome = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    // a hood: a sphere left open at the front (the face) and at the bottom (the neck)
    GEO.hood = new THREE.SphereGeometry(1, 18, 12, Math.PI / 2 + 0.8, Math.PI * 2 - 1.6, 0, Math.PI * 0.74);
    GEO.flare = new THREE.CylinderGeometry(0.62, 1, 1, 16);  // a robe's or a hakama's skirt
    GEO.cape = new THREE.CylinderGeometry(0.72, 1, 1, 16);   // a capelet over the shoulders
    GEO.ring = new THREE.TorusGeometry(1, 0.08, 6, 24);
    GEO.seam = new THREE.TorusGeometry(1, 0.022, 3, 22);   // a stitched seam sunk into padding (thin, for its size)
    GEO.arc = new THREE.TorusGeometry(1, 0.022, 3, 14, Math.PI);   // the same over a half turn (a seam over a cap)
    GEO.arc2 = new THREE.TorusGeometry(1, 0.022, 3, 12, 2);         // over two radians (a seam across the front or the back, clear of the arms)
    // the grenadier's coat skirt: a little wider at the hem than where it leaves the belt, its cloth's grain at the scale it is worn
    // (about 0.21 m round and 0.3 m long: the weave repeats as it does on the melted jacket, 16 to the metre)
    GEO.skirt = new THREE.CylinderGeometry(0.79, 1, 1, 28, 2);
    { const uv = GEO.skirt.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 21, uv.getY(i) * 4.8); }
    // a cap's neck curtain: an open band round the back and the sides, wider at its hem (the face left open)
    GEO.curtain = new THREE.CylinderGeometry(1, 1.16, 1, 18, 1, true, Math.PI - 1.7, 3.4);
    { const uv = GEO.curtain.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.6, uv.getY(i) * 0.5); }
    GEO.plate = new THREE.BoxGeometry(1, 1, 1);   // a plain box with sharp edges (strap webbing, buckles: small or thin enough not to need rounding)
    GEO.nose = new THREE.SphereGeometry(1, 7, 4);
    GEO.c10 = new THREE.CylinderGeometry(1, 1, 1, 10, 1); GEO.ball = new THREE.SphereGeometry(1, 10, 7);   // (the grenades on the belt, made light)
    // open rims (a cuff, a turned-down boot top): no flat end to catch the light edge-on
    GEO.tube = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true); GEO.cuff = new THREE.CylinderGeometry(0.62, 1, 1, 16, 1, true);   // a round's nose (small: few faces)
    return GEO;
  }
  const tapers = {};
  // a box whose bottom is narrower (bx, bz of the top's width / depth): a torso, a breastplate, a cloak
  function taper(bx, bz) {
    const k = bx + ':' + bz;
    if (tapers[k]) return tapers[k];
    const g = new THREE.BoxGeometry(1, 1, 1, 1, 2, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = 0.5 - y; p.setX(i, p.getX(i) * (1 - (1 - bx) * t)); p.setZ(i, p.getZ(i) * (1 - (1 - bz) * t)); }
    g.computeVertexNormals();
    return (tapers[k] = g);
  }
  AV.geo = geo; AV.taper = taper;

  // the base materials (each figure clones its own)
  let BASE = null;
  function base() {
    if (BASE) return BASE;
    BASE = {
      suit: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.9 }),
      skin: new THREE.MeshStandardMaterial({ color: 0xc8957a, roughness: 0.75 }),
      glove: new THREE.MeshStandardMaterial({ color: 0x2c2620, roughness: 0.7 }),
      boot: new THREE.MeshStandardMaterial({ color: 0x2a231d, roughness: 0.65 }),
      hair: new THREE.MeshStandardMaterial({ color: 0x1e1814, roughness: 0.9 }),
      eye: new THREE.MeshBasicMaterial({ color: 0x0c0a08 }),
    };
    return BASE;
  }

  // the common figure on its own root. The joints (body, chest, head, arms: shoulder / elbow / hand, legs: hip / knee) stay where every pose expects them.
  // (the boxes of a figure and of what it wears have their edges softened, like a foe's: PG.rbox)
  // The figure's space, in which its joints, its clothes and every pose are laid down, has +z ahead, +y up and the right hand (arms[1],
  // legs[1]) at +x. Seen from outside, the right of one who looks along +z is -x: the figure stands in a turned space of its own (J.body's
  // parent, its x the other way round) between the root and the pelvis. What has a hand of its own - a gun, a blade, a shield - is
  // turned back where it is put in the hand (AV.unturn). plain: without it (bodyview.js, whose poses have the right hand at arms[0])
  AV.buildFigure = function (plain) {
    const PG = G.Props.PG, GE = geo(), B = base();
    const M = {}; for (const k in B) M[k] = B[k].clone();
    const m = (parent, g, mat, sx, sy, sz, x, y, z, rx, ry, rz) => { const o = new THREE.Mesh((g === PG.box && PG.rbox) || g, mat); o.scale.set(sx, sy, sz); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = true; parent.add(o); return o; };
    const j = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
    const root = new THREE.Group(), J = { M };
    // (a body of masses like a foe's - ribs over a belly, shoulders, a skull with brow, jaw and nose, arms with their swells, hands
    // with fingers, thighs, calves, boots - melted into one surface joint by joint, gfx.js; its cloth and hide carry their own grain)
    const TX = (n) => (G.GFX && G.GFX.tex ? G.GFX.tex(n) : null), grain = (mat, n, uvk) => { const t = TX(n); if (t) { mat.map = t.map; mat.normalMap = t.normalMap; mat.roughnessMap = t.orm; mat.aoMap = t.orm; mat.userData.uvk = uvk; } };
    grain(M.suit, 'weave', 6); grain(M.glove, 'leather', 5); grain(M.boot, 'leather', 4);
    J.body = j(root, 0, 0.95, 0);                                       // pelvis pivot
    m(J.body, PG.sph, M.suit, 0.178, 0.15, 0.128, 0, -0.02, 0);        // hips
    J.chest = j(J.body, 0, 0.12, 0);
    m(J.chest, PG.sph, M.suit, 0.15, 0.28, 0.1, 0, 0.25, 0);           // the trunk's core
    m(J.chest, PG.sph, M.suit, 0.2, 0.2, 0.125, 0, 0.33, 0.005);       // ribs
    m(J.chest, PG.sph, M.suit, 0.16, 0.16, 0.11, 0, 0.12, 0.01);       // belly
    m(J.chest, PG.sph, M.suit, 0.16, 0.07, 0.09, 0, 0.5, -0.01);       // the yoke of the shoulders
    for (const s of [-1, 1]) m(J.chest, PG.sph, M.suit, 0.085, 0.075, 0.09, s * 0.215, 0.47, 0);
    m(J.chest, PG.cyl8, M.skin, 0.048, 0.1, 0.05, 0, 0.555, 0.005);    // neck
    J.head = j(J.chest, 0, 0.58, 0);
    m(J.head, PG.sph, M.skin, 0.105, 0.125, 0.115, 0, 0.125, -0.005);  // skull
    m(J.head, PG.box, M.skin, 0.13, 0.07, 0.11, 0, 0.04, 0.03);        // jaw
    m(J.head, PG.box, M.skin, 0.16, 0.03, 0.05, 0, 0.152, 0.085, 0.2); // brow
    m(J.head, PG.sph, M.skin, 0.02, 0.035, 0.028, 0, 0.1, 0.116);      // nose
    for (const s of [-1, 1]) { m(J.head, PG.sph, M.skin, 0.02, 0.032, 0.014, s * 0.108, 0.115, 0.0); m(J.head, PG.sph, M.eye, 0.014, 0.009, 0.008, s * 0.042, 0.128, 0.102); }
    m(J.head, PG.box, M.eye, 0.05, 0.006, 0.006, 0, 0.055, 0.086);     // mouth
    J.hood = m(J.head, PG.sph, M.hair, 0.112, 0.085, 0.125, 0, 0.185, -0.02); // hair (a class's hat hides it)
    J.arms = [];
    for (const s of [-1, 1]) {
      const sh = j(J.chest, s * 0.25, 0.48, 0);
      m(sh, PG.sph, M.suit, 0.066, 0.1, 0.07, 0, -0.04, 0); m(sh, PG.sph, M.suit, 0.056, 0.17, 0.06, 0, -0.16, 0);
      const el = j(sh, 0, -0.3, 0);
      m(el, PG.sph, M.suit, 0.05, 0.13, 0.054, 0, -0.1, 0.004); m(el, PG.cyl8, M.suit, 0.04, 0.26, 0.042, 0, -0.15, 0);
      const hand = j(el, 0, -0.3, 0);
      m(hand, PG.sph, M.glove, 0.042, 0.052, 0.03);
      for (let i = 0; i < 3; i++) m(hand, PG.sph, M.glove, 0.014, 0.04, 0.016, (i - 1) * 0.027, -0.062, 0.01);
      m(hand, PG.sph, M.glove, 0.015, 0.03, 0.016, -s * 0.043, -0.018, 0.02);   // thumb
      J.arms.push({ sh, el, hand });
    }
    J.legs = [];
    for (const s of [-1, 1]) {
      const hip = j(J.body, s * 0.1, -0.06, 0);
      m(hip, PG.sph, M.suit, 0.09, 0.25, 0.098, 0, -0.19, 0.005);
      const kn = j(hip, 0, -0.43, 0);
      m(kn, PG.sph, M.suit, 0.066, 0.16, 0.074, 0, -0.13, -0.014); m(kn, PG.cyl8, M.suit, 0.05, 0.36, 0.054, 0, -0.2, 0);
      m(kn, PG.cyl8, M.boot, 0.06, 0.17, 0.064, 0, -0.3, 0);           // the boot's leg
      m(kn, PG.box, M.boot, 0.1, 0.1, 0.16, 0, -0.4, 0.015);            // boot
      m(kn, PG.sph, M.boot, 0.05, 0.04, 0.07, 0, -0.425, 0.1);          // toe
      J.legs.push({ hip, kn });
    }
    if (G.GFX && G.GFX.fuse && G.Post && G.Post.active) {
      try { G.GFX.fuse(root, { keep: [J.hood] }, null, 'avatar', { still: true, pick: (c) => c !== J.hood && c.material !== M.eye }); root.traverse((o) => { if (o.isMesh) o.castShadow = true; }); } catch (e) { /* the body stays as it was built */ }
    }
    if (!plain) { const turned = new THREE.Group(); turned.scale.x = -1; turned.add(J.body); root.add(turned); }
    return { root, J };
  };
  // a thing put in a figure's hand shown as it is, not as in a mirror (its x turned once more)
  AV.unturn = (o) => { o.scale.x *= -1; return o; };
  // the same for a hand weapon's display model g: across the plane its blade and its edge lie in, so that it points where it did and its
  // grip stays where it was. Returns the grip (the weapon's pivot) and its blade's and edge's axes in the space g is put in; null: no such parts
  AV.unturnBlade = function (g) {
    const wg = g.children[0] && g.children[0].children[0]; if (!wg) { AV.unturn(g); return null; }
    g.updateMatrixWorld(true);
    const e = new THREE.Matrix4().copy(g.matrixWorld).invert().multiply(wg.matrixWorld).elements, v = (i) => new THREE.Vector3(e[i], e[i + 1], e[i + 2]);
    const gp = v(12), b = v(4).normalize(), d = v(8).normalize(), n = b.clone().cross(d).normalize();
    // (that mirror: the x turned, then half a turn's worth round to the plane)
    const m = new THREE.Matrix4().set(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 0, -2 * n.x * n.y, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 0, -2 * n.x * n.z, -2 * n.y * n.z, 1 - 2 * n.z * n.z, 0, 0, 0, 0, 1);
    g.quaternion.setFromRotationMatrix(m.scale(new THREE.Vector3(-1, 1, 1))); g.scale.x *= -1; g.position.copy(n).multiplyScalar(2 * n.dot(gp));
    return { gp: gp.toArray(), b: b.toArray(), e: d.toArray() };
  };
  // A shade of you (combat.js C.addDecoy: the decoy of 囮, 時の影, 闇討ち's 残像): your own figure as it is now - its class's clothes,
  // the armour worn - copied (the shapes shared, nothing made anew) and stood with the gun up at the shoulder, every part of it in the
  // one material given (the decoy's own: its colour and how much it is seen through). It faces as your body does at yaw 0: turned by
  // yaw + PI, as AV.update turns your own
  AV.shade = function (mat) {
    if (!root || !J.chest) return null;
    const c = root.clone(true), src = [], dst = [];
    root.traverse((o) => src.push(o)); c.traverse((o) => dst.push(o));
    const of = new Map(); for (let i = 0; i < src.length; i++) of.set(src[i], dst[i]);
    return shadeSet(c, of, J, mat);
  };
  // the same of another figure (rt, its joints Jr): a team-mate's, as it is on this screen (coop/body.js). Its meshes only, one by one:
  // no name over it, no bar, nothing laid over the figure for a while (a rime, the red of one down)
  AV.shadeOf = function (rt, Jr, mat) {
    const of = new Map();
    const cp = (o) => {
      if (o.isSprite || o.isPoints || o.isLight || o.isLine || o.userData.pool || (o.material && o.material.isShaderMaterial)) return null;
      const c = o.isMesh && !o.isInstancedMesh && (!o.isSkinnedMesh || o.userData.cloth) ? new THREE.Mesh(o.geometry, mat) : new THREE.Group();
      c.position.copy(o.position); c.quaternion.copy(o.quaternion); c.scale.copy(o.scale); c.visible = o.visible; of.set(o, c);
      for (const k of o.children) { const q = cp(k); if (q) c.add(q); }
      return c;
    };
    const c = cp(rt); c.rotation.order = rt.rotation.order;
    return shadeSet(c, of, Jr, mat);
  };
  function shadeSet(c, of, J, mat) {
    const at = (o) => (o && of.get(o)) || null, set = (o, x, y, z) => { const q = at(o); if (q) q.rotation.set(x, y, z); };
    // (standing square, the weight a little forward, the gun up at the shoulder and looked along: as a team-mate aims, coop/body.js)
    { const b = at(J.body); if (b) b.position.y = 0.94; }
    set(J.body, 0.04, 0, 0); set(J.chest, 0.05, -0.12, 0); set(J.head, 0.02, 0.1, 0);
    const R = J.arms[1], L = J.arms[0];
    set(R.sh, -1.5, 0, -0.08); set(R.el, -0.2, 0, 0); set(L.sh, -1.38, 0, 0.42); set(L.el, -0.75, 0, 0);
    set(J.legs[0].hip, -0.16, 0, 0.04); set(J.legs[0].kn, 0.2, 0, 0); set(J.legs[1].hip, 0.14, 0, -0.04); set(J.legs[1].kn, 0.12, 0, 0);
    c.traverse((o) => { if (o.isSprite || o.isPoints || o.isLight) o.visible = false; else if (o.isMesh) { o.material = mat; o.castShadow = false; o.receiveShadow = false; } });
    // (the gun along the forearm, its muzzle forward, as a team-mate holds one: the hand's -y runs along the forearm)
    { const g = at(J.gun), bl = at(J.blade); if (g) { g.visible = true; g.rotation.set(Math.PI / 2, 0, 0); g.position.set(0, -0.12, 0.03); } if (bl) bl.visible = false; }
    { for (const o of [AV.arc, J.gH && J.gH.w, J.gH && J.gH.sg]) { const q = at(o); if (q) q.visible = false; } } // (no guard's band, no hand weapon: the gun only)
    c.visible = true; c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.setScalar(1);
    // (the joints a moving one goes by, AV.shadeStep; what it holds, a gun or a blade)
    c._sh = { chest: at(J.chest), Rs: at(R.sh), Re: at(R.el), Ls: at(L.sh), Le: at(L.el), h0: at(J.legs[0].hip), k0: at(J.legs[0].kn), h1: at(J.legs[1].hip), k1: at(J.legs[1].kn), gun: at(J.gun), hold: at(J.hold), ph: Math.random() * 6, amp: 0, kick: 0, sw: 0 };
    return c;
  }
  // A shade that goes about with its maker (影分身): the legs go by how fast it moves (sp, m/s), and what it does shows - kick set to 1 as
  // it fires, the gun thrown up and back; sw set to 1 as it strikes, the right arm up and over
  AV.shadeStep = function (c, dt, sp, mm) {
    const q = c && c._sh; if (!q || !q.Rs || !q.h0) return;
    q.amp += (Math.min(1, sp / 5.5) - q.amp) * Math.min(1, dt * 12); q.ph += dt * (2.2 + sp * 1.15);
    const a = q.amp, st = 1 - a, s = Math.sin(q.ph) * 0.6 * a;
    q.h0.rotation.x = -0.16 * st + s; q.k0.rotation.x = 0.2 * st + 0.12 * a + Math.max(0, -Math.sin(q.ph - 0.9)) * a;
    q.h1.rotation.x = 0.14 * st - s; q.k1.rotation.x = 0.12 + Math.max(0, Math.sin(q.ph - 0.9)) * a;
    q.kick = Math.max(0, q.kick - dt / 0.16); q.sw = Math.max(0, q.sw - dt / 0.4);
    if (q.gun) q.gun.visible = !mm;
    const u = 1 - q.sw, up = mm ? -0.9 : -1.5, k = q.kick * q.kick;
    q.Rs.rotation.x = !q.sw ? up - k * 0.2 : u < 0.3 ? up + (-2.7 - up) * u / 0.3 : u < 0.7 ? -2.7 + 2.4 * (u - 0.3) / 0.4 : -0.3 + (up + 0.3) * (u - 0.7) / 0.3;
    q.Re.rotation.x = mm && !q.sw ? -1.1 : -0.2 - k * 0.25; q.Ls.rotation.x = (mm ? -0.7 : -1.38) - k * 0.2; q.Le.rotation.x = mm ? -1.2 : -0.75;
    if (q.chest) { q.chest.rotation.x = 0.05 - k * 0.09; q.chest.rotation.y = -0.12 + (q.sw ? Math.sin(u * Math.PI) * 0.35 : 0); }
  };
  AV.init = function (scene) {
    const PG = G.Props.PG;
    const gun = new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.4, metalness: 0.6 });
    const m = (parent, g, mat, sx, sy, sz, x, y, z, rx, ry, rz) => { const o = new THREE.Mesh((g === PG.box && PG.rbox) || g, mat); o.scale.set(sx, sy, sz); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = true; parent.add(o); return o; };
    { const F = AV.buildFigure(); root = F.root; J = F.J; AV._J = J; }
    // sidearm in the right hand (a blade instead in a duel)
    J.gun = m(J.arms[1].hand, PG.box, gun, 0.04, 0.06, 0.32, 0, -0.02, 0.12);
    J.blade = new THREE.Group(); J.arms[1].hand.add(J.blade);
    m(J.blade, PG.box, J.M.glove, 0.035, 0.045, 0.16, 0, -0.02, 0.06);
    m(J.blade, PG.box, gun, 0.14, 0.03, 0.03, 0, -0.02, 0.15);
    m(J.blade, PG.box, new THREE.MeshStandardMaterial({ color: 0xd8dce6, roughness: 0.2, metalness: 0.95 }), 0.02, 0.06, 0.62, 0, -0.02, 0.46);
    J.blade.visible = false;
    J.hold = new THREE.Group(); J.hold.position.set(0, -0.02, 0.06); J.arms[1].hand.add(J.hold); // (the hand weapon in the guard, AV.holdMelee)
    root.visible = false;
    scene.add(root);
    AV.root = root;
    AV.mats = mats(root);
  };
  // every material of a figure that can glow (pstatus.js lights your own body's up with a buff's colour)
  function mats(r) { const s = new Set(); r.traverse((o) => { const m = o.material; if (m && m.emissive && m.emissive.getHex() === 0) s.add(m); }); return [...s]; } // (what glows of itself, goggles and lenses, is left alone)

  // ---- the class's clothes over the common figure (also the bodies of team-mates in co-op, and the class screen's preview).
  // Colours per class: suit (under the clothes), main (the class's own colour), dark, accent (its brightest, the class colour itself), leather.
  const PAL = {
    soldier: { suit: 0x4a5236, main: 0x565f38, dark: 0x30361f, accent: 0x8a9a60, leather: 0x32281c },
    assault: { suit: 0x2a282a, main: 0x6a2a24, dark: 0x3a1a16, accent: 0x9c4636, leather: 0x241e1a },
    sniper: { suit: 0x1e2834, main: 0x2c4466, dark: 0x141e2c, accent: 0x5a8ac8, leather: 0x2c2620 },
    blade: { suit: 0x2a2a30, main: 0x6a4426, dark: 0x24202e, accent: 0xa87a40, leather: 0x241e1a },
    heavy: { suit: 0x302a24, main: 0x6a4630, dark: 0x3a261a, accent: 0xa87850, leather: 0x2c241e },
    mage: { suit: 0x211c2c, main: 0x33294a, dark: 0x261e3a, accent: 0x7a64ac, leather: 0x2a2019 },
    grenadier: { suit: 0x2c2a24, main: 0x5e5530, dark: 0x312d1e, accent: 0xb2a84a, leather: 0x3a2a1c },
    priest: { suit: 0x7e7560, main: 0xb4a78a, dark: 0x6a2a2a, accent: 0xb08a3e, leather: 0x3a281a },
  };
  AV.PAL = PAL;

  // ---- the grenadier (AV.dress). The padding is melted into one jacket like every class's clothes; the small hard things - the rounds
  // in the bandolier, the grenades on the belt, buckles, goggles, seams, soot - hang in groups of their own, so the melting leaves them
  // as they are. The jacket's surface is known as a few ellipsoids (the same ones it is built of): the bandolier, the closure and the
  // scorch marks are laid on it by casting rays from inside.
  // (a flat or a boxy thing of a figure seen from close by - J.near, bodyview.js -: a shape of its true size, its edges bevelled; else null)
  const drum = (J, g) => (J.near && (g === G.Props.PG.cyl8 || g === geo().c10) ? J.near.drum() : g);
  const flat = (J, g, w, h, t, soft) => { const PG = G.Props.PG; return J.near && (g === PG.box || g === PG.rbox || g === geo().plate) ? J.near.slab(w, h, t, soft, w > 0.045 && t < 0.03 ? 0.19 : 0) : null; };
  function dressGrenadier(J, K) {
    const { PG, GE, P, mat, add, main, dark, acc, lea, steel, black } = K;
    const H = J.head, Ch = J.chest, B = J.body, A = J.arms, L = J.legs, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
    const TX = (n) => (G.GFX && G.GFX.tex ? G.GFX.tex(n) : null);
    const grain = (m, n, uvk, ns) => { if (m.userData.grained) return m; const t = TX(n); if (t) { m.map = t.map; m.normalMap = t.normalMap; m.roughnessMap = t.orm; m.aoMap = t.orm; m.userData.uvk = uvk; if (ns) m.normalScale.set(ns, ns); } m.userData.grained = 1; return m; };
    const canvas = grain(main, 'weave', 16, 0.7), dk = grain(dark, 'weave', 14, 0.7), hide = grain(lea, 'leather', 5);
    const web = grain(mat('gr_web', 0x50452e, { roughness: 0.95 }), 'weave', 9), loop = mat('gr_loop', 0x2c2017, { roughness: 0.62 });
    const bootDk = mat('gr_bootdk', 0x241a12, { roughness: 0.6 }), cord = mat('gr_cord', 0x5c4e32, { roughness: 1 });
    const brass = mat('gr_brass', 0x7a6434, { roughness: 0.5, metalness: 0.85 }), head = mat('gr_head', 0x3a3c2c, { roughness: 0.62, metalness: 0.5 });
    const thread = mat('gr_thread', 0x26221a, { roughness: 1 }), glass = mat('gr_glass', 0x0e1012, { roughness: 0.3, metalness: 0.7 });
    const band = mat('gr_band', 0x9a9240, { roughness: 0.85 });
    const dkP = mat('gr_dkP', dark.color.getHex(), { roughness: 0.9 }), webP = mat('gr_webP', 0x50452e, { roughness: 0.95 }), hideP = mat('gr_hideP', lea.color.getHex(), { roughness: 0.7 });   // (plain, for the small parts)   // (the class's yellow on cloth, dulled by soot: the armband)
    const _m4 = new THREE.Matrix4(), _x = V3(0, 0, 0), _y = V3(0, 0, 0);
    // a mesh lying on a surface: its z along the normal n, its y along d (laid flat into the surface)
    const orient = (o, n, d) => { _y.copy(d).addScaledVector(n, -d.dot(n)).normalize(); _x.crossVectors(_y, n).normalize(); o.quaternion.setFromRotationMatrix(_m4.makeBasis(_x, _y, n)); return o; };
    const grp = (parent) => { const g = new THREE.Group(); parent.add(g); J.dressed.push(g); return g; };
    const dm = (g, geo, m, sx, sy, sz, p, n, d) => { const f = flat(J, geo, sx, sy, sz, geo === PG.rbox && !m.metalness); if (f) sx = sy = sz = 1; const o = new THREE.Mesh(f || drum(J, geo === PG.box ? GE.plate : geo), m); o.scale.set(sx, sy, sz); o.position.copy(p); if (n) orient(o, n, d); o.castShadow = true; o.frustumCulled = false; g.add(o); return o; };
    const dr = (g, geo, m, sx, sy, sz, x, y, z, rx, ry, rz) => { const o = dm(g, geo, m, sx, sy, sz, V3(x, y, z)); o.rotation.set(rx || 0, ry || 0, rz || 0); return o; };

    // ---- the jacket: thick quilted canvas over the chest, the belly, a yoke and two padded shoulders, a high collar
    const E = [[0, 0.34, 0, 0.238, 0.22, 0.166], [0, 0.12, 0, 0.214, 0.2, 0.15], [0, 0.49, -0.005, 0.195, 0.085, 0.128], [-0.226, 0.5, 0, 0.092, 0.07, 0.1], [0.226, 0.5, 0, 0.092, 0.07, 0.1]], ET = E.slice(0, 3), SN = J.near && J.near.cut('grenadier') ? J.near.coat(J, 'grenadier') : null;
    if (!SN) for (const e of E) add(Ch, PG.sph, canvas, e[3], e[4], e[5], e[0], e[1], e[2]);
    if (!SN) add(Ch, PG.cyl8, canvas, 0.09, 0.1, 0.084, 0, 0.55, -0.005);
    const fE = (x, y, z, list) => { if (SN) return SN.fE(x, y, z); let v = 1e9; for (const e of list || E) { const a = (x - e[0]) / e[3], b = (y - e[1]) / e[4], c = (z - e[2]) / e[5]; v = Math.min(v, a * a + b * b + c * c - 1); } return v; };
    const surf = (c, d, list) => { let t = 0; while (t < 0.7 && fE(c.x + d.x * t, c.y + d.y * t, c.z + d.z * t, list) < 0) t += 0.005; let lo = Math.max(0, t - 0.005), hi = t; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (fE(c.x + d.x * m, c.y + d.y * m, c.z + d.z * m, list) < 0) lo = m; else hi = m; } return c.clone().addScaledVector(d, hi); };
    const nrm = (p) => { const h = 0.002; return V3(fE(p.x + h, p.y, p.z) - fE(p.x - h, p.y, p.z), fE(p.x, p.y + h, p.z) - fE(p.x, p.y - h, p.z), fE(p.x, p.y, p.z + h) - fE(p.x, p.y, p.z - h)).normalize(); };
    const front = (x, y, s, list) => surf(V3(x, y, 0), V3(0, 0, s || 1), list);   // (the jacket's face straight in front of (or behind) a point)
    const UP = V3(0, 1, 0), gJ = grp(Ch);
    // the quilting: stitched channels round the body, sunk into the padding
    for (const y of J.near ? [] : [0.115, 0.195, 0.275, 0.355, 0.435]) {
      const ax = surf(V3(0, y, 0), V3(1, 0, 0), ET).x, zf = front(0, y, 1, ET).z, zb = -front(0, y, -1, ET).z;
      for (const rz of [Math.PI / 2 - 1, -Math.PI / 2 - 1]) dr(gJ, GE.arc2, thread, ax * 1.006, (zf + zb) / 2 * 1.006, 0.25, 0, y, (zf - zb) / 2, Math.PI / 2, 0, rz);
    }
    if (!SN) {
      dr(gJ, GE.ring, dkP, 0.091, 0.085, 0.4, 0, 0.6, -0.005, Math.PI / 2);              // the collar's edge, bound
      dr(gJ, GE.seam, thread, 0.092, 0.086, 0.3, 0, 0.53, -0.005, Math.PI / 2);
    }
    // (a strap in one piece along points of the jacket, where it is seen from close by)
    const lay = (g, m, l, w, t, o) => dm(g, J.near.ribbon(l.map((p) => (p.p ? p : { p, n: nrm(p) })), w, t, o), m, 1, 1, 1, V3(0, 0, 0));
    if (SN) { const l = []; for (let y = 0.5; y > 0.05; y -= 0.045) l.push(front(0.055, y)); lay(gJ, dkP, l, 0.056, 0.007, 0.004); }
    // the closure: a storm flap down the right of the chest, three strap-and-buckle fastenings across it
    for (let i = 0; i < (SN ? 0 : 9); i++) {
      const y0 = 0.49 - i * 0.052, y1 = y0 - 0.052, p0 = front(0.055, y0), p1 = front(0.055, y1), mid = p0.clone().add(p1).multiplyScalar(0.5), n = nrm(mid);
      dm(gJ, GE.plate, dkP, 0.058, p0.distanceTo(p1) * 1.12, 0.012, mid.addScaledVector(n, 0.004), n, p0.clone().sub(p1));
    }
    for (const y of [0.42, 0.3, 0.18]) {
      const p = front(0.04, y), n = nrm(p);
      dm(gJ, PG.box, hideP, 0.026, 0.1, 0.007, p.clone().addScaledVector(n, 0.014), n, V3(1, 0, 0));
      const b = front(0.09, y), nb = nrm(b), c = b.clone().addScaledVector(nb, 0.019);
      for (const [dx, dy, w, h] of [[0, 0.016, 0.034, 0.005], [0, -0.016, 0.034, 0.005], [-0.015, 0, 0.005, 0.036], [0.015, 0, 0.005, 0.036], [0, 0, 0.004, 0.032]]) { const o = dm(gJ, PG.box, steel, w, h, 0.006, c, nb, UP); o.translateX(dx); o.translateY(dy); }
    }
    // ---- the belt, and the grenades hung from it by leather tabs (the same shapes as the ones thrown: grenfx.js / gfx.js grenGeo)
    const ax = surf(V3(0, 0.03, 0), V3(1, 0, 0)).x + 0.014, az = front(0, 0.03).z + 0.014, azb = -front(0, 0.03, -1).z + 0.014;
    if (!SN) add(Ch, PG.cyl, hide, ax, 0.064, (az + azb) / 2, 0, 0.03, (az - azb) / 2);
    const gB = grp(Ch); if (SN) { const l = []; for (let i = 0; i <= 28; i++) l.push(SN.round(i / 28 * Math.PI * 2, 0.03)); lay(gB, hideP, l, 0.058, 0.008, 0.007); }
    for (const [x, y, w, h] of [[0, 0.054, 0.062, 0.007], [0, 0.006, 0.062, 0.007], [-0.028, 0.03, 0.007, 0.05], [0.028, 0.03, 0.007, 0.05]]) dr(gB, PG.box, steel, w, h, 0.008, x, y, az + 0.004);
    dr(gB, PG.box, loop, 0.034, 0.04, 0.006, 0.006, 0.03, az + 0.001);
    const belt = (th) => { if (SN) { const q = SN.round(th, 0.03); q.n.y = 0; q.n.normalize(); q.p.addScaledVector(q.n, 0.012); return q; } const zc = (az - azb) / 2, rz = (az + azb) / 2, p = V3(ax * Math.sin(th), 0.03, zc + rz * Math.cos(th)), n = V3(Math.sin(th) / ax, 0, Math.cos(th) / rz).normalize(); return { p, n }; };
    const GF = G.GrenFX, kinds = ['g_cryo', 'g_fire', 'g_frag', 'g_toxic', 'g_frag', 'g_flash'];
    // (a grenade on the belt: the thrown one's model (grenfx.js) copied part by part in light shapes - each part a ten-sided drum, or the
    // fragmentation grenade's body an egg, or the spoon a plate, the size and place of the part and its colour - seen from a few metres
    // as the same thing, at a tenth of its vertices; their colours go to the matte and the metal shapes the bone's parts are put in)
    const BDK = 0.34, lowGren = (src, kind) => {
      const out = new THREE.Group(), bx = new THREE.Box3(), sz = V3(0, 0, 0), c = V3(0, 0, 0); src.updateMatrixWorld(true);
      let big = null, bn = 0; src.traverse((o) => { if (o.isMesh && o.geometry.attributes.position.count > bn) { bn = o.geometry.attributes.position.count; big = o; } });
      src.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        bx.setFromObject(o); bx.getSize(sz); bx.getCenter(c); if (sz.x < 1e-4 || sz.y < 1e-4) return;
        // (a part drawn with a texture over a light base colour: as dark as the texture makes it)
        const m = o.material, metal = (m.metalness || 0) >= 0.4 && o !== big, egg = kind === 'g_frag' && o === big, col = egg ? 0x2c3024 : m.map || SN ? m.color.clone().multiplyScalar(m.map ? BDK : 0.5).getHex() : m.color.getHex();   // (the body: painted)
        const mt = mat('gl' + (metal ? 'M' : 'P'), col, { roughness: metal ? 0.5 : 0.7, metalness: metal ? 0.8 : 0 });
        const spoon = o === src.userData.spoon;
        const q = new THREE.Mesh(spoon ? GE.plate : egg ? GE.ball : GE.c10, mt);
        if (egg) q.scale.set(sz.x / 2, sz.y / 2, sz.z / 2); else if (spoon) q.scale.copy(sz); else q.scale.set(sz.x / 2, sz.y, sz.z / 2);
        q.position.copy(c); q.castShadow = true; q.frustumCulled = false; out.add(q);
        // (the fragmentation grenade's cut segments: dark grooves round the egg)
        if (egg) for (const f of [-0.62, -0.31, 0, 0.31, 0.62]) { const r = Math.sqrt(1 - f * f) * 1.02, gq = new THREE.Mesh(GE.c10, mat('glG', new THREE.Color(col).multiplyScalar(0.45).getHex(), { roughness: 0.8 })); gq.scale.set(sz.x / 2 * r, sz.y * 0.035, sz.z / 2 * r); gq.position.set(c.x, c.y + f * sz.y / 2, c.z); out.add(gq); }
      });
      return out;
    };
    [-2.5, -2.0, -0.95, -0.47, 0.5, 2.25].forEach((th, i) => {
      const { p, n } = belt(th);
      dm(gB, PG.box, loop, 0.024, 0.062, 0.007, p.clone().addScaledVector(n, 0.006).addScaledVector(UP, -0.018), n, UP);
      dm(gB, PG.box, steel, 0.028, 0.006, 0.009, p.clone().addScaledVector(n, 0.009).addScaledVector(UP, -0.046), n, V3(-n.z, 0, n.x));
      if (!GF || !GF.build) return;
      let g = null; try { g = lowGren(GF.build(kinds[i]), kinds[i]); } catch (e) { g = null; }
      if (!g) return;
      g.scale.setScalar(SN ? 0.7 : 0.82);
      g.position.copy(p).addScaledVector(n, 0.046).addScaledVector(UP, -0.085);
      g.rotation.set(0.12 * (i % 2 ? 1 : -1), Math.atan2(n.x, n.z) + (i % 3 - 1) * 0.35, 0.08 * (i % 2 ? -1 : 1), 'YXZ');
      gB.add(g);
    });
    // ---- the bandolier: canvas webbing over the left shoulder to the right hip, round the body, loops of leather holding the rounds
    // (a loop of the plane through the left shoulder and the right hip: rays from inside the body, turned round in that plane)
    const C = V3(0.02, 0.28, 0), u = V3(-0.33, 0.51, 0).normalize(), w = V3(0, 0, 1);
    const ray = (ph) => surf(C, w.clone().multiplyScalar(Math.cos(ph)).addScaledVector(u, Math.sin(ph)));
    const gS = grp(Ch), N = 48, pts = []; for (let i = 0; i <= N; i++) pts.push(ray(i / N * Math.PI * 2));
    if (SN) lay(gS, webP, pts, 0.06, 0.007, 0.01);
    for (let i = 0; i < (SN ? 0 : N); i++) {
      const a = pts[i], b = pts[i + 1], mid = a.clone().add(b).multiplyScalar(0.5), n = nrm(mid);
      dm(gS, GE.plate, web, 0.064, a.distanceTo(b) * 1.15, 0.01, mid.clone().addScaledVector(n, 0.013), n, b.clone().sub(a));
      if (i % 2 === 0) for (const s of [-1, 1]) { const o = dm(gS, GE.plate, thread, 0.0025, a.distanceTo(b) * 1.1, 0.012, mid.clone().addScaledVector(n, 0.0135), n, b.clone().sub(a)); o.translateX(s * 0.026); }
    }
    const round = (ph, k) => {
      const p = ray(ph), n = nrm(p), d = ray(ph + 0.01).sub(ray(ph - 0.01)).normalize(), a = V3(0, 0, 0).crossVectors(n, d).normalize();
      if (a.y < 0) a.negate();
      const g = new THREE.Group(); g.position.copy(p).addScaledVector(n, 0.036); _x.crossVectors(a, n).normalize(); g.quaternion.setFromRotationMatrix(_m4.makeBasis(_x, a, n)); gS.add(g);
      dr(g, PG.cyl8, brass, 0.017, 0.05, 0.017, 0, -0.014, 0);                 // the case
      dr(g, PG.cyl8, brass, 0.0195, 0.006, 0.0195, 0, -0.04, 0);               // its rim
      dr(g, GE.nose, head, 0.0172, 0.032, 0.0172, 0, 0.011, 0);                 // the round's nose, dull painted steel
      dr(g, PG.cyl8, k % 3 === 1 ? acc : head, 0.0176, 0.006, 0.0176, 0, 0.016, 0); // a band of yellow on every third: the marked ones
      dr(g, PG.cyl8, loop, 0.0215, 0.022, 0.0215, 0, -0.016, -0.004);          // the leather loop round it
    };
    let k = 0; for (let ph = -0.98; ph <= 1.12; ph += 0.262) round(ph, k++);
    for (let ph = Math.PI - 0.95; ph <= Math.PI + 0.75; ph += 0.262) round(ph, k++);
    { const p = ray(-1.42), n = nrm(p), d = ray(-1.41).sub(ray(-1.43));        // a pouch on the strap at the hip, its flap buckled
      const o = dm(gS, PG.rbox, webP, 0.075, 0.085, 0.04, p.clone().addScaledVector(n, 0.032), n, d); o.rotateZ(Math.PI / 2);
      const f = dm(gS, PG.rbox, dkP, 0.08, 0.04, 0.044, p.clone().addScaledVector(n, 0.034), n, d); f.rotateZ(Math.PI / 2); f.translateX(0.024);
      const s = dm(gS, PG.box, brass, 0.012, 0.012, 0.006, p.clone().addScaledVector(n, 0.056), n, d); s.rotateZ(Math.PI / 2); s.translateX(0.012); }
    // ---- the skirt of the jacket to mid-thigh, split at the front, its hem bound
    const gK = grp(B);
    if (!SN) {
      add(B, GE.skirt, canvas, 0.234, 0.3, 0.172, 0, -0.01, 0);
      dr(gK, GE.ring, loop, 0.235, 0.173, 0.3, 0, -0.158, 0, Math.PI / 2);
      dr(gK, GE.seam, thread, 0.22, 0.162, 0.3, 0, -0.08, 0, Math.PI / 2);
      dr(gK, PG.box, thread, 0.005, 0.26, 0.006, 0.05, -0.02, 0.152, -0.13);
    }
    // the haversack on the left hip behind, a coil of fuse cord tied to it
    dr(gK, PG.rbox, webP, 0.18, 0.16, 0.07, -0.11, -0.04, -0.185, 0.05, 0.3, 0);
    dr(gK, PG.rbox, dkP, 0.186, 0.075, 0.078, -0.11, 0.015, -0.188, 0.05, 0.3, 0);
    dr(gK, PG.box, loop, 0.022, 0.12, 0.006, -0.11, 0.0, -0.228, 0.05, 0.3, 0);
    dr(gK, PG.box, brass, 0.014, 0.014, 0.006, -0.11, -0.04, -0.231, 0.05, 0.3, 0);
    for (let i = 0; i < 4; i++) dr(gK, GE.ring, cord, 0.052, 0.058, 0.32, -0.23 + i * 0.006, -0.06 - i * 0.004, -0.13, 0.1 * i, Math.PI / 2 + 0.3, 0);
    // ---- sleeves: padded and quilted like the body, an armband in the class's yellow on the left, gauntlet gloves
    A.forEach((a, i) => {
      if (SN) { add(a.el, GE.cuff, grain(mat('gr_hide2', P.leather, { roughness: 0.7, side: THREE.DoubleSide }), 'leather', 5), 0.06, 0.1, 0.062, 0, -0.25, 0, Math.PI); return; }
      add(a.sh, PG.sph, canvas, 0.08, 0.17, 0.082, 0, -0.13, 0); add(a.sh, PG.sph, canvas, 0.074, 0.06, 0.078, 0, -0.02, 0);   // (two, so they are melted into one sleeve)
      add(a.el, PG.sph, canvas, 0.066, 0.13, 0.068, 0, -0.08, 0); add(a.el, PG.cyl8, canvas, 0.058, 0.15, 0.06, 0, -0.16, 0);
      const g = grp(a.sh);
      for (const y of [-0.07, -0.21]) { const s = Math.sqrt(1 - Math.pow((y + 0.13) / 0.17, 2)); dr(g, GE.seam, thread, 0.08 * s * 1.03, 0.082 * s * 1.03, 0.25, 0, y, 0, Math.PI / 2); }
      if (i === 0) { dr(g, PG.cyl8, band, 0.088, 0.045, 0.09, 0, -0.14, 0); for (const y of [-0.12, -0.16]) dr(g, GE.seam, thread, 0.089, 0.091, 0.2, 0, y, 0, Math.PI / 2); }
      add(a.el, GE.cuff, grain(mat('gr_hide2', P.leather, { roughness: 0.7, side: THREE.DoubleSide }), 'leather', 5), 0.068, 0.11, 0.07, 0, -0.245, 0, Math.PI);
      add(a.hand, PG.sph, hide, 0.048, 0.058, 0.036, 0, 0.004, 0);
    });
    // ---- knee boots with a turned-down top and a strap, padded knees
    for (const l of L) {
      add(l.kn, PG.cyl8, hide, 0.067, 0.25, 0.071, 0, -0.245, 0);
      add(l.kn, PG.sph, canvas, 0.07, 0.075, 0.046, 0, -0.005, 0.042);
      const g = grp(l.kn);
      dr(g, GE.tube, bootDk, 0.074, 0.045, 0.078, 0, -0.118, 0);
      dr(g, GE.tube, loop, 0.07, 0.014, 0.074, 0, -0.2, 0);
      dr(g, PG.box, black, 0.006, 0.02, 0.018, (l === L[0] ? -1 : 1) * 0.07, -0.2, 0);
    }
    HEADGEAR.grenadier(J, K);
    // the soot (and the scorch on the jacket): a film over the melted surfaces, laid once they are melted (AV.dress calls it after)
    if (J.M) J.M.skin.color.setHex(0x85624f);
    J.afterFuse = () => sootPaint(J, canvas, J.M && J.M.skin);
    // the small parts put together bone by bone (what one bone carries moves as one: the grenades on the belt too), a few shapes for each
    const kids = (b) => b.children.filter((o) => !o.isMesh && J.dressed.includes(o));
    mergeBone(J, [gJ, gB, gS], 'grC'); mergeBone(J, [gK], 'grB');
    A.forEach((a, i) => { mergeBone(J, kids(a.sh), 'grS' + i); mergeBone(J, kids(a.el), 'grE' + i); });
    L.forEach((l, i) => mergeBone(J, kids(l.kn), 'grK' + i));
  }
  // ---- the small parts on one bone put together. The matte ones in one shape and the metal ones in another, each part's colour carried
  // by its vertices (vMatte / vMetal: the figure's own); a part with a texture, a see-through, two-sided, glossy or glowing one in a
  // shape of its own material. Their corners stay shared (indexed): a ring or a ball is not five times its vertices. A part marked
  // keep, and all under it, stays as it is. The shapes are kept by key (the same figure dressed again, or another of the class)
  const MERGED = {};
  function vtxMats(J, plain) {
    const mc = J.mc || (J.mc = {});
    // (seen from close by: scuffed leather and metal, not plain colours)
    if (J.near && !plain) {
      const mk = (k, o, ns) => { if (mc[k]) return mc[k]; const t = J.near.hide(), m = (mc[k] = new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff, vertexColors: true }, o))); if (t) { m.map = t.map; m.normalMap = t.normalMap; m.normalScale.set(ns, ns); if (!o.metalness) m.roughnessMap = t.orm; } return m; };
      return { matte: mk('nMatte', { roughness: 0.95 }, 0.8), metal: mk('nMetal', { roughness: 0.52, metalness: 0.8 }, 0.35) };
    }
    return { matte: mc.vMatte || (mc.vMatte = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85, metalness: 0 })),
      metal: mc.vMetal || (mc.vMetal = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.52, metalness: 0.8 })) };
  }
  function bucketOf(m) {
    if (!m || Array.isArray(m) || !m.isMeshStandardMaterial || m.transparent || m.side === THREE.DoubleSide || m.map || m.normalMap || m.vertexColors || m.roughness < 0.25) return null;
    if (m.emissive && m.emissive.getHex() !== 0 && m.emissiveIntensity > 0) return null;
    return (m.metalness || 0) >= 0.4 ? 'metal' : 'matte';
  }
  // parts: [{ g: geometry, m4: its place, c: its colour }] -> one indexed geometry (position, normal, uv, and the colour if asked)
  // (near: its texture laid on from the side each point faces, 25 cm to a picture, and the shades its shapes bring: kaT)
  function mergeIdx(parts, withCol, near) {
    let nv = 0, ni = 0;
    for (const p of parts) { const n = p.g.attributes.position.count; nv += n; ni += p.g.index ? p.g.index.count : n; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = withCol ? new Float32Array(nv * 3) : null;
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), v = new THREE.Vector3(), nm = new THREE.Matrix3();
    let o = 0, oi = 0;
    for (const p of parts) {
      const g = p.g, P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, n = P.count; nm.getNormalMatrix(p.m4);
      for (let i = 0; i < n; i++) {
        const j = (o + i) * 3;
        v.fromBufferAttribute(P, i).applyMatrix4(p.m4); pos[j] = v.x; pos[j + 1] = v.y; pos[j + 2] = v.z;
        if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[j] = v.x; nor[j + 1] = v.y; nor[j + 2] = v.z; }
        if (near && withCol) { const ax = Math.abs(nor[j]), ay = Math.abs(nor[j + 1]), az = Math.abs(nor[j + 2]), u = (o + i) * 2; uv[u] = (ax >= ay && ax >= az ? pos[j + 2] : pos[j]) * 4; uv[u + 1] = (ay > ax && ay >= az ? pos[j + 2] : pos[j + 1]) * 4; }
        else if (T) { uv[(o + i) * 2] = T.getX(i); uv[(o + i) * 2 + 1] = T.getY(i); }
        if (col) { const k = near && g.attributes.kaT ? g.attributes.kaT.getX(i) : 1; col[j] = p.c.r * k; col[j + 1] = p.c.g * k; col[j + 2] = p.c.b * k; }
      }
      if (g.index) { const I = g.index; for (let i = 0; i < I.count; i++) idx[oi + i] = I.getX(i) + o; oi += I.count; }
      else { for (let i = 0; i < n; i++) idx[oi + i] = o + i; oi += n; }
      o += n;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere();
    return out;
  }
  // everything under the groups gs (all on one bone) put into the first of them
  function mergeBone(J, gs, key) {
    gs = gs.filter(Boolean); if (!gs.length) return; if (J.near) key += ':n';
    const g0 = gs[0]; g0.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g0.matrixWorld).invert(), by = new Map(), VM = vtxMats(J);
    const walk = (o) => { for (const c of o.children.slice()) { if (c.userData.keep) continue; if (c.isMesh) { const b = bucketOf(c.material), k = b || c.material; if (!by.has(k)) by.set(k, []); by.get(k).push(c); } else walk(c); } };
    for (const g of gs) { g.updateMatrixWorld(true); walk(g); }
    let i = 0;
    for (const [k, list] of by) {
      const vc = typeof k === 'string', mt = vc ? VM[k] : k, kk = key + '|' + (vc ? k : i++ + ':' + mt.color.getHex()) + '|' + list.length;
      if (!vc && list.length < 2 && list[0].parent === g0) continue;
      const geo = MERGED[kk] || (MERGED[kk] = mergeIdx(list.map((c) => ({ g: c.geometry, m4: new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld), c: c.material.color })), vc, !!J.near));
      for (const c of list) c.parent.remove(c);
      const o = new THREE.Mesh(geo, mt); o.castShadow = true; o.frustumCulled = false; g0.add(o);
    }
  }
  // ==== the heavy's plate and the mage's robes (組 c): tools first (KC), then the two classes (dressHeavy, dressMage) ====
  // A piece is a surface given by its points, f(u, v) -> [x, y, z] in its bone's own frame (u across, v along; du x dv its outer side),
  // made into one indexed shape (KC.sheet): its texture's scale from its lengths, a colour on every vertex worked out where it lies
  // (dye unevenness and fading, wear, grime, rust at a plate's edges, mud at a hem), its thickness shown where it can be seen - round
  // its open edges as a turned rim, or as a whole lining for a hood or a sleeve one looks into. The pieces on one bone are put together
  // like the grenadier's parts, each vertex keeping its colour (KC.merge); a side's pieces are built for the right and drawn mirrored
  // for the left. Flesh and suit hidden under the plate or the robe are not drawn (and are shown again when the figure is dressed again).
  const KC = {};
  const KV3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const ksm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  // a table [[x, y], ...] read at x along a smooth curve through its points (Catmull-Rom slopes)
  const ktab = (T, x) => {
    const n = T.length; if (x <= T[0][0]) return T[0][1]; if (x >= T[n - 1][0]) return T[n - 1][1];
    let i = 1; while (x > T[i][0]) i++;
    const a = T[i - 1], b = T[i], h = b[0] - a[0], t = (x - a[0]) / h, t2 = t * t, t3 = t2 * t;
    const m = (k) => (k <= 0 ? (T[1][1] - T[0][1]) / (T[1][0] - T[0][0]) : k >= n - 1 ? (T[n - 1][1] - T[n - 2][1]) / (T[n - 1][0] - T[n - 2][0]) : (T[k + 1][1] - T[k - 1][1]) / (T[k + 1][0] - T[k - 1][0]));
    return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * h * m(i - 1) + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * h * m(i);
  };
  const KCG = {}, KCM = {};
  KC.memo = (k, fn) => KCG[k] || (KCG[k] = fn());
  // n + 1 samples over 0..1, closer together at the ends ('both', 'lo' or 'hi'; k below 1: how much closer)
  KC.ends = (n, k, e) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n; o.push(e === 'hi' ? t + k * Math.sin(Math.PI * t) / Math.PI : e === 'lo' ? t - k * Math.sin(Math.PI * t) / Math.PI : t - k * Math.sin(2 * Math.PI * t) / (2 * Math.PI)); } return o; };
  KC.lin = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);
  // a surface's point at (u, v), its outer normal (du x dv) and the two directions along it
  KC.at = (f, u, v) => {
    const e = 1e-3, p = f(u, v), a = f(u + e, v), b = f(u - e, v), c = f(u, v + e), d = f(u, v - e);
    const du = KV3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).normalize(), dv = KV3(c[0] - d[0], c[1] - d[1], c[2] - d[2]).normalize(), n = KV3().crossVectors(du, dv);
    if (n.lengthSq() < 1e-10) n.set(0, 1, 0);
    return { p: KV3(p[0], p[1], p[2]), n: n.normalize(), du, dv };
  };
  // o: { us, vs (the samples) or nu, nv; closedU (the surface meets itself at u = 0 and 1); hole(u, v) (a face left out); th (the
  // thickness shown at the open edges); rim (how far the turned edge reaches in behind them; 0: the cut edge only); inner: 'full'
  // (a lining all over, coloured by inCol); edges { u0, u1, v0, v1 } (false: no edge shown there); tile [metres per texture repeat
  // across, along]; col(u, v, p, n) -> [r, g, b] }
  KC.sheet = (f, o) => {
    const us = o.us || KC.lin(o.nu), vs = o.vs || KC.lin(o.nv), cu = us.length, cv = vs.length, pos = [], nor = [], uv = [], col = [], idx = [];
    const len = (g) => { let L = 0, q = g(0); for (let i = 1; i <= 24; i++) { const r = g(i / 24); L += Math.hypot(r[0] - q[0], r[1] - q[1], r[2] - q[2]); q = r; } return L; };
    const tu = o.tile ? len((t) => f(t, 0.5)) / o.tile[0] : 1, tv = o.tile ? len((t) => f(0.5, t)) / o.tile[1] : 1;
    const put = (p, n, u, v, c) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(u * tu, v * tv); col.push(c[0], c[1], c[2]); return pos.length / 3 - 1; };
    const _a = KV3(), _b = KV3(), _c = KV3(), _n = KV3();
    const tri = (a, b, c, n) => { _a.fromArray(pos, a * 3); _b.fromArray(pos, b * 3).sub(_a); _c.fromArray(pos, c * 3).sub(_a); if (_b.cross(_c).dot(n) < 0) idx.push(a, c, b); else idx.push(a, b, c); };
    const G = [];
    for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++) { const u = us[i], v = vs[j], A = KC.at(f, u, v), c = o.col ? o.col(u, v, A.p, A.n) : [1, 1, 1]; G.push({ A, u, v, c }); put(A.p, A.n, u, v, c); }
    const skip = (i, j) => !!o.hole && o.hole((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2);
    for (let j = 0; j < cv - 1; j++) for (let i = 0; i < cu - 1; i++) { if (skip(i, j)) continue; const a = j * cu + i, b = a + 1, c = a + cu, d = c + 1; idx.push(a, b, c, b, d, c); }
    if (o.th && o.inner === 'full') {
      const base = pos.length / 3, ik = o.inCol === undefined ? 0.4 : o.inCol;
      for (const g of G) put(g.A.p.clone().addScaledVector(g.A.n, -o.th), g.A.n.clone().negate(), g.u, g.v, g.c.map((x) => x * ik));
      for (let j = 0; j < cv - 1; j++) for (let i = 0; i < cu - 1; i++) { if (skip(i, j)) continue; const a = base + j * cu + i, b = a + 1, c = a + cu, d = c + 1; idx.push(a, c, b, b, c, d); }
    }
    if (o.th) {
      const E = o.edges || {}, th = o.th, rim = o.inner === 'full' ? 0 : o.rim === undefined ? Math.max(th * 2.5, 0.005) : o.rim, s = rim ? 4 : 2;
      const chain = (ids, sgn, alongU) => {
        const base = pos.length / 3;
        for (const id of ids) {
          const g = G[id], A = g.A, ot = (alongU ? A.dv : A.du).clone().multiplyScalar(sgn), c = g.c.map((x) => x * 0.78), p1 = A.p.clone().addScaledVector(A.n, -th);
          put(A.p, ot, g.u, g.v, c); put(p1, ot, g.u, g.v, c);
          if (rim) { const ni = A.n.clone().negate(); put(p1, ni, g.u, g.v, c); put(p1.clone().addScaledVector(ot, -rim), ni, g.u, g.v, c.map((x) => x * 0.7)); }
        }
        for (let k = 0; k < ids.length - 1; k++) {
          const a = base + k * s, b = a + s; _n.fromArray(nor, a * 3); tri(a, b, a + 1, _n); tri(b, b + 1, a + 1, _n);
          if (rim) { _n.fromArray(nor, (a + 2) * 3); tri(a + 2, b + 2, a + 3, _n); tri(b + 2, b + 3, a + 3, _n); }
        }
      };
      const row = (j) => Array.from({ length: cu }, (_, i) => j * cu + i), colm = (i) => Array.from({ length: cv }, (_, j) => j * cu + i);
      if (E.v0 !== false) chain(row(0), -1, true);
      if (E.v1 !== false) chain(row(cv - 1), 1, true);
      if (!o.closedU) { if (E.u0 !== false) chain(colm(0), -1, false); if (E.u1 !== false) chain(colm(cu - 1), 1, false); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeBoundingSphere(); return g;
  };
  // a band lying on a surface along path(t) -> { p, n } (n: the surface's outer side there), w wide and th thick, lifted by o.lift
  KC.band = (path, w, th, n, o) => {
    o = o || {};
    const fr = (t) => { t = Math.min(1, Math.max(0, t)); const a = path(t), b = path(Math.min(1, t + 0.002)), c = path(Math.max(0, t - 0.002)), d = KV3().subVectors(b.p, c.p).normalize(); return { p: a.p, n: a.n, s: KV3().crossVectors(d, a.n).normalize() }; };
    const f = (u, v) => { const F = fr(v), q = F.p.clone().addScaledVector(F.s, (u - 0.5) * w).addScaledVector(F.n, (o.lift || 0) + th + (o.crown || 0) * Math.sin(Math.PI * Math.min(1, Math.max(0, u)))); return [q.x, q.y, q.z]; };
    return KC.sheet(f, { us: o.us || [0, 0.5, 1], nv: n, th, rim: 0, edges: o.edges, tile: o.tile, col: o.col || (() => o.c || [1, 1, 1]) });
  };
  // the same shape with a colour on every vertex
  KC.tint = (g, c) => { const t = g.clone(), n = t.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; } t.setAttribute('color', new THREE.BufferAttribute(a, 3)); return t; };
  KC.rivet = () => KC.memo('rivet', () => new THREE.SphereGeometry(1, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2));
  // a mesh set on a surface at p, its y along the normal n (turned by spin about it), scaled
  KC.put = (g, geo, m, p, n, sx, sy, sz, spin) => { const o = new THREE.Mesh(geo, m); o.position.copy(p); o.quaternion.setFromUnitVectors(KV3(0, 1, 0), n.clone().normalize()); if (spin) o.rotateY(spin); o.scale.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz); g.add(o); return o; };
  // a mesh set on a surface at p, its y along n and its x along d (laid flat into the surface), scaled along those
  KC.place = (g, geo, m, p, n, d, sx, sy, sz) => { const Y = n.clone().normalize(), X = d.clone().addScaledVector(Y, -d.dot(Y)).normalize(), Z = KV3().crossVectors(X, Y), o = new THREE.Mesh(geo, m); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); o.position.copy(p); o.scale.set(sx, sy, sz); g.add(o); return o; };
  KC.grain = (m, name, ns, noMap) => { if (m.userData.kcg) return m; const t = G.GFX && G.GFX.tex ? G.GFX.tex(name) : null; if (t) { if (!noMap) m.map = t.map; m.normalMap = t.normalMap; m.roughnessMap = t.orm; m.aoMap = t.orm; if (ns) m.normalScale.set(ns, ns); } m.userData.kcg = 1; return m; };
  // a hull of ellipses for a body (half-width W, depth in front F and behind B, each a table by height): its point a turned round from
  // the front at height y, off metres out of it; pw (below 1) squares the ellipses a little
  KC.hull = (TW, TF, TB, pw, keel) => (a, y, off) => {
    const s = Math.sin(a), c = Math.cos(a), W = ktab(TW, y), D = c >= 0 ? ktab(TF, y) : ktab(TB, y);
    const x = W * Math.sign(s) * Math.pow(Math.abs(s), pw), z = D * Math.sign(c) * Math.pow(Math.abs(c), pw) + (keel && c > 0 ? keel(a, y) : 0);
    const nx = x / (W * W), nzz = z / (D * D), l = Math.hypot(nx, nzz) || 1; return [x + nx / l * off, y, z + nzz / l * off];
  };
  KC.aOf = (TW, pw) => (x, y) => { const W = ktab(TW, y), t = Math.min(1, Math.abs(x) / W); return Math.sign(x) * Math.asin(Math.pow(t, 1 / pw)); };
  // ---- the pieces on one bone put into one shape for each material (or bucket of plain ones), keeping each vertex's colour; a group
  // drawn mirrored (scale.x -1) keeps its mirror (three.js turns its faces)
  const KWHITE = new THREE.Color(1, 1, 1);
  function mergeCol(parts) {
    let nv = 0, ni = 0;
    for (const p of parts) { const n = p.g.attributes.position.count; nv += n; ni += p.g.index ? p.g.index.count : n; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), v = new THREE.Vector3(), nm = new THREE.Matrix3();
    let o = 0, oi = 0;
    for (const p of parts) {
      const g = p.g, Pa = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, C = g.attributes.color, n = Pa.count, flip = p.m4.determinant() < 0; nm.getNormalMatrix(p.m4);
      for (let i = 0; i < n; i++) {
        const j = (o + i) * 3;
        v.fromBufferAttribute(Pa, i).applyMatrix4(p.m4); pos[j] = v.x; pos[j + 1] = v.y; pos[j + 2] = v.z;
        if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[j] = v.x; nor[j + 1] = v.y; nor[j + 2] = v.z; }
        if (T) { uv[(o + i) * 2] = T.getX(i); uv[(o + i) * 2 + 1] = T.getY(i); }
        col[j] = p.c.r * (C ? C.getX(i) : 1); col[j + 1] = p.c.g * (C ? C.getY(i) : 1); col[j + 2] = p.c.b * (C ? C.getZ(i) : 1);
      }
      if (g.index) { const I = g.index; for (let i = 0; i < I.count; i += 3) { idx[oi + i] = I.getX(i) + o; idx[oi + i + 1] = I.getX(flip ? i + 2 : i + 1) + o; idx[oi + i + 2] = I.getX(flip ? i + 1 : i + 2) + o; } oi += I.count; }
      else { for (let i = 0; i < n; i += 3) { idx[oi + i] = o + i; idx[oi + i + 1] = o + (flip ? i + 2 : i + 1); idx[oi + i + 2] = o + (flip ? i + 1 : i + 2); } oi += n; }
      o += n;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere();
    return out;
  }
  KC.merge = (J, gs, key) => {
    gs = gs.filter(Boolean); if (!gs.length) return;
    const g0 = gs[0]; g0.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g0.matrixWorld).invert(), by = new Map(), VM = vtxMats(J, true);
    const walk = (o) => { for (const c of o.children.slice()) { if (c.isMesh) { const b = bucketOf(c.material), k = b || c.material; if (!by.has(k)) by.set(k, []); by.get(k).push(c); } else walk(c); } };
    for (const g of gs) { g.updateMatrixWorld(true); walk(g); }
    let i = 0;
    for (const [k, list] of by) {
      const vc = typeof k === 'string', mt = vc ? VM[k] : k, kk = key + '|' + (vc ? k : i++ + ':' + mt.color.getHex()) + '|' + list.length;
      const geo = KCM[kk] || (KCM[kk] = mergeCol(list.map((c) => ({ g: c.geometry, m4: new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld), c: vc ? c.material.color : KWHITE }))));
      for (const c of list) c.parent.remove(c);
      if (!mt.vertexColors) { mt.vertexColors = true; mt.needsUpdate = true; }
      const o = new THREE.Mesh(geo, mt); o.castShadow = true; o.frustumCulled = false; g0.add(o);
    }
  };
  // what to put back when the figure is dressed again (AV.dress calls J.sootUndo first)
  KC.undo = (J, fn) => { const prev = J.sootUndo; J.sootUndo = prev ? () => { prev(); fn(); } : fn; };
  // the figure's own meshes on a bone in a material, not drawn (hidden under the plate or the robe)
  KC.hide = (J, list) => {
    const off = [];
    for (const [bone, m] of list) for (const c of bone.children) if (c.isMesh && c.material === m && c.visible) { c.visible = false; off.push(c); }
    KC.undo(J, () => { for (const c of off) c.visible = true; });
  };
  // the figure's skin coloured vertex by vertex, fn(p) with p in the head's own frame -> [r, g, b] (a face in a hood's shadow)
  KC.shade = (J, skin, fn) => {
    const top = J.body.parent; if (!top || !skin) return;
    top.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(J.head.matrixWorld).invert(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), undo = [];
    top.traverse((o) => {
      if (!o.isMesh || o.material !== skin || !o.geometry || !o.geometry.attributes.position) return;
      const g0 = o.geometry, g = g0.clone(), ps = g.attributes.position, c = new Float32Array(ps.count * 3);
      m4.multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < ps.count; i++) { v.fromBufferAttribute(ps, i).applyMatrix4(m4); const k = fn(v); c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2]; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); o.geometry = g; undo.push([o, g0]);
    });
    if (!skin.vertexColors) { skin.vertexColors = true; skin.needsUpdate = true; }
    KC.undo(J, () => { for (const [o, g0] of undo) if (o.geometry !== g0) { o.geometry.dispose(); o.geometry = g0; } if (skin.vertexColors) { skin.vertexColors = false; skin.needsUpdate = true; } });
  };
  // ---- a long skirt as cloth (KC.cloth) ----
  // Twelve falls of cloth round the waist, each a chain of two lengths - waist to knee, knee to hem - that hangs from the belt, trails
  // behind a run, swings on past a stop or a turn, and is pushed out by the legs under it: thighs, shins and feet are a few balls each,
  // the same ones the figure's pose puts them at. The skirt's shape is drawn once and shared; its points follow the falls nearest to
  // them on the graphics card, as skin follows bones, so a figure costs a few sums on 24 points. A figure that is not drawn costs none.
  const CN = 12, CSUB = [[0, 0.55], [0, 1], [1, 0.4], [1, 0.75], [1, 1]], clothGeo = new WeakMap(), ID4 = new THREE.Matrix4();
  // (the points of a shape given to the falls: D the skirt's measures, { top, hip, mid, hem: heights, rx, rz: its half-width and depth })
  function clothSkin(g, D) {
    let o = clothGeo.get(g); if (o) return o;
    o = g.clone(); const P = g.attributes.position, n = P.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = ((Math.atan2(x / D.rx, z / D.rz) / (Math.PI * 2)) % 1 + 1) % 1 * CN, k = Math.floor(a) % CN, f = a - Math.floor(a), k2 = (k + 1) % CN;
      const up = ksm(D.top, D.hip - 0.09, y), lo = ksm(D.mid + 0.13, D.mid - 0.13, y), j = i * 4;
      const W = up < 1 ? [[0, 1 - up], [1 + k, up * (1 - f)], [1 + k2, up * f]] : [[1 + k, (1 - lo) * (1 - f)], [1 + k2, (1 - lo) * f], [1 + CN + k, lo * (1 - f)], [1 + CN + k2, lo * f]];
      W.forEach(([b, w], q) => { si[j + q] = b; sw[j + q] = w; });
    }
    o.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); o.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    clothGeo.set(g, o); return o;
  }
  class Cloth extends THREE.SkinnedMesh {
    constructor(g, m, sk) { super(g, m); this.bindMode = 'detached'; this.bind(sk, ID4); this.boundingSphere = g.boundingSphere; this.boundingBox = g.boundingBox; this.raycast = () => {}; this.userData.cloth = true; }
    computeBoundingSphere() { if (!this.boundingSphere) this.boundingSphere = this.geometry.boundingSphere; }
    // (a figure copied as it stands, AV.shade: the cloth as it was cut, on no bones, as AV.shadeOf has a team-mate's)
    clone(deep) { return new THREE.Mesh(this.geometry, this.material).copy(this, deep !== false); }
    computeBoundingBox() { if (!this.boundingBox) { this.geometry.computeBoundingBox(); this.boundingBox = this.geometry.boundingBox; } }
    // (shut in ice, AV.ice: the rime takes the shape the cloth has, and the cloth is held in it until the rime is gone)
    add(o) {
      if (o && o.userData.rime && !o.userData.edge && G.vfx && G.vfx.onBones) { const c = new Cloth(o.geometry, G.vfx.onBones(o.material), this.skeleton); c.userData.rime = true; c.scale.copy(o.scale); c.frustumCulled = false; o.visible = false; o.userData.on = c; super.add(c); if (this.skeleton.cloth) this.skeleton.cloth.hold = true; }
      return super.add(o);
    }
    remove(o) { if (o && o.userData.on) { super.remove(o.userData.on); o.userData.on = null; if (this.skeleton.cloth) this.skeleton.cloth.hold = false; } return super.remove(o); }
  }
  // Clothes that bend with more than the bone they lie on (classlook1.js): a mesh on a bone, laid out in that bone's frame as the figure
  // stands with every joint straight, each point given to up to four of the figure's joints (skinIndex, skinWeight: KC.JOINTS). One set of
  // matrices for all that lies on the same bone: where each joint has gone, seen from it
  KC.JOINTS = (J) => [J.body, J.chest, J.head, J.arms[0].sh, J.arms[1].sh, J.arms[0].el, J.arms[1].el, J.arms[0].hand, J.arms[1].hand, J.legs[0].hip, J.legs[1].hip, J.legs[0].kn, J.legs[1].kn];
  KC.restAt = (J, b) => { const v = new THREE.Vector3(); for (let o = b; o && o !== J.body; o = o.parent) v.add(o.position); return v; };
  KC.bend = (J, bone) => {
    const L = KC.JOINTS(J), b0 = KC.restAt(J, bone), off = L.map((b) => KC.restAt(J, b).sub(b0)), sk = new THREE.Skeleton(L.map(() => new THREE.Bone())), inv = new THREE.Matrix4(), m = new THREE.Matrix4(), t = new THREE.Matrix4();
    sk.update = function () {
      inv.copy(bone.matrixWorld).invert();
      for (let i = 0; i < L.length; i++) { m.multiplyMatrices(inv, L[i].matrixWorld).multiply(t.makeTranslation(-off[i].x, -off[i].y, -off[i].z)); m.toArray(this.boneMatrices, i * 16); }
      if (this.boneTexture) this.boneTexture.needsUpdate = true;
    };
    KC.undo(J, () => sk.dispose()); return sk;
  };
  KC.bent = (g, m, sk) => { const o = new Cloth(g, m, sk); o.castShadow = true; o.frustumCulled = false; return o; };
  const _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3(), _m0 = new THREE.Matrix4(), _m1 = new THREE.Matrix4(), _down = new THREE.Vector3(0, -1, 0);
  const BALL = new Float32Array(26 * 4);
  // J.drape: { sk, D, u0, W (each fall's top, middle, foot at rest and the way out from the body), X (the 24 points), V (their speeds), t, p0, yaw }
  KC.cloth = (J, gs, D) => {
    const bones = Array.from({ length: 1 + CN * 2 }, () => new THREE.Bone()), sk = new THREE.Skeleton(bones), C = { sk, D, F: [], X: new Float32Array(CN * 6), V: new Float32Array(CN * 6), t: 0, p0: null, yaw: 0, hold: false };
    for (let i = 0; i < CN; i++) {
      const u = 0.5 - i / CN, at = (y) => { let lo = 0, hi = 1; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (D.f(u, m)[1] > y) lo = m; else hi = m; } return D.f(u, lo); };
      const w = at(D.hip), m = at(D.mid), h = D.f(u, 1), l = Math.hypot(m[0] / D.rx, m[2] / D.rz) || 1, nx = m[0] / D.rx / l, nz1 = m[2] / D.rz / l, r = Math.hypot(nx, nz1);
      C.F.push({ w, m, h, dx: nx / r, dz: nz1 / r, l1: Math.hypot(m[0] - w[0], m[1] - w[1], m[2] - w[2]), l2: Math.hypot(h[0] - m[0], h[1] - m[1], h[2] - m[2]) });
    }
    sk.update = function () { try { clothStep(J, C); } catch (e) { /* the skirt as it hung */ } clothBones(C, this.boneMatrices); if (this.boneTexture) this.boneTexture.needsUpdate = true; };
    sk.cloth = C; clothRest(C);
    for (const g of gs) for (const o of g.children.slice()) {
      if (!o.isMesh) continue;
      // (a surface of its own for each: one kept for both kinds of shape would be set up anew at every turn from one to the other)
      const mc = J.mc || (J.mc = {}), key = 'cloth:' + o.material.uuid, m = mc[key] || (mc[key] = o.material.clone());
      const c = new Cloth(clothSkin(o.geometry, D), m, sk); c.castShadow = true; c.frustumCulled = false; g.remove(o); g.add(c);
    }
    J.drape = C;
    KC.undo(J, () => { if (J.drape === C) J.drape = null; sk.dispose(); });
  };
  function clothRest(C) { for (let i = 0; i < CN; i++) { const F = C.F[i]; for (let k = 0; k < 3; k++) { C.X[i * 6 + k] = F.m[k]; C.X[i * 6 + 3 + k] = F.h[k]; } } C.V.fill(0); }
  function clothStep(J, C) {
    const now = performance.now() / 1000, first = !C.p0; if (C.hold && !first) return;
    let dt = Math.min(0.05, now - C.t); if (!first && dt < 0.002) return; C.t = now;
    const B = J.body, F = C.F, X = C.X, V = C.V, D = C.D, S = B.parent; if (!S) return;
    // the way down, the way it moves and turns, all in the body's own frame
    B.matrixWorld.decompose(_p1, _q0, _p0); const turned = _p0.x < 0 ? -1 : 1, size = Math.abs(_p0.x) || 1; _q1.copy(_q0).invert();   // (turned: its x the other way round, AV.buildFigure)
    S.getWorldPosition(_p1);
    const e = S.matrixWorld.elements, yaw = Math.atan2(e[8], e[10]);
    if (first) { C.p0 = _p1.clone(); C.v = new THREE.Vector3(); C.yaw = yaw; }
    _p0.subVectors(_p1, C.p0).divideScalar(size); C.p0.copy(_p1);
    let dy = yaw - C.yaw; C.yaw = yaw; dy = turned * Math.atan2(Math.sin(dy), Math.cos(dy));
    const jump = _p0.length() > 1.5; if (jump) { _p0.set(0, 0, 0); dy = 0; }
    const gx0 = _p0.applyQuaternion(_q1); gx0.x *= turned; const vx = C.v.x, vy = C.v.y, vz = C.v.z, ka = first ? 1 : 1 - Math.exp(-dt * 14);
    C.v.x += (gx0.x / Math.max(dt, 0.004) - vx) * ka; C.v.y += (gx0.y / Math.max(dt, 0.004) - vy) * ka; C.v.z += (gx0.z / Math.max(dt, 0.004) - vz) * ka;
    const v = C.v, ax = v.x - vx, az = v.z - vz, sp = Math.hypot(v.x, v.z);
    const g = _down.set(0, -1, 0).applyQuaternion(_q1); g.x *= turned; const up = -g.y;   // (up: 1 standing, 0 lying down - lying it keeps the shape it has on him)
    const kg = ksm(0.35, 0.75, up), dr = 0.024 * kg * Math.min(1, 7 / (sp + 1e-3)), hx = kg * g.x - v.x * dr, hz = kg * g.z - v.z * dr, hy = v.y < 0 ? Math.min(0.45, -v.y * 0.05) * kg : 0;
    // the legs: balls along each thigh and shin and at each foot
    let nb = 0; const ball = (x, y, z, r) => { const j = nb++ * 4; BALL[j] = x; BALL[j + 1] = y; BALL[j + 2] = z; BALL[j + 3] = r; };
    for (const l of J.legs) {
      const H = l.hip.matrix; _m0.multiplyMatrices(H, l.kn.matrix);
      for (let i = 1; i <= 4; i++) { _p1.set(0, l.kn.position.y * i / 4, i === 4 ? 0.012 : 0).applyMatrix4(H); ball(_p1.x, _p1.y, _p1.z, D.r + (i === 4 ? 0.006 + (D.kn || 0) : 0)); }   // (kn: how much more a knee in a cop takes)
      for (let i = 1; i <= 4; i++) { _p1.set(0, -0.1 * i, 0).applyMatrix4(_m0); ball(_p1.x, _p1.y, _p1.z, D.r); }
      for (let i = 0; i < 3; i++) { _p1.set(0, -0.415, 0.02 + 0.07 * i).applyMatrix4(_m0); ball(_p1.x, _p1.y, _p1.z, D.r + (D.ft || 0.004)); }
    }
    const steps = first || jump ? 14 : dt > 0.024 ? 2 : 1, h = first || jump ? 0.03 : dt / steps, w1 = 15, w2 = 10.5, dp1 = Math.exp(-h * 9), dp2 = Math.exp(-h * 5), t = now * 7;
    // (a stop, a start, a turn: the cloth goes on as it went)
    const cs = Math.cos(-dy * 0.6), sn = Math.sin(-dy * 0.6);
    if (!first && !jump) for (let i = 0; i < CN * 2; i++) { const j = i * 3, k = i & 1 ? 0.6 : 0.35; V[j] -= ax * k; V[j + 2] -= az * k; if (dy && kg > 0) { const x = X[j], z = X[j + 2]; X[j] = x * cs + z * sn; X[j + 2] = z * cs - x * sn; } }
    const lift = B.position.y;   // (the floor: the figure's own feet)
    for (let q = 0; q < steps; q++) {
      for (let i = 0; i < CN; i++) {
        const f = F[i], a = i * 6, b = a + 3, w = f.w, fl = Math.min(1, sp / 6) * 0.03 * Math.sin(t + i * 2.4);
        // where each would hang by itself
        const out = 1 + 0.25 * hy; let x = (f.m[0] - w[0]) * out + hx * f.l1, y = f.m[1] - w[1], z = (f.m[2] - w[2]) * out + hz * f.l1;
        for (let k = 0; k < 3; k++) { const T = w[k] + (k === 0 ? x : k === 1 ? y : z); V[a + k] = (V[a + k] + (T - X[a + k]) * w1 * w1 * h) * dp1; X[a + k] += V[a + k] * h; }
        x = (f.h[0] - f.m[0]) * (1 + hy) + (hx * 1.35 + f.dx * fl) * f.l2; y = (f.h[1] - f.m[1]) * (1 - 0.4 * hy); z = (f.h[2] - f.m[2]) * (1 + hy) + (hz * 1.35 + f.dz * fl) * f.l2;
        for (let k = 0; k < 3; k++) { const T = X[a + k] + (k === 0 ? x : k === 1 ? y : z); V[b + k] = (V[b + k] + (T - X[b + k]) * w2 * w2 * h) * dp2; X[b + k] += V[b + k] * h; }
      }
      // neighbours draw one another along
      for (let i = 0; i < CN; i++) {
        const l = (i + CN - 1) % CN, r = (i + 1) % CN;
        for (let k = 0; k < 2; k++) { const j = i * 6 + k * 3, jl = l * 6 + k * 3, jr = r * 6 + k * 3, R = k ? 'h' : 'm';
          for (let c = 0; c < 3; c++) X[j + c] += 0.16 * ((X[jl + c] - F[l][R][c] + X[jr + c] - F[r][R][c]) / 2 - (X[j + c] - F[i][R][c])); }
      }
      for (let it = 0; it < 3; it++) for (let i = 0; i < CN; i++) {
        const f = F[i], a = i * 6, b = a + 3, w = f.w;
        for (const [seg, s] of CSUB) {
          const o0 = seg ? X[a] : w[0], o1 = seg ? X[a + 1] : w[1], o2 = seg ? X[a + 2] : w[2], e0 = seg ? X[b] : X[a], e1 = seg ? X[b + 1] : X[a + 1], e2 = seg ? X[b + 2] : X[a + 2];
          const x = o0 + (e0 - o0) * s, y = o1 + (e1 - o1) * s, z = o2 + (e2 - o2) * s; let push = 0;
          for (let n = 0; n < nb; n++) {
            const j = n * 4, rx = BALL[j] - x, ry = BALL[j + 1] - y, rz = BALL[j + 2] - z, r = BALL[j + 3], al = rx * f.dx + rz * f.dz, pp = D.ft ? ry * ry + 0.3 * (rx * f.dz - rz * f.dx) ** 2 : rx * rx + ry * ry + rz * rz - al * al; // (a robe to the ground: a foot between two of its falls moves them both)
            if (pp < r * r) { const need = al + Math.sqrt(r * r - pp); if (need > push) push = need; }
          }
          if (push > 0) {
            push = Math.min(push, D.ft ? 0.8 : 0.5);
            if (seg) { const d = (1 - s) * (1 - s) + s * s, p = push * (1 - s) / d, q2 = push * s / d; X[a] += f.dx * p; X[a + 2] += f.dz * p; X[b] += f.dx * q2; X[b + 2] += f.dz * q2; } else { X[a] += f.dx * push / s; X[a + 2] += f.dz * push / s; }
          }
        }
        // each length kept; nothing under the ground he stands on
        let x = X[a] - w[0], y = X[a + 1] - w[1], z = X[a + 2] - w[2], k = f.l1 / (Math.hypot(x, y, z) || 1); X[a] = w[0] + x * k; X[a + 1] = w[1] + y * k; X[a + 2] = w[2] + z * k;
        x = X[b] - X[a]; y = X[b + 1] - X[a + 1]; z = X[b + 2] - X[a + 2]; k = f.l2 / (Math.hypot(x, y, z) || 1); X[b] = X[a] + x * k; X[b + 1] = X[a + 1] + y * k; X[b + 2] = X[a + 2] + z * k;
        // (what would go into the ground gathers on it, a little out from him: the length is shown drawn in, clothBones)
        if (kg > 0) { const u = (g.x * X[b] + g.y * X[b + 1] + g.z * X[b + 2]) - lift + 0.012; if (u > 0) { X[b] += (f.dx * u * 0.22 - g.x * u) * kg; X[b + 1] -= g.y * u * kg; X[b + 2] += (f.dz * u * 0.22 - g.z * u) * kg; } }
      }
    }
    for (let i = 0; i < V.length; i++) V[i] = V[i] > 6 ? 6 : V[i] < -6 ? -6 : V[i] === V[i] ? V[i] : 0;
    if (!(X[0] === X[0])) clothRest(C);
  }
  // each length's turn from how it hangs at rest, about its upper end
  function clothBones(C, M) {
    const X = C.X; ID4.toArray(M, 0);
    for (let i = 0; i < CN; i++) {
      const f = C.F[i], a = i * 6;
      _p0.set(f.m[0] - f.w[0], f.m[1] - f.w[1], f.m[2] - f.w[2]).normalize(); _p1.set(X[a] - f.w[0], X[a + 1] - f.w[1], X[a + 2] - f.w[2]).normalize();
      _m0.makeRotationFromQuaternion(_q0.setFromUnitVectors(_p0, _p1)); _p0.set(f.w[0], f.w[1], f.w[2]).applyMatrix4(_m0); _m0.setPosition(f.w[0] - _p0.x, f.w[1] - _p0.y, f.w[2] - _p0.z); _m0.toArray(M, (1 + i) * 16);
      _p0.set(f.h[0] - f.m[0], f.h[1] - f.m[1], f.h[2] - f.m[2]).normalize(); _p1.set(X[a + 3] - X[a], X[a + 4] - X[a + 1], X[a + 5] - X[a + 2]); const s = U.clamp(_p1.length() / f.l2, 0.3, 1); _p1.normalize();
      _m0.makeRotationFromQuaternion(_q0.setFromUnitVectors(_p0, _p1));
      if (s < 0.999) { _m1.identity(); const E = _m1.elements, d = [_p0.x, _p0.y, _p0.z]; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) E[c * 4 + r] += (s - 1) * d[r] * d[c]; _m0.multiply(_m1); } _p0.set(f.m[0], f.m[1], f.m[2]).applyMatrix4(_m0); _m0.setPosition(X[a] - _p0.x, X[a + 1] - _p0.y, X[a + 2] - _p0.z); _m0.toArray(M, (1 + CN + i) * 16);
    }
  }
  const KCOL = (h) => new THREE.Color(h);
  const karr = (c, k) => [c.r * (k === undefined ? 1 : k), c.g * (k === undefined ? 1 : k), c.b * (k === undefined ? 1 : k)];

  // ---- the heavy (AV.dress): a harness of plate over a padded coat - a great helm closed over the face, a gorget, breast and back
  // plates, a fauld and tassets, great pauldrons of lames, couters and vambraces, gauntlets, cuisses, poleyns, greaves, sabatons -
  // and over it a brown tabard, belted, with a rondel dagger and a pouch on the belt, the shield's guige strap across the chest, a
  // dark wool cape from the shoulders. The plate is dark field steel, rust blooming at its edges; the helm's cross and brow band old brass.
  function dressHeavy(J, K) {
    const { PG, mat } = K, H = J.head, Ch = J.chest, B = J.body, A = J.arms, L = J.legs, M = J.M;
    J.hood.visible = false;
    const steel = KC.grain(mat('kc_hv_steel', 0xffffff, { roughness: 0.62, metalness: 0.6 }), 'steel', 0.12, true);
    const cloth = KC.grain(mat('kc_hv_cloth', 0xffffff, { roughness: 1 }), 'weave', 0.8), wool = KC.grain(mat('kc_hv_wool', 0xffffff, { roughness: 1 }), 'wool', 1);
    const lea = mat('kc_hv_lea', 0xffffff, { roughness: 0.74 }), blk = mat('kc_hv_blk', 0x0b0a09, { roughness: 1 });
    const ST = KCOL(0x5a636e), RU = KCOL(0x4e3a2c), GRM = KCOL(0x25211d), BRS = KCOL(0x5c5036), IRN = KCOL(0x3e3f42), LEA = KCOL(0x45311f), LEA2 = KCOL(0x2e2117);
    const TAB = KCOL(0x6a4a32), TABD = KCOL(0x3a2717), CAP = KCOL(0x3c2b20), MUD = KCOL(0x2e2a24), FADE = KCOL(0x8a8274), WOOD = KCOL(0x4a3222);
    const _c = new THREE.Color(), TAU = Math.PI * 2;
    // steel as it is kept in the field: a rust bloom in patches and along the edges (de: metres to the nearest edge), grime in the hollow
    // behind a rolled edge
    const stc = (p, de, base, k) => {
      const n1 = nz2(p.x * 6 + 3.1, p.y * 6 + 1.7, p.z * 6 + 0.3), n2 = nz(p.x * 37 + 1, p.y * 31 + 0.5, p.z * 29 + 2);
      const r = Math.min(0.42, Math.max(0, n1 - 0.46) * 1.3 + (de < 0.012 ? (1 - de / 0.012) * 0.3 : 0) * (0.4 + 0.6 * n2));
      const g = Math.min(0.5, 0.06 + 0.07 * n2 + (de > 0.006 && de < 0.02 ? 0.14 : 0));
      _c.copy(base || ST).lerp(RU, r).lerp(GRM, g); return karr(_c, k);
    };
    // cloth: dyed unevenly, faded where the weather falls on it, muddied toward a hem (hem 0..1)
    const clc = (p, n, base, hem, k) => {
      const n1 = nz2(p.x * 5 + 0.7, p.y * 4 + 2.1, p.z * 5 + 1.3), n2 = nz(p.x * 23, p.y * 19 + 1, p.z * 21 + 3);
      _c.copy(base).multiplyScalar(0.9 + 0.18 * n1 + 0.05 * n2).lerp(FADE, Math.max(0, n.y) * 0.12);
      if (hem) _c.lerp(MUD, Math.min(0.75, hem * (0.75 + 0.35 * n1))); return karr(_c, k);
    };
    const bead = (d, h, w) => (h || 0.0042) * Math.exp(-Math.pow((d - (w || 0.0055)) / 0.0032, 2)) - 0.0012 * Math.exp(-Math.pow((d - (w || 0.0055) - 0.0085) / 0.004, 2));
    const grp = (parent, mirror) => { const g = new THREE.Group(); if (mirror) g.scale.x = -1; parent.add(g); J.dressed.push(g); return g; };
    const mk = (g, geo, m) => { const o = new THREE.Mesh(geo, m); g.add(o); return o; };
    const RV = KC.rivet(), rv = (col) => KC.memo('kh:rv' + col.getHex(), () => KC.tint(RV, karr(col)));
    const box = (col) => KC.memo('kh:box' + col.getHex(), () => KC.tint(new THREE.BoxGeometry(1, 1, 1), karr(col)));
    const stud = (g, A, col, r, h, lift) => KC.put(g, rv(col), steel, A.p.clone().addScaledVector(A.n, lift || 0), A.n, r || 0.0048, h || 0.003);

    // ======== the great helm (head): one plate drawn round the head, its crown drawn up, its face drawn forward to a ridge; the eye
    // slits cut through it either side of the nose bar, breathing holes on the right of the face, a cross of old brass riveted over the
    // front and a brow band along the slits; dark padding behind the slits
    const HX = [[-0.045, 0.117], [0.05, 0.119], [0.15, 0.125], [0.21, 0.117], [0.262, 0.098]];
    const HZF = [[-0.045, 0.134], [0.04, 0.145], [0.13, 0.16], [0.2, 0.147], [0.262, 0.12]], HZB = [[-0.045, 0.126], [0.1, 0.134], [0.2, 0.13], [0.262, 0.108]];
    const helmY = (v) => (v < 0.82 ? -0.045 + 0.307 * v / 0.82 : 0.262 + 0.05 * Math.sin((v - 0.82) / 0.18 * Math.PI / 2 * 0.985));
    const helmF = (u, v) => {
      const a = (u - 0.5) * TAU, y = helmY(v), k = v < 0.82 ? 1 : Math.cos((v - 0.82) / 0.18 * Math.PI / 2 * 0.985), yy = Math.min(y, 0.262);
      const s = Math.sin(a), c = Math.cos(a), X = ktab(HX, yy) * k, Z = (c >= 0 ? ktab(HZF, yy) + 0.02 * Math.exp(-a * a / 0.07) * (1 - 0.7 * ksm(0.17, 0.262, yy)) : ktab(HZB, yy)) * k;
      const r = 1 + bead(v / 0.82 * 0.307) / Math.max(0.05, Math.min(X, Z) + 0.001);
      return [X * r * Math.sign(s) * Math.pow(Math.abs(s), 0.86), y, Z * r * Math.sign(c) * Math.pow(Math.abs(c), 0.86) - 0.004];
    };
    const VY = (y) => (y + 0.045) / 0.307 * 0.82, SL = [VY(0.118), VY(0.139)], SA = [0.1, 0.66];
    const slit = (u, v) => v > SL[0] && v < SL[1] && Math.abs(u - 0.5) * TAU > SA[0] && Math.abs(u - 0.5) * TAU < SA[1];
    const helmG = KC.memo('kh:helm', () => {
      const us = [...new Set(KC.lin(52).concat([0.5 + SA[0] / TAU, 0.5 + SA[1] / TAU, 0.5 - SA[0] / TAU, 0.5 - SA[1] / TAU]))].sort((a, b) => a - b);
      const vs = [...new Set([0, 0.006, 0.013, 0.021, 0.031, 0.044].concat(Array.from({ length: 17 }, (_, i) => 0.06 + i * 0.76 / 16), SL, [0.85, 0.88, 0.91, 0.935, 0.955, 0.972, 0.986, 1]))].sort((a, b) => a - b);
      return KC.sheet(helmF, { us, vs, closedU: true, th: 0.0025, rim: 0.007, edges: { v1: false }, hole: slit, tile: [0.3, 0.3],
        col: (u, v, p) => { const a = Math.abs(u - 0.5) * TAU, dy = Math.max(0, Math.abs(p.y - 0.1285) - 0.0105), da = a < SA[0] ? (SA[0] - a) * 0.16 : a > SA[1] ? (a - SA[1]) * 0.16 : 0; return stc(p, Math.min(v / 0.82 * 0.307, Math.hypot(dy, da) + (v > 0.82 ? 1 : 0))); } });
    });
    const gH = grp(H);
    mk(gH, helmG, steel);
    // (the padding seen through the slits: a dark band a little inside the helm)
    mk(gH, KC.memo('kh:pad', () => KC.sheet((u, v) => { const p = helmF(0.5 + (u - 0.5) * 1.5 / TAU, VY(0.1 + v * 0.06)), r = Math.hypot(p[0], p[2] + 0.004); return [p[0] * (1 - 0.013 / r), p[1], (p[2] + 0.004) * (1 - 0.043 / r) - 0.004]; }, { nu: 10, nv: 2 })), blk);
    { const o = MEN.peep(J, 'heavy', 0.036); if (o) H.add(o), J.dressed.push(o); }   // (and his eyes)
    const hAt = (a, y) => KC.at(helmF, 0.5 + a / TAU, VY(y)), brass = (u, v, p) => stc(p, 0.05, BRS, 0.85);
    mk(gH, KC.memo('kh:brow', () => KC.band((t) => { const A2 = hAt((t - 0.5) * 3.9, 0.15); return { p: A2.p, n: A2.n }; }, 0.02, 0.0024, 44, { col: brass, tile: [0.2, 0.2] })), steel);
    mk(gH, KC.memo('kh:cross', () => KC.band((t) => { const A2 = KC.at(helmF, 0.5, 0.004 + t * 0.966); return { p: A2.p, n: A2.n }; }, 0.026, 0.0024, 34, { col: brass, tile: [0.2, 0.2] })), steel);
    for (let a = -1.75; a <= 1.76; a += 0.35) if (Math.abs(a) > 0.15) stud(gH, hAt(a, 0.15), BRS, 0.0045, 0.0028, 0.0024);
    for (const v of [0.02, 0.2, 0.62, 0.74, 0.88]) stud(gH, KC.at(helmF, 0.5, v), BRS, 0.005, 0.003, 0.0024);
    stud(gH, KC.at(helmF, 0.5, 0.999), BRS, 0.013, 0.008, -0.001);
    for (const [a, y] of [[0.3, 0.03], [0.4, 0.03], [0.5, 0.03], [0.35, 0.05], [0.45, 0.05], [0.55, 0.05], [0.3, 0.07], [0.4, 0.07], [0.5, 0.07], [0.45, 0.09]]) { const A2 = hAt(a, y); KC.put(gH, RV, blk, A2.p.addScaledVector(A2.n, 0.0003), A2.n, 0.0042, 0.0006); }

    if (J.cutNew) { KC.hide(J, [[H, M.skin], [H, M.eye]]); KC.merge(J, [gH], 'kh:H'); return; }
    // ======== the torso (chest): the hull the cuirass is shaped on
    const PW = 0.82, HW = [[-0.03, 0.19], [0.1, 0.192], [0.22, 0.206], [0.33, 0.218], [0.43, 0.214], [0.53, 0.186]];
    const HF = [[-0.03, 0.15], [0.1, 0.153], [0.22, 0.17], [0.31, 0.177], [0.42, 0.161], [0.53, 0.123]], HB = [[-0.03, 0.142], [0.12, 0.136], [0.28, 0.15], [0.42, 0.152], [0.53, 0.129]];
    const hull = KC.hull(HW, HF, HB, PW, (a, y) => 0.008 * Math.exp(-a * a / 0.012) * ksm(0.02, 0.3, y)), aOf = KC.aOf(HW, PW);
    const hAtC = (a, y, off) => KC.at((u, v) => hull(u, v, off), a, y);
    // the breastplate: globose, a low ridge down its middle, its neck and armholes rolled; the backplate under its edges at the sides
    const BA = (v) => 1.72 - 0.6 * ksm(0.5, 1, v), BT = (s) => 0.51 - 0.045 * Math.pow(Math.max(0, 1 - s * s), 1.5);
    const breastF = (u, v) => { const s = 2 * u - 1, yt = BT(s), y = -0.012 + (yt + 0.012) * v, de = Math.min((1 - v) * (yt + 0.012), (1 - Math.abs(s)) * BA(v) * 0.2, v * (yt + 0.012) + 0.004); return hull(s * BA(v), y, 0.006 + bead(de) + 0.0008 * nz(s * 4, y * 9, 1)); };
    const gC = grp(Ch);
    mk(gC, KC.memo('kh:breast', () => KC.sheet(breastF, { us: KC.ends(30, 0.82, 'both'), vs: KC.ends(22, 0.82, 'both'), th: 0.0025, rim: 0, tile: [0.3, 0.3],
      col: (u, v, p) => { const s = 2 * u - 1, yt = BT(s); return stc(p, Math.min((1 - v) * (yt + 0.012), (1 - Math.abs(s)) * BA(v) * 0.2, v * (yt + 0.012))); } })), steel);
    const BBk = (v) => 1.5 - 0.5 * ksm(0.5, 1, v);
    const backF = (u, v) => { const s = 2 * u - 1, yt = 0.512 - 0.02 * (1 - s * s), y = -0.012 + (yt + 0.012) * v, de = Math.min((1 - v) * (yt + 0.012), (1 - Math.abs(s)) * BBk(v) * 0.2); return hull(Math.PI + s * BBk(v), y, 0.0045 + bead(de)); };
    mk(gC, KC.memo('kh:back', () => KC.sheet(backF, { us: KC.ends(18, 0.8, 'both'), vs: KC.ends(12, 0.8, 'both'), th: 0.0025, rim: 0, tile: [0.3, 0.3], col: (u, v, p) => stc(p, Math.min((1 - v) * 0.5, (0.5 - Math.abs(u - 0.5)) * 0.5)) })), steel);
    // the gorget: three lames round the neck, each overlapping the one below, rolled at both edges, riveted at the sides
    const GL = [[0.548, 0.592, 0.098, 0.084], [0.516, 0.562, 0.124, 0.098], [0.482, 0.532, 0.158, 0.118]];
    GL.forEach((q, k) => {
      const f = (u, v) => { const a = (u - 0.5) * TAU, de = Math.min(v, 1 - v) * (q[1] - q[0]), r = q[2] + (q[3] - q[2]) * v + bead(de, 0.003, 0.004); return [r * Math.sin(a), q[0] + (q[1] - q[0]) * v, r * 0.96 * Math.cos(a) - 0.006]; };
      mk(gC, KC.memo('kh:gor' + k, () => KC.sheet(f, { nu: 30, vs: KC.ends(6, 0.7, 'both'), closedU: true, th: 0.002, rim: 0, tile: [0.25, 0.25], col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.044) })), steel);
      for (const s of [-1, 1]) stud(gC, KC.at(f, 0.5 + s * 0.25, 0.5), ST, 0.0042, 0.0026);
    });
    // the tabard: a brown panel before and behind, open at the sides, its edges bound
    const tabTop = (x) => 0.505 - 0.07 * Math.pow(Math.max(0, 1 - (x / 0.105) * (x / 0.105)), 1.5);
    const tabF = (back) => (u, v) => {
      const s = back ? 1 - 2 * u : 2 * u - 1, hw = 0.17 + 0.026 * v, x = s * hw, yt = tabTop(x), y = 0.004 + (yt - 0.004) * v, a = aOf(x, y);
      const d = Math.min((1 - Math.abs(s)) * hw, (1 - v) * (yt - 0.004));
      return hull(back ? Math.PI - a : a, y, 0.0155 + 0.0035 * Math.sin(s * 13 + 1.3 * Math.sin(v * 4)) * Math.pow(1 - v, 2) + 0.0014 * Math.exp(-Math.pow((d - 0.003) / 0.003, 2)));
    };
    const tabCol = (u, v, p, n) => { const s = 2 * u - 1, d = Math.min((1 - Math.abs(s)) * 0.18, (1 - v) * 0.45); return clc(p, n, d < 0.011 ? TABD : TAB, 0, 1); };
    for (const back of [0, 1]) mk(gC, KC.memo('kh:tab' + back, () => KC.sheet(tabF(back), { nu: 16, vs: KC.ends(16, 0.6, 'hi'), th: 0.003, rim: 0, edges: { v0: false }, tile: [0.0625, 0.0625], col: tabCol })), cloth);
    // the belt: a leather strap round the waist over the tabard, its iron buckle in front, the long end hanging down with a brass chape
    const beltOff = (a) => 0.0125 + 0.0078 * (ksm(1.15, 0.97, Math.abs(a)) + ksm(1.95, 2.13, Math.abs(a)));
    const beltPath = (t) => { const a = (t - 0.5) * TAU, A2 = hAtC(a, 0.018, beltOff(a)); return { p: A2.p, n: A2.n }; };
    mk(gC, KC.memo('kh:belt', () => KC.band(beltPath, 0.042, 0.005, 72, { us: [0, 0.15, 0.5, 0.85, 1], crown: 0.0008, col: (u, v, p) => { _c.copy(LEA).multiplyScalar(0.85 + 0.25 * nz(p.x * 30, p.y * 30, p.z * 30)).lerp(LEA2, Math.abs(u - 0.5) > 0.4 ? 0.6 : 0); return karr(_c); } })), lea);
    { const A2 = hAtC(0.05, 0.018, beltOff(0) + 0.006);
      for (const [dx, dy, w, h] of [[0, 0.027, 0.046, 0.006], [0, -0.027, 0.046, 0.006], [-0.021, 0, 0.006, 0.06], [0.021, 0, 0.006, 0.06], [0.004, 0, 0.034, 0.004]]) KC.place(gC, box(IRN), steel, A2.p.clone().addScaledVector(A2.du, dx).addScaledVector(A2.dv, dy), A2.n, A2.du, w, 0.006, h);
      mk(gC, KC.memo('kh:tip', () => KC.band((t) => { const B2 = hAtC(-0.09, 0.0 - t * 0.12, 0.0215); return { p: B2.p, n: B2.n }; }, 0.04, 0.005, 6, { c: karr(LEA, 0.9) })), lea);
      const C2 = hAtC(-0.09, -0.118, 0.026); KC.place(gC, box(BRS), steel, C2.p, C2.n, C2.du, 0.042, 0.006, 0.02); }
    // the guige: the shield's strap, from the right hip over the left shoulder (under the pauldron), a brass buckle on the chest
    const guige = (t) => { const x = 0.165 - 0.32 * t, y = 0.046 + 0.459 * t, A2 = hAtC(aOf(x, y), y, 0.0195 + 0.002 * ksm(0.9, 1, t)); return { p: A2.p, n: A2.n }; };
    mk(gC, KC.memo('kh:guige', () => KC.band(guige, 0.04, 0.0045, 30, { us: [0, 0.2, 0.5, 0.8, 1], crown: 0.0006, col: (u, v, p) => { _c.copy(LEA).multiplyScalar(0.8 + 0.3 * nz(p.x * 25, p.y * 25, p.z * 25)).lerp(LEA2, Math.abs(u - 0.5) > 0.4 ? 0.5 : 0); return karr(_c); } })), lea);
    { const A2 = guige(0.42), d = guige(0.43).p.sub(A2.p).normalize(), side = KV3().crossVectors(d, A2.n);
      for (const [dx, dy, w, h] of [[0, 0.022, 0.05, 0.006], [0, -0.022, 0.05, 0.006], [-0.024, 0, 0.006, 0.05], [0.024, 0, 0.006, 0.05]]) KC.place(gC, box(BRS), steel, A2.p.clone().addScaledVector(d, dy).addScaledVector(side, dx).addScaledVector(A2.n, 0.0055), A2.n, side, w, 0.005, h);
      stud(gC, guige(0), BRS, 0.008, 0.004, 0.004); }
    // the rondel dagger on the left hip: a leather sheath with an iron chape and throat, a wooden grip between two iron discs
    { const dg = new THREE.Group(), A2 = hAtC(-1.32, -0.005, 0.035); dg.position.copy(A2.p); dg.rotation.set(0.18, 0, -0.22); gC.add(dg);
      const lat = (k, pts, c) => KC.memo('kh:dg' + k, () => KC.tint(new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(q[0], q[1])), 10), c));
      mk(dg, lat('sh', [[0.0005, -0.25], [0.005, -0.246], [0.0105, -0.2], [0.0155, -0.02], [0.016, 0.0], [0.0005, 0.0]], karr(LEA2, 1.1)), lea);
      mk(dg, lat('ch', [[0.0005, -0.256], [0.0058, -0.251], [0.0112, -0.205], [0.0118, -0.2], [0.0005, -0.2]], karr(IRN)), steel);
      mk(dg, lat('th', [[0.0005, -0.026], [0.0172, -0.026], [0.0172, 0.002], [0.0005, 0.002]], karr(IRN)), steel);
      mk(dg, lat('gd', [[0.0005, 0.004], [0.022, 0.004], [0.023, 0.007], [0.022, 0.01], [0.0005, 0.01]], karr(IRN)), steel);
      mk(dg, lat('gr', [[0.0005, 0.01], [0.0095, 0.01], [0.0115, 0.05], [0.0095, 0.09], [0.0005, 0.09]], karr(WOOD)), lea);
      mk(dg, lat('pm', [[0.0005, 0.09], [0.02, 0.09], [0.021, 0.094], [0.02, 0.098], [0.0005, 0.098]], karr(IRN)), steel); }
    // the pouch behind on the right, its flap buckled
    { const A2 = hAtC(2.35, -0.035, 0.05), q = new THREE.Quaternion().setFromUnitVectors(KV3(0, 0, 1), KV3(A2.n.x, 0, A2.n.z).normalize());
      const pb = (sx, sy, sz, dy, dz, c, m) => { const o = mk(gC, KC.memo('kh:pb' + c.getHex(), () => KC.tint(PG.rbox, karr(c))), m); o.position.copy(A2.p).addScaledVector(A2.n, dz).add(KV3(0, dy, 0)); o.quaternion.copy(q); o.scale.set(sx, sy, sz); return o; };
      pb(0.11, 0.095, 0.046, 0, -0.012, LEA, lea); pb(0.116, 0.05, 0.05, 0.026, -0.01, LEA2, lea); pb(0.012, 0.012, 0.006, 0.006, 0.016, BRS, steel); }
    // the cape: dark wool from the shoulders to the calves, folds deepening toward its hem, the hem worn ragged and muddy, a tear in it
    const capeF = (u, v) => {
      const s = 2 * u - 1, yt = 0.505 - 0.015 * s * s, yh = -0.62 + 0.012 * nz(s * 9, 1.3, 2.1) - 0.035 * Math.exp(-Math.pow((s - 0.37) / 0.035, 2)), y = yt + (yh - yt) * v;
      const top = hull(Math.PI - s * 1.05, Math.max(y, 0.25), 0.03), w = ksm(0, 0.22, v), xa = s * (0.205 + 0.13 * Math.pow(v, 1.15)), za = -(0.205 + 0.06 * v) * (1 - 0.55 * s * s);
      const fold = (0.008 + 0.024 * ksm(0.1, 1, v)) * (0.5 + 0.5 * Math.sin(s * Math.PI * 4.2 + 0.6 + 0.4 * Math.sin(v * 3)));
      return [top[0] + (xa - top[0]) * w, y, top[2] + (za - top[2]) * w - fold * w];
    };
    mk(gC, KC.memo('kh:cape', () => KC.sheet(capeF, { nu: 38, vs: KC.ends(26, 0.5, 'both'), th: 0.004, inner: 'full', inCol: 0.55, tile: [0.06, 0.06],
      col: (u, v, p, n) => clc(p, n, CAP, ksm(0.72, 1, v), 1 + 0.12 * (1 - ksm(0, 0.2, v))) })), wool);
    for (const s of [-1, 1]) { const A2 = KC.at(capeF, 0.5 + s * 0.47, 0.03); stud(gC, A2, BRS, 0.013, 0.006, 0.003); stud(gC, A2, BRS, 0.005, 0.009, 0.004); }

    // ======== below the waist (body): the fauld's three lames, a tasset at each side, the tabard's skirt before and behind
    const gB = grp(B);
    for (let k = 0; k < 3; k++) {
      const yt = 0.116 - 0.042 * k, f = (u, v) => { const a = (u - 0.5) * TAU, s = Math.sin(a), c = Math.cos(a), de = Math.min(v, 1 - v) * 0.054, o = 0.012 + 0.0065 * k + 0.007 * v + bead(de, 0.003, 0.004);
        const W = 0.209 + o, D = (c >= 0 ? 0.165 : 0.156) + o; return [W * Math.sign(s) * Math.pow(Math.abs(s), PW), yt - 0.054 * v, D * Math.sign(c) * Math.pow(Math.abs(c), PW)]; };
      const ff = (u, v) => f(1 - u, v);
      mk(gB, KC.memo('kh:fauld' + k, () => KC.sheet(ff, { nu: 34, vs: KC.ends(5, 0.6, 'both'), closedU: true, th: 0.0022, rim: 0.005, tile: [0.3, 0.3], col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.054) })), steel);
      for (const a of [-1.45, 1.45]) stud(gB, KC.at(ff, 0.5 - a / TAU, 0.45), ST, 0.0045, 0.0026, 0.0005);
    }
    const tassF = (u, v) => { const a = 1.32 + (u - 0.5) * 0.85, y = -0.02 - 0.17 * v, s = Math.sin(a), c = Math.cos(a), de = Math.min(Math.min(u, 1 - u) * 0.18, v * 0.17, (1 - v) * 0.17), o = 0.03 + 0.024 * v + bead(de, 0.003, 0.004) + 0.004 * Math.exp(-Math.pow((u - 0.5) / 0.08, 2));
      return [(0.205 + o) * Math.pow(s, PW), y, (0.16 + o) * Math.sign(c) * Math.pow(Math.abs(c), PW)]; };
    const tassT = (u, v) => tassF(1 - u, v), tassG = KC.memo('kh:tass', () => KC.sheet(tassT, { nu: 12, nv: 8, th: 0.0022, rim: 0.005, tile: [0.3, 0.3], col: (u, v, p) => stc(p, Math.min(Math.min(u, 1 - u) * 0.18, v * 0.17, (1 - v) * 0.17)) }));
    const gTs = [1, -1].map((sd) => { const g = grp(B, sd < 0); mk(g, tassG, steel); for (const u of [0.3, 0.7]) stud(g, KC.at(tassT, u, 0.06), ST, 0.0042, 0.0026); return g; });
    const skirtF = (back) => (u, v) => {
      const s = back ? 2 * u - 1 : 1 - 2 * u, x = s * (0.18 + 0.035 * v), y = 0.128 - 0.53 * v - 0.006 * (0.5 + 0.5 * nz(s * 30, 1, 2)) * ksm(0.85, 1, v), sg = back ? -1 : 1;
      const z0 = 0.192 + 0.03 * ksm(0, 0.22, v) + (back ? -0.006 : 0) + 0.008 * v - 0.062 * s * s * (1 - 0.3 * v) + (0.003 + 0.011 * v) * (0.6 * Math.sin(s * Math.PI * 3.2 + 0.8 + (back ? 1.7 : 0)) + 0.4 * Math.sin(s * Math.PI * 5.7 + 2.1));
      return [x, y, sg * z0];
    };
    // (a darned patch low on the front)
    const skCol = (back) => (u, v, p, n) => { const s = 2 * u - 1, d = Math.min((1 - Math.abs(s)) * 0.19, (1 - v) * 0.53), patch = !back && Math.abs(p.x + 0.07) < 0.032 + 0.004 * nz(p.y * 60, 1, 1) && Math.abs(p.y + 0.2) < 0.026 ? 0.82 : 1;
      return clc(p, n, d < 0.012 ? TABD : TAB, ksm(0.55, 1, v) * 0.8, patch); };
    for (const back of [0, 1]) mk(gB, KC.memo('kh:skirt' + back, () => KC.sheet(skirtF(back), { nu: 18, vs: KC.ends(14, 0.6, 'hi'), th: 0.003, rim: 0.006, edges: { v0: false }, tile: [0.0625, 0.0625], col: skCol(back) })), cloth);

    // ======== the arms and legs (built for the right, mirrored for the left)
    const copF = (u, v) => { const ph = (u - 0.5) * TAU, tm = 1.55 + 0.42 * Math.cos(ph), th = 0.04 + v * (tm - 0.04), dx = Math.cos(ph) * Math.sin(th), dy = Math.cos(th), dz = Math.sin(ph) * Math.sin(th), b = bead((1 - v) * tm * 0.118);
      return [0.012 + (0.118 + b) * dx, -0.04 + (0.115 + b) * dy, (0.128 + b) * dz]; };
    const lameF = (k) => (u, v) => { const ph = (u - 0.5) * 3.0, r = 0.103 + 0.003 * k + 0.013 * Math.pow(v, 1.5) + bead((1 - v) * 0.066, 0.0036, 0.005) + 0.0012 * Math.exp(-Math.pow(v * 0.066 / 0.004, 2)); return [0.006 + r * Math.cos(ph), -0.088 - 0.048 * k - v * 0.066, r * 1.05 * Math.sin(ph)]; };
    const tubeF = (y0, y1, rx, rz, cx, cz) => (u, v) => { const a = (u - 0.5) * TAU, y = y0 + (y1 - y0) * v, de = Math.min(v, 1 - v) * Math.abs(y1 - y0), R = bead(de, 0.003, 0.004); return [(cx || 0) + (rx(v) + R) * Math.cos(a), y, (cz || 0) + (rz(v) + R) * Math.sin(a)]; };
    const capF = (C0, ax, R, tm) => { const A0 = ax.clone().normalize(), B0 = KV3(0, 1, 0).cross(A0); if (B0.lengthSq() < 0.01) B0.set(1, 0, 0); B0.normalize(); const C1 = KV3().crossVectors(A0, B0);
      return (u, v) => { const ps = -u * TAU, th = 0.015 + v * (tm - 0.015), b = bead((1 - v) * tm * R[1], 0.0034, 0.0045), ca = Math.cos(th) * (R[0] + b), sa = Math.sin(th) * (R[1] + b), cp = Math.cos(ps), sp = Math.sin(ps);
        return [C0.x + A0.x * ca + (B0.x * cp + C1.x * sp) * sa, C0.y + A0.y * ca + (B0.y * cp + C1.y * sp) * sa, C0.z + A0.z * ca + (B0.z * cp + C1.z * sp) * sa]; }; };
    const capCol = (tm, R) => (u, v, p) => stc(p, (1 - v) * tm * R);
    const pieces = {
      // the pauldron: a great cop over the shoulder, three lames under it round the outside of the arm (riveted at their ends and
      // middles, their lower edges rolled), brass rivets along the cop's edge; a short tube of plate under them
      sh: (g) => {
        mk(g, KC.memo('kh:cop', () => KC.sheet(copF, { nu: 30, vs: KC.ends(12, 0.6, 'hi'), closedU: true, th: 0.0025, rim: 0.007, edges: { v0: false }, tile: [0.3, 0.3], col: (u, v, p) => stc(p, (1 - v) * (1.55 + 0.42 * Math.cos((u - 0.5) * TAU)) * 0.118) })), steel);
        for (let k = 0; k < 3; k++) { const f = lameF(k); mk(g, KC.memo('kh:lame' + k, () => KC.sheet(f, { nu: 18, vs: KC.ends(6, 0.6, 'both'), th: 0.0022, rim: 0.005, tile: [0.3, 0.3], col: (u, v, p) => stc(p, Math.min(1 - v, v, (0.5 - Math.abs(u - 0.5)) * 3) * 0.066) })), steel); for (const u of [0.03, 0.5, 0.97]) stud(g, KC.at(f, u, 0.32), ST, 0.0042, 0.0026); }
        mk(g, KC.memo('kh:rere', () => KC.sheet(tubeF(-0.2, -0.3, () => 0.07, () => 0.072, 0.004, 0), { nu: 18, nv: 3, closedU: true, th: 0.002, rim: 0, tile: [0.3, 0.3], col: (u, v, p) => stc(p, 0.03) })), steel);
        for (const u of [0.34, 0.42, 0.5, 0.58, 0.66]) stud(g, KC.at(copF, u, 0.9), BRS, 0.005, 0.003);
        stud(g, KC.at(copF, 0.5, 0), ST, 0.006, 0.003, -0.001);
      },
      // the couter with its fan on the outside, the vambrace closed by two straps, their buckles inside the arm
      el: (g) => {
        const cou = capF(KV3(0.01, -0.005, -0.018), KV3(0.5, -0.05, -0.86), [0.046, 0.066], 1.1), fan = capF(KV3(0.046, -0.01, 0.0), KV3(1, 0, 0.1), [0.012, 0.06], 1.35);
        mk(g, KC.memo('kh:cou', () => KC.sheet(cou, { nu: 18, vs: KC.ends(6, 0.6, 'hi'), closedU: true, th: 0.0022, rim: 0.004, edges: { v0: false }, tile: [0.3, 0.3], col: capCol(1.1, 0.066) })), steel);
        mk(g, KC.memo('kh:fan', () => KC.sheet(fan, { nu: 16, vs: KC.ends(5, 0.6, 'hi'), closedU: true, th: 0.002, rim: 0.004, edges: { v0: false }, tile: [0.3, 0.3], col: capCol(1.35, 0.06) })), steel);
        stud(g, KC.at(fan, 0, 0), BRS, 0.006, 0.003, -0.001);
        const vam = tubeF(-0.045, -0.268, (v) => 0.058 - 0.012 * v + 0.007 * (1 - ksm(0, 0.15, v)), (v) => 0.062 - 0.015 * v + 0.007 * (1 - ksm(0, 0.15, v)), 0, 0);
        mk(g, KC.memo('kh:vam', () => KC.sheet(vam, { nu: 20, vs: KC.ends(8, 0.7, 'both'), closedU: true, th: 0.002, rim: 0, tile: [0.3, 0.3], col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.22) })), steel);
        for (const v of [0.34, 0.76]) { mk(g, KC.memo('kh:vs' + v, () => KC.band((t) => { const A2 = KC.at(vam, t, v); return { p: A2.p, n: A2.n }; }, 0.014, 0.0022, 22, { c: karr(LEA, 0.9) })), lea);
          const A2 = KC.at(vam, 0, v); KC.put(g, box(IRN), steel, A2.p.addScaledVector(A2.n, 0.003), A2.n, 0.018, 0.004, 0.02); }
      },
      // the gauntlet: a flared cuff, a plate over the back of the hand, three lames over the fingers, a cap over the thumb
      hand: (g) => {
        mk(g, KC.memo('kh:cuff', () => KC.sheet(tubeF(0.068, -0.012, (v) => 0.07 - 0.02 * v, (v) => 0.064 - 0.022 * v, 0, -0.002), { nu: 18, vs: KC.ends(4, 0.6, 'both'), closedU: true, th: 0.002, rim: 0.004, tile: [0.3, 0.3], col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.08) })), steel);
        const part = (y0, y1, rx, rz, cz, span, k) => { const f = (u, v) => { const a = -Math.PI / 2 + (u - 0.5) * span * 2, y = y0 + (y1 - y0) * v, de = Math.min(v, 1 - v) * Math.abs(y1 - y0), b = bead(de, 0.0024, 0.003); return [(rx + b) * Math.cos(a), y, cz + (rz + b) * Math.sin(a)]; };
          mk(g, KC.memo('kh:gp' + k, () => KC.sheet(f, { nu: 10, vs: [0, 0.25, 0.75, 1], th: 0.002, rim: 0.003, tile: [0.3, 0.3], col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.04) })), steel); };
        part(-0.008, -0.054, 0.05, 0.038, 0.004, 1.7, 0);
        for (let k = 0; k < 3; k++) part(-0.05 - 0.016 * k, -0.07 - 0.016 * k, 0.05 - 0.002 * k, 0.03, 0.008, 1.45, k + 1);
        const tb = capF(KV3(-0.04, -0.016, 0.018), KV3(-1, 0.1, 0.35), [0.016, 0.022], 1.1);
        mk(g, KC.memo('kh:thumb', () => KC.sheet(tb, { nu: 12, nv: 4, closedU: true, th: 0.0018, rim: 0.003, edges: { v0: false }, col: capCol(1.1, 0.022) })), steel);
      },
      // the cuisse over the front and outside of the thigh, a ridge down it, two straps round the back
      hip: (g) => {
        const cuF = (u, v) => { const a = -0.75 + u * (Math.PI / 2 + 1.7), y = -0.04 - 0.33 * v, rx = ktab([[0, 0.106], [0.35, 0.112], [0.8, 0.096], [1, 0.088]], v), de = Math.min(v * 0.33, (1 - v) * 0.33, Math.min(u, 1 - u) * 0.3), b = bead(de, 0.0032, 0.0045) + 0.005 * Math.exp(-Math.pow((a - Math.PI / 2) / 0.18, 2));
          return [(rx + b) * Math.cos(a), y, 0.005 + (rx + 0.005 + b) * Math.sin(a)]; };
        mk(g, KC.memo('kh:cuisse', () => KC.sheet(cuF, { us: KC.ends(16, 0.7, 'both'), vs: KC.ends(10, 0.7, 'both'), th: 0.0022, rim: 0.004, tile: [0.3, 0.3], col: (u, v, p) => stc(p, Math.min(v * 0.33, (1 - v) * 0.33, Math.min(u, 1 - u) * 0.3)) })), steel);
        for (const y of [-0.12, -0.29]) { const k = Math.sqrt(Math.max(0.05, 1 - Math.pow((y + 0.19) / 0.25, 2)));
          mk(g, KC.memo('kh:cs' + y, () => KC.band((t) => { const a = Math.PI / 2 + 0.95 + t * (TAU - 1.7 - Math.PI / 2); return { p: KV3((0.093 * k + 0.004) * Math.cos(a), y, 0.005 + (0.1 * k + 0.004) * Math.sin(a)), n: KV3(Math.cos(a), 0, Math.sin(a)) }; }, 0.018, 0.0025, 16, { c: karr(LEA, 0.85) })), lea); }
        for (const u of [0.06, 0.94]) for (const v of [0.24, 0.76]) stud(g, KC.at(cuF, u, v), ST, 0.0042, 0.0026);
      },
      // the poleyn with its wing, the greave (its hinge outside, its straps inside), the sabaton's lames over the boot
      kn: (g) => {
        const pol = capF(KV3(0, 0.0, 0.03), KV3(0, 0.02, 1), [0.04, 0.072], 1.1), wing = capF(KV3(0.062, -0.006, 0.012), KV3(1, 0, 0.25), [0.012, 0.055], 1.3);
        mk(g, KC.memo('kh:pol', () => KC.sheet(pol, { nu: 18, vs: KC.ends(6, 0.6, 'hi'), closedU: true, th: 0.0022, rim: 0.004, edges: { v0: false }, tile: [0.3, 0.3], col: capCol(1.1, 0.072) })), steel);
        mk(g, KC.memo('kh:wing', () => KC.sheet(wing, { nu: 16, vs: KC.ends(5, 0.6, 'hi'), closedU: true, th: 0.002, rim: 0.004, edges: { v0: false }, tile: [0.3, 0.3], col: capCol(1.3, 0.055) })), steel);
        stud(g, KC.at(wing, 0, 0), BRS, 0.006, 0.003, -0.001);
        const grF = (u, v) => { const a = (u - 0.5) * TAU, y = -0.046 - 0.324 * v, s = Math.sin(a), de = Math.min(v, 1 - v) * 0.324, b = bead(de, 0.003, 0.004);
          const rx = ktab([[0, 0.074], [0.25, 0.078], [0.55, 0.071], [0.85, 0.069], [1, 0.073]], v), rzf = ktab([[0, 0.07], [0.3, 0.072], [0.55, 0.079], [0.85, 0.081], [1, 0.088]], v), rzb = ktab([[0, 0.08], [0.22, 0.095], [0.45, 0.086], [0.7, 0.076], [1, 0.078]], v);
          return [(rx + b) * Math.cos(a), y, -0.005 + ((s > 0 ? rzf : rzb) + b + 0.005 * Math.exp(-Math.pow((a - Math.PI / 2) / 0.2, 2))) * s]; };
        mk(g, KC.memo('kh:greave', () => KC.sheet(grF, { nu: 22, vs: KC.ends(12, 0.7, 'both'), closedU: true, th: 0.0022, rim: 0, tile: [0.3, 0.3], col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.324, null, 1 - 0.25 * ksm(0.5, 1, v)) })), steel);
        for (const v of [0.2, 0.78]) { const A2 = KC.at(grF, 0.5, v); KC.put(g, box(IRN), steel, A2.p.clone().addScaledVector(A2.n, 0.002), A2.n, 0.012, 0.004, 0.03); const Bi = KC.at(grF, 0, v); KC.put(g, box(LEA2), lea, Bi.p.clone().addScaledVector(Bi.n, 0.002), Bi.n, 0.014, 0.003, 0.04); KC.put(g, box(IRN), steel, Bi.p.clone().addScaledVector(Bi.n, 0.004), Bi.n, 0.016, 0.003, 0.018); }
        const yTop = (z) => ktab([[-0.03, -0.342], [0.05, -0.352], [0.1, -0.368], [0.14, -0.384], [0.185, -0.41]], z) + 0.013;
        [[-0.01, 0.052], [0.042, 0.095], [0.085, 0.138], [0.128, 0.19]].forEach((q, k) => {
          const toe = k === 3, f = (u, v) => { const ps = -(u - 0.5) * Math.PI * 0.94, z = q[0] + (q[1] - q[0]) * v, kk = toe ? Math.sqrt(Math.max(0.02, 1 - Math.pow(Math.max(0, z - (q[1] - 0.034)) / 0.036, 2))) : 1, h = yTop(z) + 0.0035 * v + 0.43;
            const de = Math.min(v, 1 - v) * (q[1] - q[0]), b = bead(de, 0.0024, 0.003); return [(0.059 + b) * kk * Math.sin(ps), -0.43 + (h + b) * Math.cos(ps) * (toe ? Math.max(0.35, kk) : 1), z]; };
          mk(g, KC.memo('kh:sab' + k, () => KC.sheet(f, { nu: 12, vs: toe ? KC.lin(5) : [0, 0.25, 0.75, 1], th: 0.0022, rim: 0.003, tile: [0.3, 0.3], col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.05, null, 0.85) })), steel);
        });
      },
    };
    const gS = A.map((a, i) => grp(a.sh, i === 0)), gE = A.map((a, i) => grp(a.el, i === 0)), gN = A.map((a, i) => grp(a.hand, i === 0));
    const gT = L.map((l, i) => grp(l.hip, i === 0)), gK = L.map((l, i) => grp(l.kn, i === 0));
    for (let i = 0; i < 2; i++) { pieces.sh(gS[i]); pieces.el(gE[i]); pieces.hand(gN[i]); pieces.hip(gT[i]); pieces.kn(gK[i]); }
    // the flesh under the helm and the suit under the vambraces and greaves are not drawn
    KC.hide(J, [[H, M.skin], [H, M.eye], [Ch, M.skin], [A[0].el, M.suit], [A[1].el, M.suit], [L[0].kn, M.suit], [L[1].kn, M.suit]]);
    // each bone's pieces put together
    KC.merge(J, [gH], 'kh:H'); KC.merge(J, [gC], 'kh:C'); KC.merge(J, [gB], 'kh:B');
    for (const g of gTs) KC.merge(J, [g], 'kh:Ts');
    for (const [gs, k] of [[gS, 'S'], [gE, 'E'], [gN, 'N'], [gT, 'T'], [gK, 'K']]) for (const g of gs) KC.merge(J, [g], 'kh:' + k);
  }

  // ---- the mage (AV.dress): a long robe of wool dyed a dusky purple, crossed over at the front and bound at its edges with dull
  // ochre embroidery; a hooded cowl with a deep face, its lining dark, a shoulder cape fastened at the throat by a brass clasp; a cord
  // of undyed wool knotted at the waist, its tasselled ends hanging; from the cord a girdle book on its leather tail, two leather
  // cases with brass caps (the element cores), a bundle of written paper charms. A grey-bearded face in the hood's shadow, its eyes
  // glowing faintly; small orbs turning about him.
  function dressMage(J, K) {
    const { PG, mat, add } = K, H = J.head, Ch = J.chest, B = J.body, A = J.arms, L = J.legs, M = J.M;
    J.hood.visible = false;
    const wool = KC.grain(mat('kc_mg_wool', 0xffffff, { roughness: 1 }), 'wool', 0.9);
    const matte = mat('kc_mg_matte', 0xffffff, { roughness: 0.82 }), metal = mat('kc_mg_metal', 0xffffff, { roughness: 0.5, metalness: 0.82 });

    const ROBE = KCOL(0x4a3a60), HOODC = KCOL(0x3e3052), CAPEC = KCOL(0x3a2d4c), OCH = KCOL(0x806838), MUD = KCOL(0x2e2824), FADE = KCOL(0x847c8a);
    const CORD = KCOL(0x786a50), LEA = KCOL(0x3e2c1e), LEA2 = KCOL(0x2a1d14), PAPER = KCOL(0xb8aa88), INK = KCOL(0x201a16), SEAL = KCOL(0x6e2c1e), BRS = KCOL(0x86703c);
    const _c = new THREE.Color(), TAU = Math.PI * 2;
    // wool: dyed unevenly, faded where the weather falls on it, muddied toward a hem (hem 0..1)
    const clc = (p, n, base, hem, k) => {
      const n1 = nz2(p.x * 5 + 0.7, p.y * 4 + 2.1, p.z * 5 + 1.3), n2 = nz(p.x * 23, p.y * 19 + 1, p.z * 21 + 3);
      _c.copy(base).multiplyScalar(0.9 + 0.2 * n1 + 0.05 * n2).lerp(FADE, Math.max(0, n.y) * 0.16);
      if (hem) _c.lerp(MUD, Math.min(0.8, hem * (0.75 + 0.35 * n1))); return karr(_c, k);
    };
    // embroidery: an ochre band of small blocks of stitching, worn darker in places
    const emb = (u, v, p) => { const st = (Math.sin(v * 260) > 0 ? 1 : 0.78) * (Math.abs(u - 0.5) > 0.36 ? 0.7 : 1); _c.copy(OCH).multiplyScalar(st * (0.85 + 0.25 * nz(p.x * 40, p.y * 40, p.z * 40))); return karr(_c); };
    const grp = (parent, mirror) => { const g = new THREE.Group(); if (mirror) g.scale.x = -1; parent.add(g); J.dressed.push(g); return g; };
    const mk = (g, geo, m) => { const o = new THREE.Mesh(geo, m); g.add(o); return o; };
    const hem = (d, h, w) => h * Math.exp(-Math.pow((d - w) / (w * 0.7), 2));
    const ring = (f, v, w, n, key) => KC.memo(key, () => KC.band((t) => { const A2 = KC.at(f, t, v); return { p: A2.p, n: A2.n }; }, w, 0.0015, n, { lift: 0.0006, col: emb, tile: [0.05, 0.05] }));

    // ======== the cowl (head): a hood with a deep opening for the face, its edge turned back and thick, a soft point behind
    const HY = [[0, -0.09], [0.12, -0.042], [0.25, 0.015], [0.45, 0.095], [0.62, 0.175], [0.78, 0.24], [0.9, 0.285], [1, 0.305]];
    const HXx = [[0, 0.124], [0.12, 0.12], [0.25, 0.124], [0.45, 0.131], [0.62, 0.134], [0.78, 0.124], [0.9, 0.092], [1, 0.003]];
    const HZf = [[0, 0.13], [0.12, 0.125], [0.25, 0.128], [0.45, 0.138], [0.62, 0.15], [0.78, 0.155], [0.9, 0.118], [1, 0.003]];
    const HZb = [[0, 0.124], [0.12, 0.13], [0.25, 0.148], [0.45, 0.158], [0.62, 0.17], [0.78, 0.182], [0.9, 0.165], [1, 0.004]];
    const HCz = [[0, -0.01], [0.5, 0.0], [0.8, -0.02], [1, -0.05]], A0 = [[0, 0.42], [0.07, 0.46], [0.15, 0.54], [0.27, 0.66], [0.42, 0.74], [0.6, 0.7], [0.72, 0.48], [0.8, 0.2], [0.86, 0], [1, 0]];
    const hoodF = (u, v) => {
      const a0 = Math.max(0, ktab(A0, v)), a = a0 + u * (TAU - 2 * a0), y = ktab(HY, v), X = ktab(HXx, v), c = Math.cos(a), Z = c >= 0 ? ktab(HZf, v) : ktab(HZb, v), cz = ktab(HCz, v);
      const d = Math.min(u, 1 - u) * (TAU - 2 * a0) * X, rk = ksm(0.03, 0.2, a0), bd = rk * hem(d, 0.0055, 0.009), fw = rk * 0.012 * Math.exp(-d / 0.05);
      const fold = (0.0045 * Math.sin(a * 4 + v * 5 + 0.5) + 0.0025 * Math.sin(a * 7 - v * 9)) * ksm(0.2, 0.85, v) * (1 - rk * Math.exp(-d / 0.03)) * (v < 0.97 ? 1 : 0);
      return [(X + bd + fold) * Math.sin(a), y, cz + (Z + bd + fold) * c + fw * Math.max(0, c)];
    };
    const gHd = grp(H);
    mk(gHd, KC.memo('km:hood', () => KC.sheet(hoodF, { us: KC.ends(42, 0.7, 'both'), nv: 25, th: 0.004, inner: 'full', inCol: 0.32, edges: { v1: false }, tile: [0.06, 0.06],
      col: (u, v, p, n) => { const a0 = Math.max(0, ktab(A0, v)), d = Math.min(u, 1 - u) * (TAU - 2 * a0) * 0.14, sh = ksm(0.03, 0.2, a0) * Math.exp(-d / 0.05); return clc(p, n, HOODC, 0, 1 - 0.25 * sh); } })), wool);
    // (the eyes of the man under it hold a faint light)
    if (!J.near) { const gE = grp(H); gE.add(MEN.glow('mage', 0x8a6cff)); }

    if (J.cutNew) { KC.merge(J, [gHd], 'km:H'); orbsOn(); return; }
    // ======== the robe's body (chest): wool over the chest, bloused over the cord, its left front crossed over the right
    const MW = [[-0.04, 0.2], [0.1, 0.19], [0.22, 0.212], [0.34, 0.224], [0.47, 0.232]], MF = [[-0.04, 0.143], [0.1, 0.14], [0.22, 0.152], [0.32, 0.156], [0.47, 0.13]], MB = [[-0.04, 0.139], [0.15, 0.135], [0.3, 0.148], [0.47, 0.14]];
    const hullM = KC.hull(MW, MF, MB, 0.9), aOfM = KC.aOf(MW, 0.9), xl = (y) => 0.03 + 0.12 * Math.max(0, y);
    const torsoOff = (a, y) => { const s = Math.sin(a), c = Math.cos(a), x = ktab(MW, y) * Math.sign(s) * Math.pow(Math.abs(s), 0.9);
      return 0.004 + 0.011 * ksm(-0.005, 0.04, y) * ksm(0.17, 0.05, y) + (0.004 * Math.sin(a * 11 + 2 * Math.sin(y * 7)) + 0.002 * Math.sin(a * 5 + y * 9)) * ksm(0.22, 0.03, y) + (c > 0.3 ? 0.0035 * ksm(-0.004, 0.003, x - xl(y)) : 0); };
    const torsoF = (u, v) => { const a = (u - 0.5) * TAU, y = -0.04 + 0.51 * v; return hullM(a, y, torsoOff(a, y)); };
    const gC = grp(Ch);
    mk(gC, KC.memo('km:torso', () => KC.sheet(torsoF, { nu: 44, nv: 14, closedU: true, th: 0.003, rim: 0.006, edges: { v1: false }, tile: [0.06, 0.06], col: (u, v, p, n) => clc(p, n, ROBE, 0, 1 - 0.15 * ksm(0.12, 0.0, p.y)) })), wool);
    mk(gC, KC.memo('km:tband', () => KC.band((t) => { const y = 0.005 + t * 0.29, x = xl(y) + 0.009, a = aOfM(x, y), A2 = KC.at((uu, vv) => hullM(uu, vv, torsoOff(uu, vv)), a, y); return { p: A2.p, n: A2.n }; }, 0.018, 0.0015, 24, { lift: 0.0005, col: emb, tile: [0.05, 0.05] })), wool);
    // the shoulder cape: from a low collar out over the shoulders, its folds deepening to an embroidered hem; a brass clasp at the throat
    const CYs = [[0, 0.56], [0.12, 0.574], [0.25, 0.566], [0.4, 0.538], [0.6, 0.48], [1, 0.32]], CYf = [[0, 0.56], [0.15, 0.53], [0.4, 0.44], [1, 0.27]];
    const CW = [[0, 0.1], [0.12, 0.17], [0.25, 0.25], [0.4, 0.305], [0.6, 0.338], [1, 0.352]], CF = [[0, 0.098], [0.15, 0.142], [0.4, 0.172], [1, 0.192]], CB = [[0, 0.1], [0.15, 0.142], [0.4, 0.17], [1, 0.188]];
    const capeF = (u, v) => { const a = -(u - 0.5) * TAU, s = Math.sin(a), c = Math.cos(a), q = s * s, y = ktab(CYf, v) * (1 - q) + ktab(CYs, v) * q - 0.004 * (0.5 + 0.5 * nz(a * 4, 1, 1)) * ksm(0.85, 1, v);
      const fold = 0.007 * Math.pow(v, 1.5) * (0.6 * Math.sin(a * 8 + 0.7) + 0.4 * Math.sin(a * 13 + 2)), W = ktab(CW, v) + fold, D = (c >= 0 ? ktab(CF, v) : ktab(CB, v)) + fold;
      return [W * Math.sign(s) * Math.pow(Math.abs(s), 0.9), y, D * Math.sign(c) * Math.pow(Math.abs(c), 0.9)]; };
    mk(gC, KC.memo('km:cape', () => KC.sheet(capeF, { nu: 50, vs: KC.ends(14, 0.5, 'hi'), closedU: true, th: 0.004, inner: 'full', inCol: 0.42, tile: [0.06, 0.06], col: (u, v, p, n) => clc(p, n, CAPEC, 0, 1) })), wool);
    mk(gC, ring(capeF, 0.93, 0.02, 80, 'km:cring'), wool);
    { const bx = KC.memo('km:brs', () => KC.tint(new THREE.SphereGeometry(1, 10, 4, 0, TAU, 0, Math.PI / 2), karr(BRS))), lk = KC.memo('km:link', () => KC.tint(new THREE.TorusGeometry(1, 0.28, 4, 8), karr(BRS, 0.85)));
      const P1 = KC.at(capeF, 0.5 - 0.045, 0.1), P2 = KC.at(capeF, 0.5 + 0.045, 0.1);
      for (const Pq of [P1, P2]) KC.put(gC, bx, metal, Pq.p.clone().addScaledVector(Pq.n, 0.002), Pq.n, 0.013, 0.005, 0.013);
      for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4, p = P1.p.clone().lerp(P2.p, t).addScaledVector(P1.n, 0.006); p.y -= 0.012 * Math.sin(Math.PI * t); const o = KC.put(gC, lk, metal, p, KV3(0, 0, 1), 0.006, 0.006, 0.006, 0); o.rotation.set(0, i % 2 ? Math.PI / 2 : 0, 0); } }
    // the cord: three strands twisted, round the waist, knotted on the left, its two ends hanging with tassels
    const cordAt = (a, y, off) => KC.at((uu, vv) => hullM(uu, vv, off), a, y);
    const tube = (cen, rf, nu, nv, key, cc) => KC.memo(key, () => KC.sheet((u, v) => {
      const e = 0.002, c0 = cen(v), c1 = cen(Math.min(1, v + e)), c2 = cen(Math.max(0, v - e)), T = c1.p.clone().sub(c2.p).normalize(), N0 = c0.n.clone().addScaledVector(T, -c0.n.dot(T)).normalize(), Bn = KV3().crossVectors(T, N0), th = u * TAU, r = rf(th, v);
      const q = c0.p.clone().addScaledVector(N0, r * Math.cos(th)).addScaledVector(Bn, r * Math.sin(th)); return [q.x, q.y, q.z]; }, { us: KC.lin(nu), vs: KC.lin(nv), closedU: true, col: (u, v, p) => { _c.copy(CORD).multiplyScalar(cc * (0.82 + 0.3 * nz(p.x * 30, p.y * 30, p.z * 30))); return karr(_c); } }));
    mk(gC, tube((t) => { const a = (t - 0.5) * TAU, A2 = cordAt(a, 0.0, 0.017); return { p: A2.p, n: A2.n }; }, (th, v) => 0.0072 + 0.0024 * Math.pow(0.5 + 0.5 * Math.cos(3 * th - v * TAU * 46), 2), 8, 110, 'km:cord', 1), matte);
    const KN = cordAt(-0.5, 0.0, 0.026);
    KC.put(gC, KC.memo('km:knot', () => KC.tint(new THREE.TorusKnotGeometry(0.011, 0.0045, 48, 6, 2, 3), karr(CORD, 0.9))), matte, KN.p, KN.n, 1, 1, 1).rotateX(Math.PI / 2);
    [[0.3, -0.012, 0], [0.25, 0.016, 1]].forEach(([len, dx, k]) => {
      const S = KN.p.clone().addScaledVector(KN.n, -0.004), side = KN.du.clone(), cen = (t) => ({ p: S.clone().addScaledVector(side, dx * t + 0.006 * Math.sin(t * 3 + k)).add(KV3(0, -len * t, 0)).addScaledVector(KN.n, 0.006 + 0.03 * t * t), n: KN.n });
      mk(gC, tube(cen, (th, v) => 0.0058 + 0.002 * Math.pow(0.5 + 0.5 * Math.cos(3 * th - v * TAU * 10), 2), 7, 22, 'km:end' + k, 0.95), matte);
      const E = cen(1), tas = KC.memo('km:tassel', () => KC.tint(new THREE.LatheGeometry([[0.0005, 0.0], [0.008, -0.002], [0.0095, -0.01], [0.0075, -0.013], [0.011, -0.02], [0.016, -0.055], [0.013, -0.062], [0.0005, -0.063]].map((q) => new THREE.Vector2(q[0], q[1])), 9), karr(CORD, 0.85)));
      KC.put(gC, tas, matte, E.p, KV3(0, 1, 0), 1, 1, 1, k);
    });
    // the girdle book: hung upside down on the long tail of its leather cover, tucked under the cord; brass corners, two clasps
    { const a = -0.95, Pb = cordAt(a, -0.2, 0.075), N = KV3(Pb.n.x, 0, Pb.n.z).normalize(), X = KV3().crossVectors(KV3(0, 1, 0), N), bg = new THREE.Group();
      bg.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, KV3(0, 1, 0), N)); bg.position.copy(Pb.p); bg.rotateZ(0.12); bg.rotateX(-0.12); gC.add(bg);
      const bxG = (c) => KC.memo('km:bx' + c.getHex(), () => KC.tint(PG.rbox, karr(c))), pl = (g, c, m, sx, sy, sz, x, y, z) => { const o = mk(g, bxG(c), m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); return o; };
      pl(bg, LEA2, matte, 0.13, 0.172, 0.007, 0, 0, 0.019); pl(bg, LEA2, matte, 0.13, 0.172, 0.007, 0, 0, -0.019); pl(bg, LEA, matte, 0.016, 0.172, 0.046, -0.063, 0, 0); pl(bg, PAPER, matte, 0.12, 0.162, 0.032, 0.004, 0, 0);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) pl(bg, BRS, metal, 0.02, 0.02, 0.004, sx * 0.056, sy * 0.077, 0.023);
      for (const sy of [-0.05, 0.05]) { pl(bg, LEA, matte, 0.036, 0.013, 0.05, 0.066, sy, 0); pl(bg, BRS, metal, 0.012, 0.016, 0.006, 0.08, sy, 0.02); }
      bg.updateMatrix(); const top = KV3(0, -0.086, 0).applyMatrix4(bg.matrix), C2 = cordAt(a + 0.05, 0.0, 0.025);
      mk(gC, KC.memo('km:tail', () => KC.band((t) => ({ p: top.clone().lerp(C2.p, t).addScaledVector(N, 0.01 * Math.sin(Math.PI * t)), n: N }), 0.05, 0.003, 10, { c: karr(LEA2, 1.05) })), matte);
      KC.put(gC, KC.memo('km:tk', () => KC.tint(new THREE.TorusKnotGeometry(0.009, 0.004, 40, 6, 2, 3), karr(LEA2))), matte, C2.p.clone().addScaledVector(N, 0.012).add(KV3(0, 0.012, 0)), N, 1, 1, 1).rotateX(Math.PI / 2); }
    // two leather cases for the element cores, brass-capped, each hung from the cord by a thong
    [[0.95, 0.14], [1.3, -0.12]].forEach(([a, tilt], k) => {
      const Pc = cordAt(a, -0.13, 0.04), N = KV3(Pc.n.x, 0, Pc.n.z).normalize(), X = KV3().crossVectors(KV3(0, 1, 0), N), cg = new THREE.Group();
      cg.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, KV3(0, 1, 0), N)); cg.position.copy(Pc.p); cg.rotateZ(tilt); gC.add(cg);
      const lat = (n, pts, c) => KC.memo('km:cs' + n, () => KC.tint(new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(q[0], q[1])), 10), c));
      mk(cg, lat('b', [[0.0005, -0.1], [0.016, -0.1], [0.019, -0.095], [0.019, 0.09], [0.0005, 0.09]], karr(LEA, 0.95)), matte);
      mk(cg, lat('t', [[0.0005, 0.112], [0.017, 0.11], [0.0215, 0.1], [0.0215, 0.082], [0.0195, 0.08], [0.0005, 0.08]], karr(BRS)), metal);
      mk(cg, lat('e', [[0.0005, -0.112], [0.0175, -0.108], [0.0205, -0.098], [0.0205, -0.086], [0.0005, -0.086]], karr(BRS, 0.9)), metal);
      mk(cg, lat('r', [[0.0195, -0.01], [0.0208, -0.008], [0.0208, 0.002], [0.0195, 0.004]], karr(BRS, 0.8)), metal);
      cg.updateMatrix(); const T2 = KV3(0, 0.112, 0).applyMatrix4(cg.matrix), C2 = cordAt(a, 0.0, 0.022);
      mk(gC, KC.memo('km:thong' + k, () => KC.band((t) => ({ p: T2.clone().lerp(C2.p, t), n: N }), 0.008, 0.002, 4, { c: karr(LEA2) })), matte);
    });
    // the charms: three strips of paper written in ink, a red seal at the foot, hung in a fan from the cord
    { const Pt = cordAt(0.42, -0.012, 0.03), N = KV3(Pt.n.x, 0, Pt.n.z).normalize(), X = KV3().crossVectors(KV3(0, 1, 0), N);
      const hsh = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return s - Math.floor(s); };
      const strip = (k) => KC.memo('km:charm' + k, () => KC.sheet((u, v) => [(0.5 - u) * 0.03, -v * 0.11, 0.004 * Math.sin(v * 3 + k) + 0.002 * Math.sin(u * 3)], { nu: 6, nv: 20, th: 0.0008, inner: 'full', inCol: 0.85,
        col: (u, v) => { if (v > 0.84 && v < 0.95 && u > 0.28 && u < 0.72) return karr(SEAL); const ink = Math.abs(u - 0.5) < 0.28 && v > 0.08 && v < 0.8 && hsh(Math.floor(v * 18) + k * 7, Math.floor(u * 4)) > 0.52; _c.copy(PAPER).multiplyScalar(0.9 + 0.15 * hsh(u * 3, v * 5) - (Math.min(u, 1 - u, v, 1 - v) < 0.06 ? 0.2 : 0)); if (ink) _c.lerp(INK, 0.85); return karr(_c); } }));
      for (let k = 0; k < 3; k++) { const g = new THREE.Group(); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, KV3(0, 1, 0), N)); g.position.copy(Pt.p).addScaledVector(N, 0.004 + 0.002 * k); g.rotateZ((k - 1) * 0.16); gC.add(g); mk(g, strip(k), matte); } }

    // ======== the robe's skirt (body): to the ankles, folds deepening to the hem, the front edge crossed over, mud and wear at the hem
    const SW = [[0, 0.208], [0.12, 0.215], [0.3, 0.228], [0.6, 0.262], [1, 0.305]], SF = [[0, 0.155], [0.15, 0.17], [0.4, 0.2], [1, 0.255]], SB = [[0, 0.15], [0.15, 0.165], [0.4, 0.195], [1, 0.27]];
    const xo = (v) => 0.035 + 0.03 * v;
    const skirtF = (u, v) => {
      const a = -(u - 0.5) * TAU, s = Math.sin(a), c = Math.cos(a), yh = -0.885 + 0.03 * Math.pow(Math.max(0, c), 2) + 0.006 * nz(a * 5, 1.1, 2.3), y = 0.135 + (yh - 0.135) * v;
      const fold = (0.003 + 0.02 * Math.pow(v, 1.4)) * (0.55 * Math.sin(9 * a + 0.6 + 0.8 * Math.sin(v * 2.3)) + 0.3 * Math.sin(14 * a + 2.2 - v * 1.5) + 0.15 * Math.sin(23 * a + 1.1));
      const W = ktab(SW, v), x0 = W * Math.sign(s) * Math.pow(Math.abs(s), 0.9), ridge = c > 0.3 ? 0.0035 * ksm(-0.004, 0.004, x0 - xo(v)) : 0, D = (c >= 0 ? ktab(SF, v) : ktab(SB, v));
      return [(W + fold + ridge) * Math.sign(s) * Math.pow(Math.abs(s), 0.9), y, (D + fold + ridge) * Math.sign(c) * Math.pow(Math.abs(c), 0.9)];
    };
    const gB = grp(B);
    mk(gB, KC.memo('km:skirt', () => KC.sheet(skirtF, { nu: 66, vs: KC.ends(22, 0.5, 'hi'), closedU: true, th: 0.004, rim: 0.014, edges: { v0: false }, tile: [0.06, 0.06], col: (u, v, p, n) => clc(p, n, ROBE, ksm(0.8, 1, v) * 0.9 + 0.12 * ksm(0.4, 0.8, v)) })), wool);
    mk(gB, ring(skirtF, 0.945, 0.024, 90, 'km:sring'), wool);
    mk(gB, KC.memo('km:oband', () => KC.band((t) => { const v = 0.01 + t * 0.92, x = xo(v) + 0.011, W = ktab(SW, v), aa = Math.asin(Math.min(1, Math.pow(x / W, 1 / 0.9))), A2 = KC.at(skirtF, 0.5 - aa / TAU, v); return { p: A2.p, n: A2.n }; }, 0.02, 0.0015, 30, { lift: 0.0006, col: emb, tile: [0.05, 0.05] })), wool);

    // ======== the sleeves: loose to the elbow, then wide bell sleeves past the wrist, longer underneath, embroidered at the hem
    const upF = (u, v) => { const a = (u - 0.5) * TAU, r = 0.082 - 0.006 * v + 0.0045 * Math.sin(a * 5 + v * 3 + 0.4) + 0.004 * ksm(0.7, 1, v) * Math.sin(a * 7 + 1.1); return [0.004 + r * Math.cos(a), 0.07 - 0.38 * v, r * Math.sin(a)]; };
    const bellF = (u, v) => { const a = (u - 0.5) * TAU, yh = -0.315 - 0.07 * (0.5 - 0.5 * Math.sin(a)), y = 0.035 + (yh - 0.035) * v, d = (1 - v) * 0.35;
      const r = 0.064 + 0.06 * Math.pow(v, 1.6) + (0.0025 + 0.008 * Math.pow(v, 1.3)) * Math.sin(a * 6 + 0.5 + v * 2) + 0.003 * Math.sin(a * 11 + 1) + hem(d, 0.003, 0.006); return [r * Math.cos(a), y, r * Math.sin(a)]; };
    const gS = A.map((a, i) => grp(a.sh, i === 0)), gE = A.map((a, i) => grp(a.el, i === 0));
    for (let i = 0; i < 2; i++) {
      mk(gS[i], KC.memo('km:up', () => KC.sheet(upF, { nu: 22, nv: 8, closedU: true, tile: [0.06, 0.06], col: (u, v, p, n) => clc(p, n, ROBE, 0, 1) })), wool);
      mk(gE[i], KC.memo('km:bell', () => KC.sheet(bellF, { nu: 30, vs: KC.ends(10, 0.5, 'hi'), closedU: true, th: 0.004, inner: 'full', inCol: 0.32, edges: { v0: false }, tile: [0.06, 0.06], col: (u, v, p, n) => clc(p, n, ROBE, 0.15 * ksm(0.7, 1, v), 1) })), wool);
      mk(gE[i], ring(bellF, 0.9, 0.016, 44, 'km:bring'), wool);
    }
    // the suit under the robe is not drawn (the robe covers it); the boots, the gloves and the face are
    KC.hide(J, [[Ch, M.suit], [B, M.suit], [A[0].sh, M.suit], [A[1].sh, M.suit], [A[0].el, M.suit], [A[1].el, M.suit], [L[0].hip, M.suit], [L[1].hip, M.suit], [L[0].kn, M.suit], [L[1].kn, M.suit]]);
    function orbsOn() {
    // the orbs: small beads, each a core that takes the light about it (a dull glow of its own within) inside two faint shells of light,
    // the outer fainter, added to what is behind them - a soft glow in the dark, next to nothing in daylight (AV.orbTick gives them
    // the element's colour)
    const g = new THREE.Group(); g.position.set(0, 0.55, 0); B.add(g); J.dressed.push(g); J.orbs = g;
    const og = KC.memo('km:orb', () => new THREE.SphereGeometry(1, 14, 10));
    const shell = (op) => new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false });
    J.orbMats = { core: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x000000, roughness: 0.32, metalness: 0.05 }), in: shell(0.2), out: shell(0.08) };
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU, b = new THREE.Group(); b.name = 'orb'; b.position.set(Math.cos(a) * 0.5, Math.sin(a * 2) * 0.1, Math.sin(a) * 0.5); g.add(b);
      for (const [m, r] of [[J.orbMats.core, 0.0105], [J.orbMats.in, 0.0145], [J.orbMats.out, 0.02]]) { const o = new THREE.Mesh(og, m); o.scale.setScalar(r); o.frustumCulled = false; b.add(o); }
    }
    AV.orbTick(J, 0, null);
    // the face's shadow and age, laid once the face is melted (AV.dress calls it after)
    J.afterFuse = () => KC.shade(J, M.skin, (p) => {
      let k = 0.36 - 0.2 * ksm(0.1, 0.2, p.y);
      for (const s of [-1, 1]) { k *= 0.42 + 0.58 * ksm(0.5, 1.35, Math.hypot((p.x - s * 0.042) / 0.032, (p.y - 0.13) / 0.024)); k *= 0.8 + 0.2 * ksm(0.4, 1.2, Math.hypot((p.x - s * 0.062) / 0.03, (p.y - 0.075) / 0.03)); }
      k *= (1 + 0.18 * Math.exp(-Math.pow(p.x / 0.012, 2)) * ksm(0.08, 0.13, p.y) * ksm(0.09, 0.12, p.z)) * (0.55 + 0.45 * ksm(0.02, 0.09, p.z));
      return [k, k * 0.96, k * 0.93];
    });
    }
    orbsOn();
    KC.merge(J, [gHd], 'km:H'); KC.merge(J, [gC], 'km:C'); KC.merge(J, [gB], 'km:B');
    KC.cloth(J, [gB], { f: skirtF, top: 0.07, hip: 0, mid: -0.42, rx: 0.26, rz: 0.22, r: 0.1 });
    for (const g2 of gS) KC.merge(J, [g2], 'km:S');
    for (const g2 of gE) KC.merge(J, [g2], 'km:E');
  }

  // ---- the priest (AV.dress): a long vestment of thick undyed wool, a short mantle over its shoulders, the hood thrown back on them, a
  // white collar; a stole of wine-red cloth edged in gold round the neck and down to the knees, a silver cross on a chain on the breast,
  // cloth buttons down the front, a cross worked in braid on the back; a leather belt with a small prayer book and a string of beads.
  // The hems bound in dull gold braid, stitched, frayed and soiled at the foot; white linen at the wrists
  // the braid as a picture, one lozenge of it: across u, along v
  let braidT = null;
  function braidTex() {
    if (braidT) return braidT;
    const c = document.createElement('canvas'), g = (c.width = 64, c.height = 112, c.getContext('2d')), h = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5; return s - Math.floor(s); };
    g.fillStyle = '#4e3212'; g.fillRect(0, 0, 64, 112);
    for (const x of [0, 54]) { g.fillStyle = '#a67c34'; g.fillRect(x, 0, 10, 112); for (let y = 0; y < 112; y += 7) { g.fillStyle = 'rgba(40,22,4,0.5)'; g.fillRect(x, y, 10, 2); g.fillStyle = 'rgba(255,224,150,0.3)'; g.fillRect(x + 2, y + 3, 6, 2); } }
    g.lineWidth = 7; g.strokeStyle = '#b88e42'; g.beginPath(); for (const q of [-112, 0, 112]) { g.moveTo(32, q); g.lineTo(52, q + 56); g.lineTo(32, q + 112); g.lineTo(12, q + 56); g.lineTo(32, q); } g.stroke();
    g.fillStyle = '#caa050'; for (const q of [[32, 56, 6], [32, 0, 5], [32, 112, 5]]) { g.beginPath(); g.arc(q[0], q[1], q[2], 0, 7); g.fill(); }
    for (let i = 0; i < 420; i++) { g.fillStyle = h(i, 3) > 0.5 ? 'rgba(255,226,150,0.18)' : 'rgba(30,18,4,0.25)'; g.fillRect((h(i, 1) * 62) | 0, (h(i, 2) * 112) | 0, 2, 4); }
    braidT = new THREE.CanvasTexture(c); braidT.wrapS = braidT.wrapT = THREE.RepeatWrapping; braidT.colorSpace = THREE.SRGBColorSpace; braidT.anisotropy = 4; return braidT;
  }
  function dressPriest(J, K) {
    const { mat } = K, H = J.head, Ch = J.chest, B = J.body, A = J.arms, M = J.M;
    J.hood.visible = false;
    const wool = KC.grain(mat('kc_pr_wool', 0xffffff, { roughness: 1 }), 'weave', 0.9), gold = KC.grain(mat('kc_pr_gold', 0xfffffe, { roughness: 0.72, metalness: 0.35 }), 'weave', 0.8, true), hide = KC.grain(mat('kc_pr_hide', 0xfffffc, { roughness: 0.8 }), 'leather', 0.9);
    gold.map = braidTex();
    const linen = KC.grain(mat('kc_pr_linen', 0xfffffd, { roughness: 1 }), 'weave', 0.6);
    const matte = mat('kc_pr_matte', 0xffffff, { roughness: 0.8 }), metal = mat('kc_pr_metal', 0xffffff, { roughness: 0.42, metalness: 0.85 });
    const ROBE = KCOL(0xb4a78a), MANT = KCOL(0xa99b7c), FADE = KCOL(0xc8c0aa), MUD = KCOL(0x4a3f30), GRM = KCOL(0x6e6048), OCH = KCOL(0xb08a3e), OCHD = KCOL(0x6a4c20), WINE = KCOL(0x6a2a2a), WINED = KCOL(0x451a1c), WHT = KCOL(0xd8d4c8);
    const LEA = KCOL(0x49301e), LEA2 = KCOL(0x2a1c13), BRS = KCOL(0x9a7c40), SLV = KCOL(0x7c8084), WOOD = KCOL(0x4a2c1a), PAPER = KCOL(0xc4b692), THR = KCOL(0x7c6c4c);
    const _c = new THREE.Color(), TAU = Math.PI * 2, UPY = KV3(0, 1, 0), T6 = [0.06, 0.06];
    // wool: dyed by nothing but the sheep - uneven, yellower in places, paler where the weather falls on it, grey with handling, muddy at a hem
    const clc = (p, n, base, hem, k) => {
      const n1 = nz2(p.x * 5 + 2.7, p.y * 4 + 0.4, p.z * 5 + 1.9), n2 = nz(p.x * 25, p.y * 21 + 1, p.z * 23 + 3);
      _c.copy(base).multiplyScalar(0.97 + 0.05 * n1 + 0.03 * n2).lerp(FADE, Math.max(0, n.y) * 0.2).lerp(GRM, 0.16 * ksm(-0.4, 0.9, nz2(p.x * 1.6 + 4, p.y * 1.3, p.z * 1.6 + 2)));
      if (hem) _c.lerp(MUD, Math.min(0.8, hem * (0.7 + 0.45 * n1))); return karr(_c, k);
    };
    // gold braid (braidTex: lozenges between two cords), rubbed and dirty in places
    const braid = (u, v, p) => { const k = 0.88 + 0.14 * nz(p.x * 40, p.y * 40, p.z * 40) - 0.2 * ksm(0.1, 0.8, nz2(p.x * 6, p.y * 6, p.z * 6)); return [k, k * 0.98, k * 0.95]; }, US = [0, 0.5, 1];
    // running stitches: a thread now over, now under
    const stitch = (rep) => (u, v) => karr(THR, (v * rep) % 1 < 0.55 ? 1.15 : 0.5);
    const grp = (parent, mirror) => { const g = new THREE.Group(); if (mirror) g.scale.x = -1; parent.add(g); J.dressed.push(g); return g; };
    const mk = (g, geo, m) => { const o = new THREE.Mesh(geo, m); g.add(o); return o; };
    const hemR = (d, h, w) => h * Math.exp(-Math.pow((d - w) / (w * 0.7), 2));
    const ringAt = (f, v) => (t) => { const q = KC.at(f, t, v); return { p: q.p, n: q.n }; };
    // a hem's binding: the braid, a line of stitches above it
    const bind = (g, f, v, w, n, key, dv) => {
      mk(g, KC.memo(key, () => KC.band(ringAt(f, v), w, 0.0016, n, { lift: 0.0008, us: US, col: braid, tile: [w, w * 1.7] })), gold);
      mk(g, KC.memo(key + 's', () => KC.band(ringAt(f, v - dv), 0.0022, 0.0009, n, { lift: 0.0004, us: [0, 1], col: stitch(n / 2) })), matte);
    };
    // a strip laid along points { p, n } in a smooth line
    const along = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map((q) => q.p), false, 'centripetal'), N = pts.length - 1; return (t) => { const x = Math.min(N - 1e-4, Math.max(0, t * N)), i = x | 0; return { p: c.getPoint(t), n: pts[i].n.clone().lerp(pts[i + 1].n, x - i).normalize() }; }; };
    const crossGeo = () => KC.memo('kp:cross', () => {   // (a cross with its arms a little wider at the ends, 1 tall, its back at z = 0)
      const s = new THREE.Shape(), a = 0.06, b = 0.105, q = [[-b, 0.5], [b, 0.5], [a, 0.23], [0.34, 0.17 + b], [0.34, 0.17 - b], [a, 0.11], [b, -0.5], [-b, -0.5], [-a, 0.11], [-0.34, 0.17 - b], [-0.34, 0.17 + b], [-a, 0.23]];
      q.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.028, bevelSegments: 2, steps: 1 });
    });
    const tinted = (key, fn, c) => KC.memo(key + c.getHexString(), () => KC.tint(fn(), karr(c)));
    const face = (g, geo, m, p, n, sx, sy, sz, roll) => { const Z = n.clone().normalize(), X = KV3().crossVectors(UPY, Z).normalize(), Y = KV3().crossVectors(Z, X), o = mk(g, geo, m); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); if (roll) o.rotateZ(roll); o.position.copy(p); o.scale.set(sx, sy, sz); return o; };

    // ======== the vestment over the chest
    const MW = [[-0.04, 0.162], [0.1, 0.153], [0.22, 0.166], [0.34, 0.176], [0.47, 0.168]], MF = [[-0.04, 0.132], [0.1, 0.129], [0.22, 0.142], [0.32, 0.146], [0.47, 0.115]], MB = [[-0.04, 0.128], [0.15, 0.124], [0.3, 0.138], [0.47, 0.125]];
    const hull = KC.hull(MW, MF, MB, 0.9), aOf = KC.aOf(MW, 0.9);
    const tOff = (a, y) => { const x = ktab(MW, y) * Math.sin(a), f = Math.cos(a) > 0.3 ? 0.0028 * Math.exp(-Math.pow(x / 0.017, 6)) : 0;
      return 0.004 + 0.012 * ksm(0.012, 0.055, y) * ksm(0.18, 0.06, y) + (0.0045 * Math.sin(a * 10 + 2 * Math.sin(y * 7)) + 0.0022 * Math.sin(a * 17 + y * 9)) * ksm(0.24, 0.03, y) * (1 - 0.7 * ksm(0.8, 0.97, Math.cos(a))) + f; };
    const surfT = (u, v) => hull(u, v, tOff(u, v)), torsoF = (u, v) => surfT((u - 0.5) * TAU, -0.04 + 0.51 * v);
    const onT = (x, y, off, back) => { let a = aOf(x, y); if (back) a = Math.PI - a; const q = KC.at(surfT, a, y); q.p.addScaledVector(q.n, off || 0); return q; };
    const gC = grp(Ch);
    mk(gC, KC.memo('kp:torso', () => KC.sheet(torsoF, { nu: 64, nv: 18, closedU: true, th: 0.003, rim: 0.006, edges: { v1: false }, tile: T6, col: (u, v, p, n) => clc(p, n, ROBE, 0, 1 - 0.2 * ksm(0.1, 0.0, p.y)) })), wool);
    // the cross on the back, worked in braid
    mk(gC, KC.memo('kp:bk1', () => KC.band((t) => { const q = onT(0, 0.36 - t * 0.3, 0, true); return { p: q.p, n: q.n }; }, 0.03, 0.0016, 60, { lift: 0.001, us: US, col: braid, tile: [0.03, 0.05] })), gold);
    mk(gC, KC.memo('kp:bk2', () => KC.band((t) => { const q = onT((t - 0.5) * 0.2, 0.27, 0, true); return { p: q.p, n: q.n }; }, 0.03, 0.0016, 44, { lift: 0.0016, us: US, col: braid, tile: [0.03, 0.05] })), gold);
    // the side seams
    for (const s of [-1, 1]) mk(gC, KC.memo('kp:seam' + s, () => KC.band((t) => { const q = KC.at(surfT, s * 1.62, 0.36 - t * 0.33); return { p: q.p, n: q.n }; }, 0.003, 0.001, 60, { lift: 0.0003, us: [0, 1], col: stitch(30) })), matte);
    // ---- the mantle: over the shoulders from the neck to the top of the arm
    const CYs = [[0, 0.578], [0.12, 0.562], [0.25, 0.541], [0.42, 0.509], [0.62, 0.455], [0.8, 0.396], [1, 0.335]], CYf = [[0, 0.572], [0.15, 0.54], [0.4, 0.468], [1, 0.316]];
    const CW = [[0, 0.066], [0.12, 0.102], [0.25, 0.145], [0.42, 0.195], [0.62, 0.232], [0.8, 0.246], [1, 0.252]], CF = [[0, 0.063], [0.15, 0.104], [0.4, 0.147], [1, 0.17]], CB = [[0, 0.082], [0.15, 0.12], [0.4, 0.15], [1, 0.166]];
    const mantF = (u, v) => { const a = -(u - 0.5) * TAU, s = Math.sin(a), c = Math.cos(a), q = s * s, y = ktab(CYf, v) * (1 - q) + ktab(CYs, v) * q - 0.003 * (0.5 + 0.5 * nz(a * 4, 1, 1)) * ksm(0.85, 1, v);
      const fold = 0.0105 * Math.pow(v, 1.6) * (0.6 * Math.sin(a * 7 + 1.7) + 0.4 * Math.sin(a * 12 + 0.4)) * (1 - 0.6 * ksm(0.75, 0.97, c)), W = ktab(CW, v) + fold, D = (c >= 0 ? ktab(CF, v) : ktab(CB, v)) + fold;
      return [W * Math.sign(s) * Math.pow(Math.abs(s), 0.9), y, D * Math.sign(c) * Math.pow(Math.abs(c), 0.9)]; };
    mk(gC, KC.memo('kp:mant', () => KC.sheet(mantF, { nu: 60, vs: KC.ends(15, 0.5, 'hi'), closedU: true, th: 0.005, inner: 'full', inCol: 0.42, tile: T6, col: (u, v, p, n) => clc(p, n, MANT, 0.08 * ksm(0.8, 1, v), 1) })), wool);
    bind(gC, mantF, 0.92, 0.021, 160, 'kp:mring', 0.085);
    // ---- the hood lying back on the shoulders: a thick roll round the neck, open at the throat, its bag hanging behind
    const HR = [[0, 0.068], [0.14, 0.071], [0.28, 0.083], [0.42, 0.102], [0.58, 0.117], [0.75, 0.125], [1, 0.122]], HRb = [[0, 0.073], [0.14, 0.08], [0.28, 0.1], [0.42, 0.13], [0.58, 0.158], [0.75, 0.174], [1, 0.166]];
    const HYf = [[0, 0.52], [0.14, 0.556], [0.28, 0.578], [0.42, 0.576], [0.58, 0.55], [0.75, 0.52], [1, 0.488]], HYb = [[0, 0.52], [0.14, 0.578], [0.28, 0.61], [0.42, 0.608], [0.58, 0.565], [0.75, 0.49], [1, 0.405]];
    const hoodF = (u, v) => {
      const g0 = 0.42 + 0.3 * v, a = -(g0 + u * (TAU - 2 * g0)), c = Math.cos(a), bk = Math.pow(ksm(0.35, -1, c), 1.2), e = Math.min(u, 1 - u), pinch = 1 - 0.4 * Math.exp(-e / 0.035) * ksm(0.15, 0.5, v);
      const crease = -0.011 * bk * Math.exp(-Math.pow((v - 0.5) / 0.055, 2)), fold = (0.0045 * Math.sin(a * 6 + v * 4 + 0.6) + 0.003 * Math.sin(a * 11 - v * 7)) * ksm(0.1, 0.5, v);
      const r0 = ktab(HR, v) * (1 - bk) + ktab(HRb, v) * bk, r = 0.068 + (r0 - 0.068) * pinch + crease + fold, y = ktab(HYf, v) * (1 - bk) + ktab(HYb, v) * bk - 0.045 * Math.pow(bk, 6) * ksm(0.6, 1, v) - (1 - bk) * 0.035 * Math.exp(-e / 0.09);
      return [r * 1.1 * Math.sin(a), y + 0.4 * fold, -0.012 + r * 0.98 * c]; };
    mk(gC, KC.memo('kp:hood', () => KC.sheet(hoodF, { nu: 64, nv: 26, th: 0.005, rim: 0.012, tile: T6, col: (u, v, p, n) => clc(p, n, MANT, 0, (1 - 0.45 * ksm(0.16, 0, v)) * (1 - 0.4 * Math.exp(-Math.pow((v - 0.5) / 0.05, 2)) * ksm(-0.02, -0.12, p.z))) })), wool);
    mk(gC, KC.memo('kp:hedge', () => KC.band(ringAt(hoodF, 0.33), 0.014, 0.0015, 150, { lift: 0.0008, us: US, col: braid, tile: [0.014, 0.024] })), gold);
    // ---- the collar: white linen, standing close about the neck
    const colF = (u, v) => { const a = (u - 0.5) * TAU, s = Math.sin(a), c = Math.cos(a), r = 0.0595 - 0.004 * v + 0.0012 * Math.sin(a * 3 + 1) + hemR((1 - v) * 0.05, 0.0014, 0.004); return [r * 1.03 * s, 0.53 + 0.074 * v - 0.014 * c * v + 0.0012 * Math.sin(a * 5), 0.001 + r * c]; };
    mk(gC, KC.memo('kp:collar', () => KC.sheet(colF, { nu: 40, nv: 8, closedU: true, th: 0.0035, rim: 0.012, tile: [0.05, 0.05], col: (u, v, p) => { _c.copy(WHT).multiplyScalar(0.95 + 0.08 * nz(p.x * 30, p.y * 30, p.z * 30)).lerp(GRM, 0.35 * ksm(0.85, 1, v) + 0.12); return karr(_c); } })), linen);

    // ======== the skirt: to the ankles, its folds deepening to a worn hem
    const SW = [[0, 0.17], [0.12, 0.179], [0.3, 0.198], [0.6, 0.236], [1, 0.282]], SF = [[0, 0.143], [0.15, 0.158], [0.4, 0.194], [1, 0.24]], SB = [[0, 0.139], [0.15, 0.154], [0.4, 0.184], [1, 0.252]];
    const skirtF = (u, v) => {
      const a = -(u - 0.5) * TAU, s = Math.sin(a), c = Math.cos(a), yh = -0.872 + 0.02 * Math.pow(Math.max(0, c), 2) + 0.006 * nz(a * 5, 1.1, 2.3) + 0.005 * ksm(0.2, 0.9, nz(a * 31, 2.1, 0.7)), y = 0.135 + (yh - 0.135) * v;
      const calm = 1 - 0.72 * ksm(0.72, 0.95, c) * ksm(1, 0.5, v), fold = (0.003 + 0.0235 * Math.pow(v, 1.15)) * calm * (0.55 * Math.sin(8 * a + 1.6 + 0.8 * Math.sin(v * 2.1)) + 0.3 * Math.sin(13 * a + 0.4 - v * 1.5) + 0.15 * Math.sin(21 * a + 2.1));
      const W = ktab(SW, v), D = c >= 0 ? ktab(SF, v) : ktab(SB, v), f = c > 0.3 ? 0.0028 * Math.exp(-Math.pow(W * s / 0.017, 6)) : 0;
      return [(W + fold + f) * Math.sign(s) * Math.pow(Math.abs(s), 0.9), y, (D + fold + f) * Math.sign(c) * Math.pow(Math.abs(c), 0.9)];
    };
    const onS = (x, v, off) => { let lo = 0, hi = 0.24; const sx = Math.sign(x) || 1, X = Math.abs(x); for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (Math.abs(skirtF(0.5 - m, v)[0]) < X) lo = m; else hi = m; } const q = KC.at(skirtF, 0.5 - sx * lo, v); q.p.addScaledVector(q.n, off || 0); return q; };
    const gB = grp(B);
    mk(gB, KC.memo('kp:skirt', () => KC.sheet(skirtF, { nu: 84, vs: KC.ends(24, 0.5, 'hi'), closedU: true, th: 0.004, rim: 0.016, edges: { v0: false }, tile: T6, col: (u, v, p, n) => clc(p, n, ROBE, ksm(0.84, 1, v) * 0.85 + 0.1 * ksm(0.45, 0.85, v), 1 - 0.25 * ksm(0.06, 0, v)) })), wool);
    bind(gB, skirtF, 0.935, 0.026, 200, 'kp:sring', 0.024);
    // (threads worked loose from the hem)
    { const fr = KC.memo('kp:fray', () => KC.tint(new THREE.CylinderGeometry(0.0011, 0.0005, 1, 4, 1).translate(0, -0.5, 0), karr(MUD, 1.7)));
      for (let i = 0; i < 46; i++) { const h = Math.abs(nz(i * 0.37, 1.3, 0.2)), q = KC.at(skirtF, (i + 0.6 * h) / 46, 1), o = mk(gB, fr, matte); o.position.copy(q.p); o.scale.y = 0.007 + 0.02 * h; o.rotation.set(0.5 * nz(i, 1.1, 2), 0, 0.6 * nz(i * 1.7, 2, 1)); } }
    // the buttons: cloth-covered, down the fold in front
    { const bt = tinted('kp:btn', () => new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2), WINED);
      for (const y of [0.2, 0.158, 0.116, 0.074]) { const q = onT(0, y, 0); KC.put(gC, bt, matte, q.p, q.n, 0.0072, 0.005, 0.0072); }
      for (let i = 0; i < 10; i++) { const q = KC.at(skirtF, 0.5, 0.2 + i * 0.052); KC.put(gB, bt, matte, q.p, q.n, 0.0072, 0.005, 0.0072); } }

    // ======== the stole: round the neck over the mantle, down both sides of the breast, under the belt and on to the knees
    const stCol = (len, cross) => (u, v, p) => {
      const x = Math.abs(u - 0.5) * 2, y = v * len; if (x > 0.8) { _c.copy(x > 0.93 ? OCHD : OCH).multiplyScalar(0.85 + 0.25 * nz(p.x * 45, p.y * 45, p.z * 45)); return karr(_c); }
      _c.copy(WINE).multiplyScalar(0.92 + 0.2 * nz(p.x * 24, p.y * 24, p.z * 24)).lerp(WINED, 0.5 * ksm(0, 0.8, nz2(p.x * 7, p.y * 7, p.z * 7)));
      if (cross) { const d = cross - y; if (d > -0.045 && d < 0.045 && x < 0.62 && (x < 0.16 || Math.abs(d - 0.012) < 0.0075)) _c.copy(OCH); if (y > len - 0.016) _c.copy(OCH).multiplyScalar(0.9); }
      return karr(_c); };
    const SU = [0, 0.03, 0.035, 0.1, 0.105, 0.2, 0.3, 0.42, 0.425, 0.5, 0.575, 0.58, 0.7, 0.8, 0.895, 0.9, 0.965, 0.97, 1];
    for (const s of [-1, 1]) {
      mk(gC, KC.memo('kp:st' + s, () => {
        const pts = [], on = (a, v, off) => { const q = KC.at(mantF, 0.5 - s * a / TAU, v); q.p.addScaledVector(q.n, off); return q; };
        for (const [a, v] of [[2.9, 0.3], [2.4, 0.28], [1.95, 0.24], [1.57, 0.21], [1.2, 0.21], [0.88, 0.27], [0.62, 0.4], [0.46, 0.58], [0.36, 0.78], [0.295, 0.98]]) pts.push(on(a, v, 0.005));
        for (const y of [0.295, 0.255, 0.2, 0.14, 0.09, 0.045, 0.01, -0.02]) pts.push(onT(s * (0.074 + 0.026 * ksm(0.1, 0.33, y)), y, 0.005));
        return KC.band(along(pts), 0.066, 0.0026, 84, { us: SU, col: stCol(0.7, 0), tile: [0.05, 0.05], crown: 0.0012 });
      }), linen);
      const L0 = 0.52, low = () => { const pts = []; for (let i = 0; i <= 12; i++) pts.push(onS(s * (0.072 + 0.014 * i / 12), 0.055 + 0.51 * i / 12, 0.006 + 0.004 * Math.sin(i * 0.5))); return along(pts); };
      mk(gB, KC.memo('kp:sl' + s, () => KC.band(low(), 0.07, 0.0026, 110, { us: SU, col: stCol(L0, L0 - 0.075), tile: [0.05, 0.05], crown: 0.0012 })), linen);
      // (its fringe)
      { const q = low()(1), fg = tinted('kp:fringe', () => new THREE.CylinderGeometry(0.0021, 0.0013, 1, 5, 1).translate(0, -0.5, 0), OCH), X = KV3().crossVectors(UPY, q.n).normalize();
        for (let i = 0; i < 17; i++) { const o = mk(gB, fg, matte); o.position.copy(q.p).addScaledVector(X, (i / 16 - 0.5) * 0.066).addScaledVector(q.n, 0.0015); o.scale.y = 0.03 + 0.004 * nz(i * 1.3, 1, 1); o.rotation.set(-0.05, 0, 0.1 * nz(i * 2.1, 2, 1)); } }
    }

    // ======== the silver cross on the breast and its chain
    { const zc = mantF(0.5, 1)[2] + 0.009, link = tinted('kp:link', () => new THREE.TorusGeometry(1, 0.3, 4, 8), SLV), cg = tinted('kp:crs', () => crossGeo().clone(), SLV), top = KV3(0, 0.345, zc);
      const ch = []; for (let i = 0; i <= 10; i++) { const t = i / 10, x = 0.074 * (1 - t) + 0.004 * t, y = 0.55 + (0.357 - 0.55) * Math.pow(t, 0.85); let a = 0, p = null; for (let q = 0; q < 10; q++) { let v = 0, b = 9; for (let k = 0; k <= 80; k++) { const d = Math.abs(mantF(0.5 - a / TAU, k / 80)[1] - y); if (d < b) { b = d; v = k / 80; } } p = mantF(0.5 - a / TAU, v); a = Math.max(0, Math.min(1.4, a + (x - Math.abs(p[0])) * 5)); } ch.push(KV3(x, y, p[2] + 0.0045 + 0.004 * t)); }
      const cv = new THREE.CatmullRomCurve3(ch), N = 26;
      for (const s of [-1, 1]) for (let i = 0; i < N; i++) { const p = cv.getPoint((i + 0.5) / N), d = cv.getTangent((i + 0.5) / N); p.x *= s; d.x *= s; const o = mk(gC, link, metal); o.position.copy(p); o.quaternion.setFromUnitVectors(KV3(0, 1, 0), d); o.rotateY(i % 2 ? Math.PI / 2 : 0); o.scale.set(0.0024, 0.0045, 0.0032); }
      const rg = mk(gC, link, metal); rg.position.copy(top); rg.scale.set(0.006, 0.006, 0.006);
      const cr = mk(gC, cg, metal); cr.position.set(0, 0.298, zc - 0.002); cr.rotation.x = 0.06; cr.scale.set(0.08, 0.084, 0.075);
      const st = mk(gC, tinted('kp:gem', () => new THREE.SphereGeometry(1, 10, 6), WINED), metal); st.position.set(0, 0.3125, zc + 0.0035); st.scale.set(0.0055, 0.0055, 0.0035); }

    // ======== the belt: worn leather, a brass buckle; the book on the right, the beads on the left
    const beltP = (a, y, off) => KC.at((q, w) => hull(q, w, off), a, y);
    mk(gC, KC.memo('kp:belt', () => KC.band((t) => { const q = beltP((t - 0.5) * TAU, 0.004, 0.0175); return { p: q.p, n: q.n }; }, 0.046, 0.0045, 72, { us: [0, 0.08, 0.12, 0.5, 0.88, 0.92, 1], crown: 0.0015, tile: [0.09, 0.09], col: (u, v, p) => { _c.copy(LEA).multiplyScalar((Math.abs(u - 0.5) > 0.37 ? 0.72 : 1.1) * (0.95 + 0.25 * nz(p.x * 14, p.y * 30, p.z * 14))); return karr(_c); } })), hide);
    for (const dy of [-0.0165, 0.0165]) mk(gC, KC.memo('kp:bst' + dy, () => KC.band((t) => { const q = beltP((t - 0.5) * TAU, 0.004 + dy, 0.0225); return { p: q.p, n: q.n }; }, 0.0018, 0.0008, 180, { us: [0, 1], col: stitch(90) })), matte);
    { const q = beltP(0, 0.004, 0.026), bx = (c) => tinted('kp:bx', () => K.PG.rbox.clone(), c), put = (c, m, x, y, z, sx, sy, sz, rz) => { const o = face(gC, bx(c), m, q.p.clone().add(KV3(x, y, z)), q.n, sx, sy, sz, rz); return o; };
      for (const [x, y, w, h] of [[0, 0.027, 0.056, 0.007], [0, -0.027, 0.056, 0.007], [-0.025, 0, 0.007, 0.06], [0.025, 0, 0.007, 0.06]]) put(BRS, metal, x, y, 0, w, h, 0.007);
      put(BRS, metal, 0.004, 0, 0.003, 0.044, 0.005, 0.005);
      // (the belt's end, passed through and hanging)
      put(LEA, hide, 0.046, -0.002, 0.001, 0.04, 0.036, 0.005); put(LEA2, hide, 0.072, 0, 0.001, 0.012, 0.052, 0.012);
      const e = beltP(0.52, -0.07, 0.034); face(gC, bx(LEA), hide, e.p, KV3(e.n.x, 0, e.n.z), 0.034, 0.15, 0.005, 0.05);
      // (the prayer book: black leather with a silver cross, its leaves, two clasps, hung by two straps)
      const bk = beltP(1.18, -0.115, 0.05), N = KV3(bk.n.x, 0, bk.n.z).normalize(), X = KV3().crossVectors(UPY, N), g = new THREE.Group(); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, UPY, N)); g.position.copy(bk.p); g.rotateZ(-0.05); g.rotateX(-0.08); gC.add(g);
      const pl = (c, m, sx, sy, sz, x, y, z) => { const o = mk(g, bx(c), m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); return o; };
      pl(LEA2, hide, 0.092, 0.126, 0.006, 0, 0, 0.0175); pl(LEA2, hide, 0.092, 0.126, 0.006, 0, 0, -0.0175); pl(LEA2, hide, 0.012, 0.126, 0.04, -0.043, 0, 0); pl(PAPER, matte, 0.084, 0.118, 0.03, 0.002, 0, 0);
      for (const y of [-0.036, 0.036]) { pl(LEA, matte, 0.022, 0.011, 0.043, 0.044, y, 0); pl(BRS, metal, 0.01, 0.014, 0.005, 0.05, y, 0.0185); pl(LEA, matte, 0.016, 0.012, 0.005, -0.044, y, 0.017); }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) pl(BRS, metal, 0.014, 0.014, 0.004, sx * 0.039, sy * 0.056, 0.0205);
      const cr = mk(g, tinted('kp:crs', () => crossGeo().clone(), SLV), metal); cr.position.set(0, -0.004, 0.0195); cr.scale.set(0.056, 0.066, 0.03);
      // (each strap: a tab over the front board, back across the head of the book, up the face of the belt and over it, held by a rivet)
      for (const x of [-0.026, 0.026]) { pl(LEA, hide, 0.014, 0.024, 0.004, x, 0.0545, 0.0225); pl(LEA, hide, 0.014, 0.004, 0.05, x, 0.0665, -0.0005); pl(LEA, hide, 0.014, 0.09, 0.004, x, 0.108, -0.0235); pl(LEA, hide, 0.014, 0.004, 0.026, x, 0.1525, -0.0345);
        for (const [y, z] of [[0.05, 0.0245], [0.086, -0.021]]) { const rv = mk(g, tinted('kp:rvt', () => new THREE.SphereGeometry(1, 8, 5), BRS), metal); rv.position.set(x, y, z); rv.scale.set(0.0034, 0.0034, 0.0018); } } }
    // the beads: a loop of dark wood hung from the belt, a larger bead at each tenth, a small cross at the end
    { const bd = tinted('kp:bead', () => new THREE.SphereGeometry(1, 9, 7), WOOD), a0 = -0.78, a1 = -1.22, on = (a, y, off) => { const q = beltP(a, Math.max(-0.04, y), off); q.p.y = y; q.p.addScaledVector(KV3(q.n.x, 0, q.n.z).normalize(), 0.12 * Math.max(0, -0.04 - y)); return q; };
      const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(on(a0 + (a1 - a0) * t, -0.018 - 0.2 * Math.pow(Math.sin(Math.PI * t), 0.7), 0.031).p); }
      const cv = new THREE.CatmullRomCurve3(pts), n = 34; for (let i = 0; i <= n; i++) { const o = mk(gC, bd, matte), big = i % 10 === 7; o.position.copy(cv.getPointAt(i / n)); o.scale.setScalar(big ? 0.0088 : 0.0062); }
      const mid = cv.getPointAt(0.5), q = on((a0 + a1) / 2, -0.24, 0.031), N = KV3(q.n.x, 0, q.n.z).normalize(); for (let i = 1; i <= 3; i++) { const o = mk(gC, bd, matte); o.position.copy(mid).add(KV3(0, -0.0135 * i, 0)); o.scale.setScalar(i === 2 ? 0.0085 : 0.006); }
      face(gC, tinted('kp:crs', () => crossGeo().clone(), SLV), metal, mid.clone().add(KV3(0, -0.076, 0)).addScaledVector(N, -0.002), N, 0.05, 0.056, 0.06, 0.06); }

    // ======== the sleeves: full, to the wrist, turned back in a braided cuff over white linen
    const upF = (u, v) => { const a = (u - 0.5) * TAU, r = (0.061 - 0.007 * v - 0.004 * ksm(0.5, 0.15, v) + 0.0035 * (1 - ksm(0.6, 0.95, v)) * Math.sin(a * 5 + v * 3 + 1.4)) * Math.sqrt(1 - Math.pow(1 - Math.min(1, v / 0.2 + 0.02), 2)); return [0.002 + r * Math.cos(a), 0.034 - 0.344 * v, r * Math.sin(a)]; };
    const beF = (u, v) => { const a = (u - 0.5) * TAU, yh = -0.262 - 0.035 * (0.5 - 0.5 * Math.sin(a)), y = 0.035 + (yh - 0.035) * v, d = (1 - v) * 0.3;
      const r = 0.053 - 0.003 * Math.sin(Math.PI * v) + 0.017 * Math.pow(v, 1.8) + ksm(0, 0.25, v) * ((0.003 + 0.005 * v) * (1 - 0.7 * ksm(0.75, 0.9, v)) * Math.sin(a * 6 + 1.5 + v * 5) + 0.0022 * Math.sin(a * 11 + v * 9)) + hemR(d, 0.003, 0.006) + 0.0035 * ksm(0.775, 0.79, v); return [r * Math.cos(a), y, r * 0.95 * Math.sin(a)]; };
    const liF = (u, v) => { const a = (u - 0.5) * TAU, r = 0.046 - 0.008 * v + 0.0022 * Math.sin(v * 38 + 1.2 * Math.sin(a * 2)) + 0.001 * Math.sin(a * 7); return [r * 0.92 * Math.cos(a), -0.15 - 0.135 * v, r * Math.sin(a)]; };
    const gS = A.map((a, i) => grp(a.sh, i === 0)), gE = A.map((a, i) => grp(a.el, i === 0));
    for (let i = 0; i < 2; i++) {
      mk(gS[i], KC.memo('kp:up', () => KC.sheet(upF, { nu: 26, vs: KC.ends(14, 0.6, 'lo'), closedU: true, tile: T6, col: (u, v, p, n) => clc(p, n, ROBE, 0, 1) })), wool);
      mk(gE[i], KC.memo('kp:be', () => KC.sheet(beF, { nu: 36, vs: KC.ends(16, 0.4, 'hi'), closedU: true, th: 0.004, inner: 'full', inCol: 0.35, edges: { v0: false }, tile: T6, col: (u, v, p, n) => clc(p, n, ROBE, 0.16 * ksm(0.75, 1, v), 1 - 0.3 * Math.exp(-Math.pow((v - 0.775) / 0.012, 2))) })), wool);
      mk(gE[i], KC.memo('kp:elb', () => KC.sheet((u, v) => { const a = (u - 0.5) * TAU, b = v * Math.PI, r = 0.0515 * Math.sin(b); return [r * Math.cos(a), 0.054 * Math.cos(b), r * Math.sin(a)]; }, { nu: 22, nv: 12, closedU: true, tile: T6, col: (u, v, p, n) => clc(p, n, ROBE, 0, 1) })), wool);
      bind(gE[i], beF, 0.9, 0.024, 90, 'kp:bring', 0.09);
      mk(gE[i], KC.memo('kp:li', () => KC.sheet(liF, { nu: 24, nv: 18, closedU: true, th: 0.0025, rim: 0.01, edges: { v0: false }, tile: [0.05, 0.05], col: (u, v, p) => { _c.copy(WHT).multiplyScalar(0.9 + 0.1 * nz(p.x * 30, p.y * 40, p.z * 30)).lerp(GRM, 0.15 + 0.3 * ksm(0.9, 1, v)); return karr(_c); } })), linen);
    }
    // ======== the robe over each leg: a fall of the same cloth on the thigh and from the knee, inside the skirt while he stands or walks,
    // so that a knee that comes up through the front of it (crouched, knelt) is a knee under a robe
    const thF = (u, v) => { const a = (u - 0.5) * TAU, r = 0.086 + 0.006 * ksm(0, 0.6, v) + (0.001 + 0.002 * v) * (Math.sin(a * 5 + 2.2 * v + 0.7) + 0.6 * Math.sin(a * 9 - v * 3)); return [r * Math.cos(a), 0.01 - 0.45 * v, r * 1.02 * Math.sin(a)]; };
    const knF = (u, v) => { const a = (u - 0.5) * TAU, s = Math.sin(a), w = ksm(0.16, 0.3, v), t = Math.max(0, (v - 0.22) / 0.78), dome = v < 0.22 ? Math.sin(v / 0.22 * Math.PI / 2) : 1;
      const r = (0.094 + 0.004 * Math.pow(t, 1.2)) * dome + w * (0.002 + 0.004 * t) * (0.6 * Math.sin(a * 6 + 1.1 + t * 1.4) + 0.4 * Math.sin(a * 11 + 0.3)), y = v < 0.22 ? 0.104 * Math.cos(v / 0.22 * Math.PI / 2) : -0.375 * t - 0.006 * t * Math.sin(a * 3 + 0.8); return [r * Math.cos(a), y, r * s]; };
    const gT = J.legs.map((l, i) => grp(l.hip, i === 0)), gK = J.legs.map((l, i) => grp(l.kn, i === 0));
    for (let i = 0; i < 2; i++) {
      mk(gT[i], KC.memo('kp:th', () => KC.sheet(thF, { nu: 28, nv: 14, closedU: true, tile: T6, col: (u, v, p, n) => clc(p, n, ROBE, 0.12 * v, 1) })), wool);
      mk(gK[i], KC.memo('kp:kn', () => KC.sheet(knF, { nu: 32, nv: 26, closedU: true, th: 0.004, rim: 0.012, edges: { v0: false }, tile: T6, col: (u, v, p, n) => clc(p, n, ROBE, 0.12 + 0.75 * ksm(0.82, 1, v), 1) })), wool);
    }
    // the suit under the robe is not drawn
    KC.hide(J, [[Ch, M.suit], [B, M.suit], [A[0].sh, M.suit], [A[1].sh, M.suit], [A[0].el, M.suit], [A[1].el, M.suit]].concat(J.legs.flatMap((l) => [[l.hip, M.suit], [l.kn, M.suit]])));
    KC.merge(J, [gC], 'kp:C'); KC.merge(J, [gB], 'kp:B');
    KC.cloth(J, [gB], { f: skirtF, top: 0.07, hip: 0, mid: -0.42, rx: 0.25, rz: 0.21, r: 0.108 });
    for (const g of gS) KC.merge(J, [g], 'kp:S');
    for (const g of gE) KC.merge(J, [g], 'kp:E');
    for (const g of gT) KC.merge(J, [g], 'kp:T');
    for (const g of gK) KC.merge(J, [g], 'kp:K');
  }

  // ---- soot and scorch as a thin film over a figure's melted surfaces (the grenadier's): each point of the surface takes a darkness of
  // its own - grime all over, heavier toward the hem, burned patches with ragged edges; a face sooted all over but cleaner where the
  // goggles sat. Worked out in the figure's own frame (feet at 0, facing +z), so a figure always wears the same marks.
  const BURNS = [[-0.13, 1.19, 0.17, 0.075, 0.85], [0.13, 1.52, 0.16, 0.05, 0.6], [0.09, 1.32, -0.17, 0.085, 0.8], [-0.11, 1.52, -0.15, 0.055, 0.65], [-0.1, 0.84, 0.18, 0.06, 0.75], [0.14, 0.9, -0.18, 0.05, 0.6], [0.33, 1.28, 0.04, 0.05, 0.6], [-0.3, 1.05, 0.05, 0.045, 0.55]];
  const nz = (x, y, z) => Math.sin(x * 37.1 + Math.sin(y * 23.3) * 1.7) * Math.sin(y * 41.7 + Math.sin(z * 29.1) * 1.3) * Math.sin(z * 33.3 + Math.sin(x * 27.9) * 1.5);
  const nz2 = (x, y, z) => 0.6 * nz(x, y, z) + 0.4 * nz(x * 2.3 + 1.1, y * 2.1 + 0.7, z * 2.6 + 0.3);
  function sootAt(x, y, z, face) {
    if (face) {
      let a = 0.5 + 0.38 * nz2(x * 3.2, y * 3.2, z * 3.2) + 0.12 * Math.sin(x * 140) * Math.min(1, Math.max(0, 1.77 - y) * 12);   // (runs down the cheeks)
      for (const s of [-1, 1]) { const d = Math.hypot((x - s * 0.045) / 0.042, (y - 1.778) / 0.034); if (d < 1.25) a *= 0.25 + 0.6 * Math.max(0, d - 0.8) / 0.45; }
      return Math.max(0, Math.min(0.88, a));
    }
    let a = 0.2 + 0.16 * nz2(x, y, z) + Math.max(0, Math.min(1, (1.02 - y) / 0.25)) * 0.4;
    for (const b of BURNS) { const d = Math.hypot(x - b[0], y - b[1], z - b[2]) / b[3] * (1 + 0.35 * nz(x * 3, y * 3, z * 3)); if (d < 1.8) a = Math.max(a, Math.min(0.97, b[4] * 1.15) * Math.exp(-d * d * 1.3)); }
    return Math.max(0, Math.min(0.97, a));
  }
  // (laid on the vertices of the cloth and of the face: every surface of either takes a copy of its shape with a colour of its own - a
  // surface may be shared with other figures - and the two materials take their colours from the vertices. Undone as the figure is
  // dressed again: J.sootUndo)
  function sootPaint(J, cloth, skin) {
    const top = J.body.parent; if (!top) return;
    top.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(top.matrixWorld).invert(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), undo = [];
    top.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
      const face = !!skin && o.material === skin; if (o.material !== cloth && !face) return;
      const g0 = o.geometry, g = g0.clone(), ps = g.attributes.position, col = new Float32Array(ps.count * 3);
      m4.multiplyMatrices(inv, o.matrixWorld);
      // (a little deeper than the film's darkness: the film covered the surface's shine too, the colour does not)
      for (let i = 0; i < ps.count; i++) { v.fromBufferAttribute(ps, i).applyMatrix4(m4); const k = Math.pow(1 - sootAt(v.x, v.y, v.z, face), face ? 1.5 : 1.25); col[i * 3] = k; col[i * 3 + 1] = k * 0.985; col[i * 3 + 2] = k * 0.97; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.geometry = g; undo.push([o, g0]);
    });
    for (const m of [cloth, skin]) if (m && !m.vertexColors) { m.vertexColors = true; m.needsUpdate = true; }
    J.sootUndo = () => {
      for (const [o, g0] of undo) if (o.geometry !== g0) { o.geometry.dispose(); o.geometry = g0; }
      if (skin && skin.vertexColors) { skin.vertexColors = false; skin.needsUpdate = true; }
    };
  }
  // ==== the eight: a man for each class, the same one wherever he is seen - in the bag (bodyview.js, finely), on the class screen, among
  // team-mates, under a helm (coarsely). A head of true measures, in the head's frame (the neck at 0, facing +z, metres), carved whole
  // from what WHO says of him; what is worn on the head is drawn in to its breadth (HEAD: the common head is too broad) ====
  const MEN = (function () {
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ksm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, G2 = (v) => (v > 3.6 || v < -3.6 ? 0 : Math.exp(-v * v)), hyp = (a, b, c) => Math.sqrt(a * a + b * b + (c ? c * c : 0));
    const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
    // (a sine from a table: it is asked for some hundred thousand times a head)
    const SIN = new Float32Array(4096); for (let i = 0; i < 4096; i++) SIN[i] = Math.sin(i / 4096 * 6.283185307);
    const sn = (x) => SIN[(x * 651.8986469) & 4095], nz = (x, y, z) => sn(x * 37.1 + sn(y * 23.3) * 1.7) * sn(y * 41.7 + sn(z * 29.1) * 1.3) * sn(z * 33.3 + sn(x * 27.9) * 1.5);
    const HEAD = [0.875, 1, 0.97];
    // what a man is made of. gs: his head's breadth, height and depth. The skull: sw half its width, st taller, sd its depth; fw the forehead's
    // width, fz forward, fs its slope back; cap: drawn in above this height for what is worn. The brow: br its thickness, bz forward, by up.
    // The eyes: ex apart, ez forward, op and ol how far open above and below, tilt the outer corner's rise, epi a fold over the inner corner,
    // hd the upper lid hanging over the outer one, bag under it. The cheeks: ckx cky ckz ckr the bone's place and size, fl the flesh, hol
    // hollow, lw the lower face's width. The nose: ny its foot up, nl forward, nb its bridge forward, hump, nd its tip down, nw nt ww wh the
    // breadth of bridge, tip and wings and the wings' size, dev bent. The mouth: my up, mw wide, lu ll its lips' fullness, lz forward, crn its
    // corners up. The jaw: jt jw half its width under the ear and at its angle, jy the angle's height, jr its thickness; the chin: cy up, cz
    // forward, cw wide, cr heavy, cleft; dbl and sag the flesh under it. nr the neck. es the ears. Age: fold mar fwr crow (beside the nose,
    // beside the mouth, on the forehead, beside the eyes)
    const BASE = { gs: [1, 1, 1], sw: 0.0765, st: 0, sd: 0.097, fw: 0.062, fz: 0, fs: 0, cap: 0, br: 1, bz: 0, by: 0, ex: 0.0318, ez: 0, op: 0.7, ol: 0.82, tilt: 0, epi: 0, hd: 0, bag: 0,
      ckx: 0.0455, cky: 0.0975, ckz: 0.054, ckr: 1, fl: 1, hol: 1, lw: 1, ny: 0, nl: 0, nb: 0, hump: 0, nd: 0, nw: 1, nt: 1, ww: 1, wh: 1, dev: 0, my: 0, mw: 1, lu: 1, ll: 1, lz: 0, crn: 0,
      jt: 0.059, jw: 0.0475, jy: 0.037, jr: 0.0122, cy: 0, cz: 0, cw: 1, cr: 1, cleft: 0, dbl: 0, sag: 0, nr: 0.049, es: 1, fold: 1, mar: 0, fwr: 0, crow: 0,
      // tmp how far the hair comes down before the ears, alm the lids' arcs leaning (the upper one highest toward the nose, the lower one lowest toward the ear), tf the hollow under the eye
      // filled, mas the long muscle of the jaw, con the light and dark of the face laid into its colours, lash the lashes' height, shv how closely his scalp is shaven, gz where
      // he looks and how far his eyes turn to one another, fine: cut finely in the game too
      tmp: 0.052, alm: 0, tf: 0, mas: 0, con: 0, lash: 0.0019, gz: [0.035, -0.02, 0], fine: 0,
      // his colours: red how much blood shows, frk freckles, age spots, ring dark round the eyes, tan where the sun falls, lip and lk its colour and how much
      skin: 0xb08a74, red: 1, frk: 0, age: 0, ring: 1, tan: 0, lip: 0x8a4a44, lk: 0.3, iris: 0x4a5a4a, white: 0xc4bbae, hair: 0x2c2018, gloss: 0.8, lit: 1,
      // his hair: line its height on the forehead, rec how far it has gone back at the temples, hv how thick it stands, sty combed back (1), drawn up to a knot (2); the brows: bth thick, bar arched,
      // bgp from the middle, bln long, btl falling, bk dark; the beard: mo ch ja how dense on the lip, the chin, the jaw, ml cl jl how thick there, bc its colour
      line: 0.196, rec: 0, hv: 0.0012, sty: 0, bth: 1, bar: 1, bgp: 0.0095, bln: 0.0425, btl: 0, bk: 0.92, bv: 0.0008, mo: 0.4, ch: 0.45, ja: 0.4, ml: 0, cl: 0, jl: 0, bc: null, mus: 0, long: 0, soot: 0, shv: 0, glow: 0, scar: [] };
    const WHO = {
      // from the east of Europe, twenty-six: a square jaw, a cleft chin, a nose broken once, thin lips, freckles, ginger
      soldier: { gs: [1, 1, 1], sw: 0.077, fw: 0.063, br: 1.15, bz: 0.0034, by: -0.0045, ex: 0.0315, ez: -0.001, op: 0.92, ol: 0.8, tilt: 0.05, hd: 0.15, alm: 0.7, tf: 0.8, ckx: 0.047, cky: 0.098, ckr: 1, fl: 0.82, hol: 1, lw: 0.9, mas: 0.8,
        ny: 0.002, nl: -0.0008, nb: 0.0012, hump: 0.002, nw: 1.06, nt: 1, ww: 0.96, wh: 0.94, dev: 0.0028, my: 0.0025, mw: 1.08, lu: 0.5, ll: 0.68, lz: -0.0015, crn: 0, jt: 0.0565, jw: 0.0445, jy: 0.036, jr: 0.0112, cy: 0.0045, cz: 0.003, cw: 1.15, cr: 1, cleft: 0.8, nr: 0.051, es: 0.97, fold: 0.5, con: 0.8, lash: 0.0025, gz: [0.01, 0, 0.03], fine: 1,
        skin: 0xae846c, red: 1.2, frk: 0.8, ring: 0.35, lip: 0x8f5c50, lk: 0.7, iris: 0x5c7852, white: 0xbfb7ab, hair: 0x74391a, lit: 1.1, tmp: 0.03, bth: 1.1, bar: 0.42, btl: -0.003, bgp: 0.0098, bk: 0.95, mo: 0.55, ch: 0.65, ja: 0.55, cl: 0.0003, jl: 0.0003, scar: [[0.012, 0.067, 0.0165, 0.048, 0.001], [-0.03, 0.166, -0.04, 0.139, 0.0012]] },
      // from the coast of West Africa, thirty-two: a high round forehead, a broad nose, full lips, a beard kept short
      assault: { gs: [0.975, 1.02, 1], cap: 0.158, sw: 0.0755, sd: 0.1, fw: 0.0605, fz: 0.0025, br: 1, bz: 0.0014, by: -0.0036, ex: 0.0324, ez: 0.0005, op: 0.82, ol: 0.84, tilt: 0.06, alm: 0.7, tf: 0.8, ckx: 0.0468, cky: 0.1, ckr: 1.04, fl: 0.84, hol: 1, lw: 0.9, mas: 0.6,
        ny: 0.0015, nl: -0.0044, nb: -0.0016, nw: 1.2, nt: 1.3, ww: 1.34, wh: 1.12, my: 0.0018, mw: 1.1, lu: 1.15, ll: 1.15, lz: 0.0014, jt: 0.0555, jw: 0.0415, jy: 0.0385, jr: 0.0102, cy: 0.003, cz: 0.001, cw: 0.98, nr: 0.047, es: 0.92, fold: 0.5, con: 0.7, lash: 0.0025, gz: [0.01, 0, 0.03], fine: 1,
        skin: 0x6e4a36, red: 0.2, ring: 0.3, lip: 0x6e4238, lk: 0.6, iris: 0x2c1a0e, white: 0xa79b8b, hair: 0x0d0b0a, shv: 0.86, gloss: 0.68, lit: 1.3, line: 0.193, tmp: 0.022, hv: 0.0025, bth: 1.05, bar: 0.5, btl: -0.003, bk: 0.96, mo: 0.75, ch: 0.95, ja: 0.75, ml: 0.0006, cl: 0.0013, jl: 0.0007 },
      // from the steppe of Central Asia, forty-four: a broad flat face, high cheekbones, narrow eyes used to glare, a thin beard, burnt by sun and wind
      sniper: { cowl: 0.03, gs: [1.03, 0.98, 0.98], sw: 0.078, fw: 0.063, fz: -0.0005, br: 0.95, bz: 0, by: -0.0045, ex: 0.0338, ez: 0.0025, op: 0.76, ol: 0.66, tilt: 0.12, epi: 0.6, hd: 0.15, bag: 0.15, alm: 1, tf: 0.8, ckx: 0.051, cky: 0.1, ckz: 0.055, ckr: 1.12, fl: 0.95, hol: 0.7, lw: 0.95, mas: 0.6,
        nl: -0.0044, nb: -0.0046, nw: 1.04, nt: 1.1, ww: 1.1, my: 0.002, mw: 1.04, lu: 0.7, ll: 0.8, jt: 0.058, jw: 0.0465, jy: 0.0375, jr: 0.0114, cy: 0.003, cz: 0.001, cw: 1.02, nr: 0.05, fold: 0.7, fwr: 0.35, crow: 0.7, con: 0.7, lash: 0.0026, gz: [0.01, 0, 0.03], fine: 1,
        skin: 0xa27450, red: 0.9, tan: 0.7, ring: 0.25, lip: 0x8a5a4a, lk: 0.6, iris: 0x2c1a0e, white: 0xbbb2a4, hair: 0x0f0c0a, bth: 0.95, bar: 0.4, btl: -0.0045, bgp: 0.0105, bk: 0.92, mo: 0.6, ch: 0.6, ja: 0.12, ml: 0.0006, cl: 0.001 },
      // from Japan, twenty-seven: a long clean face, high cheekbones, narrow dark eyes under straight brows, clean-shaven, black hair, an old cut across the brow and the cheek
      blade: { gs: [0.95, 1.02, 1], sw: 0.0755, fw: 0.0605, fz: 0.0004, fs: 0.1, br: 0.95, bz: 0.0018, by: -0.0054, ex: 0.032, ez: 0, op: 0.84, ol: 0.76, tilt: 0.12, epi: 0.45, hd: 0, alm: 1, tf: 1, ckx: 0.0472, cky: 0.0972, ckr: 1, fl: 0.9, hol: 0.5, lw: 0.85, mas: 0.3,
        ny: 0.0012, nl: -0.003, nb: -0.0008, nw: 0.84, nt: 0.88, ww: 0.86, wh: 0.9, my: 0.002, mw: 1.05, lu: 0.6, ll: 0.74, lz: -0.0014, crn: 0.0004, jt: 0.0525, jw: 0.0372, jy: 0.0395, jr: 0.0094, cy: 0.0045, cz: 0.0022, cw: 0.84, cr: 0.95, fold: 0.3, nr: 0.0445, es: 0.94, con: 0.8, lash: 0.0031, gz: [0.01, 0.01, 0.03], fine: 1,
        skin: 0xb08765, red: 0.22, ring: 0.1, lip: 0x8c5e4e, lk: 0.75, iris: 0x2c1a10, white: 0xbfb7ab, hair: 0x15110f, gloss: 0.74, lit: 1.15, line: 0.194, rec: 0.003, hv: 0.0042, sty: 2, bth: 1, bar: 0.4, btl: -0.0045, bgp: 0.0098, bk: 0.96, mo: 0.12, ch: 0.12, ja: 0.04, scar: [[-0.046, 0.158, -0.057, 0.094, 0.0011]] },
      // from the islands of Polynesia, thirty-eight: a great broad head on a thick neck, a wide jaw, a heavy brow, a short beard along it
      heavy: { gs: [1.05, 1, 1.03], sw: 0.0795, fw: 0.0655, fz: 0, br: 1.25, bz: 0.0034, by: -0.0045, ex: 0.0338, op: 0.88, ol: 0.8, tilt: 0.05, hd: 0.3, alm: 0.7, tf: 0.7, ckx: 0.051, cky: 0.098, ckr: 1.15, fl: 0.98, hol: 0.6, lw: 0.98, mas: 1,
        nl: -0.002, nb: -0.0006, nw: 1.24, nt: 1.3, ww: 1.34, wh: 1.16, my: 0.002, mw: 1.14, lu: 0.95, ll: 1.05, lz: 0.0004, jt: 0.061, jw: 0.051, jy: 0.0345, jr: 0.0135, cy: 0.002, cz: 0.002, cw: 1.3, cr: 1.1, dbl: 0.1, nr: 0.061, es: 1, fold: 0.7, con: 0.8, lash: 0.0025, gz: [0.01, 0, 0.03], fine: 1,
        skin: 0x8c6044, red: 0.5, ring: 0.35, lip: 0x7a4c40, lk: 0.55, iris: 0x2e1c10, white: 0xbbb0a2, hair: 0x120e0c, lit: 1.12, bth: 1.2, bar: 0.42, btl: -0.0035, bk: 0.96, mo: 0.6, ch: 0.95, ja: 0.92, ml: 0.0006, cl: 0.003, jl: 0.002, scar: [[0.044, 0.09, 0.06, 0.064, 0.0013]] },
      // from the shores of the eastern Mediterranean, seventy-two: gaunt, a long hooked nose, deep-set eyes under white brows, a white beard
      mage: { cowl: 0.03, gs: [0.95, 1.03, 0.99], sw: 0.0745, fw: 0.059, fs: 0.18, br: 1.25, bz: 0.0042, by: -0.0045, ex: 0.0312, ez: -0.0026, op: 0.88, ol: 0.84, tilt: 0.03, hd: 0.5, bag: 0.45, alm: 0.6, tf: 0.5, ckx: 0.0468, cky: 0.0995, ckr: 1, fl: 0.74, hol: 2, lw: 0.9, mas: 0.6,
        ny: -0.001, nl: 0.0048, nb: 0.0042, hump: 0.0046, nd: 0.0036, nw: 0.92, nt: 0.9, ww: 0.95, my: 0.001, mw: 1, lu: 0.45, ll: 0.6, crn: 0, jt: 0.056, jw: 0.043, jr: 0.0104, nr: 0.044, es: 1.08, fold: 1.5, mar: 0.8, fwr: 1.1, crow: 1.2, con: 0.8, lash: 0.0022, gz: [0.01, 0, 0.03], fine: 1,
        skin: 0xaa8266, red: 0.8, age: 0.45, ring: 0.7, lip: 0x84564c, lk: 0.4, iris: 0x6e7c9c, glow: 0.11, white: 0xb8ae9e, hair: 0xc4beb2, lit: 1.1, bth: 1.5, bar: 0.5, btl: -0.002, bv: 0.0026, bk: 0.85, bc: 0xa8a298, mo: 1, ch: 1, ja: 0.95, ml: 0.001, cl: 0.005, jl: 0.0035, mus: 0.8, long: 1 },
      // from the south of India, forty-seven: a full face, a strong curved nose, bags under dark eyes, a great moustache; soot
      grenadier: { gs: [1.01, 1, 1.01], sw: 0.0775, br: 1.15, bz: 0.0028, by: -0.004, ex: 0.032, op: 0.84, ol: 0.86, tilt: 0.05, hd: 0.2, bag: 0.35, alm: 0.7, tf: 0.6, ckx: 0.047, ckr: 1.02, fl: 0.96, hol: 0.7, lw: 0.95, mas: 0.8,
        nl: 0.003, nb: 0.0034, hump: 0.0042, nd: 0.0034, nw: 1.02, nt: 1.05, ww: 1.03, wh: 1, my: 0.0015, mw: 1.04, lu: 0.85, ll: 0.95, jt: 0.0575, jw: 0.047, jy: 0.0355, jr: 0.0124, cy: 0.003, cz: 0.0015, cw: 1.08, cr: 1.04, dbl: 0.08, nr: 0.052, fold: 0.9, fwr: 0.3, con: 0.75, lash: 0.0026, gz: [0.01, 0, 0.03], fine: 1,
        skin: 0x865c3e, red: 0.4, ring: 0.8, lip: 0x7a4a40, lk: 0.55, iris: 0x2a180c, white: 0xa79c8c, tmp: 0.018, hair: 0x14100d, lit: 1.12, bth: 1.25, bar: 0.5, btl: -0.003, bgp: 0.0085, bk: 0.96, mo: 0.7, ch: 0.6, ja: 0.5, jl: 0.0003, mus: 0.9, soot: 0.7, scar: [[0.05, 0.092, 0.07, 0.07, 0.004]] },
      // from the Alps, thirty-two: a long clean-cut face, deep-set grey-blue eyes under straight brows, a straight narrow nose, a firm jaw a
      // day unshaven, dark gold hair kept short at the sides and combed back off the forehead
      priest: { gs: [1, 1.05, 1.045], sw: 0.0758, fw: 0.0608, fz: 0.0008, fs: 0.08, br: 1.15, bz: 0.0044, by: -0.0036, ex: 0.0312, ez: -0.0018, op: 0.82, ol: 0.76, tilt: 0.045, hd: 0.2, alm: 0.5, tf: 0.5, ckx: 0.047, cky: 0.0995, ckr: 1, fl: 0.78, hol: 1.3, lw: 0.88,
        ny: 0.001, nl: 0.0016, nb: 0.0028, hump: 0.0006, nw: 0.88, nt: 0.88, ww: 0.86, wh: 0.9, my: 0.003, mw: 1.1, lu: 0.46, ll: 0.66, lz: -0.002, crn: 0.0004, jt: 0.054, jw: 0.0398, jy: 0.0382, jr: 0.0102, cy: 0.0058, cz: 0.003, cw: 0.94, cr: 0.92, cleft: 0.3, nr: 0.0445, es: 0.95, fold: 0.6, crow: 0.25, mas: 0.7, con: 1, lash: 0.0028, gz: [0.01, -0.005, 0.032], fine: 1,
        skin: 0xa97f69, red: 1.15, frk: 0.22, ring: 0.25, lip: 0x8a5f50, lk: 0.85, iris: 0x56707c, white: 0xbcb4a8, hair: 0x7c5c34, lit: 1, line: 0.189, rec: 0.005, hv: 0.0066, sty: 1, gloss: 0.78, bth: 1.08, bar: 0.5, bgp: 0.0098, bk: 0.98, bc: 0x4c3624, mo: 0.86, ch: 0.9, ja: 0.8 },
    };
    const MAN = {}, of = (cls) => MAN[cls] || (MAN[cls] = { ...BASE, ...(WHO[cls] || WHO.soldier) });
    // the heights of the lids' edges k metres out from the middle of an eye (+ toward the ear)
    const lids = (k, P) => {
      const q = k / (k < 0 ? 0.0152 : 0.015), w = Math.max(0, 1 - q * q), m = P.alm ? Math.max(0, 1 - (q + 0.24 * P.alm * w) ** 2) : w, n = P.alm ? Math.max(0, 1 - (q - 0.26 * P.alm * w) ** 2) : w;
      return [0.122 + 0.0042 * P.op * Math.pow(m, 0.62) + (0.06 + P.tilt) * k - 0.0011 * P.epi * ksm(-0.004, -0.013, k) - 0.0015 * P.hd * ksm(0.001, 0.013, k), 0.122 - 0.0048 * P.ol * Math.pow(n, 0.85) + (0.05 + P.tilt) * k];
    };
    // where the hair grows: out = [the scalp, the beard, the brows, the lips' red]
    const ease = (P) => {
      const kN = 0.053 / (0.053 - P.ny), CY = P.cy;
      return (ax, y, z, out, x) => {
        const front = ksm(0.02, 0.05, z), xm = ax / P.mw, ym = y - P.my - P.crn * (xm / 0.023) * (xm / 0.023);
        const lt = Math.sqrt(Math.max(0, 1 - (xm / 0.0222) ** 2)), tl = 0.0076 * (0.35 + 0.65 * P.lu), bl = 0.0108 * (0.35 + 0.65 * P.ll);
        const lip = lt > 0 && y < 0.075 ? ksm(0.0014, -0.0014, ym - 0.0542 - tl * lt * (1 - 0.22 * G2(xm / 0.004))) * ksm(-0.0016, 0.0016, ym - 0.0545 + bl * lt) * ksm(0.075, 0.083, z) : 0;
        let be = 0;
        if (y < 0.13) {
          const rg = (P.cl > 0.002 ? 0.0016 : 0.0035) * nz(ax * 14, y * 14, z * 14), top = rg + 0.07 + 0.006 * ksm(0.012, 0.045, ax) + 0.05 * ksm(0.05, 0.066, ax) * ksm(0.05, 0.02, z) - 0.013 * G2((ax - 0.036) / 0.012) + (1 - 1 / kN) * 0.05;
          be = ksm(top + 0.005, top - 0.007, y) * ksm(-0.022, 0, z) * ksm(-0.045 + CY, -0.005 + CY, y + 0.5 * (z - 0.05)) * (1 - lip);
          const wm = ksm(0.047, 0.054, ym) * ksm(0.042, 0.029, ax + rg) * ksm(0.07, 0.08, z), wc = (1 - wm) * ksm(0.033, 0.018, ax + rg + (P.jl ? 0 : 0.4 * Math.max(0, 0.036 - y))) * ksm(0.035, 0.05, z), soft = 1 - (P.long ? 0 : 0.55) * G2(hyp((ax - 0.03) / 0.008, (ym - 0.05) / 0.009));
          out[4] = wm * P.ml + wc * P.cl * (1 - (P.long ? 0.3 : 0.7) * ksm(0.041, 0.046, ym)) + (1 - wm - wc) * P.jl; be *= wm * P.mo + (wc * P.ch * (1 - (P.long ? 0 : 0.6) * ksm(0.04, 0.046, ym) * ksm(0.004, 0.01, ax)) + (1 - wm - wc) * P.ja) * soft;
        } else out[4] = 0;
        const hl = P.line - (0.03 - 0.5 * P.rec) * ksm(0.04, 0.06, ax) - P.tmp * ksm(0.058, 0.07, ax) + P.rec * G2((ax - 0.036) / 0.014) - (P.sty === 2 ? 0.001 : 0.004) * nz(ax * 60, 1, 1) - (P.sty === 1 ? lockAt(x === undefined ? ax : x) : P.sty * 0.0007 * sn(ax * 420 + 1.5 * sn(ax * 150))) * ksm(0.02, 0.05, z), hy = 0.045 + (hl - 0.045) * ksm(-0.055, 0.01, z);
        const ear = ksm(P.sw - 0.002, P.sw + 0.001, ax) * ksm(P.sty === 1 ? 0.136 : 0.15, P.sty === 1 ? 0.126 : 0.14, y) * ksm(-0.045, -0.034, z) * ksm(0.012, 0.004, z);
        out[0] = y > 0.03 ? ksm(hy - 0.005, hy + 0.006, y) * (1 - ear) * (P.sty ? 1 - ksm(0.151, 0.141, y) * ksm(-0.003, 0.004, z - 0.026 + 0.5 * (0.145 - y)) : 1) : 0; if (P.shv) out[0] *= 1 - P.shv; out[1] = be; out[3] = lip;
        const bt = (ax - P.bgp) / P.bln, bw = 0.0041 * P.bth * (1 - 0.55 * Math.max(0, bt));
        out[2] = bt > -0.06 && bt < 1.05 && y > 0.12 && y < 0.165 ? ksm(bw + 0.0012, bw - 0.0014, Math.abs(y - 0.1392 - P.by - (0.0062 * P.bar) * Math.sin(clamp(bt, 0, 1) * 2.35) + P.btl * bt)) * ksm(-0.06, 0.08, bt) * ksm(1.05, 0.8, bt) * front : 0;
      };
    };
    // (how far the locks at the hairline come down over the forehead: small ones all along it, a few longer ones fallen at one side)
    const lockAt = (x) => 0.004 * Math.abs(sn(x * 105 + 1.2 * sn(x * 41 + 1))) + 0.017 * G2((x + 0.022) / 0.013) * (0.55 + 0.45 * Math.abs(sn(x * 170 + 0.6)));
    // hair combed back off the forehead: how thick it stands there (full over the forehead, close at the sides), and its locks and strands,
    // which run from front to back round the head
    const combed = (x, y, z) => 0.22 + 0.28 * ksm(0.12, 0.165, y) + 0.7 * ksm(0.172, 0.214, y) + 1.15 * G2((z - 0.055) / 0.05) * ksm(0.186, 0.21, y) * (1 + 4 * x);
    const strand = (x, y, z) => { const u = Math.atan2(x + 0.02, y - 0.03); return 0.5 + 0.3 * sn(u * 33 + 1.7 * sn(z * 27 + u * 4 + 2)) + 0.2 * sn(u * 88 + 2.2 * sn(z * 41 + u * 9)); };
    // hair drawn up to a knot high at the back of the head: it lies close at its line and gathers toward the knot, its strands run to it
    const knotA = (x, y, z) => Math.atan2(x, 0.63 * (y - 0.15) + 0.78 * (z + 0.012)), knotD = (y, z) => 0.78 * (y - 0.15) - 0.63 * (z + 0.012);
    const drawn = (x, y, z) => { const t = knotD(y, z); return 0.5 + 0.5 * ksm(-0.06, 0.02, t) + 0.35 * ksm(0.03, 0.085, t) + 0.3 * G2((z - 0.06) / 0.03) * ksm(0.185, 0.21, y); };
    const drawnS = (x, y, z) => { const u = knotA(x, y, z), t = knotD(y, z); return 0.5 + 0.3 * sn(u * 21 + 1.1 * sn(t * 26 + u * 3)) + 0.2 * sn(u * 57 + 1.3 * sn(t * 38 + u * 7)); };
    const hairT = (P, x, y, z) => (P.sty === 2 ? drawn(x, y, z) : combed(x, y, z)), hairS = (P, x, y, z) => (P.sty === 2 ? drawnS(x, y, z) : strand(x, y, z));
    // an ear: a thin leaf standing a little off the head, its rim rolled, a second fold inside it, the lobe, the tab before the hole
    function earFn(P, ax, y, z) {
      const S = G.GFX.S;
      const ty = (y - 0.11) / P.es, tz = (z + 0.014) / P.es, yy = ty * 0.976 + tz * 0.218, zz = tz * 0.976 - ty * 0.218, A = ax - P.sw + 0.0765;
      const w = hyp(yy / 0.0315, zz / (0.0168 + 0.002 * ksm(-0.015, 0.015, yy))), ex = A - 0.0765 - 0.3 * Math.max(0, 0.004 - zz) * ksm(-0.03, -0.004, yy);
      let e = S.smax(Math.abs(ex) - 0.0024, (w - 1) * 0.0165, 0.002);
      e -= 0.0024 * G2((w - 0.88) / 0.1) * ksm(-0.024, -0.01, yy) * (1 - 0.8 * ksm(0.004, 0.012, zz));
      e -= 0.0018 * G2((hyp((yy - 0.001) / 0.02, (zz - 0.002) / 0.01) - 0.8) / 0.17) * (1 - ksm(0, 0.008, zz));
      e = S.smin(e, S.ell(A, yy, zz, 0.0765, -0.024, 0.0035, 0.0042, 0.008, 0.0072), 0.005);
      e = S.smin(e, S.ell(A, yy, zz, 0.0755, -0.002, 0.013, 0.0048, 0.0055, 0.004), 0.004);
      return e;
    }
    // (rough: without what is finer than half a millimetre, for a head seen across a room)
    // (bare: without his ears and the line of his lips, which are shapes of their own: trim)
    function faceFn(P, rough, bare) {
      const S = G.GFX.S, ell = S.ell, sm = S.smin, cap = S.cap, cut = S.cut, EX = P.ex, EY = 0.122, EZ = 0.0755 + P.ez, ER = 0.0122, kN = 0.053 / (0.053 - P.ny), CH = 0.0165 + P.cy, zn = 0.1085 + P.nl, zb = 0.0868 + P.nb, lw = P.lw, fl = P.fl, nk = P.nr / 0.049;
      const grow = ease(P), H = [0, 0, 0, 0, 0], thick = Math.max(P.hv * (1 + 1.6 * P.sty), P.bv, P.ml, P.cl, P.jl) + 0.004;
      // (across a room hair cropped close has no height, nor the face of a man combed back and shaved)
      const tufts = !rough || P.sty || P.long || P.cl > 0.0015, bald = rough && P.sty && P.cl < 0.0015;
      return (x, y, z) => {
        const ax = Math.abs(x), zs = y > 0.15 ? z + P.fs * (y - 0.15) : z;
        // the skull, the forehead, the face under it, the cheekbones and their arches, the flesh of the cheeks
        let d = ell(ax, y, zs, 0, 0.15, -0.012, P.sw, 0.087 + P.st, P.sd);
        if (d < -0.045) return z > 0.03 ? d + 0.022 : d + 0.006;
        d = sm(d, ell(ax, y, zs, 0, 0.15, 0.026 + P.fz, P.fw, 0.06, 0.063), 0.03);
        // (over the brow's line and at the back of the head there is nothing but the skull and the hair)
        if (y < 0.178 && (y < 0.122 || z > -0.05)) {
        d = sm(d, ell(ax, y, z, 0, 0.088, 0.03, 0.054 * lw, 0.056, 0.057), 0.03);
        d = sm(d, ell(ax, y, z, P.ckx, P.cky, P.ckz, 0.02 * P.ckr, 0.0135 * P.ckr, 0.0215 * P.ckr), 0.026);
        // (well off it: nothing on a face stands out further than this, but a beard)
        if (d > 0.05 && y > 0.05) return d - 0.03;
        d = sm(d, cap(ax, y, z, P.ckx + 0.012, P.cky + 0.0045, 0.036, P.sw - 0.0085, 0.108, -0.004, 0.007), 0.03);
        d = sm(d, ell(ax, y, z, 0.039 * lw, 0.068, 0.03, 0.025 * fl, 0.034, 0.04 * (0.6 + 0.4 * fl)), 0.022);
        d = sm(d, ell(ax, y, z, 0.0375 * lw, 0.0785, 0.05, 0.019 * fl, 0.02, 0.0225 * (0.7 + 0.3 * fl)), 0.022);
        if (P.mas) d = sm(d, ell(ax, y, z, 0.05 - 0.012 * (1 - P.mas), 0.077, 0.012, 0.0135, 0.027, 0.034), 0.024);   // (the long muscle of the jaw, from the cheekbone's arch down to its angle)
        // the jaw from under the ear to its angle and on to the chin, the ground of the mouth, the neck and its two cords
        d = sm(d, cap(ax, y, z, P.jt, 0.084, -0.012, P.jw, P.jy, 0.006, P.jr), 0.026);
        d = sm(d, cap(ax, y, z, P.jw, P.jy, 0.006, 0.0155 * P.cw, CH - 0.0015, 0.066 + P.cz, P.jr), 0.026);
        d = sm(d, ell(ax, y, z, 0, CH, 0.0735 + P.cz, 0.0215 * P.cw, 0.0165 * P.cr, 0.0205 * P.cr), 0.014);
        d = sm(d, ell(ax, y, z, 0, 0.057 + P.my, 0.066 + P.lz, 0.032 * P.mw, 0.028, 0.0335), 0.018);
        d = sm(d, ell(ax, y, z, 0.03 * lw, 0.048, 0.0535, 0.0205 * (0.5 + 0.5 * fl), 0.028, 0.0215), 0.022);
        if (P.dbl) d = sm(d, ell(ax, y, z, 0, CH - 0.008, 0.038, 0.036, 0.017, 0.034) + 0.006 * (1 - P.dbl), 0.026);
        if (P.sag) d = sm(d, ell(ax, y, z, 0.0365 * lw, 0.034, 0.042, 0.0135, 0.0135, 0.02) + 0.004 * (1 - P.sag), 0.018);
        d = sm(d, cap(x, y, z, 0, -0.16, -0.012, 0, 0.045, -0.026, P.nr), 0.024);
        d = sm(d, cap(ax, y, z, 0.05 * nk, 0.062, -0.03, 0.016, -0.075, 0.026 + (P.nr - 0.049), 0.0105), 0.014);
        }
        if (z > 0) {
          if (y < -0.005 && y > -0.07) d = sm(d, ell(ax, y, z, 0, -0.03, 0.0275 + (P.nr - 0.049), 0.0085, 0.013, 0.0085), 0.014);
          d += 0.0012 * P.hol * G2(hyp((ax - 0.05) / 0.017, (y - 0.069) / 0.021, (z - 0.05) / 0.026));
          d += 0.0012 * G2(hyp((ax - 0.066) / 0.013, (y - 0.147) / 0.017, (z - 0.045) / 0.025));
          if (y > 0.13 && !rough) { const v = (y - 0.168 - 6 * ax * ax) / 0.0085, w = v - Math.round(v); if (Math.abs(v) < 1.6) d += (0.0004 * P.fold + 0.0007 * P.fwr) * G2(ax / 0.042) * G2(w / 0.19) * (0.6 + 0.4 * nz(x * 6, y * 9, 2)); }
          if (P.cleft && y < 0.035) d += 0.0022 * P.cleft * G2(ax / 0.0032) * G2((y - CH) / 0.009);
          if (P.mar && y < 0.055) d += 0.0008 * P.mar * G2(cap(ax, y, z, 0.026 * P.mw, 0.049 + P.my, 0.083, 0.031 * P.mw, 0.028, 0.068, 0) / 0.0032);
        }
        if (P.tf && ax < 0.075 && y > 0.07 && y < 0.135 && z > 0.03) d = sm(d, ell(ax, y, z, EX - 0.001, 0.1035, 0.0705 + 0.6 * P.ez - 0.004 * (1 - P.tf), 0.0215, 0.0125, 0.0125), 0.012);
        if (ax < 0.09 && y > 0.085 && y < 0.175 && z > 0.015) {
          // the sockets, the brow over them; the lids: a skin a little off the ball, a fold over the upper one, open between their two edges
          d = cut(d, ell(ax, y, z, EX, 0.1255, 0.0965 + P.ez, 0.0205, 0.013, 0.0165), 0.012);
          d = sm(d, cap(ax, y, z, 0.006, 0.1385 + P.by, 0.0865 + P.bz, EX, 0.1428 + P.by, 0.0838 + P.bz, 0.0088 * P.br), 0.011);
          d = sm(d, cap(ax, y, z, EX, 0.1428 + P.by, 0.0838 + P.bz, EX + 0.024, 0.133 + P.by, 0.058 + 0.5 * P.bz, 0.0076 * P.br), 0.016);
          if (!rough) d += 0.0007 * P.fold * G2(hyp((ax - 0.0052) / 0.0016, (y - 0.1405 - P.by) / 0.007)) * ksm(0.08, 0.09, z);
          const k = ax - EX;
          if (P.hd) d = sm(d, ell(ax, y, z, EX + 0.0065, 0.1322, EZ + 0.0062, 0.0135, 0.0045 * P.hd + 0.001, 0.0072), 0.006);
          if (P.epi) d = sm(d, ell(ax, y, z, EX - 0.003, 0.1318, EZ + 0.0072, 0.0165, 0.006 * P.epi, 0.0072), 0.008);
          if (P.bag) { d = sm(d, ell(ax, y, z, EX - 0.0015, 0.1092, EZ + 0.0075, 0.013, 0.0046, 0.0048 * Math.min(1.1, 0.7 + 0.35 * P.bag)), 0.009); d += 0.0005 * P.bag * G2((y - 0.103 - 22 * k * k) / 0.002) * G2(k / 0.013); }
          if (P.crow && !rough && k > 0.014 && k < 0.036) { const a = (y - 0.121) / (k - 0.004); d += 0.0007 * P.crow * Math.pow(Math.max(0, Math.cos(a * 8.5 + 0.5)), 5) * ksm(0.014, 0.018, k) * ksm(0.036, 0.027, k) * G2(a / 0.75); }
          const L = lids(k, P), r = hyp(k, y - EY, z - EZ), cr = 1 - 0.85 * P.epi;
          const sk = r - (ER + 0.0017 + 0.0009 * G2((y - L[0] - 0.002) / 0.0022) - 0.0009 * cr * G2((y - L[0] - 0.0052) / 0.0014) + 0.0006 * G2((y - L[1] + 0.003) / 0.0022));
          d = sm(d, Math.min(S.smax(sk, L[0] - y, 0.001), S.smax(sk, y - L[1], 0.001)), 0.0032);
          const op = Math.max(L[1] - y, y - L[0], Math.abs(k) - 0.0148);
          if (op < 0.002 && z > EZ) d = Math.max(d, -Math.max(op, r - (ER + 0.006)));
        }
        const yn = 0.13 + (y - 0.13) * (y < 0.13 ? kN : 1);
        if (ax < 0.045 && yn > 0.06 && y < 0.15 && z > 0.065) {
          // the nose: its bridge, its hump, its tip, its wings, the nostrils, the crease round a wing (filled within: rays go out through it)
          const nx = Math.abs(x - P.dev * (G2((yn - 0.108) / 0.012) - 0.75 * G2((yn - 0.088) / 0.011))), nw = P.nw, nt = P.nt, ww = P.ww, wh = P.wh;
          let n = S.cone(nx, yn, z, 0, 0.13, zb, 0, 0.094 - P.nd, zn - 0.001, 0.0062 * nw, 0.0078 * nw);
          if (P.hump) n = sm(n, ell(nx, yn, z, 0, 0.1125, (zb + zn) / 2 - 0.0005 + P.hump * 0.6, 0.0056 * nw, 0.0115, 0.0072), 0.006);
          n = sm(n, ell(nx, yn, z, 0.0022 * nt, 0.0868 - P.nd, zn + 0.0015, 0.0088 * nt, 0.0088 * (0.6 + 0.4 * nt), 0.0098), 0.006);
          n = sm(n, ell(nx, yn, z, 0.0126 * ww, 0.082, 0.0975 + 0.5 * P.nl, 0.0062 * wh, 0.0068 * wh, 0.0102), 0.0075);
          n = Math.min(n, cap(ax, yn, z, 0, 0.122, zb - 0.006, 0, 0.09, 0.094, 0.0065));
          // (its sides slope out into the cheeks, no crease between them beside the eye)
          n = sm(n, cap(ax, yn, z, 0.0085 * nw, 0.116, zb - 0.0075, 0.0125 * ww, 0.094, 0.0865 + 0.5 * P.nl, 0.0045), 0.009);
          d = sm(d, n, 0.0075 + 0.0035 * ksm(0.092, 0.104, yn));
          d = cut(d, ell(nx, yn, z, 0.0068 * (0.5 * nt + 0.5 * ww), 0.0765 - 0.4 * P.nd, 0.104 + 0.8 * P.nl, 0.0036 * (0.4 + 0.6 * ww), 0.003, 0.0062), 0.0022);
          d += 0.0008 * G2(cap(nx, yn, z, 0.0185 * ww * (0.6 + 0.4 * wh), 0.0885, 0.092, 0.02 * ww * (0.6 + 0.4 * wh), 0.079, 0.0915, 0) / 0.0026);
        }
        if (ax < 0.056 && y > 0.018 && y < 0.094 && z > 0.05) {
          // the fold from the nose past the mouth, the lips, the line between them, its corners, the groove over it and the dip under it
          const xm = ax / P.mw, ym = y - P.my - P.crn * (xm / 0.023) * (xm / 0.023), zm = z - P.lz, lu = P.lu, ll = P.ll;
          d += 0.0011 * P.fold * G2(cap(ax, y, z, 0.0205 * (0.5 + 0.5 * P.ww), 0.0815 + 0.8 * P.ny, 0.0925, 0.0325 * P.mw, 0.056 + P.my, 0.08, 0) / 0.004);
          d = sm(d, cap(xm, ym, zm, 0.0035, 0.0596 + 0.0008 * (lu - 1) + 0.0006, 0.0955, 0.019, 0.056, 0.086, 0.005 * lu + 0.0006), 0.005);
          d = sm(d, cap(xm, ym, zm, 0, 0.0474 - 0.0012 * (ll - 1), 0.0938, 0.0155, 0.0506, 0.0866, 0.006 * ll + 0.0004), 0.005);
          const yl = 0.0542 - 0.0012 * ksm(0.012, 0.024, xm) + 0.0009 * G2(xm / 0.005);
          if (bare) d += 0.0012 * G2((ym - yl) / 0.0026) * ksm(0.025, 0.017, xm); else d = cut(d, Math.max(Math.abs(ym - yl) - 0.0004, xm - 0.0232, 0.0935 - 13 * xm * xm - zm), 0.0026);
          if (!rough) d += 0.0007 * G2(hyp((xm - 0.0252) / 0.004, (ym - 0.053) / 0.0055, (zm - 0.081) / 0.02));
          if (!rough) d += 0.0005 * G2(hyp(ax / 0.0042, (ym - 0.0675) / 0.007, (zm - 0.099) / 0.012));
          d += 0.0014 * G2(hyp(ax / 0.017, (ym - 0.0375 - 0.5 * P.cy) / 0.0055, (z - 0.09) / 0.016));
        }
        if (!bare && ax > 0.05 && y > 0.05 && y < 0.17 && z > -0.055 && z < 0.04) d = sm(d, earFn(P, ax, y, z), 0.005);
        // the hair, the brows, the beard stand off the skin, in strands combed down
        if (tufts && d < thick + 0.004 && d > -0.008 && !(bald && y < 0.15 && z > 0.02 && ax < 0.052)) {
          grow(ax, y, z, H, x); const st = rough ? 0.72 : 0.72 + 0.28 * nz(x * 11, y * 1.6, z * 11);
          const hs = P.sty ? hairT(P, x, y, z) * (rough ? 0.8 + 0.3 * hairS(P, x, y, z) : 0.68 + 0.52 * hairS(P, x, y, z)) : 1, t = rough ? P.hv * hs * H[0] + P.bv * H[2] + H[4] * H[1] * H[1] * st : P.hv * hs * H[0] * (0.8 + 0.2 * nz(x * 6, y * 6, z * 6)) + P.bv * H[2] * (0.7 + 0.3 * nz(ax * 9 + y * 6, y * 3, 1)) + H[4] * H[1] * H[1] * st; if (t > 0) d -= t;
        }
        if (P.mus && y > 0.03 && y < 0.085 && z > 0.05) {
          // (a great moustache: from the groove under the nose out and down past the corners of the mouth, its hairs combed along it)
          const yq = y - P.my, a = cap(ax, yq, z, 0.004, 0.0672, 0.0975 + P.lz, 0.021, 0.0628, 0.0915 + P.lz, 0), b = cap(ax, yq, z, 0.021, 0.0628, 0.0915 + P.lz, 0.036, 0.0505, 0.077, 0), t = clamp((ax - 0.012) / 0.024, 0, 1);
          d = sm(d, Math.min(a, b) - P.mus * (0.0072 - 0.0046 * t * t) * (0.86 + 0.14 * Math.sin((yq + 0.45 * ax) * 1500 + 2 * Math.sin(ax * 260))), 0.0035);
        }
        if (P.long && y < 0.075 && z > 0.02) {
          // (an old man's beard, hanging from the chin in locks)
          const t = clamp((0.036 - y) / 0.138, 0, 1), w = 0.043 * Math.sqrt(Math.max(0.0025, 1 - t * t)) * (1 - 0.35 * t), q = x + 0.004 * sn(y * 38 + 1) * t, dz = z - 0.064 - 0.095 * t + 0.02 * t * t;
          const b = Math.max((hyp(q / w, dz / (0.026 * (1 - 0.45 * t))) - 1) * 0.02, y - 0.036 - 0.35 * Math.max(0, ax - 0.018));
          if (b < 0.02) d = sm(d, Math.max(b - 0.0036 * locks(x, y, z) * ksm(0.036, 0.012, y), -0.1 - y), 0.009);
        }
        if (P.cap && y > P.cap) d += 0.005 * ksm(P.cap, P.cap + 0.006, y);
        return d;
      };
    }
    // the locks of a long beard at a point of it, by the way round it: broad ones, narrower ones in them, single strands; they wave, and run
    // together toward its tip
    function locks(x, y, z) {
      const t = clamp((0.036 - y) / 0.138, 0, 1), u = Math.atan2(x + 0.004 * sn(y * 38 + 1) * t, z - 0.05 - 0.016 * t) * 0.036;
      const a = sn(u * 270 + 1.5 * sn(y * 33 + u * 60) + 1.1 * sn(y * 71 + 2)), b = sn(u * 640 + 2.1 * sn(y * 52 + u * 110 + 1)), c = sn(u * 1500 + 3 * sn(y * 60 + u * 190));
      return 0.5 * Math.sqrt(Math.abs(a)) + 0.3 * Math.abs(b) + 0.2 * Math.abs(c);
    }
    const inMus = (P, ax, y, z) => { if (!P.mus || y < 0.03 || y > 0.085 || z < 0.05) return 0; const cap = G.GFX.S.cap, yq = y - P.my, t = clamp((ax - 0.012) / 0.024, 0, 1); return ksm(0.0022, 0.0006, Math.min(cap(ax, yq, z, 0.004, 0.0672, 0.0975 + P.lz, 0.021, 0.0628, 0.0915 + P.lz, 0), cap(ax, yq, z, 0.021, 0.0628, 0.0915 + P.lz, 0.036, 0.0505, 0.077, 0)) - P.mus * (0.0072 - 0.0046 * t * t)); };
    const inLong = (P, ax, y, z) => (P.long ? ksm(0.03, 0.018, y - 0.35 * Math.max(0, ax - 0.018)) * ksm(0.03, 0.045, z) * ksm(0.05, 0.043, ax) : 0);
    // the colour of the skin at a point: uneven, red at the nose, the cheeks and the ears, brown in the sockets; freckles, spots, sunburn, old
    // cuts; the lips, a shaven beard's shadow or a beard, the hair, the brows, the lashes along the lids, grime toward the neck
    function skinAt(P, rough) {
      const cap = G.GFX.S.cap, SK = lin(P.skin), HR = mul(lin(P.hair), 0.5), BD = lin(P.bc || P.hair), LP = lin(P.lip), DIRT = lin(0x3a2e24), kN = 0.053 / (0.053 - P.ny), grow = ease(P), H = [0, 0, 0, 0, 0], dk = SK[0] + SK[1] + SK[2] < 0.4 ? 0.45 : 1;
      const dot = (x, y, z, f, t) => ksm(t, t + 0.22, nz(x * f, y * f + 1.3, z * f + 0.7));
      return (x, y, z) => {
        const ax = Math.abs(x), front = ksm(0.02, 0.05, z), yn = 0.13 + (y - 0.13) * (y < 0.13 ? kN : 1), k = ax - P.ex; grow(ax, y, z, H, x);
        let c = mul(SK, 0.95 + 0.06 * nz(x * 9 + 1, y * 9, z * 9) + 0.06 * nz(x * 31, y * 29 + 2, z * 33) + 0.05 * nz(x * 88 + 3, y * 92, z * 85) + 0.04 * nz(x * 210, y * 230 + 1, z * 200));
        const red = P.red * (0.9 * G2(hyp(ax / (0.014 * P.nt), (yn - 0.086) / 0.013)) * ksm(0.092, 0.102, z) + 0.8 * G2(hyp((ax - 0.042) / 0.018, (y - 0.092) / 0.014)) * front + 0.8 * ksm(P.sw - 0.0045, P.sw + 0.0035, ax) + 0.4 * G2(hyp(ax / 0.02, (y - 0.018) / 0.012)) * front);
        c = [c[0] * (1 + 0.06 * red), c[1] * (1 - 0.13 * red), c[2] * (1 - 0.16 * red)];
        if (P.tan) { const t = P.tan * front * (0.8 * G2(hyp(ax / 0.06, (y - 0.1) / 0.018)) + 0.6 * ksm(0.145, 0.165, y)) * (0.75 + 0.25 * nz(x * 24, y * 24, z * 24)); c = [c[0] * (1 - 0.12 * t), c[1] * (1 - 0.24 * t), c[2] * (1 - 0.3 * t)]; }
        if (P.frk) { const t = P.frk * front * ksm(0.06, 0.078, y) * ksm(0.17, 0.14, y) * (0.35 + 0.65 * G2(hyp(ax / 0.055, (y - 0.1) / 0.022))) * Math.max(dot(x, y, z, 9.5, 0.32), 0.8 * dot(y, x, z, 14, 0.36)); c = mix(c, [c[0] * 0.66, c[1] * 0.46, c[2] * 0.34], 0.75 * t); }
        if (P.age) { const t = P.age * dot(x + 0.31, y, z, 5.2, 0.42) * ksm(0.07, 0.1, y); c = mix(c, [c[0] * 0.6, c[1] * 0.48, c[2] * 0.4], 0.55 * t); }
        const so = P.ring * (G2(hyp((k + 0.0103) / 0.012, (y - 0.1135) / 0.0085)) * 0.55 + G2(hyp(k / 0.022, (y - 0.129) / 0.007)) * 0.5 + 0.35 * G2(hyp(k / 0.016, (y - 0.109) / 0.006))) * front; c = [c[0] * (1 - 0.18 * so), c[1] * (1 - 0.26 * so), c[2] * (1 - 0.22 * so)];
        c = mul(c, 1 - 0.1 * Math.min(2, P.fold) * G2(cap(ax, y, z, 0.0205 * (0.5 + 0.5 * P.ww), 0.0815 + 0.8 * P.ny, 0.0925, 0.0325 * P.mw, 0.056 + P.my, 0.08, 0) / 0.0035));
        for (const s of P.scar) {
          const dx = s[2] - s[0], dy = s[3] - s[1], t = clamp(((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy), 0, 1), q = hyp(x - s[0] - dx * t + 0.0012 * nz(y * 40, 1, 1), y - s[1] - dy * t), w = s[4] * (1 - 0.5 * Math.abs(2 * t - 1));
          if (q < w * 2 && z > 0.02) { const m = ksm(w * 1.6, w * 0.6, q); c = mix(c, dk < 1 ? mix(c, [0.4, 0.22, 0.17], 0.35) : [c[0] * 1.12, c[1] * 0.9, c[2] * 0.88], 0.75 * m); H[2] *= 1 - m; H[1] *= 1 - 0.8 * m; }
        }
        if (P.fine && ax > P.sw - 0.004) {   // (the folds of the ear, in the colour: finer than its shape in the game)
          const ty = (y - 0.11) / P.es, tz = (z + 0.014) / P.es, yy = ty * 0.976 + tz * 0.218, zz = tz * 0.976 - ty * 0.218, w = hyp(yy / 0.0315, zz / 0.0168);
          if (w < 1.1) c = mul(c, 1 - 0.5 * G2((w - 0.74) / 0.1) * ksm(-0.02, -0.006, yy) - 0.62 * G2(hyp((yy + 0.004) / 0.0095, (zz - 0.004) / 0.0065)) - 0.25 * G2(hyp((yy - 0.013) / 0.006, (zz - 0.001) / 0.006)));
        }
        if (P.soot) {   // (a film of soot, clean where the goggles sat, their edge a darker line)
          const g = hyp(k / 0.029, (y - 0.124) / 0.026), a = P.soot * (0.42 + 0.3 * nz(x * 5 + 1, y * 5, z * 5) + 0.2 * nz(x * 17, y * 9, z * 17)) * ksm(0.97, 1.12, g) * front * ksm(0.176, 0.166, y) + 0.22 * P.soot * G2((g - 1.03) / 0.07) * front;
          c = mix(c, [0.02, 0.017, 0.015], clamp(a, 0, 0.62));
        }
        const l = 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2], st = 0.86 + 0.16 * nz(x * 90, y * 90, z * 90) + 0.3 * nz(x * 330, y * 350 + 1, z * 320), lb = H[4] > 0.0007 ? 1 : 0.62;
        c = mix(c, lb === 1 ? mul(BD, 0.75 + 0.35 * nz(x * 24, y * 5, z * 24)) : mix(mul(BD, 0.9), [l * 0.5, l * 0.5, l * 0.53], 0.6), clamp(H[1] * lb * st, 0, 1));
        const lg = inLong(P, ax, y, z); if (lg) c = mix(c, mul(BD, 0.42 + 0.68 * locks(x, y, z) + 0.1 * nz(x * 60, y * 9, z * 60)), lg);
        const ms = inMus(P, ax, y, z); if (ms) c = mix(c, mul(BD, 0.8 + 0.4 * Math.sin((y + 0.45 * ax) * 1500 + 2 * Math.sin(ax * 260)) * 0.6 + 0.1 * nz(x * 40, y * 40, z * 40)), ms);
        c = mix(c, mix([c[0] * 0.9, c[1] * 0.62, c[2] * 0.6], LP, P.lk), H[3] * (1 - ms) * 0.85 * (1 - 0.12 * nz(x * 90, y * 20, z * 20)));
        if (P.sty) { const q = hairS(P, x, y, z), e = ksm(0.22, 0.62, H[0] * (0.62 + 0.76 * q)); c = mix(c, mul(HR, (0.95 + 1.35 * q) * (0.92 + 0.16 * nz(x * 60, y * 60, z * 9))), e); } else c = mix(c, HR, clamp(H[0] * (0.84 + 0.16 * nz(x * 130, y * 130, z * 130)), 0, 1));
        c = mix(c, P.con ? mul(HR, P.sty === 2 ? 0.6 : 0.42) : HR, P.bk * H[2] * (0.88 + 0.12 * Math.sin((ax * 0.8 + y * 0.6) * 4200)));
        if (P.con) {
          // (the light on a deep-cut face, seen from across a room too: the hollow of the cheek, the socket under the brow, beside the nose, under
          // the lip, the temple; the line the lips meet in and its corners; the fold over the lid; the neck in the jaw's shadow)
          const xm = ax / P.mw, ym = y - P.my;
          const cn = P.con * (rough ? 1 : 0.35); c = mul(c, (1 - cn * front * Math.min(0.6, 0.1 * G2(hyp((ax - 0.05) / 0.015, (y - 0.066 - 0.5 * (ax - 0.05)) / 0.017)) + 0.24 * G2(hyp((k - 0.001) / 0.016, (y - 0.1325) / 0.0048)) + 0.1 * G2(hyp((ax - 0.0145) / 0.006, (y - 0.108) / 0.014)) + 0.2 * G2(hyp(ax / 0.014, (ym - 0.0385) / 0.004)) + 0.12 * G2(hyp((ax - 0.064) / 0.01, (y - 0.15) / 0.02))))
            * (1 - 0.3 * front * ksm(0.026, 0.019, xm) * G2((ym - 0.0538) / 0.0024)) * (1 - 0.35 * front * G2(hyp((xm - 0.0235) / 0.0035, (ym - 0.0538) / 0.0025))) * (1 - 0.5 * cn * ksm(0.03, 0.004, y - 0.12 * ax) * ksm(0.07, 0.052, z)));
          if (Math.abs(k) < 0.015 && front) c = mul(c, 1 - 0.4 * G2((y - lids(k, P)[0] - 0.0058) / 0.0011));
        }
        if (Math.abs(k) < 0.0158 && z > 0.065) {
          const L = lids(k, P), u = y - L[0], v = L[1] - y; c = mix(c, [0.012, 0.009, 0.008], ksm(P.lash, 0.0003, u) * ksm(-0.004, -0.001, u) * 0.9 * ksm(-0.0158, -0.01, k) * ksm(0.0158, 0.0125, k)); c = mix(c, [c[0] * 0.62, c[1] * 0.42, c[2] * 0.4], ksm(0.0014, 0.0002, v) * ksm(-0.004, -0.001, v) * 0.8);
        }
        c = mul(c, 1 - 0.75 * G2(hyp((ax - 0.0068 * (0.5 * P.nt + 0.5 * P.ww)) / 0.0034, (yn - 0.0772 + 0.4 * P.nd) / 0.0026)) * ksm(0.095 + 0.8 * P.nl, 0.1 + 0.8 * P.nl, z));
        return mix(c, DIRT, dk * 0.6 * Math.min(0.5, 0.35 * ksm(0.02, -0.03, y) * (1 - lg) + 0.22 * ksm(0.05, 0.07, ax) * ksm(0.05, 0.02, z) + 0.1 * Math.max(0, nz(x * 24 + 2, y * 23, z * 22 + 1)) + (P.soot ? 0.5 * Math.max(0, nz(x * 8, y * 7 + 1, z * 8)) : 0)));
      };
    }
    // an eye's ball, its rings of corners about the way it looks: the white shaded toward the corners and under the upper lid, the iris dark at
    // its rim and paler within, the pupil, the lamp's small glint in it. dims: the light given it, one set of colours for each ([white, glint])
    const RING = [0, 0.12, 0.2, 0.245, 0.34, 0.44, 0.492, 0.532, 0.78, 1.1, 1.45];   // (few rings, set where an eye's colours change)
    function eyesGeo(P, NR, NS, dims) {
      const EX = P.ex, EZ = 0.0755 + P.ez, ER = 0.0122, pos = [], nor = [], col = [], idx = [], IR = lin(P.iris), WH = lin(P.white), PK = lin(0x9a6a58), g0 = P.gz;   // (g0: where they look, and how far they turn to one another)
      for (const s of [-1, 1]) {
        const o = pos.length / 3, g = [g0[0] - s * g0[2], g0[1]];
        for (let i = 0; i <= NR; i++) for (let j = 0; j <= NS; j++) {
          const th = NR === 10 ? RING[i] : (i / NR) * 1.45, a = (j / NS) * 6.28319, q = Math.sin(th); let nx = q * Math.cos(a), ny = q * Math.sin(a), nq = Math.cos(th);
          nx += g[0] * nq; ny += g[1] * nq; const l = hyp(nx, ny, nq); nx /= l; ny /= l; nq /= l;
          const y = 0.122 + ny * ER, k = nx * ER * s, L = lids(k, P); let c = mix(WH, PK, 0.55 * ksm(0.7, 1.15, Math.abs(k) / ER));
          if (q < 0.505) c = mix(c, mix(mix(mul(IR, 1.9), IR, ksm(0.22, 0.38, q)), mul(IR, 0.22), ksm(0.38, 0.48, q)), ksm(0.505, 0.475, q));
          c = mix(c, [0.004, 0.004, 0.004], ksm(0.24, 0.2, q)); c = mul(c, (1 - 0.7 * ksm(-0.0036, 0.0002, y - L[0])) * (1 - 0.3 * ksm(0.002, 0, y - L[1])));
          pos.push(s * EX + nx * ER, y, EZ + nq * ER); nor.push(nx, ny, nq); col.push(c[0], c[1], c[2]);
          if (i && j) { const A = o + (i - 1) * (NS + 1) + j - 1, B = A + NS + 1; idx.push(A, B, B + 1, A, B + 1, A + 1); }
        }
        // the lamp in it, round and sharp, and its fainter answer low on the other side
        for (const [gx, gy, r] of [[-0.15, 0.185, 0.085], [0.17, -0.15, 0.036]]) {
          const b = pos.length / 3, w = [gx, gy, Math.sqrt(1 - gx * gx - gy * gy)];
          for (let j = 0; j <= 10; j++) { const a = j / 10 * 6.28319, q = j ? r : 0, x = w[0] + q * Math.cos(a), y = w[1] + q * Math.sin(a), h = Math.sqrt(1 - x * x - y * y); pos.push(s * EX + x * ER * 1.012, 0.122 + y * ER * 1.012, EZ + h * ER * 1.012); nor.push(x, y, h); col.push(1.3, 1.22, 1.1); if (j) idx.push(b, b + j, b + (j % 10) + 1); }
        }
      }
      const E = new THREE.BufferGeometry(); E.userData.sh = dims.map(([w, e]) => new THREE.Float32BufferAttribute(col.map((v, i) => { const h = i - (i % 3); return col[h] > 1 ? v * e : v * w * (pos[h] > 0 ? 0.6 : 1); }), 3));
      E.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); E.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); E.setAttribute('color', E.userData.sh[0]); E.setIndex(idx); return E;
    }
    // a man's head carved: parts [lo, hi, cell], each coarser one left open where the finer first one lies; shades(x, y, nx, ny, nz): the light
    // given each point, one set of colours for each (userData.sh)
    // (the hair's single strands are finer than the shape's points: a picture of them laid along the way it is combed; the skin takes the
    // picture's white edge)
    let STR = null;
    const hairMap = () => STR || (STR = (() => {
      const t = G.Tex.pixTex(512, (u, v, o) => {
        const w = 6.28319, e = Math.min(v, 1 - v), a = Math.sin(w * (17 * u + 0.5 * Math.sin(w * v * 1.5 + 1))), b = Math.sin(w * (43 * u + 0.7 * Math.sin(w * (v * 2.1 + 2 * u)))), c = Math.sin(w * (89 * u + 0.6 * Math.sin(w * (v * 3.3 + 3 * u) + 2))), d = Math.sin(w * (151 * u + 0.8 * Math.sin(w * (v * 2.7 + 5 * u))));
        const k = 0.6 + 0.12 * a + 0.13 * b + 0.12 * c + 0.1 * d; o[0] = o[1] = o[2] = 1 + (Math.max(0.12, k) - 1) * ksm(0.06, 0.16, e); o[3] = 1;
      }); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
    })());
    function hairUV(g, P) {
      const grow = ease(P), H = [0, 0, 0, 0, 0], ps = g.attributes.position, n = ps.count, uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i); grow(Math.abs(x), y, z, H, x); if (H[0] < 0.001) continue; if (P.sty === 2) { uv[i * 2] = knotA(x, y, z) * 5 / 6.28319; uv[i * 2 + 1] = H[0] > 0.3 ? 0.5 + knotD(y, z) * 2.5 : 0; } else { uv[i * 2] = Math.atan2(x + 0.02, y - 0.03 + 0.25 * (1 - H[0]) * ksm(0.01, 0.05, z)) * 5 / 6.28319; uv[i * 2 + 1] = H[0] > 0.3 ? 0.5 + z * 2.5 : 0; } }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    function* carve(cls, parts, shades, rough) {
      const P = of(cls), fn = faceFn(P, rough, true), tint = skinAt(P, rough), geos = [], F = parts.length > 1 ? parts[0] : null;
      for (const q of parts) {
        // (a coarser one does not ask what lies well inside the finer one: the wall it finds round that is left open with the rest)
        const e2 = q[2], m = 2.5 * e2, f2 = F && q !== F ? (x, y, z) => (z > F[0][2] + m && y > F[0][1] + m && y < F[1][1] - m && x > F[0][0] + m && x < F[1][0] - m ? 0.0005 : fn(x, y, z)) : fn;
        // (a head always covered has no back to its crown: every cap, hood and helm comes lower there; cowl: a hood, down to the neck)
        const hid = rough && !P.sty && F && q !== F, hy = P.cowl || 0.12, hz = P.cowl ? -0.022 : -0.035, f3 = hid ? (x, y, z) => (z < hz && y > hy ? 0.0005 : f2(x, y, z)) : f2;
        const g = yield* G.GFX.S.meshG(f3, q[0], q[1], e2, true), ps = g.attributes.position, ns = g.attributes.normal, n = ps.count, cs = []; let used = null;
        if (F && q !== F) {
          const I = g.index.array, out = [], inside = (a, b, d, k) => { const v = (ps.array[a * 3 + k] + ps.array[b * 3 + k] + ps.array[d * 3 + k]) / 3; return v > F[0][k] + e2 && (k === 2 || v < F[1][k] - e2); };
          for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], d = I[i + 2]; if (hid && ps.array[a * 3 + 2] + ps.array[b * 3 + 2] + ps.array[d * 3 + 2] < 3 * (e2 * 0.6 + hz) && ps.array[a * 3 + 1] + ps.array[b * 3 + 1] + ps.array[d * 3 + 1] > 3 * (hy - e2 * 0.6)) continue; if (!(inside(a, b, d, 0) && inside(a, b, d, 1) && inside(a, b, d, 2))) out.push(a, b, d); }
          g.setIndex(out); used = new Uint8Array(n); for (const i of out) used[i] = 1;
        }
        for (let i = 0; i < n; i++) {
          if (used && !used[i]) { if (!i) for (let s = 0, k = shades(0, 0, 0, 0, 1, P).length; s < k; s++) cs[s] = new Float32Array(n * 3); continue; }
          const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), nx = ns.getX(i), ny = ns.getY(i), nq = ns.getZ(i), t = tint(x, y, z);
          const a1 = rough ? 0.9 : fn(x + nx * 0.004, y + ny * 0.004, z + nq * 0.004) / 0.004, a2 = fn(x + nx * 0.011, y + ny * 0.011, z + nq * 0.011) / 0.011, f = 1 - 0.36 * (1 - clamp((a1 + a2) / 2, 0, 1)), sh = shades(x, y, nx, ny, nq, P);
          for (let s = 0; s < sh.length; s++) { const c = cs[s] || (cs[s] = new Float32Array(n * 3)); for (let e = 0; e < 3; e++) c[i * 3 + e] = t[e] * f * sh[s]; } if (i % 700 === 699) yield;
        }
        if (P.sty) hairUV(g, P); else g.deleteAttribute('uv'); g.userData.sh = cs.map((a) => new THREE.BufferAttribute(a, 3)); g.setAttribute('color', g.userData.sh[0]); geos.push(g);
      }
      yield; for (const g of trim(P, fn, tint, shades, rough, parts.length > 1)) geos.push(g);
      return geos;
    }
    // what is finer than a head's points, or runs along a line of it: the ears, the line his lips meet in, his lashes, the short hair along
    // the line of hair drawn up. whole: more of him than his eyes
    function trim(P, fn, tint, shades, rough, whole) {
      const out = [], V = (x, y, z) => new THREE.Vector3(x, y, z), D = P.sty === 2;
      const done = (pos, nor, base, idx, uv) => {
        const n = pos.length / 3, cs = [], g = new THREE.BufferGeometry();
        for (let i = 0; i < n; i++) { const j = i * 3, sh = shades(pos[j], pos[j + 1], nor[j], nor[j + 1], nor[j + 2], P); for (let s = 0; s < sh.length; s++) { const c = cs[s] || (cs[s] = new Float32Array(n * 3)); for (let e = 0; e < 3; e++) c[j + e] = base[j + e] * sh[s]; } }
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); if (P.sty) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv || new Float32Array(n * 2), 2));
        g.userData.sh = cs.map((a) => new THREE.BufferAttribute(a, 3)); g.setAttribute('color', g.userData.sh[0]); g.setIndex(idx); out.push(g);
      };
      const face = (x, y) => { let z = 0.135; for (let i = 0; i < 40; i++) { const d = fn(x, y, z); if (d < 0.0001) break; z -= Math.max(0.0002, d * 0.8); } return z; };
      const nrm = (x, y, z) => { const h = 0.0022, n = V(fn(x + h, y, z) - fn(x - h, y, z), fn(x, y + h, z) - fn(x, y - h, z), fn(x, y, z + h) - fn(x, y, z - h)); return n.normalize(); };
      // a ribbon lying on the face: at(i / nu, j) -> [x, y, how dark, lift], its rows from the top down
      const ribbon = (nu, nv, at, ink) => {
        const pos = [], nor = [], col = [], idx = [];
        for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
          const [x, y, k, up] = at(i / nu, j), z = face(x, y), n = nrm(x, y, z), c = mix(mul(tint(x, y, z), 0.94), ink, k), o = i * (nv + 1) + j; pos.push(x, y, z + up); nor.push(n.x, n.y, n.z); col.push(c[0], c[1], c[2]);
          if (i && j) { const A = o - nv - 2, B = A + 1; idx.push(A, B, o, A, o, o - 1); }
        }
        done(pos, nor, col, idx);
      };
      for (const s of [-1, 1]) {
        // the lashes: along the edge of the upper lid, thicker and a little drawn out toward the ear; under the lower lid only a shade
        const nu = rough ? 12 : 24;
        ribbon(nu, 3, (t, j) => { const u = s > 0 ? t : 1 - t, k = -0.0146 + 0.0312 * u, w = P.lash * (0.3 + 0.75 * ksm(0, 0.65, u)) * ksm(1.06, 0.86, u), L = lids(Math.min(k, 0.0143), P)[0] + 0.12 * Math.max(0, k - 0.0143); return [s * (P.ex + k), L + [w, w * 0.62, 0.0002, -0.0004][j], [0, 0.72, 0.94, 0.94][j] * ksm(0, 0.12, u) * ksm(1.02, 0.9, u), 0.0005]; }, [0.012, 0.009, 0.008]);
        ribbon(nu, 2, (t, j) => { const u = s > 0 ? t : 1 - t, k = -0.0125 + 0.0265 * u, L = lids(k, P)[1]; return [s * (P.ex + k), L - [0.0001, 0.0006, 0.0015][j], [0.5, 0.42, 0][j] * ksm(0, 0.3, u) * ksm(1.02, 0.85, u), 0.0004]; }, [0.03, 0.018, 0.014]);
      }
      if (!whole) return out;
      ribbon(rough ? 22 : 44, 4, (t, j) => {
        const xm = (t - 0.5) * 0.0472, a = Math.abs(xm), w = 0.0009 + 0.0011 * Math.sqrt(Math.max(0, 1 - (a / 0.0236) ** 2)); return [xm * P.mw, 0.0542 - 0.0012 * ksm(0.012, 0.024, a) + 0.0009 * G2(xm / 0.005) + P.my + P.crn * (xm / 0.023) ** 2 + w * (1 - j / 2), [0, 0.5, 0.95, 0.6, 0][j] * ksm(0.0236, 0.019, a), 0.0009];
      }, mul(lin(P.lip), 0.12));
      if (P.sw < 0.079 && !P.long && !(rough && P.cowl)) {   // (under a hood none are seen)
        // the ears: cut from their own shape, finely; what lies inside the head left off
        const eF = (x, y, z) => earFn(P, x, y, z), S = G.GFX.S, x0 = P.sw - 0.007, it = S.meshG(eF, [x0, 0.07, -0.042], [P.sw + 0.017, 0.152, 0.018], rough ? 0.0026 : 0.0016); let r; do r = it.next(); while (!r.done);
        const g = r.value, ps = g.attributes.position.array, ns = g.attributes.normal.array, n = ps.length / 3, I = g.index.array, d = new Float32Array(n), id = new Int32Array(n).fill(-1);
        for (let i = 0; i < n; i++) d[i] = fn(ps[i * 3], ps[i * 3 + 1], ps[i * 3 + 2]);
        for (const s of [-1, 1]) {
          const pos = [], nor = [], col = [], idx = []; id.fill(-1);
          for (let i = 0; i < I.length; i += 3) {
            const t = [I[i], I[i + 1], I[i + 2]]; if (Math.max(d[t[0]], d[t[1]], d[t[2]]) < -0.0012) continue;
            for (const v of t) if (id[v] < 0) {
              id[v] = pos.length / 3; const x = ps[v * 3], y = ps[v * 3 + 1], z = ps[v * 3 + 2], a = ns[v * 3], b = ns[v * 3 + 1], c = ns[v * 3 + 2], o = clamp(Math.min(eF(x + a * 0.005, y + b * 0.005, z + c * 0.005) / 0.005, fn(x + a * 0.009, y + b * 0.009, z + c * 0.009) / 0.009), 0, 1), k = tint(s * x, y, z);
              pos.push(s * x, y, z); nor.push(s * a, b, c); for (let e = 0; e < 3; e++) col.push(k[e] * (0.5 + 0.5 * o));
            }
            if (s > 0) idx.push(id[t[0]], id[t[1]], id[t[2]]); else idx.push(id[t[0]], id[t[2]], id[t[1]]);
          }
          done(pos, nor, col, idx);
        }
      }
      if (D) {
        // the short hair at the line of hair drawn up: fine locks from the skin into the hair, all toward the knot
        const C = V(0, 0.13, -0.012), K = V(0, 0.225, -0.072), H = [0, 0, 0, 0, 0], grow = ease(P), dir = V(0, 0, 0), HR = mul(lin(P.hair), 0.5);
        const surf = (q, up) => { dir.copy(q).sub(C).normalize(); let r = 0.16; for (let i = 0; i < 30; i++) { const d = fn(C.x + dir.x * r, C.y + dir.y * r, C.z + dir.z * r); if (d < 0.0002) break; r -= Math.max(0.0003, d * 0.8); } return C.clone().addScaledVector(dir, r + up); };
        for (let i = 0; i < 40; i++) {
          const j = (i * 0.618034) % 1, th = 0.72 + i / 39 * 2.36, z0 = -0.012 + 0.08 * Math.cos(th), earAt = z0 > -0.05 && z0 < 0.016; let lo = earAt ? 0.146 : 0.03, hi = 0.21, p = null;
          for (let k = 0; k < 6; k++) { const y = (lo + hi) / 2; p = surf(V(Math.sin(th) * 0.08, 0.13 + (y - 0.13), -0.012 + 0.08 * Math.cos(th)), 0); grow(Math.abs(p.x), p.y, p.z, H, p.x); if (H[0] > 0.5) hi = y; else lo = y; }
          if (p.y > 0.186) continue;
          for (const s of [-1, 1]) {
            const a = V(s * p.x, p.y - (earAt ? 0.007 : 0.003) - 0.004 * j, p.z + 0.001), w = V(K.x - a.x, K.y - a.y, K.z - a.z).normalize(), L = 0.026 + 0.014 * j, at = (t, up) => surf(V(a.x + w.x * L * t, a.y + w.y * L * t, a.z + w.z * L * t), up);
            const g = lockG([at(0, 0.0002), at(0.35, 0.0011), at(0.7, 0.0011), at(1, -0.0012)], 0.0068 + 0.003 * j, { c: C, u: j, nv: 5, nu: 4, flat: 0.16, col: mul(HR, 1.5 + 0.7 * j), w: (t) => 0.1 + 0.9 * Math.sin(Math.min(1, t * 1.5) * 1.571) }), A = g.attributes;
            done(Array.from(A.position.array), Array.from(A.normal.array), Array.from(A.color.array), Array.from(g.index.array), A.uv.array);
          }
        }
      }
      return out;
    }
    // his surface and his eyes in the frame of what is worn on the head (before HEAD draws that in)
    const INH = {}, inHead = (cls) => INH[cls] || (INH[cls] = (() => { const P = of(cls), f = faceFn(P), a = HEAD[0] / P.gs[0], b = HEAD[1] / P.gs[1], c = HEAD[2] / P.gs[2]; return (x, y, z) => f(x * a, y * b, z * c); })());
    const eyeAt = (cls) => { const P = of(cls); return { x: P.ex * P.gs[0] / HEAD[0], y: 0.122 * P.gs[1] / HEAD[1], z: (0.0755 + P.ez + 0.0122) * P.gs[2] / HEAD[2] }; };
    // the head as the game shows it, one shape for each class, made at its first use and kept: the face finer than the rest of it
    const GAME = {};
    function game(cls) {
      if (GAME[cls] !== undefined) return GAME[cls];
      if (!G.GFX || !G.GFX.S || !G.GFX.S.meshG) return (GAME[cls] = null);
      const P = of(cls), nar = P.sty || P.cowl, it = carve(cls, [[[nar ? -0.062 : -0.07, 0.028, nar ? 0.045 : 0.034], [nar ? 0.062 : 0.07, 0.158, 0.135], P.fine ? 0.0023 : 0.0032], [[-0.105, P.long ? -0.112 : -0.07, -0.125], [0.105, 0.25, P.long ? 0.168 : 0.114], P.sty === 1 ? 0.0034 : P.sty ? 0.0058 : 0.0068]], () => [0.72], 1); let r; do r = it.next(); while (!r.done);
      return (GAME[cls] = catB([...r.value, eyesGeo(P, 10, 16, [[0.68, 0.95]])]));
    }
    // a head for a figure, in a skin of its own (a buff lights one figure, not all of its class)
    function mesh(J, cls) {
      const g = game(cls), P = of(cls); if (!g) return null;
      const m = J.menM || (J.menM = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true })); m.roughness = P.gloss; const map = P.sty ? hairMap() : null; if (m.map !== map) { m.map = map; m.needsUpdate = true; }
      const o = new THREE.Mesh(g, m); o.scale.set(P.gs[0] / HEAD[0], P.gs[1] / HEAD[1], P.gs[2] / HEAD[2]); o.castShadow = true; o.frustumCulled = false; o.userData.al = 1; return o;
    }
    // his eyes and what is round them, alone and in shadow, seen through the slits of a helm; dz: brought forward this far
    const PEEP = {};
    function peep(J, cls, dz) {
      if (!G.GFX || !G.GFX.S || !G.GFX.S.meshG) return null; const P = of(cls), m = J.menM || (J.menM = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: P.gloss }));
      const g = PEEP[cls] || (PEEP[cls] = (() => { const it = carve(cls, [[[-0.058, 0.104, 0.05], [0.058, 0.15, 0.115], 0.003]], () => [0.5], 1); let r; do r = it.next(); while (!r.done); return catB([...r.value, eyesGeo(P, 10, 16, [[0.5, 0.9]])]); })());
      const o = new THREE.Mesh(g, m); o.scale.set(P.gs[0] / HEAD[0], P.gs[1] / HEAD[1], P.gs[2] / HEAD[2]); o.position.set(0, 0.0045, dz); o.frustumCulled = false; return o;
    }
    // a faint light in his eyes, round the pupil: laid over them, it adds to what is there
    const GLOW = {};
    function glow(cls, hex) {
      const P = of(cls), g = GLOW[cls] || (GLOW[cls] = (() => {
        const pos = [], col = [], idx = [], R = [0.24, 0.36, 0.52], ER = 0.0122 * 1.006;
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j <= 16; j++) {
          const a = j / 16 * 6.28319, q = R[i], nq = Math.sqrt(1 - q * q); let x = q * Math.cos(a) + (P.gz[0] - s * P.gz[2]) * nq, y = q * Math.sin(a) + P.gz[1] * nq; const l = hyp(x, y, nq), o = pos.length / 3, k = i === 1 ? 1 : 0;
          pos.push(s * P.ex + x / l * ER, 0.122 + y / l * ER, 0.0755 + P.ez + nq / l * ER); col.push(k, k, k); if (i && j) idx.push(o - 18, o - 1, o, o - 18, o, o - 17);
        }
        const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); q.setIndex(idx); return q;
      })());
      const m = new THREE.MeshBasicMaterial({ color: hex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); m.color.multiplyScalar(P.glow);
      const o = new THREE.Mesh(g, m); o.scale.set(P.gs[0] / HEAD[0], P.gs[1] / HEAD[1], P.gs[2] / HEAD[2]); o.frustumCulled = false; return o;
    }
    // the common head put away and the man's in its place, what is worn drawn in to it (undone as the figure is dressed again); the
    // heavy's great helm shows nothing of him, the close view brings its own (bodyview.js)
    function put(J, cls) {
      J.menOn = null; if (!WHO[cls] || !J.M) return; const own = cls !== 'heavy' && !J.near; if (own && !game(cls)) return;   // (the heavy's head is made when another helm is put on him)
      const hid = [], prev = J.sootUndo;
      for (const o of J.head.children) if (o.isMesh && o.visible && (o.material === J.M.skin || o.material === J.M.eye || o === J.hood) && !J.dressed.includes(o)) { o.visible = false; hid.push(o); }
      J.head.scale.set(HEAD[0], HEAD[1], HEAD[2]);
      J.sootUndo = () => { for (const o of hid) o.visible = true; J.head.scale.setScalar(1); if (prev) prev(); };
      J.M.skin.color.set(of(cls).skin).multiplyScalar(0.68);
      if (!own) return;
      J.menOn = mesh(J, cls); J.head.add(J.menOn); J.dressed.push(J.menOn);
    }
    return { HEAD, WHO, of, hairMap, faceFn, eyesGeo, carve, inHead, eyeAt, game, mesh, put, peep, glow };
  })();
  // ==== bodies b: the sniper and the swordsman (AV.dress) ==========================================================================
  // Their cloth is made as cloth: each garment (a hood, a cape, a cloak, a haori and its sleeves, a hakama) a sheet of its own shape
  // with a thickness, hanging in folds, its weave laid along it, and its dye, fading and dirt in the colours of its corners - one
  // white material per kind of cloth and bone, the colour all in the corners (linear, as the material's colour would be). Their faces
  // are carved whole (S.mesh: skull, brow, cheekbones, nose, lips, jaw, ears, eye sockets) with eyes and lids of their own, made once
  // per class and shared by every figure of it. The small hard things (buckles, rounds, a sword's mounts) go into each bone's matte
  // and metal shapes like the grenadier's (mergeBone).
  const SHB = {};
  const sstepB = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const linB = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
  const mixB = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const hashB = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
  // a value along knots [[v, a, b, ...], ...] at v, through them smoothly (column i of the knots)
  const knotB = (K, v, i) => {
    const n = K.length - 1; let k = 0; while (k < n - 1 && v > K[k + 1][0]) k++;
    const a = K[k], b = K[k + 1], h = b[0] - a[0], t = Math.min(1, Math.max(0, (v - a[0]) / h));
    const sl = (j) => { const p = K[Math.max(0, j - 1)], q = K[Math.min(n, j + 1)]; return (q[i] - p[i]) / (q[0] - p[0]); };
    const m0 = sl(k) * h, m1 = sl(k + 1) * h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a[i] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[i] + (t3 - t2) * m1;
  };
  // a sheet of cloth: fn(u, v, p) puts the point at (u across, v down; both 0..1) into p, in the bone's frame. It is given a thickness
  // (o.th, or o.th(u, v)): an inside a little within it and the edges closed; its outside faces away from o.c (a point; or else the
  // bone's upright axis); its weave is laid at o.kx, o.ky repeats over u and v; o.tint(u, v, p, n) gives each corner its colour
  // (linear rgb), the inside a little darker. o.wrap: u goes all the way round (the first and last columns meet, no edge there)
  function sheetB(nu, nv, fn, o) {
    o = o || {};
    const W = nu + 1, H = nv + 1, n = W * H, P = new Float32Array(n * 3), q = new THREE.Vector3();
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { fn(i / nu, j / nv, q); const k = (j * W + i) * 3; P[k] = q.x; P[k + 1] = q.y; P[k + 2] = q.z; }
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), N = new Float32Array(n * 3);
    const col = (i) => (o.wrap ? (i < 0 ? i + nu : i > nu ? i - nu : i) : Math.max(0, Math.min(nu, i)));
    const at = (i, j, v) => { const k = (Math.max(0, Math.min(nv, j)) * W + col(i)) * 3; return v.set(P[k], P[k + 1], P[k + 2]); };
    let out = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      at(i + 1, j, a).sub(at(i - 1, j, d)); at(i, j + 1, b).sub(at(i, j - 1, d));
      d.crossVectors(b, a); if (d.lengthSq() < 1e-16) d.set(0, 1, 0); d.normalize();
      const k = (j * W + i) * 3; N[k] = d.x; N[k + 1] = d.y; N[k + 2] = d.z;
      const c = o.c, px = P[k] - (c ? c.x : 0), py = c ? P[k + 1] - c.y : 0, pz = P[k + 2] - (c ? c.z : 0);
      out += Math.sign(d.x * px + d.y * py + d.z * pz);
    }
    const s = out >= 0; if (!s) for (let k = 0; k < N.length; k++) N[k] = -N[k];
    const pos = new Float32Array(n * 6), nor = new Float32Array(n * 6), uv = new Float32Array(n * 4), cl = new Float32Array(n * 6), kx = o.kx || 1, ky = o.ky || 1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const v = j * W + i, k = v * 3, u0 = i / nu, v0 = j / nv, t = typeof o.th === 'function' ? o.th(u0, v0) : o.th === undefined ? 0.005 : o.th;
      for (let e = 0; e < 3; e++) { pos[k + e] = P[k + e]; nor[k + e] = N[k + e]; pos[n * 3 + k + e] = P[k + e] - N[k + e] * t; nor[n * 3 + k + e] = -N[k + e]; }
      uv[v * 2] = uv[n * 2 + v * 2] = u0 * kx; uv[v * 2 + 1] = uv[n * 2 + v * 2 + 1] = v0 * ky;
      const c = o.tint ? o.tint(u0, v0, q.set(P[k], P[k + 1], P[k + 2]), a.set(N[k], N[k + 1], N[k + 2])) : null;
      for (let e = 0; e < 3; e++) { const cv = c ? c[e] : 1; cl[k + e] = cv; cl[n * 3 + k + e] = cv * 0.7; }
    }
    const idx = [], quad = (A, B, C, D) => idx.push(A, B, C, A, C, D);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const A = j * W + i, B = A + 1, C = A + W + 1, D = A + W;
      if (s) { quad(A, D, C, B); quad(n + A, n + B, n + C, n + D); } else { quad(A, B, C, D); quad(n + A, n + D, n + C, n + B); }
    }
    // the edges, closed: each faces away from the sheet (z: a corner one step into it)
    const ed = (X, Y, Z) => {
      const x = X * 3, y = Y * 3, z = Z * 3, yi = (n + Y) * 3;
      a.set(pos[y] - pos[x], pos[y + 1] - pos[x + 1], pos[y + 2] - pos[x + 2]); b.set(pos[yi] - pos[x], pos[yi + 1] - pos[x + 1], pos[yi + 2] - pos[x + 2]); d.crossVectors(a, b);
      const w = (pos[x] + pos[y]) / 2 - pos[z], w1 = (pos[x + 1] + pos[y + 1]) / 2 - pos[z + 1], w2 = (pos[x + 2] + pos[y + 2]) / 2 - pos[z + 2];
      if (d.x * w + d.y * w1 + d.z * w2 >= 0) idx.push(X, Y, n + Y, X, n + Y, n + X); else idx.push(X, n + Y, Y, X, n + X, n + Y);
    };
    for (let i = 0; i < nu; i++) { ed(i, i + 1, W + i); ed(nv * W + i, nv * W + i + 1, (nv - 1) * W + i); }
    if (!o.wrap) for (let j = 0; j < nv; j++) { ed(j * W, (j + 1) * W, j * W + 1); ed(j * W + nu, (j + 1) * W + nu, j * W + nu - 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    g.setIndex(idx); g.computeBoundingSphere();
    return g;
  }
  // shapes put together into one (each with position, normal, uv and colour; a missing colour is white)
  function catB(list) {
    let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let o = 0, oi = 0;
    for (const g of list) {
      const A = g.attributes, n = A.position.count;
      pos.set(A.position.array.subarray(0, n * 3), o * 3); nor.set(A.normal.array.subarray(0, n * 3), o * 3);
      if (A.uv) uv.set(A.uv.array.subarray(0, n * 2), o * 2);
      if (A.color && A.color.itemSize === 3) col.set(A.color.array.subarray(0, n * 3), o * 3); else col.fill(1, o * 3, (o + n) * 3);
      const I = g.index.array; for (let i = 0; i < I.length; i++) idx[oi + i] = I[i] + o; oi += I.length; o += n;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    return g;
  }
  // a shape with only the triangles whose middle keep(x, y, z) keeps (the rest is hidden under something else)
  // a flat piece bowed round an arm (its own size, its middle at the origin): for a figure drawn from close by (J.near: bodyview.js), which
  // also leaves out what only lies well on arms that hang down - the seams round the top of the sleeves, the crests behind them
  const BOWED = {};
  function bowed(w, h, d) {
    const k = w + '|' + h + '|' + d; if (BOWED[k]) return BOWED[k]; const g = new THREE.BoxGeometry(w, h, d, 8, 1, 1), P = g.attributes.position, R = 0.062;
    for (let i = 0; i < P.count; i++) { const a = P.getX(i) / R, r = R + P.getZ(i); P.setX(i, r * Math.sin(a)); P.setZ(i, r * Math.cos(a) - R); }
    g.computeVertexNormals(); return (BOWED[k] = g);
  }
  function filterB(g, keep) {
    const P = g.attributes.position, I = g.index.array, out = [], map = new Int32Array(P.count).fill(-1); let n = 0;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i], b = I[i + 1], c = I[i + 2];
      if (!keep((P.getX(a) + P.getX(b) + P.getX(c)) / 3, (P.getY(a) + P.getY(b) + P.getY(c)) / 3, (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3)) continue;
      for (const k of [a, b, c]) { if (map[k] < 0) map[k] = n++; out.push(map[k]); }
    }
    const h = new THREE.BufferGeometry();
    for (const name of Object.keys(g.attributes)) {
      const A = g.attributes[name], sz = A.itemSize, arr = new Float32Array(n * sz);
      for (let k = 0; k < P.count; k++) if (map[k] >= 0) for (let e = 0; e < sz; e++) arr[map[k] * sz + e] = A.array[k * sz + e];
      h.setAttribute(name, new THREE.BufferAttribute(arr, sz));
    }
    h.setIndex(out); h.computeBoundingSphere();
    return h;
  }
  // where a ray from o (inside) along d leaves the shape fn (< 0 inside)
  const rayB = (fn, o, d, max) => {
    let t = 0; const e = 0.003; while (t < (max || 0.5) && fn(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t) < 0) t += e;
    let lo = Math.max(0, t - e), hi = t; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (fn(o.x + d.x * m, o.y + d.y * m, o.z + d.z * m) < 0) lo = m; else hi = m; }
    return o.clone().addScaledVector(d, hi);
  };
  const gradB = (fn, p) => { const h = 0.0015; return new THREE.Vector3(fn(p.x + h, p.y, p.z) - fn(p.x - h, p.y, p.z), fn(p.x, p.y + h, p.z) - fn(p.x, p.y - h, p.z), fn(p.x, p.y, p.z + h) - fn(p.x, p.y, p.z - h)).normalize(); };
  // a body's outside known as a few ellipsoids [x, y, z, rx, ry, rz] (< 0 inside)
  const envB = (E) => (x, y, z) => { let v = 1e9; for (const e of E) { const a = (x - e[0]) / e[3], b = (y - e[1]) / e[4], c = (z - e[2]) / e[5]; v = Math.min(v, a * a + b * b + c * c - 1); } return v; };
  // a strap lying along points on a surface (ns: the way the surface faces at each): w wide, th thick, its sides square
  function strapB(pts, ns, w, th) {
    const m = pts.length, pos = [], nor = [], uv = [], idx = [], t = new THREE.Vector3(), s = new THREE.Vector3();
    const push = (p, n, k, up, N, along) => { pos.push(p.x + s.x * k * w / 2 + n.x * up, p.y + s.y * k * w / 2 + n.y * up, p.z + s.z * k * w / 2 + n.z * up); nor.push(N.x, N.y, N.z); uv.push(along, (k + 1) / 2); };
    let len = 0;
    for (let i = 0; i < m; i++) {
      const p = pts[i], n = ns[i];
      t.copy(pts[Math.min(m - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); s.crossVectors(n, t).normalize();
      if (i) len += p.distanceTo(pts[i - 1]);
      const sn = s.clone().negate(), sp = s.clone();
      push(p, n, -1, th, n, len); push(p, n, 1, th, n, len); push(p, n, -1, th, sn, len); push(p, n, -1, 0, sn, len); push(p, n, 1, th, sp, len); push(p, n, 1, 0, sp, len);
      if (i) { const A = (i - 1) * 6, B = i * 6; idx.push(A, B, B + 1, A, B + 1, A + 1, A + 2, A + 3, B + 3, A + 2, B + 3, B + 2, A + 4, B + 4, B + 5, A + 4, B + 5, A + 5); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); return g;
  }
  // the helpers each of the two dresses uses
  function kitB(J, K) {
    const { PG, GE, mat } = K, V3 = (x, y, z) => new THREE.Vector3(x, y, z), TX = (n) => (G.GFX && G.GFX.tex ? G.GFX.tex(n) : null);
    const m4 = new THREE.Matrix4(), _x = V3(0, 0, 0), _y = V3(0, 0, 0);
    // (a mesh lying on a surface: its z along the normal n, its y along d)
    const orient = (o, n, d) => { _y.copy(d).addScaledVector(n, -d.dot(n)).normalize(); _x.crossVectors(_y, n).normalize(); o.quaternion.setFromRotationMatrix(m4.makeBasis(_x, _y, n)); return o; };
    const grp = (parent) => { const g = new THREE.Group(); parent.add(g); J.dressed.push(g); return g; };
    const dm = (g, geo, m, sx, sy, sz, p, n, d) => { const f = flat(J, geo, sx, sy, sz, geo === PG.rbox && !m.metalness); if (f) sx = sy = sz = 1; const o = new THREE.Mesh(f || drum(J, geo === PG.box ? GE.plate : geo), m); o.scale.set(sx, sy, sz); o.position.copy(p); if (n) orient(o, n, d); o.castShadow = true; o.frustumCulled = false; g.add(o); return o; };
    const dr = (g, geo, m, sx, sy, sz, x, y, z, rx, ry, rz) => { const o = dm(g, geo, m, sx, sy, sz, V3(x, y, z)); o.rotation.set(rx || 0, ry || 0, rz || 0); return o; };
    // (a rod from a to b, r across)
    const rod = (g, geo, m, r, a, b) => { const o = dm(g, geo, m, r, a.distanceTo(b), r, a.clone().add(b).multiplyScalar(0.5)); o.quaternion.setFromUnitVectors(V3(0, 1, 0), b.clone().sub(a).normalize()); return o; };
    const put = (bone, geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.frustumCulled = false; bone.add(o); J.dressed.push(o); return o; };
    const tex = (m, n, uvk, ns) => { if (m.userData.grained) return m; const t = TX(n); if (t) { m.map = t.map; m.normalMap = t.normalMap; m.roughnessMap = t.orm; m.aoMap = t.orm; m.userData.uvk = uvk; if (ns) m.normalScale.set(ns, ns); } m.userData.grained = 1; return m; };
    // (cloth whose colours are in its corners: a white material with the weave of its kind)
    const cloth = (n, ns, r) => tex(mat('b_cl_' + n, 0xffffff, { vertexColors: true, roughness: r || 0.95 }), n, 1, ns);
    const plain = (k, col, r) => mat('b_p_' + k, col, { roughness: r || 0.85 });
    const metal = (k, col, r) => mat('b_m_' + k, col, { roughness: r || 0.5, metalness: 0.8 });
    return { V3, orient, grp, dm, dr, rod, put, tex, cloth, plain, metal };
  }
  // a material made by name for a figure (kept with its others)
  function mat0(K, k, o) { return K.mat(k, 0xffffff, o); }
  // the figure's own head (skull, jaw, nose, the dots of its eyes and mouth, its hair) put away while a face of the class's is worn;
  // back again when the figure is dressed again (J.sootUndo)
  // the figure's own suit woven k times finer (its weave, laid at the scale of a padded coat, reads as mail on trousers and a kimono):
  // the same textures laid k times more often: the suit's shapes swapped for ones whose uv is k times larger (the rest of each shape
  // shared with it), one per shape and fineness for every figure; back again as it is dressed again.
  // (not copies of the textures with their repeat changed: they are drawn into render targets - gfx.js X.tex - and a copy of such
  // a texture is no longer one, so three uploads its empty image and WebGL throws in texSubImage2D)
  const FINEB = {};
  function suitFineB(J, k) {
    const m = J.M && J.M.suit; if (!m || !m.map) return;
    const swap = [];
    J.body.parent.traverse((o) => {
      if (!o.isMesh || o.material !== m || J.dressed.includes(o)) return;
      const g0 = o.geometry, uv = g0.attributes.uv; if (!uv) return;
      const key = g0.uuid + ':' + k;
      if (!FINEB[key]) {
        const g = new THREE.BufferGeometry(), a = new Float32Array(uv.count * 2);
        for (const n in g0.attributes) if (n !== 'uv') g.setAttribute(n, g0.attributes[n]);
        for (let i = 0; i < uv.count; i++) { a[i * 2] = uv.getX(i) * k; a[i * 2 + 1] = uv.getY(i) * k; }
        g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); g.setIndex(g0.index);
        for (const gr of g0.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
        g.drawRange.start = g0.drawRange.start; g.drawRange.count = g0.drawRange.count;
        if (!g0.boundingSphere) g0.computeBoundingSphere(); g.boundingSphere = g0.boundingSphere.clone();
        FINEB[key] = g;
      }
      o.geometry = FINEB[key]; swap.push([o, g0]);
    });
    const prev = J.sootUndo;
    J.sootUndo = () => { for (const [o, g0] of swap) o.geometry = g0; if (prev) prev(); };
  }
  // the figure's own suit on these bones put away (under a hakama nothing of it shows); back again as the figure is dressed again
  function hideSuitB(J, bones) {
    const hid = [];
    for (const b of bones) for (const o of b.children) if (o.isMesh && o.visible && J.M && o.material === J.M.suit && !J.dressed.includes(o)) { o.visible = false; hid.push(o); }
    const prev = J.sootUndo;
    J.sootUndo = () => { for (const o of hid) o.visible = true; if (prev) prev(); };
  }
  // ---- a face, carved whole (in the head's frame: the neck at 0, facing +z). P: what differs between faces - cw the breadth of the
  // skull, ck of the cheekbones, jaw and chin factors of the jaw's and the chin's breadth, jw the jaw's thickness, br the brow's,
  // nl and nw the nose's length and breadth, lp the lips' fullness, hol how hollow the cheeks are, op and ol how far the lids open
  // above and below the middle of the eye. The eyes (EYB): where their balls sit; the lids are skin over them, cut open
  const EYB = { x: 0.034, y: 0.122, z: 0.087, r: 0.0118 };
  function faceFnB(P) {
    const S = G.GFX.S, ell = S.ell, sm = S.smin, cap = S.cap, cut = S.cut, E = EYB;
    const bump = (a, y, z, cx, cy, cz, r) => { const q = ((a - cx) * (a - cx) + (y - cy) * (y - cy) + (z - cz) * (z - cz)) / (r * r); return q > 9 ? 0 : Math.exp(-q); };
    return (x, y, z) => {
      const ax = Math.abs(x);
      let d = ell(ax, y, z, 0, 0.14, -0.016, P.cw + 0.012, 0.104, 0.11);                                  // the cranium
      d = sm(d, ell(ax, y, z, 0, 0.128, 0.018, P.cw * 0.97, 0.084, 0.087), 0.034);                       // the forehead and the cheekbones' breadth
      d = sm(d, ell(ax, y, z, 0, 0.075, 0.028, P.cw * 0.71 * P.jaw, 0.062, 0.073), 0.03);               // the face below them
      d = sm(d, ell(ax, y, z, 0.056, 0.104, 0.057, 0.026 * P.ck, 0.019, 0.03), 0.02);                    // a cheekbone
      d = sm(d, cap(ax, y, z, 0.066 * P.jaw, 0.088, -0.022, 0.056 * P.jaw, 0.033, 0.012, P.jw), 0.026);  // the jaw, from under the ear to its angle
      d = sm(d, cap(ax, y, z, 0.056 * P.jaw, 0.033, 0.012, 0.015 * P.chin, 0.013, 0.067, 0.017), 0.024); // and on to the chin
      d = sm(d, ell(ax, y, z, 0, 0.017, 0.071, 0.026 * P.chin, 0.02, 0.021), 0.018);                    // the chin
      d = sm(d, ell(ax, y, z, 0, 0.058, 0.064, 0.039, 0.037, 0.04), 0.026);                             // the ground of the mouth
      d = sm(d, cap(x, y, z, 0, -0.06, -0.016, 0, 0.05, -0.022, 0.047), 0.032);                          // the neck
      if (P.hol) d += P.hol * 0.004 * bump(ax, y, z, 0.061, 0.072, 0.056, 0.02);                         // the hollow under a cheekbone
      if (ax < 0.09 && y > 0.095 && y < 0.18 && z > 0.035) {
        const so = P.sock || 1;
        d = cut(d, ell(ax, y, z, E.x, E.y + 0.002, 0.098, 0.0195 * so, 0.0145 * so, 0.0155 * so), 0.007);   // the sockets
        d = sm(d, cap(ax, y, z, 0, 0.1505, 0.094, 0.045, 0.1495, 0.089, 0.011 * P.br), 0.012);           // the brow over them
        d = sm(d, cap(ax, y, z, 0.045, 0.1495, 0.089, 0.07, 0.1425, 0.064, 0.0085 * P.br), 0.012);
        // the lids: a skin a little off the ball, open between an upper edge arched over the iris and a lower one rising to the corners
        const k = ax - E.x, sk = S.sph(ax, y, z, E.x, E.y, E.z, E.r + 0.0015);
        const up = S.smax(sk, E.y + P.op - 22 * k * k - y, 0.0012), lo = S.smax(sk, y - (E.y - P.ol + 18 * k * k + 0.08 * k), 0.0012);
        d = sm(d, Math.min(up, lo), 0.0025);
      }
      if (ax < 0.034 && y > 0.062 && y < 0.147 && z > 0.078) {
        const nz0 = 0.12 + 0.006 * (P.nl - 1);
        let n = S.cone(ax, y, z, 0, 0.132, 0.096, 0, 0.091, nz0, 0.0075 * P.nw, 0.0105 * P.nw);          // the nose: its bridge
        n = sm(n, ell(ax, y, z, 0, 0.088, nz0, 0.0128 * P.nw, 0.0115, 0.0125), 0.006);                    // its tip
        const wg = P.wing || 1;
        n = sm(n, ell(ax, y, z, 0.0135 * P.nw * wg, 0.0815, 0.111, 0.009 * wg, 0.0078 * wg, 0.0098 * wg), 0.005);   // its wings
        d = sm(d, n, 0.006);
        d = cut(d, ell(ax, y, z, 0.007 * P.nw * wg, 0.0785, 0.1145, 0.0042 * wg, 0.0024, 0.0048), 0.002);   // the nostrils
      }
      if (ax < 0.036 && y > 0.034 && y < 0.076 && z > 0.082) {
        d = sm(d, ell(ax, y, z, 0, 0.0598, 0.1005, 0.0215, 0.006 * P.lp, 0.0085), 0.005);                // the upper lip
        d = sm(d, ell(ax, y, z, 0, 0.0478, 0.097, 0.019, 0.007 * P.lp, 0.0088), 0.005);                  // the lower lip
        d = cut(d, S.box(ax, y, z, 0, 0.0538, 0.106, 0.0205, 0.0009, 0.012, 0.0008), 0.0025);             // the line between them
      }
      if (ax > P.cw - 0.02 && y > 0.068 && y < 0.158 && z > -0.048 && z < 0.032) {
        d = sm(d, ell(ax, y, z, P.cw + 0.014, 0.112, -0.01, 0.013, 0.031, 0.021), 0.006);                // an ear
        d = cut(d, ell(ax, y, z, P.cw + 0.025, 0.109, -0.006, 0.006, 0.018, 0.012), 0.003);              // its bowl
      }
      return d;
    };
  }
  // the eyes: a ball each, its pole turned to where it looks (a little down) so the iris and the pupil are rings round it; the white
  // shaded toward the corners; glossy
  function eyesB(iris, P, lid) {
    const k = 'eyes:' + iris + ':' + P.op + ':' + P.ol + ':' + (P.iris || 0.85); if (SHB[k]) return SHB[k];
    const list = [], ld = linB(lid);
    for (const s of [-1, 1]) {
      const g = new THREE.SphereGeometry(EYB.r, 18, 14); g.rotateX(Math.PI / 2 + 0.06);
      const N = g.attributes.normal, n = N.count, c = new Float32Array(n * 3), gz = new THREE.Vector3(0, -Math.sin(0.06), Math.cos(0.06)), v = new THREE.Vector3(), ir = linB(iris), wh = linB(0x9c9284), pu = [0.008, 0.007, 0.006];
      for (let i = 0; i < n; i++) {
        const dd = v.fromBufferAttribute(N, i).dot(gz);
        let e = dd > 0.995 ? pu : dd > 0.97 ? mixB(ir, pu, 0.55) : dd > (P.iris || 0.85) ? ir : mixB(wh, [0.22, 0.15, 0.13], sstepB(0.75, 0.2, dd) * 0.6);
        // (under the lids the ball is the lids' shadow: the opening keeps its shape however finely the lids themselves are carved)
        const kx = v.x * EYB.r * s, y = v.y * EYB.r, up = P.op - 22 * kx * kx, lo = -P.ol + 18 * kx * kx + 0.08 * kx;
        e = mixB(e, ld.map((q) => q * 0.3), Math.max(sstepB(up - 0.0004, up + 0.0006, y), sstepB(lo + 0.0004, lo - 0.0006, y)));
        e = mixB(e, e.map((q) => q * 0.55), sstepB(up - 0.0028, up, y) * 0.8);
        c.set(e, i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.translate(s * EYB.x, EYB.y, EYB.z); list.push(g);
    }
    return (SHB[k] = catB(list));
  }
  // a face carved and coloured: keep(x, y, z) keeps the triangles that can be seen; tint(x, y, z) the colour of a corner, darkened
  // where the face closes round it (the sockets, the creases beside the nose and the mouth, under the jaw)
  function faceB(kind, P, keep, tint) {
    const k = 'face:' + kind; if (SHB[k] !== undefined) return SHB[k];
    const S = G.GFX && G.GFX.S; if (!S || !S.mesh) return (SHB[k] = null);
    const fn = faceFnB(P);
    let g = S.mesh(fn, [-0.115, -0.09, -0.135], [0.115, 0.27, 0.15], P.cell || 0.0042);
    if (!g.index) return (SHB[k] = null);
    if (keep) g = filterB(g, keep);
    const ps = g.attributes.position, ns = g.attributes.normal, c = new Float32Array(ps.count * 3);
    for (let i = 0; i < ps.count; i++) {
      const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), nx = ns.getX(i), ny = ns.getY(i), nz = ns.getZ(i);
      const a1 = fn(x + nx * 0.005, y + ny * 0.005, z + nz * 0.005) / 0.005, a2 = fn(x + nx * 0.013, y + ny * 0.013, z + nz * 0.013) / 0.013, ao = Math.min(1, Math.max(0, (a1 + a2) / 2));
      const t = tint(x, y, z), f = 1 - (P.ao === undefined ? 0.5 : P.ao) * (1 - ao);
      c.set([t[0] * f, t[1] * f, t[2] * f], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return (SHB[k] = { g, fn });
  }
  // the brows: a ribbon of hair lying on each brow's ridge, broad by the nose and thinning to the end, rising and falling; hair its
  // colour (sRGB hex), lift how far up it is drawn, tilt how far its end falls
  function browsB(T, g, fn, hair, lift, tilt) {
    const k = 'brows:' + (lift || 0) + ':' + (tilt || 0), V3 = T.V3;
    const geo0 = SHB[k] || (SHB[k] = (() => {
      const pos = [], nor = [], uv = [], idx = [], M = 12;
      for (const s of [-1, 1]) {
        const pts = [], ns = [];
        for (let i = 0; i <= M; i++) { const t = i / M, y = 0.1455 + (lift || 0) + 0.0065 * Math.sin(t * Math.PI * 0.85) - (0.004 + (tilt || 0)) * t, p = rayB(fn, V3(s * (0.012 + t * 0.054), y, 0.03), V3(0, 0, 1), 0.2); pts.push(p); ns.push(gradB(fn, p)); }
        const o = pos.length / 3;
        for (let i = 0; i <= M; i++) {
          const t = i / M, p = pts[i], n = ns[i], d = pts[Math.min(M, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), sv = V3(0, 0, 0).crossVectors(n, d).normalize(), w = 0.0058 * (1 - 0.6 * t) + 0.001;
          for (const e of [-1, 1]) { const q = p.clone().addScaledVector(n, 0.0011 - 0.0006 * t).addScaledVector(sv, e * w / 2); pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); uv.push(t, (e + 1) / 2); }
          if (i) { const A = o + (i - 1) * 2, B = o + i * 2; idx.push(A, B, B + 1, A, B + 1, A + 1); }
        }
      }
      const h = new THREE.BufferGeometry();
      h.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); h.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      h.setIndex(idx); h.computeBoundingSphere(); return h;
    })());
    T.dm(g, geo0, T.plain('brow' + hair, hair, 0.95), 1, 1, 1, V3(0, 0, 0));
  }
  // the colours of a part made as a fused shape (a jacket), laid on its corners once it is melted (by the bone's frame)
  function paintB(J, m, fn) {
    const undo = [];
    J.body.parent.traverse((o) => {
      if (!o.isMesh || o.material !== m || !o.geometry || !o.geometry.attributes.position) return;
      const g0 = o.geometry, g = g0.clone(), ps = g.attributes.position, c = new Float32Array(ps.count * 3), v = new THREE.Vector3();
      for (let i = 0; i < ps.count; i++) { v.fromBufferAttribute(ps, i).applyMatrix4(o.matrix); c.set(fn(v.x, v.y, v.z, o.parent), i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); o.geometry = g; undo.push([o, g0]);
    });
    if (undo.length && !m.vertexColors) { m.vertexColors = true; m.needsUpdate = true; }
    const prev = J.sootUndo;
    J.sootUndo = () => { for (const [o, g0] of undo) if (o.geometry !== g0) { o.geometry.dispose(); o.geometry = g0; } if (prev) prev(); };
  }
  // ---- the sniper: a hood of woad-dyed wool with a pointed back, a cape over the shoulders and a long cloak behind, both torn and
  // muddied at their hems; a cloth mask over the nose and mouth; a monocular sight on the right eye, hinged from a strap round the head.
  // Under it a close canvas jacket with padded elbows, a leather bandolier of rifle rounds from the right shoulder, a belt with clip
  // pouches, a knife and the rangefinder's case; padded knees, laced boots
  function dressSniperB(J, K) {
    const { PG, GE, add } = K, T = kitB(J, K), { V3, grp, dm, dr, rod, put, cloth, plain, metal } = T;
    const H = J.head, Ch = J.chest, B = J.body, A = J.arms, L = J.legs, UP = V3(0, 1, 0);
    suitFineB(J, 2.6);
    const BLUE = linB(0x34507a), MASK = linB(0x4e5a72), MUD = linB(0x4a4030);
    // (the face under it: MEN.sniper; only the eyes and the brow show between the hood and the mask)
    const gH = grp(H), E = MEN.eyeAt('sniper');
    // ---- the hood and the mask (head), one wool
    const hc = V3(0, 0.128, -0.014);
    const HK = [[0, 0.31, 0.251], [0.1, 0.62, 0.236], [0.22, 0.86, 0.208], [0.36, 0.99, 0.163], [0.5, 1.0, 0.117], [0.62, 0.96, 0.073], [0.72, 0.88, 0.036], [0.82, 0.92, 0.002], [0.92, 1.18, -0.036], [1, 1.52, -0.062]];
    const HW = [[0, 0], [0.2, 0], [0.27, 0.1], [0.34, 0.62], [0.42, 0.94], [0.55, 1.05], [0.7, 0.95], [0.8, 0.78], [0.9, 0.62], [1, 0.56]];
    const hoodAt = (u, v, p) => {
      const NR = J.near, R = knotB(HK, v, 1) * Math.sqrt(Math.min(1, v / 0.1)), y = v < 0.1 ? 0.236 + (NR ? 0.008 : 0.014) * (1 - v / 0.1) : knotB(HK, v, 2), w = Math.max(0, knotB(HW, v, 1)) * (NR ? sstepB(0.252, 0.27, v) : 1), ph = (u - 0.5) * 2 * (Math.PI - w);
      const fall = sstepB(0.55, 1, v), fold = (0.002 + fall * 0.011) * Math.sin(ph * 5 + 0.7) * (1 - sstepB(2.2, 3, Math.abs(ph))) + 0.0025 * nz(u * 4, v * 4, 0.3);
      const pk = 0.05 * Math.exp(-((ph / 0.5) ** 2) - (((v - 0.2) / 0.13) ** 2));
      const lie = sstepB(0.74, 1, v), co = Math.cos(ph);   // (its hem lies on the shoulders: no deeper than they are, lower before and behind)
      const cr = NR ? sstepB(0, 0.14, v) : 1, wr = NR ? cr * (0.0032 * NR.crimp(u * 14, v * 7, 21) + 0.0016 * NR.crimp(u * 34, v * 20, 22)) : 0, rx = R * 0.118 + fold * cr + wr, rz = R * 0.13 * (1 - 0.25 * lie) + fold * cr * (1 - 0.6 * lie) + wr + pk * cr;
      p.set(rx * Math.sin(ph), y + (NR ? 0 : pk * 0.55) - 0.02 * lie * co * co, hc.z - rz * Math.cos(ph));
    };
    const woolTint = (sun) => (u, v, p, n) => {
      const m = nz2(p.x * 4, p.y * 4, p.z * 4), f = 0.5 + 0.5 * Math.sin(Math.atan2(p.x, -p.z) * 5 + 0.7);
      let c = BLUE.map((x) => x * (0.9 + m * 0.1) * (0.82 + f * 0.18));
      if (sun) c = mixB(c, [c[0] * 1.25 + 0.012, c[1] * 1.2 + 0.012, c[2] * 1.08 + 0.01], Math.max(0, n.y) * 0.55);
      return c;
    };
    const hn = J.near ? 'hoodN' : 'hoodS', ffn = MEN.inHead('sniper'), noseZ = (() => { let z = 0.16; while (z > 0.08 && ffn(0, 0.088, z) > 0) z -= 0.0005; return z; })();
    put(H, SHB[hn] || (SHB[hn] = (() => {
      const hood = sheetB(J.near ? 120 : 36, J.near ? 78 : 24, hoodAt, { c: hc, th: 0.006, kx: 6, ky: 4, tint: woolTint(true) });
      // its rim, folded back round the face
      const rv = J.near ? 0.68 : 0.735, rim = []; for (let i = 0; i <= 24; i++) { const p = V3(0, 0, 0); hoodAt(0, 0.95 - i / 24 * rv, p); rim.push(p); } for (let i = 1; i <= 24; i++) { const p = V3(0, 0, 0); hoodAt(1, 0.95 - rv + i / 24 * rv, p); rim.push(p); }
      const rimG = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim.map((p) => p.clone().sub(hc).multiplyScalar(1.01).add(hc))), 56, 0.0062, 6, false);
      { const c = new Float32Array(rimG.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) c.set(BLUE.map((x) => x * 0.86), i); rimG.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
      // the mask: wool wrapped from the bridge of the nose to under the chin, drawn taut from the nose to the cheeks (the face's
      // section at each height wrapped as a string would wrap it, nose and all), hanging from the tip of the nose to the chin
      const hulls = {}, hullAt = (y) => {
        const key = Math.round(y / 0.0015); if (hulls[key]) return hulls[key];
        const pts = [];
        // (the nose from outside: there are hollows in it)
        for (let k = -14; k <= 14; k++) { const t = k * 0.03; let r = 0.16; while (r > 0.05 && ffn(Math.sin(t) * r, y, -0.012 + Math.cos(t) * r) > 0) r -= 0.0005; pts.push([Math.sin(t) * r, Math.cos(t) * r]); }
        for (let k = 0; k <= 48; k++) { const t = -2.6 + k / 48 * 5.2, f = rayB(ffn, V3(0, y, -0.012), V3(Math.sin(t), 0, Math.cos(t)), 0.3); pts.push([f.x, f.z + 0.012]); }
        if (y < 0.09) pts.push([0, noseZ + 0.014 - (0.088 - y) * 0.3 - 1.2 * Math.max(0, 0.008 - y)]);
        pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
        for (const p of pts) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
        for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
        const Hl = lo.slice(0, -1).concat(up.slice(0, -1));
        return (hulls[key] = (t) => {
          const dx = Math.sin(t), dz = Math.cos(t); let best = 0;
          for (let i = 0; i < Hl.length; i++) {
            const a = Hl[i], b = Hl[(i + 1) % Hl.length], ex = b[0] - a[0], ez = b[1] - a[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-12) continue;
            const s = (a[0] * ez - a[1] * ex) / den, w = (a[0] * dz - a[1] * dx) / den; if (s > 0 && w >= -1e-6 && w <= 1 + 1e-6) best = Math.max(best, s);
          }
          return best;
        });
      };
      const maskAt = (u, v, p) => {
        const th = (u - 0.5) * 2 * 2.05, top = 0.1115 - 0.006 * sstepB(0.06, 0.45, Math.abs(th)) + 0.012 * sstepB(1.1, 1.9, Math.abs(th)), bot = -0.03 + 0.03 * sstepB(0.6, 1.6, Math.abs(th));
        const y = top + (bot - top) * v;
        const r = hullAt(y)(th) + 0.0052 + 0.001 * Math.sin(y * 300 + th * 3) * sstepB(0, 0.4, v) + 0.0013 * Math.sin(th * 9 + y * 50) * sstepB(0.3, 1, v) + (J.near ? 0.0012 + 0.0016 * J.near.crimp(th * 5, y * 90, 23) * sstepB(0, 0.25, v) : 0);
        p.set(r * Math.sin(th), y, -0.012 + r * Math.cos(th));
      };
      const mask = sheetB(J.near ? 84 : 30, J.near ? 44 : 14, maskAt, { c: V3(0, 0.05, -0.012), th: 0.004, kx: 3, ky: 1.2, tint: (u, v, p) => {
        const m = nz2(p.x * 6, p.y * 6, p.z * 6), wet = Math.exp(-((p.x / 0.03) ** 2) - (((p.y - 0.06) / 0.022) ** 2)) * 0.22;
        return MASK.map((x) => x * (0.9 + m * 0.12) * (1 - wet) * (1 - 0.2 * sstepB(0.7, 1, v)));
      } });
      return catB([hood, rimG, mask]);
    })()), cloth('wool', 0.8));
    // ---- the monocular on the right eye, hinged from a strap round the head (blackened steel, a brass bell, dark glass)
    const blk = metal('blk', 0x26282b, 0.42), brass = metal('brass', 0x6c5630, 0.5), rub = plain('rub', 0x151515, 0.9), glass = metal('glass', 0x16202a, 0.28), lea = plain('lea', 0x34261b, 0.7);
    const ex = E.x, ey = E.y;
    dr(gH, cupG(), rub, 0.0158, 0.013, 0.0158, ex, ey, 0.1115, Math.PI / 2);
    dr(gH, cupG(), blk, 0.0128, 0.036, 0.0128, ex, ey, 0.1335, Math.PI / 2);
    dr(gH, cupG(), metal('knurl', 0x3a3a3c, 0.6), 0.0139, 0.008, 0.0139, ex, ey, 0.124, Math.PI / 2);
    dr(gH, cupG(), brass, 0.0146, 0.01, 0.0146, ex, ey, 0.152, Math.PI / 2);
    dr(gH, GE.c10, glass, 0.0114, 0.0024, 0.0114, ex, ey, 0.1576, Math.PI / 2);
    dr(gH, PG.cyl8, blk, 0.004, 0.008, 0.004, ex, ey + 0.014, 0.136);
    rod(gH, PG.box, blk, 0.006, V3(ex + 0.013, ey, 0.13), V3(0.083, 0.128, 0.074));
    dr(gH, PG.cyl8, blk, 0.0055, 0.014, 0.0055, 0.084, 0.13, 0.072);
    rod(gH, PG.box, blk, 0.005, V3(0.084, 0.13, 0.072), V3(0.088, 0.168, 0.042));
    // the strap: round the head over the brow, under the hood
    dm(gH, SHB.mstrapS || (SHB.mstrapS = (() => { const pts = [], ns = []; for (let i = 0; i <= 30; i++) { const th = -2.5 + i / 30 * 5, y = 0.168 + 0.006 * (1 - Math.cos(th)) * 0.5, p = rayB(ffn, V3(0, y, -0.012), V3(Math.sin(th), 0, Math.cos(th)), 0.3); pts.push(p); ns.push(gradB(ffn, p)); } return strapB(pts, ns, 0.014, 0.0028); })()), lea, 1, 1, 1, V3(0, 0, 0));
    if (J.cutNew) { mergeBone(J, H.children.filter((o) => !o.isMesh && J.dressed.includes(o)), 'snH'); return; }
    // ---- the cape and the cloak (chest), one wool
    const CK = [[0, 0.086, 0.081, 0.602], [0.18, 0.165, 0.118, 0.586], [0.38, 0.29, 0.166, 0.532], [0.52, 0.345, 0.188, 0.47], [0.7, 0.355, 0.196, 0.4], [1, 0.37, 0.208, 0.3]];
    const capeAt = (u, v, p) => {
      const g = 0.14 + 0.26 * v, ph = -Math.PI + g + u * (2 * Math.PI - 2 * g), fr = sstepB(1.9, 2.9, Math.abs(ph)), drop = sstepB(0.45, 1, v);
      const k = 1 + drop * (0.05 * Math.sin(ph * 6 + 1.3) + 0.025 * Math.sin(ph * 11 + 0.4)) + 0.008 * nz(u * 5, v * 3, 0.7);
      p.set(knotB(CK, v, 1) * k * Math.sin(ph), knotB(CK, v, 3) + drop * fr * 0.085, -0.005 - knotB(CK, v, 2) * k * Math.cos(ph));
    };
    const hemY = (i) => { const r = hashB(i, 3), r2 = hashB(i * 0.37 | 0, 7); return -0.52 + 0.1 * r * r + (r2 > 0.8 ? -0.05 : 0) + 0.04 * Math.sin(i * 0.41); };
    const NU = 40, cloakAt = (u, v, p) => {
      const ph = (u - 0.5) * 2.4, i = Math.round(u * NU), y = 0.47 + (hemY(i) - 0.47) * v, t = (0.47 - y) / 0.99;
      const rx = 0.27 + 0.07 * t * t, rz = 0.165 + 0.105 * t, A0 = 0.003 + 0.03 * t;
      const f = A0 * (0.7 * Math.sin(ph * 7 + 0.4) + 0.3 * Math.sin(ph * 13 + 2.1)) + 0.004 * nz(u * 6, v * 5, 1.3);
      p.set((rx + f) * Math.sin(ph), y, -0.005 - (rz + f) * Math.cos(ph));
    };
    const SN = J.near && J.near.cut('sniper') ? J.near.coat(J, 'sniper') : null;
    const cs = SN ? 'capeN' : 'capeS', drape = (u, v, p) => { capeAt(u, v, p); const f = J.near.fall(u, v), r = Math.hypot(p.x, p.z) || 1; p.x += p.x / r * f; p.z += p.z / r * f; p.y += f * 0.3; return p; };
    const oC = put(Ch, SHB[cs] || (SHB[cs] = (() => {
      const cape = sheetB(SN ? 170 : 50, SN ? 56 : 14, SN ? drape : capeAt, { th: 0.006, kx: 10, ky: 2.5, tint: (u, v, p, n) => { const c = woolTint(true)(u, v, p, n); return mixB(c, c.map((x) => x * 0.8), sstepB(0.8, 1, v)); } });
      const cloak = sheetB(NU, 22, cloakAt, { th: 0.006, kx: 9, ky: 8, tint: (u, v, p, n) => {
        const c = woolTint(false)(u, v, p, n), m = nz2(p.x * 5 + 1, p.y * 3, p.z * 5);
        return mixB(c, MUD.map((x) => x * (0.7 + 0.3 * m)), sstepB(0.55, 1, v) * (0.55 + 0.25 * m));
      } });
      return catB([cape, cloak]);
    })()), cloth('wool', 0.8)); oC.userData.over = 1;
    // the cape's clasp at the throat: two iron bosses and a short bar
    const iron = metal('iron', 0x4e5052, 0.6), gC = grp(Ch);
    for (const s of [-1, 1]) dr(gC, PG.cyl8, iron, 0.011, 0.005, 0.011, s * 0.024, 0.552, 0.096, Math.PI / 2 - 0.4);
    dr(gC, PG.box, iron, 0.04, 0.005, 0.004, 0, 0.553, 0.1, -0.4);
    // ---- the jacket: close canvas, melted from a few masses; its colour laid on after (paintB)
    const jk = T.tex(K.mat('b_jk', 0xffffff, { roughness: 0.92 }), 'weave', 15, 0.6);
    const EJ = [[0, 0.335, 0, 0.21, 0.196, 0.14], [0, 0.11, 0, 0.19, 0.19, 0.13], [0, 0.49, -0.005, 0.176, 0.074, 0.114], [-0.21, 0.485, 0, 0.083, 0.063, 0.09], [0.21, 0.485, 0, 0.083, 0.063, 0.09]];
    if (!SN) for (const e of EJ) add(Ch, PG.sph, jk, e[3], e[4], e[5], e[0], e[1], e[2]);
    if (!SN) add(Ch, PG.cyl8, jk, 0.075, 0.07, 0.072, 0, 0.56, -0.004);
    if (!SN) A.forEach((a) => {
      add(a.sh, PG.sph, jk, 0.068, 0.165, 0.071, 0, -0.13, 0); add(a.sh, PG.sph, jk, 0.07, 0.058, 0.072, 0, -0.02, 0);
      add(a.el, PG.sph, jk, 0.058, 0.125, 0.06, 0, -0.08, 0); add(a.el, PG.cyl8, jk, 0.051, 0.15, 0.053, 0, -0.16, 0);
    });
    const JC = linB(0x2e3846);
    J.afterFuse = () => paintB(J, jk, (x, y, z, bone) => {
      const m = nz2(x * 7 + (bone === Ch ? 0 : 2), y * 7, z * 7);
      return JC.map((c) => c * (0.9 + 0.1 * m) * (bone === B ? 0.9 : 1));
    });
    // its closure: a placket down the front with horn buttons
    const fJ = SN ? SN.fE : envB(EJ), onJ = (x, y, s) => rayB(fJ, V3(x, y, 0), V3(0, 0, s || 1), 0.4), gJ = grp(Ch), thread = plain('thr', 0x1c2028, 1), horn = plain('horn', 0x2a2018, 0.5);
    for (let i = 0; i < 8; i++) {
      const y0 = 0.47 - i * 0.055, p0 = onJ(-0.012, y0), p1 = onJ(-0.012, y0 - 0.055), mid = p0.clone().add(p1).multiplyScalar(0.5), n = gradB(fJ, mid);
      if (SN) { if (!i) { const l = []; for (let y = 0.48; y > 0.02; y -= 0.045) l.push(SN.front(-0.012, y)); dm(gJ, J.near.ribbon(l, 0.034, 0.005, 0.002), plain('plk', 0x252e3a, 0.9), 1, 1, 1, V3(0, 0, 0)); } }
      else dm(gJ, PG.box, plain('plk', 0x252e3a, 0.9), 0.036, p0.distanceTo(p1) * 1.1, 0.006, mid.addScaledVector(n, 0.002), n, p0.clone().sub(p1));
      if (i % 2 === 0 && i) { const b = onJ(-0.012, y0 - 0.02), nb = gradB(fJ, b); dm(gJ, PG.cyl8, horn, 0.007, 0.004, 0.007, b.addScaledVector(nb, 0.006), null).quaternion.setFromUnitVectors(UP, nb); }
    }
    // ---- the bandolier: leather over the right shoulder to the left hip, rifle rounds in loops across the front
    const C = V3(-0.02, 0.28, 0), uS = V3(0.33, 0.51, 0).normalize(), wS = V3(0, 0, 1);
    const ray = (ph) => rayB(fJ, C, wS.clone().multiplyScalar(Math.cos(ph)).addScaledVector(uS, Math.sin(ph)), 0.5);
    if (SN) { const l = []; for (let i = 0; i <= 52; i++) { const p = ray(i / 52 * Math.PI * 2); l.push({ p, n: gradB(fJ, p) }); } dm(gJ, J.near.ribbon(l, 0.044, 0.006, 0.009), plain('bel', 0x3a2a1c, 0.72), 1, 1, 1, V3(0, 0, 0)); }
    else dm(gJ, SHB.bandS || (SHB.bandS = (() => { const pts = [], ns = []; for (let i = 0; i <= 52; i++) { const p = ray(i / 52 * Math.PI * 2); const n = gradB(fJ, p); pts.push(p.addScaledVector(n, 0.004)); ns.push(n); } return strapB(pts, ns, 0.046, 0.005); })()), plain('bel', 0x3a2a1c, 0.72), 1, 1, 1, V3(0, 0, 0));
    const loop = plain('loop', 0x2c1f15, 0.66), copper = metal('cu', 0x7a4c32, 0.45), cartB = metal('cart', 0x8a7038, 0.48);
    for (let ph = -0.78; ph <= 0.92; ph += 0.17) {
      const p = ray(ph), n = gradB(fJ, p), dd = ray(ph + 0.01).sub(ray(ph - 0.01)).normalize(), ax = V3(0, 0, 0).crossVectors(n, dd).normalize(); if (ax.y < 0) ax.negate();
      const g = new THREE.Group(); g.position.copy(p).addScaledVector(n, 0.016); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 0, 0).crossVectors(ax, n).normalize(), ax, n)); gJ.add(g);
      dr(g, PG.cyl8, cartB, 0.0064, 0.046, 0.0064, 0, -0.008, 0);
      dr(g, PG.cyl8, cartB, 0.0045, 0.01, 0.0045, 0, 0.02, 0);
      dr(g, GE.nose, copper, 0.0042, 0.016, 0.0042, 0, 0.026, 0);
      dr(g, PG.cyl8, loop, 0.0086, 0.017, 0.0086, 0, -0.006, -0.002);
    }
    // ---- the belt: a buckle, two pouches for clips, the knife on the left hip, the rangefinder's case on the right
    const bx = rayB(fJ, V3(0, 0, 0), V3(1, 0, 0)).x + 0.008, bz = rayB(fJ, V3(0, 0, 0), V3(0, 0, 1)).z + 0.008, bzb = -rayB(fJ, V3(0, 0, 0), V3(0, 0, -1)).z + 0.008;
    const belt = plain('belt', 0x3a2a1c, 0.7);
    if (SN) { const l = []; for (let i = 0; i <= 28; i++) l.push(SN.round(i / 28 * Math.PI * 2, 0)); dm(gJ, J.near.ribbon(l, 0.04, 0.007, 0.006), belt, 1, 1, 1, V3(0, 0, 0)); }
    else dr(gJ, GE.tube, belt, bx, 0.04, (bz + bzb) / 2, 0, 0, (bz - bzb) / 2);
    for (const [x, y, w, h] of [[0, 0.019, 0.05, 0.005], [0, -0.019, 0.05, 0.005], [-0.023, 0, 0.005, 0.042], [0.023, 0, 0.005, 0.042], [0.004, 0, 0.004, 0.036]]) dr(gJ, PG.box, iron, w, h, 0.006, x, y, bz + 0.004);
    const bAt = (th) => { if (SN) { const q = SN.round(th, 0); q.n.y = 0; q.n.normalize(); q.p.addScaledVector(q.n, 0.01); return q; } const zc = (bz - bzb) / 2, rz = (bz + bzb) / 2; return { p: V3(bx * Math.sin(th), 0, zc + rz * Math.cos(th)), n: V3(Math.sin(th) / bx, 0, Math.cos(th) / rz).normalize() }; };
    for (const th of [0.42, 0.78]) {
      const { p, n } = bAt(th);
      dm(gJ, PG.rbox, plain('pouch', 0x3e2d1e, 0.72), 0.052, 0.062, 0.03, p.clone().addScaledVector(n, 0.017).addScaledVector(UP, -0.012), n, UP);
      dm(gJ, PG.rbox, plain('flap', 0x33251a, 0.7), 0.056, 0.03, 0.034, p.clone().addScaledVector(n, 0.019).addScaledVector(UP, 0.012), n, UP);
      dm(gJ, PG.cyl8, brass, 0.005, 0.004, 0.005, p.clone().addScaledVector(n, 0.037).addScaledVector(UP, 0.002), null).quaternion.setFromUnitVectors(UP, n);
    }
    { const { p, n } = bAt(-1.55), d = V3(0.25, -1, 0.35).normalize(), sh = plain('sheath', 0x2e2117, 0.66);
      const g = new THREE.Group(); g.position.copy(p).addScaledVector(n, 0.02); g.quaternion.setFromUnitVectors(UP, d.clone().negate()); gJ.add(g);
      dr(g, taper(0.55, 1), sh, 0.034, 0.18, 0.016, 0, -0.08, 0);
      dr(g, PG.box, sh, 0.04, 0.03, 0.02, 0, 0.0, 0);
      dr(g, PG.box, iron, 0.046, 0.006, 0.012, 0, 0.02, 0);
      dr(g, PG.cyl8, plain('grip', 0x241a14, 0.8), 0.012, 0.075, 0.014, 0, 0.06, 0);
      dr(g, PG.cyl8, iron, 0.013, 0.008, 0.015, 0, 0.1, 0); }
    { const { p, n } = bAt(1.45), rc = plain('rcase', 0x3a2b1d, 0.7), c = p.clone().addScaledVector(n, 0.032).addScaledVector(UP, -0.06);
      dm(gJ, PG.cyl8, rc, 0.026, 0.15, 0.026, c, null);
      dm(gJ, PG.cyl8, brass, 0.0275, 0.012, 0.0275, c.clone().addScaledVector(UP, 0.08), null);
      dm(gJ, PG.cyl8, rc, 0.028, 0.018, 0.028, c.clone().addScaledVector(UP, 0.064), null);
      dm(gJ, PG.box, belt, 0.016, 0.07, 0.006, c.clone().addScaledVector(n, 0.026).addScaledVector(UP, 0.05), n, UP); }
    // ---- sleeves: a quilted pad on each elbow, a strap at the cuff; knees padded and strapped, trousers bloused into laced boots
    const pad = plain('pad', 0x3c4452, 0.95);
    A.forEach((a) => {
      const g = grp(a.el);
      if (!SN) dr(g, PG.sph, pad, 0.05, 0.062, 0.03, 0, -0.012, -0.046);
      for (const y of SN ? [] : [0, -0.024]) dr(g, PG.box, thread, 0.07, 0.0025, 0.004, 0, y, -0.0755);
      const rc = SN ? 0.047 : 0.054; dr(g, GE.tube, belt, rc, 0.016, rc + 0.002, 0, -0.225, 0);
      dr(g, PG.box, iron, 0.012, 0.014, 0.006, rc, -0.225, 0, 0, Math.PI / 2, 0);
    });
    L.forEach((l, i) => {
      const g = grp(l.kn), s = i ? 1 : -1;
      dr(g, PG.sph, pad, 0.062, 0.066, 0.034, 0, -0.012, 0.058);
      for (const y of [0.008, -0.03]) dr(g, PG.box, thread, 0.08, 0.0025, 0.004, 0, y, 0.091);
      dr(g, GE.tube, belt, 0.07, 0.014, 0.075, 0, -0.012, 0.004);
      dr(g, PG.box, iron, 0.012, 0.016, 0.006, s * 0.07, -0.012, 0.004, 0, Math.PI / 2, 0);
      dr(g, GE.tube, plain('trou', 0x1e2834, 0.95), 0.068, 0.04, 0.072, 0, -0.165, 0);
      dr(g, GE.tube, plain('btop', 0x2a2420, 0.7), 0.066, 0.016, 0.07, 0, -0.21, 0);
      for (let k = 0; k < 5; k++) { const y = -0.235 - k * 0.032; for (const sg of [-1, 1]) dr(g, PG.box, plain('lace', 0x1a1612, 0.9), 0.05, 0.004, 0.004, 0, y, 0.066, 0, 0, sg * 0.5); }
    });
    // the small parts put together bone by bone
    const kids = (b) => b.children.filter((o) => !o.isMesh && J.dressed.includes(o));
    mergeBone(J, kids(H), 'snH'); mergeBone(J, kids(Ch), 'snC');
    A.forEach((a, i) => mergeBone(J, kids(a.el), 'snE' + i));
    L.forEach((l, i) => mergeBone(J, kids(l.kn), 'snK' + i));
  }
  // a goggle's round parts: its cup, its rim
  const cupG = () => SHB.cyl20 || (SHB.cyl20 = new THREE.CylinderGeometry(1, 1, 1, 24, 1)), rimG0 = () => SHB.gogRim || (SHB.gogRim = (() => { const g = new THREE.TorusGeometry(1, 0.13, 6, 24); g.rotateX(Math.PI / 2); return g; })());
  // a lock of hair along the points P (smooth through them), W across at its middle, coming to a point at its end: round it, a flat ellipse
  // lying toward out(p); its strands are the picture's (MEN.hairMap), its colour in its corners
  function lockG(P, W, o) {
    const nv = o.nv || 10, nu = o.nu || 6, C = new THREE.CatmullRomCurve3(P), pos = [], nor = [], uv = [], col = [], idx = [], c = o.col, q = new THREE.Vector3(), d = new THREE.Vector3(), x = new THREE.Vector3(), n = new THREE.Vector3(), fl = o.flat || 0.45;
    for (let j = 0; j <= nv; j++) {
      const t = j / nv; C.getPoint(t, q); C.getTangent(t, d); n.copy(q).sub(o.c); n.addScaledVector(d, -n.dot(d)).normalize(); x.crossVectors(d, n);
      const w = W * (o.w ? o.w(t) : (0.55 + 0.45 * Math.sin(Math.min(1, t * 2.2) * 1.571)) * Math.sqrt(Math.max(0.0004, 1 - Math.pow(t, 2.6)))) * 0.5, sh = 0.72 + 0.4 * Math.sin(t * 3.1);
      for (let i = 0; i <= nu; i++) {
        const a = i / nu * 6.28319, ca = Math.cos(a), sa = Math.sin(a), k = 0.86 + 0.14 * sa;
        pos.push(q.x + x.x * ca * w + n.x * sa * w * fl, q.y + x.y * ca * w + n.y * sa * w * fl, q.z + x.z * ca * w + n.z * sa * w * fl);
        const nk = o.soft ? 0.35 : 1, sb = o.soft ? (sa < -0.01 ? -1 : 1) * Math.max(0.55, Math.abs(sa)) : sa;
        let ax = x.x * ca * fl * nk + n.x * sb, ay = x.y * ca * fl * nk + n.y * sb, az = x.z * ca * fl * nk + n.z * sb; const l = Math.hypot(ax, ay, az) || 1; nor.push(ax / l, ay / l, az / l);
        uv.push((o.u || 0) + i / nu * W * 9, 0.3 + 0.4 * t); col.push(c[0] * sh * k, c[1] * sh * k, c[2] * sh * k);
        if (i && j) { const B = j * (nu + 1) + i, A = B - nu - 1; idx.push(A - 1, B - 1, A, A, B - 1, B); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
  }
  // what a class wears on its head and how its hair is done, apart from its clothes: HEADGEAR[class](J, K), in the head's frame
  const HEADGEAR = (AV.HEADGEAR = {});
  // the grenadier's: a flyer's cap of brown leather sewn from panels, its flaps loose over the ears, a roll of sheepskin round its edge; his
  // goggles pushed up on it, their round lenses in brass
  HEADGEAR.grenadier = function (J, K) {
    const S = G.GFX && G.GFX.S; if (!S || !S.meshG) return; J.hood.visible = false;
    const T = kitB(J, K), { V3, grp, dm, put, cloth, plain, metal } = T, H = J.head, fn = MEN.inHead('grenadier'), LE = linB(0x5a3c24), LD = linB(0x2e1d12), FUR = linB(0x9a8258);
    const hemAt = (th) => { const a = Math.abs(th); return knotB([[0, 0.187], [0.55, 0.181], [0.95, 0.15], [1.2, 0.085], [1.4, 0.043], [1.65, 0.036], [1.9, 0.05], [2.15, 0.075], [2.6, 0.07], [3.15, 0.068]], a, 1); };
    // (the cap's surface: a round dome over the crown, straight down over the ears, standing off them)
    const R = (th, y) => { const c = Math.cos(th), s = Math.sin(th), k = y > 0.15 ? Math.sqrt(Math.max(0, 1 - ((y - 0.15) / 0.104) ** 2)) : 1, low = ksm(0.13, 0.05, y), x = 0.099 + 0.004 * low, z = c > 0 ? 0.112 : 0.114 - 0.018 * low; return k / Math.sqrt((s * s) / (x * x) + (c * c) / (z * z)); };
    const capP = (u, v, p) => {
      const th = (u - 0.5) * Math.PI * 2, y1 = hemAt(th), a = v < 0.45 ? v / 0.45 * 1.12 : 0, y = v < 0.45 ? 0.15 + 0.104 * Math.cos(a) : knotB([[0.45, 0], [1, 1]], v, 1) * (y1 - (0.15 + 0.104 * Math.cos(1.12))) + 0.15 + 0.104 * Math.cos(1.12);
      const seam = Math.min(Math.abs(Math.abs(th) - 0.62), Math.abs(Math.abs(th) - 2.4)), top = ksm(0.05, 0.3, v), r = R(th, y) + (v > 0.02 ? 0.0024 - 0.0028 * Math.exp(-((seam / 0.05) ** 2)) * top + 0.0012 * nz(th * 0.6, y * 5, 1) * top + 0.0022 * Math.sin(y * 170 + th * 2) * ksm(0.12, 0.06, y) : 0);
      p.set(r * Math.sin(th), y, -0.012 + r * Math.cos(th));
    };
    const rnd = J.near ? 2 : 1;
    put(H, SHB[J.near ? 'grCapN' : 'grCap'] || (SHB[J.near ? 'grCapN' : 'grCap'] = (() => {
      const cap = sheetB(44 * rnd, 16 * rnd, capP, { wrap: true, c: V3(0, 0.12, -0.012), th: 0.004, kx: 5, ky: 2.5, tint: (u, v, p, n) => {
        const th = Math.abs(u - 0.5) * Math.PI * 2, seam = Math.min(Math.abs(th - 0.62), Math.abs(th - 2.4)), m = nz2(p.x * 7, p.y * 7, p.z * 7); let c = LE.map((x) => x * (0.86 + 0.2 * m) * (1 - 0.5 * Math.exp(-((seam / 0.03) ** 2)) * ksm(0.05, 0.2, v)));
        c = mixB(c, c.map((x) => x * 1.5 + 0.01), Math.max(0, n.y) * 0.35 * (0.5 + 0.5 * m)); return mixB(c, LD, 0.5 * ksm(0.12, 0.05, p.y));
      } });
      // the roll of sheepskin round its edge
      const P = []; for (let i = 0; i < 40; i++) { const th = (i / 40 - 0.5) * Math.PI * 2, y = hemAt(th), r = R(th, y) + 0.0035; P.push(V3(r * Math.sin(th), y, -0.012 + r * Math.cos(th))); }
      const roll = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, true), 88 * rnd, 0.0092, 7, true), ps = roll.attributes.position, ns = roll.attributes.normal, c = new Float32Array(ps.count * 3);
      for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), k = nz(x * 8, y * 8, z * 8), q = nz(x * 21, y * 23, z * 19), h = 0.0022 * k + 0.0012 * q; ps.setXYZ(i, x + ns.getX(i) * h, y + ns.getY(i) * h, z + ns.getZ(i) * h); c.set(FUR.map((v) => v * (0.82 + 0.3 * k + 0.16 * q)), i * 3); }
      roll.setAttribute('color', new THREE.BufferAttribute(c, 3)); return catB([cap, roll]);
    })()), cloth('leather', 0.8, 0.72));
    const gH = grp(H), rub = plain('gr_rub', 0x1c1815, 0.7), brass = metal('gr_brs', 0x8a6c34, 0.42), glass = metal('gr_lens', 0x3a2a12, 0.18), lea = plain('gr_lea', 0x2c1c12, 0.7), stl = metal('gr_stl', 0x5a5c5e, 0.45);
    // the goggles' strap round the cap, the goggles on its front
    { const ps = [], ns = [], N = 36; for (let i = 0; i <= N; i++) { const th = i / N * Math.PI * 2, y = 0.196 - 0.022 * (1 - Math.cos(th)) * 0.5, r = R(th, y) + 0.0042; ps.push(V3(r * Math.sin(th), y, -0.012 + r * Math.cos(th))); ns.push(V3(Math.sin(th), 0.35, Math.cos(th)).normalize()); } dm(gH, SHB.grStrap || (SHB.grStrap = strapB(ps, ns, 0.019, 0.003)), lea, 1, 1, 1, V3(0, 0, 0)); }
    const UP = V3(0, 1, 0), drum0 = (g, m, r, h, p, n) => { const o = dm(g, PG0.cyl8, m, r, h, r, p); o.quaternion.setFromUnitVectors(UP, n); return o; }, PG0 = { cyl8: cupG() }, rimG = rimG0();
    for (const s of [-1, 1]) {
      const th = s * 0.37, y = 0.2015, r = R(th, y), n = V3(Math.sin(th) * 0.8, 0.42, Math.cos(th)).normalize(), p = V3(r * Math.sin(th), y, -0.012 + r * Math.cos(th));
      drum0(gH, rub, 0.031, 0.018, p.clone().addScaledVector(n, 0.007), n); drum0(gH, brass, 0.028, 0.012, p.clone().addScaledVector(n, 0.0165), n); drum0(gH, glass, 0.0235, 0.002, p.clone().addScaledVector(n, 0.0228), n);
      const o = dm(gH, rimG, brass, 0.0255, 0.0255, 0.0255, p.clone().addScaledVector(n, 0.0225)); o.quaternion.setFromUnitVectors(UP, n);
      // the chin strap, unbuckled, hanging from the flap
      const a = s * 1.42, r1 = R(a, 0.05) + 0.006, b = V3(r1 * Math.sin(a), 0.046, -0.012 + r1 * Math.cos(a)), e = b.clone().add(V3(-s * 0.01, -0.052, 0.012)); T.rod(gH, K.PG.box, lea, 0.0055, b, e).scale.x = 0.014; dm(gH, K.PG.box, stl, 0.018, 0.012, 0.005, e, V3(s, 0.1, 0.3).normalize(), UP);
    }
    { const y = 0.203, r = R(0, y), n = V3(0, 0.42, 1).normalize(); dm(gH, K.PG.box, brass, 0.02, 0.007, 0.008, V3(0, y, -0.012 + r).addScaledVector(n, 0.012), n, UP); }
    mergeBone(J, [gH], 'grH');
  };
  // the swordsman's: black hair drawn up to a knot high at the back, tied with a cord, its tail falling behind; a few locks come loose over
  // the brow; a white hachimaki knotted behind, its ends long
  HEADGEAR.blade = function (J, K) {
    const S = G.GFX && G.GFX.S; if (!S || !S.meshG) return;
    const T = kitB(J, K), { V3, put, cloth } = T, H = J.head, fn = MEN.inHead('blade'), WHITE = linB(0xbab09c), HAIR = linB(0x171311);
    const hm = K.mat('b_hair', 0xffffff, { vertexColors: true, roughness: 0.62 }); if (!hm.map) { hm.map = MEN.hairMap(); hm.needsUpdate = true; }
    put(H, SHB.hairB || (SHB.hairB = (() => {
      const L = [], c = V3(0, 0.13, -0.02), h2 = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v) - 0.5; };
      // the tail: locks from the knot, up a little, over and down behind
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4, r = Math.sqrt((i + 0.5) / 15), ox = Math.cos(a) * r, oz = Math.sin(a) * r, e = h2(i, 1), f = h2(i, 2), ln = 0.86 + 0.3 * h2(i, 3) + 0.1 * oz;
        L.push(lockG([V3(ox * 0.008, 0.225, -0.072 + oz * 0.006), V3(ox * 0.011, 0.247 + oz * 0.004, -0.093 + oz * 0.008), V3(ox * 0.022, 0.262 + oz * 0.011, -0.126), V3(ox * 0.031, 0.243 + oz * 0.012, -0.158 - oz * 0.016), V3(ox * 0.036 + e * 0.008, 0.19, -0.176 - oz * 0.022), V3(ox * 0.034 + e * 0.02, 0.19 - 0.075 * ln, -0.178 - oz * 0.022 + f * 0.01), V3(ox * 0.026 + e * 0.034, 0.19 - 0.15 * ln, -0.17 - oz * 0.016 + f * 0.024)], 0.043 - 0.012 * r, { c: V3(0, 0.15, -0.1), u: i * 0.37, nv: 13, nu: 6, flat: 0.38, col: HAIR.map((v) => v * (1 + 0.35 * f)), w: (t) => (0.5 + 0.5 * Math.min(1, t * 2.6)) * Math.sqrt(Math.max(0.0004, 1 - Math.pow(t, 3.2))) }));
      }
      // the locks come loose: [where it starts x y, where it bends, where it ends, how broad]
      const F = (x, y, off) => { const q = rayB(fn, V3(0, y, -0.012), V3(x, 0, Math.sqrt(Math.max(0.0001, 1 - x * x))), 0.3), l = Math.hypot(q.x, q.z + 0.012); return V3(q.x * (1 + off / l), y, -0.012 + (q.z + 0.012) * (1 + off / l)); };
      // (each a sheaf of flat strands from one root behind the hairline, over the band, lying to the brow and the temple, their ends apart)
      for (const [x0, x1, x2, x3, y3, w, n] of [[0.1, 0.2, 0.36, 0.42, 0.136, 0.018, 5], [0.17, 0.34, 0.57, 0.66, 0.112, 0.024, 7], [0.05, 0.1, 0.19, 0.2, 0.156, 0.011, 4], [0.3, 0.52, 0.76, 0.83, 0.094, 0.022, 6], [0.46, 0.7, 0.9, 0.94, 0.074, 0.018, 5], [-0.12, -0.26, -0.48, -0.57, 0.124, 0.022, 6], [-0.09, -0.17, -0.3, -0.33, 0.148, 0.012, 4], [-0.24, -0.46, -0.7, -0.77, 0.1, 0.022, 6], [-0.42, -0.68, -0.89, -0.93, 0.076, 0.019, 5]])
        for (let i = 0; i < n; i++) {
          const k = (i - (n - 1) / 2) / n, e = h2(i + x3 * 37, 4), f = h2(i + x3 * 53, 5), W = w / n * (1.9 + 0.5 * e), up = 0.0012 * (i % 2), y = y3 - 0.006 + 0.034 * Math.abs(k) + 0.034 * (e + 0.3), X = (a) => Math.max(-0.985, Math.min(0.985, a)), a3 = X(x3 + 0.24 * k + 0.07 * f);
          L.push(lockG([F(X(x0 + 0.1 * k), 0.214 + 0.003 * f, -0.0014), F(X((x0 + x1) / 2 + 0.11 * k), 0.207, 0.0036 + up), F(X(x1 + 0.12 * k), 0.192, 0.0062 + up), F(X((x1 + x2) / 2 + 0.12 * k), 0.176, 0.0066 + up), F(X(x2 + 0.1 * k), y + (0.176 - y) * 0.6, 0.005 + up), F(X(x2 * 0.45 + a3 * 0.55), y + (0.176 - y) * 0.26, 0.0046 + up), F(a3, y, 0.0056 + 0.004 * Math.max(0, f))], W, { c, u: x3 * 3 + i * 0.13, nv: 10, nu: 4, flat: 0.16, soft: 1, col: HAIR.map((v) => v * (1.05 + 0.5 * f)), w: (t) => (0.6 + 0.4 * Math.min(1, t * 3)) * Math.pow(Math.max(0.0004, 1 - Math.pow(t, 1.6)), 0.8) }));
        }
      return catB(L);
    })()), hm);
    // the cord round the knot, and the hachimaki: a folded band low over the hairline, its two ends flying behind
    put(H, SHB.hachiB || (SHB.hachiB = (() => {
      const RH = {}, rAt = (i, k) => { const key = i * 2 + k; if (RH[key] !== undefined) return RH[key]; const th = (i / 28 - 0.5) * Math.PI * 2, y = 0.1845 - 0.009 * (1 - Math.cos(th)) * 0.5 + (k - 0.5) * 0.02, q = rayB(fn, V3(0, y, -0.014), V3(Math.sin(th), 0, Math.cos(th)), 0.3); return (RH[key] = Math.hypot(q.x, q.z + 0.014)); };
      const band = sheetB(56, 5, (u, v, p) => {
        const th = (u - 0.5) * Math.PI * 2, y = 0.1845 - 0.009 * (1 - Math.cos(th)) * 0.5 + (0.5 - v) * (0.0225 - 0.005 * (1 - Math.cos(th)) * 0.5), e = 1 - Math.pow(Math.abs(v - 0.5) * 2, 4);
        const w = ((u % 1) + 1) % 1 * 28, i = Math.floor(w), f = w - i, j = (i + 1) % 28, a = rAt(i, 0) + (rAt(j, 0) - rAt(i, 0)) * f, b = rAt(i, 1) + (rAt(j, 1) - rAt(i, 1)) * f, r = b + (a - b) * v + 0.0016 + 0.0022 * e + 0.0008 * Math.sin(th * 9 + v * 5) * e;
        p.set(r * Math.sin(th), y, -0.014 + r * Math.cos(th));
      }, { wrap: true, c: V3(0, 0.18, -0.014), th: 0.0022, kx: 14, ky: 0.5, tint: (u, v, p) => {
        const m = nz2(p.x * 8, p.y * 8, p.z * 8), f = Math.exp(-(((v - 0.34 - 0.05 * Math.sin(u * 40)) / 0.05) ** 2)) + 0.8 * Math.exp(-(((v - 0.7 + 0.04 * Math.sin(u * 31 + 1)) / 0.05) ** 2));
        return WHITE.map((x) => x * (0.92 + 0.08 * m) * (1 - 0.3 * f));
      } });
      const tail = (s, len, sw) => sheetB(4, 16, (u, v, p) => {
        const t = v * len, w = 0.02 + 0.006 * v, tw = 0.5 + 0.9 * v * s + 0.5 * Math.sin(v * 5 + s);
        p.set(s * (0.008 + 0.05 * ksm(0, 0.5, v) + sw * v) + (u - 0.5) * w * Math.cos(tw) + 0.006 * Math.sin(v * 7), 0.172 - t * 0.9 + 0.006 * Math.sin(v * 6), -0.13 - 0.03 * ksm(0, 0.3, v) - t * 0.16 + (u - 0.5) * w * Math.sin(tw) - 0.01 * Math.sin(v * 5));
      }, { c: V3(0, 0.12, 0), th: 0.0022, kx: 1, ky: 3, tint: (u, v) => WHITE.map((x) => x * (0.9 - 0.1 * v)) });
      const ball = (x, y, z, a, b2, d, c) => { const g = new THREE.SphereGeometry(1, 10, 7); g.scale(a, b2, d); g.translate(x, y, z); const n = g.attributes.position.count, k = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(k, 3)); return g; };
      const ring = (t) => { const g = new THREE.TorusGeometry(0.0125, 0.0028, 5, 14); g.rotateX(0.9); g.translate(0, 0.2275 + 0.78 * t, -0.0745 - 0.63 * t); const n = g.attributes.position.count, k = new Float32Array(n * 3), c = linB(0x9c4a22); for (let i = 0; i < n; i++) k.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(k, 3)); return g; };
      return catB([band, tail(1, 0.21, 0.02), tail(-1, 0.16, 0.035), ball(0, 0.175, -0.129, 0.013, 0.011, 0.009, WHITE), ring(0), ring(0.0045), ring(0.009), ring(0.0135)]);
    })()), cloth('linen', 0.45));
  };
  // ---- the swordsman: a haori of persimmon-dyed cotton with the house's crest over a dark kimono, wide sleeves, a pleated indigo
  // hakama tied with its cross knot, a white hachimaki knotted behind, the hair tied up in a whisk; a katana across the back in a
  // lacquered scabbard, its sageo tied across the chest; cloth hand guards with iron splints, straw sandals over dark tabi
  function dressBladeB(J, K) {
    const { PG, GE } = K, T = kitB(J, K), { V3, grp, dm, dr, rod, put, cloth, plain, metal } = T;
    const Ch = J.chest, B = J.body, A = J.arms, L = J.legs, UP = V3(0, 1, 0);
    hideSuitB(J, [Ch].concat(L.flatMap((l) => [l.hip, l.kn]), A.flatMap((a) => [a.sh, a.el]))); suitFineB(J, 2.6);
    if (J.M) J.M.boot.color.setHex(0x24262d);
    const HAORI = linB(0x9e6e32), HAKAMA = linB(0x252e48), OBI = linB(0x4c3e2c), MUD = linB(0x4a3f30);
    HEADGEAR.blade(J, K);
    // ---- the haori (chest): from the collar round the neck, over dropped shoulders, loose to mid-thigh, open in front; the band of
    // its collar down both front edges, the seam down the middle of the back, the crest on the back and on both breasts
    // (one layer of cotton: down from the neck along the shoulders' line to their points, then straight down; no wider than the body)
    const HK = [[0, 0.08, 0.076, 0.603], [0.06, 0.125, 0.095, 0.596], [0.14, 0.2, 0.12, 0.572], [0.22, 0.255, 0.138, 0.528], [0.3, 0.262, 0.145, 0.47], [0.38, 0.25, 0.148, 0.38], [0.5, 0.242, 0.148, 0.26], [0.7, 0.24, 0.152, 0.06], [0.85, 0.243, 0.163, -0.12], [1, 0.248, 0.176, -0.29]];
    const GAP = [[0, 0.62], [0.1, 0.5], [0.3, 0.3], [0.55, 0.25], [1, 0.33]];
    const haoriP = (ph, v, p, band) => {
      const below = sstepB(0.36, 1, v), front = sstepB(2.1, 2.9, Math.abs(ph));
      const f = (0.003 + 0.012 * below) * (0.6 * Math.sin(ph * 5 + 0.3) + 0.4 * Math.sin(ph * 9 + 1.7)) * below * (1 - 0.65 * front) + 0.002 * nz(ph, v * 4, 2.1);
      const rx = knotB(HK, v, 1) + f + (band || 0), rz = knotB(HK, v, 2) + f + (band || 0);
      p.set(rx * Math.sin(ph), knotB(HK, v, 3) - 0.006 * Math.sin(ph * 3.3) * sstepB(0.9, 1, v), -0.005 - rz * Math.cos(ph));
      return p;
    };
    const edgeOf = (u, v) => Math.max(sstepB(0.045, 0.02, u), sstepB(0.955, 0.98, u), sstepB(0.075, 0.045, v));
    const haoriAt = (u, v, p) => { const g = knotB(GAP, v, 1), ph = -Math.PI + g + u * (2 * Math.PI - 2 * g); return haoriP(ph, v, p, edgeOf(u, v) * 0.0045); };
    const hTint = (u, v, p, n) => {
      const ph = Math.atan2(p.x, -p.z), m = nz2(p.x * 4, p.y * 4, p.z * 4), fold = 0.5 + 0.5 * Math.sin(ph * 5 + 0.3);
      let c = HAORI.map((x) => x * (0.9 + 0.1 * m) * (0.84 + 0.16 * fold));
      c = mixB(c, [c[0] * 1.2, c[1] * 1.16, c[2] * 1.02], Math.max(0, n.y) * 0.6);
      c = mixB(c, c.map((x) => x * 0.78), edgeOf(u, v));
      c = mixB(c, c.map((x) => x * 0.72), Math.exp(-((ph / 0.022) ** 2)) * sstepB(0.05, 0.1, v));
      c = mixB(c, MUD.map((x) => x * (0.8 + 0.2 * m)), sstepB(0.8, 1, v) * (0.3 + 0.2 * m));
      return c;
    };
    const haori = SHB.haoriB || (SHB.haoriB = sheetB(62, 24, haoriAt, { th: 0.005, kx: 16, ky: 14, tint: hTint }));
    // the obi round the waist under it (wound three times, a stripe through it)
    const obi = SHB.obiB || (SHB.obiB = sheetB(48, 6, (u, v, p) => {
      const ph = u * Math.PI * 2, y = 0.088 - v * 0.09, k = 1 + 0.012 * Math.cos(v * Math.PI * 6), rx = (0.151 + 0.006 * v) * k, rz = (0.114 + 0.006 * v) * k;
      p.set(rx * Math.sin(ph), y, 0.008 - rz * Math.cos(ph));
    }, { wrap: true, c: V3(0, 0.04, 0.008), th: 0.004, kx: 10, ky: 1, tint: (u, v, p) => OBI.map((x) => x * (0.9 + 0.1 * nz(p.x * 9, p.y * 9, p.z * 9)) * (Math.abs(v - 0.5) < 0.1 ? 1.35 : 1)) }));
    // the kimono under it, its own (the figure's chest, with its round shoulders, is put away): dark cotton close round the body from
    // its collar at the neck down under the obi
    const EKB = envB([[0, 0.25, 0, 0.152, 0.282, 0.102], [0, 0.33, 0.005, 0.202, 0.202, 0.127], [0, 0.12, 0.01, 0.162, 0.162, 0.112], [0, 0.5, -0.01, 0.162, 0.072, 0.092]]), KIMO = linB(0x27272d);
    const kimono = SHB.kimonoB || (SHB.kimonoB = sheetB(40, 12, (u, v, p) => {
      const th = u * Math.PI * 2, y = 0.562 - v * 0.55, q = rayB(EKB, V3(0, y, -0.005), V3(Math.sin(th), 0, Math.cos(th)), 0.4);
      p.copy(q).addScaledVector(V3(Math.sin(th), 0, Math.cos(th)), 0.001);
    }, { wrap: true, c: V3(0, 0.3, -0.005), th: 0.004, kx: 12, ky: 7, tint: (u, v, p) => KIMO.map((x) => x * (0.9 + 0.14 * nz2(p.x * 6, p.y * 6, p.z * 6))) }));
    put(Ch, SHB.haoriObiB || (SHB.haoriObiB = catB([haori, obi, kimono])), cloth('weave', 0.55));
    const gC = grp(Ch), crest = plain('crest', 0xb2a890, 0.95);
    const kamon = (g, p, n, sc) => {
      dm(g, GE.ring, crest, 0.019 * sc, 0.019 * sc, 0.06, p, n, UP);
      for (const dy of [0.0055, -0.0055]) { const o = dm(g, PG.box, crest, 0.028 * sc, 0.0042 * sc, 0.0016, p, n, UP); o.translateY(dy * sc); }
    };
    const onH = (ph, v) => { const p = haoriP(ph, v, V3(0, 0, 0)), q = haoriP(ph + 0.01, v, V3(0, 0, 0)), r = haoriP(ph, v + 0.01, V3(0, 0, 0)); const n = V3(0, 0, 0).crossVectors(r.clone().sub(p), q.clone().sub(p)).normalize(); if (n.dot(V3(p.x, 0, p.z + 0.005)) < 0) n.negate(); return { p: p.addScaledVector(n, 0.0012), n }; };
    for (const [ph, v] of [[0, 0.2], [2.58, 0.31], [-2.58, 0.31]]) { const { p, n } = onH(ph, v); kamon(gC, p, n, 1); }
    // the haori's cord, tied in the middle, its tassels hanging
    { const cream = plain('himo', 0xa89c84, 0.9), l = onH(-(Math.PI - 0.27), 0.5).p, r = onH(Math.PI - 0.27, 0.5).p, k = V3(0, l.y - 0.012, Math.max(l.z, r.z) + 0.016);
      rod(gC, PG.cyl8, cream, 0.0042, l, k); rod(gC, PG.cyl8, cream, 0.0042, r, k);
      dr(gC, PG.sph, cream, 0.0095, 0.0085, 0.0085, k.x, k.y, k.z);
      for (const s of [-1, 1]) { rod(gC, PG.cyl8, cream, 0.0028, k, k.clone().add(V3(s * 0.008, -0.03, 0.002))); dr(gC, PG.cone, cream, 0.007, 0.026, 0.007, k.x + s * 0.009, k.y - 0.042, k.z + 0.003, 0, 0, Math.PI + s * 0.08); } }
    // the kimono's collar crossing left over right, the white of the under-robe along its edge
    { const EK = [[0, 0.25, 0, 0.152, 0.282, 0.102], [0, 0.33, 0.005, 0.202, 0.202, 0.127], [0, 0.12, 0.01, 0.162, 0.162, 0.112], [0, 0.5, -0.01, 0.162, 0.072, 0.092]], fK = envB(EK);
      const col = (x0, y0, x1, y1, w, out, m) => { const pts = [], ns = []; for (let i = 0; i <= 16; i++) { const t = i / 16, p = rayB(fK, V3(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, -0.02), V3(0, 0, 1), 0.3), n = gradB(fK, p); pts.push(p.addScaledVector(n, out)); ns.push(n); } dm(gC, strapB(pts, ns, w, 0.004), m, 1, 1, 1, V3(0, 0, 0)); };
      const kc = plain('kcol', 0x26252b, 0.9), jb = plain('juban', 0x9e9684, 0.95);
      col(0.05, 0.575, -0.016, 0.433, 0.03, 0.002, kc); col(0.04, 0.575, -0.005, 0.478, 0.009, 0.0045, jb);
      col(-0.052, 0.578, 0.1, 0.05, 0.032, 0.006, kc); col(-0.04, 0.578, -0.01, 0.472, 0.009, 0.0095, jb); }
    // the hakama's ties over the obi and their cross knot in front
    { const hm = plain('htie', 0x222a3e, 0.9);
      for (const [y, s] of [[0.034, 0], [0.014, 0.004]]) dr(gC, GE.tube, hm, 0.163 + s, 0.016, 0.127 + s, 0, y, 0.008);
      dr(gC, PG.rbox, hm, 0.074, 0.018, 0.012, 0, 0.008, 0.142); dr(gC, PG.rbox, hm, 0.02, 0.064, 0.013, 0, 0.0, 0.146);
      for (const s of [-1, 1]) dr(gC, PG.sph, hm, 0.024, 0.011, 0.007, s * 0.03, 0.012, 0.15, 0, 0, s * 0.3); }
    // ---- the katana across the back: hilt over the right shoulder, the scabbard down past the left hip; its sageo across the chest
    { const P0 = V3(0.19, 0.77, -0.165), P1 = V3(-0.27, -0.17, -0.225), d = P1.clone().sub(P0).normalize(), e = V3(0, 0, 0).crossVectors(V3(0, 0, 1), d).normalize(), f = V3(0, 0, 0).crossVectors(d, e).normalize();
      const g = new THREE.Group(); g.position.copy(P0); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(e, d.clone().negate(), f)); gC.add(g);
      const iron = metal('iron', 0x2e2c2a, 0.55), brass = metal('brass', 0x6a5632, 0.5), lac = mat0(K, 'b_lac', { roughness: 0.24 }), same = plain('same', 0x8a8272, 0.95), ito = plain('ito', 0x1c1d24, 0.95);
      lac.color.setHex(0x1d1512);
      dr(g, PG.cyl8, iron, 0.0165, 0.016, 0.0132, 0, -0.008, 0);
      dr(g, PG.cyl8, same, 0.0148, 0.236, 0.0118, 0, -0.132, 0);
      for (let k = 0; k < 8; k++) for (const sz of [-1, 1]) for (const r of [-0.72, 0.72]) dr(g, PG.box, ito, 0.0245, 0.0098, 0.003, 0, -0.032 - k * 0.0272, sz * 0.0121, 0, 0, r);
      for (let k = 0; k < 8; k++) for (const sx of [-1, 1]) dr(g, PG.box, ito, 0.003, 0.0125, 0.0215, sx * 0.0151, -0.032 - k * 0.0272, 0);
      dr(g, PG.cyl8, iron, 0.0168, 0.012, 0.0136, 0, -0.256, 0);
      dr(g, PG.cyl8, brass, 0.0185, 0.003, 0.0148, 0, -0.2635, 0); dr(g, PG.cyl8, iron, 0.038, 0.007, 0.034, 0, -0.268, 0); dr(g, PG.cyl8, brass, 0.0185, 0.003, 0.0148, 0, -0.2725, 0);
      dr(g, PG.cyl8, lac, 0.0176, 0.024, 0.0126, 0, -0.287, 0);
      dr(g, PG.cyl8, lac, 0.0168, 0.74, 0.0118, 0, -0.669, 0);
      dr(g, PG.rbox, lac, 0.008, 0.018, 0.01, 0.0175, -0.36, 0);
      dr(g, PG.cyl8, plain('kojiri', 0x2a221c, 0.5), 0.0172, 0.03, 0.0122, 0, -1.052, 0);
      for (const y of [-0.34, -0.38]) dr(g, PG.cyl8, plain('sageo', 0x4e2c1e, 0.9), 0.0188, 0.009, 0.0138, 0, y, 0);
      // the sageo: round the body through the right shoulder and the left hip, over the haori
      const EH = [[0, 0.3, -0.005, 0.245, 0.3, 0.172], [0, 0.0, -0.005, 0.25, 0.22, 0.185], [0.25, 0.47, -0.005, 0.07, 0.07, 0.16], [-0.25, 0.47, -0.005, 0.07, 0.07, 0.16]], fH = envB(EH);
      const SG = SHB.sageoB || (SHB.sageoB = (() => { const C = V3(-0.02, 0.28, 0), uS = V3(0.33, 0.51, 0).normalize(), pts = [], ns = []; for (let i = 0; i <= 56; i++) { const ph = i / 56 * Math.PI * 2, p = rayB(fH, C, V3(0, 0, 1).multiplyScalar(Math.cos(ph)).addScaledVector(uS, Math.sin(ph)), 0.6), n = gradB(fH, p); pts.push(p.addScaledVector(n, 0.003)); ns.push(n); } return strapB(pts, ns, 0.012, 0.0035); })());
      dm(gC, SG, plain('sageo', 0x4e2c1e, 0.9), 1, 1, 1, V3(0, 0, 0)); }
    // ---- the hakama (pelvis, thighs, shins): pleated deep in front and behind, its back higher, mud at the hem
    const saw = (t) => t - Math.floor(t);
    const pleat = (X, fr, v) => (fr > 0.3 ? saw(X / 0.075 + 0.3) : fr < -0.3 ? saw(X / 0.1 + 0.1) : 0.5) * (0.003 + 0.009 * v);
    const kTint = (fx) => (u, v, p) => {
      const ph = u * Math.PI * 2, X = p.x + fx, fr = -Math.cos(ph), s = fr > 0.3 ? saw(X / 0.075 + 0.3) : fr < -0.3 ? saw(X / 0.1 + 0.1) : 0.6, m = nz2(X * 4, p.y * 4, p.z * 4);
      return HAKAMA.map((x) => x * (0.9 + 0.1 * m) * (0.74 + 0.3 * s));
    };
    const K0 = [[0, 0.16, 0.122, 0], [0.15, 0.192, 0.14, 0], [0.45, 0.216, 0.154, -0.005], [1, 0.232, 0.166, -0.01]];
    const pel = SHB.hakaPB || (SHB.hakaPB = sheetB(72, 12, (u, v, p) => {
      const ph = u * Math.PI * 2, fr = -Math.cos(ph), rx = knotB(K0, v, 1), rz = knotB(K0, v, 2), d = pleat(rx * Math.sin(ph), fr, v), top = 0.155 + 0.045 * (0.5 - 0.5 * fr);
      p.set((rx + d) * Math.sin(ph), top + (-0.22 - top) * v, knotB(K0, v, 3) - (rz + d) * Math.cos(ph));
    }, { wrap: true, th: 0.005, kx: 20, ky: 5, tint: kTint(0) }));
    put(B, pel, cloth('weave', 0.55));
    L.forEach((l, i) => {
      const s = i ? 1 : -1, cx = s * 0.025;
      const leg = SHB['hakaL' + i] || (SHB['hakaL' + i] = sheetB(48, 10, (u, v, p) => {
        const ph = u * Math.PI * 2, fr = -Math.cos(ph), rx = 0.122 + 0.04 * v, rz = 0.142 + 0.034 * v, d = pleat(cx + rx * Math.sin(ph) + s * 0.1, fr, 0.6 + 0.4 * v);
        p.set(cx + (rx + d) * Math.sin(ph), -0.12 - v * 0.34, -0.005 - (rz + d) * Math.cos(ph));
      }, { wrap: true, c: V3(cx, 0, -0.005), th: 0.005, kx: 14, ky: 5, tint: kTint(s * 0.1) }));
      put(l.hip, leg, cloth('weave', 0.55));
      const shin = SHB['hakaS' + i] || (SHB['hakaS' + i] = sheetB(48, 10, (u, v, p) => {
        const ph = u * Math.PI * 2, fr = -Math.cos(ph), rx = 0.152 + 0.022 * v, rz = 0.17 + 0.016 * v, d = pleat(cx + rx * Math.sin(ph) + s * 0.1, fr, 1);
        p.set(cx + (rx + d) * Math.sin(ph), 0.05 - v * 0.435 + 0.008 * Math.sin(ph * 4 + i) * v, -0.005 - (rz + d) * Math.cos(ph));
      }, { wrap: true, c: V3(cx, 0, -0.005), th: 0.005, kx: 14, ky: 5, tint: (u, v, p, n) => { const c = kTint(s * 0.1)(u, v, p, n); return mixB(c, MUD.map((x) => x * 0.8), sstepB(0.72, 1, v) * (0.45 + 0.25 * nz(p.x * 9, p.y * 9, i))); } }));
      put(l.kn, shin, cloth('weave', 0.55));
      // straw sandals over the tabi: a sole, a loop round the ankle, cords from the toe to it
      const g = grp(l.kn), straw = plain('straw', 0x8a7a52, 0.95);
      dr(g, PG.rbox, straw, 0.108, 0.014, 0.215, 0, -0.452, 0.028);
      dr(g, GE.tube, straw, 0.064, 0.012, 0.068, 0, -0.372, 0.004);
      for (const sx of [-1, 1]) rod(g, PG.cyl8, straw, 0.004, V3(sx * 0.046, -0.444, 0.1), V3(sx * 0.03, -0.374, 0.05));
      rod(g, PG.cyl8, straw, 0.0045, V3(0, -0.43, 0.118), V3(0, -0.385, 0.06));
    });
    // ---- the sleeves: wide and square, hanging from the arm in a bag below the forearm, the crest on the back of each
    // (flat: two layers of cloth a finger or two apart, the arm inside them; the bag of the sleeve hanging below the forearm)
    const SU = [[0, 0.026, 0.06, -0.012], [0.12, 0.04, 0.1, -0.016], [0.3, 0.043, 0.116, -0.02], [1, 0.044, 0.124, -0.024]];
    const SL = [[0, 0.044, 0.124, -0.024, 0.06], [0.55, 0.045, 0.138, -0.05, -0.14], [0.82, 0.043, 0.108, -0.04, -0.235], [1, 0.04, 0.05, -0.006, -0.272]];
    const slTint = (u, v, p, n) => {
      const m = nz2(p.x * 5, p.y * 5, p.z * 5), ph = u * Math.PI * 2, c = HAORI.map((x) => x * (0.9 + 0.1 * m) * (0.85 + 0.15 * (0.5 + 0.5 * Math.sin(ph * 4 + 1))));
      // (the sleeve hangs flat: its fold at the front and at the back pressed darker, a crease down each side)
      const fold = sstepB(0.9, 0.99, Math.abs(Math.cos(ph))) * 0.3 + sstepB(0.25, 0.05, Math.abs(Math.sin(ph * 2))) * 0.12;
      return mixB(mixB(c, c.map((x) => x * 0.7), fold), [c[0] * 1.15, c[1] * 1.12, c[2] * 1.0], Math.max(0, -n.z) * 0.25);
    };
    A.forEach((a, i) => {
      const s = i ? 1 : -1;
      const up = SHB['slU' + i] || (SHB['slU' + i] = sheetB(28, 10, (u, v, p) => {
        const ph = u * Math.PI * 2, k = 1 + 0.03 * Math.sin(ph * 4 + 1) * v;
        p.set(knotB(SU, v, 1) * k * Math.sin(ph), 0.01 - v * 0.34, knotB(SU, v, 3) - knotB(SU, v, 2) * k * Math.cos(ph));
      }, { wrap: true, c: V3(0, 0, -0.03), th: 0.005, kx: 8, ky: 5, tint: slTint }));
      put(a.sh, up, cloth('weave', 0.55));
      const lo = SHB['slL' + i] || (SHB['slL' + i] = sheetB(28, 12, (u, v, p) => {
        const ph = u * Math.PI * 2, k = 1 + 0.035 * Math.sin(ph * 4 + 2) * sstepB(0.1, 0.7, v);
        p.set(knotB(SL, v, 1) * k * Math.sin(ph), knotB(SL, v, 4), knotB(SL, v, 3) - knotB(SL, v, 2) * k * Math.cos(ph));
      }, { wrap: true, c: V3(0, -0.1, -0.04), th: 0.005, kx: 8, ky: 5, tint: slTint }));
      put(a.el, lo, cloth('weave', 0.55));
      if (!J.near) kamon(grp(a.sh), V3(0, -0.11, -0.139), V3(0, 0, -1), 0.85);
      // the hand guard: indigo cloth round the wrist, iron splints on its back
      const gE = grp(a.el), ink = plain('tekko', 0x232a3c, 0.92), iron = metal('iron2', 0x34322f, 0.55);
      dr(gE, GE.tube, ink, 0.038, 0.06, 0.044, 0, -0.262, 0);
      for (const z of [-0.014, 0, 0.014]) dr(gE, PG.box, iron, 0.004, 0.046, 0.01, s * 0.039, -0.262, z);
    });
    // the small parts put together bone by bone
    const kids = (b) => b.children.filter((o) => !o.isMesh && J.dressed.includes(o));
    mergeBone(J, kids(Ch), 'blC');
    A.forEach((a, i) => { mergeBone(J, kids(a.sh), 'blS' + i); mergeBone(J, kids(a.el), 'blE' + i); });
    L.forEach((l, i) => mergeBone(J, kids(l.kn), 'blK' + i));
  }
  // ==== (end of bodies b) ====
  // ==== the soldier and the assault (AV.dress). Their faces, the soldier's helmet, the assault's bandana and vest are carved surfaces
  // (gfx.js S.mesh), made once per class and kept. Their clothes are melted like the grenadier's jacket (AV.dress melts what is put on,
  // joint by joint). Once melted, all a class put on one bone is put together into a few shapes - canvas (the weave texture), matte,
  // metal, skin - every vertex carrying its colour: the part's own, with the wear over it (an uneven dye, fading, grime, mud). The
  // shapes are kept by class and bone. Undone as the figure is dressed again (J.sootUndo, which AV.dress calls first) ====
  const KA = (function () {
    const V3 = (x, y, z) => new THREE.Vector3(x, y, z), GC = {}, MG = {}, UPY = V3(0, 1, 0);
    const sm = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
    const sx = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
    const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

    // ---- a carved surface, kept by key. drop(x, y, z): a triangle whose middle it holds is left out (hidden inside something else);
    // tint(x, y, z): a darkness of the surface's own (creases, a bound edge), carried to the colouring as the attribute kaT
    function carve(key, fn, lo, hi, cell, drop, tint) {
      if (GC[key] !== undefined) return GC[key];
      let out = null;
      try {
        const g = G.GFX.S.mesh(fn, lo, hi, cell), P = g.attributes.position, N = g.attributes.normal, I = g.index;
        if (P && P.count >= 12 && I) {
          const keep = [], used = new Int32Array(P.count).fill(-1);
          for (let i = 0; i < I.count; i += 3) {
            const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2);
            if (drop && drop((P.getX(a) + P.getX(b) + P.getX(c)) / 3, (P.getY(a) + P.getY(b) + P.getY(c)) / 3, (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3)) continue;
            keep.push(a, b, c);
          }
          let n = 0; for (const v of keep) if (used[v] < 0) used[v] = n++;
          const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), tt = new Float32Array(n);
          for (let v = 0; v < P.count; v++) { const j = used[v]; if (j < 0) continue; pos[j * 3] = P.getX(v); pos[j * 3 + 1] = P.getY(v); pos[j * 3 + 2] = P.getZ(v); nor[j * 3] = N.getX(v); nor[j * 3 + 1] = N.getY(v); nor[j * 3 + 2] = N.getZ(v); tt[j] = tint ? tint(P.getX(v), P.getY(v), P.getZ(v)) : 1; }
          out = new THREE.BufferGeometry();
          out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); out.setAttribute('kaT', new THREE.BufferAttribute(tt, 1));
          out.setIndex(keep.map((v) => used[v])); out.computeBoundingSphere();
        }
        g.dispose();
      } catch (e) { out = null; (G.GFX.propErr = G.GFX.propErr || {})['avatar:' + key] = String(e && e.stack).slice(0, 300); }
      return (GC[key] = out);
    }

    // the soldier's steel helmet under its cloth cover: a dome whose skirt flares over the ears and the nape, its rim high over the brow.
    // HM: its measures (the dome's half-widths, its middle); rimY: the rim's height round it
    const HM = { x: 0.124, y: 0.122, z: 0.14, cy: 0.158, cz: -0.012 }, rimY = (z) => 0.072 + 0.088 * ss(-0.02, 0.11, z);
    const hFl = (y, z) => 1 + 0.06 * ss(0.16, 0.08, y) * (1 - 0.7 * ss(0.02, 0.12, z));
    // (the shape itself is turned, not carved: rows from the crown to the rim round 48 columns, the rim rolled over, and the inside -
    // the liner, dark - going up a little way, seen from below; kaT darkens the inside)
    function helmetGeo() {
      const key = 'helmet:soldier'; if (GC[key] !== undefined) return GC[key];
      const NC = 48, NR = 15, pos = [], tt = [], idx = [];
      const at = (th, ph) => { const sy = Math.cos(th), sr = Math.sin(th), y = HM.cy + HM.y * sy, z0 = HM.cz + Math.cos(ph) * sr * HM.z, fl = hFl(y, z0); return V3(Math.sin(ph) * sr * HM.x * fl, y, HM.cz + Math.cos(ph) * sr * HM.z * fl); };
      pos.push(0, HM.cy + HM.y, HM.cz); tt.push(1);
      for (let c = 0; c < NC; c++) {
        const ph = c / NC * Math.PI * 2;
        let lo = 0.3, hi = 2.7; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2, p = at(m, ph); if (p.y > rimY(p.z)) lo = m; else hi = m; }
        const rim = at(lo, ph), out = V3(rim.x, 0, rim.z - HM.cz).normalize();
        for (let r = 1; r <= NR; r++) { const p = at(lo * r / NR, ph); pos.push(p.x, p.y, p.z); tt.push(1); }
        for (const [o, dy, t] of [[0.003, -0.004, 0.85], [-0.004, -0.006, 0.4], [-0.011, 0.012, 0.25], [-0.013, 0.05, 0.2]]) { pos.push(rim.x + out.x * o, rim.y + dy, rim.z + out.z * o); tt.push(t); }
        // the liner inside, up to the crown (it shows between the helmet and the head)
        for (const k of [0.7, 0.5, 0.3, 0.12]) { const p = at(lo * k, ph); pos.push(p.x * 0.9, HM.cy + (p.y - HM.cy) * 0.9, HM.cz + (p.z - HM.cz) * 0.9); tt.push(0.15); }
      }
      const NRow = NR + 8, vi = (c, r) => 1 + (c % NC) * NRow + r, IC = 1 + NC * NRow;
      pos.push(0, HM.cy + HM.y * 0.9, HM.cz); tt.push(0.15);
      for (let c = 0; c < NC; c++) {
        idx.push(0, vi(c, 0), vi(c + 1, 0));
        for (let r = 0; r + 1 < NRow; r++) idx.push(vi(c, r), vi(c, r + 1), vi(c + 1, r + 1), vi(c, r), vi(c + 1, r + 1), vi(c + 1, r));
        idx.push(vi(c, NRow - 1), IC, vi(c + 1, NRow - 1));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('kaT', new THREE.Float32BufferAttribute(tt, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
      g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
      return (GC[key] = g);
    }
    // the assault's bandana: cloth over the skull to a rolled hem above the brow and the ears, knotted at the back, two tails down the nape
    const TAILS = [[0.009, 0.092, -0.137, 0.012, 0.022, 0.0045], [0.019, 0.06, -0.142, 0.012, 0.022, 0.0045], [0.026, 0.03, -0.14, 0.0105, 0.02, 0.0045], [-0.008, 0.094, -0.138, 0.012, 0.02, 0.0045], [-0.014, 0.066, -0.145, 0.011, 0.02, 0.0045]];
    const hemY = (z) => 0.1 + 0.066 * ss(-0.08, 0.06, z);
    function bandanaFn() {
      const S = G.GFX.S, cran = (a, y, z) => S.ell(a, y, z, 0, 0.142, -0.014, 0.089, 0.11, 0.11);
      return (x, y, z) => {
        const a = Math.abs(x), c = cran(a, y, z), h = hemY(z);
        let d = sx(c - 0.0055, h - y, 0.004);
        d = sm(d, Math.hypot(c - 0.0062, y - h - 0.002) - 0.0042, 0.003);
        if (z < -0.02) d += 0.0008 * Math.sin(Math.atan2(y - 0.114, x) * 15) * ss(-0.02, -0.08, z) * ss(0.25, 0.15, y);
        if (z < -0.085 && y < 0.165) {
          let k = S.ell(x, y, z, 0, 0.113, -0.131, 0.016, 0.014, 0.012);
          k = sm(k, S.ell(x, y, z, 0.021, 0.119, -0.128, 0.015, 0.0085, 0.009), 0.004);
          k = sm(k, S.ell(x, y, z, -0.02, 0.117, -0.129, 0.014, 0.008, 0.009), 0.004);
          for (const t of TAILS) k = sm(k, S.ell(x, y, z, t[0], t[1], t[2], t[3], t[4], t[5]), 0.006);
          d = sm(d, k, 0.006);
        }
        return d;
      };
    }
    // ---- colours. MUD: what the legs and the boots wade through
    const C = (h) => new THREE.Color(h), MUD = C(0x3a3024);
    // bare skin elsewhere (the assault's forearms): a little uneven, the hair of the arm, grime
    function skinCol(out, p, f) {
      const sk = C(f.skin).multiplyScalar(0.66), k = 1 + 0.1 * nz2(p.x * 20, p.y * 20, p.z * 20), hr = 0.18 * cl(nz(p.x * 300, p.y * 260, p.z * 300) * 2 - 0.5), dr = 0.42 * cl(nz2(p.x * 8, p.y * 8, p.z * 8) + 0.2);
      const dc = C(f.dirt);
      out[0] = (sk.r * k * (1 - hr) * (1 - dr) + dc.r * dr); out[1] = (sk.g * k * (1 - hr) * (1 - dr) + dc.g * dr); out[2] = (sk.b * k * (1 - hr) * (1 - dr) + dc.b * dr);
    }
    // cloth, webbing, leather, rubber and metal: an uneven dye, fading where it faces the sky, mud up the legs and the boots and on
    // the knees, grime; a helmet's underside dark. P: how much of each, per class
    function wearOf(cls, P) {
      return (out, t, bk, pl, pr, n, c, kw, tint) => {
        if (t === 'skin') { skinCol(out, pr, { skin: MEN.of(cls).skin, dirt: 0x413c36 }); return; }
        let r = c.r * tint, g = c.g * tint, b = c.b * tint;
        if (kw === 'eye' || kw === 'lens') { out[0] = r; out[1] = g; out[2] = b; return; }
        const x = pr.x, y = pr.y, z = pr.z, amp = kw === 'metal' ? 0.12 : kw === 'rubber' ? 0.1 : P.mot;
        const k = 1 + amp * (0.65 * nz2(x * 2.3 + 1.7, y * 2.1, z * 2.4) + 0.35 * nz(x * 13, y * 11, z * 13));
        r *= k; g *= k; b *= k;
        if (kw !== 'metal') { const f = P.fade * Math.pow(Math.max(0, n.y), 1.5); const L = 0.3 * r + 0.55 * g + 0.15 * b; r += (L * 1.35 - r) * f; g += (L * 1.3 - g) * f; b += (L * 1.2 - b) * f; }
        let d = P.mud * ss(0.6, 0.06, y) * (0.6 + 0.4 * nz2(x * 7, y * 5, z * 7));
        for (const s of [-1, 1]) d += P.knee * Math.exp(-(((x - s * 0.1) / 0.06) ** 2 + ((y - 0.48) / 0.07) ** 2)) * ss(-0.01, 0.05, z);
        d += P.grime * cl(0.5 * nz2(x * 5 + 7, y * 5, z * 5) + 0.15);
        if (kw === 'metal') d *= 0.5;
        if (kw === 'helm' && n.y < -0.25) { r *= 0.2; g *= 0.2; b *= 0.2; }
        d = cl(d);
        out[0] = r + (MUD.r - r) * d; out[1] = g + (MUD.g - g) * d; out[2] = b + (MUD.b - b) * d;
      };
    }
    // list -> one indexed shape in the bone's frame: position, normal, uv (the weave laid on from the side each point faces, at the
    // material's grain, uvk to the metre), colour from wear(); off: where the bone stands at rest in the figure (feet at 0, facing +z)
    function mergeA(list, inv, t, bk, off, wear) {
      let nv = 0, ni = 0; for (const o of list) { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3);
      const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), m4 = new THREE.Matrix4(), nm = new THREE.Matrix3(), p = V3(0, 0, 0), n = V3(0, 0, 0), pr = V3(0, 0, 0), out = [1, 1, 1];
      let o0 = 0, oi = 0;
      for (const o of list) {
        const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, TT = g.attributes.kaT, cnt = P.count, mt = o.material, uvk = mt.userData.uvk || 16;
        m4.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m4);
        for (let i = 0; i < cnt; i++) {
          p.fromBufferAttribute(P, i).applyMatrix4(m4); if (N) n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); else n.set(0, 1, 0);
          const j = (o0 + i) * 3, u = (o0 + i) * 2, ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
          pos[j] = p.x; pos[j + 1] = p.y; pos[j + 2] = p.z; nor[j] = n.x; nor[j + 1] = n.y; nor[j + 2] = n.z;
          if (ax >= ay && ax >= az) { uv[u] = p.z * uvk; uv[u + 1] = p.y * uvk; } else if (ay >= az) { uv[u] = p.x * uvk; uv[u + 1] = p.z * uvk; } else { uv[u] = p.x * uvk; uv[u + 1] = p.y * uvk; }
          pr.copy(p).add(off);
          wear(out, t, bk, p, pr, n, mt.color, mt.userData.kw, TT ? TT.getX(i) : 1);
          col[j] = out[0]; col[j + 1] = out[1]; col[j + 2] = out[2];
        }
        if (g.index) { const I = g.index; for (let i = 0; i < I.count; i++) idx[oi + i] = I.getX(i) + o0; oi += I.count; }
        else { for (let i = 0; i < cnt; i++) idx[oi + i] = o0 + i; oi += cnt; }
        o0 += cnt;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere();
      return geo;
    }
    // after the melting: everything this class put on each bone, put together by what it is (tc / matte / metal / skin)
    function finish(J, cls, wear) {
      const top = J.body.parent; if (!top) return; top.updateMatrixWorld(true);
      const bones = [['body', J.body], ['chest', J.chest], ['head', J.head]];
      J.arms.forEach((a, i) => bones.push(['sh' + i, a.sh], ['el' + i, a.el], ['hand' + i, a.hand]));
      J.legs.forEach((l, i) => bones.push(['hip' + i, l.hip], ['kn' + i, l.kn]));
      const mine = new Set(J.dressed), VM = vtxMats(J), M = { tc: J.kaTC, matte: VM.matte, metal: VM.metal, skin: J.kaSkin, glass: J.near && (J.mc.nGlass || (J.mc.nGlass = J.near.glass())) };
      for (const [bk, b] of bones) {
        const by = { tc: [], matte: [], metal: [], skin: [], glass: [] }, tag = (o) => { const t = o.material && o.material.userData && o.material.userData.ka; if (t && by[t]) by[t].push(o); };
        for (const c of b.children) { if (!mine.has(c)) continue; if (c.isMesh) tag(c); else c.traverse((o) => { if (o.isMesh) tag(o); }); }
        const off = V3(0, 0, 0); for (let q = b; q && q !== top; q = q.parent) off.add(q.position);
        const inv = new THREE.Matrix4().copy(b.matrixWorld).invert();
        for (const t in by) {
          const list = by[t]; if (!list.length) continue;
          let nv = 0; for (const o of list) nv += o.geometry.attributes.position.count;
          const key = cls + (J.near ? ':n|' : '|') + bk + '|' + t + '|' + list.length + '|' + nv;
          const geo = MG[key] || (MG[key] = mergeA(list, inv, t, bk, off, wear));
          for (const o of list) if (o.parent) o.parent.remove(o);
          const o = new THREE.Mesh(geo, M[t]); o.castShadow = true; b.add(o); J.dressed.push(o);
        }
      }
    }

    // ---- the tools a class dresses with
    function kit(J, K, cls) {
      const { PG, GE, mat } = K, _m4 = new THREE.Matrix4(), _x = V3(0, 0, 0), _y = V3(0, 0, 0);
      J.undoA = []; J.sootUndo = () => { const u = J.undoA || []; J.undoA = []; for (const f of u) { try { f(); } catch (e) { /* as it is */ } } };
      const TX = (n) => (G.GFX && G.GFX.tex ? G.GFX.tex(n) : null);
      // the figure's own materials for what the parts are put together into: canvas (the weave, coloured by the vertices) and skin
      if (!J.kaTC) { J.kaTC = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95 }); const t = J.near ? J.near.weave() : TX('weave'); if (t) { J.kaTC.map = t.map; J.kaTC.normalMap = t.normalMap; J.kaTC.roughnessMap = t.orm; J.kaTC.aoMap = t.orm; J.kaTC.normalScale.set(0.75, 0.75); } }
      if (!J.kaSkin) J.kaSkin = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.76 });
      // a material standing for a kind of part: tag - what it is put together into; kw - how it wears; uvk - the weave's grain
      const mt = (tag, col, kw, uvk) => { if (J.near && kw === 'lens') tag = 'glass'; const m = mat('ka_' + tag + '_' + kw + '_' + (uvk || 0), col, { roughness: 0.85 }); m.userData.ka = tag; m.userData.kw = kw; m.userData.uvk = J.near ? 4 : uvk || 16; return m; };
      const grp = (b) => { const g = new THREE.Group(); b.add(g); J.dressed.push(g); return g; };
      const orient = (o, n, d) => { _y.copy(d).addScaledVector(n, -d.dot(n)).normalize(); _x.crossVectors(_y, n).normalize(); o.quaternion.setFromRotationMatrix(_m4.makeBasis(_x, _y, n)); return o; };
      // (seen from close by - AV.near - flat things have bevelled edges, straps and pockets of cloth are filled out a little: bodyview.js)
      const mk = (g, geo, m, sx_, sy, sz) => { const f = flat(J, geo, sx_, sy, sz, m.userData.ka === 'tc' && geo !== GE.plate); if (f) { geo = f; sx_ = sy = sz = 1; } else geo = drum(J, geo); const o = new THREE.Mesh(geo, m); o.scale.set(sx_, sy, sz); o.castShadow = true; o.frustumCulled = false; g.add(o); return o; };
      const dm = (g, geo, m, sx_, sy, sz, p, n, d) => { const o = mk(g, geo, m, sx_, sy, sz); o.position.copy(p); orient(o, n.clone().normalize(), d || UPY); return o; };
      // (a round thing whose axis - its y - stands along n)
      const alY = (g, geo, m, sx_, sy, sz, p, n) => { const o = mk(g, geo, m, sx_, sy, sz); o.position.copy(p); o.quaternion.setFromUnitVectors(UPY, n.clone().normalize()); return o; };
      const dr = (g, geo, m, sx_, sy, sz, x, y, z, rx, ry, rz) => { const o = mk(g, geo, m, sx_, sy, sz); o.position.set(x, y, z); o.rotation.set(rx || 0, ry || 0, rz || 0); return o; };
      const v = (a) => (a.isVector3 ? a : V3(a[0], a[1], a[2]));
      // a strap, a rod or a seam from a to b: width w, thickness t, its face turned to n
      const seg = (g, geo, m, a, b, w, t, n) => { const A = v(a), B = v(b), d = B.clone().sub(A); const o = mk(g, geo, m, w, d.length(), t); o.position.copy(A).add(B).multiplyScalar(0.5); orient(o, v(n).clone().normalize(), d); return o; };
      // a surface known as a few ellipsoids [x, y, z, rx, ry, rz] (the ones the cloth is melted from): points on it by rays from inside
      const shell = (E) => {
        const fE = (x, y, z) => { let w = 1e9; for (const e of E) { const a = (x - e[0]) / e[3], b = (y - e[1]) / e[4], c = (z - e[2]) / e[5]; w = Math.min(w, a * a + b * b + c * c - 1); } return w; };
        const surf = (c, d) => { let t = 0; while (t < 0.8 && fE(c.x + d.x * t, c.y + d.y * t, c.z + d.z * t) < 0) t += 0.004; let lo = Math.max(0, t - 0.004), hi = t; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (fE(c.x + d.x * m, c.y + d.y * m, c.z + d.z * m) < 0) lo = m; else hi = m; } return c.clone().addScaledVector(d, hi); };
        const nrm = (p) => { const h = 0.002; return V3(fE(p.x + h, p.y, p.z) - fE(p.x - h, p.y, p.z), fE(p.x, p.y + h, p.z) - fE(p.x, p.y - h, p.z), fE(p.x, p.y, p.z + h) - fE(p.x, p.y, p.z - h)).normalize(); };
        const at = (c, d) => { const p = surf(c, d.clone().normalize()); return { p, n: nrm(p) }; };
        return { fE, at, front: (x, y, s) => at(V3(x, y, 0), V3(0, 0, s || 1)), round: (th, y) => at(V3(0, y, 0), V3(Math.sin(th), 0, Math.cos(th))),
          // the loop of the plane through c spanned by u and w, at the angle ph
          loop: (c, u, w, ph) => at(c, w.clone().multiplyScalar(Math.cos(ph)).addScaledVector(u, Math.sin(ph))) };
      };
      // plates laid along points on a surface ({ p, n }): width w, thickness t, lifted by o; stitched down both edges if st is given
      const strip = (g, m, pts, w, t, o, st) => {
        if (J.near) { mk(g, J.near.ribbon(pts, w, t, o), m, 1, 1, 1); return; }
        for (let i = 0; i + 1 < pts.length; i++) {
          const a = pts[i], b = pts[i + 1], n = a.n.clone().add(b.n).normalize(), mid = a.p.clone().add(b.p).multiplyScalar(0.5).addScaledVector(n, o), L = a.p.distanceTo(b.p), d = b.p.clone().sub(a.p);
          dm(g, GE.plate, m, w, L * 1.12, t, mid, n, d);
          if (st) for (const s of [-1, 1]) dm(g, GE.plate, st, 0.0022, L * 1.06, t + 0.0016, mid, n, d).translateX(s * (w / 2 - 0.0045));
        }
      };
      const done = (wear) => { J.afterFuse = () => finish(J, cls, wear); };
      // the common suit put away under the clothes (it only showed through them), back as the figure is dressed again
      const hideSuit = () => {
        if (!J.M) return; const hid = [], bones = [J.body, J.chest]; for (const a of J.arms) bones.push(a.sh, a.el); for (const l of J.legs) bones.push(l.hip, l.kn);
        for (const b of bones) for (const c of b.children) if (c.isMesh && c.visible && c.material === J.M.suit) { c.visible = false; hid.push(c); }
        J.undoA.push(() => { for (const c of hid) c.visible = true; });
      };
      // grids of points (nu by nv cells; at(u, v), u round the body and v up it, both from 0 to 1) put together into one shape
      const sheets = (list) => {
        const pos = [], idx = [];
        for (const [nu, nv, at] of list) {
          const b = pos.length / 3, id = (i, j) => b + j * (nu + 1) + i;
          for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = at(i / nu, j / nv); pos.push(p.x, p.y, p.z); }
          for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) idx.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1));
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
        g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
      };
      return { PG, GE, mt, grp, orient, mk, dm, alY, dr, seg, shell, strip, sheets, hideSuit, done, V3, add: K.add };
    }

    // ---- the soldier: an olive field jacket and trousers, a steel helmet in a cloth cover with an elastic band and goggles on it and
    // its chin strap done up, a canvas chest rig of four rifle magazine pouches on padded straps, a pistol belt with a canteen in its
    // cover, a first-aid pouch and the knife's sheath, a rucksack with a blanket roll on top, knee pads, laced combat boots
    function soldier(J, K) {
      const T = kit(J, K, 'soldier'), { PG, GE, mt, grp, mk, dm, alY, dr, seg, shell, strip, add } = T;
      const H = J.head, Ch = J.chest, B = J.body, A = J.arms, L = J.legs;
      const jk = mt('tc', 0x555b40, 'cloth'), jkD = mt('tc', 0x484e36, 'cloth'), tr = mt('tc', 0x474c35, 'cloth'), rig = mt('tc', 0x55523e, 'cloth', 14), pk = mt('tc', 0x4f4a34, 'cloth', 14);
      const cov = mt('tc', 0x51573c, 'helm', 22), roll = mt('tc', 0x4a4842, 'cloth', 12), cant = mt('tc', 0x4e5236, 'cloth', 20);
      const web = mt('matte', 0x3a3426, 'web'), webD = mt('matte', 0x29251c, 'web'), thr = mt('matte', 0x231f17, 'web'), lea = mt('matte', 0x3a2c1e, 'leather'), leaD = mt('matte', 0x221a12, 'leather');
      const rub = mt('matte', 0x22231d, 'rubber'), blk = mt('matte', 0x141412, 'rubber'), btn = mt('matte', 0x2c2c22, 'rubber'), patch = mt('matte', 0x55573e, 'web'), patchD = mt('matte', 0x2a2c1e, 'web');
      const stl = mt('metal', 0x454744, 'metal'), dstl = mt('metal', 0x2f312e, 'metal'), lens = mt('metal', 0x15171a, 'lens');
      // ---- the head: the helmet, its band, goggles and chin strap
      const gH = grp(H); T.hideSuit();
      { const o = new THREE.Mesh(helmetGeo(), cov); o.castShadow = true; o.frustumCulled = false; gH.add(o); }
      const hr = (y) => Math.sqrt(Math.max(0, 1 - ((y - HM.cy) / HM.y) ** 2));
      dr(gH, GE.ring, webD, HM.x * hr(0.198) - 0.006, HM.z * hr(0.198) - 0.006, 0.14, 0, 0.198, HM.cz, Math.PI / 2);
      dr(gH, GE.arc, thr, HM.x + 0.0012, HM.y + 0.0012, 0.18, 0, HM.cy, HM.cz);
      dr(gH, GE.arc, thr, HM.z + 0.0012, HM.y + 0.0012, 0.18, 0, HM.cy, HM.cz, 0, Math.PI / 2, 0);
      for (const s of [-1, 1]) {
        const p = V3(s * 0.04, 0.206, 0), e = hr(0.206), zf = HM.cz + HM.z * Math.sqrt(Math.max(0, e * e - (0.04 / HM.x) ** 2)); p.z = zf;
        const n = V3(s * 0.12, 0.45, 0.88).normalize();
        alY(gH, cupG(), rub, 0.027, 0.019, 0.027, p.clone().addScaledVector(n, 0.006), n);
        alY(gH, cupG(), lens, 0.021, 0.004, 0.021, p.clone().addScaledVector(n, 0.0165), n);
        alY(gH, rimG0(), dstl, 0.0225, 0.0225, 0.0225, p.clone().addScaledVector(n, 0.0165 + 0.0015), n);
      }
      dr(gH, GE.plate, rub, 0.022, 0.009, 0.012, 0, 0.207, 0.118, -0.5);
      { const mf = MEN.inHead('soldier'), C = V3(0, 0.05, 0.026), g = GC[J.near ? 'strap:soldierN' : 'strap:soldier'] || (GC[J.near ? 'strap:soldierN' : 'strap:soldier'] = (() => {
          const ps = [], ns = [], N = J.near ? 48 : 26; for (let i = 0; i <= N; i++) { const a = (i / N - 0.5) * 4.3, c = Math.cos(a), p = rayB(mf, C, V3(Math.sin(a), -c, 0.42 * Math.max(0, c) - 0.1 * Math.max(0, -c)).normalize(), 0.3), n = gradB(mf, p); ps.push(p.addScaledVector(n, 0.0012)); ns.push(n); }
          return strapB(ps, ns, 0.0125, 0.0026); })());
        mk(gH, g, webD, 1, 1, 1);
        const a = 0.95, p = rayB(mf, C, V3(Math.sin(a), -Math.cos(a), 0.42 * Math.cos(a)).normalize(), 0.3), n = gradB(mf, p); dm(gH, GE.plate, stl, 0.017, 0.013, 0.004, p.addScaledVector(n, 0.004), n, V3(1, 0.7, 0)); }
      if (J.cutNew) { T.done(wearOf('soldier', { mot: 0.14, fade: 0.28, mud: 0.5, knee: 0.4, grime: 0.12 })); return; }
      // ---- the field jacket
      const E = [[0, 0.335, 0.004, 0.208, 0.205, 0.14], [0, 0.13, 0.008, 0.188, 0.19, 0.128], [0, 0.488, -0.008, 0.172, 0.078, 0.112], [-0.205, 0.46, 0, 0.07, 0.062, 0.086], [0.205, 0.46, 0, 0.07, 0.062, 0.086]];
      const cut = J.near && J.near.cut('soldier');
      if (!cut) for (const e of E.slice(0, 3)) add(Ch, PG.sph, jk, e[3], e[4], e[5], e[0], e[1], e[2]);
      // the shoulders fall from the neck along the collarbone to a low cap; the sleeve takes over at the seam
      if (!cut) for (const s of [-1, 1]) { add(Ch, PG.sph, jk, 0.125, 0.05, 0.09, s * 0.135, 0.5, -0.006, 0, 0, -s * 0.3); add(Ch, PG.sph, jk, 0.062, 0.048, 0.08, s * 0.2, 0.458, 0); }
      const SH = cut ? J.near.coat(J, 'soldier') : shell(E), gC = grp(Ch);
      // the collar, turned down over its stand
      if (!cut) {
        dr(gC, GE.cuff, jk, 0.086, 0.036, 0.082, 0, 0.567, -0.006);
        dr(gC, GE.tube, jkD, 0.055, 0.03, 0.056, 0, 0.585, -0.008);
        for (const s of [-1, 1]) dr(gC, GE.plate, jk, 0.036, 0.048, 0.006, s * 0.03, 0.538, 0.083, -0.3, 0, s * 0.42);
      }
      const pl = []; for (let y = cut ? 0.5 : 0.53; y >= -0.0; y -= 0.06) pl.push(SH.front(0.0, y));
      strip(gC, jkD, pl, 0.03, 0.004, 0.002);
      for (const y of [0.5, 0.44, 0.08]) { const q = SH.front(0.0, y); dm(gC, PG.cyl8, btn, 0.0068, 0.004, 0.0068, q.p.clone().addScaledVector(q.n, 0.006), q.n, UPY).rotateX(Math.PI / 2); }
      // chest pockets, their flaps buttoned
      for (const s of [-1, 1]) {
        const q = SH.front(s * 0.072, 0.405);
        dm(gC, PG.box, jk, 0.074, 0.084, 0.012, q.p.clone().addScaledVector(q.n, 0.003), q.n);
        dm(gC, GE.plate, thr, 0.003, 0.07, 0.014, q.p.clone().addScaledVector(q.n, 0.003), q.n);
        const f = SH.front(s * 0.072, 0.44); dm(gC, PG.box, jkD, 0.08, 0.03, 0.014, f.p.clone().addScaledVector(f.n, 0.008), f.n);
        dm(gC, PG.cyl8, btn, 0.0062, 0.004, 0.0062, f.p.clone().addScaledVector(f.n, 0.016).addScaledVector(UPY, -0.004), f.n).rotateX(Math.PI / 2);
      }
      // ---- the chest rig: four magazine pouches across the belly, their flaps snapped down; a band over them; padded straps over the
      // shoulders (the rucksack's too) and a waist strap round to the back
      [-0.118, -0.04, 0.04, 0.118].forEach((x, i) => {
        const q = SH.front(x, 0.215);
        dm(gC, PG.rbox, rig, 0.072, 0.125, 0.042, q.p.clone().addScaledVector(q.n, 0.021), q.n);
        const f = SH.front(x, 0.27), fp = f.p.clone().addScaledVector(f.n, 0.026);
        dm(gC, PG.box, rig, 0.077, 0.04, 0.048, fp, f.n).rotateX(0.12);
        dm(gC, PG.cyl8, dstl, 0.007, 0.005, 0.007, fp.clone().addScaledVector(f.n, 0.026).addScaledVector(UPY, -0.008), f.n).rotateX(Math.PI / 2);
        dm(gC, GE.plate, web, 0.012, 0.022, 0.003, fp.clone().addScaledVector(f.n, 0.025).addScaledVector(UPY, -0.026), f.n).rotateZ(i % 2 ? 0.08 : -0.06);
        dm(gC, GE.plate, thr, 0.07, 0.0025, 0.044, q.p.clone().addScaledVector(q.n, 0.021).addScaledVector(UPY, -0.03), q.n);
      });
      { const band = []; for (let x = -0.175; x <= 0.176; x += 0.05) band.push(SH.front(x, 0.3)); strip(gC, rig, band, 0.036, 0.012, 0.006); }
      for (const s of [-1, 1]) {
        const pts = []; for (let y = 0.3; y < 0.36; y += 0.03) pts.push(SH.front(s * 0.138, y));
        for (let ph = 0; ph <= Math.PI * 0.86; ph += Math.PI / 18) pts.push(SH.loop(V3(s * 0.138, 0.36, 0), UPY, V3(0, 0, 1), ph));
        strip(gC, rig, pts, 0.046, 0.013, J.near ? 0.018 : 0.006, thr);
        const bq = SH.front(s * 0.138, 0.345); dm(gC, GE.plate, stl, 0.05, 0.006, 0.006, bq.p.clone().addScaledVector(bq.n, 0.016), bq.n);
        const ws = []; for (let th = s * 1.05; Math.abs(th) <= 2.75; th += s * 0.17) ws.push(SH.round(th, 0.19)); strip(gC, web, ws, 0.03, 0.005, 0.004);
      }
      // ---- the pistol belt
      { const bl = []; for (let th = 0; th <= Math.PI * 2 + 0.01; th += Math.PI / 12) bl.push(SH.round(th, 0.012)); strip(gC, web, bl, 0.052, 0.008, 0.005);
        const q = SH.front(0.0, 0.012), c = q.p.clone().addScaledVector(q.n, 0.011);
        for (const [dx, dy, w, h] of [[0, 0.024, 0.058, 0.006], [0, -0.024, 0.058, 0.006], [-0.026, 0, 0.006, 0.054], [0.026, 0, 0.006, 0.054]]) dm(gC, GE.plate, stl, w, h, 0.006, c, q.n).translateX(dx).translateY(dy);
        dm(gC, GE.plate, dstl, 0.044, 0.04, 0.004, c, q.n);
        for (const th of [0.62, -0.62, 1.9, -1.9]) { const k = SH.round(th, 0.012); dm(gC, GE.plate, webD, 0.016, 0.06, 0.006, k.p.clone().addScaledVector(k.n, 0.011), k.n); } }
      // ---- the rucksack on the back, its flap strapped down, three pockets, a blanket roll strapped on top
      { const gP = gC;
        dr(gP, PG.rbox, pk, 0.29, 0.3, 0.12, 0, 0.29, -0.206);
        dr(gP, PG.box, pk, 0.296, 0.026, 0.126, 0, 0.445, -0.207);
        dr(gP, PG.box, pk, 0.28, 0.13, 0.018, 0, 0.384, -0.272, 0.04);
        for (const x of [-0.08, 0.08]) { dr(gP, GE.plate, web, 0.022, 0.15, 0.005, x, 0.35, -0.283, 0.03); dr(gP, GE.plate, stl, 0.03, 0.026, 0.004, x, 0.28, -0.268); dr(gP, GE.plate, dstl, 0.022, 0.018, 0.005, x, 0.28, -0.269); }
        for (const x of [-0.098, 0, 0.098]) { dr(gP, PG.rbox, pk, 0.086, 0.1, 0.05, x, 0.19, -0.29); dr(gP, PG.box, pk, 0.092, 0.032, 0.056, x, 0.242, -0.291, 0.1); dr(gP, GE.plate, web, 0.016, 0.07, 0.004, x, 0.218, -0.32); dr(gP, GE.plate, stl, 0.02, 0.016, 0.004, x, 0.19, -0.318); dr(gP, GE.plate, thr, 0.086, 0.0025, 0.052, x, 0.165, -0.29); }
        dr(gP, PG.cyl, roll, 0.057, 0.34, 0.057, 0, 0.514, -0.2, 0, 0, Math.PI / 2);
        for (const s of [-1, 1]) { dr(gP, GE.ring, webD, 0.06, 0.06, 0.2, s * 0.1, 0.514, -0.2, 0, Math.PI / 2, 0); dr(gP, GE.ring, thr, 0.034, 0.034, 0.1, s * 0.171, 0.514, -0.2, 0, Math.PI / 2, 0); dr(gP, GE.ring, thr, 0.017, 0.017, 0.1, s * 0.171, 0.514, -0.2, 0, Math.PI / 2, 0); }
        for (const s of [-1, 1]) dr(gP, GE.plate, thr, 0.003, 0.29, 0.122, s * 0.12, 0.29, -0.206); }
      // ---- the jacket's skirt below the belt with its two lower pockets; the trousers' seat under it
      const gB = grp(B);
      if (!cut) dr(gB, GE.skirt, jk, 0.2, 0.22, 0.142, 0, 0.03, 0.004);
      if (!cut) dr(gB, GE.ring, jkD, 0.199, 0.141, 0.16, 0, -0.078, 0.004, Math.PI / 2);
      for (const s of [-1, 1]) {
        const ang = s * 0.52, nx = Math.sin(ang), nz_ = Math.cos(ang), p = V3(nx * 0.186, -0.0, nz_ * 0.132 + 0.004), n = V3(nx, 0, nz_); if (cut) { const q = SH.round(ang, -0.12); p.copy(q.p); p.y += 0.12; }
        dm(gB, PG.box, jk, 0.095, 0.085, 0.014, p.clone().addScaledVector(n, 0.004), n);
        dm(gB, PG.box, jkD, 0.1, 0.03, 0.016, p.clone().addScaledVector(n, 0.009).addScaledVector(UPY, 0.04), n);
        dm(gB, PG.cyl8, btn, 0.006, 0.004, 0.006, p.clone().addScaledVector(n, 0.018).addScaledVector(UPY, 0.036), n).rotateX(Math.PI / 2);
      }
      add(B, PG.sph, tr, 0.182, 0.15, 0.132, 0, -0.04, 0.004);
      // the canteen in its cover on the right hip behind, the first-aid pouch on the left, the knife's sheath on the left front
      { const bq = (th) => { const q = SH.round(th, 0.012); q.p.y += 0.12; return q; };
        const c = bq(2.3), cp = c.p.clone().addScaledVector(c.n, 0.042).addScaledVector(UPY, -0.09);
        dm(gB, PG.cyl8, cant, 0.066, 0.165, 0.036, cp, c.n, UPY);
        dm(gB, PG.rbox, cant, 0.122, 0.04, 0.07, cp.clone().addScaledVector(UPY, 0.085), c.n);
        for (const s of [-1, 1]) dm(gB, PG.cyl8, dstl, 0.006, 0.004, 0.006, cp.clone().addScaledVector(UPY, 0.072).addScaledVector(c.n, 0.036), c.n).translateX(s * 0.035).rotateX(Math.PI / 2);
        dm(gB, GE.plate, web, 0.03, 0.06, 0.006, c.p.clone().addScaledVector(c.n, 0.012).addScaledVector(UPY, -0.012), c.n);
        const f = bq(-2.15), fp = f.p.clone().addScaledVector(f.n, 0.03).addScaledVector(UPY, -0.055);
        dm(gB, PG.rbox, rig, 0.1, 0.075, 0.05, fp, f.n); dm(gB, PG.box, rig, 0.104, 0.03, 0.056, fp.clone().addScaledVector(UPY, 0.034), f.n);
        dm(gB, GE.plate, patch, 0.03, 0.03, 0.003, fp.clone().addScaledVector(f.n, 0.026), f.n);
        const k = bq(-0.82), kp = k.p.clone().addScaledVector(k.n, 0.018);
        dm(gB, PG.box, leaD, 0.036, 0.17, 0.014, kp.clone().addScaledVector(UPY, -0.1), k.n);
        dm(gB, GE.plate, lea, 0.03, 0.05, 0.016, kp.clone().addScaledVector(UPY, -0.03), k.n);
        dm(gB, PG.cyl8, blk, 0.014, 0.1, 0.014, kp.clone().addScaledVector(UPY, 0.04), k.n);
        dm(gB, GE.plate, dstl, 0.045, 0.008, 0.02, kp.clone().addScaledVector(UPY, -0.012), k.n);
        dm(gB, PG.cyl8, dstl, 0.016, 0.012, 0.016, kp.clone().addScaledVector(UPY, 0.095), k.n); }
      // ---- sleeves: the shoulder pocket (the unit's patch on the left), a reinforced elbow, the cuff buttoned over a leather gauntlet
      A.forEach((a, i) => {
        const s = i ? 1 : -1;
        if (cut) return;
        add(a.sh, PG.sph, jk, 0.068, 0.09, 0.074, 0, -0.068, 0); add(a.sh, PG.sph, jk, 0.061, 0.15, 0.065, 0, -0.16, 0.002);
        add(a.el, PG.sph, jk, 0.057, 0.072, 0.059, 0, -0.02, 0.002); add(a.el, PG.sph, jk, 0.053, 0.128, 0.055, 0, -0.13, 0.002); add(a.el, PG.cyl8, jk, 0.05, 0.07, 0.052, 0, -0.23, 0);
        const gS = grp(a.sh), n = V3(s, 0.03, 0.12).normalize(), p = V3(s * 0.06, -0.115, 0.01);
        // (seen from close by, the pocket bowed to the sleeve: AV.near)
        if (J.near) {
          p.addScaledVector(n, -0.003); dm(gS, bowed(0.066, 0.084, 0.011), jk, 1, 1, 1, p.clone().addScaledVector(n, 0.003), n); dm(gS, bowed(0.071, 0.028, 0.013), jkD, 1, 1, 1, p.clone().addScaledVector(n, 0.006).addScaledVector(UPY, 0.04), n);
        } else {
        dm(gS, PG.box, jk, 0.066, 0.084, 0.011, p.clone().addScaledVector(n, 0.003), n);
        dm(gS, PG.box, jkD, 0.071, 0.028, 0.014, p.clone().addScaledVector(n, 0.007).addScaledVector(UPY, 0.04), n);
        }
        dm(gS, PG.cyl8, btn, 0.0058, 0.004, 0.0058, p.clone().addScaledVector(n, 0.015).addScaledVector(UPY, 0.038), n).rotateX(Math.PI / 2);
        if (!i && J.near) { dm(gS, bowed(0.052, 0.04, 0.003), patchD, 1, 1, 1, p.clone().addScaledVector(n, 0.0095).addScaledVector(UPY, -0.006), n); dm(gS, bowed(0.045, 0.033, 0.004), patch, 1, 1, 1, p.clone().addScaledVector(n, 0.0105).addScaledVector(UPY, -0.006), n); } else if (!i) { dm(gS, GE.plate, patchD, 0.052, 0.04, 0.003, p.clone().addScaledVector(n, 0.0095).addScaledVector(UPY, -0.006), n); dm(gS, GE.plate, patch, 0.045, 0.033, 0.004, p.clone().addScaledVector(n, 0.0105).addScaledVector(UPY, -0.006), n); dm(gS, GE.plate, patchD, 0.03, 0.006, 0.005, p.clone().addScaledVector(n, 0.011).addScaledVector(UPY, -0.006), n); }
        if (!J.near) dr(gS, GE.seam, thr, 0.053, 0.058, 0.2, 0, -0.012, 0, Math.PI / 2);
        const gE = grp(a.el);
        dm(gE, PG.box, jkD, 0.064, 0.1, 0.008, V3(0, -0.035, -0.058), V3(0, -0.1, -1), UPY);
        dm(gE, GE.seam, thr, 0.03, 0.046, 0.25, V3(0, -0.035, -0.063), V3(0, -0.1, -1), UPY);
        dr(gE, GE.ring, jkD, 0.053, 0.055, 0.14, 0, -0.262, 0, Math.PI / 2);
        dm(gE, GE.plate, jkD, 0.016, 0.042, 0.006, V3(s * 0.053, -0.245, 0.0), V3(s, 0, 0), UPY);
        dm(gE, PG.cyl8, btn, 0.005, 0.004, 0.005, V3(s * 0.058, -0.232, 0.0), V3(s, 0, 0), UPY).rotateX(Math.PI / 2);
        dr(gE, GE.cuff, leaD, 0.05, 0.05, 0.051, 0, -0.272, 0, Math.PI);
        dr(gE, GE.ring, lea, 0.045, 0.047, 0.12, 0, -0.285, 0, Math.PI / 2);
      });
      // ---- trousers: cargo pockets, an outer seam, bloused over the boots; knee pads strapped on; laced boots with their soles
      L.forEach((l, i) => {
        const s = i ? 1 : -1;
        add(l.hip, PG.sph, tr, 0.096, 0.07, 0.1, 0, -0.03, 0.004); add(l.hip, PG.sph, tr, 0.09, 0.252, 0.096, 0, -0.2, 0.006);
        add(l.kn, PG.sph, tr, 0.07, 0.078, 0.076, 0, -0.015, 0.002); add(l.kn, PG.sph, tr, 0.066, 0.14, 0.072, 0, -0.15, -0.006);
        const gL = grp(l.hip), n = V3(s, 0.02, 0.05).normalize(), p = V3(s * 0.0905, -0.215, 0.012);
        dm(gL, PG.box, tr, 0.1, 0.12, 0.016, p.clone().addScaledVector(n, 0.006), n);
        dm(gL, PG.box, jkD, 0.106, 0.034, 0.02, p.clone().addScaledVector(n, 0.009).addScaledVector(UPY, 0.056), n);
        for (const dz of [-0.028, 0.028]) dm(gL, PG.cyl8, btn, 0.0055, 0.004, 0.0055, p.clone().addScaledVector(n, 0.02).addScaledVector(UPY, 0.052), n).translateX(dz).rotateX(Math.PI / 2);
        const tx = (y) => Math.max(0.096 * Math.sqrt(Math.max(0, 1 - ((y + 0.03) / 0.07) ** 2)), 0.09 * Math.sqrt(Math.max(0, 1 - ((y + 0.2) / 0.252) ** 2))) + 0.001;
        for (let y = -0.02; y > -0.4; y -= 0.05) { if (y < -0.15 && y > -0.29) continue; seg(gL, GE.plate, thr, V3(s * tx(y), y, 0.004), V3(s * tx(y - 0.05), y - 0.05, 0.004), 0.003, 0.004, [s, 0, 0]); }
        const gK = grp(l.kn);
        dr(gK, GE.ring, tr, 0.07, 0.075, 0.3, 0, -0.228, -0.004, Math.PI / 2);
        dr(gK, GE.ring, tr, 0.067, 0.072, 0.18, 0, -0.248, -0.004, Math.PI / 2 + 0.1);
        dr(gK, PG.sph, rub, 0.058, 0.07, 0.03, 0, -0.012, 0.07);
        dr(gK, PG.sph, blk, 0.039, 0.048, 0.019, 0, -0.012, 0.088);
        for (const [y, R] of [[0.035, 0.064], [-0.06, 0.062]]) dr(gK, GE.ring, webD, R, R * 1.06, 0.13, 0, y, 0.0, Math.PI / 2);
        dr(gK, PG.cyl8, leaD, 0.066, 0.16, 0.071, 0, -0.33, 0.002);
        dr(gK, GE.tube, lea, 0.069, 0.02, 0.074, 0, -0.255, 0.002);
        dr(gK, GE.plate, leaD, 0.03, 0.16, 0.006, 0, -0.33, 0.071);
        for (let k = 0; k < 5; k++) { const y = -0.27 - k * 0.028; for (const r of [-0.55, 0.55]) dr(gK, GE.plate, blk, 0.04, 0.0035, 0.004, 0, y, 0.074, 0, 0, r); }
        dr(gK, PG.rbox, blk, 0.098, 0.018, 0.218, 0, -0.452, 0.056);
        dr(gK, PG.box, blk, 0.092, 0.03, 0.075, 0, -0.447, -0.038);
        dr(gK, GE.plate, rub, 0.1, 0.006, 0.222, 0, -0.441, 0.056);
      });
      T.done(wearOf('soldier', { mot: 0.14, fade: 0.28, mud: 0.5, knee: 0.4, grime: 0.12 }));
    }

    // ---- the assault: a faded red bandana knotted behind with goggles pushed up on it, a dark scarf at the throat, a charcoal shirt
    // with its sleeves rolled above the elbow, an open oxblood vest with two double magazine pouches, a bandolier of shotgun shells
    // from the left shoulder to the right hip, a leather belt with a big buckle and a pouch behind, a hatchet hung head up at the left
    // hip, a red cloth tied round the left arm, a watch on the left wrist; dark trousers, one knee patched, bloused into laced boots
    function assault(J, K) {
      const T = kit(J, K, 'assault'), { PG, GE, mt, grp, dm, alY, dr, seg, shell, strip, add } = T;
      const H = J.head, Ch = J.chest, B = J.body, A = J.arms, L = J.legs;
      const sh = mt('tc', 0x2f2e2a, 'cloth'), shD = mt('tc', 0x252421, 'cloth'), vest = mt('tc', 0x4e231d, 'cloth', 12), vestD = mt('tc', 0x34170f, 'cloth', 12);
      const band = mt('tc', 0x5c2c24, 'cloth', 22), scarf = mt('tc', 0x34302a, 'cloth', 18), tr = mt('tc', 0x35322b, 'cloth'), trD = mt('tc', 0x2a2823, 'cloth'), trP = mt('tc', 0x47433a, 'cloth', 20), pch = mt('tc', 0x3d3a2c, 'cloth', 14);
      const lea = mt('matte', 0x3a2a1e, 'leather'), leaD = mt('matte', 0x241a13, 'leather'), wood = mt('matte', 0x3a2c21, 'leather'), thr = mt('matte', 0x1c1a16, 'web');
      const hull = mt('matte', 0x46261f, 'rubber'), rub = mt('matte', 0x22211e, 'rubber'), blk = mt('matte', 0x141412, 'rubber');
      const brass = mt('metal', 0x5a4a30, 'metal'), stl = mt('metal', 0x454744, 'metal'), dstl = mt('metal', 0x2a2c2c, 'metal'), edge = mt('metal', 0x77786f, 'metal'), lens = mt('metal', 0x231f18, 'lens');
      const skn = mt('skin', 0xffffff, 'arm');
      // ---- the head: the bandana over the skull, the goggles pushed up on it
      const gH = grp(H), man = MEN.inHead('assault'); T.hideSuit();
      const bg = carve('bandana:assault', bandanaFn(), [-0.11, 0.0, -0.17], [0.11, 0.27, 0.11], 0.0055, (x, y, z) => man(x, y, z) < -0.002);
      if (bg) { const o = new THREE.Mesh(bg, band); o.castShadow = true; o.frustumCulled = false; gH.add(o); }
      const ex = 0.0945, ey = 0.1155, ez = 0.1155, onB = (x, y) => { const q = 1 - (x / ex) ** 2 - ((y - 0.142) / ey) ** 2, p = V3(x, y, -0.014 + ez * Math.sqrt(Math.max(0, q))); return { p, n: V3(x / (ex * ex), (y - 0.142) / (ey * ey), (p.z + 0.014) / (ez * ez)).normalize() }; };
      for (const s of [-1, 1]) {
        const { p, n } = onB(s * 0.036, 0.19);
        alY(gH, cupG(), rub, 0.025, 0.018, 0.025, p.clone().addScaledVector(n, 0.008), n);
        alY(gH, cupG(), lens, 0.02, 0.004, 0.02, p.clone().addScaledVector(n, 0.0175), n);
        alY(gH, rimG0(), dstl, 0.021, 0.021, 0.021, p.clone().addScaledVector(n, 0.0175 + 0.0015), n);
      }
      { const { p, n } = onB(0, 0.192); dm(gH, GE.plate, rub, 0.022, 0.008, 0.01, p.addScaledVector(n, 0.008), n); }
      dr(gH, GE.ring, rub, 0.089, 0.108, 0.12, 0, 0.19, -0.014, Math.PI / 2);
      if (J.cutNew) { T.done(wearOf('assault', { mot: 0.16, fade: 0.3, mud: 0.45, knee: 0.35, grime: 0.16 })); return; }
      // ---- the scarf at the throat: wound round, a fold hanging in front
      const cut = J.near && J.near.cut('assault');
      if (!cut) {
        add(Ch, PG.sph, scarf, 0.08, 0.036, 0.077, 0, 0.562, -0.006);
        add(Ch, PG.sph, scarf, 0.066, 0.022, 0.062, 0, 0.59, -0.008);
        add(Ch, PG.sph, scarf, 0.046, 0.046, 0.03, 0.012, 0.53, 0.07);
        add(Ch, PG.cone, scarf, 0.034, 0.07, 0.016, 0.018, 0.48, 0.082, 0, 0, Math.PI + 0.12);
      }
      // ---- the shirt: melted from a few masses; its collar open, its placket buttoned
      const E = [[0, 0.335, 0.004, 0.198, 0.2, 0.134], [0, 0.13, 0.008, 0.18, 0.19, 0.122], [0, 0.488, -0.008, 0.166, 0.075, 0.108], [-0.2, 0.455, 0, 0.065, 0.058, 0.08], [0.2, 0.455, 0, 0.065, 0.058, 0.08]];
      if (!cut) for (const e of E.slice(0, 3)) add(Ch, PG.sph, sh, e[3], e[4], e[5], e[0], e[1], e[2]);
      if (!cut) for (const s of [-1, 1]) { add(Ch, PG.sph, sh, 0.12, 0.046, 0.085, s * 0.13, 0.5, -0.006, 0, 0, -s * 0.3); add(Ch, PG.sph, sh, 0.058, 0.045, 0.075, s * 0.195, 0.455, 0); }
      const SH = cut ? J.near.coat(J, 'assault') : shell(E), SV = cut ? SH.over(0.011) : shell(E.map((e) => [e[0], e[1], e[2], e[3] + 0.011, e[4] + 0.011, e[5] + 0.011])), gC = grp(Ch);
      if (!cut) dr(gC, GE.cuff, shD, 0.08, 0.03, 0.076, 0, 0.55, -0.006);
      { const pl = []; for (let y = 0.42; y >= 0.02; y -= 0.08) pl.push(SH.front(0, y)); if (!cut) strip(gC, shD, pl, 0.026, 0.004, 0.002);
        for (const y of [0.38, 0.28, 0.18]) { const q = SH.front(0, y); dm(gC, PG.cyl8, blk, 0.0055, 0.004, 0.0055, q.p.clone().addScaledVector(q.n, 0.005), q.n).rotateX(Math.PI / 2); } }
      // ---- the vest: oxblood canvas, open down the front to a V at the neck, its armholes cut deep, bound at its edges
      const thg = (y) => Math.atan2(0.03 + 0.045 * ss(0.33, 0.52, y), 0.13), vAt = (th, y) => SV.round(th, y).p;
      if (!cut) {
      const vg = GC['vest:assault'] || (GC['vest:assault'] = T.sheets([
        [40, 8, (u, v) => { const y = 0.03 + v * 0.31, g = thg(y); return vAt(g + u * (Math.PI * 2 - 2 * g), y); }],
        [9, 6, (u, v) => { const y = 0.34 + v * 0.16, g = thg(y), a = 0.95 - 0.05 * v; return vAt(g + u * (a - g), y); }],
        [9, 6, (u, v) => { const y = 0.34 + v * 0.16, g = thg(y), a = 0.95 - 0.05 * v; return vAt(-a + u * (a - g), y); }],
        [14, 6, (u, v) => { const y = 0.34 + v * 0.16, a = 2.25 + 0.07 * v; return vAt(a + u * (Math.PI * 2 - 2 * a), y); }],
      ]));
      { const o = new THREE.Mesh(vg, vest); o.castShadow = true; o.frustumCulled = false; gC.add(o); }
      for (const s of [-1, 1]) {
        const pts = []; for (let k = 0; k <= 10; k++) pts.push(SV.loop(V3(s * 0.1, 0.47, 0), UPY, V3(0, 0, 1), k / 10 * Math.PI)); strip(gC, vest, pts, J.near ? 0.05 : 0.062, J.near ? 0.008 : 0.005, J.near ? 0.013 : 0.003);
        const ed = []; for (let y = 0.03; y <= 0.51; y += 0.06) ed.push(SV.round(s * thg(y), y)); strip(gC, vestD, ed, 0.014, 0.005, 0.0015, thr);
      }
      { const pts = []; for (let k = 0; k <= 24; k++) { const g = thg(0.03); pts.push(SV.round(g + k / 24 * (Math.PI * 2 - 2 * g), 0.036)); } strip(gC, vestD, pts, 0.014, 0.005, 0.0015); }
      }
      // two double magazine pouches on the left breast, the magazines' ends showing; a pocket low on the right
      for (const x of [-0.062, -0.132]) {
        const q = SV.front(x, 0.17), c = q.p.clone().addScaledVector(q.n, 0.02);
        dm(gC, PG.rbox, pch, 0.066, 0.1, 0.034, c, q.n);
        for (const dx of [-0.015, 0.015]) dm(gC, PG.box, dstl, 0.022, 0.03, 0.011, c.clone().addScaledVector(UPY, 0.058), q.n).translateX(dx);
        dm(gC, GE.plate, lea, 0.07, 0.016, 0.038, c.clone().addScaledVector(UPY, 0.03), q.n);
        dm(gC, GE.plate, thr, 0.064, 0.0025, 0.036, c.clone().addScaledVector(UPY, -0.035), q.n);
      }
      { const q = SV.front(0.1, 0.09); dm(gC, PG.box, vest, 0.075, 0.07, 0.01, q.p.clone().addScaledVector(q.n, 0.004), q.n); dm(gC, PG.box, vestD, 0.08, 0.024, 0.014, q.p.clone().addScaledVector(q.n, 0.007).addScaledVector(UPY, 0.034), q.n); }
      // ---- the bandolier: leather from the left shoulder to the right hip, shotgun shells in loops across the front
      const bAt = (ph) => SV.loop(V3(0.02, 0.28, 0), V3(-0.33, 0.51, 0).normalize(), V3(0, 0, 1), ph);
      { const pts = []; for (let k = 0; k <= 36; k++) pts.push(bAt(k / 36 * Math.PI * 2)); strip(gC, lea, pts, 0.046, 0.006, 0.006); }
      for (let ph = -0.78; ph <= 0.87; ph += 0.13) {
        const a = bAt(ph), n = a.n, dd = bAt(ph + 0.01).p.sub(bAt(ph - 0.01).p).normalize(), ax = V3(0, 0, 0).crossVectors(n, dd).normalize(); if (ax.y < 0) ax.negate();
        const g = new THREE.Group(); g.position.copy(a.p).addScaledVector(n, 0.02); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 0, 0).crossVectors(ax, n).normalize(), ax, n)); gC.add(g);
        dr(g, GE.c10, hull, 0.0105, 0.046, 0.0105, 0, 0.004, 0);
        dr(g, GE.c10, brass, 0.0112, 0.012, 0.0112, 0, -0.024, 0);
        dr(g, GE.plate, leaD, 0.026, 0.02, 0.016, 0, -0.002, -0.006);
      }
      // ---- the belt: leather, a big iron buckle; a pouch behind
      { const pts = []; for (let k = 0; k <= 24; k++) pts.push(SH.round(k / 24 * Math.PI * 2, 0.0)); strip(gC, lea, pts, 0.044, 0.007, 0.006);
        const q = SH.front(0, 0.0), c = q.p.clone().addScaledVector(q.n, 0.013);
        for (const [dx, dy, w, h] of [[0, 0.026, 0.07, 0.008], [0, -0.026, 0.07, 0.008], [-0.031, 0, 0.008, 0.06], [0.031, 0, 0.008, 0.06]]) dm(gC, GE.plate, stl, w, h, 0.007, c, q.n).translateX(dx).translateY(dy);
        dm(gC, GE.plate, dstl, 0.006, 0.05, 0.006, c, q.n).translateX(0.004);
        dm(gC, GE.plate, leaD, 0.056, 0.046, 0.004, c, q.n).translateZ(-0.003);
        const b = SH.round(Math.PI, 0.0), bp = b.p.clone().addScaledVector(b.n, 0.03).addScaledVector(UPY, -0.015);
        dm(gC, PG.rbox, lea, 0.13, 0.075, 0.05, bp, b.n); dm(gC, PG.box, leaD, 0.134, 0.03, 0.056, bp.clone().addScaledVector(UPY, 0.032), b.n);
        dm(gC, PG.cyl8, stl, 0.006, 0.004, 0.006, bp.clone().addScaledVector(b.n, 0.03).addScaledVector(UPY, 0.024), b.n).rotateX(Math.PI / 2); }
      // ---- the hatchet hung head up at the left hip, through a leather frog on the belt; its bit turned back
      const gB = grp(B);
      { const q = SH.round(-1.85, 0.0), p = q.p.clone().addScaledVector(q.n, 0.068); p.y += 0.12;
        const z = V3(q.n.x, 0, q.n.z).normalize(), x = V3(0, 0, 0).crossVectors(UPY, z).normalize();
        const g = new THREE.Group(); g.position.copy(p); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, UPY.clone(), z)); g.rotateZ(0.1); g.rotateX(-0.1); gB.add(g);
        dr(g, PG.cyl8, wood, 0.0115, 0.38, 0.0105, 0, -0.18, 0);
        dr(g, PG.cyl8, leaD, 0.0135, 0.1, 0.0125, 0, -0.32, 0);
        for (let k = 0; k < 4; k++) dr(g, GE.plate, thr, 0.028, 0.003, 0.028, 0, -0.28 - k * 0.025, 0, 0, 0, 0.3);
        dr(g, PG.box, dstl, 0.06, 0.04, 0.016, -0.012, -0.012, 0);
        dr(g, PG.box, dstl, 0.04, 0.072, 0.01, -0.058, -0.014, 0);
        dr(g, GE.plate, edge, 0.005, 0.074, 0.007, -0.08, -0.014, 0);
        dr(g, PG.box, dstl, 0.02, 0.032, 0.02, 0.026, -0.012, 0);
        dr(g, GE.tube, leaD, 0.018, 0.028, 0.018, 0, -0.058, 0);
        dr(g, GE.plate, leaD, 0.028, 0.08, 0.006, 0, -0.02, -0.024); }
      add(B, PG.sph, tr, 0.176, 0.15, 0.128, 0, -0.04, 0.004);
      // ---- sleeves rolled above the elbow, the bare arm below; a red cloth tied round the left arm, a watch on the left wrist
      A.forEach((a, i) => {
        if (cut) { if (!i) { const gE = grp(a.el); dr(gE, GE.tube, leaD, 0.03, 0.017, 0.035, 0, -0.228, 0); alY(gE, PG.cyl8, stl, 0.014, 0.006, 0.014, V3(-0.033, -0.228, 0), V3(-1, 0, 0)); alY(gE, PG.cyl8, lens, 0.0112, 0.002, 0.0112, V3(-0.0367, -0.228, 0), V3(-1, 0, 0)); } return; }
        add(a.sh, PG.sph, sh, 0.064, 0.085, 0.068, 0, -0.068, 0); add(a.sh, PG.sph, sh, 0.057, 0.08, 0.06, 0, -0.13, 0.002);
        add(a.sh, PG.sph, sh, 0.066, 0.024, 0.069, 0, -0.195, 0.002);
        // the bare arm: the upper arm and its biceps; the elbow and its point behind; the forearm, full below the elbow and narrowing
        // to a flat wrist (wider front to back, the palm turned in), the knob of its bone on the little finger's side
        add(a.sh, PG.sph, skn, 0.044, 0.08, 0.046, 0, -0.255, 0.002); add(a.sh, PG.sph, skn, 0.03, 0.055, 0.026, 0, -0.245, 0.02);
        add(a.el, PG.sph, skn, 0.04, 0.045, 0.042, 0, -0.01, 0); add(a.el, PG.sph, skn, 0.018, 0.022, 0.016, 0, -0.012, -0.034);
        add(a.el, PG.sph, skn, 0.044, 0.085, 0.041, 0, -0.08, 0.004); add(a.el, PG.sph, skn, 0.027, 0.09, 0.032, 0, -0.175, 0);
        add(a.el, PG.cyl8, skn, 0.022, 0.05, 0.028, 0, -0.245, 0); add(a.el, PG.sph, skn, 0.008, 0.008, 0.008, 0, -0.238, -0.026);
        const gS = grp(a.sh);
        if (!J.near) dr(gS, GE.seam, thr, 0.05, 0.054, 0.2, 0, -0.012, 0, Math.PI / 2);
        dr(gS, GE.seam, thr, 0.067, 0.07, 0.25, 0, -0.183, 0.002, Math.PI / 2);
        if (!i) { dr(gS, GE.tube, band, 0.062, 0.036, 0.065, 0, -0.12, 0.002);
          dm(gS, PG.sph, band, 0.014, 0.012, 0.01, V3(-0.064, -0.118, 0.008), V3(-1, 0, 0.1));
          for (const r of [0.35, -0.2]) dm(gS, GE.plate, band, 0.014, 0.05, 0.004, V3(-0.067, -0.14, 0.006), V3(-1, 0, 0.1), V3(r, -1, 0)).translateY(-0.012);
          const gE = grp(a.el);
          dr(gE, GE.tube, leaD, 0.026, 0.016, 0.032, 0, -0.234, 0);
          alY(gE, PG.cyl8, stl, 0.013, 0.006, 0.013, V3(-0.029, -0.234, 0), V3(-1, 0, 0));
          alY(gE, PG.cyl8, lens, 0.0105, 0.002, 0.0105, V3(-0.0325, -0.234, 0), V3(-1, 0, 0)); }
      });
      // ---- trousers: dark, the left knee patched, a cargo pocket on the right thigh, an outer seam; bloused into laced boots
      L.forEach((l, i) => {
        const s = i ? 1 : -1;
        add(l.hip, PG.sph, tr, 0.094, 0.07, 0.098, 0, -0.03, 0.004); add(l.hip, PG.sph, tr, 0.088, 0.25, 0.094, 0, -0.2, 0.006);
        add(l.kn, PG.sph, tr, 0.068, 0.078, 0.074, 0, -0.015, 0.002); add(l.kn, PG.sph, tr, 0.064, 0.14, 0.07, 0, -0.15, -0.006);
        const gL = grp(l.hip), gK = grp(l.kn);
        const tx = (y) => Math.max(0.094 * Math.sqrt(Math.max(0, 1 - ((y + 0.03) / 0.07) ** 2)), 0.088 * Math.sqrt(Math.max(0, 1 - ((y + 0.2) / 0.25) ** 2))) + 0.001;
        for (let y = -0.02; y > -0.33; y -= 0.075) { if (i && y < -0.12 && y > -0.3) continue; seg(gL, GE.plate, thr, V3(s * tx(y), y, 0.004), V3(s * tx(y - 0.075), y - 0.075, 0.004), 0.003, 0.004, [s, 0, 0]); }
        if (i) { const n = V3(1, 0.02, 0.05).normalize(), p = V3(0.0885, -0.21, 0.012);
          dm(gL, PG.box, tr, 0.092, 0.112, 0.016, p.clone().addScaledVector(n, 0.006), n);
          dm(gL, PG.box, trD, 0.098, 0.032, 0.02, p.clone().addScaledVector(n, 0.009).addScaledVector(UPY, 0.054), n); }
        else { const n = V3(0, 0.05, 1).normalize(), p = V3(0, -0.02, 0.074);
          dm(gK, PG.box, trP, 0.072, 0.086, 0.006, p, n);
          for (const [dx, dy, w, h] of [[0, 0.041, 0.07, 0.0025], [0, -0.041, 0.07, 0.0025], [-0.034, 0, 0.0025, 0.084], [0.034, 0, 0.0025, 0.084]]) dm(gK, GE.plate, thr, w, h, 0.008, p, n).translateX(dx).translateY(dy); }
        dr(gK, GE.ring, tr, 0.068, 0.072, 0.3, 0, -0.232, -0.004, Math.PI / 2);
        dr(gK, PG.cyl8, leaD, 0.063, 0.15, 0.068, 0, -0.335, 0.002);
        dr(gK, GE.tube, lea, 0.066, 0.018, 0.071, 0, -0.262, 0.002);
        dr(gK, GE.plate, leaD, 0.028, 0.15, 0.006, 0, -0.335, 0.068);
        for (let k = 0; k < 5; k++) { const y = -0.275 - k * 0.026; for (const r of [-0.55, 0.55]) dr(gK, GE.plate, blk, 0.038, 0.0035, 0.004, 0, y, 0.071, 0, 0, r); }
        dr(gK, PG.rbox, blk, 0.096, 0.018, 0.215, 0, -0.452, 0.056);
        dr(gK, PG.box, blk, 0.09, 0.03, 0.072, 0, -0.447, -0.038);
      });
      T.done(wearOf('assault', { mot: 0.16, fade: 0.3, mud: 0.45, knee: 0.35, grime: 0.16 }));
    }

    return { soldier, assault, bandanaFn, carve, kit, wearOf, GC, MG };
  })();
  AV.KA = KA;
  // (what the armour worn over the clothes is shaped and dressed with: armorlook.js)
  // ==== the build of each class. The figure's joints, its clothes and the armour are all laid out on one broad common frame (shoulders
  // 0.5 m apart); a man of his height is half a head narrower on each side. So what each bone carries, once it is on, is drawn in to
  // the man in it: the trunk by its height - its breadth, its depth, the shoulders falling from the neck - and each limb about its own
  // bone. The shapes drawn in are kept and shared as the ones they are made from ====
  // at: the shoulder's joint in the chest's frame. The rest: rows of [height in the bone's frame, breadth, depth], what the shape is
  // drawn in by there; C: the trunk, chest and pelvis in one (height over the pelvis; B: the pelvis by itself); fall: how much lower the shoulder's point comes to
  // lie, round: and how much its corner is rounded off (the neck and a collar, near the middle, stay as they are). A limb is filled out where it was pinched, at its joints, and
  // only so far as its own thickness: what is strapped on outside stays. H: what is worn on the head (never an armour's
  // helm). own: his clothes are cut to him already, only the armour and the suit under it are drawn in.
  // seat: nothing hangs over his trousers' seat (its shading is made one with the thighs').
  // under: how much closer the suit's own shoulder lies under a sleeve cut close
  const LIMBS = { S: [[0.08, 0.84, 0.84], [-0.05, 0.86, 0.84], [-0.17, 0.86, 0.87], [-0.24, 0.98, 0.98], [-0.3, 1.2, 1.16]], E: [[0.04, 1.12, 1.12], [-0.02, 1.02, 1.02], [-0.1, 0.92, 0.94], [-0.2, 0.93, 0.95], [-0.3, 1, 1]],
    T: [[0.05, 1.2, 1.4], [0, 1.14, 1.3], [-0.07, 1.03, 1.12], [-0.14, 0.96, 0.99], [-0.25, 0.93, 0.94], [-0.34, 1.02, 1], [-0.44, 1.25, 1.2]], K: [[0.04, 1.18, 1.12], [-0.02, 1.08, 1.05], [-0.12, 0.97, 0.97], [-0.24, 0.98, 0.98], [-0.32, 1, 1]] };
  const TRUNK = [[-0.32, 1, 1], [-0.17, 0.86, 0.84], [-0.08, 0.93, 0.92], [0.06, 0.92, 0.9], [0.2, 0.86, 0.87], [0.36, 0.84, 0.86], [0.48, 0.8, 0.85], [0.6, 0.77, 0.86], [0.7, 0.94, 1]];
  // (what hangs behind him - a pack, a sword - keeps its own shape: gear(v) moves a point of it and says so)
  const alongOf = (P, Q, r, dz) => { const d = [0, 1, 2].map((c) => Q[c] - P[c]), l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]; return (v) => { const x = v.x - P[0], y = v.y - P[1], z = v.z - P[2], t = Math.min(1, Math.max(0, (x * d[0] + y * d[1] + z * d[2]) / l2)); if (Math.hypot(x - d[0] * t, y - d[1] * t, z - d[2] * t) > r) return false; v.z += dz; return true; }; };
  const SHAPE = (AV.SHAPE = {
    soldier: { at: [0.192, 0.462], seat: true, C: TRUNK, fall: 0.035, round: 0.012, gear: (v) => { if (v.z > -0.143 || v.y < 0.12) return false; v.x *= 0.84; v.z += 0.024; return true; } },
    assault: { at: [0.194, 0.462], seat: true, C: [[-0.32, 1, 1], [-0.17, 0.68, 0.58], [-0.08, 0.88, 0.76], [0.06, 0.88, 0.84], [0.2, 0.83, 0.77], [0.36, 0.84, 0.8], [0.48, 0.81, 0.83], [0.6, 0.78, 0.86], [0.7, 0.94, 1]], fall: 0.035, round: 0.012, T: [[0.05, 1.12, 1.2], [0, 1.1, 1.16], [-0.07, 1.03, 1.07], [-0.14, 0.97, 0.99], [-0.25, 0.93, 0.94], [-0.34, 1.02, 1], [-0.44, 1.25, 1.2]] },
    sniper: { at: [0.182, 0.45], seat: true, round: 0.01, C: [[-0.7, 0.86, 1], [-0.32, 0.88, 1], [-0.17, 0.84, 0.75], [-0.08, 0.89, 0.83], [0.06, 0.88, 0.88], [0.2, 0.83, 0.86], [0.36, 0.77, 0.88], [0.48, 0.74, 0.92], [0.6, 0.73, 0.92], [0.7, 0.92, 1]], fall: 0.04, S: [[0.08, 0.7, 0.72], [-0.06, 0.78, 0.76], [-0.17, 0.84, 0.86], [-0.24, 0.97, 0.97], [-0.3, 1.2, 1.16]] },
    blade: { at: [0.186, 0.452], C: [[-0.4, 1.07, 1.12], [-0.2, 0.97, 1.07], [0.06, 0.8, 0.93], [0.3, 0.8, 0.9], [0.48, 0.76, 0.88], [0.6, 0.74, 0.88], [0.7, 0.86, 1]], fall: 0.045, B: [[-0.4, 0.8, 0.86], [-0.2, 0.76, 0.84], [0.06, 0.75, 0.86], [0.3, 0.8, 0.9]], gear: alongOf([0.19, 0.77, -0.165], [-0.27, -0.17, -0.225], 0.042, 0.014), S: [[0.08, 0.8, 0.8], [-0.34, 0.86, 0.86]], E: [[0.06, 0.86, 0.86], [-0.3, 0.88, 0.88]], T: [[0, 0.76, 0.72], [-0.2, 0.79, 0.74], [-0.32, 0.88, 0.86], [-0.46, 0.92, 0.95]], K: [[0.05, 0.92, 0.95], [-0.4, 0.94, 0.96]] },
    heavy: { at: [0.2, 0.466], C: [[-0.7, 0.9, 0.96], [-0.2, 0.92, 0.95], [0.06, 0.86, 0.86], [0.3, 0.84, 0.84], [0.48, 0.82, 0.84], [0.6, 0.82, 0.86], [0.7, 0.9, 0.94]], fall: 0.02, S: [[0.1, 0.7, 0.74], [-0.1, 0.7, 0.74], [-0.22, 0.76, 0.8], [-0.3, 0.88, 0.9]], E: [[0.06, 0.88, 0.9], [-0.3, 0.92, 0.94]], T: [[0, 0.88, 0.9], [-0.43, 0.94, 0.95]], K: [[0.05, 0.96, 0.98], [-0.4, 0.96, 0.98]], H: [[-0.05, 0.9, 0.9], [0.3, 0.88, 0.88]] },
    mage: { at: [0.172, 0.44], C: [[-1, 0.92, 0.95], [-0.32, 0.88, 0.94], [0.06, 0.85, 0.92], [0.2, 0.82, 0.9], [0.36, 0.74, 0.88], [0.48, 0.7, 0.88], [0.6, 0.7, 0.88], [0.7, 0.88, 1]], fall: 0.065, round: 0.02, S: [[0.1, 0.16, 0.18], [0.03, 0.38, 0.38], [-0.03, 0.64, 0.64], [-0.15, 0.81, 0.83], [-0.3, 0.84, 0.86]], E: [[0.06, 0.6, 0.62], [-0.02, 0.74, 0.76], [-0.1, 0.83, 0.87], [-0.3, 0.84, 0.88]], H: [[-0.1, 0.9, 0.94], [0.3, 0.88, 0.94]] },
    grenadier: { at: [0.196, 0.455], C: [[-0.32, 0.92, 1], [-0.1, 0.89, 0.94], [0.06, 0.83, 0.82], [0.2, 0.83, 0.81], [0.36, 0.83, 0.82], [0.48, 0.79, 0.83], [0.6, 0.78, 0.85], [0.7, 0.92, 1]], fall: 0.05, round: 0.035, under: 0.86, T: [[0.05, 0.84, 0.8], [0, 0.85, 0.81], [-0.14, 0.9, 0.86], [-0.25, 0.93, 0.92], [-0.34, 1.02, 1], [-0.44, 1.25, 1.2]], S: [[0.08, 0.76, 0.78], [-0.05, 0.78, 0.78], [-0.17, 0.78, 0.8], [-0.24, 0.94, 0.94], [-0.3, 1.2, 1.2]] },
    priest: { at: [0.182, 0.462], C: TRUNK, fall: 0.03, own: true },
  });
  const NOHIP = new THREE.Vector3(), SHAPED = new WeakMap(), SHV = [0, 1, 2, 3].map(() => new THREE.Vector3());
  // the way a class's bone (its part, a letter) draws in a point of its frame: a function on a vector, null where nothing is
  function shapeFn(q, part) {
    const fns = q.fn || (q.fn = {}); if (fns[part] !== undefined) return fns[part];
    // (over a coat cut close already, a cape comes in only part of the way)
    if (part === 'D') { const f = shapeFn(q, 'C'), s = new THREE.Vector3(); return (fns.D = (v) => { s.copy(v); f(v); v.lerp(s, 0.25); }); }
    // (a leg of the suit under armour: closer, or it shows through the plates)
    if (part === 'Tu' || part === 'Ku') { const f = shapeFn(q, part[0]); return (fns[part] = (v) => { f(v); v.x *= 0.9; v.z *= 0.9; }); }
    if (part === 'U') { const f = shapeFn(q, 'S'); return (fns.U = (v) => { f(v); const k = q.under + (1 - q.under) * ksm(-0.12, -0.2, v.y); v.x *= k; v.z *= k; if (v.y > 0) v.y *= k; }); }
    // (the crown of the head, hair and all, kept inside a helm's: they were made on one common head)
    if (part === 'P') { const M = MEN.of(q.id), rx = M.sw - 0.001, ry = 0.2385 / M.gs[1] - 0.15, rz = M.sd - 0.004; return (fns.P = (v) => { const x = v.x / rx, y = (v.y - 0.15) / ry, z = (v.z + 0.012) / rz, k = Math.hypot(x, y, z); if (k <= 1 || v.y < 0.165) return; const t = 1 + (1 / k - 1) * ksm(0.165, 0.186, v.y); v.x *= t; v.y = 0.15 + (v.y - 0.15) * t; v.z = -0.012 + (v.z + 0.012) * t; }); }
    const T = part === 'C' || part === 'B' ? (part === 'B' && q.B) || q.C : q[part] || LIMBS[part]; if (!T || (part === 'H' && !q.H)) return (fns[part] = null);
    // (its rows read off a table a centimetre fine, smoothly)
    const up = T[0][0] < T[T.length - 1][0], R = up ? T : T.slice().reverse(), y0 = R[0][0], n = Math.ceil((R[R.length - 1][0] - y0) * 100) + 1, A = new Float32Array(n * 2 + 2);
    const sl = (i, c) => { const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)]; return (b[c] - a[c]) / (b[0] - a[0]); };
    for (let k = 0; k < n; k++) { const y = y0 + k / 100; let i = 0; while (i < R.length - 2 && y > R[i + 1][0]) i++; const a = R[i], b = R[i + 1], h = b[0] - a[0], t = Math.min(1, (y - a[0]) / h), t2 = t * t, t3 = t2 * t; for (const c of [1, 2]) A[k * 2 + c - 1] = (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * sl(i, c) + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * h * sl(i + 1, c); }
    A[n * 2] = A[n * 2 - 2]; A[n * 2 + 1] = A[n * 2 - 1];
    const at = (y, c) => { const f = Math.min(n - 1, Math.max(0, (y - y0) * 100)), i = f | 0; return A[i * 2 + c] + (A[i * 2 + 2 + c] - A[i * 2 + c]) * (f - i); };
    if (part !== 'C' && part !== 'B') return (fns[part] = (v) => { const y = v.y, kx = at(y, 0), kz = at(y, 1), m = kx > 1 || kz > 1 ? 1 - ksm(0.05, 0.095, Math.hypot(v.x, v.z)) : 0; v.x *= kx > 1 ? 1 + (kx - 1) * m : kx; v.z *= kz > 1 ? 1 + (kz - 1) * m : kz; });
    const lift = part === 'C' ? 0.12 : 0, fall = q.fall || 0, round = q.round || 0, k0 = 0.045, gear = part === 'C' && q.gear;
    return (fns[part] = (v) => {
      if (gear && gear(v)) return;
      const y = v.y + lift, a = Math.abs(v.x), hi = ksm(0.42, 0.56, y), kx = at(y, 0), m = 1 - hi * (1 - ksm(k0, k0 + 0.09, a));
      v.x *= 1 + (kx - 1) * m; v.z *= at(y, 1); if (hi) v.y -= hi * (fall * ksm(0.05, 0.25, a) + round * ksm(0.17, 0.3, a));
    });
  }
  // a shape drawn in, m4 its place in the bone's frame
  function drawnIn(g0, m4, q, part, hip) {
    let M = SHAPED.get(g0); if (!M) SHAPED.set(g0, (M = new Map()));
    const key = (q.k || '') + q.id + part + (hip ? hip.x.toFixed(2) : '') + '|' + m4.elements.map((e) => e.toFixed(4)).join(); let g = M.get(key); if (g) return g;
    const f = shapeFn(q, part), P = g0.attributes.position, N = g0.attributes.normal, n = P.count, back = m4.clone().invert(), nm = new THREE.Matrix3().getNormalMatrix(m4), nb = new THREE.Matrix3().getNormalMatrix(back), [v, w, d, o] = SHV, h = 0.001, X = new Float32Array(n * 3), Y = N ? new Float32Array(n * 3) : null, E = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m4); w.copy(v); f(w);
      if (Y) {
        // (the normal by the inverse of the turn and stretch at the point: the cross products of where its three ways go)
        for (let c = 0; c < 3; c++) { d.copy(v); d.setComponent(c, d.getComponent(c) + h); f(d); d.sub(w); E[c * 3] = d.x; E[c * 3 + 1] = d.y; E[c * 3 + 2] = d.z; }
        o.fromBufferAttribute(N, i).applyMatrix3(nm); const a = o.x, b = o.y, c = o.z;
        d.set(a * (E[4] * E[8] - E[5] * E[7]) + b * (E[7] * E[2] - E[8] * E[1]) + c * (E[1] * E[5] - E[2] * E[4]), a * (E[5] * E[6] - E[3] * E[8]) + b * (E[8] * E[0] - E[6] * E[2]) + c * (E[2] * E[3] - E[0] * E[5]), a * (E[3] * E[7] - E[4] * E[6]) + b * (E[6] * E[1] - E[7] * E[0]) + c * (E[0] * E[4] - E[1] * E[3]));
        
        // (trousers are one piece of cloth: where the seat goes over into the thighs both are lit as one round shape)
        if (hip) {
          d.normalize(); const x = w.x + hip.x, y = w.y + hip.y, z = w.z, e = Math.hypot(x / 0.175, z / 0.125), k = ksm(1.15, 1, e) * (part === 'B' ? ksm(0.06, -0.04, y) : ksm(-0.32, -0.14, y));
          if (k > 0) { o.set(x / 0.0306, 0, z / 0.0156).normalize(); d.lerp(o, 0.9 * k * ksm(-0.1, 0.4, o.dot(d))); }
        }
        d.applyMatrix3(nb).normalize(); Y[i * 3] = d.x; Y[i * 3 + 1] = d.y; Y[i * 3 + 2] = d.z;
      }
      w.applyMatrix4(back); X[i * 3] = w.x; X[i * 3 + 1] = w.y; X[i * 3 + 2] = w.z;
    }
    g = new THREE.BufferGeometry(); for (const k in g0.attributes) if (k !== 'position' && k !== 'normal') g.setAttribute(k, g0.attributes[k]);
    g.setAttribute('position', new THREE.BufferAttribute(X, 3)); if (Y) g.setAttribute('normal', new THREE.BufferAttribute(Y, 3)); g.setIndex(g0.index); g.groups = g0.groups; g.computeBoundingSphere();
    M.set(key, g); return g;
  }
  // everything on a figure drawn in, last of all; and as it was again, before anything on it is changed (AV.dress, armorlook.js)
  AV.unshape = (J) => { const L = J.shaped; if (!L) return; J.shaped = null; for (let i = L.length; i--;) { const [o, g, s] = L[i]; if (o.geometry === s) o.geometry = g; } };
  // (a class's head as it is under a helm)
  AV.hairDown = (cls, g) => { const q = SHAPE[cls]; if (!q) return g; q.id = cls; return drawnIn(g, new THREE.Matrix4(), q, 'P'); };
  // (and for the people of mercfigs.js, keepfigs.js: q a build of their own)
  AV.shapeFn = shapeFn; AV.drawnIn = drawnIn;
  AV.shape = function (J) {
    AV.unshape(J); const q = (J.cutNew && AV.SHAPE1[J.dressCls]) || SHAPE[J.dressCls]; if (!q || !J.chest) return; q.id = J.dressCls;
    const L = (J.shaped = []), put = new Set(J.dressed || []), cut = J.near && J.near.cut(q.id), legs = !!J.alCode && J.alCode[2] !== '-';
    const parts = [['H', J.head], ['C', J.chest], ['B', J.body]]; for (const a of J.arms) parts.push(['S', a.sh], ['E', a.el], ['N', a.hand]); for (const l of J.legs) parts.push(['T', l.hip], ['K', l.kn]);
    const bones = new Set(parts.map((p) => p[1]));
    for (const [part, bone] of parts) {
      if (!shapeFn(q, part)) continue;
      const go = (o, m4, al, dr) => {
        for (const c of o.children) {
          if (bones.has(c) || c.userData.pack || c === J.gun || c === J.blade || c === J.hold) continue;
          c.updateMatrix(); const m = m4 ? new THREE.Matrix4().multiplyMatrices(m4, c.matrix) : c.matrix.clone(), a = al || !!c.userData.al, d = dr || put.has(c);
          if (c.isMesh && !c.userData.alFit && (!c.isSkinnedMesh || c.userData.cloth) && c.geometry && c.geometry.attributes.position && c.geometry.attributes.position.count && c !== J.coat && !(d && !a && (q.own || (cut && !c.userData.over))) && !(part === 'H' && (a || !d))) { const g = drawnIn(c.geometry, m, q, part === 'S' && q.under && !d && !a ? 'U' : cut && d && !a && part === 'C' ? 'D' : !d && !a && !cut && (part === 'T' || part === 'K') && legs ? part + 'u' : part, q.seat && !a && (part === 'B' ? NOHIP : part === 'T' ? bone.position : null)); L.push([c, c.geometry, g]); c.geometry = g; }
          go(c, m, a, d);
        }
      };
      go(bone, null, false, false);
    }
    const man = J.menOn; if (man && J.alCode && J.alCode[0] !== '-') { const g = AV.hairDown(q.id, man.geometry); L.push([man, man.geometry, g]); man.geometry = g; }
    if (J.afterShape) J.afterShape();
  };
  AV.KC = KC; AV.PAL = PAL;
  AV.B = { sheetB, catB, filterB, rayB, gradB, faceFnB, faceB, eyesB, browsB, EYB, nz, nz2 };
  AV.Men = MEN;
  // (the clothes of classes kept in files of their own: classlook1.js, classlook2.js; AV.SHAPE1: the build under them)
  AV.DRESS = {}; AV.SHAPE1 = {};
  // a class's head carved ahead of its clothes: it is half of what the first dressing takes (warmup.js W.later)
  AV.faceAhead = (cls) => { MEN.game(cls); };
  // (J.afterShape: what is laid anew once the armour is on - classlook2.js)
  AV.dress = function (J, cls) {
    AV.unshape(J); if (G.ArmorLook) G.ArmorLook.strip(J);
    if (J.sootUndo) { try { J.sootUndo(); } catch (e) { /* as it is */ } J.sootUndo = null; }
    for (const o of J.dressed || []) if (o.parent) o.parent.remove(o);
    J.afterFuse = J.afterShape = J.jet = null;
    J.dressed = []; J.orbs = null; J.dressCls = cls; J.cutNew = !!(AV.DRESS[cls] && !(J.near && J.near.cut(cls)));
    if (J.hood) J.hood.visible = true;
    { const q = AV.SHAPE[cls], x = q ? q.at[0] : 0.25; J.arms.forEach((a, i) => a.sh.position.set(i ? x : -x, q ? q.at[1] : 0.48, 0)); }
    J.chest.scale.setScalar(1);
    const PG = G.Props.PG, GE = geo(), C = G.Classes && G.Classes.BY[cls], P = PAL[cls]; if (!C || !P) return;
    const mc = J.mc || (J.mc = {});
    // (kept by name and colour: a figure dressed again as another class must not keep the last class's colours)
    const mat = (k, col, o) => { const kk = k + ':' + col; return mc[kk] || (mc[kk] = new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.85 }, o || {}))); };
    const add = (parent, g, mt, sx, sy, sz, x, y, z, rx, ry, rz) => { const o = new THREE.Mesh((g === PG.box && PG.rbox) || g, mt); o.scale.set(sx, sy, sz); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = true; o.frustumCulled = false; parent.add(o); J.dressed.push(o); return o; };
    // the suit, the gloves and the boots take the class's colours (and the skin is clean again: the grenadier's is sooted)
    if (J.M) { J.M.suit.color.setHex(P.suit); J.M.glove.color.setHex(P.leather); J.M.boot.color.setHex(P.leather); J.M.skin.color.copy(base().skin.color); }
    const main = mat('main', P.main), dark = mat('dark', P.dark), acc = mat('acc', P.accent, { roughness: 0.55 }), lea = mat('lea', P.leather, { roughness: 0.7 });
    const steel = mat('steel', 0x6a6e74, { roughness: 0.55, metalness: 0.8 }), black = mat('black', 0x16130f, { roughness: 0.7 });
    const H = J.head, Ch = J.chest, B = J.body, A = J.arms, L = J.legs;
    switch (J.cutNew ? '' : cls) {
      default: if (AV.DRESS[cls]) {
        // (what is on its head is its class's own dressing, which stops there: J.cutNew)
        const K = { PG, GE, P, mat, add, main, dark, acc, lea, steel, black }, f = HEADGEAR[cls] || { heavy: dressHeavy, mage: dressMage, sniper: dressSniperB, grenadier: dressGrenadier, soldier: KA.soldier, assault: KA.assault }[cls];
        J.hood.visible = false; if (f) f(J, K); AV.DRESS[cls](J, K);
      } break;
      case 'soldier': {
        // an olive field uniform, a covered steel helmet, a chest rig, a pistol belt, a rucksack with a blanket roll (KA.soldier)
        J.hood.visible = false;
        KA.soldier(J, { PG, GE, mat, add });
        break;
      }
      case 'assault': {
        // a faded red bandana with goggles up on it, a charcoal shirt with rolled sleeves, an open oxblood vest, a shotgun-shell
        // bandolier, a hatchet at the hip (KA.assault)
        J.hood.visible = false;
        KA.assault(J, { PG, GE, mat, add });
        break;
      }
      case 'sniper': {
        // a hood of blue wool with a mask and a monocular on the right eye, a cape and a long cloak torn at its hem, a jacket with a
        // bandolier of rifle rounds, a belt with pouches, a knife and the rangefinder's case (dressSniperB)
        dressSniperB(J, { PG, GE, P, mat, add, main, dark, acc, lea, steel, black });
        break;
      }
      case 'blade': {
        // a persimmon haori with the crest over a dark kimono, wide sleeves, a pleated indigo hakama, a white hachimaki, the hair in a
        // whisk, a katana across the back on its sageo, hand guards, straw sandals (dressBladeB)
        dressBladeB(J, { PG, GE, P, mat, add, main, dark, acc, lea, steel, black });
        break;
      }
      case 'heavy': {
        // a closed great helm with a brass cross, a full harness of field-worn plate, a brown tabard belted over it, the shield's guige
        // strap across the chest, a rondel dagger and a pouch, a dark wool cape (dressHeavy)
        dressHeavy(J, { PG, GE, P, mat, add });
        break;
      }
      case 'mage': {
        // a hooded robe of purple wool bound with ochre embroidery, a shoulder cape clasped in brass, a knotted cord with a girdle book,
        // the element cores' leather cases and paper charms; a bearded face in the hood's shadow, its eyes glowing faintly; small orbs (dressMage)
        dressMage(J, { PG, GE, P, mat, add });
        break;
      }
      case 'priest': {
        // a long vestment of undyed wool bound in gold braid, a short mantle with the hood thrown back on it, a white collar, a wine-red
        // stole, a silver cross on the breast, a leather belt with a prayer book and a string of beads (dressPriest)
        dressPriest(J, { PG, GE, P, mat, add });
        break;
      }
      case 'grenadier': {
        // a quilted blast jacket with a high collar, a bandolier of grenade rounds over the left shoulder, grenades on the belt,
        // a padded leather cap with goggles, a sooted face, gauntlet gloves, knee boots, a haversack with a coil of fuse
        dressGrenadier(J, { PG, GE, P, mat, add, main, dark, acc, lea, steel, black });
        break;
      }
    }
    // (what was put on is melted joint by joint like the body under it: gfx.js)
    if (G.GFX && G.GFX.fuse && G.Post && G.Post.active) {
      try {
        const top = J.body.parent, was = new Set(), put = new Set(J.dressed); top.traverse((o) => { if (o.isMesh) was.add(o); });
        G.GFX.fuse(top, {}, null, 'avatar', { still: true, pick: (c) => put.has(c) });
        top.traverse((o) => { if (o.isMesh && !was.has(o)) { o.frustumCulled = false; J.dressed.push(o); } });
      } catch (e) { /* as it was built */ }
    }
    if (J.afterFuse) { try { J.afterFuse(); } catch (e) { /* the clothes without their soot */ } J.afterFuse = null; }
    MEN.put(J, cls);
    if (G.ArmorLook) G.ArmorLook.redress(J);
    AV.shape(J);
    if (J === AV._J) AV.mats = mats(root);
  };
  // the mage's orbs turn and take the colour of the element in hand
  AV.orbTick = function (J, dt, el) {
    if (!J.orbs) return;
    J.orbs.rotation.y += dt * 2.2;
    const c = el && G.Elem && G.Elem.BY[el] ? G.Elem.BY[el].hex : PAL.mage.accent;
    const m = J.orbMats;
    if (!m || m.hex === c) return;
    const C = AV._orbC || (AV._orbC = new THREE.Color()); m.hex = c; C.setHex(c);
    m.core.color.copy(C).multiplyScalar(0.2); m.core.emissive.copy(C).multiplyScalar(0.28);
    m.in.color.copy(C).multiplyScalar(0.5); m.out.color.copy(C).multiplyScalar(0.5);
  };

  const rot = (o, x, y, z, k) => { o.rotation.x = U.lerp(o.rotation.x, x, k); o.rotation.y = U.lerp(o.rotation.y, y, k); o.rotation.z = U.lerp(o.rotation.z, z, k); };
  AV.handWorld = function () { root.updateMatrixWorld(true); return J.arms[0].hand.getWorldPosition(V()); };

  AV.ownJ = () => J;   // (dualbody.js)
  AV.update = function (dt, P) {
    if (J.chest && J.dressCls !== P.cls) AV.dress(J, P.cls);
    if (G.ArmorLook) { G.ArmorLook.sync(J, P.equip); G.ArmorLook.fp(P.equip); }
    if (J.orbs) AV.orbTick(J, dt, G.Elem && G.Elem.wEl(P.meleeMode ? P.melee : P.weapon));
    if (!root) return;
    // while easing back to first person, hide the body before the camera can pass through it
    root.visible = !P.dead && (AV.returning ? AV.tpK > 0.55 : AV.tpK > 0.03);
    if (!root.visible) return;
    root.position.copy(P.pos); root.scale.setScalar(P.size || 1);
    root.rotation.y = P.yaw + Math.PI;
    const k = Math.min(1, dt * 12);
    const t = G.game.time;
    const gr = P.grapple;
    const duel = !!P.duelLock;
    // (a hand weapon out: it is in the hand, not the gun - the one a team-mate sees, AV.holdMelee)
    const mel = !!P.meleeMode && !duel, mdef = P.melee && P.melee.def;
    const pray = !duel && !P.pileState && !!(G.PriestFx && G.PriestFx.kneeling(P));   // (祈り: priestfx.js)
    const mend = pray || !duel && !P.pileState && !!(G.Arena2 && G.Arena2.mending && G.Arena2.mending());   // (both hands on a beacon: arena2.js)
    const mcore = P.melee && P.melee.atts && P.melee.atts.core || '', mkey = mdef && mdef.id + ':' + mcore;
    if (mel && mdef && J.gDef !== mkey) { AV.dropMelee(J.gH); J.gH = AV.holdMelee(J, mdef, P.melee.atts); J.gDef = mkey; }
    if (J.gH) { J.gH.w.visible = mel && !mend; if (J.gH.sg) J.gH.sg.visible = mel && !mend; }
    J.gun.visible = !duel && !mel && !mend;
    J.blade.visible = duel && !!P.melee && P.melee.id !== (G.BARE_MELEE || 'fists');
    if (duel) {
      // a duel: a low guard stance, the legs walking with your speed; a parry snaps the blade up across the body
      root.rotation.x = 0; J.spin = 0;
      J.body.position.y = U.lerp(J.body.position.y, 0.9, k);
      const gd = G.weapons.gd || {}, par = Math.max(gd.pk > 0 ? 1 : 0, gd.kick || 0), sp = Math.min(1, (P.speedH || 0) / 6);
      J.walk = (J.walk || 0) + dt * (4 + (P.speedH || 0) * 1.6);
      const sw = Math.sin(J.walk) * sp;
      rot(J.body, 0.12, 0, 0, k); rot(J.chest, 0.15, 0, 0, k);
      if (par > 0.2) { rot(J.arms[1].sh, -1.9, 0, -0.6, 0.6); rot(J.arms[1].el, -0.7, 0, 0, 0.6); rot(J.arms[0].sh, -1.3, 0, 0.5, 0.6); rot(J.arms[0].el, -1.1, 0, 0, 0.6); }
      else { rot(J.arms[1].sh, -0.9, 0, 0.15, k); rot(J.arms[1].el, -0.9, 0, 0, k); rot(J.arms[0].sh, -0.7, 0, -0.2, k); rot(J.arms[0].el, -1.2, 0, 0, k); }
      rot(J.legs[0].hip, -0.15 + sw * 0.7, 0, 0, k); rot(J.legs[0].kn, 0.3 + Math.max(0, -sw) * 0.8, 0, 0, k);
      rot(J.legs[1].hip, 0.15 - sw * 0.7, 0, 0, k); rot(J.legs[1].kn, 0.3 + Math.max(0, sw) * 0.8, 0, 0, k);
    } else if (P.pileState === 'charge') {
      // tucked into a ball, spinning forward
      root.rotation.x = 0;
      J.spin = (J.spin || 0) + dt * 14;
      rot(J.body, J.spin, 0, 0, 1);
      rot(J.chest, 0.5, 0, 0, k);
      for (const a of J.arms) { rot(a.sh, -0.6, 0, 0, k); rot(a.el, -1.6, 0, 0, k); }
      for (const l of J.legs) { rot(l.hip, -1.7, 0, 0, k); rot(l.kn, 2.2, 0, 0, k); }
    } else if (P.pileState === 'fall') {
      // straight down, both fists cocked over the head
      J.spin = 0;
      rot(J.body, 0.15, 0, 0, k);
      rot(J.chest, 0.3, 0, 0, k);
      for (const [i, a] of J.arms.entries()) { rot(a.sh, -2.9, 0, (i ? -1 : 1) * 0.25, k); rot(a.el, -0.4, 0, 0, k); }
      for (const [i, l] of J.legs.entries()) { rot(l.hip, -0.2 - i * 0.3, 0, 0, k); rot(l.kn, 0.4 + i * 0.6, 0, 0, k); }
    } else if ((P.pileLandT || 0) > 0) {
      // superhero landing: one knee down, fist on the ground
      rot(J.body, 0, 0, 0, k);
      rot(J.chest, 0.7, 0, 0, k);
      rot(J.arms[0].sh, -0.4, 0, 0.1, k); rot(J.arms[0].el, -0.2, 0, 0, k);
      rot(J.arms[1].sh, 0.3, 0, -0.5, k); rot(J.arms[1].el, -0.6, 0, 0, k);
      rot(J.legs[0].hip, -1.4, 0, 0, k); rot(J.legs[0].kn, 1.5, 0, 0, k);
      rot(J.legs[1].hip, 0.6, 0, 0, k); rot(J.legs[1].kn, 1.9, 0, 0, k);
      J.body.position.y = U.lerp(J.body.position.y, 0.55, k);
    } else if (!(J.gk > 0) || gr.state === 'attached' || gr.state === 'firing' || gr.state === 'reelEnemy') {
      // grapple / airborne: lead arm reaches toward the hook (not while a guard is coming down: the body stays in it as the view comes back)
      J.body.position.y = U.lerp(J.body.position.y, 0.95, k);
      const sw = Math.sin(t * 6);
      let reachX = -2.3, reachZ = 0.2;
      if (gr.state === 'attached' || gr.state === 'firing' || gr.state === 'reelEnemy') {
        const to = gr.hook.clone().sub(P.chestPos());
        const local = to.applyAxisAngle(V(0, 1, 0), -root.rotation.y);
        reachX = -Math.PI / 2 - Math.atan2(local.y, Math.hypot(local.x, local.z));
        reachZ = Math.atan2(-local.x, local.z) * 0.5;   // (the figure's x is the root's the other way round: AV.buildFigure)
      }
      const lean = U.clamp(P.vel.y * 0.02, -0.3, 0.3);
      rot(J.body, 0.25 - lean, 0, U.clamp(P.vel.x * 0.005, -0.2, 0.2), k);
      rot(J.chest, 0.1, 0, 0, k);
      rot(J.arms[0].sh, reachX, 0, reachZ, k); rot(J.arms[0].el, 0, 0, 0, k);
      rot(J.arms[1].sh, -1.2, 0, -0.3, k); rot(J.arms[1].el, -0.9, 0, 0, k);
      rot(J.legs[0].hip, 0.5 + sw * 0.25, 0, 0, k); rot(J.legs[0].kn, 0.6 + sw * 0.2, 0, 0, k);
      rot(J.legs[1].hip, -0.2 - sw * 0.25, 0, 0, k); rot(J.legs[1].kn, 1.0 - sw * 0.2, 0, 0, k);
    }
    if (mend && !pray) AV.mendArms(J, t, k);
    if (G.EngRobot && G.EngRobot.pose(J, P, dt)) { guardArc(P, 0, 0); return; } // (作業用ロボット: sat in it)
    if (G.BikeFx && G.BikeFx.pose(J, P, dt)) { guardArc(P, 0, 0); return; } // (二輪兵: on the machine, bikefx.js)
    if (!duel && !P.pileState && G.PriestFx && G.PriestFx.pose(J, P, dt)) { guardArc(P, 0, 0); return; }
    if (!duel && !P.pileState && G.Satchel) G.Satchel.ownPose(J, P, dt); // (サッチェルチャージ: satchel.js)
    if (!duel && !P.pileState && G.ParaFx) G.ParaFx.pose(J, P, dt); // (ジェットパック: parafx.js)
    if (!duel && !P.pileState && G.EngFx) G.EngFx.pose(J, P, dt); // (技師: a machine set down, made better - engfx.js)
    // the guard over it all (not in a duel, which has its own, nor in the pile driver)
    if (!duel && !P.pileState && !((P.pileLandT || 0) > 0)) {
      const gd = G.weapons.gd || {};
      if (mel) AV.carryShield(J, J.gH);
      const gk = AV.guardLayer(J, mel ? J.gH : null, { on: !!AV.guardOn && mel, kind: AV.guardKind(mdef), sw: AV.maceSwing(mdef), kick: gd.kick, pk: gd.pk, brk: gd.brk, sp: Math.min(1, (P.speedH || 0) / 4), pitch: P.pitch, low: P.crouching, slide: P.sliding, air: !P.grounded && !(P.coyote > 0) }, dt);
      if (J.gH && G.Mace && mdef && mdef.mcat === 'mace') G.Mace.glow(J.gH.w.children[0], G.Mace.shown());
      guardArc(P, G.weapons.guarding && G.weapons.guarding() ? gk : 0, gd.flash || 0);
    } else guardArc(P, 0, 0);
  };

  // Mending a beacon of the defence (arena2.js) seen from outside: your own body in third person and a team-mate's (coop/body.js, rp.mb).
  // Both arms up before the chest at the height of a brazier's basket, the left steadying it, the right at work in turn - a clamp
  // turned, a bar knocked back with the fist, the basket pushed true - leant a little into it
  AV.mendArms = function (J, t, k) {
    const R = J.arms[1], L = J.arms[0], c = t % 4.2, br = Math.sin(t * 2.1) * 0.03;
    let sh, el, tw = 0;
    if (c < 1.5) { const u = c / 1.5; sh = -1.62; el = -0.85; tw = 0.55 * Math.sin(u * Math.PI * 4) * Math.sin(u * Math.PI); }
    else if (c < 2.8) { const s = Math.pow(Math.max(0, Math.sin((c - 1.5) / 1.3 * Math.PI * 3)), 0.6); sh = -1.5 - 0.2 * s; el = -1.2 + 0.55 * s; }
    else { const u = (c - 2.8) / 1.4, s = Math.sin(u * Math.PI); sh = -1.62 - 0.16 * s; el = -0.95 + 0.55 * s * (0.75 + 0.25 * Math.sin(u * Math.PI * 4)); }
    rot(R.sh, sh + br, 0, -0.22, k); rot(R.el, el, tw, 0, k);
    rot(L.sh, -1.68 + br, 0, 0.3, k); rot(L.el, -0.75, 0, 0, k);
    rot(J.chest, 0.07, 0, 0, k);
  };

  // ---- the guard seen from outside (melee.js W.gd) ----
  // Your own body in third person and a team-mate's (coop/body.js) take the one stance (AV.guardLayer). What is held: the hand weapon's
  // display model in the weapon hand (J.hold, AV.holdMelee) and a shield on the other. A stance is laid down as where the hands go and
  // which way the weapon points, in the figure's own space (+z ahead, +y up, +x the weapon hand's side); the arms and the legs reach there
  // on two bones (the elbows down and out, the knees forward), so the hands stay on the grip, the haft and the shield and the feet on the
  // ground. Worked out on plain numbers (QM: quaternions [x, y, z, w], vectors [x, y, z]) and only then put on the figure
  const QM = {
    mul: (a, b) => [a[0] * b[3] + a[3] * b[0] + a[1] * b[2] - a[2] * b[1], a[1] * b[3] + a[3] * b[1] + a[2] * b[0] - a[0] * b[2], a[2] * b[3] + a[3] * b[2] + a[0] * b[1] - a[1] * b[0], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
    inv: (a) => [-a[0], -a[1], -a[2], a[3]],
    rot(q, v) { const tx = 2 * (q[1] * v[2] - q[2] * v[1]), ty = 2 * (q[2] * v[0] - q[0] * v[2]), tz = 2 * (q[0] * v[1] - q[1] * v[0]); return [v[0] + q[3] * tx + q[1] * tz - q[2] * ty, v[1] + q[3] * ty + q[2] * tx - q[0] * tz, v[2] + q[3] * tz + q[0] * ty - q[1] * tx]; },
    eul(x, y, z) { const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2); return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3]; },
    // (the turn that takes the axes x, y, z to X, Y, Z)
    basis(X, Y, Z) {
      const m11 = X[0], m12 = Y[0], m13 = Z[0], m21 = X[1], m22 = Y[1], m23 = Z[1], m31 = X[2], m32 = Y[2], m33 = Z[2], tr = m11 + m22 + m33;
      if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); return [(m32 - m23) * s, (m13 - m31) * s, (m21 - m12) * s, 0.25 / s]; }
      if (m11 > m22 && m11 > m33) { const s = 2 * Math.sqrt(1 + m11 - m22 - m33); return [0.25 * s, (m12 + m21) / s, (m13 + m31) / s, (m32 - m23) / s]; }
      if (m22 > m33) { const s = 2 * Math.sqrt(1 + m22 - m11 - m33); return [(m12 + m21) / s, 0.25 * s, (m23 + m32) / s, (m13 - m31) / s]; }
      const s = 2 * Math.sqrt(1 + m33 - m11 - m22); return [(m13 + m31) / s, (m23 + m32) / s, 0.25 * s, (m21 - m12) / s];
    },
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    sc: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    nrm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  };
  AV.QM = QM;
  // two bones from S (in their parent's space) reaching for T: the first bone's turn (q) and the second's bend about its own x (x).
  // bend -1 folds the second bone to the first's +z (an elbow), +1 to its -z (a knee); pole: the way the joint between them points.
  // err: how far short of T the end stays (out of reach)
  function reach2(S, T, L1, L2, pole, bend) {
    const v = QM.sub(T, S), d0 = QM.len(v), t = d0 > 1e-6 ? QM.sc(v, 1 / d0) : [0, -1, 0];
    const d = U.clamp(d0, Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-3);
    const a = Math.acos(U.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    let p = QM.sub(pole, QM.sc(t, QM.dot(pole, t)));
    if (QM.len(p) < 1e-6) p = QM.cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
    p = QM.nrm(p);
    const u = QM.add(QM.sc(t, Math.cos(a)), QM.sc(p, Math.sin(a)));
    const E = QM.add(S, QM.sc(u, L1)), f = QM.nrm(QM.sub(QM.add(S, QM.sc(t, d)), E));
    let z = QM.sub(f, QM.sc(u, QM.dot(f, u)));
    z = QM.len(z) > 1e-6 ? QM.nrm(z) : QM.sc(p, -1);
    if (bend > 0) z = QM.sc(z, -1);
    const Y = QM.sc(u, -1);
    return { q: QM.basis(QM.cross(Y, z), Y, z), x: bend * Math.acos(U.clamp(QM.dot(u, f), -1, 1)), err: Math.abs(d0 - d) };
  }
  AV.reach2 = reach2;   // (bodyidle.js)
  // the stances by what is held: the grip (g, a point) and the way the weapon points (d), the free hand (l) or the second hand on the
  // weapon (o: how far along it from the grip, less is towards the pommel), the shield's middle (s); the pelvis' height (y), its lean
  // (b), the chest's bend (c) and turn (t: the free / shield side brought forward). The free hand, the shield and the front foot on -x
  AV.GSTANCE = {
    fist: { y: 0.9, b: 0.1, c: 0.1, t: 0.2, g: [0.11, 1.42, 0.3], l: [-0.1, 1.46, 0.33] },
    knife: { y: 0.88, b: 0.12, c: 0.1, t: 0.25, g: [0.16, 1.28, 0.34], d: [-0.25, 0.55, 0.8], l: [-0.13, 1.42, 0.3] },
    one: { y: 0.9, b: 0.1, c: 0.1, t: 0.15, g: [0.2, 1.2, 0.36], d: [-0.6, 0.75, 0.25], l: [-0.2, 1.3, 0.22] },
    two: { y: 0.88, b: 0.1, c: 0.08, t: 0.1, g: [0.06, 1.18, 0.38], d: [-0.12, 0.8, 0.6], o: -0.13 },
    haft: { y: 0.87, b: 0.12, c: 0.1, t: 0.1, g: [0.26, 1.2, 0.32], d: [-0.95, 0.3, 0.05], o: 0.34 },
    spear: { y: 0.86, b: 0.15, c: 0.1, t: 0.35, g: [0.22, 1.08, 0.14], d: [-0.3, 0.12, 0.95], o: 0.38 },
    pole: { y: 0.87, b: 0.12, c: 0.1, t: 0.15, g: [0.24, 1.12, 0.3], d: [-0.7, 0.7, 0.15], o: 0.36 },
    shield: { y: 0.88, b: 0.12, c: 0.1, t: 0.3, s: [-0.04, 1.28, 0.42], g: [0.3, 1.18, 0.1], d: [0.05, 0.9, 0.42] },
    tower: { y: 0.84, b: 0.15, c: 0.12, t: 0.3, s: [-0.05, 1.12, 0.38], g: [0.3, 1.1, 0.06], d: [0.05, 0.95, 0.3] },
  };
  AV.guardKind = function (def) {
    const m = def && def.model;
    if (!m || m === 'fists') return 'fist';
    if (m === 'buckler' || def.mcat === 'mace') return 'shield';
    if (m === 'tower' || m === 'spear') return m;
    if (m === 'scythe') return 'pole';
    if (m === 'katana' || m === 'emberblade') return 'two';
    if (def.mcat === 'knife') return 'knife';
    if (def.mcat === 'axe' || def.mcat === 'blunt') return 'haft';
    return 'one';
  };
  // A mace's light blow with the guard up, seen from outside. sw: { n (1 from the right, 2 from the left, 3 brought down), k (0..1 through it) }.
  // Each blow: raised, landing, spent - the grip and the way the weapon points, in the figure's space (it looks along +z, its right at +x as
  // the stances have it), then how far the chest turns and bends into it -, and back to the stance. Carried high, over the shoulders: the
  // view is from behind
  const MACE_SW = {
    1: [[[0.44, 1.52, 0.0], [0.45, 0.85, -0.3], 0.22, -0.04], [[0.22, 1.5, 0.42], [-0.2, 0.72, 0.68], -0.05, 0.08], [[0.02, 1.36, 0.4], [-0.95, 0.38, 0.25], -0.3, 0.12]],
    2: [[[0.02, 1.52, 0.32], [-0.75, 0.72, -0.05], -0.28, 0.02], [[0.2, 1.48, 0.44], [0.3, 0.66, 0.7], -0.02, 0.08], [[0.46, 1.3, 0.28], [0.95, 0.2, 0.25], 0.24, 0.1]],
    3: [[[0.27, 1.8, 0.04], [0.05, 0.85, -0.5], 0.12, -0.16], [[0.24, 1.55, 0.46], [0.02, 0.7, 0.72], 0, 0.14], [[0.22, 1.12, 0.46], [0.05, -0.5, 0.85], -0.08, 0.34]],
  };
  AV.maceKey = function (sw) {
    const S = AV.GSTANCE.shield, K = MACE_SW[sw.n] || MACE_SW[1], R = [S.g, S.d, 0, 0], P = [R, K[0], K[1], K[2], R], T = [0, 0.27, 0.4, 0.5, 1];
    let i = 0; while (i < 3 && sw.k > T[i + 1]) i++;
    let u = U.clamp((sw.k - T[i]) / (T[i + 1] - T[i]), 0, 1); if (i === 0 || i === 3) u = u * u * (3 - 2 * u);
    const mix = (a, b) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    return { g: mix(P[i][0], P[i + 1][0]), d: QM.nrm(mix(QM.nrm(P[i][1]), QM.nrm(P[i + 1][1]))), t: P[i][2] + (P[i + 1][2] - P[i][2]) * u, c: P[i][3] + (P[i + 1][3] - P[i][3]) * u };
  };
  const _sw = { n: 0, k: 0 };
  AV.maceSwing = (def) => { const ms = G.weapons.ms; if (!def || def.mcat !== 'mace' || !ms || ms.ph !== 'light' || !ms.step) return null; _sw.n = ms.step; _sw.k = U.clamp(ms.t / ms.dur, 0, 1); return _sw; };
  // the figure's measures as a stance needs them (read off it: AV.SKEL is the plain figure's)
  AV.SKEL = { chest: [0, 0.12, 0], cs: 1, sh: [[-0.25, 0.48, 0], [0.25, 0.48, 0]], L1: 0.3, L2: 0.3, hip: [[-0.1, -0.06, 0], [0.1, -0.06, 0]], T1: 0.43, T2: 0.43, hold: [0, -0.02, 0.06] };
  AV.skel = (J) => ({ chest: J.chest.position.toArray(), cs: J.chest.scale.x || 1, sh: J.arms.map((a) => a.sh.position.toArray()), L1: Math.abs(J.arms[0].el.position.y), L2: Math.abs(J.arms[0].hand.position.y), hip: J.legs.map((l) => l.hip.position.toArray()), T1: Math.abs(J.legs[0].kn.position.y), T2: 0.43, hold: J.hold ? J.hold.position.toArray() : AV.SKEL.hold });
  // A stance worked out. o: { kind, kick (a blocked blow, 1 falling to 0), pk (a parry, 0.2 s falling to 0), brk (the guard broken, 1
  // falling to 0), walk (the steps' phase), sp (0..1 of a walk), pitch, low (0..1: crouched, down on the back knee - up off it as it
  // walks), slide (0..1: feet first along the ground, leaning back), br (the breath: how far up it has the body, m), air (0..1: off the ground, the legs drawn up) }; K: AV.skel; H: what is held (AV.holdMelee: the grip and the
  // weapon's axes in its own space). Each joint's turn in its parent's space (q; the elbows' and knees' bends, x), the pelvis' height, the
  // weapon's turn (w) and the shield's (s) in the figure's space, the grip, and how far each hand and foot stays short (err)
  AV.stance = function (o, K, H) {
    const S = AV.GSTANCE[o.kind] || AV.GSTANCE.one, kick = o.kick || 0, brk = o.brk || 0, par = U.clamp((o.pk || 0) / 0.2, 0, 1);
    const two = !!S.o, b2 = two ? 0.5 * brk : brk; // (both hands on the weapon: it is knocked up and back with them still on it)
    const sl = U.clamp(o.slide || 0, 0, 1), air = U.clamp(o.air || 0, 0, 1) * (1 - sl), low = U.clamp(o.low || 0, 0, 1) * (1 - sl), cw = low * (o.sp || 0);
    const mixY = (a, b, k) => a + (b - a) * k, y0 = mixY(mixY(S.y, 0.5 + 0.08 * (o.sp || 0), low), 0.3, sl), dY = y0 - S.y;
    // (a mace swung from behind the shield: its hand and the way it points through the blow, the body turned and bent into it)
    const bl = o.sw && S === AV.GSTANCE.shield && !(brk > 0) ? AV.maceKey(o.sw) : null;
    const br = o.br || 0, y = y0 - 0.04 * brk + br, bx = S.b + 0.1 * low - 0.5 * sl - 0.1 * kick - 0.22 * b2, cx = S.c + 0.08 * low + 0.12 * sl - 0.06 * kick - 0.2 * b2 - 3 * br + (bl ? bl.c : 0), ty = S.t * (1 - 0.5 * b2) + (bl ? bl.t : 0);
    const qb = QM.eul(bx, 0, 0), qc = QM.eul(cx, ty, 0), P0 = [0, y, 0], qbc = QM.mul(qb, qc), qbcI = QM.inv(qbc);
    const toC = (p) => QM.sc(QM.sub(QM.rot(QM.inv(qc), QM.rot(QM.inv(qb), QM.sub(p, P0))), K.chest), 1 / K.cs);
    const C2F = (p) => QM.add(P0, QM.rot(qb, QM.add(K.chest, QM.rot(qc, QM.sc(p, K.cs)))));
    // (a parry throws the hands out a little; a blocked blow pushes them in; a broken guard lets them fall, out and low)
    // (low down the hands come down with the body; a tower shield only as far as its foot clears the ground)
    const dH = S === AV.GSTANCE.tower ? Math.max(dY, -0.3) : dY, zH = 0.1 * low - 0.14 * sl;
    const at = (p) => { const q = [p[0], p[1] + dH + 1.7 * br + 0.04 * par - 0.02 * kick, p[2] + zH + 0.12 * par - 0.08 * kick]; return brk > 0 ? (two ? [q[0], q[1] + 0.04 * brk, q[2] - 0.1 * brk] : [q[0] * (1 + 0.6 * brk), q[1] - 0.32 * (1 - 0.5 * low) * brk, q[2] - 0.14 * brk]) : q; };
    let d = bl ? bl.d : S.d ? QM.nrm(S.d) : null;
    if (d && brk > 0) d = two ? QM.nrm(QM.add(d, [0, 0.6 * brk, 0])) : QM.nrm(QM.add(QM.sc(d, 1 - brk), QM.sc([0.35, -0.55, 0.6], brk)));
    if (d && par > 0) d = QM.nrm(QM.add(d, [0, 0, 0.6 * par]));
    const T = { y, q: { body: qb, chest: qc }, x: {}, w: null, s: null, err: {} };
    const arm = (i, p) => { const R = reach2(K.sh[i], toC(p), K.L1, K.L2, QM.rot(qbcI, [(i ? 1 : -1) * 0.6, -1, -0.35]), -1); T.q['sh' + i] = R.q; T.x['el' + i] = R.x; T.err['arm' + i] = R.err * K.cs; return R; };
    // the weapon hand, then where its grip came to (the hand held straight to the forearm)
    const R1 = arm(1, at(bl ? bl.g : S.g)), qa = QM.mul(R1.q, QM.eul(R1.x, 0, 0));
    const hand1 = QM.add(QM.add(K.sh[1], QM.rot(R1.q, [0, -K.L1, 0])), QM.rot(qa, [0, -K.L2, 0]));
    T.grip = C2F(QM.add(hand1, QM.rot(qa, K.hold)));
    if (d && H && H.b) {
      // (the weapon's own axes, its blade (b) and its edge (e), turned onto the way it points and ahead)
      let F = [0, 0, 1]; if (Math.abs(QM.dot(F, d)) > 0.9) F = [0, 1, 0];
      const Ed = QM.nrm(QM.sub(F, QM.sc(d, QM.dot(F, d)))), eb = QM.nrm(QM.sub(H.e, QM.sc(H.b, QM.dot(H.e, H.b))));
      T.w = QM.mul(QM.basis(QM.cross(d, Ed), d, Ed), QM.inv(QM.basis(QM.cross(H.b, eb), H.b, eb)));
    }
    if (S.o && d) arm(0, QM.add(T.grip, QM.sc(d, S.o)));
    else if (S.s) {
      // the shield: the hand behind its middle, its face ahead turned a little in and leaning back (tipped down when broken)
      arm(0, QM.sub(at(S.s), [0, 0, 0.08]));
      T.s = QM.mul(QM.eul(-0.08 + 0.7 * brk, 0.18, 0), QM.eul(0, Math.PI, 0));
    } else arm(0, at(S.l || [-0.15, 1.3, 0.25]));
    // the feet: the front one (on the shield's side) ahead, the back one behind; a walk shuffles them, a broken guard steps back
    const qbI = QM.inv(qb), toB = (p) => QM.rot(qbI, QM.sub(p, P0)), ph = o.walk || 0, sp = o.sp || 0, sn = Math.sin(ph);
    const feet = [[-0.13, 0.02 + 0.06 * sp * Math.max(0, sn), 0.26 + 0.08 * sp * sn], [0.15, 0.02 + 0.06 * sp * Math.max(0, -sn), -0.24 - 0.08 * sp * sn - 0.14 * brk]];
    // (crouched: the front foot flat, the back one up on its toes; sliding: the front leg out ahead, the other folded under; in the air both drawn up)
    const ft = (f, k, x, yy, z) => { f[0] += (x - f[0]) * k; f[1] += (yy - f[1]) * k; f[2] += (z - f[2]) * k; };
    ft(feet[0], low, -0.13, feet[0][1], 0.3 + 0.1 * cw * sn); ft(feet[1], low, 0.15, 0.09 + 0.05 * cw * Math.max(0, -sn), -0.3 - 0.1 * cw * sn);
    ft(feet[0], air, -0.12, Math.max(0.05, y - 0.62), 0.2); ft(feet[1], air, 0.14, Math.max(0.05, y - 0.66), -0.26);
    ft(feet[0], sl, -0.12, 0.07, 0.74); ft(feet[1], sl, 0.2, 0.06, 0.28);
    for (let i = 0; i < 2; i++) { const L = reach2(K.hip[i], toB(feet[i]), K.T1, K.T2, QM.rot(qbI, [(i ? 0.2 : -0.2), 0, 1]), 1); T.q['hip' + i] = L.q; T.x['kn' + i] = L.x; T.err['leg' + i] = L.err; }
    // the head looks where you look, the body's lean and turn taken out of it
    T.q.head = QM.eul(-0.5 * (o.pitch || 0) - 0.8 * (bx + cx) + 0.3 * brk, -0.85 * ty, 0);
    return T;
  };
  // the hand weapon's display model in the weapon hand (as the shop shows it, its blade along the forearm) and a shield on the other
  // hand at its size in the hand (melee.js W.shieldOnHand); null for bare fists. Your own body and a team-mate's (coop/body.js) both
  AV.holdMelee = function (J, d, atts) {
    const W = G.weapons;
    let g = null;
    try { if (d && d.id !== 'fists' && W.meleeDisplayModel) g = W.meleeDisplayModel(d, atts); } catch (e) { g = null; }
    if (!g || !J.hold) return null;
    const w = new THREE.Group();
    w.add(g); w.rotation.set(Math.PI, 0, 0); w.scale.setScalar(0.9);
    J.hold.add(w);
    const H = { w, sg: null, kind: AV.guardKind(d), wq0: w.quaternion.clone() };
    if (W.shieldOnHand && W.isShield(d.model)) H.sg = W.shieldOnHand(g, J.arms[0].hand, d.model);
    if (H.sg) { AV.unturn(H.sg.children[0]); H.sq0 = H.sg.quaternion.clone(); H.sp0 = H.sg.position.clone(); }
    const ax = AV.unturnBlade(g);
    if (ax && H.kind !== 'fist') Object.assign(H, ax);
    return H;
  };
  AV.dropMelee = function (H) {
    if (!H) return;
    if (H.w.parent) H.w.parent.remove(H.w);
    if (H.sg && H.sg.parent) H.sg.parent.remove(H.sg);
  };
  // a tower shield carried with no guard up: upright whatever its arm does (fixed to the hand it lay on its side), the face ahead and a
  // little out, the foot clear of the ground. Worked out anew each frame, before guardLayer: what the guard comes in from and goes back to
  AV.CARRY = { lean: -0.04, turn: -0.42, back: 0.09, half: 0.68, clear: 0.05 };
  AV.carryShield = function (J, H) {
    if (!H || !H.sg || H.kind !== 'tower' || !H.sq0) return;
    const C = AV.CARRY, top = J.body.parent, sg = H.sg.children[0]; let p = [0, 0, 0], q = [0, 0, 0, 1], sc = 1;
    for (let o = J.arms[0].hand; o && o !== top; o = o.parent) {
      const oq = [o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w];
      p = QM.add(QM.rot(oq, QM.sc(p, o.scale.x)), [o.position.x, o.position.y, o.position.z]); q = QM.mul(oq, q); sc *= o.scale.x;
    }
    const f = QM.eul(C.lean, C.turn, 0), qi = QM.inv(q), out = QM.rot(f, [0, 0, C.back]);
    const s = QM.mul(QM.mul(qi, QM.mul(f, QM.eul(0, Math.PI, 0))), QM.inv([sg.quaternion.x, sg.quaternion.y, sg.quaternion.z, sg.quaternion.w]));
    out[1] += Math.max(0, C.half + C.clear - p[1]);
    const at = QM.sc(QM.rot(qi, out), 1 / (sc || 1));
    H.sq0.set(s[0], s[1], s[2], s[3]); H.sp0.set(at[0], at[1], at[2]);
    if (!(J.gk > 0)) { H.sg.quaternion.copy(H.sq0); H.sg.position.copy(H.sp0); }
  };
  // the guard laid over whatever pose the figure took this frame, coming in and going out in 0.15 s (as the camera does, player.js).
  // o: AV.stance's, with on (guarding now). Returns how far in it is (0..1)
  AV.guardLayer = function (J, H, o, dt) {
    const was = J.gk || 0;
    J.gk = U.clamp(was + (o.on ? dt : -dt) / 0.15, 0, 1);
    if (J.gk <= 0) { if (was > 0 && H) { H.w.quaternion.copy(H.wq0); H.w.position.set(0, 0, 0); if (H.sg && H.sq0) { H.sg.quaternion.copy(H.sq0); H.sg.position.copy(H.sp0); } } return 0; }
    const k = J.gk * J.gk * (3 - 2 * J.gk);
    J.gWalk = (J.gWalk || 0) + dt * (3 + (o.sp || 0) * 7);
    // crouched / sliding / off the ground, each eased into; a landing after a fall gives at the knees (deeper the longer it was)
    const first = was <= 0, ease = (key, v, l) => (J[key] = first ? v : U.damp(J[key] || 0, v, l, dt));
    if (o.air) J.gAirT = (first ? 0 : J.gAirT || 0) + dt; else { if (J.gAirT > 0.35 && !first) J.gLand = Math.min(1, J.gAirT); J.gAirT = 0; }
    J.gLand = first ? 0 : Math.max(0, (J.gLand || 0) - dt * 3);
    const low = Math.max(ease('gLow', o.low ? 1 : 0, 14), 0.7 * J.gLand), slide = ease('gSlide', o.slide ? 1 : 0, 14), air = ease('gAir', o.air ? 1 : 0, 10);
    J.gBr = (J.gBr || 0) + dt * 2;
    const br = 0.006 * Math.sin(J.gBr) * (1 - Math.min(1, 1.5 * (o.sp || 0))) * (1 - slide) * (1 - air);
    const T = AV.stance(Object.assign({}, o, { kind: o.kind || (H && H.kind) || 'fist', walk: J.gWalk, low, slide, air, br }), AV.skel(J), H);
    const Q = AV._Q || (AV._Q = new THREE.Quaternion());
    const put = (obj, q) => { Q.set(q[0], q[1], q[2], q[3]); obj.quaternion.slerp(Q, k); };
    put(J.body, T.q.body); put(J.chest, T.q.chest); put(J.head, T.q.head);
    J.body.position.y += (T.y - J.body.position.y) * k;
    for (let i = 0; i < 2; i++) {
      const a = J.arms[i], l = J.legs[i];
      put(a.sh, T.q['sh' + i]); put(a.el, QM.eul(T.x['el' + i], 0, 0)); put(a.hand, [0, 0, 0, 1]);
      put(l.hip, T.q['hip' + i]); put(l.kn, QM.eul(T.x['kn' + i], 0, 0));
    }
    if (!H) return k;
    // the weapon and the shield laid on the hands where they are now (their turn in the figure's space, taken back into the hand's)
    const top = J.body.parent, qf = (ob) => { let q = [0, 0, 0, 1]; for (let p = ob; p && p !== top; p = p.parent) q = QM.mul([p.quaternion.x, p.quaternion.y, p.quaternion.z, p.quaternion.w], q); return q; };
    if (T.w && H.gp) {
      const q = QM.mul(QM.inv(qf(J.hold)), T.w);
      H.w.quaternion.copy(H.wq0).slerp(Q.set(q[0], q[1], q[2], q[3]), k);
      // (the model's grip brought onto the hand)
      const gp = QM.rot([H.w.quaternion.x, H.w.quaternion.y, H.w.quaternion.z, H.w.quaternion.w], QM.sc(H.gp, H.w.scale.x));
      H.w.position.set(-gp[0] * k, -gp[1] * k, -gp[2] * k);
    }
    if (T.s && H.sg && H.sq0) {
      const sg = H.sg.children[0], qh = qf(J.arms[0].hand), qi = sg ? [sg.quaternion.x, sg.quaternion.y, sg.quaternion.z, sg.quaternion.w] : [0, 0, 0, 1];
      const q = QM.mul(QM.mul(QM.inv(qh), T.s), QM.inv(qi));
      H.sg.quaternion.copy(H.sq0).slerp(Q.set(q[0], q[1], q[2], q[3]), k);
      const off = QM.rot(QM.inv(qh), [0, 0, 0.08 / (J.chest.scale.x || 1)]);
      H.sg.position.set(H.sp0.x + (off[0] - H.sp0.x) * k, H.sp0.y + (off[1] - H.sp0.y) * k, H.sp0.z + (off[2] - H.sp0.z) * k);
    }
    return k;
  };
  // the front a guard covers (its half-angle, melee.js guard[2]): a faint band on the ground round your own feet while you guard
  function guardArc(P, k, flash) {
    const g = P.melee && P.melee.def && P.melee.def.guard;
    let A = AV.arc;
    if (!g || k <= 0.01) { if (A) A.visible = false; return; }
    if (!A || A.userData.deg !== g[2]) {
      if (A) { root.remove(A); A.children.forEach((m) => m.geometry.dispose()); }
      const a = g[2] * Math.PI / 180;
      A = AV.arc = new THREE.Group(); A.userData.deg = g[2];
      // (a thin line at its edge, a breath of light fading off inward from it and out at its two ends: the weights at each radius)
      const RW = [[1.2, 0], [1.5, 0.05], [1.72, 0.16], [1.81, 0.28], [1.835, 1], [1.86, 1], [1.885, 0.2], [1.95, 0]], NA = 44, pos = [], col = [], idx = [];
      for (let i = 0; i <= NA; i++) {
        const u = i / NA, t = -a + 2 * a * u, e = Math.min(1, Math.min(u, 1 - u) * 2 * a / 0.3), f = e * e * (3 - 2 * e);
        for (const [r, w] of RW) { pos.push(Math.sin(t) * r, 0, Math.cos(t) * r); col.push(w * f, w * f * 0.74, w * f * 0.42); }
      }
      for (let i = 0; i < NA; i++) for (let j = 0; j < RW.length - 1; j++) { const n = RW.length, q = i * n + j; idx.push(q, q + 1, q + n, q + 1, q + n + 1, q + n); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      m.frustumCulled = false; m.renderOrder = 3; A.add(m);
      A.position.y = 0.04; root.add(A);
    }
    A.visible = true;
    for (const m of A.children) m.material.opacity = (0.16 + 0.5 * Math.min(1, flash)) * k;
  }
  // a figure shut in ice (凍結): a rime over every part of it and what it holds (the foes' own, vfx.js rimeMat) and a rough lump of clear
  // ice round the whole of it. Your own body in third person and a team-mate's (coop/body.js)
  let lumpGeo = null;
  function iceLump() {
    if (lumpGeo) return lumpGeo;
    const g = new THREE.IcosahedronGeometry(1, 2), pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453, k = 0.86 + 0.22 * (h - Math.floor(h)); pa.setXYZ(i, x * k, y * k, z * k); }
    g.computeVertexNormals(); g.userData.shared = true;
    return (lumpGeo = g);
  }
  AV.ice = function (root, on) {
    if (!root) return;
    const was = root.userData.ice;
    if (on === !!was) return;
    if (!on) { for (const hm of was) if (hm.parent) hm.parent.remove(hm); root.userData.ice = null; return; }
    const mat = G.vfx && G.vfx.rimeMat, out = root.userData.ice = [];
    if (!mat) return;
    const list = [];
    root.traverse((o) => { if (o.isMesh && o.geometry && !o.userData.rime && !(o.material && (o.material.transparent || o.material.blending === THREE.AdditiveBlending))) list.push(o); });
    for (const o of list) { const hm = new THREE.Mesh(o.geometry, mat); hm.userData.rime = true; hm.raycast = () => {}; hm.scale.set(1.05, o.userData.cloth ? 1 : 1.05, 1.05); hm.castShadow = false; o.add(hm); out.push(hm); }   // (cloth is laid out from the hips: grown along its height, its hem's rime would lie below the hem)
    const lump = new THREE.Mesh(iceLump(), mat); lump.userData.rime = true; lump.raycast = () => {}; lump.castShadow = false;
    lump.scale.set(0.62, 1.12, 0.62); lump.position.y = 0.98; root.add(lump); out.push(lump);
  };
  // where the camera goes for a guard (player.js): over the shoulder, nearer than for the grapple - up from the head first (a low roof
  // keeps it down), then back and out to the side from there (a wall stops it short), a foe in the way brought nearer than that (never
  // nearer than 1.1 m for it: in a crowd the view stays), and nothing closer to the lens than 0.2 m above, below or to a side. head and
  // the result: { x, y, z }; ray(from, dir, len) -> { t } | null (the world's); foes: [{ pos, radius, height }]; s: the body's size;
  // st: what it keeps from frame to frame. room: how far back the walls let it go, in the body's size (player.js: too little, no third person)
  AV.GEYE = { back: 2.3, side: 0.55, up: 0.32, pad: 0.25 };
  // the guard's third person over time (player.js): how far out the view is (0..1) and whether it is going out (st.want). st keeps
  // { up, k, area }; i: { on (guarding, no skill's motion playing), brk (a broken guard staggering), area, cramped }
  AV.guardView = function (st, i, dt) {
    st.up = i.on ? (st.up || 0) + dt : 0;
    if (st.area !== i.area) { st.area = i.area; st.k = 0; }
    st.want = ((i.on && (st.up >= 0.08 || st.k > 0)) || (i.brk && st.k > 0)) && !i.cramped;
    st.k = U.clamp((st.k || 0) + (st.want ? dt : -dt) / 0.15, 0, 1);
    return st.k;
  };
  AV.guardEye = function (head, yaw, pitch, s, ray, foes, st, dt) {
    const E = AV.GEYE, pc = U.clamp(pitch, -0.35, 0.35), cp = Math.cos(pc);
    const fx = -Math.sin(yaw) * cp, fy = Math.sin(pc), fz = -Math.cos(yaw) * cp, rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let h = ray(head, { x: 0, y: 1, z: 0 }, E.up * s + E.pad);
    const up = h ? Math.max(0, Math.min(E.up * s, h.t - E.pad)) : E.up * s;
    const o = { x: head.x, y: head.y + up, z: head.z };
    const vx = (-fx * E.back + rx * E.side) * s, vy = -fy * E.back * s, vz = (-fz * E.back + rz * E.side) * s, L = Math.hypot(vx, vy, vz);
    const dir = { x: vx / L, y: vy / L, z: vz / L };
    h = ray(o, dir, L + E.pad);
    const dW = h ? Math.max(0, Math.min(L, h.t - E.pad)) : L;
    let dF = dW;
    const hl = Math.hypot(dir.x, dir.z);
    if (foes && hl > 1e-6) for (const e of foes) {
      if (!e || !e.pos || e.dead || e.alive === false) continue;
      // (a foe as a standing round body: where the way back first meets it, within its height)
      const r = (e.radius || 0.5) + 0.2, ox = o.x - e.pos.x, oz = o.z - e.pos.z, a = hl * hl, b = 2 * (ox * dir.x + oz * dir.z), c = ox * ox + oz * oz - r * r;
      if (c < 0) continue;
      const D = b * b - 4 * a * c; if (D < 0) continue;
      const t = (-b - Math.sqrt(D)) / (2 * a); if (t < 0 || t > dF) continue;
      const yy = o.y + dir.y * t; if (yy < e.pos.y - 0.2 || yy > e.pos.y + (e.height || 1.8) + 0.2) continue;
      dF = t;
    }
    let want = dW; if (dF < dW) want = Math.max(Math.min(dW, 1.1 * s), dF);
    if (st) { st.d = st.d == null || want < st.d ? (st.d == null ? want : st.d + (want - st.d) * Math.min(1, dt * 20)) : st.d + (want - st.d) * Math.min(1, dt * 5); st.d = Math.min(st.d, dW); want = st.d; }
    const p = { x: o.x + dir.x * want, y: o.y + dir.y * want, z: o.z + dir.z * want };
    for (const ax of [{ x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 }, { x: rx, y: 0, z: rz }, { x: -rx, y: 0, z: -rz }]) {
      const q = ray(p, ax, 0.2); if (q && q.t < 0.2) { const m = 0.2 - q.t; p.x -= ax.x * m; p.y -= ax.y * m; p.z -= ax.z * m; }
    }
    p.room = dW / s;
    return p;
  };
})();
