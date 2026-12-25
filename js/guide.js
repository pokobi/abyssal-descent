'use strict';
// The guide (手引き): no area of its own. One card (guidecard.js draws it) for all of it:
//  - In the hall of descent (lobby.js), the first time in, goals come one at a time, each done by doing it (look, move, the screen's
//    class bench and its screen, the screen's parts, the firing range, shooting, the melee weapon, the skills, the throwables, the rope, the
//    bag, the lift). A goal has a line for
//    each thing to do, with its key drawn, and a mark lands on each one done; all done, the card lights and the next comes. Where a goal
//    is a place, a ring and a pillar of light stand there and a mark on the screen gives the distance (an arrow at the edge when it is out
//    of view). The stations and the row at the top right get a short note the first time they are come near. A goal can be skipped
//    (Backspace held; the card's buttons with Alt's pointer or on a phone), the whole guide stopped; leaving on the lift ends it.
//  - The first run's first area: hints for the fight, one at a time, as things happen (the foe, shooting, reloading, the red circles, the
//    skills, the flask, the foes left, the clear, the gates). Each goes once done or after a few seconds. That goes on straight from the
//    hall's guide (down the lift), and comes in a first run without it too.
//  - Some of it stops time (CFG.pauseKinds: what is about where to look - the HP, the flask, the skills, the ammo, the task, a foe and
//    its bar, a red circle, the gates): the world stands, all is dimmed but that one thing (the spotlight), and a key or a tap goes on.
//    The practice of a control never stops time. In the first area at most CFG.holdsArea1 stops; past that they come as hints.
//  - A phone's own practice of its buttons (TOUCH), once, for a save whose hall guide is long over: a skill flicked, held to gather it or to
//    aim it, put away. A new player gets the same in the hall's goals; the station has it again.
//  - Later, a short note the first time something is met (a chest, a merchant, a guardian...): it fades by itself, nothing stops.
//  - Alone only (CFG.soloOnly): with others in the game nothing of it shows, and while it runs the door is shut to those who would
//    join (the shared game asks GD.closed; it tells this page it is shared through GD.together - nothing here knows that game).
//  - The setting askTutorial ("show the guide"): off, nothing shows. A save with runs in it starts none of it by itself; the hall's
//    手引き station starts all of it again (GD.restart).
(function () {
  const GD = (G.Guide = {});
  // the objective's hand-off kept from the old training: an objective marked `tutorial` is run by G.Tutorial.update in place of the
  // game's own (game.js updateObjective; a page that takes its objective from elsewhere puts its own update here)
  G.Tutorial = { active: false, update() {} };
  // ---------------- what can be set: in one place ----------------
  const CFG = (GD.CFG = {
    soloOnly: true,             // the guide only alone (a shared game: hidden, and the door shut while it runs)
    // what stops time while it is shown (false: shown as a hint while the game goes on)
    pauseKinds: { hud: true, objective: true, foe: true, tele: true, lowhp: true, gate: true },
    holdsArea1: 4,              // stops at most in the first run's first area
    hint: { min: 4, perChar: 0.09, max: 10 },  // seconds a hint stays when not done
    pageSoft: 3.5,              // seconds a page stays when time cannot stand (a shared game, a test page)
    note: { min: 4, perChar: 0.07 },
    skipHold: 0.8,              // seconds Backspace is held to skip a goal
    // the stop on a foe: only once one is clearly on the screen - this near (m), its middle this far in (0..1 from the middle to the
    // edge), drawn this tall (a share of the screen's height: not too far, not so near it fills the view), its bar shown
    foe: { range: 24, view: 0.6, minH: 0.09, maxH: 0.4 },
  });
  const U = G.U, I = G.input;
  const GM = () => G.game, P = () => G.player, C = () => G.GuideCard;
  const $ = (id) => document.getElementById(id);
  const phone = () => document.documentElement.classList.contains('m');
  const pc = (a, b) => (phone() ? b : a);
  const k = (s) => C().k(s);
  // (a phone: the button itself as it is drawn on the screen, not its name - guidecard.js GC.btn)
  const K = (a) => (phone() ? C().btn(a) : k(G.K(a)));
  const CLICK = () => pc(C().mouse('l'), C().btn('fire'));
  const RCLICK = () => pc(C().mouse('r'), C().btn('ads'));
  // (what a thing taught is on the screen: a phone has its own - mobile.js G.mEl)
  const at = (a, el) => (phone() && G.mEl ? G.mEl(a) : el);
  // (a page that is a test's - tests/coop/cdp.js marks it: time never stands and the door stays open, as the other tests expect)
  const soft = () => !!window.ABYSS_GUIDE_SOFT;
  // the shared game says when others are in it (js/coop/core.js puts its own here)
  GD.together = () => false;
  const alone = () => !(CFG.soloOnly && GD.together());

  // ---------------- what is kept ----------------
  // save.data.guide = { hall: { done: [step ids], end: bool }, seen: { id: 1 }, quiet: bool (a save from before: notes not shown),
  //   fight: bool (the first area's hints over), touch: { done: [step ids], end: bool, told: bool } (the phone's practice) }
  const SAVE = () => {
    const d = G.save.data;
    if (!d.guide || typeof d.guide !== 'object') {
      // a save that has been played (runs, a run kept, the old question asked): nothing starts by itself
      const r = d.records || {}, S = d.settings || {};
      const old = (r.runs | 0) > 0 || !!S.lobbyAsked || (r.bestArea | 0) > 0;
      d.guide = { hall: { done: [], end: old }, seen: {}, quiet: old, fight: old };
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
  GD.on = () => !!(G.save && G.save.data && G.save.data.settings && G.save.data.settings.askTutorial !== false);
  const write = () => { try { G.save.write(); } catch (e) { /* ignore */ } };

  // ---------------- the hall's goals ----------------
  // each: id, title, at (a station's id: lift, range...), parts [{ k: the keys drawn, a: what to do, ok(s), need() }], sub: one more
  // line, pages: shown with time standing (instead of parts). s: the goal's own trackers (begin)
  const WASD = () => ['forward', 'left', 'back', 'right'].map((b) => G.K(b)).join('');
  const skillSlots = () => (P().skills || []).slice(1).filter(Boolean);
  const ultSlot = () => (P().skills || [])[0] || null;
  const multiSlot = () => ['g', 'c1'].find((sl) => { try { return P().slotCells(sl).filter((id) => id && (sl !== 'g' || G.abilities.grenHave(id) > 0)).length > 1; } catch (e) { return false; } }) || null;
  const SLOTKEY = { g: 'grenade', c1: 'item1' };
  const gunNow = () => (P().meleeMode ? 'm' : P().weapon);
  // the skill slots in use (not the ultimate's), drawn as their keys (a phone: their buttons)
  const skillKs = () => { const out = []; (P().skills || []).forEach((s, i) => { if (i > 0 && s) out.push(K('skill' + (i + 1))); }); return (out.length ? out : [K('skill2')]).join(''); };
  const flaskPct = () => Math.round(((G.Flask && G.Flask.FRAC) || 0.4) * 100);
  // the screen's parts, one page each (the hall's goal 画面の見方): what is not on the screen is passed over
  const abShown = () => (G.ui.abEls || []).filter((e) => e && e.isConnected && !e.classList.contains('empty') && e.getClientRects().length);
  const HUD_PAGES = () => [
    { title: 'HP', lines: [{ a: '0になると倒れる' }], at: () => ({ el: $('hp-wrap') || $('hud-bl') }) },
    { title: '薬瓶', lines: [{ k: K('flask'), a: `HPを${flaskPct()}%回復` }], sub: `${G.Flask ? G.Flask.max() : 3}回まで　守護者を倒すと補充`, at: () => ({ el: G.ui.flEl }) },
    { title: 'スキル', lines: [{ k: skillKs(), a: pc('スキル', 'はじいてスキル') }, { k: K('skill1'), a: pc('アルティメット', '上へはじいてアルティメット') }], sub: '暗い間はクールタイム', at: () => ({ el: at('skill1', abShown()) }) },
    { title: pc('残弾と弾薬', '残弾'), lines: [{ k: K('reload'), a: 'リロード' }], sub: '空になると自動でリロード', at: () => ({ el: phone() ? [at('fire'), at('reload')].filter(Boolean) : $('weapon-info') }) },
    ...(phone() ? [{ title: '武器', lines: [{ k: K('gun'), a: 'タップで持ち替え' }], at: () => ({ el: at('gun') }) }] : []),
    { title: '目標', lines: [{ a: 'ランではここに達成条件' }, { a: '達成すると奥の門が開く' }], at: () => ({ el: $('objective') }) },
  ];
  // a skill gathered, one set down on a spot: the first there is of each (skillcast.js); held - on a phone the finger stays down - and put away
  const ofKind = (kd) => (P().skills || []).findIndex((s) => s && G.SkillCast && G.SkillCast.kind(s.id) === kd);
  const hasGren = () => (P().slotCells ? P().slotCells('g') : []).some((id) => id && G.abilities.grenHave(id) > 0);
  // (a phone: the first skill there is, and which way its button is flicked for it)
  const firstI = () => Math.max(1, (P().skills || []).findIndex((s, i) => i > 0 && s)), firstK = () => K('skill' + (firstI() + 1));
  const firstA = () => ['上へはじいて', '左へはじいて', '下へはじいて', '右へはじいて', 'タップで'][firstI()] + 'スキル';
  const HOLD = [
    { k: () => K('skill' + (ofKind('charge') + 1)), a: () => '押し続けてためる　離すと発動', ok: (s) => s.gath, need: () => ofKind('charge') >= 0 },
    { k: () => pc(`${K('skill' + (ofKind('place') + 1))}${CLICK()}`, K('skill' + (ofKind('place') + 1))), a: () => pc('場所を狙って発動', '押し続けて場所を狙う　離すと発動'), ok: (s) => s.spot, need: () => ofKind('place') >= 0 },
  ];
  const HOLDG = { k: () => K('grenade'), a: () => '押し続けて狙う　離すと投げる', ok: (s) => s.thrown, need: hasGren };
  const OFF = [{ k: () => pc(RCLICK(), C().btn('off')), a: () => pc('ためる・狙う間に押して解除', '押し続けたまま運んで離すと解除'), ok: (s) => s.off, need: () => ofKind('charge') >= 0 || ofKind('place') >= 0 || (phone() && hasGren()) }];
  const HALL = [
    { id: 'look', title: '見回す・移動',
      parts: [
        { k: () => pc(C().mouse(''), k('右側をドラッグ')), a: () => '見回す', ok: (s) => s.turn > 1.4 },
        { k: () => pc(k(WASD()), k('左のスティック')), a: () => '移動', ok: (s) => s.dist > 5 },
      ] },
    { id: 'move', title: 'スプリント・ジャンプ・しゃがみ',
      parts: [
        { k: () => (G.save.data.settings.autoSprint ? '' : K('sprint')), a: () => (G.save.data.settings.autoSprint ? '前進し続けるとスプリント' : 'スプリント'), ok: (s) => s.runT > 0.5 },
        { k: () => K('jump'), a: () => 'ジャンプ', ok: (s) => s.jumps > 0 },
        { k: () => K('crouch'), a: () => 'しゃがみ', ok: (s) => s.crouch },
      ],
      sub: () => 'スプリント中にしゃがみでスライディング' },
    // (the bench: walked to and its screen opened; the screen's parts then taught on the card lent into it - the tour below. Done once
    // the screen is closed, the class changed or not)
    { id: 'class', title: 'クラスの変更', at: 'armory',
      parts: [
        { k: () => '', a: () => 'クラス選びの台へ行く', ok: (s) => !!s.bench || !!s.used.armory },
        { k: () => pc(K('interact'), ''), a: () => pc('クラス画面を開く', 'タップでクラス画面を開く'), ok: (s) => !!s.used.armory },
      ] },
    { id: 'hud', title: '画面の見方', pages: HUD_PAGES, kind: 'hud' },
    { id: 'range', title: '試し撃ちの場へ', at: 'range',
      parts: [{ k: () => '', a: () => '東の試し撃ちの場へ行く', ok: () => inRange() }] },
    { id: 'shoot', title: '撃つ・構える・リロード', at: 'range',
      parts: [
        { k: () => CLICK(), a: () => '的を撃つ', ok: (s) => s.hit },
        { k: () => RCLICK(), a: () => pc('押し続けて構える', '構える'), ok: (s) => s.ads },
        { k: () => K('reload'), a: () => 'リロード', ok: (s) => s.rl },
      ],
      sub: () => '頭に当てると大ダメージ' },
    { id: 'melee', title: '武器の切り替え・近接武器',
      parts: [
        { k: () => pc(`${K('w1')}${K('w2')}`, K('gun')), a: () => pc('銃の切り替え', 'タップで銃を持ち替え'), ok: (s) => s.swap, need: () => (G.weapons.gunSlots ? G.weapons.gunSlots().filter(Boolean).length : 2) > 1 },
        { k: () => `${pc(K('w3'), K('gun'))}${CLICK()}`, a: () => pc('近接武器で攻撃', '近接武器に持ち替えて攻撃'), ok: (s) => s.mhit },
        { k: () => K('reload'), a: () => '近接武器で押し続けて防御', ok: (s) => s.guard },
      ],
      sub: () => pc(`${C().mouse('r')} 重撃　${C().mouse('w')} 切り替え`, `${K('ads')} 重撃`) },
    { id: 'skill', title: 'スキルとアルティメット',
      parts: [
        { k: () => pc(skillKs(), firstK()), a: () => pc('スキル', firstA()), ok: (s) => s.sk, need: () => skillSlots().length > 0 },
        { k: () => K('skill1'), a: () => pc('アルティメット', '上へはじいてアルティメット'), ok: (s) => s.ult, need: () => !!ultSlot() },
      ],
      sub: () => pc('手に持つ型のアルティメットは再入力で解除', '指を置くと向きが出る') },
    { id: 'hold', title: 'ためる・狙う・解除', parts: HOLD.concat(OFF), need: () => HOLD.concat(OFF).some((q) => q.need()) },
    { id: 'items', title: '投擲物と消耗品',
      parts: [
        { k: () => pc(`${K('grenade')}${CLICK()}`, K('grenade')), a: () => pc('投擲物を構えて投げる', '押し続けて狙う　離すと投げる'), ok: (s) => s.thrown },
        { k: () => K(SLOTKEY[multiSlot()] || 'grenade'), a: () => pc('長押しで種類を選択', multiSlot() === 'g' ? '上へはじいて種類を変更' : '長押しで種類を選択'), ok: (s) => s.wheel || s.kindSw, need: () => !!multiSlot() },
      ],
      sub: () => `${K('flask')} 薬瓶` + (phone() && !(G.mEl && G.mEl('item1')) ? '' : `　${K('item1')} 消耗品`) },
    { id: 'rope', title: 'グラップルとパイルドライバー',
      parts: [
        { k: () => K('grapple'), a: () => '長押しで壁や天井へグラップル', ok: (s) => s.grap },
        { k: () => K('crouch'), a: () => '高い空中でパイルドライバー', ok: (s) => s.pile },
      ],
      sub: () => `グラップル中に ${K('jump')} 大ジャンプ` },
    { id: 'bag', title: 'インベントリ',
      parts: [
        { k: () => K('status'), a: () => 'インベントリを開く', ok: (s) => s.open },
        { k: () => '', a: () => 'アイテムを動かす・⇅ 整理で並べ替える', ok: (s) => s.arranged },
      ],
      sub: () => pc(`${k('R')} 回転　${C().mouse('r')} メニュー　開いている間も時間は進む`, '長押しでメニュー　開いている間も時間は進む') },
    { id: 'lift', title: '出発', at: 'lift',
      parts: [{ k: () => '', a: () => '昇降機に乗って降下', ok: () => false }],
      sub: () => '難易度は難易度の碑で変更' },
  ];
  GD.HALL = HALL;
  // the phone's practice of its own buttons, for one who knows the game
  const TOUCH = [
    { id: 't_flick', title: 'スキルははじいて発動',
      parts: [
        { k: () => firstK(), a: () => firstA(), ok: (s) => s.sk, need: () => skillSlots().length > 0 },
        { k: () => K('skill1'), a: () => '上へはじいてアルティメット', ok: (s) => s.ult, need: () => !!ultSlot() },
      ],
      sub: () => '指を置くと向きが出る' },
    { id: 't_hold', title: 'ためる・狙う', parts: HOLD.concat(HOLDG), need: () => HOLD.concat(HOLDG).some((q) => q.need()) },
    { id: 't_off', title: '解除', parts: OFF, need: () => OFF[0].need(),
      sub: () => `${K('gun')} タップで持ち替え　${K('flask')} HPの表示をタップで薬瓶` },
  ];
  GD.TOUCH = TOUCH;
  // a station used (lobby.js L.prompt / L.open tell it): kept on the step that is up
  GD.used = function (id) { if (st) (st.used || (st.used = {}))[id] = true; if (id === 'armory') tourStart(); };
  const inRange = () => { const L = G.Lobby; if (!L || !L.LAYOUT) return false; return P().pos.x - L.LAYOUT.origin.x > L.LAYOUT.hall.x1 + 0.3; };

  // ---------------- the hall's run of goals ----------------
  let st = null, cur = -1, doneT = 0, holdT = 0;
  // (which goals: the hall's, or, those long over, the phone's practice once)
  let Q = HALL;
  const touchDue = () => phone() && SAVE().hall.end && !SAVE().touch.end;
  const book = () => (Q === TOUCH ? SAVE().touch : SAVE().hall);
  const closeBook = () => { const g = SAVE(); g.hall.end = true; if (phone()) g.touch.end = true; write(); };
  const hallOn = () => GD.on() && (!SAVE().hall.end || touchDue()) && !!G.Lobby && G.Lobby.active;
  const wanted = (s) => !s.need || s.need();
  const nextIdx = () => { const d = book().done; return Q.findIndex((s) => !d.includes(s.id) && wanted(s)); };
  const stepN = () => `${Q.filter((s, i) => i <= cur && (i === cur || wanted(s))).length} / ${Q.filter((s, i) => i === cur || wanted(s)).length}`;
  GD.hallActive = () => cur >= 0 && hallOn();
  GD.state = () => ({ step: cur >= 0 ? Q[cur].id : null, idx: cur, n: Q.length, s: st, done: book().done.slice(), end: !!book().end,
    hold: hold ? { id: hold.id, i: hold.i, n: hold.pages.length, stop: !!hold.stop } : null, hint: hintNow ? hintNow.id : null, fight: !SAVE().fight,
    tour: tour ? { i: tour.i, n: CLS_PAGES.length } : null });
  function begin(i) {
    cur = i; doneT = 0; holdT = 0;
    const p = P();
    st = { turn: 0, dist: 0, runT: 0, jumps: 0, yaw: p.yaw, pitch: p.pitch, pos: p.pos.clone(), gr: p.grounded, w0: gunNow(), g0: p.grenadeSel, off0: offs(), acts0: G.Inv ? G.Inv.acts || 0 : 0, used: {}, t0: GM().time };
    if (i >= 0) { const sk = skillSlots(); st.sk0 = sk.map((s) => [s.cd || 0, s.charges]); }
    render(true);
  }
  function finish(id, skipped) {
    if (tour) endTour();
    const b = book();
    if (!b.done.includes(id)) b.done.push(id);
    write();
    if (!skipped) { G.sfx.ui('level'); } else G.sfx.ui('click');
    if (hold && hold.step) endHold();
    const n = nextIdx();
    if (n < 0) { closeBook(); stopHall(); return; }
    begin(n);
  }
  function stopHall() { endTour(); if (hold && hold.step) endHold(); cur = -1; st = null; render(); C().mark(null); }
  GD.skip = function () { if (cur < 0) return; finish(Q[cur].id, true); };
  GD.quit = function () { closeBook(); G.sfx.ui('click'); stopHall(); };
  // from the start again: the hall's goals, the first area's hints and the first run's notes
  GD.restart = function () {
    const g = SAVE(); g.hall = { done: [], end: false }; g.seen = {}; g.quiet = false; g.fight = false; left = null;
    G.save.data.settings.askTutorial = true; write();
    notes.length = 0; noteNow = null; hintNow = null; holdsN = 0;
    if (hold) endHold();
    cur = -1; st = null; Q = HALL;
    if (G.Lobby && G.Lobby.active && alone()) begin(Math.max(0, nextIdx()));
  };
  // the phone's practice again
  GD.practice = function () {
    if (cur >= 0) GD.quit();
    const g = SAVE(); g.hall.end = true; g.touch = { done: [], end: false }; G.save.data.settings.askTutorial = true; write();
  };
  // how often something in the hand has been put away unused (skillcast.js, grenhold.js)
  const offs = () => ((G.SkillCast && G.SkillCast.offN) || 0) + ((G.GrenHold && G.GrenHold.offN) || 0);
  // the trackers of the step that is up
  function track(dt) {
    const p = P(), s = st;
    let dy = p.yaw - s.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    s.turn += Math.abs(dy) + Math.abs(p.pitch - s.pitch); s.yaw = p.yaw; s.pitch = p.pitch;
    const d = Math.hypot(p.pos.x - s.pos.x, p.pos.z - s.pos.z); if (d < 2) s.dist += d; s.pos.copy(p.pos);
    if (p.sprinting) s.runT += dt;
    if (s.gr && !p.grounded && p.vel.y > 2) s.jumps++;
    s.gr = p.grounded;
    if (p.crouching || p.sliding) s.crouch = true;
    const L = G.Lobby;
    if (L && L.dummies && L.dummies().some((t) => t.log && t.log.length)) s.hit = true;
    if (G.weapons.adsT > 0.9 && !p.meleeMode) s.ads = true;
    if (!p.meleeMode && (I.hit('reload') || (p.weapon && p.weapon.reloading))) s.rl = true;
    const g = gunNow(); if (g !== 'm' && s.w0 !== 'm' && g !== s.w0) s.swap = true; if (g !== 'm') s.w0 = g;
    const ms = G.weapons.ms;
    if (p.meleeMode && ms && (ms.ph === 'light' || ms.ph === 'hwind' || ms.ph === 'hrec')) s.mhit = true;
    if (G.weapons.guarding && G.weapons.guarding()) s.guard = true;
    const sk = skillSlots(); sk.forEach((x, i) => { const o = s.sk0[i]; if ((x.cd || 0) > ((o && o[0]) || 0) + 0.01 || (o && x.charges < o[1])) s.sk = true; });
    s.sk0 = sk.map((x) => [x.cd || 0, x.charges]);
    const u = ultSlot(); if (u && (u.cd || 0) > 0.05) s.ult = true;
    if (G.abilities.flareHeld && G.abilities.flareHeld()) s.ult = true;
    // (one in the hand: gathered a step, or its place looked for a moment, and set off)
    const now = G.SkillCast && G.SkillCast.active() ? G.SkillCast.now() : null;
    if (now) s.held = { k: now.kind, up: now.kind === 'charge' ? now.lv > 1 || now.t > 0.6 : now.t > 0.4, n: offs() };
    else if (s.held) { if (s.held.up && offs() === s.held.n) s[s.held.k === 'charge' ? 'gath' : 'spot'] = true; s.held = null; }
    if (offs() > s.off0) s.off = true;
    if (p.grenadeSel !== s.g0) s.kindSw = true;
    if (G.abilities.wheelOpen && G.abilities.wheelOpen()) s.wheel = true;
    if (p.grapple && p.grapple.state === 'attached') s.grap = true;
    if (p.pileState) s.pile = true;
    const id = Q[cur] ? Q[cur].id : '';
    if (id === 'class' && stationNear('armory', 3.5)) s.bench = true;
    if ((G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen()) || (G.ui.statusOpen && G.ui.statusOpen())) s.open = true;
    if (s.open && G.Inv && (G.Inv.acts || 0) > s.acts0) s.arranged = true;
    // (the rope's goal: the rope and the drive come back at once, to be tried again)
    if (id === 'rope') { p.pileCd = Math.min(p.pileCd || 0, 0.5); p.grappleCd = Math.min(p.grappleCd || 0, 0.5); }
    // (the skills' goals: likewise, but for a moment that shows the wait there is)
    if (['skill', 'hold', 't_flick', 't_hold', 't_off'].includes(id)) for (const x of p.skills || []) if (x && (x.cd || 0) > 1.5) x.cd = 1.5;
  }
  const parts = (step) => (step.parts || []).filter((q) => !q.need || q.need());
  function hallTick(dt) {
    if (!hallOn()) { if (cur >= 0) stopHall(); return; }
    const L = G.Lobby;
    // the lift leaves: the hall's guide is over (what is left of it is in the station's list)
    if (L.liftState && L.liftState().going) { closeBook(); stopHall(); return; }
    if (cur < 0) { Q = SAVE().hall.end ? TOUCH : HALL; const n = nextIdx(); if (n < 0) { closeBook(); return; } begin(n); }
    const step = Q[cur];
    // Backspace held: this goal skipped
    const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (!typing && I.keys.Backspace) { holdT += dt; if (holdT >= CFG.skipHold) { holdT = 0; delete I.keys.Backspace; GD.skip(); return; } } else holdT = 0;
    // a goal of pages: shown (time standing where it can), done when the last is closed
    if (step.pages) {
      if (!hold) { if (canStop() || !CFG.pauseKinds[step.kind] || soft()) startHold(step.kind, step.pages(), () => { if (Q[cur] === step) finish(step.id, false); }, step); }
      C().mark(null);
      return;
    }
    track(dt);
    const ps = parts(step);
    const all = ps.length === 0 || ps.every((q) => q.ok(st));
    if (all && !doneT) doneT = GM().time;
    if (doneT && GM().time - doneT > 0.9) { finish(step.id, false); return; }
    render();
    marker(step.at || null);
  }
  GD.SKIP_HOLD = CFG.skipHold;

  // ---------------- the card ----------------
  // (the buttons on it: Alt's pointer on a PC, a finger on a phone)
  const skipFoot = () => `<span class="gd-sk">${k('Backspace')} 長押しで飛ばす<i></i></span><button data-a="skip">飛ばす</button><button data-a="quit">${Q === TOUCH ? '練習' : '案内'}をやめる</button>`;
  let skipBar = null, skipP = -1;
  function render(fresh) {
    if (hold) return; // (the pages hold the card)
    if (cur < 0 || !st) { if (!hintNow) C().show(null); return; }
    const step = Q[cur], ps = parts(step);
    C().show({ kind: 'step', tag: Q === TOUCH ? '新しい操作' : '手引き', n: stepN(), title: step.title,
      lines: ps.map((q) => ({ k: q.k(), a: q.a(), ok: !!q.ok(st) })), sub: step.sub ? step.sub() : '', foot: skipFoot(), fresh, done: !!doneT });
    // (the skip's bar: its width alone, not the card written again)
    const p = Math.round(Math.min(1, holdT / CFG.skipHold) * 100);
    if (!skipBar || !skipBar.isConnected) { skipBar = C().card().querySelector('.gd-sk i'); skipP = -1; }
    if (skipBar && p !== skipP) { skipP = p; skipBar.style.width = p + '%'; }
  }
  C().onButton = (a) => {
    if (a === 'next') tourNext();
    else if (a === 'skip') {
      // (skipped from the class screen's tour: the screen stays up, the next goal's card waits for the game to go on)
      if (tour) { endTour(); GD.skip(); if (shownScreen()) C().show(null); } else if (hold && !hold.step) nextPage(); else GD.skip();
    } else if (a === 'quit') GD.quit();
  };

  // ---------------- the class screen's tour (the hall's goal クラスの変更) ----------------
  // The class screen covers the HUD: the card is lent into the screen's figure pane (guidecard.js GC.host), clear of the list, the
  // details and the buttons, and goes through the screen's parts a page at a time, the part taught lit; 次へ goes on, the last closes it.
  // Time stands already (a screen is up). Another tab of the bench: the card back to the HUD, the tour kept until the bench is shown again
  const CLS_PAGES = [
    { title: 'クラスの選択', lines: ['左の一覧でクラスを選択', window.G_MOBILE ? '右上のボタンで決定' : '右下のボタンで決定'], lit: ['.cls-list, .nc-list', '#cls-go'] },
    { title: 'クラスごとに違う', lines: ['武器・スキル・固有効果・秘伝'], lit: ['.cls-detail, .nc-detail'] },
    { title: 'いつでも変更', lines: ['降下口のクラス選びの台で変更'], sub: '閉じると今のクラスのまま', lit: ['#cls-back'] },
  ];
  let tour = null, tourRaf = 0, lit = [];
  const tourOn = () => cur >= 0 && !!Q[cur] && Q[cur].id === 'class' && !!st && hallOn();
  const unlit = () => { for (const e of lit) e.classList.remove('gd-lit'); lit = []; };
  function tourStart() {
    if (!tourOn() || st.toured) return;
    if (!tour) tour = { i: 0, shown: -1 };
    if (!tourRaf) tourRaf = requestAnimationFrame(tourTick);
  }
  function tourTick() {
    tourRaf = 0;
    if (!tour) return;
    if (!tourOn()) { endTour(); return; }
    const scr = document.querySelector('#screens :is(.cls-wrap, .nc-page)'), box = scr && scr.querySelector('.cls-model, .nc-model');
    if (!box) {
      if (C().lent()) { unlit(); C().host(null); C().show(null); tour.shown = -1; }
      if (GM().state === 'playing') { endTour(); return; } // (the screen closed: the goal's own card again)
    } else if (tour.shown !== tour.i || C().card().parentNode !== box) tourPage(scr, box);
    tourRaf = requestAnimationFrame(tourTick);
  }
  function tourPage(scr, box) {
    const pg = CLS_PAGES[tour.i], n = CLS_PAGES.length, last = tour.i === n - 1;
    C().host(box);
    C().show({ kind: 'hold', tag: '手引き', n: `${stepN()}　${tour.i + 1}/${n}`, title: pg.title, lines: pg.lines.map((a) => ({ k: '', a })), sub: pg.sub || '',
      foot: `<button data-a="skip">飛ばす</button><button data-a="next" class="gd-go">${last ? '閉じる' : '次へ'}</button>`, fresh: tour.shown !== tour.i });
    unlit();
    for (const sel of pg.lit) { const e = scr.querySelector(sel); if (e) { e.classList.add('gd-lit'); lit.push(e); } }
    tour.shown = tour.i;
  }
  function tourNext() {
    if (!tour) return;
    G.sfx.ui('click');
    if (tour.i < CLS_PAGES.length - 1) { tour.i++; const scr = document.querySelector('#screens :is(.cls-wrap, .nc-page)'), box = scr && scr.querySelector('.cls-model, .nc-model'); if (box) tourPage(scr, box); return; }
    if (st) st.toured = true;
    endTour();
  }
  function endTour() {
    if (tourRaf) cancelAnimationFrame(tourRaf);
    tourRaf = 0; tour = null; unlit();
    if (C().lent()) { C().host(null); C().show(null); }
  }
  GD.tourNext = tourNext;
  GD.CLS_PAGES = CLS_PAGES;

  // ---------------- where to go ----------------
  function placeOf(id) {
    const L = G.Lobby; if (!L) return null;
    const s = L.stations.find((x) => x.id === id); if (!s) return null;
    const LA = L.LAYOUT, S = LA.stations[id];
    // (before a station, on the side it is used from: the floor ring there, the mark over it)
    const off = { pz: [0, 1.3], nz: [0, -1.3], px: [1.3, 0], nx: [-1.3, 0] }[S && S.face] || [0, 0];
    const y = id === 'lift' ? 0.05 : id === 'range' ? 0.05 : 0.04;
    return { x: s.pos.x + off[0], z: s.pos.z + off[1], y, name: s.name, h: id === 'bell' ? 3.6 : id === 'lift' ? 2.4 : 2.6, sx: s.pos.x, sz: s.pos.z, stay: id === 'range' };
  }
  function marker(id) {
    const w = G.world, at = id && w && w.lobby ? placeOf(id) : null;
    C().mark(at, GM().time);
  }

  // ---------------- time standing: pages shown one by one, the thing taught lit ----------------
  // hold = { id (its kind), pages: [{ title, lines, sub, at() }], i, stop (time stands), t, onEnd, step (a hall goal's) }
  // left: a hall goal's pages that another screen took over ({ id, title }): the goal comes back on the page it was at
  let hold = null, holdsN = 0, left = null;
  const shownScreen = () => !!(G.ui.el && G.ui.el.screens && G.ui.el.screens.childElementCount);
  function canStop() {
    const g = GM(), p = P();
    return alone() && !soft() && g.state === 'playing' && !g.transitioning && !g._warming && !!p && !p.dead && !(G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen())
      && !shownScreen() && !I.free && !(G.Lobby && G.Lobby.active && G.Lobby.liftState && G.Lobby.liftState().going);
  }
  function startHold(kind, pages, onEnd, step) {
    // (a page whose thing is not on the screen now - a part of the HUD not shown - is passed over)
    pages = pages.filter((pg) => { try { const t = pg.at && pg.at(); return !t || !t.el || (Array.isArray(t.el) ? t.el.length > 0 : !!(t.el && t.el.isConnected && t.el.getClientRects().length)); } catch (e) { return false; } });
    if (!pages.length) { if (onEnd) onEnd(); return; }
    const stop = !!CFG.pauseKinds[kind] && canStop();
    hold = { id: kind, pages, i: step && left && left.id === step.id ? Math.max(0, pages.findIndex((pg) => pg.title === left.title)) : 0, stop, t: 0, onEnd, step };
    left = null;
    if (stop) {
      const g = GM();
      g.state = 'modal'; g._guideHold = true;
      // (nothing held down goes on through it: the trigger let go - the keys that move stay as they are held)
      I.mouse = [false, false, false, false, false]; I.mpressed = [false, false, false, false, false];
      if (G.ui.statusOverlay) G.ui.statusOverlay(false);
      G.sfx.ui('open');
    } else G.sfx.ui('click');
    showPage(true);
  }
  function showPage(fresh) {
    const h = hold; if (!h) return;
    const pg = h.pages[h.i], n = h.pages.length, lastP = h.i === n - 1;
    const foot = h.stop ? `<span class="gd-nx">${pc(`${k('Enter')} ${lastP ? '閉じる' : '次へ'}`, `タップで${lastP ? '閉じる' : '次へ'}`)}</span>` : '';
    C().show({ kind: h.stop ? 'hold' : 'hint', tag: h.step ? '手引き' : 'ヒント', n: h.step ? stepN() + (n > 1 ? `　${h.i + 1}/${n}` : '') : n > 1 ? `${h.i + 1} / ${n}` : '',
      title: pg.title, lines: (pg.lines || []).map((q) => ({ k: q.k || '', a: q.a || '' })), sub: pg.sub || '', foot: h.step && !h.stop ? skipFoot() : foot, fresh: true });
    h.t = 0;
    // (the spotlight only while time stands: the game going on, nothing is dimmed)
    if (h.stop) { let t = null; try { t = pg.at ? pg.at() : null; } catch (e) { t = null; } h.target = t; C().spotlight(t || { rect: null }); }
    C().timer(h.stop ? null : 1);
    if (!fresh) G.sfx.ui('click');
  }
  function nextPage() {
    const h = hold; if (!h) return;
    if (h.i < h.pages.length - 1) { h.i++; showPage(false); return; }
    const f = h.onEnd; endHold(); if (f) f();
  }
  GD.next = nextPage;
  function endHold() {
    const h = hold; if (!h) return;
    hold = null;
    C().spotlight(null); C().timer(null);
    if (h.stop) {
      const g = GM(); g._guideHold = false;
      if (g.state === 'modal') {
        // (back to play: with the pointer held, at once; without it, as the pause's way back asks for it again)
        if (I.locked || phone() || g.debug) { g.state = 'playing'; I.softClear(); } else g.resume();
      }
    }
    C().show(null); render(true);
  }
  // each frame while time stands (game.js: the paused / modal branch)
  GD.heldTick = function () {
    const h = hold; if (!h || !h.stop) return;
    const g = GM();
    // (something else took the game over - a screen, the title: the pages go, the game is not put back)
    if (g.state !== 'modal' || !g._guideHold || shownScreen()) { g._guideHold = false; if (h.step) left = { id: h.step.id, title: h.pages[h.i].title }; hold = null; C().spotlight(null); C().show(null); return; }
    // (a world thing out of view, or the window resized: placed again)
    if (h.target && h.target.world && (innerWidth !== h.W || innerHeight !== h.H)) { h.W = innerWidth; h.H = innerHeight; C().spotlight(h.target); }
  };
  // the keys that go on while time stands: Enter, Space and the key that uses things; the mouse's main button (held pointer).
  // (not Esc: the browser lets the pointer go with it, and a game gone on would then fall straight into the pause menu)
  const NEXT = new Set(['Enter', 'NumpadEnter', 'Space']);
  const holding = () => !!(hold && hold.stop && GM() && GM()._guideHold);
  window.addEventListener('keydown', (e) => {
    if (!holding() || e.repeat) return;
    if (NEXT.has(e.code) || ((G.BIND && G.BIND.interact) || []).includes(e.code)) {
      e.preventDefault(); e.stopImmediatePropagation();
      // (the key itself does nothing in the game after: neither a jump nor a use - nor, time going on again at once, Enter opening the chat:
      // a listener after this one would find the game playing)
      delete I.pressed[e.code]; I.keys[e.code] = false;
      nextPage();
    }
  });
  window.addEventListener('mousedown', (e) => { if (holding() && e.button === 0 && I.locked) { I.mouse[0] = false; I.mpressed[0] = false; nextPage(); } });
  C().onNext = () => { if (holding()) nextPage(); };
  // a hold's pages while time goes on: each a few seconds
  function softTick(dt) {
    const h = hold; if (!h || h.stop) return;
    h.t += dt;
    const len = CFG.pageSoft;
    C().timer(1 - h.t / len);
    if (h.t >= len) nextPage();
  }

  // ---------------- the first area: hints for the fight ----------------
  const AT = (id) => (G.Areas && G.Areas.TYPES && G.Areas.TYPES[id]) || null;
  const ARENA = ['combat', 'elite', 'cursed', 'vault', 'trial', 'defense', 'feast'];
  const near = (p, r) => Math.hypot(P().pos.x - p.x, P().pos.z - p.z) < r;
  const foesNear = (r) => G.enemies.list.filter((e) => e.alive && !e.isTarget && !e.lobbyDummy && e.pos && near(e.pos, r));
  const areaT = () => GM().time - (GM().areaStartT || 0);
  const arena = () => ARENA.includes(GM().stage) && GM().area > 0 && !GM().areaCleared;
  const v3 = new THREE.Vector3();
  // on the screen, well inside it (0..1 of the way from the middle to the edge)
  const inView = (p, k) => { const cam = G.camera; if (!cam) return false; v3.copy(p).project(cam); return v3.z < 1 && Math.abs(v3.x) < (k || 0.8) && Math.abs(v3.y) < (k || 0.8); };
  const foeMid = (e) => new THREE.Vector3(e.pos.x, e.pos.y + (e.height || 1.7) * 0.55, e.pos.z);
  const v3c = new THREE.Vector3();
  // how tall a foe is drawn on the screen, as a share of its height (its feet to its head, put on the screen)
  const drawnH = (e) => { const cam = G.camera; if (!cam) return 0; v3.set(e.pos.x, e.pos.y, e.pos.z).project(cam); v3c.set(e.pos.x, e.pos.y + (e.height || 1.7), e.pos.z).project(cam); return v3.z < 1 && v3c.z < 1 ? Math.abs(v3c.y - v3.y) / 2 : 0; };
  const barOn = (e) => { const b = e.bar && e.bar.el; if (!b || !b.isConnected || b.style.display === 'none') return false; const r = b.getBoundingClientRect(); return r.width > 4 && r.top > 0 && r.bottom < innerHeight && r.left > 0 && r.right < innerWidth; };
  // the foe to stop on: in sight, near, well inside the screen, drawn big enough to be seen at once, its bar up
  const seenFoe = () => {
    const F = CFG.foe;
    let best = null, bd = F.range;
    for (const e of foesNear(F.range)) {
      if (e.burrowed || e.cloakOn || e.state === 'spawn' || e.untargetable) continue;
      const seen = e.barLOS === undefined ? e.hasLOS : e.barLOS; if (!seen) continue;
      const d = e.pos.distanceTo(P().pos); if (d >= bd || !inView(foeMid(e), F.view) || drawnH(e) < F.minH || drawnH(e) > F.maxH || !barOn(e)) continue;
      bd = d; best = e;
    }
    return best;
  };
  // the last warning circle a foe put on the floor (fx.js FX.telegraph, seen through below)
  let tele = null;
  const teleNow = () => tele && Math.abs(GM().time - tele.t) < 0.7 && near(tele, 22) && inView(v3.set(tele.x, tele.y, tele.z).clone(), 0.85) ? tele : null;
  const lowMag = () => { const p = P(), w = p.weapon; if (!w || p.meleeMode || w.reloading) return false; let cap = 0; try { cap = G.weapons.stats(w).mag; } catch (e) { cap = 0; } return w.mag <= Math.max(1, Math.floor(cap * 0.25)); };
  const skillReady = () => skillSlots().some((x) => !(x.cd > 0) || x.charges > 0);
  // the fight's trackers, from the area's start
  let fs = null;
  const fsNew = () => ({ t0: GM().time, foeT: 0, hitT: 0, mag0: 0, fl0: P().flask, sk0: skillSlots().map((x) => [x.cd || 0, x.charges]) });
  function fightTrack(dt) {
    const p = P();
    if (foesNear(30).length) fs.foeT += dt;
    if (G.enemies.list.some((e) => !e.lobbyDummy && !e.isTarget && (e.lastHitT || -1) > fs.t0)) fs.hit = true;
    if (p.weapon && p.weapon.reloading) fs.rl = true;
    if (p.flask < fs.fl0) fs.drank = true; fs.fl0 = Math.min(fs.fl0, p.flask);
    const sk = skillSlots(); sk.forEach((x, i) => { const o = fs.sk0[i]; if ((x.cd || 0) > ((o && o[0]) || 0) + 0.01 || (o && x.charges < o[1])) fs.sk = true; });
    fs.sk0 = sk.map((x) => [x.cd || 0, x.charges]);
  }
  // each: id, when(), and either pages() with kind (time stands, by CFG.pauseKinds) or a hint: title, lines(), done()
  const FIGHT = [
    { id: 'f_obj', kind: 'objective', when: () => arena() && areaT() > 1.5 && !foesNear(14).length,
      pages: () => [{ title: '目標', lines: [{ a: '達成すると奥の門が開く' }], at: () => ({ el: $('objective') }) }] },
    { id: 'f_foe', kind: 'foe', when: () => arena() && !!seenFoe(),
      // (the foe and its bar lit together)
      pages: () => { const e = seenFoe(); const p = e ? foeMid(e) : P().pos.clone(); return [{ title: '敵', lines: [{ k: CLICK(), a: '撃って倒す' }, { a: '頭は大ダメージ' }], sub: '上のバーが敵のHP', at: () => ({ world: { p, r: Math.max(0.8, ((e && e.height) || 1.7) * 0.6) }, also: e && e.bar ? e.bar.el : null }) }]; } },
    { id: 'f_shoot', when: () => arena() && fs.foeT > 2 && !fs.hit, title: '敵を倒す', done: () => fs.hit,
      lines: () => [{ k: CLICK(), a: '撃つ' }, { k: RCLICK(), a: pc('押し続けて構える', '構える') }] },
    { id: 'f_tele', kind: 'tele', when: () => !!teleNow(),
      pages: () => { const t = teleNow() || tele; return [{ title: '攻撃の予告', lines: [{ a: '赤い円の外へ出る' }], sub: '円が埋まると攻撃が来る', at: () => ({ world: { p: new THREE.Vector3(t.x, t.y, t.z), r: Math.max(1, t.r) } }) }]; } },
    { id: 'f_lowhp', kind: 'lowhp', when: () => !P().dead && P().hp < P().stats.maxHp * 0.45 && P().flask > 0,
      pages: () => [{ title: '薬瓶', lines: [{ k: K('flask'), a: `HPを${flaskPct()}%回復` }], sub: `残り${G.Flask ? G.Flask.count() : 0}回`, at: () => ({ el: G.ui.flEl }) }] },
    { id: 'f_drink', when: () => !!SAVE().seen.f_lowhp && !P().dead && P().hp < P().stats.maxHp * 0.6 && P().flask > 0 && !fs.drank, title: '薬瓶', done: () => fs.drank,
      lines: () => [{ k: K('flask'), a: '薬瓶を飲む' }] },
    { id: 'f_reload', when: () => arena() && lowMag(), title: 'リロード', done: () => fs.rl,
      lines: () => [{ k: K('reload'), a: 'リロード' }] },
    { id: 'f_skill', when: () => arena() && fs.foeT > 10 && foesNear(20).length > 0 && skillReady() && !fs.sk, title: 'スキル', done: () => fs.sk,
      lines: () => [{ k: pc(skillKs(), firstK()), a: pc('スキル', firstA()) }] },
    { id: 'f_rest', when: () => arena() && !!(G.enemies.restSet && G.enemies.restSet() && G.enemies.restSet().size), title: '残りの敵', done: () => false,
      lines: () => [{ a: '画面の端の印の方向' }] },
    { id: 'f_clear', when: () => GM().areaCleared && ARENA.includes(GM().stage) && GM().area > 0, title: '目標達成', done: () => false,
      lines: () => [{ a: '加護を1つ選択' }], sub: () => '加護はラン中ずっと有効' },
    { id: 'f_gate', kind: 'gate', when: () => GM().areaCleared && !GM().rewardPending && GM().state === 'playing' && !!gateNear(),
      pages: () => { const x = gateNear(); return [{ title: '門', lines: [{ a: '上の札が行き先' }, { a: 'くぐると戻れない' }], at: () => (x ? { world: { p: x, r: 2.2 } } : null) }]; } },
  ];
  GD.FIGHT = FIGHT;
  // the open gate nearest you (where its sign hangs), when it is in view
  const gateNear = () => {
    const w = G.world; if (!w || !w.exits) return null;
    let best = null, bd = 60;
    for (const x of w.exits) {
      if (!x || !x.open) continue;
      const px = x.x !== undefined ? x.x : x.pos && x.pos.x, pz = x.z !== undefined ? x.z : x.pos && x.pos.z; if (px === undefined || pz === undefined) continue;
      const p = new THREE.Vector3(px, (x.y || 0) + 3.4, pz), d = Math.hypot(P().pos.x - px, P().pos.z - pz);
      if (d < bd && inView(p, 0.85)) { bd = d; best = p; }
    }
    return best;
  };
  const fightOn = () => GD.on() && !SAVE().quiet && !SAVE().fight && !!GM().run && !GM().run.lobby && GM().area === 1;
  let hintNow = null, fightRun = null;
  function fightTick(dt) {
    const g = SAVE(), gm = GM();
    // (out of the first area: the fight's hints are over for this save)
    if (!g.fight && GD.on() && gm.run && !gm.run.lobby && gm.area >= 2) { g.fight = true; write(); }
    const on = fightOn();
    if (!on && !(hintNow && hintNow.preview)) { if (hintNow) { hintNow = null; C().timer(null); C().show(null); } return; }
    if (on && gm.run !== fightRun) { fightRun = gm.run; fs = fsNew(); holdsN = 0; }
    if (!fs) fs = fsNew();
    if (on) fightTrack(dt);
    // the hint up: gone once done, or after its time
    if (hintNow) {
      hintNow.t += dt;
      const it = hintNow.it, done = !!(it.done && it.done());
      if (done && !hintNow.doneT) { hintNow.doneT = hintNow.t; G.sfx.ui('level'); }
      const lines = it.lines().map((q) => ({ k: q.k || '', a: q.a || '', ok: done }));
      C().show({ kind: 'hint', tag: 'ヒント', title: it.title, lines, sub: it.sub ? it.sub() : '', done });
      C().timer(1 - hintNow.t / hintNow.max);
      if ((hintNow.doneT && hintNow.t - hintNow.doneT > 0.9) || hintNow.t >= hintNow.max) { hintNow = null; C().timer(null); C().show(null); }
    }
    if (!on || hold) return;
    for (const it of FIGHT) {
      if (g.seen[it.id]) continue;
      // (one at a time: a hint waits for the one up to go; a stop - a red circle, the flask - comes at once and ends it)
      if (hintNow && !it.pages) continue;
      let hit = false; try { hit = it.when(); } catch (e) { hit = false; }
      if (!hit) continue;
      g.seen[it.id] = 1; write();
      if (it.pages) {
        if (hintNow) { hintNow = null; C().timer(null); }
        // (a stop past the first area's few: shown as the game goes on)
        const may = holdsN < CFG.holdsArea1;
        if (may && CFG.pauseKinds[it.kind] && canStop()) holdsN++;
        const kind = may ? it.kind : 'none';
        startHold(kind, it.pages(), null, null);
      } else {
        const txt = it.lines().map((q) => q.a).join('') + it.title;
        hintNow = { id: it.id, it, t: 0, max: U.clamp(CFG.hint.min + txt.length * CFG.hint.perChar, CFG.hint.min, CFG.hint.max) };
        G.sfx.ui('click');
      }
      return;
    }
  }
  GD.hint = () => (hintNow ? hintNow.id : null);

  // ---------------- the first run's notes (later than the first area's hints) ----------------
  // each: id, when() -> true the first time it is met, text(). One at a time on the card's foot, each for a few seconds; kept in save.guide.seen
  const room = (kind, text) => ({ id: 'room_' + kind, when: () => GM().stage === kind && GM().area > 0 && areaT() > 1.2, text });
  const NOTES = [
    { id: 'lift', when: () => !!(G.Arrival && G.Arrival.mine()),
      text: () => '<b>昇降機の間</b>　出口の帳を抜けると戻れない' },
    { id: 'shield', when: () => foesNear(28).some((e) => e.shield > 0), text: () => '<b>シールド</b>　青いバー　爆発・雷が有効' },
    { id: 'loot', when: () => G.world && G.world.interactables.some((i) => i.type === 'chest' && !i.opened && i.pos && near(i.pos, 4.5)),
      text: () => `<b>宝箱</b>　${pc(`${K('interact')} 開ける　もう一度で全部取る`, 'タップで開ける　もう一度で全部取る')}` },
    { id: 'haul_in', when: () => G.Haul && G.Haul.gotN > 0,
      text: () => '<b>ドロップ</b>　自動で入手' },
    { id: 'haul', when: () => GM().areaCleared && G.Haul && G.Haul.boxes.some((b) => b.mine && b.cont.items.length),
      text: () => '<b>門の箱</b>　あふれたアイテムが入る　進むと消える' },
    { id: 'att', when: () => { const n = (P().attStash || []).length; const r = n > attN; attN = n; return r; }, text: () => `<b>アタッチメント</b>　${K('status')} インベントリで銃の枠へドラッグ` },
    { id: 'armwear', when: () => { const w = G.Dur.held(); return GM().area > 0 && !!w && G.weapons.durOf(w) < 0.5; },
      text: () => '<b>武器の耐久</b>　敵を倒すと減る　0%で破損して威力-50%　ショップの修理台で直す' },
    { id: 'elem', when: () => G.Elem && G.Elem.auraOf && foesNear(28).some((e) => { try { return !!G.Elem.auraOf(e); } catch (er) { return false; } }),
      text: () => '<b>属性反応</b>　残った属性に別の属性を当てる' },
    { id: 'lowhp', when: () => GM().area >= 2 && !P().dead && P().hp < P().stats.maxHp * 0.4,
      text: () => `${K('flask')} <b>薬瓶</b>　残り${G.Flask ? G.Flask.count() : 0}回` + (P() && P().revives > 0 ? '　倒れると<b>魂の灯火</b>でエリアの入口から再開' : '') },
    { id: 'save', when: () => GM().area >= 2 && GM().slot && areaT() > 2, text: () => `<b>自動保存</b>　${pc(k('Esc'), C().btn('pause'))} から中断して後で再開` },
    { id: 'enrage', when: () => { const E = GM().enrage; return !!(E && E.on && E.grace > 0 && E.t > 2); }, text: () => '<b>激化</b>　時間をかけると敵が強くなる' },
    room('shop', () => '<b>ショップ</b>　コインで武器・スキル・アイテムを購入　入口の<b>癒しの泉</b>はコインでHPを回復（1回）　<b>修理台</b>で武器の修理と強化'),
    room('forge', () => '<b>防具工房</b>　メインとエンチャントのリロール・防具の修理　最初のリロールは無料'),
    room('alchemy', () => '<b>練成所</b>　防具やアイテムを掛け合わせて別のアイテムにする'),
    room('shrine', () => '<b>祈りの祠</b>　HP全回復・武器と防具の修理・呪いの解除＋強化を1つ選択　または回復アイテム'),
    room('event', () => '<b>遭遇</b>　話しかけて行動を選択　' + (G.world.folk && G.world.folk.length > 2 ? '取引は1人2回まで' : '危険もある')),
    room('defense', () => `<b>防衛</b>　灯火を時間まで守る　${K('interact')} 長押しで修理　残った灯火の数だけ加護`),
    room('feast', () => '<b>狂宴</b>　倒すと時間が延びる　目標の撃破数で加護　その160%で加護がもう1つ'),
    room('elite', () => '<b>精鋭狩り</b>　強敵を倒すとコイン　報酬の加護が良い'),
    room('cursed', () => '<b>呪いの闘技場</b>　敵が強い　加護を2つ選択'),
    { id: 'room_other', when: () => { const s = GM().stage, T = AT(s); return GM().area > 0 && areaT() > 1.2 && !!T && !ARENA.includes(s) && !['shop', 'forge', 'alchemy', 'shrine', 'event', 'boss'].includes(s) && !SAVE().seen['k_' + s] && (SAVE().seen['k_' + s] = 1); },
      text: () => { const T = AT(GM().stage); return T ? `<b>${T.name}</b>　${U.esc(T.hint || '')}` : ''; }, again: true },
    { id: 'boss', when: () => GM().stage === 'boss' && GM().area > 0, text: () => '<b>守護者の間</b>　道の脇の<b>癒しの水盆</b>はコインでHPを回復（1回）' },
    { id: 'tome', when: () => GM().stage === 'boss' && GM().areaCleared, text: () => '<b>秘伝の書</b>　拾うと秘伝を1つ選択' },
  ];
  GD.NOTES = NOTES;
  // the hall's notes: a station the first time it is come near, the row at the top right once it is the time for it
  const stationNear = (id, r) => { const L = G.Lobby, x = L && L.stations && L.stations.find((q) => q.id === id); return !!(x && x.pos && near(x.pos, r)); };
  const barUp = () => { const b = G.Lobby && G.Lobby.bar && G.Lobby.bar.el; return !!(b && b.classList.contains('on')); };
  const HALL_NOTES = [
    { id: 'h_armory', when: () => stationNear('armory', 4), text: () => '<b>クラス選びの台</b>　クラスと初期装備を変更' },
    { id: 'h_stele', when: () => stationNear('stele', 4.5), text: () => '<b>難易度の碑</b>　難易度の選択・中断したランの再開' },
    { id: 'h_merit', when: () => stationNear('merit', 4), text: () => '<b>功績の台</b>　ランで得た功績で次の出発を強化' },
    { id: 'h_bell', when: () => stationNear('bell', 4), text: () => '<b>フレンドの鐘</b>　フレンドを招待・フレンドのランに参加' },
    // (the row: not over the first goals, which are about the body; once the goals are past the bag, or there are none)
    { id: 'h_bar', when: () => barUp() && hallT > 3 && (cur < 0 || (Q === HALL && HALL.findIndex((q) => q.id === 'bag') < cur)),
      text: () => pc(`${k('Alt')}＋右上のボタンで台の画面を開く`, '右上のボタンで台の画面を開く') },
  ];
  GD.HALL_NOTES = HALL_NOTES;
  let hallT = 0;
  let attN = 0, runWas = null;
  const notes = []; let noteNow = null, noteT = 0;
  const notesOn = () => GD.on() && !SAVE().quiet;
  function noteTick(dt, hall) {
    const g = SAVE(), gm = GM();
    if (!hall && (!gm.run || gm.run.lobby)) { attN = (P().attStash || []).length; return; }
    // (a run begun: what is carried from its kit is not something picked up)
    if (!hall && gm.run !== runWas) { runWas = gm.run; attN = (P().attStash || []).length; }
    if (notesOn()) {
      for (const n of (hall ? HALL_NOTES : NOTES)) {
        if (g.seen[n.id] && !n.again) continue;
        if (notes.some((q) => q.id === n.id) || (noteNow && noteNow.id === n.id && !n.again)) continue;
        let hit = false; try { hit = n.when(); } catch (e) { hit = false; }
        if (!hit) continue;
        const t = n.text(); if (!t) continue;
        if (!n.again) g.seen[n.id] = 1;
        notes.push({ id: n.id, t, at: gm.time }); write();
      }
    } else attN = (P().attStash || []).length;
    // one at a time: a few seconds each, longer for more words
    if (noteNow) {
      noteT -= dt;
      C().note(noteNow.t, noteT < 0.6);
      if (noteT <= 0) { noteNow = null; C().note(''); }
    }
    // (a note that waited too long behind the others is about what was then: dropped)
    while (notes.length && gm.time - notes[0].at > 25) notes.shift();
    if (!noteNow && notes.length) {
      noteNow = notes.shift(); noteT = CFG.note.min + noteNow.t.replace(/<[^>]+>/g, '').length * CFG.note.perChar;
      C().note(noteNow.t, false);
      G.sfx.ui('click');
    }
  }
  GD.notes = () => ({ now: noteNow ? noteNow.id : null, queue: notes.map((q) => q.id), seen: Object.keys(SAVE().seen) });

  // ---------------- the door: shut to those who would join while the guide runs alone (the shared game asks) ----------------
  GD.busy = function () {
    if (!G.save || !P() || !GM() || !GD.on()) return false;
    if (G.Lobby && G.Lobby.active) return !SAVE().hall.end;
    return fightOn();
  };
  // (with others in the game already the guide is hidden and waits: the door stays open to more)
  GD.closed = () => CFG.soloOnly && !soft() && alone() && GD.busy();

  // ---------------- each frame of play (game.js update) ----------------
  let wasHall = null, hidden = false;
  GD.tick = function (dt) {
    try {
      if (!G.save || !P() || !GM()) return;
      // (others in the game: nothing of the guide shows - what is done stays kept, and goes on alone)
      // (also a card put up while shared - the 手引き station's restart in a shared hall: taken down again)
      if (!alone()) { if (!hidden || C().showing()) { hidden = true; GD.clear(); } return; }
      hidden = false;
      const inHall = !!(G.Lobby && G.Lobby.active);
      // (from the hall to a run and back: what was waiting is about the other place)
      if (inHall !== wasHall) { wasHall = inHall; notes.length = 0; noteNow = null; C().note(''); hallT = 0; hintNow = null; if (hold) endHold(); }
      if (hold && !hold.stop) softTick(dt);
      // (the guide switched off: that the phone's buttons are new is said once, and where to try them)
      if (inHall && !GD.on() && touchDue() && !SAVE().touch.told && hallT > 2 && GM().state === 'playing') { SAVE().touch.told = true; write(); G.ui.toast('スマホの操作を変更　手引きの台で練習できる', 'good'); }
      if (inHall) { hallT += dt; hallTick(dt); noteTick(dt, true); return; }
      if (cur >= 0) stopHall();
      fightTick(dt);
      noteTick(dt, false);
      if (!hintNow && !hold && cur < 0 && !noteNow && C().showing() && C().kind() !== 'note') C().show(null);
    } catch (e) { console.warn('guide', e); }
  };
  // what to hide when the game is not being played (title, a run's end): the card follows the hall, the notes the run
  GD.clear = function () {
    notes.length = 0; noteNow = null; hintNow = null;
    if (hold) { const h = hold; hold = null; C().spotlight(null); if (h.stop && GM()) GM()._guideHold = false; }
    endTour();
    if (cur >= 0) stopHall();
    C().note(''); C().timer(null); C().show(null); C().mark(null);
  };
  // a card shown as it would be, for a test or a picture: a hint, a stop's pages (time not stopped unless stop), a note, a hall goal
  GD.preview = function (id, stop) {
    const f = FIGHT.find((q) => q.id === id);
    if (f && f.pages) {
      if (stop && f.id === 'f_foe' && !seenFoe()) return false; // (no foe clearly in view: no stop on one)
      if (hold) endHold(); startHold(stop ? f.kind : 'none', f.pages(), null, null); return true;
    }
    if (f) { if (!fs) fs = fsNew(); hintNow = { id, it: Object.assign({}, f, { done: () => false }), t: 0, max: 60, preview: true }; return true; }
    if (id === 'hud') { if (hold) endHold(); startHold(stop ? 'hud' : 'none', HUD_PAGES(), null, null); return true; }
    const n = NOTES.concat(HALL_NOTES).find((q) => q.id === id);
    if (n) { noteNow = { id, t: n.text(), at: GM().time }; noteT = 60; C().note(noteNow.t, false); return true; }
    return false;
  };

  // a throw counted for the goal (abilities.js A.releaseGrenade); a foe's warning circle on the floor (fx.js FX.telegraph)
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

  // ---------------- the 手引き station (lobby.js): again from the start, or a page of what each thing does ----------------
  const LIST = [
    { name: '動く', lines: () => [pc(`${k('マウス')} 見回す　${k(WASD())} 移動`, '画面の右側をドラッグで見回す　左のスティックで移動'), G.save.data.settings.autoSprint ? `${K('sprint')} 押している間は歩く` : `${K('sprint')} スプリント　止まる・撃つ・構えると解除`, `${K('jump')} ジャンプ　段差の前で押し続けてよじ登る`, `${K('crouch')} しゃがみ　スプリント中でスライディング`, `${K('grapple')} グラップル　長押しで壁や天井に掛けて巻き取る`, `グラップル中に ${K('jump')} 大ジャンプ`, `高い空中で ${K('crouch')} パイルドライバー　高所からほど強い`, ...(phone() ? ['景色を2回タップでピン'] : [])] },
    { name: '撃つ', lines: () => [`${CLICK()} 撃つ`, `${RCLICK()} ${pc('押し続けて構える', '構える・解除')}`, `${K('reload')} リロード　空になると自動`, '頭に当てると大ダメージ', pc(`${K('w1')} ${K('w2')} ${C().mouse('w')} 銃の切り替え`, `${K('gun')} タップで持ち替え　横へはじいて前後の武器`)] },
    { name: '近接武器', lines: () => [`${pc(K('w3'), K('gun'))} 近接武器に切り替え`, `${CLICK()} 連撃　${RCLICK()} 重撃`, `${K('reload')} 押し続けて防御　正面からの被ダメージを軽減`, '軽い近接武器ほど移動が速い'] },
    { name: '武器の耐久', lines: () => ['武器の名前の下の線が残りの耐久　数値はインベントリに表示', '敵を倒すと減る　強敵と守護者は大きく減る', '0%で破損して威力-50%', 'ショップの修理台で修理・レアリティを1段上げる', 'リペアキット・ガンオイル・祈りの祠でも回復'] },
    { name: 'スキルとアルティメット', lines: () => [...(phone() ? [`${firstK()} スキルのボタンを左・下・右へはじく　真ん中はタップ`, `${K('skill1')} 上へはじいてアルティメット`, '押し続けるとためる・場所を狙う　離すと発動', `${C().btn('off')} 運んで離すと解除`]
      : [`${G.input.skillKeys().map(k).join(' ')} スキル`, `${K('skill1')} アルティメット`, 'ためるスキルは押し続けて離す', G.save.data.settings.castRelease ? '場所を狙うスキルは押し続けて狙い、離すと発動' : `場所を狙うスキルは ${CLICK()} で発動`, `${RCLICK()} ためる・狙う間に押して解除`]), 'スキルは商人・遭遇・試練の祠・敵が落とす刻石で入手'] },
    { name: '投擲物と消耗品', lines: () => [...(phone() ? [`${K('grenade')} 押し続けて狙う　離すと投げる`, `${K('grenade')} タップで構える → ${CLICK()} 投げる・${RCLICK()} 下投げ`, `${K('grenade')} 上へはじいて次の種類　そのまま止めると一覧`] : [`${K('grenade')} 投擲物を構える → ${CLICK()} 投げる・${RCLICK()} 下投げ`]), `${K('flask')} 薬瓶を飲む（${G.Flask ? G.Flask.max() : 0}回）　守護者を倒すと補充`, `${K('flask')} 長押しで薬瓶・救急キット・酒を選択`, `救急キットの所持は${G.Medkit ? G.Medkit.MAX : 3}個まで`, pc(`救急キット：インベントリで ${k('外へドラッグ')}・${k('右クリック長押し')} 足元に1個落とす。誰でも拾える`, '救急キット：インベントリで外へドラッグ・長押し→「1個落とす」 足元に1個落とす。誰でも拾える'), `${K('item1')} 消耗品を使う`, `${pc(K('grenade') + ' ', '')}${K('item1')} 長押しで種類を選択`, '自分の爆発でも吹き飛ばされる'] },
    { name: 'インベントリ', lines: () => [`${K('status')} インベントリを開く・閉じる`, pc(`ドラッグで移動　${k('R')} 回転　${k('右クリック')} メニュー　${k('ダブルクリック')} 使用・装備`, 'ドラッグで移動　長押しでメニュー　ダブルタップで使用・装備'), '枠の外へドラッグで捨てる　⇅ 整理で並べ替える', 'ドロップは自動で入手。あふれた分は門の箱へ', 'アタッチメントは銃の枠へドラッグして装着', '開いている間も時間は進む', '防具は同じ素材を2部位・4部位そろえるとセット効果'] },
    { name: '属性', lines: () => ['炎・水・氷・雷は当たった敵に8秒残る', '残った属性に別の属性を当てると反応が起きて両方消える', '風と地は残らない', '風は残った属性を周りへ広げる', '地は残った属性を結晶にする', '種類と効き目は図鑑の「属性反応」'] },
    { name: 'エリアの流れ', lines: () => ['昇降機の間では敵に見つからず攻撃もできない', '出口の帳を抜けると戻れない', `${pc('左上', '上')}の目標を達成すると加護を1つ選択して奥の門が開く`, '門の上の札が行き先。くぐると戻れない', '守護者は形態が変わる間ダメージ無効　HPは形態の境目で止まる', '加護はラン中ずっと続く強化', '数エリアごとに守護者。その手前は必ずショップ', 'ハード以上は時間をかけると敵が激化する', '倒れると魂の灯火を1つ使ってエリアの入口から再開', `進行は自動保存。${pc(k('Esc'), C().btn('pause'))} から中断できる`] },
    { name: '降下口', lines: () => ['難易度の碑：難易度の選択・中断したランの再開', 'クラス選びの台：クラスと初期装備を変更', '降下時に弾薬・耐久・所持数を全回復', '防具のエンチャントはランから戻るたびに変わる', '功績の台：ランで得た功績で次の出発を強化', 'フレンドの鐘：フレンドを招待・フレンドのランに参加', pc(`${k('Alt')}＋右上のボタン・${k('Alt')}＋数字 台の画面を開く`, '右上のボタンで台の画面を開く'), '昇降機に2秒乗ると降下'] },
  ];
  GD.LIST = LIST;
  // the station's screens, in the hall's manner (js/hallui.js): the heading with its drawing, plain cards, one button that leaves at the
  // foot (閉じる back to play, 戻る back to the screen before; Esc presses it)
  const HU = () => G.HallUI;
  const sheet = (title, lead, body, back) => {
    const H = HU();
    const s = G.ui.screen(`<div class="panel mt-wrap hs-wrap gd-scr">${H.title('guide', title)}${lead ? `<div class="hs-lead">${lead}</div>` : ''}${body}
      <div class="mt-foot"><span class="hs-sp"></span><button class="btn" id="hs-back" data-esc>↩ ${H.leaveWord(back)}</button></div></div>`, 'dim mt-screen');
    s.querySelector('#hs-back').onclick = () => { G.sfx.ui('back'); back(); };
    return s;
  };
  const opt = (a, b, sm) => `<button class="hs-opt${sm ? '' : ' one'}" data-a="${a}"><b>${b}</b>${sm ? `<small>${sm}</small>` : ''}</button>`;
  GD.menu = function (close) {
    if (G.NuSys) return void G.NuSys.open('help', close, true); // (the PC's own: js/nuisys.js)
    const going = GD.hallActive();
    const body = `<div class="hs-opts${going ? '' : ' gd-two'}">${opt('restart', '案内を最初から受ける', '')}${phone() ? opt('touch', '指の操作の練習', '') : ''}${opt('list', '操作の一覧', '')}${going ? opt('quit', '案内をやめる', 'この台で受け直せる') : ''}</div>`;
    const s = sheet('手引き', '', body, close);
    s.querySelector('[data-a=restart]').onclick = () => { G.sfx.ui('select'); GD.restart(); close(); G.ui.toast(alone() ? '案内を最初から始めた' : '案内は1人の時に始まる', 'good'); };
    s.querySelector('[data-a=list]').onclick = () => { G.sfx.ui('click'); listMenu(close); };
    const t = s.querySelector('[data-a=touch]'); if (t) t.onclick = () => { G.sfx.ui('select'); GD.practice(); close(); if (!alone()) G.ui.toast('練習は1人の時に始まる', 'good'); };
    const q = s.querySelector('[data-a=quit]'); if (q) q.onclick = () => { G.sfx.ui('click'); GD.quit(); close(); };
  };
  function listMenu(close) {
    const body = `<div class="hs-opts">${LIST.map((it, i) => opt('i' + i, it.name, '')).join('')}</div>`;
    const s = sheet('操作の一覧', '', body, () => GD.menu(close));
    LIST.forEach((it, i) => { s.querySelector(`[data-a=i${i}]`).onclick = () => { G.sfx.ui('click'); page(it, close); }; });
  }
  function page(it, close) {
    const body = `<div class="mt-sec">${it.name}</div><ul class="gd-list">${it.lines().map((x) => `<li>${x}</li>`).join('')}</ul>`;
    sheet('操作の一覧', '', body, () => listMenu(close));
  }
  // the station's list in its own style (the old card's style went with it)
  { const s = document.createElement('style'); s.textContent = `
  .gd-scr .hs-opts.gd-two{grid-template-columns:repeat(2,minmax(0,1fr))}
  .gd-scr .gd-list{margin:4px 0 0;padding-left:20px;line-height:1.85;font-size:14px;color:#e6dac0}
  .gd-scr .gd-list kbd{font:600 12px/1 var(--display,sans-serif);padding:2px 6px 1px;border-radius:2px;color:#f0dcae;background:rgba(30,25,19,.95);box-shadow:inset 0 0 0 1px rgba(201,164,92,.55)}
  .gd-scr .gd-list .gd-ms{display:inline-block;width:12px;height:19px;vertical-align:middle}
  .gd-scr .gd-list .gd-ms svg{width:100%;height:100%;fill:none;stroke:#e6cf9c;stroke-width:1.4}
  .gd-scr .gd-list .gd-ms svg .on{fill:#e6b860;stroke:none}
  .gd-scr .gd-list .gd-bt{width:24px;height:24px;font-size:13px}
  #interact-panel .ip-icon > .gd-ic{display:grid;place-items:center;width:100%;height:100%;color:#dcc690}
  #interact-panel .ip-icon > .gd-ic svg{width:58%;height:58%;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;overflow:visible;filter:drop-shadow(0 1px 1px rgba(0,0,0,.9))}
  #interact-panel .ip-icon > .gd-ic svg .f{fill:currentColor;stroke:none}
  `; document.head.appendChild(s); }
})();
