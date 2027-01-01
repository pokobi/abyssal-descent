'use strict';
// How a skill or an ultimate is set off by its key. Four ways, one of them for each (SC.T, filled in by skillcast_t.js; a skill that is
// not in it goes off as its key goes down, as ever):
//   charge  held to gather it, let go to loose it. A short press is what it always was (step 1); held on it goes up a step at SC.STEP
//           s, twice, and is stronger by SC.K for it. It is not kept so for long: SC.FULL s after the third step it goes off by itself (not
//           標的指定, which gathers no strength). While it is held you walk at SC.MOVE of your pace, and neither run nor start a slide.
//           What the boons make of it is asked for, never read off the tables: SC.steps (手早い仕込み; もう一息: a fourth step), SC.full
//           (長い息), SC.move and SC.light (すり足), SC.worth (引き絞り), SC.early (早上がり), A.consume below (抜き打ち).
//   place   the key takes it in hand and shows on the floor where it will be; fire sets it off there, the key again puts it away. With
//           the setting castRelease (and always on a phone) it is held instead: shown while the key is down, set off as it is let go.
//   peek    shown while the key is held (where a blink will end), set off as it is let go, no steps.
//   finish  goes off as the key goes down; the key again while it lasts spends what is left of it in one last blow.
// While one is in hand the gun neither fires nor aims, nor does the hand weapon swing; moving, jumping and crouching go on. The sights'
// button (a hand weapon's guard) puts it away - or turns it, where it has a way to be turned -, and so do another weapon, a reload, an
// item, a grenade, another skill, the pile driver, being frozen, death, a screen opened, another area. Nothing is spent by that.
//
// An entry of SC.T: { k, ... }
//   charge: up: { r: [1, 1.1, 1.25, 1.4], n: ['+', 0, 1, 3, 5] } what of the skill's numbers grows with the step (abilities.js scaleP: times, or
//     '+' added; r is the common one, SC.R; the last of them is the fourth step's: a skill's needs it, an ultimate's has none). kills: true, it deals no damage of its own (引き絞り is not offered for it alone). dmg: false where its strength stays as it is. time: true, its stun or freeze grows (the
//     cast reads A.chg.t). ring: (sk) => how far it reaches, drawn round you on the floor as it grows. fx(S, dt): what gathers at the
//     hands, each frame. pose: the arms' motion while it is held (castanim_skills.js; without, '<id>_ch' if there is one, else 'cast_hold').
//     loop: the kind of its gathering sound (LOOP below; or a function of its own, as those are). track(S, dt) => 0..1: it gathers something else than strength (標的指定: the foes
//     looked at), S.picks handed on to the cast as its place. go: the motion of the cast when it was held (else the cast's own)
//     steps: [1, 2], ks: [1, 1.6, 2.4]: its own times of the steps and what each is worth, in place of SC.STEP and SC.K (no fourth step). still: true, you
//     stand while it is held: the move keys, the jump and the grapple do nothing (a blow still pushes you, and you fall)
//   place, peek: spot(sk, S) => { ok, loops: [loop], marks: [[x, z, r]], ... } (SC.ringAt, SC.bandAt build it), handed on to the cast as its
//     place. turn: true, the sights' button turns it a quarter and back (S.rot 0 / 1); turn: 'free', a quarter further each time, and the
//     wheel the same, either way (S.rot in radians). ghost: () => Object3D, set at sp.at with sp.yaw (made once; fresh: true, anew
//     each time it is taken in hand). press: true, never held and let go, whatever the setting; face: () => { icon, name } it is told by. pose, fx, go: as above (go may be a function of S). tally: (n) => a line of words under the crosshair, of
//     the n its spot counted (sp.n)
//   place, pts: { min, max, idle, words }: set at several spots, one after another. Each press of fire puts the one shown (sp.pt, else sp.at) into
//     S.pts; it goes off with the last of them, or, once there are min, by its key again; the sights' button takes the last one back (none
//     there: puts it away). Held and let go instead (castRelease, a phone), each hold puts one, and idle s after the last (where it has an
//     idle) it goes off with those there are. spot(sk, S) shows the next one; those put and the line on to the next are drawn here (ptsShown;
//     pts.mark: (q, i, S) => loops, its own way of showing one; pts.line false: no line). words: what each is called beside its key
//     '<id>_put' in the arms' table: the motion as one is put, its last pose held on. The cast is handed the list as its place
//   finish: on(sk) => is it going on now; end(sk) the last blow; rest(sk) => the seconds it would still have gone on. left(sk) => { n, of, t }: one pressed several times (弔いの鐘), what is left
//   say: what its card tells of holding (or pressing again) beside the strength (SC.way)
// The motions, the glow and the sound are only told apart by the entry; the rules above are the same for all.
(function () {
  const SC = (G.SkillCast = {});
  const A = G.abilities, I = G.input, CA = G.CastAnim, U = G.U, V = U.V;
  const P = () => G.player;
  SC.T = {};
  SC.set = (o) => { Object.assign(SC.T, o); };
  // the steps: s, how strong; for a skill and for an ultimate. R, T: how far, how long (a stun, a freeze), where an entry asks for them
  SC.STEP = { s: [0.5, 1.0], u: [0.7, 1.4] };
  // (the fourth of K.s and R: a skill's with もう一息, NEXT s after the third; LONG: no stun or freeze grows past it)
  SC.K = { s: [1, 1.25, 1.6, 2.2], u: [1, 1.2, 1.4] };
  SC.R = [1, 1.1, 1.25, 1.4];
  SC.NEXT = 1; SC.LONG = 2;
  const ksOf = (id, ult) => (SC.T[id] && SC.T[id].ks) || (ult ? SC.K.u : SC.K.s);
  SC.FULL = 1.5; SC.MOVE = 0.6;
  const boon = (id) => { const p = P(); return (p && p.buffs && p.buffs.get(id)) || 0; };
  const ultId = (id) => !!(G.SKILL_BY_ID[id] && G.SKILL_BY_ID[id].ult);
  // one that can be held to a fourth step (a skill that gathers strength in the common steps), and whether it is now
  SC.canFour = (id) => { const T = SC.T[id]; return !!T && T.k === 'charge' && !T.steps && !T.track && !ultId(id); };
  SC.top = (id) => (boon('sc_fourth') && SC.canFour(id) ? 4 : 3);
  // the times its steps come at, as the boons have it now (bare: without any): the second, the third (, the fourth)
  SC.quick = () => Math.max(0.2, 1 - 0.2 * boon('sc_quick'));
  SC.steps = function (id, bare) {
    const T = SC.T[id] || {}, st = T.steps || (ultId(id) ? SC.STEP.u : SC.STEP.s), q = bare ? 1 : SC.quick(), o = st.map((t) => t * q);
    if (!bare && SC.top(id) > 3) o.push(o[1] + SC.NEXT * q);
    return o;
  };
  SC.full = () => SC.FULL + 2 * boon('sc_long');
  SC.slows = () => !!(S && S.on && S.kind === 'charge');   // (player.js: the walk, the run and the slide)
  SC.move = () => (boon('sc_light') ? 0.9 : SC.MOVE);
  SC.light = () => !!(SC.slows() && !S.T.still && boon('sc_light'));   // (a slide may be started)
  // (a press shorter than this is a tap: nothing is taken in hand for it, the gun goes on firing, a reload goes on)
  const HOLD_T = 0.12;
  let S = null;        // { kind, sk, T, slot, t, lv, on, rel, rot, area, weapon, melee, free, frame, spot, pose }
  let hold0 = false;   // set off by the fire button: the button is not the gun's until it is let go
  SC.offN = 0;
  SC.atTop = () => !!(S && S.on && S.kind === 'charge' && S.st && S.lv > S.st.length);   // (長い息: held at its last step)
  SC.active = () => !!(S && S.on);
  SC.now = () => S;
  SC.kind = (id) => (SC.T[id] ? SC.T[id].k : 'tap');
  // what the skill's card says of its key: [the press, what comes of it], null for one that just goes off. An entry's say: that text (a
  // function of the id too) beside how long it takes to gather in full - how much stronger it gets is in its numbers, least to most
  // (statusui.js skillCard, SC.at) -, one set down that its place is chosen
  // bare: as it is without any boon (the codex)
  SC.way = function (id, bare) {
    const T = SC.T[id], d = G.SKILL_BY_ID[id]; if (!T || !d) return null;
    const say = typeof T.say === 'function' ? T.say(id, bare) : T.say;
    if (T.k === 'finish') return say ? ['もう一度押す', say] : null;
    if (T.k !== 'charge') return say ? ['発動', say] : T.k === 'place' ? ['発動', '場所を指定'] : null;
    const w = SC.worth({ id, def: d }, 3), L = []; if (w.k > 1 || w.t > 1 || w.up) L.push(`${+SC.steps(id, bare).pop().toFixed(2)}秒で最大`); if (say) L.push(say);
    return L.length ? ['長押し', L.join('・')] : null;
  };
  // going on now, and its key would spend the rest of it in one last blow
  // (again: one of another kind whose key does something while it goes on - 手動起爆, js/satchel.js: on and end as a finish has them)
  const again = (T) => !!T && (T.k === 'finish' || !!T.again);
  SC.ending = (sk) => { const T = SC.T[sk.id]; return again(T) && !!T.on(sk); };
  // one that can be pressed several times: { n: left, of, t: the share of its time left } (shown in its slot: ui.js), null for the others
  SC.left = (sk) => { const T = SC.T[sk.id]; return (T && T.left && T.left(sk)) || null; };
  const mobile = () => document.documentElement.classList.contains('m');
  const byRelease = () => mobile() || !!(G.save && G.save.data && G.save.data.settings.castRelease);
  const deny = (sk) => { G.sfx.ui('deny'); G.ui.abilityDeny(sk); };
  // what a step is worth, handed to the cast (A.chg while it goes off). n: the step from 0; i the same, no further than the third's 2 (what
  // a cast has in threes - a colour, a shake - is the third's at the fourth)
  SC.worth = function (sk, lv) {
    const T = SC.T[sk.id] || {}, ult = A.isUlt(sk), ks = ksOf(sk.id, ult), n = Math.max(0, Math.min(SC.top(sk.id), lv) - 1), j = Math.min(n, ks.length - 1);
    return { id: sk.id, lv: n + 1, n, i: Math.min(2, n), k: (T.dmg === false ? 1 : ks[j]) * (n > 1 && !ult && boon('sc_draw') ? 1.25 : 1), t: T.time ? Math.min(SC.LONG, ks[j]) : 1, up: T.up || null };
  };
  // (one of SC.K's ratios at its last step now, for a text: how long a freeze gets)
  SC.longest = (id, bare) => Math.min(SC.LONG, ksOf(id, ultId(id))[bare ? 2 : SC.top(id) - 1]);
  // fn's answer as it would be for the skill held to that step (its numbers at the last one: statusui.js)
  SC.at = function (sk, lv, fn) { const q = A.chg; A.chg = SC.worth(sk, lv); try { return fn(); } finally { A.chg = q; } };

  // ---------------- in hand / put away ----------------
  const POSE0 = { charge: 'cast_hold', place: 'cast_aim', peek: 'cast_aim' };
  const poseOf = (T, id) => { const own = T.pose || id + (T.k === 'charge' ? '_ch' : '_aim'); return CA && CA.entryOf && CA.has(own) ? own : POSE0[T.k]; };
  const playing = (id) => { const c = CA && CA.current ? CA.current() : null; return !!(c && c.id === id); };
  function take(sk, slot, T) {
    const p = P();
    if (p.handsBlocked && p.handsBlocked()) return A.cast(sk);   // (the pile driver's fall, 突破: no hand free to hold it, it goes as a press always did)
    if (p.dead || p.rewinding || p.liftLock || p.duelLock || !A.ready(sk)) return deny(sk);
    if (T.can && !T.can(sk)) return deny(sk);
    S = { kind: T.k, sk, T, slot, t: 0, lv: 1, on: false, rel: T.k !== 'place' || (!T.press && byRelease()), rot: 0, area: G.game.area, weapon: p.weapon, melee: !!p.meleeMode,
      free: !I.mouse[0], frame: G.game.frameN | 0, spot: null, pose: poseOf(T, sk.id), pts: T.pts ? [] : null, idle: 0, dn: true, p: 0, q: 0 };
    if (T.k === 'charge') { const st = (S.st = SC.steps(sk.id)); S.nt = st.map((t) => t / st[st.length - 1]); }   // (its steps' times, and where they are on the arc)
    if (T.k === 'place' && !S.rel) engage();
  }
  // (held long enough to be meant, or taken in hand by its press: the hands take it)
  function engage() {
    const p = P();
    p.handsHooks = p.handsHooks || {};
    if (!p.handsHooks.cast) p.handsHooks.cast = { active: () => !!(S && S.on), stop: () => putAway(false), word: null };
    p.beginHands('cast');
    if (!S) return;
    S.on = true;
    G.weapons.anim.throwT = 0.6;
    if (S.T.begin) S.T.begin(S);
    CA && CA.play && CA.play(S.pose);
    if (S.T.k !== 'place') SND.take(S);
    hint(true);
  }
  // soft: by its own key or the sights' button (the hands lowered rather than gone at once)
  function putAway(soft) {
    if (!S) return;
    const s = S; clear();
    if (s.on) SC.offN++; // (how often: the guide's practice of it)
    if (s.on && playing(s.pose)) CA.cut('switch');
    if (s.on && soft) G.sfx.mech('click', 0, 0.6);
  }
  function clear() {
    if (!S) return;
    const on = S.on;
    if (S.T.off) S.T.off(S);
    S = null; P().castAim = null;
    hint(false); arc(0); hideShown(); SND.stop();
    const W = G.weapons; if (on && W && W.anim) W.anim.throwT = 0;
  }
  SC.putAway = (soft) => putAway(!!soft);
  SC.take = take;
  SC.loose = () => { if (S && S.on) loose(); };
  // it goes off: the step it had come to, the place it was shown at
  function loose() {
    const s = S, sk = s.sk, o = {};
    if (s.pts) o.place = s.pts;
    else if (s.kind === 'charge') { o.chg = SC.worth(sk, s.lv); o.chg.held = s.on; if (s.picks && s.picks.length) o.place = s.picks; }
    else {
      const sp = s.T.spot ? s.T.spot(sk, s) : null;
      if (sp && !sp.ok) { if (s.rel) putAway(false); else s.free = false; G.sfx.ui('deny'); G.ui.toastSmall(`${sk.def.icon} 使えない場所`); return; }
      o.place = sp;
    }
    clear();
    if (s.kind === 'place' && !s.rel) hold0 = true;
    A.lastCastOk = undefined;
    go = s.on && s.T.go ? { id: sk.id, as: typeof s.T.go === 'function' ? s.T.go(s) : s.T.go } : null;
    try { A.cast(sk, o); } finally { go = null; }
    if (s.on && playing(s.pose)) CA.cut('switch');   // (it did not go off, or it has no motion of its own: the hands come down)
  }

  // (a cast that was held plays its own motion where it has one: the first half of the other is done already)
  let go = null;
  if (CA && CA.cast) { const cast0 = CA.cast; CA.cast = function (id) { return cast0.call(CA, go && go.id === id ? go.as : id); }; }

  // ---------------- its key (abilities.js A.update) ----------------
  A.key = function (sk, slot) {
    if (!sk) return;
    const T = SC.T[sk.id];
    if (S) {
      if (S.sk === sk) { if (S.kind === 'place' && !S.rel) { if (ptsReady(S)) loose(); else putAway(true); } return; }
      if (!A.ready(sk) && !SC.ending(sk)) return deny(sk);
      if (!S.on && S.rel && !S.pts) loose(); else putAway(false);   // (a short press of the one before, its key not up yet: it goes off)
    }
    // (as the skill's own doing: what it deals counts as its, and the others see it - js/coop/fxsync.js)
    if (again(T) && T.on(sk)) {
      const p = P(); if (p.dead) return; if (p.rewinding || p.liftLock || p.duelLock) return deny(sk);
      const left = T.rest ? T.rest(sk) : 0; A.withSk(sk.id, () => T.end(sk))();
      if (!T.on(sk)) SC.early(sk, left);
      return;
    }
    if (!T || T.k === 'tap' || T.k === 'finish') return A.cast(sk);
    take(sk, slot, T);
  };
  // 早上がり: an ultimate ended by its key with `left` s of it still to go (弔いの鐘 says so itself, at its last toll: skillcast_d.js)
  SC.early = function (sk, left) {
    if (!(left > 0) || !boon('sc_early') || !(sk.cd > 0)) return;
    const c = sk.cd; sk.cd = Math.max(0, c - 5 * left); G.ui.toastSmall(`🚪 早上がり：クールタイム-${Math.max(1, Math.round(c - sk.cd))}秒`);
  };
  // 抜き打ち: a skill that can be held, let go before its second step: the cooldown it has just started is a quarter shorter (one with
  // charges whose cooldown was running already: a quarter of one off it)
  const cons0 = A.consume;
  A.consume = function (sk) {
    const c = sk.cd, n = sk.charges, r = cons0.apply(A, arguments);
    if (sk.cd > 0 && (sk.maxCharges ? sk.charges < n : sk.cd > c) && SC.kind(sk.id) === 'charge' && !A.isUlt(sk) && !A.chgOf(sk.id).n && boon('sc_snap')) sk.cd = Math.max(0.01, sk.cd - 0.25 * (sk.cd > c ? sk.cd : A.cdOf(sk)));
    return r;
  };
  // (what is thrown at the fourth step is larger still than the third's: seen only, combat.js swell)
  const sp0 = G.combat.spawnProjectile;
  G.combat.spawnProjectile = function (o) { if (A.chg && A.chg.n > 2 && o && o.owner === 'player') o.swell = Math.min(2, (o.swell || 1) * 1.25); return sp0.apply(this, arguments); };

  // ---------------- each frame (after the skills' keys: A.update) ----------------
  const around = (a) => { a %= 2 * Math.PI; return a < 0 ? a + 2 * Math.PI : a; };
  // (the wheel turns what is in hand: it changes no weapon then - melee.js)
  SC.wheels = () => !!(S && S.on && S.T.turn === 'free');
  function tick(dt) {
    if (hold0 && !I.mouse[0]) hold0 = false;
    if (!S) return;
    const p = P(), W = G.weapons, GM = G.game, fN = GM.frameN | 0, s = S;
    // (fN: frames drawn with no step of the world between them - a pause, a screen in front - put it away too)
    if (p.dead || GM.state !== 'playing' || GM.area !== s.area || fN - s.frame > 2 || !p.skills.includes(s.sk) || !A.ready(s.sk) || I.holding() || p.liftLock || p.duelLock
      || (G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen())) return putAway(false);
    s.frame = fN; s.t += dt;
    const down = I.down('skill' + (s.slot + 1));
    if (!s.on) {
      if (s.rel && !down && !s.pts) return loose();
      if (s.t < HOLD_T && !(s.pts && !down)) return;
      if (p.handsBlocked && p.handsBlocked()) return putAway(false);
      engage(); if (!S) return;
    }
    if (p.weapon !== s.weapon || !!p.meleeMode !== s.melee || W.switchT > 0 || p.pileState || (p.handsBlocked && p.handsBlocked()) || (G.ItemAnim && G.ItemAnim.busy()) || (G.GrenHold && G.GrenHold.active()) || (A.flareHeld && A.flareHeld())) return putAway(false);
    W.anim.throwT = 0.6;   // (the gun neither fires nor swings while it is in hand: weapons.js, melee.js)
    if (!I.mouse[0]) s.free = true;
    if (I.mpressed[2]) {
      if (s.pts && s.pts.length) ptsBack(s);
      else if (!s.T.turn) return putAway(true);
      else { s.rot = s.T.turn === 'free' ? around(s.rot + Math.PI / 2) : s.rot ^ 1; G.sfx.mech('grab', 0, 0.4); }
    }
    if (I.wheel && SC.wheels()) { s.rot = around(s.rot - Math.sign(I.wheel) * Math.PI / 2); G.sfx.mech('click', 0, 0.35); }
    if (s.kind === 'charge' && s.T.track) {
      s.a = s.p = s.T.track(s, dt); if (!s.T.noArc) arc(Math.max(0.001, s.p), 0);
      if (s.T.spot) show(s.T.spot(s.sk, s), s);
    } else if (s.kind === 'charge') {
      // (p: how far to the third step, 0..1; q: from there to the fourth, where it has one; a: to the last it has)
      const st = s.st, end = st[st.length - 1]; let lv = 1; while (lv <= st.length && s.t >= st[lv - 1]) lv++;
      if (lv > s.lv) { s.lv = lv; SND.step(s, lv); flashArc(lv); p.addShake(0.03 * (lv - 1)); if (s.T.step) s.T.step(s, lv); }
      s.p = Math.min(1, s.t / st[1]); s.q = end > st[1] ? U.clamp((s.t - st[1]) / (end - st[1]), 0, 1) : 0; s.left = end + SC.full() - s.t;
      s.a = Math.min(1, s.t / end); arc(s.a, s.nt); if (arcEl) arcEl.classList.toggle('end', s.left < 0.6);   // (about to go off by itself: the arc flickers)
      if (s.T.ring) { const r = s.T.ring(s.sk, SC.worth(s.sk, s.lv)); s.shownR = s.shownR === undefined ? r : s.shownR + (r - s.shownR) * Math.min(1, dt * 12); show(SC.ringAt(p.pos, s.shownR), s); }
      else if (s.T.spot) { s.spot = s.T.spot(s.sk, s); show(s.spot, s); }
    } else { s.spot = s.T.spot(s.sk, s); show(s.spot, s); if (s.T.tally && s.on) under(s.T.tally(s.spot.n)); }
    if (!playing(s.pose) && CA && CA.play) { if (s.pts) s.pose = poseOf(s.T, s.sk.id); CA.play(s.pose); }
    if (s.T.fx) s.T.fx(s, dt * (1 + 0.5 * s.q));   // (on its way to a fourth step: half as much again of it)
    SND.tick(s, dt);
    p.castAim = { id: s.sk.id, k: s.kind, lv: s.lv };   // (the others see the body so: js/coop)
    if (s.pts) return ptsTick(s, down, dt);
    if (s.left <= 0 || (s.rel ? !down : I.mpressed[0] && s.free && !p.mantle)) loose();
  }

  // ---------------- several spots, one after another (an entry's pts) ----------------
  // (enough of them are there for its key to set it off before the last)
  const ptsReady = (s) => !!(s.pts && s.T.pts.min < s.T.pts.max && s.pts.length >= s.T.pts.min);
  function ptsTick(s, down, dt) {
    const Q = s.T.pts; let put = false;
    if (s.rel) {
      put = s.dn && !down; s.dn = down;
      if (Q.idle && !down && !put && ptsReady(s)) { s.idle += dt; if (s.idle >= Q.idle) return loose(); arc(s.idle / Q.idle, 0); } else { s.idle = 0; arc(0); }
    } else put = I.mpressed[0] && s.free && !P().mantle;
    if (put) ptsPut(s);
  }
  function ptsPut(s) {
    const Q = s.T.pts, sp = s.spot;
    if (!sp || sp.ok === false) { G.sfx.ui('deny'); G.ui.toastSmall(`${s.sk.def.icon} 使えない場所`); if (s.rel && !s.pts.length) putAway(false); return; }
    s.pts.push(sp.pt || sp.at.clone());
    if (Q.put) Q.put(s, s.pts.length);
    if (s.pts.length >= Q.max) return loose();
    const id = s.sk.id + '_put'; if (CA && CA.has && CA.has(id) && CA.play(id)) s.pose = id;
    G.sfx.mech('click', 0, 0.8); hint(true);
  }
  function ptsBack(s) { s.pts.pop(); s.idle = 0; if (s.T.pts.back) s.T.pts.back(s); G.sfx.mech('grab', 0, 0.4); hint(true); }
  // those put, each with a small ring and as many strokes in it as its turn, and the way on from each to the next (the last: to where the next will be)
  function ptsShown(s, sp, k) {
    const Q = s.T.pts, L = s.pts, y = P().yaw, rx = Math.cos(y), rz = -Math.sin(y);
    L.forEach((q, i) => {
      const c = q.at || q;
      if (Q.mark) { for (const l of Q.mark(q, i, s)) drawLoop(l, COL.ok, (l.k === undefined ? 1 : l.k) * k); }
      else {
        drawLoop({ pts: SC.ringPts(c.x, c.z, 0.55, 18), y: c.y, closed: true, fade: 0, w: 0.07 }, COL.ok, k);
        for (let j = 0; j <= i; j++) { const o = (j - i / 2) * 0.2, x = c.x + rx * o, z = c.z + rz * o; drawLoop({ pts: [[x + rz * 0.22, z - rx * 0.22], [x - rz * 0.22, z + rx * 0.22]], y: c.y, fade: 0, w: 0.07 }, COL.ok, k); }
      }
      const to = L[i + 1] ? L[i + 1].at || L[i + 1] : sp && sp.at; if (Q.line === false || !to) return;
      const d = Math.hypot(to.x - c.x, to.z - c.z), n = Math.min(48, Math.max(2, Math.round(d / 0.45))), pts = []; if (d < 1) return;
      for (let j = 0; j <= n; j++) { const u = (0.55 + (d - 0.55) * j / n) / d; pts.push([c.x + (to.x - c.x) * u, c.z + (to.z - c.z) * u]); }
      drawLoop({ pts, y: c.y, fade: 0, w: 0.05, dash: true }, L[i + 1] || !sp || sp.ok !== false ? COL.ok : COL.bad, 0.6 * k);
    });
  }
  const up0 = A.update;
  A.update = function (dt) { const r = up0.apply(A, arguments); tick(dt); return r; };
  // (the pointer let go - a pause, a screen opened, the fall - puts it away too)
  G.on('lockchange', (on) => { if (!on) putAway(false); });
  // the gun's own inputs held back while it is in hand (fire, the sights), and after fire set it off until the button is let go (as wallaim.js)
  const wu0 = G.weapons.update;
  G.weapons.update = function (dt) {
    const held = hold0;
    if (hold0 && !I.mouse[0]) hold0 = false;
    if (!(S && S.on) && !held) return wu0.apply(G.weapons, arguments);
    const m0 = I.mouse[0], m2 = I.mouse[2], p0 = I.mpressed[0], p2 = I.mpressed[2];
    I.mouse[0] = false; I.mpressed[0] = false;
    if (S && S.on) { I.mouse[2] = false; I.mpressed[2] = false; }
    try { return wu0.apply(G.weapons, arguments); } finally { I.mouse[0] = m0; I.mouse[2] = m2; I.mpressed[0] = p0; I.mpressed[2] = p2; }
  };

  // (one held standing: the body is moved by nothing you press meanwhile - player.js holdsStill, and the keys of the jump and the grapple
  // held back while the body is moved, as the gun's are above)
  const PP = G.Player.prototype, pu0 = PP.update, NOT_STILL = ['jump', 'grapple'], stands = () => true;
  PP.update = function () {
    if (!(S && S.on && S.T.still) || this !== P()) return pu0.apply(this, arguments);
    const h0 = this.holdsStill, was = [], K = I.keys, D = I.pressed;
    for (const a of NOT_STILL) for (const k of G.BIND[a] || []) { was.push([k, K[k], D[k]]); K[k] = false; D[k] = false; }
    this.holdsStill = stands;
    try { return pu0.apply(this, arguments); } finally { this.holdsStill = h0; for (const [k, a, b] of was) { if (a && I.keys === K) K[k] = a; if (b && I.pressed === D) D[k] = b; } }
  };

  // ---------------- the keys shown (grenhold.js GH.keys) ----------------
  function hint(on) {
    if (!(on && S && S.kind === 'place')) return G.GrenHold.keys(null);
    const key = I.skillKey(S.slot), d = S.T.face ? S.T.face() : S.sk.def;
    const L = S.pts ? ptsHint(S, key, '右クリック') : [S.rel ? [key, '離すと発動'] : ['左クリック', '発動']];
    if (!S.pts) { if (S.T.turn === 'free') { L.push(['右クリック', '90°回転']); } else if (S.T.turn) L.push(['右クリック', '向きを変える']); else if (S.rel) L.push(['右クリック', '解除']); if (!S.rel) L.push([key, '解除']); }
    G.GrenHold.keys({ icon: d.icon, name: d.name, keys: L });
  }

  // (several spots: which one is next, the one before taken back, and how to go off with fewer)
  function ptsHint(s, key, alt) {
    const Q = s.T.pts, i = s.pts.length, w = Q.words && Q.words[i] ? Q.words[i] : i === Q.max - 1 ? '発動' : `${i + 1}か所目`, L = [];
    L.push([s.rel ? key : '左クリック', (s.rel ? '離すと' : '') + w]);
    if (ptsReady(s)) L.push([s.rel ? Q.idle + '秒' : key, '発動']);
    L.push([alt, i ? '1つ戻す' : '解除']);
    if (!s.rel && !ptsReady(s)) L.push([key, '解除']);
    return L;
  }

  // ---------------- the steps, round the crosshair ----------------
  // a thin arc that fills as it gathers, a notch at each step; the arc's colour goes up with the step
  let arcEl = null, arcFg = null, arcN = null, arcT = null, arcS = '', arcLv = 0, arcOn = false;
  const ARC_R = 27, ARC_L = 2 * Math.PI * ARC_R;
  function arcMake() {
    const host = document.getElementById('crosshair'); if (!host) return;
    arcEl = document.createElement('div'); arcEl.id = 'cast-arc';
    arcEl.innerHTML = `<svg viewBox="-32 -32 64 64"><circle class="ca-bg" r="${ARC_R}"/><circle class="ca-fg" r="${ARC_R}" transform="rotate(-90)"/><path class="ca-nt"/></svg><b class="ca-t"></b>`;
    host.appendChild(arcEl); arcFg = arcEl.querySelector('.ca-fg'); arcN = arcEl.querySelector('.ca-nt'); arcT = arcEl.querySelector('.ca-t');
    arcFg.setAttribute('stroke-dasharray', ARC_L.toFixed(1));
  }
  // (at: where its steps are on it, 0..1; none for one that has no steps)
  function arc(p, first, of) {
    const on = p > 0;
    if (!arcEl) { if (!on) return; arcMake(); if (!arcEl) return; }
    if (on !== arcOn) { arcOn = on; arcEl.classList.toggle('on', on); if (on) arcEl.classList.remove('txt'); }
    if (!on) { if (arcLv) { arcLv = 0; arcEl.className = ''; } return; }
    // (how many it has gathered of how many, where it gathers a number: count in its table)
    { const t = S && S.T.count ? S.T.count(S) : ''; if (t !== arcS) { arcS = t; arcT.textContent = t; } }
    const lv = of || (S ? S.lv : 1);
    if (lv !== arcLv) {
      arcLv = lv; arcEl.classList.toggle('l2', lv === 2); arcEl.classList.toggle('l3', lv === 3); arcEl.classList.toggle('l4', lv > 3);
      arcN.setAttribute('d', (first || []).map((q) => { const a = q * Math.PI * 2 - Math.PI / 2, c = Math.cos(a), n = Math.sin(a); return `M${(c * 24).toFixed(1)} ${(n * 24).toFixed(1)}L${(c * 30).toFixed(1)} ${(n * 30).toFixed(1)}`; }).join(''));
    }
    arcFg.setAttribute('stroke-dashoffset', (ARC_L * (1 - p)).toFixed(1));
  }
  // (no arc, only a line of words where its count stands: tally(n) in the table of one that is placed. arc(0) takes it away)
  function under(t) {
    if (!arcEl) { arcMake(); if (!arcEl) return; }
    if (!arcOn) { arcOn = true; arcEl.classList.add('on', 'txt'); }
    arcEl.classList.toggle('warn', !!(S && S.T.warn && S.T.warn()));
    if (t !== arcS) { arcS = t; arcT.textContent = t; }
  }
  SC.arc = arc;   // (of: the step of the one watched - js/coop/watch.js)
  function flashArc() { if (!arcEl) return; arcEl.classList.remove('hit'); void arcEl.offsetWidth; arcEl.classList.add('hit'); }

  // ---------------- its sounds ----------------
  // taken in hand: the cloth of the sleeves and a low breath of air drawn in; each step: a short knock, lower and heavier the higher (the
  // fourth: a blow under it that runs down out of hearing, and the grain that follows goes on up, louder); while
  // it is held the sound of what gathers (loop: air, fire, water, ice, spark, stone, steel, dark, holy), a grain of it every tenth of a second
  const LOOP = {
    air: (k, a) => k.nz({ f: [['bandpass', k.vr(420 + 500 * a, 0.15), 1.1]], g: 0.16 + 0.2 * a, a: 0.06, d: 0.16 }),
    fire: (k, a) => { k.nz({ buf: 'brown', f: [['bandpass', k.vr(300 + 260 * a, 0.2), 0.8]], g: 0.4 + 0.5 * a, a: 0.04, d: 0.18 }); if (Math.random() < 0.35 + 0.4 * a) k.nz({ f: [['bandpass', k.vr(2600, 0.4), 3]], g: 0.2, a: 0.002, d: 0.02 }); },
    water: (k, a) => { k.nz({ f: [['bandpass', k.vr(700 + 300 * a, 0.35), 4]], g: 0.3 + 0.25 * a, a: 0.03, d: 0.12 }); k.tn({ f0: k.vr(300, 0.4), f1: k.vr(520, 0.3), g: 0.05 + 0.05 * a, a: 0.01, d: 0.06 }); },
    ice: (k, a) => { k.nz({ f: [['highpass', 3800, 0.7]], g: 0.05 + 0.06 * a, a: 0.04, d: 0.14 }); if (Math.random() < 0.3 + 0.4 * a) k.nz({ f: [['bandpass', k.vr(3200, 0.35), 9]], g: 0.5, a: 0.001, d: 0.03 }); },
    spark: (k, a) => { k.tn({ type: 'sawtooth', f0: k.vr(100, 0.02), f1: 100, g: 0.05 + 0.05 * a, a: 0.02, d: 0.12 }); if (Math.random() < 0.4 + 0.5 * a) k.nz({ f: [['highpass', k.vr(2400, 0.3), 1]], g: 0.35, a: 0.001, d: 0.018 }); },
    stone: (k, a) => k.nz({ buf: 'brown', f: [['bandpass', k.vr(180 + 90 * a, 0.25), 1.6]], g: 0.6 + 0.6 * a, a: 0.03, d: 0.16 }),
    steel: (k, a) => { if (Math.random() < 0.5) k.nz({ f: [['bandpass', k.vr(1500 + 700 * a, 0.12), 14]], g: 0.35 + 0.2 * a, a: 0.02, d: 0.1 }); },
    dark: (k, a) => { k.nz({ buf: 'brown', f: [['bandpass', k.vr(120 + 40 * a, 0.1), 2.5]], g: 0.9 + 0.5 * a, a: 0.07, d: 0.2 }); k.tn({ f0: k.vr(62, 0.03), f1: 58, g: 0.12 + 0.1 * a, a: 0.06, d: 0.2 }); },
    holy: (k, a) => { k.tn({ f0: k.vr(392, 0.004), f1: 392, g: 0.025 + 0.025 * a, a: 0.08, d: 0.2 }); k.tn({ f0: k.vr(588, 0.004), f1: 588, g: 0.012 + 0.02 * a, a: 0.08, d: 0.2 }); },
  };
  const SND = {
    t: 0,
    take(s) { G.sfx.mech('grab', 0, 0.5); SND.t = 0; },
    step(s, lv) {
      if (lv > 3) return G.sfx.make(null, 0.75, 0.7, (k) => {
        k.nz({ buf: 'brown', f: [['lowpass', 190, 0.9]], g: 1.7, a: 0.002, d: 0.26 });
        k.tn({ f0: 96, f1: 38, g: 0.62, a: 0.002, d: 0.34 }); k.tn({ type: 'triangle', f0: 61, f1: 33, g: 0.3, a: 0.004, d: 0.42 });
        k.nz({ f: [['bandpass', 1050, 4]], g: 0.34, a: 0.001, d: 0.05 }); k.nz({ t: k.t + 0.05, f: [['bandpass', 620, 3]], g: 0.2, a: 0.004, d: 0.12 });
      }, 0.1);
      G.sfx.make(null, 0.5, 0.55, (k) => {
        k.nz({ buf: 'brown', f: [['lowpass', lv === 3 ? 260 : 420, 0.8]], g: 1.1, a: 0.002, d: lv === 3 ? 0.16 : 0.09 });
        k.tn({ f0: lv === 3 ? 118 : 160, f1: lv === 3 ? 62 : 96, g: 0.45, a: 0.002, d: lv === 3 ? 0.2 : 0.1 });
        k.nz({ f: [['bandpass', lv === 3 ? 1500 : 2100, 5]], g: 0.28, a: 0.001, d: 0.035 });
      }, 0.1);
    },
    tick(s, dt) {
      if (s.kind !== 'charge') return;
      SND.t -= dt; if (SND.t > 0) return;
      SND.t = 0.1;
      const fn = typeof s.T.loop === 'function' ? s.T.loop : LOOP[s.T.loop || 'air'], a = (s.p || 0) + 0.35 * (s.q || 0);
      G.sfx.make(null, 0.3, 0.2 + 0.35 * a, (k) => fn(k, a), 0.1);
    },
    stop() { SND.t = 0; },
  };

  // ---------------- what is shown on the floor ----------------
  // Lines laid on the ground (each point set on the floor under it, so a ring goes over steps and down slopes), a soft band inside
  // them, small rings, and a ghost of the thing where it has one. Pale bone where it can go, red with a cross where it cannot. Unlit
  // see-through ribbons in one mesh, drawn once more, faint, where something stands before them: nothing is made while it is moved. Only
  // you see it
  const COL = { ok: [1.55, 1.28, 0.78], bad: [1.7, 0.42, 0.28] };
  const NV = 3600, LW = 0.09, FADE = 1.0, LIFT = 0.055;
  let shown = null;
  const mat = () => (SC._mat = SC._mat || new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  const matB = () => (SC._matB = SC._matB || new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth, side: THREE.DoubleSide, toneMapped: false, opacity: 0.22 }));
  SC.ghostMat = (bad) => { const k = bad ? '_gb' : '_gm'; return (SC[k] = SC[k] || new THREE.MeshBasicMaterial({ color: bad ? 0xb0483a : 0xcdb98c, transparent: true, opacity: 0.3, depthWrite: false })); };
  function build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NV * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NV * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.Mesh(g, mat()), mb = new THREE.Mesh(g, matB()); m.name = 'castShown'; m.add(mb);
    for (const o of [m, mb]) { o.frustumCulled = false; o.renderOrder = 5; o.castShadow = o.receiveShadow = false; o.raycast = () => {}; }
    shown = { m, g, p: g.attributes.position.array, c: g.attributes.color.array, n: 0, ghost: null, key: '' };
  }
  const _q = [0, 0, 0, 0, 0, 0];
  function vert(x, y, z, col, a) {
    const s = shown, i = s.n; if (i >= NV) return; s.n++;
    s.p[i * 3] = x; s.p[i * 3 + 1] = y; s.p[i * 3 + 2] = z; s.c[i * 4] = col[0]; s.c[i * 4 + 1] = col[1]; s.c[i * 4 + 2] = col[2]; s.c[i * 4 + 3] = a;
  }
  // a quad between two points of a line: from off0 to off1 to the side of it (n: the way in), a0 to a1 seen
  function strip(a, b, na, nb, o0, o1, col, a0, a1) {
    _q[0] = a.x + na.x * o0; _q[1] = a.z + na.z * o0; const ax1 = a.x + na.x * o1, az1 = a.z + na.z * o1, bx0 = b.x + nb.x * o0, bz0 = b.z + nb.z * o0, bx1 = b.x + nb.x * o1, bz1 = b.z + nb.z * o1;
    vert(_q[0], a.y, _q[1], col, a0); vert(bx0, b.y, bz0, col, a0); vert(ax1, a.y, az1, col, a1);
    vert(ax1, a.y, az1, col, a1); vert(bx0, b.y, bz0, col, a0); vert(bx1, b.y, bz1, col, a1);
  }
  // (from the height of the point before it: up a step or a slope, not onto a tombstone in its way)
  const floorAt = (x, y, z) => { const f = G.world.floorBelow(x, y + 0.5, z); return f > -50 && f > y - 3 ? f : y; };
  // a line: pts [[x, z], ...] (or [x, z, the floor there]), y (the floor it is about), closed, fade: how far in it is filled (m; a closed one inwards whichever way round it goes, an open one to the left of its way)
  function drawLoop(L, col, k) {
    const pts = L.pts, n = pts.length, R = [], cl = !!L.closed;
    let h = L.y; for (let i = 0; i < n; i++) { h = pts[i][2] === undefined ? floorAt(pts[i][0], h, pts[i][1]) : pts[i][2]; R.push({ x: pts[i][0], z: pts[i][1], y: h + LIFT }); }
    let inw = 1; if (cl) { let ar = 0; for (let i = 0; i < n; i++) { const a = R[i], b = R[(i + 1) % n]; ar += a.x * b.z - b.x * a.z; } if (ar < 0) inw = -1; }
    const N = R.map((q, i) => { const a = R[cl ? (i + n - 1) % n : Math.max(0, i - 1)], b = R[cl ? (i + 1) % n : Math.min(n - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return { x: -dz / l * inw, z: dx / l * inw }; });
    const w = (L.w || LW) / 2, fd = L.fade === undefined ? FADE : L.fade;
    for (let i = 0; i < (cl ? n : n - 1); i++) {
      const j = (i + 1) % n; if (L.dash && i % 2) continue;
      strip(R[i], R[j], N[i], N[j], -w, w, col, 0.9 * k, 0.9 * k);
      if (fd) strip(R[i], R[j], N[i], N[j], w, w + fd, col, 0.22 * k, (L.fill || 0) * k);
    }
  }
  SC.ringPts = (x, z, r, n) => { n = n || Math.max(20, Math.min(72, Math.round(r * 9))); const o = []; for (let i = 0; i < n; i++) { const a = -i / n * Math.PI * 2; o.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); } return o; };
  // a circle of r round c (c on the floor)
  SC.ringAt = (c, r) => ({ ok: true, at: c, r, loops: [{ pts: SC.ringPts(c.x, c.z, r), y: c.y, closed: true, fade: Math.min(FADE, r * 0.4) }] });
  // A ring of r round c that is left on the floor (how far a decoy draws: combat.js), laid once. set(k): how plainly it is seen, 0..1. free: it
  // is gone (its materials are kept for the next one: nothing is compiled again)
  const LAID = [0.7, 0.95, 1.35], spare = [];
  SC.laidRing = function (c, r) {
    const n = Math.max(48, Math.min(120, Math.round(r * 5))), keep = shown, b = shown = { p: new Float32Array(n * 36), c: new Float32Array(n * 48), n: 0 };
    try { drawLoop({ pts: SC.ringPts(c.x, c.z, r, n), y: c.y, closed: true, w: 0.08, fade: 0.45 }, LAID, 1); } finally { shown = keep; }
    const g = new THREE.BufferGeometry(), M = spare.pop() || [mat().clone(), matB().clone()];
    g.setAttribute('position', new THREE.BufferAttribute(b.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(b.c, 4));
    const m = new THREE.Mesh(g, M[0]), mb = new THREE.Mesh(g, M[1]); m.name = 'laidRing'; m.add(mb); m.visible = false;
    for (const o of [m, mb]) { o.renderOrder = 5; o.castShadow = o.receiveShadow = false; o.raycast = () => {}; }
    G.scene.add(m);
    let gone = false;
    return {
      m,
      set(k) { m.visible = k > 0.01; M[0].opacity = k; M[1].opacity = k * 0.25; },
      free() { if (gone) return; gone = true; if (m.parent) m.parent.remove(m); g.dispose(); spare.push(M); },
    };
  };
  // a band from c along f (level), len long, w wide
  SC.bandAt = function (c, f, len, w) {
    const s = { x: -f.z, z: f.x }, pt = (l, k) => [c.x + f.x * l + s.x * k, c.z + f.z * l + s.z * k], o = [], n = Math.max(2, Math.ceil(len / 0.8)), m = Math.max(2, Math.ceil(w / 0.8)), h = w / 2;
    // (the floor under both its long sides is followed from where you stand: taken round the loop, the far side came back up a drop or a
    // steep slope under the ground, and half of the band was gone. Three looks to a point: up a steep slope too)
    const side = (k) => { const r = []; let y = c.y; for (let i = 0; i <= n * 3; i++) { const q = pt(len * i / (n * 3), k); y = floorAt(q[0], y, q[1]); if (i % 3 === 0) r.push([q[0], q[1], y]); } return r; }, A0 = side(-h), B0 = side(h);
    for (let i = 0; i < n; i++) o.push(A0[i]);
    for (let i = 0; i < m; i++) o.push(i ? pt(len, -h + w * i / m) : A0[n]);
    for (let i = 0; i < n; i++) o.push(B0[n - i]);
    for (let i = 0; i < m; i++) o.push(i ? pt(0, h - w * i / m) : B0[0]);
    // (a narrow one is filled to its middle)
    return { ok: true, at: c, loops: [{ pts: o, y: c.y, closed: true, fade: Math.min(FADE * 1.5, w / 2 - LW / 2), fill: w < FADE * 3 ? 0.07 : 0 }] };
  };
  // where the skill's own aim falls on the floor now (as its cast asks: abilities.js A.aim), and whether there is a floor there
  SC.aimAt = function (range) { const a = A.aim(range); return { p: a.floorPt.clone(), ok: G.world.floorBelow(a.floorPt.x, a.floorPt.y + 0.3, a.floorPt.z) > -50, a }; };
  // a spot at most reach m off along the floor (your own feet when you look down at them)
  SC.nearAt = function (reach) {
    const p = P(), a = A.aim(reach + 4), to = a.floorPt.clone().sub(p.pos); to.y = 0; const l = to.length();
    const c = l > reach ? p.pos.clone().addScaledVector(to.divideScalar(l), reach) : a.floorPt.clone(), f = G.world.floorBelow(c.x, Math.max(c.y, p.pos.y) + 1.2, c.z);
    if (f > -50) c.y = f;
    return { p: c, ok: f > -50 && G.world.los(p.chestPos(), c.clone().setY(c.y + 0.6)) };
  };
  function show(sp, s) {
    if (!sp) return hideShown();
    if (!shown) build();
    const o = shown, col = sp.ok === false ? COL.bad : COL.ok, k = 0.86 + 0.14 * Math.sin(G.game.time * 4.2);
    if (o.m.parent !== G.scene) G.scene.add(o.m);
    o.n = 0;
    for (const L of sp.loops || []) drawLoop(L, col, (L.k === undefined ? 1 : L.k) * k);
    if (s && s.pts && s.pts.length) ptsShown(s, sp, k);
    const y0 = sp.at ? sp.at.y : P().pos.y;
    for (const m of sp.marks || []) drawLoop({ pts: SC.ringPts(m[0], m[1], m[2] || 0.35, 14), y: m[3] === undefined ? y0 : m[3], closed: true, fade: 0, w: 0.06 }, col, k);
    if (sp.at && sp.r && !sp.noCross) { const c = sp.at, e = Math.min(0.45, sp.r * 0.2); drawLoop({ pts: [[c.x - e, c.z], [c.x + e, c.z]], y: c.y, fade: 0, w: 0.06 }, col, k); drawLoop({ pts: [[c.x, c.z - e], [c.x, c.z + e]], y: c.y, fade: 0, w: 0.06 }, col, k); }
    if (sp.ok === false && sp.at) { const c = sp.at, e = Math.min(1.2, (sp.r || 1) * 0.6); drawLoop({ pts: [[c.x - e, c.z - e], [c.x + e, c.z + e]], y: c.y, fade: 0, w: 0.12 }, col, 1); drawLoop({ pts: [[c.x - e, c.z + e], [c.x + e, c.z - e]], y: c.y, fade: 0, w: 0.12 }, col, 1); }
    o.g.setDrawRange(0, o.n); o.g.attributes.position.needsUpdate = true; o.g.attributes.color.needsUpdate = true;
    o.m.visible = true;
    const mk = s && s.T.ghost;
    if (mk) {
      if (!s.gh) { s.gh = s.T._gh = (!s.T.fresh && s.T._gh) || mk(); }
      if (s.gh.parent !== G.scene) G.scene.add(s.gh);
      const at = sp.ghost || sp.at; s.gh.position.set(at.x, at.y, at.z); s.gh.rotation.set(0, sp.yaw === undefined ? P().yaw : sp.yaw, 0); s.gh.visible = true;
      if (o.ghost !== s.gh || o.bad !== (sp.ok === false)) { o.bad = sp.ok === false; const M = SC.ghostMat(o.bad); s.gh.traverse((x) => { if (x.isMesh) x.material = M; }); }
      o.ghost = s.gh;
    }
  }
  function hideShown() { if (!shown) return; shown.m.visible = false; if (shown.ghost) { shown.ghost.visible = false; if (shown.ghost.parent) shown.ghost.parent.remove(shown.ghost); shown.ghost = null; } }
  // (a sample of each of its materials, made with the area's shaders: warmup.js lateKit)
  SC.kitObj = function () {
    const g = new THREE.Group(), q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12), 4));
    for (const M of [mat(), matB()]) { const a = new THREE.Mesh(q, M); a.frustumCulled = false; g.add(a); }
    const b = new THREE.Mesh((G.Props && G.Props.PG && G.Props.PG.box) || new THREE.BoxGeometry(1, 1, 1), SC.ghostMat(false)); b.frustumCulled = false; g.add(b);
    return g;
  };
})();
