'use strict';
// ---------------------------------------------------------------------------------------------------------------------------
// Smartphone / tablet layer.  Loaded ONLY when index.html detects a touch device (window.G_MOBILE); a PC never runs any of this.
// It drives the game through the same inputs the keyboard and mouse use (window key / mouse events and G.input.mx/my), so no
// game code had to change:   left stick = move   right side drag = look   buttons = fire / aim / jump / crouch / reload / ...
// The skills and the throwables are flicked. What the buttons show is drawn by js/mobilehud.js.
// Pointer lock does not exist on phones, so "locked" is emulated: requestLock() / exitLock() just flip G.input.locked and emit
// the same 'lockchange' event, which keeps pausing / resuming exactly as on the PC.
// ---------------------------------------------------------------------------------------------------------------------------
(function () {
  if (!window.G_MOBILE || !window.G) return;
  const G = window.G, I = G.input, doc = document, root = doc.documentElement;
  const GMr = () => G.game;
  const $ = (id) => doc.getElementById(id);
  let lastTouch = 0;
  // what this file and the drawing of the phone's own signs (js/mobilehud.js, loaded after it) share
  const MH = (G.MHud = { els: {}, endSlot: -1, offOn: false });

  // the menus are drawn at this share of the size a landscape phone allows (more on a screen at once); the player's own factor counts from it
  const MENU_K = 0.85;
  // ---- first launch on a phone: medium graphics (a phone's own caps hold whatever is chosen: game.js MOBILE_CAP) ----
  // (mobileInit 1: a phone that played before 2026-12-12, when the first launch chose low - put to medium once; and its menus'
  // factor, counted from the larger size then, said in the new count: the same size on the screen. 3: the buttons of 2026-12-23, laid out
  // anew - places set for the old ones are dropped once, and how strong they are drawn; the hall's row of menus, i_lb, stays where it was put)
  try {
    const S = G.save.data.settings;
    if ((S.mobileInit | 0) < 3) {
      const lb = S.mLayout && S.mLayout.i_lb;
      if (S.mLayout) S.mLayout = lb ? { i_lb: lb } : {};
      S.mOpacity = undefined; if ((S.mobileInit | 0) === 2) { S.mobileInit = 3; G.save.write(); }
    }
    if ((S.mobileInit | 0) < 2) {
      if (!S.mobileInit) S.fullscreen = false;
      if (S.mMenu) S.mMenu = S.mMenu / MENU_K;
      S.mobileInit = 3; S.quality = 'med'; G.save.write(); if (G.game && G.game.applyQuality && G.game.state) G.game.applyQuality();
    }
  } catch (e) { /* ignore */ }

  // ---- emulated pointer lock ----
  I.requestLock = function () { if (!I.el || I.locked) return; I.locked = true; G.emit('lockchange', true); };
  I.exitLock = function () { if (!I.locked) return; I.locked = false; releaseAll(); G.emit('lockchange', false); };
  // fullscreen + landscape lock (both need a user gesture; where unsupported, the rotate overlay below does the job)
  I.fullscreen = function () {
    const de = doc.documentElement;
    const lock = () => { try { const p = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ } };
    try {
      if (!doc.fullscreenElement && de.requestFullscreen) { const p = de.requestFullscreen({ navigationUI: 'hide' }); if (p && p.then) p.then(lock).catch(lock); else lock(); } else lock();
    } catch (e) { lock(); }
  };

  // texts that name a key ("[4 で使用]", "Tab で…") name the on-screen button instead
  // (the four ways of the stick are one control: texts that list all four, "WASD", say "スティック" once - back / left / right name nothing)
  const TOUCH_NAME = { forward: 'スティック', back: '', left: '', right: '', jump: 'ジャンプボタン', sprint: 'スティック全押し', crouch: 'しゃがみ', reload: 'リロード',
    interact: '対象をタップ', grapple: 'グラップル', grenade: '投擲', cycleGrenade: '投擲を上へはじく', skill1: 'ULT', skill2: 'スキル1', skill3: 'スキル2', skill4: 'スキル3', skill5: 'スキル4', flask: '薬瓶', item1: '消耗品',
    w1: '武器1', w2: '武器2', w3: '近接', status: 'バッグ', inventory: 'バッグ', ping: 'ピン', zoom: '倍率' };
  // (looking the weapon over is the keyboard's only: gunlook.js; a scope's power has its own button)
  I.BIND_LIST = I.BIND_LIST.filter(([a]) => a !== 'inspect' && a !== 'zoom');
  const keyName0 = I.keyName;
  // (down, no target can be tapped: the line that offers a soul lantern names no control - its own button says it, below)
  I.keyName = (a) => (a === 'interact' && G.player && G.player.dead ? '' : a in TOUCH_NAME ? TOUCH_NAME[a] : keyName0(a));

  // ---- helpers: synthetic key / mouse events ----
  const down = new Set();
  const keyEv = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true }));
  const kd = (c) => { if (!c || down.has(c)) return; down.add(c); keyEv('keydown', c); };
  const ku = (c) => { if (down.delete(c)) keyEv('keyup', c); };
  const tapKey = (c) => { keyEv('keydown', c); setTimeout(() => keyEv('keyup', c), 45); };
  const mouseEv = (type, b) => { const e = new MouseEvent(type, { button: b, bubbles: true, cancelable: true }); e.__m = 1; window.dispatchEvent(e); };
  const bind = (a) => (G.BIND[a] && G.BIND[a][0]) || null;
  let adsOn = false, fireN = 0, fireAside = 0; // fireAside: fingers still on a fire button whose press has been set aside (asideFire)
  function setAds(on) { if (on === adsOn) return; adsOn = on; mouseEv(on ? 'mousedown' : 'mouseup', 2); }
  function fireDown() { if (fireN++ === 0) mouseEv('mousedown', 0); }
  function fireUp() { if (fireN > 0 && --fireN === 0) mouseEv('mouseup', 0); }
  // a finger lifted from a fire button; and the fire buttons held let go of for the hand's throw, which has the trigger for itself from there
  // (left held, it wound the throw the moment it was up, and the first of the two fingers lifted threw it)
  function fingerUp() { if (fireAside > 0) fireAside--; else fireUp(); }
  function asideFire() { if (fireN > 0) { fireAside += fireN; fireN = 0; mouseEv('mouseup', 0); } if (leftN > 0) { leftAside += leftN; leftN = 0; mouseEv('mouseup', 2); } }
  // the left hand's gun (js/dual.js): the button of the sights and the fire button at the left are its trigger, held as the other is
  let leftN = 0, leftAside = 0;
  const two = () => !!(G.Dual && G.player && G.player.weapons && G.Dual.on()) && !grenOn() && !castOn() && !(G.abilities.flareHeld && G.abilities.flareHeld());
  function leftDown(b) { b.left = true; if (adsOn) setAds(false); if (leftN++ === 0) mouseEv('mousedown', 2); }
  function leftUp(b) { b.left = false; if (leftAside > 0) leftAside--; else if (leftN > 0 && --leftN === 0) mouseEv('mouseup', 2); }
  function releaseAll() {
    // (a skill or a throwable in the hand is put away, not set off by its key coming up)
    if (castOn()) G.SkillCast.putAway();
    if (F) { const w = F.wind; F = null; if (w) G.GrenHold.putAway(true); if (MH.petals) MH.petals(null); btnOf('off').el.classList.remove('on'); }
    adsHeld = false; gunTap = null; gunEl.classList.remove('press');
    for (const c of [...down]) ku(c);
    if (adsOn) { adsOn = false; mouseEv('mouseup', 2); }
    leftAside = 0; if (leftN > 0) { leftN = 0; mouseEv('mouseup', 2); } for (const b of BTN) b.left = false;
    fireAside = 0; if (fireN > 0) { fireN = 0; mouseEv('mouseup', 0); }
    stick.id = null; stickEl.classList.remove('on'); stickHome();
    aimers.length = 0;
    for (const a of ['forward', 'back', 'left', 'right']) ku(bind(a));
    ku(bind('sprint'));
    for (const b of btnEls) b.classList.remove('press');
    for (const b of BTN) b.pid = null;
    tiles.clear();
  }

  // holding the fire button keeps a semi-auto / burst gun shooting as fast as it can (a phone has no fast clicking finger)
  const endFrame0 = I.endFrame;
  I.endFrame = function () { endFrame0(); if (fireN > 0 && I.locked) I.mpressed[0] = true; if (leftN > 0 && I.locked && two()) I.mpressed[2] = true; if (adsOn && two()) setAds(false); endTap(); };

  // touches that follow a real finger produce "compatibility" mouse events; while playing they must not reach the game
  ['mousedown', 'mouseup', 'mousemove', 'contextmenu'].forEach((t) => window.addEventListener(t, (e) => {
    if (e.__m) return;
    if (I.locked && e.isTrusted && performance.now() - lastTouch < 1500) { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); }
  }, true));
  window.addEventListener('contextmenu', (e) => { if (!(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) e.preventDefault(); });
  doc.addEventListener('gesturestart', (e) => e.preventDefault());

  // ---- DOM ----
  const ui = doc.createElement('div'); ui.id = 'm-ui';
  ui.innerHTML = '<div id="m-look"></div><div id="m-stickzone"></div><div id="m-stick"><svg class="md" viewBox="0 0 96 96" fill="none"></svg><span class="kn"></span></div>';
  const btnLayer = doc.createElement('div'); btnLayer.id = 'm-btns';
  const rot = doc.createElement('div'); rot.id = 'm-rotate'; rot.innerHTML = '<div><div class="mr-ic"><svg viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="1.6"/><path d="M10.6 4.6h2.8M11 19.2h2"/></svg></div><div class="mr-t">横向きにしてください</div></div>';
  const app = $('app');
  app.insertBefore(ui, $('hud'));
  app.insertBefore(btnLayer, $('screens'));
  app.appendChild(rot);
  const lookEl = $('m-look'), stickZone = $('m-stickzone'), stickEl = $('m-stick');

  // ---- the buttons' signs: thin line drawings (24 x 24), pale on the picture itself ----
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICON = {
    // a cartridge, point up
    fire: svg('<path d="M9.2 9.5 C9.2 6 10.4 3.6 12 2.6 C13.6 3.6 14.8 6 14.8 9.5"/><path d="M8.6 9.5h6.8v10.2H8.6z"/><path d="M8 19.7h8v1.9H8z"/><path d="M8.6 12.2h6.8"/>'),
    // (with a blade in the hands: a sword for the trigger, a falling cleaver's edge for the heavy blow, a shield for the guard)
    blade: svg('<path d="M20 3.6 18.8 8 10.2 16.6 7.4 13.8 16 5.2z"/><path d="M5.4 12.4l6.2 6.2M8.4 15.6 4 20"/>'),
    heavy: svg('<path d="M4.6 6.4C9.8 2.8 17 4.2 19.8 10.4 14.6 8.2 9.6 9.2 6.2 13.4"/><path d="M6.2 13.4 4.6 6.4M12.6 13v7.4M9.4 17.4l3.2 3.2 3.2-3.2"/>'),
    guard: svg('<path d="M12 3 19 5.8v5.6c0 4.7-2.9 7.8-7 9.6-4.1-1.8-7-4.9-7-9.6V5.8z"/><path d="M12 6.4v11"/>'),
    // (on the 二輪兵's motorcycle: swung round, sent straight on, its sweep along the floor)
    bswing: svg('<circle cx="8" cy="16" r="4.6"/><circle cx="8" cy="16" r="1.1" class="f"/><path d="M9 5.4c6.2 0 10.6 4.4 10.6 10.8M19.6 16.2l-2.8-2.6M19.6 16.2l2.2-3.2"/>'),
    bdash: svg('<circle cx="15.6" cy="14.6" r="4.8"/><circle cx="15.6" cy="14.6" r="1.1" class="f"/><path d="M2.8 9.6h7M2.8 14.6h5M2.8 19.4h9"/>'),
    bsweep: svg('<ellipse cx="12" cy="15" rx="9" ry="4.6"/><path d="M12 6.4v5M9.4 9.4 12 12l2.6-2.6"/>'),
    // the sight picture: a ring, its cross and a dot
    ads: svg('<circle cx="12" cy="12" r="6.6"/><path d="M12 2.4v5M12 16.6v5M2.4 12h5M16.6 12h5"/><circle cx="12" cy="12" r="1.2" class="f"/>'),
    // (a throwable in the hand: the low throw; one of the skills: turned, or its last place taken back)
    lob: svg('<path d="M4 17.5C7 9.5 13 7.5 18.6 12.4"/><path d="M19.4 7.4v5.4H14"/><circle cx="4.6" cy="19" r="1.5" class="f"/>'),
    turn: svg('<path d="M4.6 10.4A7.8 7.8 0 0 1 18.4 7.6M19.4 13.6A7.8 7.8 0 0 1 5.6 16.4"/><path d="M18.8 3.4v4.6h-4.6M5.2 20.6V16h4.6"/>'),
    back: svg('<path d="M9 5 4.4 9.6 9 14.2"/><path d="M4.8 9.6h9a5.2 5.2 0 0 1 0 10.4H9.4"/>'),
    jump: svg('<path d="M5.5 5h13M5.5 13.5 12 8l6.5 5.5M5.5 19 12 13.5l6.5 5.5"/>'),
    crouch: svg('<path d="M5.5 5 12 10.5 18.5 5M5.5 10.5 12 16l6.5-5.5M5.5 19h13"/>'),
    slide: svg('<path d="M3.5 19h17M5.5 5.5 15 14M15 7.5V14H8.5"/>'),
    pile: svg('<path d="M12 2.8v11M7.6 9.6 12 14.2l4.4-4.6M3.5 19.5h5l1.6-2.6M20.5 19.5h-5l-1.6-2.6"/>'),
    reload: svg('<path d="M19 12.6A7.1 7.1 0 1 1 16.7 6.8"/><path d="M17.4 2.8v4.4H13"/>'),
    use: svg('<path d="M8 12.5V5.2a1.3 1.3 0 0 1 2.6 0V11"/><path d="M10.6 10V3.8a1.3 1.3 0 0 1 2.6 0V11"/><path d="M13.2 10.2V5a1.3 1.3 0 0 1 2.6 0v6.6"/><path d="M15.8 9.4a1.3 1.3 0 0 1 2.6 0v4.4c0 4.4-2.6 7.6-6.6 7.6-2.6 0-4.2-1.3-5.4-3.4L4.2 14.4a1.3 1.3 0 0 1 2.2-1.4L8 15"/>'),
    pause: svg('<path d="M3 6h18M3 12h18M3 18h18"/>'),
    // a satchel: flap, strap, buckle
    bag: svg('<path d="M4.2 9.4h15.6v10.4a1.2 1.2 0 0 1-1.2 1.2H5.4a1.2 1.2 0 0 1-1.2-1.2z"/><path d="M4.2 9.4 6 5.6h12l1.8 3.8M8.6 5.6V3.8h6.8v1.8M10 9.4v3.8h4V9.4"/>'),
    ping: svg('<path d="M12 21.4s-6.4-6.2-6.4-11a6.4 6.4 0 0 1 12.8 0c0 4.8-6.4 11-6.4 11z"/><circle cx="12" cy="10.4" r="2.2"/>'),
    x: svg('<path d="M4.5 4.5l15 15M19.5 4.5l-15 15"/>'),
    // how a skill is set off: held to gather it, set where it is shown, pressed again
    charge: svg('<path d="M5 19v-4M12 19v-8M19 19V5" stroke-width="3.4"/>'),
    place: svg('<ellipse cx="12" cy="14" rx="9" ry="5"/><path d="M12 3v10M9 10.4l3 3 3-3"/>'),
    finish: svg('<circle cx="8.6" cy="12" r="5.6"/><circle cx="15.4" cy="12" r="5.6"/>'),
  };
  // a small lozenge; the thin rim of a round button d wide, a lozenge on each side it can be flicked to
  const loz = (x, y, r, c) => `<path${c ? ` class="${c}"` : ''} d="M${x} ${y - r}l${r} ${r}-${r} ${r}-${r}-${r}z"/>`;
  const rim = (d, to, w) => { const c = d / 2, at = { up: [c, 0.8], down: [c, d - 0.8], left: [0.8, c], right: [d - 0.8, c] };
    return `<svg class="md" viewBox="0 0 ${d} ${d}" fill="none"><circle class="hr" cx="${c}" cy="${c}" r="${c - 0.8}" stroke-width="${w || 1.1}"/>${(to || []).map((n) => loz(at[n][0], at[n][1], 2.7, 'lz')).join('')}</svg>`; };
  // ---- buttons (sizes and offsets in "p", 1 p = viewport height / 390) ----
  // side: r = measured from the right edge, l = from the left; by = centre height above the bottom; ty = centre below the top. Measured inside the
  // screen's safe area (the notch, the rounded corners and the home bar are kept clear). t: its name in the layout editor. d, u: pressed, let go.
  // look: a finger on it steers the view too. flick: it is flicked (below). only: is there one at all; sh: is it shown just now.
  // cls mv: what stays plain to see while a skill is in the hand (the moves)
  const grenOn = () => !!(G.GrenHold && G.GrenHold.active()), castOn = () => !!(G.SkillCast && G.SkillCast.active());
  const BTN = [
    { id: 'fire', ic: 'fire', t: '射撃', s: 80, side: 'r', x: 108, by: 98, cls: 'fire', w: 1.8, d: fireDown, u: fingerUp, look: true, in: `<svg class="md" viewBox="0 0 80 80" fill="none"><circle class="pr" cx="40" cy="40" r="39.2" pathLength="100" transform="rotate(-90 40 40)"/></svg>${ICON.reload.replace('<svg ', '<svg class="rl" ')}<i class="pc"></i><b class="n"></b><small></small>` },
    { id: 'fireL', ic: 'fire', t: '左の射撃', s: 56, side: 'l', x: 64, by: 200, cls: 'fire', d() { if (two()) leftDown(this); else fireDown(); }, u() { if (this.left) leftUp(this); else fingerUp(); }, look: true, only: () => opts().mFireL !== false },
    { id: 'ads', ic: 'ads', t: '構え', s: 46, side: 'r', x: 192, by: 58, d() { if (two()) leftDown(this); else adsDown(); }, u() { if (this.left) leftUp(this); else adsUp(); }, get look() { return two(); }, in: '<b class="n"></b><em class="hn">左</em>' },
    // (only with a scope of two powers on the gun in hand: 可変スコープ)
    { id: 'zoom', t: '倍率', s: 38, side: 'r', x: 138, by: 28, sh: () => { const P = G.player, W = G.weapons; return !!(P && !P.meleeMode && P.weapon && W.curStats && W.curStats.vario && !grenOn() && !castOn()); }, d: () => G.weapons.varioFlip(), in: '<span class="t"></span>' },
    { id: 'tech', t: 'スキル', s: 68, side: 'r', x: 194, by: 144, cls: 'art', flick: true, bare: true },
    { id: 'jump', ic: 'jump', t: 'ジャンプ', s: 50, side: 'r', x: 40, by: 160, cls: 'mv', d: () => kd(bind('jump')), u: () => ku(bind('jump')), in: '<span class="t"></span>' },
    { id: 'crouch', ic: 'crouch', t: 'しゃがみ', s: 48, side: 'r', x: 38, by: 48, cls: 'mv', d: () => kd(bind('crouch')), u: () => ku(bind('crouch')), in: '<span class="t"></span>' },
    { id: 'hook', t: 'グラップル', s: 50, side: 'r', x: 114, by: 194, cls: 'mv art', d: () => kd(bind('grapple')), u: () => ku(bind('grapple')), in: '<i class="pc"></i><span class="t"></span>' },
    { id: 'nade', t: '投擲', s: 44, side: 'r', x: 188, by: 233, cls: 'art', to: ['up'], flick: true, in: '<i class="pc"></i><span class="c"></span>' },
    { id: 'end', t: '締め', s: 48, side: 'r', x: 286, by: 144, cls: 'art mv endb', bare: true, sh: () => MH.endSlot >= 0, d: () => { const i = MH.endSlot; if (i >= 0) tapKey(bind('skill' + (i + 1))); }, in: '<svg class="md" viewBox="0 0 48 48" fill="none"><circle class="hr" cx="24" cy="24" r="23"/><circle class="pr" cx="24" cy="24" r="23" pathLength="100" transform="rotate(-90 24 24)"/></svg><i class="pc"></i><span class="c"></span><em>締め</em>' },
    { id: 'reload', ic: 'reload', t: 'リロード', s: 44, side: 'r', x: 252, by: 96, cls: 'mv', d: () => { const P = G.player; if (P && (P.meleeMode || (G.Bike && G.Bike.on()))) kd(bind('reload')); else tapKey(bind('reload')); }, u: () => ku(bind('reload')) },
    { id: 'off', ic: 'x', t: '解除', s: 54, side: 'r', x: 66, by: 286, cls: 'off mv', sh: () => MH.offOn, d: () => putOff(), in: '<em>解除</em>' },
    { id: 'use', ic: 'use', t: '調べる', s: 46, side: 'r', x: 302, by: 92, cls: 'mv', sh: () => !!((G.mHoldUse && G.mHoldUse()) || (opts().mUseBtn && lastUse)), d: () => kd(bind('interact')), u: () => ku(bind('interact')) },
    // a boon's cards put aside: brought back (game.js GM.boonBack)
    { id: 'boon', t: '加護を選ぶ', s: 38, side: 'r', x: 32, ty: 70, cls: 'mv', sh: () => { const g = GMr(); return !!(g && g.boonAway && !g.bout && g.boonAway().length); }, d: () => { asPlaying(); GMr().boonBack(); }, in: '<svg class="md" viewBox="0 0 38 38"><path d="M19 8 L22 16 L30 19 L22 22 L19 30 L16 22 L8 19 L16 16 Z" fill="#1b1408"/></svg><em class="ba">加護を選ぶ</em>' },
    // (a ping: two taps on the view do it too, wherever the game has its key)
    { id: 'ping', ic: 'ping', t: 'ピン', s: 40, side: 'r', x: 40, by: 214, only: () => !!bind('ping') && !!opts().mPing, d: () => { const k = bind('ping'); if (k) tapKey(k); } },
    { id: 'pause', ic: 'pause', t: 'ポーズ', s: 46, side: 'r', x: 40, ty: 26, cls: 'sys', bare: true, d: () => { asPlaying(); tapKey('KeyI'); } },
    { id: 'bag', ic: 'bag', t: 'バッグ', s: 46, side: 'r', x: 86, ty: 26, cls: 'sys', bare: true, d: () => { asPlaying(); if (G.InvUI && G.InvUI.isOpen()) G.InvUI.close(); else tapKey(bind('status') || 'Tab'); } },
  ];
  const btnOf = (id) => BTN.find((b) => b.id === id);
  // (the game's keys only answer in the state they expect: a button on screen means the state is "playing" even if the game was left in "resuming")
  function asPlaying() { const GM = GMr(); if (GM && GM.state === 'resuming') { GM.state = 'playing'; G.ui.clearScreen(); } }
  const buzz = (n) => { if (navigator.vibrate && !opts().mNoVib) { try { navigator.vibrate(n); } catch (er) { /* ignore */ } } };
  // the sights: a press takes them up, the next puts them down. With a blade: the heavy blow. With a throwable or the flare in the hand: held, the low throw.
  // With a skill in the hand: turned, its last place taken back, or put away (skillcast.js, as the PC's right button)
  let adsHeld = false;
  function adsDown() {
    const P = G.player;
    if (castOn()) { I.mpressed[2] = true; return; }
    if (P && (P.meleeMode || (G.EngRobot && G.EngRobot.riding())) && !grenOn()) { adsOn = false; mouseEv('mousedown', 2); setTimeout(() => mouseEv('mouseup', 2), 70); }
    else if (grenOn() || (G.abilities.flareHeld && G.abilities.flareHeld())) { setAds(false); adsHeld = true; mouseEv('mousedown', 2); }
    else setAds(!adsOn);
  }
  function adsUp() { if (adsHeld) { adsHeld = false; mouseEv('mouseup', 2); } }
  const btnEls = [];
  for (const b of BTN) {
    const el = doc.createElement('div'); el.className = 'mb ' + (b.cls || ''); el.dataset.id = b.id;
    // (.mx: its inside, drawn at the size of the table and scaled to the button's; .mi: its sign, which the guide's cards show too)
    el.innerHTML = `<div class="mx" style="width:${b.s}px;height:${b.s}px">${b.bare ? '' : rim(b.s, b.to, b.w)}${b.ic ? `<span class="mi">${ICON[b.ic]}</span>` : ''}${b.in || ''}</div>`;
    btnLayer.appendChild(el); btnEls.push(el); b.el = el; b.mx = el.firstChild; b.pid = null; MH.els[b.id] = el;
    // A press ends when its own pointer lets go, wherever that is heard: the pause and bag buttons vanish under the finger the moment the menu opens, and a pointerup that
    // never reaches a hidden button used to leave it "held" for good (its next taps were ignored).
    b.end = (e) => { if (b.pid === null || (e && e.pointerId !== b.pid)) return; const id = b.pid; b.pid = null; lastTouch = performance.now(); if (b.look) aimEnd({ pointerId: id }); el.classList.remove('press'); if (b.flick) flickEnd(e || null, !e); else if (b.u) b.u(); };
    el.addEventListener('pointerdown', (e) => {
      if (b.pid !== null) b.end();
      b.pid = e.pointerId; lastTouch = performance.now();
      if (b.look) aimAdd(e, false);
      try { el.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
      e.preventDefault(); el.classList.add('press');
      if (b.flick) flickDown(b, e); else if (b.d) b.d();
      buzz(8);
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId !== b.pid) return; if (b.flick) flickMove(e); else if (b.look) aimMove(e); });
    el.addEventListener('pointerup', b.end); el.addEventListener('pointercancel', b.end); el.addEventListener('lostpointercapture', b.end);
  }
  // the same for anything that ended somewhere else: every finger that lifts lets go of what it held (after the elements' own handlers have run)
  const liftAll = (e) => {
    for (const b of BTN) b.end(e);
    if (e.pointerId === stick.id) stickEnd(e);
    if (aimers.some((a) => a.id === e.pointerId)) aimEnd(e);
    if (tiles.has(e.pointerId)) tileEnd(e);
  };
  window.addEventListener('pointerup', liftAll); window.addEventListener('pointercancel', liftAll);

  // ---- the two buttons that are flicked ----
  // The skills: the ultimate up, the first three left, down and right, the fourth in the middle (with no fourth, the first there is). A finger put on it
  // brings up what lies each way (mobilehud.js petals); let go in the middle or a way out, that skill goes off. One that is gathered or set down on a
  // spot is taken in the hand while the finger stays down: from then on the finger steers the view, and letting go sets it off - or, let go over the
  // mark 解除, puts it away. The game's own keys do all of it (skillcast.js, held by its key): here only when they go down and come up.
  // The throwables: a tap takes one up (the trigger throws it); held, it is wound up, the finger aims, let go throws; up: the next kind (held: the wheel).
  const SLOT = { up: 0, left: 1, down: 2, right: 3 };
  const skills = () => (G.player && G.player.skills) || [];
  MH.midSlot = () => { const s = skills(); for (const i of [4, 1, 2, 3]) if (s[i]) return i; return -1; };
  const slotOf = (n) => { const i = n === 'mid' ? MH.midSlot() : n in SLOT ? SLOT[n] : -1; return i >= 0 && skills()[i] ? i : -1; };
  const holds = (i) => { const sk = skills()[i], S = G.SkillCast; if (!sk || !S) return false; const k = S.kind(sk.id); return (k === 'charge' || k === 'place' || k === 'peek') && G.abilities.ready(sk); };
  const FLICK = 18; // (how far a finger goes, in p, to mean a way)
  const now = () => performance.now();
  let F = null, flickT = 0; // F: the finger down on one of them. sel: 'mid', a way, or null (come back to the middle: nothing); key: the key it holds down
  function petals(on) { if (F) F.pets = on; MH.petals(on && F ? F.b.id : null, F ? F.sel : null); }
  function flickDown(b, e) {
    if (F) flickEnd(null, true);
    F = { b, pid: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: now(), sel: 'mid', selT: now(), out: false, key: null, held: false, off: false, dead: false, pets: false, wind: 0 };
    // (one set down at several spots is still in the hand between two of them: the finger goes on with it at once)
    if (b.id === 'tech' && castOn() && !G.SkillCast.now().T.press) take(G.SkillCast.now().slot);
    if (!flickT) flickT = setInterval(flickTick, 16);
  }
  function take(i) { F.slot = i; F.key = bind('skill' + (i + 1)); F.keyT = now(); F.keyN = frameN(); kd(F.key); }
  // (its key let go without setting it off: put away first. The press itself taken back too, if no frame has read it yet)
  function dropKey(k) { I.pressed[k] = false; if (G.SkillCast) G.SkillCast.putAway(); ku(k); }
  function flickDead() { const f = F; if (!f) return; f.dead = true; aimEnd({ pointerId: f.pid }); petals(false); if (f.key) { ku(f.key); f.key = null; } if (f.wind === 2) fireUp(); f.wind = 0; }
  const inHand = (f) => { petals(false); aimAdd({ pointerId: f.pid, clientX: f.x, clientY: f.y }, false, true); buzz(10); };
  // Taken as gone off only when the game has had the frames to take it up: by the clock alone, frames of 0.15 s or one long one let the key go
  // under a finger still held, and the skill (or the throwable) went off at once, ungathered
  const frameN = () => G.game.frameN | 0;
  const coming = (f) => { const S = G.SkillCast.now(); return frameN() - f.keyN < 3 || !!(S && S.slot === f.slot); };
  const riteAt = (i) => { const s = G.player.skills[i]; return !!s && (s.id === 'sk_sacrament' || s.id === 'sk_build'); };
  function flickTick() {
    const f = F, t = now();
    if (!f) { clearInterval(flickT); flickT = 0; return; }
    if (f.dead || f.wheel) return;
    if (f.b.id === 'tech') {
      if (f.key) {
        const on = castOn();
        if (on && !f.held) { f.held = true; f.heldT = t; inHand(f); }
        else if (!on && (f.held || (t - f.keyT > 450 && !coming(f)))) flickDead(); // (it went off, or was put away by something else: a stagger, the fall, a screen)
        return;
      }
      const i = f.sel ? slotOf(f.sel) : -1;
      // (神聖魔法: held, the wheel of its rites; the finger turns it)
      if (i >= 0 && riteAt(i) && t - f.selT >= 200) { f.wheel = true; f.key = bind('skill' + (i + 1)); f.keyT = t; petals(false); kd(f.key); return; }
      if (i >= 0 && holds(i) && t - f.selT >= (f.sel === 'mid' ? 240 : 60)) return take(i);
    } else {
      if (f.sel === 'up' && t - f.selT > 150 && G.abilities.grenOwned().length && G.abilities.grenAny()) { f.wheel = true; f.key = bind('grenade'); f.keyT = t; petals(false); kd(f.key); return; }
      if (f.sel === 'mid' && !f.wind && t - f.t0 > 200 && G.abilities.grenThrow()) { f.wind = 1; f.windT = t; f.windN = frameN(); asideFire(); inHand(f); if (!grenOn()) tapKey(bind('grenade')); }
      if (f.wind === 1) { if (G.GrenHold.idle()) { f.wind = 2; f.windT = t; f.windN = frameN(); fireDown(); } else if (t - f.windT > 1200 && frameN() - f.windN > 24) flickDead(); return; } // (24: 1.2 s of the game's own time at its longest step)
      if (f.wind === 2) { if (t - f.windT > 300 && frameN() - f.windN > 2 && !G.GrenHold.winding()) flickDead(); return; }
    }
    if (!f.pets && t - f.t0 > 90) petals(true);
  }
  function flickSel(f, n) { if (n === f.sel) return; f.sel = n; f.selT = now(); if (n && n !== 'mid') f.out = true; if (f.pets) petals(true); }
  function flickMove(e) {
    const f = F; if (!f || e.pointerId !== f.pid) return;
    const u = pu(), dx = e.clientX - f.x0, dy = e.clientY - f.y0;
    const way = Math.hypot(dx, dy) < FLICK * u ? null : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    const mx = e.clientX - f.x, my = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
    if (f.dead) return;
    if (f.wheel) { I.mx += mx; I.my += my; return; }
    if (f.held || f.wind) {
      // (the middle's one taken up while the finger was still making up its mind: for half a second a way out still means that way)
      if (f.held && f.sel === 'mid' && way && now() - f.heldT < 500 && slotOf(way) >= 0 && slotOf(way) !== f.slot) { const k = f.key; f.key = null; f.held = false; aimEnd({ pointerId: f.pid }); dropKey(k); flickSel(f, way); petals(true); return; }
      aimMove(e);
      const [ox, oy] = centre(btnOf('off')), off = Math.hypot(e.clientX - ox, e.clientY - oy) < sizeOf(btnOf('off')) / 2 + 16 * u;
      if (off !== f.off) { f.off = off; btnOf('off').el.classList.toggle('on', off); buzz(8); }
      return;
    }
    if (f.key) { if (!way || way === f.sel || slotOf(way) < 0) return; const k = f.key; f.key = null; dropKey(k); }
    flickSel(f, way || (f.out ? null : 'mid'));
  }
  function flickEnd(e, cut) {
    const f = F; if (!f || (e && e.pointerId !== f.pid)) return;
    petals(false); F = null; aimEnd({ pointerId: f.pid });
    btnOf('off').el.classList.remove('on');
    const off = cut || f.off || !e || e.type !== 'pointerup';
    if (f.wheel && f.b.id === 'tech') { ku(f.key); return; }
    if (f.wheel) {
      // (let go before the wheel came up: the next kind, not one taken in the hand)
      if (now() - f.keyT < 235) { G.abilities.press = null; I.pressed[f.key] = false; ku(f.key); if (!off) tapKey(bind('cycleGrenade')); } else ku(f.key);
      return;
    }
    if (f.dead) return;
    if (f.b.id === 'tech') {
      if (f.key) { if (off) dropKey(f.key); else ku(f.key); return; }
      if (off) return;
      const i = f.sel ? slotOf(f.sel) : -1;
      if (i >= 0) tapKey(bind('skill' + (i + 1)));
      else if (f.sel === 'mid' && skills().some(Boolean)) { MH.petals('tech', null); clearTimeout(MH._peek); MH._peek = setTimeout(() => { if (!F) MH.petals(null); }, 900); }
      return;
    }
    if (f.wind === 2) { fireUp(); if (off) G.GrenHold.putAway(true); return; }
    if (f.wind === 1) { if (off) setTimeout(() => G.GrenHold.putAway(true), 90); else throwSoon(); return; }
    if (off) return;
    if (f.sel === 'mid') tapKey(bind('grenade')); else if (f.sel === 'up') tapKey(bind('cycleGrenade'));
  }
  // (held, and let go before the hand was ready with it: thrown as soon as it is)
  function throwSoon() {
    const t0 = now(); let t1 = 0;
    const id = setInterval(() => {
      const t = now();
      if (t1) { if (t - t1 > 140) { clearInterval(id); fireUp(); } return; }
      if (G.GrenHold.idle()) { t1 = t; fireDown(); } else if (t - t0 > 1200) clearInterval(id);
    }, 16);
  }
  // the mark 解除, tapped (one in the hand between two of its spots; a second finger while the first still holds it)
  function putOff() {
    if (F && (F.key || F.wind) && !F.wheel) { const f = F, k = f.key, w = f.wind; f.key = null; f.wind = 0; flickDead(); if (k) dropKey(k); if (w === 2) fireUp(); if (w) G.GrenHold.putAway(true); return; }
    if (castOn()) G.SkillCast.putAway();
    { const r = MH.ready(); if (r && r.i >= 0) tapKey(bind('skill' + (r.i + 1))); }
    if (grenOn()) { const n = fireN; G.GrenHold.putAway(true); if (n > 0) { fireN = 0; mouseEv('mouseup', 0); } }
  }
  // the extra "inventory close" button while the bag is open
  const closeBtn = doc.createElement('div'); closeBtn.id = 'm-close'; closeBtn.textContent = '✕ 閉じる';
  closeBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const GM = GMr();
    if (G.InvUI && G.InvUI.isOpen()) G.InvUI.close(); // (the bag itself closes, whatever state the game thinks it is in)
    else if (GM && GM.state === 'inv') GM.resume();
    else tapKey(bind('status') || 'Tab');
  });
  app.insertBefore(closeBtn, $('screens'));
  // Down in a shared run with a soul lantern left: the PC burns it with the interact key, a phone with this button (G.mLantern, set by
  // whoever has lanterns to burn: the count left once it may be burned, else 0). The key is held while the finger is down, as the PC's is.
  // The same button gives up a wait by a hold of that key (G.mGive: { say, k: how far, 0-1 }, null when there is none), filling as it is held.
  const lanBtn = doc.createElement('div'); lanBtn.id = 'm-lantern';
  lanBtn.innerHTML = `<span class="mi">${svg('<path d="M9 4.2h6M10 4.2V2.6h4v1.6"/><path d="M7.4 7.4h9.2l-1 11.2H8.4z"/><path d="M6.6 21.2h10.8"/><path d="M12 10.6c1.5 1.6 1.9 2.9 1.2 4.2-.5.9-1.9.9-2.4 0-.7-1.3-.3-2.6 1.2-4.2z" class="f"/>')}</span><b>灯火で復活</b><small></small>`;
  btnLayer.appendChild(lanBtn);
  let lanPid = null, lanN = -1;
  lanBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); lastTouch = performance.now(); lanPid = e.pointerId;
    try { lanBtn.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    lanBtn.classList.add('press'); kd(bind('interact'));
    if (navigator.vibrate && !opts().mNoVib) { try { navigator.vibrate(12); } catch (er) { /* ignore */ } }
  });
  const lanEnd = (e) => { if (lanPid === null || (e && e.pointerId !== lanPid)) return; lanPid = null; lanBtn.classList.remove('press'); ku(bind('interact')); };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lanBtn.addEventListener(t, lanEnd);
  function lanTick() {
    const lan = (G.mLantern && G.mLantern()) | 0, give = !lan && G.mGive ? G.mGive() : null, n = give ? -1 : lan;
    if (give) lanBtn.style.setProperty('--k', give.k.toFixed(3));
    if (n === lanN) return;
    lanN = n; lanBtn.classList.toggle('on', n !== 0); lanBtn.classList.toggle('give', n < 0);
    if (!n) { lanEnd(); return; }
    lanBtn.querySelector('b').textContent = give ? give.say : '灯火で復活';
    lanBtn.querySelector('small').textContent = give ? '' : `残り ${n}灯`;
  }


  // ---- look ----
  // Only one finger steers the view, however many are on the glass. The finger that holds a skill or a throwable aims it, before any other. A finger on the
  // look area beats a finger on a fire button, and among equals the first one down keeps it: press fire with the index finger while the thumb aims and the
  // aim stays with the thumb; lift the thumb and the next finger takes over without a jump.
  const LOOK_K = 2.3;
  function addLook(dx, dy) { I.mx += dx * LOOK_K; I.my += dy * LOOK_K; }
  const aimers = [];
  const aimOwner = () => aimers.find((a) => a.first) || aimers.find((a) => a.area) || aimers[0];
  function aimAdd(e, area, first) { aimers.push({ id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), area, first: !!first }); }
  function aimMove(e) {
    const a = aimers.find((q) => q.id === e.pointerId); if (!a) return;
    if (a === aimOwner()) addLook(e.clientX - a.x, e.clientY - a.y);
    a.x = e.clientX; a.y = e.clientY;
  }
  function aimEnd(e) { const i = aimers.findIndex((q) => q.id === e.pointerId); if (i < 0) return null; return aimers.splice(i, 1)[0]; }
  lookEl.addEventListener('pointerdown', (e) => {
    lastTouch = performance.now(); e.preventDefault();
    aimAdd(e, true);
    try { lookEl.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
  });
  lookEl.addEventListener('pointermove', aimMove);
  // a tap on the view: what lies there is used; two taps, where nothing was: a ping there. With a skill in the hand: it is turned
  let tapT = -1e9, tapX = 0, tapY = 0, tapUsed = false;
  const lookEnd = (e) => {
    const a = aimEnd(e), t = performance.now(); lastTouch = t;
    if (!a || e.type !== 'pointerup' || t - a.t0 >= 280 || Math.hypot(e.clientX - a.x0, e.clientY - a.y0) >= 14) return;
    if (castOn()) { const s = G.SkillCast.now(); if (s.T.turn || (s.pts && s.pts.length)) I.mpressed[2] = true; return; }
    if (bind('ping') && !tapUsed && t - tapT < 330 && Math.hypot(e.clientX - tapX, e.clientY - tapY) < 44) { tapT = -1e9; pingAt(e.clientX, e.clientY); return; }
    tapT = t; tapX = e.clientX; tapY = e.clientY; tapUsed = false;
    tapTarget(e.clientX, e.clientY);
  };
  lookEl.addEventListener('pointerup', lookEnd); lookEl.addEventListener('pointercancel', lookEnd);
  const rayAt = (x, y) => { const c = G.camera; return new THREE.Vector3(x / window.innerWidth * 2 - 1, -(y / window.innerHeight) * 2 + 1, 0.5).unproject(c).sub(c.position).normalize(); };
  // (G.mPingDir: the way the ping goes, for the one frame that reads its key; coop/team.js)
  function pingAt(x, y) { const GM = GMr(), k = bind('ping'); if (!k || !GM || GM.state !== 'playing' || !I.locked) return; G.mPingDir = rayAt(x, y); I.pressed[k] = true; }

  // ---- tapping what you want to search, open or talk to ----
  // The game picks what can be used from where the crosshair points, so a tap asks it the same question about the tapped spot: for one unseen frame the view points
  // there (nothing is drawn in that frame); if the game finds something, the view stays on it and it is used (a search then goes on as long as you keep looking at it),
  // otherwise the view goes back as if nothing had happened.
  let lastUse = null, tap = null;
  const showI = G.ui.showInteract;
  G.ui.showInteract = function (o) { lastUse = o; return showI.call(G.ui, o); };
  function tapTarget(x, y) {
    const GM = GMr(), P = G.player;
    if (!GM || GM.state !== 'playing' || !I.locked || tap || P.dead) return;
    holdFrame();
    const v = rayAt(x, y);
    tap = { yaw: P.yaw, pitch: P.pitch };
    P.yaw = Math.atan2(-v.x, -v.z); P.pitch = Math.asin(Math.max(-1, Math.min(1, v.y)));
  }
  // (the renderer only exists once the game has booted)
  function holdFrame() {
    const R = G.renderer; if (!R || R._mHold) return;
    R._mHold = true;
    const render0 = R.render, clear0 = R.clear;
    R.render = function (a, b) { if (!tap) render0.call(R, a, b); };
    R.clear = function (a, b, c) { if (!tap) clear0.call(R, a, b, c); };
  }
  const endTap = () => {
    if (G.mPingDir) G.mPingDir = null;
    if (!tap) return;
    const t = tap; tap = null;
    if (lastUse) { tapUsed = true; const k = bind('interact'); if (k) I.pressed[k] = true; }
    else { const P = G.player; P.yaw = t.yaw; P.pitch = t.pitch; }
  };

  // ---- the stick: it rests at the lower left, and comes under the thumb wherever that is put down ----
  const stick = { id: null, ox: 0, oy: 0 };
  const stickR = () => 52 * pu() * (opts().mStick || 1);
  function stickHome() { stickEl.style.left = sa.l + 96 * pu() + 'px'; stickEl.style.top = window.innerHeight - sa.b - 98 * pu() + 'px'; stickEl.lastElementChild.style.transform = ''; }
  function stickSet(dx, dy) {
    const R = stickR(), len = Math.hypot(dx, dy), k = len > R ? R / len : 1, nx = dx * k, ny = dy * k;
    stickEl.lastElementChild.style.transform = `translate(${nx}px, ${ny}px)`;
    const dz = 0.26 * R;
    (ny < -dz ? kd : ku)(bind('forward')); (ny > dz ? kd : ku)(bind('back'));
    (nx < -dz ? kd : ku)(bind('left')); (nx > dz ? kd : ku)(bind('right'));
    // pushed all the way forward = sprint
    (ny < -0.82 * R && Math.abs(nx) < 0.7 * R ? kd : ku)(bind('sprint'));
  }
  stickZone.addEventListener('pointerdown', (e) => {
    lastTouch = performance.now(); e.preventDefault();
    if (stick.id !== null) return;
    stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY;
    try { stickZone.setPointerCapture(stick.id); } catch (er) { /* ignore */ }
    stickEl.style.left = stick.ox + 'px'; stickEl.style.top = stick.oy + 'px'; stickEl.classList.add('on');
    stickSet(0, 0);
  });
  stickZone.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) stickSet(e.clientX - stick.ox, e.clientY - stick.oy); });
  const stickEnd = (e) => {
    if (e.pointerId !== stick.id) return;
    stick.id = null; lastTouch = performance.now(); stickEl.classList.remove('on'); stickHome();
    for (const a of ['forward', 'back', 'left', 'right', 'sprint']) ku(bind(a));
  };
  stickZone.addEventListener('pointerup', stickEnd); stickZone.addEventListener('pointercancel', stickEnd);

  // ---- what of the HUD is pressed too: health (the flask: a sip, held the wheel), the pocket beside it, the panel of a thing near you ----
  const hud = $('hud');
  const tileCode = (el) => {
    const U = G.ui, ab = el.closest('.ab');
    if (ab) { const k = U.itEls ? U.itEls.indexOf(ab) : -1; return ab === U.flEl ? bind('flask') : k >= 0 ? bind('item' + (k + 1)) : null; }
    return el.closest('#hp-wrap') ? bind('flask') : el.closest('#interact-panel') ? bind('interact') : null;
  };
  const tiles = new Map(); // pointerId -> { code, x, y, look }
  hud.addEventListener('pointerdown', (e) => {
    const code = e.target.closest && tileCode(e.target); if (!code) return;
    lastTouch = performance.now(); e.preventDefault();
    tiles.set(e.pointerId, { code, x: e.clientX, y: e.clientY, look: code === bind('interact') });
    try { e.target.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    kd(code); buzz(8);
  });
  hud.addEventListener('pointermove', (e) => {
    const t = tiles.get(e.pointerId); if (!t) return;
    // holding one opens its wheel; the finger then steers it exactly like the mouse does
    const dx = e.clientX - t.x, dy = e.clientY - t.y; t.x = e.clientX; t.y = e.clientY;
    if (t.look) addLook(dx, dy); else { I.mx += dx; I.my += dy; }
  });
  const tileEnd = (e) => { const t = tiles.get(e.pointerId); if (!t) return; tiles.delete(e.pointerId); lastTouch = performance.now(); ku(t.code); };
  hud.addEventListener('pointerup', tileEnd); hud.addEventListener('pointercancel', tileEnd);

  // ---- the weapon in hand, beside health: a tap takes up the next one, a flick to a side the next or the one before (the PC's mouse wheel) ----
  const gunEl = doc.createElement('div'); gunEl.id = 'm-gun'; gunEl.className = 'm-avoid';
  gunEl.innerHTML = '<div class="mx"><u><i class="pc"></i><b></b></u><s><i class="pc"></i><b></b></s><i class="pc g"></i><span></span><em class="dur-line"></em></div>';
  btnLayer.appendChild(gunEl); MH.gun = gunEl;
  let gunTap = null;
  gunEl.addEventListener('pointerdown', (e) => { e.preventDefault(); lastTouch = performance.now(); gunTap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }; gunEl.classList.add('press'); buzz(8); try { gunEl.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } });
  // (two guns or one: a flick up or down, or held - js/dual.js)
  const gunEnd = (e) => {
    if (!gunTap || e.pointerId !== gunTap.id) return;
    const g = gunTap, dx = e.clientX - g.x, dy = e.clientY - g.y; gunTap = null; lastTouch = performance.now(); gunEl.classList.remove('press');
    if (e.type !== 'pointerup' || !I.locked || !GMr() || GMr().state !== 'playing') return;
    if (Math.abs(dx) >= FLICK * pu() && Math.abs(dx) > Math.abs(dy)) I.wheel += dx > 0 ? -1 : 1;
    else if (G.Dual && G.Dual.can() && (Math.abs(dy) >= FLICK * pu() || performance.now() - g.t >= 400)) G.Dual.flip();
    else if (performance.now() - g.t < 400) I.wheel += 1;
  };
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, gunEnd);

  // ---- the bag: an item being carried turns when a second finger taps (the R key of the PC) ----
  // The bag follows its dragging finger through window-wide pointer events that do not ask which finger moved, so the second finger's own events are kept from it.
  let dragPid = null, turnPid = null;
  // (the carrying finger gone - lifted, or taken by the system: whatever is left of its ghost must not swallow the next touch)
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, (e) => { if (e.pointerId === dragPid) dragPid = null; }, true);
  window.addEventListener('pointerdown', (e) => {
    if (!doc.querySelector('.iv-ghost') || dragPid === null) { dragPid = e.pointerId; turnPid = null; return; }
    if (e.pointerId === dragPid) return;
    turnPid = e.pointerId; e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault();
    keyEv('keydown', 'KeyR'); setTimeout(() => keyEv('keyup', 'KeyR'), 40);
  }, true);
  for (const t of ['pointermove', 'pointerup', 'pointercancel']) window.addEventListener(t, (e) => { if (turnPid !== null && e.pointerId === turnPid) { if (t !== 'pointermove') turnPid = null; e.stopImmediatePropagation(); } }, true);
  // ---- the bag: a finger held still on an item (or a weapon, a piece of armour worn) opens its menu - the PC's right click: use, fit, split, move, mend ... ----
  // The press has already picked the item up (the bag starts a drag at once): it is put back down where it was, and the bag is given the right button's press and
  // release at the same spot, as a mouse would give them. Until it lifts, that finger is no longer heard by the bag.
  const MENU_SEL = '#inv-ui .iv-it, #inv-ui .iv-wbox, #inv-ui .iv-eq';
  let hold = null, holdPid = null;
  window.addEventListener('pointerdown', (e) => {
    if (e.__m2 || hold || e.button !== 0 || !e.target || !e.target.closest || !e.target.closest(MENU_SEL)) return;
    const pid = e.pointerId, x = e.clientX, y = e.clientY;
    hold = { pid, x, y, t: setTimeout(() => { hold = null; itemMenu(pid, x, y); }, 520) };
  }, true);
  const holdOff = (e) => { if (hold && e.pointerId === hold.pid && (e.type !== 'pointermove' || Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10)) { clearTimeout(hold.t); hold = null; } };
  for (const t of ['pointermove', 'pointerup', 'pointercancel']) window.addEventListener(t, holdOff, true);
  function itemMenu(pid, x, y) {
    if (!G.InvUI || !G.InvUI.isOpen()) return;
    const pe = (el, type, b) => { const ev = new PointerEvent(type, { pointerId: 90, button: b, buttons: b === 2 ? 2 : 0, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'mouse' }); ev.__m2 = 1; el.dispatchEvent(ev); };
    if (doc.querySelector('.iv-ghost')) pe(window, 'pointerup', 0);
    holdPid = pid;
    const at = doc.elementFromPoint(x, y), el = at && at.closest(MENU_SEL);
    if (!el) return;
    pe(el, 'pointerdown', 2); pe(window, 'pointerup', 2);
    if (navigator.vibrate && !opts().mNoVib) { try { navigator.vibrate(12); } catch (er) { /* ignore */ } }
  }
  for (const t of ['pointermove', 'pointerup', 'pointercancel']) window.addEventListener(t, (e) => { if (holdPid !== null && e.pointerId === holdPid) { if (t !== 'pointermove') holdPid = null; e.stopImmediatePropagation(); } }, true);

  // ---- layout, orientation, visibility ----
  const unit = () => Math.max(0.78, Math.min(1.5, window.innerHeight / 360));
  // (the pieces of play are drawn on a sheet 390 high: css --pu is this one in px)
  const pu = () => unit() * 360 / 390;
  MH.pu = pu;
  // the screen's safe area in px (the notch, the rounded corners, the home bar): read from CSS env() through a hidden probe
  const sa = { l: 0, r: 0, t: 0, b: 0 };
  const probe = doc.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  doc.body.appendChild(probe);
  function readSafe() { try { const cs = getComputedStyle(probe); sa.t = parseFloat(cs.paddingTop) || 0; sa.r = parseFloat(cs.paddingRight) || 0; sa.b = parseFloat(cs.paddingBottom) || 0; sa.l = parseFloat(cs.paddingLeft) || 0; } catch (e) { /* ignore */ } }
  readSafe();
  // what the player has chosen: S.mLayout = { id: { x, y (centre, 0..1 of the screen), s (size factor) } }, S.mBtnK (every button's size), S.mHud (the
  // information's), S.mOpacity (how strong the buttons are), S.mStick, S.mFireL / S.mUseBtn / S.mPing (the buttons one can do without)
  const opts = () => { const S = G.save.data.settings; if (!S.mLayout) S.mLayout = {}; return S; };
  MH.opts = opts;
  const factor = (id) => { const o = opts().mLayout[id]; return (o && o.s) || 1; };
  // the weapon in hand is one of the pieces that are placed as the buttons are (its box is oblong; on a narrow phone it is the drawing alone)
  const GUN = { id: 'gun', t: '武器', side: 'r', x: 0, by: 29, w: 178, h: 38, rect: true, el: gunEl, mx: gunEl.firstChild };
  const ITEMS = BTN.concat([GUN]);
  const wide = () => (window.innerWidth - sa.l - sa.r) / pu();
  // The HUD's information: S.mLayout[id] = { x, y (the panel's top left corner, 0..1 of the screen), s (size factor) }.
  // def: where it sits (in p) until it is moved, only used to draw its frame in the editor while the HUD is not on screen.
  const PANELS = [
    { id: 'i_tl', t: 'エリア', sel: '#hud-tl', def: () => ({ x: 26, y: 10, w: 150, h: 34 }) },
    { id: 'i_top', t: '方位・目標', sel: '#m-top', def: (W) => ({ x: W / 2 - 110, y: 6, w: 220, h: 42 }) },
    { id: 'i_tr', t: 'コイン', sel: '#hud-tr', def: (W) => ({ x: W - 114 - 56, y: 8, w: 56, h: 20 }) },
    { id: 'i_bl', t: 'HP・薬瓶', sel: '#hud-bl', def: (W, H) => ({ x: hpBox().x, y: H - 48, w: hpBox().w, h: 38 }) },
  ].map((p) => Object.assign(p, { panel: true }));
  // health takes what is left between the stick and the weapon, 196 to 252 p
  const hpBox = () => { const R = wide() - 226 - GUN.w - 10, w = Math.max(196, Math.min(272, R - 128)); return { x: R - w, w }; };
  const panelEl = (p) => doc.querySelector(p.sel);
  function placePanels() {
    const W = window.innerWidth, H = window.innerHeight;
    for (const p of PANELS) {
      const el = panelEl(p); if (!el) continue;
      const o = opts().mLayout[p.id];
      el.classList.toggle('m-moved', !!(o && o.x !== undefined)); // (out of the HUD's column: css/hud.css)
      if (!(o && o.x !== undefined)) { el.style.left = el.style.top = el.style.right = el.style.bottom = ''; continue; }
      el.style.left = o.x * W + 'px'; el.style.top = o.y * H + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto';
      // (a screen of another shape must not push it out of sight)
      const r = el.getBoundingClientRect();
      if (r.width) { if (r.right > W) el.style.left = Math.max(0, W - r.width) + 'px'; if (r.bottom > H) el.style.top = Math.max(0, H - r.height) + 'px'; }
    }
  }
  const centre = (b) => {
    const u = pu(), W = window.innerWidth, H = window.innerHeight, o = opts().mLayout[b.id];
    if (o && o.x !== undefined) return [o.x * W, o.y * H];
    return [b.side === 'r' ? W - sa.r - b.x * u : sa.l + b.x * u, b.ty !== undefined ? sa.t + b.ty * u : H - sa.b - b.by * u];
  };
  const dims = (b) => { const k = pu() * factor(b.id) * (opts().mBtnK || 1); return b.rect ? [b.w * k, b.h * k] : [b.s * k, b.s * k]; };
  const sizeOf = (b) => dims(b)[0];
  MH.box = (id) => { const b = id === 'gun' ? GUN : btnOf(id), [cx, cy] = centre(b); return { cx, cy, r: sizeOf(b) / 2, k: sizeOf(b) / (b.rect ? b.w : b.s) }; };
  // where the buttons are, shown or not (another file's layout keeps clear of them while they are hidden: lobby_bar.js). Those that come up
  // only while something is in the hand or in reach are not counted
  G.mBtnBoxes = () => BTN.filter((b) => b.id !== 'use' && b.id !== 'off' && b.id !== 'end' && (!b.only || b.only())).map((b) => { const s = sizeOf(b), [cx, cy] = centre(b); return { left: cx - s / 2, top: cy - s / 2, right: cx + s / 2, bottom: cy + s / 2, width: s, height: s }; });
  function place(b) {
    const el = b.el; if (!el) return;
    const [w, h] = dims(b), [cx, cy] = centre(b);
    el.style.width = w + 'px'; el.style.height = h + 'px'; el.style.left = cx - w / 2 + 'px'; el.style.top = cy - h / 2 + 'px';
    if (b.rect) { b.mx.style.width = b.w + 'px'; b.mx.style.height = b.h + 'px'; }
    b.mx.style.transform = `scale(${(w / (b.rect ? b.w : b.s)).toFixed(4)})`;
  }
  // the HUD's size: every panel scales together. (a tablet's taller screen shows the middle's cards bigger, as it does the buttons)
  const hudCss = doc.createElement('style'); doc.head.appendChild(hudCss);
  const devK = () => Math.max(1, Math.min(1.45, window.innerHeight / 390));
  // how wide a guardian's bar can be (--bw, in its own px): as far as the field's name at the top left goes, which is longer in some than in
  // others (tlR: where it ends; mobilehud.js tells it)
  let tlR = 0;
  function bossRoom() {
    const e = $('bossbar'); if (!e) return;
    const side = Math.max(Math.max(sa.l, sa.r) + 162 * pu(), Math.min(tlR + 4, window.innerWidth * 0.34)), v = ((window.innerWidth - 2 * side) / ((opts().mHud || 1) * pu())).toFixed(0) + 'px';
    if (e.style.getPropertyValue('--bw') !== v) e.style.setProperty('--bw', v);
  }
  MH.nameEnd = (x) => { x = Math.ceil(x / 6) * 6; if (x !== tlR) { tlR = x; bossRoom(); } };   // (by steps: the run's time beside it is a hair wider or narrower each second)
  function hudScale() {
    const S = opts(), h = S.mHud || 1, k = 0.8 * h * devK(), z = (v, id) => (v * k * (id ? factor(id) : 1)).toFixed(3), q = (v, id) => (v * h * pu() * (id ? factor(id) : 1)).toFixed(3);
    // (a guardian's bar, or a group's: between the area's name and the buttons at the top right - the coins make way for it where there is no room: css/mobile.css)
    bossRoom();
    // (the task: clear of the way ahead, which stands under the area's name for the first seconds)
    const obW = Math.max(0.38 * window.innerWidth, Math.min(0.44 * window.innerWidth, window.innerWidth - 2 * (sa.l + 243 * pu()))) / q(1, 'i_top');
    hudCss.textContent = `html.m #hud-tl > * { zoom: ${q(1, 'i_tl')}; } html.m #m-top > * { zoom: ${q(1, 'i_top')}; } html.m #m-top #objective { max-width: ${obW.toFixed(0)}px; } html.m #hud-tr > * { zoom: ${q(1, 'i_tr')}; }
      html.m #hud-bl > * { zoom: ${q(1, 'i_bl')}; } html.m #hud-bl > #pstatus, html.m #hud-bl > #pguard, html.m #hud-bl > #pallies, html.m #hud-bl > #tempfx { zoom: ${q(0.62, 'i_bl')}; }
      html.m #bossbar { zoom: ${q(1)}; width: min(330px, var(--bw, 330px)); } html.m #bossbar.multi { width: min(560px, var(--bw, 330px)); } html.m #interact-panel { zoom: ${z(0.62)}; } html.m #toasts { zoom: ${z(0.72)}; } html.m #banner { zoom: ${z(0.7)}; }
      html.m #item-cards, html.m #gain-host, html.m #anom-alert { zoom: ${z(0.66)}; } html.m #pile-ind, html.m #airjump-hint { zoom: ${z(0.7)}; }`;
    // how strong the buttons are drawn: 1 is the pale glass they are made of; under it they fade as a whole, over it the glass and the rims fill in
    const op = S.mOpacity === undefined ? 1 : S.mOpacity, t = Math.max(0, Math.min(1, op - 1));
    btnLayer.style.opacity = Math.min(1, op); stickEl.style.setProperty('--so', Math.min(1, op));
    root.style.setProperty('--fa', (0.2 + 0.42 * t).toFixed(3)); root.style.setProperty('--ra', (0.62 + 0.36 * t).toFixed(3));
  }
  // the menus' size: MENU_K of what a landscape phone allows (they scroll when taller; from a tablet up, of the full size), times S.mMenu,
  // the player's factor - the slider's ends are its only bounds
  const menuZoom = () => Math.max(0.72, Math.min(1, window.innerHeight / 520)) * MENU_K * (opts().mMenu || 1);
  // the middle of the top: which way one faces, and the task under it
  const hudTop = doc.createElement('div'); hudTop.id = 'm-top';
  hudTop.innerHTML = '<canvas id="m-cmp" width="220" height="16"></canvas>';
  hud.appendChild(hudTop); hudTop.appendChild($('objective')); MH.cmp = hudTop.firstChild;
  // the flask and the pocket's item stand beside health (made anew by ui.js buildAbilityRow: the old ones go)
  function adopt() {
    const U = G.ui, w = $('hp-wrap'), fl = U.flEl, it = U.itEls && U.itEls[0]; if (!w || !fl) return;
    if (fl.parentNode === w && (!it || it.parentNode === w)) return;
    for (const o of w.querySelectorAll('.ab')) if (o !== fl && o !== it) o.remove();
    w.appendChild(fl); if (it) w.appendChild(it);
  }
  function layout() {
    const u = pu();
    readSafe();
    root.style.setProperty('--u', unit() + 'px'); root.style.setProperty('--pu', u + 'px');
    root.style.setProperty('--vh1', window.innerHeight + 'px');
    root.style.setProperty('--mz', menuZoom().toFixed(3));
    root.style.setProperty('--trR', (sa.r + 114 * u) + 'px'); // (the coins end left of the buttons at the top right)
    GUN.w = wide() < 760 ? 84 : 178; GUN.x = 226 + GUN.w / 2; gunEl.classList.toggle('nar', GUN.w < 100);
    { const b = hpBox(), f = factor('i_bl'); root.style.setProperty('--hp-l', (sa.l + b.x * u) + 'px'); root.style.setProperty('--hp-b', (sa.b + 10 * u) + 'px'); root.style.setProperty('--hp-w', (b.w * u * f) + 'px'); }
    adopt();
    hudScale();
    for (const b of ITEMS) place(b);
    stickEl.style.setProperty('--r', stickR() + 'px'); if (stick.id === null) stickHome();
    placePanels();
    if (G.HudLay) G.HudLay.onFoot = () => { if (root.classList.contains('m')) placePanels(); }; // (the health block grows upward with its statuses: a moved one is put back on the screen as it does)
    if (G.HudLay && G.HudLay.measure) G.HudLay.measure(); // (the HUD's columns keep clear of the buttons where they now are: hudlay.js)
    if (MH.fit) MH.fit();
  }
  window.addEventListener('resize', layout); window.addEventListener('orientationchange', () => setTimeout(layout, 120));
  // (the address bar coming and going changes the visible height without always firing a resize on the window)
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { if (Math.abs(window.innerHeight - parseFloat(root.style.getPropertyValue('--vh1'))) > 1) layout(); });
  // (turned over, a phone may tell its safe area a moment after its size: the probe is as large as that area's margins, so its size changes with them)
  if (window.ResizeObserver) new ResizeObserver(() => { const was = [sa.l, sa.r, sa.t, sa.b].join(); readSafe(); if ([sa.l, sa.r, sa.t, sa.b].join() !== was) { layout(); if (G.SP) G.SP.edges(); } }).observe(probe, { box: 'border-box' });
  layout();

  // The task, in the middle of the top: one line (the task, its bar, the chests left). For a few seconds after it changes (ui.js: UI._obOpenUntil)
  // what it asks for stands under it, and the run's way (the field's areas, the guardian ahead) under the area's name (css/mobile.css m-obopen).
  const updOb = G.ui.updateObjective;
  G.ui.updateObjective = function () {
    const r = updOb.apply(this, arguments), el = G.ui.el && G.ui.el.objective;
    if (el) {
      const recent = performance.now() < (G.ui._obOpenUntil || 0);
      if (!el.classList.contains('fold')) el.classList.add('fold');
      if (root.classList.contains('m-obopen') !== recent) root.classList.toggle('m-obopen', recent);
    }
    return r;
  };
  // a control as it is on the screen, by its action's name - its element, or null while it is not there (the lessons point at it: guide.js, guidecard.js)
  G.mEl = function (a) {
    const id = { fire: 'fire', ads: 'ads', zoom: 'zoom', jump: 'jump', crouch: 'crouch', pile: 'crouch', grapple: 'hook', grenade: 'nade', cycleGrenade: 'nade', reload: 'reload', interact: 'use', status: 'bag', inventory: 'bag', ping: 'ping', off: 'off', end: 'end', w1: 'gun', w2: 'gun', w3: 'gun', gun: 'gun' }[a] || (/^skill\d$/.test(a) ? 'tech' : null);
    const el = a === 'flask' ? G.ui.flEl : a === 'item1' ? G.ui.itEls && G.ui.itEls[0] : a === 'hp' ? $('hp-wrap') : a === 'stick' ? stickEl : a === 'objective' ? $('objective') : id === 'gun' ? gunEl : id ? btnOf(id).el : null;
    return el && el.getClientRects().length ? el : null;
  };
  // the pause menu: its buttons two to a row (one under another, they ran past a phone's height), and beside them the run as it stands - the area,
  // the difficulty, the time, the way walked and to come, the skills and the boons held (css/mobile.css .m-pinfo)
  const runPlate = () => {
    const GM = G.game, r = GM.run, P = G.player, R = G.Run; if (!r || r.lobby || !P || !R) return '';
    const lk = R.look(), box = (o, n) => `<div class="bicon" style="--rc:${G.ui.R(o.rarity)}" ${G.ui.tipAttr(o)}>${o.icon}${n > 1 ? `<span class="st">${n}</span>` : ''}</div>`;
    const sk = (P.skills || []).filter(Boolean).map((s) => box(s.def, 0)), bn = [...P.buffs].map(([id, n]) => box(G.BUFF_BY_ID[id], n));
    return `<div class="panel m-pinfo"><div class="mp-h"><b>エリア ${GM.area}<small> / ${R.areas()}</small></b><span class="mp-d" style="--dc:${lk.col}">${lk.label}</span><span class="mp-t">⏱ ${G.U.time(r.playT !== undefined ? r.playT : GM.time - r.startT)}</span></div>
      <div class="mp-w">${G.ui.routeHTML()}</div>
      <div class="mp-s">スキル</div><div class="mp-g">${sk.join('') || '<span class="mp-n">なし</span>'}</div>
      <div class="mp-s">加護<small>${P.buffs.size}</small></div><div class="mp-g">${bn.join('') || '<span class="mp-n">なし</span>'}</div></div>`;
  };
  const pause0 = G.ui.pause;
  G.ui.pause = function () {
    const r = pause0.apply(this, arguments), c = doc.querySelector('#screens .panel #p-resume'), pn = c && c.closest('.panel');
    if (c && c.parentElement) c.parentElement.classList.add('m-pcol');
    if (pn && !(pn.nextElementSibling && pn.nextElementSibling.classList.contains('m-pinfo'))) { pn.classList.add('m-pmain'); pn.insertAdjacentHTML('afterend', runPlate()); }
    return r;
  };

  // keep the page still (no pull-to-refresh / bounce / zoom)
  const vp = doc.querySelector('meta[name=viewport]');
  if (vp) vp.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');

  // A touch asks for fullscreen + landscape, and opens the sound. Both need a "user activation", which a finger gives as it lifts (pointerup / touchend), not as
  // it lands: the game's own sound start listens to pointerdown, which on a phone can leave the sound made but still closed (suspended) - it is opened here.
  // Fullscreen is asked again (at most every 4 s) after the browser left it (Android's back gesture); a browser without it (iPhone Safari) is not asked.
  let fsT = -1e9;
  const activated = () => {
    if (!doc.hidden && !(GMr() && GMr().ctxLost)) { try { if (G.sfx && G.sfx.init) G.sfx.init(); } catch (e) { /* ignore */ } try { if (G.bgm && G.bgm.init) G.bgm.init(); } catch (e) { /* ignore */ } }
    if (!doc.fullscreenElement && doc.documentElement.requestFullscreen && performance.now() - fsT > 4000) { fsT = performance.now(); I.fullscreen(); }
  };
  window.addEventListener('pointerup', activated, true); window.addEventListener('touchend', activated, true);

  // Whatever the cause, a state that nothing on the screen can answer does not last: left in it, no button would do anything.
  //  - "a bag is open" with no bag, "resuming" while the view is already locked, a pause with no menu: back to playing
  let sickK = '', sickT = 0;
  function unstick() {
    const GM = GMr();
    if (!GM || !GM.run || GM.transitioning || GM._warming) { sickK = ''; return; }
    const st = GM.state, inv = !!(G.InvUI && G.InvUI.isOpen()), scr = doc.querySelector('#screens > *');
    let k = '';
    if (st === 'inv' && !inv) k = 'inv';
    else if (st === 'resuming' && I.locked) k = 'resuming';
    else if (st === 'paused' && !scr && !inv) k = 'paused';
    else if (st === 'playing' && !I.locked && !tap && !inv) k = 'unlocked';
    if (!k) { sickK = ''; return; }
    const now = performance.now();
    if (k !== sickK) { sickK = k; sickT = now; return; }
    if (now - sickT < 700) return;
    sickK = ''; sickT = 0;
    if (k === 'inv' || k === 'paused') GM.resume();
    else if (k === 'resuming') { GM.state = 'playing'; G.ui.clearScreen(); }
    else I.requestLock();
  }
  let wasOn = false;
  function tick() {
    const GM = GMr(), st = GM && GM.state;
    const portrait = window.innerHeight > window.innerWidth;
    rot.classList.toggle('on', portrait);
    if (portrait && st === 'inv' && G.InvUI && G.InvUI.isOpen()) G.InvUI.close(); // (the world goes on under an open bag: closed first, the game stopped at the next look)
    if (portrait && st === 'playing') tapKey('KeyI'); // the game stops while the phone is upright
    const play = (st === 'playing' || st === 'resuming') && !portrait;
    root.classList.toggle('m-play', play);
    root.classList.toggle('m-inv', st === 'inv');
    // (down, watching the others: the fighting buttons have nothing to do - only the system buttons and the lantern's stay)
    { const dn = play && !!(G.player && G.player.dead); if (root.classList.contains('m-down') !== dn) root.classList.toggle('m-down', dn); }
    lanTick();
    { const on = play && !!lastUse; if (root.classList.contains('m-use') !== on) root.classList.toggle('m-use', on); }
    if (wasOn && !play) releaseAll();
    wasOn = play;
    unstick();
    adopt();
    // something in the hand that can be put away (the mark 解除), a skill whose last blow waits for its key (the button 締め)
    MH.offOn = play && (castOn() || grenOn() || !!MH.ready()); root.classList.toggle('m-off', MH.offOn);
    MH.endSlot = play && G.SkillCast && G.player ? skills().findIndex((sk) => sk && G.SkillCast.ending(sk)) : -1;
    // the buttons that are there only sometimes: with what they are for (only: not there at all in some games or settings - laid out again)
    for (const b of BTN) {
      const is = !b.only || !!b.only(), on = is && (!b.sh || !!b.sh());
      if (b.wasOn !== on) { b.wasOn = on; b.el.style.display = on ? '' : 'none'; }
      if (b.only && is !== b.wasOnly) { b.wasOnly = is; layout(); }
    }
    // an item being carried in the bag: the second finger's tap turns it (the R key of the PC)
    root.classList.toggle('m-drag', !!doc.querySelector('.iv-ghost'));
    wake(!!GM && !!GM.run && st !== 'title' && !portrait && !doc.hidden);
  }
  // ---- the screen stays lit through a run (Wake Lock, where the browser has it; it is let go by the browser when the tab is hidden) ----
  // (a refusal is not asked again for 5 s)
  let wl = null, wlAsk = false, wlNo = -1e9;
  function wake(on) {
    if (!('wakeLock' in navigator)) return;
    if (on && !wl && !wlAsk && performance.now() - wlNo > 5000) {
      wlAsk = true;
      try {
        navigator.wakeLock.request('screen').then((l) => { wlAsk = false; if (wl) { l.release(); return; } wl = l; l.addEventListener('release', () => { if (wl === l) wl = null; }); }, () => { wlAsk = false; wlNo = performance.now(); });
      } catch (e) { wlAsk = false; wlNo = performance.now(); }
    } else if (!on && wl) { const l = wl; wl = null; try { l.release(); } catch (e) { /* ignore */ } }
  }
  const loop = () => { tick(); if (MH.tick) MH.tick(root.classList.contains('m-play')); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  // also on a timer and on every lock change, so the controls appear even when frames are throttled
  setInterval(tick, 200);
  G.on('lockchange', () => setTimeout(tick, 0));
  // ---- settings: where every button sits, how big and how strong it is ----
  function editor(back, keep) {
    const S = opts(), ed = doc.createElement('div'); ed.id = 'm-edit';
    const rg = (id, t, a, b, v) => `<label>${t}<input type="range" id="${id}" min="${a}" max="${b}" step="0.05" value="${v}"></label>`, ck = (id, t, on) => `<label class="me-c"><input type="checkbox" id="${id}"${on ? ' checked' : ''}>${t}</label>`;
    ed.innerHTML = `<div id="me-bar">
      <div class="me-r"><b id="me-name">ドラッグで移動　タップで選択</b>${rg('me-size', '選択中の大きさ', 0.5, 2, 1)}<button id="me-one" disabled>戻す</button></div>
      <div class="me-r two">${rg('me-all', 'ボタン全体', 0.7, 1.4, S.mBtnK || 1)}${rg('me-hud', '情報全体', 0.6, 1.4, S.mHud || 1)}${rg('me-op', '濃さ', 0.25, 2, S.mOpacity === undefined ? 1 : S.mOpacity)}${rg('me-stick', 'スティック', 0.6, 1.6, S.mStick || 1)}</div>
      <div class="me-r">${ck('me-firel', '左の射撃', S.mFireL !== false)}${ck('me-use', '調べる', S.mUseBtn)}${bind('ping') ? ck('me-ping', 'ピン', S.mPing) : ''}</div>
      <div class="me-r"><button id="me-reset">初期配置</button><button id="me-done">完了</button></div></div>`;
    doc.body.appendChild(ed);
    const q = (s) => ed.querySelector(s);
    let sel = null;
    const ps = new Map();
    const base = (b) => { const o = S.mLayout[b.id]; return o || (S.mLayout[b.id] = {}); };
    const draw = (b) => {
      const p = ps.get(b);
      if (b.grp) return drawGrp(b, p);
      if (b.panel) { const s = factor(b.id), o = S.mLayout[b.id]; p.style.width = b.bw * s + 'px'; p.style.height = b.bh * s + 'px'; p.style.left = (o && o.x !== undefined ? o.x * window.innerWidth : b.x0) + 'px'; p.style.top = (o && o.x !== undefined ? o.y * window.innerHeight : b.y0) + 'px'; return; }
      const [w, h] = dims(b), [cx, cy] = centre(b); p.style.width = w + 'px'; p.style.height = h + 'px'; p.style.left = cx - w / 2 + 'px'; p.style.top = cy - h / 2 + 'px';
    };
    // (buttons that lie on one another are marked: a finger would find the wrong one)
    const laps = () => {
      const L = [...ps.keys()].filter((b) => !b.grp && !b.panel && !b.rect), hit = new Set();
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = centre(L[i]), b = centre(L[j]); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < (sizeOf(L[i]) + sizeOf(L[j])) / 2 * 0.8) { hit.add(L[i]); hit.add(L[j]); } }
      for (const b of L) ps.get(b).classList.toggle('lap', hit.has(b));
    };
    const all = () => { for (const b of ps.keys()) draw(b); laps(); };
    const pick = (b) => { sel = b; for (const [o, p] of ps) p.classList.toggle('sel', o === b); q('#me-name').textContent = b.t || b.id; q('#me-size').value = factor(b.id); q('#me-one').disabled = false; };
    // a frame that is dragged: at(e, dx, dy) puts the piece where the finger has taken it, from(e) says how far the finger is from its handle
    const dragged = (p, b, from, at) => {
      let pid = null, o = null;
      p.addEventListener('pointerdown', (e) => { e.preventDefault(); pid = e.pointerId; try { p.setPointerCapture(pid); } catch (er) { /* ignore */ } o = from(e); pick(b); ed.classList.add('drag'); });
      p.addEventListener('pointermove', (e) => { if (e.pointerId !== pid) return; at(e.clientX - o[0], e.clientY - o[1]); draw(b); laps(); });
      const up = (e) => { if (e.pointerId === pid) { pid = null; ed.classList.remove('drag'); } };
      p.addEventListener('pointerup', up); p.addEventListener('pointercancel', up);
    };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), W = () => window.innerWidth, H = () => window.innerHeight;
    // the information: a frame the size of the real panel (or of its usual size while the HUD is not up), dragged by its top left corner.
    // (drawn first, so that a button lying over one stays reachable)
    for (const b of PANELS) {
      const el = panelEl(b), r = el ? el.getBoundingClientRect() : null, u = pu(), d = b.def(wide(), H() / u), real = r && r.width > 6 && r.height > 6, s0 = factor(b.id);
      b.bw = (real ? r.width : d.w * u) / s0; b.bh = (real ? r.height : d.h * u) / s0; b.x0 = real ? r.left : sa.l + d.x * u; b.y0 = real ? r.top : d.y * u;
      const p = doc.createElement('div'); p.className = 'me-b panel'; p.textContent = b.t;
      ed.appendChild(p); ps.set(b, p); draw(b);
      dragged(p, b, (e) => { const bx = p.getBoundingClientRect(); return [e.clientX - bx.left, e.clientY - bx.top]; }, (x, y) => {
        const w = b.bw * factor(b.id), h = b.bh * factor(b.id), o = base(b);
        o.x = clamp(x / W(), 0, 1 - w / W()); o.y = clamp(y / H(), 0, 1 - h / H()); placePanels();
      });
    }
    // groups of buttons another file places itself (the hall's row of menus, lobby_bar.js G.mGroups): a frame round where its buttons go, a ring
    // for each, dragged by its top left corner and sized as one; b.cells() is where they go with S.mLayout[b.id] as it is now, b.apply() puts them there
    const drawGrp = (b, p) => {
      const L = b.cells(), xs = L.cells.map((c) => c[0]), ys = L.cells.map((c) => c[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), pad = 3;
      p.style.left = x0 - pad + 'px'; p.style.top = y0 - pad + 'px'; p.style.width = Math.max(...xs) + L.cw - x0 + pad * 2 + 'px'; p.style.height = Math.max(...ys) + L.h - y0 + pad * 2 + 'px';
      const rings = p.querySelectorAll('i');
      for (let i = rings.length; i < L.cells.length; i++) p.appendChild(doc.createElement('i'));
      for (let i = L.cells.length; i < rings.length; i++) rings[i].remove();
      p.querySelectorAll('i').forEach((r, i) => { const st = r.style; st.width = st.height = L.s + 'px'; st.left = L.cells[i][0] - x0 + pad + (L.cw - L.s) / 2 + 'px'; st.top = L.cells[i][1] - y0 + pad + 'px'; });
      b.box = [x0, y0];
    };
    for (const b of (G.mGroups || [])) {
      b.grp = true;
      const p = doc.createElement('div'); p.className = 'me-b panel grp';
      p.innerHTML = `<b></b><small></small>`; p.querySelector('b').textContent = b.t; p.querySelector('small').textContent = (b.note && b.note()) || '';
      ed.appendChild(p); ps.set(b, p); draw(b);
      dragged(p, b, (e) => [e.clientX - b.box[0], e.clientY - b.box[1]], (x, y) => { const o = base(b); o.x = clamp(x / W(), 0, 1); o.y = clamp(y / H(), 0, 1); if (b.apply) b.apply(); });
    }
    for (const b of ITEMS) {
      if ((b.id === 'use' && !S.mUseBtn) || (b.only && !b.only())) continue;
      const p = doc.createElement('div'); p.className = 'me-b' + (b.rect ? ' rect' : ' rnd') + (b.id === 'fire' || b.id === 'fireL' ? ' fire' : '');
      p.innerHTML = `${b.ic ? `<span>${ICON[b.ic]}</span>` : ''}<em>${b.t}</em>`;
      ed.appendChild(p); ps.set(b, p); draw(b);
      dragged(p, b, (e) => { const [cx, cy] = centre(b); return [e.clientX - cx, e.clientY - cy]; }, (x, y) => { const o = base(b); o.x = clamp(x / W(), 0.02, 0.98); o.y = clamp(y / H(), 0.03, 0.97); });
    }
    laps();
    if (keep) for (const b of ps.keys()) if (b.id === keep) pick(b);
    const again = () => { G.save.write(); ed.remove(); layout(); for (const g of (G.mGroups || [])) if (g.apply) g.apply(); editor(back, sel && sel.id); };
    q('#me-size').oninput = (e) => { if (!sel) return; const o = base(sel); o.s = +e.target.value; if (sel.panel && o.x === undefined) { o.x = sel.x0 / W(); o.y = sel.y0 / H(); } draw(sel); laps(); if (sel.panel) { hudScale(); placePanels(); } if (sel.grp && sel.apply) sel.apply(); };
    q('#me-one').onclick = () => { if (!sel) return; delete S.mLayout[sel.id]; again(); };
    q('#me-all').oninput = (e) => { S.mBtnK = +e.target.value; all(); };
    q('#me-hud').oninput = (e) => { S.mHud = +e.target.value; hudScale(); };
    q('#me-op').oninput = (e) => { S.mOpacity = +e.target.value; hudScale(); ed.style.setProperty('--eo', Math.min(1, S.mOpacity)); };
    q('#me-stick').oninput = (e) => { S.mStick = +e.target.value; };
    q('#me-firel').onchange = (e) => { S.mFireL = e.target.checked; again(); };
    q('#me-use').onchange = (e) => { S.mUseBtn = e.target.checked; again(); };
    if (q('#me-ping')) q('#me-ping').onchange = (e) => { S.mPing = e.target.checked; again(); };
    q('#me-reset').onclick = () => { S.mLayout = {}; S.mHud = S.mOpacity = S.mStick = S.mBtnK = S.mFireL = S.mUseBtn = S.mPing = undefined; sel = null; again(); };
    q('#me-done').onclick = () => { G.save.write(); ed.remove(); layout(); for (const g of (G.mGroups || [])) if (g.apply) g.apply(); if (back) back(); };
  }
  // The settings, on a phone: the layout screen first; the mouse's sensitivity is the drag's; what a phone has no use for (keys, the PC's fullscreen box, the
  // frame counter that is not shown, letting go to set a skill off: a phone always does) is taken out; the touch options are put in under 操作
  const settings0 = G.ui.settings;
  G.ui.settings = function (back) {
    settings0.call(G.ui, back);
    const pan = doc.querySelector('#screens .panel'), p = pan && pan.querySelector('h2'); if (!p) return;
    p.insertAdjacentHTML('afterend', '<button class="btn" id="m-layout" style="width:100%;margin-bottom:8px">ボタン配置・大きさ・濃さ</button>');
    doc.getElementById('m-layout').onclick = () => editor(() => G.ui.settings(back));
    const row = (sel) => { const e = pan.querySelector(sel); return e && e.closest('.set-row'); };
    const sens = row('#s-sens'); if (sens && sens.firstElementChild) sens.firstElementChild.textContent = 'ドラッグの視点感度';
    for (const sel of ['#s-keys', '#s-fullscreen', '#s-showFps', '#s-showSpeed', '#s-castRelease']) {
      const r = row(sel); if (!r) continue;
      const h = r.previousElementSibling; r.remove();
      if (h && h.classList.contains('set-head') && (!h.nextElementSibling || h.nextElementSibling.classList.contains('set-head'))) h.remove();
    }
    const S = opts(), page = pan.querySelector('.set-page[data-page=ctrl]'); if (!page) return;
    const pc = (v) => Math.round(v * 100) + '%';
    page.insertAdjacentHTML('beforeend', `<div class="set-head">タッチ操作</div>
      <div class="set-row"><span>メニューの文字の大きさ</span><input type="range" id="m-menu" min="0.85" max="1.5" step="0.05" value="${S.mMenu || 1}"><span class="v" id="m-menu-v">${pc(S.mMenu || 1)}</span></div>
      <div class="set-row"><span>ボタンの振動</span><input type="checkbox" id="m-vib"${S.mNoVib ? '' : ' checked'}><span></span></div>`);
    const mi = page.querySelector('#m-menu');
    // (applied when the finger lets go: the panel under the finger changing size while it is dragged would move the slider away from it)
    mi.oninput = () => { page.querySelector('#m-menu-v').textContent = pc(+mi.value); };
    mi.onchange = () => { S.mMenu = +mi.value; G.save.write(); root.style.setProperty('--mz', menuZoom().toFixed(3)); };
    page.querySelector('#m-vib').onchange = (e) => { S.mNoVib = e.target.checked ? undefined : 1; G.save.write(); };
  };
  // the controls: the phone's own sheet (guide.js); with the new screens a page of the settings, as on a PC (js/nuisys.js, js/nuisp2.js)
  if (!G.SP) G.ui.help = (back) => G.Guide.controls(back);
  // ---- iPhone / iPad: the browser's bars cannot be hidden from the page; an app added to the home screen has none. Until the game is opened
  // that way, a full-screen card says how, every time the page is opened ("このまま遊ぶ" hides it for this time only). In an app's own browser
  // (LINE, X, ...) nothing can be added to the home screen: the card says to open the page in Safari instead. Never on Android or a computer.
  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPod|iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);
  const inApp = /\bLine\/|FBAN|FBAV|Instagram|Twitter|MicroMessenger|KAKAOTALK|Discord/i.test(ua);
  const IC_SHARE = '<svg viewBox="0 0 24 24"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M8 10H5.5v10.5h13V10H16"/></svg>';
  const IC_ADD = '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8.5v7M8.5 12h7"/></svg>';
  if (isIOS && !standalone) {
    const tip = doc.createElement('div'); tip.id = 'm-hometip';
    tip.innerHTML = inApp
      ? '<div class="ht-box"><div class="ht-t">Safariで開いてください</div>'
        + '<div class="ht-s">アプリ内ブラウザでは画面の上下のバーでボタンが隠れます。メニューから「Safariで開く」を選んでください。</div>'
        + '<div class="ht-btns"><button class="ht-main" data-a="copy">アドレスをコピー</button></div>'
        + '<button class="ht-later" data-a="later">このまま遊ぶ</button></div>'
      : '<div class="ht-box"><div class="ht-t">ホーム画面に追加して遊んでください</div>'
        + '<div class="ht-s">ブラウザのままでは画面の上下のバーでボタンが隠れます。</div>'
        + '<ol class="ht-steps">'
        + '<li><span class="ht-ic">' + IC_SHARE + '</span><span>共有ボタンをタップ</span></li>'
        + '<li><span class="ht-ic">' + IC_ADD + '</span><span>「ホーム画面に追加」を選択</span></li>'
        + '<li><span class="ht-ic ht-app"><img src="icons/icon-180.png?v=2" alt=""></span><span>追加されたアイコンから開く</span></li>'
        + '</ol>'
        + '<div class="ht-note">ブラウザでの記録はホーム画面のアプリに引き継がれません。</div>'
        + '<button class="ht-later" data-a="later">このまま遊ぶ</button></div>';
    tip.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('[data-a]'), k = a && a.dataset.a; if (!k) return;
      if (k === 'later') { tip.remove(); return; }
      if (k === 'copy') {
        const done = () => { a.textContent = 'コピーしました'; };
        try { navigator.clipboard.writeText(location.href).then(done, () => { a.textContent = location.href; }); } catch (err) { a.textContent = location.href; }
      }
    });
    doc.body.appendChild(tip);
    // (upright with the lock on, the phone never turns the page: say where the lock is)
    const ms = rot.querySelector('.mr-t'); if (ms) ms.insertAdjacentHTML('afterend', '<div class="mr-s mr-ios">横にならない時はコントロールセンターの「画面縦向きのロック」を切ってください</div>');
  }
  Object.assign(MH, { ICON, loz, rim, sa, stickEl, layer: btnLayer, adsOn: () => adsOn, firing: () => fireN > 0 });
  { const s = stickEl.querySelector('.md'); s.innerHTML = rim(96, ['up', 'right', 'down', 'left'], 1.2).replace(/^<svg[^>]*>|<\/svg>$/g, ''); }
  window.__mobile = { kd, ku, tapKey, releaseAll, layout, editor, btn: (id) => btnOf(id), box: MH.box };
})();
