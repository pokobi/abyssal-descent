'use strict';
// How a control is taught (G.Prompt): one big key drawn at the lower middle of the screen with one short word beside it. It is there while the
// moment asks for it, sinks as the key is pressed, tightens and goes once the thing has been done. Nothing here knows what is taught or when:
// guide.js (the hall, the first run) and the prologue say so.
//   show({ id, keys, text, hold, el, world, idle, more, on, done, then })   one at a time; another id takes its place
//     keys: names of actions (G.K), 'wasd', 'mouse:l' 'mouse:r' 'mouse:w' 'mouse:m' 'mouse:move'; '+' and '/' stand between two
//     hold: held down (true, or the seconds it takes: the line under it fills)   el: a part of the screen (an element, a list, a function)
//     world: a point (a Vector3, { p, r }, or a function that gives one)   idle: seconds until it helps (the keys beat, the thing glows)
//     more: a short line that comes after about twice that   on: 'screen' - shown over a screen (the bag, a choice), not in play alone
//     spot: { x, b, w } (or a function) - the words stand there, their middle at x and their foot at b, no wider than w
//     over: does not wait for the card of a thing gained (a phone's stands in the same place)
//     lone: the tag of the thing looked at waits meanwhile (what it says is what is said here)
//     done(): true once it has been done   then(): called after it has gone that way
//     gest: what the finger does, on a phone: tap, hold, up / down / left / right (flicked that way; with hold, kept there), stick (pushed
//     ahead), look (the view drawn from side to side), carry (from the button from to the one in keys); unsaid: as the key is used
//   ok(id) gone as done   hide(id) gone   now() the id that is up, or null
//   stop({ title, text, el, world, next, on, side })   the world stands, all is dark but one thing; the main or the middle button (a tap) goes on
//     on: 'screen' - a part of the screen that is up (the class screen), the game standing by itself   side: 'l' - the words at its left
//     spot: { x, b } (or a function) - the words stand there, their middle at x and their foot at b, where nothing else is written
//   aim()                                    the stop that is up put on its thing again (what it lights has changed)
//   note({ id, icon, title, text, keys, sec })   a thing met for the first time: its picture, its name, a few words, for some seconds
//   hud(part, on), hudNone(), hudAll()       the parts of the HUD, kept back until each is taught; it glows once as it comes
// A phone shows no keys: the button itself on the screen beats, and a hand shows what the finger does (gest below).
(function () {
  const T = (G.Prompt = {});
  const U = G.U, I = G.input;
  const CFG = (T.CFG = {
    idle: 8, more: 1.9,             // seconds until it helps; the line of words comes at this many times that
    out: 520, off: 180,             // ms: gone as done, gone without
    gap: 220,                       // ms between one gone as done and the next
    guard: 0.5,                     // seconds a stop does not hear the button (a shot already on its way does not go past it)
    soft: { min: 3.4, perChar: 0.09, max: 8 },   // where the world cannot stand: the words stay this long
    note: { min: 3.6, perChar: 0.1, max: 9 },
    holdS: 0.45,                    // seconds a held key's line takes to fill, unless said
    read: 200,                      // ms between reads of where a part of the screen is
  });
  const root = document.documentElement, phone = () => root.classList.contains('m');
  const GM = () => G.game, P = () => G.player, esc = (s) => U.esc(String(s));
  const mk = (cls, parent, tag) => { const d = document.createElement(tag || 'div'); if (cls) d.className = cls; if (parent) parent.appendChild(d); return d; };
  const cls = (el, k, on) => { on = !!on; const c = el._k || (el._k = {}); if (c[k] !== on) { c[k] = on; el.classList.toggle(k, on); } };
  const htm = (el, v) => { if (el._h !== v) { el._h = v; el.innerHTML = v; } };
  const sty = (el, k, v) => { const c = el._y || (el._y = {}); if (c[k] !== v) { c[k] = v; el.style[k] = v; } };
  const sfx = (k) => { try { G.sfx.ui(k); } catch (e) { /* no sound yet */ } };
  const val = (v) => { try { return typeof v === 'function' ? v() : v; } catch (e) { return null; } };

  // ---------------- the drawings of the keys ----------------
  const MOUSE = (b) => {
    const on = b === 'l' ? '<path class="on" d="M21 4H20A16 16 0 0 0 4 20V26H21Z"/>' : b === 'r' ? '<path class="on" d="M23 4H24A16 16 0 0 1 40 20V26H23Z"/>' : b === 'w' || b === 'm' || b === 'wu' || b === 'wd' ? '<rect class="on wh" x="18" y="9" width="8" height="15" rx="4"/>' : b === 's1' ? '<path class="on" d="M0 38h5v10H0z"/>' : b === 's2' ? '<path class="on" d="M0 27h5v9H0z"/>' : '';
    const way = b === 'move' ? '<path class="wy l" d="M-9 23l-9 9 9 9"/><path class="wy r" d="M53 23l9 9-9 9"/>' : b === 'w' ? '<path class="wy u" d="M37 1l0 0M15 0l7-7 7 7"/>' : b === 'wu' ? '<path class="wy u" d="M15 0l7-7 7 7"/>' : b === 'wd' ? '<path class="wy u" d="M15 68l7 7 7-7"/>' : '';
    return `<svg viewBox="${b === 'move' ? '-22 0 88 64' : '0 0 44 64'}"><g class="bd">${on}<rect class="ln" x="3" y="3" width="38" height="58" rx="17"/><path class="ln" d="M22 3V26M3 27H41"/>${/^(w|m|wu|wd)$/.test(b) ? '' : '<rect class="ln wh" x="18.8" y="10" width="6.4" height="12" rx="3.2"/>'}</g>${way}</svg>`;
  };
  const CODE = { MouseMiddle: 'm', Mouse4: 's1', Mouse5: 's2', WheelUp: 'wu', WheelDown: 'wd' };
  // one key: its cap with the letter it is bound to now (an action set on the mouse: the mouse with that button lit)
  T.key = function (a) {
    if (a === '+' || a === '/' || a === '>') return `<i class="tu-j">${a === '+' ? '＋' : a === '/' ? '・' : '→'}</i>`;
    if (a === 'wasd') return `<span class="tu-wasd">${['forward', 'left', 'back', 'right'].map((d) => `<kbd class="tu-k" data-a="${d}">${esc(G.K(d))}</kbd>`).join('')}</span>`;
    const m = /^mouse:(\w+)$/.exec(a); if (m) return `<span class="tu-ms ${m[1]}" data-a="${a}">${MOUSE(m[1])}</span>`;
    const c = (G.BIND[a] || [])[0]; if (CODE[c]) return `<span class="tu-ms ${CODE[c]}" data-a="${a}">${MOUSE(CODE[c])}</span>`;
    const s = G.BIND[a] ? G.K(a) : a; return `<kbd class="tu-k${s.length > 4 ? ' xl' : s.length > 1 ? ' lg' : ''}" data-a="${esc(a)}">${esc(s)}</kbd>`;
  };
  T.keys = (list) => (list || []).map((a) => (phone() && !/^[+/>]$/.test(a) ? `<span class="tu-b" data-a="${esc(a)}">${T.btn(a)}</span>` : T.key(a))).join('');
  // a phone: the button as it is drawn on the screen
  const TOUCH = { 'mouse:l': 'fire', 'mouse:r': 'ads', 'mouse:move': 'look', wasd: 'stick', sprint: 'stick', forward: 'stick', 'mouse:w': 'gun', 'mouse:m': 'gun' };
  const touchOf = (a) => TOUCH[a] || a;
  T.btn = (a) => { a = touchOf(a); return a === 'look' || a === 'stick' ? `<span class="tu-st ${a}"><i></i></span>` : G.GuideCard.btn(a); };
  // the hand of a phone's lesson: its forefinger's tip at 31, 5
  const HAND = '<svg viewBox="0 0 100 140"><path class="sh" d="M22 72V13a9 9 0 0 1 18 0v37a8.5 8.5 0 0 1 17 1v6a8 8 0 0 1 16 2v6a7.5 7.5 0 0 1 15 2v27c0 14-7 22-10 40H40c-3-14-14-26-25-42C8 80 4 71 10 67c5-3 10 1 12 5z"/><path class="fo" d="M40 50v15M57 57v11M73 65v9"/></svg>';
  // pressed now
  const isDown = (a) => (a === 'mouse:l' ? I.mouse[0] : a === 'mouse:r' ? I.mouse[2] : a === 'mouse:m' ? I.mouse[1] : G.BIND[a] ? I.down(a) : false);

  // ---------------- the nodes: made once ----------------
  let E = null;
  const els = () => {
    if (E) return E;
    const app = document.getElementById('app'), scr = document.getElementById('screens');
    const b = document.createElement('div'); b.id = 'tu'; b.className = 'tu';
    b.innerHTML = '<div class="tu-in"><div class="tu-row"><span class="tu-ks"></span><b class="tu-w"></b></div><div class="tu-ln"><u></u></div><div class="tu-m"></div></div>';
    const ring = document.createElement('div'); ring.id = 'tu-ring'; ring.className = 'tu'; ring.innerHTML = '<i></i><s></s>';
    const lamp = document.createElement('div'); lamp.id = 'tu-lamp'; lamp.className = 'tu'; lamp.innerHTML = '<i></i>';
    const st = document.createElement('div'); st.id = 'tu-stop'; st.className = 'tu'; st.innerHTML = '<b></b><p></p><span class="tu-nx"></span>';
    const nt = document.createElement('div'); nt.id = 'tu-note'; nt.className = 'tu'; nt.innerHTML = '<i class="tu-ic"></i><div><b></b><p></p></div>';
    const hd = document.createElement('div'); hd.id = 'tu-hand'; hd.className = 'tu tu-hd'; hd.innerHTML = `<i class="tp"><u></u></i><i class="tp"><u></u></i><i class="tp"><u></u></i><div class="at"><s class="tr"></s><div class="hd">${HAND}</div></div>`;
    scr.after(hd, ring, lamp, b, nt, st);
    E = { hand: hd, taps: [...hd.querySelectorAll('.tp')], at: hd.lastChild, b, in: b.firstChild, ks: b.querySelector('.tu-ks'), w: b.querySelector('.tu-w'), ln: b.querySelector('.tu-ln'), u: b.querySelector('.tu-ln u'), m: b.querySelector('.tu-m'), ring, arrow: ring.lastChild, lamp, st, stT: st.children[0], stP: st.children[1], stN: st.children[2], nt, ntI: nt.children[0], ntT: nt.querySelector('b'), ntP: nt.querySelector('p') };
    // (with the pointer free - a stop come while it was let out - a press anywhere goes on)
    st.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); goOn(); });
    return E;
  };

  // ---------------- what is up ----------------
  // cur: { o, t (seconds seen), help (0, 1, 2), held (seconds), out (when it began to go), good }, next: what waits behind one going
  let cur = null, next = null, raf = 0, last = 0;
  const play = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  T.now = () => (cur && !cur.out ? cur.o.id : next ? next.id : null);
  T.up = () => !!(cur || stopped || note);
  T.show = function (o) {
    if (!o || !o.id) return;
    if (cur && cur.o.id === o.id) { if (!cur.out) { cur.o = o; draw(); } return; }
    if (cur && !cur.out && cur.t < 0.05 && !cur.good) { cur = null; } // (put up and replaced at once: never seen)
    if (cur) { next = o; if (!cur.out) leave(false); return; }
    put(o);
  };
  function put(o) {
    els(); cur = { o, t: 0, help: 0, held: 0, out: 0, good: false, seen: false }; next = null;
    // (what is asked for is never kept back: its part of the HUD - on a phone the very button - comes with it)
    for (const k of o.keys || []) { const p = /^(mouse:[lr]|reload|w\d)$/.test(k) ? 'ammo' : /^skill\d$/.test(k) ? 'skills' : k === 'grapple' ? 'rope' : k === 'flask' ? 'flask' : k === 'grenade' || k === 'item1' ? 'items' : ''; if (p && partOff(p)) T.hud(p, true); }
    for (const c of ['ok', 'gone', 'beat', 'on']) cls(E.b, c, false);
    draw(); sty(E.u, 'transform', 'scaleX(0)'); play();
  }
  function draw() {
    const o = cur.o, w = String(o.text || '');
    htm(E.ks, T.keys(o.keys)); htm(E.w, `${o.hold && !/長押し|押し続け/.test(w) ? '<small>長押し</small>' : ''}${esc(w)}`);
    cls(E.b, 'nok', !(o.keys || []).length); cls(E.b, 'hold', !!o.hold); cls(E.b, 'scr', o.on === 'screen');
    htm(E.m, cur.help > 1 && o.more ? esc(o.more) : ''); cls(E.m, 'on', cur.help > 1 && !!o.more);
    cls(root, 'tu-int', (o.keys || []).includes('interact')); cls(root, 'tu-lone', !!o.lone);
    if (phone()) touch(o); place();
  }
  function leave(good) {
    if (!cur || cur.out) return;
    cur.out = performance.now(); cur.good = good;
    if (good) { cls(E.b, 'ok', true); cls(E.b, 'beat', false); sfx('ok'); } else cls(E.b, 'gone', true);
    aim(null); lampOn(null); touch(null); play();
  }
  T.ok = function (id) { if (next && next.id === id) { next = null; return; } if (cur && (id === undefined || cur.o.id === id)) leave(true); };
  T.hide = function (id) { if (next && (id === undefined || next.id === id)) next = null; if (cur && (id === undefined || cur.o.id === id)) leave(false); };
  function gone() {
    const c = cur; cur = null; for (const k of ['on', 'ok', 'gone', 'beat']) cls(E.b, k, false); cls(root, 'tu-see', false); cls(root, 'tu-int', false); cls(root, 'tu-lone', false);
    if (c.good && c.o.then) { try { c.o.then(); } catch (e) { console.warn('prompt', e); } }
    if (!cur && next) { const n = next; next = null; put(n); }
  }

  // ---------------- each frame while something is up ----------------
  const screenUp = () => { const s = document.getElementById('screens'); return !!(s && s.childElementCount) || !!(G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen()); };
  const inPlay = () => { const g = GM(), p = P(); return !!(g && p && g.run && !g.transitioning && !g._warming && !p.dead); };
  // (a phone: the card of what was just gained, a banner's great words, an anomaly's card stand where the words do - they wait for it)
  const carded = () => { if (!phone()) return false; const h = document.getElementById('gain-host'); return !!(h && h.firstChild) || !!(G.ui && G.ui.bigBusy && G.ui.bigBusy()); };
  T.waits = () => !!cur && !cur.o.over && cur.o.on !== 'screen' && carded(); // (over a screen the card is out of sight: nothing to wait for)
  let readAt = 0;
  function frame(now) {
    raf = 0; const dt = Math.min(0.1, (now - last) / 1000); last = now;
    try {
      stopTick(now, dt); noteTick(now, dt);
      if (cur) {
        const o = cur.o;
        if (cur.out) { if (now - cur.out > (cur.good ? CFG.out + (next ? CFG.gap : 0) : CFG.off)) gone(); }
        else {
          const g = GM(), see = inPlay() && !stopped && !T.waits() && (o.on === 'screen' ? g.state !== 'title' : g.state === 'playing' && !screenUp());
          cls(E.b, 'on', see); cls(root, 'tu-see', see);
          if (inPlay() && o.done && val(o.done)) leave(true);
          else if (see) {
            cur.t += dt; const idle = o.idle || CFG.idle, h = cur.t < idle ? 0 : cur.t < idle * CFG.more ? 1 : 2;
            if (h !== cur.help) { cur.help = h; cls(E.b, 'beat', h > 0); draw(); }
            press(dt); aim(val(o.world), h); if (now - readAt > CFG.read) { readAt = now; if (o.spot || inHall()) place(); lampOn(o.el, h); if (phone()) touch(o); }
          } else { aim(null); lampOn(null); touch(null); }
        }
      }
    } catch (e) { console.warn('prompt', e); }
    cls(root, 'tu-up', !!(cur || note) && !carded()); // (after the last of it too; not while they wait for a card)
    if (cur || next || stopped || note || pend) { if (!raf) raf = requestAnimationFrame(frame); }
  }
  // the caps sink with the keys; a held one fills the line at its foot
  function press(dt) {
    let any = false;
    for (const k of E.ks.querySelectorAll('[data-a]')) { const d = !!isDown(k.dataset.a); cls(k, 'dn', d); any = any || d; }
    const o = cur.o; if (!o.hold) return;
    cur.held = any ? cur.held + dt : Math.max(0, cur.held - dt * 4);
    sty(E.u, 'transform', `scaleX(${Math.min(1, cur.held / (typeof o.hold === 'number' ? o.hold : CFG.holdS)).toFixed(3)})`);
  }
  const inHall = () => phone() && document.body.classList.contains('in-lobby');
  // a phone's hall: the round buttons (lobby_bar.js) at the height of the words - they stand left of those. The middle they go to, 0: as they are
  function byBar() {
    const lb = document.getElementById('lbar'); if (!lb || !lb.classList.contains('on')) return 0;
    const t = E.b.offsetTop, b = t + E.b.offsetHeight, w = E.b.offsetWidth / 2, pad = 28 * unit(); let l = Infinity;
    for (const c of lb.querySelectorAll('.lb-i')) { const r = c.getBoundingClientRect(); if (r.width && r.top < b && r.bottom > t + 4) l = Math.min(l, r.left); }
    return innerWidth * 0.44 + w - pad > l - 6 ? Math.max(w - pad + 8, l - 6 - w + pad) : 0;
  }
  // the place is the style's (css/nui_prompt.css), unless said
  function place() {
    const s = val(cur.o.spot), x = s ? s.x : inHall() ? byBar() : 0; cls(E.b, 'sp', !!s); sty(E.b, 'left', x ? x.toFixed(0) + 'px' : ''); sty(E.b, 'width', s ? s.w.toFixed(0) + 'px' : ''); sty(E.b, 'top', s ? (s.b - E.b.offsetHeight).toFixed(0) + 'px' : '');
  }

  // ---------------- the thing in the world: a ring round it, an arrow at the edge when it is out of view ----------------
  const v = new THREE.Vector3(), v2 = new THREE.Vector3(), RT = new THREE.Vector3();
  const pt = (w) => (!w ? null : w.isVector3 ? { p: w, r: 0.5 } : w.p ? w : null);
  function aim(w, help) {
    if (!E) return; const q = pt(w), cam = G.camera;
    if (!q || !cam) { cls(E.ring, 'on', false); return; }
    const W = innerWidth, H = innerHeight, u = unit();
    v.copy(q.p).project(cam); let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H; const m = 90 * u, off = v.z > 1 || x < 0 || x > W || y < 0 || y > H;
    if (off) {
      const p = P().pos, a = Math.atan2(q.p.x - p.x, -(q.p.z - p.z)) + P().yaw, sx = Math.sin(a), sy = -Math.cos(a), k = Math.min((W / 2 - m) / Math.max(1e-3, Math.abs(sx)), (H / 2 - m * 2) / Math.max(1e-3, Math.abs(sy)));
      x = W / 2 + sx * k; y = H / 2 + sy * k; sty(E.arrow, 'transform', `rotate(${a.toFixed(2)}rad)`);
    } else {
      RT.set(1, 0, 0).applyQuaternion(cam.quaternion); v2.copy(q.p).addScaledVector(RT, q.r || 0.5).project(cam);
      const r = Math.max(20 * u, Math.min(H * 0.32, Math.abs((v2.x * 0.5 + 0.5) * W - x)));
      if (E.ring._r === undefined || Math.abs(E.ring._r - r) > 0.5) { E.ring._r = r; E.ring.style.setProperty('--r', r.toFixed(1) + 'px'); }
    }
    cls(E.ring, 'on', true); cls(E.ring, 'off', off); cls(E.ring, 'hot', help > 0);
    sty(E.ring, 'transform', `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`);
  }
  // ---------------- the part of the screen: the light at its foot ----------------
  const boxOf = (el) => { let b = null; for (const e of [].concat(val(el) || [])) { if (!e || !e.isConnected) continue; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue; b = b ? { l: Math.min(b.l, r.left), t: Math.min(b.t, r.top), r: Math.max(b.r, r.right), b: Math.max(b.b, r.bottom) } : { l: r.left, t: r.top, r: r.right, b: r.bottom }; } return b; };
  function lampOn(el, help) {
    if (!E) return; const b = el ? boxOf(el) : null; cls(E.lamp, 'on', !!b); if (!b) return;
    cls(E.lamp, 'hot', help > 0); sty(E.lamp, 'left', b.l.toFixed(0) + 'px'); sty(E.lamp, 'top', b.t.toFixed(0) + 'px'); sty(E.lamp, 'width', (b.r - b.l).toFixed(0) + 'px'); sty(E.lamp, 'height', (b.b - b.t).toFixed(0) + 'px');
  }
  const unit = () => (phone() ? Math.max(0.5, Math.min(0.85, innerHeight / 545)) : Math.max(0.5, Math.min(2, Math.min(innerWidth / 1920, innerHeight / 1080))));

  // ---------------- a phone: the button itself is lit, and a hand shows what the finger does ----------------
  // Where they are is read from the buttons on the screen, wherever the player has put them. The hand comes in from the side its button is on;
  // it steps back while a finger is down (what one does is one's own)
  const WAY = ['up', 'left', 'down', 'right'], TURN = { up: 0, right: 90, down: 180, left: -90, stick: 0 };
  let handK = '', fingers = 0; const HB = [];
  const gestOf = (o) => {
    if (o.gest) return o.gest; const a = (o.keys || []).find((k) => !/^[+/>]$/.test(k)); if (!a) return '';
    const t = touchOf(a), m = /^skill(\d)$/.exec(a); return t === 'stick' || t === 'look' ? t : m ? WAY[+m[1] - 1] || 'tap' : a === 'cycleGrenade' ? 'up' : o.hold ? 'hold' : 'tap';
  };
  const MOVE = (g, hold) => (TURN[g] !== undefined && g !== 'stick' ? (hold ? 'fhold' : 'flick') : g);
  // the same, still in a page: the button drawn large and the hand at it (guide.js, a phone's 操作)
  T.demo = function (r) {
    const l = (r.k || []).filter((a) => !/^[+/>]$/.test(a)), g = gestOf({ keys: l, hold: r.hold, gest: r.gest || (l.length ? null : 'tap') }), c = MOVE(g, r.hold), a = (TURN[g] || 0) * Math.PI / 180;
    return `<div class="tu tu-hd on g-${c}" style="--dx:calc(${Math.sin(a).toFixed(2)}*62*var(--u));--dy:calc(${(-Math.cos(a)).toFixed(2)}*62*var(--u));--tn:${TURN[g] || 0}deg"><i class="tp on${/^(gun|flask|item1|status|pause)$/.test(l[0] || '') ? ' sq' : ''}"><u></u></i>${l.length ? `<span class="dm-b">${T.btn(l[0])}</span>` : ''}<div class="at on"><s class="tr"></s><div class="hd">${HAND}</div></div></div>`;
  };
  const nodeOf = (a) => { a = touchOf(a); if (a === 'interact') { const p = document.getElementById('interact-panel'); return p && p.getClientRects().length ? p.querySelector('.ip-key') || p : G.mEl(a); } return G.mEl(a); };
  function touch(o) {
    if (!phone() || !G.mEl) { if (E && handK) { handK = ''; cls(E.hand, 'on', false); } return; }
    els(); cls(E.hand, 'on', !!o); if (!o) { handK = ''; return; }
    const ks = (o.keys || []).filter((a) => !/^[+/>]$/.test(a) && touchOf(a) !== 'look'), at = ks.map(nodeOf).filter(Boolean), g = gestOf(o), from = o.from ? nodeOf(o.from) : null;
    if (g === 'carry' && !at.length && from) at.push(from);
    for (let i = 0; i < E.taps.length; i++) {
      const e = at[i], t = E.taps[i]; cls(t, 'on', !!e); if (!e) continue;
      const r = (e.classList.contains('mb') && e.firstElementChild ? e.firstElementChild : e).getBoundingClientRect(), k = `${r.left.toFixed(0)},${r.top.toFixed(0)},${r.width.toFixed(0)},${r.height.toFixed(0)}`;
      cls(t, 'sq', !e.classList.contains('mb') && e.id !== 'm-stick'); HB[i] = r; if (t._r === k) continue; t._r = k;
      t.style.left = r.left.toFixed(0) + 'px'; t.style.top = r.top.toFixed(0) + 'px'; t.style.width = r.width.toFixed(0) + 'px'; t.style.height = r.height.toFixed(0) + 'px';
    }
    let x, y, dx = 0, dy = 0; const mid = (r) => [r.left + r.width / 2, r.top + r.height / 2];
    if (g === 'look') { x = innerWidth * 0.63; y = innerHeight * 0.52; } else if (at.length) { [x, y] = mid(HB[0]); if (at[0].classList.contains('ip-key')) { x = HB[0].right - 10; y = HB[0].bottom - 5; } } // (what is written on it stays to be read)
    if (g === 'carry' && from && at[0] !== from) { const f = mid((from.firstElementChild || from).getBoundingClientRect()); dx = x - f[0]; dy = y - f[1]; [x, y] = f; }
    const has = x !== undefined && !!g; cls(E.at, 'on', has); if (!has) return;
    const k = `${g}|${o.hold ? 1 : 0}|${x.toFixed(0)},${y.toFixed(0)},${dx.toFixed(0)},${dy.toFixed(0)}`; if (k === handK) return; handK = k;
    const c = g === 'carry' && !dx && !dy ? 'hold' : MOVE(g, o.hold);
    for (const n of ['tap', 'hold', 'flick', 'fhold', 'stick', 'look', 'carry']) cls(E.hand, 'g-' + n, n === c);
    cls(E.at, 'fl', x < innerWidth * 0.42); cls(E.at, 'dn', y > innerHeight - 46); const a = (TURN[g] || 0) * Math.PI / 180;
    E.at.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; E.at.style.setProperty('--dx', (g === 'carry' ? dx.toFixed(0) + 'px' : `calc(${Math.sin(a).toFixed(2)}*62*var(--u))`)); E.at.style.setProperty('--dy', (g === 'carry' ? dy.toFixed(0) + 'px' : `calc(${(-Math.cos(a)).toFixed(2)}*62*var(--u))`)); E.at.style.setProperty('--tn', (TURN[g] || 0) + 'deg');
  }
  { const n = (d) => () => { fingers = Math.max(0, fingers + d); if (E) cls(E.hand, 'lo', fingers > 0); }; window.addEventListener('pointerdown', n(1), true); for (const k of ['pointerup', 'pointercancel']) window.addEventListener(k, n(-1), true); }

  // ---------------- the world stands, one thing lit ----------------
  // stopped: { o, t, soft } what is up; pend: one that could not come yet (another screen up)
  let stopped = null, pend = null;
  const soft = () => !!window.ABYSS_GUIDE_SOFT || !!(G.Guide && G.Guide.together && G.Guide.together());
  const canStop = () => { const g = GM(); return inPlay() && g.state === 'playing' && !screenUp() && !I.free; };
  T.stopped = () => !!stopped;
  T.stopId = () => (stopped ? stopped.o.id || '' : null);
  T.stopOff = () => stopEnd(false);
  T.stop = function (o) {
    els(); if (stopped) stopEnd(false);
    if (soft()) { stopOn(o, true); return false; }
    if (o.on === 'screen') { if (!screenUp()) return false; stopOn(o, false); return true; }
    if (!canStop()) { pend = o; play(); return false; }
    stopOn(o, false); return true;
  };
  function stopOn(o, sf) {
    pend = null; stopped = { o, t: 0, soft: sf, run: GM() && GM().run };
    stopped.len = U.clamp(CFG.soft.min + (String(o.title || '') + String(o.text || '')).length * CFG.soft.perChar, CFG.soft.min, CFG.soft.max);
    htm(E.stT, esc(o.title || '')); htm(E.stP, esc(o.text || '')); htm(E.stN, sf ? '' : phone() ? 'タップで進む' : `${T.key('mouse:l')}進む`);
    if (!sf && o.on === 'screen') { G.GuideCard.spotlight(target(o) || { rect: null }); sfx('open'); } else if (!sf) {
      const g = GM(); g.state = 'modal'; g._guideHold = true;
      // (nothing held down goes on through it: the trigger let go - the keys that move stay as they are held)
      I.mouse = [false, false, false, false, false]; I.mpressed = [false, false, false, false, false];
      if (G.ui.statusOverlay) G.ui.statusOverlay(false);
      G.GuideCard.spotlight(target(o) || { rect: null }); sfx('open');
    } else sfx('click');
    cls(E.st, 'go', false); stopPlace(); cls(E.st, 'on', true); cls(E.st, 'soft', sf); play();
  }
  const target = (o) => { const el = val(o.el), w = pt(val(o.world)), r = val(o.rect); return r ? { rect: r } : el && (!Array.isArray(el) || el.length) ? { el } : w ? { world: { p: w.p, r: w.r || 1 } } : null; };
  T.aim = function () { const s = stopped; if (!s || s.soft) return; G.GuideCard.spotlight(target(s.o) || { rect: null }); stopPlace(); };
  // the words right beside the thing lit: under or over it, where there is more room; to a side of a tall one
  function stopPlace() {
    const W = innerWidth, H = innerHeight, u = unit(), b = stopped.soft ? null : G.GuideCard.holeBox(), g = 30 * u, m = 40 * u, sp = val(stopped.o.spot); E.st.style.maxWidth = sp && sp.w ? sp.w.toFixed(0) + 'px' : '';
    const w = E.st.offsetWidth, h = E.st.offsetHeight; let x = (W - w) / 2, y = H * 0.66 - h / 2, al = 'c';
    if (sp) { x = sp.x - w / 2; y = sp.b - h; } else if (b) {
      const cx = (b.l + b.r) / 2, up = b.t - g - h, dn = b.b + g;
      if (stopped.o.side === 'l' && b.l - g - w > m) { x = b.l - g - w; y = Math.max(m, (b.t + b.b - h) / 2); al = 'r'; }
      else if (b.r + g + w < W - m && b.b - b.t > h * 1.6) { x = b.r + g; y = (b.t + b.b - h) / 2; al = 'l'; } else if (b.l - g - w > m && b.b - b.t > h * 1.6) { x = b.l - g - w; y = (b.t + b.b - h) / 2; al = 'r'; }
      else { y = (b.t + b.b) / 2 > H / 2 ? (up > m ? up : dn) : dn + h < H - m ? dn : up; x = cx - w / 2; al = cx < W * 0.33 ? 'l' : cx > W * 0.67 ? 'r' : 'c'; if (al === 'l') x = b.l; if (al === 'r') x = b.r - w; }
    }
    for (const k of ['l', 'c', 'r']) cls(E.st, 'a' + k, al === k);
    sty(E.st, 'left', Math.round(U.clamp(x, m, Math.max(m, W - w - m))) + 'px'); sty(E.st, 'top', Math.round(U.clamp(y, m, Math.max(m, H - h - m))) + 'px');
  }
  function stopTick(now, dt) {
    if (pend && !stopped) { if (!GM() || !GM().run) pend = null; else if (canStop()) stopOn(pend, false); return; }
    const s = stopped; if (!s) return; s.t += dt;
    if (s.soft) { if (s.t > s.len || !inPlay()) { const f = s.o.next; stopEnd(false); if (f) f(); } return; }
    const g = GM();
    if (s.o.on === 'screen') {
      // (the screen gone: so is what was said of it)
      if (!screenUp()) { stopEnd(false); return; }
      if (s.W !== innerWidth || s.H !== innerHeight) { if (s.W) T.aim(); s.W = innerWidth; s.H = innerHeight; }
      if (s.t > CFG.guard) cls(E.st, 'go', true); return;
    }
    // (something else took the game over - a screen, the title: put by, and back once play goes on)
    if (g.state !== 'modal' || !g._guideHold || screenUp()) { g._guideHold = false; G.GuideCard.spotlight(null); cls(E.st, 'on', false); stopped = null; if (g.run && g.run === s.run && g.state !== 'title') pend = s.o; return; }
    if (s.W !== innerWidth || s.H !== innerHeight) { if (s.W) G.GuideCard.spotlight(target(s.o) || { rect: null }); s.W = innerWidth; s.H = innerHeight; stopPlace(); }
    if (s.t > CFG.guard) cls(E.st, 'go', true);
  }
  function stopEnd(back) {
    const s = stopped; stopped = null; if (!s) return; cls(E.st, 'on', false); cls(E.st, 'go', false);
    if (s.soft) return;
    G.GuideCard.spotlight(null); if (s.o.on === 'screen') return;
    const g = GM(); g._guideHold = false;
    // (back to play: with the pointer held, at once; without it, as the pause's way back asks for it again)
    if (g.state === 'modal') { if ((I.locked && !I.leaving()) || phone() || g.debug || !back) { g.state = 'playing'; I.softClear(); } else g.resume(); }
  }
  const goOn = () => { const s = stopped; if (!s || s.soft || s.t < CFG.guard) return false; sfx('click'); stopEnd(true); if (s.o.next) { try { s.o.next(); } catch (e) { console.warn('prompt', e); } } return true; };
  T.next = goOn;
  const holding = () => !!(stopped && !stopped.soft && GM() && (GM()._guideHold || stopped.o.on === 'screen'));
  window.addEventListener('mousedown', (e) => {
    if (!holding() || stopped.o.on === 'screen' || !I.locked || (e.button !== 0 && e.button !== 1)) return;
    I.mouse[e.button] = false; I.mpressed[e.button] = false; delete I.pressed.MouseMiddle; I.keys.MouseMiddle = false; goOn();
  });
  // (Enter, Space and the key that uses things go on too; they are not shown. Not Esc: the browser lets the pointer go with it, and a
  // screen is closed with it. Heard before the screens' own keys: Enter would take the class shown)
  window.addEventListener('keydown', (e) => {
    if (!holding() || e.repeat || !(['Enter', 'NumpadEnter', 'Space'].includes(e.code) || (G.BIND.interact || []).includes(e.code))) return;
    e.preventDefault(); e.stopImmediatePropagation(); delete I.pressed[e.code]; I.keys[e.code] = false; goOn();
  }, true);
  // (the dark's own press: guidecard.js)
  G.GuideCard.onNext = () => { if (holding()) goOn(); };

  // ---------------- a thing met for the first time ----------------
  let note = null; const notes = [];
  T.note = function (o) { if (!o || !o.id || (note && note.o.id === o.id) || notes.some((n) => n.id === o.id)) return; notes.push(o); els(); if (!note) nextNote(); play(); };
  T.noteNow = () => (note ? note.o.id : null);
  T.noteHide = (id) => { if (id === undefined) notes.length = 0; if (note && (id === undefined || note.o.id === id)) { note.t = Math.max(note.t, note.len); } };
  function nextNote() {
    const o = notes.shift(); note = null; if (!o) return;
    const n = (String(o.title || '') + String(o.text || '')).replace(/<[^>]+>/g, '').length;
    note = { o, t: 0, len: o.sec || U.clamp(CFG.note.min + n * CFG.note.perChar, CFG.note.min, CFG.note.max) };
    htm(E.ntI, o.icon ? (G.NUI && G.NUI.icon ? G.NUI.icon(o.icon, 'l') : G.Icons ? G.Icons.of(o.icon) : o.icon) : ''); cls(E.nt, 'noic', !o.icon);
    htm(E.ntT, esc(o.title || '')); htm(E.ntP, `${o.keys ? `<span class="tu-nk">${T.keys(o.keys)}</span>` : ''}${val(o.text) || ''}`); cls(E.nt, 'end', false);
  }
  function noteTick(now, dt) {
    if (!note) { if (notes.length) nextNote(); return; }
    const g = GM(), see = inPlay() && g.state === 'playing' && !screenUp() && !stopped && !cur && !carded();
    cls(E.nt, 'on', see);
    if (!GM() || !GM().run) { note = null; notes.length = 0; cls(E.nt, 'on', false); return; }
    if (see) { note.t += dt; if (!note.rung) { note.rung = 1; sfx('click'); } }
    cls(E.nt, 'end', note.t >= note.len); if (note.t >= note.len + 0.35) { note = null; cls(E.nt, 'on', false); cls(E.nt, 'end', false); }
  }

  // ---------------- the parts of the HUD, come one after another ----------------
  // (a class on the page for each part kept back: css/nui_prompt.css; the part's own nodes, for the glow as it comes)
  const PARTS = (T.PARTS = {
    hp: ['#hp-wrap', '#arm-hud'], ammo: ['#weapon-slots', '#weapon-info'], goal: ['#hud-tl'], skills: ['#ability-row'], rope: ['#ability-row .pileab', '#ability-row .ab:last-child'],
    flask: ['.nh-under.l'], items: ['.nh-under.r'], compass: ['#compass'], coins: ['#coins'],
  });
  // (a phone's own: its buttons and its plates)
  const B = (...ids) => ids.map((i) => `#m-btns .mb[data-id="${i}"]`), PHONE = { ammo: ['#m-gun', ...B('fire', 'fireL', 'ads', 'reload')], goal: ['#m-top #objective'], skills: B('tech'), rope: B('hook'), flask: ['#hp-wrap .ab'], items: B('nade') };
  const partOff = (p) => root.classList.contains('tu-h-' + p);
  T.hud = function (part, on) {
    if (!PARTS[part]) return; const was = partOff(part); root.classList.toggle('tu-h-' + part, !on);
    if (!on || !was) return;
    for (const e of document.querySelectorAll(phone() && PHONE[part] ? PHONE[part].join() : PARTS[part].map((q) => '#hud ' + q).join())) if (e.getClientRects().length) e.animate([{ opacity: 0, filter: 'brightness(3.2)' }, { opacity: 1, filter: 'brightness(2.6)', offset: 0.35 }, { opacity: 1, filter: 'brightness(1)' }], { duration: 900, easing: 'ease-out' });
    sfx('ready');
  };
  T.hudShown = (part) => !partOff(part);
  T.hudNone = () => { for (const p in PARTS) root.classList.add('tu-h-' + p); };
  T.hudAll = () => { for (const p in PARTS) root.classList.remove('tu-h-' + p); };

  // drawn unseen behind the loading screen (warmup.js), so that nothing waits on its first showing
  T.warm = function (on) {
    els(); if (cur || stopped || note) return;
    if (on) { htm(E.ks, T.key('jump') + T.key('mouse:l') + T.key('wasd')); htm(E.w, '見回す'); htm(E.ntT, '属性'); htm(E.stT, '薬瓶'); htm(E.stP, 'HPを回復'); }
    for (const x of ['b', 'nt', 'st', 'ring', 'lamp']) cls(E[x], 'warm', on); const m = document.getElementById('guide-mk'); if (m) m.classList.toggle('warm', on);
  };

  // all of it away (the title, a run's end: guide.js GD.clear)
  T.clear = function () {
    next = null; pend = null; notes.length = 0; note = null;
    if (stopped) { const s = stopped; stopped = null; if (!s.soft) { G.GuideCard.spotlight(null); if (GM() && s.o.on !== 'screen') GM()._guideHold = false; } }
    if (cur) { cur = null; } touch(null); if (E) { for (const k of ['on', 'ok', 'gone', 'beat']) cls(E.b, k, false); for (const x of ['st', 'nt', 'ring', 'lamp']) cls(E[x], 'on', false); } cls(root, 'tu-int', false); cls(root, 'tu-lone', false); cls(root, 'tu-up', false); cls(root, 'tu-see', false); T.hudAll();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', els); else els();
})();
