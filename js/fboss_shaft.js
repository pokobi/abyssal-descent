'use strict';
// 逆さ吊りの主 (fb_shaft): the guardian of the great shaft, met there every time (G.Run.FIELD_BOSS.shaft).
// A bat of the shaft's dark grown past all measure: a shaggy body the size of a cart, a head of ears and teeth, and wings that,
// spread, span most of the hall - their membranes thin enough for the light to come through. It hangs from the ceiling, flies
// round you, and comes down to crawl on its wrists and bite.
//  phase 1 (100-50%): a dive down a line onto where you stand (its shadow on the floor: step aside), a beating of the wings that
//    drives a wind down a lane (behind a pillar, or out of the lane), screams that spread as rings over the floor (jump them),
//    hung from the ceiling screaming the rocks down (out of the marks), down on the floor crawling at you to bite (back off)
//  phase 2 (50-0%): faster, more rocks, and three dives one after another
// Weak: the wing membranes. Shot enough while it flies, it falls and lies sprawled on the floor for a while. On the floor (crawling,
// fallen) it takes more.
// Everything that moves is a node under the root (rings included), so a co-op guest's copy is posed by the host's rows.
(function () {
  const ID = 'fb_shaft';
  // ---- the numbers in one place (pokobi to look over): base health and a blow as R.TIER_POW.gate (4400, 22) ----
  const BASE = { hp: 4400 };
  const DM = { dive: 30, gust: 16, ring: 22, rock: 24, land: 16, bite: 32 };
  const PH = 0.5;                   // phase 2 begins at this fraction of health
  const SPEED = [8.5, 10.5];        // flying
  const CRAWL = [7.0, 8.0];
  const WINGK = 1.35, GROUNDK = 1.25, DOWNK = 1.4;   // taken: on a wing membrane, while on the floor, while fallen
  const CRASH = 0.075;              // the share of its health shot off its wings while it flies that brings it down
  const K = 1.25;                   // the model's scale
  const FLY_H = 8.5;                // its height in flight
  const GROUND = 1.0 * K;          // its body's height lying on the floor

  const U = G.U, V = U.V, PI = Math.PI;
  const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), lerp = (a, b, k) => a + (b - a) * k, sm = (k) => k * k * (3 - 2 * k), seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const Pl = () => G.player, C = () => G.combat;
  const HB = () => G.enemies._.HB;
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const _v = V(), _w = V();
  const floorOK = (x, z) => { const ts = G.world && G.world.tiles; if (!ts || !ts.length || !G.bosses.terrain) return true; const t = G.bosses.terrain.at(x, z); return !!t && t.state === 'up'; };
  const segD = (x, z, a, b) => { const ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1, k = c01(((x - a.x) * ex + (z - a.z) * ez) / L2); return Math.hypot(x - a.x - ex * k, z - a.z - ez * k); };

  // the colours of each one of a group: 0 soot brown, 1 ash grey, 2 rust red. fur, membrane, eyes
  const VAR = [
    { fur: 0xffffff, skin: 0xffffff, eye: 0xff3018 },
    { fur: 0xb8bcc8, skin: 0x9aa8c0, eye: 0x60e0ff },
    { fur: 0xe0a070, skin: 0xd07060, eye: 0xffc030 },
  ];

  // ================================================================ the shapes (made once, kept); +z the head, +y the back, wing along +x for s = 1
  const FUR = [0.3, 0.23, 0.18], SKIN = [0.34, 0.22, 0.2], BONE = [0.5, 0.45, 0.37], PINK = [0.5, 0.3, 0.3];
  const ARM = 1.9, FORE = 2.6;
  const TIPS = [[3.0, 0.45], [3.35, -1.05], [2.6, -2.35], [1.05, -2.9]];   // the fingers' tips from the wrist (x, z)
  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const H = HB(), { paint, xf, cmerge, hue, fbm, sheet } = H, Gm = {};
    // a shaggy shape: a sphere pushed out in clumps of fur
    const shag = (sx, sy, sz, amp, seed, wseg, hseg) => {
      const g = new THREE.SphereGeometry(1, wseg || 32, hseg || 22), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = fbm(x * 3 + seed, y * 3, z * 3), f = 1 + amp * (n - 0.5) * 2 + amp * 0.5 * Math.sin(x * 23 + z * 17 + y * 11);
        p.setXYZ(i, x * sx * f, y * sy * f, z * sz * f);
      }
      g.computeVertexNormals(); return g;
    };
    const furC = (seed) => (x, y, z, nx, ny, nz, o) => { hue(FUR, 0.35, 5, seed)(x, y, z, nx, ny, nz, o); const k = (0.7 + 0.3 * c01(ny + 0.6)) * (0.8 + 0.4 * fbm(x * 30, y * 30 + seed, z * 30)); o[0] *= k; o[1] *= k; o[2] *= k; };
    Gm.torso = paint(cmerge([xf(shag(0.82, 0.74, 1.15, 0.07, 1), [0, 0, -0.15]), xf(shag(0.95, 0.86, 0.72, 0.1, 2), [0, 0.04, 0.5])]), furC(3), 3);
    // the head: skull, the snout, the leaf of the nose, the brows; the ears; the jaw with its fangs
    Gm.head = paint(cmerge([shag(0.42, 0.38, 0.44, 0.06, 4, 24, 16), xf(new THREE.SphereGeometry(1, 18, 12), [0, -0.06, 0.36], null, [0.22, 0.19, 0.3]),
      xf(new THREE.ConeGeometry(0.1, 0.22, 8), [0, 0.06, 0.62], [0.3, 0, 0], [1, 1, 0.4]), xf(new THREE.SphereGeometry(1, 12, 8), [0, 0.18, 0.3], null, [0.3, 0.08, 0.14])]), furC(5), 3);
    const ear = (s) => cmerge([xf(new THREE.ConeGeometry(0.26, 0.95, 12, 3, true), [s * 0.26, 0.62, -0.02], [-0.25, 0, -s * 0.38], [1, 1, 0.4])]);
    Gm.earL = paint(ear(1), furC(6), 3); Gm.earR = paint(ear(-1), furC(7), 3);
    const earIn = (s) => xf(new THREE.ConeGeometry(0.19, 0.8, 10), [s * 0.26, 0.6, 0.04], [-0.25, 0, -s * 0.38], [1, 1, 0.15]);
    Gm.earIn = paint(cmerge([earIn(1), earIn(-1)]), hue(PINK, 0.3, 8, 8), 3);
    Gm.fangU = paint(cmerge([1, -1].flatMap((s) => [xf(new THREE.ConeGeometry(0.045, 0.24, 6), [s * 0.1, -0.2, 0.55], [PI, 0, 0]), xf(new THREE.ConeGeometry(0.025, 0.1, 5), [s * 0.05, -0.17, 0.6], [PI, 0, 0])])), hue(BONE, 0.15, 20, 9));
    Gm.jaw = paint(xf(new THREE.SphereGeometry(1, 16, 10), [0, -0.02, 0.24], null, [0.2, 0.07, 0.36]), furC(10), 3);
    Gm.fangD = paint(cmerge([1, -1].map((s) => xf(new THREE.ConeGeometry(0.04, 0.2, 6), [s * 0.09, 0.08, 0.5]))), hue(BONE, 0.15, 20, 11));
    Gm.maw = paint(xf(new THREE.SphereGeometry(1, 12, 8), [0, -0.12, 0.38], null, [0.15, 0.08, 0.22]), () => {}, 3);
    Gm.eye = new THREE.SphereGeometry(0.065, 10, 8);
    // the wing's bones: the arm, the forearm, the thumb's hook, four long fingers
    const bone = (L, r0, r1) => xf(new THREE.CylinderGeometry(r1, r0, L, 8), [L / 2, 0, 0], [0, 0, -PI / 2]);
    const finger = (x, z, r0) => { const L = Math.hypot(x, z), g = new THREE.CylinderGeometry(0.018, r0, L, 6); g.rotateZ(-PI / 2); g.translate(L / 2, 0, 0); g.rotateY(-Math.atan2(z, x)); return g; };
    const sideGeo = (s) => {
      const skinC = (x, y, z, nx, ny, nz, o) => { hue(SKIN, 0.3, 3, 12)(x, y, z, nx, ny, nz, o); const vein = Math.abs(Math.sin(Math.atan2(z, x) * 14 + fbm(x * 2, 0, z * 2) * 4)); const k = 0.75 + 0.25 * c01(vein * 3); o[0] *= k; o[1] *= k * 0.95; o[2] *= k * 0.95; };
      const boneC = (x, y, z, nx, ny, nz, o) => furC(13)(x, y, z, nx, ny, nz, o);
      const flip = (g) => (s < 0 ? H.flipX(g) : g);
      const out = {};
      out.arm = flip(paint(cmerge([bone(ARM, 0.17, 0.12), xf(new THREE.SphereGeometry(0.2, 10, 8), [0, 0, 0])]), boneC, 3));
      out.fore = flip(paint(cmerge([bone(FORE, 0.12, 0.08), xf(new THREE.SphereGeometry(0.14, 10, 8), [0, 0, 0])]), boneC, 3));
      out.hand = flip(paint(cmerge([xf(new THREE.SphereGeometry(0.12, 10, 8), [0, 0, 0]), ...TIPS.map(([x, z]) => finger(x, z, 0.06)), xf(new THREE.ConeGeometry(0.07, 0.45, 6), [0.05, 0, 0.3], [PI / 2, 0, 0])]), hue([0.24, 0.18, 0.15], 0.2, 8, 14), 3));
      out.claw = flip(paint(xf(new THREE.ConeGeometry(0.05, 0.25, 6), [0.05, -0.1, 0.55], [PI / 2 + 0.6, 0, 0]), hue(BONE, 0.15, 20, 15)));
      // the membranes: the arm's (body to elbow), the forearm's (elbow to the last finger), the hand's (a fan between the fingers)
      const scallop = (k) => 1 - 0.13 * Math.sin(PI * k);
      out.mArm = flip(paint(sheet((u, v, o) => { const lx = u * ARM, tx = lerp(-0.55, ARM, u), tz = lerp(-1.75, -2.45, u) * scallop(u); o[0] = lerp(lx, tx, v); o[2] = lerp(0, tz, v); o[1] = -0.1 * Math.sin(PI * v) * Math.sin(PI * u); }, 10, 6, 0.02), skinC, 3));
      out.mFore = flip(paint(sheet((u, v, o) => { const lx = u * FORE, tx = lerp(0, FORE + TIPS[3][0], u), tz = lerp(-2.45, TIPS[3][1], u) * scallop(u); o[0] = lerp(lx, tx, v); o[2] = lerp(0, tz, v); o[1] = -0.12 * Math.sin(PI * v) * Math.sin(PI * u); }, 12, 6, 0.02), skinC, 3));
      out.mHand = flip(paint(sheet((u, v, o) => {
        const f = u * 3, i = Math.min(2, Math.floor(f)), k = f - i, a = TIPS[i], b = TIPS[i + 1], sc = 1 - 0.2 * Math.sin(PI * k);
        const ex = lerp(a[0], b[0], k) * sc, ez = lerp(a[1], b[1], k) * sc;
        o[0] = ex * v; o[2] = ez * v; o[1] = -0.1 * Math.sin(PI * v) * Math.sin(PI * k);
      }, 30, 6, 0.02), skinC, 3));
      return out;
    };
    Gm.side = [sideGeo(1), sideGeo(-1)];
    // the legs: thigh and shin turned back, the hooked toes
    Gm.thigh = paint(xf(shag(0.13, 0.13, 0.36, 0.08, 16, 12, 8), [0, 0, -0.3]), furC(17), 3);
    Gm.shin = paint(cmerge([xf(new THREE.CylinderGeometry(0.05, 0.07, 0.5, 7), [0, 0, -0.25], [PI / 2, 0, 0]), xf(new THREE.SphereGeometry(0.08, 8, 6), [0, 0, -0.52])]), hue([0.24, 0.18, 0.15], 0.2, 8, 18), 3);
    Gm.toes = paint(cmerge([-0.06, 0, 0.06].map((x) => xf(new THREE.TorusGeometry(0.08, 0.018, 4, 8, PI * 1.1), [x, 0.02, -0.62], [0, PI / 2, 0]))), hue(BONE, 0.15, 20, 19));
    // the membrane between the legs (the tail's)
    Gm.tail = paint(sheet((u, v, o) => { o[0] = lerp(-0.45, 0.45, u) * (1 - 0.6 * v); o[2] = -0.9 - v * 1.0 * (1 - 0.25 * Math.sin(PI * u)); o[1] = -0.05 - 0.1 * Math.sin(PI * u); }, 8, 4, 0.02), (x, y, z, nx, ny, nz, o) => hue(SKIN, 0.3, 3, 20)(x, y, z, nx, ny, nz, o), 3);
    GEO = Gm;
    return Gm;
  }
  function build(b) {
    const H = HB(), Gm = geo(), r = b.root, put = H.put, joint = H.joint;
    const all = [];
    const mk = (tex, o) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.9 }); H.coat(m, tex, o); m.userData.uvk = 1; all.push(m); return m; };
    const M = b.M = { fur: mk('fur', { roughness: 1 }), skin: mk('leather', { roughness: 0.7, side: THREE.DoubleSide }), bone: mk('rock', { roughness: 0.6 }) };
    M.skin.emissive = new THREE.Color(0x401010); M.skin.emissiveIntensity = 0.35;
    M.eye = new THREE.MeshStandardMaterial({ color: 0x100000, emissive: new THREE.Color(0xff3018), emissiveIntensity: 2.2, roughness: 0.3 }); all.push(M.eye);
    M.maw = new THREE.MeshStandardMaterial({ color: 0x200404, emissive: new THREE.Color(0x601008), emissiveIntensity: 0.8, roughness: 0.8 }); all.push(M.maw);
    M.all = all;
    const rk = joint(r, 0, 0, 0); rk.scale.setScalar(K);
    put(rk, Gm.torso, M.fur);
    const head = joint(rk, 0, 0.16, 1.22); head.scale.setScalar(1.4);
    put(head, Gm.head, M.fur); put(head, Gm.earL, M.fur); put(head, Gm.earR, M.fur); put(head, Gm.earIn, M.skin); put(head, Gm.fangU, M.bone); put(head, Gm.maw, M.maw);
    const eyes = [1, -1].map((s) => put(head, Gm.eye, M.eye, s * 0.17, 0.1, 0.36));
    const jaw = joint(head, 0, -0.14, 0.12); put(jaw, Gm.jaw, M.fur); put(jaw, Gm.fangD, M.bone);
    // the wings
    const wings = [1, -1].map((s, i) => {
      const g = Gm.side[i];
      const sh = joint(rk, s * 0.72, 0.32, 0.5); put(sh, g.arm, M.fur); put(sh, g.mArm, M.skin);
      const el = joint(sh, s * ARM, 0, 0); put(el, g.fore, M.fur); put(el, g.mFore, M.skin);
      const wr = joint(el, s * FORE, 0, 0); put(wr, g.hand, M.fur); put(wr, g.mHand, M.skin); put(wr, g.claw, M.bone);
      return { s, sh, el, wr };
    });
    const legs = [1, -1].map((s) => { const hip = joint(rk, s * 0.36, -0.14, -1.12); put(hip, Gm.thigh, M.fur); const kn = joint(hip, 0, 0, -0.6); put(kn, Gm.shin, M.fur); put(kn, Gm.toes, M.bone); return { s, hip, kn }; });
    put(rk, Gm.tail, M.skin);
    // the scream rings (how wide each is, world measure; drawn on the floor under the root, look)
    const rings = [0, 1, 2].map(() => { const n = joint(r, 0, 0, 0); n.visible = false; n.scale.setScalar(0.001); return n; });
    const J = { rk, head, jaw, eyes, wings, legs, rings };
    // what can be shot: the body, the head, and along each wing (the membrane's own spheres, part 'wing')
    J.hits = [
      { n: head, r: 0.5 * K * 1.4, part: 'head', o: V(0, 0.05, 0.2) },
      { n: rk, r: 0.95 * K, part: 'body', o: V(0, 0, 0.35) },
      { n: rk, r: 0.85 * K, part: 'body', o: V(0, 0, -0.6) },
    ];
    for (const w of wings) {
      const s = w.s;
      J.hits.push({ n: w.sh, r: 0.85 * K, part: 'wing', o: V(s * 0.8, 0, -1.0) }, { n: w.sh, r: 0.75 * K, part: 'wing', o: V(s * 1.6, 0, -0.9) },
        { n: w.el, r: 1.05 * K, part: 'wing', o: V(s * 1.2, 0, -1.3) }, { n: w.el, r: 0.95 * K, part: 'wing', o: V(s * 2.6, 0, -1.4) },
        { n: w.wr, r: 1.0 * K, part: 'wing', o: V(s * 1.6, 0, -0.9) }, { n: w.wr, r: 0.85 * K, part: 'wing', o: V(s * 2.5, 0, -0.1) }, { n: w.wr, r: 0.8 * K, part: 'wing', o: V(s * 1.5, 0, -2.1) });
    }
    return J;
  }

  // ---------------- posing ----------------
  //  bp, br: the body's pitch (PI/2 hanging head down) and roll; hp, hy: the head; jaw; lift: the wings raised (- lowered);
  //  flap: how hard they beat (b.fr: how fast); fold: the wings folded in; wrap: wrapped round the body; lg: the legs (raised); cr: crawling
  const POSE0 = { bp: 0.1, br: 0, hp: 0, hy: 0, jaw: 0.05, lift: 0.15, flap: 0.6, fold: 0.05, wrap: 0, lg: 0.15, cr: 0 };
  function anim(b, dt) {
    const J = b.J, s = b.ps, c = b.pc, rate = b.pr || 6;
    for (const k in s) { if (typeof s[k] !== 'number') continue; if (c[k] === undefined || !dt) { c[k] = s[k]; continue; } c[k] += (s[k] - c[k]) * Math.min(1, dt * rate); }
    const t = b.t || 0;
    b.fph = (b.fph || 0) + dt * (b.fr || 7);
    const fp = b.fph, beat = Math.sin(fp) * 0.85 * c.flap;
    const was = b._beat || 0; b._beat = Math.sin(fp); if (dt && c.flap > 0.5 && was > 0 && b._beat <= 0 && b.onBeat) b.onBeat();
    J.rk.rotation.set(c.bp - beat * 0.06, 0, c.br);
    J.rk.position.y = (b.baseY || 0) - beat * 0.25;
    J.head.rotation.set(c.hp + Math.sin(t * 0.7) * 0.05, c.hy + Math.sin(t * 0.43) * 0.12, 0);
    J.jaw.rotation.x = c.jaw * 0.75;
    for (const w of J.wings) {
      const sg = w.s, cr = c.cr * (0.5 + 0.5 * Math.sin(t * 9 + (sg > 0 ? 0 : PI)));
      w.sh.rotation.set(0, sg * (0.12 * c.fold - 0.25 * cr), sg * (c.lift + beat - c.wrap * 1.45 - c.cr * 0.55));
      w.el.rotation.set(0, sg * (0.1 + c.fold * 1.7 + c.wrap * 0.4 + 0.5 * c.cr), sg * (Math.sin(fp - 0.7) * 0.3 * c.flap - c.cr * 0.9 + cr * 0.4));
      w.wr.rotation.set(0, -sg * (c.fold * 2.3 + c.cr * 0.9), sg * Math.sin(fp - 1.3) * 0.35 * c.flap);
      w.wr.scale.set(1, 1, 1 - 0.7 * Math.max(c.fold, c.cr * 0.8));
    }
    for (const l of J.legs) { l.hip.rotation.set(c.lg + Math.sin(t * 1.3 + l.s) * 0.04, l.s * 0.15, 0); l.kn.rotation.set(-0.3 * c.lg + 0.25, 0, 0); }
  }

  // ================================================================ the guardian
  let Bat = null;
  function define() {
    const BS = G.bosses;
    Bat = class extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.S = { radius: 2.0, speed: SPEED[0], attacks: ATTACKS };
        this.maxHp = Math.round(BASE.hp * this.hpScale); this.hp = this.maxHp; this.gates = [PH];
        this.bloodColor = 0x5a1410;
        this.J = build(this);
        this.ps = Object.assign({}, POSE0); this.pc = Object.assign({}, POSE0); this.pr = 6; this.fr = 7;
        this.main = this.part({ name: def.name, hitW: this.J.hits, blood: this.bloodColor });
        this.main.dmgMul = (info) => this.takeMul(info);
        this.main.struck = (info) => { if (info && info.part === 'wing' && this.airborne()) this.wingHit = true; };
        this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z - 8);
        this.yaw = 0; this.alt = FLY_H; this.seen = {}; this.speedK = 1; this.vk = 0; this.wingAcc = 0; this.hp0 = this.hp; this.orb = 0; this.orbS = 1;
        this.tempo = BS.tempo ? BS.tempo() : 1;
        this.live = typeof world.query === 'function'; this.baseY = this.live ? 0 : 3.2;   // (a model only - the codex, a group's line-up - stands its wings clear of the floor)
        this.cd = 1.4; this.state = world.isBoss && this.live ? 'intro' : 'fight'; this.introT = 0;
        if (this.state === 'intro') { const cy = this.ceilAt(this.pos.x, this.pos.z); this.alt = cy ? cy - 2.3 * K : 15; Object.assign(this.ps, { bp: PI / 2, wrap: 1, fold: 1, flap: 0, lg: 0, jaw: 0, hp: 0.5 }); Object.assign(this.pc, this.ps); }
        this.setVariant(BS._mbIdx | 0);
        this.onBeat = () => { if (this.alt > 1.5 && !this.dead) { G.sfx.whoosh(0.35, 0.25); } };
        this.anim0();
      }
      anim0() { this.root.position.set(this.pos.x, this.alt, this.pos.z); anim(this, 0); this.updateHits(); }
      setVariant(k) {
        k = Math.max(0, Math.min(VAR.length - 1, k | 0)); this.vk = k; const v = VAR[k], M = this.M;
        M.fur.color.setHex(v.fur); M.skin.color.setHex(v.skin); M.eye.emissive.setHex(v.eye);
      }
      // the ceiling over (x, z): the underside of the lowest solid over 14 m, or null (open: the abyss's last hall)
      ceilAt(x, z) {
        const w = this.world; if (!w || typeof w.query !== 'function') return null;
        let y = null; for (const c of w.query(x - 0.5, 14, z - 0.5, x + 0.5, 60, z + 0.5)) if (c.y0 > 14 && (y === null || c.y0 < y)) y = c.y0;
        return y;
      }
      flyCap() { const cy = this.ceilAt(this.pos.x, this.pos.z); return cy ? Math.min(FLY_H, cy - 4) : FLY_H; }
      airborne() { return this.alt > 2.6 && this.state === 'fight' && !(this.act && this.act.ground); }
      // what a hit takes: on a membrane; on the floor
      takeMul(info) {
        let k = 1;
        if (info && info.part === 'wing') k *= WINGK;
        if (this.state === 'down') k *= DOWNK; else if (this.act && this.act.ground) k *= GROUNDK;
        return k;
      }
      phaseText() {
        if (this.state === 'intro') return '';
        if (this.state === 'down') return '💫 墜ちた — 総攻撃！';
        const HINT = { dive: '⚠ 急降下 — 影から横に出ろ', chain: '⚠ 連続急降下 — 影から横に出ろ', gust: '💨 羽ばたき — 柱の陰か帯の外へ', rings: '⚠ 超音波 — 輪を跳べ', rocks: '⚠ 落石 — 印から離れろ', crawl: '⚠ 這い寄り — 離れろ（地上は撃ちどき）' };
        const id = this.act && this.act.id;
        if (id && HINT[id]) return HINT[id];
        return '翼の膜が弱点 — 撃ち続けると墜ちる';
      }
      hint(id, text) { if (this.seen[id]) return; this.seen[id] = 1; G.ui.toastSmall(text); }
      fwd(out) { return (out || V()).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][G.bosses.diffRank ? G.bosses.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      hit(dmg, src, pos) { this.hurtPlayer(dmg, src, pos); }
      end(cd) { this.act = null; this.ringsOff(); this.cd = cd ?? [1.3, 0.95][this.phase - 1] / this.speedK; }
      inHall(x, z, m) { const w = this.world; return x > m && x < w.W - m && z > m && z < (w.arenaD || w.D) - m && floorOK(x, z); }
      free(x, y, z, r) { const w = this.world; return !w.boxFree || w.boxFree(x - r, y - 1, z - r, x + r, y + 1, z + r); }
      // a straight way in the air from here to (x, z) at height y is clear
      clearTo(x, z, y0, y1) { const L = Math.hypot(x - this.pos.x, z - this.pos.z); for (let d = 1; d < L; d += 1) { const k = d / L; if (!this.free(lerp(this.pos.x, x, k), Math.max(1.6, lerp(y0, y1, k)), lerp(this.pos.z, z, k), 1.0)) return false; } return true; }
      altTo(h, rate, dt) { this.alt += (h - this.alt) * Math.min(1, dt * rate); }
      // flying toward (x, z): round the pillars (a step aside when the way is blocked), never out of the hall
      flyTo(x, z, speed, dt) {
        const dx = x - this.pos.x, dz = z - this.pos.z, L = Math.hypot(dx, dz); if (L < 0.2) return;
        const st = Math.min(L, speed * dt), a0 = Math.atan2(dx, dz);
        for (const da of [0, 0.6, -0.6, 1.2, -1.2]) {
          const a = a0 + da, nx = this.pos.x + Math.sin(a) * st, nz = this.pos.z + Math.cos(a) * st;
          if (this.inHall(nx, nz, 4) && this.free(nx, Math.max(1.6, this.alt), nz, 1.4)) { this.pos.x = nx; this.pos.z = nz; return; }
        }
      }
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt;
        Object.assign(this.ps, POSE0); this.pr = 6; this.fr = 7.5 * (this.phase >= 2 ? 1.15 : 1);
        this.cd -= dt * this.speedK * this.tempo; if (this.graceT > 0) this.graceT -= dt;
        this.main.invuln = this.state === 'intro';
        // the wings shot while it flies: enough of it and it falls
        if (this.hp < this.hp0 && this.wingHit) this.wingAcc += this.hp0 - this.hp;
        this.hp0 = this.hp; this.wingHit = false; this.crashCd = Math.max(0, (this.crashCd || 0) - dt);
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'down') this.updDown(dt);
        else if (this.wingAcc > this.maxHp * CRASH && this.airborne() && !this.crashCd && this.live && floorOK(this.pos.x, this.pos.z)) this.beginDown();
        else if (!this.act) {
          if (this.phase < 2 && this.hp / this.maxHp <= PH) this.beginShift();
          else { this.idle(dt); if (this.cd <= 0 && !(this.graceT > 0)) this.choose(this.playerDistH()); }
        } else this.run(dt);
        this.root.position.set(this.pos.x, this.alt, this.pos.z); this.root.rotation.y = this.yaw;
        anim(this, dt);
        this.updateHits();
        this.bar();
      }
      // circling the player in the air, facing them
      idle(dt) {
        const Pp = Pl(); if (!this.live) return;
        this.orb += dt * 0.32 * this.orbS * this.speedK;
        if (Math.random() < dt * 0.15) this.orbS *= -1;
        const R = 12 + 3 * Math.sin(this.t * 0.4), tx = Pp.pos.x + Math.sin(this.orb) * R, tz = Pp.pos.z + Math.cos(this.orb) * R;
        const was = this.pos.clone(); this.flyTo(tx, tz, SPEED[this.phase - 1] * this.speedK, dt); if (hd(was, this.pos) < 1e-3) this.orbS *= -1;
        this.altTo(this.flyCap() + Math.sin(this.t * 1.7) * 0.5, 2, dt);
        this.face(Pp.pos, dt, 3);
        this.ps.br = U.clamp(U.wrapAngle(Math.atan2(tx - this.pos.x, tz - this.pos.z) - this.yaw) * 0.15, -0.3, 0.3);
      }
      choose(dh) {
        const free = !G.bosses.bigFree || G.bosses.bigFree(this);
        const list = G.bosses.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (!a.p1 || this.phase < 2) && (free || !G.bosses.isBig || !G.bosses.isBig(this, a))), dh);
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.id === this.last ? 0.2 : 1) * (a.heavy && G.bosses.heavyMul ? G.bosses.heavyMul() : 1);
        let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0];
        for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.last = pick.id;
        this.act = G.bosses.fair ? G.bosses.fair(Object.assign({ t: 0, step: 0 }, pick), this) : Object.assign({ t: 0, step: 0 }, pick);
      }
      // for the test tools: every attack once
      attackList() { return ATTACKS.map((a) => a.id); }
      forceAttack(i) { const a = ATTACKS[i]; if (!a) return; this.ringsOff(); if (this.state !== 'fight') this.state = 'fight'; this.act = G.bosses.fair ? G.bosses.fair(Object.assign({ t: 0, step: 0 }, a), this) : Object.assign({ t: 0, step: 0 }, a); }
      run(dt) {
        const a = this.act; G.fx.teleK = this.atkRate();
        try {
          a.t += dt * this.atkRate();
          const f = this['a_' + a.id];
          if (!f || f.call(this, a, dt)) this.end();
        } finally { G.fx.teleK = 1; }
      }

      // ---------------------------------------------------------------- the attacks (a.t: the attack's own clock; true when over)
      // 急降下: up, a mark on the floor where you stand and the line it will come down; down along it, low over the floor, and up
      // again beyond (step aside). The chain (phase 2) is three of them, one after another.
      a_dive(a, dt) {
        const Pp = Pl(), W = Math.max(a.wind || 1.3, 1.1), AIM = 0.4, SW = 0.95, reps = a.reps || 1;
        const t = a.t - (a.t0 || 0);
        if (t < W) {
          // its shadow on the floor follows you till it locks on (LOCK), then the line it will come down is drawn; from there on it looks
          // down that line, drawing itself up and folding more and more, till it drops
          const LOCK = Math.max(AIM, W - 0.9), w = this.world, dk = seg(t, LOCK, W);
          this.altTo(Math.min(11, this.flyCap() + 2), 3, dt); this.face(a.p0 ? a.e : Pp.pos, dt, a.p0 ? 7 : 4);
          Object.assign(this.ps, { bp: -0.15 - 0.3 * dk, lift: 0.5 + 0.4 * dk, flap: 1 - 0.55 * dk, fold: 0.2 * dk, jaw: 0.6 * dk, hp: 0.25 + 0.15 * dk }); this.fr = 10;
          const aim = Pp.pos.clone().addScaledVector(Pp.vel, 0.5).setY(0); aim.x = U.clamp(aim.x, 4, w.W - 4); aim.z = U.clamp(aim.z, 4, (w.arenaD || w.D) - 4);
          if (!a.sh) { a.sh = G.fx.telegraph(aim, 3.0, (W / this.atkRate() + 0.9) * this.atkRate(), 0xff5030); G.sfx.monster(this.pos, 'screech', 0.7, 0.7); this.hint('dive', '⚠ 急降下 — 影から横に出ろ'); }
          else if (!a.p0) G.fx.teleMove(a.sh, aim);
          if (!a.p0 && t >= LOCK) {
            const tg = aim.clone();
            const p0 = this.pos.clone().setY(0), dir = tg.clone().sub(p0); const d0 = dir.length() || 1; dir.divideScalar(d0);
            let end = tg.clone().addScaledVector(dir, 8);
            for (let d = 8; d >= 0 && !this.inHall(end.x, end.z, 4); d -= 1) end = tg.clone().addScaledVector(dir, d);
            const a0 = this.alt; a.lw = 1.7 + this.floorOf(); // (lw: how low it comes, over the floor they stand on)
            if (!this.clearTo(tg.x, tg.z, a0, a.lw - 0.1)) { if (a.sh) G.fx.endTelegraph(a.sh); this.end(0.3); return false; }   // (a pillar between: not this time)
            a.p0 = p0; a.tg = tg; a.e = end; a.a0 = a0; a.kt = d0 / (d0 + hd(tg, end) || 1); a.hitP = false; a.side = V(-dir.z, 0, dir.x);
            a.tl = G.fx.teleLine(p0, end, 4.6, ((W - t) / this.atkRate() + 0.6) * this.atkRate(), 0xff5030); G.sfx.attackWind(this.pos, true);   // (as wide as its body strikes)
          }
          return false;
        }
        if (!a.p0) return true;
        if (t < W + SW) {
          const k = (t - W) / SW, kt = a.kt;
          if (k < kt) { const off = U.clamp((Pp.pos.x - a.tg.x) * a.side.x + (Pp.pos.z - a.tg.z) * a.side.z, -1, 1) * 2 * dt; for (const q of [a.p0, a.tg, a.e]) q.addScaledVector(a.side, off); }   // (it leans toward you on the way down)
          this.pos.set(lerp(a.p0.x, a.e.x, sm(k) * 0.3 + k * 0.7), 0, lerp(a.p0.z, a.e.z, sm(k) * 0.3 + k * 0.7));
          this.alt = k < kt ? lerp(a.a0, a.lw, sm(k / kt)) : lerp(a.lw, a.lw + 3.8, sm((k - kt) / (1 - kt)));
          Object.assign(this.ps, { bp: k < kt ? 0.55 : -0.35, fold: k < kt ? 0.55 : 0.1, flap: k < kt ? 0 : 1, lift: 0.3, jaw: 0.7, hp: -0.2 }); this.pr = 10;
          this.each(a, a.rep || 1, { hitP: false }, () => { if (!a.hitP && this.alt < a.lw + 1.2 && hd(Pp.pos, this.pos) < 2.3 && Pp.pos.y < this.alt + 2.2 && Pp.pos.y > this.alt - 3.7) { a.hitP = true; this.hit(DM.dive, 'melee', this.pos.clone()); const f = this.fwd(); Pp.vel.addScaledVector(f, 9); Pp.vel.y = Math.max(Pp.vel.y, 5); Pp.addShake(0.5); } });
          if (!a.whoosh && k > kt - 0.1) { a.whoosh = true; G.sfx.whoosh(0.8, 0.6); G.fx.dust(a.tg.clone().setY(0.1), V(0, 1, 0), 0x5a5048, 10); }
          return false;
        }
        a.rep = (a.rep || 1);
        if (a.rep < reps) { a.rep++; a.t0 = a.t; a.p0 = null; a.sh = null; a.whoosh = false; return false; }   // (the next one: aimed again at once)
        Object.assign(this.ps, { bp: -0.2, flap: 1, lift: 0.4 }); this.fr = 9;
        this.altTo(this.flyCap(), 2.5, dt);
        return t > W + SW + 0.7;
      }
      // 羽ばたき: hovering low, the wings beaten hard down a lane before it; a wind that drives you back (a pillar between, or out of the lane)
      a_gust(a, dt) {
        const Pp = Pl(), W = Math.max(a.wind || 1.75, 1.6), DUR = 1.5, LEN = 24, WID = 10;
        this.altTo(4.8, 2.5, dt);
        if (a.t < 0.45) this.face(Pp.pos, dt, 4);
        if (!a.o && a.t >= 0.45) { a.o = this.pos.clone().setY(0); a.f = this.fwd(); a.e = a.o.clone().addScaledVector(a.f, LEN); a.tl = G.fx.teleLine(a.o, a.e, WID, W - 0.45 + DUR, 0x80b0ff); G.sfx.attackWind(this.pos, true); this.hint('gust', '💨 羽ばたき — 柱の陰か帯の外へ'); }
        if (a.t < W) { const k = seg(a.t, 0, W), q = seg(a.t, W * 0.6, W); Object.assign(this.ps, { bp: -0.35 * k, lift: 0.9 * k, flap: 0.3 - 0.15 * q, fold: 0, hp: 0.2, jaw: 0.35 * q, br: Math.sin(a.t * 26) * 0.03 * q }); this.fr = 4; return false; }   // (the wings drawn up slowly, all of it straining at the last)
        if (a.t < W + DUR) {
          Object.assign(this.ps, { bp: -0.45, lift: 0.2, flap: 1.25, fold: 0, jaw: 0.4 }); this.fr = 13;
          this.face(Pp.pos, dt, 0.5); a.f = this.fwd(); a.e = a.o.clone().addScaledVector(a.f, LEN);   // (it turns a little after you as it beats, and its lane on the floor with it)
          if (a.tl && a.tl.active) { a.tl.m.position.set((a.o.x + a.e.x) / 2, a.tl.m.position.y, (a.o.z + a.e.z) / 2); a.tl.m.rotation.y = this.yaw; }
          a.pt = (a.pt || 0) - dt;
          if (a.pt <= 0) {
            a.pt = 0.3; G.sfx.whoosh(0.5, 0.9);
            for (let i = 1; i <= 3; i++) G.fx.dust(a.o.clone().addScaledVector(a.f, i * 6).add(V(U.rand(-3, 3), 0.2, U.rand(-3, 3))), a.f, 0x8a8478, 4);
            this.area(() => { const rx = Pp.pos.x - a.o.x, rz = Pp.pos.z - a.o.z, along = rx * a.f.x + rz * a.f.z, side = Math.abs(rx * a.f.z - rz * a.f.x);
            if (along > -1 && along < LEN && side < WID / 2 && Pp.pos.y < 6 && this.covered(Pp) === false) {
              const push = (this.world.tiles && this.world.tiles.length) ? 5 : 9;
              Pp.vel.addScaledVector(a.f, push); Pp.addShake(0.25);
              a.np = (a.np || 0) + 1; if (a.np === 1 || a.np === 4) this.hit(DM.gust, 'aoe', this.pos.clone());
            } }, a, 0, { np: 0 });
          }
          return false;
        }
        return a.t > W + DUR + 0.5;
      }
      // a pillar or a wall between it and the player
      covered(Pp) { const L = hd(Pp.pos, this.pos); for (let d = 1.5; d < L - 0.6; d += 0.8) { const k = d / L, x = lerp(this.pos.x, Pp.pos.x, k), z = lerp(this.pos.z, Pp.pos.z, k), y = lerp(this.alt, Pp.pos.y + 1.2, k); if (!this.free(x, Math.max(1.3, y), z, 0.3)) return true; } return false; }
      // 超音波: it hangs low in the air, the mouth wide, and screams; rings spread over the floor from under it, one after another (jump them)
      a_rings(a, dt) {
        const Pp = Pl(), W = Math.max(a.wind || 0.9, 0.7), n = 3, GAP = 1.4, SPD = 12, R = 40, HW = 0.8;
        this.altTo(3.6, 2.5, dt); this.face(Pp.pos, dt, 2);
        Object.assign(this.ps, { bp: -0.3, lift: 0.7, flap: 0.5, jaw: 1, hp: 0.35 }); this.fr = 6;
        if (!a.o) { a.o = this.pos.clone().setY(0); a.tele = G.fx.telegraph(a.o, 4.5, W, 0xb090ff); this.hint('rings', '⚠ 超音波 — 輪を跳べ'); a.g = []; }
        for (let i = 0; i < n; i++) {
          const t0 = W + i * GAP; if (a.t < t0) continue;
          const g = a.g[i] || (a.g[i] = { hit: false }), r = (a.t - t0) * SPD, m = this.J.rings[i];
          if (!g.on) { g.on = true; G.sfx.monster(this.pos, 'screech', 1.2 + i * 0.1, 0.9); Pp.addShake(0.3); G.fx.dust(a.o, V(0, 1, 0), 0x7a6a80, 8); }
          if (r < R) { m.visible = true; m.scale.setScalar(Math.max(0.01, r)); m.position.y = -this.alt; } else { m.visible = false; m.scale.setScalar(0.001); }
          this.runs(g, a.o, r, SPD * this.atkRate(), R, 0xb090ff, undefined, HW);
          if (r < R) this.area(() => { if (!g.hit && Math.abs(hd(Pp.pos, a.o) - r) < HW && this.over() < 0.6) { g.hit = true; this.hit(DM.ring, 'aoe', a.o); Pp.vel.y = Math.max(Pp.vel.y, 4); Pp.addShake(0.9); } }, g, 0, { hit: false }, 0.6);
        }
        // (the rings stand round the spot it screamed from: it holds still till they are gone)
        this.pos.x = a.o.x; this.pos.z = a.o.z;
        const done = a.t > W + (n - 1) * GAP + R / SPD;
        if (done) this.ringsOff();
        return done;
      }
      ringsOff() { for (const m of this.J.rings) { m.visible = false; m.scale.setScalar(0.001); } }
      // 落石: up to the ceiling, hung head down by its feet (in the open: high in the air), screaming the rocks down round you (out of the marks)
      a_rocks(a, dt) {
        const Pp = Pl(), UP = 1.1, n = this.phase >= 2 ? 9 : 6;
        if (a.cy === undefined) { a.cy = this.ceilAt(this.pos.x, this.pos.z); a.hAlt = a.cy ? a.cy - 2.3 * K : 14; this.hint('rocks', '⚠ 落石 — 印から離れろ'); G.sfx.monster(this.pos, 'screech', 0.6, 0.8); }
        const hang = !!a.cy;
        if (a.t < UP) { this.altTo(a.hAlt, 4, dt); const k = seg(a.t, 0.3, UP); Object.assign(this.ps, hang ? { bp: PI / 2 * k, lg: -0.1, fold: k, wrap: 0.3 * k, flap: 1 - k } : { bp: 0.1, flap: 1, lift: 0.4 }); return false; }
        this.alt = lerp(this.alt, a.hAlt, Math.min(1, dt * 8));
        if (hang) Object.assign(this.ps, { bp: PI / 2, lg: -0.1, fold: 0.85, wrap: 0.35, flap: 0, jaw: 1, hp: 0.6 + 0.2 * Math.sin(a.t * 18) });
        else Object.assign(this.ps, { bp: -0.2, flap: 1, lift: 0.6, jaw: 1, hp: 0.5 });
        this.face(Pp.pos, dt, 2);
        if (!a.rk) {
          a.rk = []; G.sfx.monster(this.pos, 'screech', 1.4, 1.0); Pp.addShake(0.5);
          for (let i = 0; i < n; i++) {
            let p = null;
            for (let tr = 0; tr < 10 && !p; tr++) { const q = i < 3 ? Pp.pos.clone().addScaledVector(Pp.vel, (1.3 + i * 0.16) * (0.5 + 0.3 * i)).add(V(U.rand(-1, 1), 0, U.rand(-1, 1))) : Pp.pos.clone().add(V(U.rand(-11, 11), 0, U.rand(-11, 11))); q.y = 0; if (this.inHall(q.x, q.z, 2)) p = q; }
            if (p) { const T = 1.3 + i * 0.16; p.y = this.landY(p); a.rk.push({ c: p, T: a.t + T * this.atkRate(), done: false, tele: this.mark(p, 2.4, T * this.atkRate(), 0xff5030, 2.8) }); }
          }
        }
        for (const r of a.rk) if (!r.done && a.t >= r.T) {
          r.done = true; G.fx.debris(r.c.clone().setY(r.c.y + 9), (this.world.mats && this.world.mats.rock) || this.M.bone, 6, 0.35, 3);
          C().explode(r.c.clone().setY(r.c.y + 0.4), 2.4, DM.rock * this.dmgScale, { enemy: true, attacker: this.main, color: 0x7a6a58, knock: 5, shake: 0.4, fall: 60 }); // (fall: on whoever is over the blast, too)
          G.fx.dust(r.c.clone().setY(r.c.y + 0.2), V(0, 1, 0), 0x6a5a48, 8);
        }
        const last = Math.max(...a.rk.map((r) => r.T), UP);
        if (a.t < last + 0.4) return false;
        // let go and back into the air
        const k = seg(a.t, last + 0.4, last + 1.3);
        this.altTo(this.flyCap(), 3, dt); Object.assign(this.ps, { bp: lerp(hang ? PI / 2 : 0, 0.1, k), fold: lerp(0.85, 0, k), wrap: 0, flap: k, lg: 0.15 });
        return k >= 1;
      }
      // 這い寄り: down onto the floor near you (its landing marked), crawling on its wrists at you, then a bite before it (back off, or
      // out to the side). On the floor it takes more.
      a_crawl(a, dt) {
        const Pp = Pl(), LAND = 0.95, MAXC = 2.0, BW = Math.max(a.wind || 0.8, 0.7), REST = 1.1;
        a.ground = a.t > LAND * 0.6;
        if (!a.L) {
          const dh = this.playerDistH() || 1, dx = (Pp.pos.x - this.pos.x) / dh, dz = (Pp.pos.z - this.pos.z) / dh, step = Math.max(0, dh - 3.5);
          let L = null; for (let d = step; d >= 0 && !L; d -= 1.5) { const x = this.pos.x + dx * d, z = this.pos.z + dz * d; if (this.inHall(x, z, 4) && this.free(x, 1.6, z, 1.2) && this.clearTo(x, z, this.alt, 2)) L = V(x, 0, z); }
          if (!L && this.inHall(this.pos.x, this.pos.z, 2)) L = V(this.pos.x, 0, this.pos.z);   // (straight down where it is)
          if (!L) { this._why = 'crawl: no ground'; return true; }
          a.L = L; a.p0 = this.pos.clone(); a.a0 = this.alt; a.tele = this.mark(L, 2.8, (LAND / this.atkRate() + 0.15) * this.atkRate(), 0xff5030, 1.4); this.hint('crawl', '⚠ 這い寄り — 離れろ（地上は撃ちどき）');
          G.sfx.monster(this.pos, 'snarl', 0.6, 0.9);
        }
        if (a.t < LAND) {
          const k = sm(a.t / LAND); this.pos.set(lerp(a.p0.x, a.L.x, k), 0, lerp(a.p0.z, a.L.z, k)); this.alt = lerp(a.a0, GROUND, k);
          Object.assign(this.ps, { bp: 0.3, fold: 0.4 * k, lift: 0.4, flap: 1 - k }); this.face(Pp.pos, dt, 4); return false;
        }
        if (!a.landed) { a.landed = true; this.alt = GROUND; G.fx.dust(this.pos.clone().setY(0.1), V(0, 1, 0), 0x5a5048, 14); G.sfx.explosion(this.pos, 0.5); Pp.addShake(0.5); this.area(() => { if (hd(Pp.pos, this.pos) < 2.8 && Pp.pos.y < 1.5) this.hit(DM.land, 'aoe', this.pos.clone()); }); a.c0 = a.t; }
        this.alt = GROUND;
        if (!a.b) {
          // crawling: on its wrists, the body heaving from side to side
          Object.assign(this.ps, { bp: 0.05, cr: 1, flap: 0, fold: 0.2, lift: -0.1, hp: 0.15, jaw: 0.3, br: Math.sin(a.t * 9) * 0.12 }); this.pr = 10;
          this.face(Pp.pos, dt, 3.5);
          const dh = this.playerDistH(), f = this.fwd();
          if (dh > 3.5) this.groundMove(f.x, f.z, CRAWL[this.phase - 1] * this.speedK, dt, this.S.radius);
          if (Math.random() < dt * 6) G.fx.dust(this.pos.clone().setY(0.1), V(0, 1, 0), 0x5a5048, 2);
          if (dh < 6.5 || a.t > a.c0 + MAXC) { a.b = a.t; a.o = this.pos.clone().setY(0); a.f = f; a.lu = U.clamp(dh - 1, 0, 7); a.e = a.o.clone().addScaledVector(f, a.lu + 4.4); a.tl = G.fx.teleLine(a.o, a.e, 3.6, BW, 0xff5030); G.sfx.attackWind(this.pos, true); }
          return false;
        }
        const bt = a.t - a.b;
        if (bt < BW) { const k = seg(bt, 0, BW); Object.assign(this.ps, { bp: -0.25 * k, hp: 0.5 * k, jaw: k, cr: 0, fold: 0.3, lift: 0.3 * k, flap: 0 }); return false; }
        if (bt < BW + 0.25) {
          Object.assign(this.ps, { bp: 0.35, hp: -0.4, jaw: 0.1, cr: 0, fold: 0.3, lift: -0.2 }); this.pr = 26;
          if (bt < BW + 0.15) this.groundMove(a.f.x, a.f.z, a.lu / 0.15, dt, this.S.radius);   // (the lunge across the gap)
          if (!a.hitB && bt > BW + 0.1) {
            a.hitB = true; G.sfx.monster(this.pos, 'snarl', 1.0, 1.0); G.sfx.whoosh(0.5, 0.6);
            this.each(a, 0, {}, () => { const rx = Pp.pos.x - a.o.x, rz = Pp.pos.z - a.o.z, along = rx * a.f.x + rz * a.f.z;
            if (along > 0 && along < a.lu + 4.4 && segD(Pp.pos.x, Pp.pos.z, a.o, a.e) < 1.8 && Pp.pos.y < 2.3) { this.hit(DM.bite, 'melee', this.pos.clone()); Pp.vel.addScaledVector(a.f, 7); Pp.vel.y = Math.max(Pp.vel.y, 3.5); } });
          }
          return false;
        }
        if (bt < BW + 0.25 + REST) { Object.assign(this.ps, { bp: 0.2, hp: -0.1, cr: 0.3, fold: 0.3, lift: -0.15, jaw: 0.2 }); return false; }
        // up into the air again
        a.ground = false;
        const k = seg(bt, BW + 0.25 + REST, BW + REST + 1.0);
        this.altTo(this.flyCap(), 2.2, dt); Object.assign(this.ps, { bp: -0.3 * (1 - k), lift: 0.6, flap: 1.1, fold: 0 }); this.fr = 11;
        if (!a.up) { a.up = true; G.fx.dust(this.pos.clone().setY(0.1), V(0, 1, 0), 0x5a5048, 10); G.sfx.whoosh(0.6, 0.6); }
        return k >= 1;
      }

      // ---------------------------------------------------------------- fallen: its wings shot through, it drops and lies sprawled
      beginDown() {
        this.state = 'down'; this.dT = 0; this.act = null; this.wingAcc = 0; this.a0 = this.alt; this.ringsOff(); G.bosses.callOff(this);
        G.sfx.monster(this.pos, 'screech', 0.5, 1.1); G.ui.toastSmall('💫 翼を撃ち抜いた — 墜ちる！');
      }
      updDown(dt) {
        this.dT += dt; const t = this.dT, FALL = 0.55, LIE = 3.2;
        if (t < FALL) { this.alt = lerp(this.a0, GROUND * 0.8, (t / FALL) * (t / FALL)); Object.assign(this.ps, { bp: 0.4, br: 0.5, fold: 0.3, flap: 0, lift: 0.6, jaw: 0.6 }); this.pr = 8; return; }
        if (this.dLand && this.atGate()) { this.state = 'fight'; this.dLand = false; this.crashCd = 9; return; } // (it changes at once)
        if (!this.dLand) { this.dLand = true; G.fx.dust(this.pos.clone().setY(0.1), V(0, 1, 0), 0x5a5048, 18); G.sfx.explosion(this.pos, 0.6); Pl().addShake(0.6); }
        this.alt = GROUND * 0.8;
        if (t < FALL + LIE) { Object.assign(this.ps, { bp: 0.15, br: 0.25 + Math.sin(t * 3) * 0.05, fold: 0, lift: -0.25, flap: 0.08, jaw: 0.5 + 0.3 * Math.sin(t * 5), hp: -0.2 }); this.fr = 3; this.pr = 4; return; }
        const k = seg(t, FALL + LIE, FALL + LIE + 0.9);
        this.altTo(this.flyCap(), 2.2, dt); Object.assign(this.ps, { lift: 0.6, flap: 1.1, bp: -0.2 }); this.fr = 11;
        if (k >= 1) { this.state = 'fight'; this.dLand = false; this.crashCd = 9; this.recover(0.6); }
      }

      // ---------------------------------------------------------------- the change of phase: it rises, spreads the wings wide and screams
      beginShift() {
        this.phase = 2; this.state = 'shift'; this.shT = 0; this.act = null; this.ringsOff();
        this.speedK = 1.2;
        G.ui.toast(`🦇 ${this.def.name}が怒り狂う`, 'warn');
        G.sfx.monster(this.pos, 'screech', 0.45, 1.2); Pl().addShake(0.4);
      }
      updShift(dt) {
        this.shT += dt; const t = this.shT;
        this.altTo(this.flyCap() + 1.5, 2, dt); this.face(Pl().pos, dt, 2);
        Object.assign(this.ps, { bp: -0.5 * seg(t, 0, 0.6), lift: 1.0, flap: t < 0.8 ? 0.3 : 0.15, fold: 0, jaw: seg(t, 0.4, 0.8), hp: 0.5 }); this.fr = 3;
        if (!this.shR && t > 0.8) { this.shR = true; G.sfx.monster(this.pos, 'screech', 0.9, 1.2); G.fx.ring(this.pos.clone().setY(0.2), 16, 0xb090ff, 0.7); Pl().addShake(0.6); }
        if (t > 2.2) { this.state = 'fight'; this.cd = 0.6; }
      }

      // ---------------------------------------------------------------- the entrance: hung in the dark by its feet, wrapped in its wings;
      // the eyes open, it screams, lets go and spreads its wings as it falls
      updIntro(dt) {
        this.introT += dt; const t = this.introT, Pp = Pl();
        const cy = this.ceilAt(this.pos.x, this.pos.z), hang = !!cy;
        this.face(Pp.pos, dt, 0.8);
        if (t < 2.2) {
          Object.assign(this.ps, hang ? { bp: PI / 2, wrap: 1, fold: 1, flap: 0, lg: -0.1, jaw: 0, hp: 0.5 } : { bp: 0.1, wrap: 0.6, fold: 0.9, flap: 0.2, jaw: 0 });
          this.M.eye.emissiveIntensity = 2.2 * seg(t, 0.5, 1.0);
          if (t > 1.3 && !this.iS) { this.iS = true; G.sfx.monster(this.pos, 'screech', 0.55, 1.1); Pp.addShake(0.3); }
          if (t > 1.3) this.ps.jaw = 1;
          return;
        }
        const k = seg(t, 2.2, 3.6);
        this.altTo(this.flyCap(), 1.8, dt);
        Object.assign(this.ps, { bp: lerp(hang ? PI / 2 : 0.1, 0.1, k), wrap: 0, fold: 1 - k, flap: k, lift: 0.5, lg: 0.15 }); this.pr = 5;
        if (!this.iB && t > 3.0) { this.iB = true; G.sfx.monster(this.pos, 'roar', 0.5, 1.0); G.ui.banner && G.ui.banner(this.def.name, '— ' + this.def.title + ' —'); }
        if (t > 3.9) { this.state = 'fight'; this.cd = 0.8; }
      }

      // ---------------------------------------------------------------- the fall: the wings fold, it drops to the floor and lies there,
      // a wing twitching, then still
      updateDeath(dt) {
        this.deathT += dt; const t = this.deathT;
        if (this.dA0 === undefined) { this.dA0 = this.alt; this.ringsOff(); }
        Object.assign(this.ps, POSE0);
        const fall = c01(t / 1.1);
        this.alt = Math.max(GROUND * 0.7, lerp(this.dA0, GROUND * 0.7, fall * fall));
        Object.assign(this.ps, { bp: lerp(0.1, 0.5, fall), br: lerp(0, 0.9, seg(t, 0.6, 1.6)), fold: t < 1.1 ? 0.9 : lerp(0.9, 0.15, seg(t, 1.2, 1.8)), flap: t > 2 && t < 3 ? 0.15 : 0, lift: t < 1.1 ? 0.2 : -0.35, jaw: 0.7 - 0.6 * seg(t, 2, 4), hp: -0.3 });
        this.fr = 9; this.pr = t < 1.2 ? 8 : 4;
        if (t > 1.1 && !this.dL) { this.dL = true; G.fx.dust(this.pos.clone().setY(0.2), V(0, 1, 0), 0x5a5048, 20); G.sfx.explosion(this.pos, 0.8); Pl().addShake(0.6); }
        this.M.eye.emissiveIntensity = 2.2 * (1 - seg(t, 2.5, 4.2));
        this.root.position.set(this.pos.x, this.alt, this.pos.z); this.root.rotation.y = this.yaw;
        anim(this, dt);
        this.updateHits();
        if (t > 4.8) {
          this.dispose();
          G.bosses.active = null;
          G.bosses.defeated(this);
          return true;
        }
        return false;
      }
      updateHits() { this.look(); super.updateHits(); }
      look() {
        if (!this.J) return;
        if (this.mbI !== undefined && (this.mbI | 0) !== this.vk) this.setVariant(this.mbI | 0);
        this.J.rings.forEach((n, i) => this.ringAt(i, n, n.visible ? n.scale.x : 0, 0xb090ff, 0.8, 40));
      }
      kill() { super.kill(); this.ringsOff(); }
      extraDispose() { for (const m of (this.M && this.M.all) || []) m.dispose(); }
    };
  }

  // the attacks: k is what the group's big-move rule reads (multiboss.js: a swipe is a plain blow, all else a big move) and what the
  // fairness floors read (bosses5.js); onto, how high a floor it gets to (bosses.js)
  const ATTACKS = [
    { id: 'dive', k: 'swipe', min: 6, w: 2.6, wind: 1.3, p1: true, onto: 5 },
    { id: 'gust', k: 'breath', min: 3, max: 22, w: 1.8, wind: 1.75, onto: 6 },
    { id: 'rings', k: 'slam', w: 1.6, wind: 0.9, onto: 1.6 },
    { id: 'rocks', k: 'hail', min: 4, w: 1.4, onto: 99 },
    { id: 'crawl', k: 'swipe', max: 22, w: 2.4, wind: 0.8, onto: 2.2 },
    { id: 'chain', k: 'charge', min: 5, w: 2.6, wind: 1.3, reps: 3, phase: 2, onto: 5 },
  ];

  // ================================================================ setting up (every script has run)
  function install() {
    const BS = G.bosses; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    define();
    Bat.prototype.a_chain = Bat.prototype.a_dive;
    const def = { id: ID, name: '逆さ吊りの主', title: 'THE HANGING LORD', icon: '🦇', field: true,
      desc: '大縦坑の天井の闇に棲む主。翼を広げると広間を覆う。',
      mech: ['翼の膜が弱点 — 撃ち続けると墜ちて地上でもがく', '急降下は影から横へ・超音波の輪は跳ぶ・羽ばたきは柱の陰へ', '地上に降りている間は撃ちどき', 'HP50%で怒り狂い急降下が三連になる'] };
    if (!G.BOSS_BY_ID[ID]) G.BOSSES.push(def);
    G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b]));
    BS.CLS[ID] = Bat;
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['ice', 'fire'];
    { const mo = BS.multiOk; if (mo) BS.multiOk = (id) => id === ID || mo(id); }
    { const W = G.Warm, lk = W && W.lateKit; if (lk) W.lateKit = function () {
      const kit = lk.apply(this, arguments);
      try { const GM = G.game, ids = (GM && GM.bossIds) || []; if (kit && GM.stage === 'boss' && ids.includes(ID)) { const m = BS.buildModelOnly(ID, 5); if (m && m.root) kit.add(m.root); } } catch (e) { if (W.log) console.warn('warm kit fb_shaft', e); }
      return kit;
    }; }
  }
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {}).shaft = ID; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);
  G.FBossShaft = { BASE, DM, VAR, geo, POSE0, anim: (b, dt) => anim(b, dt) };
})();
