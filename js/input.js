'use strict';
(function () {
  const I = (G.input = {
    keys: {}, pressed: {}, released: {},
    mx: 0, my: 0, wheel: 0,
    mouse: [false, false, false, false, false], mpressed: [false, false, false, false, false], mreleased: [false, false, false, false, false],
    locked: false, el: null, lastLockExit: 0,
  });
  const B = (G.BIND = {
    forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'], crouch: ['ControlLeft', 'KeyC'],
    reload: ['KeyR'], interact: ['KeyE'], grapple: ['KeyF'], grenade: ['KeyG'], cycleGrenade: ['KeyT'],
    skill1: ['KeyQ'], skill2: ['KeyX'], skill3: ['KeyZ'], skill4: ['KeyV'],
    // the fourth skill: the mouse's thumb button, U on the keyboard - both away from the keys pressed while moving
    skill5: ['Mouse4', 'KeyU'],
    // the weapon in hand looked over (gunlook.js); not on a phone (mobile.js)
    inspect: ['KeyY'],
    // 可変スコープ: from one power to the other (weapons.js W.varioTick); a phone has a button for it
    zoom: ['KeyN'],
    flask: ['Digit4'], item1: ['Digit5'],
    w1: ['Digit1'], w2: ['Digit2'], w3: ['Digit3'],
    status: ['Tab'], inventory: ['KeyB'],
  });
  // ---- rebinding: settings.keys = { action: [code1, code2] } (two keys per action; null = empty). Mouse extras are pseudo key codes:
  // MouseMiddle / Mouse4 / Mouse5 (side buttons) / WheelUp / WheelDown. They are sent as key events (see below), so everything that reads keys just works ----
  const DEF = JSON.parse(JSON.stringify(B)); I.DEFAULT_BIND = DEF;
  I.BIND_LIST = [
    ['skill1', '🌟 アルティメット'], ['skill2', '✨ スキル1'], ['skill3', '✨ スキル2'], ['skill4', '✨ スキル3'], ['skill5', '✨ スキル4'],
    ['crouch', '🧎 しゃがみ／🔨 パイルドライバー'], ['grapple', '⚓ グラップル'], ['interact', '✋ インタラクト'], ['reload', '🔄 リロード／🛡️ 近接防御'], ['inspect', '🔍 武器を眺める'], ['zoom', '🔭 倍率の切り替え'],
    ['grenade', '💣 投擲物'], ['cycleGrenade', '🔁 投擲物の切り替え'],
    ['flask', '🧪 薬瓶'], ['item1', '🧪 消耗品'],
    ['jump', '⤴️ ジャンプ'], ['sprint', '🏃 スプリント／歩き'], ['forward', '⬆ 前進'], ['back', '⬇ 後退'], ['left', '⬅ 左'], ['right', '➡ 右'],
    ['inventory', '🎒 インベントリ・加護の選択'], ['w1', '🔫 武器1'], ['w2', '🔫 武器2'], ['w3', '🗡️ 近接武器'], ['status', '🎒 インベントリ・ステータス画面'],
  ];
  // (an action's name without its signs)
  I.bareName = (label) => String(label).replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]\s*/gu, '');
  let bound = new Set();
  const ALT = new Set(['AltLeft', 'AltRight']);
  // keys no action can have: Alt (the hall's own key, lobby_bar.js), I (the pause menu, game.js) and Enter (the chat, js/coop/team.js)
  const NOBIND = new Set(['AltLeft', 'AltRight', 'KeyI', 'Enter']);
  I.slots = (a) => {
    const S = G.save && G.save.data && G.save.data.settings, o = S && S.keys && S.keys[a];
    let d = Array.isArray(o) ? o : DEF[a];
    // an action newer than the player's own key settings (the fourth skill) takes its default keys only where no saved action already has them
    if (!Array.isArray(o) && S && S.keys) { const used = new Set(Object.keys(S.keys).filter((b) => b !== a && Array.isArray(S.keys[b])).flatMap((b) => S.keys[b])); d = d.map((k) => (used.has(k) ? null : k)); }
    return [d[0] || null, d[1] || null];
  };
  I.applyBinds = function () {
    const S = G.save && G.save.data && G.save.data.settings;
    // keys set when there were two consumable pockets (4 and 5): the first pocket's keys are the flask's now, the second's the one pocket's
    if (S && S.keys && 'item2' in S.keys) {
      if (S.keys.item1 !== undefined) S.keys.flask = S.keys.item1; else delete S.keys.flask;
      if (S.keys.item2 !== undefined) S.keys.item1 = S.keys.item2;
      delete S.keys.item2;
      try { G.save.write(); } catch (e) { /* ignore */ }
    }
    if (S && S.keys && Object.values(S.keys).some((v) => typeof v === 'string')) {
      // old saves: one main key per action (taken away from the others); turn them into the two-slot form
      const ov = S.keys, tmp = {};
      for (const a in DEF) tmp[a] = DEF[a].slice();
      for (const a in ov) {
        if (typeof ov[a] !== 'string' || !tmp[a]) continue;
        for (const b in tmp) if (b !== a) tmp[b] = tmp[b].filter((k) => k !== ov[a]);
        tmp[a] = [ov[a]].concat(tmp[a].slice(1).filter((k) => k !== ov[a]));
      }
      S.keys = {};
      for (const a in tmp) S.keys[a] = [tmp[a][0] || null, tmp[a][1] || null];
      try { G.save.write(); } catch (e) { /* ignore */ }
    }
    // Alt is the hall's own key (lobby_bar.js: the pointer and the menus' row), I the pause menu's (game.js) and Enter the chat's: none is
    // ever an action's, and an action saved on one is back on its defaults (one on Enter beside a key of the player's own keeps that key).
    // One whose defaults other actions have taken is left with no key: said once the game is up
    if (S && S.keys && Object.keys(S.keys).some((a) => Array.isArray(S.keys[a]) && S.keys[a].some((k) => NOBIND.has(k)))) {
      const back = new Set();
      for (const a of Object.keys(S.keys)) {
        const v = S.keys[a]; if (!Array.isArray(v) || !v.some((k) => NOBIND.has(k))) continue;
        const rest = v.map((k) => (k === 'Enter' ? null : k));
        if (rest.some(Boolean) && !rest.some((k) => NOBIND.has(k))) S.keys[a] = rest; else { delete S.keys[a]; back.add(a); }
      }
      try { G.save.write(); } catch (e) { /* ignore */ }
      const none = I.BIND_LIST.filter(([a]) => back.has(a) && !I.slots(a).some(Boolean)).map(([, label]) => I.bareName(label));
      if (none.length) G.U.whenSeen(() => G.ui.toast(`⚠ キー未設定　${none.join('・')}`, 'warn'));
    }
    for (const a in DEF) B[a] = I.slots(a).filter(Boolean);
    bound = new Set(Object.values(B).flat());
  };
  const KN = { ControlLeft: 'Ctrl', ControlRight: 'Ctrl', ShiftLeft: 'Shift', ShiftRight: 'Shift', AltLeft: 'Alt', AltRight: 'Alt', Space: 'Space', Tab: 'Tab', CapsLock: 'Caps', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Backspace: 'BS', MouseMiddle: 'ホイールクリック', Mouse4: 'サイド1', Mouse5: 'サイド2', WheelUp: 'ホイール↑', WheelDown: 'ホイール↓' };
  I.codeName = (c) => (!c ? '—' : KN[c] || (/^Key/.test(c) ? c.slice(3) : /^Digit/.test(c) ? c.slice(5) : /^Numpad/.test(c) ? 'Num' + c.slice(6) : c));
  I.keyName = (a) => I.codeName(B[a] && B[a][0]);
  I.skillKey = (i) => I.keyName('skill' + (i + 1));
  // the keys of the skill slots (not the ultimate's): X / Z / V and the fourth skill's
  I.skillKeys = () => { const P = G.player, n = P && P.maxSkills ? Math.max(P.skills ? P.skills.length - 1 : 0, P.maxSkills()) : 4; return Array.from({ length: n }, (_, i) => I.skillKey(i + 1)); };
  // the short tag of a key on the HUD's small tiles (the mouse's extra buttons as M3 / M4 / M5, the wheel as W↑ / W↓; the rest as keyName)
  const SHORT = { MouseMiddle: 'M3', Mouse4: 'M4', Mouse5: 'M5', WheelUp: 'W↑', WheelDown: 'W↓' };
  I.tagName = (a) => { const c = B[a] && B[a][0]; return SHORT[c] || I.keyName(a); };
  G.K = (a) => I.keyName(a); // shorthand for texts: the key currently bound to an action
  // a hint as key + action ("[E] 祭壇で祈れ"); on a phone the use button is a tap on the thing itself, so its hints name the action only
  G.KDo = (a, act) => (a === 'interact' && document.documentElement.classList.contains('m') ? act : `<kbd>${G.U ? G.U.esc(String(I.keyName(a))) : I.keyName(a)}</kbd> ${act}`);
  I.down = (a) => B[a].some((k) => I.keys[k]);
  I.hit = (a) => B[a].some((k) => I.pressed[k]);
  I.up = (a) => B[a].some((k) => I.released[k]);
  const GAMEKEYS = new Set(['Tab', 'Space', 'ControlLeft', 'ControlRight', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyF', 'KeyG', 'KeyR', 'KeyE', 'KeyX', 'KeyZ', 'KeyC', 'KeyV', 'KeyT', 'KeyU', 'KeyY', 'KeyN', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7']);

  // is el a box text is typed in (a slider, a tick box, a button take no letters)
  I.typing = (el) => !!el && (el.tagName === 'TEXTAREA' || !!el.isContentEditable || (el.tagName === 'INPUT' && !/^(range|checkbox|radio|button|submit|reset|color|file|image)$/.test(el.type)));
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    // (a key being set in the key settings: Alt is not taken - it is kept for the hall's row of menus, lobby_bar.js)
    if (ALT.has(e.code) && waits()) { e.preventDefault(); e.stopImmediatePropagation(); if (G.ui && G.ui.toastSmall) G.ui.toastSmall('Alt は割り当てられません'); return; }
    // (nor I: it opens and closes the pause menu, game.js)
    if (e.code === 'KeyI' && waits()) { e.preventDefault(); e.stopImmediatePropagation(); if (G.ui && G.ui.toastSmall) G.ui.toastSmall('I はポーズ用のため割り当てられません'); return; }
    // (nor Enter: it opens the chat. Held on from the press that chose the slot, it is only not taken)
    if (e.code === 'Enter' && waits()) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat && G.ui && G.ui.toastSmall) G.ui.toastSmall('Enter はチャット用のため割り当てられません'); return; }
    // (frozen solid: the bag stays shut - its keys open it straight from here, game.js; the menu still opens)
    if (I.frozen && I.frozen() && ((B.status || []).includes(e.code) || (B.inventory || []).includes(e.code))) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (!e.repeat) I.pressed[e.code] = true;
    I.keys[e.code] = true;
    if (I.locked || G.game && (G.game.state === 'playing' || G.game.state === 'buff' || G.game.state === 'inv')) {
      if (GAMEKEYS.has(e.code) || bound.has(e.code) || e.ctrlKey) e.preventDefault();
    }
  }, { capture: true });
  window.addEventListener('keyup', (e) => {
    I.keys[e.code] = false; I.released[e.code] = true;
    if (I.locked) e.preventDefault();
  }, { capture: true });
  // a real alt-tab drops held keys; a momentary focus blip (the browser eating Ctrl+W while Ctrl is the pile key, an overlay) keeps them,
  // because Windows never re-sends a key that is still held down
  let blurT = 0;
  window.addEventListener('blur', () => { I.mouse = [false, false, false, false, false]; clearTimeout(blurT); blurT = setTimeout(() => { if (!document.hasFocus()) I.keys = {}; }, 600); });
  window.addEventListener('focus', () => clearTimeout(blurT));
  // mouse extras (wheel click, side buttons, wheel) become key events for the codes above; only for codes that are bound (or while a key is being captured)
  I.capturing = false;
  const synth = (type, code) => { try { window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true })); } catch (err) { /* ignore */ } };
  const BTN = { 1: 'MouseMiddle', 3: 'Mouse4', 4: 'Mouse5' };
  // (the key settings taken away while a key was waited for - a shared game's own screen: nothing waits any more)
  const waits = () => { if (I.capturing && !document.querySelector('#screens .kc-btn.wait')) I.capturing = false; return I.capturing; };
  const wantPseudo = (c) => waits() || bound.has(c);
  window.addEventListener('mousedown', (e) => {
    const pc = BTN[e.button];
    if (pc && wantPseudo(pc)) { e.preventDefault(); synth('keydown', pc); }
    else if (e.button >= 3 && (I.locked || (G.game && G.game.state === 'playing'))) e.preventDefault(); // the side buttons are browser back / forward
    if (e.button === 1 && (I.locked || (G.game && G.game.state === 'playing'))) e.preventDefault();
    if (!I.locked) return;
    I.mouse[e.button] = true; I.mpressed[e.button] = true;
  });
  window.addEventListener('mouseup', (e) => {
    I.mouse[e.button] = false; I.mreleased[e.button] = true;
    const pc = BTN[e.button];
    if (pc && I.keys[pc]) synth('keyup', pc);
    if (e.button >= 3 && (pc && wantPseudo(pc) || I.locked)) e.preventDefault();
  });
  window.addEventListener('auxclick', (e) => { if (e.button >= 3 && (wantPseudo(BTN[e.button]) || I.locked)) e.preventDefault(); }, true);
  window.addEventListener('wheel', (e) => {
    const c = e.deltaY < 0 ? 'WheelUp' : e.deltaY > 0 ? 'WheelDown' : null;
    if (!c || !((I.locked && bound.has(c)) || waits())) return;
    e.preventDefault(); synth('keydown', c); setTimeout(() => synth('keyup', c), 80);
  }, { passive: false, capture: true });
  // (the browser's own menu: on no screen of the game's. Only a field to type in keeps it, to paste, and what went wrong, to copy)
  window.addEventListener('contextmenu', (e) => { const t = e.target; if (I.locked || (G.game && G.game.state === 'playing') || !(t && t.closest && t.closest('input, textarea, #fatal'))) e.preventDefault(); });
  // (a frame's move is many of the mouse's own reports put together: kept for a big one, to be looked at one by one. It comes just before
  // the mousemove of the same move)
  let parts = null;
  window.addEventListener('pointermove', (e) => {
    parts = null; if (!I.locked || !I.bigMove(e.movementX || 0, e.movementY || 0) || !e.getCoalescedEvents) return;
    parts = e.getCoalescedEvents().map((q) => ({ x: q.movementX || 0, y: q.movementY || 0, t: q.timeStamp }));
  }, true);
  window.addEventListener('mousemove', (e) => {
    if (!I.locked) return;
    const q = parts; parts = null; I.takeMove(e.movementX || 0, e.movementY || 0, performance.now(), q);
  });
  // Chromium now and then emits a huge spike that no hand made: at the lock, crossing monitors, in the middle of a swing. By its size alone,
  // or by the moves around it, it cannot be told from a fast swing; by the reports it is made of it can: a swing is many alike, a spike is
  // one far over the rest. So of a big move only the reports that fit count, and one whose reports are not known (or too few to tell) does not
  const BIG = 350, SETTLE = 200, ODD = 150, SPAN = 50;
  let lockedAt = -1e9, toldAt = -1e9;
  I.bigMove = (x, y) => Math.abs(x) > BIG || Math.abs(y) > BIG;
  I.moveReset = (t) => { lockedAt = t; };
  I.takeMove = function (x, y, t, q) {
    if (!I.bigMove(x, y)) { I.mx += x; I.my += y; return; }
    let gx = 0, gy = 0;
    const sum = (k) => q.reduce((n, m) => n + m[k], 0);
    if (t - lockedAt >= SETTLE && q && q.length >= 3 && Math.abs(sum('x') - x) <= 3 && Math.abs(sum('y') - y) <= 3) {
      const size = (m) => Math.hypot(m.x, m.y), l = q.map(size).sort((a, b) => a - b), most = Math.min(BIG, Math.max(ODD, 3 * l[(l.length - 1) >> 1])), end = q[q.length - 1].t;
      // (after a stall: only its last moments, or the view would jump by all of it)
      for (const m of q) if (size(m) <= most && end - m.t <= SPAN) { gx += m.x; gy += m.y; }
    }
    I.mx += gx; I.my += gy;
    if ((Math.abs(x - gx) > ODD || Math.abs(y - gy) > ODD) && t - toldAt > 1000) { toldAt = t; if (typeof G !== 'undefined' && G.Perf && G.Perf.note) G.Perf.note(`マウスの異常な動きを除外 ${Math.round(x)},${Math.round(y)} → ${Math.round(gx)},${Math.round(gy)}（報告${q ? q.length : 0}回）`); }
  };
  window.addEventListener('wheel', (e) => {
    // while the Tab status sheet is open the wheel scrolls it instead of switching weapons
    // (over the sheet itself the browser scrolls it: the sheet takes the mouse now, for its tooltips)
    if (G.ui && G.ui.statusOpen && G.ui.statusOpen() && e.target && e.target.closest && e.target.closest('#status-overlay')) return;
    if (G.ui && G.ui.statusOpen && G.ui.statusOpen()) { G.ui.statusScroll(e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1)); return; }
    // a wheel direction that is bound to an action no longer switches weapons
    if ((I.locked && !bound.has(e.deltaY < 0 ? 'WheelUp' : 'WheelDown')) || (G.game && G.game.state === 'buff')) { I.wheel += Math.sign(e.deltaY); }
  }, { passive: true });
  // safety net so Ctrl+W during crouch-walk can't silently kill a run (the bag is up and you still walk in it; the view on its way back)
  // (not after ゲーム終了: the window on its way shut, or the closing screen up - game.js GM.quitGame)
  window.addEventListener('beforeunload', (e) => {
    if (G.game && G.game.quitting || document.querySelector('#screens .quit-panel')) return;
    if (G.game && !G.game.debug && ['playing', 'paused', 'buff', 'inv', 'resuming'].includes(G.game.state)) { e.preventDefault(); e.returnValue = ''; }
  });

  // A pointer lock with raw (unadjusted) input can take hundreds of ms to come back on some Windows setups, and the page stalls meanwhile
  // (menus / inventory / pause all give the lock up and take it again). The first lock stays raw; if a RE-lock turns out slow
  // we switch to a plain lock for the rest of the session.
  let lockT0 = 0, rawSlow = false;
  try { rawSlow = sessionStorage.getItem('ad.rawSlow') === '1'; } catch (e) { /* ignore */ }
  I.lockStats = { n: 0, last: 0, max: 0, plain: () => rawSlow };
  // the actions whose keys stay held when the lock is let go in the window (the bag is up and you still walk in it): wherever they are bound
  const KEEP_ACTS = ['forward', 'back', 'left', 'right', 'sprint', 'crouch', 'jump'];
  // The lock comes some time after it is asked for. One asked for and then given up before it came (the bag shut and opened again at once,
  // a second boon right after the first) is let go as it arrives: taken, it left the screen that is up without a pointer, or shut it
  let unwanted = false;
  // A lock let go is gone some frames later, too: until then I.locked still says it is held (a chest opened and emptied by E pressed
  // twice quickly), and one asked for meanwhile is lost along with it. So one asked for on the way out (I.leaving) is asked for once the
  // old one is gone (again; I.relocks). outT: when it was let go; one the browser never took back is not waited for longer than OUT ms
  const OUT = 1500;
  let outT = 0, again = false, real = false;
  I.leaving = () => outT > 0 && performance.now() - outT < OUT;
  I.relocks = () => again;
  document.addEventListener('pointerlockchange', () => {
    real = document.pointerLockElement === I.el;
    if (real && I.leaving()) return;
    if (unwanted && real) { lockT0 = 0; outT = performance.now(); document.exitPointerLock(); return; }
    outT = 0;
    const was = I.locked;
    I.locked = real; if (real && !was) I.moveReset(performance.now());
    if (I.locked && lockT0) {
      const dt = performance.now() - lockT0; lockT0 = 0;
      const S = I.lockStats; S.last = Math.round(dt); S.max = Math.max(S.max, S.last); S.n++;
      if (G.Perf && G.Perf.note) G.Perf.note(`ポインターロック取得 ${S.last}ms${rawSlow ? '（通常ロック）' : '（生入力）'}`);
      if (S.n >= 2 && dt > 250 && !rawSlow) { rawSlow = true; try { sessionStorage.setItem('ad.rawSlow', '1'); } catch (e) { /* ignore */ } if (G.Perf && G.Perf.note) G.Perf.note('再ロックが遅いので、以降は通常のロックに切り替え'); }
    }
    // leaving the lock normally drops held keys; during the boon choice we keep them so you keep moving
    // (the pointer let out by a held Alt, freeptr.js: every key held stays held)
    if (!I.locked) { if (!(G.game && G.game.state === 'buff') && !document.hasFocus()) I.keys = {}; else if (!(G.game && G.game.state === 'buff') && !I.free) { const keep = {}; for (const a of KEEP_ACTS) for (const k of B[a] || []) if (I.keys[k]) keep[k] = true; I.keys = keep; } I.mouse = [false, false, false, false, false]; I.lastLockExit = performance.now(); }
    if (was !== I.locked) G.emit('lockchange', I.locked);
    if (again && !I.locked) I.requestLock();
  });
  document.addEventListener('pointerlockerror', () => { G.emit('lockerror'); });

  I.requestLock = function () {
    if (!I.el) return;
    if (I.leaving()) { unwanted = false; again = true; return; }
    again = false;
    // Esc drops out of fullscreen along with the pointer lock: going back into the game goes back into fullscreen too
    if (G.save && G.save.data && G.save.data.settings.fullscreen) I.fullscreen();
    lockT0 = performance.now(); unwanted = false;
    try {
      if (rawSlow) { I.el.requestPointerLock(); return; }
      const p = I.el.requestPointerLock({ unadjustedMovement: true });
      if (p && p.catch) p.catch(() => { try { const p2 = I.el.requestPointerLock(); if (p2 && p2.catch) p2.catch(() => G.emit('lockerror')); } catch (e) { G.emit('lockerror'); } });
    } catch (e) { try { I.el.requestPointerLock(); } catch (e2) { G.emit('lockerror'); } }
  };
  I.exitLock = function () {
    unwanted = true; again = false;
    if (document.pointerLockElement || (real && I.locked)) outT = performance.now();
    if (document.pointerLockElement) document.exitPointerLock();
  };
  I.fullscreen = function () {
    const de = document.documentElement;
    if (!document.fullscreenElement && de.requestFullscreen) {
      de.requestFullscreen({ navigationUI: 'hide' }).then(() => {
        // Keyboard lock lets Ctrl+W / Esc-tap reach the game instead of the browser. Esc among them: a tap no longer drops fullscreen (the
        // game's own Esc - back, close, pause - gets it); held down it still does, the browser's own way out (its note at the top says so)
        if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyT', 'KeyN', 'Tab']).catch(() => {});
      }).catch(() => {});
    }
  };
  // ---- a hold on the game's input: the player frozen solid (凍結, element.js), set by player.js at the start of its update. From I.hold()
  // to the end of that frame every key bound to an action reads as up (pressed, released: none) and the mouse buttons and the wheel as
  // still; the look (mx, my) goes on, and keys bound to nothing (Esc, the menu's I) too. What the keys and buttons really are is kept and
  // is back at the end of the frame: a key held all through is still held after, and works again at once. I.frozen: is the player frozen
  // (the bag's keys are held back too, above)
  let held = null;
  I.frozen = () => !!(G.player && G.player.elFrozen > 0 && !G.player.dead);
  I.holding = () => !!held;
  I.hold = function () {
    if (held) return;
    held = { keys: I.keys, mouse: I.mouse };
    const mask = (o) => { const r = {}; for (const c in o) if (!bound.has(c)) r[c] = o[c]; return r; };
    I.keys = mask(I.keys); I.pressed = mask(I.pressed); I.released = mask(I.released);
    I.mouse = [false, false, false, false, false]; I.mpressed = [false, false, false, false, false]; I.mreleased = [false, false, false, false, false]; I.wheel = 0;
  };
  I.endFrame = function () {
    if (held) { I.keys = held.keys; I.mouse = held.mouse; held = null; }
    I.pressed = {}; I.released = {}; I.mx = 0; I.my = 0; I.wheel = 0;
    I.mpressed = [false, false, false, false, false]; I.mreleased = [false, false, false, false, false];
  };
  I.clear = function () { held = null; I.keys = {}; I.mouse = [false, false, false, false, false]; I.endFrame(); };
  // after a menu closes: drop edge events and mouse buttons, but keep movement keys that are still physically held
  if (G.save && G.save.data) I.applyBinds(); else bound = new Set(Object.values(B).flat());
  I.softClear = function () { if (held) held.mouse = [false, false, false, false, false]; I.mouse = [false, false, false, false, false]; I.endFrame(); };
})();
