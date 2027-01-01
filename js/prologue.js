'use strict';
// The prologue: the first minutes of the game, played, not read. The lift comes down into an old digging (prologue_map.js); one thing is
// taught at a time, where it is needed, and is gone once it has been done (tutprompt.js draws it); the parts of the HUD come as they are
// taught; the last fight uses all of it, and the lift that comes for you ends in the hall of descent. It cannot be lost: no fall and no blow
// ends it, what is needed is given again, a foe that cannot get to you is let go.
//   G.Prologue.due()      true where the title's button leads here (a save never played); open() that button's press
//   start({ at, again })  begin it (at: the scene; again: asked for once more from the hall - what is kept stays as it is)
//   active(), done() (played through or passed over), skipped(), skip()
// What is kept: save.data.guide.prologue = { state: 0 not begun, 1 under way, 2 played, 3 passed over; cp: the scene to go on from }.
// The scenes (SC) are generators: what they yield is waited for - seconds, or a function until it is true.
(function () {
  const PR = (G.Prologue = {});
  const U = G.U, I = G.input, V = U.V;
  const CFG = (PR.CFG = {
    skipHold: 1.1,          // seconds the key is held to pass over it
    skipSay: 14,            // seconds its line stands at the start
    foeDmg: 0.45,           // a foe's blow here, to what it is in a run
    floor: 0.2,             // the health a blow leaves you, of the most
    lost: 26,               // seconds without seeing or hitting a foe that is far off, before it is let go
    idle: 9,                // seconds of standing about before the way on is lit
  });
  const root = document.documentElement, phone = () => root.classList.contains('m');
  const GM = () => G.game, P = () => G.player, el = (id) => document.getElementById(id);
  const DOWN = -Math.PI / 2; // (the way out of the lift: east)

  // ---------------- what is kept ----------------
  const rec = () => {
    const d = G.save.data, g = d.guide && typeof d.guide === 'object' ? d.guide : null, o = g && g.prologue;
    return o && typeof o === 'object' ? o : { state: 0, cp: 0 };
  };
  function keep(state, cp) {
    const d = G.save.data; if (!d.guide || typeof d.guide !== 'object') d.guide = {};
    d.guide.prologue = { state, cp }; try { G.save.write(); } catch (e) { /* kept for the page's life */ }
  }
  const played = () => { const d = G.save.data, r = d.records || {}, S = d.settings || {}, h = d.guide && d.guide.hall; return (r.runs | 0) > 0 || !!S.lobbyAsked || (r.bestArea | 0) > 0 || !!(h && (h.end || (h.done || []).length)); };
  PR.done = () => rec().state >= 2;
  PR.skipped = () => rec().state === 3;
  // (never with others there: it is walked alone)
  const shared = () => !!(G.Guide && G.Guide.together && G.Guide.together());
  PR.due = () => {
    if (shared()) return false;
    if (window.ABYSS_GUIDE_SOFT && !window.ABYSS_PROLOGUE) return false; // (a test's page goes straight to the hall)
    if (!G.PrologueMap || !G.Prompt || (G.Guide && G.Guide.on && !G.Guide.on())) return false;
    const s = rec().state; return s === 1 || (s === 0 && !played());
  };

  // ---------------- the state of it ----------------
  let on = false, leaving = false, again = false, w = null, X = null, run = null;
  let sc = 0, tasks = [], foes = [], asks = [], dt0 = 0, ride = null, spot = null, can = {}, told = {}, tele = null, box = null, t0 = 0, moved = { turn: 0, yaw: 0, run: 0 };
  PR.active = () => on && !!GM() && GM().stage === 'prologue' && GM().run === run;
  PR.scene = () => Math.min(sc, SC.length - 1); // (the last one still, while it is being left)
  const act = PR.active;

  // ---------------- the engine: tasks that wait ----------------
  const job = (g, main) => tasks.push({ g, w: 0, first: true, main: !!main });
  // (a fault in the scenes' own thread: the same scene once more from its start; a second one there: on to the next. In a side one: that one is let go)
  let badSc = -1;
  function faulty(t, e) {
    G.fault('序章', e); const i = tasks.indexOf(t); if (i >= 0) tasks.splice(i, 1); if (!t.main) return;
    if (ending || (badSc === sc && sc >= SC.length - 1)) { leave(2); return; }
    const n = badSc === sc ? sc + 1 : sc; badSc = sc; GM().transitioning = false; PR.jump(n);
  }
  function stepTask(t, dt) {
    for (let n = 0; n < 12; n++) {
      if (typeof t.w === 'function') { if (!t.w()) return false; }
      else if (!t.first) { t.w -= dt; if (t.w > 0) return false; }
      t.first = false; const r = t.g.next(); if (r.done) return true;
      t.w = r.value === undefined ? 0 : r.value; if (typeof t.w !== 'function') return false;
    }
    return false;
  }
  // what is asked for now: the last one put up is shown; under it wait those not done yet
  function put(o) { if (!asks.includes(o)) asks.push(o); G.Prompt.show(o); }
  function take(o, ok) { const i = asks.indexOf(o); if (i < 0) return; asks.splice(i, 1); if (ok) G.Prompt.ok(o.id); else G.Prompt.hide(o.id); const n = asks[asks.length - 1]; if (n) G.Prompt.show(n); }
  function* ask(o, until) { if (until()) return; put(o); yield until; take(o, true); }
  // one that is up only while `here` holds
  function* when(o, here, done) { let up = false; while (!done()) { const h = !!here(); if (h !== up) { up = h; if (h) put(o); else take(o, false); } yield 0; } if (up) take(o, !o.cut); }

  // ---------------- small words ----------------
  const px = () => P().pos.x, py = () => P().pos.y, pz = () => P().pos.z, near = (x, z, r) => Math.hypot(px() - x, pz() - z) < r;
  const key = (pc, m) => (phone() ? m : pc), W = () => G.weapons;
  const gun = () => P().weapon, magMax = () => { const g = gun(); return g ? W().stats(g).mag : 1; };
  const hud = (list) => { for (const k of list) G.Prompt.hud(k, true); };
  const at = (e) => () => (e.alive ? { p: e.centerPos(), r: Math.max(0.5, e.height * 0.42) } : null);
  const headAt = (e) => () => { const h = e.alive && e.hitW && e.hitW.find((q) => q.part === 'head'); return h && h.w ? { p: h.w, r: Math.max(0.2, h.r * 1.25) } : at(e)(); };
  const all = (l) => () => l.every((e) => !e.alive);

  // ---------------- foes: the game's own, their blows lighter ----------------
  function foe(id, x, z, o) {
    o = o || {};
    const y = o.y !== undefined ? o.y : Math.max(0, w.groundTop ? w.groundTop(x, z) : 0), d = G.ENEMY_BY_ID[id];
    const e = G.enemies.spawn(d, 1, V(x, y + 0.02, z), { noReward: true, noLoot: true, hpMul: o.hp || 1, scale: o.scale, elite: !!o.elite, kit: o.kit });
    e.dmg *= o.dmg || CFG.foeDmg; e.speed *= o.speed || 1; e._sp = e.speed; e.yaw = Math.atan2(px() - x, pz() - z); e._seenT = 0; e._pr = true;
    if (o.sleep) e._still = true;
    foes.push(e); return e;
  }
  const wake = (l) => { for (const e of [].concat(l)) if (e._still) { e._still = false; e.speed = e._sp; e.atkCd = Math.max(e.atkCd, 0.6); } };
  const hurt = (l) => l.some((e) => !e.alive || e.hp < e.maxHp || e._still === false);
  // one that stands waits: it breathes and watches, it does not come (a blow on any of its fellows wakes them)
  function foesTick(dt) {
    for (const e of foes) {
      if (!e.alive) continue;
      if (e._still) { e.speed = 0; e.atkCd = Math.max(e.atkCd, 0.5); e._seenT = 0; if (e.hp < e.maxHp) wake(foes.filter((f) => f._still && f.pos.distanceTo(e.pos) < 14)); continue; }
      // (fallen somewhere it cannot come out of: let go, so that nothing waits on it)
      const hpWas = e._hpWas; e._hpWas = e.hp;
      if (e.pos.y < -6) { gone(e); continue; }
      if (hpWas !== e.hp || e.hasLOS || e.pos.distanceTo(P().pos) < 7) e._seenT = 0; else if ((e._seenT += dt) > CFG.lost && !e._stay) gone(e);
    }
    if (foes.length > 40) foes = foes.filter((e) => e.alive);
  }
  const gone = (e) => { try { e.die({ src: 'clear' }); } catch (err) { e.alive = false; } };

  // ---------------- the grilles ----------------
  function open(name, now) {
    const b = X.bars[name]; if (!b || b.open) return; b.open = true;
    if (now) { b.k = 1; barsAt(b); return; }
    const p = V(b.x, 1.4, b.z); G.sfx.mech('boltFwd', 0, 1.1); G.sfx.stoneGrind(p, 1.5); G.sfx.chain && G.sfx.chain(1.4, 0.25);
  }
  function barsAt(b) {
    if (b.g) b.g.position.y = b.y + b.k * (b.h - 0.35);
    if (b.k > 0.55 && b.col.alive !== false) { b.col.alive = false; const r = b.wd / 2 + 1; if (w.navPatch) w.navPatch(b.x - r, b.z - r, b.x + r, b.z + r); }
  }
  let lidT = 0;
  function barsTick(dt) { if (lidT > 0 && lidT < 1) { lidT = Math.min(1, lidT + dt / 0.55); X.kit.open(1 - (1 - lidT) * (1 - lidT)); } for (const n in X.bars) { const b = X.bars[n]; if (b.open && b.k < 1) { b.k = Math.min(1, b.k + dt / 1.5); barsAt(b); if (b.k >= 1) G.fx.dust(V(b.x, 0.1, b.z), V(0, 1, 0), 0x6a5a48, 6); } } }

  // ---------------- what you carry, scene by scene ----------------
  const GUN = 'a_ranger', BLADE = 'm_basic', SKILL = 'spear', ULT = 'ult_barrage', VEST = 'ar_chest_leather_uncommon';
  const giveGun = () => { if (!P().weapons.length) G.game.takeGun(G.Inv.make('gun', GUN, 1, { gun: {} }), true); };
  function kit(n) {
    const p = P();
    p.weapons = []; p.wIdx = 0; p.wOrder = []; p.melee = G.weapons.makeMelee(G.BARE_MELEE || 'fists'); p.meleeMode = true; p.skills = [null, null, null, null, null]; p.grenades = { g_frag: 0 }; p.inv = {}; p.attStash = [];
    for (const k in p.equip || {}) p.equip[k] = null; if (p.bag) p.bag.items.length = 0;
    p.buffs = new Map(); p.buffState = {}; p.flask = G.Flask.max(); p.kits = 0; p.recalc(); p.hp = p.stats.maxHp;
    can = { fire: n > 2, melee: n > 5, hook: n > 6, pile: n > 6, skill: n > 8, bag: n > 10, flask: n > 7 };
    if (n > 5) { const m = G.weapons.makeMelee(BLADE); p.melee = m; }
    if (n > 2) { const g = G.weapons.make(GUN); p.weapons.push(g); p.meleeMode = false; }
    if (n > 8) loadout();
    if (n > 10) { const it = G.Inv.make('armor', VEST, 1); G.Inv.equip(p, it, null, true); }
    p.recalc(); p.hp = p.stats.maxHp; G.weapons.dirty = true;
    G.weapons.equip(true); G.weapons.hidden(n < 3);
    G.Prompt.hudNone(); const L = []; if (n > 2) L.push('hp', 'ammo'); if (n > 6) L.push('rope'); if (n > 7) L.push('flask'); if (n > 8) L.push('skills', 'items', 'rope'); if (n > 11) L.push('goal'); for (const k of L) root.classList.remove('tu-h-' + k);
    G.ui.refreshWeapon(); G.ui.refreshItems(); if (G.ui.buildAbilityRow) G.ui.buildAbilityRow();
  }
  function loadout() { const p = P(); p.skills[0] = G.abilities.makeSlot(ULT); p.skills[1] = G.abilities.makeSlot(SKILL); p.grenades = { g_frag: 2 }; p.grenadeSel = 'g_frag'; }
  // (always enough to go on with: the gun back in the hands, the flask and what is thrown filled again)
  let bareT = 0, slowT = 0;
  function care(dt) {
    const p = P();
    if (can.fire && !p.weapons.length) { if ((bareT += dt) > 2.5) { bareT = 0; giveGun(); } } else bareT = 0;
    if ((slowT += dt) < 1) return; slowT = 0;
    if (cross && GM().time - crossT > 90 && p.grounded) back(true);
    const fight = foes.some((e) => e.alive && !e._still); inside();
    if (can.flask && (!fight || p.hp < p.stats.maxHp * 0.35) && !p.flask) p.flask = 1;
    if (can.skill && !fight && (p.grenades.g_frag | 0) < 2) { p.grenades.g_frag = 2; G.ui.refreshItems(); }
    if (!can.flask && !fight && p.hp < p.stats.maxHp) p.hp = Math.min(p.stats.maxHp, p.hp + p.stats.maxHp * 0.05); // (before the flask is known, quiet makes it good)
  }

  // (behind a grille that is still down - thrown through it by a blow: back on the side the way comes from)
  function inside() {
    const p = P(), at = (x, z) => { p.pos.set(x, Math.max(0, w.groundTop(x, z)) + 0.05, z); p.vel.set(0, 0, 0); p.pileState = null; p.mantle = null; p.grapple.state = 'none'; };
    const g = X.exit; if (sc < 12 && !g.open && pz() < -0.7 && Math.abs(px() - g.x) < 4) return at(g.x, 1.4);
    const i = WAY.findIndex((q) => shut(q)); if (i < 1) return;
    const b = X.bars[WAY[i].bar], s = (q) => (b.alongX ? q.z - b.z : q.x - b.x), a = WAY[i - 1], me = s({ x: px(), z: pz() }); if (me * s(a) >= 0 || Math.abs(me) < 0.5) return;
    let best = 1e9, k = 0; for (let j = 0; j < WAY.length - 1; j++) { const u = WAY[j], v = WAY[j + 1], dx = v.x - u.x, dz = v.z - u.z, t = U.clamp(((px() - u.x) * dx + (pz() - u.z) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(px() - u.x - dx * t, pz() - u.z - dz * t); if (d < best) { best = d; k = j; } }
    if (k >= i - 1) { const o = Math.sign(s(a)) * 1.3; at(b.x + (b.alongX ? 0 : o), b.z + (b.alongX ? o : 0)); }
  }

  // ---------------- the keys not taught yet do nothing ----------------
  const KEYS = { skill: ['skill1', 'skill2', 'skill3', 'skill4', 'skill5', 'grenade', 'cycleGrenade'], bag: ['status', 'inventory'], flask: ['flask', 'item1'], hook: ['grapple'], fire: ['reload', 'inspect', 'w1', 'w2', 'w3'] };
  function mask() {
    const s = { m0: false, m2: false, keys: {} };
    if (!can.fire) { s.m0 = I.mouse[0]; s.m2 = I.mouse[2]; I.mouse[0] = I.mouse[2] = false; I.mpressed[0] = I.mpressed[2] = false; I.wheel = 0; }
    for (const k in KEYS) if (!can[k]) for (const a of KEYS[k]) for (const c of G.BIND[a] || []) if (c) { if (I.pressed[c]) delete I.pressed[c]; if (I.keys[c]) { s.keys[c] = true; I.keys[c] = false; } }
    return s;
  }

  // ---------------- laid over the game's own, once; each does nothing but while the prologue is on ----------------
  let set = false;
  function install() {
    if (set) return; set = true;
    const gm = GM(), p = P(), C = G.combat, AR = G.Arrival, FX = G.fx;
    const over = (o, k, f) => { const was = o[k]; o[k] = function () { return act() ? f.call(this, was, arguments) : was.apply(this, arguments); }; };
    over(G.save, 'mark', () => {});
    if (AR) over(AR, 'mask', () => mask());
    over(C, 'coins', () => {}); if (G.Dur) over(G.Dur, 'wear', () => {});
    // (one thing at a time: nothing else is said meanwhile, and no ground or water lays its element on you)
    for (const k of ['toast', 'toastSmall', 'feed', 'banner', 'gain']) if (G.ui[k]) over(G.ui, k, () => {});
    if (G.Elem && G.Elem.envPlayer) over(G.Elem, 'envPlayer', () => false);
    // (one that has yet to show what it is there to teach stays on its feet, however hard it is hit)
    over(C, 'damageEnemy', (was, a) => { const e = a[0]; if (!e || !e._hold || !e.alive) return was.apply(C, a); e.hp += 1e6; try { return was.apply(C, a); } finally { e.hp = Math.max(e._hold, e.hp - 1e6); } });
    over(C, 'killEnemy', (was, a) => { const r = G.save.data.records, k = r.totalKills; try { return was.apply(C, a); } finally { r.totalKills = k; } });
    over(gm, 'chestPay', () => null);
    over(gm, 'fillChest', (was, a) => { a[0].cont = chestGoods(); });
    over(p, 'onLethal', () => { p.hp = Math.max(1, p.stats.maxHp * CFG.floor); p.invulnT = Math.max(p.invulnT || 0, 1.8); });
    over(p, 'fellInPit', () => back());
    over(FX, 'telegraph', (was, a) => { const o = was.apply(FX, a); if (!tele) tele = { p: a[0].clone(), r: a[1], t: gm.time, d: a[2] }; return o; });
    const up = G.ui.pause; G.ui.pause = function () { const r = up.apply(this, arguments); if (act()) pauseRows(); return r; };
  }
  // the pause menu here: to pass over it, or to the title (it is gone on with from where it was)
  function pauseRows() {
    const q = document.querySelector('#p-quit'); if (!q) return;
    q.textContent = 'タイトルへ'; q.onclick = () => { G.sfx.ui('click'); toTitle(); };
    if (!el('p-skip')) { q.insertAdjacentHTML('beforebegin', '<button class="btn" id="p-skip" tabindex="-1">序章を飛ばす</button>'); el('p-skip').onclick = () => { G.sfx.ui('click'); G.ui.clearScreen(); G.input.requestLock(); PR.skip(); }; }
    { const b = el('p-codex'); if (b) b.style.display = 'none'; }
    const now = document.querySelector('#screens .nm-now'); if (now) now.innerHTML = '<div class="nm-hall nu-m60">古い坑道</div><p class="nm-sub"><span>序章</span></p>';
    const pl = document.querySelector('#screens .m-pinfo'); if (pl) pl.style.display = 'none';
  }
  // (from behind the black as well: it is not left standing)
  const unblack = () => { const gm = GM(), f = el('fade'); gm._warming = false; gm.transitioning = false; f.style.transition = ''; f.classList.remove('on', 'ld'); };
  function toTitle() { away(); GM().toTitle(); unblack(); }

  // ---------------- a fall: back on the near side, unhurt ----------------
  // (cross: the far side, while there is a gap to get over: three falls, or a minute and a half of it, and you are set down there)
  let cross = null, falls = 0, crossT = 0;
  const gap = (to) => { cross = to; falls = 0; crossT = GM().time; };
  function back(over) {
    const p = P(); if (cross && ++falls >= 3) over = true; const s = over === true && cross ? cross : spot; G.ui.fadeFlash();
    p.pos.set(s[0], s[1] + 0.03, s[2]); p.yaw = s[3]; p.pitch = 0; p.vel.set(0, 0, 0); p.grapple.state = 'none'; p.pileState = null; p.mantle = null; p.liftVy = null; p.grounded = true; p.lastSafe.copy(p.pos);
    w.depenetrate(p.pos, p.hw, p.height); G.sfx.whoosh(0.4, 0.5);
  }

  // ---------------- to pass over it: a key held ----------------
  let sk = null, skT = 0, skTouch = false;
  // (a key nothing is set on, whatever the keys are set to: H is the ping's)
  const skipKey = PR.skipKey = () => { const used = new Set(Object.values(G.BIND).flat()); return ['KeyK', 'KeyL', 'KeyP', 'KeyO', 'KeyJ', 'KeyI', 'KeyH'].find((c) => !used.has(c)) || 'KeyK'; };
  function skipBar() {
    if (sk) return sk; const d = document.createElement('div'); d.id = 'pr-skip';
    d.innerHTML = '<span class="pr-k"></span><b>飛ばす</b><s><u></u></s>'; el('app').appendChild(d);
    const dn = (e) => { if (!phone()) return; e.preventDefault(); e.stopPropagation(); skTouch = true; }, upp = () => { skTouch = false; };
    d.addEventListener('pointerdown', dn); window.addEventListener('pointerup', upp); window.addEventListener('pointercancel', upp);
    return (sk = { d, k: d.firstChild, u: d.querySelector('u'), on: false, w: -1 });
  }
  function skipTick(dt) {
    const s = skipBar(), held = (skTouch || !!I.keys[skipKey()]) && !leaving && GM().state === 'playing' && !ending;
    skT = held ? skT + dt : Math.max(0, skT - dt * 3);
    const show = !leaving && !ending && (skT > 0 || (sc < 2 && GM().time - t0 < CFG.skipSay && GM().time - t0 > 1)) && GM().state === 'playing';
    if (show !== s.on) { s.on = show; if (show) s.k.innerHTML = phone() ? '<small>長押し</small>' : `<small>長押し</small><kbd>${skipKey().replace('Key', '')}</kbd>`; s.d.classList.toggle('on', show); }
    const k = Math.round(Math.min(1, skT / CFG.skipHold) * 50) / 50; if (k !== s.w) { s.w = k; s.u.style.transform = `scaleX(${k})`; }
    if (skT >= CFG.skipHold) { skT = 0; PR.skip(); }
  }

  // ---------------- each frame ----------------
  function advance(dt) { dt0 = dt; for (const t of tasks.slice()) { let end = false; try { end = stepTask(t, dt); } catch (e) { faulty(t, e); if (t.main) return; continue; } if (end) { const i = tasks.indexOf(t); if (i >= 0) tasks.splice(i, 1); } } }
  PR.tick = function (dt) {
    if (!act()) { if (on) away(); return; }
    const p = P(), gm = GM(); if (leaving) { if (ending) advance(dt); if (ride) riding(); return; }
    let d = p.yaw - moved.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); moved.turn += Math.abs(d); moved.yaw = p.yaw; if (p.sprinting && Math.hypot(p.vel.x, p.vel.z) > 6) moved.run += dt;
    if (!can.pile) p.pileCd = Math.max(p.pileCd, 0.5);
    if (tele && gm.time - tele.t > tele.d + 0.3) tele = null;
    if (X.time) X.time.value = gm.time;
    foesTick(dt); barsTick(dt); care(dt); advance(dt); if (!act()) return;
    if (!can.fire && G.weapons.vmRoot) G.weapons.vmRoot.visible = false; // (no hands up before there is something to hold)
    if (ride) riding();
    wayTick(dt); skipTick(dt);
  };
  // (over a screen - the chest, the bag, a boon - the world stands and the game's own beat with it: the scene goes on by the clock)
  let last = 0;
  function frame(now) {
    if (!on) return; requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now; if (!act()) return;
    const s = GM().state; if (s === 'inv' || s === 'buff' || s === 'modal') try { advance(dt); } catch (e) { G.fault('序章', e); }
  }
  // standing on a thing that moves
  function riding() { const p = P(); p.pos.y = ride.y + 0.002; p.vel.y = 0; p.grounded = true; p.coyote = 0.1; }

  // ---------------- things looked at and used ----------------
  PR.consider = function (consider) { if (act() && box && !box.used) consider(box.pos, 0.9, { type: 'prologue', prompt: box.prompt }, 3.4); };

  // ---------------- standing about: the way on is lit (guidecard.js: the line of light on the floor, as in the hall) ----------------
  // (all of the way, from the lift to the gate; a name between two points: the grille that stands there)
  const WAY = (() => {
    const l = []; let bar = null;
    for (const q of [[12, 128], [20, 127.7], [30, 127], [38, 126.4], [49, 125.4], [57, 124.4], [64, 122.9], [72, 120.6], [80.5, 118.6], [82, 113], 'start', [82, 104], [82, 95], [77, 88.6], 'gallery', [68, 88], [60, 87.4], [53, 88.4], [47, 90.2], 'hall',
      [41, 90.8], [34, 92], [29.6, 89], 'ogre', [27, 84], [27, 72], [27, 66], [28, 46.6], [34, 45.2], [47, 46], 'drop', [54, 47.2], [62, 48.8], [69, 50.8], [76, 52], [82.4, 50], [84, 41], [83.4, 32], 'nest', [78, 28], [71, 28], [62, 27.6], 'vault', [55, 28], [49, 25.6], [42, 14], [40, 0]]) if (typeof q === 'string') bar = q; else { l.push({ x: q[0], z: q[1], bar }); bar = null; }
    return l;
  })();
  let wayK = 0, wayS = 0, wayT = 0, wayTo = null;
  const shut = (q) => !q || (q.bar && !X.bars[q.bar].open);
  function wayTick(dt) {
    const GC = G.GuideCard, gm = GM(); if (!GC || !GC.mark) return;
    // (the stretch nearest to you, a little back and a little ahead of the last)
    let best = 1e9, k = wayK, s = wayS;
    for (let i = Math.max(0, wayK - 1); i < Math.min(WAY.length - 1, wayK + 4); i++) {
      if (i > wayK && shut(WAY[i])) break; const a = WAY[i], b = WAY[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = U.clamp(((px() - a.x) * dx + (pz() - a.z) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(px() - a.x - dx * t, pz() - a.z - dz * t);
      if (d < best - 0.01) { best = d; k = i; s = i + t; }
    }
    if (s > wayS + 0.2 || k !== wayK) { wayT = Math.min(wayT, 0); wayS = s; } wayK = k;
    const top = asks[asks.length - 1], busy = sc > 11 || gm.state !== 'playing' || !!ride || !!(top && (top.world || top.el)) || G.Prompt.stopped() || foes.some((e) => e.alive && !e._still && !e._stay) || !!gm.transitioning;
    if (busy) { wayT = 0; if (wayTo) { wayTo = null; GC.mark(null); } return; }
    if (!wayTo) { if ((wayT += dt) < CFG.idle) return; wayTo = { from: k }; }
    let n = k + 1; if (Math.hypot(px() - WAY[n].x, pz() - WAY[n].z) < 4.5 && WAY[n + 1] && !shut(WAY[n + 1])) n++;
    if (shut(WAY[n]) || k > wayTo.from + 1) { wayTo = null; wayT = 0; GC.mark(null); return; }
    if (wayTo.n !== n) { const q = WAY[n], y = w.floorBelow(q.x, py() + 2, q.z); wayTo.n = n; wayTo.at = { x: q.x, z: q.z, y: y > -50 ? y : py(), sx: q.x, sz: q.z, h: 1.5, name: 'この先' }; }
    GC.mark(wayTo.at, gm.time);
  }

  // ---------------- what is in the chest ----------------
  function chestGoods() {
    const IV = G.Inv, c = IV.chestLoot(0); c.items.length = 0;
    for (const it of [IV.make('armor', VEST, 1)]) IV.put(c, it);
    return c;
  }

  // ======================================================================= the scenes
  const SC = (PR.SC = []);
  const scene = (name, spotAt, fn) => SC.push({ name, at: spotAt, fn });
  function* begin(n) {
    for (sc = n; sc < SC.length; sc++) {
      spot = SC[sc].at; if (!again) keep(1, sc); if (can.flask) P().flask = Math.max(P().flask, 1);
      yield* SC[sc].fn();
    }
  }

  // ---- 0: the lift comes down
  scene('昇降機', [12, 0, 128, DOWN], function* () {
    const c = X.cageA, T = 5, H = 7.5; c.set(H); c.openGate(0); ride = c; P().pos.set(12, H, 128); P().yaw = DOWN + 0.22; P().pitch = 0.06; moved.yaw = P().yaw; moved.turn = 0;
    G.sfx.rumble(T, 0.5); G.sfx.chain(T, 0.35);
    for (let t = 0; t < T; t += dt0) { const k = t / T; c.set(H * (1 - k) * (1 - 0.25 * k * k)); if (Math.random() < dt0 * 5) P().addShake(0.05); yield 0; }
    c.set(0); riding(); ride = null; P().addShake(0.45); G.sfx.mech('boltBack', 0, 1.3); G.sfx.rumble(0.5, 0.8); G.fx.dust(V(13.6, 0.1, 128), V(1, 1, 0), 0x6a5a48, 14);
    yield 0.9; G.sfx.stoneGrind(V(13.7, 1, 128), 0.9);
    for (let t = 0; t < 1; t += dt0) { c.openGate(U.clamp(t, 0, 1)); yield 0; } c.openGate(1);
    const out = () => px() > 17.5;
    yield 1.2;
    yield* ask({ id: 'look', keys: ['mouse:move'], text: '見回す' }, () => moved.turn > 1.6 || out());
    yield 0.3;
    yield* ask({ id: 'move', keys: ['wasd'], text: '移動', more: '灯りの方へ' }, out);
  });

  // ---- 1: the body
  scene('坑道', [18, 0, 127.8, DOWN], function* () {
    if (px() < 15) { X.cageA.openGate(1); }
    yield () => px() > 17.8;
    moved.run = 0; yield* ask({ id: 'run', keys: ['sprint'], text: 'スプリント', hold: true }, () => moved.run > 0.6 || px() > 36);
    yield () => px() > 30; spot = [35.5, 0, 126.6, DOWN]; gap([51, 0, 125.3, DOWN]);
    yield* when({ id: 'jump', keys: ['jump'], text: 'ジャンプ', more: '走って跳ぶ', world: { p: V(X.L.CHASM.x1 + 0.6, 0.2, 125.5), r: 0.9 } }, () => px() > 35 && px() < X.L.CHASM.x1, () => px() > X.L.CHASM.x1 + 0.2 && P().grounded);
    cross = null; G.fx.dust(V(px(), 0.1, pz()), V(0, 1, 0), 0x6a5a48, 8); spot = [51, 0, 125.3, DOWN];
    yield* when({ id: 'crouch', keys: ['crouch'], text: 'しゃがむ', hold: true, world: { p: V(61.6, 0.7, 123.6), r: 0.8 } }, () => px() > 56.5 && px() < 65.5 && !(P().crouching || P().sliding), () => px() > 66);
    yield* when({ id: 'slide', keys: ['sprint', '+', 'crouch'], text: 'スライディング' }, () => px() > 66.3, () => P().sliding || px() > 77);
  });

  // ---- 2: the gun
  scene('銃', [74.6, 0, 120.8, -1.2], function* () {
    const L = X.L.gun, it = G.Inv.make('gun', GUN, 1, { gun: {} }), g = V(L.x, 0.05, L.z); G.Inv.dropToGround(it, g);
    yield () => px() > 73; if (P().weapons.length) can.fire = true;
    yield* ask({ id: 'gun', keys: ['interact'], text: '拾う', world: { p: g.clone().setY(0.25), r: 0.6 } }, () => P().weapons.length > 0);
    // (taken up, turned over in the hands, its count beside it; and only then something moves behind the bars)
    can.fire = true; G.weapons.hidden(false); const look = G.GunLook; yield 0.5; if (look && !G.weapons.adsT) look.start(); yield 0.7; hud(['ammo']); const T1 = GM().time;
    yield () => GM().time - T1 > 1.2 && (!look || !look.on()) || GM().time - T1 > 4.2 || (gun() && gun().mag < magMax()); hud(['hp']);
    // (it comes to the bars: it cannot reach you, you can reach it)
    const a = foe('skeleton_normal', 82, 93, { hp: 0.7, speed: 0.5 }); a._stay = true; yield 1;
    yield* ask({ id: 'fire', keys: ['mouse:l'], text: '撃つ', world: at(a) }, () => !a.alive);
    yield 0.6; open('start'); spot = [82, 0, 109.6, 0];
    // (one far off, on the dais)
    const b = foe('skeleton_normal', 82, 84.8, { y: 1.62, hp: 0.6, speed: 0.4, sleep: true }); b._stay = true;
    yield () => pz() < 108.4 || !b.alive;
    let aimed = 0; const T0 = GM().time;
    yield* ask({ id: 'aim', keys: ['mouse:r'], text: '構える', hold: true, world: at(b) }, () => { if (G.weapons.adsT > 0.9) aimed += dt0; if (aimed > 0.5 || GM().time - T0 > 14) wake(b); return !b.alive || aimed > 0.9; });
    wake(b); yield () => !b.alive; yield 0.7;
    const c = foe('skeleton_normal', 79.4, 89.4, { hp: 1.15, speed: 0.55 }); c._stay = true; yield 0.6;
    yield* ask({ id: 'head', keys: ['mouse:l'], text: '頭を狙う', world: headAt(c) }, () => !c.alive);
    yield 0.5; open('gallery');
  });

  // ---- 3: the magazine
  scene('弾', [75, 0, 88, Math.PI / 2], function* () {
    const l = [foe('skeleton_normal', 52, 86.4, { sleep: true, hp: 0.8 }), foe('skeleton_normal', 52.6, 89.6, { sleep: true, hp: 0.8 }), foe('skeleton_normal', 50.6, 82.6, { sleep: true, hp: 0.8 })];
    yield () => px() < 64.5 || hurt(l); let t = 0; yield () => (t += dt0) > 4 || px() < 59.5 || hurt(l); wake(l);
    const over = all(l), low = () => gun() && !P().meleeMode && (gun().mag <= magMax() * 0.4 || (over() && gun().mag < magMax())); let re = false, T1 = 0;
    const bk = function* () { yield* when({ id: 'gun', keys: [key('w1', 'mouse:w')], text: '銃に戻す' }, () => over() && P().meleeMode && !!P().weapons.length, () => X.bars.hall.open); }; job(bk());
    yield* when({ id: 'reload', keys: ['reload'], text: 'リロード' }, () => low() && !gun().reloading, () => { if (gun() && gun().reloading) re = true; if (over() && !T1) T1 = GM().time; return over() && (re || GM().time - T1 > 14 || (gun() && gun().mag >= magMax())); });
    yield 0.6; open('hall');
  });

  // ---- 4: what is shown before it falls
  scene('予告', [43, 0, 90.7, Math.PI / 2], function* () {
    const e = foe('brute_normal', 25, 93, { sleep: true, hp: 0.95, dmg: 0.4, speed: 1.35 }); e._hold = e.maxHp * 0.3;
    yield () => px() < 37 || hurt([e]); wake(e); let c = null; const T1 = GM().time, late = () => GM().time - T1 > 15;
    // (the world stands once the circle and the one who makes it are both in view; a blow that falls behind one's back is followed by another)
    for (let n = 0; n < 3 && e.alive && !c; n++) {
      tele = null; yield () => (tele && GM().time - tele.t > 0.2) || !e.alive || late(); if (!e.alive || !tele) break;
      const q = { p: tele.p.clone(), r: tele.r }, both = () => e.alive && inView(q.p, 0.86) && inView(e.centerPos(), 0.8), T0 = GM().time; GM().slowTime(0.85, 1.1);
      const mid = q.p.clone().lerp(e.pos, 0.5); mid.y += 0.7; yield* face(mid, both, 1.05);
      if (both() && GM().state === 'playing') c = q; else if (n < 2) yield () => !tele || GM().time - T0 > 2.4 || !e.alive;
      else yield* ask({ id: 'out', keys: ['wasd'], text: '赤い円の外へ' }, () => Math.hypot(px() - q.p.x, pz() - q.p.z) > q.r + 0.3 || GM().time - T0 > 2.6 || !e.alive);
    }
    e._hold = 0; e.speed = e._sp / 1.35;
    if (c && e.alive) {
      let go = false; Object.defineProperty(e, 'lastHitT', { configurable: true, enumerable: true, get: () => -9, set: () => {} }); yield 0; yield 0; yield 0; const at = frameOf(c, e); // (not caught in the white of a hit, though one lands on the last frame)
      G.Prompt.stop({ title: '赤い円', text: '敵の攻撃が落ちる場所', rect: at, next: () => { go = true; } });
      yield () => go || !e.alive || GM().state === 'playing' && !G.Prompt.stopped();
      delete e.lastHitT; e.lastHitT = -9;
      // (and once it goes on, what falls there falls slowly, this once)
      GM().slowTime(0.74, 2); const out = () => Math.hypot(px() - c.p.x, pz() - c.p.z) > c.r + 0.3, T0 = GM().time;
      yield* ask({ id: 'out', keys: ['wasd'], text: '円の外へ' }, () => out() || GM().time - T0 > 2.2 || !e.alive);
    }
    yield () => !e.alive; yield 0.8; open('ogre');
  });

  // a place is on the screen, k of the way to its edges at most
  const VW = V(0, 0, 0), inView = (v, k) => { VW.copy(v).project(G.camera); return VW.z < 1 && Math.abs(VW.x) < k && Math.abs(VW.y) < k; };
  // the eyes helped to a place, softly, for T seconds at most or until it is so (one's own hand turns them as ever; not right round)
  function* face(v, ok, T) {
    const p = P(), aim = () => { const e = G.camera.position, dx = v.x - e.x, dz = v.z - e.z; let y = Math.atan2(-dx, -dz) - p.yaw; y = Math.atan2(Math.sin(y), Math.cos(y)); return [y, U.clamp(Math.atan2(v.y - e.y, Math.hypot(dx, dz)), -0.62, 0.4) - p.pitch]; };
    for (let t = 0; t < T; t += dt0) { if (ok()) return; const [y, q] = aim(); if (Math.abs(y) < 1.9) { const k = 1 - Math.exp(-dt0 * 9); p.yaw += y * k; p.pitch += q * k; } yield 0; }
  }
  // a circle on the floor and the one who makes it, as a box of the screen (short of its edges: the words go beside it)
  function frameOf(c, e) {
    const W = innerWidth, H = innerHeight, b = { l: W, t: H, r: 0, b: 0 }; let cut = false;
    const pt = (x, y, z) => { VW.set(x, y, z).project(G.camera); if (VW.z > 1) { cut = true; return; } const a = (VW.x * 0.5 + 0.5) * W, d = (-VW.y * 0.5 + 0.5) * H; b.l = Math.min(b.l, a); b.r = Math.max(b.r, a); b.t = Math.min(b.t, d); b.b = Math.max(b.b, d); };
    for (let i = 0; i < 24; i++) pt(c.p.x + Math.cos(i * 0.2618) * c.r, c.p.y, c.p.z + Math.sin(i * 0.2618) * c.r);
    for (const s of [-1, 1]) pt(e.pos.x + s * e.radius * 0.7, e.pos.y + e.height, e.pos.z);
    if (cut) { b.l = 0; b.r = W; b.b = H; }
    return { l: Math.max(W * (phone() ? 0.34 : 0.1), b.l), // (a phone is too low for the words over it: they go at its left)
      t: Math.max(H * 0.24, b.t), r: Math.min(W * 0.9, b.r), b: Math.min(H * 0.86, b.b) };
  }

  // ---- 5: hand to hand
  scene('近接武器', [27, 0, 85.4, 0], function* () {
    const L = X.L.melee, it = G.Inv.make('melee', BLADE, 1, { gun: {} }), g = V(L.x + 0.9, 0.05, L.z - 2); G.Inv.dropToGround(it, g); const bare = G.BARE_MELEE || 'fists';
    yield* ask({ id: 'blade', keys: ['interact'], text: '拾う', world: { p: g.clone().setY(0.3), r: 0.6 } }, () => P().melee && P().melee.id !== bare);
    can.melee = true; const a = foe('skeleton_normal', 27, 71.5, { hp: 0.8, speed: 0.55 }); yield 0.4;
    yield* ask({ id: 'swap', keys: [key('w3', 'mouse:w')], text: '持ち替え' }, () => P().meleeMode || !a.alive);
    yield* ask({ id: 'hit', keys: ['mouse:l'], text: '攻撃', world: at(a) }, () => !a.alive);
    yield 0.8; const b = foe('skeleton_normal', 27, 70.5, { hp: 1.1, speed: 0.6 }); let held = 0;
    yield () => !b.alive || b.pos.distanceTo(P().pos) < 7;
    yield* when({ id: 'guard', keys: ['reload'], text: '近接防御', hold: true, world: at(b) }, () => P().meleeMode, () => { if (G.weapons.guarding && G.weapons.guarding()) held += dt0; return !b.alive || held > 1; });
    yield () => !b.alive;
  });

  // ---- 6: over the gap
  scene('縦穴', [27, 0, 68, 0], function* () {
    can.hook = true; yield () => pz() < 70; hud(['rope']); const over = () => py() > 4.8 && pz() < 51 && P().grounded; gap([30, 5.5, 46, DOWN]);
    yield* when({ id: 'gun', keys: [key('w1', 'mouse:w')], text: '銃に戻す' }, () => P().meleeMode, () => !P().meleeMode || pz() < 65.5);
    yield* when({ id: 'hook', keys: ['grapple'], text: 'グラップル', hold: true, more: '離さず引き寄せる', world: { p: X.hook, r: 0.9 } }, () => !over(), over); cross = null;
  });

  // ---- 7: down on them
  scene('窪地', [33.5, 5.5, 45.2, DOWN], function* () {
    can.pile = true; P().pileCd = 0;
    const l = [foe('skeleton_normal', 45.6, 44.6, { sleep: true, hp: 0.5, y: 0 }), foe('skeleton_normal', 47.2, 47, { sleep: true, hp: 0.5, y: 0 }), foe('skeleton_normal', 44.4, 47.4, { sleep: true, hp: 0.5, y: 0 }), foe('skeleton_normal', 48.4, 44.2, { sleep: true, hp: 0.7, y: 0 }), foe('skeleton_normal', 51.4, 48.6, { sleep: true, hp: 0.8, y: 0 })];
    let piled = false;
    const pj = function* () { yield () => P().pileState; piled = true; yield () => !P().pileState; P().addShake(0.9); GM().slowTime(0.75, 0.7); G.fx.ring(P().pos.clone(), 6, 0xd8b070, 0.6); };
    job(pj());
    const low = () => py() < 2 && P().grounded; let t = 0;
    yield* when({ id: 'pile', keys: ['jump', '>', 'crouch'], text: 'パイルドライバー', more: '空中でしゃがむ', cut: true, world: { p: V(46.2, 0.4, 46), r: 1.8 } }, () => px() > 27, () => piled || all(l)() || (low() && (t += dt0) > 5));
    yield () => low() || hurt(l); wake(l);
    if (!told.flask) { told.flask = true; job(flask()); }
    yield all(l); yield 0.8; open('drop');
  });
  // a wound: the flask (when there is one - now, or in a later fight)
  function* flask() {
    const p = P(); yield () => p.hp < p.stats.maxHp * 0.86 && p.grounded && !p.pileState && GM().state === 'playing' && !G.Prompt.stopped() && !asks.length && !GM().search && GM().time - (p.lastHurtT || -99) > 1.4 && (p.hp < p.stats.maxHp * 0.45 || foes.every((e) => !e.alive || e._still || e.pos.distanceTo(p.pos) > 16));
    p.flask = G.Flask.max(); can.flask = true; hud(['flask']); yield 0.45; let go = false;
    G.Prompt.stop({ title: '薬瓶', text: 'HPを40%回復　最大3回', el: () => G.ui.flEl, next: () => { go = true; } });
    yield () => go || (GM().state === 'playing' && !G.Prompt.stopped()); const n = p.flask;
    yield* ask({ id: 'flask', keys: ['flask'], text: '飲む' }, () => p.flask < n || p.hp >= p.stats.maxHp);
  }

  // ---- 8: the soldier's gear
  scene('補給箱', [60.5, 0, 48.6, DOWN], function* () {
    if (!told.flask) { told.flask = true; job(flask()); } if (!can.flask) { can.flask = true; hud(['flask']); }
    const L = X.L.crate, pos = V(L.x, 0.75, L.z); let got = false;
    box = { pos, prompt: (best, I) => {
      G.ui.showInteract({ key: 'prbox', icon: '📦', name: '補給箱', rc: '#d8b070', cat: '兵士の装備', desc: '', action: '漁る' });
      if (I.hit('interact') && !GM().search) GM().startSearch({}, pos, 1.1, '📦', () => { got = true; box.used = true; G.ui.showInteract(null); }, '漁っている…');
    } };
    yield () => near(L.x, L.z, 9);
    yield* ask({ id: 'box', keys: ['interact'], text: '漁る', world: { p: V(L.x, 0.3, L.z), r: 0.95 } }, () => got);
    box = null; loadout(); if (X.kit) lidT = 0.001; const p = P();
    if (G.ui.buildAbilityRow) G.ui.buildAbilityRow(); G.ui.refreshItems(); G.sfx.ui('select');
    hud(['skills']); yield 0.4; hud(['items']); can.skill = true; p.skills[0].cd = 0;
  });

  // ---- 9: a crowd, and a big one
  scene('巣', [75.6, 0, 52, DOWN], function* () {
    const l = [[82, 40], [85.6, 38.4], [83.6, 42.6], [87, 41.4], [81.4, 36.8]].map(([x, z]) => foe('skeleton_normal', x, z, { sleep: true, hp: 0.75 }));
    yield () => px() > 79.5 || hurt(l); const p = P(), s = () => p.skills[1];
    const used = (k) => k && (k.cd > 0.05 || (k.maxCharges && k.charges < k.maxCharges)); let t = 0;
    yield* ask({ id: 'skill', keys: ['skill2'], text: 'スキル', el: () => (G.ui.abEls && G.ui.abEls[1]) || null }, () => { if ((t += dt0) > 5 || pz() < 48) wake(l); return used(s()) || all(l)(); });
    wake(l); yield () => l.filter((e) => e.alive).length <= 1;
    const m = [[82.6, 30.6], [84.4, 29.6], [83.6, 32]].map(([x, z]) => foe('skeleton_normal', x, z, { sleep: true, hp: 0.6 })); yield 0.8; let n = p.grenades.g_frag | 0; t = 0;
    yield* ask({ id: 'nade', keys: ['grenade', '>', 'mouse:l'], text: '投擲物', world: { p: V(83.6, 0.5, 30.8), r: 1.6 } }, () => { if ((t += dt0) > 9 || pz() < 36) wake(m); return (p.grenades.g_frag | 0) < n || all(m)(); });
    wake(m); yield () => m.concat(l).filter((e) => e.alive).length <= 1;
    const b = foe('brute_normal', 84, 28.4, { hp: 1.3, dmg: 0.4 }); p.skills[0].cd = 0; yield 1;
    yield* ask({ id: 'ult', keys: ['skill1', '>', 'mouse:l'], text: 'アルティメット', world: at(b), el: () => (G.ui.abEls && G.ui.abEls[0]) || null }, () => used(p.skills[0]) || !b.alive);
    yield all(m.concat(l, b)); yield 0.8; open('nest');
  });

  // ---- 10: the chest, the bag
  scene('宝箱', [73.4, 0, 28, Math.PI / 2], function* () {
    const c = X.chest, IV = G.Inv, UIV = G.InvUI, p = P(), slot = G.ARMOR_BY_ID[VEST].slot, worn = () => !!p.equip[slot]; IV.noAuto = true;
    yield () => px() < 70.5;
    yield* ask({ id: 'chest', keys: ['interact'], text: '開ける', world: { p: V(c.pos.x, 0.5, c.pos.z), r: 0.8 } }, () => c.opened);
    yield () => UIV.isOpen() || GM().state === 'playing';
    const left = () => !!(c.cont && c.cont.items.length) && !worn();
    while (left()) {
      yield* when({ id: 'all', keys: key(['interact'], []), text: '全て取る', on: 'screen', el: () => el('iv-all') }, () => UIV.isOpen(), () => !left() || !UIV.isOpen());
      yield* when({ id: 'chest2', keys: ['interact'], text: '開ける', world: { p: V(c.pos.x, 0.5, c.pos.z), r: 0.8 } }, () => !UIV.isOpen(), () => !left() || UIV.isOpen());
      yield 0;
    }
    can.bag = true; yield 0.3; const cell = () => { const it = p.bag.items.find((q) => q.type === 'armor'); return it ? document.querySelector(`#inv-ui .iv-it[data-uid="${it.uid}"]`) : null; };
    // (on a phone the words would lie over the vest itself: they go at its right, their foot at its foot)
    const beside = () => { const c = cell(), r = c && c.getBoundingClientRect(), W = innerWidth; if (!r || r.width < 2) return null; const wd = Math.min(300, W - r.right - 36); return wd < 220 ? null : { x: r.right + 18 + wd / 2, b: r.bottom, w: wd }; };
    for (let n = 0; !worn(); n++) {
      yield* when({ id: 'bag', keys: ['status'], text: 'インベントリ' }, () => !UIV.isOpen(), () => UIV.isOpen() || worn());
      yield* when({ id: 'wear', keys: key(['mouse:l'], []), text: key('ダブルクリックで装備', 'ダブルタップで装備'), on: 'screen', el: cell, spot: key(null, beside) }, () => UIV.isOpen(), () => !UIV.isOpen() || worn());
      // (gone from the bag, or the bag shut twice with it still in there: it is put on for you)
      if (!worn() && (n > 0 || !p.bag.items.some((q) => q.type === 'armor'))) { const it = p.bag.items.find((q) => q.type === 'armor'); IV.equip(p, it || IV.make('armor', VEST, 1), it ? p.bag : null, true); }
      yield 0;
    }
    IV.noAuto = false; yield () => !UIV.isOpen(); yield 0.4; open('vault');
  });

  // ---- 11: all of it at once; a boon; the gate
  scene('大広間', [55.4, 0, 28, Math.PI / 2], function* () {
    const p = P(), gm = GM(), waves = [
      [['skeleton_normal', 36, 9], ['skeleton_normal', 44, 9], ['skeleton_normal', 40, 6], ['skeleton_normal', 32, 14]],
      [['skeleton_normal', 48, 8], ['skeleton_normal', 32, 8], ['hound_normal', 40, 4], ['hound_normal', 37, 5], ['skeleton_normal', 44, 6]],
      [['brute_normal', 40, 5], ['skeleton_normal', 34, 8], ['skeleton_normal', 46, 8]]], total = waves.reduce((s, q) => s + q.length, 0), l = [];
    if (!told.flask) { told.flask = true; job(flask()); }
    yield () => px() < 52; hud(['goal']);
    const n = () => l.filter((e) => !e.alive).length;
    gm.objective = { icon: '⚔️', title: '討伐', text: () => `敵の討伐 ${n()}/${total}`, progress: () => n() / total, done: false };
    G.ui.setArea('古い坑道', '地下墓所'); if (G.sfx.bell) G.sfx.bell();
    for (const q of waves) {
      const wv = q.map(([id, x, z]) => foe(id, x, z, { hp: id === 'brute_normal' ? 1 : 0.8 })); l.push(...wv); p.skills[0].cd = Math.min(p.skills[0].cd, 4);
      yield () => wv.filter((e) => e.alive).length <= 1; // (the next come as the last of these stands)
    }
    yield all(l); gm.objective = { icon: '⚔️', title: '討伐', text: () => '敵の討伐', done: true, progress: () => 1 }; yield 1.6;
    // the boon: the game's own choice of one
    let picked = false; yield () => gm.state === 'playing' && !G.Prompt.stopped();
    gm.offerBuffs(0, { own: true, after: () => { picked = true; } });
    yield () => picked || (gm.state === 'playing' && !document.querySelector('#screens > *')); yield 0.8;
    // the gate, with what lies beyond it on its sign
    G.Areas.openGates(false, ['combat']); gm.objective = { icon: '🚪', text: () => '門へ進む', done: true };
    yield () => near(X.L.gateX, 0, 26) && pz() < -0.4 && Math.abs(px() - X.L.gateX) < 3;
    gm.transitioning = true; const f = el('fade'); f.classList.add('on'); G.sfx.whoosh(0.8, 0.8); G.sfx.rumble(1, 0.6); yield 0.75;
    G.enemies.clear(); foes = []; const s = SC[12].at; p.pos.set(s[0], 0.03, s[2]); p.yaw = s[3]; p.pitch = 0; p.vel.set(0, 0, 0); p.lastSafe.copy(p.pos); gm.objective = null; yield 0.35;
    gm.transitioning = false; f.classList.remove('on');
  });

  // ---- 12: the last one, and the way up
  scene('縦穴の底', [12.5, 0, 25.2, 0], function* () {
    const gm = GM(), p = P(), c = X.cageB, e = foe('skeleton_normal', 12.5, 12.5, { elite: true, hp: 2.6, dmg: 0.6, scale: 1.25, sleep: true });
    gm.objective = { icon: '💀', text: () => '強敵の討伐', done: false }; yield () => pz() < 22 || hurt([e]); wake(e);
    yield () => !e.alive; gm.objective = { icon: '💀', text: () => '強敵の討伐', done: true }; gm.slowTime(0.6, 1); yield 1.8;
    // the lift comes down for you
    const H = 30, T = 6; G.sfx.rumble(T, 0.45); G.sfx.chain(T, 0.3); gm.objective = { icon: '🛗', text: () => '昇降機に乗る', done: true };
    for (let t = 0; t < T; t += dt0) { const k = t / T; c.set(H * (1 - k) * (1 - k * 0.35 * (1 - k))); const dx = p.pos.x - c.x, dz = p.pos.z - c.z; if (c.y < 6 && Math.abs(dx) < 2.3 && Math.abs(dz) < 2.3) { const d = Math.hypot(dx, dz) || 1; p.pos.x += dx / d * dt0 * 5; p.pos.z += (dz / d || 1) * dt0 * 5; } yield 0; }
    c.set(0); p.addShake(0.3); G.sfx.mech('boltBack', 0, 1.2); G.fx.dust(V(c.x, 0.1, c.z + 1.6), V(0, 1, 1), 0x6a5a48, 14); yield 0.4; G.sfx.stoneGrind(V(c.x, 1, c.z + 1.7), 0.8);
    for (let t = 0; t < 0.9; t += dt0) { c.openGate(Math.min(1, t / 0.9)); yield 0; } c.openGate(1);
    const board = () => Math.abs(px() - c.x) < 1.25 && Math.abs(pz() - c.z) < 1.25 && py() < 1;
    yield* ask({ id: 'lift', keys: [], text: '昇降機へ', world: { p: V(c.x, 1.2, c.z), r: 1.6 } }, board);
    ending = true; can = {}; for (let t = 0; t < 0.7; t += dt0) { c.openGate(1 - Math.min(1, t / 0.7)); yield 0; } c.openGate(0); G.sfx.mech('boltFwd', 0, 1.3); p.addShake(0.35); gm.objective = null; root.classList.add('pr-end');
    yield 0.8; ride = c; G.sfx.rumble(9, 0.5); G.sfx.chain(8, 0.3); title(true);
    for (let t = 0, v = 0; t < 8.4; t += dt0) { v = Math.min(4.1, v + dt0 * 1.3); c.set(c.y + v * dt0); if (Math.random() < dt0 * 4) p.addShake(0.04); if (t > 7 && !leaving) leave(2); yield 0; }
    leave(2);
  });
  let ending = false, ttl = null;
  function title(on) {
    if (!ttl) { ttl = document.createElement('div'); ttl.id = 'pr-ttl'; ttl.innerHTML = '<b>ABYSSAL DESCENT</b><p>深淵降下</p>'; el('app').appendChild(ttl); }
    ttl.classList.toggle('on', on);
  }

  // ======================================================================= in and out
  // the title's button: from the start; or, left part-way, asked whether to go on
  PR.open = function () {
    const r = rec(); if (r.state !== 1 || !(r.cp > 0)) return PR.start();
    const to = () => G.ui.title();
    G.ui.choice('序章', '', [{ icon: '▶', label: '続きから', onPick: () => PR.start({ at: Math.min(r.cp, SC.length - 1) }) }, { icon: '➡', label: '序章を飛ばす', onPick: () => { keep(3, 0); G.ui.clearScreen(); G.Lobby.enter(); } }], to);
  };
  PR.start = function (o) {
    o = o || {}; const gm = GM(), f = el('fade'); if (gm.transitioning || !G.PrologueMap || shared()) return false;
    G.sfx.init(); I.requestLock(); gm.transitioning = true; f.classList.add('on');
    setTimeout(() => { gm.transitioning = false; try { enter(o); } catch (e) { G.fault('序章', e); away(); f.classList.remove('on', 'ld'); GM()._warming = false; keep(3, 0); G.Lobby.enter(); } }, 480);
    return true;
  };
  function enter(o) {
    const gm = GM(), p = P(), n = U.clamp(o.at | 0, 0, SC.length - 1); install(); again = !!o.again;
    if (p.stopActions) p.stopActions('run'); gm.chronoT = 0; gm.slows.length = 0; gm.enemyTimeScale = 1;
    G.ui.clearScreen(); gm.clearScreenFx(); if (G.Guide) G.Guide.clear(); if (G.Elem) G.Elem.clear(); if (G.Haul) G.Haul.newArea(); if (G.sfx.setAmbience) G.sfx.setAmbience(1);
    w = G.PrologueMap.build(); X = w.prologue;
    gm.stage = 'prologue'; gm.area = 0; gm.slot = null; gm.won = false; gm.route = []; gm.rewardPending = null; gm.rng = new G.RNG(1226); gm.arng = new G.RNG(2612); gm.seed = 20261226;
    G.Run.set('normal', 0);
    run = gm.run = { prologue: true, dev: true, coins: 0, coinsTotal: 0, kills: 0, headshots: 0, combo: 0, lastKillT: -10, multi: 0, multiT: -10, dmgTaken: 0, destroyed: 0, startT: gm.time, areasCleared: 0, shopVisits: 0, diff: Object.assign({}, G.Run.cur), cls: 'soldier' };
    on = true; leaving = false; ending = false; cross = null; falls = 0; tasks = []; foes = []; asks = []; told = {}; tele = null; box = null; ride = null; skT = 0; moved = { turn: 0, yaw: 0, run: 0 }; root.classList.add('pr-on'); root.classList.remove('pr-end'); wayK = 0; wayS = 0; wayT = 0; wayTo = null;
    gm.setWorld(w); p.cls = 'soldier'; p.resetRun(); p.spawnAt(w); kit(n);
    gm.areaCleared = true; gm.clearSweep = false; gm.areaDamage = 0; gm.areaStartT = gm.time; gm.areaKills = 0; if (gm.enrageReset) gm.enrageReset();
    gm.objective = null; gm.waves = null; gm.shop = null; if (gm.clearMarkers) gm.clearMarkers(); gm.mimic = null; gm.mimicT = -1; gm.ambushReward = false; gm.areaMods = { hp: 1, dmg: 1 };
    G.ui.showHud(true); G.ui.bossBar(null); G.ui.setArea('古い坑道', '序章');
    const s = SC[n].at; p.pos.set(s[0], s[1] + 0.03, s[2]); p.yaw = s[3]; p.lastSafe.copy(p.pos); spot = s; moved.yaw = p.yaw;
    // (the grilles behind you stand open)
    ['start', 'gallery', 'hall', 'ogre', 'drop', 'nest', 'vault'].forEach((b, i) => { if (n > [2, 2, 3, 4, 7, 9, 10][i]) open(b, true); }); if (n > 0) X.cageA.openGate(1); lidT = 0; if (n > 8 && X.kit) { lidT = 1; X.kit.open(1); } if (n > 10 && X.chest) X.chest.opened = true;
    if (n > 7) told.flask = true;
    if (n) { let d = 1e9; WAY.forEach((q, i) => { const e = Math.hypot(q.x - s[0], q.z - s[2]); if (e < d) { d = e; wayK = i; } }); wayS = wayK; } if (G.GuideCard && G.GuideCard.mark) G.GuideCard.mark(null);
    gm.state = 'playing'; I.softClear && I.softClear(); t0 = gm.time; sc = n; job(begin(n), true); last = performance.now(); requestAnimationFrame(frame);
    black(n === 0 ? 1.6 : 0.5);
  }
  // (the bodies of the foes met here, and the vest in the chest, made to the last behind the black: the title may not have come to them yet -
  // warmup.js W.later. Left, the first ogre held the picture as it came, the vest as it was taken: 0.2 s each)
  async function bodies(world) {
    const LT = G.Warm && G.Warm.later; if (!LT || !LT.left || !LT.now) return;
    const plans = new Set(['skeleton_normal', 'brute_normal', 'hound_normal'].map((id) => G.ENEMY_BY_ID[id].plan)), t1 = performance.now();
    for (const k of LT.left().filter((q) => { const [a, b] = q.split(' '); return (a === 'cut' || a === 'body') && plans.has(b) || q === 'armour chest leather'; })) {
      await new Promise((ok) => setTimeout(ok, 0)); if (G.world !== world || performance.now() - t1 > 6000) return; LT.now(k);
    }
  }
  // the surfaces of the place made ready behind the black; then it lifts (slowly, the first time)
  function black(lift) {
    const gm = GM(), Wm = G.Warm, f = el('fade'), say = el('fade-pct'), world = w; gm._warming = true; f.classList.add('on', 'ld');
    const pct = (k) => { if (say) { say.textContent = Math.floor(k * 100) + '%'; say.parentNode.style.setProperty('--k', k.toFixed(3)); } }; pct(0);
    let k0 = null, ready = null;
    try { if (Wm && Wm.worldAsync) { Wm.tell = pct; k0 = Wm.kit ? Wm.kit() : null; if (k0) G.scene.add(k0); ready = Wm.worldAsync(15000); } } catch (e) { console.error(e); } finally { if (k0) G.scene.remove(k0); }
    gm._warmP = Promise.all([ready, bodies(world)]).catch((e) => console.error(e)).then(() => {
      if (k0 && Wm.kitGone) Wm.kitGone(k0); if (G.world !== world) return; gm._warming = false;
      f.style.transition = `opacity ${lift}s`; f.classList.remove('ld', 'on'); setTimeout(() => { f.style.transition = ''; }, lift * 1000 + 100);
    });
  }
  // all of it put away (the title, the hall)
  function away() {
    if (!on) return; on = false; run = null; tasks = []; asks = []; foes = []; ride = null; box = null; tele = null; ending = false; G.Inv.noAuto = false; can = {};
    root.classList.remove('pr-on', 'pr-end'); if (sk) { sk.on = false; sk.d.classList.remove('on'); } if (ttl) ttl.classList.remove('on'); G.Prompt.clear(); if (wayTo) G.GuideCard.mark(null); wayTo = null; X = null; w = null;
  }
  // (tests, pictures: on to another scene, as if gone on with from there)
  PR.jump = function (n) { if (!on) return; const g = again; away(); PR.start({ at: n, again: g }); };
  PR.skip = function () { if (act()) leave(3); };
  function leave(state) {
    if (leaving || !act()) return; leaving = true; const gm = GM(), f = el('fade'), rs = rec().state, slow = state === 2;
    if (!again) keep(state, 0); else if (rs < 2) keep(state, 0);
    gm.transitioning = true; gm._warming = false; f.classList.remove('ld'); if (slow) f.style.transition = 'opacity 1.3s'; f.classList.add('on');
    setTimeout(() => {
      f.style.transition = ''; gm.transitioning = false; if (!on) { f.classList.remove('on'); return; }
      away(); G.Lobby.enter({ quiet: false });
      // (off the lift, the hall before you: on it, its count would begin at once)
      const p = P(), hall = G.world; gm._warming = true; let ready = null; try { ready = G.Warm && G.Warm.worldAsync ? G.Warm.worldAsync(6000) : null; } catch (e) { console.error(e); }
      const LA = G.Lobby.LAYOUT; p.pos.set(LA.origin.x + LA.lift.x, 0.02, LA.origin.z + LA.hall.z0 + 1.2); p.yaw = Math.PI; p.pitch = 0; p.lastSafe.copy(p.pos);
      Promise.resolve(ready).catch(() => 0).then(() => { if (G.world === hall) gm._warming = false; f.style.transition = 'opacity 1.4s'; f.classList.remove('on'); setTimeout(() => { f.style.transition = ''; }, 1500); });
    }, slow ? 1500 : 600);
  }
})();
