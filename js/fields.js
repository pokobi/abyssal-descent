'use strict';
// Field gimmicks: patches of ground that change how you (and the monsters) move and fight.
//   water   — slows a little, puts out burning, leaves water on you and on the foes in it
//   lava    — sets the player alight and leaves fire on you (monsters are not hurt by it, but they carry fire too)
//   moss    — slippery footing, slides go faster
//   ice     — very slippery, leaves ice on you and on the foes on it
//   mud     — heavy: slow walking, weak jumps (foes are slowed too)
//   poison  — poisons whatever wades through
//   holy    — a sacred spring: heals you while you stand in it, until it runs dry
//   oil     — harmless... until fire or an explosion touches it, then it burns for a while (and leaves fire while it does)
//   thorns  — cuts whoever pushes through (you only when moving), slows
//   vent    — an updraft that throws you (and foes) high into the air
(function () {
  const F = (G.Fields = {});
  const U = G.U, V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  F.KINDS = {
    water: { name: 'シャロウズ', icon: '💧', tip: 'シャロウズ：少し遅くなる・バーンが消える・自分にも中の敵にも水属性が付く' },
    lava: { name: 'ラヴァ', icon: '🌋', tip: 'ラヴァ：踏むと激しく燃え、炎属性が付く' },
    // (a blue-flame patch is a 'lava' field with blue = true: the same burning, in the ruined depths)
    moss: { name: 'モス', icon: '🌿', tip: 'モス：足が滑る・スライディングが伸びる' },
    ice: { name: 'アイスシート', icon: '❄️', tip: 'アイスシート：とても滑る・自分にも上の敵にも氷属性が付く' },
    mud: { name: 'マッドスワンプ', icon: '🟫', tip: 'マッドスワンプ：移動とジャンプが重くなる（敵も遅くなる）' },
    poison: { name: 'ポイズンスワンプ', icon: '☠️', tip: 'ポイズンスワンプ：浸かるとポイズンを受ける（敵も）' },
    holy: { name: 'ホーリースプリング', icon: '✨', tip: 'ホーリースプリング：立っている間HPが回復する（枯れるまで）' },
    oil: { name: 'オイルプール', icon: '🛢️', tip: 'オイルプール：炎や爆発で引火し、しばらく燃え続ける（燃えている間は炎属性が付く）' },
    thorns: { name: 'ソーンブッシュ', icon: '🌵', tip: 'ソーンブッシュ：動くと傷つく・遅くなる（敵も傷つく）' },
    vent: { name: 'アップドラフト', icon: '🌀', tip: 'アップドラフト：乗ると高く打ち上げられる' },
  };
  // which gimmicks each biome likes (plus a little of everything)
  const BIOME = {
    flooded: ['water', 'water', 'moss', 'mud'], forge: ['lava', 'oil', 'oil', 'vent'], frozen: ['ice', 'ice', 'water', 'vent'],
    temple: ['moss', 'thorns', 'water'], catacombs: ['poison', 'oil', 'mud'], ruins: ['moss', 'mud', 'thorns', 'water'],
    bloodmoon: ['thorns', 'poison', 'mud', 'oil'], sky: ['vent', 'vent', 'moss'], hamlet: ['mud', 'water', 'thorns', 'moss'], battlefield: ['mud', 'thorns', 'oil', 'mud'], shaft: ['oil', 'vent', 'mud', 'poison'], mine: ['oil', 'poison', 'mud', 'vent'], pillars: ['vent', 'holy', 'poison', 'ice'], dusk: ['moss', 'thorns', 'mud', 'oil'], castle: ['thorns', 'oil', 'poison', 'mud'], foundry: ['lava', 'oil', 'oil', 'vent'], plant: ['oil', 'water', 'oil', 'mud'], sanctum: ['vent', 'vent', 'holy', 'moss'], void: ['poison', 'vent', 'ice'], abyss: ['poison', 'lava', 'vent'],
  };
  const ANY = ['water', 'moss', 'mud', 'poison', 'oil', 'thorns', 'vent', 'ice', 'lava'];

  // ---------------- placement (levelgen, normal areas) ----------------
  F.place = function (w, rng, occ, W, D, area) {
    w.fields = w.fields || [];
    const pool = BIOME[w.biome] || ANY;
    // rare: nothing in the early areas (1-10), then only about one area in four has a patch (very rarely two)
    if (area <= 10 || !rng.chance(0.25)) return;
    const n = rng.chance(0.15) ? 2 : 1;
    for (let i = 0; i < n; i++) {
      let kind = rng.chance(0.75) ? rng.pick(pool) : rng.pick(ANY);
      // (on ground of its own, w.groundTop, only where it lies flat: G.Terrain.flat)
      if (kind === 'vent') {
        const r = occ.place(rng, 3, 3, 2); if (!r) continue;
        const y = G.Terrain ? G.Terrain.flat(w, r.x0, r.z0, r.x1, r.z1, 0.05) : 0; if (y == null) continue;
        F.add(w, 'vent', r.x0 + 0.6, r.z0 + 0.6, r.x1 - 0.6, r.z1 - 0.6, { y });
        continue;
      }
      const fw = rng.int(4, 9), fd = rng.int(4, 9);
      const r = occ.place(rng, fw, fd, 1); if (!r) continue;
      const y = G.Terrain ? G.Terrain.flat(w, r.x0, r.z0, r.x1, r.z1, 0.05) : 0; if (y == null) continue;
      F.add(w, kind, r.x0, r.z0, r.x1, r.z1, { y });
    }
  };
  // Lava that is drawn already (a casting room's melt under its grates, field_rooms.js) but was never a field: only what it does - it
  // burns you as shallow lava does (player.js postMove) and leaves fire on you (envTick). Not a field: no bubbles, sound or light of its own,
  // and not in w.lavaZones (what is laid out round the lava, and the ambient sound, stay as they were). pOnly: on a foe's way - foes are left alone
  F.addHot = function (w, x0, z0, x1, z1, y, pOnly) {
    (w.hotZones || (w.hotZones = [])).push({ kind: 'lava', x0, z0, x1, z1, y: y || 0, pOnly: !!pOnly });
  };
  F.add = function (w, kind, x0, z0, x1, z1, opts) {
    // (opts.deep -> lavaDeep: a lava lake or pit you only end up in by a fall, which burns in full; any other lava is shallow and milder,
    // player.js postMove. Not z.deep: that is the depth of water over its bed, zoneAt and water.js)
    const f = { kind, x0, z0, x1, z1, y: (opts && opts.y) || 0, t: 0, cap: kind === 'holy' ? 60 : 0, burnT: 0, blue: !!(opts && opts.blue) || (kind === 'lava' && !!w.blue), lavaDeep: !!(opts && opts.deep) };
    w.fields = w.fields || [];
    w.fields.push(f);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const flat = (mat, h, o) => w.visual(mat, x0, f.y, z0, x1, f.y + (h || 0.03), z1, Object.assign({ uv: 3, grad: false, skip: { bottom: true } }, o || {}));
    switch (kind) {
      case 'water': flat('water', 0.035); w.waterZones.push(f); break;
      case 'lava': flat(f.blue ? 'bluefire' : 'lava'); w.lavaZones.push(f); if (!(opts && opts.noLight)) w.addLight(cx, f.y + 0.6, cz, { flame: 0, intensity: f.blue ? 14 : 12, range: 11, color: f.blue ? '#3a8aff' : '#ff6a20', prio: 1.0, emit: false }); break;
      case 'ice': flat('ice', 0.04); break;
      case 'moss': flat('moss', 0.025); break;
      case 'mud': flat('mud', 0.03); break;
      case 'poison': flat('poison', 0.035); w.addLight(cx, f.y + 0.5, cz, { flame: 0, intensity: 4, range: 8, color: '#7adf30', prio: 0.5, emit: false }); break;
      case 'holy': flat('holy', 0.035); f.light = w.lightSources[w.lightSources.push({ pos: V(cx, f.y + 0.8, cz), color: '#90e0ff', intensity: 7, range: 9, flame: 0, emit: false, ph: 0, prio: 0.9, steady: true }) - 1]; break;
      case 'oil': flat('oil', 0.02); break;
      case 'thorns': {
        flat('moss', 0.02, { tint: [0.45, 0.4, 0.3] });
        const rr = () => Math.random();
        for (let i = 0; i < (x1 - x0) * (z1 - z0) * 0.7; i++) {
          const x = x0 + 0.3 + rr() * (x1 - x0 - 0.6), z = z0 + 0.3 + rr() * (z1 - z0 - 0.6), h = 0.35 + rr() * 0.5;
          w.batch.geo('vine', G.Props.PG.cone, new THREE.Matrix4().compose(V(x, f.y + h / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((rr() - 0.5) * 0.6, rr() * 6, (rr() - 0.5) * 0.6)), V(0.05, h, 0.05)));
        }
        break;
      }
      case 'vent': {
        w.visual('iron', x0, f.y, z0, x1, f.y + 0.08, z1, { uv: 1, grad: false });
        for (let i = 0; i < 5; i++) { const t = x0 + (x1 - x0) * (i + 0.5) / 5; w.visual('dark', t - 0.06, f.y + 0.08, z0 + 0.1, t + 0.06, f.y + 0.09, z1 - 0.1, { uv: 1, grad: false }); }
        w.addLight(cx, f.y + 0.6, cz, { flame: 0, intensity: 3, range: 6, color: '#bfe8ff', prio: 0.4, emit: false });
        break;
      }
    }
    return f;
  };

  // ---------------- runtime ----------------
  const inside = (f, p, pad) => p.x > f.x0 - (pad || 0) && p.x < f.x1 + (pad || 0) && p.z > f.z0 - (pad || 0) && p.z < f.z1 + (pad || 0);
  let tick = 0, hurtT = 0, seen = null, deepT = 0;
  F.onExplode = function (pos, r) {
    const w = G.world;
    if (w && w.iceTiles && G.FieldGen && G.FieldGen.iceHit && pos.y < 3) G.FieldGen.iceHit(w, pos.x, pos.z, Math.max(1.5, r * 0.8), 1); // (the frozen lake's ice cracks and breaks)
    if (!w || !w.fields) return;
    for (const f of w.fields) if (f.kind === 'oil' && f.burnT <= 0 && pos.y < 3 && pos.x > f.x0 - r && pos.x < f.x1 + r && pos.z > f.z0 - r && pos.z < f.z1 + r) F.ignite(f);
  };
  F.ignite = function (f) {
    f.burnT = 9;
    const c = V((f.x0 + f.x1) / 2, 0.05, (f.z0 + f.z1) / 2);
    G.sfx.fire && G.sfx.fire(c, true); G.fx.fireBurst && G.fx.fireBurst(c, Math.max(f.x1 - f.x0, f.z1 - f.z0) / 2);
  };
  const rs = (a) => (Math.random() - 0.5) * 2 * a;
  let popT = 0;

  // ---------------- the elements of the ground ----------------
  // Every pool of water, lava and ice in the area (the patches above, but also the flooded halls' water, the village stream, the
  // lava pools of the forge, the strata trench ...) and burning oil lay their element on you and on the foes standing in them.
  // On a foe it can set off a reaction (a frozen foe in a puddle freezes: element.js give); on you it is only laid down (envPlayer).
  const ZEL = { water: 'water', lava: 'fire', ice: 'ice', oil: 'fire' };
  const ELTIP = { water: '💧 水に入ると、自分にも敵にも水属性が付く', fire: '🔥 溶岩や炎の上では、自分にも敵にも炎属性が付く', ice: '❄️ 氷の上では、自分にも敵にも氷属性が付く' };
  let envT = 0;
  const zoneAt = (z, p, up) => p.x > z.x0 && p.x < z.x1 && p.z > z.z0 && p.z < z.z1 && p.y < (z.y || 0) + up && p.y > (z.y || 0) - 0.3 - (z.deep || 0); // (z.deep: water that deep over its bed)
  // under the face of deep water (w.deepWater: also where a lid of ice lies over it, the frozen lake, and no pool of w.waterZones is open)
  const underDeep = (w, p, up) => !!w.deepWater && w.deepWater.some((d) => p.x > d.x0 && p.x < d.x1 && p.z > d.z0 && p.z < d.z1 && p.y < d.y + up);
  // Floors of ice (a collider whose surface is ice: the frozen lake's tiles and the ice round them, player.js surfaceBelow) are an ice
  // sheet too: standing on one leaves ice on you and on the foes, as the ice patches do. w._iceFl: the area has any (worked out once)
  const iceFloors = (w) => { if (w._iceFl === undefined) w._iceFl = (w.colliders || []).some((c) => c.surf === 'ice'); return w._iceFl; };
  const footQ = [];
  // (what is under the feet, r round them: at the rim of a hole the body stands on the ice beside it, its middle over the water)
  const onIce = (w, p, r) => { footQ.length = 0; w.query(p.x - r, p.y - 0.1, p.z - r, p.x + r, p.y + 0.01, p.z + r, footQ); let b = null; for (const c of footQ) if (!b || c.y1 > b.y1 + 0.01 || (c.y1 > b.y1 - 0.01 && c.surf === 'ice')) b = c; footQ.length = 0; return !!b && b.surf === 'ice' && p.y - b.y1 < 0.06; };
  function envTick(dt) {
    const w = G.world, P = G.player, EL = G.Elem; if (!w || !EL) return;
    envT -= dt; if (envT > 0) return; envT = 0.25;
    const zones = [];
    for (const z of w.waterZones) zones.push([z, 'water']);
    for (const z of w.lavaZones) zones.push([z, 'fire']);
    for (const z of w.hotZones || []) zones.push([z, 'fire']);
    for (const f of w.fields || []) if (f.kind === 'ice' || (f.kind === 'oil' && f.burnT > 0)) zones.push([f, ZEL[f.kind]]);
    const ice = iceFloors(w);
    if (!zones.length && !w.deepWater && !ice) return;
    if (!P.dead) {
      let el = null;
      for (const [z, e] of zones) { if (!zoneAt(z, P.pos, e === 'water' ? 0.25 : 0.2) || (e !== 'water' && !P.grounded)) continue; el = e; break; }
      if (!el && underDeep(w, P.pos, 0.25)) el = 'water';
      if (!el && ice && P.grounded && onIce(w, P.pos, P.hw - 0.02)) el = 'ice';
      if (el) {
        if (el === 'water' && P.st.burn > 0) { P.st.burn = 0; G.fx.smoke && G.fx.smoke(P.pos.clone().setY(P.pos.y + 0.5), 6, 0.6, 0x9aa4aa, 0.5, 0.8); }
        // (water and ice from the ground freeze you if the other is on you, element.js; the rest is only laid on)
        if (EL.envPlayer(el, 0, el === 'water' || el === 'ice') && !seen.k['el:' + el]) { seen.k['el:' + el] = true; G.ui.toastSmall(ELTIP[el]); }
      }
    }
    for (const e of G.enemies.list) {
      if (!e.alive || e._rep || e.custom || e.flyer || e.burrowed) continue;
      let el = null;
      for (const [z, k] of zones) { if (!z.pOnly && zoneAt(z, e.pos, 0.5)) { el = k; break; } } // (pOnly: lava on a foe's way, addHot - it would burn them as they walk)
      // (the guardians are left out of the deep water and the floors of ice, as out of the weather)
      if (!el && !e.boss && underDeep(w, e.pos, 0.5)) el = 'water';
      if (!el && !e.boss && ice && e.grounded !== false && onIce(w, e.pos, Math.min(0.5, (e.radius || 0.5) * 0.6))) el = 'ice';
      if (!el) continue;
      EL.give(e, el);
      if (el === 'water' && e.st && e.st.burn) { e.st.burn = 0; e.st.burnLv = 0; }
    }
  }
  // the first time you go into water with no bed under it (the frozen lake): how to keep afloat
  function deepTip(w, P) {
    if (seen.k.deep || P.dead || !w.deepWater || !P.swimming) return;
    if (!w.deepWater.some((d) => d.open && P.pos.x > d.x0 && P.pos.x < d.x1 && P.pos.z > d.z0 && P.pos.z < d.z1)) return;
    seen.k.deep = true; G.ui.toastSmall(`💧 ディープウォーター：${G.K('jump')} 長押しで浮き上がる・縁へ進みながら長押しで上がる。沈み続けると奈落`);
  }
  function boilLava(f, dt, dist) {
    const cam = G.camera.position, blue = !!f.blue, y = f.y + 0.05;
    const area = (f.x1 - f.x0) * (f.z1 - f.z0);
    let n = Math.min(8, 0.5 + area * 0.03) * dt * (1 - dist / 50);
    popT -= dt;
    const c = blue ? [0.35, 0.75, 1] : [1, 0.58, 0.16], c1 = blue ? [0.08, 0.28, 0.95] : [0.9, 0.15, 0.02];
    for (let i = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); i > 0; i--) {
      const x0 = Math.max(f.x0, cam.x - 32), x1 = Math.min(f.x1, cam.x + 32), z0 = Math.max(f.z0, cam.z - 32), z1 = Math.min(f.z1, cam.z + 32);
      if (x1 <= x0 || z1 <= z0) break;
      const px = U.rand(x0, x1), pz = U.rand(z0, z1);
      G.fx.add.spawn(px, y + 0.06, pz, 0, 0.25, 0, 0.34, 0.1, 0.8 + Math.random() * 0.5, c[0] * 1.3, c[1] * 1.3, c[2] * 1.3, 0.7, 0, 3, c1[0], c1[1], c1[2]); // the swelling bubble
      for (let k = 3 + Math.floor(Math.random() * 4); k > 0; k--) G.fx.add.spawn(px, y + 0.12, pz, rs(1.5), 2 + Math.random() * 2.8, rs(1.5), 0.5 + Math.random() * 0.5, 0.07, 0.02, c[0], c[1], c[2], 1, 9.8, 0.3); // droplets
      if (Math.random() < 0.3) G.fx.norm.spawn(px, y + 0.25, pz, rs(0.3), 0.7 + Math.random() * 0.8, rs(0.3), 1.6 + Math.random(), 0.25, 1.2, blue ? 0.38 : 0.5, blue ? 0.5 : 0.4, blue ? 0.65 : 0.34, 0.22, -0.1, 0.8); // steam
      if (Math.random() < 0.25) G.fx.add.spawn(px, y + 0.3, pz, rs(0.4), 0.8 + Math.random() * 1.2, rs(0.4), 1.4 + Math.random(), 0.05, 0.01, c[0], c[1], c[2], 0.9, -0.2, 0.6); // an ember floating up
      if (dist < 22 && popT <= 0 && G.sfx.lavaPop) { popT = 0.1 + Math.random() * 0.08; G.sfx.lavaPop(V(px, y, pz), blue); }
    }
  }
  F.update = function (dt) {
    const w = G.world, P = G.player, C = G.combat;
    P.fieldSpeed = 1; P.fieldSlip = 1; P.fieldJump = 1; P.fieldSlide = 1;
    // standing on a block of ice (the frozen hall's glacier ridges and the like): as slick as an ice sheet underfoot
    if (w && P.grounded && !P.dead && P.surfaceBelow && P.surfaceBelow() === 'ice') { P.fieldSlip = 0.12; P.fieldSlide = 1.8; }
    // deep water (w.deepWater, the drowned town): chest-deep you wade at half speed and can hardly jump; the foes in it wade at half
    // speed too, all but those of the water (and anything that flies); one pressed against a ledge rises up the water to climb out (enemies.js)
    if (w && w.deepWater) {
      const deep = (p) => w.deepWater.some((d) => p.x > d.x0 && p.x < d.x1 && p.z > d.z0 && p.z < d.z1 && p.y < d.y - 0.9);
      if (!P.dead && deep(P.pos)) { P.fieldSpeed = 0.5; P.fieldJump = 0.5; }
      deepT -= dt;
      if (deepT <= 0) { deepT = 0.25; for (const e of G.enemies.list) if (e.alive && !e.boss && !e._rep && !e.def.flyer && e.def.el !== 'water' && deep(e.pos)) e.st.wade = Math.max(e.st.wade || 0, 0.35); /* (half speed, as you: combat.js speedMul) */ }
    }
    if (!seen || seen.run !== G.game.run) seen = { run: G.game.run, k: {} };
    envTick(dt);
    if (w && w.deepWater) deepTip(w, P);
    if (w && w.floes && G.FieldGen && G.FieldGen.tickFloes) G.FieldGen.tickFloes(w, dt); // (the broken ice afloat in its hole: field_frozen.js)
    if (!w || !w.fields || !w.fields.length || P.dead) { if (G.sfx.boilBed) G.sfx.boilBed(0); return; }
    tick -= dt; hurtT -= dt;
    const doTick = tick <= 0; if (doTick) tick = 0.25;
    const feet = P.pos;
    const moving = Math.hypot(P.vel.x, P.vel.z) > 1.2;
    const cam = G.camera ? G.camera.position : feet;
    let boilNear = 99, boilBlue = false;
    for (const f of w.fields) {
      const cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2;
      // boiling lava: bubbles swell and pop in a splash of droplets, steam and embers drift off it (looks and sounds only; the hit area is unchanged)
      if (f.kind === 'lava') {
        // (f.vdist: a lake of melt under the whole area, the foundry's - heard by how far above it you are too, k m a metre over head height;
        // a patch on the floor, the halls' trench: by the way across alone, as before)
        const ddx = Math.max(f.x0 - cam.x, 0, cam.x - f.x1), ddz = Math.max(f.z0 - cam.z, 0, cam.z - f.z1), dist = Math.hypot(ddx, ddz, f.vdist ? Math.max(0, cam.y - f.y - 1.6) * f.vdist : 0);
        if (dist < boilNear) { boilNear = dist; boilBlue = !!f.blue; }
        if (dist < 45 && Math.abs(cam.y - f.y) < 28) boilLava(f, dt, dist);
      }
      // ambient life
      // blue fire: tall pale-blue tongues rise out of the patch (only close ones, only a few at a time)
      if (f.kind === 'lava' && f.blue && Math.hypot(cx - feet.x, cz - feet.z) < 40 + (f.x1 - f.x0 + f.z1 - f.z0) / 2) {
        const n = Math.min(3.5, (f.x1 - f.x0) * (f.z1 - f.z0) * 0.12 + 0.6) * dt * 9;
        for (let k = Math.random() < n % 1 ? 1 : 0, m = Math.floor(n); k <= m; k++) G.fx.flameLick(U.rand(f.x0, f.x1), f.y + 0.06, U.rand(f.z0, f.z1), U.rand(1.7, 2.8), 0x4a9cff);
      }
      if (f.kind === 'poison' && Math.random() < dt * 3) G.fx.norm.spawn(U.rand(f.x0, f.x1), 0.1, U.rand(f.z0, f.z1), 0, 0.4, 0, 1.4, 0.2, 0.7, 0.4, 0.85, 0.15, 0.5, -0.1, 0.5);
      if (f.kind === 'holy' && f.cap > 0 && Math.random() < dt * 6) G.fx.add.spawn(U.rand(f.x0, f.x1), 0.1, U.rand(f.z0, f.z1), 0, U.rand(0.6, 1.4), 0, 1.2, 0.08, 0.01, 0.6, 0.9, 1, 0.9, -0.2, 0.4);
      if (f.kind === 'vent' && Math.random() < dt * 14) G.fx.norm.spawn(U.rand(f.x0, f.x1), 0.2, U.rand(f.z0, f.z1), U.rand(-0.2, 0.2), U.rand(5, 9), U.rand(-0.2, 0.2), 0.7, 0.15, 0.6, 0.85, 0.92, 1, 0.35, 0, 0.6);
      if (f.kind === 'oil' && f.burnT > 0) {
        f.burnT -= dt;
        if (Math.random() < dt * (f.x1 - f.x0) * (f.z1 - f.z0) * 3) G.fx.flameLick(U.rand(f.x0, f.x1), 0.05, U.rand(f.z0, f.z1), U.rand(1.6, 2.6));
      }
      // oil catches from fire zones and burning foes standing in it
      if (f.kind === 'oil' && f.burnT <= 0 && doTick) {
        if (C.zones.some((z) => z.kind === 'fire' && !z.enemy && z.pos.x > f.x0 - z.r && z.pos.x < f.x1 + z.r && z.pos.z > f.z0 - z.r && z.pos.z < f.z1 + z.r)) F.ignite(f);
        else for (const e of G.enemies.list) if (e.alive && e.st && e.st.burn > 0 && inside(f, e.pos) && e.pos.y < 0.5) { F.ignite(f); break; }
      }
      // ---- the player ----
      const onGround = P.grounded && feet.y < f.y + 0.25 && feet.y > f.y - 0.3;
      const pin = inside(f, feet) && (f.kind === 'vent' ? feet.y < f.y + 1 && feet.y > f.y - 0.3 : onGround);
      if (pin) {
        const tk = f.blue ? 'blue' : f.kind; if (!seen.k[tk]) { seen.k[tk] = true; if (ZEL[f.kind]) seen.k['el:' + ZEL[f.kind]] = true; G.ui.toastSmall(f.blue ? '🔵 ブルーフレイム：踏むと激しく燃え、炎属性が付く' : `${F.KINDS[f.kind].icon} ${F.KINDS[f.kind].tip}`); }
        switch (f.kind) {
          case 'moss': P.fieldSlip = 0.35; P.fieldSlide = 1.5; break;
          case 'ice': P.fieldSlip = 0.12; P.fieldSlide = 1.8; break;
          case 'mud': P.fieldSpeed = 0.62; P.fieldJump = 0.72; break;
          case 'poison': if (doTick) { P.st.poisonStacks = Math.min(5, (P.st.poison > 0 ? P.st.poisonStacks || 1 : 0) + (P.st.poison > 0 ? (Math.random() < 0.3 ? 1 : 0) : 1)); P.st.poison = Math.max(P.st.poison || 0, 2.5); } break;
          case 'holy': if (f.cap > 0 && P.hp < P.stats.maxHp) { const h = Math.min(f.cap, 4 * dt * Math.max(1, P.stats.maxHp / 100)); f.cap -= h; C.heal(h, true); if (f.cap <= 0) { G.ui.toastSmall('✨ ホーリースプリングが枯れた'); if (f.light) f.light.intensity = 0.5; } } break;
          case 'thorns': P.fieldSpeed = 0.8; if (moving && hurtT <= 0) { hurtT = 0.5; C.damagePlayer(3 + G.game.area * 0.2, { src: 'aoe', pos: P.pos.clone() }); } break;
          case 'oil': if (f.burnT > 0 && hurtT <= 0) { hurtT = 0.5; C.damagePlayer(5 + G.game.area * 0.4, { src: 'aoe', elem: 'fire', pos: P.pos.clone() }); } break;
          case 'vent': if (P.vel.y < 12) { P.vel.y = 15; P.grounded = false; G.sfx.whoosh && G.sfx.whoosh(0.5, 1.0, true); P.fovKick = 8; } break;
        }
      }
      // ---- monsters ----
      if (!doTick) continue;
      for (const e of G.enemies.inRadius(V(cx, f.y, cz), Math.hypot(f.x1 - f.x0, f.z1 - f.z0) / 2 + 1)) {
        if (e.boss || !inside(f, e.pos) || e.pos.y > f.y + (f.kind === 'vent' ? 1 : 0.5) || e.pos.y < f.y - 0.5 || (e.def.flyer && f.kind !== 'vent')) continue;
        switch (f.kind) {
          // (water, ice, lava and burning oil leave their element: envTick above)
          // lava does not hurt monsters (burning from the player's own weapons and skills works as usual)
          case 'mud': e.st.slow = Math.max(e.st.slow || 0, 0.5); break;
          case 'poison': C.status(e, 'poison', 1); break;
          case 'thorns': C.damageEnemy(e, C.scale(4), { src: 'dot', proc: true, noMarker: true }); e.st.slow = Math.max(e.st.slow || 0, 0.4); break;
          case 'oil': if (f.burnT > 0) { C.status(e, 'burn', 1); C.damageEnemy(e, C.scale(8), { src: 'dot', proc: true, noMarker: true }); } break;
          case 'vent': if (!e.def.flyer && e.vel) { e.vel.y = 12; } break;
        }
      }
    }
    if (G.sfx.boilBed) G.sfx.boilBed(Math.max(0, 1 - boilNear / 28), boilBlue); // the bubbling bed swells as you near lava
  };
})();
