'use strict';
// Guardians in groups: in the nightmare (extra lv 6-10) two guardians stand in each guardian's hall, in the abyss (lv 11) three (runplan.js R.bossCount says how many,
// R.bossSetFor which). Their health together is one guardian's (each carries 1/n of its own: Boss hpScale x BS.hpShare); a blow lands as hard
// as ever. The fight is over when the last of them falls: the chest, the exits, the music and everything "a guardian slain" does come once.
//  - BS.list: the guardians of the fight (empty for a single one, which runs exactly as before). BS.tick(dt) runs each in turn with BS.active
//    set to it, so every wrapper of BS.update (the duel, the mercenary, the shared game) sees one guardian at a time; outside it BS.active is
//    the first one still standing.
//  - One big move at a time: a move with a warning, an area blow, a charge, a summons or a change of the stage is taken only while no other
//    guardian of the group is in one (BS.bigOwner). The others keep walking and use their plain blows (BIG_OF below says which are which).
//  - A duel: the guardian that calls it fights alone. The others step out of the ring and wait: no attack, no harm taken, their clocks held.
//    What was on the field goes, as it does for any duel. When the duel ends they come back one after another, not all at once.
//  - The fall of one: only what it made goes with it (its warnings, shots, fields and summoned foes); the others' stay.
(function () {
  const BS = G.bosses, U = G.U, V = G.U.V;
  BS.list = BS.list || [];
  BS.hpShare = 1;
  BS.bigOwner = null;
  BS.onPlace = BS.onPlace || null; // (b, i, n, dx): after a guardian of a group takes its place (bossabyss.js: a deep one's)
  BS.radiusOf = BS.radiusOf || ((b) => (b && b.S && b.S.radius) || 1.5); // how big a guardian of a group stands (bossabyss.js: a deep one's own)
  BS.forceSet = null; // ids to meet in the next guardian's hall (tests, shots: ?mboss=lich,arbiter or the dev panel)
  { const q = /[?&]mboss=([a-z0-9_,]+)/.exec(location.search); if (q) BS.forceSet = q[1].split(',').filter(Boolean); }

  // ---------------- who is in the fight ----------------
  BS.multiOn = () => BS.list.length > 1; // (a guest's copies arrive one by one: a place can be empty for a moment)
  BS.all = () => (BS.list.length ? BS.list.filter((b) => b && !b._gone) : BS.active ? [BS.active] : []);
  BS.inFight = (b) => !!b && BS.all().includes(b);
  BS.ownerOf = function (p) {
    if (!p) return null;
    for (const b of BS.all()) if (b === p || (b.parts && b.parts.includes(p))) return b;
    return null;
  };
  // the guardian of a group by its place in it (0 for a single one), and a number for each of its parts that says both (one guardian's
  // parts keep the numbers they always had: -1, -2 ...)
  BS.at = (i) => (BS.list.length ? BS.list[i | 0] || null : (i | 0) === 0 ? BS.active : null);
  BS.nid = (i, pi) => -((i | 0) * 1000 + pi + 1);
  BS.byNid = function (id) { const k = -id - 1, b = BS.at(Math.floor(k / 1000)); return b && b.parts ? b.parts[k % 1000] : null; };
  // a guardian held out of a duel takes no harm, nor one changing its phase (bosses.js gated)
  BS.GATE_T = 1.6; // (s: how long a change with no state of its own lasts)
  BS.held = (p) => { const b = BS.ownerOf(p); return !!b && ((BS.list.length > 0 && !!b._held) || (!!b.gates && b.gated())); };
  // the guardians that can share a hall: the data-driven ones (bosses4.js Beast, bosses7.js Agile). The older guardians with classes of
  // their own run the whole hall their own way (the nest on the wall, the burrowing serpent) and are not drawn into a group.
  BS.multiOk = (id) => { const C = BS.CLS[id]; return !!C && (C === BS.CLS.houndlord || C === BS.Agile || G.Run.isFixedBoss(id)); }; // (a field's own guardian: made to stand in a group)
  // pairs that cannot share one hall (both need the stage to themselves). Every guardian a group can hold was looked at: none of them
  // needs the hall for itself (its warding crystals, flight, leaps and charges work beside another), so the list is empty.
  const BOSS_APART = [];
  BS.apart = (a, b) => BOSS_APART.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  // the guardians of an area's hall: a test or the dev panel that sets BS.forArea to one guardian gets that one alone
  BS.setFor = function (n) {
    if (BS.forceSet && BS.forceSet.length && !(G.Run.cur.id === 'extra' && G.Run.isLast(n))) return BS.forceSet.slice();
    const one = BS.forArea(n), s = G.Run.bossSetFor ? G.Run.bossSetFor(n) : [one];
    return s && s.length && s[0] === one ? s : [one];
  };

  // ---------------- the start ----------------
  // where each of a group stands as the fight starts (across the hall, the first in the middle of a trio)
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] };
  BS.startArea = function (n, world) {
    const ids = BS.setFor(n);
    if (ids.length < 2) return BS.start(ids[0], n, world);
    const made = [];
    BS._mbN = ids.length;
    try {
      ids.forEach((id, i) => {
        BS.hpShare = 1 / ids.length; BS._mbIdx = i;
        const b = BS.start(id, n, world);
        BS.hpShare = 1;
        if (b) made.push([b, i]);
      });
    } finally { BS.hpShare = 1; BS._mbIdx = 0; BS._mbN = 0; }
    // (a shared game's guest builds nothing here: its copies come from the host, client.js, perhaps already - they are left as they are)
    if (!made.length) return BS.active;
    BS.list = []; BS.bigOwner = null;
    for (const [b, i] of made) BS.place(b, i, ids.length);
    BS.active = BS.list[0] || null;
    return BS.active;
  };
  // a guardian of a group takes its place (the shared game's guest builds its copies through this too)
  BS.place = function (b, i, n) {
    b.mbI = i; BS.list[i] = b;
    const dx = (SPREAD[n] || [])[i] || 0;
    if (dx) { b.pos.x += dx; if (b.root) b.root.position.x = b.pos.x; }
    if (i > 0) b.cd = (b.cd || 2) + 1.2 * i; // (they do not all open at once)
    if (BS.onPlace) BS.onPlace(b, i, n, dx);
  };

  // ---------------- big moves ----------------
  // plain blows: the swing and the fan of shots (bosses4.js), and for the small guardians their shots; everything else is a big move
  const PLAIN_K = new Set(['swipe', 'volley']);
  const PLAIN_ID = new Set(['kunai', 'wisps', 'needles', 'balls', 'wind']); // (wind: the clockwork running down - not an attack)
  BS.isBig = function (b, a) {
    if (!a) return false;
    if (b.S && b.S.build) return !!a.id && !PLAIN_ID.has(a.id); // (the small guardians; their sidestep has no id)
    if (b.S) return !PLAIN_K.has(a.k);
    return true;
  };
  BS.bigFree = (b) => !BS.multiOn() || !BS.bigOwner || BS.bigOwner === b;
  // the data-driven guardians pick among their attacks: while another of the group is in a big move only the plain ones are in the draw
  // (the attack's own clock and cooldown run on; it simply waits for its turn)
  const narrow = (C) => {
    const ch = C && C.prototype.choose; if (!ch || ch._mb) return;
    C.prototype.choose = function () {
      if (BS.bigFree(this)) return ch.apply(this, arguments);
      const S = this.S, keep = S.attacks;
      S.attacks = keep.filter((a) => !BS.isBig(this, a));
      try { return ch.apply(this, arguments); } finally { S.attacks = keep; }
    };
    C.prototype.choose._mb = true;
  };
  narrow(BS.CLS.houndlord); narrow(BS.Agile);
  function gate(b, made) {
    const own = BS.bigOwner;
    if (own && (own.dead || own._gone || own._held || !BS.isBig(own, own.act))) BS.bigOwner = null;
    if (!b.act || !BS.isBig(b, b.act)) return;
    if (!BS.bigOwner || BS.bigOwner === b) { BS.bigOwner = b; return; }
    // (a big move begun some other way while another's runs: called off before it shows anything more)
    if (b.end) b.end(0.4); else b.act = null;
    for (const t of made) if (!t.free) G.fx.endTelegraph(t);
  }

  // ---------------- what each guardian makes (so one's fall, or one's move cut short, takes only its own) ----------------
  let ctx = null;
  const tg = G.fx.telegraph, tl = G.fx.teleLine;
  const tagT = (o) => { if (o) { o.mbOwner = ctx; if (ctx) made.push(o); } return o; };
  let made = [];
  G.fx.telegraph = function () { return tagT(tg.apply(G.fx, arguments)); };
  G.fx.teleLine = function () { return tagT(tl.apply(G.fx, arguments)); };
  const C = G.combat, sp = C.spawnProjectile, zn = C.zone;
  // (what a shot leaves where it ends - a pool of acid - is its shooter's too, though it ends in the shots' own turn)
  C.spawnProjectile = function () {
    const p = sp.apply(C, arguments); if (!p || !ctx) return p;
    const me = (p.mbOwner = ctx), f = p.onEnd;
    if (f) p.onEnd = function () { const c0 = ctx; ctx = me; try { return f.apply(this, arguments); } finally { ctx = c0; } };
    return p;
  };
  C.zone = function () { const z = zn.apply(C, arguments); if (z && ctx) z.mbOwner = ctx; return z; };
  const es = G.enemies.spawn;
  G.enemies.spawn = function () { const e = es.apply(G.enemies, arguments); if (e && ctx) e.mbOwner = ctx; return e; };
  // a move cut short: every warning of b's still on the floor goes out with it, but for those of what is already in the air (BS.loose:
  // a stone thrown, an icicle falling - it comes down there whatever becomes of its thrower). Returns where they lay, [x, z] each
  BS.loose = (o) => { if (o) o.free = true; return o; };
  BS.callOff = function (b) {
    const gone = [];
    for (const o of G.fx.teleAll()) if (o.active && o.mbOwner === b && !o.free) { gone.push([+o.m.position.x.toFixed(2), +o.m.position.z.toFixed(2)]); G.fx.endTelegraph(o); }
    return gone;
  };
  const purge0 = BS.purgeHazards;
  BS.purgeHazards = function (b) {
    const rest = BS.list.filter((q) => q && q !== b && !q.dead && !q._gone);
    if (!rest.length) return purge0.apply(BS, arguments);
    try { if (b && b.extraDispose) b.extraDispose(); } catch (e) { console.error(e); }
    for (const o of G.fx.teleAll()) if (o.active && o.mbOwner === b) G.fx.endTelegraph(o);
    C.purgeWhere((q) => q.mbOwner === b);
    for (const e of G.enemies.list) if (e.alive && !e.boss && (e.mbOwner === b || (b.minions && b.minions.includes(e)))) { G.fx.smoke(e.centerPos(), 6, 1, 0x1a1412, 1, 1); e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: 'clear', proc: true }, 0); }
  };

  // ---------------- the fall ----------------
  const def0 = BS.defeated;
  BS.defeated = function (b) {
    if (!BS.list.length || !BS.list.includes(b)) return def0.call(BS, b);
    b._gone = true;
    if (BS.list.some((q) => q && !q._gone)) { BS.active = BS.list.find((q) => q && !q._gone); return; }
    BS.list = []; BS.active = null; BS.bigOwner = null;
    G.ui.bossBar(null);
    def0.call(BS, b);
  };

  // ---------------- the bars ----------------
  const bar0 = BS.Boss.prototype.bar;
  BS.Boss.prototype.bar = function () {
    if (!BS.list.length || !BS.list.includes(this)) return bar0.call(this);
    const same = BS.list.some((q) => q && q !== this && q.def && q.def.id === this.def.id); // (the same guardian more than once: each by its number)
    this._barO = { lv: this.level, name: this.def.name + (same ? ' ' + (['Ⅰ', 'Ⅱ', 'Ⅲ'][this.mbI | 0] || (this.mbI | 0) + 1) : ''), title: this.def.title, hp: this.hp, max: this.maxHp, shield: this.shield, maxShield: this.maxShield, phase: this.phaseText() };
  };

  // ---------------- a duel: the others wait outside the ring ----------------
  function hold(b, d, dt) {
    if (!b._held) {
      b._held = true;
      if (b.act) { if (b.end) b.end(b.cd); else b.act = null; }
      // (nothing of its own comes down while it waits: a duel clears the hall of all the rest, duel.js)
      BS.callOff(b); if (b.putAway) b.putAway();
      b.hYbase = 0; b.hY = 0; if (b.root) b.root.visible = true;
    }
    const r = BS.radiusOf(b), want = d.R + r + 2.5;
    const dx = b.pos.x - d.c.x, dz = b.pos.z - d.c.z, l = Math.hypot(dx, dz) || 0.01;
    b.mv = 0;
    if (l < want) { b.groundMove(dx / l, dz / l, ((b.S && b.S.speed) || 4) * 1.2, dt, r); b.mv = 1; b.walk = (b.walk || 0) + dt * ((b.S && b.S.stride) || 5); }
    b.face(d.c, dt, 3);
    if (b.S && b.S.build) { // (a small guardian)
      b.pose = b.mv ? (b.S.runPose || 'idle') : 'idle';
      b.root.position.set(b.pos.x, (b.y || 0) + (b.J.dy || 0), b.pos.z); b.root.rotation.y = b.yaw;
      b.S.anim(b, dt);
    } else if (b.J && b.J.anim) {
      b.pose = { n: null, k: 0 };
      b.root.position.set(b.pos.x, 0, b.pos.z); b.root.rotation.y = b.yaw;
      b.J.anim(b, dt);
    } else if (b.root) { b.root.position.copy(b.pos); b.root.rotation.y = b.yaw; }
    b.updateHits();
    b.bar();
  }
  function release(list, duellist) {
    let k = 0;
    for (const b of list) {
      if (!b || !b._held) continue;
      b._held = false;
      if (b === duellist) continue;
      k++; b.cd = Math.max(b.cd || 0, 1.4 + 1.1 * k); b.graceT = Math.max(b.graceT || 0, 0.8 * k);
    }
  }
  // two of a group that walk into each other are eased apart
  function spread(list, dt) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]; if (a.dead || b.dead || a.hid || b.hid || (a.hu && b.hu && Math.abs(a.pos.y - b.pos.y) > 2)) continue; // (hid: gone into the wall or under the floor)
      const ra = BS.radiusOf(a), rb = BS.radiusOf(b);
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, l = Math.hypot(dx, dz), ov = ra + rb - l;
      if (ov <= 0) continue;
      const ux = l > 0.01 ? dx / l : 1, uz = l > 0.01 ? dz / l : 0, v = Math.min(ov, 6 * dt) / Math.max(dt, 1e-4) * 0.5;
      if (!a._held) a.groundMove(-ux, -uz, v, dt, ra);
      if (!b._held) b.groundMove(ux, uz, v, dt, rb);
    }
  }

  // ---------------- the loop ----------------
  let duelWas = null;
  // (a frame of guardian b. One that throws stands where it is; _bad: how many in a row it has, for unstuck.js)
  const frame = (b, dt) => { try { const r = BS.update(dt); if (b) b._bad = 0; return r; } catch (e) { if (b) b._bad = (b._bad || 0) + 1; G.fault('守護者', e); return undefined; } finally { ctx = null; } };
  BS.tick = function (dt) {
    // (one by itself: what it makes is marked as its own too)
    if (BS.list.length < 2) { ctx = BS.active; made = []; return frame(ctx, dt); }
    const D = G.Duel, auth = !D || D.authority;
    let duel = D && D.cur;
    if (duel && auth && !BS.inFight(duel.b)) { D.abort(); duel = null; }
    for (const b of BS.list.slice()) {
      if (!b || b._gone) continue;
      BS.active = b;
      if (auth && duel && b !== duel.b && !b.dead) { hold(b, duel, dt); continue; }
      ctx = b; made = [];
      frame(b, dt);
      if (auth && !b.dead && !b._gone) gate(b, made);
      if (D && D.cur && !duel) duel = D.cur; // (a duel called just now: the rest of this frame waits too)
    }
    if (duelWas && !(D && D.cur)) release(BS.list, duelWas.b);
    duelWas = D && D.cur ? D.cur : null;
    const live = BS.all();
    if (auth) spread(live, dt);
    BS.active = live.find((b) => !b.dead) || live[0] || null;
    if (live.length) G.ui.bossBars(live);
  };
  // a guardian's area left: every one of them goes
  const clr = BS.clear;
  BS.clear = function () { duelWas = null; ctx = null; BS.list = BS.list.filter(Boolean); return clr.apply(this, arguments); };
})();
