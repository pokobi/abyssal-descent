'use strict';
// Alt held on a PC: the pointer out of its lock, in the hall and in a run alike. The game goes on as it was (the foes move, time runs,
// the movement keys and every other key still work); only the view and the mouse's buttons are left out - the pointer is the mouse's
// now. What a phone's finger can press on the HUD (mobile.js) the pointer can press: a weapon's slot takes it up, a skill's tile uses the
// skill (aimed where the view points), an item's tile uses or picks the item (held, its wheel opens and the pointer steers it), the
// weapon panel takes up the next weapon, and any button the HUD carries (a task card's own) is pressed as a button. The hall's row of menus (lobby_bar.js) and, in a run, a bag and a pause sign are there too.
// Let go of Alt: the lock is asked for again without a click; where the browser will not give it, the game's "click to resume".
// A click on nothing does nothing; neither does the wheel. Nothing of this on a phone (everything there is a button already).
// I.free: the pointer let out by Alt (game.js keeps the game in play while the lock is away; input.js keeps the held keys).
(function () {
  const doc = document, root = doc.documentElement, I = G.input, GM = () => G.game;
  const phone = () => root.classList.contains('m');
  I.free = false;

  // ---------------- the look: what can be pressed shows it (an edge of old gold), brighter under the pointer, a short flash when pressed ----------------
  const CSS = `
  html.altp #hud .fp-btn{pointer-events:auto;cursor:pointer;outline:1px solid rgba(214,180,110,.62);outline-offset:2px;filter:drop-shadow(0 0 5px rgba(201,164,92,.32));transition:outline-color .12s,filter .12s}
  html.altp #hud .fp-btn:hover{outline-color:rgba(246,226,176,1);filter:brightness(1.22) drop-shadow(0 0 9px rgba(222,190,120,.55))}
  html.altp #hud .fp-btn.fp-hit{animation:fpHit .24s ease-out}
  /* every button the HUD carries (a task card's own buttons): pressed with the pointer while Alt is held */
  html.altp #hud :is(button,.btn,[data-press]):not(:disabled){pointer-events:auto;cursor:pointer;outline:1px solid rgba(214,180,110,.55);outline-offset:1px}
  html.altp #hud :is(button,.btn,[data-press]):not(:disabled):hover{outline-color:rgba(246,226,176,1);filter:brightness(1.18)}
  @keyframes fpHit{0%{filter:brightness(1.7);outline-color:#fff0c8}100%{filter:brightness(1.22) drop-shadow(0 0 9px rgba(222,190,120,.55))}}
  `;
  const st = doc.createElement('style'); st.textContent = CSS; doc.head.appendChild(st);

  // ---------------- when it can be had: playing, nothing up; as the bag's own keys can be used (game.js invReady) ----------------
  function can() {
    const gm = GM(), P = G.player;
    if (!gm || phone() || gm.state !== 'playing' || !gm.run || gm.transitioning || gm._warming || gm.deathFrozen) return false;
    if (!P || P.dead || P.duelLock) return false;
    const L = G.Lobby; if (L && L.active && L.liftState && L.liftState().going) return false;
    if (G.ui && G.ui.statusOpen && G.ui.statusOpen()) return false;
    return true;
  }

  // ---------------- the HUD's pressable things, and the key each stands for ----------------
  const bind = (a) => (G.BIND[a] && G.BIND[a][0]) || null;
  function targets() {
    const U = G.ui, out = [];
    if (!U || !U.el) return out;
    (U.abEls || []).forEach((el, i) => out.push([el, bind('skill' + (i + 1))]));
    out.push([U.pileEl, bind('crouch')], [U.grEl, bind('grapple')], [U.dsEl, bind('sprint')], [U.gnEl, bind('grenade')], [U.flEl, bind('flask')]);
    (U.itEls || []).forEach((el, k) => out.push([el, bind('item' + (k + 1))]));
    for (const w of doc.querySelectorAll('#weapon-slots .wslot')) out.push([w, w.dataset.w ? bind('w' + w.dataset.w) : null]);
    out.push([doc.getElementById('weapon-info'), 'next']);
    // (an empty tile, a free weapon slot: nothing to press)
    return out.filter((t) => t[0] && t[1] && t[0].isConnected && !t[0].classList.contains('empty') && !(t[0].classList.contains('wslot') && /空き/.test(t[0].textContent)));
  }
  // (the tiles marked now carry this pass's number: those of the last pass without it lose the mark - no set or list made but targets')
  const marked = []; let markN = 0;
  function mark() {
    const now = I.free ? targets() : marked.length ? [] : null;
    if (!now) return;
    const n = ++markN;
    for (const t of now) t[0]._fpN = n;
    for (const el of marked) if (el._fpN !== n) el.classList.remove('fp-btn');
    marked.length = 0;
    for (const t of now) { const el = t[0]; el.classList.add('fp-btn'); el._fpCode = t[1]; if (!marked.includes(el)) marked.push(el); }
  }

  // ---------------- a press: the key it stands for, held as long as the button is ----------------
  const keyEv = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true }));
  let held = null;
  function letGo() { if (!held) return; const h = held; held = null; keyEv('keyup', h.code); }
  doc.addEventListener('pointerdown', (e) => {
    if (!I.free || e.button !== 0) return;
    const el = e.target.closest && e.target.closest('#hud .fp-btn'); if (!el) return;
    e.preventDefault(); e.stopPropagation();
    letGo();
    el.classList.remove('fp-hit'); void el.offsetWidth; el.classList.add('fp-hit');
    try { G.sfx.ui('click'); } catch (er) { /* no sound now */ }
    const code = el._fpCode;
    if (code === 'next') { I.wheel += 1; return; }
    held = { code, el };
    keyEv('keydown', code);
  }, true);
  window.addEventListener('pointerup', (e) => { if (e.button === 0) letGo(); }, true);
  // a HUD button pressed keeps no focus: the jump key's Space must not press it again
  doc.addEventListener('mousedown', (e) => { if (I.free && e.target.closest && e.target.closest('#hud :is(button,.btn,[data-press])')) e.preventDefault(); }, true);
  // a tile held: its item wheel, once open, is steered by the pointer as by the locked mouse
  window.addEventListener('mousemove', (e) => {
    if (!I.free || !held || I.locked) return;
    if (G.abilities && G.abilities.wheelOpen && G.abilities.wheelOpen()) { I.mx += e.movementX || 0; I.my += e.movementY || 0; }
  });

  // ---------------- Alt ----------------
  function start() {
    if (I.free || !can()) return;
    I.free = true; root.classList.add('altp');
    I.exitLock(); I.softClear();
    mark();
    G.emit('freeptr', true);
  }
  // relock: back to the view (Alt let go while still playing)
  function end(relock) {
    if (!I.free) return;
    I.free = false; root.classList.remove('altp');
    letGo(); mark();
    G.emit('freeptr', false);
    const gm = GM();
    // (a tap so short that the browser has not let the pointer go yet: taken back once it has - game.js onLock -, not the pause menu)
    if (relock && gm.state === 'playing' && I.locked) gm.escCloseT = performance.now();
    if (relock && gm.state === 'playing' && !I.locked) {
      I.requestLock();
      // (a browser that will not give it without a click: the game's own "click to resume")
      setTimeout(() => { if (!I.free && gm.state === 'playing' && !I.locked) gm.resume(); }, 450);
    }
  }
  const isAlt = (c) => c === 'AltLeft' || c === 'AltRight';
  const inGame = () => { const gm = GM(); return !!gm && gm.state !== 'title' && !!gm.run; };
  window.addEventListener('keydown', (e) => {
    if (!isAlt(e.code) || phone()) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    // (Alt pressed and let go alone would put the browser's menu in focus)
    if (!inGame()) return;
    e.preventDefault();
    if (!e.repeat) { endDue = false; start(); } // (held again before a pending end: it stays)
  }, true);
  // Alt let go while the mouse's button is still down on something it let you press (a quick Alt+click: the hall's row of menus, a
  // card's button, the stele's key, a friend's notice - each acts on its click): the hold ends just after that click, not before it. Ended at once, the
  // row and the buttons took no pointer any more, the button's let-go fell on the view, and the click came to nothing.
  const PRESS = '#hud :is(button,.btn,[data-press]), #lbar .lb-i, #fr-notes .btn';
  let downOn = null, endDue = false;
  doc.addEventListener('pointerdown', (e) => { downOn = I.free && e.button === 0 && e.target.closest ? e.target.closest(PRESS) : null; }, true);
  window.addEventListener('pointerup', (e) => {
    if (e.button !== 0 || !downOn) return;
    downOn = null;
    if (endDue) { endDue = false; setTimeout(() => end(true), 0); } // (after the click this let-go makes)
  }, true);
  window.addEventListener('keyup', (e) => {
    if (!isAlt(e.code)) return;
    if (inGame() && !phone()) e.preventDefault();
    // (a let-go that never comes - the button let go outside the window: ended all the same a moment later)
    if (I.free && downOn && downOn.isConnected) { endDue = true; setTimeout(() => { if (endDue) { endDue = false; downOn = null; end(true); } }, 1500); return; }
    end(true);
  }, true);
  // away from the window with Alt held (Alt+Tab): the hold ends, and the game is paused as losing the window pauses it
  window.addEventListener('blur', () => {
    if (!I.free) return;
    end(false);
    const gm = GM();
    if (gm.state === 'playing') { gm.state = 'paused'; G.ui.statusOverlay(false); G.ui.pause(); }
  });
  // a screen put up over it, a fall, the way down: the hold ends there (the lock is that screen's to give back)
  function tick() {
    requestAnimationFrame(tick);
    if (!I.free) return;
    const gm = GM();
    if (!can()) { end(gm.state === 'playing' && !(G.player && G.player.dead)); return; }
    mark();
  }
  requestAnimationFrame(tick);

  G.FreePtr = { on: () => I.free, start, end, targets };
})();
