'use strict';
// The guide's card and its marks (guide.js says what to show; this draws it). One card for all of it: a goal of the hall with a line for
// each thing to do (a mark on each one done), a short hint in a fight, a first-time note, and the pages shown while time stands still.
//  - PC: the card stands free, in the room between the HUD's columns and over the band at the bottom (hudlay.js HL.box). Its place is the
//    first of a few (CFG.pc.spots) that lies over nothing else: lower right of the crosshair first, then under it, left of it, over it. While
//    the panel of a thing near you is up the card folds to its title. A phone: in the left column under the task (hudlay.js adopts it there),
//    clear of the buttons by the column's own flow.
//  - The spotlight (#guide-iris): while time stands still, everything is dimmed but the one thing taught, a round hole closing in on it with
//    a thin ring of light round its edge. A piece of the HUD (a box) or a thing in the world (a point and a radius, put on the screen).
//  - Where to go: a ring on the floor, a pillar of light over it, and a mark on the screen with the distance; at the screen's edge, an arrow
//    turned toward it.
// Every place, size, dimming and speed is in CFG (and the CSS variables at the head of the style): set there.
(function () {
  const GC = (G.GuideCard = {});
  const CFG = (GC.CFG = {
    pc: {
      wMin: 280, wMax: 420,         // the card's width: as wide as the room right of the crosshair, within these
      aimX: 48, aimY: 64,           // room kept round the crosshair
      gap: 10,                      // room kept from what it keeps clear of
      spots: ['right', 'low', 'left', 'high'],
    },
    phoneZoom: 0.9,                 // a phone draws the card smaller (with the left column's own size: mobile.js hudScale)
    iris: { pad: 12, padPhone: 6, dim: 0.66, close: 0.5, minR: 34 },
    // while time stands: the card right beside the thing taught (above it, under it, then to a side), its lozenge on the side facing it
    // and a thin line on to the ring. near: room between the card and the ring; edge: room kept from the screen's edge
    near: { gap: 18, gapPhone: 12, edge: 8 },
    beam: { h: 7, r: 0.5, op: 0.5 },
    reread: 250,                    // ms between reads of the boxes it keeps clear of
  });
  const U = G.U;
  const phone = () => document.documentElement.classList.contains('m');

  const CSS = `
  #guide{--gd-fs:15px;--gd-t:19px;--gd-k:13px;--gd-move:.3s;--gd-bg:rgba(12,10,8,.9);
    position:fixed;left:0;top:0;z-index:41;display:none;box-sizing:border-box;width:360px;padding:11px 16px 12px 18px;pointer-events:none;
    color:#eadfc6;font-size:var(--gd-fs);line-height:1.5;
    background:linear-gradient(180deg,rgba(30,26,21,.92),var(--gd-bg) 40%,rgba(8,7,5,.92));
    box-shadow:inset 0 0 0 1px rgba(201,164,92,.38),inset 0 0 0 2px rgba(0,0,0,.6),0 0 0 1px rgba(0,0,0,.7),0 8px 26px rgba(0,0,0,.6);
    border-radius:2px;transform-origin:0 0;transition:transform var(--gd-move) cubic-bezier(.3,.7,.3,1),opacity .2s}
  /* (the frame: a gold rule along the top with a lozenge at its middle, a dark iron edge down the left) */
  #guide::before{content:'';position:absolute;left:12px;right:12px;top:-1px;height:1px;background:linear-gradient(90deg,rgba(201,164,92,0),rgba(232,198,128,.9) 30%,rgba(232,198,128,.9) 70%,rgba(201,164,92,0))}
  #guide::after{content:'';position:absolute;left:50%;top:-5px;width:8px;height:8px;margin-left:-4px;background:#16120c;border:1px solid rgba(232,198,128,.85);transform:rotate(45deg);box-shadow:0 0 6px rgba(232,198,128,.45)}
  /* (pointing at the thing taught: the lozenge moved to the side facing it, at --ga along that side, lit) */
  #guide.ar-t::after,#guide.ar-b::after,#guide.ar-l::after,#guide.ar-r::after{width:12px;height:12px;margin:0;background:#e8c680;border-color:#fff0c8;box-shadow:0 0 10px rgba(240,200,120,.9)}
  #guide.ar-t::after{left:calc(var(--ga) - 7px);top:-7px}
  #guide.ar-b::after{left:calc(var(--ga) - 7px);top:auto;bottom:-7px}
  #guide.ar-l::after{left:-7px;top:calc(var(--ga) - 7px)}
  #guide.ar-r::after{left:auto;right:-7px;top:calc(var(--ga) - 7px)}
  #guide.on{display:block}
  #guide.pop{animation:gdIn .34s cubic-bezier(.25,.8,.3,1)}
  @keyframes gdIn{from{opacity:0;clip-path:inset(0 0 100% 0)}to{opacity:1;clip-path:inset(0 0 0 0)}}
  #guide .gd-h{display:flex;align-items:center;gap:8px;margin-bottom:4px;font:600 11px/1 'Cinzel',var(--display,serif);letter-spacing:.2em;color:#b89a5a}
  #guide .gd-h .gd-tag{flex:1}
  #guide .gd-h .gd-n{letter-spacing:.06em;color:#9a8a6a;font-variant-numeric:tabular-nums}
  #guide .gd-h .gd-n:empty{display:none}
  #guide .gd-t{word-break:keep-all;font:700 var(--gd-t)/1.3 'Shippori Mincho',var(--serif,serif);color:#f4e4ba;letter-spacing:.05em;text-shadow:0 1px 0 #000;margin-bottom:6px}
  #guide .gd-p{display:flex;align-items:center;gap:10px;min-height:2.05em;padding:1px 0;color:#e6dac0}
  #guide .gd-p .gd-kc{flex:none;display:flex;align-items:center;gap:3px;min-width:2.2em}
  #guide.nok .gd-p .gd-kc{display:none}
  #guide .gd-p .gd-a{flex:1;min-width:0;word-break:keep-all;overflow-wrap:anywhere} /* (a line goes on where a phrase ends, not in the middle of a word) */
  @supports (word-break:auto-phrase){#guide .gd-p .gd-a,#guide .gd-s{word-break:auto-phrase}}
  #guide .gd-p .gd-ck{flex:none;width:15px;height:15px;box-sizing:border-box;border:1.5px solid rgba(201,164,92,.6);transform:rotate(45deg) scale(.8);transition:transform .25s,background .25s,border-color .25s}
  #guide .gd-p.ok{color:#a9c79a}
  #guide .gd-p.ok .gd-ck{background:#8fbf72;border-color:#d6f0bf;box-shadow:0 0 8px rgba(143,191,114,.75);transform:rotate(45deg) scale(1)}
  #guide .gd-p.ok.new .gd-ck{animation:gdTick .45s ease-out}
  @keyframes gdTick{0%{transform:rotate(45deg) scale(1.9);opacity:.3}100%{transform:rotate(45deg) scale(1);opacity:1}}
  #guide .gd-b:empty{display:none}
  #guide .gd-s{margin-top:5px;font-size:calc(var(--gd-fs) - 2px);line-height:1.5;color:#b8ac94}
  #guide .gd-s:empty{display:none}
  /* a key as a keycap; the mouse as a small drawing with the button lit */
  #guide kbd{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:1.85em;height:1.85em;padding:0 .42em;
    font:700 var(--gd-k)/1 'Cinzel',var(--display,sans-serif);color:#f4e0b0;border-radius:3px;white-space:nowrap;
    background:linear-gradient(180deg,#3a3126,#1c1711 70%,#120f0b);box-shadow:inset 0 0 0 1px rgba(214,178,106,.6),inset 0 -3px 0 rgba(0,0,0,.55),0 1px 0 #000,0 2px 4px rgba(0,0,0,.5)}
  #guide .gd-ms{display:inline-block;width:1.25em;height:1.85em;vertical-align:middle}
  #guide .gd-ms svg{width:100%;height:100%;fill:none;stroke:#e6cf9c;stroke-width:1.4}
  #guide .gd-ms svg .on{fill:#e6b860;stroke:none}
  html.m #guide kbd{border-radius:999px;padding:0 .7em;font-family:'Shippori Mincho',var(--serif,serif);font-size:calc(var(--gd-k) + 1px)}
  /* a phone's button as it is drawn on the screen: a round button with its line drawing, or a tile with its icon (the ultimate's gold) */
  .gd-bt{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;width:2.1em;height:2.1em;flex:none;vertical-align:middle;color:#f0dcae;
    border-radius:50%;background:radial-gradient(circle at 50% 35%,rgba(70,52,34,.95),rgba(20,15,10,.95));box-shadow:inset 0 0 0 1.5px rgba(214,178,106,.75),0 1px 3px rgba(0,0,0,.6)}
  .gd-bt svg{width:58%;height:58%;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  .gd-bt svg .f{fill:currentColor;stroke:none}
  .gd-bt.fire{background:radial-gradient(circle at 50% 35%,rgba(120,40,30,.95),rgba(40,12,10,.95))}
  .gd-bt.tile{border-radius:5px;font-size:1.15em;line-height:1;background:linear-gradient(180deg,#2c241a,#120e0a);box-shadow:inset 0 0 0 1.5px rgba(201,164,92,.7),0 1px 3px rgba(0,0,0,.6)}
  .gd-bt.tile .ico,.gd-bt.tile img,.gd-bt.tile svg{width:78%;height:78%}
  .gd-bt.ult{box-shadow:inset 0 0 0 2px rgba(240,200,110,.95),0 0 8px rgba(240,200,110,.55)}
  .gd-pc{display:grid;place-items:center;width:64%;height:64%;background:center/contain no-repeat;font-style:normal;font-size:1.3em;line-height:1}
  /* a phone: glass and a thin rim, as the buttons are; a wedge on the side a skill's button is flicked to */
  html.m .gd-bt{position:relative;color:#f4ead2;background:rgba(70,63,53,.55);box-shadow:inset 0 0 0 1.2px rgba(241,228,196,.62)}
  html.m .gd-bt.fire{background:rgba(176,78,54,.6)}
  html.m .gd-bt.ult{box-shadow:inset 0 0 0 1.4px #ffe08c}
  .gd-bt[class*=' w-']::after{content:'';position:absolute;width:0;height:0;border:.26em solid transparent}
  .gd-bt.w-up::after{left:50%;top:-.5em;margin-left:-.26em;border-bottom-color:#ffe3a0;border-top-width:0}
  .gd-bt.w-down::after{left:50%;bottom:-.5em;margin-left:-.26em;border-top-color:#ffe3a0;border-bottom-width:0}
  .gd-bt.w-left::after{left:-.5em;top:50%;margin-top:-.26em;border-right-color:#ffe3a0;border-left-width:0}
  .gd-bt.w-right::after{right:-.5em;top:50%;margin-top:-.26em;border-left-color:#ffe3a0;border-right-width:0}
  #guide .gd-kc .gd-bt+.gd-bt{margin-left:2px}
  #guide .gd-f{display:flex;align-items:center;gap:8px;margin-top:8px;padding-top:7px;border-top:1px solid rgba(201,164,92,.18);font-size:calc(var(--gd-fs) - 2.5px);color:#9e927a}
  #guide .gd-f:empty{display:none}
  #guide .gd-f .gd-sk{position:relative;flex:1;white-space:nowrap}
  #guide .gd-f .gd-sk i{position:absolute;left:0;bottom:-4px;height:2px;width:var(--p,0%);background:#c9a45c}
  #guide .gd-f kbd{--gd-k:11px;height:1.7em;min-width:1.7em}
  #guide .gd-nx{flex:1;text-align:right;color:#dcc690;animation:gdBlink 1.6s ease-in-out infinite}
  @keyframes gdBlink{50%{opacity:.55}}
  #guide button{display:none;pointer-events:auto;cursor:pointer;font:600 13px/1 'Shippori Mincho',var(--serif,serif);color:#ead8ac;padding:6px 10px;border-radius:2px;border:1px solid rgba(201,164,92,.6);background:linear-gradient(180deg,rgba(46,39,30,.95),rgba(16,13,10,.95))}
  #guide button:hover{color:#fff3d6;border-color:rgba(236,212,154,.95)}
  html.altp #guide button,html.m #guide button{display:inline-block}
  html.m #guide button{flex:1 1 auto;font-size:17px;min-height:58px;padding:0 8px;white-space:nowrap;touch-action:none;color:#f4ead2;background:rgba(70,63,53,.5);border-color:rgba(241,228,196,.42);border-radius:5px} /* (58 at the size it is drawn: about 44 px under a finger) */
  html.altp #guide .gd-sk,html.m #guide .gd-sk{display:none}
  /* the time a hint stays: a thin line along the foot running down */
  #guide .gd-tm{position:absolute;left:0;right:0;bottom:0;height:2px;transform-origin:0 50%;background:linear-gradient(90deg,#8a6a34,#e0c27e);opacity:0;will-change:transform}
  #guide.timed .gd-tm{opacity:.8}
  /* the notes: a strip at the card's foot, or the card alone */
  #guide .gd-x{margin-top:8px;padding:6px 0 0 11px;border-top:1px solid rgba(201,164,92,.18);font-size:calc(var(--gd-fs) - 1px);line-height:1.5;color:#e2d6bc;position:relative;transition:opacity .5s}
  #guide .gd-x::before{content:'';position:absolute;left:0;top:13px;width:5px;height:5px;background:#c9a45c;transform:rotate(45deg)}
  #guide .gd-x b{color:#f2e2b8}
  #guide .gd-x:empty{display:none}
  #guide .gd-x.fade{opacity:0}
  #guide.xonly .gd-h,#guide.xonly .gd-t,#guide.xonly .gd-b,#guide.xonly .gd-s,#guide.xonly .gd-f{display:none}
  #guide.xonly .gd-x{margin-top:0;border-top:0;padding-top:0}
  #guide.xonly .gd-x::before{top:7px}
  /* kinds: a hint in a fight (its own tag colour), time standing still (a brighter frame) */
  #guide.hint .gd-tag{color:#d69a6a}
  #guide.hold{box-shadow:inset 0 0 0 1px rgba(232,198,128,.7),inset 0 0 0 2px rgba(0,0,0,.6),0 0 0 1px rgba(0,0,0,.7),0 0 26px rgba(232,198,128,.22),0 8px 26px rgba(0,0,0,.6)}
  /* all done: the title lights and a line of gold sweeps the card; then the next comes in */
  #guide.done .gd-t{color:#d6f0bf;text-shadow:0 0 10px rgba(143,191,114,.6),0 1px 0 #000}
  #guide.done{animation:gdDone .9s ease-out}
  @keyframes gdDone{0%{box-shadow:inset 0 0 0 1px rgba(214,240,191,.9),0 0 0 1px #000,0 0 30px rgba(143,191,114,.55)}100%{}}
  /* folded to its title while the panel of a thing near you is up (PC) */
  #guide.mini .gd-b,#guide.mini .gd-s,#guide.mini .gd-f{display:none} /* (a note stays: it is about the thing near you) */
  #guide.mini .gd-t{margin-bottom:0;font-size:calc(var(--gd-t) - 3px)}
  html.altp #guide.mini .gd-f{display:flex} /* (Alt held: its buttons there to be pressed, folded or not) */
  /* a phone: over health, right of the stick and of the left trigger (its place and width: mobile.js hudScale), lighter */
  html.m #guide{top:auto;transform:none !important;padding:9px 12px 10px 14px;--gd-bg:rgba(30,27,23,.86);background:var(--gd-bg);box-shadow:0 0 0 1px rgba(241,228,196,.3),0 6px 20px rgba(0,0,0,.4);border-radius:5px;text-shadow:none}
  html.m #guide::before{display:none}
  html.m #guide{--gd-fs:17px;--gd-t:20px;--gd-k:14px}

  /* ---- the spotlight ---- */
  #guide-iris{--gi-dim:.66;--gi-close:.5s;position:fixed;inset:0;z-index:40;display:none;pointer-events:none;overflow:hidden}
  #guide-iris.on{display:block;pointer-events:auto}
  #guide-iris .gi-hole{position:absolute;left:0;top:0;width:0;height:0;border-radius:50%;box-shadow:0 0 0 300vmax rgba(5,4,3,var(--gi-dim));
    transition:left var(--gi-close) cubic-bezier(.35,.75,.3,1),top var(--gi-close) cubic-bezier(.35,.75,.3,1),width var(--gi-close) cubic-bezier(.35,.75,.3,1),height var(--gi-close) cubic-bezier(.35,.75,.3,1),border-radius var(--gi-close)}
  /* (a soft edge inside the hole, so the dark does not end in a hard line) */
  #guide-iris .gi-hole::after{content:'';position:absolute;inset:-14px;border-radius:inherit;box-shadow:inset 0 0 14px 6px rgba(5,4,3,calc(var(--gi-dim) * .8))}
  #guide-iris .gi-ring{position:absolute;left:0;top:0;width:0;height:0;box-sizing:border-box;border-radius:50%;border:1.5px solid rgba(240,212,150,.95);opacity:0;
    box-shadow:0 0 10px rgba(240,200,120,.6),inset 0 0 8px rgba(240,200,120,.35);transition:opacity .25s}
  #guide-iris.shut .gi-ring{opacity:1;animation:giPulse 1.8s ease-in-out .1s infinite}
  @keyframes giPulse{50%{box-shadow:0 0 18px rgba(240,200,120,.85),inset 0 0 12px rgba(240,200,120,.5)}}
  #guide-iris.fast .gi-hole{transition:none}
  /* the line from the card's lozenge to the ring (shown once the hole has closed and the card has come to rest) */
  #guide-iris .gi-ln{position:absolute;left:0;top:0;height:2px;margin-top:-1px;transform-origin:0 50%;opacity:0;background:linear-gradient(90deg,#fff0c8,rgba(240,200,120,.85));box-shadow:0 0 6px rgba(240,200,120,.8)}
  #guide-iris.shut .gi-ln.on{opacity:1;transition:opacity .25s .3s}
  body.gd-hold #hud-lmid{-webkit-mask-image:none;mask-image:none;overflow:visible}

  /* ---- where to go: the mark over the place, an arrow at the screen's edge ---- */
  #guide-mk{position:fixed;left:0;top:0;pointer-events:none;z-index:5;display:none;flex-direction:column;align-items:center;margin:-18px 0 0 -50px;width:100px}
  #guide-mk.on{display:flex}
  #guide-mk.under{display:none}
  #guide-mk i{width:16px;height:16px;box-sizing:border-box;border:2px solid #f0d08a;background:rgba(201,164,92,.3);transform:rotate(45deg);box-shadow:0 0 12px rgba(240,208,138,.85),0 0 2px #000;animation:gmBob 1.1s ease-in-out infinite alternate}
  @keyframes gmBob{to{transform:translateY(-5px) rotate(45deg)}}
  #guide-mk b{margin-top:7px;font:600 13px/1.2 'Shippori Mincho',var(--serif,serif);color:#f4e0b0;text-align:center;text-shadow:0 0 3px #000,0 0 3px #000,0 1px 2px #000;white-space:nowrap}
  #guide-mk b em{display:block;font:700 15px/1.1 'Cinzel',var(--display,serif);font-style:normal;color:#fff0c8}
  #guide-mk s{display:none;position:absolute;left:50%;top:6px;width:0;height:0;margin-left:-11px;border-left:11px solid transparent;border-right:11px solid transparent;border-bottom:19px solid #f0d08a;
    transform-origin:50% 26px;filter:drop-shadow(0 0 6px rgba(240,200,120,.9)) drop-shadow(0 0 1px #000)}
  #guide-mk.off i{display:none}
  #guide-mk.off s{display:block}
  #guide-mk.off b{margin-top:34px}

  /* ---- lent to a screen (the class screen's tour, guide.js): at the foot of the box it is put in, its buttons for the pointer ---- */
  html #guide.gd-lent{position:absolute;left:10px;right:10px;top:auto !important;bottom:10px;width:auto !important;margin:0;z-index:2;transform:none !important;visibility:visible !important}
  #guide.gd-lent button{display:inline-block}
  #guide.gd-lent .gd-x{display:none} /* (a note of the hall is about the hall, not the screen) */
  #guide.gd-lent .gd-f{flex-wrap:wrap}
  #guide.gd-lent .gd-f .gd-go{margin-left:auto;color:#fff0c8;border-color:rgba(236,212,154,.9)}
  /* the part of the screen taught */
  #screens .gd-lit{outline:2px solid rgba(240,212,150,.95);outline-offset:3px;box-shadow:0 0 0 1px rgba(0,0,0,.7),0 0 18px rgba(240,200,120,.45);animation:gdLit 1.8s ease-in-out infinite}
  @keyframes gdLit{50%{outline-color:rgba(240,212,150,.4)}}
  `;
  { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }

  // ---------------- the elements: made once ----------------
  let card = null, iris = null, hole = null, ring = null, line = null, mk = null;
  const P = {}; // the card's parts
  GC.els = function () {
    if (card && card.isConnected) return card;
    // (lent to a screen that has gone: back to the HUD, as it was)
    if (card && card.classList.contains('gd-lent')) { GC.host(null); if (card.isConnected) return card; }
    const hud = (G.ui && G.ui.el && G.ui.el.hud) || document.getElementById('hud') || document.body;
    card = document.getElementById('guide') || document.createElement('div');
    card.id = 'guide';
    card.innerHTML = '<div class="gd-h"><span class="gd-tag"></span><span class="gd-n"></span></div><div class="gd-t"></div><div class="gd-b"></div><div class="gd-s"></div><div class="gd-f"></div><div class="gd-x"></div><i class="gd-tm"></i>';
    for (const k of ['tag', 'n', 't', 'b', 's', 'f', 'x', 'tm']) P[k] = card.querySelector('.gd-' + k);
    hud.appendChild(card);
    iris = document.getElementById('guide-iris') || document.createElement('div');
    iris.id = 'guide-iris'; iris.innerHTML = '<i class="gi-hole"></i><i class="gi-ring"></i><i class="gi-ln"></i>';
    hole = iris.children[0]; ring = iris.children[1]; line = iris.children[2];
    hud.appendChild(iris);
    mk = document.getElementById('guide-mk') || document.createElement('div');
    mk.id = 'guide-mk'; mk.innerHTML = '<s></s><i></i><b></b>';
    hud.appendChild(mk);
    // (a screen up - the class bench's, the stele's: the way to the next thing is not drawn over it. The game stands then, so nothing else would take it down)
    const scr = document.getElementById('screens');
    if (scr && !scr._gmk) { scr._gmk = 1; new MutationObserver(() => mk.classList.toggle('under', !!scr.firstElementChild)).observe(scr, { childList: true }); }
    iris.style.setProperty('--gi-dim', CFG.iris.dim); iris.style.setProperty('--gi-close', CFG.iris.close + 's');
    // the card's buttons: Alt's pointer on a PC, a finger on a phone (the press is the button's own: the look under it is not touched)
    for (const t of ['pointerdown', 'touchstart', 'mousedown']) card.addEventListener(t, (e) => { if (e.target.closest && e.target.closest('button')) e.stopPropagation(); });
    const press = (e) => {
      const b = e.target.closest && e.target.closest('button'); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      if (GC.onButton) GC.onButton(b.dataset.a);
    };
    // (a phone acts when the finger lets go on the button, as the hall's row does; a PC on the click)
    card.addEventListener('pointerup', (e) => { if (phone()) press(e); });
    card.addEventListener('click', (e) => { if (!phone()) press(e); else if (e.isTrusted === false) press(e); });
    // while time stands still, a press anywhere goes on (the card's own buttons excepted)
    iris.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (GC.onNext) GC.onNext('tap'); });
    if (G.HudLay && G.HudLay.adopt) G.HudLay.adopt();
    return card;
  };
  GC.card = () => GC.els();
  // the card lent to a box of a screen that covers the HUD (the class screen's tour: guide.js); null: back to the HUD (a phone: to its
  // column, hudlay.js HL.adopt - which leaves a lent card be). While lent its place is the box's (the CSS above), not worked out here
  GC.host = function (el) {
    if (el) {
      GC.els();
      if (card.parentNode !== el) el.appendChild(card);
      if (!card.classList.contains('gd-lent')) { card.classList.add('gd-lent', 'pop'); for (const c of ['t', 'b', 'l', 'r']) card.classList.remove('ar-' + c); card.classList.remove('mini'); }
      return;
    }
    if (!card || !card.classList.contains('gd-lent')) return;
    card.classList.remove('gd-lent');
    const hud = (G.ui && G.ui.el && G.ui.el.hud) || document.getElementById('hud') || document.body;
    hud.appendChild(card); spot = ''; placeNow = true;
    if (G.HudLay && G.HudLay.adopt) G.HudLay.adopt();
  };
  GC.lent = () => !!(card && card.classList.contains('gd-lent'));

  // ---------------- the card's content: each part written only when it changed ----------------
  const last = {};
  const set = (k, html) => { if (last[k] === html) return; last[k] = html; if (k === 'b' || k === 'f') G.ui.put(P[k], html); else P[k].innerHTML = html; };
  // o: { kind: 'step' | 'hold' | 'hint' | 'note', tag, n, title, lines: [{ k, a, ok }], sub, foot, fresh, done }
  let showing = false, kindNow = '', okWas = [];
  GC.show = function (o) {
    GC.els();
    if (!o) { if (showing) { showing = false; aside(0); card.classList.remove('on', 'pop', 'done', 'timed'); kindNow = ''; okWas = []; for (const k in last) if (k !== 'x') delete last[k]; } return; }
    const fresh = !!o.fresh || !showing || o.kind !== kindNow;
    set('tag', U.esc(o.tag || '手引き')); set('n', o.n || ''); set('t', (o.title || '').replace(/・/g, '・<wbr>')); // (a long title breaks after a ・, not inside a word: .gd-t keep-all)
    const lines = o.lines || [];
    set('b', lines.map((q) => `<div class="gd-p${q.ok ? ' ok' : ''}"><span class="gd-kc">${q.k || ''}</span><span class="gd-a">${q.a || ''}</span>${q.ok !== undefined ? '<i class="gd-ck"></i>' : ''}</div>`).join(''));
    // (a line just done: its mark lands with a small beat - only the one that changed, the nodes kept: UI.put)
    if (!fresh) lines.forEach((q, i) => { if (q.ok && !okWas[i]) { const el = P.b.children[i]; if (el) { el.classList.remove('new'); void el.offsetWidth; el.classList.add('new'); } } });
    okWas = lines.map((q) => !!q.ok);
    set('s', o.sub || ''); set('f', o.foot || '');
    for (const c of ['step', 'hold', 'hint', 'note']) card.classList.toggle(c, o.kind === c);
    card.classList.toggle('nok', !lines.some((q) => q.k)); // (no line with a key: the lines start at the card's left, not after an empty column)
    card.classList.toggle('xonly', !o.title && !lines.length && !!last.x);
    card.classList.toggle('done', !!o.done);
    card.classList.add('on');
    if (fresh) { card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop'); placeNow = true; if (!phone() && !card._tr && !GC.lent()) card.style.visibility = 'hidden'; } // (unseen until its first place is set: GC.pre)
    showing = true; kindNow = o.kind;
  };
  // the note strip (a first-time note under whatever the card shows, or alone)
  GC.note = function (html, fading) {
    GC.els();
    if (last.x !== (html || '')) { last.x = html || ''; P.x.innerHTML = html || ''; }
    P.x.classList.toggle('fade', !!fading);
    if (html && !showing) { GC.show({ kind: 'note' }); }
    if (!html && showing && kindNow === 'note') GC.show(null);
    card.classList.toggle('xonly', !!html && kindNow === 'note');
  };
  // the time a hint has left, 0..1 (null: not timed)
  GC.timer = function (k) {
    if (!card) return;
    const on = k !== null && k !== undefined;
    card.classList.toggle('timed', on);
    if (on) { const t = 'scaleX(' + Math.max(0, Math.min(1, k)).toFixed(3) + ')'; if (P.tm._t !== t) { P.tm._t = t; P.tm.style.transform = t; } }
  };
  GC.showing = () => showing;
  GC.kind = () => kindNow;

  // ---------------- keys and buttons as pictures ----------------
  GC.k = (s) => `<kbd>${U.esc(String(s))}</kbd>`;
  // a phone's button for an action, drawn as it is on the screen (its line drawing or its tile's icon); a key as a keycap where there is none
  const RB = { fire: 'fire', ads: 'ads', jump: 'jump', crouch: 'crouch', pile: 'crouch', reload: 'reload', interact: 'use', status: 'bag', inventory: 'bag', pause: 'pause', ping: 'ping', off: 'off' };
  const tileOf = (a) => { const u = G.ui || {}; return { flask: u.flEl, item1: u.itEls && u.itEls[0] }[a] || null; };
  // (a skill: its picture with a mark on the side its button is flicked to; the throwable, the grapple, the weapon in hand: their pictures)
  const picOf = (a) => {
    const P = G.player || {}, m = /^skill(\d)$/.exec(a), it = (id) => { const d = id && G.ITEM_BY_ID[id]; return d ? d.icon : ''; };
    if (m) { const s = P.skills && P.skills[+m[1] - 1]; return s ? [s.def.icon, ['up', 'left', 'down', 'right', ''][+m[1] - 1]] : null; }
    return a === 'grenade' ? [it(P.grenadeSel) || '💣', ''] : a === 'grapple' ? ['⚓', ''] : null;
  };
  GC.btn = function (a) {
    if (RB[a]) { const e = document.querySelector(`#m-btns .mb[data-id="${RB[a]}"] .mi`); if (e) return `<span class="gd-bt${a === 'fire' ? ' fire' : ''}">${e.innerHTML}</span>`; }
    // (the weapon in hand: as its plate on the screen shows it)
    if (/^(gun|w\d)$/.test(a)) { const e = document.querySelector('#m-gun .g'); return `<span class="gd-bt tile"><i class="gd-pc" style="${e ? U.esc(e.getAttribute('style') || '') : ''}">${e ? e.innerHTML : ''}</i></span>`; }
    const pc = picOf(a);
    if (pc) { const ky = G.Icons && G.Icons.keyOf(String(pc[0]).replace(/\uFE0F/g, '')), d = ky ? G.Icons.flat(ky) : ''; return `<span class="gd-bt${pc[1] ? ' w-' + pc[1] : ''}${a === 'skill1' ? ' ult' : ''}"><i class="gd-pc"${d ? ` style="background-image:url(&quot;${U.esc(d)}&quot;)"` : ''}>${d ? '' : G.Icons ? G.Icons.of(pc[0]) : pc[0]}</i></span>`; }
    const t = tileOf(a);
    if (t) {
      // (the flask's tile draws its bottle; the others carry an icon)
      const gl = a === 'flask' && t.querySelector('.fl-glass'), ic = t.querySelector('.ic');
      const inner = gl ? gl.innerHTML : ic ? ic.innerHTML : '';
      if (gl || (ic && (ic.children.length || !/^\s*·?\s*$/.test(ic.textContent)))) return `<span class="gd-bt tile${a === 'skill1' ? ' ult' : ''}">${inner}</span>`;
    }
    return GC.k(G.K(a));
  };
  // the mouse: l / r its button lit, w its wheel
  GC.mouse = (b) => `<span class="gd-ms"><svg viewBox="0 0 14 22"><rect x="1" y="1" width="12" height="20" rx="6"/><path d="M7 1v8M1 9h12"/>${b === 'l' ? '<path class="on" d="M7 1.6A5.4 5.4 0 0 0 1.6 7v1.4H7z"/>' : b === 'r' ? '<path class="on" d="M7 1.6A5.4 5.4 0 0 1 12.4 7v1.4H7z"/>' : b === 'w' ? '<rect class="on" x="6" y="3.4" width="2" height="4" rx="1"/>' : ''}</svg></span>`;

  // ---------------- the card's place (PC) ----------------
  // what it keeps clear of: the middle's cards and lines, the guardian's bar, the panel of a thing near you; and the spotlight's hole
  const OBS = ['#gain-host > *', '#anom-alert', '#wait-gauge.on', '#toasts > .toast', '#bossbar:not(.hidden)', '#interact-panel:not(.hidden)', '#surv-clock.on', '#trial-hud', '#ordeal-hud'];
  let obs = [], obsAt = -1e9, placeNow = true, spot = '', cw = 0, ch = 0, ipUp = false, holeBox = null;
  const read = (now) => {
    obsAt = now; obs = [];
    for (const sel of OBS) for (const e of document.querySelectorAll(sel)) {
      if (!e.isConnected || e.classList.contains('lc-off')) continue;
      const q = e.getBoundingClientRect(); if (q.width < 4 || q.height < 4) continue;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity < 0.05) continue;
      obs.push({ l: q.left, t: q.top, r: q.right, b: q.bottom, ip: e.id === 'interact-panel' });
    }
    ipUp = obs.some((o) => o.ip);
    cw = card.offsetWidth; ch = card.offsetHeight;
  };
  const over = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
  // the boxes of each place for a card w x h: null where it does not fit
  function spotBox(id, w, h, B, W, H) {
    const cx = W / 2, cy = H / 2, c = CFG.pc;
    let x, y;
    if (id === 'right') { x = B.r - w; y = B.b - h; if (x < cx + c.aimX) return null; }
    else if (id === 'left') { x = B.l; y = B.b - h; if (x + w > cx - c.aimX) return null; }
    else if (id === 'low') { x = U.clamp(cx - w / 2, B.l, Math.max(B.l, B.r - w)); y = B.b - h; if (y < cy + c.aimY) return null; }
    else if (id === 'high') { x = U.clamp(cx - w / 2, B.l, Math.max(B.l, B.r - w)); y = B.t + 8; if (y + h > cy - c.aimY) return null; }
    else return null;
    if (y < B.t) return null;
    return { l: x, t: y, r: x + w, b: y + h };
  }
  // read at the head of the game's frame (game.js: before the frame writes anything), at most every CFG.reread ms
  GC.pre = function (now) {
    if (!showing || !card || card.classList.contains('gd-lent')) return;
    if (!placeNow && now - obsAt < CFG.reread) return;
    if (phone()) { obsAt = now; placeNow = false; phoneAim(); return; }
    read(now);
    place();
  };
  // ---- beside the thing taught (time standing, a hole on the screen) ----
  // the card's box right next to the hole: above or under it first (the side with more room), then to its right or left
  function nearBox(hb, w, h, W, H) {
    const g = CFG.near.gap, m = CFG.near.edge, cx = (hb.l + hb.r) / 2, cy = (hb.t + hb.b) / 2;
    const vx = U.clamp(cx - w / 2, m, W - w - m), vy = U.clamp(cy - h / 2, m, H - h - m);
    const C = { b: { side: 'b', l: vx, t: hb.t - g - h }, t: { side: 't', l: vx, t: hb.b + g }, l: { side: 'l', l: hb.r + g, t: vy }, r: { side: 'r', l: hb.l - g - w, t: vy } };
    const order = cy > H / 2 ? ['b', 't', 'l', 'r'] : ['t', 'b', 'l', 'r'];
    if (cx < W * 0.3) order.splice(2, 2, 'l', 'r'); else if (cx > W * 0.7) order.splice(2, 2, 'r', 'l');
    for (const id of order) {
      const c = C[id];
      if (c.t < m || c.t + h > H - m || c.l < m || c.l + w > W - m) continue;
      return { l: c.l, t: c.t, r: c.l + w, b: c.t + h, side: c.side };
    }
    return null;
  }
  // the lozenge on the side of the card that faces the hole, at the hole's middle along that side; the line from it on to the ring
  let aimK = '';
  function aimAt(cb, hb, round) {
    let side = '';
    if (hb && cb) {
      // (the side with the wider gap to the hole: a hole up and far to the right is pointed at from the card's right side)
      const gx = Math.max(hb.l - cb.r, cb.l - hb.r), gy = Math.max(hb.t - cb.b, cb.t - hb.b);
      if (gx > -2 || gy > -2) side = gx > gy ? (hb.l >= cb.r - 2 ? 'r' : 'l') : (hb.t >= cb.b - 2 ? 'b' : 't');
      else {
        // (the card over part of a big hole - a phone's column beside a wide red circle: the side toward the hole's middle)
        const dx = (hb.l + hb.r - cb.l - cb.r) / 2, dy = (hb.t + hb.b - cb.t - cb.b) / 2;
        side = Math.abs(dx) / (cb.r - cb.l) > Math.abs(dy) / (cb.b - cb.t) ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'b' : 't');
      }
    }
    for (const c of ['t', 'b', 'l', 'r']) card.classList.toggle('ar-' + c, side === c);
    if (!side) { if (line.classList.contains('on')) line.classList.remove('on'); aimK = ''; return; }
    const w = cb.r - cb.l, h = cb.b - cb.t, cx = (hb.l + hb.r) / 2, cy = (hb.t + hb.b) / 2;
    const ga = side === 't' || side === 'b' ? U.clamp(cx - cb.l, 16, w - 16) : U.clamp(cy - cb.t, 16, h - 16);
    card.style.setProperty('--ga', Math.round(ga) + 'px');
    // (from the lozenge's tip to the ring: the nearest point of the hole's box, or of its circle)
    const ax = side === 'l' ? cb.l - 7 : side === 'r' ? cb.r + 7 : cb.l + ga, ay = side === 't' ? cb.t - 7 : side === 'b' ? cb.b + 7 : cb.t + ga;
    let bx, by;
    if (round) { const rr = (hb.r - hb.l) / 2, dx = ax - cx, dy = ay - cy, d = Math.hypot(dx, dy) || 1; const k = Math.min(d, rr); bx = cx + (dx / d) * k; by = cy + (dy / d) * k; } // (a tip inside the ring: no line)
    else { bx = U.clamp(ax, hb.l, hb.r); by = U.clamp(ay, hb.t, hb.b); }
    const len = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, bx - ax);
    const k = `${Math.round(ax)},${Math.round(ay)},${Math.round(len)},${ang.toFixed(2)}`;
    if (k === aimK) return;
    aimK = k;
    line.classList.remove('on');
    if (len < 3) return;
    Object.assign(line.style, { left: ax + 'px', top: ay + 'px', width: len + 'px', transform: `rotate(${ang}rad)` });
    void line.offsetWidth; line.classList.add('on');
  }
  // a phone: the rings over health (states, guard, what a flask still gives) slide out from under the card, to its right (mobile.js hudScale: --gdp)
  let gdp = 0;
  function aside(v) { if (v !== gdp) { gdp = v; if (v) document.documentElement.style.setProperty('--gdp', v + 'px'); else document.documentElement.style.removeProperty('--gdp'); } }
  function clearRings() {
    const bl = document.getElementById('hud-bl'); if (!bl) return; const h = bl.getBoundingClientRect(), hp = document.getElementById('hp-wrap'), q = card.getBoundingClientRect();
    const up = hp && hp.getBoundingClientRect().top - h.top > 8; // (a row is up over health)
    aside(up && h.top < q.bottom - 2 && h.bottom > q.top && h.left < q.right && h.right > q.left ? Math.round(q.right - h.left + 8) : 0);
  }
  // a phone: the card stays in the left column, moved down within it toward the thing taught (no lower than the buttons under it)
  function phoneAim() {
    const hb = irisOn && holeBox && kindNow === 'hold' ? holeBox : null, st = card.style;
    if (!hb) { if (st.top) st.left = st.top = st.bottom = ''; aimAt(null, null); clearRings(); return; }
    const q = card.getBoundingClientRect(), sc = card.offsetHeight ? q.height / card.offsetHeight : 1, nb = nearBox(hb, q.width, q.height, innerWidth, innerHeight);
    // (set in the card's own px: it is drawn with zoom)
    if (nb) { const l = Math.round(nb.l / sc) + 'px', tp = Math.round(nb.t / sc) + 'px'; if (st.left !== l) st.left = l; if (st.top !== tp) { st.top = tp; st.bottom = 'auto'; } }
    else if (st.top) st.left = st.top = st.bottom = '';
    aimAt(nb || { l: q.left, t: q.top, r: q.right, b: q.bottom }, hb, holeRound);
  }
  function place() {
    placeNow = false;
    const W = innerWidth, H = innerHeight, B = (G.HudLay && G.HudLay.box) || { l: W * 0.25, r: W * 0.75, t: 52, b: H - 150 }, c = CFG.pc;
    // (as wide as the room right of the crosshair allows)
    const w = Math.round(U.clamp(B.r - (W / 2 + c.aimX), c.wMin, c.wMax));
    if (card._w !== w) { card._w = w; card.style.width = w + 'px'; }
    card.classList.toggle('mini', ipUp && kindNow !== 'hold');
    cw = card.offsetWidth; ch = card.offsetHeight; // (as it is now drawn: its width set, folded or not)
    // (time standing with a hole: right beside it, pointing at it)
    const nb = kindNow === 'hold' && holeBox ? nearBox(holeBox, cw, ch, W, H) : null;
    let pick = nb ? { id: 'near', bx: nb } : null;
    if (!pick) {
      const avoid = obs.map((o) => ({ l: o.l - c.gap, t: o.t - c.gap, r: o.r + c.gap, b: o.b + c.gap }));
      if (holeBox) avoid.push(holeBox);
      let best = null, bestA = Infinity, keep = null;
      for (const id of c.spots) {
        const bx = spotBox(id, cw, ch, B, W, H); if (!bx) continue;
        let a = 0; for (const o of avoid) a += over(bx, o);
        if (id === spot && a === 0) keep = { id, bx };
        if (a < bestA) { bestA = a; best = { id, bx }; if (a === 0 && !keep) break; }
      }
      pick = keep || best || { id: 'low', bx: { l: W / 2 - cw / 2, t: B.b - ch } };
    }
    aimAt(nb ? { l: Math.round(nb.l), t: Math.round(nb.t), r: Math.round(nb.l) + cw, b: Math.round(nb.t) + ch } : null, holeBox, holeRound);
    const fresh = spot === '';
    spot = pick.id;
    const tr = `translate(${Math.round(pick.bx.l)}px,${Math.round(pick.bx.t)}px)`;
    if (card._tr !== tr) {
      // (the first place: put there at once; a move after: a short slide)
      if (fresh) { card.style.transition = 'none'; card.style.transform = tr; void card.offsetWidth; card.style.transition = ''; } else card.style.transform = tr;
      card._tr = tr;
    }
    if (card.style.visibility) card.style.visibility = '';
  }
  GC.place = () => { placeNow = true; };
  GC.spot = () => spot;

  // ---------------- the spotlight ----------------
  // t: { el: an element or a list of them (their boxes as one), or rect: { l, t, r, b }, or world: { p: Vector3, r: metres } }
  let irisOn = false, irisT = null, holeRound = false;
  const v3 = new THREE.Vector3(), v3b = new THREE.Vector3();
  const boxOf = (t) => {
    if (!t) return null;
    if (t.rect) return t.rect;
    // (a thing in the world and pieces of the HUD over it as one box - a foe and its bar)
    if (t.world && t.also) {
      const a = boxOf({ world: t.world }), b = boxOf({ el: t.also });
      if (!a || a.off) return a; if (!b) return a;
      return { l: Math.min(a.l, b.l), t: Math.min(a.t, b.t), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) };
    }
    if (t.el) {
      const list = (Array.isArray(t.el) ? t.el : [t.el]).filter((e) => e && e.isConnected);
      let u = null;
      for (const e of list) { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue; u = u ? { l: Math.min(u.l, r.left), t: Math.min(u.t, r.top), r: Math.max(u.r, r.right), b: Math.max(u.b, r.bottom) } : { l: r.left, t: r.top, r: r.right, b: r.bottom }; }
      return u;
    }
    if (t.world && G.camera) {
      const cam = G.camera, W = innerWidth, H = innerHeight;
      v3.copy(t.world.p).project(cam); if (v3.z > 1) return { off: true };
      const x = (v3.x * 0.5 + 0.5) * W, y = (-v3.y * 0.5 + 0.5) * H;
      // (its radius on the screen: a point r metres to the side of it, put on the screen too)
      v3b.copy(t.world.p); const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion); v3b.addScaledVector(right, t.world.r || 1).project(cam);
      const rp = Math.max(CFG.iris.minR, Math.abs((v3b.x * 0.5 + 0.5) * W - x));
      if (x < -rp || x > W + rp || y < -rp || y > H + rp) return { off: true, x, y };
      return { l: x - rp, t: y - rp, r: x + rp, b: y + rp, round: true };
    }
    return null;
  };
  // put on: the hole closes in from all of the screen to the target; null: taken away
  GC.spotlight = function (t) {
    GC.els();
    if (!t) { if (irisOn) { irisOn = false; iris.classList.remove('on', 'shut'); document.body.classList.remove('gd-hold'); holeBox = null; placeNow = true; aimAt(null, null); if (card.style.top) card.style.top = ''; } irisT = null; return null; }
    const b = boxOf(t);
    irisT = t;
    const W = innerWidth, H = innerHeight;
    document.body.classList.add('gd-hold');
    if (!b || b.off) {
      // (nothing to show on the screen: all of it dimmed, the card alone - the arrow at the edge points the way: GC.mark)
      iris.classList.add('on'); iris.classList.remove('shut');
      Object.assign(hole.style, { left: W / 2 + 'px', top: H / 2 + 'px', width: '0px', height: '0px' });
      holeBox = null; irisOn = true; placeNow = true; aimAt(null, null);
      return b;
    }
    const pad = phone() ? CFG.iris.padPhone : CFG.iris.pad;
    let l = b.l - pad, tp = b.t - pad, w = b.r - b.l + pad * 2, h = b.b - b.t + pad * 2;
    // (a long box gets a rounded box, a near-square one a circle round it)
    const round = b.round || Math.max(w, h) / Math.min(w, h) < 1.6;
    if (round && !b.round) { const d = Math.hypot(w, h); l -= (d - w) / 2; tp -= (d - h) / 2; w = h = d; }
    const rad = round ? '50%' : Math.min(w, h) / 2 + 'px';
    holeBox = { l, t: tp, r: l + w, b: tp + h }; holeRound = round;
    // (the closing: from a hole wider than the screen to the target)
    if (!irisOn) {
      const D = Math.hypot(W, H) * 2.2, cx = l + w / 2, cy = tp + h / 2;
      iris.classList.add('fast', 'on'); iris.classList.remove('shut');
      Object.assign(hole.style, { left: cx - D / 2 + 'px', top: cy - D / 2 + 'px', width: D + 'px', height: D + 'px', borderRadius: '50%' });
      void hole.offsetWidth; iris.classList.remove('fast');
      setTimeout(() => { if (irisOn) iris.classList.add('shut'); }, CFG.iris.close * 1000);
    } else iris.classList.add('shut');
    Object.assign(hole.style, { left: l + 'px', top: tp + 'px', width: w + 'px', height: h + 'px', borderRadius: rad });
    Object.assign(ring.style, { left: l + 'px', top: tp + 'px', width: w + 'px', height: h + 'px', borderRadius: rad });
    irisOn = true; placeNow = true;
    return b;
  };
  GC.irisOn = () => irisOn;
  GC.holeBox = () => holeBox;

  // ---------------- where to go: the ring on the floor, the pillar of light, the mark on the screen ----------------
  // (made once a world is there, and kept: drawn for a frame unseen at once, so that its look is ready before it is first needed)
  let ringM = null, beamM = null, inW = null;
  const beamTex = () => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 128;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 128, 0, 0);
    g.addColorStop(0, 'rgba(255,214,140,1)'); g.addColorStop(0.18, 'rgba(255,200,120,0.75)'); g.addColorStop(0.6, 'rgba(240,180,100,0.22)'); g.addColorStop(1, 'rgba(240,180,100,0)');
    x.fillStyle = g; x.fillRect(0, 0, 4, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  function marks(w) {
    if (ringM && inW === w) return;
    if (!ringM) {
      ringM = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 48, 1), new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      ringM.rotation.x = -Math.PI / 2; ringM.renderOrder = 2;
      const B = CFG.beam;
      beamM = new THREE.Mesh(new THREE.CylinderGeometry(B.r, B.r * 1.25, B.h, 24, 1, true), new THREE.MeshBasicMaterial({ map: beamTex(), transparent: true, opacity: B.op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      beamM.renderOrder = 2;
      // (kept from world to world: a world let go leaves them be - world.js dispose)
      ringM.geometry.userData.shared = beamM.geometry.userData.shared = true;
    }
    if (ringM.parent) ringM.parent.remove(ringM); if (beamM.parent) beamM.parent.remove(beamM);
    w.group.add(ringM); w.group.add(beamM); inW = w;
    // (seen once, unseen to the eye: its shaders are made now, not when the first goal needs it)
    ringM.visible = beamM.visible = true; ringM.material.opacity = 0; beamM.material.opacity = 0; ringM.position.set(0, -50, 0); beamM.position.set(0, -50, 0);
  }
  GC.warm = function (w) { if (w && w.group) marks(w); };
  // at: { x, y, z (the floor), name, h (the mark's height), sx, sz (the thing itself) } or null
  GC.mark = function (at, t) {
    GC.els();
    const w = G.world;
    // (nothing to point at: the ring and the pillar stay drawn, unseen and far under the floor, so their look is never made again)
    if (!at || !w || !w.group) { mk.classList.remove('on'); if (w && w.group) marks(w); if (ringM && ringM.material.opacity) { ringM.material.opacity = 0; beamM.material.opacity = 0; ringM.position.set(0, -50, 0); beamM.position.set(0, -50, 0); } return; }
    marks(w);
    ringM.position.set(at.x, at.y, at.z); beamM.position.set(at.x, at.y + CFG.beam.h / 2, at.z);
    const s = Math.sin(t * 3);
    ringM.material.opacity = 0.35 + 0.2 * s; ringM.scale.setScalar(1 + 0.06 * s);
    beamM.material.opacity = CFG.beam.op * (0.8 + 0.2 * s);
    const cam = G.camera, Pl = G.player; if (!cam || !Pl) return;
    const W = innerWidth, H = innerHeight;
    v3.set(at.sx, at.h, at.sz).project(cam);
    let x = (v3.x * 0.5 + 0.5) * W, y = (-v3.y * 0.5 + 0.5) * H;
    const behind = v3.z > 1;
    let off = behind || x < 40 || x > W - 40 || y < 70 || y > H - 150;
    const d = Math.round(Math.hypot(Pl.pos.x - at.x, Pl.pos.z - at.z));
    let ang = 0;
    if (off) {
      // (out of view: at the edge along the way to it, an arrow turned toward it - the angle as the foes' edge marks reckon it, enemies.js)
      const tx = at.sx - Pl.pos.x, tz = at.sz - Pl.pos.z;
      ang = Math.atan2(tx, -tz) + Pl.yaw;
      const cx = W / 2, cy = H / 2, sx = Math.sin(ang), sy = -Math.cos(ang);
      const kk = Math.min((cx - 60) / Math.max(0.001, Math.abs(sx)), (cy - 70) / Math.max(0.001, Math.abs(sy)));
      x = cx + sx * kk; y = cy + sy * kk;
    }
    if (G.ui.markClamp) { const c = G.ui.markClamp(x, y, 40, 30, mk); x = c[0]; y = c[1]; off = off || c[2]; }
    else { x = U.clamp(x, 40, W - 40); y = U.clamp(y, 70, H - 150); }
    mk.classList.add('on'); mk.classList.toggle('off', off);
    mk.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    const a = off ? `rotate(${ang.toFixed(2)}rad)` : '';
    const sEl = mk.firstChild; if (sEl._a !== a) { sEl._a = a; sEl.style.transform = a; }
    const h = `${U.esc(at.name)}<em>${d}m</em>`;
    const b = mk.lastChild; if (b._h !== h) { b.innerHTML = h; b._h = h; }
    if (d < 2.2 && !at.stay) mk.classList.remove('on');
  };
  GC.markOn = () => !!(mk && mk.classList.contains('on'));

  // made at once (no frame waits on them the first time they are wanted)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { try { GC.els(); } catch (e) { /* the HUD later */ } });
  else setTimeout(() => { try { GC.els(); } catch (e) { /* the HUD later */ } }, 0);
})();
