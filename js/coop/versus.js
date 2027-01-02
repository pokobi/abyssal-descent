'use strict';
// A fight between players, after a run is won (the clear screen's 対戦): in the last guardian's room, one against one, bout after bout until the
// host ends it. With three or more, whoever wins stays in and whoever loses gives their place to the first of those waiting.
//
// The host runs it (H): who asked for it, the line of those waiting, the clock of each phase, who won. Everyone follows its word ('vsg').
//   off    the clear screen: two who ask for it start it, 10 s later (either may take it back until then)
//   ready  3 s: both in their places, whole again, only looking around
//   fight  until one is down
//   end    who won, for a moment
//   rest   15 s: the bag open to them, or on at once when both are ready
//   over   the scores; from there back to the hall together, as from the clear screen (hall.js)
//
// The other player is a foe on each fighter's own screen (the rival: E.list has it, without a mind of its own, where the other's body is), so
// that all that strikes, marks, slows and stuns foes does so here as well. What a blow of yours comes to there is sent over ('vsh') and lands
// on the other's own machine through C.damagePlayer, a tenth of it: its armour, guard, shields and boons do what they do against a foe.
// Health is shown ten times as large while a bout is on (UI.hpK). Whose health it is keeps the count of it, and says when it is down ('vsd').
//   'vsq' asks for a fight / takes it back    'vsy' ready for the next bout    'vsp' a fighter's health, 20 times a second
//   'vsw' the next bout's room is up here (venue.js)
//   'vsc' a tear in the air (次元斬): where, and for how long
//   'vsr' what the blows met (a dodge, a parry ...)    'vst' what was dealt, for the scores: counted by the one it was dealt to
(function () {
  const K = G.Coop, U = G.U, V = U.V;
  K.installVersus = function () {
    if (K.VS) return;
    const GM = G.game, P = G.player, C = G.combat, E = G.enemies, BS = G.bosses, I = G.input, EL = G.Elem, RL = G.RunLog, CL = G.Classes, A = G.abilities, W = G.weapons, IV = G.Inv;
    const now = () => performance.now(), host = () => K.role === 'host', r2 = (v) => Math.round(v * 100) / 100, r1 = (v) => Math.round(v * 10) / 10;
    const SCALE = 10, WAIT = 10, READY = 3, REST = 15, END = 3.6, REDO = 2.4, ULT = 0.75;
    const ON = { ready: 1, fight: 1, end: 1, rest: 1 };
    // what is known of it here: the host's last word
    const S = { ph: 'none', n: 0, a: -1, b: -1, w: [], end: 0, rdy: [], sc: [], wn: -2, row: 0, sp: null, nx: null, heard: 0, fell: new Set(), t0: 0, tEnd: 0 };
    let rv = null, keep = null, prepN = 0, goT = 0;
    K.boutOn = () => !!(K.live && GM.won && GM.bout && ON[S.ph]);
    K.boutIn = (id) => id === S.a || id === S.b;
    const fighting = () => S.ph === 'fight' && K.boutIn(K.id);
    const foeId = () => (S.a === K.id ? S.b : S.b === K.id ? S.a : -1);
    const nameOf = (id) => { if (id === K.id) return K.name || ''; const rp = K.players.get(id); if (rp) return rp.name; const s = S.sc.find((q) => q[0] === id); return s ? s[5] : ''; };
    const nm = (id) => U.esc(nameOf(id));
    const left = () => Math.max(0, (S.end - now()) / 1000);
    // how long the bout has been fought, in seconds; it stands still once that is decided
    const fightT = () => (S.ph === 'fight' ? Math.max(0, (now() - S.t0) / 1000) : S.ph === 'end' ? S.tEnd : 0);

    // ================================================================ the host: the run of it
    // (w: everyone who is in it, in the order they come up: the winner first, then those waiting, the one who lost last)
    const H = { ph: 'none', n: 0, w: [], lost: -1, last: -1, row: 0, a: -1, b: -1, end: 0, rdy: new Set(), sc: new Map(), downs: new Map(), wn: -2, redo: false, sp: null, nx: null, cast: 0, overN: 0, vn: 0, f0: 0 };
    const here = () => [...K.players.values()].filter((rp) => rp.id === K.id || (!rp.gone && K.samePlace(rp))).map((rp) => rp.id);
    const fighters = () => { const L = here(); return H.w.filter((id) => L.includes(id)); };
    // (the winner stays on their own side, the next one comes in on the other)
    const nextPair = () => { const L = fighters(); return L.length < 2 ? null : L[0] === H.b ? [L[1], L[0]] : [L[0], L[1]]; };
    const score = (id) => { let s = H.sc.get(id); if (!s) H.sc.set(id, (s = { win: 0, play: 0, dmg: 0, by: {}, name: nameOf(id) })); return s; };
    function cast() {
      H.cast = now();
      const sc = [...H.sc].map(([id, s]) => { let top = '', td = 0; for (const k in s.by) if (s.by[k] > td) { td = s.by[k]; top = k; } return [id, s.win, s.play, Math.round(s.dmg), top, s.name]; });
      const m = { t: 'vsg', ph: H.ph, n: H.n, a: H.a, b: H.b, w: H.w.slice(), l: H.end ? r2(Math.max(0, (H.end - now()) / 1000)) : -1, r: [...H.rdy], sc, wn: H.wn, k: H.row, sp: H.sp || undefined, nx: H.nx || undefined, vn: H.vn || undefined, ft: H.ph === 'fight' ? r2((now() - H.f0) / 1000) : undefined };
      if (K.Cover) K.Cover.tell(m);
      K.send(m); hear(m);
    }
    const phase = (ph, sec) => { H.ph = ph; H.end = sec ? now() + sec * 1000 : 0; };
    function startBout() {
      const p = nextPair(); if (!p) { finish(); return; }
      if (K.Venue && !H.vn) H.vn = K.Venue.at(); // (the first one where the last guardian fell)
      if (K.Cover) K.Cover.bout(H.redo); // (what there is to hide behind, cover.js: up before the two are given their places. After a draw the same again)
      H.n++; H.a = p[0]; H.b = p[1]; H.wn = -2; H.lost = -1; H.redo = false; H.rdy.clear(); H.downs.clear(); H.nx = null;
      for (const id of H.w) score(id);
      H.sp = spots();
      phase('ready', READY); cast();
    }
    // (winner: who won it, -1 a draw - both down at once: the same two again, and it is not counted)
    function order(win, lose) {
      const L = H.w.filter((id) => id !== win && id !== lose), was = H.w.includes(lose);
      H.row = H.last === win ? H.row + 1 : 1; H.last = win; H.lost = was ? lose : -1; H.w = [win, ...L]; if (was) H.w.push(lose);
    }
    function declare(winner) {
      if (H.ph !== 'fight' && H.ph !== 'ready') return;
      H.wn = winner; H.redo = winner < 0;
      if (winner >= 0) { score(winner).win++; score(H.a).play++; score(H.b).play++; order(winner, winner === H.a ? H.b : H.a); }
      phase('end', H.redo ? REDO : END); cast();
    }
    // (straight into the bouts, the clear screen passed over; and the bout under way given up as a draw: the fight against the machine, vsbot.js)
    function open(ids) { Object.assign(H, { w: ids.slice(), lost: -1, last: -1, row: 0, a: -1, b: -1, wn: -2, sp: null, nx: null, vn: 0 }); H.sc.clear(); startBout(); }
    const draw = () => declare(-1);
    function finish() { H.wn = -2; H.overN = 0; H.nx = null; phase('over', 0); cast(); }
    function want(id, on) {
      if (H.ph === 'none' || H.ph === 'over') return;
      const i = H.w.indexOf(id);
      // (one who comes in between two bouts is ahead of the one who has just lost)
      if (on && i < 0) { const k = H.w.indexOf(H.lost); if (k > 0) H.w.splice(k, 0, id); else H.w.push(id); if (H.ph !== 'off') score(id); if (K.homeOff) K.homeOff(id); } else if (!on && i >= 0 && H.ph === 'off') H.w.splice(i, 1); else return;
      if (H.ph === 'off') H.end = H.w.length >= 2 ? H.end || now() + WAIT * 1000 : 0;
      else if (H.ph === 'rest') H.nx = nextPair();
      cast();
    }
    function hostTick() {
      if (H.ph === 'none') { if (GM.won && !K.hall && document.querySelector('#screens .victory-panel')) { Object.assign(H, { w: [], n: H.n, lost: -1, last: -1, row: 0, a: -1, b: -1, wn: -2, sp: null, nx: null, vn: 0 }); H.sc.clear(); phase('off', 0); cast(); } return; }
      if (H.ph === 'off') {
        const L = here(), n0 = H.w.length; H.w = H.w.filter((id) => L.includes(id));
        if (H.w.length < 2) { if (H.end || n0 !== H.w.length) { H.end = 0; cast(); } } else if (H.end && now() >= H.end) { startBout(); return; }
      } else if (H.ph === 'ready') { if (now() >= H.end) { phase('fight', 0); H.f0 = now(); cast(); } }
      else if (H.ph === 'fight') {
        // (a moment is waited for the other's word too: both down at once is a draw)
        const d = [...H.downs]; if (d.length && (d.length > 1 || now() - d[0][1] > 400)) declare(d.length > 1 ? -1 : d[0][0] === H.a ? H.b : H.a);
      } else if (H.ph === 'end') {
        if (now() >= H.end) { if (H.redo) startBout(); else if (fighters().length < 2) finish(); else { H.nx = nextPair(); H.rdy.clear(); if (K.Venue) H.vn = K.Venue.draw(H.vn); phase('rest', REST); cast(); } }
      } else if (H.ph === 'rest') { if ((now() >= H.end || (H.nx && H.nx.every((id) => H.rdy.has(id)))) && (!K.Venue || K.Venue.all(H.nx, H.n, H.vn, (now() - H.end) / 1000))) { startBout(); return; } }
      if (now() - H.cast > 1000 && (H.ph !== 'over' || H.overN++ < 3)) cast();
    }
    K.handlers.vsq = function (m, from) { if (host()) want(from, !!m.w); };
    K.handlers.vsy = function (m, from) { if (host() && H.ph === 'rest' && m.n === H.n && !H.rdy.has(from)) { H.rdy.add(from); cast(); } };
    const ask = (on) => { G.sfx.ui('click'); if (host()) want(K.id, on); else K.send({ t: 'vsq', w: on ? 1 : 0 }); };
    const sayReady = () => { G.sfx.ui('select'); if (host()) K.handlers.vsy({ n: S.n }, K.id); else K.send({ t: 'vsy', n: S.n }); };
    // one gone in the middle of a bout has lost it
    const ol = K.onLeave;
    K.onLeave = function (rp) {
      if (ol) ol.apply(this, arguments);
      if (!host() || H.ph === 'none') return;
      const was = (H.ph === 'ready' || H.ph === 'fight') && (rp.id === H.a || rp.id === H.b), i = H.w.indexOf(rp.id); if (i >= 0) H.w.splice(i, 1);
      if (H.ph === 'off') { if (H.w.length < 2) H.end = 0; cast(); return; }
      if (was) declare(rp.id === H.a ? H.b : H.a);
      else if (H.ph === 'rest') { if (fighters().length < 2) finish(); else { H.nx = nextPair(); cast(); } }
    };

    // ---------------- where they start: far from each other, the floor under them whole, out of each other's sight where the room allows it
    function cells() {
      const w = G.world, c = w.arenaCenter || V(w.W / 2, 0, w.D / 2), zMax = (w.ledgeZ || w.arenaD || w.D) - 1.5, out = []; // (the last field: its tiles alone, not the ledge behind the wall of light)
      const put = (x, y, z) => { const d = Math.hypot(x - c.x, z - c.z); out.push({ x, y, z, d, s: Math.floor((Math.atan2(z - c.z, x - c.x) + Math.PI) / (Math.PI * 2) * 23.999) }); };
      const room = (x, y, z) => w.boxFree(x - 0.55, y + 0.12, z - 0.55, x + 0.55, y + 1.95, z + 0.55);
      if (!w.nf) return out;
      const base = w.floorBelow(c.x, c.y + 3, c.z);
      for (let k = 0; k < (w.L || 1); k++) for (let zi = 0; zi < w.Dn; zi++) for (let xi = 0; xi < w.Wn; xi++) {
        const i = k * w.N + zi * w.Wn + xi, y = w.nf[i], x = xi - w.xo + 0.5, z = zi - w.zo + 0.5;
        if (!(y > -50) || w.nb[i] || (w.nhz && w.nhz[i]) || (w.reachMask && w.reachMask.length === w.nf.length && !w.reachMask[i])) continue;
        if (x < 2 || z < 2 || x > w.W - 2 || z > zMax || (base > -50 && (y > base + 7 || y < base - 5))) continue;
        if (w.unsafeGround && w.unsafeGround(x, z)) continue;
        const near = [[1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]].every(([ox, oz]) => Math.abs(w.floorBelow(x + ox, y + 0.8, z + oz) - y) < 0.7);
        if (near && room(x, w.floorBelow(x, y + 0.6, z), z)) put(x, w.floorBelow(x, y + 0.6, z), z);
      }
      return out;
    }
    function spots() {
      const w = G.world, c = w.arenaCenter || V(w.W / 2, 0, w.D / 2), by = new Map(), eye = (q) => V(q.x, q.y + 1.5, q.z);
      const twins = K.Cover && K.Cover.spots(w), out = (P2) => { if (Math.random() < 0.5) P2.reverse(); return P2.map((q) => [r2(q.x), r2(q.y), r2(q.z), r2(Math.atan2(-(c.x - q.x), -(c.z - q.z)))]); };
      if (twins) return out(twins);
      let L = []; try { L = cells(); } catch (e) { console.error(e); }
      for (const q of L) { const a = by.get(q.s) || []; a.push(q); by.set(q.s, a); }
      const pick = []; for (const a of by.values()) { a.sort((p, q) => q.d - p.d); pick.push(...U.shuffle(a.slice(0, Math.max(4, a.length >> 2))).slice(0, 2)); }
      let best = null, bs = -1;
      for (let i = 0; i < pick.length; i++) for (let j = i + 1; j < pick.length; j++) {
        const p = pick[i], q = pick[j], d = Math.hypot(p.x - q.x, p.z - q.z); if (d < 8) continue;
        const s = Math.min(48, d) + (w.los(eye(p), eye(q)) ? 0 : 14) + Math.random() * 5; if (s > bs) { bs = s; best = [p, q]; }
      }
      if (!best) best = [{ x: c.x - 7, y: w.floorBelow(c.x - 7, c.y + 3, c.z), z: c.z }, { x: c.x + 7, y: w.floorBelow(c.x + 7, c.y + 3, c.z), z: c.z }];
      return out(best);
    }

    // ================================================================ everyone: the host's word followed
    function hear(m) {
      if (m.ph === 'over' && !GM.bout) return;
      if (!GM.won || (m.n < S.n && m.ph !== 'off')) return;
      if (K.Venue) { try { K.Venue.hear(m); } catch (e) { console.error(e); } }
      if (K.Cover) K.Cover.hear(m);
      const was = S.ph, wasN = S.n, w0 = S.w;
      // (how long this fight has gone on, by the host's clock: taken once, and again only when it is well off)
      if (m.ph === 'fight' && m.ft >= 0) { const t = now() - m.ft * 1000; if (was !== 'fight' || m.n !== wasN || Math.abs(t - S.t0) > 300) S.t0 = t; } else if (was === 'fight') S.tEnd = fightT();
      Object.assign(S, { ph: m.ph, n: m.n | 0, a: m.a, b: m.b, w: Array.isArray(m.w) ? m.w : [], end: m.l >= 0 ? now() + m.l * 1000 : 0, rdy: Array.isArray(m.r) ? m.r : [], sc: Array.isArray(m.sc) ? m.sc.filter(Array.isArray) : [], wn: m.wn, row: m.k | 0, sp: Array.isArray(m.sp) ? m.sp : null, nx: Array.isArray(m.nx) ? m.nx : null, heard: now() });
      if (was === S.ph && wasN === S.n) {
        if (S.ph === 'off' && S.w.length > w0.length && !S.w.includes(K.id)) K.notice('come');
        if (S.ph === 'rest') restShow();
        return;
      }
      try { enter(was); } catch (e) { console.error(e); }
    }
    K.handlers.vsg = hear;
    function enter(was) {
      const ph = S.ph;
      if (ph === 'off') return;
      if ((ph === 'ready' || ph === 'fight') && prepN !== S.n) prep();
      if (ph === 'fight') { goT = now() + 900; cc.clear(); if (G.sfx.bell) G.sfx.bell(); if (K.boutIn(K.id)) opening(); }
      else if (ph === 'end') ended();
      else if (ph === 'rest') { if (GM.bout) rest(); }
      else if (ph === 'over') over();
      void was;
    }

    // ---------------- what a bout leaves lying about is gone with it, on every screen
    function sweep() {
      const step = (f) => { try { f(); } catch (e) { console.error(e); } };
      step(() => K.clearViz && K.clearViz());
      step(() => C.clear());
      dropRival();
      step(() => E.clear()); step(() => BS.clear()); step(() => G.Rift && G.Rift.clear()); step(() => EL.clear()); step(() => G.fx.clear());
      step(() => { const T = BS.terrain; if (!T) return; T.restoreAll(true); if (T.stage) { T.stage = null; G.world.killY = -27; } });
      GM.chronoT = 0; GM.slows.length = 0; GM.enemyTimeScale = 1; GM.boutTime = 1; if (GM.enrageReset) GM.enrageReset();
      step(() => A.clearUltAuras && A.clearUltAuras()); step(() => G.GrenHold && G.GrenHold.putAway(true)); step(() => G.ItemAnim && G.ItemAnim.abort && G.ItemAnim.abort());
      step(() => { empty(); P.stopActions('bout'); A.bastTook = 0; }); step(() => { for (const id of [...P.temps.keys()]) C.untemp(id); });
      G.ui.bossBar(null);
    }
    // the first bout begins: what the fights change of the run is kept as it was, to be put back after
    function begin() {
      const run = GM.run, k = { run: {}, log: run.log ? JSON.parse(JSON.stringify(run.log)) : undefined, bs: '{}' };
      for (const f in run) if (typeof run[f] !== 'object') k.run[f] = run[f];
      try { k.bs = JSON.stringify(P.buffState || {}); } catch (e) { console.error(e); }
      k.phoenix = P.phoenixUsed; k.sc = P._cs ? P._cs.scrap : undefined; k.miser = P.miserArea; k.kits = P.kits; k.areaDamage = GM.areaDamage; k.os = P.os || 0; k.fa = P._cs && P._cs.faith; k.fu = P._cs && P._cs.fuel; k.co = P._cs && P._cs.core; k.ts = (P.tShields || []).map((s) => ({ left: s.left, t: s.t }));
      keep = k; GM.bout = true; GM.boutTime = 1; G.ui.hpK = SCALE; stock = null;
      if (GM.clearMarkers) GM.clearMarkers(); GM.objective = null;
    }
    // it is over, or left: nothing of it stays
    function leave() {
      const was = GM.bout; GM.bout = false; GM.boutTime = 1; G.ui.hpK = 1; prepN = 0; cc.clear(); rooms();
      if (was) {
        sweep(); RL.hits = [];
        const run = GM.run;
        if (keep && run) { const T = { playT: 1, selfT: 1 }; for (const f in run) if (typeof run[f] !== 'object' && !(f in keep.run) && !T[f]) delete run[f]; for (const f in keep.run) if (!T[f]) run[f] = keep.run[f]; run.log = keep.log; GM.areaDamage = keep.areaDamage; P.phoenixUsed = keep.phoenix; P.miserArea = keep.miser; }
        if (keep) { P.os = keep.os; P.tShields = keep.ts; G.Classes.fresh(); if (keep.fa !== undefined && P.cls === 'priest') G.Classes.state().faith = keep.fa; if (keep.sc !== undefined && P.cls === 'engineer') G.Classes.state().scrap = keep.sc; if (keep.fu !== undefined && P.cls === 'para') G.Classes.state().fuel = keep.fu; if (keep.co !== undefined && P.cls === 'rider') G.Classes.state().core = keep.co; if (G.Mace) G.Mace.clear(); if (W.guardRefill) W.guardRefill(); } // (the shields: as they were before it)
        if (P.dead) up(); W.hidden(false);
      }
      try { if (stock) ungift(tallyOf(stock)); } catch (e) { console.error(e); }
      keep = null; stock = null; gift = null; hudOff();
    }
    // (what stood in the room for them, the room to come)
    const rooms = () => { for (const q of [K.Cover, K.Venue]) if (q) { try { q.clear(); } catch (e) { console.error(e); } } };
    const reset = () => { if (GM.bout) leave(); else rooms(); S.ph = 'none'; S.w = []; H.ph = 'none'; H.w = []; };

    // ---------------- whole again: health, magazines, the flask, the throwables, the skills (the ultimate at three quarters)
    let stock = null;
    const stacks = () => { const L = []; for (const c of IV.pcs(P)) for (const o of c.items) if (o.type === 'item') L.push({ c, x: o.x, y: o.y, rot: o.rot, id: o.id, n: o.n }); return L; };
    // what the last bout used up of the bag, back where it lay
    function restock() {
      if (!stock) return;
      const want = {}, have = {}; for (const q of stock) want[q.id] = (want[q.id] || 0) + q.n; for (const q of stacks()) have[q.id] = (have[q.id] || 0) + q.n;
      const touched = new Set();
      for (const q of stock) {
        let miss = (want[q.id] || 0) - (have[q.id] || 0); if (!(miss > 0)) continue;
        const o = q.c.items.find((p) => p.type === 'item' && p.id === q.id && p.x === q.x && p.y === q.y);
        if (o) { const k = Math.min(miss, q.n - o.n); if (k > 0) { o.n += k; have[q.id] = (have[q.id] || 0) + k; touched.add(q.c); } continue; }
        const it = IV.make('item', q.id, Math.min(miss, q.n)); miss = it.n;
        if (IV.fitsAt(q.c, it, q.x, q.y, q.rot)) { it.x = q.x; it.y = q.y; it.rot = q.rot & 3; q.c.items.push(it); touched.add(q.c); have[q.id] = (have[q.id] || 0) + miss; }
        else { const over = IV.stow(P, it) || 0; have[q.id] = (have[q.id] || 0) + miss - over; }
      }
      stock = null;
      for (const c of touched) IV.changed(c);
      ungift(want);
    }
    // the fight begins: what your boons do as an area begins, they do for each bout. Not those of a shrine, which are for the next area and
    // gone after it, and no coins. What of it went into the bag (弾薬帯) is out of it again after the bout
    let gift = null;
    const ungift = (want) => { const L = gift; gift = null; if (!L) return; const n = tallyOf(stacks()); for (const id in L) { const k = Math.min(L[id], (n[id] || 0) - (want[id] || 0)); if (k > 0) IV.takeAll(P, 'item', id, k); } };
    function opening() {
      const n0 = tallyOf(stacks()); G.buffs.emit('onAreaStart', { bout: true }, (b) => !b.shrine && b.id !== 'e_interest');
      const n1 = tallyOf(stacks()); gift = {}; for (const id in n1) if (n1[id] > (n0[id] || 0)) gift[id] = n1[id] - (n0[id] || 0);
    }
    // your own build changed while it goes on (the developer's panel, vsbot.js): what was changed is there in the bouts to come, and after them
    const plain = (o) => { const r = {}; for (const f in o || {}) { try { r[f] = JSON.stringify(o[f]); } catch (e) { console.error(e); } } return r; };
    const flatOf = (o) => { const r = {}; for (const f in o) if (typeof o[f] !== 'object') r[f] = o[f]; return r; };
    const tallyOf = (L) => { const r = {}; for (const q of L) r[q.id] = (r[q.id] || 0) + q.n; return r; };
    function edit(fn) {
      const k = keep, run = GM.run; if (!GM.bout || !k || !run) { fn(); return; }
      const n0 = tallyOf(stacks()), b0 = plain(P.buffState), r0 = flatOf(run), kits = P.kits, out = P.dead;
      fn();
      if (!GM.bout || keep !== k || GM.run !== run) return;
      if (out) { P.dead = true; if (!K.boutIn(K.id)) W.hidden(true); }
      const b1 = plain(P.buffState), bs = JSON.parse(k.bs); for (const f of new Set([...Object.keys(b0), ...Object.keys(b1)])) if (b0[f] !== b1[f]) { if (b1[f] === undefined) delete bs[f]; else bs[f] = JSON.parse(b1[f]); }
      k.bs = JSON.stringify(bs);
      const r1 = flatOf(run); for (const f in r1) if (r1[f] !== r0[f]) k.run[f] = r1[f]; for (const f in r0) if (!(f in r1)) delete k.run[f];
      if (P.kits !== kits) k.kits = P.kits;
      // (what a bout uses up comes back after it: what was taken out by hand does not, what was put in does)
      if (stock) {
        const n1 = tallyOf(stacks());
        for (const id of new Set([...Object.keys(n0), ...Object.keys(n1)])) {
          let d = (n0[id] || 0) - (n1[id] || 0); if (d < 0) { stock.push({ c: P.bag, x: 0, y: 0, rot: 0, id, n: -d }); continue; } if (d > 0 && !n1[id]) d = Infinity;
          for (const q of stock) if (d > 0 && q.id === id) { const c = Math.min(q.n, d); q.n -= c; d -= c; }
        }
        stock = stock.filter((q) => q.n > 0);
      }
      if (S.ph === 'ready' && K.boutIn(K.id)) refit(); else if (S.ph === 'rest') P.hp = P.stats.maxHp;
    }
    // the clocks put on by ms: nothing went on meanwhile
    function wait(ms) { if (H.end) H.end += ms; if (S.end) S.end += ms; goT += ms; H.f0 += ms; S.t0 += ms; for (const [id, t] of H.downs) H.downs.set(id, t + ms); }
    // (none is thrown in a match, abilities.js itemOff: they are what a grenade launcher fires, one with nothing for it given some)
    function throwables() {
      const have = Object.keys(IV.counts(P, true));
      if (!have.length && P.weapons.some((w) => w && w.def.arch === 'gl')) { const it = IV.make('item', 'g_frag', 1); it.n = IV.maxStack(it); IV.stow(P, it); P.grenadeSel = 'g_frag'; }
      for (const c of IV.pcs(P)) { let t = false; for (const o of c.items) if (o.type === 'item' && have.includes(o.id) && o.n < IV.maxStack(o)) { o.n = IV.maxStack(o); t = true; } if (t) IV.changed(c); }
    }
    function refit() {
      restock(); gift = null; throwables(); stock = stacks();
      for (const k of ['wardT', 'bladesT', 'invisT', 'smokeT', 'healZoneT', 'dragT', 'pullT', 'gravFreeAt', 'pileLandT', 'pileCd', 'grappleCd']) P[k] = 0;
      P.healGauge = null; P.sprintToggle = false; P.sprinting = false; P._spCancel = false; P.temps = new Map(); P.tShields = []; P.os = 0; P.lastGuardT = undefined; P.miserArea = undefined; P.phoenixUsed = false; G.Classes.fresh(); if (G.Priest) G.Priest.reset(); if (G.Engineer) G.Engineer.reset(); if (G.Mace) G.Mace.clear();
      try { P.buffState = JSON.parse(keep.bs); } catch (e) { P.buffState = {}; }
      if (P.buffState.d_secondwind) P.buffState.d_secondwind.used = 0;
      if (keep.run.coins !== undefined) GM.run.coins = keep.run.coins;
      P.recalc();
      for (const sk of P.skills) if (sk) {
        sk.cd = 0; if (sk.maxCharges) sk.charges = sk.maxCharges;
        if (sk.def.ult) { sk.maxCd = A.cdOf(sk); sk.cd = sk.maxCd * (1 - ULT); if (sk.maxCharges) sk.charges = 0; }
      }
      for (const w of G.Dual.all(P)) if (w) { w.reloading = false; w.charge = 0; w.burstQ = 0; w.heat = 0; w.heatHi = 0; w.overheat = 0; w.mag = W.stats(w).mag; }
      if (W.guardRefill) W.guardRefill(); W.dirty = true;
      P.flask = G.Flask ? G.Flask.max() : P.flask; P.kits = keep.kits;
      P.hp = P.stats.maxHp; P.st = {}; RL.hits = [];
    }
    const up = () => { P.dead = false; P.deathT = 0; GM.deathFrozen = false; P.vel.set(0, 0, 0); P.hp = P.stats.maxHp; P.st = {}; P.elFrozen = 0; P.grapple.state = 'none'; P.pileState = null; W.hidden(false); };
    function stand(q) {
      up();
      const w = G.world, s0 = w.spawn;
      try { w.spawn = { x: q[0], y: q[1] + 0.02, z: q[2], yaw: q[3] }; P.spawnAt(w); } finally { w.spawn = s0; }
    }
    // the one who watches: no body of its own in the room (core.js myBody), the view behind those who fight (team.js K.specCam)
    function watch() {
      const c = G.world.arenaCenter || P.pos, y = G.world.floorBelow(c.x, c.y + 3, c.z);
      P.dead = true; P.deathT = 9; P.hp = P.stats.maxHp; P.st = {}; P.vel.set(0, 0, 0); if (y > -50) P.pos.set(c.x, y + 0.02, c.z);
      P.grapple.state = 'none'; P.pileState = null; W.hidden(true); RL.hits = [];
    }
    // (the bag, a menu, a question: all put away - without the bag asking for the pointer on its own)
    function shut() {
      if (G.InvUI.isOpen()) { const rl = I.requestLock; I.requestLock = () => {}; try { ic0.call(G.InvUI); } finally { I.requestLock = rl; } }
      if (G.ui.itemWheelClose && A.press && A.press.wheel) { G.ui.itemWheelClose(); A.press = null; }
      if (G.Priest) G.Priest.letGo();
      if (G.Engineer) G.Engineer.reset();
      G.ui.statusOverlay(false); G.ui.clearScreen();
    }
    function prep() {
      prepN = S.n; S.fell.clear();
      if (!GM.bout) begin();
      shut(); sweep(); GM.deathFrozen = false;
      if (K.boutIn(K.id)) { refit(); stand((S.sp && S.sp[S.a === K.id ? 0 : 1]) || [P.pos.x, P.pos.y, P.pos.z, P.yaw]); makeRival(); }
      else watch();
      { const b = G.ui.el.banner; if (b) b.classList.remove('show'); } // (the one of the bout before)
      P.invulnT = 0; G.ui.showHud(true); K.sendSelf();
      GM.resume();
    }
    function ended() {
      cc.clear(); GM.boutTime = 1; pend.length = 0;
      const dr = S.wn < 0;
      G.ui.banner(dr ? '相打ち' : `${nm(S.wn)} の勝ち`, dr ? 'やり直し' : tally(), false, true);
      G.sfx.ui(S.wn === K.id ? 'rare' : 'open');
    }
    function rest() {
      sweep(); if (P.dead) up(); P.hp = P.stats.maxHp; P.os = 0; P.tShields = []; P.st = {}; W.hidden(false);
      if (S.sp && !G.world.bodyFree(P.pos, P.hw, 1.8)) P.pos.set(S.sp[0][0], S.sp[0][1] + 0.02, S.sp[0][2]); // (who only watched was set down in the middle, where something may stand now)
      if (K.boutIn(K.id)) restock();
      shut(); GM.state = 'modal'; I.exitLock(); restShow(true);
    }
    function over() {
      const sc = S.sc.slice(); shut(); leave(); S.ph = 'over'; H.ph = host() ? H.ph : 'none';
      GM.state = 'modal'; I.exitLock(); G.ui.showHud(false); G.ui.bossBar(null); if (GM.clearScreenFx) GM.clearScreenFx();
      G.sfx.ui('rare'); overShow(sc);
    }

    // ================================================================ the rival: the other player as a foe
    const vA = V();
    const LIMBS = [['head', 0.18], ['body', 0.29], ['body', 0.27], ['body', 0.26], ['body', 0.17], ['body', 0.17], ['body', 0.14], ['body', 0.14]];
    const volumes = () => LIMBS.map(([part, r]) => ({ w: V(), r, part, r0: r }));
    // the points of a body: from the figure drawn (body.js) where there is one, else of one standing
    function shape(hitW, o) {
      const B = o.body, J = B && B.J, s = o.sz || 1;
      for (const h of hitW) h.r = h.r0 * s;
      if (J && B.root.parent) {
        B.root.updateMatrixWorld(true);
        const at = (i, j, y) => hitW[i].w.set(0, y, 0).applyMatrix4(j.matrixWorld);
        at(0, J.head, 0.125); at(1, J.chest, 0.36); at(2, J.chest, 0.08); at(3, J.body, -0.04);
        for (let i = 0; i < 2; i++) { const l = J.legs[i], a = at(4 + i, l.hip, 0); vA.set(0, 0, 0).applyMatrix4(l.kn.matrixWorld); hitW[6 + i].w.set(0, -0.22, 0).applyMatrix4(l.kn.matrixWorld); a.lerp(vA, 0.55); }
        return;
      }
      const H0 = (o.h || 1.8), x = o.pos.x, y = o.pos.y, z = o.pos.z, sx = Math.cos(o.yaw || 0) * 0.1, sz = -Math.sin(o.yaw || 0) * 0.1;
      hitW[0].w.set(x, y + H0 - 0.17 * s, z); hitW[1].w.set(x, y + H0 * 0.72, z); hitW[2].w.set(x, y + H0 * 0.6, z); hitW[3].w.set(x, y + H0 * 0.5, z);
      for (let i = 0; i < 2; i++) { const k = i ? -1 : 1; hitW[4 + i].w.set(x + sx * k, y + H0 * 0.34, z + sz * k); hitW[6 + i].w.set(x + sx * k, y + H0 * 0.13, z + sz * k); }
    }
    let pend = [], ccQ = [], last = null;
    const LIVE = ['stun', 'frozen', 'root'];
    function makeRival() {
      const id = foeId(), rp = K.players.get(id); dropRival(); if (!rp) return;
      const model = new THREE.Group(); model.inner = new THREE.Group(); model.add(model.inner);
      // (what is drawn on a foe's figure - the marker's outline, a sight that sees through walls - is drawn on the player's own)
      Object.defineProperty(model, 'group', { get() { const q = K.players.get(id), b = q && q.body && q.body.root; return b && b.parent ? b : model; } });
      const pos = rp.pos.clone(), hitW = volumes();
      const e = {
        isEnemy: true, custom: true, rival: true, alive: true, boss: true, huCC: true, elite: false, noBar: true, noReward: true, ignoreCount: true, aware: true,
        def: { id: 'rival', name: nameOf(id), plan: 'human', frontArmor: 0 }, st: {}, level: G.Run.enemyLv ? G.Run.enemyLv(GM.area) : 1, shield: 0, maxShield: 0, maxHp: (rp.maxHp || 100) * SCALE,
        radius: 0.45, height: 1.8, pos, vel: V(), yaw: 0, centerRef: V(pos.x, pos.y + 1.1, pos.z), hitW, model, bloodColor: 0x9a1a14, lastHitT: -10, flinch: 0, elRes: null,
        rid: id, _h: (rp.maxHp || 100) * SCALE, _acc: 0, _at: pos.clone(), _v: V(), _was: {}, _sent: {}, _tick: false, _dot: {}, _kn: V(), _ccT: 0, losT: 0, hasLOS: true,
        centerPos() { return this.centerRef.clone(); },
        knockback(dir, f) { if (!dir || !(f > 0)) return; this._kn.x += dir.x * f; this._kn.z += dir.z * f; this._kn.y = Math.max(this._kn.y, Math.min(4, f * 0.25)); },
        // hauled in by a chain or a hook, at v m/s, to stop m before you (at: before that point) and never past it. Its own page moves it ('hl'): it
        // alone knows where it stands by now, and moved from here it would go on by as far as the word is late (a well of gravity, by such a
        // pull each frame, threw it to and fro over its middle). What draws all the while says it anew four times a second at the most
        haul(stop, v, at) {
          if (S.ph !== 'fight' || P.dead) return; const c = at || P.pos, l = Math.hypot(c.x - this.pos.x, c.z - this.pos.z) - stop, t = now(), h = this._hlAt; if (!(l > 0) || (at && h && t < h.t && h.x === at.x && h.z === at.z)) return;
          this._hlAt = at ? { x: at.x, z: at.z, t: t + U.clamp(l / v * 1000 + 100, 250, 1300) } : null; this._hl = t + (l / v + 0.4) * 1000; ccQ.push(at ? ['hl', r2(stop), v, r2(at.x), r2(at.z)] : ['hl', r2(stop), v]);
        },
        die() { if (!this._fell) return false; this.alive = false; return true; },
        // (c, a point of it: where that will be in t s - what is shot at it by itself is aimed there, combat.js C.aimAt. It is struck where it is
        // drawn, and it is drawn after where it was last told to be, K.FOLLOW of the way a second: just turned about, it goes on the old way still)
        lead(c, t) {
          const q = K.players.get(this.rid); if (!q) return c; const k = K.FOLLOW, E = 1 - Math.exp(-k * t), on = (a) => (q.to[a] - this.pos[a]) * E + this._v[a] * (t - E / k);
          c.x += on('x'); c.z += on('z'); if (!q.gnd) c.y += on('y') - 11 * G.gravK() * t * t; return c;
        },
        // its overshield is its shield here: how much of it there is comes with its health ('vsp'), a blow takes of it at once and the next word
        // sets it right (a word on its way as the blow fell knows nothing of it: for a moment only what was gained since is added)
        shieldTold(v) {
          const was = this._shTold || 0; this._shTold = v; this.maxShield = Math.max(v, v > 0 ? this.maxShield : 0);
          if (now() - (this._shT || -1e9) > 300) this.shield = v; else if (v > was + 0.5) this.shield += v - was; else this.shield = Math.min(this.shield, v);
          if (this._bare > now()) this.shield = 0;
        },
        // (a blow as it meets the shield: how hard, how much harder it bites into a shield, and whether it goes past one. The rest is for the other's page)
        struckAs(d, k, p) { this._raw = d; this._sk = k; this._sp = p; this._shT = now(); },
        unshield(sec) { this.shield = 0; this._bare = now() + sec * 1000; ccQ.push(['ns', r2(sec)]); },
        remove() { this.removed = true; this.alive = false; if (rv === this) rv = null; },
        update(dt) { if (!this.removed && this.alive) rivalTick(this, dt); },
      };
      Object.defineProperty(e, 'hp', { get() { return this._h; }, set(v) { const d = this._h - v; if (d > 0) this._acc += d; } });
      rv = e; pend.length = 0; ccQ.length = 0; last = null;
      place(e, rp); E.add(e);
    }
    function dropRival() { const e = rv; rv = null; orbs(null, false); tears.L.length = 0; if (!e) return; const rp = K.players.get(e.rid); if (rp) K.edge(rp.body, false); e.removed = true; e.alive = false; const i = E.list.indexOf(e); if (i >= 0) E.list.splice(i, 1); }
    function place(e, rp) {
      e.unseen = !!(rp.ps & 16); // (what you have set down does not see it either: E.nearest)
      e.pos.copy(rp.pos); e.vel.copy(rp.vel); e.yaw = rp.yaw + Math.PI; e.height = 1.8 * (rp.szv || 1) * (rp.cr ? 0.72 : 1); e.radius = 0.45 * (rp.szv || 1);
      shape(e.hitW, { body: rp.body, sz: rp.szv || 1, pos: rp.pos, yaw: rp.yaw, h: e.height });
      e.centerRef.copy(e.hitW[1].w).lerp(e.hitW[2].w, 0.6);
      e.model.position.copy(e.pos); e.model.rotation.y = e.yaw;
      e._at.copy(e.pos); e._v.copy(e.vel);
    }
    // what takes a foe's shots out of the air takes the other's: the orbs about it (水晶玉: ps 256, turned by the fight's own clock, so they are
    // at the same place for both) and the tear it has cut (次元斬: 'vsc'). A shot is ended on the page that flies it, its picture on the other
    const tears = { L: [] }, orbS = [], orbP = [];
    const segD = (p, c) => { const x = c[3] - c[0], y = c[4] - c[1], z = c[5] - c[2], k = U.clamp(((p.x - c[0]) * x + (p.y - c[1]) * y + (p.z - c[2]) * z) / (x * x + y * y + z * z || 1), 0, 1); return Math.hypot(p.x - c[0] - x * k, p.y - c[1] - y * k, p.z - c[2] - z * k); };
    P.orbClock = () => (GM.bout ? fightT() : GM.time);
    function orbs(rp, on, seen) { // (seen: one who cannot be seen has them still, unseen as well)
      orbP.length = 0; const ot = fightT();
      while (on && orbS.length < 3) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0xc0d8ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(0.45); G.scene.add(s); orbS.push(s); }
      orbS.forEach((s, i) => {
        s.visible = on && seen; if (!on) return; if (s.parent !== G.scene) G.scene.add(s);
        const a = -ot * 2 + i / 3 * Math.PI * 2; s.position.set(rp.pos.x + Math.cos(a) * 1.3, rp.pos.y + 1.2 + Math.sin(ot * 3 + i) * 0.2, rp.pos.z + Math.sin(a) * 1.3); orbP.push(s.position);
      });
    }
    function cutDown(rp, live) {
      orbs(rp, live && !!(rp.ps & 256) && !rp.dead, !(rp.ps & 16));
      if (!live) return;
      for (const r of A.rifts) if (!r.told) { r.told = true; K.send({ t: 'vsc', n: S.n, to: rp.id, i: K.id, c: r.cuts.map(([a, b]) => [a.x, a.y, a.z, b.x, b.y, b.z].map(r2)), l: r2(r.t) }, host() ? rp.id : undefined); }
      const t = now(), his = tears.L; for (let i = his.length - 1; i >= 0; i--) if (t > his[i].end) his.splice(i, 1);
      if (!orbP.length && !his.length && !(P.orbPositions || []).length && !A.rifts.length) return;
      for (let i = C.projectiles.length - 1; i >= 0; i--) {
        const p = C.projectiles[i]; if (!p || p.stuck || p.life <= 0) continue; const mine = p.owner === 'player'; if (!mine && p.owner !== 'remote') continue;
        const orb = (mine ? orbP : P.orbPositions || []).some((o) => o.distanceTo(p.pos) < 0.7);
        if (!orb && !(mine ? his.some((r) => r.c.some((c) => segD(p.pos, c) < 1.2)) : A.rifts.some((r) => r.cuts.some(([a, b]) => segD(p.pos, [a.x, a.y, a.z, b.x, b.y, b.z]) < 1.2)))) continue;
        G.fx.sparks(p.pos, null, 10, 0xd0e0ff, 5); if (orb) G.sfx.hitShield(p.pos); C.dropProjectile(p);
      }
    }
    K.handlers.vsc = function (m, from) {
      if (m.to !== K.id) { if (host() && K.players.has(m.to)) { m.i = from; K.net.send(m.to, m); } return; }
      if (m.n !== S.n || (host() ? from : m.i) !== foeId() || !(m.l > 0)) return;
      const c = m.c.slice(0, 4).filter((q) => Array.isArray(q) && q.length === 6 && q.every(Number.isFinite)); if (c.length) tears.L.push({ c, end: now() + Math.min(20, m.l) * 1000 });
    };
    // a decoy of its own draws what you have set down and raised, as one of yours draws the foes (enemies.js target): while it stands they go for
    // it over the one who set it down, and each blow it takes wears a second off it. Nothing of yours finds one who is unseen
    const lureOf = (d) => d.lure || (d.lure = {
      isEnemy: true, custom: true, rival: true, boss: true, huCC: true, lure: d, get alive() { return d.t > 0 && C.decoys.includes(d); }, def: { id: 'rival', name: '', plan: 'human', frontArmor: 0 }, st: {}, level: 1, hp: 1, maxHp: 1, shield: 0, maxShield: 0,
      radius: 0.45, height: 1.8, pos: d.pos, vel: V(), yaw: 0, hitW: [], centerRef: V(d.pos.x, d.pos.y + 1.1, d.pos.z), centerPos() { return this.centerRef.clone(); }, lead: (c) => c, knockback() {}, bloodColor: 0x8090a0,
    });
    const theirs = (pos, r) => C.decoys.find((d) => d.t > 0 && d.who === rv.rid && d.pos.distanceTo(pos) < r && C.inDecoy(d.pos, d.r, pos)) || null;
    // (how far the other's draws is not shown in a bout)
    { const p0 = C.prey, g0 = C.getDecoy, w0 = C.decoyShow;
      C.decoyShow = (d) => (K.boutOn() && d.who !== undefined ? 0 : w0(d));
      C.prey = function (pos, r, e) { if (!rv || !K.boutOn()) return p0.apply(this, arguments); const d = theirs(pos, r); if (d) return lureOf(d); const q = p0.apply(this, arguments); return q === rv && rv.unseen ? null : q; };
      C.getDecoy = function () { return K.boutOn() ? C.decoys.find((d) => d.t > 0 && d.who === undefined) || null : g0.apply(this, arguments); }; }
    // (a bolt that seeks it ends there)
    const lured = () => { for (const p of C.projectiles) { const e = p.target; if (e && e.lure && p.life > 0 && p.pos.distanceTo(e.centerRef) < 0.8) { p.life = 0; e.lure.t -= 1; } } };
    // each frame: what has been done to it since the last one is told to the other - how it was thrown and drawn, what it was stunned, frozen,
    // slowed and set alight with - and it is put where the other is
    function rivalTick(e, dt) {
      const rp = K.players.get(e.rid); if (!rp) return;
      const s = e.st, q = ccQ, t = now(), live = S.ph === 'fight' && !P.dead;
      if (live) {
        // (thrown: the speed given it; drawn: how far it was moved)
        const kx = e._kn.x + e.vel.x - e._v.x, ky = Math.max(e._kn.y, e.vel.y - e._v.y), kz = e._kn.z + e.vel.z - e._v.z;
        if (Math.hypot(kx, kz) > 0.05 || ky > 0.05) { const l = Math.hypot(kx, kz), c = l > 24 ? 24 / l : 1; q.push(['kn', r2(kx * c), r2(Math.min(14, ky)), r2(kz * c)]); }
        const mx = e.pos.x - e._at.x, my = e.pos.y - e._at.y, mz = e.pos.z - e._at.z;
        if (Math.hypot(mx, my, mz) > 0.004 && !(t < e._hl)) q.push(['pl', +mx.toFixed(3), +my.toFixed(3), +mz.toFixed(3)]);
        const w = e._was, sent = e._sent, rose = (k, by) => (s[k] || 0) > (w[k] || 0) + by;
        if (rose('stun', 0.05)) { q.push(['st', r2(s.stun)]); sent.stun = t; }
        if (rose('frozen', 0.05)) { q.push(['fz', r2(s.frozen)]); sent.frozen = t; }
        if (rose('root', 0.05)) { q.push(['rt', r2(s.root)]); sent.root = t; }
        // (slowed: the strongest of what is on it, and for how long)
        let k = 0, d = 0; const slow = (v, l) => { if (l > 0.05 && v > k + 0.001) { k = v; d = l; } };
        slow(s.shellSlowK || 0.4, s.shellSlow || 0); slow(0.35, s.slow || 0); slow(0.6, s.elSlow || 0); slow(EL.slowOf(e) || 0, EL.auraLeft(e));
        if (k > 0 && (k > (w.sk || 0) + 0.01 || d > (w.sd || 0) + 0.15) && !(t - (sent.slow || -1e9) < 250 && k <= (sent.sk || 0) + 0.01)) { q.push(['sl', r2(k), r2(d)]); sent.slow = t; sent.sk = k; w.sk = k; w.sd = d; } else if (!(k > 0)) { w.sk = 0; w.sd = 0; } else w.sd = Math.min(w.sd || 0, d);
      } else { e._kn.set(0, 0, 0); }
      e._kn.set(0, 0, 0);
      s.fear = 0; e.stunRes = 0; e.stunImmuneUntil = 0; e.freezeImmuneUntil = 0;
      e._tick = true; e._dot.f = e._dot.p = 0; try { C.updateStatus(e, dt); } finally { e._tick = false; }
      if (live) dots(e, s, t, q);
      // (what is really on the other by now, by its own word: broken out of, cleaned off, run out)
      const ps = rp.ps | 0, gone = (k) => t - (e._sent[k] || -1e9) > 700;
      const cl = rp._vc || 0; for (const k of LIVE) if (s[k] > 0 && gone(k) && !(k === 'frozen' ? ps & 64 : cl > 0)) s[k] = 0;
      if (s.burn > 0 && gone('burn') && !(ps & 1)) { s.burn = 0; s.burnLv = 0; }
      if (s.poison > 0 && gone('poison') && !(ps & 2)) { s.poison = 0; s.poisonStacks = 0; }
      for (const k of LIVE) e._was[k] = s[k] || 0;
      e.flinch = Math.max(0, e.flinch - dt * 3);
      if (e._acc > 0) { const d = e._acc / tough(); e._acc = 0; if (live) blow(d, { src: 'skill' }, 1, 0); }
      cutDown(rp, live);
      // (whether it could see you from where it stands, as a foe's: what strikes one not on to you asks it)
      if ((e.losT -= dt) <= 0) { e.losT = 0.2; e.hasLOS = G.world.los(V(e.pos.x, e.pos.y + e.height * 0.9, e.pos.z), P.chestPos()); }
      lured();
      place(e, rp);
      flush(e);
    }
    // burning and poisoned: how it stands is told when it changes; each tick of it is the other's own (player.js updateStatuses), as strong as here
    function dots(e, s, t, q) {
      const o = e._sent, D = e._dot;
      if (s.burn > 0 && s.burnDps > 0) {
        if (D.f > 0) o.bk = D.f / Math.max(1e-6, s.burnDps * 0.5);
        const v = s.burnDps * 0.5 * (o.bk || 1), end = t + s.burn * 1000;
        if (t - (o.burn || -1e9) > 250 && (o.bl !== s.burnLv || Math.abs(v - (o.bv || 0)) > 0.04 * v || end > (o.be || 0) + 300 || !(o.bon))) { q.push(['bn', s.burnLv || 1, r2(v), r2(s.burn)]); Object.assign(o, { burn: t, bl: s.burnLv, bv: v, be: end, bon: 1 }); }
      } else o.bon = 0;
      if (s.poison > 0 && s.poisonStacks > 0) {
        if (D.p > 0) { o.pv = D.p / s.poisonStacks; }
        const v = o.pv || (s.poisonPow || C.scale(4.8)) * 0.5 * (1 + (P.stats.poisonDmg || 0) + (P.stats.dotDmg || 0)), end = t + s.poison * 1000;
        if (t - (o.poison || -1e9) > 250 && (o.pn !== s.poisonStacks || Math.abs(v - (o.ps || 0)) > 0.04 * v || end > (o.pe || 0) + 300 || !(o.pon))) { q.push(['po', s.poisonStacks, r2(v), r2(s.poison)]); Object.assign(o, { poison: t, pn: s.poisonStacks, ps: v, pe: end, pon: 1 }); }
      } else { o.pon = 0; o.pv = 0; }
    }
    // a blow that landed on the rival here: sent over with the frame's others
    // (k, p: against its overshield, C.damagePlayer's osK and osP)
    function blow(d, info, k, p) {
      const src = info.src || 'bullet';
      pend.push([r1(d), src, String(RL.key(info, src) || 'o:').slice(0, 40), (src !== 'dot' && src !== 'react' && EL.hitEl(info, src)) || 0, info.head ? 1 : 0, info.proc ? 1 : 0, Math.round((k || 1) * 1000) / 1000, p || 0]);
      last = info;
    }
    function flush(e) {
      if (!pend.length && !ccQ.length) return;
      let h = pend; const c = ccQ; pend = []; ccQ = [];
      // (a frame with more blows than this has the rest as one)
      if (h.length > 24) { const rest = h.slice(23), one = rest[0].slice(), d = rest.reduce((a, q) => a + q[0], 0); one[0] = r1(d); one[6] = r2(rest.reduce((a, q) => a + q[0] * q[6], 0) / d); h = h.slice(0, 23).concat([one]); }
      K.send({ t: 'vsh', n: S.n, to: e.rid, i: K.id, h, c }, host() ? e.rid : undefined);
    }
    // (諸刃の剣: the foes of one who holds it have more health. The other's own stays as it is: what is dealt to it is less by as much)
    const tough = () => { let v = 1; for (const [id, n] of P.buffs) { const b = G.BUFF_BY_ID[id], m = b && b.mods; if (m && m.enemyHp > 0) v += m.enemyHp * n; } return v; };
    const de0 = C.damageEnemy;
    C.damageEnemy = function (e, amount, info) {
      if (!e || !e.rival) return de0.apply(this, arguments);
      if (e.lure) { e.lure.t -= 1; G.fx.sparks(e.centerPos(), null, 6, 0x9ab0c8, 3); return 0; }
      if (e !== rv || S.ph !== 'fight' || !e.alive || (P.dead && now() - fellAt > 300)) return 0;
      const a0 = e._acc, w0 = [e._raw, e._sk, e._sp]; e._acc = 0; e._raw = 0; e._sk = 1; e._sp = 0;
      let r = 0;
      try { r = de0.apply(this, arguments); } finally {
        const d = (e._raw || e._acc) / tough(), k = e._sk, p = e._sp; e._acc = a0; [e._raw, e._sk, e._sp] = w0;
        if (d > 0) { const f = info || {}; if (e._tick && f.src === 'dot') e._dot[f.elem === 'poison' ? 'p' : 'f'] = d; else blow(d, f, k, p); }
      }
      return r;
    };

    // ---------------- what comes back of the blows
    const MET = { 1: '回避', 2: '見切り', 3: '近接防御', 4: 'スタン耐性' };
    let metT = 0;
    K.handlers.vsr = function (m, from) {
      if (m.to !== K.id) { if (host() && K.players.has(m.to)) { m.i = from; K.net.send(m.to, m); } return; }
      if (!rv || rv.rid !== (host() ? from : m.i) || m.n !== S.n) return;
      const k = m.h.find((q) => MET[q]); if (!k || now() - metT < 180) return;
      metT = now(); G.fx.dmgNum(rv.centerPos().add(V(0, 0.75, 0)), MET[k], 'immune'); if (k === 2 || k === 3) G.sfx.impact(rv.centerPos(), 'metal');
    };
    K.handlers.vsp = function (m, from) {
      const id = host() ? from : m.i, rp = K.players.get(id); if (!rp) return;
      if (host()) { m.i = id; K.relay(m, from); }
      if (m.n !== S.n) return;
      rp._vh = +m.h || 0; rp._vm = +m.m || 1; rp._vo = +m.o || 0; rp._vc = +m.s || 0; rp._vn = m.n;
      if (rv && rv.rid === id) { rv._h = Math.max(1, rp._vh * SCALE); rv.maxHp = Math.max(1, rp._vm * SCALE); rv.shieldTold(rp._vo * SCALE); }
    };

    // ================================================================ the one it is dealt to
    // (whose blow it was, for the scores and for what is said of the fall)
    let taking = null, lastBy = null, fellAt = 0;
    const seen = { par: 0, grd: 0 };
    { const p0 = CL.parry; CL.parry = function () { const r = p0.apply(this, arguments); if (r) seen.par = 1; return r; }; }
    if (W.guardAbsorb) { const g0 = W.guardAbsorb; W.guardAbsorb = function (d) { const r = g0.apply(this, arguments); if (r < d * 0.999) seen.grd = 1; return r; }; }
    { const s0 = CL.shieldAbsorb; if (s0) CL.shieldAbsorb = function (d) { const r = s0.apply(this, arguments); if (r < d * 0.999) seen.grd = 1; return r; }; }
    const dealt = { d: 0, k: {}, t: 0 };
    const dp0 = C.damagePlayer;
    C.damagePlayer = function (amount, info) {
      if (!K.live || !GM.won) return dp0.apply(this, arguments);
      if (!GM.bout || !fighting()) return 0;
      const i = info || {}, fid = foeId(), dot = i.src === 'dot' && i.blW && i.blW === nameOf(fid);
      lastBy = { by: taking || dot ? fid : -1, k: taking || (dot ? (i.cause === '毒' ? 'd:poison' : 'd:burn') : ''), a: i.cause || i.blA || '' };
      const key = lastBy.k, h0 = P.hp, o0 = P.os || 0, r = dp0.apply(this, arguments) || 0;
      if (key) { const d = (Math.min(Math.max(0, r), h0) + Math.max(0, o0 - (P.os || 0))) * SCALE; if (d > 0) { dealt.d += d; dealt.k[key] = (dealt.k[key] || 0) + d; } }
      return r;
    };
    function sendDealt() {
      if (!(dealt.d > 0)) return;
      const k = {}; for (const q in dealt.k) k[q] = Math.round(dealt.k[q]);
      const m = { t: 'vst', i: foeId(), d: Math.round(dealt.d), k }; dealt.d = 0; dealt.k = {};
      if (host()) K.handlers.vst(m); else K.send(m);
    }
    K.handlers.vst = function (m) {
      // (told on to the one who dealt it: what the guns took off is 炉心 for a 二輪兵, bike.js)
      if (m.i === K.id) { if (rv && G.Bike) G.Bike.onRival(m.k, rv.maxHp); } else if (host() && K.players.has(m.i)) K.net.send(m.i, m);
      if (!host() || !H.sc.has(m.i) || !(m.d > 0)) return;
      const s = score(m.i); s.dmg += m.d;
      if (m.k && typeof m.k === 'object') for (const q of Object.keys(m.k).slice(0, 60)) if (m.k[q] > 0) s.by[q] = (s.by[q] || 0) + m.k[q];
    };
    const SRC = { bullet: 'ranged', melee: 'melee', explosion: 'explosion', dot: 'dot', react: 'react' };
    K.handlers.vsh = function (m, from) {
      if (m.to !== K.id) { if (host() && K.players.has(m.to)) { m.i = from; K.net.send(m.to, m); } return; }
      const id = host() ? from : m.i;
      if (m.n !== S.n || !fighting() || P.dead || id !== foeId()) return;
      const rp = K.players.get(id); if (!rp) return;
      const met = [], who = nameOf(id), at = rp.pos.clone(); at.y += 1.2;
      for (const h of m.h.slice(0, 32)) {
        if (!Array.isArray(h) || !(+h[0] > 0) || P.dead) continue;
        const key = typeof h[2] === 'string' ? h[2] : 'o:', n = RL.nameOf(key), src = h[5] && h[1] !== 'dot' && h[1] !== 'react' ? 'aoe' : SRC[h[1]] || 'skill', el = typeof h[3] === 'string' && EL.BY[h[3]] ? h[3] : null;
        const info = { src, pos: at.clone(), blW: who, blA: n ? n[1] : '攻撃', rawK: SCALE, osK: U.clamp(+h[6] || 1, 0.01, 1000), osP: h[7] | 0 };
        // (what goes off by itself - a chain, a reaction, thorns - is not answered in kind: two of them would answer each other for ever)
        if (!h[5] && src !== 'dot' && src !== 'react' && rv) info.attacker = rv;
        const dodge = P.invulnT > 0 || P.rewinding; seen.par = seen.grd = 0; taking = key;
        try { C.damagePlayer(+h[0] / SCALE / (C.ENEMY_DMG || 1) * (el ? 1 - EL.selfRes(el) : 1), info); } finally { taking = null; }
        if (h[1] !== 'dot') met.push(dodge ? 1 : seen.par ? 2 : seen.grd ? 3 : 0);
      }
      for (const c of m.c.slice(0, 32)) if (Array.isArray(c) && !P.dead) { try { if (suffer(c, who) === false) met.push(4); } catch (e) { console.error(e); } }
      if (met.some((q) => q)) K.send({ t: 'vsr', n: S.n, to: id, i: K.id, h: met }, host() ? id : undefined);
    };

    // ---------------- held: stunned, frozen, rooted, time stopped or slowed. A stun, a freeze or time stopped lasts a tenth of what it does to
    // a foe: what the hands were at is broken off, and little more; for two seconds after it nothing stuns again. One that would not hold a foe
    // for 0.3 s (a well of gravity's, given anew each frame) does nothing here. A freeze still gives to jump hammered
    // (element.js), a stun is over too soon for it. The rest: jump hammered shortens it, to half at the least
    const brief = (sec) => (sec >= 0.3 ? Math.max(0.1, Math.min(8, sec) * 0.1) : 0);
    const cc = {
      stun: 0, t0: 0, root: 0, r0: 0, re: 0, slow: [], grace: 0, mv: V(), hl: null, why: '', toldT: 0, got: null, // (got: the last that held you, and for how long)
      clear() { this.stun = this.t0 = this.root = this.r0 = this.re = 0; this.slow.length = 0; this.grace = this.toldT = 0; this.mv.set(0, 0, 0); this.hl = null; this.bare = 0; if (GM.bout) GM.boutTime = 1; ccDraw(); },
    };
    const TAP = 0.22, MIN = 0.5, GRACE = 2;
    const proof = () => P.invulnT > 0 || P.rewinding;
    // (a skill held to gather or being aimed, a throwable, a flare, a wall: out of the hands, nothing of them spent - player.js stopActions
    // puts away what has the hands already, and this a key only just gone down, skillcast.js)
    const empty = () => { if (G.SkillCast) G.SkillCast.putAway(); };
    // (its name stays up for a moment: the hold itself is over before it could be read)
    const tell = (why, d) => { cc.why = why; cc.got = [why, d]; cc.toldT = now() + 700; };
    function stun(sec, why) {
      const d = brief(sec); if (!d || proof()) return true;
      if (cc.stun > 0) return true;
      if (P.elFrozen > 0) return true;
      if (now() < cc.grace || GM.time < (P.frzGrace || 0)) return false;
      cc.stun = cc.t0 = d; tell(why || 'スタン', d);
      empty(); P.stopActions('stun'); P.addShake(0.35); if (G.sfx.impact) G.sfx.impact(P.pos, 'metal');
      return true;
    }
    function suffer(c, who) {
      const k = c[0], x = +c[1] || 0, y = +c[2] || 0, z = +c[3] || 0;
      if (k === 'st') return stun(x);
      if (k === 'fz') { const d = brief(x); if (!d || proof() || P._immT > GM.time || P.elFrozen > 0) return true; if (cc.stun > 0 || now() < cc.grace) return cc.stun > 0; if (!EL.freezePlayer()) return false; P.elFrozen = P.frzT0 = d; empty(); tell('凍結', d); return true; }
      if (k === 'rt') { if (!proof() && x > cc.root) { cc.root = cc.r0 = Math.min(8, x); cc.re = 0; } return true; }
      if (k === 'tm') { if (proof()) return true; if (x >= 0.85) return stun(y, '時間停止'); const q = cc.slow.find((s) => s.s === x); if (q) { if (y > q.t) { q.t = y; q.t0 = Math.max(q.t0, y); } } else cc.slow.push({ s: x, t: y, t0: y, e: 0 }); return true; }
      if (k === 'kn') {
        if (proof()) return true;
        P.vel.x += x; P.vel.z += z;
        if (y > 0) { P.vel.y = Math.max(P.vel.y, y); if (y > 1) { P.grounded = false; P.coyote = 0; P.jumps = Math.max(P.jumps || 0, 1); } }
        return true;
      }
      if (k === 'pl') { if (!proof()) { cc.mv.x += x; cc.mv.y += y; cc.mv.z += z; } return true; }
      if (k === 'hl') { if (!proof() && (cc.hl = towed(c, foeId(), P.pos))) { P.vel.y = Math.max(P.vel.y, cc.hl.up); P.grounded = false; P.coyote = 0; } return true; }
      const cl = P.has('d_cleanse') ? 0.4 : 1, st = P.st;
      if (proof()) return true;
      // (アーマーブレイク: what overshield there is gone, and none to be had for as long)
      if (k === 'ns') { cc.bare = now() + Math.min(20, x) * 1000; if (P.os > 0 && G.sfx.shieldBreak) G.sfx.shieldBreak(P.pos); bared(); G.ui.toastSmall('🚫 アーマーブレイク：オーバーシールド無効'); return true; }
      if (k === 'sl') { st.slowLv = x >= 0.55 ? 4 : x >= 0.45 ? 3 : x >= 0.35 ? 2 : 1; st.slow = Math.max(st.slow || 0, Math.min(8, y)); return true; } // (免疫 on a slow: player.js updateStatuses)
      const ar = 1 + 0.1 * (GM.area - 1), dm = C.ENEMY_DMG || 1;
      if (k === 'bn') { const lv = Math.max(1, x | 0); if (st.burn > 0 && st.burnBy !== who && (st.burnLv || 1) > lv) return true; st.burnLv = lv; st.placeT = undefined; st.burnMul = y / SCALE / (1.6 * ar * C.burnK(lv) * dm); st.burn = Math.max(0.05, Math.min(20, z) * cl); st.burnBy = who; return true; }
      if (k === 'po') { st.poisonStacks = Math.max(1, x | 0); st.poisonMul = y / SCALE / (0.8 * ar * dm); st.poison = Math.max(0.05, Math.min(20, z) * cl); st.poisonBy = who; return true; }
      return true;
    }
    // hauled in ('hl': stop, speed, the point if it is not the one who hauls): straight there, set down stop m before it, let go where something
    // stands in the way. A body's place p and speed v, each frame; false once it is over
    function towed(c, id, p) {
      const q = { id, stop: U.clamp(+c[1] || 0, 0.5, 6), v: U.clamp(+c[2] || 0, 1, 40), at: Number.isFinite(c[3]) && Number.isFinite(c[4]) ? { x: c[3], z: c[4] } : null, t: 0, still: 0 }, to = towTo(q); if (!to) return null;
      q.l = Math.hypot(to.x - p.x, to.z - p.z); if (!(q.l > q.stop)) return null; q.max = Math.min(1.5, (q.l - q.stop) / q.v + 0.3); q.up = Math.min(4, (q.l - q.stop) * 0.5) * Math.min(1, q.v / 24); return q;
    }
    const towTo = (q) => { const rp = q.at || q.id === K.id ? null : K.players.get(q.id); return q.at || (q.id === K.id ? P.pos : rp && rp.to); };
    function tow(q, p, v, dt) {
      const to = towTo(q); q.t += dt; if (!to || q.t > q.max) return false;
      const x = to.x - p.x, z = to.z - p.z, l = Math.hypot(x, z), go = l - q.stop; q.still = q.l - l < 2 * dt && q.t > dt * 1.5 ? q.still + dt : 0; q.l = l;
      if (go < 0.06 || q.still > 0.1) { v.x = v.z = 0; return false; }
      const s = Math.min(q.v * Math.min(1, 0.4 + q.t * 6), go / Math.max(1e-3, dt)); v.x = x / l * s; v.z = z / l * s; return true;
    }
    // the keys of a move held back this frame, jump taken as a tap at what holds you
    const tapped = () => { let t = false; for (const k of G.BIND.jump || []) if (I.pressed[k]) { t = true; delete I.pressed[k]; } return t; };
    const cut = (l, t0, el) => Math.max(l - TAP, t0 * MIN - el, 0);
    const bared = () => { if (now() < cc.bare && P.os > 0) { P.os = 0; P.tShields = []; } };
    function held(dt) {
      bared();
      if (cc.stun > 0) {
        I.hold(); cc.stun -= dt;
        if (cc.stun <= 0) { cc.stun = 0; cc.grace = now() + GRACE * 1000; P.frzGrace = Math.max(P.frzGrace || 0, GM.time + GRACE); }
      }
      if (cc.root > 0) { cc.re += dt; cc.root -= dt; if (tapped()) { cc.root = cut(cc.root, cc.r0, cc.re); ccTap(); } if (cc.root < 0) cc.root = 0; }
      if (cc.slow.length) {
        const tap = I.hit('jump'); let m = 0;
        for (let i = cc.slow.length - 1; i >= 0; i--) { const s = cc.slow[i]; s.e += dt; s.t -= dt; if (tap) s.t = Math.max(s.t - TAP, s.t0 * MIN - s.e, 0); if (s.t <= 0) cc.slow.splice(i, 1); else m = Math.max(m, s.s); }
        if (tap) ccTap();
        GM.boutTime = Math.max(0.05, 1 - m);
      } else if (GM.boutTime !== 1) GM.boutTime = 1;
      if (cc.hl && (proof() || !tow(cc.hl, P.pos, P.vel, dt))) cc.hl = null;
      const v = cc.mv; if (v.x || v.y || v.z) {
        const k = Math.min(1, dt * 20), st = { canStep: true, stepH: 0.5 }, h = Math.max(1e-4, dt);
        const go = V(v.x * k / h, v.y * k / h, v.z * k / h);
        try { G.world.moveBox(P.pos, go, h, P.hw, P.height, st); } catch (e) { console.error(e); }
        if (v.y * k > 0.02) { P.grounded = false; P.vel.y = Math.max(P.vel.y, 0); }
        v.multiplyScalar(1 - k); if (v.lengthSq() < 1e-5) v.set(0, 0, 0);
      }
    }
    { const hs = P.holdsStill; P.holdsStill = () => cc.root > 0 || !!(hs && hs()); }
    const pu = P.update;
    P.update = function (dt) {
      if (!K.boutOn() || this.dead) return pu.apply(this, arguments);
      if (S.ph === 'fight') held(dt);
      else if (S.ph === 'ready') I.hold(); // (nothing hurts but while they fight: C.damagePlayer below)
      return pu.apply(this, arguments);
    };

    // ---------------- time stopped or slowed by you, and 刹那 while you aim: the other's own time
    let tmQ = 0, tmV = 0, adsT = 0;
    function timeTick(dt) {
      if (!rv || S.ph !== 'fight' || P.dead) { tmQ = 0; tmV = 0; return; }
      const t = GM.chronoT > 0 ? GM.chronoT : 0, s = t > 0 ? GM.chronoSlow || 0 : 0;
      if (t > tmQ + 0.05 || (t > 0 && s > tmV + 0.01)) ccQ.push(['tm', r2(s), r2(t)]);
      tmQ = t; tmV = s;
      adsT -= dt; if (P.has('x_slowtime') && W.adsT > 0.5 && adsT <= 0) { adsT = 0.2; ccQ.push(['tm', 0.25, 0.32]); }
    }

    // ---------------- down
    const od = K.onDown;
    K.onDown = function () {
      if (!GM.bout) return od.apply(this, arguments);
      if (!fighting()) { up(); GM.state = 'playing'; return; }
      fellAt = now();
      const w = K.msg; K.msg = () => {}; try { od.apply(this, arguments); } finally { K.msg = w; }
      GM.state = 'playing'; cc.clear(); sendDealt();
      const b = lastBy || { by: -1, k: '', a: '' }, m = { t: 'vsd', n: S.n, i: K.id, by: b.by, k: b.k, a: String(b.by >= 0 ? '' : GM.lastCause || b.a || '').slice(0, 40) };
      K.send(m); fallen(m);
    };
    K.handlers.vsd = function (m, from) { if (host()) { m.i = from; K.relay(m, from); } fallen(m); };
    function fallen(m) {
      if (m.n !== S.n || !K.boutIn(m.i) || S.fell.has(m.i)) return;
      S.fell.add(m.i);
      const by = m.by >= 0 && m.by !== m.i, n = by && typeof m.k === 'string' ? RL.nameOf(m.k) : null;
      K.feed(by ? `<b>${nm(m.by)}</b> が <b>${nm(m.i)}</b> を撃破${n ? `　${n[0]} ${U.esc(n[1])}` : ''}` : `<b>${nm(m.i)}</b> が倒れた${m.a ? `　${U.esc(String(m.a))}` : ''}`, true);
      const e = rv;
      if (e && e.rid === m.i && e.alive) {
        // (what a kill sets off goes off; nothing is counted or paid for it: lobbyDummy, as the hall's targets - combat.js killEnemy)
        e._fell = true; e.lobbyDummy = true; G.ui.hitMarker('kill');
        if (by && !P.dead) { try { C.killEnemy(e, last || { src: 'bullet' }, 0); } catch (err) { console.error(err); } }
        e.alive = false;
      }
      if (host() && H.ph === 'fight' && m.n === H.n) H.downs.set(m.i, now());
    }

    // ================================================================ the copies of the other's shots (fxsync.js): what they stop in
    const figs = new Map();
    function figure(id) {
      let f = figs.get(id); const rp = K.players.get(id), me = id === K.id; if (!me && !rp) return null;
      if (!f) { f = { id, alive: true, hitW: volumes(), pos: V(), centerRef: V(), radius: 0.45, height: 1.8, centerPos() { return this.centerRef.clone(); } }; figs.set(id, f); }
      f.alive = K.boutIn(id) && !S.fell.has(id); f.pos.copy(me ? P.pos : rp.pos); f.height = me ? P.height : 1.8 * (rp.szv || 1);
      shape(f.hitW, me ? { pos: P.pos, yaw: P.yaw, h: P.height, sz: P.size || 1 } : { body: rp.body, sz: rp.szv || 1, pos: rp.pos, yaw: rp.yaw, h: f.height * (rp.cr ? 0.72 : 1) });
      f.centerRef.copy(f.hitW[1].w).lerp(f.hitW[2].w, 0.6);
      return f;
    }
    const other = (who) => (who === S.a ? S.b : who === S.b ? S.a : -1);
    const ray = (o, d, c, r) => { const x = o.x - c.x, y = o.y - c.y, z = o.z - c.z, b = x * d.x + y * d.y + z * d.z, q = x * x + y * y + z * z - r * r, h = b * b - q; if (h < 0) return -1; const t = -b - Math.sqrt(h); return t >= 0 ? t : q < 0 ? 0 : -1; };
    K.boutHits = function (who, o, d, maxT, excl, pad) {
      const f = figure(other(who)); if (!f || !f.alive || (excl && excl.has && excl.has(f))) return [];
      let best = Infinity, part = null;
      for (const h of f.hitW) { const t = ray(o, d, h.w, h.r + (pad || 0)); if (t >= 0 && t < best) { best = t; part = h.part; } }
      return best < maxT ? [{ e: f, t: best, part, key: best }] : [];
    };
    K.boutFoe = (who) => { const f = figure(other(who)); return f && f.alive ? f : null; };

    // ================================================================ what is shown
    const CSS = `
    #vs-bar{position:absolute;left:50%;top:56px;transform:translateX(-50%);width:min(720px,calc(100vw - 2 * (max(var(--lw,300px),var(--rw,300px)) + var(--hud-pad,16px) + 24px)));display:none;pointer-events:none}
    #vs-bar .vb-h{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:end;gap:16px;margin-bottom:5px}
    #vs-bar .vb-n{font:700 15px 'Noto Sans JP',sans-serif;color:#f0e0c0;text-shadow:0 1px 3px #000,0 0 6px #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-bottom:2px}
    #vs-bar .vb-n.r{text-align:right}
    #vs-bar .vb-s{font:900 25px/1 'Cinzel','Noto Sans JP',serif;color:var(--gold2);text-shadow:0 2px 8px #000,0 0 2px #000;letter-spacing:2px;white-space:nowrap;font-variant-numeric:tabular-nums}
    #vs-bar .vb-s em{font-style:normal;color:var(--dim);font-size:17px;margin:0 7px;position:relative;top:-2px}
    #vs-bar .vb-g{display:grid;grid-template-columns:1fr 1fr;gap:14px}
    #vs-bar .vb-b{position:relative;height:16px;border-radius:2px;overflow:hidden;background:linear-gradient(180deg,rgba(0,0,0,.8),rgba(34,30,25,.6));box-shadow:inset 0 2px 4px rgba(0,0,0,.9),inset 0 0 0 1px rgba(0,0,0,.7),0 0 0 1px rgba(170,138,84,.44),0 0 0 2px rgba(0,0,0,.5)}
    #vs-bar .vb-b u,#vs-bar .vb-b s{position:absolute;top:0;bottom:0;text-decoration:none}
    #vs-bar .vb-b.l u,#vs-bar .vb-b.l s{right:0}
    #vs-bar .vb-b.r u,#vs-bar .vb-b.r s{left:0}
    #vs-bar .vb-b s{background:#d8c08c;transition:width .7s .25s}
    #vs-bar .vb-b u{background:linear-gradient(180deg,#c04a34,#6e1a10);box-shadow:inset 0 1px 0 rgba(255,255,255,.3),inset 0 -3px 4px rgba(0,0,0,.32);transition:width .08s linear}
    #vs-bar .vb-b.me u{background:linear-gradient(180deg,#8aa866,#3e5a2a)}
    #vs-bar .vb-b b{position:absolute;inset:0;font:700 12px/16px 'Noto Sans JP',sans-serif;color:#fff;text-align:center;text-shadow:0 0 3px #000,0 0 3px #000;font-variant-numeric:tabular-nums}
    #vs-bar .vb-b b i{font-style:normal;color:#bfe0f4}
    #vs-mid{position:absolute;left:0;right:0;top:27%;text-align:center;pointer-events:none;display:none}
    #vs-mid b{display:block;font:900 clamp(56px,9vw,112px)/1.05 'Cinzel','Noto Sans JP',serif;color:var(--gold2);text-shadow:0 4px 24px #000,0 0 2px #000}
    #vs-mid b.tx{font-size:clamp(34px,5vw,64px);letter-spacing:8px;text-indent:8px}
    #vs-mid span{display:block;font:700 17px 'Noto Sans JP',sans-serif;color:var(--text);text-shadow:0 2px 8px #000,0 0 3px #000;letter-spacing:2px;margin-top:4px}
    #vs-cc{position:absolute;left:50%;bottom:25%;transform:translateX(-50%);min-width:300px;text-align:center;pointer-events:none;display:none}
    #vs-cc b{display:block;font:900 19px 'Cinzel','Noto Sans JP',serif;color:#f1d79b;letter-spacing:4px;text-shadow:0 2px 8px #000,0 0 3px #000}
    #vs-cc span{display:block;font:700 14px 'Noto Sans JP',sans-serif;color:#ece4d4;margin:5px 0 7px;text-shadow:0 1px 4px #000}
    #vs-cc kbd{margin-right:6px}
    #vs-cc div{height:3px;background:rgba(0,0,0,.6);box-shadow:0 0 0 1px rgba(170,138,84,.44)}
    #vs-cc em{display:block;height:100%;background:#e0b660;transform-origin:0 50%}
    #vs-cc.tap{animation:vsTap .12s}
    @keyframes vsTap{50%{transform:translateX(-50%) scale(1.05)}}
    #vs-call{font:700 14px 'Noto Sans JP',sans-serif;color:var(--gold2);margin-top:14px;min-height:20px}
    #vs-call b{font-variant-numeric:tabular-nums}
    .vs-panel{width:min(760px,94vw);text-align:center}
    .vs-panel .vs-ttl{font:900 30px/1.2 'Cinzel','Noto Sans JP',serif;color:var(--gold2);letter-spacing:5px;text-shadow:0 1px 0 rgba(0,0,0,.95),0 0 20px rgba(201,164,92,.22)}
    .vs-panel .vs-ttl small{margin-left:12px;font-size:.6em;color:var(--gold2)}
    .vs-panel .vs-next{font:700 15px 'Noto Sans JP',sans-serif;color:var(--text);margin-top:6px}
    .vs-panel .vs-next b{color:var(--gold2);font-variant-numeric:tabular-nums}
    .vs-panel .vs-tb{width:100%;border-collapse:collapse;margin:16px 0 4px;font:600 14px 'Noto Sans JP',sans-serif;color:#e8dcc4}
    .vs-panel .vs-tb th{font-size:12px;color:var(--dim);font-weight:600;padding:4px 10px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}
    .vs-panel .vs-tb td{padding:8px 10px;border-bottom:1px solid rgba(217,180,106,.13);text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
    .vs-panel .vs-tb th:first-child,.vs-panel .vs-tb td:first-child{text-align:left}
    .vs-panel .vs-tb td:first-child{max-width:210px;overflow:hidden;text-overflow:ellipsis;font-weight:700}
    .vs-panel .vs-tb td:last-child{max-width:240px;overflow:hidden;text-overflow:ellipsis}
    .vs-panel .vs-tb .big{font-size:18px;color:var(--gold2);font-weight:800}
    .vs-panel .vs-tb .me td:first-child{color:var(--gold2)}
    .vs-panel .vs-tb .ok{color:#a8cc88}
    .vs-panel .vs-tb .dim{color:var(--dim)}
    .vs-panel .vs-took{margin-top:12px;text-align:left}
    .vs-panel .vs-btns{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px}
    html.vs-on #hp-text .revives,html.vs-end #coop-spec{display:none!important}
    html.m #vs-bar{top:calc(var(--pu)*32);width:min(calc(var(--pu)*388),calc(100vw - var(--pu)*376))}
    html.m #vs-bar .vb-h{gap:calc(var(--pu)*10);margin-bottom:calc(var(--pu)*3)}
    html.m #vs-bar .vb-g{gap:calc(var(--pu)*10)}
    html.m #vs-bar .vb-n{font-size:min(calc(var(--pu)*13),1.6vw)}
    html.m #vs-bar .vb-s{font-size:min(calc(var(--pu)*19),2.3vw)}
    html.m #vs-bar .vb-s em{font-size:min(calc(var(--pu)*13),1.6vw)}
    html.m #vs-bar .vb-b{height:calc(var(--pu)*12)}
    html.m #vs-bar .vb-b b{font-size:min(calc(var(--pu)*10),1.25vw);line-height:calc(var(--pu)*12)}
    html.m #vs-mid{zoom:.7}
    html.m #vs-cc{zoom:.75;bottom:27%;min-width:240px}
    `;
    { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
    const make = (id) => { const d = document.createElement('div'); d.id = id; G.ui.el.hud.appendChild(d); return d; };
    const bar = make('vs-bar'), mid = make('vs-mid'), hold = make('vs-cc');
    const put = (el, h) => { if (el._h !== h) { el._h = h; G.ui.put(el, h); } };
    const show = (el, on) => { const v = on ? 'block' : 'none'; if (el.style.display !== v) el.style.display = v; };
    // (html.vs-on: a bout is on, .vs-end: it has just been decided - the lantern's count and the line of the one who watches are out of the way)
    const mark = (on, end) => { const c = document.documentElement.classList; if (c.contains('vs-on') !== on) c.toggle('vs-on', on); if (c.contains('vs-end') !== end) c.toggle('vs-end', end); };
    const hudOff = () => { mark(false, false); show(bar, false); show(mid, false); show(hold, false); };
    const winsOf = (id) => { const s = S.sc.find((q) => q[0] === id); return s ? s[1] : 0; };
    const tally = () => `${winsOf(S.a)} - ${winsOf(S.b)}`;
    const vit = (id) => {
      if (id === K.id) return { h: P.dead ? 0 : P.hp, m: P.stats.maxHp, o: P.os || 0 };
      const rp = K.players.get(id); if (!rp || S.fell.has(id)) return { h: 0, m: rp ? rp.maxHp : 1, o: 0 };
      return rp._vn === S.n ? { h: rp._vh, m: rp._vm, o: rp._vo } : { h: rp.hp, m: rp.maxHp, o: 0 };
    };
    // (your own on the left; one who watches has them as they are)
    function barDraw() {
      const on = S.ph === 'ready' || S.ph === 'fight' || S.ph === 'end'; show(bar, on); if (!on) return;
      const L = S.b === K.id ? [S.b, S.a] : [S.a, S.b];
      const one = (id, c) => { const v = vit(id), k = U.clamp(v.h / Math.max(1, v.m), 0, 1) * 100, hp = G.ui.hpN(v.h), w = hp > 0 ? Math.max(0.6, k).toFixed(1) : '0'; return `<div class="vb-b ${c}${id === K.id ? ' me' : ''}"><s style="width:${w}%"></s><u style="width:${w}%"></u><b>${hp} / ${G.ui.hpN(v.m)}${v.o >= 0.1 ? ` <i>+${G.ui.hpN(v.o)}</i>` : ''}</b></div>`; };
      put(bar, `<div class="vb-h"><div class="vb-n">${nm(L[0])}</div><div class="vb-s">${winsOf(L[0])}<em>-</em>${winsOf(L[1])}</div><div class="vb-n r">${nm(L[1])}</div></div><div class="vb-g">${one(L[0], 'l')}${one(L[1], 'r')}</div>`);
    }
    let cntN = -1;
    function midDraw() {
      const l = left(), go = S.ph === 'fight' && now() < goT, on = (S.ph === 'ready' && l > 0) || go; show(mid, on && !document.querySelector('#screens .panel') && !G.InvUI.isOpen()); if (!on) { cntN = -1; return; }
      const n = go ? 0 : Math.max(1, Math.ceil(l));
      if (n !== cntN) { cntN = n; if (n) G.sfx.ui('hover'); }
      put(mid, go ? '<b class="tx">戦闘開始</b>' : `<b>${n}</b><span>${nm(S.a)} 対 ${nm(S.b)}</span>`);
    }
    function ccDraw() {
      const q = cc.slow.reduce((a, s) => (s.t0 > 0.5 && (!a || s.t > a.t) ? s : a), null);
      const r = cc.root > 0 ? ['移動不可', cc.root / cc.r0] : q ? ['時間減速', q.t / q.t0] : null, told = now() < cc.toldT;
      show(hold, (!!r || told) && S.ph === 'fight' && !P.dead);
      if (told) { put(hold, `<b>${cc.why}</b>`); return; } if (!r) return;
      put(hold, `<b>${r[0]}</b><span><kbd>${U.esc(String(G.K('jump')))}</kbd>連打で短縮</span><div><em style="transform:scaleX(${U.clamp(r[1], 0, 1).toFixed(3)})"></em></div>`);
    }
    const ccTap = () => { hold.classList.remove('tap'); void hold.offsetWidth; hold.classList.add('tap'); if (G.sfx.mech) G.sfx.mech('click', 0, 0.35); };

    // ---------------- the clear screen: asking for it
    function callDraw() {
      const box = document.querySelector('#screens .victory-panel .end-btns'), b0 = document.getElementById('v-duel'), l0 = document.getElementById('vs-call');
      const others = K.players.size > 1 && [...K.players.values()].some((rp) => rp.id !== K.id && K.samePlace(rp));
      const on = !!box && S.ph === 'off' && others && now() - S.heard < 3500;
      if (!on) { if (b0) b0.remove(); if (l0) l0.remove(); return; }
      let b = b0, l = l0;
      if (!b) { b = document.createElement('button'); b.className = 'btn'; b.id = 'v-duel'; b.onclick = () => ask(!S.w.includes(K.id)); box.appendChild(b); }
      if (!l) { l = document.createElement('div'); l.id = 'vs-call'; box.before(l); }
      put(b, S.w.includes(K.id) ? '対戦を取り消す' : '⚔️ 対戦');
      const names = S.w.map(nm).join('・');
      put(l, !S.w.length ? '' : S.end ? `${names}　対戦開始まで <b>${Math.ceil(left())}秒</b>` : `${names} が対戦を希望`);
    }
    // ---------------- between the bouts, and at the end: the scores
    const topName = (k) => { const n = k ? RL.nameOf(k) : null; return n ? `${n[0]} ${U.esc(n[1])}` : '<span class="dim">—</span>'; };
    const rows = (sc) => sc.slice().sort((p, q) => q[1] - p[1] || q[3] - p[3]);
    function table(sc, mark) {
      return `<table class="vs-tb"><tr><th></th>${mark ? '<th></th>' : ''}<th>勝ち</th><th>与ダメージ</th><th>最多与ダメージ</th></tr>${rows(sc).map((q) => `<tr class="${q[0] === K.id ? 'me' : ''}"><td>${U.esc(String(q[5] || ''))}</td>${mark ? `<td>${mark(q[0])}</td>` : ''}<td><span class="big">${q[1] | 0}</span> / ${q[2] | 0}</td><td>${U.fmt(q[3] || 0)}</td><td>${topName(q[4])}</td></tr>`).join('')}</table>`;
    }
    let restUp = false;
    function restShow(first) {
      if (first) { restUp = true; took = lostLast() ? RL.took() : null; }
      if (!restUp || S.ph !== 'rest' || GM.state !== 'modal' || G.InvUI.isOpen() || G.Forge.isOpen() || document.querySelector('#screens .choice')) return; // (the forge's screen: an armourer's box used from the bag)
      const nx = S.nx || [], mine = nx.includes(K.id), ok = S.rdy.includes(K.id);
      const nu = K.NuMate && { ttl: S.wn >= 0 ? nm(S.wn) + ' の勝ち' : '', row: S.row, next: nx.length ? [nm(nx[0]), nm(nx[1])] : null, left: Math.ceil(left()), took: took && took.html, ready: mine ? ok : undefined, join: !S.w.includes(K.id), cpu: K.cpu, host: host(),
        rows: rows(S.sc).map((q) => ({ me: q[0] === K.id, name: U.esc(String(q[5] || '')), st: S.rdy.includes(q[0]) ? 'ok' : nx.length && !nx.includes(q[0]) ? 'watch' : '', win: q[1] | 0, of: q[2] | 0, dmg: U.fmt(q[3] || 0), top: topName(q[4]) })) };
      const s = nu ? G.ui.screen(K.NuMate.rest(nu), 'nu-scr dim') : G.ui.screen(`<div class="panel vs-panel"><div class="vs-ttl">${S.wn >= 0 ? nm(S.wn) + ' の勝ち' + (S.row > 1 ? `<small>${S.row}連勝</small>` : '') : ''}</div>
        <div class="vs-next">${nx.length ? `${nm(nx[0])} 対 ${nm(nx[1])}　` : ''}開始まで <b id="vs-t">${Math.ceil(left())}秒</b></div>
        ${table(S.sc, (id) => (S.rdy.includes(id) ? '<span class="ok">✅ 準備完了</span>' : nx.length && !nx.includes(id) ? '<span class="dim">👁 観戦</span>' : ''))}
        ${took ? `<div class="rl vs-took"><div class="rl-box rl-took"><div class="rl-h">直前に受けた攻撃</div>${took.html}</div></div>` : ''}
        <div class="vs-btns">${mine ? `<button class="btn primary" id="vs-ok"${ok ? ' disabled' : ''}>✅ 準備完了</button>` : ''}${S.w.includes(K.id) ? '' : '<button class="btn primary" id="vs-in">⚔️ 参加する</button>'}<button class="btn" id="vs-bag">🎒 インベントリ</button>${K.cpu ? '<button class="btn" id="vs-dev">🛠 ビルドを変える</button>' : ''}${host() ? '<button class="btn" id="vs-end">🏁 対戦モードを終了する</button>' : ''}</div></div>`, 'dim');
      if (nu) K.NuMate.mount(s);
      const on = (id, f) => { const b = s.querySelector(id); if (b) b.onclick = f; };
      on('#vs-ok', () => { if (!S.rdy.includes(K.id)) sayReady(); }); on('#vs-in', () => ask(true)); on('#vs-bag', bag); on('#vs-dev', () => { G.sfx.ui('open'); G.Dev.versus.build(); });
      on('#vs-end', () => { G.sfx.ui('click'); askEnd(() => restShow()); });
    }
    let took = null;
    const lostLast = () => S.wn >= 0 && S.wn !== K.id && K.boutIn(K.id);
    function bag() { if (S.ph !== 'rest' || GM.state !== 'modal') return; G.ui.clearScreen(); GM.state = 'playing'; G.InvUI.open(null); }
    const askEnd = (back) => G.ui.choice('対戦モードを終了しますか？', '全員が最終結果に移り、降下口へ戻ります。', [{ icon: '🏁', label: '終了して最終結果へ', onPick: () => { if (host() && ON[H.ph]) finish(); } }], back);
    function overShow(sc) {
      restUp = false;
      const s = G.NuEnd ? G.NuEnd.scores(table(sc)) : G.ui.screen(`<div class="panel vs-panel"><div class="vs-ttl">対戦終了<small>最終結果</small></div>${table(sc)}<div class="vs-btns"><button class="btn primary" id="vs-home">⬇️ 降下口へ戻る</button></div></div>`, 'dim');
      s.querySelector('#vs-home').onclick = () => { G.sfx.ui('click'); GM.toLobby(); };
      if (K.homeDraw) K.homeDraw(); // (with others there: together, once all are done with the scores - hall.js)
    }
    // the bag closed between two bouts: back to the scores, the pointer left free
    const ic0 = G.InvUI.close;
    G.InvUI.close = function () {
      if (!GM.bout || S.ph !== 'rest' || !G.InvUI.isOpen()) return ic0.apply(this, arguments);
      const rl = I.requestLock; I.requestLock = () => {}; try { ic0.apply(this, arguments); } finally { I.requestLock = rl; }
      GM.state = 'modal'; restShow();
    };
    window.addEventListener('keydown', (e) => {
      if (e.repeat || S.ph !== 'rest' || !GM.bout || (K.hold && K.hold()) || GM.state !== 'modal' || G.InvUI.isOpen() || document.querySelector('#screens .choice') || (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) return;
      if (G.BIND.status.includes(e.code) || G.BIND.inventory.includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); bag(); }
    }, true);
    // the pause menu: the host may end it, and leaving in a bout is losing it
    const pz = G.ui.pause;
    G.ui.pause = function () {
      const r = pz.apply(this, arguments); if (!K.boutOn()) return r;
      const q = document.getElementById('p-quit'); if (!q) return r;
      q.onclick = () => { G.sfx.ui('click'); G.ui.choice('抜けますか？', host() ? '対戦モードもここで終了し、全員が降下口へ戻ります。' : S.ph === 'fight' && K.boutIn(K.id) ? 'この対戦は負けになります。' : '自分の降下口へ戻ります。', [{ icon: '🚪', label: '抜ける', onPick: () => K.quit() }], () => G.ui.pause()); };
      if (host()) { const b = document.createElement('button'); b.className = 'btn'; b.id = 'p-vsend'; q.before(b); G.ui.put(b, '🏁 対戦モードを終了する'); b.onclick = () => { G.sfx.ui('click'); askEnd(() => G.ui.pause()); }; }
      return r;
    };

    // ================================================================ what a bout holds back, and the ways out of it
    // (chests, scrolls, the rift: nothing of the room answers while a bout is on; no lantern, no hand up, nobody new: core.js K.lantern, team.js)
    { const f = GM._steps.updateInteraction; GM._steps.updateInteraction = function () { if (GM.bout) { G.ui.showInteract(null); G.ui.holdRing(-1); return; } return f.apply(this, arguments); }; }
    if (G.MidSave) { const f = G.MidSave.hold; G.MidSave.hold = () => !!GM.bout || !!(f && f()); }
    // (left from the pause: straight to one's own hall - the run was won and its result shown long since)
    { const f = K.quit; K.quit = function () { if (GM.bout) { sendDealt(); leave(); S.ph = 'none'; K._resShown = 1; } return f.apply(this, arguments); }; }
    // the host gone: what is known of the scores is the result
    { const f = K.drop; K.drop = function (id) { const was = !host() && id === 0 && GM.bout, r = f.apply(this, arguments); if (was && GM.bout) { try { over(); } catch (e) { console.error(e); } } return r; }; }
    if (G.Lobby) { const f = G.Lobby.home; G.Lobby.home = function () { reset(); return f.apply(this, arguments); }; }
    for (const k of ['startRun', 'enterArea']) { const f = GM[k]; if (f) GM[k] = function () { reset(); return f.apply(this, arguments); }; }

    // ---------------- each frame, each message round
    const of0 = K.onFrame, on0 = K.onNet;
    let sT = 0;
    K.onFrame = function (dt) {
      if (of0) of0.apply(this, arguments);
      if (!GM.won) { if (S.ph !== 'none' || H.ph !== 'none') reset(); return; }
      if (host()) hostTick();
      if (K.Cover) K.Cover.tick(H.ph === 'off' && H.end ? 'wait' : H.ph);
      callDraw();
      if (!GM.bout) return;
      if (K.Venue) K.Venue.tick(dt);
      mark(true, S.ph === 'end'); timeTick(dt); barDraw(); midDraw(); ccDraw();
      if (S.ph === 'rest') { const t = document.getElementById('vs-t'), v = Math.ceil(left()) + '秒'; if (t && t.textContent !== v) t.textContent = v; }
      sT -= dt; if (sT <= 0) { sT = 0.5; if (fighting()) sendDealt(); }
      for (const rp of K.players.values()) {
        const B = rp.id !== K.id && rp.body; if (!B) continue;
        // (the one you fight: no name or bar over the head - it would show through the walls; unseen when it is invisible)
        const foe = rv && rp.id === rv.rid, watched = !K.boutIn(K.id);
        for (const s of [B.tag, B.badge, B.hpFg, B.hpBg]) if (s && !watched) s.visible = false;
        if (!K.boutIn(rp.id) && S.ph !== 'rest') B.root.visible = false;
        else if (foe && rp.ps & 16 && !rp.dead) B.root.visible = false;
        // (a bright edge round the one you fight, where it is in sight: body.js)
        K.edge(B, !!foe && S.ph !== 'rest' && !rp.dead && !S.fell.has(rp.id));
      }
    };
    K.onNet = function () {
      if (on0) on0.apply(this, arguments);
      if (!GM.bout || !K.boutIn(K.id) || !ON[S.ph]) return;
      K.send({ t: 'vsp', i: K.id, n: S.n, h: P.dead ? 0 : r2(P.hp), m: r2(P.stats.maxHp), o: P.os > 0 ? r2(P.os) : 0, s: r2(Math.max(cc.stun, cc.root, 0)) });
    };
    K.VS = { S, H, cc, brief, rival: () => rv, spots, cells, want, finish, ask, sayReady, reset, left, suffer, open, draw, vit, edit, wait, bag, fightT, towed, tow };
  };
})();
