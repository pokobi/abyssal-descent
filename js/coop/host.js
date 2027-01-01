'use strict';
// Co-op, the host's side: the real game runs here. Guests are one more target for the foes, the same way the mercenary is: while a foe acts on a guest the player's
// position and velocity are swapped for the guest's, and a blow that lands on "the player" goes down the wire instead. Foes, their shots and the guardian's body are sent out.
(function () {
  const K = G.Coop;
  const V = G.U.V;
  const r2 = (v) => Math.round(v * 100) / 100;
  // the same random numbers on both sides while something both must build alike is built (levels, guardians)
  K.seeded = function (seed, fn) {
    const r = new G.RNG(seed >>> 0), m = Math.random;
    Math.random = () => r.next();
    try { return fn(); } finally { Math.random = m; }
  };
  // levels: what the level generator draws from Math.random must match too, and a boon that changes the map changes
  // it for everyone alike: every page builds from the host's count of what all hold (toll.js), never from its own player's
  // (in a shared run only: alone, the levels are solo's own)
  K.wrapLevels = function () {
    const L = G.LevelGen;
    for (const k of ['generate', 'shop', 'boss', 'room']) {
      const f = L[k];
      L[k] = function (...a) {
        if (!K.live) return f.apply(L, a);
        const seed = a[1];
        // (the others are told first: building an area holds this page for some seconds on a slow machine, and that silence is not a lost line - core.js)
        if (K.building) K.building();
        if (k === 'generate') a[2] = Object.assign({}, a[2], { extraChests: K.areaChests ? K.areaChests() : 0, chestMul: K.chestMul ? K.chestMul() : 1 }); // (chests: as many again for each player; one more by a boon - 宝探し, anyone's: toll.js - is one more for all, not for each)
        return K.seeded(seed ^ 0x5eed, () => f.apply(L, a));
      };
    }
  };
  // a short print of a world, to prove both sides built the same one
  K.fingerprint = function () {
    const w = G.world; let h = 0;
    const add = (v) => { h = (h * 31 + Math.round(v * 10)) | 0; };
    for (const c of w.colliders || []) { add(c.x0); add(c.z0); add(c.x1); add(c.y1 || 0); }
    for (const it of w.interactables) { add(it.pos ? it.pos.x : 0); add(it.pos ? it.pos.z : 0); }
    return h;
  };
  K.fpInfo = () => `${(G.world.colliders || []).length}/${G.world.interactables.length}`;
  // (what the print is made of, by the stuff of each thing in the way (those taken away since marked !) and the last few of them: said
  // on the guest's page beside the host's when the two differ, so the thing one side has and the other has not can be named)
  K.fpKinds = function () {
    const cs = G.world.colliders || [], m = {};
    for (const c of cs) { const k = (c.surf || '-') + (c.alive === false ? '!' : ''); m[k] = (m[k] || 0) + 1; }
    return Object.keys(m).sort().map((k) => k + ':' + m[k]).join(' ') + ' | ' + cs.slice(-6).map((c) => [c.x0, c.y0, c.z0, c.x1, c.y1, c.z1].map((v) => Math.round(v * 10) / 10).join(',') + (c.alive === false ? '!' : '')).join(' ; ');
  };
  // (each thing in the way as a short line - its box to a tenth and its stuff - and a short hash of each: when the two worlds differ, the guest
  // sends its hashes (fpq) and the host answers with the things only one side has (fpd), so the page can say which they are and where)
  K.fpSig = () => (G.world.colliders || []).map((c) => [c.x0, c.y0, c.z0, c.x1, c.y1, c.z1].map((v) => Math.round((v || 0) * 10) / 10).join(',') + ' ' + (c.surf || '-'));
  K.fpHash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  // (each player more: SHARE more foes in an ordinary area, BOSS_SHARE more of a guardian's life - the rules in the lobby read them)
  K.SHARE = 0.6; K.BOSS_SHARE = 0.6;
  K.hpScale = () => 1 + K.BOSS_SHARE * (K.players.size - 1); // (the guardians: one body cannot be made more numerous)
  // the chests of an area: as many again for every player. The host builds with the players it has (and remembers how many); a guest
  // builds with the host's number, sent with the area (a newcomer: the number the area was built with)
  // (asked at any time - who may be met behind the next gates is worked out in the midst of an area, keepfigs.js - so it only answers: the
  // number an area was built with, K._pcUsed, is written where the area is entered, below)
  K.chestMul = () => Math.max(1, K.role === 'host' ? K.players.size : K._pcHost || K.players.size || 1);
  K.foeExtra = () => K.SHARE * Math.max(0, K.players.size - 1); // (the foes of an ordinary area: each player brings 60% more of them, not tougher ones)

  K.installHost = function () {
    const GM = G.game, P = G.player, E = G.enemies, C = G.combat, BS = G.bosses, FX = G.fx, Ep = E.Enemy.prototype;
    K.wrapLevels();
    let nextId = 1;
    const known = new Map();
    const alivePlayers = () => [...K.players.values()].filter((p) => p.id !== 0 && !p.dead);
    const tv0 = V(), tv1 = V();
    // run fn as if guest rp were the player. Whatever the foe does to "the player" meanwhile (a grab, a slow, a pull) is not the host's: it is taken back and sent to the guest
    const SW = ['dragT', 'pullT', 'pullSpd', 'liftVy', 'liftLock', 'gravFreeAt', 'invulnT', 'mirTip', 'joltT', 'joltDmg', 'faBlind', 'faCageT', 'faCageX', 'faCageZ', 'faCageR'];   // (joltT / joltDmg: the current a grab leaves in you, fieldfoes.js; faBlind / faCage*: dirt in your eyes, a cage over you, fieldfoes_a.js)
    const s0 = new Array(SW.length), s1 = new Array(SW.length);
    // (begun from nothing for the guest: one set to what the host has left over from its own - the size of a cage, the speed of a pull -
    // looked unchanged, and the guest was never sent it)
    const BARE = ['dragT', 'pullT', 'pullSpd', 'joltT', 'joltDmg', 'faBlind', 'faCageT', 'faCageX', 'faCageZ', 'faCageR'];
    // (the player's skills in force while a foe goes for a guest are the guest's: its thorns, not the host's - core.js says which, ps 128)
    const swTemps = new Map(), THORN = { t: 1 };
    // What was done to a guest's place and speed is known here only once its own word of where it is comes back, a trip there and back later.
    // Until then it is counted in (rp.fx: each thing sent, by its number; let go when the guest's word says it has had it - core.js, fq). A
    // blow that holds whoever it caught sets the place anew every frame: measured each time from the old place, the same way was sent
    // again and again, and the guest was thrown up out of the world.
    // (ghost: whoever a guardian holds has fallen or is gone - the hold is seen out on nobody, where it was: nothing of it is sent)
    let fxq = Date.now();
    const oweFx = (rp, o) => { o.q = ++fxq; o.w = G.world; o.at = performance.now(); (rp.fx || (rp.fx = [])).push(o); return o.q; };
    const countFx = (rp) => {
      const L = rp.fx; if (!L || !L.length) return;
      const now = performance.now();
      for (let i = L.length - 1; i >= 0; i--) {
        const f = L[i];
        if (f.w !== G.world || now - f.at > 1500) { L.splice(i, 1); continue; }
        const to = f.v ? P.vel : P.pos, a = f.v || f.p; to.x += a[0]; to.y += a[1]; to.z += a[2];
      }
    };
    // A push or a pull too small to be sent by itself - a steady draw is a little every frame, and the less the faster this page runs - is
    // kept until it has come to something (rp.sm: v the speed, p the place), and counted in meanwhile as what is on its way is. One that
    // ended before it did is let go
    const SMALL_KEEP = 300;
    const smallOf = (rp) => { const s = rp.sm; return s && s.w === G.world && performance.now() - s.at < SMALL_KEEP ? s : (rp.sm = { w: G.world, at: 0, v: [0, 0, 0], p: [0, 0, 0] }); };
    // d more on what is kept: what is to be sent now, if it comes to enough, the rest of the rounding kept
    const addSmall = (s, k, d, enough) => {
      const a = s[k]; if (d[0] || d[1] || d[2]) { a[0] += d[0]; a[1] += d[1]; a[2] += d[2]; s.at = performance.now(); }
      if (!enough(a)) return null;
      const o = a.map(r2); s[k] = a.map((x, i) => x - o[i]); return o;
    };
    const MUCH_V = (a) => a[0] * a[0] + a[1] * a[1] + a[2] * a[2] > 1, MUCH_P = (a) => Math.abs(a[0]) + Math.abs(a[1]) + Math.abs(a[2]) > 0.05;
    // (what a blow aimed at a guest does to the host besides: worked out once the host is itself again)
    let later = [];
    const settle = () => { if (later.length) { const l = later; later = []; for (const f of l) { try { f(); } catch (e) { console.error(e); } } } };
    function withTarget(rp, fn, ghost) {
      tv0.copy(P.pos); tv1.copy(P.vel);
      const cr0 = P.crouching, wet0 = P.inWater, d0 = P.dead, w = G.world, nd = w.ndist, smk = P.smokeT, inv = P.stats.invis, gr = P.grapple.state, pile = P.pileState, gnd = P.grounded, stS = P.st.slow, stL = P.st.slowLv, stK = P.st.shock, pd = P.pullDir;
      SW.forEach((k, i) => { s0[i] = P[k]; if (BARE.includes(k)) P[k] = undefined; });
      // (its own rest between two gravity pulls, depth.js: not the host's; and the word on a shut shell is the host's own, K.handlers.mrf tells a guest)
      P.gravFreeAt = rp._gravFree > GM.time + 15 ? 0 : rp._gravFree || 0; P.pullDir = null; P.mirTip = true;
      SW.forEach((k, i) => { s1[i] = P[k]; });
      P.pos.copy(rp.to); P.vel.copy(rp.vel); countFx(rp); P.dead = !!ghost; K.swap = rp; K.swapDead = d0; K.ghost = !!ghost; P.smokeT = rp.ps & 16 ? 1 : 0; P.stats.invis = 0; P.grounded = !!rp.gnd; P.crouching = !!rp.cr; P.inWater = P.wetAt(rp.to);
      if (rp.field && rp.field.length === nd.length) w.ndist = rp.field;
      // (from nothing: a foe sets the longer of what is there and its own - against the host's own slow, a guest's shorter one was never told of)
      P.st.slow = 0; P.st.slowLv = 0; P.st.shock = 0; P.lent = true; // (lent: what shortens a status is the guest's own, taken on their page)
      const sm = ghost ? null : smallOf(rp);
      if (sm) { P.vel.x += sm.v[0]; P.vel.y += sm.v[1]; P.vel.z += sm.v[2]; P.pos.x += sm.p[0]; P.pos.y += sm.p[1]; P.pos.z += sm.p[2]; }
      const vx = P.vel.x, vy = P.vel.y, vz = P.vel.z, px = P.pos.x, py = P.pos.y, pz = P.pos.z;
      const tp = P.temps;
      swTemps.clear(); if (rp.ps & 128) swTemps.set('thornarmor', THORN); P.temps = swTemps;
      try { return fn(); } finally {
        const v = sm && addSmall(sm, 'v', [P.vel.x - vx, P.vel.y - vy, P.vel.z - vz], MUCH_V);
        if (v) K.send({ t: 'kick', v, q: oweFx(rp, { v }) }, rp.id);
        let o = null;
        const put = (k, v) => { (o || (o = {}))[k] = v; };
        SW.forEach((k, i) => { if (k === 'gravFreeAt') rp._gravFree = P[k]; else if (P[k] !== s1[i]) put(k, P[k] === undefined ? null : P[k]); P[k] = s0[i]; });
        if (P.st.slow > 0) { put('slow', P.st.slow); if (P.st.slowLv > 1) put('slowLv', P.st.slowLv); }
        if (P.st.shock > 0) put('shock', P.st.shock);
        P.st.slow = stS; P.st.slowLv = stL; P.st.shock = stK; P.lent = false;
        if (P.grapple.state !== gr) { put('gr', 1); P.grapple.state = gr; }
        if (P.pileState !== pile) { put('pile', 1); P.pileState = pile; }
        if (P.pullDir) put('pd', [r2(P.pullDir.x), r2(P.pullDir.y || 0), r2(P.pullDir.z)]);
        P.pullDir = pd;
        const dp = sm && addSmall(sm, 'p', [P.pos.x - px, P.pos.y - py, P.pos.z - pz], MUCH_P);
        if (dp) put('dp', dp);
        if (o && !ghost) K.send({ t: 'pfx', o, q: o.dp ? oweFx(rp, { p: o.dp }) : undefined }, rp.id);
        K.swap = null; K.ghost = false; w.ndist = nd; P.pos.copy(tv0); P.vel.copy(tv1); P.dead = d0; P.smokeT = smk; P.stats.invis = inv; P.grounded = gnd; P.crouching = cr0; P.inWater = wet0; P.temps = tp;
        settle();
      }
    }
    // (a gravity pull's warning: on the screen of the one it is for, depth.js)
    if (G.Depth) { G.Depth.gravWho = () => (K.swap ? K.swap.id : 0); G.Depth.gravTell = (e) => { if (K.swap) K.send({ t: 'gvw', n: e._nid }, K.swap.id); }; }
    // (a foe that jumps to somewhere near as it is hurt, depth.js: near the guest whose blow, fire or poison it was, not near the host)
    if (G.Depth) {
      const oh0 = G.Depth.onHurt;
      G.Depth.onHurt = function (e, info) {
        const by = !K.live || !info || K.swap ? 0 : info.remote !== undefined ? info.remote : info.src === 'dot' ? e._dotBy : 0, rp = by ? K.players.get(by) : null;
        if (!rp || !rp.to) return oh0.apply(this, arguments);
        const p0 = P.pos.clone(); P.pos.copy(rp.to);
        try { return oh0.apply(this, arguments); } finally { P.pos.copy(p0); }
      };
    }
    // fn: a blow looked at for the guest rp. One that is jumped (y: over what height, or K.hopY put on by fn itself) goes with the word that says how
    // high, and so do the throw and the slow it leaves, as a guardian's shock does (round, below): whoever is over it on their own page is let be
    const hopped = (rp, fn, y) => {
      const x = P.vel.x, vy = P.vel.y, z = P.vel.z, sl = P.st.slow; let j; K.hopY = y === undefined ? undefined : r2(y);
      try { fn(); } finally { j = K.hopY; K.hopY = undefined; }
      if (j === undefined) return;
      const v = [r2(P.vel.x - x), r2(P.vel.y - vy), r2(P.vel.z - z)], s = P.st.slow; P.vel.set(x, vy, z); P.st.slow = sl; if (K.ghost) return;
      if (v[0] || v[1] || v[2]) K.send({ t: 'kick', v, q: oweFx(rp, { v }), j }, rp.id);
      if (s > sl) K.send({ t: 'pfx', o: { slow: s }, j }, rp.id);
    };
    // a foe's move that may catch more than the one it goes for (foemoves.js MV.each): everyone else is looked at where they stand, each hurt as
    // their own page takes a blow. (During a guest's turn the host itself, and the other guests, once the host is itself again)
    if (G.FoeMoves) {
      const MV = G.FoeMoves, each0 = MV.each, low0 = MV.low, shake0 = MV.shake;
      MV.shake = (v) => { if (!K.swap) shake0(v); };
      // (what a blow shows is seen from where the host is, whoever it is aimed at)
      MV.at = () => (K.swap ? tv0 : P.pos);
      MV.heard = (p, r) => !K.live || MV.at().distanceTo(p) < (r || 22);
      MV.isMe = (id) => !K.live || !id;
      MV.aloud = (fn) => { if (!K.live) return fn(); const s0 = K.src; if (!s0) K.src = {}; K.ownS = (K.ownS || 0) + 1; try { return fn(); } finally { K.ownS--; K.src = s0; } };
      // (a move that is jumped asks whether whoever it looks at is over it, H.over: at a guest who was not when last heard of, how high that is goes with the blow)
      const over0 = MV.H.over; let each = false;
      MV.H.over = (t, y) => { const o = over0(t, y); if (!o && each && K.swap && t.isPlayer) K.hopY = r2(y + MV.H.OVER); return o; };
      const mine = (who) => Object.assign(MV.me(), { who }); // (who: that nobody is taken for the one beside them, MV.once)
      MV.low = () => (K.swap ? !!K.swap.cr : low0());
      MV.who = () => (K.swap ? K.swap.id : 0);
      // (who is up in the air: everyone in the room, each where this page has them; the mark goes with the one it is for - airguard.js)
      if (G.Air) {
        const A = G.Air, pl0 = A.players;
        A.players = () => { const L = pl0(); if (K.live && !K.swap) for (const rp of K.players.values()) if (rp.id !== 0) L.push({ id: rp.id, pos: rp.to || rp.pos, gnd: !!rp.gnd, dead: !!rp.dead, held: !!(rp.to && P.wetAt && P.wetAt(rp.to)) }); return L; };
        A.full = () => (K.swap ? K.swap.maxHp || 100 : P.stats.maxHp);   // (the health of whoever is looked at now)
        A.seen = (id) => { if (MV.isMe(id)) return K.swap ? tv0 : P.pos; const rp = K.players.get(id); return rp ? rp.pos || rp.to : null; };
      }
      MV.each = function (tgt, fn0) {
        if (!K.live) return each0(tgt, fn0);
        const fn = (t) => { if (!K.swap || !t.isPlayer) return fn0(t); const e0 = each; each = true; try { hopped(K.swap, () => fn0(t)); } finally { each = e0; } };
        const sw = K.swap;
        if (tgt.isPlayer) tgt.who = sw ? sw.id : 0;
        fn(tgt); if (!tgt.isPlayer && (sw || (!P.dead && !hostSafe()))) fn(mine(sw ? sw.id : 0));
        const rest = alivePlayers().filter((rp) => rp !== sw && !arrSafe(rp)), go = () => { for (const rp of rest) if (!rp.dead) withTarget(rp, () => fn(mine(rp.id))); };
        if (sw) later.push(() => MV.mirror(() => { if (!P.dead && !hostSafe()) fn(mine(0)); go(); })); else go();
      };
    }
    // The older blows of the foes, those that take a piece of the floor, an arc or the way they go (enemies.js E.all): everyone who stands in one, all of
    // it for each, as with the moves above. Looked at once a blow, at the moment it strikes: for those whose turn comes after the foe's own, it is stood
    // where it was then. What a blow keeps of each player is kept by who they are; what the foe does next goes by the one it goes for (lead), as alone
    {
      const all0 = E.all, per0 = E.per, got0 = E.got; let lead = true;
      E.many = () => K.live && K.players.size > 1 && !K.boutOn();
      const now = () => (K.swap ? K.swap.id : 0), who = (t) => (t.who === undefined ? now() : t.who);
      E.per = (o, t) => {
        if (!t.isPlayer || !E.many()) return per0(o, t);
        const m = o._per || (o._per = new Map()), k = who(t); let s = m.get(k); if (!s) m.set(k, (s = {})); return s;
      };
      E.got = (A, t, k) => { got0(A, t, k); if (lead) A[k || 'hit'] = true; };
      const mine = (id) => ({ pos: P.pos, eye: P.chestPos(), vel: P.vel, invisible: false, isPlayer: true, who: id });
      // (one that is jumped, at a guest: with the word that says how high - hopped, above)
      const look = (fn, t, o) => {
        const rp = K.swap, y = rp && t.isPlayer && o && o.low ? o.low(t) : undefined; if (y === undefined) return fn(t);
        hopped(rp, () => fn(t), y);
      };
      E.all = function (e, tgt, fn, o) {
        if (!E.many() || e.ally) return all0(e, tgt, fn, o);
        const sw = K.swap, id = now(), at = o && o.at, r = o && o.r !== undefined ? o.r + 0.5 : Infinity, c = r < Infinity ? at || e.pos : null, cx = c && c.x, cz = c && c.z, k = (o && o.k) || 'hit';
        const due = (i, p) => !(c && Math.hypot(p.x - cx, p.z - cz) > r) && !(o && o.A && o.A._per && (o.A._per.get(i) || 0)[k]);
        if (tgt.isPlayer) tgt.who = id;
        lead = true; look(fn, tgt, o); lead = false;
        try {
          if (!tgt.isPlayer && (sw || (!P.dead && !hostSafe())) && due(id, P.pos)) look(fn, mine(id), o);
          const rest = alivePlayers().filter((rp) => rp !== sw && !arrSafe(rp) && due(rp.id, rp.to)), host = !!sw && !K.swapDead && !hostSafe() && due(0, tv0);
          const go = () => {
            lead = false;
            try { if (host && !P.dead) look(fn, mine(0), o); for (const rp of rest) if (!rp.dead && K.players.get(rp.id) === rp) withTarget(rp, () => look(fn, mine(rp.id), o)); } finally { lead = true; }
          };
          if (!host && !rest.length) return;
          if (!sw) return go();
          const p = e.pos.clone(), yaw = e.yaw;
          later.push(() => { const q = e.pos.clone(), w = e.yaw; e.pos.copy(p); e.yaw = yaw; try { go(); } finally { e.pos.copy(q); e.yaw = w; } });
        } finally { lead = true; }
      };
    }
    if (G.EngBlow && G.EngBlow.wrap) { G.EngBlow.wrap(); G.EngBlow.wrapMoves(); }
    // A guardian's swing or rush (bosses.js Boss.each) goes through everyone in its way, not only the one it goes for. What a blow remembers of
    // the one it looks at is kept for each player apart: worn, whose marks are on o now and whose are laid by (n: which blow of the move; at the
    // next one all begin anew); WAY, where the weapon was when it last looked at them - nothing, unless that was a step ago
    const WORN = new WeakMap(), WAY = { _sw: 1, pa: 1 }, bv = V();
    const worn = (o, n, id) => {
      let m = WORN.get(o); if (!m) WORN.set(o, (m = { n, at: id, c: 0, by: new Map(), seen: new Map() }));
      if (m.n !== n) { m.n = n; m.at = id; m.by.clear(); m.seen.clear(); }
      m.c++; return m;
    };
    const wear = (o, m, own, id, c) => {
      const last = m.seen.get(id); if (c) m.seen.set(id, c);
      if (m.at === id) return;
      const was = m.by.get(m.at) || {}; for (const k in own) was[k] = o[k]; m.by.set(m.at, was);
      const now = m.by.get(id) || {}; for (const k in own) o[k] = k in now && !(c && WAY[k] && last !== c - 1) ? now[k] : own[k];
      m.at = id;
    };
    // (area: a blow that takes a piece of ground, looked at by its shape. The one it goes for has all of it, anyone else in it K.BESIDE of it - hurtPlayer
    // below, by b._part: k, how much; low, h: over what height it is jumped, and how high their feet are. b.aside: the floor it is aimed at, while
    // it is somebody else's turn, bosses.js over. One aimed at a mercenary, or at one of yours, has the players who stand in it too)
    K.BESIDE = 0.6;
    const round = (b, fn, o, n, own, o2, own2, area, low) => {
      const u = b.hu, H = G.Hunt, st = BS.swapMerc || (u && H.swapT) || null;
      // (at a mercenary, a decoy, one of yours: as alone, it is theirs only)
      if (!K.live || (st && (!area || st.decoy))) return fn();
      const sw = K.swap, me = st ? 'm' : sw ? sw.id : 0, m = o && worn(o, n, me), m2 = o2 && worn(o2, 0, me), c = m && m.c, c2 = m2 && m2.c, y = area ? b.floorOf(99) : 0;
      const as = (id, turn) => { if (m) wear(o, m, own, id, turn && c); if (m2) wear(o2, m2, own2, id, turn && c2); };
      const part = (k, f, lo) => {
        if (!area) return f();
        const q = b._part, a = b.aside, t = K.swap, x = P.vel.x, vy = P.vel.y, z = P.vel.z; b.aside = k < 1 ? { y } : undefined;
        const w = b._part = { k, low: lo, h: lo === undefined ? 0 : b.over(99) };
        try { f(); } finally { b._part = q; b.aside = a; }
        // (thrown by a shock that is jumped: with the word that says how high, as the blow is - so whoever is over it on their own page is not)
        if (w.j === undefined || !t || K.ghost || (u && u.miss)) return;
        const v = [r2(P.vel.x - x), r2(P.vel.y - vy), r2(P.vel.z - z)]; P.vel.set(x, vy, z);
        if (v[0] || v[1] || v[2]) K.send({ t: 'kick', v, q: oweFx(t, { v }), j: w.j }, t.id);
      };
      as(me, true); part(1, fn, st ? undefined : low);
      const rest = alivePlayers().filter((rp) => (st || rp !== sw) && !arrSafe(rp)); if (!rest.length && !sw && !st) return;
      // (what their floor keeps from them, huntup.js, leaves them where they are too)
      const look = () => { bv.copy(P.vel); if (u) u.miss = false; part(K.BESIDE, fn, low); if (u && u.miss) P.vel.copy(bv); };
      const one = (id, run) => {
        const miss = u && u.miss, st = b._stood, sx = b._sx, sz = b._sz; as(id, true); b._sx = NaN;
        try { run(); } finally { as(me); if (u) u.miss = miss; b._stood = st; b._sx = sx; b._sz = sz; }
      };
      // (a blow on one of them does not shake the host's screen)
      const still = (f) => { const own = Object.prototype.hasOwnProperty.call(P, 'addShake'), s = P.addShake; P.addShake = () => {}; try { f(); } finally { if (own) P.addShake = s; else delete P.addShake; } };
      const guests = (f) => { for (const rp of rest) if (!rp.dead && K.players.get(rp.id) === rp) one(rp.id, () => withTarget(rp, () => still(f))); };
      if (!sw && !st) { if (u) H.really(() => guests(() => H.within(look))); else guests(look); return; }
      const on = u ? H.again() : (f) => f(), out = (f) => (G.FoeMoves && G.FoeMoves.mirror ? G.FoeMoves.mirror(f) : f()), act = b.act;
      later.push(() => {
        if (b.dead) return;
        // (its move may have ended with the blow: how high a floor it gets to is that move's)
        const now = b.act; if (area) b.act = act;
        try { out(() => { if (!P.dead && !hostSafe()) one(0, () => on(look)); guests(() => on(look)); }); } finally { if (area) b.act = now; }
      });
    };
    BS.Boss.prototype.each = function (o, n, own, fn, o2, own2) { round(this, fn, o, n, own, o2, own2); if (G.EngBlow) G.EngBlow.look(this, false, fn, o, n, own, o2, own2); };
    BS.Boss.prototype.area = function (fn, o, n, own, low, o2, own2) { round(this, fn, o, n || 0, own, o2, own2, true, low); if (G.EngBlow) G.EngBlow.look(this, true, fn, o, n, own, o2, own2); };
    // ---------------- foes go for whoever is nearest (a little stickiness so they do not flip between two) ----------------
    // (one in the lift chamber who has never stepped out of it is nobody's to go for: coop/arrival.js, arrival.js)
    const arrSafe = (rp) => !!(K.arrSafe && K.arrSafe(rp)), hostSafe = () => !!(G.Arrival && G.Arrival.mine());
    const UNSEEN = 1e4; // (added to the distance of one who is unseen: farther than anyone seen, nearer than nobody)
    // (不屈の城塞, before all else: the nearest of those whose it is)
    const E0 = G.enemies, mineT = E0.taunted, by = (e, rp) => !!rp.bz && !rp.dead && !arrSafe(rp) && e.pos.distanceTo(rp.to) < E0.TAUNT;
    const tauntOf = (e) => {
      let r = !hostSafe() && mineT(e) ? 0 : null, bd = r === 0 ? e.pos.distanceTo(P.pos) * (e._cp === 0 ? 0.8 : 1) : Infinity;
      for (const rp of alivePlayers()) if (by(e, rp)) { const d = e.pos.distanceTo(rp.to) * (e._cp === rp.id ? 0.8 : 1); if (d < bd) { bd = d; r = rp; } }
      return r;
    };
    E0.taunted = (e) => (K.live && K.swap ? by(e, K.swap) : mineT(e));
    E0.tauntAny = (e) => (K.live && !K.swap ? tauntOf(e) !== null : E0.taunted(e));
    function pick(e) {
      const tb = tauntOf(e); if (tb !== null) { e._cp = tb ? tb.id : 0; return tb || null; }
      // given away by someone's shots (E.heardShot / K.remoteShot): it goes for the one who fired, while that lasts
      if (e.spotT > 0 && e._spotBy !== undefined) {
        if (e._spotBy === 0) { if (!P.dead) { e._cp = 0; return null; } }
        else { const rp = K.players.get(e._spotBy); if (rp && !rp.dead && !arrSafe(rp)) { e._cp = rp.id; return rp; } }
      }
      const hs = P.dead || hostSafe();
      let best = hs ? null : 0, bd = hs ? 1e9 : e.pos.distanceTo(P.pos);
      if (e._cp === 0) bd *= 0.8;
      // one who is unseen (the skill, the potion, the boon, smoke: core.js ps 16) is gone for only when nobody it can see is left: a foe
      // nearest to an unseen player goes for the nearest one it sees instead of wandering by the unseen one (solo: the mercenary, enemies.js target)
      if (!hs && (P.stats.invis > 0 || P.smokeT > 0)) bd += UNSEEN;
      for (const rp of alivePlayers()) {
        if (arrSafe(rp)) continue;
        let d = e.pos.distanceTo(rp.to); if (e._cp === rp.id) d *= 0.8;
        if (rp.ps & 16) d += UNSEEN;
        if (d < bd) { bd = d; best = rp.id; }
      }
      e._cp = best;
      return best ? K.players.get(best) : null;
    }
    const upd = Ep.update;
    Ep.update = function (dt) {
      if (!K.live || this.dying || this.ally) return upd.call(this, dt);
      const rp = pick(this);
      if (!rp) { this.barLOS = undefined; return upd.call(this, dt); }
      const r = withTarget(rp, () => upd.call(this, dt));
      // its own sight (hasLOS) is toward that guest now: whether the host sees it, for its health bar, is looked at apart (enemies.js updateBars)
      this._blT = (this._blT || 0) - dt;
      if (this._blT <= 0 || this.barLOS === undefined) { this._blT = 0.2 + Math.random() * 0.1; this.barLOS = !this.removed && !!G.world && G.world.los(V(this.pos.x, this.pos.y + this.height * 0.7, this.pos.z), P.chestPos()); }
      return r;
    };
    // what had left a foe's hand when it was stopped goes on toward the one that foe goes for, as its own turn would (foemoves.js)
    if (G.FoeMoves) G.FoeMoves.toward = (e, fn) => { const rp = K.live && !e.ally ? pick(e) : null; return rp ? withTarget(rp, fn) : fn(); };
    // each guest gets a path field of its own, so foes find the way round walls to them as well
    function updateFields(dt) {
      K._fT = (K._fT || 0) - dt;
      if (K._fT > 0) return;
      K._fT = 0.3;
      const w = G.world; if (!w || !w.ndist) return;
      const nd = w.ndist;
      for (const rp of alivePlayers()) {
        if (!rp.field || rp.field.length !== nd.length) rp.field = new nd.constructor(nd.length).fill(Infinity);
        w.ndist = rp.field;
        try { w.updateFlow(rp.to.x, rp.to.z, rp.to.y); } finally { w.ndist = nd; }
      }
    }
    // a blow on "the player" during a swap belongs to the guest
    const dp = C.damagePlayer;
    C.damagePlayer = function (amount, info) {
      const rp = K.swap;
      if (!rp) return dp.call(C, amount, info);
      if (K.ghost) return 0;
      const i = info || {}, a = i.attacker;
      if (arrSafe(rp)) return 0; // (that guest in the lift chamber: arrival.js)
      if (G.Shrine && G.Shrine.blockHurt && G.Shrine.blockHurt(i, rp.to || rp.pos)) return 0; // (a foe of the trial, the shrine's veil between it and that guest: shrine.js)
      // (the foe that struck goes with it - its id, where it stood and its size: what the guest's page counts of it is what solo counts, a 擲弾兵's
      // weakness to one close by, thorns on it)
      const ai = a && a.pos && !a.isPlayer ? [a._nid != null ? a._nid : -1, r2(a.pos.x), r2(a.pos.z), r2(a.radius || 0.5)] : undefined;
      const bl = G.Blame.of(i, i.src || 'melee'); // (whose blow and what: worked out here, where the foe is)
      K.send({ t: 'dmg', a: r2(amount), s: i.src, e: i.elem, l: i.el || (i.src !== 'dot' && i.src !== 'react' && a && a.elAtk) || undefined, f: i.fixed ? 1 : 0, p: i.pos ? [r2(i.pos.x), r2(i.pos.y), r2(i.pos.z)] : null, n: a && a.def ? a.def.name : null, ai, w: bl.who || undefined, k: bl.what, tl: K.tollOf(i), j: K.hopY }, rp.id);
      // (what the guest is taken to have lost: the blow as its armour lets it through, by the share it last said - a foe that drinks blood heals by that)
      return amount * (rp.tk >= 0 ? rp.tk : 1);
    };
    K.handlers.tk = function (m, from) { const rp = K.players.get(from); if (rp && m.r >= 0 && m.r <= 5) rp.tk = +m.r; };
    // the foes' frenzy keeps its clock while the host has a menu up: in co-op time stops for nobody's menu (game.js counts it only while playing)
    const ue = GM.updateEnrage;
    GM.updateEnrage = function (dt) {
      if (K.downWait) return; // (everyone left is down and the run is held for the one cut off: nobody there could fight on, back.js K.holdWipe)
      if (!K.live || GM.state === 'playing') return ue.call(GM, dt);
      const s = GM.state; GM.state = 'playing';
      try { return ue.call(GM, dt); } finally { GM.state = s; }
    };
    // the guardian: one player per attack, as with the mercenary; an area blow also catches whoever stands near its centre
    const bu = BS.update;
    // (a blow that has hold of whoever it caught: carried in an arm, drawn in on a chain or a tongue. b._cpRp: the guest it was last run for,
    // null - the host)
    const holds = (b) => !!((b.act && (b.act.held || b.act.pulled > 0)) || (b.grab && b.grab.held));
    const runFor = (b, rp, dt, ghost) => { b._cpRp = rp || null; if (rp) return withTarget(rp, () => bu.call(BS, dt), ghost); try { return bu.call(BS, dt); } finally { settle(); } }; // (settle: what a blow at the mercenary left to be looked at, round)
    const lost = (rp) => rp.dead || K.players.get(rp.id) !== rp;
    BS.update = function (dt) {
      const b = BS.active;
      if (!K.live || !b || b.dead) return bu.call(BS, dt);
      const hd = holds(b), was = b._cpRp;
      // (the guest it holds has fallen, or left: it does not take the host in their place)
      if (hd && was && lost(was)) return runFor(b, was, dt, true);
      // (an elite hunt's guardian goes for whom a foe would: pick above, then the foe's own rule on that one, hunt.js H.aim)
      if (b.hu) {
        const ai = b.hu.ai || (b.hu.ai = { pos: b.pos }); ai.pos = b.pos;
        const rp = hd ? was : pick(ai);
        return runFor(b, rp && !rp.dead ? rp : null, dt);
      }
      const has = !!b.act;
      if (has && !b._cpHad && !b.act.airB) { // (a blow into the air stays with the one it was chosen for)
        const all = alivePlayers().map((p) => p.id); if (!P.dead) all.push(0);
        b._cpT = all.length ? all[Math.floor(Math.random() * all.length)] : 0;
        { const tb = tauntOf(b); if (tb !== null) b._cpT = tb ? tb.id : 0; }
      }
      if (!has) { const near = alivePlayers(); let bi = P.dead ? -1 : 0, bd = P.dead ? 1e9 : b.pos.distanceTo(P.pos); for (const p of near) { const d = b.pos.distanceTo(p.to); if (d < bd) { bd = d; bi = p.id; } } b._cpT = bi;
        // (one of them stays up in the air and it could strike there: it looks to them, unless 不屈の城塞 draws it)
        if (b.airId && G.Air) { const tb = tauntOf(b); if (tb !== null) b._cpT = tb ? tb.id : 0; else { const u = G.Air.bossSees(b, (id) => (id ? near.some((p) => p.id === id) && K.players.get(id).to : !P.dead && P.pos)); if (u !== null) b._cpT = u; } }
      }
      b._cpHad = has;
      const rp = b._cpT > 0 && K.players.get(b._cpT);
      // (the last guardian's gravity reversal holds its victim for seconds, with a landing of its own: it stays on the host's character.
      // Its change of form carries everyone up to the sky stage and runs on every machine for its own player (client.js puppet): never
      // on a guest's place here. Run there, the frame that let the host go - the lift's speed set to none - had it put back when the
      // guest's place was given back, and the host was carried up for ever)
      const held = (b.gravBusy && b.gravBusy() && !P.dead) || b.state === 'transform';
      // (a lift left on the host with nothing holding it - no change of form, no gravity reversal - is let go)
      if (P.liftVy != null && !held && !K.swap) { P.liftVy = null; P.dragT = 0; }
      return runFor(b, rp && !rp.dead && !held ? rp : null, dt);
    };
    const hp = BS.Boss.prototype.hurtPlayer;
    BS.Boss.prototype.hurtPlayer = function (dmg, src, pos, elem) {
      const sw = K.swap, q = this._part;
      if (K.live && q) {
        // (looked at by its shape: whoever else is in it has their own turn. A shock that is jumped goes with how high their feet are to be for that: client.js)
        if (sw && q.low !== undefined) q.j = K.hopY = r2(P.pos.y - q.h + q.low);
        try { return hp.call(this, q.k < 1 ? dmg * q.k : dmg, src, pos, elem); } finally { K.hopY = undefined; }
      }
      hp.call(this, dmg, src, pos, elem);
      if (!K.live || !pos || this.dead || (src !== 'aoe' && src !== 'explosion')) return;
      // (a great foe's: what a decoy took catches nobody beside it, as alone; nor anyone under the floor it is struck on, huntup.js)
      if (this.hu && G.Hunt.swapT && G.Hunt.swapT.decoy) return;
      const fl = this.hu ? (this.hu.s || 0) - G.Hunt.LEV - 0.1 : -Infinity;
      const a0 = this.parts[0] && this.parts[0].pos ? this.parts[0] : this, ai = [-1, r2(a0.pos.x), r2(a0.pos.z), r2(a0.radius || 0.5)];
      for (const rp of alivePlayers()) {
        if (rp === sw || arrSafe(rp) || rp.to.y < fl) continue;
        if (Math.hypot(rp.to.x - pos.x, rp.to.z - pos.z) < BS.SPLASH_R && Math.abs(rp.to.y - pos.y) < 4) K.send({ t: 'dmg', a: r2(dmg * this.dmgScale * K.BESIDE), s: src, e: elem, p: [r2(pos.x), r2(pos.y), r2(pos.z)], n: this.def.name, ai, w: this.def.name, k: G.Blame.now(this.parts[0]) || undefined, tl: K.tollOf({ attacker: this.parts[0] }) }, rp.id);
      }
      if (sw && !K.swapDead && tv0.y >= fl && Math.hypot(tv0.x - pos.x, tv0.z - pos.z) < BS.SPLASH_R && Math.abs(tv0.y - pos.y) < 4) {
        const a = dmg * this.dmgScale * K.BESIDE, by = this.parts[0], at = pos.clone(), blA = G.Blame.now(by) || undefined;
        later.push(() => dp.call(C, a, { src, attacker: by, pos: at, elem, blA }));
      }
    };
    // a guardian is built the same on both sides, then its pose is sent out node by node
    const bs = BS.start;
    BS.start = function (id, level, world) {
      if (!K.live) return bs.call(BS, id, level, world);
      const bi = BS._mbIdx | 0, nb = BS._mbN | 0; // (one of a group: its place in it and how many - multiboss.js)
      const seed = (GM.seed ^ G.U.hashStr('bossbody' + GM.area + (bi ? '/' + bi : ''))) >>> 0;
      const b = K.seeded(seed, () => bs.call(BS, id, level, world));
      const k = K.hpScale();
      b.maxHp *= k; b.hp = b.maxHp;
      for (const p of b.parts) if (Object.getOwnPropertyDescriptor(p, 'hp').writable) { p.maxHp = (p.maxHp || 0) * k; p.hp = (p.hp || 0) * k; }
      // (the twin knights keep their health on b.K[i].hp/maxHp, not on the parts; the guests take both from each snapshot's part rows, so scaling them here is enough)
      b.mbI = bi;
      b.parts.forEach((p, i) => { p._nid = BS.nid(bi, i); });
      K.bossNodes = b._kNodes = K.nodesOf(b);
      K._bossLast = b._kLast = [];
      K.bossReady(b);
      // (shot off, it lets go outside its own turn: whoever it holds is the one let go, not the host)
      if (b.letGo) { const lg = b.letGo; b.letGo = function () { const rp = K.live && !K.swap && holds(b) ? b._cpRp : null, a = arguments; return rp ? withTarget(rp, () => lg.apply(b, a), lost(rp)) : lg.apply(b, a); }; }
      // (a guest's gravity reversal runs on the guest's own machine)
      if (b.startLift) { const s = b.startLift; b.startLift = function () { if (!K.swap) return s.call(b); }; }
      K._bs = b._kBs = { t: 'bstart', id, level, seed, hp: b.hp, mx: b.maxHp, n: K.bossNodes.length, bi, nb };
      K.send(K._bs);
      return b;
    };
    // ---------------- things the foes make: every player's own copy flies and hits on its own machine ----------------
    const sp = C.spawnProjectile;
    C.spawnProjectile = function (o) {
      if (K.live && o.owner === 'enemy' && o.homing) o.hw = K.swap ? K.swap.id : 0; // (who it bends after: C.homeTo, fxsync.js)
      if (K.live && o.owner === 'enemy' && o.explode) { if (o.info && o.info.elem) o.xel = o.info.elem; o.info = Object.assign({}, o.info, { pjx: 1 }); } // (xel: what its blast leaves on whoever it catches)
      const p = sp.call(C, o);
      if (K.live && o.owner === 'enemy') K.send({ t: 'pj', o: K.plain(o) });
      return p;
    };
    const zn = C.zone;
    C.zone = function (pos, r, dur, kind, dps, opts) {
      const z = zn.call(C, pos, r, dur, kind, dps, opts);
      if (K.live && opts && opts.enemy) K.send({ t: 'zn', a: [K.vec(pos), r, dur, kind, dps], o: K.plain(opts) });
      return z;
    };
    const ex = C.explode;
    C.explode = function (pos, r, dmg, info) {
      const sw = K.swap, res = ex.call(C, pos, r, dmg, info);
      if (K.live && info && info.enemy && !info.pjx) {
        const m = { t: 'bm', a: [K.vec(pos), r, dmg], o: K.plain(info), h: 1 };
        if (!sw) K.send(m);
        else {
          // (gone off as a foe went for a guest: that one's share is worked out above, where it stands. Everyone else in it takes theirs
          // too - the other guests on their own pages, the host once it is itself again)
          for (const id of K.players.keys()) if (id) K.send(id === sw.id ? Object.assign({}, m, { h: 0 }) : m, id);
          if (!K.swapDead) {
            const at = pos.clone(), o = info;
            later.push(() => { const d = P.pos.distanceTo(at); if (d < r + 0.4 && !(P.pos.y > o.top) && C.blastReaches(at)) C.damagePlayer(dmg * (1 - 0.5 * d / (r + 0.4)), { src: 'explosion', pos: at, attacker: o.attacker, elem: o.elem, blW: o.blW, blA: o.blA, tl: o.tl }); });
          }
        }
      }
      return res;
    };
    const tg = FX.telegraph, tl = FX.teleLine;
    // (sent in real seconds: a guardian whose clock runs fast fills its warnings as fast, FX.teleK - a guest, without that clock, saw them still filling as the blow fell)
    const real = (dur) => dur / (FX.teleK || 1);
    // every warning given out has a number and is followed until it goes: one that moves or turns with whoever gathers it, and one called off
    // half way, do the same on the guests' pages (sendTeles, each net beat; K.handlers.tv, fxsync.js). What lies on the floor is read, not
    // what moved it: some guardians move it by hand
    let teN = 0, teEnd = [];
    const teles = new Map(); // the pool's entry -> { n, x, y, z, ry }: as the guests have it
    const teleOut = (o, n) => {
      const s = teles.get(o); if (s) { teEnd.push(s.n); teles.delete(o); } // (its entry taken for another warning: the old one is over)
      if (n && o && o.m) { const p = o.m.position; teles.set(o, { n, x: p.x, y: p.y, z: p.z, ry: o.m.rotation.y }); }
      return o;
    };
    function sendTeles() {
      const mv = [];
      for (const [o, s] of teles) {
        if (!o.active) { teles.delete(o); if (o.t < o.ml - 0.05) teEnd.push(s.n); continue; } // (run out by itself: it does so there too)
        const p = o.m.position, ry = o.m.rotation.y;
        if (Math.abs(p.x - s.x) < 0.02 && Math.abs(p.y - s.y) < 0.02 && Math.abs(p.z - s.z) < 0.02 && Math.abs(ry - s.ry) < 0.01) continue;
        s.x = p.x; s.y = p.y; s.z = p.z; s.ry = ry;
        mv.push([s.n, ...K.vec(p), Math.round(ry * 1000) / 1000]);
      }
      if (mv.length || teEnd.length) { K.send({ t: 'tv', m: mv, e: teEnd }); teEnd = []; }
    }
    const mil = (q) => q.map((v) => Math.round(v * 1000) / 1000);
    FX.telegraph = function (p, r, dur, color, fan, clip) { const n = K.live ? ++teN : 0; if (n) K.send({ t: 'tg', n, f: FX.foeClk ? 1 : 0, a: [K.vec(p), r, real(dur), color].concat(fan || clip ? [fan ? mil(fan) : 0] : [], clip ? [mil(clip)] : []) }); return teleOut(tg.call(FX, p, r, dur, color, fan, clip), n); };
    FX.teleLine = function (a, b, width, dur, color, clip) { const n = K.live ? ++teN : 0; if (n) K.send({ t: 'tl', n, f: FX.foeClk ? 1 : 0, a: [K.vec(a), K.vec(b), width, real(dur), color].concat(clip ? [mil(clip)] : []) }); return teleOut(tl.call(FX, a, b, width, dur, color, clip), n); };

    // ---------------- areas ----------------
    const ea = GM.enterArea;
    GM.enterArea = function (n, kind) {
      // (the host's own run, alone: solo's area - unless friends wait to come in at this one: then the run is a shared one from here, core.js K.takeWaiting)
      // (a record taken up together, K.begin: everyone comes into it as one coming into a run under way does, with what was kept for them)
      const late = K._lateAll ? [...K.players.values()].filter((rp) => rp.id) : !K.live && K.takeWaiting ? K.takeWaiting() : null;
      if (K._lateAll) for (const rp of late) { rp.seen = performance.now(); rp.waitT = rp.seen + 30000; }
      if (!K.live) return ea.call(GM, n, kind);
      known.clear(); K._cleared = false; K._engaged = false; K._objKey = '';
      if (P.dead) K.rise(P.pos, P.stats.maxHp * 0.5, false);
      K._svT = undefined;
      K.tollFix(); // (what everyone's boons do to the areas and the foes, as this one is built: toll.js)
      K._pcUsed = K.chestMul(); // (how many it is built for: kept, one coming in later builds with the same)
      ea.call(GM, n, kind);
      scaleFoes();
      K.clearBossObjsHost();
      // (ob: the objective panel as built here - the foes counted for every player - shown on the guest's page from the start, not its own count first)
      const am = { t: 'area', n, kind, seed: GM.seed, diff: G.Run.cur.id, lv: G.Run.cur.lv, of: G.Run.legacy ? 1 : 0, fl: (GM.run && GM.run.fields) || null, fp: K.fingerprint(), fi: K.fpInfo(), fk: K.fpKinds(), pc: K._pcUsed || 1, ob: K.objSnap(), rt: GM.run && !GM.run.lobby ? +(GM.run.playT || 0).toFixed(2) : undefined, lk: K._lootK && K._lootK.a === n ? K._lootK.k : undefined, ri: K.runId(), ws: K._tollA };
      K._fpArea = [am.fp, am.fi, am.fk]; // (the area as built: what one coming in later builds too - its clear's gates come after, with the word of it)
      K._fpSigArea = { n, s: K.fpSig() }; // (each thing in the way as built: said back to a guest whose world differs, K.handlers.fpq)
      if (late) { for (const id of K.players.keys()) if (id && !late.some((rp) => rp.id === id)) K.send(am, id); } else K.send(am);
      // (those who waited: the area as it now stands, as one coming into a run under way is given it)
      if (late) for (const rp of late) { if (K.players.has(rp.id)) K.lateJoin(rp.id, rp.name); }
      K.tollTo();
    };
    // ---------------- more players, more foes (not tougher ones) ----------------
    // Each wave grows by the same share for every player beyond the first. The extra foes are drawn from the area's own pool with a stream of their own, so the seeded rolls
    // the guests make while they build the area (altars, doors ...) stay exactly what the host's are. Past the ceiling the rest becomes toughness, as it does for one player.
    // Each player's share of a foe's things (sync.js G.Haul.share) is what one player alone would have over how many foes there are
    // now: the foes as drawn for one over the foes after the extra (the ceiling can hold the extra back - the rest is toughness, which
    // brings no more things). An area without waves: one over the share the extra foes come in by. Sent with the area (lk).
    // (the elite hunt's great foes are as many alone as together: their health grows by the share more foes would bring, hunt.js)
    GM.partyHp = () => (K.live ? 1 + Math.max(0, K.foeExtra()) : 1);
    BS.party = () => (K.live ? Math.max(1, K.players.size) : 1);
    // (a guardian of the elite hunt that wakes rises on every screen: client.js hw)
    if (G.Hunt) { const hw0 = G.Hunt.wake; G.Hunt.wake = function (b) { const was = !!(b.hu && b.hu.awake), r = hw0.apply(this, arguments); if (K.live && !was) K.send({ t: 'hw', bi: b.mbI | 0 }); return r; };
      G.Hunt.held = function (b, t, ice, gone) { if (K.live) K.send({ t: 'hh', bi: b.mbI | 0, s: Math.round(t * 10) / 10, ice: ice ? 1 : 0, g: gone || [] }); }; }
    function scaleFoes() {
      const O = GM.objective, x = K.foeExtra();
      K._lootK = { a: GM.area, k: 1 / (1 + Math.max(0, x)) };
      if (!O || !O.waves || !(x > 0)) return;
      const total0 = O.waves.reduce((s, w) => s + w.n, 0);
      if (!total0) return;
      const pool = GM.enemyPool(GM.area), rng = new G.RNG((GM.seed ^ G.U.hashStr('coopfoes' + GM.area)) >>> 0);
      const want = Math.round(total0 * (1 + x)), ceil = Math.max(total0, GM.FOE_MAX + 6 * (K.players.size - 1));
      const add = Math.max(0, Math.min(want, ceil) - total0);
      let left = add;
      O.waves.forEach((wv, i) => {
        const e = i === O.waves.length - 1 ? left : Math.min(left, Math.round(add * wv.n / total0));
        for (let k = 0; k < e; k++) wv.defs.push(rng.weighted(pool, (p) => p[1])[0]);
        wv.n += e; left -= e;
      });
      O.total = total0 + add;
      K._lootK = { a: GM.area, k: total0 / (total0 + add) };
      if (want > total0 + add) GM.areaMods.hp *= Math.min(2, want / (total0 + add));
    }
    // a wave's coming: the guests' pages run no waves of their own, so its word, banner and bell, its marked foes and the boons that answer
    // a wave (data_buffs.js onWave) are told to them (wv)
    const sw = GM.startWave;
    GM.startWave = function () {
      const O = GM.objective, w0 = O ? O.wave : 0;
      const r = sw.apply(GM, arguments);
      if (K.live && O && O === GM.objective && O.wave > w0) {
        const tg = E.list.filter((e) => e.alive && e.marked && e.waveNo === O.wave).map((e) => [O.champion ? 1 : 0, e.def.name]);
        K.send({ t: 'wv', ar: GM.area, k: O.kind, w: O.wave, n: O.waves.length, tg });
      }
      return r;
    };
    // the steady stream of a survival area grows the same way
    function surviveStream(dt) {
      const O = GM.objective, x = K.foeExtra();
      if (!O || O.kind !== 'survive' || !(x > 0) || GM.areaCleared || !(O.wave > 0) || O.t >= O.dur - 0.5) return;
      K._svT = (K._svT === undefined ? 2.5 : K._svT) - dt;
      if (K._svT > 0) return;
      K._svT = Math.max(1.6, 3.6 - GM.area * 0.03) / x;
      const hostile = E.list.filter((e) => e.alive && !e.boss && !e.ignoreCount && e.def.id !== 'mimic_gold').length;
      if (hostile < 28 + 8 * (K.players.size - 1)) { const e = GM.spawnEnemy({ wave: true }); if (e) { e.waveFoe = true; O.spawned++; } }
    }
    // foes appear around a player picked at random, not only around the host (an area is big: a guest on the far side would otherwise meet none)
    const se = GM.spawnEnemy;
    GM.spawnEnemy = function (opts) {
      opts = opts || {};
      const near = K.live && !opts.at ? alivePlayers() : [];
      const k = near.length ? Math.floor(Math.random() * (near.length + (P.dead ? 0 : 1))) : -1;
      if (k < 0 || k >= near.length) return se.call(GM, opts);
      const p0 = P.pos.clone(); P.pos.copy(near[k].to);
      try { return se.call(GM, opts); } finally { P.pos.copy(p0); }
    };
    K.go = function (n, kind) {
      if (GM.transitioning || n !== GM.area + 1) return;
      GM.transitioning = true;
      G.sfx.whoosh(0.8, 0.8);
      document.getElementById('fade').classList.add('on');
      setTimeout(() => { try { GM.enterArea(n, kind); } catch (e) { console.error(e); } (GM._warmP || Promise.resolve()).then(() => { GM.transitioning = false; document.getElementById('fade').classList.remove('on'); }); }, 650);
    };
    K.handlers.gate = (m) => K.go(m.n, m.kind);
    // ---------------- what a guest's choice at an event brings into the world (client.js eventRun) ----------------
    // the foes it calls up come round that guest; an ambush is kept here, and the chest it leaves once they are down is set before that guest
    K.handlers.evw = function (m, from) {
      const rp = K.players.get(from); if (!rp || m.ar !== GM.area || GM.transitioning || !G.world) return;
      const p0 = P.pos.clone(); P.pos.copy(rp.to);
      try { for (const o of m.sp || []) { const q = Object.assign({}, o); if (o.d) q.def = G.ENEMY_BY_ID[o.d]; delete q.d; se.call(GM, q); } } finally { P.pos.copy(p0); }
      if (m.amb) { GM.ambushReward = true; K._amb = { from, area: GM.area, who: K.dealer(from) }; } // (who: whose the chest will be, gone by then or not - event.js)
    };
    // A chest an event sets down (GM.spawnChestNear) goes up on every side alike, at the same place in the world's list (what chests are
    // known by, sync.js); one a guest's choice sets down is asked for (chq) and set down here where that guest found room for it.
    const pch = G.Props.chest, scn = GM.spawnChestNear;
    // (one who comes in later builds the area afresh and is told of them again, out of the world's list - sync.js catchUp)
    const chestOut = (a) => K.send({ t: 'chn', a, i: G.world.interactables.length - 1, ar: GM.area });
    // (deal: the chest of a deal in an encounter - whoever made it has it, event.js K.dealChest)
    GM.spawnChestNear = function (tier, at0, deal) {
      if (!K.live) return scn.call(GM, tier, at0, deal);
      let at = null, p0 = null, c = null;
      // (the reward of an ambush a guest sprang: before that guest)
      const by = K._amb && K._amb.area === GM.area && !GM.ambushReward ? K._amb : null, rp = by ? K.players.get(by.from) : null;
      if (K._amb && !GM.ambushReward) K._amb = null;
      if (rp && !rp.dead && !at0) { p0 = [P.pos.clone(), P.yaw, P.pitch]; P.pos.copy(rp.to); P.yaw = rp.yaw; P.pitch = 0; }
      G.Props.chest = function (w, x, z, y, ry, t) { c = pch.apply(this, arguments); at = [r2(x), r2(z), r2(y), r2(ry), t]; return c; };
      try { return scn.call(GM, tier, at0, deal); } finally { G.Props.chest = pch; if (p0) { P.pos.copy(p0[0]); P.yaw = p0[1]; P.pitch = p0[2]; } if (at) chestOut(at); if (c && deal) K.dealChest(c, by ? by.who : null); }
    };
    K.handlers.chq = function (m, from) {
      const w = G.world; if (!w || m.ar !== GM.area || GM.transitioning) return;
      // (the guardian's fall has played out on that page and not here yet: its chests come first, in the same order everywhere - sync.js)
      if (K.fallOn && K.fallOn()) { K._chqL.push([m, from]); return; }
      const a = m.a, c = pch.call(G.Props, w, a[0], a[1], a[2], a[3], a[4]); w.flushDeferred();
      G.fx.smoke(V(a[0], a[2], a[1]), 8, 1, 0x8a7a50, 0.5, 1);
      chestOut(a);
      if (m.d) { c.deal = 1; K.dealChest(c, K.dealer(from)); }
    };
    K.handlers.engage = () => K.toHall();
    // Down with everyone in the room: a new run, into the record chosen (slot; 0 - the first empty one, core.js saveRun), or - resume - the
    // run in that record taken up, from the entrance of its area (what was done in the middle of it, alone, is let go: the area is made for
    // as many as are here). Everyone comes into a run taken up as into one under way, with what the record keeps for them (K.lateJoin)
    K.begin = function (slot, resume) {
      const rec = resume ? GM.loadRun(slot) : null;
      if (resume && !(rec && rec.run)) return false;
      if (rec) {
        if (rec.mid) { delete rec.mid; localStorage.setItem(GM.runKey(slot), JSON.stringify(rec)); }
        const df = rec.run.diff; if (df && G.Run.DIFFS[df.id]) K.diff = { id: df.id, lv: df.lv | 0 };
      }
      K.holdEarly(); K._gtLast = null;
      K.started();
      K.send(rec ? { t: 'go', rs: 1, a: rec.area } : { t: 'go' });
      if (!rec) { GM.startRun(K.diff, slot || GM.firstEmptySlot() || 0); return true; }
      K._lateAll = 1;
      try { GM.continueRun(slot); } finally { K._lateAll = 0; }
      return !!GM.run;
    };
    // ---------------- what the guests did ----------------
    const dm = C.damageEnemy, ke = C.killEnemy;
    K.quietKill = K.makeQuietKill(ke);
    C.killEnemy = function (e, info, ov) {
      if (info && info.remote !== undefined) { e._killer = info.remote; return K.quietKill(e, info); }
      // (burnt or poisoned to death by a guest's fire: theirs, as a blow of theirs is - it was counted here and there both)
      if (K.live && info && info.src === 'dot' && e._dotBy && K.players.has(e._dotBy)) { e._killer = e._dotBy; return K.quietKill(e, info); }
      if (e._nid) { e._killer = info && info.src === 'dot' && e._dotBy ? e._dotBy : 0; e._clr = !!(info && info.src === 'clear'); } // (swept away by a clear: the guests are told, see sendEnemies)
      return ke.call(C, e, info, ov);
    };
    const find = (id) => (id < 0 ? BS.byNid(id) : known.get(id));
    K.handlers.hit = function (m, from) {
      const rp = K.players.get(from);
      for (const [id, dh, ds, kn, hs, nl, w, hd] of m.h) {
        const e = find(id); if (!e || !e.alive || e.dying) continue;
        const sh0 = e.shield || 0, hp0 = e.hp;
        if (ds && e.shield > 0) { e.shield = Math.max(0, e.shield - ds); if (e.shield <= 0 && e.onShieldBreak) e.onShieldBreak(); if (G.abilities.fullC) G.abilities.fullC.struck(e, sh0 - e.shield); } // (struck: 数珠つなぎ, skillfull_c.js; what goes into its health is counted there itself)
        if (dh > 0) {
          // the guest's machine already worked out armour, marks, shields, 脆化, the nails in it and the defence (its own 防御無視, the 防御ダウン the host sends
          // it, the duel's break): this is the plain result. Nothing of the host's own is put on it again (C.defK would add the host's 防御無視 and count the
          // 防御ダウン twice; the nails, the host's count of them, are the guest's too and were counted there).
          // (w: a blow on a field's own guardian. How hard it lands hangs on what the guardian is at, which only this page knows: it comes without
          // the guardian's dmgMul, and that is put on it here, once, from where the guest stands; and it is counted as one of its own is)
          const mul = e.dmgMul, cnt = e.struck, bi = w && blowOf(e, w, hs), sh = e.shield, mk = e.st.mark, br = e.st.brittle, vu = e.st.vuln, na = e.st.nails, bn = e.st.bane, dk = C.defK;
          e.dmgMul = bi && mul ? () => asGuest(rp, () => mul.call(e, bi, bi)) : null; e.struck = bi && cnt ? () => asGuest(rp, () => cnt.call(e, bi, bi)) : null;
          e.shield = 0; e.st.mark = 0; e.st.brittle = 0; e.st.vuln = 0; e.st.nails = 0; e.st.bane = 0; C.defK = () => 1;
          // (dmgMul and struck go back on a part shot off too: an arm that grows again takes blows as before)
          try { dm.call(C, e, dh, { src: 'dot', silent: true, noBuffs: true, remote: from, proc: true, noSkOn: true }); } finally { C.defK = dk; e.dmgMul = mul; e.struck = cnt; if (e.alive) { e.shield = sh; e.st.mark = mk; e.st.brittle = br; e.st.vuln = vu; e.st.nails = na; e.st.bane = bn; } }
          G.fx.blood(e.centerPos(), null, e.bloodColor, 3);
        }
        if (hd && G.FoeMoves && e.alive) G.FoeMoves.weak(e, hp0 - e.hp + sh0 - (e.shield || 0)); // (on its weak spot as it gathers for a move: counted twice, foemoves.js)
        // the nails that blow left in it (a nail gun's round: combat.js, +3% damage taken each, up to 5, for 8 s): one count of them for everyone, kept here
        if (nl > 0 && e.alive) { e.st.nails = Math.min(5, (e.st.nails || 0) + nl); e.st.nailT = 8; }
        if (kn && !e.boss && e.knockback) e.knockback(V(kn[0], 0, kn[1]), kn[2]);
        if (kn && kn[3] > 0 && !e.boss && e.alive && C.slamWatch) C.slamWatch(e, kn[3], { remote: from }); // (爆風 of a guest 擲弾兵: thrown into a wall here, combat.js)
        if (hs && hs !== 'dot') e.hitByT = GM.time; // (a foe of a defense turns on whoever shot or struck it: arena2.js, combat.js does so for your own)
        if (hs && rp) hurtBy(e, hs, rp);
        if (hs === 'bullet' && rp) mirrorGuest(e, (dh > 0 ? Math.min(hp0, dh) : 0) + Math.max(0, sh0 - (e.shield || 0)), rp);
      }
    };
    // ---------------- a field's own guardian, or one of the elite hunt, struck by a guest (client.js fixedCopy) ----------------
    // the blow as the guardian's own rules read it: w is [which of the part's spheres it struck (-1: none marked), its element], or 1 for a plain one
    const blowOf = (e, w, hs) => { const h = e.hitW[w === 1 ? -1 : w[0]]; return { src: hs || 'proc', part: h ? h.part : 'body', head: !!h && h.part === 'head', pos: h ? h.w.clone() : null, el: w === 1 ? null : G.Elem.of(w[1]) }; };
    // fn with "the player" standing where that guest does (from behind or not), its words over the guardian kept off this screen
    const gp0 = V(), noNum = () => {};
    function asGuest(rp, fn) {
      const dn = FX.dmgNum; gp0.copy(P.pos); if (rp) P.pos.copy(rp.to); FX.dmgNum = noNum;
      try { return fn(); } finally { P.pos.copy(gp0); FX.dmgNum = dn; }
    }
    // what a blow of each guest is multiplied by now, place by place (K.mulKeys), for the numbers its own page shows: sent when it changes
    // (b._kLast set anew: the guardian is being told from the start to one who has just come in)
    function mulRow(b) {
      if (b._fx === undefined) b._fx = G.Run.isFixedBoss(b.def.id) || !!b.hu;
      if (!b._fx) return undefined;
      const keys = K.mulKeys(b), out = {};
      for (const rp of K.players.values()) if (rp.id && rp.to) out[rp.id] = asGuest(rp, () => keys.map(([p, part]) => Math.round(p.dmgMul({ src: 'ask', part, head: part === 'head' }) * 1000) / 1000));
      const k = JSON.stringify(out); if (k === b._muK && b._muL === b._kLast) return undefined;
      b._muK = k; b._muL = b._kLast;
      return out;
    }
    // 反射 (depth.js): a guest's round that strikes the shell while it is shut (by this machine's clock) sends the same share back as one of yours
    // does, kept in a tally of that guest's own; the guest's page takes it with its own max HP for the cap (client.js 'mrf')
    function mirrorGuest(e, got, rp) {
      const D = G.Depth;
      if (!(got > 0) || rp.dead || !e.mut || !e.mut.mirror || !(e.mirOn > 0) || !D || !D.mirTake) return;
      const t = e._mirG || (e._mirG = {}), acc = t[rp.id] || (t[rp.id] = {});
      const due = D.mirTake(e, got, acc);
      if (due > 0) { const c = e.centerPos(); K.send({ t: 'mrf', a: r2(due), n: e._nid, p: [r2(c.x), r2(c.y), r2(c.z)] }, rp.id); }
    }
    // a foe hurt by a guest goes to look where the blow came from, as solo's E.onDamaged does for you (a round or a blast: where that guest last fired from;
    // anything else: where the guest stands), even while the guest is invisible or a decoy holds it. A blow in close is heard close by.
    function hurtBy(e, src, rp) {
      if (!e.alive || (src !== 'bullet' && src !== 'explosion' && src !== 'melee' && src !== 'skill')) return;
      const ls = rp.lastShot, now = GM.time;
      E.probe(e, (src === 'bullet' || src === 'explosion') && ls && now - ls.t < 3 && now >= ls.t ? ls.p : rp.to, true);
      if (src === 'melee') {
        const p0 = P.pos.clone(); P.pos.copy(rp.to); try { E.noise(rp.to, E.MELEE_R); } finally { P.pos.copy(p0); } // (E.noise sends them to "the player": here the guest)
        e.spotT = Math.max(e.spotT || 0, E.SPOT.dur); e._spotBy = rp.id; // (struck in close it goes for the one who struck it, invisible or not: solo's E.onDamaged)
      }
    }
    // (串刺し of a guest: the foe its spear has struck is carried off here, skillfull_a.js)
    K.handlers.skw = (m) => { if (K.live && G.abilities.fullA) G.abilities.fullA.haulNet(find(m.n), m.d, m.l); };
    // 防御ダウン a guest put on a foe (client.js): the share and time it came to there, merged in as it is (the guest's own 総崩れ is already in it)
    K.handlers.dd = function (m) {
      for (const [nid, id, v, t] of m.a) { const e = find(nid); if (e && (e.alive || e.multiPart)) C.defDown(e, id, v, t, { raw: true }); }
    };
    // (a guest's upgrades that move a foe: skillfull_b.js)
    K.handlers.skb = (m) => { if (K.live && G.abilities.fullB) G.abilities.fullB.fromGuest(m, find); };
    // the 防御ダウン on a foe (or the guardian) by source, as the guests are told of it
    K.ddRow = function (h) {
      if (!h || !h.defDown) return 0;
      const a = []; for (const id in h.defDown) { const c = h.defDown[id]; if (c.t > 0) a.push([id, Math.round(c.v * 1000) / 1000, r2(c.t)]); }
      return a.length ? a : 0;
    };
    // ---------------- gunfire heard (enemies.js E.heardShot) ----------------
    // Solo's E.heardShot counts the shots of "the player" in one log of its own, and makes a foe it gives you away to go for "the player". A guest's shot
    // (core.js, the 'sh' message: the kind of gun, suppressed or not, the muzzle and where the guest stood) is heard here the same way, from the guest's
    // muzzle, counted in a log of that guest's own, and a foe it is given away to goes for that guest (pick() below). Your own shots are solo's, marked yours.
    const od0 = E.onDamaged; // (your own blow in close gives you away to the one struck: marked yours, as your shots are below)
    E.onDamaged = function (e, info) { const s0 = e.spotT || 0; const r = od0.call(E, e, info); if (e.spotT > s0) e._spotBy = 0; return r; };
    const hs0 = E.heardShot;
    E.heardShot = function (pos, arch, quiet) {
      for (const e of E.list) e._sp0 = e.spotT;
      const r = hs0.call(E, pos, arch, quiet);
      for (const e of E.list) if (e.spotT > 0 && e.spotT !== e._sp0) e._spotBy = 0;
      return r;
    };
    // (a small great foe that sidesteps what is fired at it: by the shots of the one it goes for, bosses7.js)
    { const fo = BS.firedOn; BS.firedOn = (at) => { const rp = K.swap; if (!rp) return fo(at); const s = rp.fired; return !!s && BS.shotBy(s.t, s.a, s.d, at); }; }
    K.remoteShot = function (m, from) {
      const rp = K.players.get(from);
      { const a = K.v3(m.a), b = K.v3(m.b); if (rp && a && b) rp.fired = { t: GM.time, a, d: b.sub(a).normalize() }; }
      if (m.ar === undefined || !rp || !rp.id || rp.dead || !E.HEAR) return;
      const now = GM.time, S = E.SPOT, r = (E.HEAR[m.ar] || 40) * E.quietK(m.q);
      const h = K.v3(m.o) || rp.to.clone(), pos = K.v3(m.m) || h;
      rp.lastShot = { p: h, t: now };
      const log = rp.shotLog || (rp.shotLog = []);
      while (log.length && (now - log[0].t > S.t || log[0].t > now)) log.shift();
      const last = log[log.length - 1];
      if (!last || now - last.t >= S.gap) log.push({ x: h.x, y: h.y, z: h.z, t: now });
      let n = 0; for (const s of log) if (Math.hypot(s.x - h.x, s.y - h.y, s.z - h.z) < S.r) n++;
      const given = n >= S.n;
      for (const e of E.list) {
        if (!e.alive || e.custom || e.boss || e.ally || e.pos.distanceTo(pos) > r) continue;
        const d = C.decoyFor(e), held = d && e.inv && e.inv.hit && now < e.inv.end;
        E.probe(e, h, held);
        if (given && (!d || held)) { e.spotT = S.dur; e._spotBy = rp.id; }
      }
    };
    // what the guests are told of a foe's statuses (shown there), and what a guest puts on a foe (merged in here, where it ticks)
    const SB = ['burn', 'poison', 'bleed', 'frozen', 'frost', 'shock', 'stun', 'slow', 'root', 'fear', 'mark', 'brittle', 'elSlow', 'leak', 'vuln', 'shellSlow', 'bane', 'swirlDn', 'net', 'bslow'];
    // (the bit after them: a decoy has it, combat.js C.luredBy)
    K.statusBits = (e) => { let b = C.luredBy(e) ? 1 << SB.length : 0; SB.forEach((k, i) => { if (e.st[k] > 0) b |= 1 << i; }); return b; };
    // how used to stuns a foe is (combat.js C.stunIn), how long none holds it yet, and how long no freeze does (element.js EL.freezeIn): one count for
    // all the players, kept here. 0: not at all
    const holdRow = (e) => {
      const t = GM.time, r = Math.max(0, (e.stunRes || 0) - (t - (e.stunResT ?? t)) * 0.2), l = Math.max(0, (e.stunImmuneUntil || 0) - t), f = Math.max(0, (e.freezeImmuneUntil || 0) - t);
      return r < 0.01 && !(l > 0) && !(f > 0) ? 0 : f > 0 ? [r2(r), r2(l), r2(f)] : [r2(r), r2(l)];
    };
    // a guest's stuns, each as long as it was meant to be (its own page has seen to what stands between them: the shrine's veil)
    K.handlers.sn = function (m) {
      if (K.role !== 'host') return;
      for (const q of m.a) {
        const e = Array.isArray(q) && find(q[0]); if (!e || !e.alive || e.dying || !Array.isArray(q[1])) continue;
        for (const d of q[1].slice(0, 12)) if (d > 0 && !C.stunImmune(e)) C.stunIn(e, Math.min(30, d));
      }
    };
    K.handlers.tsu = function (m) {
      if (K.role !== 'host') return;
      const e = find(m.a[0]), vy = Math.min(14, +m.a[1] || 0); if (!e || !e.alive || e.dying || C.unmoved(e) || e.flyer || !(vy > 0)) return;
      e.vel.y = Math.max(e.vel.y || 0, vy); e.grounded = false; e.kbT = Math.max(e.kbT || 0, 0.8);
    };
    // (as player.js does for your own hook: 28 m/s towards the guest until 2.2 m of it, 0.6 s at most)
    K.handlers.rel = function (m, from) {
      if (K.role !== 'host') return;
      const e = find(m.n), rp = K.players.get(from); if (!e || !e.alive || e.dying || C.unmoved(e) || !rp || !rp.pos) return;
      if (m.g > 0) { C.reel(e, Math.min(6, +m.g), Math.max(4, Math.min(30, +m.v || 24)), rp); return; }
      let t = 0.6;
      G.abilities.flow((dt) => {
        t -= dt; if (t <= 0 || !e.alive || e.removed || K.players.get(from) !== rp) return false;
        const dx = rp.pos.x - e.pos.x, dz = rp.pos.z - e.pos.z, l = Math.hypot(dx, dz); if (!(l > 2.2)) return false;
        const s = Math.min(l - 2.2, 28 * dt) / l; e.pos.x += dx * s; e.pos.z += dz * s; return true;
      }, 'grapple');
    };
    K.handlers.ss = function (m, from) {
      for (const [id, o] of m.a) {
        const e = find(id); if (!e || !e.alive || e.dying) continue;
        for (const k in o) {
          // (frozen: one held already is only held longer; a new one holds by the count kept here)
          if (k === 'frozen' && !(e.st.frozen > 0)) { if (o.frozen > 0) G.Elem.freezeIn(e, Math.min(30, o.frozen)); continue; }
          e.st[k] = Math.max(+e.st[k] || 0, o[k]);
        }
        if (o.burn) { e.st.burnHit = G.game.time; if (e.st.burnUpT === undefined || e.st.burnUpT > G.game.time) e.st.burnUpT = G.game.time; G.combat.burnSet(e.st); } // (fire landing: its cooling waits, combat.js)
        if (o.swirlEl) e.st.swirlEl = o.swirlEl; // (the element 旋風 lowered last, not the larger index)
        e._dotBy = from;
      }
      const rp = K.players.get(from);
      if (rp && m.b) rp.dotB = m.b;
    };
    // The burning and the poison a guest put on a foe tick here (combat.js C.updateStatus), as solo's would on that guest's own screen: the foe's defence
    // is stripped by that guest's 防御無視, 熱で緩む鎧 and 総崩れ (sent with its statuses: [defIgnore, heat armour, collapse, poison damage, damage over
    // time]), never the host's, and the poison's ticks grow by that guest's poison and damage-over-time boons. A status the host puts on is the host's again.
    const dk0 = C.defK, st0 = C.status;
    C.defK = function (e, info, src, crit) {
      const rp = K.live && src === 'dot' && info && info.remote === undefined && e && e._dotBy ? K.players.get(e._dotBy) : null, b = rp && rp.dotB;
      if (!b) return dk0.call(C, e, info, src, crit);
      const S = P.stats, di = S.defIgnore, own = Object.prototype.hasOwnProperty.call(P, 'has'), h0 = P.has;
      S.defIgnore = b[0] || 0;
      P.has = function (id) { return id === 'el_heatarmor' ? !!b[1] : id === 'o_collapse' ? !!b[2] : h0.call(this, id); };
      let k;
      try { k = dk0.call(C, e, info, src, crit); } finally { S.defIgnore = di; if (own) P.has = h0; else delete P.has; }
      if (info.elem === 'poison') k *= (1 + (b[3] || 0) + (b[4] || 0)) / Math.max(0.1, 1 + (S.poisonDmg || 0) + (S.dotDmg || 0));
      return k;
    };
    C.status = function (e) { if (e && e._dotBy) e._dotBy = 0; return st0.apply(C, arguments); };
    // ---------------- whose damage it was (the run's 与ダメージ, run.dmgDealt) ----------------
    // A guest's own blows are counted on its own screen (client.js C.damageEnemy); the host takes them in as info.remote and does not count them
    // (combat.js). What a guest set going that is worked out here - its burning, poison and 漏電 ticking (e._dotBy: who put the statuses on last;
    // the host's own status takes it back, C.status above), a foe it threw into a wall (爆風, info.slamHit) - is put down to that guest here
    // and told to it ('dcr', twice a second), where it is added to its own count. Nothing about the damage itself changes.
    const owed = new Map(), owedBy = new Map(); // guest id -> damage not yet told; and by what it was (runlog.js)
    K.owe = function (id, d, k) { if (!id || !(d > 0)) return; owed.set(id, (owed.get(id) || 0) + d); if (k) { const b = owedBy.get(id) || {}; b[k] = (b[k] || 0) + d; owedBy.set(id, b); } };
    K.flushOwed = function () {
      for (const [id, d] of owed) {
        const rp = K.players.get(id), by = owedBy.get(id); if (by) for (const k in by) by[k] = Math.round(by[k] * 10) / 10;
        if (rp) K.send({ t: 'dcr', a: Math.round(d * 100) / 100, b: by }, id);
        else { const o = GM.run && (GM.run._gone || []).find((g) => g.i === id); if (o && o.s) o.s.d = (+o.s.d || 0) + Math.round(d); } // (gone on the way: onto its line as last heard)
      }
      owed.clear(); owedBy.clear();
    };
    let dotBy = 0, dotE = null; // (while a foe's statuses tick for a guest: that guest and that foe)
    const us0 = C.updateStatus;
    C.updateStatus = function (e, dt) {
      const by = K.live && K.role === 'host' && e && e._dotBy;
      if (!by) return us0.call(C, e, dt);
      const b0 = dotBy, e0 = dotE; dotBy = by; dotE = e;
      try { return us0.call(C, e, dt); } finally { dotBy = b0; dotE = e0; }
    };
    const dmo = C.damageEnemy;
    C.damageEnemy = function (e, amount, info) {
      if (info && info.slamHit && info.remote !== undefined) { const r = dmo.call(C, e, amount, info); if (r > 0 && e && !e.ally) K.owe(info.remote, r, 'o:slam'); return r; }
      if (!dotBy || e !== dotE || !info || (info.src !== 'dot' && info.src !== 'react') || info.remote !== undefined || info.ally) return dmo.call(C, e, amount, info);
      // the tick itself (what it sets off in turn - a kill's boons and the like - stays the host's)
      const by = dotBy; dotBy = 0;
      let r = 0;
      try { r = dmo.call(C, e, amount, info); } finally { dotBy = by; }
      if (r > 0 && !e.ally && GM.run) { GM.run.dmgDealt = (GM.run.dmgDealt || 0) - r; const k = G.RunLog.key(info, info.src); G.RunLog.add(k, -r); K.owe(by, r, k); }
      return r;
    };
    let owT = 0;
    // a status a guest's reaction stopped (element.js): stopped here too, where it ticks
    K.handlers.xs = function (m) { for (const [id, el] of m.a) { const e = find(id); if (!e || !e.alive) continue; if (el === 'frozen') { e.st.frozen = 0; e._elFrozen = false; } else G.Elem.stopStatus(e, el); } };
    // 数珠つなぎ and 引き波 of a guest (skillfull_c.js): its foes are chained here, and what goes from one into the others is that guest's; carried back here
    if (G.abilities.fullC) G.abilities.fullC.onOwe = (id, d) => K.owe(id, d, 's:anchorstorm');
    K.handlers.lnk = (m, from) => { if (K.live && G.abilities.fullC) G.abilities.fullC.tie(m.a.slice(0, 16).map(find), from); };
    K.handlers.udt = (m) => { if (K.live && G.abilities.fullC) G.abilities.fullC.ebbNet(m.n.slice(0, 60).map(find), m.o, m.d); };
    // a poison a guest spent at one blow (毒抜き: all of it; 毒爆: its stacks): spent here too
    K.handlers.ps = function (m) { for (const [id, all] of m.a) { const e = find(id); if (!e || !e.alive) continue; e.st.poisonStacks = 0; if (all) e.st.poison = 0; } };
    // the element a guest left on a foe, or spent in a reaction (element.js): taken as it is, with how much its ice slows (the most of what
    // laid it while it stays on, as EL.setAura has it)
    K.handlers.ax = function (m) {
      for (const [id, ix, left, sl] of m.a) {
        const e = find(id); if (!e || !e.alive || e.auFix) continue;
        const el = ix ? G.Elem.of(ix) : null, was = e.au && e.au.el === el && e.au.t > GM.time ? e.au.slow || 0 : 0;
        e.au = el ? { el, t: GM.time + left } : null;
        if (el === 'ice' && Math.max(was, +sl || 0) > 0) e.au.slow = Math.min(0.9, Math.max(was, +sl || 0));
      }
    };
    // a trapped chest a guest opened: the same mimic as solo's (areas.js, not yet wrapped by sync.js here), once per chest, whoever came first
    const trap0 = G.Areas.springTrap;
    K.handlers.trap = function (m) {
      if (m.a !== undefined && m.a !== GM.area) return;
      if (m.i !== undefined) {
        const it = G.world.interactables[m.i];
        if (!it || !it.trap || it._sprung) return;
        it._sprung = true; it.opened = true;
        // (the opener's own screen shakes and says so; here it only comes out)
        const sh = P.addShake, ts = G.ui.toast; P.addShake = () => {}; G.ui.toast = () => {};
        try { trap0.call(G.Areas, it); } finally { P.addShake = sh; G.ui.toast = ts; }
        return;
      }
      const d = G.ENEMY_BY_ID.mimic_trap; if (d) GM.spawnEnemy({ def: d, at: { x: m.p[0], y: m.p[1], z: m.p[2] } }); // (an older guest's word: no chest named)
    };
    K.onLeave = function () { if (GM.run) checkWipe(); };

    // ---------------- what is sent, and how often ----------------
    // everyone down: with no lantern left anywhere the run ends. With one left, nobody can get anybody up and waiting is no choice:
    // after ALL_DOWN seconds the one with the most lanterns burns one (the first of equals; anyone may burn its own before that by the
    // key) and can then get the others up by hand. None left, but one who was up is only cut off: the run is held for it (back.js K.holdWipe)
    const ALL_DOWN = 4;
    let allDownT = 0;
    function checkWipe(dt) {
      if (!K.live || !P.dead || K.boutOn()) { allDownT = 0; K.holdOff(); return; }
      let who = -1, most = 0;
      if (P.revives > 0) { who = 0; most = P.revives; }
      for (const rp of K.players.values()) {
        if (rp.id === 0) continue;
        if (!rp.dead) { allDownT = 0; K.holdOff(); return; }
        if (rp.rev > most) { most = rp.rev; who = rp.id; }
      }
      if (who < 0 && K.holdWipe()) { allDownT = 0; return; }
      K.holdOff();
      if (who < 0) { allDownT = 0; K.send({ t: 'wipe' }); K.ended('全滅', `エリア ${GM.area} で倒れた`); return; }
      allDownT += dt || 0;
      if (allDownT < ALL_DOWN) return;
      allDownT = 0;
      if (who === 0) K.lantern(true); else K.send({ t: 'lan' }, who);
    }
    let snapT = 0, objT = 0;
    K.onNet = function (dt) {
      if (!GM.run || !G.world) return;
      updateFields(dt);
      surviveStream(dt);
      sendTeles();
      snapT -= dt;
      if (snapT <= 0) { snapT = 0.066; K.sendEnemies(); K.sendBoss(); }
      objT -= dt;
      // (an altar finished goes out at once, not at the next beat of 0.4 s: its bell and flash on the guests' pages come with the host's)
      { const O = GM.objective, nd = O && O.altars ? O.altars.reduce((s, a) => s + (a.done ? 1 : 0), 0) : -1; if (nd !== K._alDone) { if (nd > 0) objT = 0; K._alDone = nd; } }
      if (objT <= 0) { objT = 0.4; K._objAt = performance.now(); sendObjective(); checkWipe(0.4); K.stampSaved(); }
      // (a rite's gauges go out every 0.4 s of the wall's clock too: the beat above counts frames, and when they come slowly its words came
      // 0.8 s and more apart - a guest's gauge, carried on from the last, fell behind. Only the panel: the rest keeps its beat)
      { const O = GM.objective, now = performance.now(); if (O && O.altars && !GM.areaCleared && now - (K._objAt || 0) >= 400) { K._objAt = now; sendObjective(); } }
      // (and said again every 1.2 s even when nothing changed, the clear after it included: a guest hears that a gauge stands still - the
      // host's count not going on, nobody in it as the host has it - and a word of an altar done or of the end that it lost is said again)
      { const O = GM.objective, now = performance.now(); if (O && O.altars && now - (K._alSaid || 0) >= 1200) { K._alSaid = now; K._objKey = ''; sendObjective(); } }
      sendEnrage(dt);
      // (the foes' word first: the fall that cleared it waits for its beat of 0.066 s, and a clear that overtook it swept the last foe away on the
      // guests' pages - no body to search, no kill for the one who felled it, nothing of its fall)
      if (GM.areaCleared && !K._cleared) { snapT = 0.066; K.sendEnemies(); K.sendBoss(); K._cleared = true; K.send({ t: 'clear', boss: GM.stage === 'boss' ? 1 : 0 }); }
      if (GM.bossEngaged && !K._engaged) { K._engaged = true; K.send({ t: 'engage' }); }
      owT -= dt; if (owT <= 0) { owT = 0.5; K.flushOwed(); }
    };
    // one foe as a newcomer is told of it
    // (17: the skill it uses, foeskill.js; 18: a foe of the shrine of trial, shrine.js; 19: how it takes the pile driver's shock, game.js)
    // (the size: what it was made with over its kind's own, which the guest's copy is made with too - sent with the kind's in it, a guest
    // saw, and hit, every big kind bigger still and every small one smaller)
    const esRow = (e) => [e._nid, e.def.id, e.level, r2(e.pos.x), r2(e.pos.y), r2(e.pos.z), r2(e.yaw), Math.round(e.hp), e.maxHp, Math.round(e.shield), e.maxShield, e.elite ? 1 : 0, E.sizeOf(e), e.def.name, (e.noReward ? 1 : 0) | (e.noLoot ? 2 : 0) | (e.bossSpawn ? 4 : 0) | (e.cursed ? 8 : 0) | (e.champion ? 16 : 0) | (e.marked ? 32 : 0) | (e.graveSpawn ? 64 : 0) | (e.model.kit | 0) << 7, e.mut ? e.mutCol || 0xffffff : 0, e.mut ? Object.keys(e.mut).join(',') : '', e.fsk ? e.fsk.id : 0, e.ordeal ? 1 : 0, e.pileRes || 0];
    // ---------------- someone joins a run under way (or comes back after losing the connection, with what they carried when last seen) ----------------
    // (kept under the page's own id (core.js K.pid), not the name: two players may well share a name, the default プレイヤー first of all,
    // and each one's things are their own. A page that said no id is kept under its name)
    // (each kept with the run it is of, K.runId: one back in the same run takes it; one coming into a later run - shared or the host's own
    // alone - comes in with a fresh kit, as anyone new to a run does, and it counts as a run begun. A new run lets them all go: core.js)
    K.saved = K.saved || {}; // (kept: what a run taken up again brought back from its record - core.js continueRun)
    const saveKey = K.saveKey;
    const ofThisRun = (s) => !!s && s.r === K.runId();
    K.handlers.sv = function (m, from) { const rp = K.players.get(from); if (rp && GM.run && !GM.run.lobby) { K.saved[saveKey(rp)] = { name: rp.name, addr: rp.addr || '', fc: rp.fc || '', d: m.d, r: K.runId() }; stamp(rp); } };
    // (what is kept is the kit as last sent, and the HP alone never makes it go (client.js saveMe): the HP and whether one is down, as the
    // host hears them, are put on it every beat, and as it comes - one back after a lost line or a reload comes back with them, not at full HP,
    // nor up again)
    const stamp = (rp) => {
      if (rp.id === 0 || rp.first === undefined || rp.inHall) return; // (still in the hall as a record is taken up: what is heard of it is not the run's)
      const s = K.saved[saveKey(rp)]; if (!ofThisRun(s) || !s.d) return;
      s.d.down = rp.dead ? 1 : 0; s.d.hp = rp.dead ? 0 : Math.max(1, Math.round(+rp.hp || 0));
      // (where it lies, and in which area: one back comes back there, where the others saw it fall - not at the area's start (in the
      // first area the lift chamber, which nobody can go back into). Down in an area left since: the next one has got it up)
      s.d.at = rp.dead ? [GM.area, r2(rp.pos.x), r2(rp.pos.y), r2(rp.pos.z)] : null;
      if (rp.mc && rp.mc.a === GM.area) s.d.mc = rp.mc; // (its mercenary likewise, as last heard: team.js K.handlers.mc)
    };
    K.stampSaved = function () { for (const rp of K.players.values()) stamp(rp); };
    K.lateJoin = function (to, name) {
      const me = K.players.get(to) || K.pend.get(to);
      // (what was kept for it in this run: under its page's own id, or - one back from another tab, or a browser opened again, under a new id
      // and perhaps another name - what was kept for its station, for the code of its save (the broker still held its own address), or for one
      // of its name, when only one such is no longer here: core.js K.keptKey. Without this it came in with nothing, or with its hall's kit
      // again after handing out what it had)
      const run = {}; for (const k of Object.keys(K.saved)) if (ofThisRun(K.saved[k])) run[k] = K.saved[k];
      const key = me ? K.keptKey(me, run, [...K.players.values()].filter((rp) => rp.id !== to).map(saveKey)) : '', snap = key ? run[key] : null;
      if (snap && key !== saveKey(me)) { delete K.saved[key]; K.saved[saveKey(me)] = snap; K.bossKey(key, saveKey(me)); } // (theirs from now on, under the new id; and a guardian's chest of theirs: sync.js)
      // (this area's gates as drawn here go first: a page that opens them as it builds the area - one cleared already, its gates open from the
      // start - opens these, not a draw of its own weighed by its own bank. 'ready' sends them again for a clear still to come)
      { const q = K.gatesNow(); if (q) K.send(q, to); }
      const fp = K._fpArea || [K.fingerprint(), K.fpInfo(), K.fpKinds()];
      K.send(Object.assign({ t: 'late', pc: K._pcUsed || 1, fp: fp[0], fi: fp[1], fk: fp[2], snap: (snap && snap.d) || null, rs: K._lateAll ? 1 : 0, ob: K.objSnap(), lk: K._lootK && K._lootK.a === GM.area ? K._lootK.k : undefined, ws: K._tollA }, K.runState()), to);
      K.tollTo(to);
    };
    // a guest whose world differs: the things in the way only the host has (where in the list, and their box) and the hashes of those only the guest has
    K.handlers.fpq = function (m, from) {
      const A = K._fpSigArea; if (!A || A.n !== m.n || typeof m.h !== 'string') return;
      const left = new Map();
      for (const h of m.h.split(',')) left.set(h, (left.get(h) || 0) + 1);
      const ho = [];
      A.s.forEach((s, i) => { const h = K.fpHash(s), c = left.get(h); if (c) left.set(h, c - 1); else ho.push([i, s]); });
      const go = []; for (const [h, c] of left) for (let k = 0; k < c; k++) go.push(h);
      K.send({ t: 'fpd', n: m.n, ho: ho.slice(0, 40), go: go.slice(0, 40), nh: A.s.length }, from);
    };
    K.handlers.need = function (m, from) { const e = known.get(m.id); if (e && e.alive) K.send({ t: 'es', a: [esRow(e)] }, from); };
    K.handlers.ready = function (m, from) {
      const list = [...known.values()].filter((e) => e.alive).map(esRow);
      if (list.length) K.send({ t: 'es', a: list }, from);
      { let any = false; for (const b of BS.all()) if (!b.dead && b._kBs) { K.send(b._kBs, from); b._kLast = []; any = true; } if (any) K.resendBossObjs(from); }
      if (GM.bossEngaged) K.send({ t: 'engage' }, from);
      else if (G.world._hallOpen) K.send({ t: 'hall' }, from);
      if (GM.bossEngaged) lastField(from);
      // (the gates drawn at the clear go before the word of the clear: its own clear on that page opens the same ones)
      if (GM.areaCleared) { const q = K.gatesNow(); if (q) K.send(q, from); }
      // (late: 1 - the area was cleared before this one came in: it stands cleared on that page as here, but the clear is not paid to it
      // again - one coming back had its pay with it, kept in what it carried - nor to one who was not there for it)
      // (rf: the rift the last guardian left, that page has none of its own: it was not there for the fall)
      if (GM.areaCleared) { const rf = G.Rift.at(); K.send({ t: 'clear', boss: GM.stage === 'boss' ? 1 : 0, late: 1, rf: rf ? [r2(rf.p.x), r2(rf.p.y), r2(rf.p.z), rf.grand ? 1 : 0] : undefined }, from); }
      if (GM.enrage.lv || GM.enrage.on) K.send(K.enMsg(), from); // (the fight's enrage as it stands, its clock with it: sent before only when it changed)
      K._objKey = ''; // (the objective as it stands goes out again at the next beat: a ritual's circles stand still while nobody is in them)
      K.catchUp(from);
    };
    // 反射 (depth.js): where the stance stands - 10 + the time left reflecting, else the warning's time left, else 0 - so a guest sees the same shell and marks
    const mirRow = (e) => (!e.mut || !e.mut.mirror ? 0 : e.mirOn > 0 ? 10 + r2(e.mirOn) : e.mirWarn > 0 ? r2(e.mirWarn) : 0);
    K.sendEnemies = function () {
      const add = [], snap = [];
      for (const e of E.list) {
        if (e.custom || e.ally || !e.isEnemy || !e.alive) continue;
        // (a foe the game brought back after it was reported gone is simply announced again)
        if (e._nid && !known.has(e._nid)) { known.set(e._nid, e); add.push(esRow(e)); }
        if (!e._nid) {
          e._nid = nextId++; known.set(e._nid, e);
          add.push(esRow(e));
        }
        const fl = (e.burrowed ? 1 : 0) | (e.untargetable ? 2 : 0) | (e.invuln ? 4 : 0) | (e.st.stun > 0 ? 8 : 0) | (e.st.frozen > 0 ? 16 : 0) | (e.state === 'spawn' ? 32 : 0) | (e.model.group.visible ? 0 : 64) | (e._elFrozen ? 128 : 0) | (e.cloakOn ? 256 : 0);
        snap.push([e._nid, r2(e.pos.x), r2(e.pos.y), r2(e.pos.z), r2(e.yaw), Math.round(e.hp), Math.round(e.shield), fl, r2(e.atk || 0), r2(e.wind || 0), r2(e.mv || 0), K.statusBits(e), [e.st.poisonStacks | 0, e.st.frostStacks | 0, e.st.burnLv | 0, e.st.markMul || 0, e.st.swirlDn > 0 ? e.st.swirlEl | 0 : 0], e.auFix ? 0 : G.Elem.idx(G.Elem.auraOf(e)), r2(G.Elem.auraLeft(e)), r2(e.st.brittleK || 0), K.ddRow(e), e.st.nails > 0 ? e.st.nails : 0, mirRow(e), e.getUp ? [r2(e.getUp.left), e.getUp.T, e.getUp.hp] : 0, G.FoeMoves ? G.FoeMoves.row(e) : 0, holdRow(e)]);
      }
      if (add.length) K.send({ t: 'es', a: add });
      for (const [id, e] of known) {
        if (e.alive && !e.removed) continue;
        known.delete(id);
        // (c: swept away by the clear; nr: worth nothing; nb: it left no body here - none is left on the guests' side either)
        K.send({ t: 'ed', id, k: e._killer === undefined ? -1 : e._killer, r: e.dying ? 0 : 1, c: e._clr ? 1 : 0, nr: e.noReward ? 1 : 0, nb: e.corpse ? 0 : 1 });
      }
      if (snap.length) K.send({ t: 's', e: snap });
    };
    K.sendBoss = function () {
      const L = BS.list.length ? BS.list : BS.active ? [BS.active] : [];
      if (!L.length) return;
      K.sendBossObjs();
      // (a place in it may stand empty: an elite hunt gone on with after one of its foes had fallen, js/hunt.js pump)
      for (const b of L) if (b) sendOne(b);
    };
    // the last guardian's set pieces, as they are told
    const gravOf = (a) => ({ t: 'bg', z: a.zones.map(K.vec) });
    const conOf = (b, c) => ({ t: 'bcn', pi: b.parts.indexOf(c.p), tile: c.tile ? BS.terrain.tiles().indexOf(c.tile) : -1, seg: c.seg ? b.stg.segs.indexOf(c.seg) : -1 });
    const holeOf = (h) => ({ t: 'bhl', c: K.vec(h.c) });
    // One who comes in during the fight on the last field is told how it stands: that page has just made it, whole and with nothing on it, and
    // what sendOne tells goes out once, as it happens. tl / sg: the tiles, and the segments of the sky floor, that are not whole - about to
    // go (warn), gone (down), coming back in so many seconds (wait). sk: up on the sky stage - how far on the change of form is, 99 once it
    // is over, the guardian fallen since or not. Then what is out: the constructs, the vortices, a gravity reversal still charging (k: its age)
    const NOT_UP = { warn: 'warn', wait: 'wait', rise: 'wait' };
    const floorRows = (list) => { const out = []; (list || []).forEach((t, i) => { if (t.state !== 'up') out.push([i, NOT_UP[t.state] || 'down', t.state === 'rise' ? 0 : r2(t.timer || 0)]); }); return out; };
    function lastField(to) {
      const w = G.world, T = BS.terrain; if (!T || !w.final || !w.tiles) return;
      const b = BS.all().find((q) => !q.dead), sk = b && b.state === 'transform' && !b.stage2 ? Math.max(0.01, r2(b.trT)) : T.stage && T.stage.w === w ? 99 : 0;
      if (!b && !sk) return;
      K.send({ t: 'bfl', a: GM.area, tl: b ? floorRows(T.tiles()) : [], po: G.FinalFloor.down(w), sg: b && b.stg ? floorRows(b.stg.segs) : [], sk }, to);
      if (!b) return;
      for (const c of b.constructs || []) if (c._sent) K.send(conOf(b, c), to);
      for (const h of b.holes || []) if (h._sent) K.send(Object.assign(holeOf(h), { k: r2(h.t) }), to);
      const a = b.act; if (a && a === K._gaSent && !a.done) K.send(Object.assign(gravOf(a), { k: r2(a.t) }), to);
    }
    // one guardian (bi: its place in a group, 0 for one alone)
    const r3 = (v) => Math.round(v * 1000) / 1000;
    function sendOne(b) {
      const bi = b.mbI | 0, bn = b._kNodes; if (!bn) return;
      if (b.dead) { if (!b._cpSent) { b._cpSent = true; K.send({ t: 'bdead', bi, ids: K.bossFell() }); } return; }
      const nodes = [], last = b._kLast;
      bn.forEach((n, i) => {
        const s = n.scale, sx = r3(s.x), sy = r3(s.y), sz = r3(s.z);
        const a = [r2(n.position.x), r2(n.position.y), r2(n.position.z), Math.round(n.quaternion.x * 1000), Math.round(n.quaternion.y * 1000), Math.round(n.quaternion.z * 1000), Math.round(n.quaternion.w * 1000), n.visible ? 1 : 0, sx];
        if (sy !== sx || sz !== sx) a.push(sy, sz); // (not the same every way: a ring that widens and stays as low as it was)
        const key = a.join();
        if (last[i] !== key) { last[i] = key; nodes.push([i].concat(a)); }
      });
      const parts = b.parts.map((p) => [p.alive ? 1 : 0, p.untargetable ? 1 : 0, p.invuln || (p.isInvuln && p.isInvuln({ src: 'bullet' })) ? 1 : 0, Math.round(p.hp), Math.round(p.maxHp), Math.round(p.shield || 0)]);
      // the floor that falls away in the last field: only what starts a change is sent, the rest runs on the same clock there
      const scan = (list) => {
        const out = [];
        (list || []).forEach((t, i) => {
          if (t._ns === t.state) return;
          const was = t._ns; t._ns = t.state;
          if (was === undefined && t.state === 'up') return;
          if (t.state === 'warn' || t.state === 'wait' || (t.state === 'up' && was === 'warn')) out.push([i, t.state, r2(t.timer || 0)]);
          // (its wait begun and over between two beats, on its way up or back already: untold, it stayed gone on the guests' screens)
          else if ((t.state === 'rise' || t.state === 'up') && was !== 'wait' && was !== 'rise') out.push([i, 'wait', 0]);
        });
        return out.length ? out : undefined;
      };
      // the last guardian's set pieces: each is announced once, and runs from its own code on the guests' machines
      if (b.act && b.act.k === 'gravity' && b.act.zones && K._gaSent !== b.act) { K._gaSent = b.act; K.send(gravOf(b.act)); }
      if (b.constructs) for (const c of b.constructs) if (!c._sent) { c._sent = true; K.send(conOf(b, c)); }
      if (b.holes) for (const h of b.holes) if (!h._sent) { h._sent = true; K.send(holeOf(h)); }
      K.send({ t: 'b', bi, pa: b.phase, gt: b.gates && b.gated() ? 1 : undefined, cs: b.constructs ? b.constructs.map((c) => [b.parts.indexOf(c.p), r2(c.pos.x), r2(c.pos.y), r2(c.pos.z)]) : undefined, hp: Math.round(b.hp), sh: Math.round(b.shield || 0), mxs: Math.round(b.maxShield || 0), pos: K.vec(b.pos), yaw: r2(b.yaw), ph: b.phaseText ? b.phaseText() : '', nodes, parts,
        mu: mulRow(b), dd: K.ddRow(b), ds: b.duelSt && b.duelSt.stunT > 0 ? r2(b.duelSt.stunT) : 0, nl: b.parts.some((p) => p.st && p.st.nails > 0) ? b.parts.map((p) => (p.st && p.st.nails) | 0) : 0, sr: b.hu && b.parts.some(holdRow) ? b.parts.map(holdRow) : 0, lu: b.hu && b.parts.some(C.luredBy) ? 1 : undefined,
        lk: b.K ? (b.linked ? 1 : 0) : undefined, kn: b.K ? b.K.map((q) => [q.down ? 1 : 0, r2(q.reviveT || 0), q.enraged ? 1 : 0]) : undefined,
        st: typeof b.state === 'string' ? b.state : '', tl:BS.terrain && G.world.final ? scan(BS.terrain.tiles()) : undefined, po: G.world.posts ? G.FinalFloor.scan(G.world) : undefined, sg: b.stg ? scan(b.stg.segs) : undefined });
    }
    // the objective panel as it stands here (rs: the last foes are being pointed at, enemies.js E.restSet - a guest's page runs no waves to tell)
    function objSnap() {
      const O = GM.objective; if (!O) return null;
      let text = '', sub = '', prog = null, segs = null;
      try { text = O.text ? O.text() : ''; sub = !O.done && O.sub ? O.sub() : ''; segs = O.segs ? O.segs().map((x) => ({ w: x.w, k: r2(x.k), cur: x.cur ? 1 : 0, ticks: x.ticks || 0 })) : null; prog = O.segs ? null : O.progress ? O.progress() : null; } catch (e) { return null; }
      const al = O.altars ? O.altars.map((a) => [r2(a.p), a.done ? 1 : 0]) : null;
      // (sv: a survival fight's clock - the time run, the time to run, and how fast it has been going against the wall's clock over the last
      // second or so: the game's time runs slower than the wall's when the frames come slowly. A guest runs it on from these, client.js)
      let sv;
      if (O.kind === 'survive' && O.dur > 0) {
        const now = performance.now(), t = O.t || 0, R = K._svR && K._svR.O === O ? K._svR : (K._svR = { O, t, at: now, rate: 1 });
        if (now - R.at >= 1000) { const r = (t - R.t) / ((now - R.at) / 1000); if (r >= 0 && r <= 1.5) R.rate = r; R.t = t; R.at = now; }
        else if (t < R.t) { R.t = t; R.at = now; } // (set back: measured afresh)
        sv = [r2(t), r2(O.dur), r2(R.rate)];
      }
      return { t: 'o', x: text, s: sub, p: prog, ic: O.icon, sg: segs, al, rs: E.restSet(true) ? 1 : 0, sv };
    }
    K.objSnap = objSnap;
    function sendObjective() {
      const m = objSnap(); if (!m) return;
      // (a survival fight's clock goes with every beat: a guest's runs on from it - client.js survWord)
      const key = m.x + '|' + m.s + '|' + (m.p === null ? '' : Math.round(m.p * 50)) + JSON.stringify(m.sg) + JSON.stringify(m.al) + m.rs + (m.sv ? '|' + m.sv[0] : '');
      if (key === K._objKey) return;
      K._objKey = key; K._alSaid = performance.now();
      K.send(m);
    }
    // the frenzy's clock (game.js updateEnrage): sent when it starts, stops or steps up, and every 3 s while it runs (the guest's page runs it on
    // between, by its own clock. The host's clock is its game's, slower than the wall's when its frames come under 20 a second: sent every
    // 10 s, a guest's count ran some seconds ahead of it before each word set it back)
    K.enMsg = () => { const E0 = GM.enrage; return { t: 'en', lv: E0.lv, d: E0.dmg, tm: E0.tm, on: E0.on ? 1 : 0, et: r2(E0.t), g: r2(E0.grace), st: E0.step, ar: GM.area }; };
    let enT = 0;
    function sendEnrage(dt) {
      const E0 = GM.enrage, key = E0.lv + '|' + (E0.on ? 1 : 0) + '|' + E0.grace + '|' + E0.step + '|' + GM.area;
      enT -= dt;
      if (key === K._enKey && !(E0.on && enT <= 0)) return;
      K._enKey = key; enT = 3;
      K.send(K.enMsg());
    }
    // a guest standing in a ritual circle chants too: the circle fills as for the host standing in it, by the same frame of the game
    // (game.js updateObjective; one in it is enough, as for one player - a second in the same circle adds nothing), and it glows,
    // sparks and chants on this page. Where the guests stand is what they last said (core.js K.handlers.p); one who is down chants nothing.
    GM.altarOthers = function (a) {
      for (const rp of alivePlayers()) if (rp.first !== undefined && Math.hypot(rp.to.x - a.x, rp.to.z - a.z) < 2.8 && Math.abs(rp.to.y - a.y) < 2) return true;
      return false;
    };
  };
})();
