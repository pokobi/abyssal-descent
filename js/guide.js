'use strict';
// The guide (手引き): what is taught when, after the prologue (js/prologue.js). How it looks is js/tutprompt.js's (one big key at the lower
// middle, one thing lit while the world stands, a thing met for the first time) and js/guidecard.js's (the light on the floor to a place).
//  - The hall of descent (lobby.js), the first time in: two goals only. The class bench - a line of light on the floor leads there, and its
//    screen is gone through once, the seven classes passing by while their arms and skills are lit - then the lift. Riding it ends them.
//    The other stations say what they are the first time one comes near.
//  - The first run. One who left the prologue out gets its controls here, each at the moment it is of use (FIGHT). Everyone gets a few
//    words for each thing met for the first time (NOTES), CFG.perArea of them in an area at most, none over a fight but the ones about it.
//    Time stands once only: before the first gate, since there is no way back through it. Elements are led through to the first reaction
//    (elemTick): shoot the foe whose element answers yours, and the reaction that comes is named.
//  - A control not used for a while is recalled where it would help: once, for a few seconds (NUDGE).
//  - A phone's own practice of its buttons (TOUCH), once, for a save whose first steps are long over; the hall's 手引き station has it again.
//  - Alone only (CFG.soloOnly): with others in the game nothing of it shows, and while the first steps run the door is shut to those who
//    would join (the shared game asks GD.closed; it tells this page it is shared through GD.together - nothing here knows that game).
//  - The setting askTutorial ("show the guide"): off, nothing shows. A save with runs in it starts none of it by itself.
(function () {
  const GD = (G.Guide = {});
  // the objective's hand-off: an objective marked `tutorial` is run by G.Tutorial.update in place of the game's own (game.js
  // updateObjective; a page that takes its objective from elsewhere puts its own update here)
  G.Tutorial = { active: false, update() {} };
  // ---------------- what can be set: in one place ----------------
  const CFG = (GD.CFG = {
    soloOnly: true,             // the guide only alone (a shared game: hidden, and the door shut while it runs)
    perArea: 2,                 // things met for the first time: so many in one area at most
    fightAreas: 3,              // the controls of the prologue, for one who left it out: up to this area of the first run
    say: 4.2,                   // seconds a line with nothing to press stays
    max: 14,                    // seconds a control stays up when it is not used
    nudge: { areas: 2, sec: 6 },   // a control unused for so many areas is recalled, for so long
    turn: 1500,                 // ms each class is shown while the class screen is explained
    // a foe to point at: this near (m), its middle this far in (0..1 from the middle of the screen to its edge)
    foe: { range: 26, view: 0.7 },
  });
  const U = G.U;
  const GM = () => G.game, P = () => G.player, T = G.Prompt, C = G.GuideCard;
  const $ = (id) => document.getElementById(id);
  const phone = () => document.documentElement.classList.contains('m');
  const pc = (a, b) => (phone() ? b : a);
  const k = (s) => C.k(s);
  // (a phone: the button itself as it is drawn on the screen, not its name - guidecard.js GC.btn)
  const K = (a) => (phone() ? C.btn(a) : k(G.K(a)));
  const CLICK = () => pc(C.mouse('l'), C.btn('fire'));
  const RCLICK = () => pc(C.mouse('r'), C.btn('ads'));
  // (a page that is a test's - tests/coop/cdp.js marks it: time never stands and the door stays open, as the other tests expect)
  const soft = () => !!window.ABYSS_GUIDE_SOFT;
  // the shared game says when others are in it (js/coop/core.js puts its own here)
  GD.together = () => false;
  const alone = () => !(CFG.soloOnly && GD.together());
  const PRO = () => G.Prologue || null;
  const inPrologue = () => { const p = PRO(); return !!(p && p.active && p.active()); };
  // the controls have been taught (the prologue played to its end)
  const taught = () => { const p = PRO(); return !!(p && p.done && p.done() && !(p.skipped && p.skipped())); };

  // ---------------- what is kept ----------------
  // save.data.guide = { hall: { done: [goal ids], end: bool }, seen: { id: 1 }, quiet: bool (a save from before: nothing by itself),
  //   fight: bool (the controls in the first run over), again: bool (asked for from the station: the controls too, prologue or not),
  //   touch: { done: [ids], end: bool, told: bool } (the phone's practice) }. The prologue keeps its own beside these.
  const SAVE = () => {
    const d = G.save.data;
    if (!d.guide || typeof d.guide !== 'object' || !d.guide.hall) {
      // a save that has been played (runs, a run kept, the old question asked): nothing starts by itself. (The prologue may have put its
      // own there before: kept)
      const r = d.records || {}, S = d.settings || {};
      const old = (r.runs | 0) > 0 || !!S.lobbyAsked || (r.bestArea | 0) > 0;
      d.guide = Object.assign({}, d.guide, { hall: { done: [], end: old }, seen: {}, quiet: old, fight: old });
    }
    const g = d.guide;
    if (!g.hall || typeof g.hall !== 'object') g.hall = { done: [], end: false };
    if (!Array.isArray(g.hall.done)) g.hall.done = [];
    if (!g.touch || typeof g.touch !== 'object') g.touch = { done: [], end: false };
    if (!Array.isArray(g.touch.done)) g.touch.done = [];
    if (!g.seen || typeof g.seen !== 'object') g.seen = {};
    if (g.fight === undefined) g.fight = !!g.quiet; // (a save from before the fight's hints: as its notes are)
    return g;
  };
  GD.saved = SAVE; // (js/priestdrill.js keeps its own mark there)
  GD.on = () => !!(G.save && G.save.data && G.save.data.settings && G.save.data.settings.askTutorial !== false);
  const write = () => { try { G.save.write(); } catch (e) { /* ignore */ } };
  const shownScreen = () => { const s = $('screens'); return !!(s && s.childElementCount); };
  const near = (p, r) => Math.hypot(P().pos.x - p.x, P().pos.z - p.z) < r;
  const v3 = new THREE.Vector3();
  // on the screen, well inside it (0..1 of the way from the middle to the edge)
  const inView = (p, m) => { const cam = G.camera; if (!cam) return false; v3.copy(p).project(cam); return v3.z < 1 && Math.abs(v3.x) < (m || 0.8) && Math.abs(v3.y) < (m || 0.8); };

  // ---------------- a control put up by the guide, for so long at most ----------------
  // (say: G.Prompt.show's own, with sec: gone after so many seconds seen, done or not)
  let mine = null;
  function say(o) { mine = { id: o.id, t: 0, sec: o.sec || (o.keys && o.keys.length ? CFG.max : CFG.say) }; T.show(o); }
  const mineUp = () => !!(mine && T.now() === mine.id);
  function mineTick(dt) { if (!mine) return; if (T.now() !== mine.id) { mine = null; return; } if (!T.waits()) mine.t += dt; if (mine.t > mine.sec) { T.hide(mine.id); mine = null; } }
  const unsay = () => { if (mine) { T.hide(mine.id); mine = null; } };

  // ---------------- the hall's two goals ----------------
  const HALL = [
    { id: 'class', at: 'armory', goal: 'クラス選びの台へ' },
    { id: 'lift', at: 'lift', goal: '昇降機で降下' },
  ];
  GD.HALL = HALL;
  const skillSlots = () => (P().skills || []).slice(1).filter(Boolean);
  const ultSlot = () => (P().skills || [])[0] || null;
  const firstI = () => Math.max(1, (P().skills || []).findIndex((s, i) => i > 0 && s)), firstK = () => K('skill' + (firstI() + 1));
  const firstS = () => 'skill' + (firstI() + 1);
  // a skill gathered, one set down on a spot: the first there is of each (skillcast.js); held - on a phone the finger stays down - and put away
  const ofKind = (kd) => (P().skills || []).findIndex((s) => s && G.SkillCast && G.SkillCast.kind(s.id) === kd);
  const hasGren = () => (P().slotCells ? P().slotCells('g') : []).some((id) => id && G.abilities.grenHave(id) > 0);
  // the phone's practice of its own buttons, for one who knows the game: each done by doing it
  const TOUCH = [
    { id: 't_flick', keys: () => [firstS()], text: 'はじいてスキル', ok: (s) => s.sk, need: () => skillSlots().length > 0 },
    { id: 't_ult', keys: () => ['skill1'], text: '上へはじいてアルティメット', ok: (s) => s.ult, need: () => !!ultSlot() },
    { id: 't_hold', keys: () => ['skill' + (ofKind('charge') + 1)], text: '押し続けてためる', hold: true, ok: (s) => s.gath, need: () => ofKind('charge') >= 0 },
    { id: 't_place', keys: () => ['skill' + (ofKind('place') + 1)], text: '押し続けて場所を狙う', hold: true, ok: (s) => s.spot, need: () => ofKind('place') >= 0 },
    { id: 't_gren', keys: () => ['grenade'], text: '押し続けて狙う', hold: true, ok: (s) => s.thrown, need: hasGren },
    { id: 't_off', keys: () => ['off'], gest: 'carry', from: () => (ofKind('charge') >= 0 ? 'skill' + (ofKind('charge') + 1) : ofKind('place') >= 0 ? 'skill' + (ofKind('place') + 1) : 'grenade'), text: 'ここまで運んで離すと解除', ok: (s) => s.off, need: () => ofKind('charge') >= 0 || ofKind('place') >= 0 || hasGren() },
  ];
  GD.TOUCH = TOUCH;
  let st = null, cur = -1, Q = HALL, hallT = 0;
  const touchDue = () => phone() && SAVE().hall.end && !SAVE().touch.end;
  const book = () => (Q === TOUCH ? SAVE().touch : SAVE().hall);
  const closeBook = () => { const g = SAVE(); g.hall.end = true; if (phone()) g.touch.end = true; write(); };
  const hallOn = () => GD.on() && !inPrologue() && (!SAVE().hall.end || touchDue()) && !!G.Lobby && G.Lobby.active;
  const nextIdx = () => { const d = book().done; return Q.findIndex((s) => !d.includes(s.id) && (!s.need || s.need())); };
  GD.hallActive = () => cur >= 0 && hallOn();
  const offs = () => ((G.SkillCast && G.SkillCast.offN) || 0) + ((G.GrenHold && G.GrenHold.offN) || 0);
  function begin(i) { cur = i; st = { used: {}, t: 0, off0: offs(), sk0: skillSlots().map((s) => [s.cd || 0, s.charges]) }; unsay(); }
  function finish(id) {
    const b = book(); if (!b.done.includes(id)) b.done.push(id); write(); unsay();
    const n = nextIdx(); if (n < 0) { closeBook(); stopHall(); return; } begin(n);
  }
  function stopHall() { endTour(); unsay(); cur = -1; st = null; C.mark(null); goalText(); }
  GD.skip = function () { if (cur >= 0) finish(Q[cur].id); };
  GD.quit = function () { closeBook(); G.sfx.ui('click'); stopHall(); };
  // a station used (lobby.js L.prompt / L.open tell it)
  GD.used = function (id) { if (st) st.used[id] = true; if (id === 'armory') tourStart(); };
  // the hall's own objective line (lobby.js) says the goal while there is one
  function goalText() { const o = GM() && GM().objective; if (o && !o._gd && cur >= 0 && G.Lobby && G.Lobby.active) { const t0 = (o._gd = o.text); o.text = () => (cur >= 0 && Q === HALL && Q[cur].id === 'class' ? Q[cur].goal : t0()); } }
  // the trackers of the practice
  function track() {
    const p = P(), s = st, sk = skillSlots(); sk.forEach((x, i) => { const o = s.sk0[i]; if ((x.cd || 0) > ((o && o[0]) || 0) + 0.01 || (o && x.charges < o[1])) s.sk = true; });
    s.sk0 = sk.map((x) => [x.cd || 0, x.charges]);
    const u = ultSlot(); if ((u && (u.cd || 0) > 0.05) || (G.abilities.flareHeld && G.abilities.flareHeld())) s.ult = true;
    // (one in the hand: gathered a step, or its place looked for a moment, and set off)
    const now = G.SkillCast && G.SkillCast.active() ? G.SkillCast.now() : null;
    if (now) s.held = { k: now.kind, up: now.kind === 'charge' ? now.lv > 1 || now.t > 0.6 : now.t > 0.4, n: offs() };
    else if (s.held) { if (s.held.up && offs() === s.held.n) s[s.held.k === 'charge' ? 'gath' : 'spot'] = true; s.held = null; }
    if (offs() > s.off0) s.off = true;
    for (const x of p.skills || []) if (x && (x.cd || 0) > 1.5) x.cd = 1.5; // (back soon, to be tried again)
  }
  // (a phone: a place's name comes where the words do)
  const named = () => pc(false, G.ui.bannerOn());
  function hallTick(dt) {
    if (!hallOn()) { if (cur >= 0) stopHall(); return; }
    const L = G.Lobby;
    // the lift leaves: the first steps are over
    if (L.liftState && L.liftState().going) { closeBook(); stopHall(); return; }
    if (cur < 0) { Q = SAVE().hall.end ? TOUCH : HALL; const n = nextIdx(); if (n < 0) { closeBook(); return; } begin(n); }
    const g = Q[cur]; st.t += dt; goalText();
    if (Q === TOUCH) { track(); if (st.t > 0.6 && !mineUp()) say({ id: g.id, keys: g.keys(), text: g.text, hold: g.hold, gest: g.gest, from: g.from && g.from(), sec: 600, done: () => !!st && !!g.ok(st) }); if (g.ok(st)) finish(g.id); return; }
    const at = placeOf(g.at); C.mark(GM().state === 'playing' ? at : null, GM().time);
    if (g.id === 'class') {
      // (its screen opened and closed again, the class changed or not)
      if (st.used.armory && !shownScreen() && GM().state === 'playing') { finish('class'); return; }
      const by = near({ x: at.sx, z: at.sz }, 4.6);
      if (by && !st.near && !named()) { st.near = 1; say({ id: 'h_open', keys: ['interact'], text: 'クラスを選ぶ', lone: true, sec: 600, done: () => !st || !!st.used.armory }); }
      if (!by && st.near) { st.near = 0; unsay(); }
    }
    if (st.t > 1 && !st.said && !named()) { st.said = 1; if (!mineUp()) say({ id: 'h_' + g.id, text: g.goal, sec: 3.6 }); }
  }
  // where a station is used from, and what stands on the way there
  function placeOf(id) {
    const L = G.Lobby, s = L.stations.find((x) => x.id === id), LA = L.LAYOUT, S = LA.stations[id], O = LA.origin;
    const off = { pz: [0, 1.7], nz: [0, -1.7], px: [1.7, 0], nx: [-1.7, 0] }[S && S.face] || [0, 0];
    return { x: s.pos.x + off[0], z: s.pos.z + off[1], y: 0, sx: s.pos.x, sz: s.pos.z, h: id === 'lift' ? 2.6 : 2.7, name: s.name, keep: LA.pillars.map((p) => ({ x: p[0] + O.x, z: p[1] + O.z, r: LA.pillarS * 0.5 + 0.75 })) };
  }

  // ---------------- the class screen, gone through once ----------------
  // Its parts are lit one after another, and all the while the seven classes pass by: the figure, the arms and the skills change before
  // your eyes. Then the class it was on is back, and it is yours to look through and take. (q: the PC's page, or a phone's own)
  const q = (a, b) => { const s = $('screens'); return [...s.querySelectorAll(G.SP ? a : pc(a, b))]; }; // (G.SP: a phone with the PC's page set out for a hand)
  // (at the figure's feet: nothing is written there. A phone's pane is narrow: no wider than it)
  const feet = () => { const m = q('.nc-model', '.cls-model')[0], r = m && m.getBoundingClientRect(); return r && r.width ? { x: (r.left + r.right) / 2, b: r.top + r.height * pc(0.89, 0.97), w: pc(r.width * 0.5, r.width - 8) } : null; };
  const TOUR = [
    { id: 'c_all', title: 'クラス', text: '姿も武器もスキルも違う', el: () => q(G.SP ? '.nc-list, .nc-list .nu-row-w > span' : '.nc-list', '.cls-list'), spot: () => feet() },
    { id: 'c_arms', title: '最初の武器', text: '銃と近接武器を1つずつ持つ', side: 'l', el: () => q('.nc-arms', '.cls-kit') },
    { id: 'c_sks', title: 'スキル', get text() { return G.SP ? '「固有」はそのクラスだけの効果' : '一番下はそのクラスだけの効果'; }, side: 'l', el: () => q(G.SP ? '.nc-detail .sp-pg' : '.nc-sks', '.cls-merit, .cls-skill') },
  ];
  GD.TOUR = TOUR;
  let tour = null;
  const rows = () => q('.nc-list .nu-row', '.cls-list .cls-item');
  const rowOn = () => rows().find((r) => r.classList.contains('on')) || null;
  const idOf = (r) => (r ? r.dataset.i || r.dataset.c : null);
  function tourStart() {
    if (tour || soft() || !alone() || cur < 0 || Q[cur].id !== 'class' || (st && st.toured)) return;
    tour = { i: -1, from: null, seen: {}, at: performance.now(), raf: 0 }; tour.raf = requestAnimationFrame(tourTick);
  }
  function tourPage(i) {
    tour.i = i; const pg = TOUR[i];
    if (!pg) { tourPick(tour.from); tour.seen = {}; tour.free = 1; tourTry(); return; }
    T.stop({ id: pg.id, on: 'screen', side: pg.side, spot: pg.spot, title: pg.title, text: pg.text, el: pg.el, next: () => { if (tour) tourPage(i + 1); } });
  }
  const tourPick = (id) => { const r = rows().find((x) => idOf(x) === id); if (r && !r.classList.contains('on')) r.click(); };
  function tourTry() {
    T.show({ id: 'c_try', on: 'screen', keys: pc(['W', 'S'], []), text: pc('見比べる', 'タップで見比べる'), spot: pc(null, feet), idle: 6, el: () => q('.nc-list', '.cls-list'), done: () => !!tour && Object.keys(tour.seen).length > 2,
      then: () => { if (tour) T.show({ id: 'c_go', on: 'screen', keys: pc(['mouse:l'], []), text: G.SP ? '決定で変更' : pc('決定で変更', '右上で変更'), spot: pc(null, feet), idle: 6, el: () => [$('cls-go')] }); } });
  }
  function tourTick() {
    if (!tour) return; const t = tour; t.raf = 0;
    if (cur < 0 || !st || GM().state === 'playing' || (t.i >= 0 && !q('.nc-detail', '.cls-detail').length)) { endTour(); return; } // (the screen closed, or another tab of the bench)
    const now = performance.now(), r = rowOn();
    if (t.i < 0) { if (r && now - t.at > 450) { t.from = idOf(r); t.at = now; tourPage(0); } }
    else if (!t.free) {
      if (!T.stopped()) { endTour(); return; }
      // (the next class; what is lit stands a little otherwise with it)
      if (now - t.at > CFG.turn) { t.at = now; const l = rows(), i = l.indexOf(r); l[(i + 1) % l.length].click(); requestAnimationFrame(() => { if (tour && !tour.free) T.aim(); }); }
    } else if (r) t.seen[idOf(r)] = 1;
    t.raf = requestAnimationFrame(tourTick);
  }
  function endTour() { const t = tour; tour = null; if (!t) return; if (t.raf) cancelAnimationFrame(t.raf); if (st) st.toured = 1; if (T.stopped()) T.stopOff(); for (const id of ['c_try', 'c_go']) T.hide(id); }

  // ---------------- the first run: what is on the field ----------------
  const ARENA = ['combat', 'elite', 'cursed', 'vault', 'trial', 'defense', 'feast'];
  const foesNear = (r) => G.enemies.list.filter((e) => e.alive && !e.isTarget && !e.lobbyDummy && e.pos && near(e.pos, r));
  const areaT = () => GM().time - (GM().areaStartT || 0);
  const arena = () => ARENA.includes(GM().stage) && GM().area > 0 && !GM().areaCleared;
  const mid = (e, h) => new THREE.Vector3(e.pos.x, e.pos.y + (e.height || 1.7) * (h || 0.55), e.pos.z);
  const bodyOf = (e) => ({ p: mid(e, 0.5), r: Math.max(0.6, (e.height || 1.7) * 0.56) });
  // the nearest foe in plain sight, well inside the screen
  const seenFoe = (ok) => {
    const F = CFG.foe; let best = null, bd = F.range;
    for (const e of foesNear(F.range)) {
      if (e.burrowed || e.cloakOn || e.state === 'spawn' || e.untargetable || (ok && !ok(e))) continue;
      const seen = e.barLOS === undefined ? e.hasLOS : e.barLOS; if (!seen) continue;
      const d = e.pos.distanceTo(P().pos); if (d < bd && inView(mid(e), F.view)) { bd = d; best = e; }
    }
    return best;
  };
  const aimFoe = (f) => () => { const e = f && f.alive ? f : seenFoe(); return e ? bodyOf(e) : null; };
  // the last warning circle a foe put on the floor (fx.js FX.telegraph, seen through below)
  let tele = null;
  const teleNow = () => (tele && Math.abs(GM().time - tele.t) < 0.6 && Math.hypot(tele.x - P().pos.x, tele.z - P().pos.z) < tele.r + 0.6 ? tele : null);
  const lowMag = () => { const p = P(), w = p.weapon; if (!w || p.meleeMode || w.reloading) return false; let cap = 0; try { cap = G.weapons.stats(w).mag; } catch (e) { cap = 0; } return w.mag <= (cap > 1 ? Math.max(1, Math.floor(cap * 0.25)) : 0); };
  const skillReady = () => skillSlots().some((x) => !(x.cd > 0) || x.charges > 0);
  // the arm of key n, as the HUD has it beside the one in the hand
  const armAt = (n) => () => pc(document.querySelector(`#weapon-slots .wslot[data-w="${n}"]`), null);
  const chestBy = () => (G.world && G.world.interactables.find((i) => i.type === 'chest' && !i.opened && i.pos && near(i.pos, 5))) || null;
  // the open gate nearest you (where its sign hangs), when it is in plain sight
  const gateNear = (r) => {
    const w = G.world; if (!w || !w.exits) return null; let best = null, bd = r;
    for (const x of w.exits) {
      if (!x || !x.open) continue; const px = x.x !== undefined ? x.x : x.pos && x.pos.x, pz = x.z !== undefined ? x.z : x.pos && x.pos.z; if (px === undefined || pz === undefined) continue;
      // (its sign: over the gate, or at the door that leads to it where the gate is out of sight)
      for (const l of [x.doorLabel, x.label]) { if (!l || !l.visible) continue; const p = l.position.clone(), d = Math.hypot(P().pos.x - p.x, P().pos.z - p.z); if (d < bd && inView(p, 0.75) && w.los(G.camera.position, v3.copy(G.camera.position).sub(p).setLength(1.2).add(p).clone())) { bd = d; best = { p, r: l.scale.x * 0.5 }; } }
    }
    return best;
  };

  // the run's trackers: what has been done, and in which area each control was used last
  let fs = null;
  const USE = ['skill', 'flask', 'melee', 'rope'];
  const fsNew = () => { const a = GM().area || 1; return { run: GM().run, area: a, foeT: 0, calmT: 0, met: 0, nudged: false, fl0: P().flask, sk0: skillSlots().map((x) => [x.cd || 0, x.charges]), att0: (P().attStash || []).length, rx0: rxN(), last: Object.fromEntries(USE.map((u) => [u, a])), told: {} }; };
  const rxN = () => { const r = GM().run && GM().run.rx; let n = 0; for (const id in r || {}) n += r[id]; return n; };
  const usedNow = (u) => { fs[u] = true; fs.last[u] = GM().area; fs.told[u] = false; };
  function fightTrack(dt) {
    const p = P(), g = GM();
    if (g.area !== fs.area) { fs.area = g.area; fs.met = 0; fs.nudged = false; fs.calmT = 0; }
    const f = foesNear(30).length; if (f) fs.foeT += dt; fs.calmT = f && !g.areaCleared ? 0 : fs.calmT + dt;
    if (!fs.hit && G.enemies.list.some((e) => !e.lobbyDummy && !e.isTarget && (e.lastHitT || -1) > (g.areaStartT || 0))) fs.hit = true;
    if (p.weapon && p.weapon.reloading) fs.rl = true;
    if (G.weapons.adsT > 0.9 && !p.meleeMode) fs.ads = true;
    if (p.flask < fs.fl0) usedNow('flask'); fs.fl0 = p.flask;
    const sk = skillSlots(); if (sk.some((x, i) => { const o = fs.sk0[i]; return (x.cd || 0) > ((o && o[0]) || 0) + 0.01 || (o && x.charges < o[1]); })) usedNow('skill'); fs.sk0 = sk.map((x) => [x.cd || 0, x.charges]);
    if (p.meleeMode && G.weapons.ms && /^(light|hwind|hrec)$/.test(G.weapons.ms.ph)) usedNow('melee');
    if (p.grapple && p.grapple.state === 'attached') usedNow('rope');
  }

  // ---------------- the controls, for one who left the prologue out: each when it is of use ----------------
  // id, when(), show(): what G.Prompt.show takes; now: comes in place of another that is up; stop: the world stands (G.Prompt.stop)
  const FIGHT = [
    { id: 'f_tele', now: true, when: () => !!teleNow(), show: () => { const t = teleNow() || { x: P().pos.x, y: P().pos.y, z: P().pos.z, r: 2 }, c = { x: t.x, z: t.z, r: t.r }; return { text: '赤い円の外へ', sec: 2.6, done: () => Math.hypot(P().pos.x - c.x, P().pos.z - c.z) > c.r + 0.3 }; } },
    { id: 'f_drink', now: true, when: () => !GM().bout && P().hp < P().stats.maxHp * 0.45 && P().flask > 0 && !fs.flask, show: () => ({ keys: ['flask'], text: '薬瓶を飲む', el: () => G.ui.flEl, done: () => fs.flask }) },
    { id: 'f_shoot', when: () => arena() && !fs.hit && !!seenFoe(), show: () => ({ keys: ['mouse:l'], text: '撃つ', more: '頭は大ダメージ', world: aimFoe(), done: () => fs.hit }) },
    { id: 'f_ads', when: () => arena() && !(G.Dual && G.Dual.on()) && fs.hit && !fs.ads && !P().meleeMode && !!seenFoe((e) => e.pos.distanceTo(P().pos) > 11), show: () => ({ keys: ['mouse:r'], text: '構える', hold: pc(0.3, false), world: aimFoe(), done: () => fs.ads }) },
    { id: 'f_reload', when: () => arena() && lowMag() && !fs.rl, show: () => ({ keys: ['reload'], text: 'リロード', el: () => pc($('weapon-info'), null), done: () => fs.rl }) },
    { id: 'f_skill', when: () => arena() && fs.foeT > 8 && foesNear(20).length > 0 && skillReady() && !fs.skill, show: () => ({ keys: [firstS()], text: 'スキル', el: () => G.ui.abEls[firstI()], done: () => fs.skill }) },
    { id: 'f_melee', when: () => arena() && !fs.melee && foesNear(3).length > 0, show: () => ({ keys: ['w3', '>', 'mouse:l'], text: '近接武器', el: armAt(3), sec: 8, done: () => fs.melee }) },
    { id: 'f_loot', when: () => fs.calmT > 1 && !!chestBy(), show: () => { const c = chestBy(); return { keys: ['interact'], text: '開ける', more: 'もう一度押すと全部取る', world: () => (c ? { p: v3b.set(c.pos.x, c.pos.y + 0.5, c.pos.z), r: 0.8 } : null), done: () => !c || c.opened }; } },
    { id: 'f_goal', when: () => arena() && areaT() > 2.5 && !foesNear(14).length, show: () => ({ text: '達成すると門が開く', el: () => $('objective'), spot: pc(null, () => { const r = $('objective').getBoundingClientRect(); return r.width ? { x: innerWidth / 2, b: Math.max(r.bottom + 48, innerHeight * 0.3), w: innerWidth * 0.5 } : null; }) }) },
    { id: 'f_rest', when: () => arena() && !!(G.enemies.restSet && G.enemies.restSet() && G.enemies.restSet().size) && !seenFoe(), show: () => ({ text: '敵は赤い印の先' }) },
    { id: 'f_rope', when: () => GM().areaCleared && !fs.rope && fs.calmT > 3 && !GM().rewardPending && !(P().grappleCd > 0) && P().sprinting, show: () => ({ keys: ['grapple'], text: 'グラップル', hold: true, sec: 8, done: () => fs.rope }) },
    { id: 'f_gate', stop: true, when: () => GM().areaCleared && !GM().rewardPending && (!G.ui.bannerOn() || !!gateNear(9)) && !!gateNear(34), show: () => ({ title: '門', text: '札が行き先　くぐると戻れない', world: gateNear(80) }) },
  ];
  GD.FIGHT = FIGHT;
  const v3b = new THREE.Vector3();
  const inRun = () => !!GM().run && !GM().run.lobby && GM().area > 0;
  const fightOn = () => { const g = SAVE(); return GD.on() && !g.quiet && !g.fight && inRun() && !inPrologue() && (!taught() || !!g.again) && GM().area <= CFG.fightAreas; };
  function fightTick() {
    const g = SAVE();
    // (past the first areas: the controls are over for this save)
    if (!g.fight && GD.on() && inRun() && !inPrologue() && GM().area > CFG.fightAreas && FIGHT.some((x) => g.seen[x.id])) { g.fight = true; write(); }
    if (!fightOn() || GM().state !== 'playing' || P().dead || T.stopped()) return;
    const up = T.now();
    for (const it of FIGHT) {
      if (g.seen[it.id] || (up && !it.now) || up === it.id || (!it.now && named())) continue;
      let hit = false; try { hit = it.when(); } catch (e) { hit = false; }
      if (!hit) continue;
      const o = Object.assign({ id: it.id, over: !!it.now }, it.show()); g.seen[it.id] = 1; write();
      if (it.stop) { unsay(); T.stop(o); } else say(o);
      return;
    }
  }

  // ---------------- a control not used for a while ----------------
  const NUDGE = {
    flask: { when: () => !GM().bout && P().hp < P().stats.maxHp * 0.4 && P().flask > 0, show: () => ({ keys: ['flask'], text: '薬瓶を飲む', el: () => G.ui.flEl }) },
    skill: { when: () => arena() && foesNear(18).length > 1 && skillReady(), show: () => ({ keys: [firstS()], text: 'スキル', el: () => G.ui.abEls[firstI()] }) },
    melee: { when: () => arena() && !P().meleeMode && foesNear(2.8).length > 0 && lowMag(), show: () => ({ keys: ['w3', '>', 'mouse:l'], text: '近接武器', el: armAt(3) }) },
    rope: { when: () => GM().areaCleared && fs.calmT > 3 && !GM().rewardPending && !(P().grappleCd > 0) && P().sprinting && !gateNear(24), show: () => ({ keys: ['grapple'], text: 'グラップル', hold: true }) },
  };
  function nudgeTick() {
    if (!notesOn() || !inRun() || fs.nudged || T.now() || T.stopped() || GM().state !== 'playing' || P().dead) return;
    for (const u of USE) {
      if (fs.told[u] || GM().area - fs.last[u] < CFG.nudge.areas) continue;
      let hit = false; try { hit = NUDGE[u].when(); } catch (e) { hit = false; }
      if (!hit) continue;
      const n0 = fs; fs.nudged = fs.told[u] = true; fs[u] = false; say(Object.assign({ id: 'n_' + u, sec: CFG.nudge.sec, done: () => fs !== n0 || !!fs[u] }, NUDGE[u].show())); return;
    }
  }

  // ---------------- elements: led through to the first reaction ----------------
  // what each reaction does, in a line (element.js has the whole of it)
  const RX = { boil: '炎と水　ダメージが上がる', thaw: '炎と氷　ダメージが上がる', freeze: '水と氷　敵が凍る', shatter: '凍った敵を割って大ダメージ', blast: '炎と雷　周りも巻き込む爆発', leak: '水と雷　近くの敵にも流れる', brittle: '氷と雷　被ダメージが増える', swirl: '残った属性を周りへ広げる', crystal: '拾うとオーバーシールドになる結晶' };
  // what you can lay an element with now: [the element, the keys, the part of the HUD that is it]
  const sources = () => {
    const E = G.Elem, p = P(), out = []; const add = (el, keys, at) => { if (el) out.push([el, keys, at]); };
    (p.weapons || []).forEach((w, i) => { if (!w) return; const now = !p.meleeMode && w === p.weapon; add(E.wEl(w), now ? ['mouse:l'] : ['w' + (i + 1), '>', 'mouse:l'], now ? () => pc($('weapon-info'), null) : armAt(i + 1)); });
    if (p.melee) add(E.wEl(p.melee), p.meleeMode ? ['mouse:l'] : ['w3', '>', 'mouse:l'], p.meleeMode ? () => pc($('weapon-info'), null) : armAt(3));
    (p.skills || []).forEach((s, i) => { if (s && !(s.cd > 0)) add(E.skEl(s.id), ['skill' + (i + 1)], () => G.ui.abEls[i]); });
    const gr = p.grenadeSel; if (gr && G.abilities.grenHave(gr) > 0) add(E.GREN[gr], ['grenade', '>', 'mouse:l'], () => G.ui.gnEl);
    return out;
  };
  let elemAt = 0, rxAt = 0;
  // a foe in sight carrying an element, and what of yours answers it: [foe, its element, the source]
  const rxNow = () => {
    const E = G.Elem, src = sources(), ans = (e) => { const a = E.auraOf(e); return a ? src.find((x) => E.pair(a, x[0])) : null; };
    const foe = src.length ? seenFoe((e) => !!ans(e)) : null; return foe ? [foe, E.auraOf(foe), ans(foe)] : null;
  };
  function elemTick() {
    const g = SAVE(), E = G.Elem; if (!notesOn() || !inRun() || g.seen.elem || !E || GM().time < elemAt) return; elemAt = GM().time + 0.25;
    if (rxN() > fs.rx0) {
      // the first one: named, with what it did
      const run = GM().run.rx, id = Object.keys(RX).find((i) => run[i] > 0); g.seen.elem = 1; write(); if (T.now() === 'e_rx') T.ok('e_rx');
      if (id) { const c = E.CODEX.find((x) => x.id === 'rx_' + id); T.note({ id: 'elem', icon: c ? c.icon : '🌈', title: '反応　' + E.RX[id].name, text: RX[id] }); }
      return;
    }
    if (T.now() || T.stopped() || GM().state !== 'playing' || P().dead) return;
    const x = rxNow();
    if (x) {
      if (GM().time < rxAt || (g.seen.e_rx && !(g.seen.e_rx < 3))) return; // (shown twice and let go: not again)
      g.seen.e_rx = (g.seen.e_rx | 0) + 1; rxAt = GM().time + 30; const e = x[0], n0 = rxN();
      say({ id: 'e_rx', keys: x[2][1], el: x[2][2], text: `${E.BY[x[2][0]].name}属性を当てる`, more: `${E.BY[x[1]].name}と${E.BY[x[2][0]].name}で反応`, idle: 0.5, sec: 12, world: () => (e.alive ? bodyOf(e) : null), done: () => rxN() > n0 });
      return;
    }
    // (one of your own arms leaves an element, nothing yet to answer it with)
    if (!g.seen.e_own && fs.calmT > 1.5) { const s = sources()[0]; if (s && s[0] && room()) { g.seen.e_own = 1; met(); write(); const b = E.BY[s[0]]; T.note({ id: 'e_own', icon: b.icon, title: b.name + '属性', text: '違う属性が重なると反応が起きる' }); } }
  }

  // ---------------- things met for the first time ----------------
  // id, when(), icon, title, text (one line; each may be a function); keys: the key beside the words; fight: may come while foes are about
  const stage = (kind, icon, title, text) => ({ id: 'room_' + kind, when: () => GM().stage === kind && areaT() > 3, icon, title, text });
  const NOTES = [
    { id: 'faith', when: () => P().cls === 'priest' && areaT() > 4, icon: '🙏', title: '信仰', text: 'しゃがんで静止すると祈りで信仰がたまる', keys: ['crouch'] },
    { id: 'rites', when: () => P().cls === 'priest' && areaT() > 12 && P().skills.some((s) => s && s.id === 'sk_sacrament'), icon: '📿', title: '神聖魔法', text: '長押しで4つの魔法から選ぶ', get keys() { return ['skill' + (P().skills.findIndex((s) => s && s.id === 'sk_sacrament') + 1)]; } },
    { id: 'dual', when: () => G.Dual && G.Dual.on() && areaT() > 4, icon: '🔫', title: '両手撃ち', text: window.G_MOBILE ? '左手の銃を撃つ' : '右手の銃を撃つ', keys: ['mouse:r'] },
    { id: 'dualone', when: () => G.Dual && G.Dual.on() && areaT() > 14, icon: '🔫', title: '1丁で構える', text: pc('もう一度押すと1丁を両手で構えてズームできる', '武器の表示を上へはじくと1丁を両手で構えてズームできる'), get keys() { return pc(['w' + Math.max(1, G.weapons.order().indexOf(P().weapon) + 1)], []); } },
    { id: 'jet', when: () => P().cls === 'para' && areaT() > 4, icon: '🚀', title: 'ジェットパック', text: '空中で長押しすると燃料で上昇', keys: ['jump'] },
    { id: 'bike', when: () => P().cls === 'rider' && areaT() > 4 && !G.Bike.on(), icon: '🔥', title: '騎乗', text: '炉心を使ってバイクに乗る　もう一度押すと降りる', get keys() { return ['skill' + (P().skills.findIndex((s) => s && s.id === 'sk_ride') + 1)]; } },
    { id: 'bikefull', when: () => P().cls === 'rider' && G.Bike.on() && areaT() > 8, icon: '🔥', title: '全開走行', text: '触れた敵へ体当たり', keys: ['sprint'] },
    { id: 'bikeslide', when: () => P().cls === 'rider' && G.Bike.on() && areaT() > 16, icon: '🔥', title: '横滑り', text: '途中で射撃すると足払い　空中では落下攻撃', keys: ['crouch'] },
    { id: 'bikeguard', when: () => P().cls === 'rider' && G.Bike.on() && areaT() > 24, icon: '🔥', title: 'ウィリー', text: '長押しで正面を防ぐ', keys: ['reload'] },
    { id: 'scrap', when: () => P().cls === 'engineer' && areaT() > 4, icon: '⚙️', title: '組み立て', text: '長押しで6種の機械から選ぶ', get keys() { return ['skill' + (P().skills.findIndex((s) => s && s.id === 'sk_build') + 1)]; } },
    { id: 'machine', when: () => P().cls === 'engineer' && areaT() > 12 && G.Engineer.list.some((m) => m.own), icon: '🔧', title: '機械', text: '見て押すと改造　しゃがんで長押しで回収', keys: ['interact'] },
    { id: 'shield', fight: true, when: () => !!seenFoe((e) => e.shield > 0), icon: '🛡️', title: 'シールド', text: '爆発と雷がよく効く' },
    { id: 'enrage', fight: true, when: () => { const E = GM().enrage; return !!(E && E.on && E.grace > 0 && E.t > 2); }, icon: '😡', title: '激化', text: '時間をかけると敵が強くなる' },
    stage('shop', '🛒', 'ショップ', '泉でHPを回復　修理台で武器を修理'),
    stage('forge', '⚒️', '防具工房', '最初のリロールは無料'),
    stage('alchemy', '⚗️', '練成所', '防具とアイテムを掛け合わせる'),
    stage('shrine', '⛩️', '祈りの祠', '全回復して強化を1つ選ぶ'),
    stage('event', '❓', '遭遇', '話しかけて選ぶ　危険もある'),
    stage('defense', '🔥', '防衛', '守り切った灯火の数だけ加護'),
    stage('feast', '⏳', '狂宴', '倒すほど時間が延びる'),
    stage('elite', '👑', '精鋭狩り', '強敵を倒すと上位の加護'),
    stage('cursed', '☠️', '呪いの闘技場', '敵が強い　加護を2つ選べる'),
    { id: 'boss', when: () => GM().stage === 'boss' && !GM().areaCleared && areaT() > 3, icon: '👿', title: '守護者の間', text: '道の脇の水盆でHPを回復' },
    { id: 'tome', when: () => GM().stage === 'boss' && GM().areaCleared, icon: '📜', title: '秘伝の書', text: '拾うと秘伝を1つ選べる' },
    { id: 'lift', when: () => !!(G.Arrival && G.Arrival.mine()) && areaT() > 2, icon: '⬇️', title: '昇降機の間', text: '出口の帳を抜けると戻れない' },
    { id: 'boon', when: () => P().buffs && P().buffs.size > 0 && !taught(), icon: '✨', title: '加護', text: 'ランが終わるまで続く強化' },
    { id: 'haul', when: () => GM().areaCleared && G.Haul && G.Haul.boxes.some((b) => b.mine && b.cont.items.length), icon: '📦', title: '門の箱', text: '持ちきれない分が入る　進むと消える' },
    { id: 'att', when: () => { const n = (P().attStash || []).length, r = n > fs.att0; fs.att0 = n; return r; }, icon: '🔩', title: 'アタッチメント', text: '銃の枠へドラッグ', keys: ['status'] },
    { id: 'armwear', when: () => { const w = G.Dur && G.Dur.held(); return !!w && G.weapons.durOf(w) < 0.5; }, icon: '🔧', title: '武器の耐久', text: '0%で威力-50%　ショップで修理' },
    { id: 'lamp', when: () => GM().area >= 2 && P().hp < P().stats.maxHp * 0.4 && P().revives > 0, icon: '🪔', title: '魂の灯火', text: '倒れてもエリアの入口から再開' },
    { id: 'save', when: () => GM().area >= 2 && GM().slot && areaT() > 5, icon: '💾', title: '自動保存', text: 'ポーズから中断して後で再開' },
  ];
  GD.NOTES = NOTES;
  const notesOn = () => GD.on() && !SAVE().quiet && !inPrologue();
  const room = () => fs.met < CFG.perArea && !T.noteNow();
  const met = () => { fs.met++; };
  const put = (n) => T.note({ id: n.id, icon: n.icon, title: n.title, text: n.text, keys: n.keys });
  function noteTick() {
    if (!notesOn() || !inRun() || GM().state !== 'playing' || P().dead || T.now() || T.stopped()) return;
    const g = SAVE();
    for (const n of NOTES) {
      if (g.seen[n.id]) continue;
      let hit = false; try { hit = n.when(); } catch (e) { hit = false; }
      if (!hit || !room() || (!n.fight && fs.calmT < 1.2)) continue;
      g.seen[n.id] = 1; met(); write(); put(n); return;
    }
  }
  // the hall's: a station the first time it is come near (before its own panel is up), the row at the top right once the goals are done
  const barUp = () => { const b = G.Lobby && G.Lobby.bar && G.Lobby.bar.el; return !!(b && b.classList.contains('on')); };
  const by = (id, icon, title, text) => ({ id: 'h_' + id, at: id, icon, title, text });
  const HALL_NOTES = [
    by('stele', '🗿', '難易度の碑', '難易度の変更　中断したランの再開'), by('merit', '🏅', '功績の台', 'ランの功績で次の出発を強化'), by('codex', '📖', '図鑑の書見台', '見つけた装備と敵の記録'),
    by('bell', '🔔', 'フレンドの鐘', 'フレンドを招待　ランに参加'), by('range', '🎯', '試し撃ちの場', '的の種類と強さはレバーで変更'), by('rack', '🗄️', '武器棚', '図鑑の装備を試せる'),
    { id: 'h_bar', when: () => barUp() && hallT > 6 && SAVE().hall.done.includes('class'), icon: '', title: '台の画面', text: () => pc(`${k('Alt')} 右上のボタンでどこからでも開く`, '右上のボタンでどこからでも開く') },
  ];
  GD.HALL_NOTES = HALL_NOTES;
  function hallNotes() {
    if (!notesOn() || GM().state !== 'playing' || T.now() || T.stopped() || T.noteNow()) return; const g = SAVE();
    for (const n of HALL_NOTES) {
      if (g.seen[n.id]) continue;
      let hit = false;
      if (n.at) { const s = G.Lobby.stations.find((x) => x.id === n.at); hit = !!s && near(s.pos, n.at === 'range' ? 5 : 7) && inView(v3b.set(s.pos.x, 1.4, s.pos.z), 0.6); } else hit = n.when();
      if (hit) { g.seen[n.id] = 1; write(); put(n); return; }
    }
  }

  // ---------------- again from the start, and what is on now ----------------
  // the first run's: everything met is new again, the controls shown too
  GD.hints = function () { const g = SAVE(); g.seen = {}; g.quiet = false; g.fight = false; g.again = true; G.save.data.settings.askTutorial = true; write(); fs = null; };
  GD.restart = function () { GD.hints(); const g = SAVE(); g.hall = { done: [], end: false }; write(); cur = -1; st = null; endTour(); unsay(); };
  // the phone's practice again
  GD.practice = function () { if (cur >= 0) stopHall(); const g = SAVE(); g.hall.end = true; g.touch = { done: [], end: false }; G.save.data.settings.askTutorial = true; write(); };
  GD.state = () => ({ step: cur >= 0 ? Q[cur].id : null, idx: cur, n: Q.length, s: st, done: book().done.slice(), end: !!book().end, up: T.now(), stop: T.stopped() ? T.stopId() : null, note: T.noteNow(), fight: !SAVE().fight, tour: tour ? { i: tour.i, n: TOUR.length, free: !!tour.free } : null, met: fs ? fs.met : 0 });
  GD.notes = () => ({ now: T.noteNow(), seen: Object.keys(SAVE().seen) });

  // ---------------- the door: shut to those who would join while the first steps are taken alone (the shared game asks) ----------------
  GD.busy = function () {
    if (!G.save || !P() || !GM() || !GD.on()) return false;
    if (inPrologue()) return true;
    if (G.Lobby && G.Lobby.active) return !SAVE().hall.end;
    return fightOn() && GM().area === 1;
  };
  GD.closed = () => CFG.soloOnly && alone() && (inPrologue() || (!soft() && GD.busy()));

  // ---------------- each frame of play (game.js update) ----------------
  let wasHall = null, hidden = false;
  GD.tick = function (dt) {
    try {
      if (!G.save || !P() || !GM() || inPrologue()) return;
      // (others in the game: nothing of the guide shows - what is done stays kept, and goes on alone)
      if (!alone()) { if (!hidden || T.up()) { hidden = true; GD.clear(); } return; }
      hidden = false; mineTick(dt);
      const inHall = !!(G.Lobby && G.Lobby.active);
      // (from the hall to a run and back: what was up is about the other place)
      if (!inHall && G.PriestDrill) G.PriestDrill.stop();
      if (inHall !== wasHall) { wasHall = inHall; hallT = 0; if (cur >= 0) stopHall(); unsay(); T.noteHide(); fs = null; }
      if (inHall) {
        hallT += dt;
        // (the guide switched off: that the phone's buttons are new is said once, and where to try them)
        if (!GD.on() && touchDue() && !SAVE().touch.told && hallT > 2 && GM().state === 'playing') { SAVE().touch.told = true; write(); G.ui.toast('スマホの操作を変更　手引きの台で練習できる', 'good'); }
        if (G.PriestDrill && G.PriestDrill.tick(dt)) return; // (the 神官's own practice: the hall's goals wait for it)
        hallTick(dt); hallNotes(); return;
      }
      if (!inRun()) return;
      if (!fs || fs.run !== GM().run) fs = fsNew();
      fightTrack(dt); fightTick(); elemTick(); noteTick(); nudgeTick();
    } catch (e) { console.warn('guide', e); }
  };
  // (game.js calls it where the world stands: G.Prompt keeps its own time there)
  GD.heldTick = function () {};
  // what to hide when the game is not being played (title, a run's end)
  GD.clear = function () { endTour(); if (G.PriestDrill) G.PriestDrill.stop(); if (cur >= 0) stopHall(); mine = null; T.clear(); C.mark(null); };
  // one of them shown as it would be, for a test or a picture
  GD.preview = function (id) {
    if (!fs) fs = fsNew();
    const f = FIGHT.find((x) => x.id === id), n = NOTES.concat(HALL_NOTES).find((x) => x.id === id);
    if (f) { const o = Object.assign({ id }, f.show()); if (f.stop) T.stop(o); else say(Object.assign(o, { sec: 600, done: null })); return true; }
    if (NUDGE[id]) { say(Object.assign({ id: 'n_' + id, sec: 600 }, NUDGE[id].show())); return true; }
    if (n) { T.noteHide(); put(Object.assign({}, n)); return true; }
    return false;
  };

  // a throw counted for the practice (abilities.js A.releaseGrenade), one put away (grenhold.js); a foe's warning circle on the floor (fx.js)
  const wrap = () => {
    const A = G.abilities;
    if (A && A.releaseGrenade && !A.releaseGrenade._gd) { const r0 = A.releaseGrenade; A.releaseGrenade = function () { if (st) st.thrown = true; return r0.apply(this, arguments); }; A.releaseGrenade._gd = 1; }
    const GH = G.GrenHold;
    if (GH && GH.putAway && !GH.putAway._gd) { const a0 = GH.putAway; GH.putAway = function () { if (GH.active()) GH.offN = (GH.offN || 0) + 1; return a0.apply(this, arguments); }; GH.putAway._gd = 1; }
    const F = G.fx;
    if (F && F.telegraph && !F.telegraph._gd) { const t0 = F.telegraph; F.telegraph = function (p, r) { try { if (p && GM() && GM().run && !GM().run.lobby) tele = { x: p.x, y: p.y, z: p.z, r: r || 1, t: GM().time }; } catch (e) { /* ignore */ } return t0.apply(this, arguments); }; F.telegraph._gd = 1; }
  };
  window.addEventListener('load', wrap);
  setTimeout(wrap, 0);

  // ---------------- the 手引き station (lobby.js) and the pause's 操作: what each control does ----------------
  const WASD = () => ['forward', 'left', 'back', 'right'].map((b) => G.K(b)).join('');
  // rows: a control each - id: the move that shows it (js/moves.js), t its name, k its keys (G.Prompt.keys), hold: held down, gest: what the
  // finger does (a phone), n a word more; h: a heading between them. lines: what is good to know, in words
  const LIST = [
    { name: '移動', rows: () => { const S = G.save.data.settings, auto = S.autoSprint; return [
      { id: 'look', t: '見回す', k: ['mouse:move'], n: pc('', '右側をドラッグ') }, { id: 'walk', t: '移動', k: ['wasd'], n: pc('', '左側をドラッグ') },
      auto ? { id: 'walk', t: '歩く', k: [pc('sprint', 'wasd')], n: pc('押している間', 'いっぱいに倒す') } : { id: 'run', t: 'スプリント', k: [pc('sprint', 'wasd')], n: pc(S.sprintTap === false ? '押している間' : '止まる・撃つ・構えると解除', 'いっぱいに倒す') },
      { id: 'jump', t: 'ジャンプ', k: ['jump'] }, { id: 'climb', t: 'よじ登る', k: ['jump'], hold: true, n: '段差の前で' },
      { id: 'walljump', t: '壁ジャンプ', k: ['jump'], n: '空中で壁に触れて　着地まで1回' }, { id: 'jump', t: 'エアストレイフ', k: pc(['left', '/', 'right'], ['wasd']), n: pc('空中で視点を同じ側へ回すと加速', '空中で横へ倒し視点を同じ側へ') }, { id: 'jump', t: 'タップストレイフ', k: [pc('forward', 'wasd')], n: pc('空中で押すたびに視点の向きへ', '空中で前へ倒し直す') },
      { id: 'crouch', t: 'しゃがみ', k: ['crouch'] }, { id: 'slide', t: 'スライディング', k: phone() || auto ? ['crouch'] : ['sprint', '+', 'crouch'], n: 'スプリント中に' },
      { id: 'grapple', t: 'グラップル', k: ['grapple'], hold: true, n: '壁や天井に掛けて巻き取る' }, { id: 'grapple', t: '大ジャンプ', k: ['jump'], n: 'グラップル中に' }, { id: 'pile', t: 'パイルドライバー', k: ['crouch'], n: '高い空中で　高所からほど強い' }]; }, lines: () => [] },
    { name: '戦闘', rows: () => [
      { id: 'shoot', t: '撃つ', k: ['mouse:l'], n: '頭は大ダメージ' }, { id: 'ads', t: pc('構える', '構える・解除'), k: ['mouse:r'], hold: pc(true, false) }, { id: 'reload', t: 'リロード', k: ['reload'], n: '空になると自動' },
      phone() ? { id: 'swap', t: '武器の切り替え', k: ['gun'], n: 'タップか左右へはじく' } : { id: 'swap', t: '銃の切り替え', k: ['w1', 'w2', '/', 'mouse:w'] },
      ...(P().cls === 'assault' ? [{ h: '両手撃ち' }, { id: 'shoot', t: phone() ? '右の銃を撃つ' : '左の銃を撃つ', k: ['mouse:l'] }, { id: 'shoot', t: phone() ? '左の銃を撃つ' : '右の銃を撃つ', k: ['mouse:r'] }, { id: 'swap', t: '1丁を両手で構える', k: phone() ? ['gun'] : ['w1', '/', 'w2'], n: pc('持っている銃のキー　もう一度で両手撃ちに戻る', '武器の表示を上へはじく　もう一度で両手撃ちに戻る') }] : []),
      { h: '近接武器' }, ...(phone() ? [] : [{ id: 'swap', t: '近接武器に切り替え', k: ['w3'] }]), { id: 'melee', t: '連撃', k: ['mouse:l'] }, { id: 'heavy', t: '重撃', k: ['mouse:r'] }, { id: 'guard', t: '近接防御', k: ['reload'], hold: true, n: '正面からの被ダメージを軽減' }], lines: () => ['軽い近接武器ほど移動が速い'] },
    { name: 'スキル', rows: () => (phone() ? [
      { id: 'skill', t: 'スキル', k: [firstS()], n: '左・下・右へはじく' }, { id: 'skill', t: 'スキル4', k: ['skill5'], n: '持っていなければ最初のスキル' }, { id: 'ult', t: 'アルティメット', k: ['skill1'], n: '上へはじく' },
      { id: 'skill', t: 'ためる・場所を狙う', k: [firstS()], hold: true, n: '指を動かして狙う　離すと発動' }, { id: 'rest', t: '解除', k: ['off'], n: '運んで離す' }]
      : [{ id: 'skill', t: 'スキル', k: G.input.skillKeys().map((x, i) => 'skill' + (i + 2)).filter((x) => G.BIND[x]) }, { id: 'ult', t: 'アルティメット', k: ['skill1'] }, { id: 'skill', t: 'ためるスキル', k: [firstS()], hold: true, n: '離すと発動' },
        G.save.data.settings.castRelease ? { id: 'skill', t: '場所を狙うスキル', k: [firstS()], hold: true, n: '離すと発動' } : { id: 'skill', t: '場所を狙うスキル', k: [firstS(), '>', 'mouse:l'] }, { id: 'rest', t: '解除', k: ['mouse:r'], n: 'ためる・狙う間に' }]), lines: () => ['スキルは商人・遭遇・試練の祠・敵が落とす刻石で入手'] },
    { name: '道具', rows: () => [...(phone() ? [{ id: 'grenade', t: '投げる', k: ['grenade'], hold: true, n: '狙って離す' }, { id: 'grenade', t: '構えて投げる', k: ['grenade', '>', 'mouse:l'], n: '構えのボタンで下投げ' }, { id: 'rest', t: '次の種類', k: ['grenade'], gest: 'up', n: '上へはじく　止めると一覧' }]
      : [{ id: 'grenade', t: '投げる', k: ['grenade', '>', 'mouse:l'] }, { id: 'grenade', t: '下投げ', k: ['grenade', '>', 'mouse:r'] }, { id: 'rest', t: '投擲物の一覧', k: ['grenade'], hold: true }, ...((G.BIND.cycleGrenade || []).some(Boolean) ? [{ id: 'rest', t: '次の投擲物', k: ['cycleGrenade'] }] : [])]),
      { id: 'flask', t: '薬瓶を飲む', k: ['flask'], n: '守護者を倒すと補充' }, { id: 'rest', t: '薬瓶・救急キット・酒の一覧', k: ['flask'], hold: true }, { id: 'flask', t: '消耗品', k: ['item1'] }, { id: 'rest', t: '消耗品の一覧', k: ['item1'], hold: true }],
      lines: () => [`救急キットの所持は${G.Medkit ? G.Medkit.MAX : 3}個まで`, pc(`救急キット：インベントリで ${k('外へドラッグ')}・${k('右クリック長押し')} 足元に1個落とす。誰でも拾える`, '救急キット：インベントリで外へドラッグ・長押し→「1個落とす」 足元に1個落とす。誰でも拾える'), '自分の爆発でも吹き飛ばされる'] },
    { name: '探索と合図', rows: () => [{ id: 'use', t: '開ける・拾う', k: ['interact'], n: pc('もう一度押すと全部取る', '対象をタップ') }, { id: 'rest', t: 'インベントリ', k: ['status'] }, ...(phone() ? [{ id: 'ping', t: 'ピン', k: [], n: '景色を2回タップ' }] : [{ id: 'ping', t: 'ピン', k: ['ping'], n: '見ている場所に' }, { id: 'inspect', t: '武器を眺める', k: ['inspect'] }, { id: 'rest', t: 'チャット', k: ['Enter'] }, { id: 'rest', t: 'カーソルを出す', k: ['Alt'], hold: true }]), { id: 'rest', t: 'ポーズ', k: pc(['Esc', '/', 'I'], ['pause']) }], lines: () => [] },
    { name: 'インベントリ', lines: () => [`${K('status')} インベントリを開く・閉じる`, pc(`ドラッグで移動　${k('R')} 回転　${k('右クリック')} メニュー　${k('ダブルクリック')} 使用・装備`, 'ドラッグで移動　長押しでメニュー　ダブルタップで使用・装備　ドラッグ中に2本目の指でタップすると回転'), '枠の外へドラッグで捨てる', 'ドロップは自動で入手。あふれた分は門の箱へ', 'アタッチメントは銃の枠へドラッグして装着', '開いている間も時間は進む', '防具は同じ素材を2部位・4部位そろえるとセット効果'] },
    { name: '武器の耐久', lines: () => ['武器の名前の下の線が残りの耐久　数値はインベントリに表示', '敵を倒すと減る　強敵と守護者は大きく減る', '近接武器は近接防御でも減る', '0%で破損して威力-50%', 'ショップの修理台で修理・レアリティを1段階上げる', 'リペアキット・ガンオイル・祈りの祠でも回復'] },
    { name: '属性', lines: () => ['炎・水・氷・雷は当たった敵に8秒残る', '残った属性に別の属性を当てると反応が起きて両方消える', '風と地は残らない', '風は残った属性を周りへ広げる', '地は残った属性を結晶にする', '種類と効き目は図鑑の「属性反応」'] },
    { name: 'エリアの流れ', lines: () => ['昇降機の間では敵に見つからず攻撃もできない', '出口の帳を抜けると戻れない', `${pc('左上', '上')}の目標を達成すると加護を1つ選択して奥の門が開く`, '門の上の札が行き先。くぐると戻れない', '守護者は形態が変わる間ダメージ無効　HPは形態の境目で止まる', '加護はラン中ずっと続く強化', '数エリアごとに守護者。その手前は必ずショップ', 'ハード以上は時間をかけると敵が激化する', '倒れると魂の灯火を1つ使ってエリアの入口から再開', `進行は自動保存。${pc(k('Esc'), C.btn('pause'))} から中断できる`] },
    { name: '降下口', lines: () => ['難易度の碑：難易度の選択・中断したランの再開', 'クラス選びの台：クラスと初期装備を変更', '降下時に弾薬・耐久・所持数を全回復', '防具のエンチャントはランから戻るたびに変わる', '功績の台：ランで得た功績で次の出発を強化', 'フレンドの鐘：フレンドを招待・フレンドのランに参加', pc(`${k('Alt')}＋右上のボタン・${k('Alt')}＋数字 台の画面を開く`, '右上のボタンで台の画面を開く'), '昇降機に2秒乗ると降下'] },
  ];
  GD.LIST = LIST;
  // the prologue again, where there is one
  GD.canReplay = () => { const p = PRO(); return !!(p && p.start) && alone(); };
  GD.replay = () => { G.sfx.ui('select'); PRO().start({ again: true }); };
  // the 神官's practice again: worn, in the hall, alone
  GD.canPriest = () => !!(G.PriestDrill && G.PriestDrill.can());
  GD.priest = () => { G.sfx.ui('select'); if (G.PriestDrill.again() && !['playing', 'resuming'].includes(GM().state)) GM().resume(); };
  // a phone's station, in the hall's manner (js/hallui.js): the heading with its drawing, plain cards, one button that leaves at the foot
  // (閉じる back to play, 戻る back to the screen before; Esc presses it)
  const HU = () => G.HallUI;
  const sheet = (title, body, back) => {
    const H = HU();
    const s = G.ui.screen(`<div class="panel mt-wrap hs-wrap gd-scr">${H.title('guide', title)}${body}
      <div class="mt-foot"><span class="hs-sp"></span><button class="btn" id="hs-back" data-esc>↩ ${H.leaveWord(back)}</button></div></div>`, 'dim mt-screen');
    s.querySelector('#hs-back').onclick = () => { G.sfx.ui('back'); back(); };
    return s;
  };
  const opt = (a, b) => `<button class="hs-opt one" data-a="${a}"><b>${b}</b></button>`;
  GD.menu = function (close) {
    if (G.NuSys) return void G.NuSys.open('help', close, true); // (the PC's own: js/nuisys.js)
    const s = sheet('手引き', `<div class="hs-opts gd-two">${GD.canReplay() ? opt('pro', '序章をもう一度') : ''}${opt('list', '操作の一覧')}${opt('touch', '指の操作の練習')}${GD.canPriest() ? opt('priest', '神官の練習') : ''}${opt('hints', '最初のランのヒントを最初から')}</div>`, close);
    const on = (a, f) => { const b = s.querySelector(`[data-a=${a}]`); if (b) b.onclick = f; };
    on('pro', () => { G.ui.clearScreen(); GD.replay(); });
    on('list', () => { G.sfx.ui('click'); listMenu(() => GD.menu(close)); });
    on('touch', () => { G.sfx.ui('select'); GD.practice(); close(); if (!alone()) G.ui.toast('練習は1人の時に始まる', 'good'); });
    on('priest', () => { close(); GD.priest(); });
    on('hints', () => { G.sfx.ui('select'); GD.hints(); close(); G.ui.toast('次のランからヒントを出す', 'good'); });
  };
  // the phone's 操作: the kinds along the top, the controls at the left, and at the right the finger does the one that is chosen
  let opTab = 0, opRow = 0;
  function listMenu(back) {
    const rowsOf = () => (LIST[opTab].rows ? LIST[opTab].rows() : []), first = () => Math.max(0, rowsOf().findIndex((r) => !r.h)); opTab = 0; opRow = first();
    const rowsHTML = () => { const l = rowsOf(), w = LIST[opTab].lines(); return `${l.map((r, i) => (r.h ? `<div class="mt-sec">${r.h}</div>` : `<button class="gd-op${i === opRow ? ' on' : ''}" data-op="${i}"><b>${r.t}</b>${r.n ? `<small>${r.n}</small>` : ''}<span class="gd-ok">${r.hold ? '<em>長押し</em>' : ''}${G.Prompt.keys(r.k)}</span></button>`)).join('')}${w.length ? `<ul class="gd-list">${w.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}`; };
    const s = sheet('操作', `<div class="gd-tabs">${LIST.map((it, i) => `<button data-tab="${i}" class="${i === opTab ? 'on' : ''}">${it.name}</button>`).join('')}</div><div class="gd-ops"><div class="gd-rows">${rowsHTML()}</div><div class="gd-demo"></div></div>`, back);
    const rs = s.querySelector('.gd-rows'), dm = s.querySelector('.gd-demo'), put = () => { const r = rowsOf()[opRow]; dm.classList.toggle('none', !r); G.ui.put(dm, r ? G.Prompt.demo(r) : ''); };
    s.querySelector('.gd-tabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (!b || +b.dataset.tab === opTab) return; opTab = +b.dataset.tab; opRow = first(); G.sfx.ui('click'); for (const x of s.querySelectorAll('[data-tab]')) x.classList.toggle('on', x === b); G.ui.put(rs, rowsHTML()); put(); };
    rs.onclick = (e) => { const b = e.target.closest('[data-op]'); if (!b || +b.dataset.op === opRow) return; opRow = +b.dataset.op; G.sfx.ui('click'); for (const x of rs.querySelectorAll('.gd-op')) x.classList.toggle('on', x === b); put(); };
    put();
  }
  GD.controls = listMenu;   // (the pause's: mobile.js)
})();
