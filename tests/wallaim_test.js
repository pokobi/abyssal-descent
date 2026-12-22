'use strict';
// 石壁 readied, then set down (2026-12-11, js/wallaim.js, abilities.js A.wallSpot / A.castNow / A.stoneWall):
//   - its key only takes it in hand: no wall, no cooldown; fire sets it down (the wall up, the cooldown begun); put away (the key again,
//     another weapon, another skill that goes off, death) nothing is spent
//   - the preview stands WALL_REACH (8) m off at the most (aimed far, at the sky), clear of you aimed at your feet; where there is no room
//     for it, fire sets nothing down and it stays in hand
//   - the sights' button turns it a quarter round (across / along the way you face); the sights do not come up meanwhile
//   - aimed askew it stands askew: its boxes run along its line (solid on the line, open a step off it, a ray across it stopped at it),
//     and a foe walking at it is held by it (the time he takes to get round it is measured, across the axes and askew)
//   - a second one of your own takes the first down, with its fields (棘の壁, 癒しの壁)
//   - the last 2.5 s it shudders and sheds grit (the warning)
//   - in hand, the gun neither fires nor swings; the press that sets it down fires nothing, nor the button held on after it
//   - a blow does not reach a foe behind a wall (light, heavy, a spear that goes through foes), does once the wall is gone, and does
//     reach one beside the wall
//   - co-op (two pages): the other sees the wall at the same angle, the arms put out and taken back, one wall of each player's
//   node tests/wallaim_test.js [solo|coop]          (COOP_PORT: the port; SHOTS=<dir>: pictures, nothing stubbed)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9820;
const SHOTS = process.env.SHOTS || '';
const WHICH = process.argv[2] || 'all';

const PAGE = `
window.__w = {
  init(shots) {
    const P = G.player, w = G.world, V = (x, y, z) => new THREE.Vector3(x, y, z);
    w.sky = null; if (G.Weather && G.Weather.reset) G.Weather.reset();
    if (!shots) { G.renderer.render = () => {}; G.renderer.compile = () => {}; }
    const de = G.combat.damageEnemy, self = this; this.log = new Map();
    G.combat.damageEnemy = function (e, amt, info) { const r = de.apply(this, arguments); if (typeof r === 'number' && r > 0) { const l = self.log.get(e) || []; l.push({ d: r, src: info && info.src }); self.log.set(e, l); } return r; };
    // (the warning's grit and its sound, counted)
    const db = G.fx.debris; this.grit = 0; G.fx.debris = function () { self.grit++; return db.apply(this, arguments); };
    // open ground ahead (14 m clear on three lines side by side, a floor all along) for a yaw across the axes and one askew
    const open = (pos, yaw) => {
      const f = V(-Math.sin(yaw), 0, -Math.cos(yaw)), r = V(-f.z, 0, f.x);
      for (const s of [-3.5, 0, 3.5]) for (const h of [0.4, 1.2, 2.6]) { const o = pos.clone().addScaledVector(r, s); o.y += h; if (w.raycast(o, f, 14)) return false; }
      for (let d = 1; d <= 13; d++) for (const s of [-3.5, 0, 3.5]) { const q = pos.clone().addScaledVector(f, d).addScaledVector(r, s); const fl = w.floorBelow(q.x, pos.y + 1, q.z); if (Math.abs(fl - pos.y) > 0.3) return false; }
      // (and a wall stands wherever the tries below put one: a flag of the floor a hand's breadth up is enough to refuse it)
      const A = G.abilities, dm = A.wallDims(null);
      for (const [d, s] of [[1.25, 0], [1.25, -2.45], [4.5, 0], [5, 0], [6, 0]]) if (!A.wallFits(pos.x + f.x * d + r.x * s, pos.y, pos.z + f.z * d + r.z * s, -f.z, f.x, dm.hw, dm.ht, dm.h)) return false;
      return true;
    };
    const tries = [P.pos.clone()];
    for (let k = 0; k < 400 && tries.length < 160; k++) { const x = w.W ? Math.random() * w.W : P.pos.x + (Math.random() - 0.5) * 60, z = w.D ? Math.random() * w.D : P.pos.z + (Math.random() - 0.5) * 60; const y = w.floorBelow(x, 30, z); if (y > -50 && w.boxFree(x - 0.4, y + 0.05, z - 0.4, x + 0.4, y + 1.9, z + 0.4)) tries.push(V(x, y, z)); }
    this.axis = null; this.skew = null;
    for (const p of tries) {
      if (!this.axis) for (let k = 0; k < 4; k++) if (open(p, k * Math.PI / 2)) { this.axis = { pos: p.clone(), yaw: k * Math.PI / 2 }; break; }
      if (!this.skew) for (let k = 0; k < 4; k++) if (open(p, Math.PI / 4 + k * Math.PI / 2)) { this.skew = { pos: p.clone(), yaw: Math.PI / 4 + k * Math.PI / 2 }; break; }
      if (this.axis && this.skew) break;
    }
    return { axis: !!this.axis, skew: !!this.skew };
  },
  reset(at, augs) {
    const GM = G.game, P = G.player, A = G.abilities, C = G.combat, W = G.weapons, I = G.input;
    if (G.WallAim.active()) G.WallAim.putAway();
    G.ui.clearScreen(); GM.state = 'playing';
    C.clear(); if (A.clearUltAuras) A.clearUltAuras(); A.ownWall = null;
    for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0;
    for (const k of [...P.buffs.keys()]) { const b = G.BUFF_BY_ID[k]; if (b && b.skill) P.buffs.delete(k); }
    for (const a of augs || []) { if (!G.BUFF_BY_ID[a]) throw new Error('no upgrade ' + a); P.buffs.set(a, 1); }
    if (P.temps && P.temps.clear) P.temps.clear();
    P.recalc(); P._skm = null; P.dead = false;
    const sp = at || this.axis;
    P.pos.copy(sp.pos); P.pos.y += 0.01; P.vel.set(0, 0, 0); P.yaw = sp.yaw; P.pitch = 0; P.grapple.state = 'none'; P.pileState = null; P.invulnT = 999; P.hp = P.stats.maxHp; P.grounded = true;
    if (P.meleeMode) W.switchTo(0); P.meleeMode = false; W.equip(true); W.switchT = 0; W.adsT = 0; W.anim.throwT = 0;
    const g = P.weapon; if (g) { g.reloading = false; g.reloadT = 0; g.mag = W.stats(g).mag; }
    I.keys = {}; I.mouse = [false, false, false, false, false]; I.mpressed = [false, false, false, false, false];
    for (let i = 1; i < P.skills.length; i++) P.skills[i] = null;
    this.sk = A.makeSlot('barrier'); this.sk.cd = 0; P.skills[1] = this.sk;
    this.step(0.1);
    this.log.clear();
    return 1;
  },
  // a frame of the game with these mouse buttons pressed this frame (0 fire, 2 the sights) and held (hold)
  frame(press, hold) {
    const I = G.input; I.mouse = [false, false, false, false, false]; for (const b of hold || []) I.mouse[b] = true;
    for (const b of press || []) { I.mouse[b] = true; I.mpressed[b] = true; }
    G.game.step(0.02, 1);
  },
  step(sec, hold) { const n = Math.max(1, Math.round(sec / 0.02)); for (let i = 0; i < n; i++) this.frame(null, hold); },
  key() { G.abilities.cast(this.sk); this.step(0.04); },
  fwd() { const P = G.player; return new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); },
  state() {
    const A = G.abilities, C = G.combat, WA = G.WallAim, sp = WA.spot(), P = G.player, pv = G.scene.getObjectByName('wallPreview');
    const hint = document.getElementById('gren-hint');
    return { on: WA.active(), walls: C.walls.length, own: !!A.ownWallNow(), cd: +this.sk.cd.toFixed(2), rot: WA.rot(), pv: !!(pv && pv.visible),
      ok: sp ? sp.ok : null, d: sp ? +Math.hypot(sp.x - P.pos.x, sp.z - P.pos.z).toFixed(2) : -1, along: sp ? +Math.abs(sp.ux * this.fwd().x + sp.uz * this.fwd().z).toFixed(2) : -1,
      hint: !!(hint && hint.classList.contains('on')) ? hint.textContent : '', ads: +G.weapons.adsT.toFixed(2) };
  },
  foe(d, side, kind, live) {
    const GM = G.game, P = G.player, f = this.fwd(), r = new THREE.Vector3(-f.z, 0, f.x);
    const e = G.enemies.spawn(G.ENEMY_BY_ID[kind || 'skeleton_normal'], 5, P.pos.clone(), { noSplit: true });
    e.maxHp = e.hp = 1e6; e.shield = e.maxShield = 0; if (!live) e.update = () => {}; e.state = 'chase';
    e.pos.copy(P.pos).addScaledVector(f, d).addScaledVector(r, side || 0); e.yaw = Math.atan2(-f.x, -f.z);
    const fl = G.world.floorBelow(e.pos.x, e.pos.y + 1, e.pos.z); if (fl > -50) e.pos.y = fl;
    e.model.group.position.copy(e.pos); e.updateHits(); e.hasLOS = true; e.lastHitT = GM.time;
    return e;
  },
  dmg(e) { return (this.log.get(e) || []).reduce((s, x) => s + x.d, 0); },
  // a wall of your own put down at d m ahead, side m to the right, across the way you face
  wallAt(d, side) {
    const P = G.player, A = G.abilities, f = this.fwd(), r = new THREE.Vector3(-f.z, 0, f.x), dm = A.wallDims(this.sk);
    const x = P.pos.x + f.x * d + r.x * (side || 0), z = P.pos.z + f.z * d + r.z * (side || 0);
    this.sk.cd = 0; if (!A.castNow(this.sk, { x, y: P.pos.y - 0.01, z, ux: -f.z, uz: f.x, hw: dm.hw, ht: dm.ht, h: dm.h, ok: true })) return null;
    return A.ownWallNow();
  },

  // ---------------- the steps ----------------
  readied() {
    this.reset(); const r = {};
    this.key(); r.in = this.state();
    this.frame([0]); this.step(0.1); r.set = this.state();
    this.reset(); this.key(); this.key(); r.again = this.state();
    this.reset(); this.key(); G.weapons.setMelee(); this.step(0.3); r.sw = this.state();
    this.reset(); G.player.skills[2] = G.abilities.makeSlot('dash'); G.player.skills[2].cd = 0; this.key(); G.abilities.cast(G.player.skills[2]); this.step(0.1); r.other = this.state();
    this.reset(); this.key(); G.player.dead = true; this.step(0.06); G.player.dead = false; r.dead = this.state();
    this.reset();
    return r;
  },
  reach() {
    this.reset(); const P = G.player, r = {};
    this.key();
    P.pitch = -0.02; this.step(0.06); r.far = this.state();
    P.pitch = 1.2; this.step(0.06); r.sky = this.state();
    P.pitch = -1.45; this.step(0.06); r.feet = this.state();
    P.pitch = -Math.atan(1.62 / 5); this.step(0.06); r.five = this.state();
    // a low plate over the spot (3 - 8 m ahead, 1.5 m up): no room for the wall there
    const f = this.fwd(), rr = new THREE.Vector3(-f.z, 0, f.x), a = P.pos.clone().addScaledVector(f, 3).addScaledVector(rr, -3), b = P.pos.clone().addScaledVector(f, 8).addScaledVector(rr, 3);
    const c = G.world.addCollider(Math.min(a.x, b.x), P.pos.y + 1.5, Math.min(a.z, b.z), Math.max(a.x, b.x), P.pos.y + 1.7, Math.max(a.z, b.z), { surf: 'stone' });
    this.step(0.06); r.blocked = this.state();
    const toasts = []; const ts = G.ui.toastSmall; G.ui.toastSmall = (m) => { toasts.push(m); return ts.apply(G.ui, arguments); };
    this.frame([0]); this.step(0.06); r.blockedClick = this.state(); r.said = toasts.join(' / ');
    G.ui.toastSmall = ts; c.alive = false;
    this.reset();
    return r;
  },
  turn() {
    this.reset(); const r = {};
    this.key(); r.a = this.state();
    this.frame([2], [2]); this.step(0.3, [2]); r.b = this.state();
    this.frame([2], [2]); this.step(0.06); r.c = this.state();
    this.frame([2], [2]); this.step(0.06); this.key(); this.key(); r.again = this.state();   // (put away and taken again: across)
    this.reset();
    return r;
  },
  // aimed askew: it stands askew, solid along its line, open a step off it, a ray across it stopped at it
  askew() {
    if (!this.skew) return { skip: true };
    this.reset(this.skew); const P = G.player, A = G.abilities, w = G.world, r = {};
    P.pitch = -Math.atan(1.62 / 5);
    this.key(); this.step(0.06); const sp = G.WallAim.spot(); this.frame([0]); this.step(0.1);
    const wl = A.ownWallNow(); if (!wl) return { none: true, sp: sp && { ok: sp.ok, x: +sp.x.toFixed(2), y: +sp.y.toFixed(2), z: +sp.z.toFixed(2), py: +P.pos.y.toFixed(2) }, on: G.WallAim.active() };
    const [cx, y0, cz, ux, uz, hw, ht, h] = wl.wall, f = this.fwd();
    r.boxes = wl.cols.length; r.across = +Math.abs(ux * f.x + uz * f.z).toFixed(3); r.diag = +Math.abs(Math.abs(ux) - Math.abs(uz)).toFixed(3);
    let solid = 0, offOpen = 0, n = 0, stopped = 0;
    for (let s = -hw + 0.15; s <= hw - 0.15; s += 0.3) {
      n++;
      const x = cx + ux * s, z = cz + uz * s;
      if (!w.boxFree(x - 0.02, y0 + 1, z - 0.02, x + 0.02, y0 + 1.04, z + 0.02)) solid++;
      const ox = x - uz * (ht + 0.45), oz = z + ux * (ht + 0.45); if (w.boxFree(ox - 0.02, y0 + 1, oz - 0.02, ox + 0.02, y0 + 1.04, oz + 0.02)) offOpen++;
      // (a ray along the way you face, from 2 m before it: stopped within the wall's thickness of its line)
      const o = new THREE.Vector3(x - f.x * 2, y0 + 1.2, z - f.z * 2), hit = w.raycast(o, f, 4);
      if (hit && Math.abs(hit.t - 2) < ht / Math.max(0.3, Math.abs(-uz * f.x + ux * f.z)) + 0.3) stopped++;
    }
    r.n = n; r.solid = solid; r.offOpen = offOpen; r.stopped = stopped;
    this.reset();
    return r;
  },
  // a foe walking at you through a wall: held by it, and how long until he is round it (wall time made long; nothing else changed)
  getRound(sp) {
    if (!sp) return { skip: true };
    this.reset(sp); const P = G.player, A = G.abilities, GM = G.game;
    const wl = this.wallAt(4, 0); if (!wl) return { none: true };
    wl.t = 999;
    const e = this.foe(9, 0, 'skeleton_normal', true); e.speed = e.speed || 3;
    const [cx, y0, cz, ux, uz, hw] = wl.wall, nx = -uz, nz = ux;   // (the wall's normal; the foe starts on its far side)
    const side = (p) => (p.x - cx) * nx + (p.z - cz) * nz, along = (p) => (p.x - cx) * ux + (p.z - cz) * uz;
    const s0 = Math.sign(side(e.pos)); let through = 0, round = -1, minD = 99; const t0 = GM.time;
    let prev = e.pos.clone();
    for (let i = 0; i < 1500 && round < 0; i++) {
      GM.step(0.02, 1); P.invulnT = 999; P.hp = P.stats.maxHp;
      if (!e.alive) break;
      const sd = side(e.pos);
      if (Math.sign(sd) !== s0 && Math.abs(sd) > 0.05) { const a = along(prev); if (Math.abs(a) < hw - 0.2) through++; round = GM.time - t0; }
      minD = Math.min(minD, Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z));
      prev.copy(e.pos);
    }
    const out = { round: +round.toFixed(2), through, minD: +minD.toFixed(2), alive: e.alive };
    this.reset();
    return out;
  },
  second() {
    this.reset(null, ['sk_barrier_x_spikes', 'sk_barrier_x_heal']); const P = G.player, A = G.abilities, C = G.combat, r = {};
    P.pitch = -Math.atan(1.62 / 6);
    this.key(); this.frame([0]); this.step(0.1);
    const w1 = A.ownWallNow(); r.z1 = C.zones.length; r.w1 = C.walls.length;
    // (turned by no more than keeps the second wall within the ground found open: 3.5 m to a side)
    this.sk.cd = 0; P.yaw += 0.3; P.pitch = -Math.atan(1.62 / 4); this.step(0.04);
    this.key(); this.frame([0]); this.step(0.1);
    const w2 = A.ownWallNow();
    r.w2 = C.walls.length; r.z2 = C.zones.length; r.firstGone = !!w1 && !C.walls.includes(w1) && w1.cols.every((c) => !c.alive); r.second = !!w2 && w2 !== w1;
    r.oldZones = w1 ? w1.zones.filter((z) => C.zones.includes(z)).length : -1; r.newZones = w2 ? w2.zones.filter((z) => C.zones.includes(z)).length : -1;
    if (!r.second) { const q = A.wallSpot(this.sk, 0); r.why = { ok: q.ok, at: [q.x, q.y, q.z].map((v) => +v.toFixed(2)), on: G.WallAim.active() }; }
    this.reset();
    return r;
  },
  warn() {
    this.reset(); const P = G.player, A = G.abilities, r = {};
    const wl = this.wallAt(5, 0); if (!wl) return { none: true };
    wl.t = 4; this.grit = 0; this.step(1.2); r.before = this.grit;
    this.grit = 0; this.step(1.4); r.during = this.grit; r.left = +wl.t.toFixed(2);
    this.step(1.6); r.gone = !G.combat.walls.includes(wl);
    this.reset();
    return r;
  },
  noShot() {
    this.reset(); const P = G.player, W = G.weapons, A = G.abilities, r = {}, g = P.weapon;
    P.pitch = -Math.atan(1.62 / 5);
    const m0 = g.mag;
    this.key(); this.frame([0], [0]); for (let i = 0; i < 15; i++) this.frame(null, [0]);
    r.placed = !!A.ownWallNow(); r.shotWhile = m0 - g.mag;
    this.step(0.6); this.frame([0]); this.step(0.3); r.shotAfter = m0 - g.mag;
    // taken in hand with the fire button held down from before (a phone's fire button says pressed every frame it is held): nothing
    // fires and nothing is set down until it is let go
    this.reset(); this.sk.cd = 0; this.frame([0], [0]); const m1 = P.weapon.mag; G.abilities.cast(this.sk); for (let i = 0; i < 15; i++) this.frame([0], [0]);
    r.heldInHand = m1 - P.weapon.mag; r.heldOn = G.WallAim.active(); r.heldWalls = G.combat.walls.length;
    // a hand weapon: setting it down swings nothing
    this.reset(); P.melee = W.makeMelee('m_basic'); W.setMelee(); this.step(1.2);
    let sw = 0; const st0 = W.meleeBusy; this.key(); this.frame([0]); for (let i = 0; i < 20; i++) { this.frame(); if (W.meleeBusy && W.meleeBusy()) sw++; }
    r.meleePlaced = !!A.ownWallNow(); r.swung = sw;
    this.reset();
    return r;
  },
  // a blow at a foe behind a wall (light, heavy; a knife, a spear that goes through foes), with the wall gone, and one beside it
  melee() {
    const P = G.player, W = G.weapons, A = G.abilities, out = {};
    const stood = (wl) => { if (!wl) out.noWall = (out.noWall || 0) + 1; return wl; };   // (a wall that would not stand is told apart from one that does not stop the blow)
    const blow = (id, heavy, setup) => {
      this.reset(); P.melee = W.makeMelee(id); W.setMelee(); this.step(1.2);
      const e = setup();
      this.log.clear(); this.frame([heavy ? 2 : 0]); this.step(1.0);
      return Math.round(this.dmg(e));
    };
    for (const id of ['m_basic', 'm_spear']) for (const heavy of [false, true]) {
      const k = id + (heavy ? '_heavy' : '_light');
      out[k] = {
        open: blow(id, heavy, () => this.foe(2.0, 0)),
        behind: blow(id, heavy, () => { stood(this.wallAt(1.25, 0)); return this.foe(2.0, 0); }),
        gone: blow(id, heavy, () => { const wl = stood(this.wallAt(1.25, 0)); A.dropWall(wl); return this.foe(2.0, 0); }),
        beside: blow(id, heavy, () => { stood(this.wallAt(1.25, -2.45)); return this.foe(2.0, 0); }),
      };
    }
    this.reset();
    return out;
  },

  // ---------------- pictures ----------------
  hud(on) { for (const el of document.body.children) if (el.tagName !== 'CANVAS' && !el.querySelector('canvas')) el.style.visibility = on ? '' : 'hidden'; const h = document.getElementById('hud'); if (h && on) h.style.visibility = ''; },
  scene(k) {
    const P = G.player, A = G.abilities, GM = G.game;
    if (k === 'ok' || k === 'along' || k === 'wide' || k === 'hands' || k === 'bad' || k === 'skew') {
      this.reset(k === 'skew' ? this.skew || this.axis : null, k === 'wide' ? ['sk_barrier_x_wide'] : []);
      P.pitch = -Math.atan(1.62 / 6);
      if (k === 'bad') {
        const f = this.fwd(), rr = new THREE.Vector3(-f.z, 0, f.x), a = P.pos.clone().addScaledVector(f, 3.5).addScaledVector(rr, -3), b = P.pos.clone().addScaledVector(f, 8).addScaledVector(rr, 3);
        this.plate = G.world.addCollider(Math.min(a.x, b.x), P.pos.y + 1.6, Math.min(a.z, b.z), Math.max(a.x, b.x), P.pos.y + 1.8, Math.max(a.z, b.z), { surf: 'stone' });
        const m = new THREE.Mesh(G.Props.PG.box, G.world.mats.block); m.scale.set(Math.abs(a.x - b.x) || 0.2, 0.2, Math.abs(a.z - b.z) || 0.2); m.position.set((a.x + b.x) / 2, P.pos.y + 1.7, (a.z + b.z) / 2); G.scene.add(m); this.plateM = m;
      }
      this.key(); if (k === 'along') { this.frame([2]); }
      this.step(0.6);
    }
    if (k === 'plain') { this.reset(); P.pitch = -0.1; this.step(0.6); }
    if (k === 'raise') { this.reset(); P.pitch = -Math.atan(1.62 / 6); this.key(); this.step(0.6); this.frame([0]); this.step(0.2); }
    if (k === 'warn') { this.reset(); P.pitch = -0.12; const wl = this.wallAt(4.5, 0); wl.t = 1.2; this.step(0.3); }
    return 1;
  },
  unscene() { if (this.plate) { this.plate.alive = false; G.scene.remove(this.plateM); this.plate = null; } this.reset(); return 1; },
};
1;`;

const T = [
  ['readied', (r) => r.in.on && r.in.walls === 0 && r.in.cd === 0 && r.in.pv && /置く/.test(r.in.hint) && /向き/.test(r.in.hint)
    && !r.set.on && r.set.walls === 1 && r.set.own && r.set.cd > 0 && !r.set.pv && !r.set.hint
    && [r.again, r.sw, r.other, r.dead].every((s) => !s.on && s.walls === 0 && s.cd === 0 && !s.pv && !s.hint),
    'the key only readies it (no wall, no cooldown, the preview and the keys shown); fire sets it down and starts the cooldown; the key again, a weapon switch, another skill, death put it away with nothing spent'],
  ['reach', (r) => r.far.d <= 8.01 && r.far.d > 7.5 && r.sky.d <= 8.01 && r.sky.d > 7.5 && r.feet.d > 0.8 && r.feet.d < 2 && Math.abs(r.five.d - 5) < 0.8 && r.five.ok
    && r.blocked.on && r.blocked.ok === false && r.blockedClick.on && r.blockedClick.walls === 0 && r.blockedClick.cd === 0 && /設置できない/.test(r.said),
    'the preview: 8 m off at the most (aimed far, at the sky), clear of you at your feet, where you aim between; no room - it says so, sets nothing down and stays in hand'],
  ['turn', (r) => r.a.rot === 0 && r.a.along < 0.05 && r.b.rot === 1 && r.b.along > 0.95 && r.b.ads === 0 && r.c.rot === 0 && r.again.rot === 0,
    "the sights' button turns it a quarter round and back (the sights do not come up); taken again it is across"],
  ['askew', (r) => r.skip || (r.diag < 0.05 && r.across < 0.05 && r.boxes > 4 && r.solid === r.n && r.offOpen === r.n && r.stopped === r.n),
    'aimed askew it stands askew: solid all along its line, open a step off it, a ray across it stopped at it'],
  ['roundAxis', (r) => r.skip || (r.round !== 0 && r.through === 0), 'a foe walking at it across the axes does not go through it'],
  ['roundSkew', (r) => r.skip || (r.round !== 0 && r.through === 0), 'a foe walking at it askew does not go through it'],
  ['second', (r) => r.w1 === 1 && r.z1 === 2 && r.second && r.firstGone && r.w2 === 1 && r.z2 === 2 && r.oldZones === 0 && r.newZones === 2,
    'a second one of your own takes the first down, its 棘 and 癒し fields with it'],
  ['warn', (r) => r.before === 0 && r.during >= 3 && r.gone, 'the last 2.5 s it sheds grit (not before), then it is gone'],
  ['noShot', (r) => r.placed && r.shotWhile === 0 && r.shotAfter >= 1 && r.heldInHand === 0 && r.heldOn && r.heldWalls === 0 && r.meleePlaced && r.swung === 0,
    'in hand the gun does not fire; the press that sets it down and the button held on fire nothing, a fresh press does; with a knife nothing is swung'],
  ['melee', (r) => Object.values(r).every((x) => x.open > 0 && x.behind === 0 && x.gone > 0 && x.beside > 0),
    'a blow (light, heavy; knife, spear) does not reach a foe behind a wall, does once it is gone, and reaches one beside it'],
];

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(+process.env.CDP_PORT || PORT + 1);   // (the browser's own port next to the page's: CDP_PORT to move it)
  let fails = 0;
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  try {
    if (WHICH === 'all' || WHICH === 'solo') {
      const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
      await p.until("window.G && G.game && G.game.state === 'title'", 90000);
      await p.booted();
      await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
      await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
      await p.running();
      await p.eval("G.game.dev = { god: true, speed: 1 }; G.game.objective = null; G.game.waves = null; 1");
      await p.eval(PAGE);
      const where = JSON.parse(await p.eval(`JSON.stringify(__w.init(${SHOTS ? 'true' : 'false'}))`));
      ok(where.axis, `open ground to try it on (across the axes ${where.axis}, askew ${where.skew})`);
      if (SHOTS) {
        fs.mkdirSync(SHOTS, { recursive: true });
        for (const k of (process.argv[3] ? process.argv[3].split(',') : ['ok', 'bad', 'along', 'skew', 'wide', 'raise', 'warn', 'plain'])) {
          await p.eval(`__w.scene('${k}'); __w.hud(true); 1`);
          await p.frames(4); await p.shot(path.join(SHOTS, `wa_${k}.png`)); console.log('shot', k);
          await p.eval('__w.unscene()');
        }
      } else {
        const want = process.argv[3] ? process.argv[3].split(',') : null;
        for (const [k, test, what] of T) {
          if (want && !want.includes(k)) continue;
          const call = k === 'roundAxis' ? '__w.getRound(__w.axis)' : k === 'roundSkew' ? '__w.getRound(__w.skew)' : `__w.${k}()`;
          let r = JSON.parse(await p.eval(`JSON.stringify(${call})`));
          if (!test(r)) { await sleep(50); r = JSON.parse(await p.eval(`JSON.stringify(${call})`)); }
          ok(test(r), `${what}  ${JSON.stringify(r)}`);
        }
      }
      const errs = p.errs || [];
      ok(!errs.length, 'no page errors (solo)' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
      await p.close();
    }
    if (WHICH === 'all' || WHICH === 'coop') await coop(ch, ok);
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? '\nWALLAIM TEST FAILED (' + fails + ')' : '\nWALLAIM TEST PASSED');
  process.exit(fails ? 1 : 0);
})();

// ---- two players: the other sees the wall at its angle, the arms put out and taken back, one wall of each player's (and its fields)
async function coop(ch, ok) {
  const q = '&local=1&lat=40&jit=20', room = 'W' + Math.random().toString(36).slice(2, 6).toUpperCase();
  const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
  await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
  await h.booted(); await sleep(300);
  const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
  await g.booted();
  await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
  if (!SHOTS) { const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1'; await h.eval(off); await g.eval(off); }
  await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1, freeze: true }; 1');
  await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
  for (const pg of [h, g]) await pg.running();
  await sleep(1500);
  // both on one spot of open ground, the guest 6 m off the host looking at him
  const prep = `(() => { const GM = G.game, P = G.player; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1, freeze: true }; P.invulnT = 999;
    for (let i = 1; i < P.skills.length; i++) P.skills[i] = null; const s = G.abilities.makeSlot('barrier'); s.cd = 0; P.skills[1] = s; window.__sk = s;
    for (const k of [...P.buffs.keys()]) { const b = G.BUFF_BY_ID[k]; if (b && b.skill) P.buffs.delete(k); } P.buffs.set('sk_barrier_x_spikes', 1); P.buffs.set('sk_barrier_x_heal', 1); P.recalc(); P._skm = null; return 1; })()`;
  await h.eval(prep); await g.eval(prep);
  const spot = JSON.parse(await h.eval(`JSON.stringify((() => { const P = G.player, w = G.world;
    for (let k = 0; k < 400; k++) { const x = P.pos.x + (Math.random() - 0.5) * 40, z = P.pos.z + (Math.random() - 0.5) * 40, y = w.floorBelow(x, P.pos.y + 3, z); if (y < -50) continue;
      let open = true; for (let a = 0; a < 8 && open; a++) { const d = new THREE.Vector3(Math.cos(a * Math.PI / 4), 0, Math.sin(a * Math.PI / 4)); if (w.raycast(new THREE.Vector3(x, y + 1.2, z), d, 9)) open = false; }
      if (!open || !w.boxFree(x - 0.4, y + 0.05, z - 0.4, x + 0.4, y + 1.9, z + 0.4)) continue;
      // (and room for the walls tried below: where it is aimed first, turned, and the guest's)
      const keep = { p: P.pos.clone(), yaw: P.yaw, pitch: P.pitch }, A = G.abilities; P.pos.set(x, y + 0.02, z);
      const fits = [[0.55, 5], [1.15, 4], [0.55 + Math.PI, 3]].every(([yw, d]) => { P.yaw = yw; P.pitch = -Math.atan(1.62 / d); const s = A.wallSpot(window.__sk, 0); return s.ok && Math.abs(s.y - y) < 0.3; });
      P.pos.copy(keep.p); P.yaw = keep.yaw; P.pitch = keep.pitch;
      if (fits) return { x, y, z }; }
    return { x: P.pos.x, y: P.pos.y, z: P.pos.z }; })())`));
  const yaw = 0.55;   // (askew)
  await h.eval(`(() => { const P = G.player; P.pos.set(${spot.x}, ${spot.y + 0.02}, ${spot.z}); P.vel.set(0, 0, 0); P.yaw = ${yaw}; P.pitch = -Math.atan(1.62 / 5); return 1; })()`);
  // (the guest ahead of the host and off to his right, looking at him: clear of where his walls go)
  await g.eval(`(() => { const P = G.player, f = new THREE.Vector3(-Math.sin(${yaw}), 0, -Math.cos(${yaw})), r = new THREE.Vector3(-f.z, 0, f.x);
    const x = ${spot.x} + f.x * 4 + r.x * 5, z = ${spot.z} + f.z * 4 + r.z * 5, y = G.world.floorBelow(x, ${spot.y} + 2, z);
    P.pos.set(x, (y > -50 ? y : ${spot.y}) + 0.02, z); P.vel.set(0, 0, 0); P.yaw = Math.atan2(-(${spot.x} - x), -(${spot.z} - z)); P.pitch = -0.12; return 1; })()`);
  await sleep(600);
  const press = (pg, b) => pg.eval(`(() => { const I = G.input; I.mouse[${b}] = true; I.mpressed[${b}] = true; G.game.step(0.02, 1); I.mouse[${b}] = false; return 1; })()`);
  const bodyArm = `(() => { const rp = G.Coop.players.get(0); const B = rp && rp.body; if (!B) return null; return { wa: rp.wa | 0, sh: +B.J.arms[1].sh.rotation.x.toFixed(2), hold: B.hold ? B.hold.visible : null }; })()`;
  // readied on the host: the guest sees the arms put out
  await h.eval('G.abilities.cast(window.__sk); 1');
  await g.until(`(() => { const a = ${bodyArm}; return a && a.wa === 1 && a.sh < -0.8 && a.sh > -1.1; })()`, 6000).catch(() => {});
  const out = JSON.parse(await g.eval(`JSON.stringify(${bodyArm})`));
  ok(out && out.wa === 1 && out.sh < -0.8 && out.sh > -1.1 && out.hold !== true, `the guest sees the host's arms put out low, the gun away ${JSON.stringify(out)}`);
  ok(!(await g.eval("!!G.scene.getObjectByName('wallPreview') && G.scene.getObjectByName('wallPreview').visible")), "the host's preview is not on the guest's screen");
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await g.eval("__noop = 1; for (const el of document.body.children) if (el.tagName !== 'CANVAS' && !el.querySelector('canvas')) el.style.visibility = 'hidden'; 1").catch(() => {}); await g.frames(6); await g.shot(path.join(SHOTS, 'wa_coop_hold.png')); console.log('shot coop_hold'); }
  // set down: the guest sees it at the same angle; the arms taken back
  await press(h, 0);
  const hw = JSON.parse(await h.eval('JSON.stringify(G.abilities.ownWallNow() ? G.abilities.ownWallNow().wall : null)'));
  ok(!!hw, 'the host set it down' + (hw ? '' : ' ' + await h.eval("JSON.stringify({ on: G.WallAim.active(), sp: G.WallAim.spot(), st: G.game.state, pos: G.player.pos, cd: window.__sk.cd })")));
  await g.until('G.combat.walls.some((w) => w.wall && w.who === 0)', 6000).catch(() => {});
  const gw = JSON.parse(await g.eval('JSON.stringify((G.combat.walls.find((w) => w.wall && w.who === 0) || {}).wall || null)'));
  ok(hw && gw && Math.abs(hw[3] - gw[3]) < 0.01 && Math.abs(hw[4] - gw[4]) < 0.01 && Math.hypot(hw[0] - gw[0], hw[2] - gw[2]) < 0.02, `the guest sees it where it is, at the same angle (${JSON.stringify(hw && hw.map((v) => +v.toFixed(2)))} / ${JSON.stringify(gw && gw.map((v) => +v.toFixed(2)))})`);
  await g.until(`(() => { const a = ${bodyArm}; return a && a.wa === 0; })()`, 6000).catch(() => {});
  await sleep(1200);
  const back = JSON.parse(await g.eval(`JSON.stringify(${bodyArm})`));
  ok(back && back.wa === 0 && back.hold !== false, `and the arms go back, the gun in hand again ${JSON.stringify(back)}`);
  const vz1 = await g.eval('G.Coop.vizCount()');
  // the host's second: the first gone on the guest's screen too, its two fields with it
  await h.eval('(() => { window.__sk.cd = 0; G.player.yaw += 0.6; G.player.pitch = -Math.atan(1.62 / 4); G.game.step(0.02, 2); G.abilities.cast(window.__sk); G.game.step(0.02, 2); return 1; })()');
  await press(h, 0);
  await sleep(1500);
  const n2 = JSON.parse(await g.eval('JSON.stringify({ walls: G.combat.walls.filter((w) => w.wall && w.who === 0).length, viz: G.Coop.vizCount() })'));
  const hw2 = JSON.parse(await h.eval('JSON.stringify(G.abilities.ownWallNow() ? G.abilities.ownWallNow().wall : null)'));
  const gw2 = JSON.parse(await g.eval('JSON.stringify((G.combat.walls.find((w) => w.wall && w.who === 0) || {}).wall || null)'));
  ok(n2.walls === 1 && hw2 && gw2 && Math.abs(hw2[3] - gw2[3]) < 0.01 && vz1 === 2 && n2.viz === 2, `one of the host's at a time on the guest's screen, its fields with it (walls ${n2.walls}, fields ${vz1} then ${n2.viz})`);
  // the guest's own: one each - both screens have two
  // (the guest turned away from the host, aimed where there is room)
  await g.eval(`(() => { const P = G.player, A = G.abilities; window.__sk.cd = 0; const y0 = P.yaw + Math.PI;
    out: for (const dy of [0, 0.8, -0.8, 1.6, -1.6, 2.4]) for (const d of [3, 4, 2.5, 5]) { P.yaw = y0 + dy; P.pitch = -Math.atan(1.62 / d); if (A.wallSpot(window.__sk, 0).ok) break out; }
    A.cast(window.__sk); G.game.step(0.02, 2); return 1; })()`);
  await press(g, 0);
  await sleep(1500);
  const each = JSON.parse(await h.eval('JSON.stringify({ mine: G.combat.walls.filter((w) => w.wall && w.who === undefined).length, theirs: G.combat.walls.filter((w) => w.wall && w.who === 1).length })'));
  const each2 = JSON.parse(await g.eval('JSON.stringify({ mine: G.combat.walls.filter((w) => w.wall && w.who === undefined).length, theirs: G.combat.walls.filter((w) => w.wall && w.who === 0).length })'));
  ok(each.mine === 1 && each.theirs === 1 && each2.mine === 1 && each2.theirs === 1, `one wall of each player's on both screens (host ${JSON.stringify(each)}, guest ${JSON.stringify(each2)})`);
  ok(!(h.errs || []).length && !(g.errs || []).length, 'no page errors (co-op)' + [...(h.errs || []), ...(g.errs || [])].slice(0, 3).join(' | '));
  await h.close(); await g.close();
}
