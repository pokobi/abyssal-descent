'use strict';
// 石壁, readied before it is set down. Its key takes it in hand (no cooldown yet): both hands go out low over the ground (castanim_skills.js
// sk_wallhold, the gun lowered) and a preview of the wall - its size with the upgrades, the way it would stand - stands on the floor where
// you aim, WALL_REACH m off at the most (abilities.js A.wallSpot). The sights' button turns it a quarter round (across the way you face /
// along it; it goes back to across when it is put away). Fire sets it down there (A.castNow: the cooldown, a charge, is spent then, and
// the hands haul it up, sk_wallraise); where there is no room for it, it says so and stays in hand. The key again, another weapon, a
// reload, an item, a grenade, another skill or ultimate that goes off, the pile driver, death, a screen opened, another area: it is put
// away and nothing is spent. While it is in hand the gun neither fires nor swings nor aims, and the fire press that sets it down is not
// the gun's (nor is the button, held on, until it is let go). Moving, jumping and crouching go on.
// The preview: a pale stone-coloured ghost of the slab with a dark-gold frame where it fits; a red one with a cross on its faces where it
// does not (not by its colour alone). Only you see it; the others see your arms put out (P.wallAim: the co-op body, js/coop).
(function () {
  const WA = (G.WallAim = {});
  const A = G.abilities, I = G.input, CA = G.CastAnim;
  const P = () => G.player;
  const MINE = { barrier_hold: 1, barrier_turn: 1 };
  let S = null;        // { sk, area, rot, weapon, melee, free, m2, m2T, frame, spot }
  let hold0 = false;   // set down: the fire button is not the gun's until it is let go
  WA.active = () => !!S;
  WA.rot = () => (S ? S.rot : 0);
  WA.spot = () => (S ? S.spot : null);
  const mobile = () => document.documentElement.classList.contains('m');
  const play = (id) => !!(CA && CA.play && CA.play(id));
  const caIs = (id) => { const c = CA && CA.current ? CA.current() : null; return !!(c && (id ? c.id === id : MINE[c.id])); };
  const deny = (sk) => { G.sfx.ui('deny'); G.ui.abilityDeny(sk); };

  // ---------------- in hand / put away ----------------
  function take(sk) {
    const p = P();
    if (S) { putAway(true); return; }
    if (p.dead) return;
    if (p.liftLock || p.duelLock || (p.handsBlocked && p.handsBlocked())) { deny(sk); return; }
    if (!A.ready(sk)) { deny(sk); return; }
    p.handsHooks = p.handsHooks || {};
    if (!p.handsHooks.wallaim) p.handsHooks.wallaim = { active: () => !!S, stop: () => putAway(false), word: '🧱 石壁を解除' };
    p.beginHands('wallaim');   // (what else had the hands is put down: player.js stopActions)
    S = { sk, area: G.game.area, rot: 0, weapon: p.weapon, melee: !!p.meleeMode, free: !I.mouse[0], m2: !!I.mouse[2], m2T: -9, frame: G.game.frameN | 0, spot: null };
    p.wallAim = true;
    G.weapons.anim.throwT = 0.6;
    play('barrier_hold');
    hint(true);
  }
  // soft: by its own key (a click; the hands lowered out of the view rather than gone at once)
  function putAway(soft) {
    if (!S) return;
    S = null; P().wallAim = false;
    hint(false); hidePreview();
    const W = G.weapons; if (W && W.anim) W.anim.throwT = 0;
    if (caIs()) CA.cut('switch');
    if (soft) G.sfx.mech('click', 0, 0.6);
  }
  WA.putAway = () => putAway(false);
  function setDown() {
    const sp = A.wallSpot(S.sk, S.rot);
    if (!sp.ok) { S.free = false; G.sfx.ui('deny'); G.ui.toastSmall('🛡️ 設置できない'); return; }
    const sk = S.sk;
    S = null; P().wallAim = false; hint(false); hidePreview();
    const W = G.weapons; if (W && W.anim) W.anim.throwT = 0;
    hold0 = true;
    if (A.castNow(sk, sp)) P().wallSetT = G.game.time;   // (its motion: castSkill plays the table's 'barrier', sk_wallraise, from the hands where they are)
    else if (caIs()) CA.cut('switch');
  }

  // ---------------- each frame (after the skills' keys: A.update) ----------------
  function tick() {
    if (hold0 && !I.mouse[0]) hold0 = false;
    if (!S) return;
    const p = P(), W = G.weapons, GM = G.game, fN = GM.frameN | 0;
    // (fN: frames drawn with no step of the world between them - a pause, a screen in front - put it away too)
    if (p.dead || GM.state !== 'playing' || GM.area !== S.area || fN - S.frame > 2 || p.weapon !== S.weapon || !!p.meleeMode !== S.melee || W.switchT > 0
      || p.pileState || p.liftLock || p.duelLock || (G.ItemAnim && G.ItemAnim.busy()) || (G.GrenHold && G.GrenHold.active()) || (A.flareHeld && A.flareHeld())
      || !p.skills.includes(S.sk) || (G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen())) { putAway(false); return; }
    S.frame = fN;
    W.anim.throwT = 0.6;   // (the gun neither fires nor swings while it is in hand: weapons.js, melee.js)
    if (!I.mouse[0]) S.free = true;
    // the sights' button turns it a quarter round (a phone's sights button stays down till pressed again: its letting go turns it too,
    // but not the one that follows a press at once - a hand weapon's tap)
    const m2 = !!I.mouse[2];
    let turn = !!I.mpressed[2];
    if (turn) S.m2T = GM.time;
    else if (mobile() && S.m2 && !m2 && GM.time - S.m2T > 0.25) turn = true;
    S.m2 = m2;
    if (turn) { S.rot ^= 1; play('barrier_turn'); G.sfx.mech('grab', 0, 0.4); }
    else if (!caIs()) play('barrier_hold');
    S.spot = A.wallSpot(S.sk, S.rot);
    drawPreview(S.spot);
    if (I.mpressed[0] && S.free && !p.mantle) setDown();
  }

  // the skill's key: taken in hand / put away; any other skill or ultimate that goes off puts it away first
  const cast0 = A.cast;
  A.cast = function (sk) {
    if (sk && sk.id === 'barrier' && !A.isUlt(sk)) return take(sk);
    if (S && sk && A.ready(sk)) putAway(false);
    return cast0.apply(A, arguments);
  };
  // (the pointer let go - a pause, a screen opened, the fall - puts it away too)
  G.on('lockchange', (on) => { if (!on) putAway(false); });
  const up0 = A.update;
  A.update = function (dt) { const r = up0.apply(A, arguments); tick(dt); return r; };
  // the gun's own inputs held back while it is in hand (fire, the sights), and after it is set down the fire button until let go - and
  // in the frame it is let go: a phone's fire button held down presses fire again at each frame's end (mobile.js I.endFrame), so the
  // frame after the finger lifts still has a press in it
  const wu0 = G.weapons.update;
  G.weapons.update = function (dt) {
    const held = hold0;
    if (hold0 && !I.mouse[0]) hold0 = false;
    if (!S && !held) return wu0.apply(G.weapons, arguments);
    const m0 = I.mouse[0], m2 = I.mouse[2], p0 = I.mpressed[0], p2 = I.mpressed[2];
    I.mouse[0] = false; I.mpressed[0] = false;
    if (S) { I.mouse[2] = false; I.mpressed[2] = false; }
    try { return wu0.apply(G.weapons, arguments); } finally { I.mouse[0] = m0; I.mouse[2] = m2; I.mpressed[0] = p0; I.mpressed[2] = p2; }
  };

  // ---------------- the keys shown (the grenade's own box: style.css #gren-hint) ----------------
  let hintEl = null;
  function hint(on) {
    if (!hintEl) hintEl = document.getElementById('gren-hint');
    if (!hintEl) { hintEl = document.createElement('div'); hintEl.id = 'gren-hint'; ((G.ui.el && G.ui.el.hud) || document.body).appendChild(hintEl); }
    if (on && S) {
      const M = mobile(), k = (s) => `<kbd>${s}</kbd>`, i = P().skills.indexOf(S.sk);
      hintEl.innerHTML = `<b>${S.sk.def.icon || '🧱'} ${S.sk.def.name}</b><span>${k(M ? '射撃' : '左クリック')}置く</span><span>${k(M ? '構え' : '右クリック')}向きを変える</span><span>${k(M ? 'スキル' : G.input.skillKey(i >= 0 ? i : 1))}やめる</span>`;
    }
    hintEl.classList.toggle('on', !!(on && S));
  }

  // ---------------- the preview ----------------
  // a ghost of the slab (its faces), its edges as a frame, its foot on the floor, and where it does not fit a cross over each face.
  // Plain unlit see-through colours (their shader made with the area's: WA.kitObj, warmup.js)
  const COL = { ok: { fill: 0xcdb98c, edge: 0xd8b25e, foot: 0xb89a62 }, bad: { fill: 0xb0483a, edge: 0xe0644c, foot: 0x9a3a2e } };
  let pv = null;
  function mats() {
    const m = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false });
    const o = {};
    for (const k of ['ok', 'bad']) o[k] = { fill: m(COL[k].fill, k === 'ok' ? 0.2 : 0.24), edge: m(COL[k].edge, 0.85), foot: m(COL[k].foot, 0.38) };
    return o;
  }
  let MAT = null;
  const box = () => (G.Props && G.Props.PG && G.Props.PG.box) || (WA._box = WA._box || new THREE.BoxGeometry(1, 1, 1));
  function build() {
    if (!MAT) MAT = mats();
    const g = new THREE.Group(); g.name = 'wallPreview';
    const mk = (mat) => { const o = new THREE.Mesh(box(), mat); o.raycast = () => {}; o.castShadow = false; o.receiveShadow = false; o.renderOrder = 4; g.add(o); return o; };
    pv = { g, fill: mk(MAT.ok.fill), foot: mk(MAT.ok.foot), edges: [], cross: [], bad: null, dims: '' };
    for (let i = 0; i < 12; i++) pv.edges.push(mk(MAT.ok.edge));
    for (let i = 0; i < 4; i++) pv.cross.push(mk(MAT.bad.edge));
  }
  function layout(hw, ht, h) {
    const key = hw + ',' + ht + ',' + h; if (pv.dims === key) return; pv.dims = key;
    const e = 0.035, L = 2 * hw, T = 2 * ht;
    pv.fill.scale.set(L, h, T); pv.fill.position.set(0, h / 2, 0);
    pv.foot.scale.set(L + 0.3, 0.02, T + 0.3); pv.foot.position.set(0, 0.015, 0);
    let i = 0;
    for (const y of [0, h]) for (const z of [-ht, ht]) { const o = pv.edges[i++]; o.scale.set(L + e, e, e); o.position.set(0, y, z); }
    for (const x of [-hw, hw]) for (const z of [-ht, ht]) { const o = pv.edges[i++]; o.scale.set(e, h, e); o.position.set(x, h / 2, z); }
    for (const x of [-hw, hw]) for (const y of [0, h]) { const o = pv.edges[i++]; o.scale.set(e, e, T + e); o.position.set(x, y, 0); }
    const D = Math.hypot(L, h), a = Math.atan2(h, L);
    pv.cross.forEach((o, j) => { o.scale.set(D * 0.92, e * 1.6, e); o.position.set(0, h / 2, (j < 2 ? -1 : 1) * (ht + 0.012)); o.rotation.set(0, 0, j % 2 ? -a : a); });
  }
  function drawPreview(sp) {
    if (!pv) build();
    if (pv.g.parent !== G.scene) G.scene.add(pv.g);
    layout(sp.hw, sp.ht, sp.h);
    pv.g.position.set(sp.x, sp.y + 0.01, sp.z); pv.g.rotation.set(0, Math.atan2(-sp.uz, sp.ux), 0);
    const bad = !sp.ok;
    if (pv.bad !== bad) {
      pv.bad = bad; const M = bad ? MAT.bad : MAT.ok;
      pv.fill.material = M.fill; pv.foot.material = M.foot; for (const o of pv.edges) o.material = M.edge;
      for (const o of pv.cross) o.visible = bad;
    }
    // (breathing a little, so that it reads as a thing not yet there)
    MAT.ok.fill.opacity = 0.17 + 0.05 * Math.sin(G.game.time * 3.2);
    pv.g.visible = true;
  }
  function hidePreview() { if (pv) pv.g.visible = false; }
  // (a sample of each of its materials, made with the area's shaders: warmup.js lateKit)
  WA.kitObj = function () {
    if (!MAT) MAT = mats();
    const g = new THREE.Group();
    for (const k of ['ok', 'bad']) for (const n of ['fill', 'edge', 'foot']) { const o = new THREE.Mesh(box(), MAT[k][n]); o.frustumCulled = false; g.add(o); }
    return g;
  };
})();
