'use strict';
// A fight between players, alone: against the machine (one CPU, or two that take turns with you), from the developer's panel (js/devmode.js,
// its run tab). Nothing of it is on the page's way outside developer mode: the wraps below go on at its first start.
//
// No room is opened and nothing goes over the network. While it is on, K.net is an object of this page (line, below) that hands what is sent
// to a CPU's number to that CPU, and a CPU's own words come in through K.hear, as if from the line. versus.js runs the bouts as it does with
// friends and knows nothing of this: a CPU answers what a player's page answers -
//   p   where it is, 20 times a second      vsp  its health                    vsh  what its shots and skills did
//   sh  a shot: its sound and its line      fx   the look of its throwables    vsr  what your blows met (a dodge)
//   vsd it is down                          vst  what was dealt to it          vsy  ready for the next bout
//
// What it is made of: route (a way over the floors, world.js's nav grid), legs (the body, moved as the player's is), look / aim / fire (what
// it sees, late and a little off by its strength), skills (four of the player's), take / suffer (the blows it is dealt).
(function () {
  const K = G.Coop, D = G.Dev, U = G.U, V = U.V;
  if (!K || !D) return;
  let GM, P, C, W, CL, EL;
  const env = () => { GM = G.game; P = G.player; C = G.combat; W = G.weapons; CL = G.Classes; EL = G.Elem; };
  const DEG = Math.PI / 180, r2 = (v) => Math.round(v * 100) / 100, r1 = (v) => Math.round(v * 10) / 10;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), arr = (v) => [r2(v.x), r2(v.y), r2(v.z)], flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const pickOf = (L) => L[Math.floor(Math.random() * L.length)];

  // ================================================================ what is chosen in the panel (kept on its own key, as the field is)
  const KEY = 'abyss_dev_vsbot_v1';
  // react: s from seeing you to its first shot. err: how far off it aims, degrees. turn: degrees a second it turns at. lag: s it takes
  // to follow a change in how you move. head: the share of its bursts at the head. tap: s between two pulls of a gun that fires one at a time. cut: how much of a
  // stun it sits out (a player's jump key hammered cuts it to half). hop: how often it jumps. cd: its skills' cooldowns, times the player's
  const LV = {
    still: { name: '動かない', cut: 1 },
    walk: { name: '歩くだけ', move: 1, cut: 1 },
    weak: { name: '弱い', move: 1, shoot: 1, react: 0.55, err: 3.2, turn: 200, lag: 0.34, head: 0.05, tap: 0.34, cut: 0.75, hop: 0.35 },
    normal: { name: '普通', move: 1, shoot: 1, run: 1, react: 0.32, err: 1.7, turn: 320, lag: 0.22, head: 0.12, tap: 0.22, cut: 0.6, hop: 0.7, cd: 1.4 },
    strong: { name: '強い', move: 1, shoot: 1, run: 1, react: 0.18, err: 0.85, turn: 520, lag: 0.12, head: 0.25, tap: 0.16, cut: 0.5, hop: 1, cd: 1 },
  };
  // the kinds of gun it may carry, each with how near and how far it likes to be
  const GUNS = { pistol: [6, 18], revolver: [8, 22], smg: [4, 13], rifle: [10, 26], burst: [12, 28], dmr: [18, 38], sniper: [22, 50], shotgun: [2.5, 8], autoshotgun: [2.5, 8], lmg: [10, 26], crossbow: [12, 30], rocket: [12, 30], gl: [9, 22] };
  const BLADES = ['m_knife', 'm_kukri', 'm_katana', 'm_rapier', 'm_axe', 'm_hammer', 'm_spear', 'm_scythe', 'm_holy'];
  const O = { ai: 'normal', w: 'auto', ar: 'same', n: 1, at: 'hall' };
  const fits = { ai: (v) => !!LV[v], w: (v) => v === 'auto' || v === 'melee' || !!GUNS[v], ar: (v) => v === 'same' || v === 'none', n: (v) => v === 1 || v === 2, at: (v) => v === 'hall' || v === 'last' };
  try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && typeof d === 'object') for (const k in O) if (fits[k](d[k])) O[k] = d[k]; } catch (e) { /* storage unavailable */ }
  const keepO = () => { try { localStorage.setItem(KEY, JSON.stringify(O)); } catch (e) { /* storage unavailable */ } };
  const say = (t) => { if (G.ui && G.ui.toastSmall) G.ui.toastSmall('🛠 ' + t); };

  // B: the match under way (null: none). bots: number -> CPU, shots: its rounds in the air, tasks: what lands a moment later
  let B = null, seq = 0, busy = false;

  // ================================================================ the ways over the floors
  const DIRS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  const dirOf = (dx, dz) => { const i = (dz + 1) * 3 + dx + 1; return i > 4 ? i - 1 : i; };
  const NV = { w: null, id: 0 };
  function navReady(w) {
    if (!w || !w.nf) return false;
    if (!w.nfe) w.navEdges(0, 0, w.Wn - 1, w.Dn - 1);
    if (NV.w !== w || NV.g.length !== w.nf.length) { const n = w.nf.length; Object.assign(NV, { w, id: 0, g: new Float32Array(n), from: new Int32Array(n), mark: new Uint32Array(n), shut: new Uint32Array(n), hn: [], hk: [] }); }
    return true;
  }
  const farZ = (w) => (w.ledgeZ || w.arenaD || w.D) - 0.9;
  const cellX = (w, n) => (n % w.N) % w.Wn - w.xo + 0.5, cellZ = (w, n) => Math.floor((n % w.N) / w.Wn) - w.zo + 0.5;
  // a cell it may walk on: floor, room to stand, nothing that hurts, and inside the guardian's room
  function open(w, n) {
    if (n < 0 || !(w.nf[n] > -50) || w.nb[n] || (w.nhz && w.nhz[n])) return false;
    const x = cellX(w, n), z = cellZ(w, n);
    return z < farZ(w) && !(w.unsafeGround && w.unsafeGround(x, z));
  }
  // the cell it stands on, or the nearest one it may stand on
  function cellAt(w, p) {
    const i = w.navIdx(p.x, p.z, p.y + 0.2); if (open(w, i) && Math.abs(w.nf[i] - p.y) < 1.6) return i;
    let best = -1, bd = 1e9;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const j = w.navIdx(p.x + dx, p.z + dz, p.y + 0.2); if (!open(w, j)) continue;
      const d = Math.hypot(cellX(w, j) - p.x, cellZ(w, j) - p.z) + Math.abs(w.nf[j] - p.y) * 1.5; if (d < bd) { bd = d; best = j; }
    }
    return best;
  }
  function push(i, k) { const h = NV.hn, q = NV.hk; let n = h.length; h.push(i); q.push(k); while (n > 0) { const p = (n - 1) >> 1; if (q[p] <= q[n]) break; const a = h[p], b = q[p]; h[p] = h[n]; q[p] = q[n]; h[n] = a; q[n] = b; n = p; } }
  function pop() {
    const h = NV.hn, q = NV.hk, r = h[0], a = h.pop(), b = q.pop(), m = h.length; if (!m) return r;
    h[0] = a; q[0] = b;
    for (let n = 0; ;) { const l = n * 2 + 1, e = l + 1; let s = n; if (l < m && q[l] < q[s]) s = l; if (e < m && q[e] < q[s]) s = e; if (s === n) break; const c = h[s], d = q[s]; h[s] = h[n]; q[s] = q[n]; h[n] = c; q[n] = d; n = s; }
    return r;
  }
  // from a to b over the floors, one cell after the other; null when there is no way. A drop of more than 2.6 m is no way
  function route(w, a, b) {
    if (!navReady(w)) return null;
    const s = cellAt(w, a), t = cellAt(w, b); if (s < 0 || t < 0) return null;
    const id = ++NV.id, tx = cellX(w, t), tz = cellZ(w, t), fe = w.nfe, N = w.N, Wn = w.Wn, Dn = w.Dn;
    NV.hn.length = NV.hk.length = 0; NV.g[s] = 0; NV.from[s] = -1; NV.mark[s] = id; push(s, 0);
    let found = s === t;
    for (let guard = 0; NV.hn.length && !found && guard < 12000; guard++) {
      const c = pop(); if (NV.shut[c] === id) continue; NV.shut[c] = id;
      if (c === t) { found = true; break; }
      const ic = c % N, cx = ic % Wn, cz = (ic / Wn) | 0;
      for (let d = 0; d < 8; d++) {
        const dx = DIRS[d][0], dz = DIRS[d][1], x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= Wn || z >= Dn || fe[c] >> d & 1) continue;
        const n = w.land(c, z * Wn + x); if (n < 0 || NV.shut[n] === id || !open(w, n) || !w.canStep(c, n)) continue;
        const drop = w.nf[c] - w.nf[n]; if (drop > 2.6) continue;
        let p = -1, q = -1;
        if (dx && dz) { p = w.land(c, cz * Wn + x); q = w.land(c, z * Wn + cx); if (!open(w, p) || !open(w, q) || fe[c] >> dirOf(dx, 0) & 1 || fe[c] >> dirOf(0, dz) & 1) continue; }
        if (drop > 0.8 && w.dropBarred(c, n, p, q)) continue;
        const g = NV.g[c] + (dx && dz ? 1.414 : 1) + Math.min(3, w.npen ? w.npen[n] : 0) + (drop > 0.8 ? 2 : 0);
        if (NV.mark[n] === id && g >= NV.g[n]) continue;
        NV.mark[n] = id; NV.g[n] = g; NV.from[n] = c; push(n, g + Math.hypot(cellX(w, n) - tx, cellZ(w, n) - tz));
      }
    }
    if (!found) return null;
    const out = []; for (let n = t; n >= 0; n = NV.from[n]) out.push(V(cellX(w, n), w.nf[n], cellZ(w, n)));
    return out.reverse();
  }
  // can it walk straight from p to q: the cells under its middle and under both its sides open, no step or drop on the way
  function straight(w, p, q, max) {
    const dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz); if (L < 0.05) return true; if (L > (max || 12) || !navReady(w)) return false;
    const ux = dx / L, uz = dz / L, n = Math.ceil(L / 0.3);
    let a = w.navIdx(p.x, p.z, p.y + 0.2), y = p.y; if (a < 0) return false;
    for (let i = 1; i <= n; i++) {
      const t = L * i / n, x = p.x + ux * t, z = p.z + uz * t, b = w.navIdx(x, z, y + 0.3);
      if (b !== a) {
        if (!open(w, b) || Math.abs(w.nf[b] - y) > 0.8) return false;
        const ex = Math.sign(cellX(w, b) - cellX(w, a)), ez = Math.sign(cellZ(w, b) - cellZ(w, a));
        if ((ex || ez) && w.nfe[a] >> dirOf(ex, ez) & 1) return false;
        a = b; y = w.nf[b];
      }
      if (t < 0.4) continue;
      for (const s of [0.36, -0.36]) { const c = w.navIdx(x + uz * s, z - ux * s, y + 0.3); if (c !== a && (!open(w, c) || Math.abs(w.nf[c] - y) > 0.8)) return false; }
    }
    return true;
  }
  // how far the floor goes on level from p along (ux, uz), up to d: it does not jump or dash over an edge. A wall ends it as well
  function floorOn(w, p, ux, uz, d) {
    let y = p.y;
    for (let t = 0.5; t <= d; t += 0.5) {
      const x = p.x + ux * t, z = p.z + uz * t, i = w.navIdx(x, z, y + 0.3);
      if (i < 0 || !(w.nf[i] > -50) || (w.nhz && w.nhz[i]) || w.nf[i] < y - 0.8 || z > farZ(w) + 0.6 || (w.unsafeGround && w.unsafeGround(x, z))) return w.los(V(p.x, p.y + 0.9, p.z), V(x, p.y + 0.9, z)) ? t - 0.5 : d;
      if (!w.nb[i]) y = w.nf[i];
    }
    return d;
  }
  // the places worth going to: versus.js's own cells of the room
  function places(w) {
    const n = K.Cover ? K.Cover.n : 0; if (B.pw === w && B.pn === n) return B.places; // (cover.js: other things to go round, other places)
    let L = []; try { L = K.VS.cells(); } catch (e) { console.error(e); }
    B.pw = w; B.pn = n; B.places = L.map((q) => V(q.x, q.y, q.z));
    return B.places;
  }

  // ================================================================ a CPU
  const HW = 0.35, TALL = 1.8, LOW = 1.15;
  const lvOf = () => LV[O.ai] || LV.normal;
  function makeBot(id, name, cls) {
    const rp = K.addPlayer(id, name); rp.hi = 1; rp.cls = cls; K.cols[id] = id;
    return { id, name, cls, rp, q: [], pos: V(), vel: V(), yaw: 0, pit: 0, hp: 1, max: 1, dead: true, n: 0, a: -1, b: -1, ph: 'none', gnd: true, safe: V(), clock: 0, w: null, s: null, h: [], c: [], kx: 0, kz: 0, slow: [], stun: 0, fz: 0, root: 0, slT: 0, tk: 0, tkBy: {}, spd: 0 };
  }
  const eyeH = (b) => (b.cr ? 1.02 : 1.62), eyeOf = (b) => V(b.pos.x, b.pos.y + eyeH(b), b.pos.z);
  const ahead = (yaw, pit) => V(-Math.sin(yaw) * Math.cos(pit), Math.sin(pit), -Math.cos(yaw) * Math.cos(pit));
  const inBout = (b) => b.id === b.a || b.id === b.b;
  const held = (b) => b.stun > 0 || b.fz > 0;
  // the one it fights: you, or the other CPU
  function foeOf(b) {
    const id = b.a === b.id ? b.b : b.b === b.id ? b.a : -1; if (id < 0) return null;
    if (id === K.id) return { id, pos: P.pos, vel: P.vel, eye: V(P.pos.x, P.pos.y + P.eyeH, P.pos.z), chest: P.chestPos(), dead: P.dead, gnd: P.grounded, hid: P.stats.invis > 0 || P.smokeT > 0 };
    const o = B.bots.get(id); if (!o) return null;
    const p = o.rp.pos; return { id, pos: p, vel: o.vel, eye: V(p.x, p.y + eyeH(o), p.z), chest: V(p.x, p.y + (o.cr ? 0.75 : 1.17), p.z), dead: o.dead, gnd: o.gnd, hid: false };
  }

  // ---------------- what it carries: the numbers of the gun itself, without your gear's and boons' share in them (weapons.js W.stats)
  function numbers(def) {
    const st = P.stats, dyn = (P.dynFireRate || 0) + (CL && CL.fireAdd ? CL.fireAdd() : 0), rld = CL && CL.reloadAdd ? CL.reloadAdd() : 0;
    const bare = Object.assign({}, G.PLAYER_BASE); bare.fireRate = (bare.fireRate || 0) - dyn; bare.reloadSpeed = (bare.reloadSpeed || 0) - rld;
    try { P.stats = bare; return Object.assign({}, W.stats({ id: def.id, def, atts: {}, ver: 0 })); } finally { P.stats = st; }
  }
  const rank = (r) => Math.min(4, Math.max(0, G.RARITY_ORDER.indexOf(r)));
  // of these, one as rare as what you hold (a mythic's own tricks are not for it: the nearest below)
  function near(L) {
    const mine = P.weapon && P.weapon.def ? rank(P.weapon.def.rarity) : 1; let bd = 99, out = [];
    for (const d of L) { const k = Math.abs(rank(d.rarity) - mine); if (k < bd) { bd = k; out = [d]; } else if (k === bd) out.push(d); }
    return out.length ? pickOf(out) : null;
  }
  function arm(b) {
    const kind = O.w === 'auto' ? pickOf(Object.keys(GUNS)) : O.w;
    b.mm = kind === 'melee'; b.kind = kind;
    if (b.mm) { b.w = near(BLADES.map((id) => G.MELEE_BY_ID[id]).filter((d) => d && !d.retired)); b.s = b.w; b.lo = 0; b.hi = 2; b.mag = 0; return; }
    b.w = near(G.WEAPONS.filter((d) => d.arch === kind && !d.retired && d.rarity !== 'mythic')) || G.WEAPONS[0];
    b.s = numbers(b.w); b.mag = b.s.mag; [b.lo, b.hi] = GUNS[kind];
  }
  // a new bout: whole again, in its place
  function fresh(b, m) {
    const q = Array.isArray(m.sp) ? m.sp[m.a === b.id ? 0 : 1] : null;
    Object.assign(b, {
      dead: !inBout(b), max: P.stats.maxHp, hp: P.stats.maxHp, cr: false, run: false, ads: 0, gnd: true, wx: 0, wz: 0, cool: 0, rl: 0, burst: 0, trig: 0, rest: 0, sw: 0, swHit: false, cast: null,
      stun: 0, fz: 0, root: 0, grace: 0, slow: [], slT: 0, slLv: 0, inv: 0, burn: null, psn: null, tk: 0, tkBy: {}, lastBy: -1, lastKey: '', hurt: 9, mv: V(), hl: null, sv: V(),
      path: null, pi: 0, goT: 0, cutT: 0, stT: 0, stN: 0, stAt: V(), hopT: U.rand(1.5, 3.5), crT: 0, hide: 0, hid: false, lookT: 0, vis: 0, seeT: 0, lost: 9, mem: null, memT: 0,
      ex: 0, ey: 0, tx: 0, ty: 0, errT: 0, head: false, headT: 0, thinkT: U.rand(1.2, 2.4), cd: { dash: [0, 0], wave: U.rand(2, 4), frag: U.rand(4, 8), flash: U.rand(7, 13) }, h: [], c: [], kx: 0, kz: 0, shT: 0,
    });
    if (q) { b.pos.set(q[0], q[1] + 0.02, q[2]); b.yaw = q[3]; b.pit = 0; } b.vel.set(0, 0, 0); b.safe.copy(b.pos); b.stAt.copy(b.pos);
    if (inBout(b)) arm(b);
  }

  // ================================================================ what is said to it, and what it says
  const line = () => ({ cpu: 1, send(id, m) { const b = B && B.bots.get(id); if (b && (m.t === 'vsg' || m.t === 'vsh')) b.q.push(JSON.parse(JSON.stringify(m))); }, close() {} });
  function inbox(b) {
    for (const m of b.q.splice(0)) { if (m.t === 'vsg') word(b, m); else take(b, m); }
  }
  function word(b, m) {
    const was = b.ph, n0 = b.n; b.ph = m.ph; b.n = m.n; b.a = m.a; b.b = m.b;
    if (m.ph === 'ready' && (was !== 'ready' || n0 !== m.n)) fresh(b, m);
    if (m.ph !== was && m.ph !== 'fight') { b.path = null; b.cast = null; b.wx = b.wz = 0; b.h.length = b.c.length = 0; }
    if (m.ph === 'rest') {
      if (was !== 'rest') { b.readyT = 3; b.dead = false; b.hp = b.max; b.burn = b.psn = null; b.stun = b.fz = b.root = 0; }
      b.mine = Array.isArray(m.nx) && m.nx.includes(b.id) && !(Array.isArray(m.r) && m.r.includes(b.id));
    }
  }
  function tell(b) {
    const P0 = b.pos, v = b.vel;
    K.hear(b.id, {
      t: 'p', i: b.id, x: r2(P0.x), y: r2(P0.y), z: r2(P0.z), vx: r1(v.x), vy: r1(v.y), vz: r1(v.z), yaw: r2(b.yaw), pt: r2(b.pit), hp: Math.round(b.hp), mx: Math.round(b.max), d: b.dead ? 1 : 0, r: 0,
      g: b.gnd ? 1 : 0, c: b.cr ? 1 : 0, rv: 0, s: b.run && !b.dead ? 1 : 0, a: Math.round((b.ads || 0) * 10), w: b.w ? b.w.id : '', m: b.mm ? 1 : 0, rl: b.rl > 0 ? 1 : 0, sw: b.sw > 0 ? 1 : 0, gd: 0, pl: 0, gr: 0, bl: 0, hk: 0, ha: 0,
      ps: (b.burn ? 1 : 0) | (b.psn ? 2 : 0) | (b.slT > 0 ? 8 : 0) | (b.fz > 0 ? 64 : 0), tb: '', k: b.cls, bz: 0, sf: 0, ub: 0, wa: 0, ch: b.cast ? (b.cast.id === 'wave' ? 2 : 1) : 0, mb: 0, ar: O.ar === 'same' && G.ArmorLook ? G.ArmorLook.code(P.equip) : '',
    });
    if (inBout(b) && b.ph !== 'none') K.hear(b.id, { t: 'vsp', i: b.id, n: b.n, h: b.dead ? 0 : r2(b.hp), m: r2(b.max), o: 0, s: r2(Math.max(b.stun, b.root, 0)) });
    // (what it has and how it stands, ten times a second, for you while you watch it: watch.js, whose words these are)
    if (P.dead && inBout(b) && b.w && (b.vwT = (b.vwT || 0) - 1) < 0) { b.vwT = 1; K.hear(b.id, sheet(b)); }
  }
  function sheet(b) {
    const lv = lvOf(), cd = b.cd, n = cd.dash.filter((q) => q <= 0).length, a = [b.w.id, '', ''], rl = b.rl > 0, on = [b.burn ? b.burn.t : 0, b.psn ? b.psn.t : 0, b.slT];
    const d = { hp: r2(b.hp), cl: b.cls, nk: (P.skills || []).length, nw: b.mm ? 0 : 1, wi: b.mm ? -1 : 0, mm: b.mm ? 1 : 0, od: b.mm ? [-2, -2, -1] : [0, -2, -1], ad: r1(b.ads), mv: (b.run ? 1 : 0) | (b.cr ? 2 : 0) | (b.gnd ? 4 : 0) }, e = { 's.burn': on[0], 's.poison': on[1], 's.slow': on[2] };
    for (const k in G.PLAYER_BASE) if (typeof G.PLAYER_BASE[k] === 'number' && G.PLAYER_BASE[k]) d['s.' + k] = G.PLAYER_BASE[k];
    d['s.maxHp'] = r2(b.max);
    if (b.mm) d.me = a;
    else { d.w0 = a.concat([b.mag, rl ? 1 : 0, Math.max(0.3, b.s.reload), 0, '']); d.ws = [b.s.mag, 0, b.s.pellets || 1, 0]; d.sp = r1(b.s.spread); if (rl) e.r0 = b.rl; }
    if (lv.cd) {
      d.k1 = ['shockwave', 0, 10 * lv.cd, 0, 0]; e.k1 = Math.max(0, cd.wave);
      d.k2 = ['dash', 0, 6 * lv.cd, n, 2]; if (n < 2) e.k2 = Math.min(...cd.dash.filter((q) => q > 0));
      d.gd = 'g_frag'; if (cd.frag <= 0) d['g.g_frag'] = 1;
    }
    if (on.some((t) => t > 0)) d.st = [1, 1, 1, 1, 1];
    if (b.fz > 0) { b.fzN = Math.max(b.fzN || 0, b.fz); d.fz = r1(b.fzN); e.fz = b.fz; } else b.fzN = 0;
    return { t: 'spv', i: b.id, n: (b.vwN = (b.vwN || 0) + 1), g: r2(G.game.time), f: 1, d, e };
  }
  // what was dealt to it since the last time, for the scores
  function told(b) {
    if (!(b.tk > 0)) return;
    const f = b.a === b.id ? b.b : b.a, k = {}; for (const q in b.tkBy) k[q] = Math.round(b.tkBy[q]);
    const d = Math.round(b.tk); b.tk = 0; b.tkBy = {}; if (d > 0) K.hear(b.id, { t: 'vst', i: f, d, k });
  }
  // (a sound of its own that takes no place comes from where it stands, as a player's does: fxsync.js)
  const look = (b, e) => { for (const x of e) if (x[0] === 's' && !x[3] && !x[2].some((v) => v && v.$v)) x[3] = [r2(b.pos.x), r2(b.pos.y + 1.1), r2(b.pos.z)]; K.hear(b.id, { t: 'fx', a: GM.area, e }); };
  const at = (v) => ({ $v: arr(v) });

  // ================================================================ the blows it is dealt (versus.js 'vsh': the damage ten times its health's measure)
  // (its armour: yours, as C.damagePlayer has it - or none)
  function guard(el) {
    if (O.ar !== 'same') return 1;
    const s = P.stats; return Math.max(0.1, 1 + (s.enemyDmg || 0)) * C.defMul(s.defense || 0) * (1 - U.clamp(s.armor || 0, -1, 0.85)) * (typeof el === 'string' && EL.BY[el] ? 1 - EL.selfRes(el) : 1);
  }
  function take(b, m) {
    if (b.dead || b.ph !== 'fight' || m.n !== b.n) return;
    const f = b.a === b.id ? b.b : b.a; if (m.i !== f) return;
    const met = [];
    for (const h of m.h.slice(0, 32)) {
      if (!Array.isArray(h) || !(+h[0] > 0) || b.dead) continue;
      if (b.inv > 0) { met.push(1); continue; }
      hurt(b, +h[0] / 10 * guard(h[3]), typeof h[2] === 'string' ? h[2] : 'o:', f); met.push(0);
    }
    for (const c of m.c.slice(0, 32)) if (Array.isArray(c) && !b.dead && suffer(b, c, f) === false) met.push(4);
    if (met.some((q) => q)) K.hear(b.id, { t: 'vsr', n: m.n, to: f, i: b.id, h: met });
  }
  function hurt(b, d, key, by) {
    const r = Math.min(d, b.hp); b.hp -= r; b.tk += r * 10; b.tkBy[key] = (b.tkBy[key] || 0) + r * 10; b.lastBy = by; b.lastKey = key; b.hurt = 0;
    if (b.hp <= 0.005) fall(b, '');
  }
  function fall(b, why) {
    b.hp = 0; b.dead = true; b.cast = null; b.h.length = b.c.length = 0; b.kx = b.kz = 0; told(b); tell(b);
    K.hear(b.id, { t: 'vsd', n: b.n, i: b.id, by: b.lastBy, k: b.lastKey, a: b.lastBy >= 0 ? '' : why });
  }
  // stunned, frozen, held, thrown, slowed, set alight: as versus.js does it to you, the jump key hammered by its strength (lv.cut)
  function stun(b, sec) {
    const d = K.VS.brief(sec); if (!d || b.inv > 0 || b.stun > 0 || b.fz > 0) return true;
    if (b.clock < b.grace) return false;
    b.stun = d; b.cast = null; b.rl = b.sw = b.burst = 0; return true; // (a swing or a burst begun is over: it went on where it had stopped as the stun ran out, a blow with no warning)
  }
  function suffer(b, c, by) {
    const k = c[0], x = +c[1] || 0, y = +c[2] || 0, z = +c[3] || 0, cut = lvOf().cut, F = EL.PFZ || { T: 2.8, MIN: 0.5, GRACE: 2 };
    if (k === 'st') return stun(b, x);
    if (b.inv > 0) return true;
    if (k === 'fz') { const d = K.VS.brief(x); if (!d || b.fz > 0 || b.stun > 0) return true; if (b.clock < b.grace) return false; b.fz = d; b.cast = null; b.rl = b.sw = b.burst = 0; }
    else if (k === 'rt') b.root = Math.max(b.root, Math.min(8, x) * cut);
    else if (k === 'tm') { if (x >= 0.85) return stun(b, y); const q = b.slow.find((s) => s.s === x); if (q) q.t = Math.max(q.t, y * cut); else b.slow.push({ s: x, t: y * cut }); }
    else if (k === 'kn') { b.vel.x += x; b.vel.z += z; if (y > 0) { b.vel.y = Math.max(b.vel.y, y); if (y > 1) b.gnd = false; } }
    else if (k === 'pl') { b.mv.x += x; b.mv.y += y; b.mv.z += z; }
    else if (k === 'hl') { b.hl = K.VS.towed(c, by, b.pos); if (b.hl) { b.vel.y = Math.max(b.vel.y, b.hl.up); b.gnd = false; } }
    else if (k === 'sl') { b.slLv = x >= 0.55 ? 4 : x >= 0.45 ? 3 : x >= 0.35 ? 2 : 1; b.slT = Math.max(b.slT, Math.min(8, y)); }
    else if (k === 'bn') { if (!b.burn || b.burn.by === by || b.burn.lv <= x) b.burn = { lv: x, v: y / 10, t: Math.min(20, z), k: b.burn ? b.burn.k : 0.5, by }; }
    else if (k === 'po') b.psn = { v: Math.max(1, x | 0) * y / 10, t: Math.min(20, z), k: b.psn ? b.psn.k : 0.5, by };
    return true;
  }
  function wearOff(b, dt) {
    const F = EL.PFZ || { GRACE: 2 };
    if (b.stun > 0 && (b.stun -= dt) <= 0) { b.stun = 0; b.grace = b.clock + 2; }
    if (b.fz > 0 && (b.fz -= dt) <= 0) { b.fz = 0; b.grace = b.clock + F.GRACE; }
    b.root = Math.max(0, b.root - dt); b.slT = Math.max(0, b.slT - dt); b.inv = Math.max(0, b.inv - dt);
    for (const s of b.slow) s.t -= dt; b.slow = b.slow.filter((s) => s.t > 0);
    for (const [k, key] of [['burn', 'd:burn'], ['psn', 'd:poison']]) {
      const q = b[k]; if (!q || b.dead) continue;
      q.t -= dt; q.k -= dt; if (q.k <= 0) { q.k += 0.5; if (!(b.inv > 0)) hurt(b, q.v * guard(null), key, q.by); }
      if (q.t <= 0) b[k] = null;
    }
  }

  // ================================================================ the body: moved as yours is (player.js), by where it wants to go (wx, wz)
  function legs(b, dt) {
    const w = G.world, lv = b.slLv || 1;
    let spd = b.cr ? G.MOVE_BASE.crouch : b.run ? G.MOVE_BASE.sprint : G.MOVE_BASE.walk;
    spd *= (b.s && b.s.moveMul) || 1; if (b.ads > 0.5) spd *= 0.62; if (b.slT > 0) spd *= Math.max(0.4, 0.7 - 0.1 * (lv - 1));
    if (held(b) || b.root > 0 || b.dead) spd = 0;
    b.spd = spd;
    const tall = b.cr ? LOW : TALL, wl = Math.hypot(b.wx, b.wz), tx = wl > 0 ? b.wx / wl * spd : 0, tz = wl > 0 ? b.wz / wl * spd : 0, mv = b.mv, was = w.pp;
    w.pp = true;
    try {
      // (drawn to someone: over the way in a few frames, stopped by what stands in it - versus.js held)
      if (mv.x || mv.y || mv.z) {
        const k = Math.min(1, dt * 20), h = Math.max(1e-4, dt), go = V(mv.x * k / h, mv.y * k / h, mv.z * k / h);
        w.moveBox(b.pos, go, h, HW, tall, { canStep: true, stepH: 0.5 }); if (mv.y * k > 0.02) { b.gnd = false; b.vel.y = Math.max(b.vel.y, 0); }
        mv.multiplyScalar(1 - k); if (mv.lengthSq() < 1e-5) mv.set(0, 0, 0);
      }
      if (b.hl && (b.dead || b.inv > 0 || !K.VS.tow(b.hl, b.pos, b.vel, dt))) b.hl = null;
      for (let left = dt; left > 1e-5;) {
        const v = b.vel, h = Math.min(left, Math.hypot(v.x, v.z) > 14 ? 1 / 120 : 1 / 60); left -= h;
        if (b.gnd) { const dx = tx - v.x, dz = tz - v.z, dl = Math.hypot(dx, dz), s = Math.min(dl, (spd > 0 && wl > 0 ? 70 : 45) * h); if (dl > 0) { v.x += dx / dl * s; v.z += dz / dl * s; } }
        else if (spd > 0 && wl > 0) { const cur = Math.hypot(v.x, v.z); v.x += tx / spd * 22 * h; v.z += tz / spd * 22 * h; const nl = Math.hypot(v.x, v.z), cap = Math.max(cur, spd); if (nl > cap) { v.x *= cap / nl; v.z *= cap / nl; } }
        const stood = b.gnd && v.y <= 0; v.y -= 22 * h;
        const r = w.moveBox(b.pos, v, h, HW, tall, { canStep: true, stepH: 0.5 });
        b.gnd = r.landed;
        if (!r.landed && stood && v.y <= 0) { const g = w.groundAt(b.pos, HW, 0.55); if (g > -Infinity) { b.pos.y = g; v.y = 0; b.gnd = true; } }
      }
    } finally { w.pp = was; }
    b.pos.x = U.clamp(b.pos.x, 0.4, w.W - 0.4); b.pos.z = U.clamp(b.pos.z, 0.4, w.D - 0.4);
    if (w.bodyFree && !w.bodyFree(b.pos, HW - 0.02, tall - 0.05)) { b.inT = (b.inT || 0) + dt; if (b.inT > 0.3) { b.inT = 0; w.depenetrate(b.pos, HW, tall); } } else b.inT = 0;
    if (b.gnd && (b.safeT = (b.safeT || 0) - dt) <= 0) { b.safeT = 0.3; if (navReady(w) && open(w, w.navIdx(b.pos.x, b.pos.z, b.pos.y + 0.2))) b.safe.copy(b.pos); }
    // fallen off the room: three tenths of its health, and back where it stood (game.js, player.js fellInPit)
    if (b.dead || b.ph !== 'fight') { if (b.pos.y < Math.max(w.killY, -30)) back(b, w); return; }
    if (w.finalArena && b.pos.y < -4) fall(b, '奈落');
    else if (b.pos.y < w.killY) { b.lastKey = ''; b.lastBy = -1; const f = b.max * (G.FALL_FRAC || 0.3), d = w.fallSpot ? Math.min(f, Math.max(0, Math.floor(b.hp) - 1)) : f; back(b, w); b.hp -= d; if (w.fallSpot) b.inv = Math.max(b.inv, 2.5); if (b.hp <= 0) fall(b, '奈落'); }
  }
  function back(b, w) {
    const s = w.fallSpotAt && w.fallSpotAt(b.pos); b.pos.copy(s || b.safe); if (w.groundAt(V(b.pos.x, b.pos.y + 0.3, b.pos.z), 0.25, 0.8) === -Infinity && w.nearestGround) { const g = w.nearestGround(b.pos.x, b.pos.y, b.pos.z, 40); if (g) b.pos.copy(g); }
    b.pos.y += 0.05; b.vel.set(0, 0, 0); b.path = null; w.depenetrate(b.pos, HW, TALL);
  }
  // along its way: from cell to cell, a corner cut where the straight line is open; one that gets nowhere for a while jumps, then goes elsewhere
  function follow(b, dt) {
    b.wx = b.wz = 0; const w = G.world, L = b.path; if (!L) return;
    while (b.pi < L.length && flat(b.pos, L[b.pi]) < (b.pi === L.length - 1 ? 0.3 : 0.45)) b.pi++;
    if (b.pi >= L.length) { b.path = null; return; }
    if (b.gnd && (b.cutT -= dt) <= 0) { b.cutT = 0.14; for (let j = Math.min(b.pi + 9, L.length - 1); j > b.pi; j--) if (straight(w, b.pos, L[j])) { b.pi = j; break; } }
    const q = L[b.pi]; b.wx = q.x - b.pos.x; b.wz = q.z - b.pos.z;
    // (a step too high to walk up: out of deep water, off a low wall it was thrown behind)
    if (b.gnd && q.y - b.pos.y > 0.55 && q.y - b.pos.y < 2.4 && flat(b.pos, q) < 1.6 && b.spd > 0) { b.vel.y = Math.sqrt(2 * 22 * (q.y - b.pos.y + 0.35)); b.gnd = false; }
    if (!(b.spd > 0)) { b.stT = 0; b.stAt.copy(b.pos); return; }
    b.stT += dt;
    if (b.stT > 0.5) {
      const went = flat(b.pos, b.stAt); b.stT = 0; b.stAt.copy(b.pos);
      if (went > 0.35) { b.stN = 0; return; }
      b.stN++;
      if (b.stN === 1 && b.gnd) { b.vel.y = 7.6; b.gnd = false; }
      // (one with a blade would be sent straight at you again, into the same thing - a slab of 石壁 is not on the grid its ways are found by: to the side first)
      else { b.path = null; b.goT = 0; const f = b.mm && foeOf(b); if (f && sideStep(b, f)) b.goT = 0.9; if (b.stN > 5) { b.stN = 0; const g = w.nearestGround && w.nearestGround(b.pos.x, b.pos.y, b.pos.z, 12); if (g) { b.pos.copy(g); b.pos.y += 0.03; b.vel.set(0, 0, 0); } } }
    }
  }
  function goTo(b, q) { const L = straight(G.world, b.pos, q, 9) ? [q] : route(G.world, b.pos, q); if (!L || !L.length) return false; if (!b.path) { b.stT = 0; b.stAt.copy(b.pos); } b.path = L; b.pi = 0; b.cutT = 0; return true; } // (sent on before it is there, as one with a blade is every 0.3 s: whether it gets anywhere is counted on. Begun again each time, that was never found out)

  // ================================================================ where to go
  const clearTo = (w, a, b) => w.los(a, b);
  // a place further off: at the distance the gun likes, you in sight from it (hide: out of your sight), not a long way round
  function goFar(b, f, hide) {
    const w = G.world, L = places(w); if (!L.length) return;
    const to = f ? (hide ? f.eye : V(b.mem ? b.mem.x : f.pos.x, (b.mem ? b.mem.y : f.pos.y) + 1.3, b.mem ? b.mem.z : f.pos.z)) : null, got = [];
    for (let i = 0; i < 26; i++) {
      const q = pickOf(L), dg = flat(q, b.pos); if (dg < 3 || dg > (hide ? 18 : 34)) continue;
      let s = Math.random() * 5;
      if (to) { const df = flat(q, to), see = clearTo(w, V(q.x, q.y + 1.5, q.z), to); s += (hide ? (see ? -20 : 8) : see ? 9 : -3) - (df < b.lo ? (b.lo - df) * 1.6 : df > b.hi ? (df - b.hi) * 0.7 : 0) - dg * 0.35; } else s -= Math.abs(dg - 13) * 0.3;
      got.push([s, q]);
    }
    got.sort((p, q) => q[0] - p[0]);
    for (const g of got.slice(0, 3)) if (goTo(b, g[1])) return;
  }
  // a short move to the side while you are in sight, a little nearer or further as the gun likes it
  function sideStep(b, f) {
    const w = G.world, L = places(w), d = flat(b.pos, f.pos) || 1, ux = (f.pos.x - b.pos.x) / d, uz = (f.pos.z - b.pos.z) / d, want = d < b.lo ? -1 : d > b.hi ? 1 : 0;
    let best = null, bs = -1e9, tried = 0;
    for (let i = 0; i < 400 && tried < 14; i++) {
      const q = pickOf(L), dq = flat(q, b.pos); if (dq < 2 || dq > 6.5 || Math.abs(q.y - b.pos.y) > 1.2) continue;
      tried++; if (!straight(w, b.pos, q, 7)) continue;
      const a = ((q.x - b.pos.x) * ux + (q.z - b.pos.z) * uz) / dq, s = Math.sqrt(Math.max(0, 1 - a * a)) * 4 + a * want * 4 + (clearTo(w, V(q.x, q.y + 1.5, q.z), f.chest) ? 4 : 0) + Math.random() * 4;
      if (s > bs) { bs = s; best = q; }
    }
    if (best) { b.path = [best]; b.pi = 0; b.stT = 0; b.stAt.copy(b.pos); }
    return !!best;
  }
  function plan(b, f, dt) {
    const lv = lvOf(); b.goT -= dt; b.crT -= dt; b.cr = b.crT > 0 && b.gnd;
    if (!lv.shoot) { if (!b.path && b.goT <= 0) { b.goT = U.rand(0.4, 1.2); goFar(b, null); } return; }
    const d = flat(b.pos, f.pos), see = b.vis > 0;
    if (b.mm) {
      if (b.goT <= 0) { b.goT = 0.3; const q = see || !b.mem ? f.pos : b.mem; if (d < 1.7 && see) { if (!b.path) sideStep(b, f); } else if (!goTo(b, V(q.x, q.y, q.z))) goFar(b, f); }
      b.run = !!lv.run && d > 5; return;
    }
    // (out of rounds, or badly hurt once: out of sight for a moment)
    if (!b.hid && b.hp < b.max * 0.35 && see) { b.hid = true; if (lv.run && Math.random() < 0.7) { b.hide = 2.5; b.goT = 0; b.path = null; } }
    if (b.hide > 0) { b.hide -= dt; if (!b.path && b.goT <= 0) { b.goT = 1; if (see) goFar(b, f, true); } b.run = !!lv.run && !!b.path && b.path.length - b.pi > 4 && !(b.rl > 0 && see); return; }
    if (see && d < b.hi * 1.25) {
      b.run = false;
      if (b.goT <= 0 || !b.path) { b.goT = U.rand(0.6, 1.4); if (d > 15 && b.s.zoom >= 1.5 && lv.run && Math.random() < 0.22) { b.path = null; b.crT = b.goT; } else if (!sideStep(b, f)) goFar(b, f); }
    } else {
      if (b.goT <= 0 || !b.path) { b.goT = U.rand(2, 4); goFar(b, f); }
      b.run = !!lv.run && !!b.path && b.path.length - b.pi > 3 && !see;
    }
  }
  function hop(b, dt) {
    const lv = lvOf(), v = b.vel, s = Math.hypot(v.x, v.z); if (!(lv.hop > 0)) return;
    b.hopT -= dt; if (b.hopT > 0 || !b.gnd || !(b.vis > 0) || s < 3 || b.cr || b.root > 0) return;
    b.hopT = U.rand(1.6, 4.4) / lv.hop; const reach = s * 0.72 + 0.8;
    if (floorOn(G.world, b.pos, v.x / s, v.z / s, reach) >= reach) { v.y = 7.6; b.gnd = false; }
  }

  // ================================================================ what it sees, where it points
  function smoky(a, c) {
    for (const z of C.zones) {
      if (z.kind !== 'smoke') continue;
      const r = z.r * (G.vfx.smokeReach ? G.vfx.smokeReach(z.t) : 1) * 0.85, dx = c.x - a.x, dz = c.z - a.z, L = dx * dx + dz * dz || 1, t = U.clamp(((z.pos.x - a.x) * dx + (z.pos.z - a.z) * dz) / L, 0, 1);
      if (Math.hypot(a.x + dx * t - z.pos.x, a.z + dz * t - z.pos.z) < r && Math.min(a.y, c.y) < z.pos.y + 3.5) return true;
    }
    return false;
  }
  function watch(b, f, dt) {
    const w = G.world;
    if ((b.lookT -= dt) <= 0) {
      b.lookT = 0.08; const e = eyeOf(b), d = flat(b.pos, f.pos); let v = 0;
      if (!f.dead) v = clearTo(w, e, f.chest) ? 1 : clearTo(w, e, f.eye) ? 2 : 0;
      if (v && d > 4 && (f.hid || smoky(e, f.chest))) v = 0;
      // (not in the back of its head: near by, or once it has been hit, it turns round)
      if (v && !(b.vis > 0) && d > 10 && b.hurt > 1.5 && b.lost > 1.5 && Math.abs(wrap(Math.atan2(-(f.pos.x - b.pos.x), -(f.pos.z - b.pos.z)) - b.yaw)) > 1.9) v = 0;
      b.vis = v;
    }
    if (b.vis) { b.seeT += dt; b.lost = 0; b.mem = V(f.pos.x, f.pos.y, f.pos.z); b.memT = 3; }
    else {
      b.lost += dt; if (b.lost > 0.35) b.seeT = 0;
      // (out of sight for long: it finds out about where you are)
      if ((b.memT -= dt) <= 0) { b.memT = 2.5; b.mem = V(f.pos.x + U.rand(-5, 5), f.pos.y, f.pos.z + U.rand(-5, 5)); }
      if (b.hurt < 0.1 && b.lost > 0.5) { b.mem = V(f.pos.x, f.pos.y, f.pos.z); b.memT = 2; }
    }
  }
  function turn(b, yaw, pit, dt) {
    const lv = lvOf(), k = Math.min(1, dt * ((lv.turn || 240) / 26)), m = (lv.turn || 240) * DEG * dt, dy = wrap(yaw - b.yaw), dp = pit - b.pit;
    b.yaw = wrap(b.yaw + U.clamp(dy * k, -m, m)); b.pit = U.clamp(b.pit + U.clamp(dp * k, -m, m), -1.4, 1.4);
    return Math.hypot(wrap(yaw - b.yaw) * Math.cos(b.pit), pit - b.pit);
  }
  // how far off the mark it stands now: 9 while there is nothing to shoot at
  function aim(b, f, dt) {
    const lv = lvOf(), e = eyeOf(b), s = b.s, seen = b.vis > 0;
    b.ads = U.clamp(b.ads + (seen && !b.mm && !b.run && !(b.rl > 0) && flat(b.pos, f.pos) > 7 && b.kind !== 'shotgun' ? dt : -dt) / 0.18, 0, 1);
    if (!seen) {
      const q = b.lost < 2.5 && b.mem ? b.mem : null, vx = q ? q.x - b.pos.x : b.wx, vz = q ? q.z - b.pos.z : b.wz;
      if (Math.hypot(vx, vz) > 0.05) turn(b, Math.atan2(-vx, -vz), 0, dt); return 9;
    }
    if ((b.headT -= dt) <= 0) { b.headT = U.rand(0.6, 1.2); b.head = Math.random() < lv.head; }
    const pj = !b.mm && s.proj, low = pj && pj.explode && f.gnd && b.vis === 1;
    const to = low ? V(f.pos.x, f.pos.y + 0.25, f.pos.z) : (b.head || b.vis === 2 ? f.eye.clone() : f.chest.clone()), d = e.distanceTo(to);
    if (pj) { const t = Math.min(1.2, d / pj.speed); to.x += f.vel.x * t * (lv.err > 3 ? 0.4 : 0.85); to.z += f.vel.z * t * (lv.err > 3 ? 0.4 : 0.85); to.y += 0.5 * (pj.grav || 0) * t * t; }
    // (it moves with you, and is behind for a moment each time you change how you move; its own steps it allows for)
    const ks = Math.min(1, dt / lv.lag), g = 26 / lv.turn; b.sv.lerp(f.vel, ks);
    if (!pj) for (const q of ['x', 'y', 'z']) to[q] += (b.sv[q] - f.vel[q]) * lv.lag * 0.6 + (b.sv[q] - b.vel[q]) * g * (q === 'y' ? 0.5 : 1);
    // (the hand: a new error every so often, slid into; wide as you come into sight, narrow after a moment)
    if ((b.errT -= dt) <= 0) { b.errT = U.rand(0.22, 0.5); const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * lv.err * DEG; b.tx = Math.cos(a) * r; b.ty = Math.sin(a) * r * 0.7; }
    const k = Math.min(1, dt * 7); b.ex += (b.tx - b.ex) * k; b.ey += (b.ty - b.ey) * k;
    const wide = (1 + 1.2 * Math.max(0, 1 - b.seeT / 0.8)) * (b.gnd ? 1 : 1.35), dx = to.x - e.x, dy = to.y - e.y, dz = to.z - e.z;
    return turn(b, Math.atan2(-dx, -dz) + b.ex * wide, Math.atan2(dy, Math.hypot(dx, dz)) + b.ey * wide, dt);
  }

  // ================================================================ what it shoots
  const muzzle = (b) => { const e = eyeOf(b), f = ahead(b.yaw, b.pit); return V(e.x + f.x * 0.55 + Math.cos(b.yaw) * 0.2, e.y + f.y * 0.55 - 0.16, e.z + f.z * 0.55 - Math.sin(b.yaw) * 0.2); };
  const strike = (b, d, src, key, el, head) => { if (d > 0) b.h.push([r1(d), src, key, el || 0, head ? 1 : 0, 0]); };
  // (all of a frame's blows in one word; more than one word holds has the rest as one)
  function send(b) {
    if (Math.hypot(b.kx, b.kz) > 0.05) b.c.push(['kn', r2(b.kx), 0, r2(b.kz)]); b.kx = b.kz = 0;
    if (!b.h.length && !b.c.length) return;
    let h = b.h; const c = b.c; b.h = []; b.c = []; if (b.dead || b.ph !== 'fight') return;
    if (h.length > 24) { const one = h[23].slice(); one[0] = r1(h.slice(23).reduce((a, q) => a + q[0], 0)); h = h.slice(0, 23).concat([one]); }
    K.hear(b.id, { t: 'vsh', n: b.n, to: b.a === b.id ? b.b : b.a, i: b.id, h, c });
  }
  // a round in the air: the picture of it that a friend's screen gets (fxsync.js), watched along its way; hit(where, what it met or null)
  function launch(b, m, hit) {
    const n0 = C.projectiles.length; look(b, [['p', Object.assign({ who: b.id }, m, { pos: at(m.pos), vel: at(m.vel) })]]);
    const p = C.projectiles.length > n0 ? C.projectiles[C.projectiles.length - 1] : null; if (!p) return;
    p.life = m.life; const q = { b, p, n: b.n, at: p.pos.clone(), hit, done: false }; B.shots.push(q);
    if (m.explode) p.onDetonate = (x) => { if (q.done) return; q.done = true; if (B && b.n === q.n) hit(x.pos.clone(), null); };
  }
  function rounds() {
    const L = B.shots;
    for (let i = L.length - 1; i >= 0; i--) {
      const q = L[i], p = q.p, up = C.projectiles.includes(p), d = p.pos.clone().sub(q.at), l = d.length();
      if (!q.done && q.n === q.b.n && l > 1e-4) {
        const g = K.boutHits(q.b.id, q.at, d.divideScalar(l), l, null, p.radius || 0.12);
        if (g.length) { const w = q.at.clone().addScaledVector(d, g[0].t); q.done = true; p.onDetonate = null; if (up) C.dropProjectile(p); q.hit(w, g[0]); }
      }
      q.at.copy(p.pos); if (!up || q.done || p.stuck) L.splice(i, 1);
    }
  }
  // a blast on the one it fights: as combat.js C.explode has it for a foe (half as much at the edge, a push away)
  function blast(b, o, r, dmg, key, el) {
    const f = K.boutFoe(b.id); if (!f || b.dead) return;
    const c = f.centerPos(), d = c.distanceTo(o); if (d >= r + 0.6) return;
    strike(b, dmg * (1 - 0.5 * Math.min(1, Math.max(0, d - 0.45) / r)), 'explosion', key, el);
    const x = f.pos.x - o.x, z = f.pos.z - o.z, l = Math.hypot(x, z) || 1; b.c.push(['kn', r2(x / l * 5.4), 1.5, r2(z / l * 5.4)]);
  }
  function shot(b) {
    const s = b.s, w = G.world, e = eyeOf(b), a = muzzle(b), fwd = ahead(b.yaw, b.pit), key = 'w:' + b.w.id, el = EL.wEl({ id: b.w.id, def: b.w, atts: {} }) || 0;
    const sp = (s.spread + (s.adsSpread - s.spread) * b.ads) * (b.gnd ? 1 : 1.5), n = s.pellets || 1; let end = null;
    for (let i = 0; i < n; i++) {
      const dir = W.coneDir(fwd, (sp + (i ? 0.6 : 0)) * DEG), wh = w.raycast(e, dir, 200), far = wh ? wh.t : 200;
      if (s.proj) {
        const pj = s.proj, aimAt = e.clone().addScaledVector(dir, Math.min(far, 200)), v = aimAt.sub(a).normalize(); if (far < 2) v.copy(dir);
        const m = { kind: pj.kind, pos: far < 0.9 ? e : a, vel: v.multiplyScalar(pj.speed), grav: pj.grav || 0, radius: pj.kind === 'rocket' ? 0.25 : 0.12, life: 6 };
        if (pj.explode) m.explode = pj.explode; if (pj.fuse) { m.fuse = pj.fuse; m.bounce = !!pj.bounce; }
        launch(b, m, (o, g) => {
          if (pj.explode) { look(b, [['f', 'explosion', [at(o), pj.explode, 0xff9a40]]]); blast(b, o, pj.explode, s.dmg * crit(), key, el); }
          else if (g) { const hd = g.part === 'head'; strike(b, s.dmg * (hd ? s.headMul : 1) * crit(), 'bullet', key, el, hd); }
        });
      } else {
        const g = K.boutHits(b.id, e, dir, far, null, 0)[0]; if (!end) end = e.clone().addScaledVector(dir, g ? g.t : Math.min(far, 90));
        if (g) {
          const hd = g.part === 'head', q = W.FALLOFF && W.FALLOFF[b.w.arch], t = g.t / s.range; let k = t > 1 ? Math.max(0.45, 1 - (t - 1) * 0.55) : 1;
          if (q) k = Math.min(k, 1 - (1 - q[1]) * U.clamp((t - q[0]) / (1 - q[0]), 0, 1));
          strike(b, s.dmg * k * (hd ? s.headMul : 1) * crit(), 'bullet', key, el, hd);
          const l = Math.hypot(dir.x, dir.z) || 1, kn = n > 1 ? 0.6 : 0.3; b.kx += dir.x / l * kn; b.kz += dir.z / l * kn;
        }
      }
    }
    // (its sound and its line, no more than one in 110 ms: as a player's own page says it, with the shots since, core.js)
    b.unsaid = (b.unsaid || 0) + 1; b.firedT = b.clock;
    if (b.clock - b.shT > 0.11 || !(s.auto || s.burst > 1)) {
      const far = end || a.clone().addScaledVector(fwd, 12), m = Object.assign({ t: 'sh', a: arr(a), b: arr(far) }, gunWord(b));
      if (b.unsaid > 1) { m.n = Math.min(12, b.unsaid); m.g = Math.round((b.clock - b.shT) * 1000 / b.unsaid); }
      b.unsaid = 0; b.shT = b.clock; K.hear(b.id, m);
    }
  }
  const gunWord = (b) => ({ i: b.id, snd: b.s.sound, pj: b.s.proj ? 1 : 0, gi: b.w.id, gr: b.w.rarity, au: b.s.auto ? 1 : 0 });
  // (stopped with shots not said yet: those too, their sound alone)
  const lastShots = (b) => { const t = b.clock - b.firedT; if (!b.unsaid || t < 0.1) return; if (b.mm || t > 0.4) { b.unsaid = 0; return; } const m = Object.assign(gunWord(b), { n: Math.min(12, b.unsaid), g: Math.round(60000 / b.s.rpm), p: arr(muzzle(b)) }); b.unsaid = 0; look(b, [['sg', m]]); };
  const crit = () => (Math.random() < 0.05 ? 1.5 : 1);
  // (cool: below 0 by as much as a frame overshot it, so a fast gun keeps its own rate whatever the frames are)
  function fire(b, f, off, dt) {
    const lv = lvOf(), s = b.s; b.cool = Math.max(-dt, b.cool - dt); b.sw = Math.max(0, b.sw - dt);
    lastShots(b);
    if (b.mm) { blade(b, f, off); return; }
    if (b.rl > 0) { b.rl -= dt; if (b.rl <= 0) { b.rl = 0; b.mag = s.mag; b.burst = 0; } return; }
    if (b.mag <= 0 || (b.mag < s.mag * 0.35 && b.lost > 1.2)) { b.rl = Math.max(0.3, s.reload); b.burst = 0; if (lv.run && b.vis && s.reload > 1.6 && Math.random() < 0.6) { b.hide = s.reload; b.goT = 0; b.path = null; } return; }
    if (b.burst > 0) { if (b.cool <= 0) { b.burst--; b.mag--; shot(b); b.cool = b.burst > 0 && b.mag > 0 ? b.cool + 60 / s.rpm : Math.max(s.burstDelay || 0.25, lv.tap); if (b.mag <= 0) b.burst = 0; } return; }
    if (!(b.vis > 0) || b.seeT < lv.react || b.run || b.cool > 0 || off > (s.auto || s.pellets > 1 ? 5 : 2.2) * DEG) return;
    if (s.burst > 1) { b.burst = s.burst; return; }
    if (s.auto) {
      // (held down for a while, then let go for a moment)
      if (b.trig <= 0) { if (b.rest > 0) { b.rest -= dt; return; } b.trig = U.rand(0.5, 1.3); b.rest = U.rand(0.12, 0.4) * (lv.tap / 0.22); }
      b.trig -= dt;
    }
    for (let k = 0; b.cool <= 0 && b.mag > 0 && k < 6; k++) { b.mag--; shot(b); b.cool += s.auto ? 60 / s.rpm : Math.max(60 / s.rpm, lv.tap * U.rand(0.85, 1.3)); }
  }
  // a blade: swung within its reach, the blow a moment into it
  function blade(b, f, off) {
    const s = b.s, d = flat(b.pos, f.pos);
    if (b.sw > 0) {
      if (!b.swHit && b.sw < s.swing * 0.6) {
        b.swHit = true; const x = f.pos.x - b.pos.x, z = f.pos.z - b.pos.z, l = Math.hypot(x, z) || 1, fw = ahead(b.yaw, 0);
        if (l < s.range + 0.45 && Math.abs(f.pos.y - b.pos.y) < 2 && (fw.x * x + fw.z * z) / l > Math.min(s.arc, 0.7) && clearTo(G.world, eyeOf(b), f.chest) && !f.dead) {
          strike(b, s.dmg * crit(), 'melee', 'w:' + b.w.id, EL.wEl({ id: b.w.id, def: b.w, atts: {} })); b.kx += x / l * (s.knock || 3); b.kz += z / l * (s.knock || 3);
          look(b, [['s', 'meleeHit', [true, s.mcat === 'knife' ? 'knife' : 'blade', (s.knock || 0) > 8]]]);
        }
      }
      return;
    }
    if (b.cool <= 0 && b.vis > 0 && b.seeT > lvOf().react * 0.6 && d < s.range + 0.2 && off < 0.5) { b.sw = s.swing; b.swHit = false; b.cool = s.swing + (lvOf().tap || 0.2) * 0.5; look(b, [['s', 'swing', [(s.knock || 0) > 8, s.mcat === 'knife' ? 'knife' : 'blade']]]); }
  }

  // ================================================================ four of the player's skills: 手榴弾, 閃光弾, 衝撃波, ダッシュ (none for the weak one)
  function skills(b, f, dt) {
    const lv = lvOf(); if (!lv.cd) return;
    const cd = b.cd; cd.wave -= dt; cd.frag -= dt; cd.flash -= dt; cd.dash[0] -= dt; cd.dash[1] -= dt; cd.gap = (cd.gap || 0) - dt;
    if (b.cast) { b.cast.t -= dt; if (b.cast.t <= 0) { const c = b.cast; b.cast = null; c.go(); } return; }
    if ((b.thinkT -= dt) > 0) return;
    b.thinkT = 0.25; const d = flat(b.pos, f.pos), see = b.vis > 0 && b.seeT > lv.react;
    // aside when it has just been hit; with a blade in hand, up to you
    if (cd.gap <= 0 && !(b.root > 0) && (b.hurt < 0.3 ? Math.random() < 0.55 : b.mm && see && d > 5 && d < 13 && Math.random() < 0.4)) {
      const i = cd.dash[0] <= 0 ? 0 : cd.dash[1] <= 0 ? 1 : -1; if (i >= 0 && dash(b, f, b.mm && d > 4)) { cd.dash[i] = 6 * lv.cd; cd.gap = 0.8; return; }
    }
    if (see && d < 9 && cd.wave <= 0 && Math.random() < 0.6) { cd.wave = 10 * lv.cd; b.cast = { id: 'wave', t: 0.22, go: () => wave(b) }; return; }
    const to = b.mem && b.lost < 2.5 ? b.mem : null; if (!to) return;
    const dm = flat(b.pos, to);
    if (see && dm > 7 && dm < 19 && cd.flash <= 0 && Math.random() < 0.3) { cd.flash = 18 * lv.cd; b.cast = { id: 'flash', t: 0.45, go: () => lob(b, 'g_flash') }; return; }
    if (dm > 8 && dm < 25 && cd.frag <= 0 && Math.random() < 0.35) { cd.frag = 12 * lv.cd; b.cast = { id: 'frag', t: 0.45, go: () => lob(b, 'g_frag') }; }
  }
  function dash(b, f, near) {
    const x = f.pos.x - b.pos.x, z = f.pos.z - b.pos.z, l = Math.hypot(x, z) || 1, w = G.world, side = Math.random() < 0.5 ? 1 : -1;
    for (const [ux, uz] of near ? [[x / l, z / l]] : [[z / l * side, -x / l * side], [-z / l * side, x / l * side]]) {
      if (floorOn(w, b.pos, ux, uz, 11.5) < 11 || !w.los(V(b.pos.x, b.pos.y + 0.9, b.pos.z), V(b.pos.x + ux * 4, b.pos.y + 0.9, b.pos.z + uz * 4))) continue;
      b.vel.set(ux * 26, b.gnd ? 2.5 : Math.max(b.vel.y, 1.5), uz * 26); b.gnd = false; b.inv = 0.18; b.path = null; b.goT = 0.35; b.cr = false; b.crT = 0;
      const a = V(b.pos.x, b.pos.y + 1.1, b.pos.z); look(b, [['v', 'tube', [at(a), at(V(a.x + ux * 7, a.y, a.z + uz * 7)), 0.45, 0xd8e0e8, 0.3, { core: false, alpha: 0.65, speed: 9 }]], ['s', 'whoosh', [0.35, 0.9]]]);
      return true;
    }
    return false;
  }
  function wave(b) {
    const p = G.SKILL_BY_ID.shockwave.p || {}, r = p.r || 11, o = V(b.pos.x, b.pos.y + 1.17, b.pos.z), c = b.pos.clone(), fw = ahead(b.yaw, 0), n = b.n;
    look(b, [['v', 'fan', [at(c), at(fw), r, Math.acos(0.35), 0.25, { near: 2, col: 0xe8dcc0 }]], ['s', 'whoosh', [0.4, 1]], ['s', 'explosion', [at(o), 0.4]]]);
    const f = K.boutFoe(b.id); if (!f) return;
    const x = f.pos.x - c.x, z = f.pos.z - c.z, l = Math.hypot(x, z) || 1; if (f.centerPos().distanceTo(o) > r + 0.45 || (l > 2 && (x * fw.x + z * fw.z) / l < 0.35)) return;
    B.tasks.push({ t: G.vfx.novaTime ? G.vfx.novaTime(Math.max(0, l - 0.45), r, 0.25) : 0.1, fn: () => { if (b.n !== n || b.dead) return; strike(b, C.scale(p.dmg || 90), 'skill', 's:shockwave', 0); b.c.push(['kn', r2(x / l * 16.7), 4, r2(z / l * 16.7)]); } });
  }
  // thrown as a player throws it (grenhold.js: 20 m/s along the look, 8 up), the look found that brings it down where you were last seen
  function lob(b, id) {
    const it = G.ITEM_BY_ID[id].data, w = G.world, e = eyeOf(b), to = b.mem; if (!to) return;
    const dx = to.x - e.x, dz = to.z - e.z, d = Math.max(1, Math.hypot(dx, dz) - 0.8), dy = to.y + 0.3 - e.y, ux = dx / Math.hypot(dx, dz), uz = dz / Math.hypot(dx, dz); let best = null, bd = 1e9;
    for (let a = -40; a <= 55; a += 2.5) {
      const vh = 20 * Math.cos(a * DEG), vy = 20 * Math.sin(a * DEG) + 8, t = d / vh, off = Math.abs(vy * t - 9 * t * t - dy); if (off >= bd - 0.05) continue;
      let ok = true, p = e.clone(); for (let i = 1; i <= 6 && ok; i++) { const s = t * i / 6 * 0.8, q = V(e.x + ux * vh * s, e.y + vy * s - 9 * s * s, e.z + uz * vh * s); ok = w.los(p, q); p = q; }
      if (ok) { bd = off; best = [vh, vy]; }
    }
    if (!best || bd > 3) { b.cd[id === 'g_frag' ? 'frag' : 'flash'] = 2; return; }
    const n = b.n, dmg = C.scale(it.dmg);
    if (G.sfx.throwG) look(b, [['s', 'throwG', []]]);
    launch(b, { kind: 'grenade', look: 'gl_' + id, pos: V(e.x + ux * 0.4, e.y - 0.05, e.z + uz * 0.4), vel: V(ux * best[0], best[1], uz * best[0]), grav: 18, radius: 0.12, life: 10, fuse: it.fuse, bounce: true, explode: it.r }, (o) => {
      const fl = w.floorBelow(o.x, o.y + 0.3, o.z), ground = V(o.x, fl > -50 ? fl : o.y, o.z); if (b.n !== n) return;
      if (G.GrenFX) { K._fxNet = true; try { G.GrenFX.boom(id, o, ground, Object.assign({}, it, { rb: it.r })); } finally { K._fxNet = false; } }
      if (it.stun) { look(b, [['f', 'flash', [at(o), 0xffffff, 120, 0.3, 30]], ['s', 'explosion', [at(o), 0.3]]]); const f = K.boutFoe(b.id); if (f && !b.dead && f.centerPos().distanceTo(o) < it.r + 0.45) b.c.push(['st', it.stun]); return; }
      look(b, [['f', 'explosion', [at(o), it.r, 0xff9a40]]]); blast(b, o, it.r, dmg, 'g:' + id, 0);
    });
  }

  // ================================================================ each frame
  function live(b, dt) {
    b.clock += dt; b.hurt += dt;
    if (b.ph === 'rest' && b.mine && b.readyT > 0 && (b.readyT -= dt) <= 0) K.hear(b.id, { t: 'vsy', n: b.n });
    if (!inBout(b) || !b.w) return;
    if (b.ph !== 'fight' || b.dead) { b.wx = b.wz = 0; b.run = false; b.cast = null; if (b.ph === 'ready' || b.ph === 'fight' || b.ph === 'end') legs(b, dt); return; }
    wearOff(b, dt); if (b.dead) return;
    const lv = lvOf(), f = foeOf(b), k = b.slow.reduce((m, s) => Math.max(m, s.s), 0), t = dt * Math.max(0.05, 1 - k);
    // (the panel up, or the foes told to stand still in it: it waits, and can be shot at)
    const wait = !f || !!document.getElementById('dev-panel') || !!(GM.dev && GM.dev.freeze);
    b.wx = b.wz = 0; if (wait || !lv.move || held(b)) { b.run = false; b.ads = 0; }
    if (!wait && !held(b)) {
      if (lv.shoot) watch(b, f, t);
      if (lv.move) { plan(b, f, t); follow(b, t); hop(b, t); }
      if (lv.shoot) { const off = aim(b, f, t); if (!b.cast) fire(b, f, off, t); skills(b, f, t); }
      else if (lv.move && Math.hypot(b.wx, b.wz) > 0.05) turn(b, Math.atan2(-b.wx, -b.wz), 0, t);
    }
    legs(b, t);
  }
  function frame(dt) {
    if (!B || !G.world || GM._warming || !K.live) return;
    dt = Math.min(0.1, dt) * U.clamp((GM.dev && GM.dev.speed) || 1, 0.25, 4);
    const L = [...B.bots.values()];
    for (const b of L) inbox(b);
    for (const b of L) for (let left = dt; left > 1e-5; left -= 0.05) live(b, Math.min(left, 0.05));
    if (!B) return;
    rounds();
    for (const t of B.tasks.splice(0)) { t.t -= dt; if (t.t > 0) B.tasks.push(t); else t.fn(); }
    for (const b of L) send(b);
    B.netT -= dt; if (B.netT <= 0) { B.netT = Math.max(0, B.netT + 0.05); for (const b of L) tell(b); }
    B.sumT -= dt; if (B.sumT <= 0) { B.sumT = 0.5; for (const b of L) if (b.ph === 'fight') told(b); }
  }

  // ================================================================ the start of it
  // (others in the game with this page, or on their way in: not now)
  const others = () => K.role === 'guest' || (K.live && !B) || (!B && (K.players.size > 1 || K.pend.size > 0));
  // the room as after its guardian: nothing to fight in it, the gate behind closed
  function bare() {
    const w = G.world; w.quiet = true; // (no guardian, no rift and no way on here, and none owed: unstuck.js)
    GM.bossEngaged = true; GM.areaCleared = true; GM.bossStartT = 0; GM.dreadLifted = false; GM.objective = null; GM.gateDrop = 0;
    G.bosses.clear(); G.enemies.clear();
    K.Venue.shut(w);
  }
  // a new developer's run whose first area is not built: the guardian's room is entered instead of it
  function newRun(df) {
    const ea = GM.enterArea;
    D.keep = true; GM.enterArea = () => { GM.enterArea = ea; };
    try { GM.startRun({ id: df[0], lv: +df[1] || 0 }, null); } finally { GM.enterArea = ea; D.keep = false; }
  }
  async function start(df, first) {
    env();
    if (busy || !D.on()) return;
    if (others()) { say('仲間がいる間は使えない'); return; }
    busy = true; stop(); const my = ++seq;
    try {
      const R = G.Run, inRun = !!(GM.run && !GM.run.lobby && P.weapons && G.world && GM.state !== 'title' && !(G.Lobby && G.Lobby.active) && !(G.Tutorial && G.Tutorial.active));
      G.input.requestLock();
      if (!inRun) newRun(df); else if (GM.slot) { GM.clearRun(); GM.slot = null; }
      GM.run.dev = true; if (P.dead) { P.dead = false; P.hp = P.stats.maxHp; P.st = {}; W.hidden(false); }
      const last = R.areas(), n = O.at === 'last' ? last : Math.min(last, Math.ceil(Math.max(1, GM.area) / R.CYCLE) * R.CYCLE), owed = { run: GM.run, rp: GM.rewardPending };
      GM.rewardPending = null; GM._boonUp = null; G.ui.clearScreen();
      if (G.BossAbyss) G.BossAbyss.pick = null; D.bossOverride = O.at === 'last' ? 'sovereign' : null; D.bossArea = n;
      GM.area = n; GM.enterArea(n, 'boss'); bare();
      // (left again behind the dark: another place, another run, the title)
      const w = G.world, run = GM.run, gone = () => my !== seq || G.world !== w || GM.run !== run || GM.state === 'title' || !D.on();
      await new Promise((done) => { const f = () => (gone() || !GM._warming ? done() : setTimeout(f, 50)); setTimeout(f, 50); });
      if (gone()) return;
      if (others()) { say('仲間がいる間は使えない'); return; }
      begin(owed); if (first) build();
    } catch (e) { console.error(e); stop(); say('対戦を始められなかった'); } finally { busy = false; }
  }
  // the panel up on the page of your guns: the fight stands still behind it (K.hold), and what is changed there is yours in the bouts to come
  const panelUp = () => !!document.getElementById('dev-panel');
  function build(n) {
    if (!B || G.InvUI.isOpen()) return;
    if (GM.state === 'resuming' && !(n >= 12)) { setTimeout(() => build((n || 0) + 1), 50); return; } // (the pointer first given or refused: given later it would put the game back in play under the panel)
    if (K.VS.S.ph !== 'rest') { G.ui.clearScreen(); GM.state = 'modal'; } if (!panelUp()) D.open(null, 'gear');
  }
  let heldAt = 0;
  K.hold = () => {
    const on = !!B && panelUp(), t = performance.now();
    if (on && !heldAt) heldAt = t; else if (!on && heldAt) { if (B) K.VS.wait(t - heldAt); heldAt = 0; }
    return on;
  };
  function begin(owed) {
    const MS = G.MythicStage && G.MythicStage.hooks, N = window.CoopNet;
    const keep = { owed, role: K.role, id: K.id, name: K.name, net: K.net, live: K.live, room: K._inRoom, cols: K.cols, players: [...K.players], admit: N && N.admit, slow: MS ? MS.slow : undefined };
    K.role = 'host'; K.install(); wraps();
    K.id = 0; K.name = K.myName(); K.net = line(); K._inRoom = false; K.cols = { 0: 0 }; K.players.clear(); K.cpu = 1;
    if (N) N.admit = () => ({ no: 'busy' });
    const me = K.addPlayer(0, K.name); me.cls = P.cls; me.first = 1; me.hi = 1;
    B = { keep, bots: new Map(), shots: [], tasks: [], netT: 0, sumT: 0.5, places: null, pw: null };
    places(G.world);
    const looks = U.shuffle(G.Classes.LIST.map((c) => c.id).filter((id) => id !== P.cls)), c = G.world.arenaCenter || P.pos;
    for (let i = 1; i <= O.n; i++) { const b = makeBot(i, O.n > 1 ? `CPU ${i}` : 'CPU', looks[i - 1]); b.pos.set(c.x, c.y, c.z); B.bots.set(i, b); }
    // (the line about picking a teammate up is not for this)
    const fd = K.feed; K.feed = () => {}; try { K.started(true); } finally { K.feed = fd; }
    GM.won = true;
    for (const b of B.bots.values()) tell(b);
    K.VS.open([0, ...B.bots.keys()]);
  }

  // ================================================================ and the end: everything as it was before it
  function stop(stay) {
    const b0 = B; seq++; if (!b0) return; B = null; env();
    Object.assign(NV, { w: null, g: null, from: null, mark: null, shut: null, hn: null, hk: null }); // (the room's ways, and the room with them: not kept once it is over)
    const step = (f) => { try { f(); } catch (e) { console.error(e); } }, k = b0.keep, MS = G.MythicStage && G.MythicStage.hooks, N = window.CoopNet;
    step(() => K.VS.reset());
    for (const q of b0.shots) { q.done = true; q.p.onDetonate = null; step(() => C.dropProjectile(q.p)); }
    for (const b of b0.bots.values()) step(() => K.dropLook(b.rp));
    K.players.clear(); GM.won = false;
    // (one last look round with nobody in it: your own figure on the floor, the watcher's line, the cards are put away by those who draw them)
    step(() => K.updateBodies(0)); step(() => K.onFrame(0)); step(() => K.clearViz && K.clearViz());
    K.live = k.live; K.cpu = 0; K.role = k.role; K.id = k.id; K.name = k.name; K.net = k.net; K._inRoom = k.room; K.cols = k.cols;
    for (const [id, rp] of k.players) K.players.set(id, rp);
    if (N) N.admit = k.admit; if (MS) MS.slow = k.slow;
    for (const q of ['hudEl', 'backEl', 'waitEl', 'msgEl']) if (K[q]) K[q].style.display = 'none';
    if (K.hudEl) { K.hudEl.innerHTML = ''; K.hudEl._h = ''; }
    D.bossOverride = null;
    if (GM.run === k.owed.run && k.owed.rp) GM.rewardPending = k.owed.rp;
    // (the run goes on from here: the ways on open, as after a guardian)
    if (stay && GM.run === k.owed.run && G.world && GM.stage === 'boss') { step(() => K.Venue.home()); if (!G.Run.isLast(GM.area)) step(() => G.Areas.openGates(true)); if (GM.rewardPending) GM.rewardIn(900, GM.rewardPending); }
  }
  // every way out of it goes through stop first
  let wrapped = false;
  function wraps() {
    if (wrapped) return; wrapped = true;
    const f0 = K.onFrame; K.onFrame = function (dt) { const r = f0.apply(this, arguments); if (B) { try { frame(dt); } catch (e) { console.error(e); } } return r; };
    const first = (o, k) => { const f = o && o[k]; if (f) o[k] = function () { if (B) stop(); return f.apply(this, arguments); }; };
    for (const k of ['startRun', 'enterArea', 'toTitle', 'leaveRun']) first(GM, k);
    first(G.Lobby, 'home'); first(K, 'open');
    // (left from the pause menu: to the hall, on this page - nobody is left behind on a line)
    const q0 = K.quit; K.quit = function () { if (!B) return q0.apply(this, arguments); stop(); G.ui.clearScreen(); GM.toLobby(); };
    const d0 = D.disable; D.disable = function () { stop(true); return d0.apply(this, arguments); };
  }

  // ================================================================ the panel's part of it
  // (what may be laid on you at once: the words a rival's blow brings, versus.js 'vsh'. d: the way to the CPU, l: how far)
  const NOW = [
    ['st', 'スタン', () => ['st', 2]], ['fz', '凍結', () => ['fz', 2.8]], ['rt', '足止め', () => ['rt', 2]], ['sl', '減速', () => ['sl', 0.45, 3]],
    ['pl', '引き寄せ', () => ['hl', 1.65, 24]], ['kn', 'ノックバック', (d) => ['kn', r2(-d.x * 16.7), 4, r2(-d.z * 16.7)]], ['tm', '時間減速', () => ['tm', 0.5, 3]],
    ['bn', '炎上', () => ['bn', 1, r2(10 * 1.6 * (1 + 0.1 * (GM.area - 1)) * C.burnK(1) * (C.ENEMY_DMG || 1)), 4]], ['po', '毒', () => ['po', 3, r2(10 * 0.8 * (1 + 0.1 * (GM.area - 1)) * (C.ENEMY_DMG || 1)), 5]],
  ];
  // the CPU you are up against, while the fight is on
  const mine = () => { if (!B || K.VS.S.ph !== 'fight' || P.dead) return null; const S = K.VS.S, id = S.a === K.id ? S.b : S.b === K.id ? S.a : -1; return B.bots.get(id) || null; };
  function lay(fn, n) {
    const b = mine(); if (!b || GM.state !== 'playing') { if (n < 60 && B && K.VS.S.ph === 'fight') setTimeout(() => lay(fn, n + 1), 100); return; }
    const x = b.rp.pos.x - P.pos.x, z = b.rp.pos.z - P.pos.z, l = Math.hypot(x, z) || 1;
    K.hear(b.id, { t: 'vsh', n: K.VS.S.n, to: K.id, i: b.id, h: [], c: [fn({ x: x / l, z: z / l }, l)] });
  }
  D.versus = {
    on: () => !!B, start, stop, build: () => build(), bag: () => K.VS.bag(), edit: (fn) => { if (B) K.VS.edit(fn); else fn(); },
    // (between two bouts, the scores up and nothing over them)
    rest: () => !!B && K.VS.S.ph === 'rest' && GM.state === 'modal' && !G.InvUI.isOpen() && !document.querySelector('#screens .choice'), set: (k, v) => { if (fits[k] && fits[k](v)) { O[k] = v; keepO(); } }, opts: O, bots: () => (B ? [...B.bots.values()] : []), lay: (k) => { const q = NOW.find((o) => o[0] === k); if (q) lay(q[2], 0); },
    // acts: the buttons of the page (devmode.js ACT), h: { diff() the difficulty picked, drop() the panel gone for good, shut() closed back into the game }
    acts(ACT, h) {
      ACT.vbGo = () => { const df = h.diff(); h.drop(); start(df); };
      ACT.vbSet = () => { const df = h.diff(); h.drop(); start(df, true); };
      ACT.vbDraw = () => { h.shut(); if (B) K.VS.draw(); };
      ACT.vbEnd = () => { h.shut(); if (B) K.VS.finish(); };
      for (const [k, , fn] of NOW) ACT['vb_' + k] = () => { if (!mine()) { say('戦闘中だけ使える'); return; } h.shut(); setTimeout(() => lay(fn, 0), 350); };
    },
    html(h) {
      const sel = (k, L) => `<select data-vb="${k}">${L.map(([v, n]) => `<option value="${v}" ${String(O[k]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
      const guns = Object.keys(GUNS).map((a) => [a, G.WEAPON_ARCH[a] ? G.WEAPON_ARCH[a].cat : a]);
      return `${h.sec('対戦（CPU）')}
        <div class="dv-row">相手 ${sel('ai', Object.keys(LV).map((k) => [k, LV[k].name]))} 武器 ${sel('w', [['auto', '自動'], ...guns, ['melee', '近接武器']])} 防具 ${sel('ar', [['same', '自分と同じ'], ['none', 'なし']])}</div>
        <div class="dv-row">人数 ${sel('n', [[1, 'CPU 1人'], [2, 'CPU 2人（負けた側が交代）']])} 広間 ${sel('at', [['hall', '守護者の間'], ['last', '最終エリア']])} ${h.btn('vbGo', B ? '⚔️ 最初から始める' : '⚔️ 対戦を始める', 'pri')}${B ? '' : h.btn('vbSet', '🛠 ビルドを組んでから始める')}</div>
        ${B ? `<div class="dv-row">${h.btn('vbDraw', '引き分けでやり直す')}${h.btn('vbEnd', '🏁 対戦モードを終了する', 'warn')}</div>
        <div class="dv-note">F9 でこのパネルを開いている間、対戦は止まる。武器・スキル・加護・クラス・防具の変更は次の試合にも残る。</div>
        <div class="dv-row">今すぐ受ける ${NOW.map(([k, n]) => h.btn('vb_' + k, n)).join('')}</div>` : ''}`;
    },
    wire(panel) { panel.querySelectorAll('[data-vb]').forEach((el) => { el.onchange = () => { const k = el.dataset.vb; D.versus.set(k, k === 'n' ? +el.value : el.value); }; }); },
  };
})();
