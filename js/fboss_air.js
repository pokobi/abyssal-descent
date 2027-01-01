'use strict';
// The guardians' blows at one who stays up in the air (airguard.js says who does). Each guardian has one, made for its body, in REG below; the
// running of it is the same for all: the wind-up (the mark and the body go with them), the aim (at where they will be, going on as they are; nothing follows them from there), the blow HOLD s
// later at the soonest, the way back. It is counted in real seconds, so a guardian that has grown faster leaves the same time to get out of it.
//  A new guardian: REG.its_id = { hint, r, wind, pose(b, a, k, dt), from(b, a), strike(b, a, k, dt), back(b, a, k, dt), ... } (the fields: at `run`).
(function () {
  const U = G.U, V = U.V, AIR = G.Air, BS = G.bosses, E = G.enemies, PI = Math.PI;
  if (!AIR || !BS || !BS.Boss) return;
  const REG = (G.AirBoss = {});
  const P = () => G.player, C = () => G.combat, lerp = (a, b, k) => a + (b - a) * k;
  const c01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), sm = (k) => k * k * (3 - 2 * k), seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), UP = V(0, 1, 0);
  const yawTo = (b, p) => Math.atan2(p.x - b.pos.x, p.z - b.pos.z);
  // how steeply up from a to b
  const upTo = (a, b) => Math.atan2(b.y - a.y, Math.max(0.5, hd(a, b)));
  const fpos = (b, h) => V(b.pos.x, (b.pos.y || 0) + h, b.pos.z);

  // ------------------------------------------------ the running of it
  // hint: the line shown. r: how near the body the blow strikes (the hoop is as wide). wind / again: the wind-up of the first and of each after it (s).
  // row: how many, one after another. hs / ht: s from the aim to the blow (thrown / the body itself; never under AIR.HOLD). rest: s of the way back. pow: times dmg.
  // reach: how far off it goes at all. ok(b, s): more that must hold. col: the mark's colour. gap: s between two.
  // pose(b,a,k,dt): the wind-up. from(b,a): where it comes from. loosed(b,a): the moment of the aim. strike(b,a,k,dt): k 0-1 to the blow; gives the place of what
  // flies or bites, or nothing where a shot of its own does the striking. land(b,a,hit): arrived. struck(b,a): one is struck. back(b,a,k,dt): the way back.
  // min: nearer than this at the aim it is given up. off(b,a): whatever it had out is put back (also when it is cut short). tip: it strikes only as it arrives, not on the way.
  const FAR = 31;   // (higher than that over the floor nothing of theirs is sent)
  // (Q: how it is for all of them - the wind-ups after the first, the ways back, from the aim to the blow: thrown, or the body itself)
  const Q = (AIR.Q = { wind: 0.9, again: 0.7, rest: 0.45, shot: 0.34, tip: 0.42, r: 1, n: 5 });
  const WIND = (sp, a) => Math.max(AIR.WIND, a.i ? (sp.again || 0.7) * Q.again : (sp.wind || 0.9) * Q.wind);
  const live = (b, a) => { const s = AIR.stateOf(a.who); return s && s.h > AIR.H && a.who === who() && !BS.swapMerc ? s : null; };
  const who = () => (G.FoeMoves ? G.FoeMoves.who() : 0);
  const LEAD = [1, 0.7, 1];   // (how much of their way each of a row reckons with: the second is for one who has just turned)
  function begin(b, a) {
    const sp = a.sp; a.ts = AIR.clock(); a.ph = 0; a.tk = {}; a.landed = a.shot = false; a.W = WIND(sp, a) + (sp.more ? sp.more(b) : 0);
    AIR.room(a.W + 0.4, true); a.at = AIR.chest(); a.from = sp.mouth ? sp.mouth(b, a) : sp.from(b, a);
    a.mark = AIR.aim(null, { from: a.from, T: a.W, r: sp.r * Q.r, col: sp.col });
  }
  function run(b, a) {
    const sp = a.sp, now = AIR.clock(), dt = Math.min(0.1, Math.max(0, now - (a.lc === undefined ? now : a.lc))); a.lc = now;
    if (!a.on) {
      // (one cut short in this same frame has not been tidied yet: BS.update does it after the acts have run)
      if (b._air && b._air !== a) tidy(b);
      a.on = true; a.i = 0; a.n = sp.row || Q.n; a.who = who(); b._air = a;
      AIR.start(b); if (b.hint && !sp.quiet) b.hint.length >= 3 ? b.hint(a, 'airB', '⚠ ' + sp.hint) : b.hint('airB', '⚠ ' + sp.hint);
      G.sfx.attackWind && G.sfx.attackWind(b.pos.clone().setY((b.pos.y || 0) + 3), true); begin(b, a);
    }
    let t = now - a.ts;
    if (a.ph === 0) {
      if (live(b, a)) a.at = AIR.chest();
      a.my = a.my === undefined ? a.at.y : a.my + (a.at.y - a.my) * Math.min(1, dt * 3);   // (the middle of their bobbing up and down on the pack)
      sp.pose(b, a, c01(t / a.W), dt);
      if (t < a.W) return false;
      const bob = Math.abs(a.my - a.at.y) < 0.9; if (bob) a.at.y = a.my;
      a.ph = 1; a.ts = now; t = 0; a.from = sp.from(b, a);
      if (a.from.distanceTo(a.at) < (sp.min || (sp.shot ? 3.4 : 0))) { AIR.drop(a.mark); return true; }   // (too near for the blow to be seen coming)
      // (the further off, the longer on its way; and where they will be by then)
      const far = Math.max(0, a.from.distanceTo(a.at) - 14) * 0.008, H = Math.max(AIR.HOLD, (sp.tip ? sp.ht || Q.tip : sp.hs || Q.shot) + far);
      if (live(b, a)) { const y = a.at.y; a.at = AIR.lead(H, LEAD[a.i % 3]); if (bob) a.at.y = y; }
      a.end = AIR.wayTo(a.from, a.at, sp.past || 0);
      const L = Math.max(0.5, a.from.distanceTo(a.at)); a.L = L; a.H = H;
      a.T = a.H * Math.max(0.3, a.from.distanceTo(a.end) / L);   // (past them, or as far as a wall)
      AIR.lock(a.mark, a.at, a.H, a.from); if (sp.loosed) sp.loosed(b, a);
    }
    if (a.ph === 1) {
      const k = c01(t / a.T), p = sp.strike(b, a, k, dt);
      if (p && (!sp.tip || k >= 1)) {
        const pp = p.clone(), q = a.pp || pp; a.pp = pp;
        b.each(a.tk, a.i, { h: false }, () => { if (!a.tk.h && AIR.nearLine(q, pp) < sp.r * Q.r && AIR.open(pp, AIR.chest())) { a.tk.h = true; b.hurtPlayer(AIR.most(sp.dmg * (sp.pow || 1), b.dmgScale), sp.src || 'melee', pp.clone()); if (sp.struck) sp.struck(b, a); } });
      }
      if (k < 1) return false;
      a.ph = 2; a.ts = now; t = 0; a.pp = null; if (sp.land) sp.land(b, a);
    }
    const R = (sp.rest || 0.6) * Q.rest, k = c01(t / R); sp.back(b, a, k, dt);
    if (k < 1) return false;
    if (++a.i < a.n && AIR.room(WIND(sp, a) + 0.4) && AIR.up() && (!sp.ok || sp.ok(b, AIR.up(), AIR.chest()))) { begin(b, a); return false; }
    return true;
  }
  const tidy = (b) => { const a = b._air; b._air = null; if (!a) return; if (a.ph === 0) AIR.drop(a.mark); if (a.sp.off) a.sp.off(b, a); };
  const shot = (b, a, o) => AIR.shoot(b.main || b.parts[0], a.from, a.at, a.H, Object.assign({ dmg: AIR.most(a.sp.dmg * (a.sp.pow || 1), b.dmgScale) * b.dmgScale }, o));
  AIR.bossShot = shot;

  // may it strike at them now? (one guardian of a fight at a time)
  // (top: how high its own body gets; over that, hi: another for the same guardian)
  const pick = (b) => { const sp = REG[b.airId]; return sp.hi && AIR.chest().y > sp.top ? sp.hi : sp; };
  const gapOf = (b, sp) => (typeof sp.gap === 'function' ? sp.gap(b) : sp.gap) || AIR.GAP.boss;
  const mayIt = function (b, sp) {
    if (b.dead || b.state === 'intro' || (BS.list || []).some((q) => q && q !== b && !q.dead && q.act && q.act.airB)) return false;
    const s = AIR.can(b, null, gapOf(b, sp)); if (!s || s.h > FAR || !AIR.room(1.3)) return false;
    const c = AIR.chest(); if (hd(c, b.pos) > (sp.reach || 30)) return false;
    return AIR.open(sp.eye ? sp.eye(b) : fpos(b, 3.2), c) && (!sp.ok || !!sp.ok(b, s, c));
  };
  // whose turn it is to be looked at by a guardian that could strike into the air now: the nearest of those up there, or null (a shared game: host.js)
  AIR.bossSees = function (b, where) {
    const sp = REG[b.airId]; if (!sp || b.dead || b.state !== 'fight' || !AIR.rested(b, gapOf(b, sp))) return null;
    let r = null, bd = sp.reach || 30; for (const s of AIR.allUp()) { const p = s.h <= FAR && where(s.id), d = p ? hd(p, b.pos) : 1e9; if (d < bd) { bd = d; r = s.id; } } return r;
  };
  AIR.bossMay = mayIt; AIR.bossPick = pick;
  AIR.bossAct = (b) => { const sp = pick(b), id = sp === REG[b.airId] ? 'airB' : 'airH'; return { t: 0, step: 0, id, k: id, name: id, airB: 1, sp }; };
  // what each is called, for the line of what felled you (blame.js)
  AIR.bossNames = (id) => { const sp = REG[id], n = (o) => o.hint.split(' — ')[0]; return sp ? Object.assign({ airB: n(sp) }, sp.hi ? { airH: n(sp.hi) } : {}) : {}; };
  // (none of the big moves that wait for one another, multiboss.js: it keeps its own turn, mayIt above. Taken for one it was called off as it began)
  // (put outermost as a guardian starts: some of their own files wrap isBig too, and later than this is read)
  const spare = () => { const big0 = BS.isBig; if (!big0 || big0._air) return; BS.isBig = function (b, m) { return m && m.airB ? false : big0.apply(this, arguments); }; BS.isBig._air = true; };
  const bs0 = BS.start;
  BS.start = function (id) {
    const b = bs0.apply(this, arguments), sp = b && REG[id]; spare();
    if (sp && !b.airId) {
      { const pt = b.phaseText; b.phaseText = function () { const q = this.act; return q && q.airB ? '⚠ ' + q.sp.hint : pt.apply(this, arguments); }; }   // (the line under its bar)
      b.airId = id; b.a_airB = b.a_airH = function (a) { return run(this, a); };
      const ch = b.choose; b.choose = function () { if (mayIt(this, pick(this))) { this.act = AIR.bossAct(this); return; } return ch.apply(this, arguments); };
    }
    return b;
  };
  const bu0 = BS.update;
  BS.update = function () { const b = BS.active, r = bu0.apply(this, arguments); if (b && b._air && (b.act !== b._air || b.dead)) tidy(b); return r; };
  { const bc0 = BS.clear; BS.clear = function () { for (const b of [BS.active, ...(BS.list || [])]) if (b && b._air) tidy(b); return bc0.apply(this, arguments); }; }

  // ------------------------------------------------ the blows
  const snd = (n, ...v) => { if (G.sfx[n]) G.sfx[n](...v); };
  const puff = (p, col, n) => G.fx.dust(p.clone(), UP, col, n || 8);
  const dragged = () => { P().addShake(0.45); };
  const drawn = () => { P().addShake(0.3); };
  const bez = (a, m, b, k) => a.clone().multiplyScalar((1 - k) * (1 - k)).addScaledVector(m, 2 * k * (1 - k)).addScaledVector(b, k * k);
  const ballistic = (a, b, k, h) => { const p = a.clone().lerp(b, k); p.y += 4 * h * k * (1 - k); return p; };

  // 棺担ぎ: the coffin unhooked, whirled over the head on its chain and let go up at them; whoever it strikes is dragged down with it
  REG.fb_grave = {
    hint: '棺の投げ上げ — 切り返せ', dmg: 32, r: 1.5, wind: 1.3, again: 1.0, rest: 1.05,
    from: (b) => { b.root.updateMatrixWorld(true); return b.J.cof.getWorldPosition(V()); }, mouth: (b) => fpos(b, 5),
    pose(b, a, k, dt) {
      const s = b.ps, t = k * a.W; b.face(P().pos, dt, 3);
      if (!a.i && t < 0.5) { b.unhook(a, t, s); b.pr = 9; return; }
      const u = a.i ? t : t - 0.5, r = c01(u / 0.3), sw = u * 10.5 + 1.25; a.sw = sw;
      Object.assign(s, { cm: 1, cx: Math.sin(sw) * 1.15, cy: lerp(1.2, 2.45, r), cz: Math.cos(sw) * 1.15, crx: PI / 2, cry: sw, pit: -0.12 * r, roll: -0.1, hp: -0.35 * r, lm: 2, lx2: Math.sin(sw) * 0.3, ly2: lerp(1.5, 2.0, r), lz2: Math.cos(sw) * 0.3, lf: 0.28, rf: -0.28 });
      b.pr = 18; if (!a.ch) { a.ch = true; snd('chain', 0.6, 0.7); } if (Math.floor(sw / PI / 2) !== a.wh) { a.wh = Math.floor(sw / PI / 2); G.sfx.whoosh(0.55, 0.6); }
    },
    loosed(b) { G.sfx.whoosh(1, 0.55); snd('chain', 0.9, 1.1); b.cofR = b.cofR || V(); },
    hang(b, hz) { Object.assign(b.ps, { cm: 2, pit: 0.1, yaw: 0.3, hp: -0.3, lm: 2, lx2: 0.15, ly2: 1.9, lz2: 0.5 + hz, lf: 0.32, rf: -0.3 }); b.pr = 16; },
    strike(b, a, k) { this.hang(b, 0); b.cofW = (b.cofW || V()).copy(a.from).lerp(a.end, k); b.cofR.set(PI / 2 + k * 4, yawTo(b, a.at), k * 1.5); return b.cofW; },
    struck: dragged,
    land(b, a) { a.turn = b.cofW.clone(); snd('chain', 1, 0.8); if (a.tk.h) snd('breakObj', a.turn, 'wood'); },
    back(b, a, k) {
      const t = k * 1.05, h = b.handW().clone();
      if (t < 0.75) { this.hang(b, -0.4 * seg(t, 0, 0.4)); const q = sm(t / 0.75); b.cofW.copy(ballistic(a.turn, h, q, 0.6)); b.cofR.set(PI / 2 + 4 * (1 - q), yawTo(b, a.at), 1.5 * (1 - q)); return; }
      if (!a.held || a.held !== a.i + 1) { a.held = a.i + 1; Object.assign(b.pc, { cx: 0.32, cy: 0.62, cz: 0.6, crx: PI / 2, cry: 0.3, crz: 0 }); snd('chain', 0.5, 0.6); }
      Object.assign(b.ps, { cm: 1, cx: 0.42, cy: 0.75, cz: 0.4, crx: 0.4, cry: 0.3, crz: 0, lm: 2, lx2: 0.3, ly2: 1.6, lz2: 0.2 }); b.pr = 9;
    },
  };

  // 首無しの騎将: a javelin taken from the saddle, the body leant far back, thrown up; three of them, four from the second stage on
  REG.fb_battlefield = {
    hint: '投げ槍 — 切り返せ', dmg: 18, r: 0.95, wind: 0.85, again: 0.7, rest: 0.25, shot: true,
    from: (b) => b.tipW(V(), 0.8), mouth: (b) => fpos(b, 4),
    arm(b, a, kr, kt) {
      const el = upTo(fpos(b, b.horseOn ? 4 : 2.6), a.at);
      b.J.jav.visible = kt < 1; b.J.lance.visible = false;
      Object.assign(b.ps, { yaw: 0.25 * kt - 0.35 * kr * (1 - kt), pit: lerp(-0.34 * kr, 0.05, kt), roll: -0.12, gx: lerp(-0.3, -0.16, kt), gy: lerp(lerp(1.3, 1.72, kr), 1.95, kt), gz: lerp(lerp(0.1, -0.45, kr), 0.45, kt), ry: 0, re: lerp(0.3, el, kr) }); b.pr = kt > 0 ? 24 : 10;
    },
    pose(b, a, k, dt) { b.face(P().pos, dt, 4); this.arm(b, a, seg(k, 0.1, 0.6), 0); },
    loosed(b, a) { shot(b, a, { kind: 'spear', radius: 0.45 }); G.sfx.whoosh(0.9, 0.8); },
    strike(b, a, k) { this.arm(b, a, 1, c01(k / 0.35)); return null; },
    back(b, a, k) { this.arm(b, a, 1 - k, 1 - k * 0.999); b.J.jav.visible = false; },
    off(b) { b.J.jav.visible = false; },
  };

  // 狩りの城伯: the hawk loosed from the fist; it hangs on spread wings at their own height, a few metres off, then stoops straight through them
  REG.fb_castle = {
    hint: '鷹 — 切り返せ', dmg: 18, r: 1.15, wind: 1.35, again: 0.95, rest: 0.4, past: 3,
    perch(b, a) {   // (where it hangs: toward him from them, turned aside a little each time, in the clear)
      const c = a.at || AIR.chest(), y = Math.atan2(b.pos.x - c.x, b.pos.z - c.z) + [0.5, -0.7, 0.9, -0.3][a.i % 4];
      for (const [h, r] of [[2.2, 6.5], [0.4, 6], [-1.5, 5.5]]) { const q = V(c.x + Math.sin(y) * r, c.y + h, c.z + Math.cos(y) * r); if (AIR.open(c, q)) return q; }
      return c.clone().lerp(fpos(b, 4), 0.5);
    },
    mouth(b, a) { return this.perch(b, a); },
    from: (b) => b.hawkW.clone(),
    pose(b, a, k, dt) {
      const s = b.ps, t = k * a.W, up = a.i ? 0 : 0.5; b.face(P().pos, dt, 2.5); b.hawkHome = false;
      Object.assign(s, { lm: 2, lx2: 0.34, ly2: lerp(1.3, 2.2, a.i ? 1 : seg(t, 0.25, 0.55)), lz2: 0.55, hp: -0.25 }); b.pr = 10;
      if (t < up) { if (t > 0.15 && b.hm === 0) b.hm = 1; b.hawkF = seg(t, 0.15, up); return; }
      if (b.hm !== 2) { b.root.updateMatrixWorld(true); b.J.fist.getWorldPosition(b.hawkW); b.hm = 2; snd('monster', b.hawkW, 'screech', 0.3, 1.8); }
      if (a.fi !== a.i) { a.fi = a.i; a.hf = b.hawkW.clone(); }
      const q = this.perch(b, a), e = sm(c01((t - up) / Math.max(0.3, a.W - up - 0.25))); b.hawkW.copy(a.hf).lerp(q, e); b.hawkW.y += Math.sin(e * PI) * 1.2;
      b.hawkF = 1; b.hawkR = Math.sin(t * 5) * 0.2; b.hawkP = lerp(-0.45, -0.1, e); b.hawkY = e > 0.7 ? Math.atan2(a.at.x - b.hawkW.x, a.at.z - b.hawkW.z) : Math.atan2(q.x - a.hf.x, q.z - a.hf.z);
    },
    loosed(b, a) { snd('monster', a.from, 'screech', 0.35, 2.0); G.sfx.whoosh(0.8, 0.9); },
    strike(b, a, k) { const s = b.ps; Object.assign(s, { lm: 2, lx2: 0.2, ly2: 1.9, lz2: 0.8, hp: -0.25 }); b.hawkW.copy(a.from).lerp(a.end, k); b.hawkY = Math.atan2(a.at.x - a.from.x, a.at.z - a.from.z); b.hawkP = -upTo(a.from, a.at); b.hawkR = 0; b.hawkF = 0.15; return b.hawkW; },
    struck() { G.fx.sparks(AIR.chest(), null, 6, 0xd8c8a8, 3); drawn(); },
    land(b, a) { a.turn = b.hawkW.clone(); },
    back(b, a, k) { b.hawkF = 1; b.hawkP = -0.5; b.hawkR = 0.6 * Math.sin(k * PI); b.hawkW.copy(a.turn); b.hawkW.y += k * 1.2; },
    off(b) { if (b.hm === 2) b.hawkHome = true; else if (b.hm === 1) b.hm = 0; },
  };

  // 晩鐘の鐘撞き: the bell swung round low, then slung up on its chain; whoever it strikes is pulled down with it, and it is hauled in
  REG.fb_dusk = {
    hint: '鐘の投げ上げ — 切り返せ', dmg: 28, r: 1.7, wind: 1.2, again: 1.0, rest: 1.0,
    from: (b) => { b.root.updateMatrixWorld(true); return b.J.bell.getWorldPosition(V()); }, mouth: (b) => fpos(b, 4.5),
    pose(b, a, k, dt) {
      const t = k * a.W, r = seg(t, 0, 0.35), th = t * 9.5; b.face(P().pos, dt, 3);
      Object.assign(b.ps, { pit: lerp(0.34, -0.15, r), hp: -0.3 * r, hy: -0.12, bx: lerp(-1.05, Math.sin(th) * 1.25 - 0.1, r), by: lerp(1.0, 1.7 + Math.cos(th) * 0.9, r), bz: lerp(0.55, Math.cos(th) * 1.25, r), tg: r, bt: 0, lm: 0, lf: 0.32, rf: -0.32 }); b.pr = 40;
      if (Math.floor(th / PI / 2) !== a.wh) { a.wh = Math.floor(th / PI / 2); G.sfx.whoosh(0.6, 0.5); }
    },
    loosed(b, a) { G.sfx.whoosh(1, 0.5); a.half = V(0, 1.25, 0); },
    hold2(b, k) { Object.assign(b.ps, { pit: lerp(-0.1, 0.2, k), hp: -0.35, hy: -0.15, hz: 0.1, tg: 1, lm: 0, lf: 0.4, rf: -0.4 }); b.pr = 14; },
    strike(b, a, k) { this.hold2(b, k); b.bW = (b.bW || V()).copy(a.from).lerp(a.end.clone().add(a.half), k); return b.bW.clone().sub(a.half); },
    struck() { dragged(); snd('ordeal', 'bell', AIR.chest(), 0.8); },
    land(b, a) { a.turn = b.bW.clone(); snd('chain', 0.9, 0.7); },
    back(b, a, k) { if (k >= 1) { b.relBW(); return; } Object.assign(b.ps, { pit: -0.05, hz: -0.12, hy: -0.12, lm: 1, tg: 0.8, lf: 0.36, rf: -0.4, hp: -0.1 }); b.pr = 10; b.bW.copy(ballistic(a.turn, b.restW(V()), sm(k), 0.5)); },
    off(b) { if (b.bW) b.relBW(); },
  };

  // 門破りの巨兵: the ram's head driven under a block of the floor, and the block heaved up at them over the shoulder
  REG.fb_gate = {
    hint: '大岩 — 切り返せ', dmg: 18, r: 1.15, wind: 1.15, again: 0.95, rest: 0.35, shot: true,
    from: (b) => b.headW(), mouth: (b) => fpos(b, 3.5),
    pose(b, a, k, dt) {
      b.face(P().pos, dt, 3); const k1 = seg(k, 0, 0.5), k2 = seg(k, 0.55, 1);
      Object.assign(b.ps, { pit: lerp(0.14, 0.75, k1) - 0.3 * k2, hy: -0.24 * k1, hp: -0.3 - 0.25 * k2, gx: -0.2, gy: lerp(1.12, 0.92, k1) + 0.22 * k2, gz: 0.2, ry: 0.1, re: lerp(-0.1, -0.8, k1) + 0.45 * k2, lf: 0.34, rf: -0.28 }); b.pr = 9;
      if (k > 0.45 && a.dug !== a.i) { a.dug = a.i; const p = b.headW().setY((b.pos.y || 0) + 0.25); puff(p, 0x6a5a48, 12); G.fx.debris(p, (G.world.mats && G.world.mats.rock) || b.M.iron, 6, 0.25, 4); snd('breakObj', p, 'stone'); }
    },
    loosed(b, a) { a.from = fpos(b, 4.6).addScaledVector(b.fwd(), 0.9); shot(b, a, { kind: 'boulder', radius: 0.62, swell: 1.35 }); G.sfx.whoosh(0.9, 0.5); puff(a.from, 0x6a5a48, 8); },
    strike(b, a, k) { const e = c01(k / 0.3); Object.assign(b.ps, { pit: lerp(0.45, -0.3, e), hy: -0.04, hp: -0.4, gx: -0.1, gy: lerp(1.14, 1.95, e), gz: lerp(0.2, 0.05, e), ry: 0.05, re: lerp(-0.35, 1.25, e), lf: 0.36, rf: -0.22 }); b.pr = 28; return null; },
    back(b, a, k) { Object.assign(b.ps, { pit: -0.3 * (1 - k) + 0.14 * k, gy: lerp(1.95, 1.3, k), re: lerp(1.25, 0.2, k), lf: 0.3, rf: -0.2 }); b.pr = 9; },
  };

  // 畑守りの案山子: down on its long legs, then up under them with the pitchfork held overhead
  REG.fb_hamlet = {
    hint: '跳び突き — 切り返せ', dmg: 28, r: 1.6, wind: 0.95, again: 0.9, rest: 1.0, reach: 16, tip: true, top: 13,
    spot(b, c) {   // (the floor it goes up from: as near beneath them as there is floor)
      const w = G.world, d = V(b.pos.x - c.x, 0, b.pos.z - c.z), L = d.length() || 1; d.divideScalar(L);
      for (let o = 1.3; o <= 4; o += 0.9) { const x = c.x + d.x * Math.min(o, L), z = c.z + d.z * Math.min(o, L), f = w.floorBelow(x, (b.pos.y || 0) + 1, z); if (f > -0.6 && f < 0.6 && (!w.boxFree || w.boxFree(x - 0.7, f + 0.4, z - 0.7, x + 0.7, f + 3.6, z + 0.7))) return V(x, 0, z); }
      return null;
    },
    ok(b, s, c) { const q = this.spot(b, c); return q && hd(q, c) < 4 && AIR.roof(fpos(b, 4), 12) > c.y + 1; },
    from: (b) => fpos(b, 4.2),
    pose(b, a, k, dt) {
      b.face(P().pos, dt, 7); const e = seg(k, 0, 0.7), sh = k > 0.7 ? Math.sin(k * 70) * 0.02 : 0;
      Object.assign(b.ps, { hy: -0.62 * e, pit: 0.35 * e + sh, hp: -0.55 * e, lf: 0.4, rf: -0.3, lx: 0.24 * e, rx: -0.24 * e, fx: 0.25, fy: lerp(1.0, 1.25, e), fz: 0.3, fre: lerp(1.25, 1.35, e), fry: 0, sx: -0.65, sy: 0.9, sz: -0.3, sre: 0.4, sry: -1.5 }); b.pr = 8;
    },
    loosed(b, a) {
      a.o = b.pos.clone(); const q = this.spot(b, a.at); a.q = q && hd(q, a.at) < 4 ? q : a.o.clone();
      { const y = (b.pos.y || 0) + 2, e = AIR.wayTo(V(a.o.x, y, a.o.z), V(a.q.x, y, a.q.z), 0), L = hd(a.o, a.q), g = hd(a.o, e); if (g < L - 0.1) a.q = a.o.clone().lerp(a.q, Math.max(0, g - 1.2) / L); }   // (a wall in the way: as far as that)
      a.h = Math.max(0, a.at.y - 1 - (b.pos.y || 0) - 3.1);
      a.h = Math.min(a.h, 10, Math.max(0, AIR.roof(fpos(b, 3.6), 14) - (b.pos.y || 0) - 4.6), Math.max(0, AIR.roof(V(a.q.x, 3.6, a.q.z), 14) - 4.6)); puff(b.pos.clone().setY((b.pos.y || 0) + 0.2), 0x6a5a40, 12); G.sfx.whoosh(0.8, 0.8); snd('monster', b.pos, 'screech', 0.3, 0.8);
    },
    up: (b) => Object.assign(b.ps, { hy: 0, pit: -0.15, hp: -0.6, lf: -0.1, rf: -0.35, fx: 0.12, fy: 2.15, fz: 0.35, fre: 1.4, fry: 0, sx: -0.7, sy: 1.0, sre: 0.2, sry: -1.6 }),
    strike(b, a, k) { b.pos.x = lerp(a.o.x, a.q.x, k); b.pos.z = lerp(a.o.z, a.q.z, k); b.yOff = a.h * (1 - (1 - k) * (1 - k)); this.up(b); b.pr = 18; const d = V(a.at.x - b.pos.x, 0, a.at.z - b.pos.z), h = (b.pos.y || 0) + b.yOff; if (d.length() > 3) d.setLength(3); d.add(V(b.pos.x, Math.min(a.at.y, h + 5.2), b.pos.z)); return AIR.open(fpos(b, b.yOff + 3), d) ? d : fpos(b, b.yOff + 3); },
    struck: dragged,
    land(b, a) { a.h1 = b.yOff; G.sfx.whoosh(1, 1.1); },
    back(b, a, k) {
      const t = k * 1.0, f = 0.45; if (t < f) { b.yOff = a.h1 * (1 - (t / f) * (t / f)); this.up(b); b.ps.fy = 1.8; b.pr = 9; return; }
      b.yOff = 0; if (a.down !== a.i) { a.down = a.i; puff(b.pos.clone().setY((b.pos.y || 0) + 0.2), 0x6a5a40, 16); snd('impact', b.pos.clone(), 'wood'); P().addShake(0.3); }
      Object.assign(b.ps, { hy: -0.5 * (1 - seg(t, 0.6, 1)), pit: 0.5, hp: -0.2, lf: 0.4, rf: -0.3, lx: 0.2, rx: -0.2, fx: 0.3, fy: 1.1, fz: 0.3, fre: 0.9 }); b.pr = 10;
    },
    off(b) { b.yOff = 0; },
  };

  // (out of its leap's reach: the scythe wound right round behind it, and sent up spinning)
  REG.fb_hamlet.hi = {
    hint: '大鎌 — 切り返せ', dmg: 28, r: 1.15, wind: 1.15, again: 0.9, rest: 0.6, shot: true, from: (b) => fpos(b, 4.6).addScaledVector(b.fwd(), 0.8), mouth: (b) => fpos(b, 4.6),
    pose(b, a, k, dt) { const e = seg(k, 0, 0.75); b.face(P().pos, dt, 5); Object.assign(b.ps, { hy: -0.3 * e, pit: -0.2 * e, yaw: -0.6 * e, hp: -0.5 * e, lf: 0.35, rf: -0.3, sx: -0.6, sy: lerp(1.1, 1.5, e), sz: lerp(0.14, -0.35, e), sry: -2.1 * e, sre: lerp(1.15, 0.5, e), fx: 0.5, fy: 1.1, fz: 0.2, fre: 1.2 }); b.pr = 8; },
    loosed(b, a) { shot(b, a, { kind: 'sickle', radius: 0.55, swell: 2 }); G.sfx.whoosh(1, 0.7); },
    strike(b, a, k) { const e = c01(k / 0.3); Object.assign(b.ps, { hy: 0, pit: 0.1, yaw: lerp(-0.6, 0.5, e), hp: -0.5, sx: lerp(-0.6, -0.1, e), sy: 1.9, sz: lerp(-0.35, 0.5, e), sry: lerp(-2.1, 0.3, e), sre: 1.0, lf: 0.35, rf: -0.3 }); b.pr = 28; return null; },
    back(b, a, k) { Object.assign(b.ps, { yaw: 0.5 * (1 - k), hp: -0.3 * (1 - k) }); b.pr = 7; },
  };

  // 納骨壁の大百足: reared up high with its jaws wide, then the whole fore-body thrown up at them, and shut
  REG.fb_catacombs = {
    hint: '噛みつき — 切り返せ', dmg: 26, r: 1.75, wind: 1.1, again: 0.85, rest: 0.75, reach: 15, tip: true, gap: 5,
    head: (b) => V(b.pos.x, b.hy, b.pos.z), from(b) { return this.head(b); }, eye: (b) => V(b.pos.x, Math.max(1.5, b.hy), b.pos.z),
    ok: (b, s, c) => b.hy > 0 && AIR.roof(V(b.pos.x, 2, b.pos.z), 14) > 9,
    pose(b, a, k, dt) {
      const e = seg(k, 0, 0.75); if (a.pi !== a.i) { a.pi = a.i; a.y0 = b.hy; snd('monster', b.pos.clone(), 'roar', 0.4, 1.0); }
      const dx = b.pos.x - a.at.x, dz = b.pos.z - a.at.z, L = Math.hypot(dx, dz) || 1, go = L > 9 ? -9 : L < 5 ? 5 : 0;   // (coils nearer, or back)
      if (go) b.headTo(b.pos.x + dx / L * go * dt * (L > 9 ? 1 : 1), b.pos.z + dz / L * go * dt);
      b.face(P().pos, dt, 5); b.hy = lerp(a.y0, 7.2, e) + Math.sin(k * 40) * 0.05 * e; b.hpit = -0.65 * e; b.jaw = e; b.gait += dt * 8;
    },
    loosed(b, a) { a.y1 = b.hy; a.p1 = b.pos.clone(); G.sfx.whoosh(0.9, 0.7); },
    strike(b, a, k) {
      const e = k * k * (1.6 - 0.6 * k), dx = a.end.x - a.p1.x, dz = a.end.z - a.p1.z, L = Math.hypot(dx, dz) || 1, q = Math.max(0, L - 1.2) / L;
      b.headTo(a.p1.x + dx * q * e, a.p1.z + dz * q * e); b.hy = lerp(a.y1, Math.min(a.end.y, a.at.y), e); b.hpit = -upTo(V(a.p1.x, a.y1, a.p1.z), a.at) * 0.8; b.jaw = k > 0.85 ? 0.1 : 1; b.gait += 0.2;
      const h = this.head(b), f = V(a.at.x - h.x, 0, a.at.z - h.z); if (f.length() > 1.3) f.setLength(1.3); return h.add(f);
    },
    struck: dragged,
    land(b, a) { a.y2 = b.hy; a.p2 = b.pos.clone(); snd('bones', this.head(b), 0.8); b.bones && b.bones(this.head(b), 5); },
    back(b, a, k) { const e = sm(k), last = a.i + 1 >= a.n || !AIR.up(); b.headTo(lerp(a.p2.x, lerp(a.p1.x, a.p2.x, 0.3), e), lerp(a.p2.z, lerp(a.p1.z, a.p2.z, 0.3), e)); b.hy = lerp(a.y2, last ? 1.95 : 4.5, e); b.hpit = lerp(-0.5, 0.1, e); b.jaw = 0.2; },
  };

  // 水葬の大蛸: an arm drawn up out of the water over its own head and brought down across them; too far for the arm, it flings a ball of water
  REG.fb_flooded = {
    hint: '足の叩き落とし — 切り返せ', dmg: 22, r: 1.5, wind: 1.0, again: 0.85, rest: 0.45,
    ok: (b) => b.freeArms().length > 0 && !b.under,
    root: (b, a) => b.armRoot(a.arm, V()),
    from: (b, a) => a.arm.P[14].clone(), mouth(b, a) { if (!a.arm || a.arm.dead) { if (a.arm && a.arm.busy === a) a.arm.busy = null; a.arm = b.pickArm(P().pos); if (a.arm) a.arm.busy = a; } return a.arm ? this.root(b, a).add(V(0, 8, 0)) : fpos(b, 6); },
    pose(b, a, k, dt) {
      b.face(P().pos, dt, 2); if (!a.arm) return; const R = this.root(b, a), d = V(a.at.x - R.x, 0, a.at.z - R.z), L = d.length() || 1; d.divideScalar(L); a.dir = d; a.far = R.distanceTo(a.at) > 11.5;
      const e = seg(k, 0, 0.6), sway = Math.sin(k * 9) * 0.3;
      b.setCtl(a.arm, R.clone().add(V(0, 4 + e, 0)).addScaledVector(d, -1), R.clone().addScaledVector(d, -2.5).setY(8 + 2 * e), R.clone().addScaledVector(d, -0.5 + sway).setY(10 + 2.4 * e), 0.12, 0.3, 7, 1.6); b.lean = -0.18 * e;
      if (a.sp1 !== a.i) { a.sp1 = a.i; G.Water && G.Water.splash(R.clone().setY(b.wy), 1.2, { column: true }); snd('monster', R.clone().setY(1), 'groan', 0.4, 0.9); }
    },
    loosed(b, a) { G.sfx.whoosh(1, 0.6); if (a.far) { const p = shot(b, a, { kind: 'waterorb', radius: 0.55, swell: 1.5 }); void p; } },
    strike(b, a, k) {
      b.lean = 0.14 * k; if (!a.arm) return null; const R = this.root(b, a), e = k * k, d = a.dir;
      const tip = a.far ? R.clone().addScaledVector(d, lerp(-0.5, 9, e)).setY(lerp(12, 7, e)) : bez(R.clone().addScaledVector(d, -0.5).setY(12.4), a.at.clone().setY(Math.max(12, a.at.y + 3)), a.at.clone().addScaledVector(d, 0.8).setY(a.at.y - 0.3), e);
      b.setCtl(a.arm, R.clone().add(V(0, 4, 0)).addScaledVector(d, 1), R.clone().lerp(tip, 0.6).setY(Math.max(R.y + 4, tip.y + 1.5 * (1 - e))), tip, 0, 0, 30, 0.15);
      return a.far || k < 0.55 ? null : tip;
    },
    struck: dragged,
    land(b, a) { if (!a.far) G.fx.sparks(a.at.clone(), null, 8, 0xbfe8e0, 4); },
    back(b, a, k) { b.lean = 0.1 * (1 - k); if (!a.arm) return; const R = this.root(b, a), d = a.dir; b.setCtl(a.arm, R.clone().add(V(0, 3, 0)).addScaledVector(d, 1), R.clone().addScaledVector(d, 4).setY(lerp(5, 6, k)), R.clone().addScaledVector(d, lerp(7, 2, k)).setY(lerp(3, 7, k)), 0.05, 0, 9, 0.5); },
    off(b, a) { if (a.arm && a.arm.busy === a) a.arm.busy = null; b.lean = 0; },
  };

  // 鉱滓の王: a fist sunk in its own melt and swung up over the shoulder: a gob of it, white-hot
  REG.fb_foundry = {
    hint: '溶鉄の投げ上げ — 切り返せ', dmg: 22, r: 1.25, wind: 1.1, again: 0.8, rest: 0.35, shot: true, col: 0xff6a20,
    from: (b, a) => b.arms[a.i % 2].fist.getWorldPosition(V()), mouth: (b) => fpos(b, 6),
    pose(b, a, k, dt) {
      b.face(P().pos, dt, 2.5); const i = a.i % 2, sd = i ? 1 : -1, e = seg(k, 0, 0.4), u = seg(k, 0.45, 0.95);
      b.armSet(i, 1, lerp(lerp(-1.2, 0.35, e), -2.75, u), sd * 0.35, lerp(0.1, -0.25, u), 9); b.bodyTilt = lerp(0.12 * e, -0.22, u); b.squat = 0.35 * e * (1 - u); b.jawT = 0.6;
      if (k > 0.42 && a.dip !== a.i) { a.dip = a.i; const p = b.arms[i].fist.getWorldPosition(V()); G.fx.sparks(p, UP, 18, 0xffa040, 6); snd('monster', b.pos, 'gurgle', 0.6, 0.9); }
      if (k > 0.5 && Math.random() < dt * 30) G.fx.sparks(b.arms[i].fist.getWorldPosition(V()), null, 2, 0xffb050, 2);
    },
    loosed(b, a) { shot(b, a, { kind: 'bigfire', radius: 0.75, elem: 'fire' }); G.sfx.whoosh(0.9, 0.6); G.fx.sparks(a.from, null, 12, 0xffb050, 6); },
    strike(b, a, k) { const e = c01(k / 0.3), i = a.i % 2, sd = i ? 1 : -1; b.armSet(i, 1, lerp(-2.75, -1.5, e), sd * lerp(0.35, -0.1, e), 0.05, 40); b.bodyTilt = lerp(-0.22, 0.1, e); b.jawT = 1; return null; },
    back(b, a, k) { b.bodyTilt = 0.1 * (1 - k); b.squat = 0; },
    off(b) { b.squat = 0; b.bodyTilt = 0; for (const i of [0, 1]) b.armSet(i, 0, 0, 0, 0, 4); },
  };

  // 万年氷の古象: it rears with the trunk straight up, ice closing on the trunk's end, and whips a spear of it up at them
  REG.fb_frozen = {
    hint: '氷槍 — 切り返せ', dmg: 19, r: 0.95, wind: 1.1, again: 0.85, rest: 0.35, shot: true, col: 0x8ad8ff,
    from: (b) => b.tipW(V()), mouth: (b) => fpos(b, 6),
    more: (b) => { const c = AIR.chest(); return c.y - (b.pos.y || 0) > 13.5 ? 0 : Math.max(0, Math.min(2, (5.6 - hd(b.pos, c)) / 2.6 - 0.9)); },   // (right over it: as much longer as it takes to get out from under them)
    pose(b, a, k, dt) {
      const L = hd(b.pos, a.at), f = b.fwd(), dx = L > 0.6 ? (b.pos.x - a.at.x) / L : -f.x, dz = L > 0.6 ? (b.pos.z - a.at.z) / L : -f.z; b.mv = 0;
      if (L < 7 && a.at.y - (b.pos.y || 0) < 13.5) { b.groundMove(dx, dz, 2.6, dt, b.S.radius); b.mv = 0.7; b.walk -= dt * 2.6 * 0.68 / 2.4; }   // (a few steps back from them: room for the ice to fly)
      b.face(P().pos, dt, 2.6); const e = seg(k, 0, 0.7);
      Object.assign(b.ps, { bh: 0.45 * e, bz: -0.3 * e, bp: -0.3 * e, nk: lerp(0.18, -0.35, e), hp: lerp(0.12, -0.5, e), tb: lerp(-0.12, -2.5, e), tc: lerp(0.95, -1.3, e) + Math.sin(k * 30) * 0.06 * e, jaw: 0.4 * e, ear: 0.9 * e, hfz: -0.3 * e, ffz: 0.15 * e }); b.pr = 6;
      if (k > 0.3 && Math.random() < dt * 30) G.fx.sparks(b.tipW(V()), null, 2, 0xe0f4ff, 2); if (k > 0.35 && a.ic !== a.i) { a.ic = a.i; snd('ice', b.tipW(V())); }
    },
    loosed(b, a) { shot(b, a, { kind: 'icespear', radius: 0.6, swell: 3.4 }); G.sfx.whoosh(0.9, 0.9); G.fx.sparks(a.from, null, 10, 0xe0f4ff, 5); },
    strike(b, a, k) { const e = c01(k / 0.3); Object.assign(b.ps, { bh: lerp(0.45, 0.1, e), bp: lerp(-0.3, 0, e), nk: lerp(-0.35, 0.1, e), hp: lerp(-0.5, -0.1, e), tb: lerp(-2.5, -1.3, e), tc: lerp(-1.3, 0.1, e), jaw: 0.3, ear: 0.5, ffz: 0.2 }); b.pr = 34; return null; },
    back(b, a, k) { Object.assign(b.ps, { tb: lerp(-1.3, -0.5, k), tc: lerp(0.1, 0.8, k), ear: 0.3 }); b.pr = 7; },
  };

  // 鉱脈の女王: the wing-cases thrown open and the fore-body lifted, the crystals on its back alight; three go up in one sheaf
  REG.fb_mine = {
    hint: '結晶 — 切り返せ', dmg: 10, r: 1.15, wind: 1.0, again: 0.75, rest: 0.3, shot: true, col: 0xb080ff, ok: (b) => !(b.hy < 0),
    from: (b, a) => b.J.ely[a.i % 2].x.localToWorld(V(a.i % 2 ? -0.75 : 0.75, 1.9, -1.6)), mouth: (b) => fpos(b, 3.5),
    pose(b, a, k, dt) {
      b.face(P().pos, dt, 2.6); const e = seg(k, 0, 0.6);
      Object.assign(b.ps, { by: 0.35 * e, bz: -0.35 * e, bp: -0.42 * e, ely: 0.55 * e, hp: -0.35 * e, ant: -0.6 * e, jaw: 0.5 * e, gl: 1 + 3 * e, fr: 0.8 * e, ap: -0.1 * e }); b.pr = 7;
      if (Math.random() < dt * 24) G.fx.sparks(this.from(b, a), null, 2, 0xc8a8ff, 2); if (a.cm !== a.i) { a.cm = a.i; snd('chime', b.pos); }
    },
    loosed(b, a) {
      const d = a.at.clone().sub(a.from).normalize(), sd = V(-d.z, 0, d.x).normalize(), at = a.at;
      for (const j of [-1, 0, 1]) { a.at = at.clone().addScaledVector(sd, j * 0.3).add(V(0, j ? 0.1 : -0.25, 0)); shot(b, a, { kind: 'icespear', radius: 0.35, pos: a.from.clone().addScaledVector(sd, j * 0.7) }); } a.at = at;
      snd('ice', a.from); G.fx.sparks(a.from, null, 14, 0xc8a8ff, 5);
    },
    strike(b, a, k) { const e = c01(k / 0.25); Object.assign(b.ps, { by: lerp(0.35, 0, e), bp: lerp(-0.42, -0.1, e), ely: lerp(0.55, 0.8, e), hp: -0.3, jaw: 0.6, gl: lerp(4, 1, e), fr: 0.4 }); b.pr = 26; return null; },
    back(b, a, k) { Object.assign(b.ps, { ely: 0.5 * (1 - k), bp: -0.1 * (1 - k) }); b.pr = 8; },
  };

  // 一号機: the crane swung back and the hook cast up on its cable; whoever it strikes is pulled down with it, and it is wound in
  REG.fb_plant = {
    hint: '鉤の投げ上げ — 切り返せ', dmg: 45, r: 1.35, wind: 1.2, again: 1.0, rest: 0.95,
    ok: (b) => b.hookMode === 'hang', from: (b) => b.hookP.clone().setY(b.hookP.y - 1.2), mouth: (b) => fpos(b, 8),
    pose(b, a, k, dt) {
      const T = b.T, e = seg(k, 0, 0.65), w = seg(k, 0.7, 1); b.face(P().pos, dt, 2.6);
      T.crouch = 0.5 * e; T.lean = -0.14 * e; T.twist = -0.5 * e; T.cY = lerp(-0.3, -1.1, e); T.cP = lerp(-0.8, -0.35, e) - 0.3 * w; T.cE = lerp(-0.5, -0.9, e); T.hookL = lerp(1.6, 2.6, e); T.headP = -0.35 * e; T.aP = -0.6 * e; T.jaw = 0.6 * e;
      if (!a.cs && k > 0.1) { a.cs = true; snd('chain', 0.8, 0.7); }
    },
    loosed(b, a) { b.hookMode = 'pin'; b.hookPin.copy(b.hookP); a.h0 = b.hookP.clone(); snd('chain', 1, 1.1); G.sfx.whoosh(1, 0.6); },
    arm(b, k) { const T = b.T; T.crouch = 0.15; T.lean = 0.12 * k; T.twist = lerp(-0.5, 0.25, k); T.cY = lerp(-1.1, 0.1, k); T.cP = lerp(-0.65, -1.15, k); T.cE = lerp(-0.9, -0.2, k); T.headP = -0.35; T.aP = -0.4; T.jaw = 0.5; },
    strike(b, a, k) { this.arm(b, c01(k / 0.35)); b.hookPin.copy(a.h0).lerp(a.end.clone().setY(a.end.y + 1.2), k); if (Math.random() < 0.4) G.fx.sparks(b.hookPin.clone(), null, 2, 0xffd8a8, 3); return b.hookPin.clone().setY(b.hookPin.y - 1.2); },
    struck() { dragged(); snd('impact', AIR.chest(), 'metal'); },
    land(b, a) { a.turn = b.hookPin.clone(); snd('chain', 0.8, 0.8); },
    back(b, a, k) { this.arm(b, 1 - 0.3 * k); const tip = b.J.crane.tip.getWorldPosition(V()); tip.y -= 2; b.hookPin.copy(ballistic(a.turn, tip, sm(k), 0.3)); if (k >= 1) b.hookMode = 'hang'; },
    off(b) { if (b.hookMode === 'pin') b.hookMode = 'hang'; },
  };

  // 天秤の主: the great spear drawn back past the ear and its light hurled up off the point, the wings thrown wide
  REG.fb_sanctum = {
    hint: '光の槍 — 切り返せ', gap: 5, dmg: 28, r: 1.05, wind: 1.15, again: 0.9, rest: 0.5, shot: true, col: 0xffe0a0,
    from: (b) => b.spearTip(), mouth: (b) => fpos(b, 8), eye: (b) => fpos(b, 6), ok: (b, s, c) => fpos(b, 8).distanceTo(c) > 4.9,
    base(b) { const T = b.T; T.twist = 0; T.roll = 0; T.beat = 0; T.headY = 0; return T; },
    pose(b, a, k, dt) {
      const T = this.base(b), e = seg(k, 0, 0.75), L = hd(b.pos, a.at) || 1; b.face(a.at, dt, 3);
      if (L < 8.5) b.stepMove((b.pos.x - a.at.x) / L, (b.pos.z - a.at.z) / L, 3.6, dt);   // (back from them: the spear's point goes 3.8 m out before it)
      T.crouch = 0.03 + 0.1 * e; T.lean = lerp(0.03, -0.22, e); T.twist = -0.5 * e; T.headP = -0.4 * e; T.wF = lerp(0.45, 0.1, e); T.wU = 0.7 * e;
      T.rh[0] = lerp(-0.27, -0.28, e); T.rh[1] = lerp(0.2, 0.62, e); T.rh[2] = lerp(0.2, -0.28, e); b.aimDir(a.at.clone(), T.rd); T.rp[0] = -0.9; T.rp[1] = 0.2; T.rp[2] = -0.6; T.lh[0] = 0.3; T.lh[1] = lerp(0.16, 0.55, e); T.lh[2] = lerp(0.24, 0.42, e);
      if (Math.random() < dt * 24) G.fx.sparks(b.spearTip(), null, 2, b.J.v.glow, 4); if (a.cm !== a.i) { a.cm = a.i; snd('lanceCharge', a.W); }
    },
    loosed(b, a) { shot(b, a, { kind: 'spear', radius: 0.5, swell: 2.2 }); snd('shing'); G.sfx.whoosh(1, 1.3); G.fx.sparks(a.from, null, 16, b.J.v.glow, 8); },
    strike(b, a, k) { const T = this.base(b), e = sm(c01(k / 0.35)); T.crouch = 0.12; T.lean = lerp(-0.22, 0.15, e); T.twist = lerp(-0.5, 0.35, e); T.headP = -0.3; T.wF = lerp(0.1, 0.6, e); T.wU = lerp(0.7, 0.1, e); T.rh[0] = lerp(-0.28, -0.1, e); T.rh[1] = lerp(0.62, 0.72, e); T.rh[2] = lerp(-0.28, 0.5, e); b.aimDir(a.at.clone(), T.rd); return null; },
    back(b, a, k) { const T = this.base(b); T.lean = 0.15 * (1 - k); T.twist = 0.35 * (1 - k); T.rh[0] = lerp(-0.1, -0.27, k); T.rh[1] = lerp(0.72, 0.2, k); T.rh[2] = lerp(0.5, 0.2, k); T.rd[0] = 0.02; T.rd[1] = 1; T.rd[2] = 0.06; },
  };

  // 逆さ吊りの主: it drops or climbs to their own height, hangs there with its wings folding, and goes level through them
  REG.fb_shaft = {
    hint: '水平突進 — 切り返せ', dmg: 30, r: 1.45, min: 4.5, wind: 1.05, again: 0.9, rest: 0.6, past: 1.2, eye: (b) => V(b.pos.x, b.alt, b.pos.z),
    // (the second from wherever the first has left it: it draws off as it winds up, and under min it is let go)
    ok: (b, s, c) => b.airborne() && (b._air || hd(b.pos, c) > 5) && b.clearTo(c.x, c.z, b.alt, c.y),
    from: (b) => V(b.pos.x, b.alt, b.pos.z),
    pose(b, a, k, dt) {
      const e = seg(k, 0.25, 1), d = hd(b.pos, a.at); b.face(a.at, dt, 6); b.altTo(Math.max(2, a.at.y), 5, dt);
      if (d < 9) b.flyTo(b.pos.x * 2 - a.at.x, b.pos.z * 2 - a.at.z, 9, dt);
      Object.assign(b.ps, { bp: -0.15 - 0.25 * e, lift: 0.5 + 0.4 * e, flap: 1 - 0.5 * e, fold: 0.25 * e, jaw: 0.8 * e, hp: 0.15 }); b.fr = 11; if (a.sc !== a.i) { a.sc = a.i; snd('monster', this.from(b), 'screech', 0.6, 0.9); }
    },
    loosed(b, a) {   // (no further than it can fly: never into a pillar or out of the hall)
      const d = a.end.clone().sub(a.from), L = d.length() || 1; d.divideScalar(L); let g = 0; for (let q = 0.5; q <= L; q += 0.5) { const p = a.from.clone().addScaledVector(d, q); if (!b.inHall(p.x, p.z, 2) || !b.free(p.x, Math.max(1.6, p.y), p.z, 0.9)) break; g = q; }
      a.end.copy(a.from).addScaledVector(d, g); a.T = a.H * Math.max(0.25, g / a.L); G.sfx.whoosh(1, 0.6);
    },
    strike(b, a, k) { const p = a.from.clone().lerp(a.end, k); b.pos.x = p.x; b.pos.z = p.z; b.alt = p.y; Object.assign(b.ps, { bp: 0.45, fold: 0.6, flap: 0, lift: 0.25, jaw: 0.9, hp: -0.2 }); b.pr = 14; return p; },
    struck() { dragged(); },
    back(b, a, k, dt) { Object.assign(b.ps, { bp: -0.3, flap: 1, lift: 0.4 }); b.fr = 10; b.altTo(b.flyCap(), 1.5, dt); },
  };

  // 間借り人: one arm drawn right back behind it, then paid out, wire and all, straight up at them
  REG.fb_backroom = {
    hint: '伸びる腕 — 切り返せ', gap: 5, dmg: 27, r: 1.1, wind: 1.0, again: 0.8, rest: 0.5, eye: (b) => fpos(b, 6.5),
    sd: (a) => (a.i % 2 ? 1 : -1), key: (a) => (a.i % 2 ? 'r' : 'l'), from(b, a) { return b.J.arm[this.key(a)].hand.getWorldPosition(V()); }, mouth: (b) => fpos(b, 7),
    pose(b, a, k, dt) {
      const T = b.T, e = seg(k, 0, 0.6), s = this.sd(a), sh = Math.sin(k * 60) * 0.06 * e; b.face(P().pos, dt, 4); b.kk = 12; T.my = lerp(7.3, 6.4, e); T.mp = -0.25 * e; T.mw = s * 0.55 * e; T.mr = -s * 0.15 * e; T.hp = -0.4 * e;
      b.put(this.key(a), s * lerp(3.6, 2.7, e) + sh, lerp(2.4, 5.6, e), lerp(1.0, -3.4, e), lerp(0.4, 2.0, e), s * 2.2, 0.7, 0.5, 0); if (a.cm !== a.i) { a.cm = a.i; snd('brTaut', fpos(b, 6), a.W); }
    },
    loosed(b, a) {
      const k = this.key(a), A = b.J.arm[k]; b.e0.copy(A.el.position); a.h0 = A.hand.position.clone(); b.lash = { air: a, k: 0, sd: k, t: 0, q: 0 }; G.sfx.whoosh(0.6, 1.2);
      if (!b._airLash) { b._airLash = true; const dl = b.drawLash, ul = b.updLash; b.updLash = function () { return this.lash && this.lash.air ? undefined : ul.apply(this, arguments); };
        b.drawLash = function () { const l = this.lash; if (!l || !l.air) return dl.apply(this, arguments); const O = this.O, o = this.Ob, e = this.toRoot(l.air.end, V()), h = l.air.h0; O.l = O.r = null; o.w.copy(h).lerp(e, l.q); o.e.copy(this.e0).lerp(h.clone().lerp(e, 0.45), Math.min(1, l.q * 1.6)); o.d.copy(e).sub(o.e).normalize(); o.g = 1 + 0.8 * l.q; O[l.sd] = o; return O; }; }
    },
    strike(b, a, k) { const T = b.T, s = this.sd(a); T.mw = -s * 0.4; T.mz = 0.7; T.mp = -0.3; T.my = 7.4; T.hp = -0.4; b.kk = 28; if (b.lash) b.lash.q = k; return a.from.clone().lerp(a.end, k); },
    struck: dragged, land(b, a) { snd('brSnap', a.end, 1); },
    back(b, a, k) { const s = this.sd(a), T = b.T; T.my = 7.2; T.mp = -0.1; b.kk = 10; b.put(this.key(a), s * 3.4, 3, 1.6, 0.5, 0, 0.3, 0.5, 0.1); if (b.lash && b.lash.air) b.lash.q = 1 - sm(k); if (k >= 1) b.lash = null; },
    off(b) { if (b.lash && b.lash.air) b.lash = null; },
  };

  // 禁書庫の司書: she glides beneath them, and comes up off the floor with both long arms, to shut her hands on them
  REG.fb_library = {
    hint: '掴み上げ — 切り返せ', dmg: 26, r: 1.5, wind: 1.15, rest: 1.0, reach: 15, tip: true, top: 14.5, eye: (b) => fpos(b, 6),
    ok: (b, s, c) => AIR.roof(fpos(b, 7), 12) > c.y - 1, sh: (b) => fpos(b, 5.8 + (b.jumpY || 0)), from(b) { return this.sh(b); },
    nearer(b, to, sp, dt) { const dx = to.x - b.pos.x, dz = to.z - b.pos.z, L = Math.hypot(dx, dz); if (L < 2.6) return; const st = Math.min(L - 2.5, sp * dt), x0 = b.pos.x, z0 = b.pos.z; b.groundMove(dx / L, dz / L, 1, st, 1.2); if (!b.floorUnder(b.pos.x, b.pos.z, 1.2)) { b.pos.x = x0; b.pos.z = z0; } },
    hands(b, y, z, x, c) { b.put('l', -x, y, z, 2.7, 0.2, c, 0.9, 0.9); b.put('r', x, y, z, 2.7, -0.2, c, 0.9, 0.9); b.T.ro = 0; b.T.nt = 0; },
    pose(b, a, k, dt) {
      const e = seg(k, 0, 0.7), T = b.T; b.face(P().pos, dt, 4); this.nearer(b, a.at, 8.5 * (k < 0.85 ? 1 : 0), dt); T.py = 3.75 - 0.75 * e; T.cp = 0.17 + 0.25 * e; T.hp = 0.16 - 0.75 * e; this.hands(b, lerp(1.5, 0.9, e), lerp(0.75, 1.3, e), lerp(1.9, 1.5, e), 0.1); b.kk = 9; b.look.light = 1 + e;
      if (!a.cm) { a.cm = 1; snd('lbWail', fpos(b, 6), 0.8); }
    },
    loosed(b, a) { a.o = b.pos.clone(); a.h = Math.min(6.5, Math.max(0, a.at.y - 5.9 - 4.1)); G.sfx.whoosh(0.9, 0.8); b.scraps && b.scraps(fpos(b, 2), 10, 6); },
    strike(b, a, k, dt) {
      const e = 1 - (1 - k) * (1 - k); this.nearer(b, a.at, 9, dt); b.jumpY = a.h * e; const r = b.toRoot(a.at, V()), y = r.y - b.jumpY; b.T.py = 3.9; b.T.cp = -0.1; b.T.hp = -0.6; b.kk = 30; this.hands(b, y, r.z, lerp(1.7, 0.35, seg(k, 0.6, 1)), k > 0.85 ? 1 : 0.1);
      const s = this.sh(b), d = a.at.clone().sub(s), L = d.length(); const o = s.clone(); s.addScaledVector(d, Math.min(1, 5.1 / L)); return AIR.open(o, s) ? s : o;
    },
    struck: dragged, land(b, a) { a.h1 = b.jumpY; snd('lbBlade', a.at); b.scraps && b.scraps(a.at, 8, 4); },
    back(b, a, k) { const e = sm(k); b.jumpY = a.h1 * (1 - e); b.T.py = 3.75; b.T.hp = 0.1; b.kk = 8; this.hands(b, lerp(7, 1.8, e), lerp(2, 1, e), lerp(0.6, 1.9, e), lerp(1, 0.2, e)); },
    off(b) { b.jumpY = 0; },
  };

  // (too high for her hands: the catalogue thrown open, and a row of its leaves let go up at them)
  REG.fb_library.hi = {
    hint: 'ページの刃 — 切り返せ', dmg: 26, r: 1.2, wind: 1.1, again: 0.8, rest: 0.45, past: 2, eye: (b) => fpos(b, 6), from: (b) => b.partW(b.J.che, 0, -0.4, 1.3), mouth: (b) => fpos(b, 5.3),
    pose(b, a, k, dt) { const e = seg(k, 0, 0.6), T = b.T; b.face(P().pos, dt, 4); b.look.open = 0.36 + 0.64 * e; b.look.light = 1.1 + 1.4 * e; T.cp = 0.17 - 0.6 * e; T.hp = -0.45 * e; T.pz = -0.25 * e; b.put('l', lerp(-1.9, -1.2, e), lerp(2, 4.8, e), lerp(0.8, 1.6, e), 1.9, 0.5, 0.35, 0.6, 0.1); b.put('r', lerp(1.9, 1.2, e), lerp(3, 4.8, e), lerp(1, 1.6, e), 1.9, -0.5, 0.35, 0.6, 0.1); b.kk = 10; if (!a.cm) { a.cm = 1; snd('lbRustle', fpos(b, 5), a.W); } },
    loosed(b, a) {
      a.s = b.shots.find((q) => !q.on) || b.shots[0]; a.s.on = 0; a.q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), a.at.clone().sub(a.from).normalize()); G.sfx.whoosh(0.7, 1.2); snd('lbBlade', a.from); b.scraps && b.scraps(a.from, 10, 7);
      if (!b._airLeaf) { b._airLeaf = true; const us = b.updShots; b.updShots = function () { us.apply(this, arguments); const l = this.airLeaf; if (l) { l.s.n.visible = true; this.setRootNode(l.s.n, l.p, l.q); l.s.n.scale.setScalar(1.15); } }; }
    },
    strike(b, a, k) { const T = b.T, e = c01(k / 0.25); T.cp = lerp(-0.43, -0.1, e); T.hp = -0.5; b.put('l', lerp(-1.2, -3.4, e), 4.6, 2.2, 1.7, -0.6, 0.02, 1.2, 0.3); b.put('r', lerp(1.2, 3.4, e), 4.7, 2.2, 1.7, 0.6, 0.02, 1.2, 0.3); b.kk = 26; const p = a.from.clone().lerp(a.end, k); b.airLeaf = { s: a.s, p, q: a.q }; return p; },
    land(b, a) { b.airLeaf = null; if (a.s) { a.s.on = 0; a.s.n.visible = false; } b.scraps && b.scraps(a.end, 7, 4); }, back(b) { b.kk = 8; },
    off(b, a) { b.airLeaf = null; if (a.s) a.s.n.visible = false; },
  };

  // 迷子係: the signboard let down behind it, a step beneath them, and the board swung up overhand, off its feet where they are higher
  REG.fb_mall = {
    hint: '看板の振り上げ — 切り返せ', dmg: 25, r: 1.6, wind: 1.1, again: 0.85, rest: 0.75, reach: 15, tip: true, eye: (b) => fpos(b, 6),
    ok: (b, s, c) => AIR.roof(fpos(b, 7), 12) > c.y, from: (b) => b.handW.r.clone(), mouth: (b) => fpos(b, 6),
    nearer(b, to, sp, dt) { const dx = to.x - b.pos.x, dz = to.z - b.pos.z, L = Math.hypot(dx, dz); if (L > 3.6) b.stepMove(dx / L, dz / L, Math.min(sp, (L - 3.5) / Math.max(dt, 1e-3)), dt); },
    pose(b, a, k, dt) {
      const T = b.T, e = seg(k, 0, 0.7); b.face(P().pos, dt, 4); if (k < 0.8) this.nearer(b, a.at, 8.5, dt); T.rx = lerp(-2.3, -1.9, e); T.ry = lerp(0.6, 0.1, e); T.rz = lerp(1, -1.3, e); T.sa = lerp(-0.3, 0, e); T.sp = lerp(1.42, 3.5, e); T.sr = 0; T.crouch = 0.9 * e; T.lean = 0.2 * e; T.twist = -0.4 * e; T.hp = -0.45 * e; T.sq = 0.1 * e; T.lx = 2.5; T.ly = 2.4; T.kh = 11;
      if (a.cm !== a.i) { a.cm = a.i; snd('maSqueak', fpos(b, 6), 0.6); }
    },
    loosed(b, a) { a.h = Math.min(5, Math.max(0, a.at.y - 9.8)); if (a.h > 0.2) { b.air = 1; for (const q of b.feet) q.lift = 1; } G.sfx.whoosh(1, 0.6); },
    strike(b, a, k, dt) {
      const T = b.T, e = k * k * (3 - 2 * k), h = b.handW.r; this.nearer(b, a.at, 6, dt); b.jumpY = a.h * (1 - (1 - k) * (1 - k)); T.kh = 36; T.k = 20; T.rx = lerp(-1.9, -0.6, e); T.ry = lerp(0.1, 4.2, e); T.rz = lerp(-1.3, 1.5, e); const el = upTo(h, a.at);
      T.sa = 0; T.sp = lerp(3.5, el, seg(k, 0.15, 0.95)); T.crouch = 0; T.lean = -0.12; T.twist = 0.3 * e; T.hp = -0.4; T.sq = -0.1; const d = a.at.clone().sub(h), L = d.length(); const q = h.clone().addScaledVector(d, Math.min(1, 4.6 / L)); return AIR.open(fpos(b, 6), q) ? q : h.clone();
    },
    struck: dragged, land(b, a) { a.h1 = b.jumpY; snd(a.tk.h ? 'impact' : 'maSqueak', a.at, a.tk.h ? 'metal' : 0.4); b.sqv += 3; },
    back(b, a, k) { const T = b.T, e = sm(k); b.jumpY = a.h1 * (1 - e * e); T.sp = lerp(0.9, 1.4, e); T.ry = lerp(4.0, 0.8, e); T.rx = lerp(-0.8, -2.3, e); T.rz = lerp(1.5, 1, e); T.hp = -0.2; T.kh = 9; if (k >= 1) this.off(b); },
    off(b) { b.jumpY = 0; if (b.feet.some((q) => q.lift)) { for (const q of b.feet) q.lift = 0; b.placeFeet(); b.sqv += 4; } b.air = 0; },
  };

  // 当直長: a pressure bottle taken off its rack, the arm drawn back, and the bottle flung straight up at them; it bursts where it arrives
  REG.fb_station = {
    hint: 'ボンベ — 切り返せ', dmg: 36, r: 1.8, wind: 1.15, again: 1.05, rest: 0.6, tip: true, src: 'explosion', eye: (b) => fpos(b, 5),
    ok: (b) => b.cans.some((q) => q.mode === 'rack' && !(q.back > 0)), can(b, a) { if (!a.c) { a.c = b.cans.find((q) => q.mode === 'rack' && !(q.back > 0)); if (a.c) { a.c.mode = 'held'; a.c.grip = 0; a.arm = b.nArms() > 2 ? 3 : 1; a.c.arm = a.arm; } } return a.c; },
    from: (b, a) => (a.c ? a.c.p.clone() : fpos(b, 6)), mouth: (b) => fpos(b, 6),
    pose(b, a, k, dt) {
      const c = this.can(b, a), T = b.T; b.face(P().pos, dt, 2.6); T.sh = 0.8; if (!c) return; const i = a.arm;
      if (k < 0.35) { c.p.setFromMatrixPosition(c.n.matrixWorld); b.armTo(i, c.p.clone().setY(c.p.y - 0.2), -0.3, 0.9, -0.3, 12, -0.2); return; }
      if (!c.grip) { c.grip = 1; if (G.sfx.mech) G.sfx.mech('boltBack', 0, 1.0); } const e = seg(k, 0.35, 0.9); b.arm(i, 2.6 + 1.4 * e, 3.4 + 2.6 * e, 2.4 - 4.2 * e, 0.2, 0.3, -0.9, 1, 0.4, 0.2, 11); T.twist = 0.4 * e; T.pitch = -0.35 * e;
    },
    loosed(b, a) { if (a.c) { a.c.mode = 'airB'; a.c.grip = 0; } G.sfx.whoosh(1, 1.1); },
    strike(b, a, k) { const T = b.T, c = a.c; b.arm(a.arm || 1, 1.4, 6.8, 5.5, 0, 0.8, 0.6, 1, 0.5, 0, 28); T.twist = -0.3; T.pitch = -0.4; if (!c) return null; c.p.copy(a.from).lerp(a.end, k); c.n.rotation.x += 0.3; c.n.rotation.z += 0.16; G.fx.smoke(c.p.clone(), 1, 0.35, 0xdfe6ea, 0.2, 0.5); return c.p; },
    land(b, a) { const c = a.c; if (!c) return; const q = c.p.clone(); G.fx.explosion(q, 1.6, 0xffb070, { decal: false }); G.fx.smoke(q, 10, 1.3, 0xe0e6ea, 1.0, 1.4); G.fx.debris(q, b.J.M.bottle, 6, 0.25, 8); G.sfx.explosion(q, 1.0); b.canBack(c); a.c = null; },
    back(b, a, k) { b.T.pitch = -0.3 * (1 - k); if (k > 0.4) b.restArm(a.arm || 1); },
    off(b, a) { if (a.c) { if (a.c.mode === 'airB') b.canBack(a.c); else if (a.c.mode === 'held') { a.c.mode = 'rack'; a.c.grip = 0; } a.c = null; } b.restArm(a.arm || 1); },
  };

  // 柱渡りの大蜥蜴: the throat blown up, the head thrown back, and the stones in its crop coughed up at them one by one
  // 枯れ角の大鹿: the antlers driven into the ground under a stone, and the stone tossed up at them with a throw of the head
  REG.fb_jukai = {
    hint: '石の跳ね上げ — 切り返せ', dmg: 25, r: 1.1, wind: 1.15, again: 0.9, rest: 0.55, shot: true, eye: (b) => fpos(b, 5),
    from(b) { const p = b.partW(b.J.head, 0, 2.6, 0.5); p.y = Math.max(p.y, (b.pos.y || 0) + 1); return p; }, mouth: (b) => fpos(b, 1.2).addScaledVector(b.fwd(), 5),
    more: (b) => { const c = AIR.chest(); return c.y - (b.pos.y || 0) > 15 ? 0 : Math.max(0, Math.min(1.4, (8.5 - hd(b.pos, c)) / 3.4 - 0.9)); },   // (right over it: as much longer as it takes to step back)
    pose(b, a, k, dt) {
      const L = hd(b.pos, a.at), f = b.fwd().clone(), e = seg(k, 0, 0.6), sh = k > 0.6 ? Math.sin(k * 60) : 0;
      if (L < 8.5 && a.at.y - (b.pos.y || 0) < 15 && k < 0.8) b.stepMove(L > 0.6 ? (b.pos.x - a.at.x) / L : -f.x, L > 0.6 ? (b.pos.z - a.at.z) / L : -f.z, 3.4, dt);
      b.face(P().pos, dt, 2.6); b.T.ny = 0; b.bowed(e); b.T.hz = -0.35 * e; b.T.pitch += 0.05 * e; b.T.nr = sh * 0.07; b.T.n1 += sh * 0.03; b.kP = 9;
      if (k > 0.45 && Math.random() < dt * 22) puff(this.from(b).setY((b.pos.y || 0) + 0.2), 0x5a5444, 3); if (k > 0.5 && a.gr !== a.i) { a.gr = a.i; snd('stoneGrind', fpos(b, 0.5).addScaledVector(f, 5), 0.9); }
      if (!a.cm) { a.cm = 1; snd('monster', fpos(b, 4), 'growl', 0.5, 1); }
    },
    loosed(b, a) { shot(b, a, { kind: 'rock', radius: 0.8, swell: 3.1 }); puff(a.from, 0x5a5444, 14); snd('breakObj', a.from.clone(), 'wood'); snd('impact', a.from.clone(), 'stone'); G.sfx.whoosh(1, 0.7); },
    tossed(b, e) { Object.assign(b.T, { n1: -0.98 - 0.22 * e, hp: 1.02 - 0.35 * e, pitch: -0.2 * e, hy: 0.25 * e, hz: 0.15 * e, ear: e, jaw: 0.5 * e, ny: 0 }); },
    strike(b, a, k) { this.tossed(b, 1); b.kP = 26; return null; },
    back(b, a, k) { this.tossed(b, 1 - sm(k)); b.kP = 8; },
  };
  REG.fb_pillars = {
    hint: '石吐き — 切り返せ', gap: (b) => (AIR.chest().y - b.bp.y > 11 ? 4 : 5),   // (lower down its tongue reaches them as well)
     dmg: 27, r: 1.0, wind: 1.1, again: 0.75, rest: 0.3, shot: true, eye: (b) => b.J.head.localToWorld(V(0, 0.2, 1.2)),
    from: (b) => { const p = b.J.head.localToWorld(V(0, -0.05, 1.5)), f = G.world.floorBelow(p.x, p.y + 3, p.z); if (f > -50 && p.y < f + 0.9) p.y = f + 0.9; return p; },   // (never out of the floor: its head is low as it draws in)
    more: (b) => { const c = AIR.chest(), L = hd(b.bp, c); return b.mode !== 'floor' || L < 2.5 || c.y - b.bp.y > 10.5 ? 0 : Math.max(0, Math.min(1.2, (8.8 - L) / 2.4 - 0.9)); },
    away(b, a, dt) {   // (on the floor, too near: back from them, as far as there is floor)
      const L = hd(b.bp, a.at) || 1, dx = (b.bp.x - a.at.x) / L, dz = (b.bp.z - a.at.z) / L, x0 = b.bp.x, z0 = b.bp.z; if (a.bk !== a.i) { a.bk = a.i; a.go = L > 2.5 && a.at.y - b.bp.y < 10.5; }
      if (L > 8.8 || !a.go) return;
      b.pos.set(x0, 0, z0); b.groundMove(dx, dz, 5, dt, 1.6); if (!b.floorOK(b.pos.x + dx * 1.5, b.pos.z + dz * 1.5, 1.2)) b.pos.set(x0, 0, z0); b.bp.set(b.pos.x, b.floorY(b.pos.x, b.pos.z) ?? 0, b.pos.z);
    },
    pose(b, a, k, dt) { const e = seg(k, 0, 0.8); b.lookAt.copy(a.at); b.pz.sac = e; b.pz.rear = b.mode === 'floor' ? 0.7 * e : 0; b.pz.mouth = seg(k, 0.5, 1) * 0.7; if (b.mode === 'floor') { b.turnTo(P().pos, dt, 3); this.away(b, a, dt); } if (!a.cm) { a.cm = 1; snd('monster', b.bp.clone().setY(2), 'groan', 0.8, 0.8); } },
    loosed(b, a) { shot(b, a, { kind: 'rock', radius: 0.75, swell: 2.9 }); snd('monster', a.from, 'hiss', 0.8, 0.8); puff(a.from, 0x7a7268, 6); },
    strike(b, a, k) { b.lookAt.copy(a.at); b.pz.mouth = 1; b.pz.sac = 1 - k; b.pz.rear = b.mode === 'floor' ? 0.5 : 0; b.J.head.rotation.x -= 0.2 * (1 - k); return null; },
    back(b, a, k) { b.lookAt.copy(a.at); b.pz.mouth = 1 - k; b.pz.rear = b.mode === 'floor' ? 0.5 * (1 - k) : 0; },
  };

  // ------------------------------------------------ how hard each is to get out of, as measured on one who keeps turning (docs: about six in ten strike), and
  // how much it takes: hs / ht: s from the aim to the blow (thrown / the body itself), row: how many one after another, pow: times its own number
  const TUNE = {
    fb_grave: { hs: 0.42, row: 10, pow: 1.2 }, fb_battlefield: { hs: 0.38, row: 12, pow: 1.2 }, fb_castle: { hs: 0.4, row: 11, pow: 1.2 }, fb_dusk: { hs: 0.48, row: 3 }, fb_gate: { hs: 0.39 },
    fb_hamlet: { ht: 0.36, row: 10, pow: 1.2 }, fb_catacombs: { ht: 0.37, row: 4 }, fb_flooded: { row: 6, pow: 1.1 }, fb_foundry: { row: 12, pow: 1.2 }, fb_frozen: { hs: 0.36, row: 5 }, fb_mine: { hs: 0.41, row: 10, pow: 1.2 },
    fb_plant: { row: 6 }, fb_sanctum: { hs: 0.36, row: 6 }, fb_shaft: { hs: 0.47, ht: 0.47, row: 4 }, fb_backroom: { hs: 0.36, row: 3 }, fb_library: { ht: 0.34, row: 6 }, fb_mall: { ht: 0.36, row: 4 }, fb_station: { ht: 0.35, row: 12, pow: 1.2 },
    fb_jukai: { hs: 0.38, row: 5 }, fb_pillars: { hs: 0.39, ht: 0.39, row: 3, pow: 0.9 },
  };
  for (const k in TUNE) if (REG[k]) { Object.assign(REG[k], TUNE[k]); if (REG[k].hi) Object.assign(REG[k].hi, TUNE[k], { ht: undefined }); }
})();
