'use strict';
// v2.0 "Depth" systems: enemy mutations, area anomalies and abyssal pacts.
// Difficulty past the early game comes from new behaviour rather than bigger numbers.
(function () {
  const D = (G.Depth = {});
  const U = G.U;
  const V = G.U.V;
  let P, C, GM;
  D.init = function () {
    P = G.player; C = G.combat; GM = G.game;
    // (the mirror shell's shader made behind the loading screen with the other effects': D.mirWarm)
    const VX = G.vfx, ws = VX && VX.warmShow;
    if (VX && !VX._mirW) { VX._mirW = true; VX.warmShow = function () { const back = ws ? ws.apply(VX, arguments) : null; let mb = null; try { mb = D.mirWarm(); } catch (err) { console.error(err); } return () => { if (back) back(); if (mb) mb(); }; }; }
  };

  D.TIERS = [{ name: '上層', from: 1 }, { name: '深層', from: 26 }, { name: '奈落', from: 51 }];
  D.tier = (n) => (n >= 51 ? 2 : n >= 26 ? 1 : 0);

  // ---------------------------------------------------------------- mutations
  // Each mutation changes how a foe behaves. Shown as icons on the HP bar and as a coloured aura.
  D.MUTS = [
    { id: 'blink', name: '瞬間移動', icon: '🌀', col: 0x60a0ff, desc: '被弾すると一定確率で近くへ瞬間移動してくる。' },
    { id: 'warden', name: '盾役', icon: '🛡️', col: 0x80d0ff, desc: '周囲の仲間にシールドを張り続ける。' },
    { id: 'volatile', name: '自爆', icon: '💥', col: 0xff7020, desc: '倒されると少し遅れて爆発する。' },
    { id: 'undying', name: '復活', icon: '♻️', col: 0xe0e0a0, desc: '一度だけHP40%で復活する。' },
    { id: 'haste', name: '加速', icon: '💨', col: 0x80ffb0, desc: '自分と周囲の仲間の移動速度を上げる。' },
    { id: 'leech', name: '吸血', icon: '🩸', col: 0xc01030, desc: '攻撃を当てると少し回復する。' },
    { id: 'gravity', name: '重力', icon: '🧲', col: 0x9060ff, desc: '定期的に引き寄せてくる。' },
    { id: 'mirror', name: '反射', icon: '🪞', col: 0xd0e8ff, desc: '7〜10秒ごとに約2秒鏡の殻を纏う。殻が閉じている間に銃で撃つと、ダメージの一部が自分に跳ね返る。' },
    { id: 'splitter', name: '分裂', icon: '🧬', col: 0xa0e040, desc: '倒されると小さな分身を2体生む。' },
    { id: 'frenzy', name: '狂乱', icon: '😈', col: 0xff3030, desc: 'HPが40%を切ると速くなり攻撃間隔も短くなる。' },
    { id: 'nullify', name: '無効化', icon: '🚫', col: 0xb0b0b0, desc: '状態異常・属性とスタンを一切受けない。' },
    { id: 'hardshell', name: '硬い殻', icon: '🐚', col: 0xc8b89a, desc: '最大HPの60%にあたる硬いシールドを纏っている。' },
    { id: 'ironface', name: '鉄面', icon: '⛓️', col: 0x8a8c90, desc: '防御ダウンと防御無視が半分しか効かない。' }, // (combat.js C.defK)
  ];
  // the one-character chip each shows on the HP bar (enemies.js)
  const CHIP = { blink: '瞬', warden: '盾', volatile: '爆', undying: '復', haste: '速', leech: '吸', gravity: '重', mirror: '反', splitter: '分', frenzy: '狂', nullify: '無', hardshell: '硬', ironface: '鉄' };
  for (const m of D.MUTS) m.ch = CHIP[m.id];
  D.MUT_BY_ID = Object.fromEntries(D.MUTS.map((m) => [m.id, m]));

  D.mutChance = function (n) {
    if (n < 12) return 0;
    let p = Math.min(0.8, (n - 11) * 0.035);
    { const k = G.Toll.n('pact_mutate'); if (k) p = Math.min(0.95, p + 0.25 * k); }
    if (GM.stage === 'cursed') p = Math.min(0.95, p + 0.2);
    return p;
  };
  D.mutCount = (n) => 1 + (n >= 30 ? 1 : 0) + (n >= 55 ? 1 : 0) + G.Toll.n('pact_merciless');

  D.onSpawn = function (e, opts) {
    const n = G.Run.depthArea(GM.area);
    if (opts && opts.noMut) return;
    // from the depth where mutations begin (area 12) an elite always carries one (what the old elite traits were), on top of the ordinary draw;
    // before that an elite is the plain tougher kind
    const rolled = Math.random() < D.mutChance(n) || (G.Toll.n('pact_merciless') > 0 && n >= 12);
    const eliteMut = e.elite && n >= 12;
    if (!rolled && !eliteMut) return;
    const pool = U.shuffle(D.MUTS.slice());
    const k = Math.min(pool.length, (rolled ? D.mutCount(n) : 0) + (eliteMut ? 1 : 0));
    e.mut = {};
    for (let i = 0; i < k; i++) { e.mut[pool[i].id] = true; G.save.mark('items', 'mut_' + pool[i].id); }
    e.mutT = U.rand(2, 5);
    e.mutIcons = Object.keys(e.mut).map((id) => D.MUT_BY_ID[id].icon).join('');
    e.mutCol = D.MUT_BY_ID[Object.keys(e.mut)[0]].col;
    if (e.mut.hardshell) { e.maxShield = Math.max(e.maxShield || 0, Math.round(e.maxHp * 0.6)); e.shield = e.maxShield; }
  };
  D.tickEnemy = function (e, dt) {
    const m = e.mut;
    if (e.state === 'undying') return; // lying down: no auras, no blinking
    e.mutT -= dt;
    if (m.warden) {
      if (Math.random() < dt * 1.2) for (const o of G.enemies.inRadius(e.pos, 8)) {
        if (o === e || o.boss || !o.alive || (o.mut && o.mut.warden) || GM.time - (o.lastHitT || -10) < 2.5) continue;
        if (!o.maxShield) { o.maxShield = Math.round(o.maxHp * 0.2); }
        o.shield = Math.min(o.maxShield, (o.shield || 0) + o.maxHp * 0.02);
        if (Math.random() < 0.3) G.fx.tracer(e.centerPos(), o.centerPos(), 0x80d0ff, 0.02, 0.15);
      }
    }
    // mirror: a readable stance instead of a constant tax. A shell of plates closes round the foe (0.8 s warning), then for 2 s it stays shut and bullets
    // that hit it send a little of their damage back at you (see onHurt); then it bursts (the look: D.mirFrame). Outside the stance nothing is
    // reflected; melee, skills and explosions never are.
    if (m.mirror) {
      if (e.mirT === undefined) e.mirT = U.rand(3, 6);
      e.mirT -= dt;
      if (e.mirOn > 0) {
        e.mirOn -= dt;
      } else if (e.mirWarn > 0) {
        e.mirWarn -= dt;
        if (e.mirWarn <= 0) e.mirOn = 2.0;
      } else if (e.mirT <= 0 && e.hasLOS !== false && !P.dead && P.pos.distanceTo(e.pos) < 40) {
        e.mirT = U.rand(7, 10); e.mirWarn = D.MIR_WARN; // (its sounds go with the shell, on every screen: D.mirFrame)
        if (!P.mirTip) { P.mirTip = true; D.mirTipShow(); }
      }
    }
    if (m.haste) for (const o of G.enemies.inRadius(e.pos, 8)) if (!o.boss) o.hasteT = 0.5;
    // gravity: a short, readable pull. A violet line runs from the foe to you for a second (and a mark at the screen edge shows which way), then you are
    // drawn up to 4.5 m towards it. Nobody can pull you again for the next 14 s, whichever foe it is. (Bosses with hooks are separate and unchanged.)
    if (m.gravity) {
      const gw = e.gravWarn, who = D.gravWho();
      if (gw && gw.who !== who) endGrav(e, gw); // (it goes for someone else now: they are warned anew)
      else if (gw) {
        gw.t += dt;
        const tgt = P.chestPos();
        if (!e.alive || P.dead) { endGrav(e, gw); }
        else {
          const g = D.gravFrame(e, gw);
          if (gw.t >= 1.0) {
            if (g.dist > 0.6) { P.pullDir = g.dir; P.pullSpd = g.dist / 0.4; P.pullT = 0.4; P.dragT = 0.4; P.vel.y = Math.max(P.vel.y, 2); if (!who) D.gravSnap(e, tgt); }
            endGrav(e, gw);
          }
        }
      } else if (e.mutT <= 0 && e.hasLOS !== false && GM.time > (P.gravFreeAt || 0) && !P.dead) {
        e.mutT = U.rand(7, 10);
        const d = P.pos.distanceTo(e.pos);
        if (d < 20 && d > 4.5) {
          P.gravFreeAt = GM.time + 15; // one pull at a time, and a long rest afterwards
          if (who) { e.gravWarn = { t: 0 }; D.gravTell(e); } else e.gravWarn = D.gravShow(e);
          e.gravWarn.who = who;
        }
      }
    }
    if (m.frenzy && e.hp < e.maxHp * 0.4) { if (!e.frenzied) { e.frenzied = true; G.sfx.monster(e.pos, e.def.sound, (e.def.pitch || 1) * 1.2, 1); } if (e.atkCd > 0) e.atkCd -= dt * 0.6; }
  };
  // whom the foe is run against: 0 for the player of this screen, else one whose own screen is told of it (gravTell) and shows the warning itself
  D.gravWho = () => 0;
  D.gravTell = null;
  // the warning, on the screen of the one it is for: the floor line, the mark at the edge, the word
  D.gravShow = function (e) {
    const P = G.player, line = G.fx.teleLine(P.pos.clone(), P.pos.clone(), 1.2, 1.0, 0xa070ff);
    const el = document.createElement('div'); el.className = 'di grav'; G.ui.el.dirind.appendChild(el);
    const hit = { el, pos: e.pos, t: 0.4 }; G.ui.dirHits.push(hit);
    G.sfx.magic(e.pos, 'dark'); G.ui.toastSmall && G.ui.toastSmall('⚠ 引き寄せ — 紫の線の先へ引かれる');
    return { t: 0, line, hit };
  };
  // a frame of it: the violet line, and where you would be drawn to from where you stand now
  D.gravFrame = function (e, gw) {
    const P = G.player, k = Math.min(1, gw.t / 1.0);
    G.fx.beam(e.centerPos(), P.chestPos(), 0xa070ff, 0.025 + 0.09 * k, 0.09);
    const dir = e.pos.clone().sub(P.pos); dir.y = 0; const l = dir.length() || 1; dir.divideScalar(l); const dist = Math.max(0, Math.min(4.5, l - 2.8));
    if (gw.line) { const ax = P.pos.x, az = P.pos.z, bx = ax + dir.x * dist, bz = az + dir.z * dist, o = gw.line; o.m.position.set((ax + bx) / 2, P.pos.y + 0.07, (az + bz) / 2); o.m.rotation.set(0, Math.atan2(dir.x, dir.z), 0); o.m.scale.set(1.2, 1, Math.max(0.1, dist)); }
    if (gw.hit) gw.hit.t = 0.4;
    if (!gw.b2 && gw.t > 0.5) { gw.b2 = true; G.sfx.magic(e.pos, 'dark'); }
    return { dir, dist };
  };
  D.gravSnap = function (e, tgt) { G.fx.lightning(e.centerPos(), tgt, 0xa070ff); G.sfx.whoosh(0.4, 0.8); G.player.addShake(0.15); };
  D.gravEnd = endGrav;
  function endGrav(e, gw) { if (gw.line) G.fx.endTeleLine(gw.line); if (gw.hit) gw.hit.t = 0.15; e.gravWarn = null; }

  // ---------------------------------------------------------------- 反射: how the stance is seen
  // Burning, poison, frost and shock keep their colours and motes on a foe for good past the middle depths, so a blue glint was lost under
  // them. The stance is told by shape and movement instead: a shell of flat, dark plates with hard pale edges closes round the foe over the
  // warning (each plate flying in on its own), stays shut while it reflects, and bursts apart when it ends. It is drawn after the statuses'
  // motes and hides them by its own alpha, so its outline reads over any of them. The HP bar carries a mark (blinking: warning, steady:
  // reflecting) and the crosshair turns into a "hold fire" mark while it lies on a reflecting foe (D.mirAim, ui.js).
  // The clock itself (tickEnemy) and the numbers are unchanged; everything here only reads e.mirWarn / e.mirOn, which a co-op guest is sent.
  D.MIR_WARN = 0.8; // the warning's length (tickEnemy sets e.mirWarn to it)
  // the look, in one place (tune here)
  const MIRL = {
    pad: 0.28,        // m: the shell's gap round the foe's body (sideways; and above / below its height)
    minR: 0.6,        // m: the least half-width of the shell
    gap: 0.86,        // each plate's size against its place (1: no gaps between the plates)
    fly: 1.1,         // how far out (in shell radii) the plates start, before the warning pulls them in
    spin: 2.2,        // how much they turn on the way in (radians, at the start of the warning)
    stagger: 0.35,    // share of the warning over which the plates set off one after another
    brk: 0.45,        // s: the burst at the end
    brkOut: 2.0,      // how far (in shell radii) the plates fly at the burst
    fill: 0.5,        // the plates' own darkness (alpha: how much of what is behind them they hide)
    edge: 1.35,       // brightness of the plates' edges
    edgeCol: [0.92, 0.96, 1.0],
    fillCol: [0.02, 0.025, 0.035],
    sheenCol: [0.5, 0.58, 0.68],
    blink: 6,         // blinks a second of the edges during the warning
    hitFlash: 0.18,   // s: the plates flaring as a round strikes them while it reflects
    aimPad: 0.15,     // m: added to the shell's radius for the crosshair's test
  };
  D.MIRL = MIRL;
  let mirGeo = null, mirMat0 = null;
  const mirLive = [], mirPool = [];
  const _mv = new THREE.Vector3(), _md = new THREE.Vector3(), _mo = new THREE.Vector3();
  function mirParts() {
    if (mirGeo) return;
    // a twice-split icosahedron: 80 flat triangular plates, each with its own centre, its own random axis and its barycentric corners
    const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed(), pos = g.attributes.position, n = pos.count;
    const cen = new Float32Array(n * 3), rnd = new Float32Array(n * 4), bar = new Float32Array(n * 3);
    let s = 9173;
    const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let f = 0; f < n; f += 3) {
      const cx = (pos.getX(f) + pos.getX(f + 1) + pos.getX(f + 2)) / 3, cy = (pos.getY(f) + pos.getY(f + 1) + pos.getY(f + 2)) / 3, cz = (pos.getZ(f) + pos.getZ(f + 1) + pos.getZ(f + 2)) / 3;
      const r = [R(), R(), R(), R()];
      for (let k = 0; k < 3; k++) {
        const i = f + k;
        cen[i * 3] = cx; cen[i * 3 + 1] = cy; cen[i * 3 + 2] = cz;
        rnd.set(r, i * 4);
        bar[i * 3 + k] = 1;
      }
    }
    g.setAttribute('aCen', new THREE.BufferAttribute(cen, 3));
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
    g.setAttribute('aBary', new THREE.BufferAttribute(bar, 3));
    g.deleteAttribute('uv');
    mirGeo = g;
    const c3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    mirMat0 = new THREE.ShaderMaterial({
      uniforms: {
        uClose: { value: 0 }, uBreak: { value: 0 }, uT: { value: 0 }, uA: { value: 1 }, uWarn: { value: 0 }, uHit: { value: 0 }, uFloor: { value: -1e4 },
        uGap: { value: MIRL.gap }, uFly: { value: MIRL.fly }, uSpin: { value: MIRL.spin }, uStag: { value: MIRL.stagger }, uOut: { value: MIRL.brkOut },
        uFill: { value: MIRL.fill }, uEdge: { value: MIRL.edge }, uBlink: { value: MIRL.blink },
        uEdgeC: { value: c3(MIRL.edgeCol) }, uFillC: { value: c3(MIRL.fillCol) }, uSheenC: { value: c3(MIRL.sheenCol) },
      },
      vertexShader: `
        attribute vec3 aCen; attribute vec4 aRnd; attribute vec3 aBary;
        uniform float uClose, uBreak, uGap, uFly, uSpin, uStag, uOut;
        varying vec3 vBary; varying vec3 vN; varying vec3 vV; varying float vWy; varying float vSeed; varying float vK;
        vec3 rotA(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
        void main() {
          // each plate sets off a little after the one before (aRnd.w), so the shell is seen to close rather than fade in
          float k = clamp((uClose - aRnd.w * uStag) / max(0.001, 1.0 - uStag), 0.0, 1.0);
          float open = 1.0 - k * k * (3.0 - 2.0 * k);
          vec3 ax = normalize(aRnd.xyz - 0.5 + vec3(0.001));
          float ang = open * uSpin * (0.6 + aRnd.w) + uBreak * (2.5 + aRnd.w * 4.0);
          vec3 cn = normalize(aCen);
          vec3 loc = rotA((position - aCen) * (uGap - 0.4 * uBreak), ax, ang);
          vec3 p = aCen + loc + cn * (open * uFly * (0.7 + aRnd.w * 0.6) + uBreak * uOut * (0.6 + aRnd.w * 0.8)) + (aRnd.xyz - 0.5) * (open * 0.8 + uBreak * 0.9);
          p.y -= uBreak * uBreak * 1.4;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWy = wp.y;
          vec4 mv = viewMatrix * wp;
          vN = normalize(normalMatrix * rotA(cn, ax, ang));
          vV = -mv.xyz; vBary = aBary; vSeed = aRnd.w; vK = 1.0 - open;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uT, uA, uWarn, uHit, uFloor, uBreak, uFill, uEdge, uBlink;
        uniform vec3 uEdgeC, uFillC, uSheenC;
        varying vec3 vBary; varying vec3 vN; varying vec3 vV; varying float vWy; varying float vSeed; varying float vK;
        void main() {
          if (vWy < uFloor) discard;
          float e = min(min(vBary.x, vBary.y), vBary.z), w = fwidth(e);
          float rim = 1.0 - smoothstep(w * 0.9, w * 2.4, e);          // a hard line on each plate's edge, about two pixels wide
          float bev = 1.0 - smoothstep(0.0, 0.18, e);                   // the bevel inside it
          vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
          float fr = pow(1.0 - abs(dot(n, normalize(vV))), 2.0);
          float sweep = smoothstep(0.82, 1.0, sin(vWy * 2.6 - uT * 4.0 + vSeed * 1.5) * 0.5 + 0.5);   // a glint running up the plates
          float face = gl_FrontFacing ? 1.0 : 0.45;
          // the warning: the edges blink hard (on / off, not a soft pulse) while the plates close in
          float bl = uWarn > 0.5 ? 0.35 + 0.65 * step(0.45, fract(uT * uBlink)) : 1.0;
          float a = (uFill + 0.25 * fr) * uA * face * (0.35 + 0.65 * vK) * (1.0 - uBreak * 0.5);
          vec3 col = (uFillC + uSheenC * (0.22 * fr + 0.3 * sweep + 0.2 * bev)) * a;
          col += uEdgeC * (rim * uEdge * bl + bev * 0.12 + uHit * (0.6 + rim)) * uA * face;   // (light: added)
          gl_FragColor = vec4(col, a);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    });
    mirMat0.extensions = { derivatives: true };
  }
  function mirMesh() {
    mirParts();
    let m = mirPool.pop();
    if (!m) { m = new THREE.Mesh(mirGeo, mirMat0.clone()); m.frustumCulled = false; m.renderOrder = 12; } // (after the statuses' motes)
    m.material.uniforms.uT.value = Math.random() * 10;
    m.visible = true; G.scene.add(m);
    return m;
  }
  function mirStart(e) {
    const s = { e, m: mirMesh(), brk: -1, hit: 0, on: false, pos: new THREE.Vector3() };
    e._mirS = s; mirLive.push(s);
    if (!(e.mirOn > 0)) G.sfx.magic && G.sfx.magic(e.pos, 'holy'); // (the warning)
    return s;
  }
  function mirRelease(s, i) {
    s.m.visible = false; if (s.m.parent) s.m.parent.remove(s.m);
    mirPool.push(s.m); mirLive.splice(i, 1);
    if (s.e._mirS === s) s.e._mirS = null;
  }
  // the burst at the end (or the foe gone mid-stance)
  function mirBreak(s, quiet) {
    if (s.brk >= 0) return;
    s.brk = 0;
    if (quiet) return;
    G.fx.flash(s.pos, 0xe8f0ff, 22, 0.12, 5);
    G.sfx.breakObj && G.sfx.breakObj(s.pos, 'ceramic');
  }
  // the shell's half sizes for a foe
  function mirSize(e, out) {
    const r = Math.max(MIRL.minR, (e.radius || 0.5) * 1.15) + MIRL.pad, hh = (e.height || 1.8) * 0.5 + MIRL.pad;
    return out.set(r, hh, r);
  }
  // every frame (game.js, after D.update): starts the shells of the foes whose stance began, moves and draws them, ends them
  D.mirFrame = function (dt) {
    const list = G.enemies && G.enemies.list;
    if (list) for (let i = 0; i < list.length; i++) { const e = list[i]; if (!e._mirS && e.alive && !e.dying && (e.mirWarn > 0 || e.mirOn > 0)) mirStart(e); }
    for (let i = mirLive.length - 1; i >= 0; i--) {
      const s = mirLive[i], e = s.e, u = s.m.material.uniforms;
      const gone = !e.alive || e.dying || e.removed || !list || !list.includes(e);
      if (!gone) {
        // (on a guest the stance is the host's word, eased down between its snapshots: coop/client.js)
        s.pos.set(e.pos.x, e.pos.y + (e.height || 1.8) * 0.5, e.pos.z);
        if (e.mirOn > 0) { u.uClose.value = 1; u.uWarn.value = 0; if (!s.on) { s.on = true; G.sfx.shieldUp && G.sfx.shieldUp(); } }
        else if (e.mirWarn > 0) { u.uClose.value = U.clamp(1 - e.mirWarn / D.MIR_WARN, 0, 1); u.uWarn.value = 1; }
        else mirBreak(s);
      } else mirBreak(s, true);
      if (s.brk >= 0) {
        s.brk += dt / MIRL.brk;
        if (s.brk >= 1) { mirRelease(s, i); continue; }
        u.uWarn.value = 0;
      }
      s.hit = Math.max(0, s.hit - dt);
      u.uBreak.value = Math.max(0, s.brk);
      u.uA.value = s.brk >= 0 ? 1 - s.brk : 1;
      u.uHit.value = s.hit / MIRL.hitFlash;
      u.uT.value += dt;
      mirSize(e, s.m.scale); s.m.position.copy(s.pos);
      u.uFloor.value = e.flyer ? -1e4 : e.pos.y + 0.02;
    }
  };
  // the stance of the foe the crosshair lies on: 2 reflecting, 1 warning, 0 none (ui.js: the hold-fire mark)
  D.mirAim = function () {
    if (!mirLive.length || P.dead) return 0;
    const cam = G.camera; if (!cam) return 0;
    cam.getWorldPosition(_mo); cam.getWorldDirection(_md);
    let best = 0, bt = Infinity;
    for (const s of mirLive) {
      if (s.brk >= 0) continue;
      const e = s.e, st = e.mirOn > 0 ? 2 : e.mirWarn > 0 ? 1 : 0; if (!st) continue;
      _mv.copy(s.pos).sub(_mo);
      const t = _mv.dot(_md); if (t <= 0 || t > 120) continue;
      const r = Math.max(s.m.scale.x, s.m.scale.y) + MIRL.aimPad;
      if (_mv.lengthSq() - t * t > r * r) continue;
      if (t >= bt) continue;
      // (not through a wall)
      const wh = G.world && G.world.raycast ? G.world.raycast(_mo, _md, t) : null;
      if (wh && wh.t < t - r) continue;
      bt = t; best = st;
    }
    return best;
  };
  // a round striking the reflecting shell: it flares
  D.mirHit = function (e) { if (e._mirS && e._mirS.brk < 0) e._mirS.hit = MIRL.hitFlash; };
  D.mirClear = function () { for (let i = mirLive.length - 1; i >= 0; i--) mirRelease(mirLive[i], i); };
  // made with the other effects' shaders behind the loading screen, not as the first shell closes (vfx.js VX.warmShow)
  D.mirWarm = function () {
    mirParts();
    const m = mirMesh(); m.position.set(0, -500, 0); m.material.uniforms.uClose.value = 1;
    return () => { const i = mirPool.indexOf(m); if (i < 0) { m.visible = false; if (m.parent) m.parent.remove(m); mirPool.push(m); } };
  };
  // the bounce's numbers, the same for every shooter: a tenth of what the rounds did is sent back, at most once every 0.5 s, and no more
  // than 4% of the shooter's max HP at a time
  D.MIR_SHARE = 0.1; D.MIR_GAP = 0.5; D.MIR_CAP = 0.04;
  D.mirTipShow = function () { G.ui.toastSmall && G.ui.toastSmall('🪞 反射 — 殻が閉じている間の射撃は跳ね返る'); };
  // a round striking the reflecting shell: the shell flares and the damage is kept in acc (one tally per shooter: the foe itself for the
  // player here). Returns what is due back now (before the cap), or 0
  D.mirTake = function (e, dealt, acc) {
    acc.mirrorAcc = (acc.mirrorAcc || 0) + dealt * D.MIR_SHARE;
    D.mirHit(e);
    const now = GM.time;
    if (now - (acc.mirrorT || -9) > D.MIR_GAP && acc.mirrorAcc > 1) { const a = acc.mirrorAcc; acc.mirrorT = now; acc.mirrorAcc = 0; return a; }
    return 0;
  };
  // the bounce reaching the player: capped by the player's max HP; a bright line back, a clink off the plates and a knock to the view.
  // e: the foe (or a stand-in with pos); c: where it comes from (the foe's centre when not given)
  D.mirBack = function (e, due, c) {
    c = c || e.centerPos();
    const d = Math.min(due, P.stats.maxHp * D.MIR_CAP);
    C.damagePlayer(d, { src: 'ranged', attacker: e, pos: c, blA: '反射' });
    G.fx.tracer(c, P.chestPos(), 0xe8f0ff, 0.05, 0.2); G.fx.flash(c, 0xe8f0ff, 30, 0.1, 6);
    G.sfx.hitShield && G.sfx.hitShield(c); P.addShake && P.addShake(0.1);
    return d;
  };
  D.onHurt = function (e, info, dealt) {
    const m = e.mut;
    if (m.mirror && e.mirOn > 0 && info.src === 'bullet' && dealt > 0 && !info.proc) {
      const due = D.mirTake(e, dealt, e);
      if (due > 0) D.mirBack(e, due);
    }
    if (m.blink && e.alive && GM.time - (e.blinkT || -9) > 4 && Math.random() < 0.3) {
      e.blinkT = GM.time;
      const w = G.world;
      const rg = new G.RNG((Math.random() * 1e9) >>> 0), open = (x, z, idx) => (!w.reachMask || w.reachMask[idx]) && Math.abs(w.nf[idx] - e.pos.y) < 2.5 && Math.hypot(x - P.pos.x, z - P.pos.z) > 5 && Math.hypot(x - P.pos.x, z - P.pos.z) < 10;
      const fit = G.enemies.fits(e.def), c = (fit && w.randomOpenCell(rg, (x, z, idx) => open(x, z, idx) && fit(x, z, idx))) || w.randomOpenCell(rg, open); // (a tall one: where its whole height fits)
      if (c) { G.fx.smoke(e.centerPos(), 8, 1, 0x3050a0, 0.5, 0.6); e.pos.set(c.x, c.y + (e.flyer ? 2.5 : 0), c.z); e.vel.set(0, 0, 0); G.fx.smoke(e.centerPos(), 8, 1, 0x3050a0, 0.5, 0.6); G.sfx.whoosh(0.3, 1.4); }
    }
  };
  // undying: 0.5 s falling, lying there while the light gathers (the fall, the streaks and the bar filling: enemies.js E.riseShow), then
  // the rise (the last 0.7 s)
  D.UNDYING_T = 2.4;
  D.undyingTick = function (e, dt) {
    const T = D.UNDYING_T, t = T - e.stateT, rise = U.clamp((t - (T - 0.7)) / 0.7, 0, 1);
    G.enemies.riseShow(e, dt, e.stateT, T, 0.4);
    const c = e.centerPos();
    if (t > 1.0 && !e.undyTele) { e.undyTele = true; G.fx.ring(e.pos.clone(), 1.6, 0xffe9a0, 1.0, { start: 0.9 }); G.sfx.magic(e.pos, 'holy'); }
    if (rise > 0 && !e.risen) {
      e.risen = true;
      // the moment it gets up: a pillar of light, a burst of motes, a ring and a roar
      const top = e.pos.clone().add(new THREE.Vector3(0, 7, 0));
      G.fx.beam(e.pos.clone(), top, 0xfff0c0, Math.max(0.5, e.radius * 1.2), 0.55);
      G.fx.beam(e.pos.clone(), top, 0xffffff, Math.max(0.2, e.radius * 0.45), 0.4);
      G.fx.flash(c, 0xfff0c0, 60, 0.4, 12);
      G.fx.ring(e.pos.clone(), 3.2, 0xffe9a0, 0.7);
      for (let i = 0; i < 26; i++) G.fx.add.spawn(c.x, c.y, c.z, U.rand(-4, 4), U.rand(2, 7), U.rand(-4, 4), 0.9, 0.16, 0.02, 1.6, 1.4, 0.75, 1, 6, 1);
      G.sfx.monster(e.pos, 'roar', e.def.pitch * 1.15, 0.9);
      G.sfx.heal && G.sfx.heal();
      G.ui.feed(`♻️ ${e.def.name} が復活した`);
    }
    if (e.stateT <= 0) {
      e.hp = e.maxHp * 0.4; e.state = 'chase'; e.stateT = 0; e.atkCd = Math.max(e.atkCd, 0.6);
      e.untargetable = false; e.dyingVisual = false; e.undyTele = false;
      G.enemies.riseEnd(e);
    }
  };
  // returns false to cancel the death (undying)
  D.onDie = function (e, info) {
    const m = e.mut;
    if (m.undying && !e.mutRevived) {
      // it really goes down first (untouchable while it lies there), then gathers light and gets back up: see the 'undying' state in enemies.js
      e.mutRevived = true; e.hp = 1;
      e.state = 'undying'; e.stateT = D.UNDYING_T; e.untargetable = true; e.dyingVisual = true; e.risen = false;
      G.sfx.monsterDie(e.pos, e.def.sound, e.def.pitch);
      G.fx.blood(e.centerPos(), null, e.bloodColor, 10);
      return false;
    }
    return true;
  };
  D.onDeath = function (e) {
    const m = e.mut;
    if (m.volatile) {
      const p = e.centerPos(), dmg = P.stats.maxHp * 0.3;
      G.fx.telegraph(e.pos.clone(), 4, 1.0, 0xff6020);
      // (on the game's time, as its circle fills; left behind with the area. null: no skill's doing, whatever killed it)
      G.abilities.task(() => C.explode(p, 4, dmg, { enemy: true, src: 'explosion', blW: e.def.name, blA: '死に際の爆発' }), 1.0, null);
    }
    if (m.splitter) {
      for (let i = 0; i < 2; i++) {
        const s = G.enemies.spawn(e.def, Math.max(1, e.level - 2), e.pos.clone().add(V(U.rand(-0.8, 0.8), 0.2, U.rand(-0.8, 0.8))), { scale: 0.6, hpMul: 0.3, noSplit: true });
        s.state = 'chase'; s.stateT = 0; s.noReward = true; GM.onChildSpawn(e, s);
      }
    }
  };
  D.onPlayerHit = function (e, dmg) { if (e.mut && e.mut.leech) { e.hp = Math.min(e.maxHp, e.hp + dmg * 0.5 + e.maxHp * 0.01); G.fx.tracer(P.chestPos(), e.centerPos(), 0xc01030, 0.03, 0.2); } };
  D.speedMul = (e) => (e.hasteT > 0 ? 1.3 : 1) * (e.mut && e.mut.frenzy && e.hp < e.maxHp * 0.4 ? 1.4 : 1);

  // ---------------------------------------------------------------- anomalies
  D.ANOMS = [
    { id: 'darkness', name: '暗黒', icon: '🌑', desc: '光が奪われる。手元の灯りだけが頼り。' },
    { id: 'meteor', name: '隕石雨', icon: '☄️', desc: '頭上から火球が降り注ぐ。落下地点に赤い円が出る。' },
    { id: 'stalker', name: '追跡者', icon: '👁️‍🗨️', desc: 'しばらくすると倒せない追跡者が現れ、ゆっくり追ってくる。エリアを片付けると消える。' },
    { id: 'miasma', name: '毒ガス', icon: '☁️', desc: '毒の霧が漂って寄ってくる。中にいるとHPが削れる。' },
  ];
  D.ANOM_BY_ID = Object.fromEntries(D.ANOMS.map((a) => [a.id, a]));
  const COMBAT_KINDS = ['combat', 'elite', 'cursed', 'vault', 'trial', 'defense', 'feast'];
  D.startArea = function (n, kind) {
    D.endArea();
    G.weapons.devour = 0;
    const A = (D.cur = { list: [], t: 0 });
    if (!COMBAT_KINDS.includes(kind) || kind === 'trial') return;
    n = G.Run.depthArea(n);
    let chance = n < 14 ? 0 : Math.min(0.75, 0.3 + (n - 14) * 0.025);
    if (G.Toll.n('pact_anomaly')) chance = 1;
    // drawn from the run seed and the area, so entering the same area again (a soul lantern restarts it) gives the same anomaly
    const rng = new G.RNG((GM.seed ^ U.hashStr('anom' + GM.area + kind)) >>> 0);
    if (rng.next() < chance) A.list.push(D.ANOMS[Math.floor(rng.next() * D.ANOMS.length)].id);
    if (G.Toll.n('pact_night') && !A.list.includes('darkness')) A.list.push('darkness');
    if (G.Toll.n('pact_hunted') && !A.list.includes('stalker')) A.list.push('stalker');
    if (!A.list.length) return;
    for (const id of A.list) { G.save.mark('items', 'anom_' + id); D['start_' + id] && D['start_' + id](A); }
    const names = A.list.map((id) => D.ANOM_BY_ID[id].icon + ' ' + D.ANOM_BY_ID[id].name).join('　');
    const ids = A.list.slice();
    setTimeout(() => { if (D.cur === A) G.HudX.anomalyAlert(ids); else G.ui.toast(`⚠ 異変：${names}`, 'warn'); }, 450);
  };
  // the area is cleared: the darkness lifts (other anomalies end with the area as before)
  D.liftDarkness = function () {
    const A = D.cur; if (!A || !A.dark) return;
    const L = GM.lights;
    if (A.dark.world === G.world) {
      L.hemi.intensity = A.dark.h; L.amb.intensity = A.dark.a; L.moon.intensity = A.dark.m;
      G.scene.fog.density = A.dark.fd; G.scene.fog.color.copy(A.dark.fc);
      if (A.dark.bg && G.scene.background && G.scene.background.isColor) G.scene.background.copy(A.dark.bg);
      G.fx.setFog(G.scene.fog.color, G.scene.fog.density);
    }
    // (the lamp is put out, not taken away, until the area ends: a light fewer changes the shader of every surface it lit, and each
    // was made again as it was next drawn)
    A.dark.spot.intensity = 0; A.spot0 = A.dark.spot;
    GM.setDarkness(false);
    A.dark = null; A.list = A.list.filter((id) => id !== 'darkness');
    G.ui.toastSmall('🌅 暗黒が晴れた');
  };
  D.anomText = () => (D.cur && D.cur.list.length ? D.cur.list.filter((id) => D.ANOM_BY_ID[id]).map((id) => D.ANOM_BY_ID[id].icon + D.ANOM_BY_ID[id].name).join(' ') : ''); // (an id no longer in the game, from an older save: left out)
  D.endArea = function () {
    const A = D.cur; if (!A) return;
    if (A.spot0) { G.camera.remove(A.spot0); G.camera.remove(A.spot0.target); A.spot0.dispose && A.spot0.dispose(); A.spot0 = null; }
    if (A.dark) { const L = GM.lights; if (A.dark.world !== G.world) { G.camera.remove(A.dark.spot); G.camera.remove(A.dark.spot.target); GM.setDarkness(false); } else { L.hemi.intensity = A.dark.h; L.amb.intensity = A.dark.a; L.moon.intensity = A.dark.m; G.scene.fog.density = A.dark.fd; G.scene.fog.color.copy(A.dark.fc); if (A.dark.bg && G.scene.background && G.scene.background.isColor) G.scene.background.copy(A.dark.bg); G.fx.setFog(G.scene.fog.color, G.scene.fog.density); G.camera.remove(A.dark.spot); G.camera.remove(A.dark.spot.target); A.dark.spot.dispose && A.dark.spot.dispose(); GM.setDarkness(false); } }
    if (A.fogs) for (const f of A.fogs) G.scene.remove(f.g);
    // (one whose world is gone already is no kill: it was counted in the run a soul lantern had just taken back to the entrance)
    if (A.stalker && A.stalker.alive && !A.stalker.removed) { A.stalker.noReward = true; A.stalker.hp = 0; A.stalker.invuln = false; C.killEnemy(A.stalker, { src: 'clear', proc: true }, 0); }
    D.cur = null;
  };
  D.start_darkness = function (A) {
    const L = GM.lights;
    A.dark = { h: L.hemi.intensity, a: L.amb.intensity, m: L.moon.intensity, fd: G.scene.fog.density, fc: G.scene.fog.color.clone(), bg: G.scene.background && G.scene.background.isColor ? G.scene.background.clone() : null, world: G.world };
    // pitch black: only your lamp, a few dimmed torches and glowing things remain
    L.hemi.intensity *= 0.03; L.amb.intensity *= 0.02; L.moon.intensity *= 0.02;
    G.scene.fog.color.setRGB(0.004, 0.004, 0.006); G.scene.fog.density *= 1.7; G.fx.setFog(G.scene.fog.color, G.scene.fog.density);
    if (G.scene.background && G.scene.background.isColor) G.scene.background.setRGB(0.002, 0.002, 0.004);
    GM.setDarkness(true);
    const spot = new THREE.SpotLight(0xfff0d8, 90, 34, 0.42, 0.5, 1.6);
    spot.position.set(0.25, -0.2, 0); G.camera.add(spot); spot.target.position.set(0, -0.6, -6); G.camera.add(spot.target);
    A.dark.spot = spot;
  };
  D.start_meteor = function (A) { A.meteorT = 4; };
  D.start_stalker = function (A) { A.stalkT = G.Toll.n('pact_hunted') && !A.list.includes('stalker') ? 50 : 40; };
  D.start_miasma = function (A) {
    A.fogs = [];
    const w = G.world;
    for (let i = 0; i < 4; i++) {
      const c = w.randomOpenCell(new G.RNG((Math.random() * 1e9) >>> 0), (x, z) => Math.hypot(x - P.pos.x, z - P.pos.z) > 18);
      if (!c) continue;
      const g = new THREE.Group(); g.position.set(c.x, c.y + 1.2, c.z);
      for (let k = 0; k < 5; k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0x6a2a8a, transparent: true, opacity: 0.35, depthWrite: false })); s.position.set(U.rand(-1.5, 1.5), U.rand(-0.5, 1), U.rand(-1.5, 1.5)); s.scale.setScalar(U.rand(4, 6.5)); g.add(s); }
      G.scene.add(g);
      A.fogs.push({ g, r: 3.4, sp: U.rand(1.1, 1.6) });
    }
  };
  D.update = function (dt) {
    const A = D.cur; if (!A || !A.list.length || GM.state !== 'playing') return;
    if (G.Arrival && G.Arrival.holding()) return; // (nobody out of the lift chamber yet: the area's clock has not started, arrival.js)
    A.t += dt;
    const cleared = GM.areaCleared;
    if (A.meteorT !== undefined && !cleared) {
      A.meteorT -= dt;
      if (A.meteorT <= 0) {
        A.meteorT = U.rand(2.2, 4);
        const tgt = P.pos.clone().add(V(U.rand(-5, 5), 0, U.rand(-5, 5)));
        const gy = G.world.groundAt(V(tgt.x, P.pos.y + 3, tgt.z), 0.3, 12); tgt.y = gy > -Infinity ? gy : P.pos.y;
        G.fx.telegraph(tgt.clone(), 3.4, 1.4, 0xff5010);
        G.abilities.task(() => {
          if (D.cur !== A) return;
          G.fx.tracer(tgt.clone().add(V(6, 30, -4)), tgt.clone().add(V(0, 0.5, 0)), 0xff8030, 0.25, 0.25);
          C.explode(tgt.clone().add(V(0, 0.4, 0)), 3.4, P.stats.maxHp * 0.24, { enemy: true, src: 'explosion', color: 0xff6020, blA: '隕石' });
        }, 1.4, null);
      }
    }
    if (A.stalkT !== undefined && !cleared && !A.stalker) {
      A.stalkT -= dt;
      if (A.stalkT <= 0) {
        const e = GM.spawnEnemy({ def: G.ENEMY_BY_ID.wraith_normal || G.ENEMIES.find((x) => x.plan === 'wraith'), noMut: true });
        if (e) {
          A.stalker = e; e.stalker = true; e.invuln = true; e.ignoreCount = true; e.noReward = true; e.champion = true;
          e.speed = 3.0; e.dmg = P.stats.maxHp * 0.35; e.def = Object.assign({}, e.def, { name: '深淵の追跡者', flyer: true });
          e.model.group.scale.setScalar(1.6); e.makeCurseRing(0x400010);
          G.ui.toast('👁️‍🗨️ 追跡者が現れた — 倒せない。急いでエリアを片付けろ！', 'warn'); G.sfx.monster(e.pos, 'roar', 0.35, 1.3);
        } else A.stalkT = 5;
      }
    }
    if (A.fogs && !cleared) {
      for (const f of A.fogs) {
        const to = P.pos.clone().setY(P.pos.y + 1.2).sub(f.g.position); const l = to.length();
        if (l > 0.5) f.g.position.addScaledVector(to.divideScalar(l), f.sp * dt);
        f.g.children.forEach((s, i) => { s.material.rotation += dt * (i % 2 ? 0.3 : -0.3); });
        if (l < f.r) { A.dotAcc = (A.dotAcc || 0) + dt; if (A.dotAcc > 0.5) { A.dotAcc = 0; C.damagePlayer(P.stats.maxHp * 0.03, { src: 'dot', elem: 'poison', cause: '毒' }); } }
      }
    }
    if (cleared && A.fogs) for (const f of A.fogs) f.g.children.forEach((s) => { s.material.opacity = Math.max(0, s.material.opacity - dt * 0.4); });
    if (cleared && A.stalker && A.stalker.alive) { A.stalker.invuln = false; A.stalker.hp = 0; C.killEnemy(A.stalker, { src: 'clear', proc: true }, 0); }
  };

  // ---------------------------------------------------------------- pacts
  D.offerPact = function (after) {
    GM.offerBuffs(false, {
      filter: (b) => b.cat === 'pact', title: 'ABYSSAL PACT', sub: '深淵は代償を求める — 誓いを1つ結べ　|　必須・報酬付き', noReroll: true,
      onPicked: (b) => { if (b.id === 'pact_merciless') { P.revives++; G.ui.toast('🪔 魂の灯火が1つ灯った', 'good'); } },
      after,
    });
  };

  // codex entries (mutations & anomalies are "discovered" when first met)
  D.CODEX = [
    { id: 'mut_pileres', name: '衝撃耐性 Ⅰ〜Ⅲ', icon: '🪨', rarity: 'epic', desc: 'パイルドライバーの衝撃を受け流す。Ⅰ: -30% / Ⅱ: -55% / Ⅲ: -75%。', cat: '耐性' },
    ...D.MUTS.map((m) => ({ id: 'mut_' + m.id, name: '変異：' + m.name, icon: m.icon, rarity: 'epic', desc: m.desc, cat: '変異' })),
    ...D.ANOMS.map((a) => ({ id: 'anom_' + a.id, name: '異変：' + a.name, icon: a.icon, rarity: 'legendary', desc: a.desc + '\n深層の戦闘エリアで発生することがある。', cat: '異変' })),
  ];
})();
