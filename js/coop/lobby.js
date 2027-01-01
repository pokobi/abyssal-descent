'use strict';
// Co-op: the screens of the room over the hall of descent - the steps of a connection to a friend's room and what to do when it fails, a
// dialog frame (a question, the rules of playing together), and the dark between the hall and the first area. The hall itself is the room
// (hall.js); the friends' screen is friends.js. What is said on the wire is core.js's; this file only draws.
(function () {
  const K = G.Coop, U = G.U, esc = U.esc;
  const UI = (K.UI = {});
  const COLS = ['#ffd27a', '#7ad0ff', '#ff9ab0', '#9aef8a'];
  const pcol = (id) => (K.colOf ? K.colOf(id) : COLS[id % COLS.length]);
  const isM = () => !!(window.G_MOBILE || document.documentElement.classList.contains('m'));
  const CSS = `
  #coop-lobby{position:fixed;inset:0;z-index:9000;display:block;font-family:var(--serif);color:var(--text);font-weight:500;-webkit-font-smoothing:antialiased;overflow:hidden;user-select:none;-webkit-user-select:none;transition:opacity .45s}
  #coop-lobby *{box-sizing:border-box}
  #coop-lobby.leave{opacity:0;pointer-events:none}
  #coop-lobby button{font-family:var(--serif);color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
  #coop-lobby button:disabled{cursor:default}
  /* ---- the shared pieces: a framed plate, the headings over a gold rule, a ghost button, the gold seal ---- */
  #coop-lobby .lb-plate{position:relative;background-image:var(--s-tl),var(--s-tr),var(--s-br),var(--s-bl),var(--grain),linear-gradient(180deg,rgba(34,30,25,.95),rgba(15,13,10,.97));
    background-position:left 2px top 2px,right 2px top 2px,right 2px bottom 2px,left 2px bottom 2px,0 0,0 0;background-repeat:no-repeat,no-repeat,no-repeat,no-repeat,repeat,no-repeat;
    border:1px solid #070605;border-radius:3px;box-shadow:var(--frame),0 10px 30px rgba(0,0,0,.6)}
  #coop-lobby .lb-great{background-image:var(--c-tl),var(--c-tr),var(--c-br),var(--c-bl),var(--crest),var(--crest-b),var(--grain),linear-gradient(180deg,rgba(34,30,25,.96),rgba(15,13,10,.98));
    background-position:left 2px top 2px,right 2px top 2px,right 2px bottom 2px,left 2px bottom 2px,center top 1px,center bottom 1px,0 0,0 0;background-repeat:no-repeat,no-repeat,no-repeat,no-repeat,no-repeat,no-repeat,repeat,no-repeat;box-shadow:var(--frame),0 18px 60px rgba(0,0,0,.75)}
  #coop-lobby .lb-h{display:flex;align-items:baseline;gap:10px;font-family:var(--display);font-weight:700;font-size:15px;letter-spacing:.2em;color:var(--gold2);padding:0 2px 9px;background:linear-gradient(90deg,rgba(201,164,92,.7),rgba(201,164,92,.18) 70%,transparent) left bottom/100% 1px no-repeat;margin:0 0 10px;text-shadow:0 1px 0 #000}
  #coop-lobby .lb-h small{margin-left:auto;font-family:var(--serif);font-size:12px;letter-spacing:.06em;color:var(--dim);font-weight:500}
  #coop-lobby .lb-h em{font-style:normal;font-family:'Cinzel',var(--serif);font-size:13px;letter-spacing:.1em;color:#a99568}
  #coop-lobby .btn{font-family:var(--serif)}
  #coop-lobby .lb-ghost{display:inline-flex;align-items:center;gap:8px;min-height:38px;padding:7px 16px;border:1px solid #070605;border-radius:2px;background:linear-gradient(180deg,rgba(49,43,35,.85),rgba(24,21,15,.9));
    box-shadow:inset 0 0 0 1px rgba(201,164,92,.34),0 2px 0 #000;font-size:14px;letter-spacing:.08em;color:#e4d6b8;transition:box-shadow .15s,color .15s}
  #coop-lobby .lb-ghost:hover{color:#fff3d6;box-shadow:inset 0 0 0 1px rgba(236,212,154,.85),inset 0 0 16px rgba(201,164,92,.16),0 2px 0 #000}
  #coop-lobby .lb-ghost:active{transform:translateY(1px)}
  #coop-lobby .lb-seal{display:grid;place-items:center;border-radius:50%;background:radial-gradient(circle at 50% 35%,rgba(70,60,46,.9),rgba(10,9,7,.96));box-shadow:inset 0 2px 6px rgba(0,0,0,.8),0 0 0 1px rgba(170,138,84,.55),0 0 0 3px rgba(0,0,0,.6),0 0 0 4px rgba(170,138,84,.2)}
  #coop-lobby kbd{display:inline-block;min-width:22px;padding:0 6px;border:1px solid #0a0908;border-radius:3px;background:linear-gradient(180deg,#4a4238,#25211b);box-shadow:inset 0 0 0 1px rgba(201,164,92,.3),0 2px 0 #000;font:600 12px var(--serif);color:var(--gold2);text-align:center}
  #coop-lobby .lb-field{position:relative;width:min(300px,64vw);height:46px;border-radius:2px;background:linear-gradient(180deg,rgba(0,0,0,.6),rgba(30,26,21,.55));box-shadow:inset 0 2px 5px rgba(0,0,0,.85),0 0 0 1px rgba(170,138,84,.5),0 0 0 3px rgba(0,0,0,.6),0 0 0 4px rgba(170,138,84,.16)}
  #coop-lobby .lb-field:focus-within{box-shadow:inset 0 2px 5px rgba(0,0,0,.85),0 0 0 1px rgba(236,212,154,.95),0 0 0 3px rgba(0,0,0,.6),0 0 0 4px rgba(201,164,92,.35),0 0 18px rgba(201,164,92,.18)}
  #coop-lobby .lb-field input{all:unset;box-sizing:border-box;width:100%;height:100%;padding:0 16px;font:600 19px var(--serif);letter-spacing:.08em;color:#f4ead2;caret-color:var(--gold2);user-select:text;-webkit-user-select:text}
  #coop-lobby .lb-field input::placeholder{color:rgba(190,175,145,.4)}
  /* ================= the steps of the connection, and a failure ================= */
  #coop-lobby .lb-conn{position:absolute;inset:0;z-index:5;display:none;align-items:center;justify-content:center;background:rgba(4,3,2,.72);backdrop-filter:blur(2px);padding:16px}
  #coop-lobby.conn-on .lb-conn{display:flex}
  #coop-lobby .lb-cp{width:min(560px,100%);padding:30px 34px 26px;display:flex;flex-direction:column;gap:16px;animation:lbPop .3s both}
  #coop-lobby .lb-cp-h{font-family:var(--display);font-weight:700;font-size:24px;letter-spacing:.2em;color:var(--gold2);text-align:center;padding-bottom:12px;background:var(--rule) center bottom no-repeat}
  #coop-lobby .lb-cp-code{text-align:center;font:700 14px 'Cinzel',serif;letter-spacing:.3em;color:#a8946a;margin-top:-8px}
  #coop-lobby .lb-steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px}
  #coop-lobby .lb-steps li{display:flex;align-items:center;gap:14px;padding:9px 6px;font-size:16px;color:#7f735e;letter-spacing:.06em;transition:color .3s}
  #coop-lobby .lb-steps li i{width:26px;height:26px;flex:none;display:grid;place-items:center;border-radius:50%;font-style:normal;font-size:13px;box-shadow:0 0 0 1px rgba(170,138,84,.35);color:#6e6350;position:relative}
  #coop-lobby .lb-steps li.now{color:#f1e4c4}
  #coop-lobby .lb-steps li.now i{box-shadow:0 0 0 1px rgba(236,212,154,.8);color:transparent}
  #coop-lobby .lb-steps li.now i::after{content:'';position:absolute;inset:-4px;border-radius:50%;border:2px solid transparent;border-top-color:var(--gold2);border-right-color:rgba(236,212,154,.4);animation:lbSpin .9s linear infinite}
  #coop-lobby .lb-steps li.ok{color:#c9bb9a}
  #coop-lobby .lb-steps li.ok i{background:radial-gradient(circle,#d9b96e,#8c6828);color:#1b1307;box-shadow:0 0 0 1px rgba(255,236,190,.5);font-weight:900}
  #coop-lobby .lb-steps li.bad{color:#f0a084}
  #coop-lobby .lb-steps li.bad i{background:#6a2418;color:#ffd0c0;box-shadow:0 0 0 1px rgba(240,140,110,.7)}
  #coop-lobby #cl-err{min-height:20px;text-align:center;font-size:15px;line-height:1.6;color:#d8cbae;letter-spacing:.04em}
  #coop-lobby .lb-cp.fail #cl-err{font-size:18px;color:#ffb59a;font-weight:700}
  #coop-lobby .lb-next{display:none;margin:0;padding:12px 16px 12px 18px;list-style:none;flex-direction:column;gap:7px;font-size:14px;line-height:1.6;color:#d5c9ae;background:rgba(0,0,0,.3);box-shadow:inset 0 0 0 1px rgba(170,138,84,.22);border-radius:2px}
  #coop-lobby .lb-next::before{content:'対処';font-family:var(--display);font-size:12px;letter-spacing:.24em;color:#c9a45c}
  #coop-lobby .lb-next li{padding-left:18px;background:var(--loz) left 6px/7px no-repeat}
  #coop-lobby .lb-cp.fail .lb-next{display:flex}
  #coop-lobby .lb-cp-b{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
  #coop-lobby .lb-cp{position:relative}
  #coop-lobby .lb-cpset{position:absolute;top:10px;right:10px;min-width:40px;min-height:40px;padding:0;font-size:18px}
  html.lb-set #app{z-index:9800}
  html.lb-set #app > :not(#screens){visibility:hidden}
  html.lb-set #screens{position:fixed;inset:0;z-index:1}
  html.lb-set #m-edit{z-index:9900}
  #coop-lobby .lb-cp-b .btn{min-width:150px;min-height:44px;font-size:16px}
  /* ================= the modal: the rules, a question ================= */
  #coop-lobby .lb-modal{position:absolute;inset:0;z-index:8;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(3,2,2,.7);backdrop-filter:blur(2px)}
  #coop-lobby .lb-modal.on{display:flex}
  #coop-lobby .lb-dlg{width:min(760px,100%);max-height:calc(100% - 20px);display:flex;flex-direction:column;padding:26px 28px 22px;animation:lbPop .28s both}
  #coop-lobby .lb-dlg.small{width:min(520px,100%)}
  #coop-lobby .lb-dlg-h{flex:none;font-family:var(--display);font-weight:700;font-size:24px;letter-spacing:.2em;color:var(--gold2);text-align:center;padding-bottom:12px;margin-bottom:14px;background:var(--rule) center bottom no-repeat}
  #coop-lobby .lb-dlg-b{min-height:0;overflow-y:auto;padding:2px 6px 2px 2px}
  #coop-lobby .lb-dlg-f{flex:none;display:flex;gap:12px;justify-content:center;margin-top:18px;flex-wrap:wrap}
  #coop-lobby .lb-dlg-f .btn{min-width:150px;min-height:46px;font-size:16px}
  #coop-lobby .lb-dlg p{margin:0;font-size:16px;line-height:1.75;color:#ddd0b2;text-align:center}
  #coop-lobby .lb-acc{border-radius:2px;margin-bottom:8px;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(170,138,84,.24)}
  #coop-lobby .lb-acc > button{all:unset;box-sizing:border-box;width:100%;display:flex;align-items:center;gap:14px;padding:13px 16px;cursor:pointer;font-size:16px;font-weight:700;letter-spacing:.08em;color:#ecdcb6}
  #coop-lobby .lb-acc > button .lb-seal{width:34px;height:34px;font-size:18px;flex:none}
  #coop-lobby .lb-acc > button small{font-weight:500;font-size:12px;color:var(--dim);letter-spacing:.02em;margin-left:4px}
  #coop-lobby .lb-acc > button::after{content:'';margin-left:auto;width:9px;height:9px;border-right:2px solid var(--gold);border-bottom:2px solid var(--gold);transform:rotate(45deg) translate(-2px,-2px);transition:transform .25s}
  #coop-lobby .lb-acc.open > button::after{transform:rotate(225deg) translate(-2px,-2px)}
  #coop-lobby .lb-acc > button:hover{color:#fff3d6}
  #coop-lobby .lb-acc > div{display:none;padding:0 18px 14px 64px}
  #coop-lobby .lb-acc.open > div{display:block;animation:lbFade .3s both}
  #coop-lobby .lb-acc ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:7px}
  #coop-lobby .lb-acc li{font-size:14px;line-height:1.65;color:#d3c6aa;padding-left:16px;background:var(--loz) left 8px/7px no-repeat}
  #coop-lobby .lb-acc li b{color:#f1dfb4;font-weight:700}
  #coop-lobby .lb-toast{position:absolute;left:50%;bottom:110px;z-index:9;transform:translateX(-50%);padding:9px 22px;border-radius:2px;font-size:14px;letter-spacing:.06em;color:#f3e2b8;pointer-events:none;opacity:0;transition:opacity .3s;
    background:linear-gradient(180deg,rgba(34,30,25,.97),rgba(15,13,10,.98));box-shadow:var(--frame-thin),0 8px 20px rgba(0,0,0,.6)}
  #coop-lobby .lb-toast.on{opacity:1}
  /* ================= the dark before the first area ================= */
  #coop-depart{position:fixed;inset:0;z-index:9500;display:none;flex-direction:column;align-items:center;justify-content:center;gap:18px;pointer-events:none;background:#050403;opacity:0;transition:opacity .55s;font-family:var(--serif);color:var(--text)}
  #coop-depart.on{display:flex}
  #coop-depart.show{opacity:1}
  #coop-depart .dp-k{font-family:'Cinzel',serif;font-weight:700;font-size:14px;letter-spacing:.5em;color:#8f7b52;margin-left:.5em}
  #coop-depart .dp-t{font-family:var(--display);font-weight:700;font-size:clamp(30px,4vw,54px);letter-spacing:.34em;margin-left:.34em;color:var(--gold2);text-shadow:0 0 40px rgba(201,164,92,.25);padding-bottom:14px;background:var(--rule) center bottom no-repeat;animation:lbRise 1s both}
  #coop-depart .dp-d{font-size:16px;letter-spacing:.14em;color:#c8b996}
  #coop-depart .dp-team{display:flex;gap:26px;flex-wrap:wrap;justify-content:center;font-size:15px;color:#e4d6b6;letter-spacing:.06em}
  #coop-depart .dp-team span{display:flex;align-items:center;gap:8px}
  #coop-depart .dp-team i{width:8px;height:8px;border-radius:50%;background:var(--pc)}
  #coop-depart .dp-bar{width:min(420px,70vw);height:6px;margin-top:10px;border-radius:1px;background:rgba(0,0,0,.6);box-shadow:inset 0 1px 3px #000,0 0 0 1px rgba(170,138,84,.45),0 0 0 2px rgba(0,0,0,.5);overflow:hidden}
  #coop-depart .dp-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#8c6828,#ecd49a);box-shadow:0 0 10px rgba(236,212,154,.5);transition:width .5s}
  #coop-depart .dp-s{font-size:13px;letter-spacing:.14em;color:#9c8f76;min-height:18px}
  /* ================= the screens over the game: back to the fight, the line cut, the end ================= */
  #coop-back{position:fixed;inset:0;z-index:8500;display:none;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 50%,rgba(8,6,4,.45),rgba(4,3,2,.78));font-family:var(--serif);color:var(--text);cursor:pointer;padding:16px}
  #coop-back .cb-box{min-width:min(420px,100%);max-width:min(720px,100%);display:flex;flex-direction:column;gap:14px;align-items:center;padding:30px 36px 26px;text-align:center;cursor:default;
    background-image:var(--c-tl),var(--c-tr),var(--c-br),var(--c-bl),var(--crest),var(--crest-b),var(--grain),linear-gradient(180deg,rgba(34,30,25,.97),rgba(15,13,10,.98));
    background-position:left 2px top 2px,right 2px top 2px,right 2px bottom 2px,left 2px bottom 2px,center top 1px,center bottom 1px,0 0,0 0;background-repeat:no-repeat,no-repeat,no-repeat,no-repeat,no-repeat,no-repeat,repeat,no-repeat;
    border:1px solid #070605;border-radius:3px;box-shadow:var(--frame),0 18px 60px rgba(0,0,0,.75);animation:lbPop .3s both}
  #coop-back .cb-t{font-family:var(--display);font-weight:700;font-size:26px;letter-spacing:.18em;color:var(--gold2);padding-bottom:12px;background:var(--rule) center bottom no-repeat;text-shadow:0 1px 0 #000}
  #coop-back .cb-box.bad .cb-t{color:#f2a88c}
  #coop-back .cb-s{font-size:15px;line-height:1.7;color:#d6c9ab;letter-spacing:.04em}
  #coop-back .cb-b{display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:4px}
  #coop-back .cb-b .btn{min-width:170px;min-height:46px;font-size:16px}
  #coop-back .cb-box.mini{cursor:pointer;padding:22px 34px 20px}
  #coop-back .cb-box.mini .cb-t{font-size:22px}
  #coop-back .cb-box.out{max-height:100%;overflow-y:auto}
  #coop-back .coop-stats{margin-top:2px}
  #coop-wait{padding:9px 20px !important;border:1px solid #070605 !important;border-radius:2px !important;background:linear-gradient(180deg,rgba(34,30,25,.96),rgba(15,13,10,.97)) !important;box-shadow:var(--frame-thin),0 6px 18px rgba(0,0,0,.6);font-family:var(--serif) !important;color:#ffc6a6 !important;letter-spacing:.06em}
  #coop-msg{border:1px solid #070605 !important;border-radius:2px !important;background:linear-gradient(180deg,rgba(34,30,25,.95),rgba(15,13,10,.96)) !important;box-shadow:var(--frame-thin),0 6px 18px rgba(0,0,0,.6);font-family:var(--serif) !important;letter-spacing:.06em}
  /* ---- motion ---- */
  @keyframes lbRise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
  @keyframes lbPop{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}
  @keyframes lbFade{from{opacity:0}to{opacity:1}}
  @keyframes lbSpin{to{transform:rotate(360deg)}}
  @keyframes lbBlink{50%{opacity:0}}
  @keyframes lbPulse{50%{opacity:.35}}
  @keyframes lbShake{20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
  @keyframes lbSlotIn{from{opacity:0;transform:translateX(-18px)}40%{box-shadow:inset 0 0 0 1px rgba(255,236,180,.95),0 0 26px rgba(201,164,92,.5)}to{opacity:1;transform:none}}
  @keyframes lbSlotOut{0%{opacity:1}100%{opacity:0;transform:translateX(18px);filter:grayscale(1)}}
  @keyframes lbFlash{0%,100%{}15%{box-shadow:inset 0 0 0 1px #fff1c8,0 0 0 2px rgba(236,212,154,.6),0 0 28px rgba(236,212,154,.45)}}
  @keyframes lbGlow{0%,100%{box-shadow:inset 0 0 0 1px rgba(255,246,214,.75),inset 0 0 0 3px rgba(122,86,30,.55),0 2px 0 #2a1c08,0 0 14px rgba(236,212,154,.35)}50%{box-shadow:inset 0 0 0 1px #fff7dc,inset 0 0 0 3px rgba(122,86,30,.55),inset 0 0 24px rgba(255,232,160,.45),0 2px 0 #2a1c08,0 0 34px rgba(236,212,154,.7)}}
  @keyframes lbFlick{0%,100%{opacity:.85;transform:scale(1)}30%{opacity:1;transform:scale(1.06)}55%{opacity:.75;transform:scale(.97)}75%{opacity:.95;transform:scale(1.03)}}
  @media (max-width:900px),(max-height:520px){
    #coop-lobby .lb-dlg{padding:18px 14px 14px}
    #coop-lobby .lb-acc > div{padding:0 12px 12px 16px}
    #coop-lobby .lb-toast{bottom:84px}
    #coop-lobby .lb-field{height:40px}
  }
  `;
  const $ = (s, r) => (r || K.lobbyEl).querySelector(s);
  const $$ = (s, r) => [...(r || K.lobbyEl).querySelectorAll(s)];
  const sfx = (k) => { try { G.sfx.ui(k); } catch (e) { /* no sound yet */ } };
  const CL = () => G.Classes;
  const myCls = () => CL().last();
  let toastT = 0;
  UI.toast = function (t) { const e = $('.lb-toast'); if (!e) return; e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 1800); };
  // a link that brings one to the hall and on to you: your friend code in it (friends.js), copied - or shown when the page may not write to the clipboard
  // (what: what is said copied - the invite link unless told)
  UI.copyLink = function (btn, url, what) {
    const u = url || (K.Friends ? K.Friends.link() : location.origin + location.pathname), w = (what || '招待リンク') + 'をコピーした';
    const done = () => { if (G.ui && G.ui.toastSmall) G.ui.toastSmall('🔗 ' + w); UI.toast(w); if (btn) { const t = btn.textContent; btn.textContent = 'コピーした'; setTimeout(() => { btn.textContent = t; }, 1500); } };
    const show = () => { UI.toast(u); if (G.ui && G.ui.toast) G.ui.toast(u, ''); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(done, show); else show();
    sfx('click');
  };

  // ---------------- the frame: a dialog over the hall, the steps of a connection ----------------
  UI.mount = function () {
    const st = document.createElement('style'); st.id = 'coop-lobby-css'; st.textContent = CSS; document.head.appendChild(st);
    const root = document.createElement('div'); root.id = 'coop-lobby'; document.body.appendChild(root);
    root.innerHTML = `<div class="lb-conn"><div class="lb-cp lb-plate lb-great"><div class="lb-cp-h"></div><ol class="lb-steps"></ol><div id="cl-err"></div><ul class="lb-next"></ul><div class="lb-cp-b"></div></div></div>
      <div class="lb-modal"></div><div class="lb-toast"></div>`;
    root.style.display = 'none';
    K.lobbyEl = root;
    const dp = document.createElement('div'); dp.id = 'coop-depart'; document.body.appendChild(dp); UI.departEl = dp;
    if (K.NuRoom) K.NuRoom.dress(root, dp); // (the PC's looks: js/coop/nuiroom.js)
    // (Esc closes a dialog that is open. I goes from the pause menu, and from all that was opened from it, straight back to the fight - game.js,
    // at this same key: the rules read from there go with it, they were left standing over the fight)
    const up = () => root.style.display !== 'none' && $('.lb-modal').classList.contains('on');
    const drop = () => { K._rulesBack = null; UI.closeModal(true); };
    window.addEventListener('keydown', (e) => {
      if (!up()) return;
      if (e.key === 'Escape') { e.preventDefault(); UI.closeModal(); }
      else if (e.code === 'KeyI' && !e.repeat && G.game.state === 'paused' && !(e.target && e.target.tagName === 'INPUT')) drop();
    }, true);
    // (the game took the view back with a dialog still up - the others went on, and what was under it with them: it goes too, nothing answered)
    G.on('lockchange', (on) => { if (on && up()) drop(); });
    return root;
  };

  // ---------------- the connection to a friend's room: its steps, and a failure with what to do next ----------------
  const STEPS = { guest: [['net', '通信の準備'], ['find', '相手を探す'], ['join', '降下口に入る']] };
  let conn = null;
  UI.connecting = function (kind) {
    conn = { kind, list: STEPS.guest, at: 0 };
    const cp = $('.lb-cp'); cp.classList.remove('fail');
    $('.lb-cp-h', cp).textContent = '参加中';
    // (the parts are put in place, G.ui.put: what stays the same is not built again)
    G.ui.put($('.lb-steps', cp), conn.list.map(([k, t], i) => `<li data-s="${k}"><i>${i + 1}</i>${t}</li>`).join(''));
    G.ui.put($('.lb-next', cp), '');
    G.ui.put($('.lb-cp-b', cp), '<button class="btn" data-act="cancel">キャンセル</button>');
    wireActs(cp);
    K.lobbyEl.classList.add('conn-on');
    UI.step(conn.list[0][0]);
  };
  // the step under way (the ones before it done)
  UI.step = function (k, text) {
    if (!conn) return;
    const i = conn.list.findIndex((s) => s[0] === k); if (i < 0) return;
    conn.at = Math.max(conn.at, i);
    $$('.lb-steps li').forEach((li, j) => { li.className = j < conn.at ? 'ok' : j === conn.at ? 'now' : ''; li.querySelector('i').textContent = j < conn.at ? '✓' : j + 1; });
    $('#cl-err').textContent = text || (K.NuRoom ? '' : conn.list[conn.at][1] + '…'); // (the PC's own steps have the one under way lit: not said again under them)
  };
  UI.connected = function () { conn = null; K.lobbyEl.classList.remove('conn-on'); };
  // what went wrong, in words a player acts on: the reason (core.js K.whyText), and the next things to try
  const NEXT = [
    [/見つからない/, ['相手がゲームを開いているか確認', '相手が開いてから一覧で再試行']],
    [/満員/, [`最大${K.MAX}人。誰かが抜けるのを待つ`]],
    [/相手(のページ)?が古い/, ['相手にページを読み込み直してもらう']],
    [/版が違う/, ['読み込み直して同じ版にする'], 'reload'],
    [/ネットワーク/, ['ネットワークの接続を確認', '広告ブロックなどの拡張機能を確認'], 'reload'],
    [/応答/, ['しばらく待って再試行', 'どちらかが別の回線で試す']],
    [/切れ|閉じ/, ['相手が降下口にいるか確認']],
    [/設定|断られ|フレンドでは/, ['相手に入れる設定にしてもらう']],
  ];
  UI.fail = function (msg) {
    const cp = $('.lb-cp'); if (!cp) return;
    // (the PC's own look: the reason alone, and under it only what neither it nor the button says)
    const nu = !!K.NuRoom, both = /両方のページ|^版が違う$/.test(msg), n = NEXT.find((r) => r[0].test(msg));
    let next = n ? n[1] : ['しばらく待って再試行']; if (both) next = next.concat('相手のページも読み込み直してもらう'); // (a host of an older build still sends the long wording)
    if (nu && n && n[2] === 'reload') { if (/^版が違う/.test(msg)) { msg = '版が違う'; next = both ? ['相手のページも読み込み直してもらう'] : []; } else next = ['回線を確認', '広告ブロックなどの拡張機能を確認']; }
    clearInterval(depT); if (UI.departEl) { UI.departEl._live = false; UI.departEl.classList.remove('show', 'on'); }
    K.lobbyEl.style.display = ''; K.lobbyEl.classList.remove('leave');
    K.lobbyEl.classList.add('conn-on');
    cp.classList.add('fail');
    if (!conn) { $('.lb-cp-h', cp).textContent = '接続できなかった'; G.ui.put($('.lb-steps', cp), ''); }
    else { $('.lb-cp-h', cp).textContent = '参加できなかった'; const li = $$('.lb-steps li')[conn.at]; if (li) { li.className = 'bad'; li.querySelector('i').textContent = '×'; } }
    conn = null;
    $('#cl-err').textContent = msg;
    G.ui.put($('.lb-next', cp), next.map((t) => `<li>${esc(t)}</li>`).join(''));
    G.ui.put($('.lb-cp-b', cp), (n && n[2] === 'reload' ? '<button class="btn primary" data-act="reload">読み込み直す</button>' : '') + '<button class="btn" data-act="out">降下口へ戻る</button>');
    wireActs(cp);
    K.notice('out');
  };

  // ---------------- what happened in the room (said in the chat lines while in the hall: hall.js) ----------------
  const logs = [];
  UI.log = function (html) { logs.unshift({ html, t: Date.now() }); if (logs.length > 7) logs.length = 7; };
  UI.left = function () {};
  // the room's state changed: hall.js draws it
  UI.room = function () { UI.connected(); };
  UI.refresh = function () {};

  // ---------------- dialogs ----------------
  // (the hall is given back to the player with it - hall.js -, but not with closeModal(true))
  UI.closeModal = function () { const m = $('.lb-modal'); m.classList.remove('on'); m.innerHTML = ''; G.ui.over = null; };
  // A question over whatever is up - a boon to take, the lantern's question, a run's result, the fight -, which stays under it as it is and
  // hears no key meanwhile (ui.js UI.over). onNo: the second button (noWord), Esc and a press beside it, once it is gone.
  // With others there the game goes on under it: into the next area, the run won or over, the line cut, a bout at its end. What it was asked
  // over is gone then, and the question goes with it, nothing answered: onNo gives back that, and would take the screen that has come away
  UI.confirm = function (title, html, yes, onYes, onNo, noWord) {
    const m = $('.lb-modal'), r = K.lobbyEl;
    r.classList.remove('leave'); r.style.display = '';
    G.ui.put(m, `<div class="lb-dlg small lb-plate lb-great"><div class="lb-dlg-h">${esc(title)}</div><div class="lb-dlg-b"><p>${html}</p></div><div class="lb-dlg-f"><button class="btn primary" data-y="1">${esc(yes)}</button><button class="btn" data-n="1">${esc(noWord || 'キャンセル')}</button></div></div>`);
    m.classList.add('on');
    // (still: what it was asked over is still there - the game's state, a run with others on, and which menu or result is up, as those all share
    // one state. Looked at every frame, and before an answer is taken)
    const g = G.game, at = () => [g.state, !!K.live, g.state === 'modal' && document.querySelector('#screens > *')], at0 = at();
    const still = () => { if (G.ui.over !== keys) return false; if (at().every((v, i) => v === at0[i])) return true; UI.closeModal(true); return false; };
    const no = () => { if (!still()) return; sfx('click'); UI.closeModal(true); if (onNo) onNo(); };
    m.querySelector('[data-y]').onclick = () => { if (!still()) return; sfx('select'); UI.closeModal(true); onYes(); };
    m.querySelector('[data-n]').onclick = no;
    m.onpointerdown = (e) => { m._down = e.target === m; };
    m.onclick = (e) => { if (e.target === m && m._down) no(); }; // (a press begun in the box and let go outside it does not close it)
    // (a button of the screen under it that still has the focus is not pressed by Enter or Space either; escCloseT: as friends.js does at its Esc)
    { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); }
    const keys = G.ui.over = (e) => {
      if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) { g.escCloseT = performance.now(); no(); } }
      else if (e.code === 'Tab' || (/^(Enter|NumpadEnter|Space)$/.test(e.code) && !m.contains(document.activeElement))) e.preventDefault();
    };
    const look = () => { if (still()) requestAnimationFrame(look); };
    requestAnimationFrame(look);
    sfx('click');
  };
  const xMul = (lv) => { const R = G.Run, c = R.cur; try { R.cur = { id: 'extra', lv }; return R.baseMul(); } finally { R.cur = c; } };
  const off = (v) => (v < 1 ? '-' : v > 1 ? '+' : '±') + Math.round(Math.abs(v - 1) * 100) + '%';
  // ---- the rules of playing together: what the code does (js/coop/*.js), item by item, opened one at a time ----
  UI.rulesHTML = function (plain) {
    const R = G.Run, sh = K.SHARE || 0.6, pct = (v) => Math.round(v * 100) + '%';
    const key = (a) => { try { return `<kbd>${esc(G.K(a))}</kbd>`; } catch (e) { return a; } };
    const items = [
      ['👥', 'フレンド', [
        'フレンドの鐘でフレンドのランに参加・フレンドを招待',
        `${K.MAX}人まで一緒に遊べる`]],
      ['🪔', '倒れた時', [
        `${key('interact')} 魂の灯火を1つ使ってその場で復活・HP全回復`,
        `仲間の蘇生：横で ${key('interact')} を${K.REVIVE_S || 5}秒長押し・HP${pct(K.REVIVE_HP || 0.4)}・灯火は減らない`,
        '蘇生されないまま次のエリアへ進むとHP50%で復帰',
        '全員が倒れると灯火の多い人の灯火で自動復活',
        '全員が倒れて灯火もなければ<b>全滅</b>',
        '立っている最後の1人の接続が切れると最長2分待つ']],
      ['💰', '戦利品とコイン', [
        'コインは誰が倒しても<b>全員</b>に入る',
        '宝箱の中身は<b>全員で共有</b>・早い者勝ち',
        '倒した敵のドロップは各自に入る',
        '<b>ショップ</b>の品揃えは各自別・ピンすると品名と価格が仲間に見える',
        '<b>旅の商人</b>と守護者への道の店は全員で共有・早い者勝ち',
        '地面のアイテムは早い者勝ち',
        '守護者を倒すと各自に<b>自分の色の宝箱</b>が出る']],
      ['✨', '加護・秘伝・刻石', [
        '<b>加護</b>は各自が選択',
        '<b>秘伝の書</b>は各自に1冊ずつ',
        '敵が落とす<b>刻石</b>は各自に入る',
        '試練の祠の刻石：選んだ人はその刻石・ほかの人は残りから1つずつ早い者勝ち']],
      ['⚔', '敵の数と強さ', [
        `敵の強さ：${['easy', 'normal', 'hard'].map((id) => `${R.DIFFS[id].name} ${off(R.DIFFS[id].mul)}`).join('・')}・${R.label({ id: 'extra', lv: 1 })} ${off(xMul(1))}から段ごとに上昇`,
        `1人増えるごとに通常エリアの敵<b>+${pct(sh)}</b>`,
        `1人増えるごとに守護者のHP<b>+${pct(K.BOSS_SHARE || 0.6)}</b>`,
        '門と守護者の間の扉は生存者全員がそろうと開く']],
      ['🔗', '途中参加と入り直し', [
        'ラン中のフレンドへの参加は初期装備から',
        '一人で潜るフレンドには次のエリアから参加',
        '接続が切れると自動で復帰・インベントリとコインも元通り',
        '切断中の席は2分間そのまま・敵に狙われず倒れない',
        'ホストが切れると全員で2分待つ。戻るとエリアの入口から再開']],
      ['⬇️', '降下口', [
        '全員が昇降機に乗って2秒で降下',
        'ホストは昇降機の札から全員で降下できる',
        '難易度はホストが碑で選択',
        'ランが終わると全員で同じ降下口へ戻る']],
      ['📜', '記録', [
        '図鑑・記録・功績は各自に残る',
        'ランの記録はホストに残る',
        '全員が降下口に集まりホストが碑で「続きから」を選択']],
    ];
    if (!isM()) items.push(['📍', '合図とチャット', [`${key('ping')} 視線の先にピン・すばやく2回で危険の合図`, '<kbd>Enter</kbd> チャット', 'メニュー中も時間は止まらない']]);
    if (plain) return items;
    return items.map(([ic, t, li], i) => `<div class="lb-acc${i === 0 ? ' open' : ''}"><button><span class="lb-seal">${ic}</span>${esc(t)}</button><div><ul>${li.map((x) => `<li>${x}</li>`).join('')}</ul></div></div>`).join('');
  };
  UI.rules = function () {
    const m = $('.lb-modal');
    if (K.NuRoom) { K.NuRoom.rules(m, UI.rulesHTML(true), () => { sfx('click'); UI.closeModal(); }); m.classList.add('on'); sfx('click'); return; }
    G.ui.put(m, `<div class="lb-dlg lb-plate lb-great"><div class="lb-dlg-h">仲間と潜る決まり</div><div class="lb-dlg-b">${UI.rulesHTML()}</div><div class="lb-dlg-f"><button class="btn" data-n="1">閉じる</button></div></div>`);
    m.classList.add('on');
    $$('.lb-acc > button', m).forEach((b) => { b.onclick = () => { const a = b.parentNode, o = a.classList.contains('open'); $$('.lb-acc', m).forEach((x) => x.classList.remove('open')); if (!o) a.classList.add('open'); sfx('click'); }; });
    m.querySelector('[data-n]').onclick = () => { sfx('click'); UI.closeModal(); };
    m.onpointerdown = (e) => { m._down = e.target === m; };
    m.onclick = (e) => { if (e.target === m && m._down) UI.closeModal(); }; // (a press begun in the box and let go outside it does not close it)
    sfx('click');
  };
  // the settings of the game, opened over whichever screen of ours is up; closing it comes back to that screen
  UI.openSettings = function () {
    if (!G.ui || !G.ui.settings) return;
    sfx('open');
    const html = document.documentElement; html.classList.add('lb-set');
    G.ui.settings(() => { G.ui.clearScreen(); html.classList.remove('lb-set'); sfx('click'); });
  };
  function wireActs(root) {
    root.querySelectorAll('[data-act]').forEach((b) => {
      b.onclick = () => {
        const a = b.dataset.act;
        if (a === 'rules') UI.rules();
        else if (a === 'settings') UI.openSettings();
        else if (a === 'cancel' || a === 'out') { sfx('click'); K.quit(); }
        else if (a === 'reload') location.reload();
      };
    });
  }

  // ---------------- the dark between the hall and the first area ----------------
  const members = () => [...K.players.values()].sort((a, b) => a.id - b.id);
  const clsOf = (rp) => (rp.id === K.id ? myCls() : rp.cls) || '';
  let depT = 0;
  UI.depart = function (early) {
    const dp = UI.departEl, D = G.Run.DIFFS[K.diff.id] || G.Run.DIFFS.normal;
    const team = members().map((rp) => `<span style="--pc:${pcol(rp.id)}"><i></i>${esc(rp.name)}・${esc((CL().BY[clsOf(rp)] || CL().of(myCls())).name)}</span>`).join('');
    if (!(dp.classList.contains('on') && dp._live)) dp.innerHTML = K.NuRoom ? K.NuRoom.depart({ title: K.lateInfo ? '参加' : '降下', sub: esc(G.Run.label(K.diff)) + (K.lateInfo ? `・エリア ${K.lateInfo.a}` : ''), team: members().map((rp) => { const c = CL().BY[clsOf(rp)] || CL().of(myCls()); return { name: rp.name, cls: c.name, icon: c.icon, col: pcol(rp.id) }; }) }) : `<div class="dp-k">ABYSSAL DESCENT</div><div class="dp-t">${K.lateInfo ? '参加' : '降下'}</div><div class="dp-d">${esc(G.Run.label(K.diff))}${K.lateInfo ? `・エリア ${K.lateInfo.a}へ` : ''}</div><div class="dp-team">${team}</div><div class="dp-bar"><i></i></div><div class="dp-s">エリアを生成中…</div>`;
    dp.classList.add('on'); dp._live = true; void dp.offsetWidth; dp.classList.add('show');
    if (early) return;
    const t0 = performance.now(), bar = dp.querySelector('.dp-bar i'), s = dp.querySelector('.dp-s'), GM = G.game;
    clearInterval(depT);
    let k = 0, okT = 0;
    depT = setInterval(() => {
      const el = performance.now() - t0, run = !!GM.run && !GM.run.lobby && !!G.world, warm = !!GM._warming || !!GM.transitioning;
      const want = !run ? Math.min(0.55, el / 9000) : warm ? 0.6 + Math.min(0.3, el / 30000) : 1;
      k = Math.max(k, want); bar.style.width = (k * 100).toFixed(1) + '%'; if (K.NuRoom) dp.querySelector('.nr-dl b').textContent = Math.floor(k * 100) + '%';
      s.textContent = !run ? 'エリアを生成中…' : warm ? '準備中…' : '降りる';
      if (run && !warm) okT = okT || performance.now();
      if ((okT && performance.now() - okT > 450) || el > 25000) { clearInterval(depT); dp.classList.remove('show'); dp._live = false; setTimeout(() => { if (!dp._live) dp.classList.remove('on'); }, 600); }
    }, 100);
  };
})();
