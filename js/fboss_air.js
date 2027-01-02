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
  // plain: a thing thrown by hand: no mark about them, what is seen of it is the body, the thing in the hand and the thing as it comes.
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
    if (!sp.plain) a.mark = AIR.aim(null, { from: a.from, T: a.W, r: sp.r * Q.r, col: sp.col });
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
      if (a.quit) { AIR.drop(a.mark); return true; }   // (it can't be done from where they stand)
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
      if (!sp.plain) AIR.lock(a.mark, a.at, a.H, a.from); if (sp.loosed) sp.loosed(b, a);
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
  const tidy = (b) => { const a = b._air; b._air = null; if (!a) return; if (a.ph === 0 || (a.ph === 1 && !a.sp.shot)) AIR.drop(a.mark); if (a.sp.off) a.sp.off(b, a); };
  const shot = (b, a, o) => AIR.shoot(b.main || b.parts[0], a.from, a.at, a.H, Object.assign({ dmg: AIR.most(a.sp.dmg * (a.sp.pow || 1), b.dmgScale) * b.dmgScale }, o));
  AIR.bossShot = shot;

  // may it strike at them now? (one guardian of a fight at a time)
  // (top: how high its own body gets; over that, hi: another for the same guardian)
  // (which(b): for one with more than these, the name of the one for now: 'B' itself, else one of its ways)
  const pick = (b) => { const sp = REG[b.airId]; if (sp.which) { const k = sp.which(b); return k === 'B' ? sp : sp.ways[k]; } return sp.hi && AIR.chest().y > sp.top ? sp.hi : sp; };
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
  AIR.bossAct = (b) => { const sp = pick(b), id = sp === REG[b.airId] ? 'airB' : 'air' + (sp.way || 'H'); return { t: 0, step: 0, id, k: id, name: id, airB: 1, sp }; };
  // what each is called, for the line of what felled you (blame.js)
  AIR.bossNames = (id) => { const sp = REG[id], n = (o) => o.hint.split(' — ')[0]; return sp ? Object.assign({ airB: n(sp) }, sp.hi ? { airH: n(sp.hi) } : {}, ...Object.keys(sp.ways || {}).map((k) => ({ ['air' + k]: n(sp.ways[k]) }))) : {}; };
  // (none of the big moves that wait for one another, multiboss.js: it keeps its own turn, mayIt above. Taken for one it was called off as it began)
  // (put outermost as a guardian starts: some of their own files wrap isBig too, and later than this is read)
  const spare = () => { const big0 = BS.isBig; if (!big0 || big0._air) return; BS.isBig = function (b, m) { return m && m.airB ? false : big0.apply(this, arguments); }; BS.isBig._air = true; };
  const bs0 = BS.start;
  BS.start = function (id) {
    const b = bs0.apply(this, arguments), sp = b && REG[id]; spare();
    if (sp && !b.airId) {
      { const pt = b.phaseText; b.phaseText = function () { const q = this.act; return q && q.airB ? '⚠ ' + q.sp.hint : pt.apply(this, arguments); }; }   // (the line under its bar)
      b.airId = id; b.a_airB = b.a_airH = function (a) { return run(this, a); }; for (const k in sp.ways) b['a_air' + k] = b.a_airB;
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

  // 嵐の巨人: all of it by hand. R: one of the lumps that go round it, hooked on the end of the pole, hung back behind it and slung over the shoulder; L: three roof
  // tiles off the wind, fanned out at its other fist, flung across it. What flies is its own (fboss_twister.js toss), to the first wall behind them.
  REG.fb_twister = {
    hint: '瓦礫の投げつけ — 切り返せ', dmg: 27, r: 1, plain: true, shot: true, reach: 30, min: 4, wind: 1.25, again: 1.35, rest: 0.7, hs: 0.5, row: 9, LUMP: 0.95, TILE: 0.5, G: 12,
    eye: (b) => V(b.pos.x, 6, b.pos.z), ok: (b) => b.state === 'fight',
    // (which of the two this time: never the same three times on end)
    mouth(b, a) {
      const n = b.airN || (b.airN = { k: 'L', n: 0 }), c = b.spare(), t = b.shards.filter((q) => !q.on).length >= 3, same = n.n >= 2, k = !t || (c && (same ? n.k === 'L' : Math.random() < 0.55)) ? 'R' : 'L';
      n.n = k === n.k ? n.n + 1 : 1; n.k = k; a.kd = k; a.c = null; a.tiles = []; return b.handEnd(k === 'R' ? 1 : 0);
    },
    from: (b, a) => b.handEnd(a.kd === 'R' ? 1 : 0),
    // e: gathered behind it, th: brought over (0 - 1), af: on past
    body(b, a, e0, e, th, af, el) {
      const T = b.T, R = a.kd === 'R', m = R ? 1 : -1, s = Math.sin(el), c = Math.cos(el); b.kP = th > 0 ? 26 : 9;
      T.twist = m * (lerp(-0.6 * e, 0.4 + 0.25 * af, th)); T.pitch = lerp(0.1 * e0 - 0.24 * e, 0.22 + 0.16 * af - 0.15 * s, th); T.H += lerp(-0.25 * e0 + 0.7 * e, 0.3 - 0.9 * af, th); T.roll = m * lerp(0.1 * e, -0.06, th); T.hp = -0.35 * s; T.loose = 1 + 0.5 * e;
      if (R) {
        const q = (i, A, B, C, D) => lerp(lerp(lerp(A, B, e0), C, e), D, th), x = q(0, -5.1, -5.9, -3.8, -0.9 + 3 * af), y = q(0, 1, 1.5, 11.6, 7.6 + 6.5 * s - (5 + 5 * s) * af), z = q(0, 5.6, 5.4, -5.4, 2 + 6.6 * c + 1 * af);
        b.arm(1, x, y, z, lerp(-0.12, 0.25 * af, th), lerp(lerp(-0.72, 0.72, e), s + 0.25 - 1.3 * af, th), lerp(lerp(0.68, -0.68, e), c, th), -1, 0.1, -0.5, th > 0 ? 34 : 8);
        b.arm(0, lerp(3.9, 4.6, e), lerp(1.4, 5.6, e) - 3 * th, lerp(3.3, 4.6, e) - 5 * th, 0.2, lerp(-0.8, 0.35, e) - th, 0.6 - th, 1, 0.1, -0.5, 8);   // (the fist out at them as it leans back, and drawn in as it throws)
      } else {
        const q = (A, B, C, D) => lerp(lerp(lerp(A, B, e0), C, e), D, th);
        b.arm(0, q(3.9, 4.4, 6.9, 1.6 - 4.2 * af), q(1.35, 3.8, 6.6, 6.4 + 3.6 * s - 2.6 * af), q(3.3, 4.6, -2.4, 2.2 + 4.2 * c), lerp(lerp(0.2, 0.75, e), -0.35 - 0.5 * af, th), lerp(lerp(-0.5, 0.25, e), s, th), lerp(lerp(0.8, -0.6, e), c, th), 1, 0.1, -0.6, th > 0 ? 34 : 8);
        b.arm(1, lerp(-5.1, -7.2, e), lerp(1, 4.2, e), lerp(5.6, 3.4, e) - 4 * th, -0.4, lerp(-0.7, 0.1, e), 0.6, -1, 0.1, -0.5, 8);
      }
    },
    pose(b, a, k, dt) {
      const t = k * a.W, R = a.kd === 'R', L = hd(b.pos, a.at), sw = 0.17, take = a.W * 0.34, e0 = sm(c01(t / take)), e = sm(c01((t - take * 0.9) / (a.W - sw - take))), th = c01((t - a.W + sw) / sw) * 0.8; b.face(a.at, dt, 4.5); b.look.gale = Math.max(b.look.gale, e0 * 0.8);
      if (L > 17) { const f = b.fwd(); b.stepMove(f.x, f.z, 4.5, dt); } else if (L < 6) { const f = b.fwd(); b.stepMove(-f.x, -f.z, 2.5, dt); }
      if (R && !a.c) { a.c = b.spare(); if (!a.c) { a.quit = true; return; } Object.assign(a.c, { mode: 'held', hk: 0, home: false }); G.sfx.whoosh(0.5, 0.7); }
      if (!R && !a.tiles.length) { a.tiles = b.shards.filter((q) => !q.on).slice(0, 3); a.tiles.forEach((q, i) => Object.assign(q, { on: true, held: true, toss: false, hk: 0, fan: i, a })); G.sfx.whoosh(0.4, 1.1); }
      const hk = c01(t / take); if (R) a.c.hk = hk; else a.tiles.forEach((q, i) => { q.hk = c01((t - i * 0.05) / (take - 0.1)); }); if (hk >= 1 && a.in !== a.i) { a.in = a.i; snd('impact', this.from(b, a), R ? (a.c.i % 2 ? 'metal' : 'stone') : 'wood'); puff(this.from(b, a), 0x9a948a, 5); }
      if (th > 0 && a.sw !== a.i) { a.sw = a.i; G.sfx.whoosh(R ? 1 : 0.8, R ? 0.55 : 0.9); snd('monster', b.ps.C.clone(), 'grunt', 0.45, 1); }
      this.body(b, a, e0, e, th, 0, upTo(V(b.pos.x, 7, b.pos.z), a.at));
    },
    loosed(b, a) {
      a.el = upTo(V(b.pos.x, 7, b.pos.z), a.at); const dmg = AIR.most(this.dmg * (a.sp.pow || 1), b.dmgScale), v = a.at.clone().sub(a.from).multiplyScalar(1 / a.H), x = V(v.z, 0, -v.x).normalize();
      if (a.kd === 'R') { const c = a.c; v.y += this.G * a.H / 2; b.toss(c, a.from, v, this.G, dmg, this.LUMP); c.mode = 'toss'; a.c = null; }
      else { for (const q of a.tiles) { const o = q.fan - 1; b.toss(q, q.p.clone(), a.at.clone().addScaledVector(x, o * 0.42).sub(q.p).multiplyScalar(1 / a.H), 0, dmg / 3, this.TILE); q.f.copy(v).setY(0).normalize(); q.held = false; q.toss = true; } a.tiles = []; }
      puff(a.from, 0x9a948a, 8);
    },
    strike(b, a, k) { this.body(b, a, 1, 1, 1, sm(c01(k * 1.3)) * 0.7, a.el); return null; },
    back(b, a, k) { if (k < 0.45) this.body(b, a, 1, 1, 1, 0.7 + 0.3 * sm(k / 0.45), a.el); },
    off(b, a) { if (a.c && a.c.mode === 'held') a.c.home = true; for (const q of a.tiles || []) if (q.held) { q.held = false; q.on = false; } },
  };

  // 夜警: the lid of a drain wrenched out of the road and skimmed up like a plate, or the shop's sign torn off its back and slung over its
  // shoulder; the sign's own wire winds it in afterwards
  REG.fb_neon = {
    hint: '鉄蓋と看板の投げつけ — 切り返せ', dmg: 27, r: 1, plain: true, shot: true, reach: 30, min: 3, wind: 1.3, again: 1.4, rest: 0.7, hs: 0.5, row: 9, SIGN: 1.1, LID: 0.85, G: 11,
    eye: (b) => V(b.pos.x, 5, b.pos.z), ok: (b) => b.state === 'fight' && !b.wall && !b.air && b.alt <= 0,
    mouth(b, a) { const n = b.airN || (b.airN = { k: 'S', n: 0 }), c = b.sg.mode === 'dock', same = n.n >= 2, o = b.lids.find((q) => q.mode === 'in'), free = !!o, k = !free || (c && (same ? n.k === 'L' : Math.random() < 0.5)) ? 'S' : 'L'; n.n = k === n.k ? n.n + 1 : 1; n.k = k; a.kd = k; if (o) b.lid = o; return b.palm(); },
    from: (b) => b.palm(),
    body(b, a, e0, e, th, af, el) {
      const T = b.T, S = a.kd === 'S', s = Math.sin(el), c = Math.cos(el), q = (A, B, C, D) => lerp(lerp(lerp(A, B, e0), C, e), D, th); b.kP = th > 0 ? 26 : 10;
      Object.assign(T, { wl: e0 > 0.02 ? 1 : 0, wr: 0, aim: 0, gun: 0, roll: 0, hp: 0.12 - 0.4 * s * Math.max(e, th), grip: S || e > 0 ? 0.95 : 0.3 });
      if (S) Object.assign(T, { hy: q(3.1, 3.1, 3.5, 3.0 - 0.3 * af), hz: q(-1.1, -0.9, -0.7, -0.5), pitch: q(0.8, 0.55, 0.05, 0.55 - 0.35 * s + 0.4 * af), twist: q(0, 0.45, 0.68, -0.45 - 0.15 * af), lx: q(2.6, 2.2, 3.3, 1.1 - 2.2 * af), ly: q(3, 7.4, 8.6, 5.4 + 4.2 * s - 3.4 * af), lz: q(3, -1.6, -2.4, 1.6 + 4.2 * c) });
      else Object.assign(T, { hy: q(3.1, 2.3, 3.0, 3.1), hz: q(-1.1, -0.8, -1.0, -0.6), pitch: q(0.8, 1.15, 0.5, 0.5 - 0.35 * s + 0.35 * af), twist: q(0, 0.1, 0.75, -0.5 - 0.15 * af), lx: q(2.6, 2.7, 4.6, 1.3 - 2.8 * af), ly: q(3, 0.75, 4.0, 5.0 + 4.0 * s - 2.0 * af), lz: q(3, 3.5, -2.2, 1.6 + 4.4 * c) });
      b.gazeAt(P().pos);
    },
    pose(b, a, k, dt) {
      const t = k * a.W, S = a.kd === 'S', L = hd(b.pos, a.at), sw = 0.17, take = a.W * 0.36, e0 = sm(c01(t / (take * 0.85))), e = sm(c01((t - take) / (a.W - sw - take))), th = c01((t - a.W + sw) / sw) * 0.85; b.face(a.at, dt, 4.2);
      if (L > 17) { const f = b.fwd(V()); b.stepMove(f.x, f.z, 4, dt); } else if (L < 7.5) { const f = b.fwd(V()); b.stepMove(-f.x, -f.z, 4.5, dt); }
      if (t >= take * 0.85 && a.in !== a.i) { // (it has hold of it: out it comes)
        a.in = a.i; const p = b.palm(); if (S) { if (b.sg.mode !== 'dock') { a.quit = true; return; } b.sg.mode = 'hand'; G.fx.sparks(p, null, 16, 0xffc0e0, 8); snd('breakObj', p.clone(), 'metal'); snd('zap', p.clone()); }
        else { Object.assign(b.lid, { mode: 'hand', hk: 0, a: 0, at: V(p.x, b.floorOf ? b.floorOf(1.6) + 0.02 : 0.02, p.z) }); b.lid.p.copy(b.lid.at); b.lid.q.identity(); G.fx.debris(b.lid.at.clone(), b.J.M.cast, 7, 0.16, 5); puff(b.lid.at, 0x6a665e, 12); snd('impact', p.clone(), 'metal'); snd('stoneGrind', p.clone(), 0.6); }
      }
      if (!S && b.lid.mode === 'hand') b.lid.hk = Math.min(1, b.lid.hk + dt * 6);
      if (th > 0 && a.sw !== a.i) { a.sw = a.i; G.sfx.whoosh(1, S ? 0.55 : 0.8); snd('plantFoeNet', b.pos.clone().setY(5), 'mMove'); }
      this.body(b, a, e0, e, th, 0, upTo(V(b.pos.x, 5.5, b.pos.z), a.at));
    },
    loosed(b, a) {
      a.el = upTo(V(b.pos.x, 5.5, b.pos.z), a.at); const S = a.kd === 'S', o = S ? b.sg : b.lid, g = S ? this.G : 3, v = a.at.clone().sub(a.from).multiplyScalar(1 / a.H); v.y += g * a.H / 2;
      if (!S) o.n.set(-v.z, 0, v.x).normalize().cross(v).normalize().multiplyScalar(-1); if (!S && o.n.y < 0) o.n.negate();
      b.toss(o, a.from, v, g, AIR.most(this.dmg * (a.sp.pow || 1), b.dmgScale), S ? this.SIGN : this.LID); o.mode = 'up'; puff(a.from, 0x6a665e, 6);
    },
    strike(b, a, k) { this.body(b, a, 1, 1, 1, sm(c01(k * 1.3)) * 0.7, a.el); return null; },
    back(b, a, k) { if (k < 0.45) this.body(b, a, 1, 1, 1, 0.7 + 0.3 * sm(k / 0.45), a.el); else { b.kP = 7; b.idlePose(); } },
    off(b) { if (b.sg.mode === 'hand') b.sg.mode = 'reel'; if (b.lid.mode === 'hand') b.lid.mode = 'in'; },
  };

  // 鎖の双子: what they have for it goes by who is left. B, the two of them: the quick one springs onto the heavy one's shield and is heaved up off it, blades first, and
  // comes down onto it again. S, one alone: the torn chain, trailed out behind him in the sand, lashed up over his shoulder. H / T, too high or too far for those: the
  // maul, or a hooked sword, slung up out of a whole turn of the body and caught as it comes down.
  // Seven in ten, by hand: K, three knives from the strap across the quick one's breast; W, the heavy one alone, an iron weight off his belt, its end of chain behind it.
  const DUO = {
    mine: (b) => (b.airN = b.airN || { K: 0, o: 0 }),
    SAND: 0x9a8258, UP0: 2.32, EDGE: 3.2,   // (the middle of the quick one's body over his feet: what he turns over about; from there to the middle of the blades held out before him)
    fit: (w) => w.up && !(w.open > 0.15) && !(w.stun > 0) && !(w.drop > 0),
    far: (w, h, c) => Math.hypot(c.x - w.pos.x, c.y - h, c.z - w.pos.z),
    // the top of the shield held out flat
    plate(b) { const p = b.W[0].J.wl.getWorldPosition(V()); p.y += 0.05; return p; },
    bearer(b, dip, up) {
      const H = b.W[0]; Object.assign(H.ps, { pit: lerp(lerp(0.22, 0.42, dip), -0.16, up), yaw: 0.1, hy: lerp(-0.14 - 0.3 * dip, -0.01, up), hp: lerp(-0.45, -0.7, up), rf: -0.36, lf: 0.34, rx: -0.14, lx: 0.14, bx: lerp(0.2, 0.24, up), by: lerp(1.16 - 0.3 * dip, 2.08, up), bz: lerp(0.62, 0.34, up), bw: 0, be: 1.45, br: 0, ax: -0.55, ay: lerp(0.95, 1.25, up), az: lerp(0.05, -0.25, up), aw: -0.5, ae: lerp(-0.7, 0.2, up) }); H.pr = up > 0 ? 34 : 12;
    },
    // the quick one's feet at p
    stand(b, p) { const F = b.W[1]; F.pos.x = p.x; F.pos.z = p.z; F.y = p.y; F.noStep = true; },
    tip(F, v) { F.ps.tx = F.pc.tx = v; },
    // the heavy one goes after them, the other on his shield or not
    after(b, c, v, dt) { const H = b.W[0]; if (hd(H.pos, c) > 7) b.toward(H, c.x, c.z, v, dt, 6.5); },
    taut(b, d) { b.lenTo = d; b.ch.len = Math.max(b.ch.len, d); },
    // the one who throws, and the joint of what he throws
    thrower: (b, way) => (b.solo ? b.sv : b.W[way === 'T' ? 1 : 0]), arm: (w) => (w.i ? w.J.wl : w.J.wr),
  };
  const THROW = (way, hint, dmg) => ({
    way, hint, dmg, r: 1.2, wind: 1.3, again: 0.95, rest: 1.1, min: 2.6, reach: 24, hs: 0.36, row: 4,
    by: (b) => [DUO.thrower(b, way).i], eye: (b) => V(DUO.thrower(b, way).pos.x, 4, DUO.thrower(b, way).pos.z),
    ok: (b) => DUO.fit(DUO.thrower(b, way)),
    from(b) { const w = DUO.thrower(b, way); w.J.g.updateMatrixWorld(true); return DUO.arm(w).localToWorld(V(0, 0, 0.55)); },
    mouth(b) { const w = DUO.thrower(b, way); return V(w.pos.x, 4, w.pos.z); },
    pose(b, a, k, dt) {
      const w = DUO.thrower(b, way), e = seg(k, 0, 0.35), q = seg(k, 0.42, 1); w.open = 0; b.turn(w, a.at.x, a.at.z, 8, dt);
      if (k > 0.42) { w.ps.ty = w.pc.ty = 2 * PI * q - 2 * PI; if (a.wh !== a.i) { a.wh = a.i; G.sfx.whoosh(0.5, 0.8); snd('monster', w.pos, 'grunt', w.i ? 1.0 : 0.6, 0.9); } if (Math.random() < dt * 30) puff(V(w.pos.x, 0.15, w.pos.z), DUO.SAND, 3); }
      Object.assign(w.ps, b.hands(w, { pit: 0.32 * e - 0.3 * q, yaw: 0, roll: (w.i ? -1 : 1) * 0.16 * e, hy: -0.26 * e + 0.16 * q, hp: -0.3 * e - 0.25 * q, rf: -0.34, lf: 0.34, rx: -0.14, lx: 0.14, wx: 0.62, wy: lerp(lerp(1.15, 0.8, e), 1.5, q), wz: lerp(0.1, 0.3, q), ww: lerp(1.9, 1.0, q), we: lerp(-0.3, 0.35, q), cx: 0.5, cy: 1.15, cz: 0.3, cw: 0.4, ce: 0 })); w.pr = 16;
    },
    loosed(b, a) { DUO.mine(b).o++; const w = DUO.thrower(b, way); w.ps.ty = w.pc.ty = 0; a.tw = w; w.flung = { o: DUO.arm(w), at: a.from.clone(), d: a.at.clone().sub(a.from).normalize(), a: 0, z: 0.55, mix: 0 }; G.sfx.whoosh(1, 0.55); snd('foeMove', 'fpCut', a.from.clone()); puff(V(w.pos.x, 0.2, w.pos.z), DUO.SAND, 12); },
    reachUp(b, w, k) { Object.assign(w.ps, b.hands(w, { pit: -0.2 * k + 0.1, hy: -0.06, hp: -0.55, rf: -0.34, lf: 0.34, rx: -0.14, lx: 0.14, wx: 0.34, wy: lerp(1.5, 1.98, k), wz: 0.32, ww: 0, we: lerp(0.8, 1.35, k), cx: 0.55, cy: 1.05, cz: 0.1, cw: 0.5, ce: -0.2 })); w.pr = 24; },
    strike(b, a, k, dt) { const w = a.tw, f = w.flung; this.reachUp(b, w, 1); if (!f) return null; f.at.copy(a.from).lerp(a.end, k); f.a += dt * 17; if (Math.floor(f.a / PI) !== a.hw) { a.hw = Math.floor(f.a / PI); G.sfx.whoosh(0.4, 1.1); } return f.at; },
    struck() { drawn(); snd('impact', AIR.chest(), 'metal'); G.fx.sparks(AIR.chest(), null, 10, 0xffb060, 6); },
    land(b, a) { a.turn = a.tw.flung ? a.tw.flung.at.clone() : a.end.clone(); if (a.end.distanceTo(a.at) < 0.1) return; snd('impact', a.end, 'stone'); G.fx.sparks(a.end.clone(), null, 12, 0xffb060, 7); },
    back(b, a, k, dt) {
      const w = a.tw, f = w.flung; this.reachUp(b, w, 1); if (!f) return; const g = DUO.grip(b, w);
      f.at.copy(ballistic(a.turn, g, k * (0.55 + 0.45 * k), 0.8)); f.a += dt * 11; f.mix = c01((k - 0.72) / 0.28);
      if (k >= 1) { w.flung = null; snd('foeMove', 'fpTaut', g); Object.assign(w.pc, { hy: w.pc.hy - 0.1 }); }
    },
    off(b, a) { for (const w of b.W) { if (w.flung) w.flung.home = 1; if (w.ps.ty) w.ps.ty = w.pc.ty = 0; } },
  });
  // (what is taken in hand, held and let go: the joint it hangs from is the guardian's own, and shows only while the hand has it)
  const BYHAND = (o) => Object.assign({
    plain: true, shot: true, reach: 28, min: 3.4, row: 9, eye: (b) => V(o.who(b).pos.x, 4, o.who(b).pos.z), by: (b) => [o.who(b).i], ok: (b) => DUO.fit(o.who(b)), mouth: (b) => o.held(b).getWorldPosition(V()), from: (b) => { b.root.updateMatrixWorld(true); return o.held(b).getWorldPosition(V()); },
    pose(b, a, k, dt) {
      const w = o.who(b), L = hd(w.pos, a.at), t = k * a.W; w.open = 0; b.turn(w, a.at.x, a.at.z, 9, dt);
      if (L > 15) b.toward(w, a.at.x, a.at.z, 5, dt, 14); else if (L < 5) { const x = (w.pos.x - a.at.x) / (L || 1), z = (w.pos.z - a.at.z) / (L || 1); b.go(w, x, z, 3, dt); }
      // (to the strap or the belt; drawn back; and over, so that it leaves the hand on the way forward)
      const back = a.W - 0.11, take = Math.min(0.24, a.W * 0.35), e = seg(t, take, back - 0.1), th = seg(t, back, a.W); this.have(b, t > take * 0.8); if (t > take * 0.8 && a.tk2 !== a.i) { a.tk2 = a.i; snd('foeMove', o.take, w.pos.clone().setY(3.4)); }
      if (t > back && a.sw !== a.i) { a.sw = a.i; G.sfx.whoosh(o.wh, o.wp); snd('monster', w.pos, 'grunt', w.i ? 1.05 : 0.6, 0.7); }
      o.body(b, w, t < take ? 0 : e, th, 0, upTo(V(w.pos.x, 4, w.pos.z), a.at)); w.pr = th > 0 ? 46 : 15;
    },
    have: (b, y) => { o.held(b).visible = y; if (o.hide) o.hide(b, y); },
    loosed(b, a) { const n = DUO.mine(b); n.K++; this.have(b, false); o.loose(b, a, AIR.most(a.sp.dmg * (a.sp.pow || 1), b.dmgScale) * b.dmgScale); },
    strike(b, a, k) { const w = o.who(b); o.body(b, w, 1, 1, sm(c01(k * 1.6)), 0); w.pr = 24; return null; },
    back(b, a, k) { const w = o.who(b); o.body(b, w, 1, 1, 1 - 0.5 * k, 0); w.pr = 12; },
    off(b) { this.have(b, false); },
  }, o.more);
  // (where the hand is that is to catch it)
  DUO.grip = (b, w) => { const A = w.J.arms[w.i ? 1 : 0]; return A.hand.getWorldPosition(V()); };
  REG.fb_fightpit = {
    hint: '盾の打ち上げ — 切り返せ', dmg: 24, r: 1.35, wind: 1.3, again: 0.95, rest: 0.8, min: 2.6, reach: 24, hs: 0.37, row: 4, by: () => [0, 1],
    which(b) {
      const n = DUO.mine(b), Q = b.solo ? b.sv : b.W[1]; if (n.K <= 2.2 * n.o && DUO.fit(Q)) return Q.i ? 'K' : 'W';
      const c = AIR.chest(), [H, F] = b.W, d = b.solo ? DUO.far(b.sv, 3.5, c) : DUO.far(H, 5, c);
      if (b.solo) return d < 14.5 ? 'S' : b.sv.i ? 'T' : 'H';
      if (DUO.fit(H) && DUO.fit(F) && d > 4 && d < 15 && c.y < 15) return 'B';
      return DUO.fit(H) || !DUO.fit(F) ? 'H' : 'T';
    },
    eye: (b) => V(b.W[0].pos.x, 4, b.W[0].pos.z),
    ok(b, s, c) { const d = DUO.far(b.W[0], 5, c); return !b.solo && b.W.every(DUO.fit) && d > 3.6 && d < 16; },
    more(b) { const [H, F] = b.W; return F.y > 1 ? 0 : Math.max(0, Math.min(1.3, (hd(H.pos, F.pos) - 3) / 11 - 0.4)); },   // (the further off, the longer he runs)
    from(b, a) { const F = b.W[1], c = V(F.pos.x, F.y + DUO.UP0, F.pos.z), d = a.at.clone().sub(c); return c.addScaledVector(d.normalize(), DUO.EDGE); }, mouth: (b) => V(b.W[0].pos.x, 5, b.W[0].pos.z),
    pose(b, a, k, dt) {
      const [H, F] = b.W, left = a.W * (1 - k), L = hd(H.pos, a.at); H.open = F.open = 0;
      b.turn(H, a.at.x, a.at.z, 8, dt); b.lenTo = Math.max(6, H.pos.distanceTo(F.pos) * 1.15);
      if (!a.on2) {   // he runs to him, and springs
        DUO.bearer(b, 0, 0); if (left > 0.62) DUO.after(b, a.at, 6, dt);
        const f = b.fw(H), g = V(H.pos.x + f.x * 4.2, 0, H.pos.z + f.z * 4.2), D = hd(F.pos, H.pos);
        if (!a.hop) {
          b.turn(F, D > 5 ? g.x : H.pos.x, D > 5 ? g.z : H.pos.z, 12, dt); if (D > 3.4) b.toward(F, g.x, g.z, 11.5, dt, 0.3);
          if (left > 0.66) return; if (D > 7.5) { a.quit = true; return; }
          a.hop = { p: V(F.pos.x, 0, F.pos.z), t: 0 }; snd('monster', F.pos, 'grunt', 1.0, 0.8); puff(V(F.pos.x, 0.15, F.pos.z), DUO.SAND, 8); snd('foeMove', 'fpCut', F.pos.clone().setY(3));
        }
        a.hop.t += dt; const e = c01(a.hop.t / 0.3), p = DUO.plate(b), q = a.hop.p.clone().lerp(p, e); q.y = lerp(0, p.y, e) + Math.sin(e * PI) * 1.3; DUO.stand(b, q); b.turn(F, a.at.x, a.at.z, 14, dt);
        Object.assign(F.ps, { hy: 0.02, pit: 0.45, ru: 0.4 * Math.sin(e * PI), lu: 0.3 * Math.sin(e * PI), ax: -0.55, ay: 1.3, az: -0.2, aw: -2.2, ae: 0.2, bx: 0.55, by: 1.3, bz: -0.2, bw: 2.2, be: 0.2 }); F.pr = 16;
        if (e < 1) return; a.on2 = true; snd('foeMove', 'fpThud', p); G.fx.sparks(p, null, 8, 0xffb060, 4);
      }
      // both of them gather themselves
      const e = sm(c01(1 - (left - 0.06) / 0.3)); if (left > 0.25) DUO.after(b, a.at, 7.5, dt); DUO.bearer(b, e, 0); DUO.stand(b, DUO.plate(b)); F.yaw = H.yaw; F.ps.tx = F.pc.tx = 0;
      Object.assign(F.ps, { hy: -0.2 - 0.26 * e, pit: 0.3 + 0.4 * e, hp: -0.5, rf: 0.16, lf: -0.16, rx: -0.1, lx: 0.1, ax: -0.5, ay: 0.95, az: -0.28, aw: -2.6, ae: 0.1, bx: 0.5, by: 0.95, bz: -0.28, bw: 2.6, be: 0.1 }); F.pr = 16;
      if (a.cr !== a.i && left < 0.3) { a.cr = a.i; snd('chain', 0.6, 0.9); }
    },
    loosed(b, a) { DUO.mine(b).o++; const F = b.W[1]; a.d = a.at.clone().sub(a.from).normalize(); a.el = PI / 2 - upTo(a.from, a.at); a.cut = false; F.yaw = Math.atan2(a.at.x - a.from.x, a.at.z - a.from.z); snd('monster', b.W[0].pos, 'roar', 0.7, 0.9); snd('foeMove', 'fpThud', a.from.clone().setY(a.from.y - 2)); G.sfx.whoosh(1, 0.7); puff(V(b.W[0].pos.x, 0.2, b.W[0].pos.z), DUO.SAND, 16); },
    // (what bites is the blades, held out before him)
    strike(b, a, k) {
      const F = b.W[1], p = a.from.clone().lerp(a.end, k), c = p.clone().addScaledVector(a.d, -DUO.EDGE), o = sm(c01((k - 0.66) / 0.3));
      DUO.bearer(b, 1, c01(k / 0.22)); DUO.stand(b, c.setY(c.y - DUO.UP0)); DUO.tip(F, a.el * sm(c01(k * 3))); DUO.taut(b, b.ch.A.distanceTo(b.ch.B) * 1.03);
      // along the way he goes with the blades open before him, and shuts them across each other like shears
      Object.assign(F.ps, { hy: 0.06, pit: 0.05, hp: -0.3, rf: 0.02, lf: -0.1, ru: 0, lu: 0.12, ax: lerp(-0.34, -0.08, o), ay: 1.95, az: 0.16, aw: lerp(-1.3, 1.3, o), ae: 1.08, bx: lerp(0.34, 0.08, o), by: 1.95, bz: 0.16, bw: lerp(1.3, -1.3, o), be: 1.08 }); F.pr = 34;
      if (!a.cut && k > 0.66) { a.cut = true; snd('foeMove', 'fpCut', p.clone()); for (const t of [0.7, -0.7]) if (G.vfx.slash) G.vfx.slash(p.clone().addScaledVector(a.d, -0.3), a.d, 1.35, 1.5, 0xe8dcc8, { tilt: t, dur: 0.16, r0: 0.5 }); }
      return p;
    },
    struck() { drawn(); G.fx.sparks(AIR.chest(), null, 8, 0xffe0b0, 5); },
    land(b, a) { const F = b.W[1]; a.turn = V(F.pos.x, F.y, F.pos.z); snd('foeMove', 'fpTaut', b.ch.p[8].clone()); },
    // the chain plucks him back: over once, and onto the shield (or the sand, after the last)
    back(b, a, k, dt) {
      const [H, F] = b.W, last = a.i >= a.n - 1, f = b.fw(H), g = last ? V(H.pos.x + f.x * 3.6, 0, H.pos.z + f.z * 3.6) : DUO.plate(b), e = k * (0.6 + 0.4 * k);
      DUO.bearer(b, 0, last ? 0 : 0.35 * (1 - k)); if (!last) DUO.after(b, AIR.chest(), 7.5, dt); DUO.stand(b, ballistic(a.turn, g, e, 0.35)); DUO.tip(F, lerp(a.el, 2 * PI, sm(k))); b.lenTo = b.ch.A.distanceTo(b.ch.B) * 1.05; F.yaw += U.wrapAngle(H.yaw - F.yaw) * k;
      const c = Math.sin(k * PI); Object.assign(F.ps, { hy: -0.1 - 0.2 * k, pit: 0.2 + 0.5 * c, ru: 0.45 * c, lu: 0.45 * c, rf: 0.14, lf: -0.14, ax: -0.6, ay: 1.3, az: 0, aw: -1.6, ae: 0.3, bx: 0.6, by: 1.3, bz: 0, bw: 1.6, be: 0.3 }); F.pr = 18;
      if (k >= 1) { DUO.tip(F, 0); a.on2 = !last; if (last) F.y = 0; snd('foeMove', 'fpThud', g); puff(g.clone().setY(last ? 0.2 : g.y), DUO.SAND, last ? 14 : 4); if (!last) G.fx.sparks(g, null, 6, 0xffb060, 4); }
    },
    off(b) { const F = b.W[1]; F.ps.tx = 0; F.pc.tx = U.wrapAngle(F.pc.tx || 0); b.letDown(); },
    ways: {
      K: BYHAND({
        who: (b) => b.W[1], held: (b) => b.J.B[1].kn, hide: (b, y) => { b.J.B[1].wl.visible = !y; }, take: 'fpDraw', wh: 0.6, wp: 1.3, more: { way: 'K', hint: '投げナイフ — 切り返せ', dmg: 27, r: 0.6, wind: 0.95, again: 0.95, rest: 0.3, hs: 0.345 },
        body(b, w, e, th, af, el) {
          Object.assign(w.ps, { pit: lerp(lerp(0.1, -0.22, e), 0.3 + 0.25 * af, th), yaw: lerp(0.85 * e, -0.7, th), roll: -0.1 * e * (1 - th), hy: -0.14 - 0.08 * th, hz: lerp(-0.08 * e, 0.12, th), hp: lerp(-0.3, -0.45, th) - 0.2 * el * (1 - th), rf: lerp(0.28, -0.34, e), lf: lerp(-0.3, 0.42, e), lu: 0.16 * Math.sin(PI * c01(e)) * (1 - th), rx: -0.12, lx: 0.12,
            bx: lerp(lerp(0.02, 0.56, e), lerp(0.22, -0.16, af), th), by: lerp(lerp(1.36, 1.82, e), lerp(2.0, 0.95, af), th), bz: lerp(lerp(0.26, -0.3, e), lerp(0.5, 0.5, af), th), bw: 0, be: lerp(lerp(1.2, 1.9, e), lerp(el, -0.7, af), th), ax: lerp(-0.3, -0.52, th), ay: lerp(1.3, 1.1, th), az: lerp(0.5, -0.1, th), aw: lerp(0.1, -1, th), ae: 0.2 });
        },
        // (three from the one hand, side by side; they go on till they stand in something)
        loose(b, a, dmg) { const d = a.at.clone().sub(a.from), x = V(d.z, 0, -d.x).normalize(); for (const i of [-1, 0, 1]) AIR.shoot(b.W[1].part, a.from.clone().addScaledVector(x, i * 0.16), a.at.clone().addScaledVector(x, i * 0.3), a.H, { kind: 'nail', look: 'fpknife', radius: 0.2, swell: 1.25, dmg: dmg / 3, life: 4 }); snd('foeMove', 'fpCut', a.from.clone()); },
      }),
      W: BYHAND({
        who: (b) => b.W[0], held: (b) => b.J.B[0].wt, take: 'fpDrag', wh: 1, wp: 0.6, more: { way: 'W', hint: '鉄の分銅 — 切り返せ', dmg: 27, r: 0.7, wind: 1.05, again: 1.0, rest: 0.4, hs: 0.38 },
        body(b, w, e, th, af, el) {
          Object.assign(w.ps, { pit: lerp(lerp(0.3, -0.3, e), 0.35 + 0.25 * af, th), yaw: lerp(0.9 * e, -0.65, th), roll: -0.14 * e * (1 - th), hy: lerp(-0.14 - 0.12 * e, -0.1 - 0.12 * af, th), hz: lerp(-0.1 * e, 0.14, th), hp: lerp(-0.3, -0.45, th) - 0.2 * el * (1 - th), rf: lerp(0.2, -0.4, e), lf: lerp(-0.2, 0.44, e), lu: 0.14 * Math.sin(PI * c01(e)) * (1 - th), rx: -0.14, lx: 0.14,
            bx: lerp(lerp(0.3, 0.62, e), lerp(0.26, -0.12, af), th), by: lerp(lerp(0.98, 1.62, e), lerp(2.1, 0.85, af), th), bz: lerp(lerp(0.16, -0.42, e), lerp(0.42, 0.55, af), th), bw: 0, be: lerp(lerp(-1.2, 2.2, e), lerp(0.9, -0.8, af), th), ax: -0.52, ay: 1.0, az: lerp(0.3, -0.15, th), aw: -0.5, ae: lerp(0.4, -0.3, th) });
        },
        // (heavy: lobbed, so that it comes down a little onto the place)
        loose(b, a, dmg) { const g = 15, v = a.at.clone().sub(a.from).multiplyScalar(1 / a.H); v.y += g * a.H / 2; AIR.shoot(b.W[0].part, a.from, a.at, a.H, { kind: 'rock', look: 'fpweight', radius: 0.4, swell: 1.3, vel: v, grav: g, dmg, life: 5, onHitWorld: (h) => { const p = h.point.clone(); snd('foeMove', 'fpThud', p); G.fx.sparks(p, null, 8, 0xffb060, 6); puff(p, DUO.SAND, 10); } }); snd('foeMove', 'fpTaut', a.from.clone()); },
      }),
      S: {
        way: 'S', hint: '鎖の跳ね上げ — 切り返せ', dmg: 27, r: 1.25, wind: 1.25, again: 0.95, rest: 0.7, min: 3, reach: 20, hs: 0.365, row: 4, by: (b) => [b.sv.i],
        eye: (b) => V(b.sv.pos.x, 4, b.sv.pos.z), ok: (b, s, c) => b.solo && DUO.fit(b.sv) && DUO.far(b.sv, 3.5, c) < 16,
        // where the torn end lies: behind him in the sand, on the side of the hand that has the chain
        from(b) { const w = b.sv, f = b.fw(w), m = w.i ? -1 : 1, x = w.pos.x + f.z * m * 1.5, z = w.pos.z - f.x * m * 1.5, n = Math.max(0, Math.min(4.6, b.free(x, z, -f.x, -f.z, 5, 0.3))); return V(x - f.x * n, 0.35, z - f.z * n); },
        mouth(b) { return this.from(b); },
        low(b, k, t) { const e = this.from(b), q = b.sv; b.lead2(k, (u, o) => { o.lerpVectors(b.handW(), e, u); o.y = lerp(o.y, 0.16, c01(u * 3.5)); const s = Math.sin(u * 9 - t * 7) * 0.35 * u * (1 - u) * 2; o.x += Math.cos(q.yaw) * s; o.z -= Math.sin(q.yaw) * s; }); b.lenTo = 7; },
        pose(b, a, k, dt) {
          const w = b.sv, m = w.i ? -1 : 1, e = seg(k, 0, 0.7); w.open = 0; b.turn(w, a.at.x, a.at.z, 7, dt); if (hd(w.pos, a.at) > 6.5 && k < 0.75) b.toward(w, a.at.x, a.at.z, 5, dt, 6);
          Object.assign(w.ps, b.hands(w, { pit: 0.2 + 0.45 * e, yaw: m * 0.75 * e, hy: -0.12 - 0.26 * e, hp: -0.3 - 0.35 * e, rf: w.i ? 0.4 : -0.4, lf: w.i ? -0.4 : 0.4, rx: -0.14, lx: 0.14, cx: 0.6, cy: lerp(1.0, 0.72, e), cz: lerp(0.1, -0.42, e), cw: 2.6, ce: -0.4, wx: 0.4, wy: 1.15, wz: 0.5, ww: 0.1, we: 0.6 })); w.pr = 11;
          this.low(b, a.i ? 0.6 : lerp(0.03, 0.6, e * e), a.i + k * 2); if (a.dg !== a.i) { a.dg = a.i; snd('foeMove', 'fpDrag', this.from(b), 0.7); if (!a.i) snd('monster', w.pos, 'grunt', w.i ? 0.9 : 0.55, 0.9); }
          if (Math.random() < dt * 26) { const p = b.ch.p[w.i ? Math.floor(Math.random() * 9) : 15 - Math.floor(Math.random() * 9)]; puff(V(p.x, 0.12, p.z), DUO.SAND, 2); }
        },
        loosed(b, a) { DUO.mine(b).o++; snd('foeMove', 'fpTaut', a.from.clone()); G.sfx.whoosh(1, 0.6); for (let i = 0; i < 5; i++) { const p = a.from.clone().lerp(b.sv.pos, i / 6); puff(p.setY(0.2), DUO.SAND, 7); } G.fx.sparks(a.from.clone(), null, 8, 0xffb060, 6); },
        over(b, k) { const w = b.sv, m = w.i ? -1 : 1; Object.assign(w.ps, b.hands(w, { pit: lerp(0.3, -0.28, k), yaw: -m * 0.4 * k, hy: -0.08, hp: -0.55, rf: w.i ? 0.4 : -0.4, lf: w.i ? -0.4 : 0.4, rx: -0.14, lx: 0.14, cx: 0.3, cy: lerp(1.3, 2.05, k), cz: lerp(-0.1, 0.36, k), cw: 0, ce: 1.2, wx: 0.55, wy: 0.95, wz: -0.2, ww: 1.4, we: 0 })); w.pr = 32; },
        // (the chain follows its end up, bellied out below the straight line, and is straight as it bites)
        run(b, p, bow) { const q = p.clone(), h = b.handW(); DUO.taut(b, h.distanceTo(q) * 1.04 + bow * 0.5); b.lead2(0.985, (u, o) => { o.lerpVectors(h, q, u); o.y -= Math.sin(u * PI) * bow; }); },
        strike(b, a, k) { this.over(b, c01(k / 0.4)); const p = a.from.clone().lerp(a.end, k); this.run(b, p, 1.6 * (1 - k)); if (Math.random() < 0.5) G.fx.sparks(p.clone(), null, 2, 0xffb060, 3); return p; },
        struck() { drawn(); snd('foeMove', 'fpTaut', AIR.chest()); },
        land(b, a) { a.turn = a.end.clone(); snd('foeMove', 'fpSnap', a.turn.clone()); G.fx.sparks(a.turn.clone(), null, 14, 0xffb060, 8); G.fx.flash(a.turn.clone(), 0xffc080, 12, 0.1, 9); },
        // over his head and down behind him again
        back(b, a, k) { const e = sm(k); this.over(b, 1 - e); if (k > 0.85) { this.low(b, 0.6, a.i); return; } const p = a.turn.clone().lerp(this.from(b), e); p.y += Math.sin(e * PI) * 1.5; this.run(b, p, -0.8 * Math.sin(e * PI)); b.lenTo = b.ch.len = Math.max(6, b.handW().distanceTo(p) * 1.05); if (!a.dn || a.dn !== a.i + 1) { if (k > 0.8) { a.dn = a.i + 1; snd('foeMove', 'fpDrag', this.from(b), 0.4); } } },
      },
      H: THROW('H', '大槌の投げ上げ — 切り返せ', 27), T: THROW('T', '曲刀の投げ上げ — 切り返せ', 24),
    },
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

  // ------------------------------------------------ the snowy peak and the glowing wood
  // Both throw: a thing taken up, held till it is let go of, and then on its own way - in a bow, past whoever it misses, to the first wall, roof or floor.
  // No mark is drawn about the one it is meant for (plain): the body, the thing itself and its sound are the warning.
  // one on its way: o { p, m: 'fly', ... } -> from a to be at P in T s, falling at g; r: how near the body it strikes; end(o, hit): what is seen where it breaks
  AIR.lob = function (b, o, P0, T, g, x) { o.m = 'fly'; o.g = g; o.v = V(P0.x - o.p.x, P0.y - o.p.y, P0.z - o.p.z).multiplyScalar(1 / T); o.v.y += g * T / 2; o.t = 0; o.tk = {}; Object.assign(o, x); (b._lobs = b._lobs || []).push(o); return o; };
  // (run by the guardian itself every frame, whatever else it is doing)
  AIR.lobs = function (b, dt) {
    const L = b._lobs; if (!L || !L.length || !(dt > 0)) return;
    for (let i = L.length - 1; i >= 0; i--) {
      const o = L[i]; if (b.dead || o.m !== 'fly') { o.m = ''; if (o.gone) o.gone(); L.splice(i, 1); continue; }
      const p0 = o.p.clone(), d = V(o.v.x * dt, o.v.y * dt - o.g * dt * dt / 2, o.v.z * dt), n = d.length() || 1e-4, w = G.world, h = w && w.raycast ? w.raycast(p0, d.clone().multiplyScalar(1 / n), n + 0.25) : null;
      o.t += dt; o.v.y -= o.g * dt; if (h) o.p.copy(h.point || p0.clone().addScaledVector(d, Math.max(0, h.t - 0.05) / n)); else o.p.add(d); if (o.fly) o.fly(o, dt);
      let hit = false; const q = o.p.clone(); b.each(o.tk, 0, { h: false }, () => { if (!o.tk.h && AIR.nearLine(p0, q) < o.r && AIR.open(q, AIR.chest())) { o.tk.h = hit = true; b.hurtPlayer(AIR.most(o.dmg, b.dmgScale), 'ranged', q.clone(), o.elem || null); } });
      if (hit || h || o.t > 5 || o.p.y < -6) { o.m = ''; L.splice(i, 1); if (hit || h) o.end(o, hit); else if (o.gone) o.gone(); }
    }
  };
  // 白魔: both paws into the snow, a block of the old ice under it clasped and heaved up as it rears, back over its head, and thrown with the whole of its back
  REG.fb_snowpeak = {
    plain: true, hint: '氷塊投げ — 切り返せ', dmg: 27, r: 1.15, wind: 1.5, again: 1.25, rest: 0.9, hs: 0.42, row: 6, min: 3, eye: (b) => fpos(b, 5), ok: (b) => b.alt === 0 && !b.air,
    // (right under them: back first, as long as that takes, and only then down on the snow)
    more(b) { const c = AIR.chest(); return (b.slabW = c.y - (b.pos.y || 0) > 16 ? 0 : Math.max(0, Math.min(1, (9.5 - hd(b.pos, c)) / 5))); },
    from: (b, a) => (a.s && a.s.m ? a.s.p.clone() : fpos(b, 6).addScaledVector(b.fwd(), 2.5)),
    // (its forepaws, in the frame of its chest - reared, +z is up and -y before it: in the snow, clasped to it, back over its head, let go of, through)
    KEY: [[1.25, -2.3, 3.3], [1.05, -2.5, 2.5], [0.95, -0.1, 4.5], [0.95, -1.7, 4.2], [0.75, -2.6, 1.6]],
    paws(b, i, e) { const T = b.T, p = this.KEY[i], q = this.KEY[i + 1]; T.fl = 1; T.flx = lerp(p[0], q[0], e); T.fly = lerp(p[1], q[1], e); T.flz = lerp(p[2], q[2], e); },
    pose(b, a, k, dt) {
      const T = b.T, w = b.slabW / a.W, f = b.fwd().clone();
      if (k < w) { const c = a.at, L = hd(b.pos, c), g = f.clone(); if (L > 0.8) g.set((c.x - b.pos.x) / L, 0, (c.z - b.pos.z) / L); b.stepMove(-g.x, -g.z, 5, dt); b.face(P().pos, dt, 3.4); T.pitch -= 0.06; T.n1 -= 0.2; T.jaw = 0.4; T.ear = 1; return; }
      k = (k - w) / (1 - w); const y0 = b.pos.y || 0, c = V(b.pos.x + f.x * 4.3, y0 + 0.2, b.pos.z + f.z * 4.3), dig = seg(k, 0, 0.18), up = seg(k, 0.3, 0.6), bk = seg(k, 0.56, 0.84), fw = seg(k, 0.88, 1); b.face(P().pos, dt, 3.4);
      // down on it, tearing at the snow; up on its hind legs with the block clasped; bent back with it; and over
      b.reared(up, {}); const d = dig * (1 - up); T.hy += -0.62 * d; T.hz += 0.35 * d; T.pitch += 0.24 * d - 0.16 * bk + 0.34 * fw; T.n1 = lerp(T.n1, 0.62, d); T.hp = lerp(lerp(T.hp, 0.3, d), -0.3 + 0.35 * bk, up); T.n1 += 0.3 * bk; T.jaw = 0.3 * d + 0.35 * up + 0.4 * fw; T.ear = 1; b.look.burn = 0.5 + 0.7 * k; b.look.mist = 1; b.kP = k > 0.86 ? 34 : 13;
      if (fw > 0) this.paws(b, 2, fw); else if (bk > 0) this.paws(b, 1, bk); else this.paws(b, 0, up); if (up <= 0) { T.fl = dig; T.flz += Math.sin(k * (a.W - b.slabW) * 23) * 0.3 * (1 - seg(k, 0.16, 0.24)); }
      if (a.dg !== a.i) { a.dg = a.i; snd('monster', fpos(b, 3), 'growl', 0.5, 1); snd('stoneGrind', c.clone(), 0.8); }
      if (k < 0.34 && Math.random() < dt * 36) { const p = V(c.x + (Math.random() - 0.5) * 2, c.y, c.z + (Math.random() - 0.5) * 2); puff(p, 0xe4edf4, 3); G.fx.debris(p, b.clod, 2, 0.24, 6); }
      if (k > 0.2 && a.tk0 !== a.i) { a.tk0 = a.i; a.s = b.slab.find((s) => !s.m) || null; if (a.s) { a.s.m = 'up'; a.s.u = 0; } }
      const s = a.s; if (!s) return; s.u = seg(k, 0.2, 0.33); s.ahead = lerp(lerp(0.55, 0.95, up), lerp(0.35, 0.8, fw), bk); s.over = lerp(0.25, lerp(0.95, 0.7, fw), bk); s.ry = b.yaw + 0.3; s.rx = -0.5 * up - 0.9 * bk + 1.1 * fw; s.rz = 0.12 * Math.sin(k * 9);
      if (k > 0.3 && a.out !== a.i) { a.out = a.i; puff(c, 0xe4edf4, 16); G.fx.debris(c, b.clod, 14, 0.3, 8); G.fx.debris(c.clone(), b.chip, 8, 0.2, 7); snd('breakObj', c, 'ice'); snd('impact', c.clone(), 'stone'); }
      if (k > 0.34 && Math.random() < dt * 26) puff(s.p.clone().setY(s.p.y - 0.7), 0xeef4f8, 1);
      if (fw > 0 && a.wh !== a.i) { a.wh = a.i; G.sfx.whoosh(0.5, 0.9); }
    },
    loosed(b, a) {
      const s = a.s; snd('monster', fpos(b, 5), 'snarl', 0.5, 1.2); if (!s || !s.m) return; const sp = this;
      AIR.lob(b, s, a.at, a.H, 9, { r: sp.r, dmg: sp.dmg, fly(o, dt) { o.rx += dt * 5.5; o.rz += dt * 2.2; if (Math.random() < dt * 45) puff(o.p, 0xeef4f8, 2); if (Math.random() < dt * 20) G.fx.debris(o.p, b.clod, 1, 0.14, 2); },
        end(o, hit) { const p = o.p.clone(); if (hit) drawn(); if (G.fx.iceBurst) G.fx.iceBurst(p.clone(), 34, 8, 2.3); G.fx.debris(p, b.chip, 14, 0.34, 9); G.fx.debris(p.clone(), b.clod, 8, 0.26, 6); puff(p, 0xe4edf4, 12); snd('breakObj', p, 'ice'); snd('impact', p.clone(), 'ice'); } });
      a.s = null; puff(a.from, 0xeef4f8, 8); G.sfx.whoosh(1, 0.55);
    },
    thrown(b, e, q) { b.reared(e, { jaw: 0.9 * e, hp: lerp(b.T.hp, -0.3, e) }); b.T.pitch += (0.18 + 0.2 * q) * e; this.paws(b, 3, q); b.T.fl = e; },
    strike(b, a, k) { this.thrown(b, 1, seg(k, 0, 0.5)); b.kP = 26; return null; },
    back(b, a, k) { this.thrown(b, 1 - sm(k), 1); b.kP = 11; if (k >= 1) { b.A.fl = 0; b.setFeet([0, 1]); } },
    off(b, a) { for (const s of b.slab) if (s.m === 'up') { s.m = ''; puff(s.p, 0xe4edf4, 8); G.fx.debris(s.p.clone(), b.chip, 8, 0.3, 4); } if (a) a.s = null; },
  };
  // 胞子の母: the cap let open and its near rim drawn up, the hand in under it, a ripe sac plucked from beside the heart; swung back low at arm's length, and slung up
  REG.fb_shroom = {
    plain: true, hint: '胞子嚢投げ — 切り返せ', dmg: 35, r: 1.05, wind: 1.4, again: 1.05, rest: 0.8, hs: 0.43, row: 6, min: 3, eye: (b) => fpos(b, 5), ok: (b) => !(b.A.sink > 0.5),
    more(b) { const c = AIR.chest(); return (b.sacW = c.y > 17 ? 0 : Math.max(0, Math.min(1, (10.5 - hd(b.pos, c)) / 4.5))); },
    from: (b, a) => (a.s && a.s.mode === 'held' ? a.s.p.clone() : b.wd(V(), 2.2, 5.4, 5)),
    // (its left hand: the tip and which way it points - under the cap, drawn out with the sac, swung back, let go of, through)
    KEY: [[1.0, 5.75, 1.2, -0.35, 0.8, -0.1], [3.9, 3.5, 2.6, 0.4, -0.2, 0.7], [4.6, 3.1, -3.0, 0.5, -0.15, -0.85], [2.1, 5.7, 5.2, -0.1, 0.62, 0.75], [-1.2, 6.6, 4.2, -0.75, 0.6, 0.3]],
    hand(b, i, e, sp) { const p = this.KEY[i], q = this.KEY[i + 1]; b.aim('L', ...p.map((x, n) => lerp(x, q[n], e)), sp, 1, 0, 0); b.aim('R', -3.9, 2.4, 1.6, -0.5, -0.5, 0.5, 5); },
    open(b, e) { const T = b.T; b.bloom(e, 0.2); T.tilt = -0.3 * e; T.bend = -0.16 * e; },
    pose(b, a, k, dt) {
      const T = b.T, w = b.sacW / a.W; this.open(b, a.i ? 1 : seg(k, 0, 0.3)); b.face(P().pos, dt, 3);
      if (k < w) { const c = a.at, L = hd(b.pos, c), g = V(Math.sin(b.yaw), 0, Math.cos(b.yaw)); if (L > 0.8) g.set((c.x - b.pos.x) / L, 0, (c.z - b.pos.z) / L); b.stepMove(-g.x, -g.z, 4.5, dt); }
      k = Math.max(0, (k - w) / (1 - w)); const out = seg(k, 0.34, 0.56), bk = seg(k, 0.52, 0.84), fw = c01((k - 0.86) / 0.14); b.kP = k > 0.84 ? 20 : 8;
      if (fw > 0) this.hand(b, 2, fw * fw * (3 - 2 * fw), 40); else if (bk > 0) this.hand(b, 1, bk, 14); else this.hand(b, 0, out, k < 0.34 ? 11 : 14);
      T.tw = 0.1 - 0.15 * out + 0.75 * bk - 1.0 * fw; T.pitch = 0.06 + 0.1 * bk - 0.22 * fw; T.drop = 0.5 * bk - 0.6 * fw; T.sz = -0.35 * bk + 0.6 * fw; T.roll = 0.1 * bk - 0.12 * fw; T.swell = k < 0.34 ? 0.7 * seg(k, 0.1, 0.3) : 0.15; b.hotW = 1.3 + 0.5 * seg(k, 0.1, 0.32) * (1 - out); b.veinW = 0.8 + 0.8 * bk;
      if (a.dg !== a.i) { a.dg = a.i; snd('monster', fpos(b, 5), 'hiss', 0.45, 1); }
      if (k > 0.3 && a.tk0 !== a.i) { a.tk0 = a.i; const s = (a.s = b.junk.find((c) => c.mode === 'off') || null); if (s) { s.mode = 'held'; s.q.set(0, a.i * 1.3, 0); const p = b.tipW('L', V()); puff(p, 0x8fae86, 7); G.fx.sparks(p, null, 12, b.J.v.hot, 5); snd('breakObj', p, 'wood'); snd('impact', p.clone(), 'flesh'); } }
      if (a.s && Math.random() < dt * 22) { if (Math.random() < 0.5) puff(a.s.p.clone(), 0x8fae86, 1); G.fx.sparks(a.s.p.clone(), null, 1, b.J.v.hot, 1.5); }
      if (fw > 0 && a.wh !== a.i) { a.wh = a.i; G.sfx.whoosh(0.5, 1); }
    },
    loosed(b, a) {
      const c = a.s; if (!c || c.mode !== 'held') return; const sp = this, hot = b.J.v.hot, n = b.junk.indexOf(c); c.mode = 'air'; a.s = null; puff(a.from, 0x8fae86, 5); G.fx.sparks(a.from.clone(), null, 8, hot, 4); G.sfx.whoosh(0.9, 0.7); snd('hiss', a.from.clone(), 0.6);
      AIR.lob(b, { p: c.p, c }, a.at, a.H, 6, { r: sp.r, dmg: sp.dmg, elem: 'poison', fly(o, dt) { c.q.x += dt * 6; c.q.z += dt * (n % 2 ? 2.6 : -2.6); if (Math.random() < dt * 50) puff(o.p, 0x8fae86, 1); if (Math.random() < dt * 50) G.fx.sparks(o.p.clone(), null, 2, hot, 1.6); },
        end(o, hit) { const p = o.p.clone(); c.mode = 'off'; if (hit) drawn(); for (let i = 0; i < 7; i++) { const q = i * 0.9; G.fx.smoke(V(p.x + Math.sin(q) * 0.5, p.y + (i % 3 - 1) * 0.4, p.z + Math.cos(q) * 0.5), 2, 1.4, 0x8fae86, 0.5, 1.2); } G.fx.sparks(p, null, 26, hot, 9); G.fx.debris(p.clone(), b.J.M.stk, 7, 0.2, 6); snd('explosion', p.clone(), 0.45); snd('impact', p.clone(), 'flesh'); }, gone() { c.mode = 'off'; } });
    },
    strike(b, a, k) { const e = seg(k, 0, 0.55); this.open(b, 1); this.hand(b, 3, e, 26); Object.assign(b.T, { tw: -0.25 - 0.3 * e, pitch: -0.14 + 0.24 * e, drop: -0.1 + 0.35 * e, sz: 0.25, roll: -0.05 }); b.kP = 16; b.hotW = 1.3; return null; },
    back(b, a, k) { const e = 1 - sm(k), last = a.i >= a.n - 1; this.open(b, last ? Math.max(0.3, e) : 1); this.hand(b, 3, 1, 6); Object.assign(b.T, { tw: -0.55 * e, pitch: 0.1, drop: 0.25 * e }); b.kP = 7; },
    off(b, a) { for (const c of b.junk) if (c.mode === 'held') { c.mode = 'off'; puff(c.p.clone(), 0x8fae86, 6); } if (a) a.s = null; },
  };
})();
