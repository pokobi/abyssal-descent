'use strict';
// Two fights against the clock at the gates: 防衛 (defense) and 狂宴 (feast).
//  defense: three 灯火 (beacons) stand as far from each other as the area's floor lets them (A2.place). Foes come in on and on, each
//    shown by a glow on the ground a moment before, and go for the nearest beacon standing - for you only for a few seconds after you
//    shot them, or with one blow when you come close (A2.aim). Hold the interact key by a beacon to mend it (your gun down meanwhile).
//    The clock runs from DEF.T and every kill takes some off it. At 0 what is left of the foes falls to dust; a boon for every beacon
//    still burning. All of them down: it is over DOWN s later, whatever still stands falls to dust too, the gates open, no boon.
//  feast: the clock runs from FEAST.T; every kill puts time back on it, up to FEAST.MAX. Foes come round you all the while. At 0 the rest
//    fall to dust; a boon for reaching the goal (the depth's ordinary fight's foes x FEAST.GOAL), a second for FEAST.GOAL2 times it, and there it ends at once.
// The host's page (or one alone) runs the clock, the kills, the beacons' strength and the foes coming in. A page that is shown another's
// fight (A2.follow, set from js/coop/arena2.js) runs the look of it from what it is told (A2.take) and says when its player mends (A2.say).
// Where it reaches into the rest:
//  - game.js: enterArea sets the fight up (A2.setup); updateObjective runs O.tick; onEnemyKilled calls O.onKill; clearArea asks O.spoils
//    (how many boons) and O.noRush (no 速攻 bonus); the boon screens one after another (reward 'many'); GM.yieldK - the share of a
//    foe's coins and things in this area (A2.yieldOf: the area as a whole pays about what an ordinary fight of the depth does)
//  - enemies.js target(): E.aimAt; combat.js: C.shotAt (a foe's shot that meets a beacon); weapons.js: A2.mending (no shot meanwhile)
//  - midsave.js: O.save / O.load; ui.js: the compass (A2.compass); game.js updateInteraction: A2.consider (the beacon to mend)
(function () {
  const A2 = (G.Arena2 = {});
  const U = G.U, V = U.V;
  let GM, P, E, C, I;
  A2.KINDS = ['defense', 'feast'];
  A2.TYPES = {
    defense: { name: '防衛', icon: '🏮', hint: '灯火を守り抜く・残った数だけ加護', color: '#e89a48', w: 1.4, min: 3 },
    feast: { name: '狂宴', icon: '🩸', hint: '倒すほど時間が延びる・撃破数で加護', color: '#c83c3c', w: 1.0, min: 3 },
  };
  Object.assign(G.Areas.TYPES, A2.TYPES);

  // ---------------- the numbers ----------------
  // defense: T the clock (s), KILL / KILL_ELITE taken off it by a kill, GAP0 -> GAP1 s between foes (of the depth's average toughness:
  // a tougher one waits longer) from the start to LATE s left, CAP foes at once, FAR_B / FAR_P m from any beacon / player where one
  // comes, TELL s of the glow before it, HITS the beacon's strength in the depth's skeleton slashes, MEND of it a second, SIZE how large it stands, REACH m to mend
  // from, LOW its share where it flickers and warns, SHOT s a foe shot goes for you, SWING m close enough for its one blow at you
  // (MEND 2026-12-18: half of what it was - a beacon from nothing to whole in 25 s)
  const DEF = A2.DEF = { T: 150, KILL: 2, KILL_ELITE: 6, GAP0: 4, GAP1: 1.5, LATE: 30, CAP: 14, FAR_B: 15, FAR_P: 10, TELL: 1.5, N: 3, FROM_START: 8, HITS: 40, MEND: 0.04, REACH: 3.4, SIZE: 1.8, LOW: 0.3, SHOT: 4, SWING: 3, SWING_T: 1.6, SWING_CD: 6, CO: 1.3, CO_MEND: 0.75 };
  // With more players (2026-12-20, harder): the kills of the whole team take off the clock what one player's would (a kill's share is cut by
  // foeMul, so the fight lasts as long as alone), the foes come DEF.CO times as fast and as many again on top of foeMul, and a mend goes at DEF.CO_MEND
  const coDef = () => A2.foeMul() > 1 || A2.follow();
  // feast: T the clock at the start, KILL / KILL_ELITE put back on it, MAX its top, GAP s between foes, CAP at once, R0..R1 m round a
  // player where they come, GOAL x the ordinary fight's foes, GOAL2 x the goal for a second boon, EXPECT x the goal as the kills counted on
  const FEAST = A2.FEAST = { T: 20, KILL: 2.5, KILL_ELITE: 6, MAX: 30, GAP: 1.2, CAP: 12, R0: 15, R1: 30, TELL: 1.0, GOAL: 2.5, GOAL2: 1.6, EXPECT: 1.3 };
  const DOWN = 1.6;  // (s from the last beacon's fall to the end: it is seen to fall)
  const WAIT = 2.5;  // (s after the area comes in before its clock runs)

  // hooks: set from js/coop/arena2.js. follow: this page shows another's fight. say(m): tell the one who runs it (a mend). others(): where
  // the other players stand (foes come away from them too). foeMul(): how many more foes for more players.
  A2.follow = () => false;
  A2.say = null;
  A2.others = () => [];
  A2.foeMul = () => 1;
  A2.onEnd = null;   // (the fight is over: its last state goes to the others before the area's clear does, so every page counts the same boons)

  let st = null;   // the fight now: { O, w, kind, n, beacons, tells, acc, next, pool, avgW, ... }
  A2.cur = () => st;   // (tests)

  // ---------------- what the depth's ordinary fight is ----------------
  // how many foes an ordinary fight of area n brings (game.js wavePlan: a budget of 1.8 average foes for each of the area's cap, at
  // least the cap, at most GM.FOE_MAX; curses that bring more are not counted)
  A2.combatFoes = (n) => { const cap = G.game.enemyCap(n); return Math.min(G.game.FOE_MAX, Math.max(2, Math.round(cap), Math.round(cap * 1.8))); };
  // the toughening a fight's foes get (game.js setupObjective)
  const toughHp = (n) => Math.min(1.3, 1.14 + n * 0.006), toughDmg = (n) => Math.min(1.18, 1.06 + n * 0.005);
  // a skeleton's slash in area n (enemies.js: ease x its damage x the level's x the area's), its level the middle of the two it can have
  A2.slashAt = function (n, mods) {
    const d = G.ENEMY_BY_ID.skeleton_normal, ease = n <= 2 ? 0.7 : n <= 4 ? 0.82 : n <= 7 ? 0.92 : 1;
    const dm = mods ? mods.dmg : G.Run.dmgMul(n) * toughDmg(n);
    return ease * (d ? d.dmg : 14) * G.Nums.foeDmg(G.Run.enemyLv(n) - 0.5) * dm;
  };
  A2.beaconHp = (n, mods) => Math.round(DEF.HITS * A2.slashAt(n, mods));
  A2.feastGoal = (n, mul) => Math.max(4, Math.round(A2.combatFoes(n) * FEAST.GOAL * (mul || 1)));
  const eliteP = (n) => Math.min(0.24, Math.max(0, n - 2) * 0.016);
  // the kills a defense brings when every foe is down some seconds after it came (ttk): the clock as it runs, the foes as they come
  A2.expectDefense = function (n, ttk, mul) {
    const m0 = mul || 1, pe = eliteP(n), cut = (DEF.KILL * (1 - pe) + DEF.KILL_ELITE * pe) / m0, dt = 0.1;
    mul = m0 * (m0 > 1 ? DEF.CO : 1);
    let left = DEF.T, acc = 0, kills = 0, t = 0; const due = [];
    while (left > 0 && t < 600) {
      acc += dt * (mul || 1) / gapAt(left);
      while (acc >= 1 && due.length < DEF.CAP * (mul || 1)) { acc -= 1; due.push(t + ttk); }
      if (acc > 1) acc = 1;
      for (let i = due.length - 1; i >= 0; i--) if (due[i] <= t) { due.splice(i, 1); kills++; left -= cut; }
      left -= dt; t += dt;
    }
    return kills;
  };
  const gapAt = (left) => DEF.GAP0 + (DEF.GAP1 - DEF.GAP0) * U.clamp((DEF.T - left) / (DEF.T - DEF.LATE), 0, 1);
  // the share of a foe's coins and things here: the whole area about what an ordinary fight pays (the clear's own coins are the same)
  A2.expectKills = (kind, n, mul) => (kind === 'feast' ? A2.feastGoal(n, mul) * FEAST.EXPECT : A2.expectDefense(n, 6, mul));
  A2.yieldOf = (kind, n, mul) => Math.min(1, A2.combatFoes(n) * (mul || 1) / Math.max(1, A2.expectKills(kind, n, mul)));

  // ---------------- where the beacons stand ----------------
  // As far from each other as can be, on the ground the area's foes walk (reached from the start), 8 m and more from it, out of water,
  // not by the void's edge, nor in a narrow way (the 5 x 5 m round it all floor at its height), not by a gate. Drawn from a stream of
  // its own (the same on every page: the area is the same). out.fails: candidates turned down.
  A2.place = function (w, seed) {
    const rg = new G.RNG(seed >>> 0), out = { list: [], fails: 0, cands: 0 };
    const sp = w.spawn, W = w.Wn, D = w.Dn, N = w.N;
    const ok = (x, z, i) => {
      if (w.reachMask && !w.reachMask[i]) return false;
      if (Math.hypot(x - sp.x, z - sp.z) < DEF.FROM_START) return false;
      if (w.npen[i] > 0.05 || (w.nearVoid && w.nearVoid(i))) return false;
      const y = w.nf[i], layer = Math.floor(i / N), c = i % N, cx = c % W, cz = (c / W) | 0;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const xx = cx + dx, zz = cz + dz; if (xx < 0 || zz < 0 || xx >= W || zz >= D) return false;
        const j = layer * N + zz * W + xx; if (w.nb[j] || !(Math.abs(w.nf[j] - y) < 0.45)) return false;
      }
      if ((w.waterZones || []).some((q) => x > q.x0 - 1 && x < q.x1 + 1 && z > q.z0 - 1 && z < q.z1 + 1 && y < (q.y || 0) + 0.55 && y > (q.y || 0) - 0.45 - (q.deep || 0))) return false; // (as water.js Wt.at, a metre round it)
      if ((w.exits || []).some((ex) => Math.hypot(ex.x - x, ex.z - z) < 6)) return false;
      if ((w.interactables || []).some((q) => q.pos && Math.abs(q.pos.y - y) < 2.5 && Math.hypot(q.pos.x - x, q.pos.z - z) < 2.4)) return false; // (not on a chest, nor against one)
      if (G.Arrival && G.Arrival.near && G.Arrival.near(x, z, 8)) return false;
      return true;
    };
    const cands = [];
    for (let k = 0; k < 90 && cands.length < 40; k++) {
      const c = w.randomOpenCell(rg, (x, z, i) => { const r = ok(x, z, i); if (!r) out.fails++; return r; });
      if (!c) continue;
      if (!cands.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < 2)) cands.push(c);
    }
    out.cands = cands.length;
    // the three with the widest least gap between them (then the widest sum)
    let best = null, bs = -1;
    const n = cands.length;
    if (n >= 3) {
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        const ab = Math.hypot(cands[a].x - cands[b].x, cands[a].z - cands[b].z);
        if (ab <= bs) continue;
        for (let c = b + 1; c < n; c++) {
          const ac = Math.hypot(cands[a].x - cands[c].x, cands[a].z - cands[c].z), bc = Math.hypot(cands[b].x - cands[c].x, cands[b].z - cands[c].z);
          const s = Math.min(ab, ac, bc) + (ab + ac + bc) * 1e-4;
          if (s > bs) { bs = s; best = [cands[a], cands[b], cands[c]]; }
        }
      }
    } else best = cands.slice();
    out.list = best || [];
    return out;
  };

  // ---------------- the beacon: a stone plinth, a brazier on it, its fire ----------------
  // the beacon itself lit up, seen through walls from anywhere: its rim and a thin wash of colour over it (shineK), amber; whiter and
  // beating while it is struck at; red, stronger, with a shaft of light over it when it is near to going out - the most when both
  const shineMat = () => new THREE.ShaderMaterial({ name: 'beacon-shine', transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { col: { value: new THREE.Color(0xffa040) }, k: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 col; uniform float k; varying vec3 vN; varying vec3 vV; void main(){ float r = 1. - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(col * k * (0.16 + 1.1 * r * r), 1.); }' });
  // the shaft of light: soft toward its sides, out of nothing over the flame and into nothing above
  const beamMat = () => new THREE.ShaderMaterial({ name: 'beacon-beam', transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { col: { value: new THREE.Color(0xff5028) }, k: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vH; void main(){ vH = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 col; uniform float k; varying vec3 vN; varying vec3 vV; varying float vH; void main(){ float c = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(col * k * c * c * c * smoothstep(0., 0.12, vH) * (1. - smoothstep(0.35, 1., vH)), 1.); }' });
  const COL_OK = new THREE.Color(0xff9a38), COL_HIT = new THREE.Color(0xffd090), COL_LOW = new THREE.Color(0xff3018);
  let coalMat0 = null;
  function build(w, c, i) {
    const g0 = new THREE.Group(), g = new THREE.Group(), S = DEF.SIZE; g0.position.set(c.x, c.y, c.z); g.scale.setScalar(S); g0.add(g);
    const M = w.mats || {}, stone = M.trim || M.wall || M.block || new THREE.MeshStandardMaterial({ color: 0x777066, roughness: 0.9 });
    const iron = M.iron || M.dark || stone;
    const ph = (i + 1) * 1.37;
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.44, 8), stone); plinth.position.y = 0.22; plinth.rotation.y = ph; g.add(plinth);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.4, 0.07, 8), stone); cap.position.y = 0.475; cap.rotation.y = ph + 0.39; g.add(cap);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 0.08, 8), stone); foot.position.y = 0.04; foot.rotation.y = ph + 0.2; g.add(foot);
    for (const o of [plinth, cap, foot]) { o.castShadow = true; o.receiveShadow = true; }
    // the brazier (gfx.js PROP.brazier), its coals glowing with its fire
    const bz = new THREE.Group(); bz.position.y = 0.51; bz.scale.setScalar(0.8); bz.rotation.y = ph * 2; g.add(bz);
    if (!coalMat0) coalMat0 = new THREE.MeshStandardMaterial({ color: 0x2a1408, emissive: 0xff5a18, emissiveIntensity: 1.2, roughness: 0.95 });
    const coal = coalMat0.clone();
    const parts = G.GFX && G.GFX.propGeo ? G.GFX.propGeo('brazier') : null;
    if (parts) for (const q of parts) { const m = new THREE.Mesh(q.g, q.m === 'dark' ? coal : (M[q.m] || iron)); m.castShadow = true; bz.add(m); }
    else { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.2, 0.3, 10, 1, true), iron); b.position.y = 0.85; bz.add(b); const k = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 5, 0, 6.3, 0, 1.2), coal); k.position.y = 0.7; bz.add(k); }
    // the ground it can be mended from: a faint ring
    const ringM = new THREE.MeshBasicMaterial({ color: 0xffa04a, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(DEF.REACH - 0.07, DEF.REACH, 48), ringM); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g0.add(ring);
    const shine = shineMat(), solid = []; g.traverse((o) => { if (o.isMesh) solid.push(o); });
    for (const o of solid) { const h = new THREE.Mesh(o.geometry, shine); h.renderOrder = 7; h.raycast = () => {}; h.frustumCulled = false; o.add(h); }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.75, 30, 20, 1, true), beamMat()); beam.position.y = 17; beam.renderOrder = 6; beam.raycast = () => {}; beam.visible = false; g0.add(beam);
    w.group.add(g0);
    const col = w.addCollider(c.x - HALF, c.y, c.z - HALF, c.x + HALF, c.y + 1.2 * S, c.z + HALF, { surf: 'stone' });
    // its fire: a light whose flame the world draws (game.js updateWorldFx: flame tongues, its crackle)
    const fp = V(c.x, c.y + (0.51 + 0.8 * 0.86) * S, c.z);
    w.addLight(c.x, c.y + 3.1, c.z, { flame: 2.7, intensity: 17, range: 19, prio: 1.4, fp });
    const light = w.lightSources[w.lightSources.length - 1];
    const b = { i, x: c.x, y: c.y, z: c.z, pos: V(c.x, c.y, c.z), fp, g: g0, bz, coal, ring, shine, beam, light, col, hp: 1, max: 1, alive: true, shown: 'ok', ph, field: null, hitT: -9, sparkT: 0, hotK: 0, bellT: 0 };
    b.tgt = { pos: b.pos, eye: V(c.x, c.y + 1.7, c.z), vel: V(), invisible: false, isPlayer: false, ally: { hurt: (d) => hurt(b, d) }, beacon: b };
    return b;
  }
  // the ways to it: a flow field of its own, as the player's (world.js updateFlow), for the foes that go for it
  function flowTo(w, b) {
    if (!w.ndist || !w.updateFlow) return;
    const nd = w.ndist;
    if (!b.field || b.field.length !== nd.length) b.field = new nd.constructor(nd.length).fill(Infinity);
    w.ndist = b.field;
    try { w.updateFlow(b.x, b.z, b.y + 0.2); } finally { w.ndist = nd; }
  }
  function hurt(b, d) {
    if (!st || !b.alive || !(d > 0)) return;
    const now = GM.time;
    if (now - b.sparkT > 0.12) { b.sparkT = now; G.fx.sparks(V(b.x, b.y + 1.5, b.z), null, 9, 0xffb070, 5); if (G.sfx.impact) G.sfx.impact(V(b.x, b.y + 1.5, b.z), 'metal'); }
    b.hitT = now;
    if (A2.follow()) return;   // (the one who runs it counts it)
    b.hp = Math.max(0, b.hp - d);
    if (b.hp <= 0) b.alive = false;
  }
  A2.hurt = hurt;
  // how it looks for how strong it is: the fire smaller and unsteady below LOW, out and the brazier knocked off when it falls
  function look(b, dt) {
    const k = b.hp / Math.max(1, b.max), t = GM.time;
    const want = !b.alive ? 'dead' : k < DEF.LOW ? 'low' : 'ok';
    if (want !== b.shown) {
      const was = b.shown; b.shown = want;
      if (want === 'dead') fall(b);
      else if (want === 'low' && was === 'ok' && st && !st.O.done) {
        G.ui.toast('🏮 灯火が消えかけている', 'warn'); G.sfx.ui('deny');
      }
    }
    shineTick(b, dt, k, t);
    if (b.shown === 'dead') {
      if (b.fallT < 1) { b.fallT = Math.min(1, b.fallT + dt * 2.2); const e = 1 - Math.pow(1 - b.fallT, 3); b.bz.rotation.z = e * 1.45; b.bz.position.set(e * 0.42, 0.51 - e * 0.36, 0); }
      return;
    }
    const L = b.light, low = b.shown === 'low', hit = t - b.hitT < 0.15;
    const fl = low ? 0.9 + 0.55 * Math.abs(Math.sin(t * 9.3 + b.ph)) * (0.6 + 0.4 * Math.sin(t * 23 + b.ph * 3)) : 2.0 + 0.7 * k;
    L.flame = fl * (hit ? 0.8 : 1); L.intensity = (low ? 8 + 6 * Math.abs(Math.sin(t * 11 + b.ph)) : 14 + 4 * k); L.emit = true;
    b.coal.emissiveIntensity = low ? 0.5 + 0.4 * Math.abs(Math.sin(t * 7 + b.ph)) : 1.2;
    b.ring.material.color.setHex(low ? 0xff4a30 : 0xffa04a);
    b.ring.material.opacity = (low ? 0.14 + 0.1 * Math.abs(Math.sin(t * 5)) : 0.08) + (st && st.mend && st.mend.b === b ? 0.18 : 0);
  }
  // its highlight, its shaft of light and its alarm: struck at in the last 1.5 s / near to going out / both
  function shineTick(b, dt, k, t) {
    const U1 = b.shine.uniforms;
    if (!b.alive || (st && st.O.done) || GM.areaCleared) { U1.k.value = Math.max(0, U1.k.value - dt * 2); b.beam.visible = false; return; }
    const hot = t - b.hitT < 1.5, low = k < DEF.LOW;
    b.hotK = U.damp(b.hotK, hot ? 1 : 0, hot ? 14 : 3, dt);
    // (close to it the flame itself tells: the highlight thins out from 14 m to 5 m, less so while it needs you)
    const d = Math.hypot(P.pos.x - b.x, P.pos.z - b.z), near = U.clamp((d - 5) / 9, 0, 1), far = U.lerp(low || hot ? 0.3 : 0.1, 1, near);
    const beat = Math.pow(0.5 + 0.5 * Math.sin(t * (low ? (hot ? 17 : 8) : hot ? 11 : 2.2) + b.ph), 2);
    U1.col.value.copy(low ? COL_LOW : COL_OK); if (!low) U1.col.value.lerp(COL_HIT, b.hotK * beat);
    U1.k.value = far * (low ? 1.3 + 0.9 * beat + b.hotK * (0.5 + 1.1 * beat) : 0.6 + 0.12 * beat + b.hotK * (0.35 + 0.9 * beat));
    const bo = (low ? 0.2 + 0.12 * beat : 0) + b.hotK * (low ? 0.2 : 0.14) * (0.4 + 0.6 * beat);
    b.beam.visible = bo > 0.005; b.beam.material.uniforms.k.value = bo * U.lerp(0.8, 2.2, near); b.beam.material.uniforms.col.value.setHex(low ? 0xff3018 : 0xffa850);
    // (heard wherever you are: one bar for the area, the worst off beats it - a single stroke, or two in haste)
    if (hot && st && st.O.wait <= 0 && t >= b.bellT && t >= (st.bellT || 0)) { b.bellT = t + (low ? 1.1 : 2.4); st.bellT = t + 0.45; if (G.sfx.beacon) G.sfx.beacon(low ? 1 : 0); }
  }
  function fall(b, quiet) {
    b.fallT = 0; b.alive = false; b.hp = 0;
    const at = V(b.x, b.y + 1.9, b.z);
    G.fx.smoke(at, 20, 1.9, 0x2a2420, 1.4, 2.2); G.fx.sparks(at, null, 36, 0xff8a30, 8);
    for (let i = 0; i < 16; i++) G.fx.flameLick(b.x + U.rand(-1.1, 1.1), b.y + 0.1, b.z + U.rand(-1.1, 1.1), 0.9, 0xff7a28);
    if (G.sfx.explosion) G.sfx.explosion(at, 0.35);
    if (G.sfx.impact) G.sfx.impact(at, 'metal');
    const L = b.light; L.flame = 0; L.intensity = 0; L.emit = false;
    b.coal.emissiveIntensity = 0; b.coal.color.setHex(0x161210);
    b.ring.material.color.setHex(0x605850); b.ring.material.opacity = 0.05;
    if (st && !st.O.done && !quiet) { const n = st.beacons.filter((q) => q.alive).length; G.ui.feed(`🏮 灯火が倒れた（残り${n}）`, 'big'); G.ui.banner('灯火が倒れた', n ? `— 残り ${n} —` : '— 全ての灯火が消えた —'); }
  }

  // ---------------- the foes' aim ----------------
  // In a defense a foe goes for the nearest beacon standing; for you (the player it would go for) for SHOT s after it was shot or struck
  // by anyone, and for one blow (SWING_T s, then not again for SWING_CD) when you come within SWING m.
  function aim(e) {
    const now = GM.time;
    if (E.tauntAny(e)) return null;
    if (now - (e.hitByT ?? -99) < DEF.SHOT) return null;
    if (e._a2sw > now) return null;
    if (!P.dead && Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) < DEF.SWING && Math.abs(e.pos.y - P.pos.y) < 2.5 && !(e._a2cd > now)) { e._a2sw = now + DEF.SWING_T; e._a2cd = now + DEF.SWING_CD; return null; }
    if (e._a2b && e._a2b.alive && e._a2bT > now) return e._a2b;
    let best = null, bd = Infinity;
    for (const b of st.beacons) if (b.alive) { const d = Math.hypot(b.x - e.pos.x, b.z - e.pos.z) + Math.abs(b.y - e.pos.y) * 2; if (d < bd) { bd = d; best = b; } }
    e._a2bT = now + 0.6;
    return best;
  }
  // where on a beacon a foe at p looks and strikes: a point just off its side toward the foe, never one inside the stone (which stands
  // taller than that: nothing had a clear sight of it, and no foe struck)
  const HALF = 0.66, OFF = 0.3;
  function faceOf(b, p) {
    const dx = p.x - b.x, dz = p.z - b.z, m = Math.max(Math.abs(dx), Math.abs(dz)), k = m > 1e-3 ? Math.min(1, (HALF + OFF) / m) : 0;
    b.tgt.eye.set(b.x + (k ? dx * k : HALF + OFF), b.y + 1.3, b.z + dz * k);
  }
  A2.faceOf = faceOf;
  function install() {
    E = G.enemies; C = G.combat;
    const Ep = E.Enemy && E.Enemy.prototype; if (!Ep || Ep._a2) return;
    Ep._a2 = true;
    const upd = Ep.update;
    // (each frame of a foe: whom it goes for, and the ways to that beacon while it does)
    Ep.update = function (dt) {
      if (!st || st.kind !== 'defense' || st.O.done || A2.follow() || !this.alive || this.dying || this.ally || this.custom || this.boss || this.isTarget) { this._a2t = null; return upd.call(this, dt); }
      const b = aim(this); if (b) { this._a2b = b; faceOf(b, this.pos); }
      this._a2t = b ? b.tgt : null;
      const w = G.world;
      if (!b || !b.field || !w || !w.ndist || b.field.length !== w.ndist.length) return upd.call(this, dt);
      const nd = w.ndist; w.ndist = b.field;
      try { return upd.call(this, dt); } finally { w.ndist = nd; }
    };
    E.aimAt = (e) => (e._a2t && e._a2t.beacon.alive ? e._a2t : null);
    // a foe's shot that meets a beacon (combat.js): it stops there; one that bursts, bursts there
    C.shotAt = function (p, step, dir, detonate) {
      if (!st || st.kind !== 'defense' || !st.beacons) return false;
      const a = p.pos;
      for (const b of st.beacons) {
        if (!b.alive) continue;
        if (Math.abs(a.x - b.x) > step + 2 || Math.abs(a.z - b.z) > step + 2) continue;
        for (let k = 0; k <= 4; k++) {
          const s = step * k / 4, qx = a.x + dir.x * s, qy = a.y + dir.y * s, qz = a.z + dir.z * s;
          if (qy < b.y || qy > b.y + 2.7) continue;
          if (Math.hypot(qx - b.x, qz - b.z) < 1.0 + (p.radius || 0.1)) { // (its corners too)
            p.pos.set(qx, qy, qz);
            if (p.explode && detonate) { detonate(p); hurt(b, p.dmg * 0.6); } else { hurt(b, p.dmg); G.fx.sparks(p.pos, null, 6, 0xffa080, 4); }
            return true;
          }
        }
      }
      return false;
    };
  }

  // ---------------- setting up the fight ----------------
  A2.setup = function (n, kind) {
    GM = G.game; P = G.player; I = G.input; install();
    const w = G.world, T = A2.TYPES[kind], mul = A2.foeMul();
    GM.areaMods.hp *= toughHp(n); GM.areaMods.dmg *= toughDmg(n);
    const O = GM.objective = { kind, a2: true, title: T.name, icon: T.icon, done: false, noRush: true, wait: WAIT, kills: 0, spawned: 0, left: kind === 'feast' ? FEAST.T : DEF.T, max: kind === 'feast' ? FEAST.MAX : DEF.T };
    const pool = GM.enemyPool(n), sw = pool.reduce((s, p) => s + p[1], 0) || 1;
    st = { O, w, kind, n, beacons: [], tells: [], acc: 0.6, next: null, pool, avgW: Math.max(0.05, pool.reduce((s, p) => s + GM.foeWeight(p[0]) * p[1], 0) / sw), mend: null, mendT: -9, saidT: 0, sayS: 0, sec: -1, endSaid: false, mul };
    GM.yieldK = A2.yieldOf(kind, n, mul);
    if (kind === 'defense') {
      const pl = A2.place(w, (GM.seed ^ U.hashStr('beacon' + n)) >>> 0);
      st.place = pl;
      const max = A2.beaconHp(n, GM.areaMods);
      pl.list.forEach((c, i) => { const b = build(w, c, i); b.hp = b.max = max; st.beacons.push(b); });
      if (!st.beacons.length) { const b = build(w, { x: w.spawn.x, y: 0, z: w.spawn.z - 6 }, 0); b.hp = b.max = max; st.beacons.push(b); }
      for (const b of st.beacons) flowTo(w, b);
      st.flowT = 3;
      O.text = () => `灯火を守れ — 残り <b>${Math.ceil(Math.max(0, O.left))}</b>秒`;
      O.sub = () => (O.wait > 0 ? '敵が現れる…' : st.beacons.some((b) => b.alive) ? `灯火 <b>${st.beacons.filter((b) => b.alive).length}/${st.beacons.length}</b>・倒すと時間が縮む` : '灯火が全て倒れた・加護なし');
      O.segs = () => st.beacons.map((b) => ({ w: 1, k: b.alive ? Math.max(0.01, b.hp / b.max) : 0 }));
    } else {
      O.goal = A2.feastGoal(n, mul); O.goal2 = Math.ceil(O.goal * FEAST.GOAL2);
      O.text = () => `倒し続けろ — 撃破 <b>${O.kills}/${O.kills >= O.goal ? O.goal2 : O.goal}</b>`;
      O.sub = () => (O.wait > 0 ? '敵が現れる…' : `残り <b>${Math.ceil(Math.max(0, O.left))}</b>秒・倒すと時間が延びる`);
      O.segs = () => [{ w: O.goal, k: Math.min(1, O.kills / O.goal) }, { w: O.goal2 - O.goal, k: U.clamp((O.kills - O.goal) / (O.goal2 - O.goal), 0, 1) }];
    }
    O.tick = tick;
    O.onKill = onKill;
    O.spoils = () => {
      if (kind === 'defense') { const k = st && st.O === O ? st.beacons.filter((b) => b.alive).length : 0; return { reward: k > 0 ? 'many' : 'none', k }; }
      const k = O.kills >= O.goal2 ? 2 : O.kills >= O.goal ? 1 : 0;
      return { reward: k > 0 ? 'many' : 'none', k };
    };
    O.save = () => ({ l: r2(O.left), k: O.kills, w: r2(O.wait), h: st.beacons.map((b) => Math.round(b.hp)), g: O.goal });
    O.load = (x) => {
      if (!x || !st || st.O !== O) return;
      O.left = +x.l || 0; O.kills = x.k | 0; O.wait = Math.max(0, +x.w || 0); if (x.g) { O.goal = x.g; O.goal2 = Math.ceil(O.goal * FEAST.GOAL2); }
      (x.h || []).forEach((h, i) => { const b = st.beacons[i]; if (!b) return; b.hp = Math.min(b.max, +h || 0); if (b.hp <= 0) { b.alive = false; b.shown = 'dead'; fall(b, true); b.fallT = 0.99; } });
    };
    hud.reset();
  };
  const r2 = (v) => Math.round(v * 100) / 100;

  // ---------------- the frame ----------------
  function tick(dt) {
    const O = GM.objective;
    if (!st || st.O !== O || G.world !== st.w) return;
    for (const b of st.beacons) look(b, dt);
    hud.update(dt);
    if (GM.areaCleared || O.done) { mendEnd(); return; }
    mendTick(dt);
    if (O.wait > 0) { O.wait -= dt; if (O.wait <= 0) startCue(); return; }
    O.left = Math.max(0, O.left - dt);
    if (A2.follow()) return;
    // the ways to the beacons, again now and then (doors, walls broken)
    if (st.kind === 'defense') { st.flowT -= dt; if (st.flowT <= 0) { st.flowT = 3; for (const b of st.beacons) if (b.alive) flowTo(st.w, b); } }
    const standing = st.kind !== 'defense' || st.beacons.some((b) => b.alive);
    if (standing) tells(dt);
    if (O.left <= 0) { end(); return; }
    if (st.kind === 'feast' && O.kills >= O.goal2) { end(); return; }
    if (!standing) {
      allDown();
      if ((st.downT -= dt) <= 0) end();
      return;
    }
    feed(dt);
  }
  function end() { if (A2.onEnd) A2.onEnd(); GM.clearArea(); }
  function allDown() { if (st.downT !== undefined) return; st.downT = DOWN; G.ui.toast('🏮 灯火が全て倒れた', 'warn'); G.sfx.ui('deny'); }
  function startCue() {
    const O = st.O;
    if (st.kind === 'feast') { G.ui.banner('狂宴', `— 撃破 ${O.goal} で加護 —`); if (G.sfx.survive) G.sfx.survive('start'); else if (G.sfx.bell) G.sfx.bell(); }
    else { G.ui.banner('防衛', `— ${Math.round(DEF.T)}秒 灯火を守り抜け —`); if (G.sfx.bell) G.sfx.bell(); }
  }
  const hostile = () => { let h = 0; for (const e of G.enemies.list) if (e.alive && !e.boss && !e.ignoreCount && !e.custom && !e.ally && e.def.id !== 'mimic_gold') h++; return h; };
  // the foes coming in: one of the depth's every gap (by its toughness), each shown by the glow first
  function feed(dt) {
    const F = st.kind === 'feast', mul = A2.foeMul() * (!F && A2.foeMul() > 1 ? DEF.CO : 1), cap = Math.round((F ? FEAST.CAP : DEF.CAP) * mul);
    const gap = (F ? FEAST.GAP : gapAt(st.O.left)) / mul;
    if (!st.next) st.next = U.weighted(st.pool, (p) => p[1])[0];
    const need = GM.foeWeight(st.next) / st.avgW;
    st.acc = Math.min(need + 1, st.acc + dt / gap);
    if (st.acc < need || hostile() + st.tells.length >= cap || (st.missT = (st.missT || 0) - dt) > 0) return;
    const at = spot(F, st.next);
    if (!at) { st.missT = 0.4; return; }
    st.acc -= need;
    const def = st.next; st.next = null;
    const tell = F ? FEAST.TELL : DEF.TELL;
    G.fx.telegraph(V(at.x, at.y, at.z), def.big ? 1.6 : 1.1, tell, 0xe0a040);
    st.tells.push({ at, def, t: tell });
  }
  function tells(dt) {
    for (let i = st.tells.length - 1; i >= 0; i--) {
      const q = st.tells[i]; q.t -= dt;
      if (q.t > 0) continue;
      st.tells.splice(i, 1);
      const e = GM.spawnEnemy({ def: q.def, at: q.at, wave: true });
      if (!e) continue;
      e.a2 = true; st.O.spawned++;
      G.fx.smoke(V(q.at.x, q.at.y + 0.3, q.at.z), 8, 1, 0x3a3028, 0.8, 1);
    }
  }
  // where one comes: away from the beacons and from every player (defense), or round a player (feast)
  const rnd = { next: Math.random };
  // (a tall one: where its whole height fits, enemies.js E.fits; nowhere such, anywhere open)
  function spot(F, def) { const fit = G.enemies.fits(def); return (fit && place(F, fit)) || place(F, null); }
  function place(F, fit) {
    const w = st.w, me = P.dead ? [] : [P.pos], ppl = me.concat(A2.others());
    const near = (x, z, r) => ppl.some((p) => Math.hypot(p.x - x, p.z - z) < r) || st.tells.some((q) => Math.hypot(q.at.x - x, q.at.z - z) < 2);
    const reach = (i, x, z) => (!w.reachMask || w.reachMask[i]) && (!fit || fit(x, z, i));
    if (F) {
      if (!ppl.length) return null;
      const c0 = ppl[Math.floor(Math.random() * ppl.length)];
      return w.randomOpenCell(rnd, (x, z, i) => { if (!reach(i, x, z)) return false; const d = Math.hypot(x - c0.x, z - c0.z); return d >= FEAST.R0 && d <= FEAST.R1 && !near(x, z, FEAST.R0 * 0.8); });
    }
    for (const k of [1, 0.66]) {
      const c = w.randomOpenCell(rnd, (x, z, i) => reach(i, x, z) && !near(x, z, DEF.FAR_P * k) && st.beacons.every((b) => Math.hypot(b.x - x, b.z - z) >= DEF.FAR_B * k) && !(G.Arrival && G.Arrival.near(x, z, 8)));
      if (c) return c;
    }
    return null;
  }
  function onKill(e) {
    const O = st && st.O; if (!O || O !== GM.objective || O.done || A2.follow()) return;
    if (O.wait > 0) return;
    O.kills++;
    if (st.kind === 'feast') O.left = Math.min(FEAST.MAX, O.left + (e.elite ? FEAST.KILL_ELITE : FEAST.KILL));
    else O.left = Math.max(0, O.left - (e.elite ? DEF.KILL_ELITE : DEF.KILL) / Math.max(1, A2.foeMul()));
  }

  // ---------------- mending ----------------
  const aimP = new THREE.Vector3();
  // (game.js updateInteraction): a beacon standing and not whole, looked at from within REACH m
  A2.consider = function (consider) {
    if (!st || st.kind !== 'defense' || st.O.done || GM.areaCleared || P.dead) return;
    // (looked at anywhere from its foot to its fire: the point of it at the height you look at)
    const ey = G.camera.position.y, s = Math.tan(U.clamp(P.pitch, -1.3, 1.3));
    for (const b of st.beacons) if (b.alive && b.hp < b.max - 0.5) consider(aimP.set(b.x, U.clamp(ey + s * Math.hypot(P.pos.x - b.x, P.pos.z - b.z), b.y + 0.3, b.fp.y + 0.3), b.z), 1.0, { type: 'beacon', b, prompt: A2.prompt }, 4.8);
  };
  A2.prompt = function (best, I2) {
    const b = best.b, k = b.hp / b.max, pct = Math.floor(k * 100), dh = Math.hypot(P.pos.x - b.x, P.pos.z - b.z);
    const inReach = dh <= DEF.REACH + 0.2;
    G.ui.showInteract({ key: 'a2b' + b.i + ':' + pct + (inReach ? '' : 'f'), icon: '🏮', name: '灯火', rc: k < DEF.LOW ? '#ff6a4a' : '#ffb060', cat: `耐久 ${pct}%`, desc: '', action: inReach ? '長押しで修理' : null });
    if (!inReach || !(I2 || I).down('interact') || P.handsBlocked && P.handsBlocked()) return;
    const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - (st.mendT || now)) / 1000));
    if (!st.mend || st.mend.b !== b) { st.mend = { b, pryT: 0 }; if (G.sfx.mech) G.sfx.mech('grab'); }
    st.mendT = now;
    const add = b.max * DEF.MEND * (coDef() ? DEF.CO_MEND : 1) * dt;
    b.hp = Math.min(b.max, b.hp + add);
    if (A2.follow() && A2.say) { st.sayS += dt; if (now - st.saidT > 200) { A2.say({ i: b.i, s: r2(st.sayS), a: GM.area }); st.saidT = now; st.sayS = 0; } }
    const M = st.mend; M.pryT -= dt;
    if (M.pryT <= 0) { M.pryT = 0.32; if (G.sfx.chestPry) G.sfx.chestPry(0.4 + 0.5 * k, b.fp, true); if (Math.random() < 0.6) G.fx.sparks(b.fp.clone(), null, 3, 0xffc070, 2); }
    G.ui.holdRing(Math.min(0.999, b.hp / b.max), 'pry', { center: '🏮', label: '修理中…', cls: 'search' });
  };
  // a mend another player says it made (js/coop/arena2.js, on the host): s seconds by beacon i, from where that one stands
  A2.mend = function (i, s, from, area) {
    if (!st || st.kind !== 'defense' || st.O.done || area !== GM.area) return;
    const b = st.beacons[i]; if (!b || !b.alive || !from) return;
    if (Math.hypot(from.x - b.x, from.z - b.z) > DEF.REACH + 1.5) return;
    b.hp = Math.min(b.max, b.hp + b.max * DEF.MEND * (coDef() ? DEF.CO_MEND : 1) * U.clamp(+s || 0, 0, 0.5));
  };
  // the hands busy with it: no shot (weapons.js), a held stop of a moment after letting go
  A2.mending = () => !!(st && st.mend && performance.now() - st.mendT < 150);
  A2.mendOf = () => (st && st.mend ? st.mend.b : null);   // (the beacon being mended: itemanim.js, how the hands end)
  function mendTick() {
    if (st.mend && performance.now() - st.mendT > 150) mendEnd();
    st.near = false;
    if (st.kind === 'defense' && !P.dead) for (const b of st.beacons) if (b.alive && b.hp < b.max - 0.5 && Math.hypot(P.pos.x - b.x, P.pos.z - b.z) <= DEF.REACH) st.near = true;
    // (a phone: the interact button shows by a beacon to mend - mobile.js G.mHoldUse, kept with what was there)
    if (G.mHoldUse !== holdUse) { prevHold = G.mHoldUse; G.mHoldUse = holdUse; }
  }
  let prevHold = null;
  const holdUse = () => !!(st && st.near && !st.O.done) || !!(prevHold && prevHold());
  function mendEnd() {
    if (!st || !st.mend) return;
    if (A2.follow() && A2.say && st.sayS > 0) { A2.say({ i: st.mend.b.i, s: r2(st.sayS), a: GM.area }); st.sayS = 0; }
    st.mend = null;
  }

  // ---------------- told by the one who runs it ----------------
  // the state as it stands (for the others), and taken in: l the clock, k the kills, h each beacon's strength, w the wait, g the goal,
  // y a foe's share of coins and things (worked out for how many play: a guest's page counted for one)
  A2.state = function () {
    if (!st || st.O !== GM.objective || GM.area !== st.n) return null;
    const O = st.O;
    return { t: 'sg', a: GM.area, k: st.kind, l: Math.round(O.left * 10) / 10, kl: O.kills, w: O.wait > 0 ? 1 : 0, g: O.goal || 0, y: r2(GM.yieldK * 100) / 100, h: st.beacons.map((b) => (b.alive ? Math.max(1, Math.round(b.hp)) : 0)), x: st.beacons.length ? Math.round(st.beacons[0].max) : 0 };
  };
  A2.take = function (m) {
    if (!st || st.O !== GM.objective || m.a !== GM.area || m.k !== st.kind) return;
    const O = st.O;
    if (Math.abs(O.left - m.l) > 0.4 || m.l > O.left) O.left = m.l;
    O.kills = m.kl | 0;
    if (m.y > 0) GM.yieldK = m.y;
    if (!m.w && O.wait > 0) { O.wait = 0; if (st.kind === 'feast' ? !(m.kl > 2) : m.l > DEF.T - 6) startCue(); } // (not for one who comes in halfway)
    if (m.g && m.g !== O.goal) { O.goal = m.g; O.goal2 = Math.ceil(O.goal * FEAST.GOAL2); }
    (m.h || []).forEach((h, i) => {
      const b = st.beacons[i]; if (!b) return;
      if (m.x) b.max = m.x;
      const mine = st.mend && st.mend.b === b;
      if (h <= 0) { b.hp = 0; b.alive = false; return; }
      if (h < b.hp - 1) b.hitT = GM.time;
      b.hp = mine ? Math.max(h, Math.min(b.hp, h + b.max * 0.1)) : h;
    });
    if (st.kind === 'defense' && !GM.areaCleared && st.beacons.length && !st.beacons.some((b) => b.alive)) allDown();
  };

  // ---------------- the compass (ui.js) ----------------
  A2.compass = function () {
    if (!st || st.kind !== 'defense' || st.O !== GM.objective || st.O.done) return [];
    return st.beacons.filter((b) => b.alive).map((b) => [b.x, b.z, '🏮']);
  };

  // ---------------- on the screen ----------------
  // the clock at the top (the seconds large, the fight's name over them), under it the three beacons' strength (defense) or the kills
  // and the goal (feast); the beacons marked where they stand; the screen's edge beating red the last 5 s of a feast. Built once; each
  // frame only what changed is written.
  const sStyle = (e, k, v) => { const c = e._s || (e._s = {}); if (c[k] !== v) { c[k] = v; e.style[k] = v; } };
  const sClass = (e, k, on) => { on = !!on; const c = e._c || (e._c = {}); if (c[k] !== on) { c[k] = on; e.classList.toggle(k, on); } };
  const sText = (e, v) => { if (e._t !== v) { e._t = v; e.textContent = v; } };
  const sHtml = (e, v) => { if (e._h !== v) { e._h = v; e.innerHTML = v; } };
  const hud = (() => {
    let el = null, numEl, headEl, rowEl, killEl, edge, marks, gauges = [], lastSec = -1, kindNow = '';
    const v = new THREE.Vector3();
    function ensure() {
      if (el && el.isConnected) return;
      el = document.createElement('div'); el.id = 'a2-hud';
      el.innerHTML = '<div class="a2-h"></div><div class="a2-n"><b></b></div><div class="a2-row"></div><div class="a2-k"></div>';
      headEl = el.querySelector('.a2-h'); numEl = el.querySelector('.a2-n b'); rowEl = el.querySelector('.a2-row'); killEl = el.querySelector('.a2-k');
      ((G.ui && G.ui.el && G.ui.el.hud) || document.body).appendChild(el);
      edge = document.createElement('div'); edge.id = 'a2-edge'; document.body.appendChild(edge);
      marks = document.createElement('div'); marks.id = 'a2-marks'; ((G.ui && G.ui.el && G.ui.el.hud) || document.body).appendChild(marks);
      gauges = []; kindNow = '';
    }
    function layout() {
      kindNow = st.kind;
      sText(headEl, A2.TYPES[st.kind].name);
      if (st.kind === 'defense') {
        rowEl.innerHTML = st.beacons.map(() => '<span class="a2-bc"><span class="a2-ic">🏮</span><span class="a2-g"><span class="a2-f"></span></span></span>').join('');
        gauges = [...rowEl.querySelectorAll('.a2-bc')].map((x) => ({ x, f: x.querySelector('.a2-f') }));
        killEl.innerHTML = '';
      } else { rowEl.innerHTML = ''; gauges = []; }
      marks.innerHTML = '';
      lastSec = -1;
    }
    function hide() { if (!el) return; sClass(el, 'on', false); sClass(edge, 'on', false); if (marks) marks.textContent = ''; kindNow = ''; }
    function update() {
      ensure();
      if (kindNow !== st.kind || (st.kind === 'defense' && gauges.length !== st.beacons.length)) layout();
      const O = st.O, done = O.done || GM.areaCleared;
      sClass(el, 'on', !done);
      if (done) { sClass(edge, 'on', false); sClass(marks, 'off', true); return; }
      sClass(marks, 'off', false);
      const left = Math.max(0, O.left), sec = Math.ceil(left - 1e-6);
      if (sec !== lastSec) {
        lastSec = sec; sText(numEl, String(sec));
        const urgent = st.kind === 'feast' && O.wait <= 0 && sec <= 5;
        sClass(el, 'warn', sec <= 10 && O.wait <= 0); sClass(el, 'urgent', urgent);
        if (urgent && sec >= 1 && G.sfx.survive) G.sfx.survive('tick', sec);
      }
      sClass(edge, 'on', st.kind === 'feast' && O.wait <= 0 && left < 5 && left > 0);
      if (st.kind === 'defense') {
        st.beacons.forEach((b, i) => {
          const g = gauges[i]; if (!g) return;
          const k = b.alive ? b.hp / b.max : 0;
          sStyle(g.f, 'transform', `scaleX(${k.toFixed(3)})`);
          sClass(g.x, 'low', b.alive && k < DEF.LOW); sClass(g.x, 'dead', !b.alive); sClass(g.x, 'hit', GM.time - b.hitT < 0.25);
        });
      } else {
        const next = O.kills >= O.goal ? O.goal2 : O.goal;
        sHtml(killEl, `撃破 <b>${O.kills}</b><small> / ${next}</small><span class="a2-p${O.kills >= O.goal ? ' lit' : ''}">◆</span><span class="a2-p${O.kills >= O.goal2 ? ' lit' : ''}">◆</span>`);
      }
      if (st.kind === 'defense') pins();
    }
    // the beacons where they stand (clamped to the screen's edge when out of sight): the distance and the strength
    function pins() {
      const W = window.innerWidth, H = window.innerHeight, cam = G.camera;
      st.beacons.forEach((b, i) => {
        let m = marks.children[i];
        if (!m) { m = document.createElement('div'); m.className = 'a2m'; m.innerHTML = '<span class="a2m-i">🏮</span><b></b><span class="a2m-g"><span class="a2m-f"></span></span>'; marks.appendChild(m); m._b = m.querySelector('b'); m._f = m.querySelector('.a2m-f'); }
        if (!b.alive || !cam || Math.hypot(P.pos.x - b.x, P.pos.z - b.z) < 8 && Math.abs(P.pos.y - b.y) < 4) { sStyle(m, 'display', 'none'); return; } // (beside it, it is seen; its mark came over the clock)
        v.set(b.x, b.y + 3.6, b.z).project(cam);
        let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
        const behind = v.z > 1;
        if (behind) { x = W - x; y = H - 40; }
        let off = behind || x < 30 || x > W - 30 || y < 60 || y > H - 60;
        if (G.ui.markClamp) { const c = G.ui.markClamp(x, y, 26, 20, null, m); x = c[0]; y = c[1]; off = off || c[2]; } else { x = U.clamp(x, 30, W - 30); y = U.clamp(y, 60, H - 60); }
        const k = b.hp / b.max;
        sStyle(m, 'display', ''); sStyle(m, 'transform', `translate(${Math.round(x)}px, ${Math.round(y)}px)`);
        sClass(m, 'off', off); sClass(m, 'low', k < DEF.LOW); sClass(m, 'hit', GM.time - b.hitT < 1.5);
        sText(m._b, Math.round(Math.hypot(P.pos.x - b.x, P.pos.z - b.z)) + 'm');
        sStyle(m._f, 'transform', `scaleX(${k.toFixed(2)})`);
      });
    }
    return { update, hide, reset() { if (el) { kindNow = ''; hide(); } } };
  })();
  // a fight left (another area, the title): its screen goes
  setInterval(() => { if (st && (!G.game || G.game.objective !== st.O || G.world !== st.w)) { hud.hide(); st = null; } }, 250);

  const css = document.createElement('style');
  css.textContent = `
#a2-hud { position: absolute; left: 50%; top: 50px; transform: translateX(-50%); width: 240px; text-align: center; pointer-events: none; z-index: 5;
  opacity: 0; visibility: hidden; transition: opacity .35s, visibility 0s .35s; --sc: #e9dcbf; --sg: rgba(201, 164, 92, 0.35); }
#a2-hud.on { opacity: 1; visibility: visible; transition: opacity .25s; }
#a2-hud::before { content: ''; position: absolute; left: 4%; right: 4%; top: 4px; bottom: -6px; z-index: -1;
  background: radial-gradient(ellipse at 50% 45%, rgba(8, 6, 4, 0.62), rgba(8, 6, 4, 0.3) 55%, rgba(8, 6, 4, 0) 74%); }
#a2-hud .a2-h { font: 700 13px/1 var(--display); letter-spacing: 6px; text-indent: 6px; color: var(--gold); text-shadow: 0 1px 2px #000, 0 0 8px rgba(0, 0, 0, 0.8); }
#a2-hud .a2-h::before, #a2-hud .a2-h::after { content: ''; display: inline-block; width: 22px; height: 1px; vertical-align: 4px; margin: 0 8px; background: linear-gradient(90deg, rgba(201, 164, 92, 0), var(--gold)); }
#a2-hud .a2-h::after { background: linear-gradient(90deg, var(--gold), rgba(201, 164, 92, 0)); }
#a2-hud .a2-n { height: 58px; margin-top: 2px; }
#a2-hud .a2-n b { display: inline-block; font: 700 54px/58px var(--display); font-variant-numeric: tabular-nums lining-nums; color: var(--sc); text-shadow: 0 2px 0 #000, 0 0 14px var(--sg), 0 0 3px #000; transition: color .3s; }
#a2-hud.warn { --sc: #f1d79b; --sg: rgba(226, 178, 92, 0.55); }
#a2-hud.urgent { --sc: #e0584a; --sg: rgba(170, 40, 28, 0.8); }
#a2-hud.urgent .a2-n b { animation: a2Beat 1s ease-out infinite; }
@keyframes a2Beat { 0% { transform: scale(1.22); } 40% { transform: scale(1); } 100% { transform: scale(1); } }
#a2-hud .a2-row { display: flex; justify-content: center; gap: 10px; margin-top: 2px; }
#a2-hud .a2-bc { display: flex; align-items: center; gap: 3px; }
#a2-hud .a2-ic { font-size: 15px; filter: drop-shadow(0 0 4px rgba(255, 150, 60, 0.7)) drop-shadow(0 1px 1px #000); }
#a2-hud .a2-g { position: relative; width: 44px; height: 5px; background: rgba(10, 8, 6, 0.8); box-shadow: 0 0 0 1px rgba(170, 138, 84, 0.5); overflow: hidden; }
#a2-hud .a2-f { position: absolute; inset: 0; transform-origin: 0 50%; background: linear-gradient(90deg, #a8541c, #ffc068); transition: transform .15s; }
#a2-hud .a2-bc.low .a2-f { background: linear-gradient(90deg, #8a1c14, #ff5a3c); }
#a2-hud .a2-bc.low .a2-ic { animation: a2Blink .6s steps(2, jump-none) infinite; }
#a2-hud .a2-bc.hit .a2-g { box-shadow: 0 0 0 1px #ffd0a0, 0 0 6px rgba(255, 120, 60, 0.8); }
#a2-hud .a2-bc.dead .a2-ic { filter: grayscale(1) brightness(0.45); }
#a2-hud .a2-bc.dead .a2-g { opacity: 0.35; }
@keyframes a2Blink { 0% { opacity: 1; } 100% { opacity: 0.25; } }
#a2-hud .a2-k { margin-top: 1px; font: 700 15px/20px var(--display); color: #e9dcbf; text-shadow: 0 1px 2px #000, 0 0 6px rgba(0, 0, 0, 0.8); }
#a2-hud .a2-k b { font-size: 20px; color: #ffe0a8; }
#a2-hud .a2-k small { font-size: 13px; color: #c9b48a; margin-right: 6px; }
#a2-hud .a2-p { font-size: 11px; color: rgba(201, 164, 92, 0.35); margin-left: 2px; }
#a2-hud .a2-p.lit { color: #ffd27a; text-shadow: 0 0 6px rgba(255, 200, 100, 0.9); }
#a2-edge { position: fixed; inset: 0; pointer-events: none; z-index: 4; opacity: 0; visibility: hidden;
  box-shadow: inset 0 0 90px 24px rgba(200, 24, 16, 0.75); }
#a2-edge.on { visibility: visible; animation: a2Edge 1s ease-in-out infinite; }
@keyframes a2Edge { 0% { opacity: 0.95; } 50% { opacity: 0.25; } 100% { opacity: 0.95; } }
#a2-marks { position: fixed; inset: 0; pointer-events: none; z-index: 5; }
#a2-marks.off { display: none; }
#a2-marks .a2m { position: absolute; left: 0; top: 0; margin: -20px 0 0 -22px; width: 44px; display: flex; flex-direction: column; align-items: center; }
#a2-marks .a2m-i { font-size: 20px; filter: drop-shadow(0 0 7px #ff9a30) drop-shadow(0 0 3px #000); }
#a2-marks .a2m b { font-size: 11px; color: #ffd8a0; text-shadow: 0 0 3px #000, 0 0 3px #000; }
#a2-marks .a2m-g { position: relative; width: 30px; height: 3px; margin-top: 1px; background: rgba(10, 8, 6, 0.75); overflow: hidden; }
#a2-marks .a2m-f { position: absolute; inset: 0; transform-origin: 0 50%; background: #ffb050; }
#a2-marks .a2m.low .a2m-f { background: #ff4a30; }
#a2-marks .a2m.low .a2m-i { animation: a2Blink .6s steps(2, jump-none) infinite; }
#a2-marks .a2m.off .a2m-i { font-size: 16px; opacity: 0.85; }
#a2-marks .a2m.hit .a2m-i { font-size: 27px; opacity: 1; filter: drop-shadow(0 0 9px #ffd080) drop-shadow(0 0 3px #000); }
#a2-marks .a2m.hit .a2m-g { box-shadow: 0 0 0 1px #ffd0a0; }
#a2-marks .a2m.low.hit .a2m-i { font-size: 32px; filter: drop-shadow(0 0 11px #ff3a20) drop-shadow(0 0 4px #ff3a20); animation-duration: .3s; }
body.inv-open #a2-hud, html.scr-dim #a2-hud, body.inv-open #a2-marks, html.scr-dim #a2-marks { visibility: hidden; }
html.m #a2-hud { zoom: 0.55; }
html.m #a2-hud .a2-h { font-size: 17px; }
`;
  document.head.appendChild(css);
  install();   // (now, before a shared game wraps a foe's frame round this: js/coop/host.js)
})();
