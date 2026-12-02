'use strict';
// Co-op: the lobby's screens. The way in (make a room / join one by its code, with the steps of the connection and what to do when it fails),
// the room before the run (three columns: the members, your own class with everyone standing on one stage, the room's settings; a bar with
// ready / start), the rules of playing together, the way out of a room and the dark between the lobby and the first area.
// What is said on the wire is core.js's (K.setClass, K.setReady, K.setDiff, K.setName, K.lateEnter, the 'ls' / 'lr' messages); this file only draws.
(function () {
  const K = G.Coop, U = G.U, esc = U.esc;
  const qs = new URLSearchParams(location.search);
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
  #coop-lobby .lb-bg{position:absolute;inset:0;pointer-events:none;backdrop-filter:blur(7px) brightness(.5) saturate(.7);-webkit-backdrop-filter:blur(7px) brightness(.5) saturate(.7);
    background:radial-gradient(ellipse 70% 60% at 50% 46%,rgba(12,10,8,.5),rgba(6,5,4,.9) 70%,rgba(3,3,2,.97)),linear-gradient(180deg,rgba(5,4,3,.55),rgba(5,4,3,.2) 30%,rgba(5,4,3,.7))}
  #coop-lobby .lb-bg::after{content:'';position:absolute;inset:0;background-image:var(--grain);opacity:.5;mix-blend-mode:overlay}
  #coop-lobby section{position:absolute;inset:0;display:none}
  #coop-lobby.mode-entry .lb-entry{display:flex}
  #coop-lobby.mode-room .lb-room{display:flex}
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
  /* ================= the way in ================= */
  #coop-lobby .lb-entry{flex-direction:column;align-items:center;justify-content:center;gap:clamp(14px,2.6vh,30px);padding:clamp(16px,3vh,40px) 16px;overflow-y:auto}
  #coop-lobby .lb-eh{text-align:center;animation:lbRise .7s both}
  #coop-lobby .lb-logo{font-family:'Cinzel Decorative','Cinzel',serif;font-weight:900;font-size:clamp(15px,1.5vw,22px);letter-spacing:.42em;color:#b99a5e;text-shadow:0 2px 12px #000;margin-left:.42em}
  #coop-lobby .lb-title{margin:6px 0 0;font-family:var(--display);font-weight:700;font-size:clamp(34px,4.6vw,64px);letter-spacing:.32em;margin-left:.32em;color:var(--gold2);line-height:1.15;
    text-shadow:0 2px 0 #000,0 6px 30px rgba(0,0,0,.9),0 0 46px rgba(201,164,92,.22);padding-bottom:16px;background:var(--rule) center bottom no-repeat}
  #coop-lobby .lb-sub{margin-top:10px;font-size:clamp(13px,1.05vw,16px);letter-spacing:.16em;color:#bfb196}
  #coop-lobby .lb-name{display:flex;align-items:center;gap:14px;animation:lbRise .7s .08s both}
  #coop-lobby .lb-name label{font-family:var(--display);font-size:15px;letter-spacing:.24em;color:var(--gold2)}
  #coop-lobby .lb-field{position:relative;width:min(300px,64vw);height:46px;border-radius:2px;background:linear-gradient(180deg,rgba(0,0,0,.6),rgba(30,26,21,.55));box-shadow:inset 0 2px 5px rgba(0,0,0,.85),0 0 0 1px rgba(170,138,84,.5),0 0 0 3px rgba(0,0,0,.6),0 0 0 4px rgba(170,138,84,.16)}
  #coop-lobby .lb-field:focus-within{box-shadow:inset 0 2px 5px rgba(0,0,0,.85),0 0 0 1px rgba(236,212,154,.95),0 0 0 3px rgba(0,0,0,.6),0 0 0 4px rgba(201,164,92,.35),0 0 18px rgba(201,164,92,.18)}
  #coop-lobby .lb-field input{all:unset;box-sizing:border-box;width:100%;height:100%;padding:0 16px;font:600 19px var(--serif);letter-spacing:.08em;color:#f4ead2;caret-color:var(--gold2);user-select:text;-webkit-user-select:text}
  #coop-lobby .lb-field input::placeholder{color:rgba(190,175,145,.4)}
  #coop-lobby .lb-name small{font-size:12px;color:var(--dim);letter-spacing:.04em}
  #coop-lobby .lb-cards{display:grid;grid-template-columns:repeat(2,minmax(0,420px));gap:clamp(16px,2.2vw,34px);animation:lbRise .7s .16s both}
  #coop-lobby .lb-card{display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;padding:30px 30px 26px;min-height:360px;transition:transform .2s,box-shadow .2s}
  #coop-lobby .lb-card:hover{transform:translateY(-3px)}
  #coop-lobby .lb-card .lb-seal{width:78px;height:78px;font-size:38px;margin-top:4px}
  #coop-lobby .lb-card h2{margin:4px 0 0;font-family:var(--display);font-weight:700;font-size:27px;letter-spacing:.2em;margin-left:.2em;color:var(--gold2);text-shadow:0 1px 0 #000}
  #coop-lobby .lb-card .lb-en{font-family:'Cinzel',serif;font-size:12px;letter-spacing:.42em;color:#9a8459;margin-top:-6px}
  #coop-lobby .lb-card p{margin:0;font-size:14px;line-height:1.75;color:#cbbfa6;max-width:320px}
  #coop-lobby .lb-card ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px;font-size:13px;color:#b5a88d;text-align:left}
  #coop-lobby .lb-card li{padding-left:16px;background:var(--loz) left center/7px no-repeat}
  #coop-lobby .lb-card .lb-act{margin-top:auto;width:100%;display:flex;flex-direction:column;gap:12px;align-items:center}
  #coop-lobby .lb-card .btn{min-width:240px;min-height:50px;font-size:18px;padding:12px 28px}
  #coop-lobby .lb-card.dim{opacity:.72}
  #coop-lobby .lb-card.dim .btn.primary{filter:saturate(.4) brightness(.8)}
  #coop-lobby .lb-entry.invite .lb-card.join{order:-1}
  #coop-lobby .lb-entry.invite .lb-cards{grid-template-columns:minmax(0,480px) minmax(0,340px);align-items:center}
  #coop-lobby .lb-entry.invite .lb-card.host{min-height:300px;padding:22px}
  #coop-lobby .lb-entry.invite .lb-card.join{min-height:420px;box-shadow:var(--frame),0 0 0 1px rgba(236,212,154,.35),0 0 60px rgba(201,164,92,.16),0 18px 60px rgba(0,0,0,.75)}
  #coop-lobby .lb-inv{font-family:'Cinzel',serif;font-size:12px;letter-spacing:.3em;color:#e7c983;padding:3px 12px;border:1px solid rgba(201,164,92,.5);border-radius:2px;background:rgba(201,164,92,.1)}
  /* the room code: five sunk cells with cut capitals */
  #coop-lobby .lb-code{position:relative;display:flex;gap:8px;justify-content:center;padding:4px}
  #coop-lobby .lb-code input{position:absolute;inset:0;z-index:2;width:100%;height:100%;opacity:0;font-size:16px;cursor:text;border:0;padding:0;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
  #coop-lobby .lb-code .lb-cell{pointer-events:none}
  #coop-lobby .lb-cell{width:52px;height:62px;display:grid;place-items:center;border-radius:2px;font:700 32px 'Cinzel',serif;color:#f3dfa6;text-shadow:0 1px 0 #000,0 0 12px rgba(236,212,154,.25);
    background:linear-gradient(180deg,rgba(0,0,0,.66),rgba(34,30,25,.5));box-shadow:inset 0 2px 6px rgba(0,0,0,.9),0 0 0 1px rgba(170,138,84,.5),0 0 0 3px rgba(0,0,0,.55);position:relative}
  #coop-lobby .lb-code.focus .lb-cell.cur{box-shadow:inset 0 2px 6px rgba(0,0,0,.9),0 0 0 1px rgba(236,212,154,.95),0 0 0 3px rgba(0,0,0,.55),0 0 16px rgba(201,164,92,.28)}
  #coop-lobby .lb-code.focus .lb-cell.cur::after{content:'';position:absolute;left:50%;bottom:11px;width:22px;height:2px;margin-left:-11px;background:var(--gold2);animation:lbBlink 1s steps(2) infinite}
  #coop-lobby .lb-code.bad .lb-cell{animation:lbShake .36s;box-shadow:inset 0 2px 6px rgba(0,0,0,.9),0 0 0 1px rgba(220,110,80,.9),0 0 0 3px rgba(0,0,0,.55)}
  #coop-lobby .lb-codehint{font-size:12px;color:var(--dim);letter-spacing:.04em;min-height:16px}
  #coop-lobby .lb-codehint.bad{color:#f09a7a}
  #coop-lobby .lb-ef{display:flex;flex-wrap:wrap;gap:12px 18px;align-items:center;justify-content:center;animation:lbRise .7s .24s both}
  #coop-lobby .lb-note{font-size:12px;color:var(--dim);letter-spacing:.04em;text-align:center;line-height:1.7}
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
  #coop-lobby .lb-next::before{content:'次にする事';font-family:var(--display);font-size:12px;letter-spacing:.24em;color:#c9a45c}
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
  /* ================= the room ================= */
  #coop-lobby .lb-room{flex-direction:column}
  #coop-lobby .lb-rh{position:relative;z-index:2;flex:none;display:flex;align-items:center;gap:18px;padding:12px 22px 10px;background:linear-gradient(180deg,rgba(8,7,5,.92),rgba(8,7,5,.6));box-shadow:0 1px 0 rgba(170,138,84,.35),0 2px 0 rgba(0,0,0,.6)}
  #coop-lobby .lb-rt{display:flex;align-items:baseline;gap:14px;min-width:0}
  #coop-lobby .lb-rt span{font-family:'Cinzel',serif;font-weight:700;font-size:13px;letter-spacing:.4em;color:#9a8459}
  #coop-lobby .lb-rt b{font-family:var(--display);font-weight:700;font-size:26px;letter-spacing:.22em;color:var(--gold2);text-shadow:0 1px 0 #000,0 0 22px rgba(201,164,92,.25);white-space:nowrap}
  #coop-lobby .lb-live{display:none;align-items:center;gap:8px;padding:5px 12px;border-radius:2px;font-size:13px;letter-spacing:.06em;color:#ffd8a8;background:linear-gradient(90deg,rgba(150,70,30,.4),rgba(150,70,30,.1));box-shadow:inset 0 0 0 1px rgba(230,140,80,.5)}
  #coop-lobby .lb-room.late .lb-live{display:inline-flex}
  #coop-lobby .lb-live::before{content:'';width:8px;height:8px;border-radius:50%;background:#ff9a50;box-shadow:0 0 8px #ff8030;animation:lbPulse 1.4s ease-in-out infinite}
  #coop-lobby .lb-rh-r{margin-left:auto;display:flex;gap:10px;align-items:center}
  #coop-lobby .lb-tabs{display:none}
  #coop-lobby .lb-codechip{display:none}
  #coop-lobby .lb-cols{position:relative;z-index:1;flex:1;min-height:0;display:grid;grid-template-columns:clamp(250px,16.5vw,320px) minmax(0,1fr) clamp(290px,19.5vw,380px);gap:16px;padding:16px 20px 14px}
  #coop-lobby .lb-col{min-height:0;display:flex;flex-direction:column}
  #coop-lobby .lb-mem,#coop-lobby .lb-set{padding:16px 16px 14px;overflow-y:auto;overflow-x:hidden}
  /* members */
  #coop-lobby .lb-slots{display:flex;flex-direction:column;gap:10px}
  #coop-lobby .lb-slot{--cc:#8a7a5a;--pc:#ffd27a;position:relative;display:grid;grid-template-columns:58px minmax(0,1fr);grid-template-rows:auto auto;gap:4px 12px;align-items:center;padding:12px 12px 11px 14px;border-radius:2px;
    background:linear-gradient(90deg,color-mix(in srgb,var(--cc) 16%,rgba(22,19,15,.95)),rgba(18,16,13,.94) 70%);box-shadow:inset 0 0 0 1px rgba(170,138,84,.28),inset 3px 0 0 color-mix(in srgb,var(--cc) 75%,#000),0 3px 10px rgba(0,0,0,.45);transition:box-shadow .3s,background .3s}
  #coop-lobby .lb-slot.me{box-shadow:inset 0 0 0 1px rgba(236,212,154,.6),inset 3px 0 0 var(--cc),0 0 18px rgba(201,164,92,.12),0 3px 10px rgba(0,0,0,.45)}
  #coop-lobby .lb-slot.in{animation:lbSlotIn .6s both}
  #coop-lobby .lb-slot.out{animation:lbSlotOut 1.4s both}
  #coop-lobby .lb-sl-em{grid-row:1/3;width:58px;height:58px;font-size:30px;position:relative}
  #coop-lobby .lb-sl-em .lb-pn{position:absolute;right:-4px;bottom:-3px;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font:900 11px 'Cinzel',serif;color:#140e06;background:var(--pc);box-shadow:0 0 0 2px #0b0907}
  #coop-lobby .lb-sl-nm{display:flex;align-items:center;gap:7px;min-width:0}
  #coop-lobby .lb-sl-nm b{font-size:18px;font-weight:700;color:#f4e8cc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
  #coop-lobby .lb-crown{font-size:15px;flex:none;filter:drop-shadow(0 1px 1px #000)}
  #coop-lobby .lb-you{flex:none;font-style:normal;font-size:11px;letter-spacing:.12em;padding:1px 7px;border-radius:2px;color:#1b1307;background:linear-gradient(180deg,#e6c680,#a8822f)}
  #coop-lobby .lb-sl-cl{display:flex;align-items:center;gap:8px;min-width:0;font-size:14px;color:var(--cc);font-weight:700;letter-spacing:.06em}
  #coop-lobby .lb-sl-cl small{font-weight:500;color:var(--dim);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:0}
  #coop-lobby .lb-st{grid-column:2;justify-self:start;display:inline-flex;align-items:center;gap:6px;margin-top:3px;padding:2px 10px 2px 8px;border-radius:2px;font-size:12px;letter-spacing:.1em;color:#a99d88;box-shadow:inset 0 0 0 1px rgba(170,138,84,.3);background:rgba(0,0,0,.3)}
  #coop-lobby .lb-st::before{content:'';width:7px;height:7px;border-radius:50%;background:#6e6350}
  #coop-lobby .lb-st.wait::before{background:#c0a060;animation:lbPulse 1.6s ease-in-out infinite}
  #coop-lobby .lb-st.rdy{color:#1b1307;background:linear-gradient(180deg,#ecd08a,#b08a3c);box-shadow:inset 0 0 0 1px rgba(255,246,214,.6),0 0 12px rgba(201,164,92,.3);font-weight:700}
  #coop-lobby .lb-st.rdy::before{background:#2a1c08}
  #coop-lobby .lb-st.host{color:#ecd49a;box-shadow:inset 0 0 0 1px rgba(201,164,92,.55)}
  #coop-lobby .lb-st.host::before{background:var(--gold2)}
  #coop-lobby .lb-st.live{color:#ffcf9e;box-shadow:inset 0 0 0 1px rgba(230,140,80,.5)}
  #coop-lobby .lb-st.live::before{background:#ff9a50}
  #coop-lobby .lb-slot.rdy .lb-sl-em{box-shadow:inset 0 2px 6px rgba(0,0,0,.8),0 0 0 1px rgba(236,212,154,.9),0 0 0 3px rgba(0,0,0,.6),0 0 0 4px rgba(201,164,92,.45),0 0 16px rgba(201,164,92,.3)}
  #coop-lobby .lb-slot.empty{grid-template-columns:58px minmax(0,1fr);background:rgba(10,9,7,.55);box-shadow:inset 0 0 0 1px rgba(170,138,84,.2)}
  #coop-lobby .lb-slot.empty .lb-sl-em{font:300 30px 'Cinzel',serif;color:#5e5442;box-shadow:inset 0 2px 6px rgba(0,0,0,.8),0 0 0 1px rgba(170,138,84,.25)}
  #coop-lobby .lb-slot.empty b{font-size:16px;color:#9d9078;font-weight:600;letter-spacing:.1em}
  #coop-lobby .lb-slot.empty small{font-size:12px;color:#7d725f}
  #coop-lobby .lb-mini{grid-column:2;justify-self:start;margin-top:4px;min-height:32px;padding:4px 12px;font-size:12px;letter-spacing:.08em;border:1px solid #070605;border-radius:2px;background:linear-gradient(180deg,#312b23,#18150f);box-shadow:inset 0 0 0 1px rgba(201,164,92,.45),0 2px 0 #000;color:#e4d4b0}
  #coop-lobby .lb-mini:hover{box-shadow:inset 0 0 0 1px rgba(236,212,154,.95),0 2px 0 #000}
  #coop-lobby .lb-log{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px;font-size:13px;color:#b4a78d;line-height:1.5}
  #coop-lobby .lb-log li{padding-left:14px;background:var(--loz) left 6px/6px no-repeat;animation:lbFade .5s both}
  #coop-lobby .lb-log li b{color:#e8dbbd;font-weight:600}
  #coop-lobby .lb-log li.old{opacity:.55}
  #coop-lobby .lb-memh2{margin-top:18px}
  #coop-lobby .lb-rename{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;gap:7px;min-width:0;max-width:100%;padding:1px 6px 1px 2px;margin-left:-2px;border-radius:2px;cursor:text;box-shadow:inset 0 -1px 0 rgba(201,164,92,.35)}
  #coop-lobby .lb-rename b{font-size:18px;font-weight:700;color:#f4e8cc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
  #coop-lobby .lb-rename .lb-pen{flex:none;width:14px;height:14px;color:#b99a5e;opacity:.75;transition:opacity .15s,color .15s}
  #coop-lobby .lb-rename:hover{box-shadow:inset 0 0 0 1px rgba(201,164,92,.55);background:rgba(201,164,92,.08)}
  #coop-lobby .lb-rename:hover .lb-pen,#coop-lobby .lb-rename:focus-visible .lb-pen{opacity:1;color:var(--gold2)}
  #coop-lobby .lb-nmed{width:100%;height:34px;flex:1;min-width:0}
  #coop-lobby .lb-nmed input{font-size:16px;padding:0 10px}
  #coop-lobby .lb-slot.me .lb-sl-nm{flex-wrap:wrap}
  #coop-lobby .lb-nmhint{width:100%;font-size:11px;color:var(--dim);letter-spacing:.04em}
  /* the class choice: the strip of classes, the stage, the class's sheet */
  #coop-lobby .lb-cls{gap:12px;min-width:0}
  #coop-lobby .lb-strip{flex:none;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px}
  #coop-lobby .lb-ct{--cc:#ffd27a;position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:10px 6px 8px;min-height:96px;border:1px solid #070605;border-radius:2px;text-align:center;
    background:linear-gradient(180deg,rgba(40,35,29,.93),rgba(17,15,12,.95));box-shadow:inset 0 0 0 1px rgba(170,138,84,.26),inset 0 -3px 0 color-mix(in srgb,var(--cc) 40%,#000),0 3px 10px rgba(0,0,0,.45);transition:transform .15s,box-shadow .2s,background .2s}
  #coop-lobby .lb-ct:hover{transform:translateY(-2px);box-shadow:inset 0 0 0 1px rgba(236,212,154,.6),inset 0 -3px 0 var(--cc),0 6px 14px rgba(0,0,0,.5)}
  #coop-lobby .lb-ct.on{background:linear-gradient(180deg,color-mix(in srgb,var(--cc) 24%,rgba(40,35,29,.95)),rgba(17,15,12,.96));box-shadow:inset 0 0 0 1px var(--cc),inset 0 0 0 3px rgba(0,0,0,.5),inset 0 -4px 0 var(--cc),0 0 20px color-mix(in srgb,var(--cc) 30%,transparent),0 4px 12px rgba(0,0,0,.5)}
  #coop-lobby .lb-ct-ic{width:42px;height:42px;font-size:24px;border-radius:50%;display:grid;place-items:center;background:rgba(0,0,0,.45);box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--cc) 70%,transparent)}
  #coop-lobby .lb-ct-nm{font-size:16px;font-weight:700;color:var(--cc);letter-spacing:.06em;white-space:nowrap}
  #coop-lobby .lb-ct small{font-size:11px;color:var(--dim);line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
  #coop-lobby .lb-ct-who{position:absolute;left:4px;right:4px;top:-9px;display:flex;justify-content:center;gap:3px;pointer-events:none}
  #coop-lobby .lb-ct-who i{max-width:100%;font-style:normal;font-size:10.5px;line-height:16px;padding:0 6px;border-radius:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#140e06;background:var(--pc);box-shadow:0 0 0 1px #0b0907,0 2px 4px rgba(0,0,0,.6);font-weight:700}
  #coop-lobby .lb-cbody{flex:1;min-height:0;display:grid;grid-template-columns:minmax(300px,46%) minmax(0,1fr);gap:12px}
  #coop-lobby .lb-stage{position:relative;min-height:0;overflow:hidden;border-radius:2px;cursor:grab;touch-action:none;
    background:radial-gradient(ellipse 60% 22% at 50% 88%,rgba(201,164,92,.1),transparent 70%),radial-gradient(ellipse 80% 70% at 50% 40%,#211b14,#0a0806 70%),#070605;
    box-shadow:var(--frame),0 10px 30px rgba(0,0,0,.6)}
  #coop-lobby .lb-stage:active{cursor:grabbing}
  #coop-lobby .lb-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
  #coop-lobby .lb-stage::after{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse 75% 80% at 50% 50%,transparent 55%,rgba(3,2,2,.75)),linear-gradient(180deg,rgba(0,0,0,.35),transparent 22%,transparent 80%,rgba(0,0,0,.45));box-shadow:var(--frame)}
  #coop-lobby .lb-fire{position:absolute;width:150px;height:150px;margin:-75px 0 0 -75px;pointer-events:none;mix-blend-mode:screen;opacity:.9;
    background:radial-gradient(circle,rgba(255,196,120,.55),rgba(232,140,60,.22) 30%,rgba(200,100,40,.06) 55%,transparent 70%);animation:lbFlick 2.3s ease-in-out infinite}
  #coop-lobby .lb-fire.b{animation-duration:1.9s;animation-delay:-.7s}
  #coop-lobby .lb-tags{position:absolute;inset:0;pointer-events:none;z-index:2}
  #coop-lobby .lb-tag{position:absolute;left:0;top:0;transform:translate(-50%,0);display:flex;flex-direction:column;align-items:center;gap:2px;white-space:nowrap;text-shadow:0 1px 2px #000,0 0 8px #000;transition:opacity .3s}
  #coop-lobby .lb-tag b{font-size:16px;color:#f6ead0;font-weight:700;letter-spacing:.06em;padding:0 2px}
  #coop-lobby .lb-tag b::before{content:'';display:inline-block;width:8px;height:8px;margin:0 7px 2px 0;border-radius:50%;background:var(--pc);box-shadow:0 0 0 2px rgba(0,0,0,.7)}
  #coop-lobby .lb-tag small{font-size:12px;color:var(--cc);font-weight:700;letter-spacing:.08em}
  #coop-lobby .lb-tag em{font-style:normal;font-size:11px;letter-spacing:.14em;padding:1px 9px;border-radius:2px;color:#cdbf9f;background:rgba(0,0,0,.55);box-shadow:inset 0 0 0 1px rgba(170,138,84,.4)}
  #coop-lobby .lb-tag.rdy em{color:#1b1307;background:linear-gradient(180deg,#ecd08a,#b08a3c);box-shadow:0 0 10px rgba(201,164,92,.4)}
  #coop-lobby .lb-tag.me b{font-size:18px}
  #coop-lobby .lb-sthint{position:absolute;left:0;right:0;bottom:8px;text-align:center;font-size:11px;letter-spacing:.14em;color:rgba(220,200,160,.42);pointer-events:none;z-index:2}
  #coop-lobby .lb-noview{position:absolute;inset:0;display:grid;place-items:center;font-size:110px;opacity:.75}
  #coop-lobby .lb-detail{min-height:0;overflow-y:auto;padding:16px 16px 14px;container-type:inline-size}
  #coop-lobby .lb-detail .cls-head{animation:lbFade .35s both}
  #coop-lobby .lb-detail .cls-big{font-size:46px}
  #coop-lobby .lb-detail .cls-title{font-size:32px}
  @container (max-width:560px){#coop-lobby .lb-detail .cls-cols{grid-template-columns:1fr}}
  /* the room's settings */
  #coop-lobby .lb-codebox{display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 10px 16px;margin-bottom:16px;border-radius:2px;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(170,138,84,.24)}
  #coop-lobby .lb-codebox > span{font-family:var(--display);font-size:12px;letter-spacing:.3em;color:#a99568}
  #coop-lobby .lb-bigcode{display:flex;gap:6px}
  #coop-lobby .lb-pc{display:flex;align-items:center;gap:14px;padding:12px 14px;border-radius:2px;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(170,138,84,.24)}
  #coop-lobby .lb-pc span{flex:none;width:54px;height:54px;display:grid;place-items:center;border-radius:50%;font:700 18px var(--serif);color:var(--gold2);box-shadow:inset 0 2px 6px rgba(0,0,0,.8),0 0 0 1px rgba(170,138,84,.55)}
  #coop-lobby .lb-pc p{margin:0;font-size:13px;line-height:1.75;color:#bcb093}
  #coop-lobby .lb-pc b{color:#f1dfb4;font-family:'Cinzel',var(--serif)}
  #coop-lobby .lb-bigcode i{width:46px;height:58px;font-size:32px;display:grid;place-items:center;font:700 28px 'Cinzel',serif;font-style:normal;color:#f3dfa6;border-radius:2px;background:linear-gradient(180deg,rgba(0,0,0,.6),rgba(34,30,25,.45));box-shadow:inset 0 2px 5px rgba(0,0,0,.9),0 0 0 1px rgba(170,138,84,.45);text-shadow:0 0 10px rgba(236,212,154,.25)}
  #coop-lobby .lb-codebox small{font-size:12px;color:var(--dim);text-align:center;line-height:1.5}
  #coop-lobby .lb-diffs{display:flex;flex-direction:column;gap:8px;margin-bottom:18px}
  #coop-lobby .lb-diff{--dc:#e0c070;position:relative;display:grid;grid-template-columns:40px minmax(0,1fr);gap:2px 12px;align-items:center;width:100%;padding:10px 12px;text-align:left;border:1px solid #070605;border-radius:2px;
    background:linear-gradient(180deg,rgba(36,32,26,.9),rgba(17,15,12,.94));box-shadow:inset 0 0 0 1px rgba(170,138,84,.22),0 2px 6px rgba(0,0,0,.4);transition:box-shadow .2s,background .2s}
  #coop-lobby .lb-diff .lb-di{grid-row:1/4;width:40px;height:40px;font-size:22px}
  #coop-lobby .lb-diff b{font-size:16px;font-weight:700;color:var(--dc);letter-spacing:.08em}
  #coop-lobby .lb-diff b em{font-style:normal;font-family:'Cinzel',serif;font-size:10px;letter-spacing:.28em;color:#8a7a5a;margin-left:8px}
  #coop-lobby .lb-diff p{margin:0;font-size:13px;line-height:1.55;color:#bcb093}
  #coop-lobby .lb-diff .lb-dm{font-size:11px;color:#8f846f;letter-spacing:.04em}
  #coop-lobby .lb-diff.on{background:linear-gradient(90deg,color-mix(in srgb,var(--dc) 18%,rgba(36,32,26,.95)),rgba(17,15,12,.95));box-shadow:inset 0 0 0 1px var(--dc),inset 0 0 0 3px rgba(0,0,0,.45),0 0 16px color-mix(in srgb,var(--dc) 22%,transparent)}
  #coop-lobby .lb-diff.on::after{content:'';position:absolute;right:10px;top:10px;width:9px;height:9px;transform:rotate(45deg);background:var(--dc);box-shadow:0 0 8px var(--dc)}
  #coop-lobby .lb-diff:not(.ro):not(.lock):hover{box-shadow:inset 0 0 0 1px rgba(236,212,154,.7),0 2px 6px rgba(0,0,0,.4)}
  #coop-lobby .lb-diff.ro{cursor:default}
  #coop-lobby .lb-diff.ro:not(.on){opacity:.55}
  #coop-lobby .lb-diff.lock{opacity:.42;cursor:default;filter:saturate(.3)}
  #coop-lobby .lb-xl{grid-column:2;display:flex;align-items:center;gap:10px;margin-top:6px}
  #coop-lobby .lb-xl button{width:34px;height:30px;border:1px solid #070605;border-radius:2px;background:linear-gradient(180deg,#312b23,#18150f);box-shadow:inset 0 0 0 1px rgba(201,164,92,.5),0 2px 0 #000;color:var(--gold2);font-size:12px}
  #coop-lobby .lb-xl button:disabled{opacity:.35}
  #coop-lobby .lb-xl span{font:700 15px 'Cinzel',var(--serif);color:#cfe0f8;letter-spacing:.06em;min-width:110px;text-align:center}
  #coop-lobby .lb-ro{font-size:12px;color:#8f846f;margin:-6px 0 10px;letter-spacing:.04em}
  #coop-lobby .lb-ruleslink{margin-top:auto;padding-top:16px}
  #coop-lobby .lb-ruleslink .lb-ghost{width:100%;justify-content:center}
  #coop-lobby .flash{animation:lbFlash 1.6s both}
  /* the bar at the foot */
  #coop-lobby .lb-bar{position:relative;z-index:2;flex:none;display:flex;align-items:center;gap:20px;padding:12px 22px 14px;background:linear-gradient(0deg,rgba(8,7,5,.95),rgba(8,7,5,.7));box-shadow:0 -1px 0 rgba(170,138,84,.35),0 -2px 0 rgba(0,0,0,.6)}
  #coop-lobby .lb-pips{display:flex;gap:6px;flex:none}
  #coop-lobby .lb-pips i{width:14px;height:14px;transform:rotate(45deg);border-radius:1px;box-shadow:0 0 0 1px rgba(170,138,84,.6);background:rgba(0,0,0,.5)}
  #coop-lobby .lb-pips i.on{background:linear-gradient(135deg,#f0d690,#9c7630);box-shadow:0 0 0 1px rgba(255,240,200,.6),0 0 8px rgba(201,164,92,.5)}
  #coop-lobby .lb-pips i.no{opacity:.35;box-shadow:0 0 0 1px rgba(170,138,84,.3)}
  #coop-lobby .lb-say{flex:1;min-width:0;font-size:16px;letter-spacing:.05em;color:#d9ccb0;line-height:1.4}
  #coop-lobby .lb-say small{display:block;font-size:12px;color:var(--dim);letter-spacing:.04em}
  #coop-lobby .lb-say b{color:#f3e3bd}
  #coop-lobby .lb-bar .btn{min-width:260px;min-height:54px;font-size:19px;letter-spacing:.16em;padding:12px 34px}
  #coop-lobby .lb-bar .btn:disabled{filter:grayscale(.8) brightness(.6)}
  #coop-lobby #cl-start.all{animation:lbGlow 1.8s ease-in-out infinite}
  #coop-lobby #cl-ready.on{background:var(--loz-d) left 9px center no-repeat,var(--loz-d) right 9px center no-repeat,linear-gradient(180deg,#e6c680,#b68f42 52%,#8c6828);color:#1b1307;text-shadow:0 1px 0 rgba(255,240,200,.5)}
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
  /* ================= narrow screens (phones, upright or on their side): the columns become tabs ================= */
  @media (max-width:1100px) and (min-width:901px){
    #coop-lobby .lb-cols{grid-template-columns:230px minmax(0,1fr) 260px;gap:12px;padding:12px}
    #coop-lobby .lb-cbody{grid-template-columns:1fr;grid-template-rows:minmax(240px,48%) minmax(0,1fr)}
    #coop-lobby .lb-strip{grid-template-columns:repeat(4,minmax(0,1fr));row-gap:14px}
  }
  @media (max-height:820px) and (min-width:901px){
    #coop-lobby .lb-ct{min-height:76px;padding:8px 4px 6px}
    #coop-lobby .lb-ct-ic{width:34px;height:34px;font-size:20px}
    #coop-lobby .lb-ct small{display:none}
    #coop-lobby .lb-slot{padding:9px 10px;grid-template-columns:48px minmax(0,1fr)}
    #coop-lobby .lb-sl-em{width:48px;height:48px;font-size:25px}
    #coop-lobby .lb-diff{padding:8px 10px}
    #coop-lobby .lb-bar{padding:9px 20px 10px}
    #coop-lobby .lb-bar .btn{min-height:48px}
    #coop-lobby .lb-rh{padding:8px 20px 7px}
    #coop-lobby .lb-rt b{font-size:22px}
    #coop-lobby .lb-card{min-height:300px;padding:22px 24px 20px}
  }
  @media (max-width:900px),(max-height:520px){
    #coop-lobby .lb-entry{justify-content:flex-start;gap:14px;padding:14px 12px 18px}
    #coop-lobby .lb-title{font-size:30px;padding-bottom:12px}
    #coop-lobby .lb-sub{font-size:12px;margin-top:6px}
    #coop-lobby .lb-name{flex-wrap:wrap;justify-content:center;gap:6px 12px}
    #coop-lobby .lb-name small{width:100%;text-align:center}
    #coop-lobby .lb-cards,#coop-lobby .lb-entry.invite .lb-cards{grid-template-columns:minmax(0,460px);width:100%;justify-content:center;gap:14px}
    #coop-lobby .lb-card,#coop-lobby .lb-entry.invite .lb-card.join,#coop-lobby .lb-entry.invite .lb-card.host{min-height:0;padding:18px 16px 16px;gap:9px}
    #coop-lobby .lb-card ul{display:none}
    #coop-lobby .lb-card .lb-seal{width:52px;height:52px;font-size:26px}
    #coop-lobby .lb-card h2{font-size:22px}
    #coop-lobby .lb-card .btn{min-width:0;width:100%;min-height:50px}
    #coop-lobby .lb-cell{width:48px;height:56px;font-size:28px}
    #coop-lobby .lb-rh{padding:7px 10px;gap:8px;flex-wrap:wrap}
    #coop-lobby .lb-rt span{display:none}
    #coop-lobby .lb-rt b{font-size:18px;letter-spacing:.14em}
    #coop-lobby .lb-rh-r .lb-ghost{min-height:40px;padding:6px 11px;font-size:13px}
    #coop-lobby .lb-rh-r .lb-ghost .lb-gt{display:none}
    #coop-lobby .lb-tabs{display:flex;order:3;width:100%;gap:6px}
    #coop-lobby .lb-tabs button{flex:1;min-height:44px;border:1px solid #070605;border-radius:2px;background:linear-gradient(180deg,rgba(40,35,29,.9),rgba(17,15,12,.92));box-shadow:inset 0 0 0 1px rgba(170,138,84,.3);font-size:15px;letter-spacing:.12em;color:#bcae90;position:relative}
    #coop-lobby .lb-tabs button.on{color:#1b1307;font-weight:700;background:linear-gradient(180deg,#e6c680,#b68f42 52%,#8c6828);box-shadow:inset 0 0 0 1px rgba(255,246,214,.75)}
    #coop-lobby .lb-tabs button sup{position:absolute;right:6px;top:4px;min-width:16px;height:16px;border-radius:8px;font-size:10px;line-height:16px;background:#c85a30;color:#fff;padding:0 4px}
    #coop-lobby .lb-cols{display:block;padding:10px;overflow:hidden}
    #coop-lobby .lb-col{display:none;height:100%;overflow-y:auto;-webkit-overflow-scrolling:touch}
    #coop-lobby .lb-room[data-tab="mem"] .lb-mem,#coop-lobby .lb-room[data-tab="cls"] .lb-cls,#coop-lobby .lb-room[data-tab="set"] .lb-set{display:flex}
    #coop-lobby .lb-cls{gap:10px}
    #coop-lobby .lb-strip{display:flex;overflow-x:auto;gap:8px;padding:12px 2px 6px;flex:none;scroll-snap-type:x proximity}
    #coop-lobby .lb-ct{flex:none;width:104px;min-height:88px;scroll-snap-align:start}
    #coop-lobby .lb-cbody{display:flex;flex-direction:column;flex:none;min-height:auto}
    #coop-lobby .lb-stage{flex:none;height:46vh;min-height:250px}
    #coop-lobby .lb-detail{overflow:visible;flex:none}
    #coop-lobby .lb-bar{padding:8px 10px calc(8px + env(safe-area-inset-bottom));gap:10px}
    #coop-lobby .lb-say{font-size:13px}
    #coop-lobby .lb-say small{display:none}
    #coop-lobby .lb-bar .btn{min-width:0;min-height:50px;font-size:16px;padding:10px 20px;letter-spacing:.1em}
    #coop-lobby .lb-dlg{padding:18px 14px 14px}
    #coop-lobby .lb-acc > div{padding:0 12px 12px 16px}
    #coop-lobby .lb-toast{bottom:84px}
    #coop-lobby .lb-sthint{display:none}
    #coop-lobby .lb-pips{display:none}
    #coop-lobby .lb-tag b{font-size:14px}#coop-lobby .lb-tag.me b{font-size:15px}
    #coop-lobby .lb-tag small{display:none}
  }
  @media (max-height:520px) and (orientation:landscape){
    #coop-lobby .lb-entry{gap:10px}
    #coop-lobby .lb-eh .lb-logo,#coop-lobby .lb-sub{display:none}
    #coop-lobby .lb-title{font-size:24px;margin:0}
    #coop-lobby .lb-cards,#coop-lobby .lb-entry.invite .lb-cards{grid-template-columns:repeat(2,minmax(0,380px))}
    #coop-lobby .lb-card p,#coop-lobby .lb-card .lb-seal,#coop-lobby .lb-card .lb-en,#coop-lobby .lb-codehint,#coop-lobby .lb-note{display:none}
    #coop-lobby .lb-card,#coop-lobby .lb-entry.invite .lb-card.join,#coop-lobby .lb-entry.invite .lb-card.host{padding:12px 14px;gap:8px}
    #coop-lobby .lb-card h2{font-size:19px}
    #coop-lobby .lb-cell{width:40px;height:46px;font-size:24px}
    #coop-lobby .lb-card .btn{min-height:44px;font-size:16px;padding:8px 16px}
    #coop-lobby .lb-field{height:40px}
    #coop-lobby .lb-name small{display:none}
    #coop-lobby .lb-rh{flex-wrap:nowrap}
    #coop-lobby .lb-tabs{order:0;width:auto;flex:1}
    #coop-lobby .lb-tabs button{min-height:40px}
    #coop-lobby .lb-rt{display:none}
    #coop-lobby .lb-room[data-tab="cls"] .lb-cls{display:grid;grid-template-columns:40% minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);overflow:hidden}
    #coop-lobby .lb-room[data-tab="cls"] .lb-cls .lb-strip{grid-column:2;padding-top:12px}
    #coop-lobby .lb-cbody{display:contents}
    #coop-lobby .lb-stage{grid-column:1;grid-row:1/3;height:auto;min-height:0}
    #coop-lobby .lb-detail{grid-column:2;grid-row:2;overflow-y:auto;min-height:0}
    #coop-lobby .lb-bar .btn{min-height:44px}
  }
  /* phones, upright and on the side: a screen holds what the room needs - the tabs, the bar and the frames a step smaller (36-40 px still takes a
     thumb), the class list in small rows, the chosen class's whole sheet in reach, text no smaller than about 12 px */
  @media (max-width:900px),(max-height:520px){
    #coop-lobby .lb-rh{padding:5px 8px;gap:6px;flex-wrap:nowrap}
    #coop-lobby .lb-rt{display:none}
    #coop-lobby .lb-tabs{order:0;width:auto;flex:1;gap:5px}
    #coop-lobby .lb-tabs button{min-height:36px;font-size:13px;letter-spacing:.08em}
    #coop-lobby .lb-rh-r{gap:5px}
    #coop-lobby .lb-rh-r .lb-ghost{min-height:36px;min-width:36px;padding:4px 7px;font-size:14px;justify-content:center}
    #coop-lobby .lb-cols{padding:6px 8px}
    #coop-lobby .lb-col.lb-plate{padding:10px 10px 8px}
    #coop-lobby .lb-h{font-size:13px;padding-bottom:6px;letter-spacing:.14em}
    #coop-lobby .lb-bar{padding:5px 10px calc(5px + env(safe-area-inset-bottom));gap:10px}
    #coop-lobby .lb-say{font-size:12.5px;line-height:1.35}
    #coop-lobby .lb-bar .btn{min-height:38px;font-size:14px;padding:6px 18px;letter-spacing:.08em}
    #coop-lobby .lb-toast{bottom:60px}
    /* the class list: a small badge and the name in a row */
    #coop-lobby .lb-ct{flex-direction:row;justify-content:flex-start;align-items:center;gap:6px;min-height:36px;padding:3px 7px;width:auto}
    #coop-lobby .lb-ct:hover{transform:none}
    #coop-lobby .lb-ct-ic{width:26px;height:26px;font-size:15px;flex:none}
    #coop-lobby .lb-ct-nm{font-size:13px;letter-spacing:.03em}
    #coop-lobby .lb-ct small{display:none}
    #coop-lobby .lb-ct-who i{font-size:11px;line-height:14px;padding:0 4px}
    /* the chosen class's sheet */
    #coop-lobby .lb-detail{padding:8px 10px;font-size:12.5px}
    #coop-lobby .lb-detail .cls-detail{gap:6px}
    #coop-lobby .lb-detail .cls-head{gap:8px;padding-bottom:5px}
    #coop-lobby .lb-detail .cls-big{font-size:26px}
    #coop-lobby .lb-detail .cls-title{font-size:20px}
    #coop-lobby .lb-detail .cls-sub{font-size:12.5px}
    #coop-lobby .lb-detail .cls-sec{font-size:12px;margin-top:2px}
    #coop-lobby .lb-detail .cls-tag{font-size:11px;padding:1px 5px}
    #coop-lobby .lb-detail .cls-cols{grid-template-columns:1fr;gap:6px}
    #coop-lobby .lb-detail .cls-col{gap:4px}
    #coop-lobby .lb-detail .cls-kit,#coop-lobby .lb-detail .cls-skill,#coop-lobby .lb-detail .cls-trait{padding:5px 8px;gap:8px}
    #coop-lobby .lb-detail .cls-kic,#coop-lobby .lb-detail .cls-skill .sc-h .ic{font-size:17px}
    #coop-lobby .lb-detail .cls-kit b,#coop-lobby .lb-detail .cls-skill .sc-h .nm,#coop-lobby .lb-detail .cls-pas-h{font-size:13.5px}
    #coop-lobby .lb-detail .cls-kit small,#coop-lobby .lb-detail .cls-skill .sc-l,#coop-lobby .lb-detail .cls-skill .sc-d,#coop-lobby .lb-detail .cls-pas,#coop-lobby .lb-detail .cls-trait,#coop-lobby .lb-detail .cls-trait span,#coop-lobby .lb-detail .cls-bar,#coop-lobby .lb-detail .cls-kv{font-size:12.5px}
    #coop-lobby .lb-detail .cls-merit{padding:5px 9px;gap:9px;border-radius:3px}
    #coop-lobby .lb-detail .cls-merit-ic{font-size:20px;width:26px;height:26px;display:grid;place-items:center}
    #coop-lobby .lb-detail .cls-merit-ic img,#coop-lobby .lb-detail .cls-merit-ic svg,#coop-lobby .lb-detail .cls-big img,#coop-lobby .lb-detail .cls-big svg{width:100%;height:100%}
    #coop-lobby .lb-detail .cls-big{width:30px;height:30px;display:grid;place-items:center;flex:none}
    #coop-lobby .lb-detail .cls-merit b{font-size:13.5px;line-height:1.35}#coop-lobby .lb-detail .cls-merit small{font-size:12px}
    #coop-lobby .lb-detail .cls-kit > div{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 8px;min-width:0}
    #coop-lobby .lb-detail .cls-kit b{display:inline}
    #coop-lobby .lb-detail .cls-skill .sc-h{margin-bottom:2px}
    #coop-lobby .lb-detail .cls-skill .sc-d{margin-top:2px;line-height:1.45}
    #coop-lobby .lb-detail .cls-pas{padding:5px 8px;margin-bottom:4px}
    #coop-lobby .lb-tabs button sup{position:static;display:inline-block;margin-left:4px;vertical-align:1px;font-size:11px}
    /* members and the room */
    #coop-lobby .lb-slots{gap:6px}
    #coop-lobby .lb-slot{padding:6px 8px 6px 10px;grid-template-columns:40px minmax(0,1fr);gap:2px 9px}
    #coop-lobby .lb-sl-em,#coop-lobby .lb-slot.empty .lb-sl-em{width:40px;height:40px;font-size:21px}
    #coop-lobby .lb-sl-em .lb-pn{width:16px;height:16px;font-size:10px}
    #coop-lobby .lb-sl-nm b{font-size:15px}
    #coop-lobby .lb-slot.empty b{font-size:14px}
    #coop-lobby .lb-sl-cl{font-size:12.5px}
    #coop-lobby .lb-memh2{margin-top:10px}
    #coop-lobby .lb-log{font-size:12.5px;gap:3px;line-height:1.45}
    #coop-lobby .lb-codebox{padding:8px 8px 10px;margin-bottom:10px;gap:6px}
    #coop-lobby .lb-bigcode i{width:36px;height:44px;font-size:22px}
    #coop-lobby .lb-diffs{gap:5px}
    #coop-lobby .lb-diff{padding:6px 9px;grid-template-columns:30px minmax(0,1fr);gap:1px 9px}
    #coop-lobby .lb-diff .lb-di{width:30px;height:30px;font-size:17px}
    #coop-lobby .lb-diff b{font-size:14px}
    #coop-lobby .lb-diff b em{font-size:11px}
    #coop-lobby .lb-diff p{font-size:12px;line-height:1.4}
    #coop-lobby .lb-diff .lb-dm{font-size:12px}
    #coop-lobby .lb-pc{padding:7px 10px;gap:10px}
    #coop-lobby .lb-pc span{width:38px;height:38px;font-size:15px}
    #coop-lobby .lb-pc p{font-size:12.5px;line-height:1.55}
    #coop-lobby .lb-ruleslink{padding-top:10px}
  }
  /* upright: the classes in two rows of four, the stage smaller, the sheet under it */
  @media (max-width:900px) and (min-height:521px){
    #coop-lobby .lb-strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px 5px;overflow:visible;padding:9px 0 2px}
    #coop-lobby .lb-tabs button{letter-spacing:0;white-space:nowrap;padding:0 2px}
    #coop-lobby .lb-ct{padding:3px 5px;gap:5px}
    #coop-lobby .lb-ct-ic{width:24px;height:24px;font-size:14px}
    #coop-lobby .lb-ct-who{top:-8px}
    #coop-lobby .lb-cls{gap:8px}
    #coop-lobby .lb-stage{height:30vh;min-height:200px}
  }
  /* on the side: stage | the seven classes in a column | the sheet - all at once */
  @media (max-height:520px) and (orientation:landscape){
    #coop-lobby .lb-room[data-tab="cls"] .lb-cls{display:grid;grid-template-columns:minmax(130px,22%) 116px minmax(0,1fr);grid-template-rows:minmax(0,1fr);gap:8px;overflow:hidden}
    #coop-lobby .lb-room[data-tab="cls"] .lb-cls .lb-strip{grid-column:2;grid-row:1;display:flex;flex-direction:column;gap:4px;padding:0;overflow-y:auto;overflow-x:visible;scroll-snap-type:none}
    #coop-lobby .lb-room[data-tab="cls"] .lb-cls .lb-ct{flex:1 1 0;min-height:34px;max-height:48px}
    #coop-lobby .lb-ct-who{left:auto;right:4px;top:50%;transform:translateY(-50%);gap:2px}
    #coop-lobby .lb-ct-who i{font-size:0;width:9px;height:9px;padding:0;border-radius:50%}
    #coop-lobby .lb-stage{grid-column:1;grid-row:1}
    #coop-lobby .lb-tag em{display:none}
    #coop-lobby .lb-tag b,#coop-lobby .lb-tag.me b{font-size:12.5px}
    #coop-lobby .lb-tag b::before{width:7px;height:7px;margin-right:4px}
    #coop-lobby .lb-detail{grid-column:3;grid-row:1}
    @container (min-width:420px){#coop-lobby .lb-detail .cls-cols{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}}
    /* members: the slots beside what happened in the room; the room: its code and numbers beside the difficulties */
    #coop-lobby .lb-room[data-tab="mem"] .lb-mem{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);gap:0 14px}
    #coop-lobby .lb-mem > .lb-h:first-child{grid-column:1;grid-row:1}
    #coop-lobby .lb-mem > .lb-slots{grid-column:1;grid-row:2;overflow-y:auto;min-height:0}
    #coop-lobby .lb-mem > .lb-memh2{grid-column:2;grid-row:1;margin-top:0}
    #coop-lobby .lb-mem > .lb-log{grid-column:2;grid-row:2;overflow-y:auto;min-height:0}
    #coop-lobby .lb-room[data-tab="set"] .lb-set{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);grid-template-rows:auto auto auto auto minmax(0,1fr);gap:0 14px;align-content:start}
    #coop-lobby .lb-set > .lb-codebox{grid-column:1;grid-row:1/3}
    #coop-lobby .lb-set > .lb-h:nth-child(2){grid-column:2;grid-row:1}
    #coop-lobby .lb-set > .lb-diffs{grid-column:2;grid-row:2/6;align-self:start}
    #coop-lobby .lb-set > .lb-h:nth-child(4){grid-column:1;grid-row:3}
    #coop-lobby .lb-set > .lb-pcbox{grid-column:1;grid-row:4}
    #coop-lobby .lb-set > .lb-ruleslink{grid-column:1;grid-row:5;margin-top:0}
  }
  /* phones, a step smaller again (32-36 px still takes a thumb; text down to about 11-12 px): the room's code always in the header (a tap copies
     the invite link), the big code of the room tab left out */
  @media (max-width:900px),(max-height:520px){
    #coop-lobby .lb-rh{padding:4px 6px;gap:5px}
    #coop-lobby .lb-tabs{gap:4px}
    #coop-lobby .lb-tabs button{min-height:32px;font-size:12px;letter-spacing:.04em;padding:0 4px;white-space:nowrap}
    #coop-lobby .lb-tabs button sup{font-size:10px;min-width:14px;height:14px;line-height:14px;margin-left:3px}
    #coop-lobby .lb-rh-r{gap:4px}
    #coop-lobby .lb-rh-r .lb-ghost{min-height:32px;min-width:32px;padding:2px 5px;font-size:13px}
    #coop-lobby .lb-codechip{display:flex;flex-direction:column;align-items:center;justify-content:center;flex:none;min-height:32px;padding:1px 9px;border:1px solid #070605;border-radius:2px;background:linear-gradient(180deg,rgba(0,0,0,.55),rgba(34,30,25,.5));box-shadow:inset 0 0 0 1px rgba(201,164,92,.45);cursor:pointer;line-height:1}
    #coop-lobby .lb-codechip small{font-size:10px;letter-spacing:.08em;color:#9d9078}
    #coop-lobby .lb-codechip b{font:700 15px 'Cinzel',serif;letter-spacing:.16em;color:#f3dfa6;margin-top:2px}
    #coop-lobby .lb-codechip:active{filter:brightness(1.25)}
    #coop-lobby .lb-codebox > span,#coop-lobby .lb-bigcode,#coop-lobby .lb-codebox > small{display:none}
    #coop-lobby .lb-codebox{padding:6px;margin-bottom:8px}
    #coop-lobby .lb-cols{padding:4px 6px}
    #coop-lobby .lb-col.lb-plate{padding:7px 8px 6px}
    #coop-lobby .lb-h{font-size:12px;padding-bottom:4px}
    #coop-lobby .lb-bar{padding:3px 8px calc(3px + env(safe-area-inset-bottom));gap:8px}
    #coop-lobby .lb-say{font-size:11.5px;line-height:1.3}
    #coop-lobby .lb-bar .btn{min-height:34px;font-size:13px;padding:4px 16px}
    #coop-lobby .lb-toast{bottom:48px}
    #coop-lobby .lb-ct{min-height:32px;padding:2px 6px;gap:5px}
    #coop-lobby .lb-ct-ic{width:22px;height:22px;font-size:13px}
    #coop-lobby .lb-ct-nm{font-size:12px;letter-spacing:0}
    #coop-lobby .lb-detail{padding:6px 8px;font-size:11.5px}
    #coop-lobby .lb-detail .cls-detail{gap:4px}
    #coop-lobby .lb-detail .cls-head{gap:6px;padding-bottom:3px}
    #coop-lobby .lb-detail .cls-big{width:24px;height:24px;font-size:20px}
    #coop-lobby .lb-detail .cls-title{font-size:16px}
    #coop-lobby .lb-detail .cls-sub,#coop-lobby .lb-detail .cls-sec{font-size:11px}
    #coop-lobby .lb-detail .cls-tag{font-size:11px;padding:0 4px}
    #coop-lobby .lb-detail .cls-skill .sc-l label{font-size:11px}
    #coop-lobby .lb-detail .cls-pk-c small,#coop-lobby .lb-detail .cls-pk-h small{font-size:11px}
    #coop-lobby .lb-detail .cls-cols,#coop-lobby .lb-detail .cls-col{gap:3px}
    #coop-lobby .lb-detail .cls-kit,#coop-lobby .lb-detail .cls-skill,#coop-lobby .lb-detail .cls-trait,#coop-lobby .lb-detail .cls-pas{padding:3px 7px;gap:6px}
    #coop-lobby .lb-detail .cls-kic,#coop-lobby .lb-detail .cls-skill .sc-h .ic{font-size:15px}
    #coop-lobby .lb-detail .cls-kit b,#coop-lobby .lb-detail .cls-skill .sc-h .nm,#coop-lobby .lb-detail .cls-pas-h{font-size:12.5px}
    #coop-lobby .lb-detail .cls-kit small,#coop-lobby .lb-detail .cls-skill .sc-l,#coop-lobby .lb-detail .cls-skill .sc-d,#coop-lobby .lb-detail .cls-pas,#coop-lobby .lb-detail .cls-trait,#coop-lobby .lb-detail .cls-trait span,#coop-lobby .lb-detail .cls-bar,#coop-lobby .lb-detail .cls-kv{font-size:11.5px}
    #coop-lobby .lb-detail .cls-skill .sc-d{line-height:1.4;margin-top:1px}
    #coop-lobby .lb-detail .cls-merit{padding:3px 8px;gap:7px}
    #coop-lobby .lb-detail .cls-merit-ic{width:22px;height:22px;font-size:17px}
    #coop-lobby .lb-detail .cls-merit b{font-size:12.5px;line-height:1.3}#coop-lobby .lb-detail .cls-merit small{font-size:11px}
    #coop-lobby .lb-slots{gap:4px}
    #coop-lobby .lb-slot{padding:4px 7px 4px 8px;grid-template-columns:34px minmax(0,1fr);gap:1px 8px}
    #coop-lobby .lb-sl-em,#coop-lobby .lb-slot.empty .lb-sl-em{width:34px;height:34px;font-size:18px}
    #coop-lobby .lb-sl-nm b{font-size:13.5px}
    #coop-lobby .lb-slot.empty b{font-size:12.5px}
    #coop-lobby .lb-sl-cl,#coop-lobby .lb-log{font-size:11.5px}
    #coop-lobby .lb-diffs{gap:4px}
    #coop-lobby .lb-diff{padding:4px 8px;grid-template-columns:26px minmax(0,1fr);gap:0 8px}
    #coop-lobby .lb-diff .lb-di{width:26px;height:26px;font-size:15px}
    #coop-lobby .lb-diff b{font-size:13px}
    #coop-lobby .lb-diff p,#coop-lobby .lb-diff .lb-dm{font-size:11.5px;line-height:1.35}
    #coop-lobby .lb-pc{padding:5px 8px;gap:8px}
    #coop-lobby .lb-pc span{width:32px;height:32px;font-size:13px}
    #coop-lobby .lb-pc p{font-size:11.5px;line-height:1.45}
    #coop-lobby .lb-ruleslink{padding-top:6px}
    #coop-lobby .lb-ruleslink .lb-ghost{min-height:32px;font-size:12px}
  }
  @media (max-width:900px) and (min-height:521px){
    #coop-lobby .lb-strip{gap:9px 4px;padding:8px 0 0}
    #coop-lobby .lb-stage{height:24vh;min-height:170px}
    #coop-lobby .lb-codechip{padding:1px 6px}
    #coop-lobby .lb-codechip small{font-size:10px;letter-spacing:0}
    #coop-lobby .lb-codechip b{font-size:13px;letter-spacing:.08em}
  }
  @media (max-height:520px) and (orientation:landscape){
    #coop-lobby .lb-room[data-tab="cls"] .lb-cls{grid-template-columns:minmax(110px,18%) 100px minmax(0,1fr);gap:6px}
    #coop-lobby .lb-room[data-tab="cls"] .lb-cls .lb-strip{gap:3px}
    #coop-lobby .lb-room[data-tab="cls"] .lb-cls .lb-ct{min-height:30px;max-height:40px}
    #coop-lobby .lb-tag b,#coop-lobby .lb-tag.me b{font-size:11.5px}
  }
  `;

  // ---------------- small things ----------------
  const $ = (s, r) => (r || K.lobbyEl).querySelector(s);
  const $$ = (s, r) => [...(r || K.lobbyEl).querySelectorAll(s)];
  const sfx = (k) => { try { G.sfx.ui(k); } catch (e) { /* no sound yet */ } };
  const CL = () => G.Classes;
  const myCls = () => CL().last();
  let toastT = 0;
  UI.toast = function (t) { const e = $('.lb-toast'); if (!e) return; e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 1800); };
  // the invite link: copied, or shown when the page may not write to the clipboard
  UI.copyLink = function (btn) {
    const u = location.origin + location.pathname + '?join=' + K.code;
    const done = () => { UI.toast('招待リンクをコピーした'); if (btn) { const t = btn.textContent; btn.textContent = 'コピーした'; setTimeout(() => { btn.textContent = t; }, 1500); } };
    if (navigator.clipboard) navigator.clipboard.writeText(u).then(done, () => UI.toast(u)); else UI.toast(u);
    sfx('click');
  };
  const flash = (el) => { if (!el) return; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); };

  // ---------------- the frame of it all ----------------
  UI.mount = function () {
    const st = document.createElement('style'); st.id = 'coop-lobby-css'; st.textContent = CSS; document.head.appendChild(st);
    const root = document.createElement('div'); root.id = 'coop-lobby'; document.body.appendChild(root);
    root.innerHTML = `<div class="lb-bg"></div><section class="lb-entry"></section><section class="lb-room"></section>
      <div class="lb-conn"><div class="lb-cp lb-plate lb-great"><button class="lb-ghost lb-cpset" data-act="settings" aria-label="設定">⚙</button><div class="lb-cp-h"></div><div class="lb-cp-code"></div><ol class="lb-steps"></ol><div id="cl-err"></div><ul class="lb-next"></ul><div class="lb-cp-b"></div></div></div>
      <div class="lb-modal"></div><div class="lb-toast"></div>`;
    K.lobbyEl = root;
    const dp = document.createElement('div'); dp.id = 'coop-depart'; document.body.appendChild(dp); UI.departEl = dp;
    UI.entry();
    // the stage's own shaders (its stone, iron, embers, gold) made while the way in is up, so the room's first opening does not stop for them
    setTimeout(() => { try { UI.warmStage(); } catch (e) { console.warn('lobby: stage not warmed', e); } }, 1500);
    // (Esc closes a dialog that is open)
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && K.lobbyEl.style.display !== 'none') { const m = $('.lb-modal'); if (m.classList.contains('on')) { e.preventDefault(); UI.closeModal(); } } }, true);
    return root;
  };
  const setMode = (m) => { const r = K.lobbyEl; r.classList.toggle('mode-entry', m === 'entry'); r.classList.toggle('mode-room', m === 'room'); UI.mode = m; if (m !== 'room') stClose(); };

  // ================= the way in =================
  const ALPHA = /[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g;
  UI.entry = function () {
    const sec = $('.lb-entry'), join = (qs.get('join') || '').toUpperCase().replace(ALPHA, '').slice(0, 5);
    const name0 = (() => { try { return localStorage.getItem('abyss_coop_name') || ''; } catch (e) { return ''; } })();
    sec.classList.toggle('invite', !!join);
    sec.innerHTML = `<header class="lb-eh"><div class="lb-logo">ABYSSAL DESCENT</div><h1 class="lb-title">協力プレイ</h1><div class="lb-sub">最大${K.MAX}人で、同じ深淵へ降りる</div></header>
      <div class="lb-name"><label for="cl-name">名前</label><div class="lb-field"><input id="cl-name" maxlength="12" value="${esc(name0)}" placeholder="仲間に見える名前" autocomplete="off" spellcheck="false"></div><small>12文字まで</small></div>
      <div class="lb-cards">
        <div class="lb-card host lb-plate lb-great${join ? ' dim' : ''}">
          <div class="lb-seal">👑</div><h2>部屋を作る</h2><div class="lb-en">HOST A ROOM</div>
          <p>あなたがホスト。世界はあなたのPCで動く。</p>
          <ul><li>難易度を選ぶ</li><li>部屋コードか招待リンクを仲間に送る</li><li>全員が昇降機に乗ると出発する</li></ul>
          <div class="lb-act"><button class="btn${join ? '' : ' primary'}" id="cl-host">${join ? '自分で部屋を作る' : '部屋を作る'}</button></div>
        </div>
        <div class="lb-card join lb-plate lb-great">
          ${join ? '<div class="lb-inv">INVITED</div>' : '<div class="lb-seal">🔗</div>'}<h2>${join ? '招待された部屋' : 'コードで参加する'}</h2><div class="lb-en">JOIN BY CODE</div>
          <p>${join ? '招待リンクの部屋コードが入っている。名前を確かめて参加する。' : 'ホストから聞いた5文字の部屋コードを入れる。'}</p>
          <div class="lb-act"><div class="lb-code"><input id="cl-code" maxlength="64" value="${esc(join)}" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="characters" inputmode="text" enterkeyhint="go" aria-label="部屋コード">${'<span class="lb-cell"></span>'.repeat(5)}</div>
          <div class="lb-codehint">${join ? '' : '英字と数字の5文字'}</div>
          <button class="btn${join ? ' primary' : ''}" id="cl-join">参加する</button></div>
        </div>
      </div>
      <div class="lb-ef"><button class="lb-ghost" id="cl-solo">↩ ソロのタイトルへ戻る</button><button class="lb-ghost" data-act="rules">📜 協力プレイの決まり</button><button class="lb-ghost" data-act="settings">⚙ 設定</button></div>
      <div class="lb-note">図鑑・記録・解放した難易度は、ソロと同じセーブに入る。途中保存は無い。</div>`;
    const code = $('#cl-code'), box = $('.lb-code'), cells = $$('.lb-cell'), hint = $('.lb-codehint');
    // the code: what is typed (or pasted: a whole invite link gives its code) kept to the letters a code can have, shown in its cells
    // (the cells stand under the input, which takes every press; while a Japanese input method is composing, the text is left alone and only shown - it is
    // set right when the composing ends; full-width letters and digits count as their plain ones; the caret is kept at the end, where the next cell is)
    const wide = (s) => s.replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
    const clean = (s) => { let v = wide(s).toUpperCase(); const m = /JOIN=([A-Z0-9]{5})/.exec(v); if (m) v = m[1]; return v.replace(ALPHA, '').slice(0, 5); };
    const paint = () => { const v = comp ? clean(code.value) : code.value; const at = Math.min(4, v.length); cells.forEach((c, i) => { c.textContent = v[i] || ''; c.classList.toggle('cur', i === at); }); };
    const toEnd = () => { try { const n = code.value.length; if (code.selectionStart !== n || code.selectionEnd !== n) code.setSelectionRange(n, n); } catch (e) { /* not a text field now */ } };
    let comp = false;
    const settle = () => {
      const v = clean(code.value); if (code.value !== v) code.value = v;
      box.classList.remove('bad'); hint.classList.remove('bad'); hint.textContent = v.length === 5 ? '' : '英字と数字の5文字'; paint(); toEnd();
    };
    code.addEventListener('compositionstart', () => { comp = true; });
    code.addEventListener('compositionend', () => { comp = false; settle(); });
    code.addEventListener('input', (e) => { if (comp || e.isComposing) { paint(); return; } settle(); });
    code.addEventListener('focus', () => { box.classList.add('focus'); paint(); setTimeout(toEnd, 0); }); code.addEventListener('blur', () => { box.classList.remove('focus'); if (comp) { comp = false; settle(); } });
    code.addEventListener('pointerup', () => setTimeout(toEnd, 0));
    code.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && !comp && e.keyCode !== 229) { settle(); $('#cl-join').click(); } });
    $('#cl-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') (join ? $('#cl-join') : $('#cl-host')).click(); });
    paint();
    const nm = () => { const v = ($('#cl-name').value || '').trim() || 'プレイヤー'; try { localStorage.setItem('abyss_coop_name', v); } catch (e) { /* no storage */ } return v; };
    $('#cl-solo').onclick = () => { sfx('click'); location.href = 'index.html'; };
    $('#cl-host').onclick = () => { sfx('select'); K.open(window.CoopNet.code(), true, nm()); };
    $('#cl-join').onclick = () => {
      const c = (code.value || '').trim().toUpperCase();
      if (c.length !== 5) { paint(); box.classList.remove('bad'); void box.offsetWidth; box.classList.add('bad'); hint.classList.add('bad'); hint.textContent = '部屋コードは5文字。ホストの画面のコードを確かめる'; sfx('deny'); K.lobbyErr('5文字の部屋コードを入れてください', true); return; }
      sfx('select'); K.open(c, false, nm());
    };
    wireActs(sec);
    setMode('entry');
  };

  // ================= the connection: its steps, and a failure with what to do next =================
  const STEPS = {
    host: [['net', '仲介サーバにつなぐ'], ['open', '部屋を開く']],
    guest: [['net', '仲介サーバにつなぐ'], ['find', 'ホストを探す'], ['join', '部屋に入る']],
    late: [['join', '仲間のいるエリアへ入る']],
  };
  let conn = null;
  UI.connecting = function (kind, code) {
    conn = { kind, list: STEPS[kind], at: 0 };
    const cp = $('.lb-cp'); cp.classList.remove('fail');
    $('.lb-cp-h', cp).textContent = kind === 'host' ? '部屋を開いている' : kind === 'late' ? '途中参加' : '部屋に入っている';
    $('.lb-cp-code', cp).textContent = code ? 'ROOM  ' + code : '';
    $('.lb-steps', cp).innerHTML = conn.list.map(([k, t], i) => `<li data-s="${k}"><i>${i + 1}</i>${t}</li>`).join('');
    $('.lb-next', cp).innerHTML = '';
    $('.lb-cp-b', cp).innerHTML = '<button class="btn" data-act="cancel">やめる</button>';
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
    $('#cl-err').textContent = text || conn.list[conn.at][1] + '…';
  };
  UI.connected = function () { conn = null; K.lobbyEl.classList.remove('conn-on'); };
  // what went wrong, in words a player acts on: the reason (as the code said it), and the next things to try
  const NEXT = [
    [/見つかりません/, ['部屋コードの打ち間違いを確かめる', 'ホストがまだ部屋を開いていないかもしれない。ホストの画面に部屋コードが出ているか聞く', 'ホストが部屋を出た後かもしれない。新しいコードをもらう']],
    [/満員/, [`部屋に入れるのは${K.MAX}人まで。誰かが抜けるのを待つ`, '自分で部屋を作り、仲間を招く']],
    [/バージョン/, ['ホストと一緒に、ページを再読み込みする'], 'reload'],
    [/PeerJS|通信の部品/, ['ネットワークにつながっているか確かめる', '広告ブロックなどの拡張機能が通信を止めていないか確かめる', '再読み込みしてからもう一度'], 'reload'],
    [/仲介サーバ/, ['ネットワークにつながっているか確かめる', 'しばらく待ってからもう一度']],
    [/使われています/, ['もう一度「部屋を作る」を押す']],
    [/応答|時間切れ|つながりません/, ['ホストがまだ部屋を開いたままか聞く', 'しばらく待ってからもう一度', 'どちらかが別の回線で試す']],
    [/切れ|閉じ/, ['ホストに、部屋がまだあるか聞く', '部屋があれば、同じコードでもう一度入る']],
    [/終わり/, ['ホストに、新しい部屋を作ってもらう']],
  ];
  UI.fail = function (msg) {
    const cp = $('.lb-cp'); if (!cp) return;
    clearInterval(depT); if (UI.departEl) { UI.departEl._live = false; UI.departEl.classList.remove('show', 'on'); }
    K.lobbyEl.style.display = ''; K.lobbyEl.classList.remove('leave');
    K.lobbyEl.classList.add('conn-on');
    cp.classList.add('fail');
    if (!conn) { $('.lb-cp-h', cp).textContent = 'つながらなかった'; $('.lb-steps', cp).innerHTML = ''; $('.lb-cp-code', cp).textContent = K.code ? 'ROOM  ' + K.code : ''; }
    else { $('.lb-cp-h', cp).textContent = conn.kind === 'host' ? '部屋を開けなかった' : '部屋に入れなかった'; const li = $$('.lb-steps li')[conn.at]; if (li) { li.className = 'bad'; li.querySelector('i').textContent = '×'; } }
    conn = null;
    $('#cl-err').textContent = msg;
    const n = NEXT.find((r) => r[0].test(msg));
    $('.lb-next', cp).innerHTML = (n ? n[1] : ['しばらく待ってからもう一度', '合流の鐘で、合言葉を確かめる']).map((t) => `<li>${esc(t)}</li>`).join('');
    const again = K.role === 'host' ? '<button class="btn primary" data-act="rehost">部屋を作り直す</button>' : K.code ? '<button class="btn primary" data-act="retry">もう一度</button>' : '';
    $('.lb-cp-b', cp).innerHTML = (n && n[2] === 'reload' ? '<button class="btn primary" data-act="reload">再読み込み</button>' : again) + '<button class="btn" data-act="out">降下口へ戻る</button>';
    wireActs(cp);
    sfx('deny');
  };

  // ================= the room =================
  let built = false, tab = 'cls';
  const ghosts = new Map(), seenIds = new Set(), logs = [];
  UI.log = function (html) { logs.unshift({ html, t: Date.now() }); if (logs.length > 7) logs.length = 7; if (UI.mode === 'room') paintLog(); };
  UI.room = function () {
    if (!built) build();
    if (UI.mode !== 'room') { tab = 'cls'; $('.lb-room').dataset.tab = tab; }
    UI.connected();
    setMode('room');
    UI.refresh();
  };
  function build() {
    built = true;
    const sec = $('.lb-room');
    sec.dataset.tab = tab;
    sec.innerHTML = `<header class="lb-rh"><div class="lb-rt"><span>CO-OP</span><b>出撃の準備</b><em class="lb-live"></em></div>
        <nav class="lb-tabs"><button data-tab="mem">メンバー</button><button data-tab="cls">クラス</button><button data-tab="set">部屋設定</button></nav><button class="lb-codechip" id="cl-chip" aria-label="部屋コード（押すと招待リンクをコピー）"><small>部屋コード</small><b></b></button>
        <div class="lb-rh-r"><button class="lb-ghost" data-act="settings" aria-label="設定">⚙<span class="lb-gt">設定</span></button><button class="lb-ghost" data-act="rules">📜<span class="lb-gt">協力プレイの決まり</span></button><button class="lb-ghost" data-act="leave">🚪<span class="lb-gt">部屋を出る</span></button></div></header>
      <div class="lb-cols">
        <aside class="lb-col lb-mem lb-plate"><div class="lb-h">メンバー<small class="lb-cnt"></small></div><div class="lb-slots"></div><div class="lb-h lb-memh2">部屋の出来事</div><ol class="lb-log"></ol></aside>
        <main class="lb-col lb-cls"><div class="lb-strip"></div><div class="lb-cbody"><div class="lb-stage"><div class="lb-tags"></div><div class="lb-sthint">ドラッグで自分の体を回す</div></div><div class="lb-detail lb-plate"></div></div></main>
        <aside class="lb-col lb-set lb-plate">
          <div class="lb-codebox"><span>部屋コード</span><div class="lb-bigcode"></div><button class="lb-mini" id="cl-link">招待リンクをコピー</button><small>このコードか招待リンクを仲間に送る</small></div>
          <div class="lb-h">難易度<small class="lb-who"></small></div><div class="lb-diffs"></div>
          <div class="lb-h">この人数で<small>人が増えるほど敵が増える</small></div><div class="lb-pcbox"></div>
          <div class="lb-ruleslink"><button class="lb-ghost" data-act="rules">📜 協力プレイの決まりを読む</button></div>
        </aside>
      </div>
      <footer class="lb-bar"><div class="lb-pips"></div><div class="lb-say"></div><div class="lb-go"></div></footer>`;
    $$('.lb-tabs button', sec).forEach((b) => { b.onclick = () => { tab = b.dataset.tab; sec.dataset.tab = tab; paintTabs(); sfx('click'); if (tab === 'cls') stOpen(); }; });
    $('#cl-link', sec).onclick = (e) => UI.copyLink(e.currentTarget);
    $('#cl-chip', sec).onclick = () => UI.copyLink();
    // the stage: drag turns your own figure
    const stg = $('.lb-stage', sec);
    stg.addEventListener('pointerdown', (e) => { ST.drag = { x: e.clientX, y: ST.myYaw }; try { stg.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } });
    stg.addEventListener('pointermove', (e) => { if (ST.drag) ST.myYaw = ST.drag.y + (e.clientX - ST.drag.x) * 0.012; });
    const up = () => { if (ST.drag) ST.dragT = performance.now(); ST.drag = null; }; stg.addEventListener('pointerup', up); stg.addEventListener('pointercancel', up);
    wireActs(sec);
  }
  const members = () => [...K.players.values()].sort((a, b) => a.id - b.id);
  const clsOf = (rp) => (rp.id === K.id ? myCls() : rp.cls) || '';
  const rdyOf = (rp) => (rp.id === 0 ? true : rp.id === K.id ? !!K.rdy : !!rp.rdy);
  const waiting = () => members().filter((rp) => rp.id !== 0 && !rdyOf(rp));
  // everything of the room drawn again from the state (each part only where it changed)
  UI.refresh = function () {
    if (!built || UI.mode !== 'room') return;
    const sec = $('.lb-room'), late = !!K.lateInfo;
    sec.classList.toggle('late', late);
    $('.lb-live', sec).textContent = late ? `冒険中の部屋 — エリア${K.lateInfo.a}` : '';
    paintMembers(); paintStrip(); paintDetail(); paintSettings(); paintBar(); paintLog(); paintTabs();
    stSync();
    if (tab === 'cls' || !narrow()) stOpen();
  };
  const narrow = () => window.innerWidth <= 900 || window.innerHeight <= 520;
  function paintTabs() {
    const sec = $('.lb-room');
    $$('.lb-tabs button', sec).forEach((b) => { b.classList.toggle('on', b.dataset.tab === tab); });
    const tb = $('.lb-tabs [data-tab="mem"]', sec); if (tb) tb.innerHTML = `メンバー <sup>${members().length}</sup>`;
  }
  function paintMembers() {
    const box = $('.lb-slots'), list = members(), now = Date.now();
    $('.lb-cnt').textContent = `${list.length} / ${K.MAX}`;
    for (const rp of list) if (!seenIds.has(rp.id)) { seenIds.add(rp.id); rp._inT = now; }
    for (const id of [...seenIds]) if (!K.players.has(id)) { seenIds.delete(id); }
    let h = '';
    for (const rp of list) {
      const c = CL().BY[clsOf(rp)], me = rp.id === K.id, rdy = rdyOf(rp), host = rp.id === 0, inGame = K.lateInfo && !me;
      const st = inGame ? '<span class="lb-st live">冒険中</span>' : host ? '<span class="lb-st host">ホスト</span>' : rdy ? '<span class="lb-st rdy">準備OK</span>' : '<span class="lb-st wait">選択中</span>';
      h += `<div class="lb-slot${me ? ' me' : ''}${rdy && !host ? ' rdy' : ''}${now - (rp._inT || 0) < 700 ? ' in' : ''}" style="--cc:${c ? c.col : '#8a7a5a'};--pc:${pcol(rp.id)}">
        <div class="lb-sl-em lb-seal">${c ? c.icon : '…'}<span class="lb-pn">${rp.id + 1}</span></div>
        <div class="lb-sl-nm">${me && !K.live ? `<button class="lb-rename" data-act="rename" title="名前を変える"><b>${esc(rp.name)}</b><svg class="lb-pen" viewBox="0 0 16 16" aria-hidden="true"><path d="M11.2 1.8l3 3-8.6 8.6-3.7.7.7-3.7z M9.8 3.2l3 3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg></button>` : `<b>${esc(rp.name)}</b>`}${host ? '<span class="lb-crown" title="ホスト">👑</span>' : ''}${me ? '<em class="lb-you">あなた</em>' : ''}</div>
        <div class="lb-sl-cl">${c ? esc(c.name) : '選んでいる'}<small>${c ? esc(c.role) : ''}</small></div>${st}</div>`;
    }
    for (const [id, g] of ghosts) { if (now - g.t > 1400 || K.players.has(id)) { ghosts.delete(id); continue; } h += `<div class="lb-slot out" style="--cc:#6e6350"><div class="lb-sl-em lb-seal">${g.icon || ''}</div><div class="lb-sl-nm"><b>${esc(g.name)}</b></div><div class="lb-sl-cl">抜けた</div></div>`; }
    for (let i = list.length; i < K.MAX; i++) h += `<div class="lb-slot empty"><div class="lb-sl-em">+</div><div class="lb-sl-nm"><b>招待待ち</b></div><button class="lb-mini" data-act="copy">招待リンクをコピー</button></div>`;
    if (box._h !== h && !UI.editing) { box._h = h; box.innerHTML = h; wireActs(box); }
  }
  // your own name, typed again where it stands in the list: Enter or leaving the box keeps it, Esc does not; told to the room once, kept
  // as the way in keeps it (K.setName: 12 letters at most, none = プレイヤー)
  UI.rename = function (btn) {
    const nm = btn.parentNode; if (!nm || UI.editing) return;
    UI.editing = true; sfx('click');
    const old = K.name;
    nm.innerHTML = `<span class="lb-field lb-nmed"><input maxlength="12" value="${esc(old)}" autocomplete="off" spellcheck="false" aria-label="名前"></span><small class="lb-nmhint">Enterで決める</small>`;
    const inp = nm.querySelector('input');
    let done = false;
    const end = (keep) => { if (done) return; done = true; UI.editing = false; if (keep) K.setName(inp.value); const box = $('.lb-slots'); box._h = ''; paintMembers(); stSync(); };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); end(false); } });
    inp.addEventListener('blur', () => end(true));
    inp.focus(); inp.select();
  };
  UI.left = function (rp) { const c = CL().BY[rp.cls]; ghosts.set(rp.id, { name: rp.name, icon: c ? c.icon : '', t: Date.now() }); setTimeout(() => { if (UI.mode === 'room') paintMembers(); }, 1450); };
  function paintStrip() {
    const box = $('.lb-strip'), cur = myCls();
    const who = {}; for (const rp of members()) { if (rp.id === K.id) continue; const k = rp.cls; if (k) (who[k] = who[k] || []).push(rp); }
    const h = CL().LIST.map((c) => `<button class="lb-ct${c.id === cur ? ' on' : ''}" data-k="${c.id}" style="--cc:${c.col}" title="${esc(c.name)}：${esc(c.role)}">
      ${who[c.id] ? `<span class="lb-ct-who">${who[c.id].map((rp) => `<i style="--pc:${pcol(rp.id)}">${esc(rp.name)}が選択中</i>`).join('')}</span>` : ''}
      <span class="lb-ct-ic">${c.icon}</span><span class="lb-ct-nm">${esc(c.name)}</span><small>${esc(c.role)}</small></button>`).join('');
    if (box._h === h) return;
    box._h = h; box.innerHTML = h;
    $$('[data-k]', box).forEach((b) => { b.onclick = () => { if (b.dataset.k === myCls()) return; sfx('click'); K.setClass(b.dataset.k); }; });
  }
  function paintDetail() {
    const box = $('.lb-detail'), c = CL().of(myCls());
    if (box._c === c.id) return;
    box._c = c.id; box.style.setProperty('--cc', c.col);
    let h = ''; try { h = CL().detailHTML(c); } catch (e) { h = `<div class="cls-head"><span class="cls-big">${c.icon}</span><div><div class="cls-title">${esc(c.name)}</div><div class="cls-sub">${esc(c.role)}</div></div></div>`; }
    box.innerHTML = h; box.scrollTop = 0;
    $('.lb-cls').style.setProperty('--cc', c.col);
  }
  // the difficulties: the same unlocks as the solo screen (extra once hard is cleared; its level up to the highest opened)
  const xMul = (lv) => { const R = G.Run, c = R.cur; try { R.cur = { id: 'extra', lv }; return R.baseMul(); } finally { R.cur = c; } };
  const fmt = (v) => (Math.round(v * 100) / 100).toString();
  function paintSettings() {
    const R = G.Run, host = K.role === 'host' && !K.lateInfo, ids = ['easy', 'normal', 'hard', 'extra'];
    const box = $('.lb-diffs'), canX = R.unlocked('extra', 1), mx = Math.max(1, R.maxExtra());
    $('.lb-who').textContent = 'ホストが選ぶ';
    let h = '';
    for (const id of ids) {
      const d = R.DIFFS[id], on = K.diff.id === id, lock = id === 'extra' && !canX;
      const lv = id === 'extra' ? (on ? K.diff.lv : mx) : 0, mul = id === 'extra' ? xMul(Math.max(1, lv)) : d.mul;
      const meta = lock ? 'ハードをクリアすると解放' : `全${d.areas}エリア・守護者${d.areas / R.CYCLE}体・敵の強さ ×${fmt(mul)}${id === 'extra' ? '・魂の灯火なし' : ''}`;
      const xl = id === 'extra' && on && !lock ? `<div class="lb-xl">${host ? `<button data-x="-1"${K.diff.lv <= 1 ? ' disabled' : ''}>◀</button>` : ''}<span>EXTRA ${K.diff.lv}</span>${host ? `<button data-x="1"${K.diff.lv >= R.maxExtra() ? ' disabled' : ''}>▶</button>` : ''}</div>` : '';
      const attr = lock ? '' : host ? ` data-d="${id}"` : ` data-dv="${id}"`;
      h += `<${host && !lock ? 'button' : 'div'} class="lb-diff${on ? ' on' : ''}${lock ? ' lock' : ''}${host ? '' : ' ro'}"${attr} style="--dc:${d.col}">
        <span class="lb-di lb-seal">${lock ? '🔒' : d.icon}</span><b>${esc(d.name)}<em>${d.en}</em></b><p>${esc(d.desc)}</p><span class="lb-dm">${meta}</span>${xl}</${host && !lock ? 'button' : 'div'}>`;
    }
    if (box._h !== h) {
      const was = box._on; box._h = h; box.innerHTML = h; box._on = K.diff.id + K.diff.lv;
      if (was !== undefined && was !== box._on) flash($('.lb-diff.on', box));
      $$('[data-d]', box).forEach((b) => { b.onclick = () => { const id = b.dataset.d; if (id === K.diff.id) return; sfx('click'); K.setDiff({ id, lv: id === 'extra' ? Math.max(1, Math.min(K.diff.lv || R.maxExtra(), R.maxExtra())) : 0 }); }; });
      $$('[data-x]', box).forEach((b) => { b.onclick = (e) => { e.stopPropagation(); const n = K.diff.lv + (+b.dataset.x); if (n >= 1 && n <= R.maxExtra()) { sfx('click'); K.setDiff({ id: 'extra', lv: n }); } else sfx('deny'); }; });
    }
    // what the number of players does to this run (the same numbers the host's world uses: host.js K.SHARE, K.BOSS_SHARE)
    const n = members().length, sh = K.SHARE || 0.6, bs = K.BOSS_SHARE || 0.6;
    const ph = `<div class="lb-pc"><span>${n}人</span><p>普通のエリアの敵の数 <b>×${fmt(1 + sh * (n - 1))}</b><br>守護者のHP <b>×${fmt(1 + bs * (n - 1))}</b><br>宝箱 <b>×${n}</b></p></div>`;
    const pc = $('.lb-pcbox'); if (pc._h !== ph) { pc._h = ph; pc.innerHTML = ph; }
    const bc = $('.lb-bigcode'), ch = (K.code || '').split('').map((x) => `<i>${esc(x)}</i>`).join('');
    if (bc._h !== ch) { bc._h = ch; bc.innerHTML = ch; }
    const cc = $('#cl-chip b'); if (cc && cc.textContent !== (K.code || '')) cc.textContent = K.code || '';
  }
  function paintBar() {
    const bar = $('.lb-bar'), list = members(), host = K.role === 'host', wait = waiting(), alone = list.length < 2;
    const pips = list.map((rp) => `<i class="${rdyOf(rp) ? 'on' : ''}"></i>`).join('') + '<i class="no"></i>'.repeat(Math.max(0, K.MAX - list.length));
    let say, go;
    if (K.lateInfo) {
      say = `<b>冒険中の部屋に途中参加する</b><small>クラスを選び、仲間のいるエリアから始める。持ち物は初めから</small>`;
      go = `<button class="btn primary" id="cl-late">${esc(CL().of(myCls()).name)}で途中参加する</button>`;
    } else if (host) {
      const solo = qs.has('solo');
      say = alone ? `<b>仲間の参加を待っている</b><small>部屋コードか招待リンクを送る</small>`
        : wait.length ? `<b>${wait.map((rp) => esc(rp.name)).join('、')}</b> の準備を待っている<small>待たずに始めることもできる</small>`
        : `<b>全員の準備ができた</b><small>開始の合図を出す</small>`;
      go = `<button class="btn primary${!alone && !wait.length ? ' all' : ''}" id="cl-start"${alone && !solo ? ' disabled' : ''}>開始する</button>`;
    } else {
      const left = wait.filter((rp) => rp.id !== K.id);
      say = K.rdy ? `<b>準備OK</b> — ホストの開始を待っている<small>${left.length ? left.map((rp) => esc(rp.name)).join('、') + ' がまだ選んでいる' : 'もう一度押すと取り消す'}</small>`
        : `クラスを選び、<b>準備完了</b>を押す`;
      go = `<button class="btn${K.rdy ? ' on' : ' primary'}" id="cl-ready">${K.rdy ? '準備完了を取り消す' : '準備完了'}</button>`;
    }
    const pb = $('.lb-pips', bar); if (pb._h !== pips) { pb._h = pips; pb.innerHTML = pips; }
    const sb = $('.lb-say', bar); if (sb._h !== say) { sb._h = say; sb.innerHTML = say; }
    const gb = $('.lb-go', bar);
    if (gb._h !== go) {
      gb._h = go; gb.innerHTML = go;
      const s = $('#cl-start', gb), r = $('#cl-ready', gb), l = $('#cl-late', gb);
      if (s) s.onclick = () => {
        const w = waiting();
        if (w.length) UI.confirm('まだ準備中の仲間がいる', `<b>${w.map((rp) => esc(rp.name)).join('、')}</b> が、まだクラスを選んでいる。<br>このまま始めると、今選んでいるクラスで出発する。`, '開始する', () => startNow());
        else startNow();
      };
      if (r) r.onclick = () => { sfx(K.rdy ? 'back' : 'select'); K.setReady(!K.rdy); };
      if (l) l.onclick = () => { sfx('select'); K.lateEnter(); };
    }
  }
  // (the black first, then the run: drawn before the area is built, which holds the page a moment)
  // (a page not on screen draws no frames: then it goes after a moment all the same)
  function startNow() {
    sfx('select'); UI.depart(true);
    let done = false; const go = () => { if (done) return; done = true; try { K.begin(); } catch (e) { console.error(e); } };
    requestAnimationFrame(() => requestAnimationFrame(go)); setTimeout(go, 200);
  }
  function paintLog() {
    const ol = $('.lb-log'); if (!ol) return;
    const h = logs.length ? logs.map((l, i) => `<li class="${i > 3 ? 'old' : ''}">${l.html}</li>`).join('') : '<li class="old">まだ何も起きていない</li>';
    if (ol._h !== h) { ol._h = h; ol.innerHTML = h; }
  }

  // ================= dialogs =================
  UI.closeModal = function () { const m = $('.lb-modal'); m.classList.remove('on'); m.innerHTML = ''; };
  UI.confirm = function (title, html, yes, onYes) {
    const m = $('.lb-modal');
    m.innerHTML = `<div class="lb-dlg small lb-plate lb-great"><div class="lb-dlg-h">${esc(title)}</div><div class="lb-dlg-b"><p>${html}</p></div><div class="lb-dlg-f"><button class="btn primary" data-y="1">${esc(yes)}</button><button class="btn" data-n="1">待つ</button></div></div>`;
    m.classList.add('on');
    m.querySelector('[data-y]').onclick = () => { UI.closeModal(); onYes(); };
    m.querySelector('[data-n]').onclick = () => { sfx('click'); UI.closeModal(); };
    m.onclick = (e) => { if (e.target === m) UI.closeModal(); };
    sfx('click');
  };
  // ---- the rules of playing together: what the code does (js/coop/*.js), item by item, opened one at a time ----
  UI.rulesHTML = function () {
    const R = G.Run, sh = K.SHARE || 0.6, pct = (v) => Math.round(v * 100) + '%';
    const key = (a) => { try { return `<kbd>${esc(G.K(a))}</kbd>`; } catch (e) { return a; } };
    const items = [
      ['🪔', '倒れた時', '灯火・起こす・全滅', [
        '<b>魂の灯火</b>が残っていれば、3秒後にその場で起き上がる。灯火を1つ使い、HPは満タン',
        `灯火が無い時は、仲間が横で ${key('interact')} を${K.REVIVE_S || 5}秒長押しすると起き上がる。HPは${pct(K.REVIVE_HP || 0.4)}`,
        '起こされないまま次のエリアへ進むと、HP 50%で戻る。待つ間は仲間を観戦する',
        '全員が倒れ、誰にも灯火が残っていなければ<b>全滅</b>。冒険は終わる',
        `${R.DIFFS.extra.name}では灯火が灯らない`]],
      ['💰', '戦利品とコイン', '分け方', [
        '敵を倒すと、誰が倒しても<b>全員</b>にコインが入る',
        '宝箱と倒した敵の持ち物は<b>全員で一つ</b>。早い者勝ちで、漁れるのは一度に1人',
        'エリアの宝箱は人数ぶん多く置かれる',
        '<b>商人の間</b>の店は一人ずつ別。品ぞろえも、買った物も、リロールも自分だけ。守護者への道の脇の店も一人ずつ別',
        'エリアのクリア後に来る<b>旅の商人</b>の店は全員で同じ。先に買った人の物になる',
        '地面に置いた物は全員に見え、先に拾った人の物になる',
        '守護者を倒すと、1人に1つ<b>自分の色の宝箱</b>が出る。開けられるのは自分の箱だけ']],
      ['✨', '加護・秘伝・刻石', '一人ずつ', [
        '<b>加護</b>は各自が選ぶ',
        '<b>秘伝の書</b>は守護者を倒すと一人に一冊ずつ落ちる。読めるのは自分の書だけ',
        '敵が落とす<b>刻石</b>は各自の物。試練の祠に勝つと全員が一つずつ受け取る']],
      ['⚔', '敵の数と強さ', '難易度と人数', [
        `敵の強さは難易度で決まる：${['easy', 'normal', 'hard'].map((id) => `${R.DIFFS[id].name} ×${fmt(R.DIFFS[id].mul)}`).join('、')}、${R.DIFFS.extra.name} ×${fmt(xMul(1))}から段ごとに上がる`,
        `1人増えるごとに、普通のエリアの敵が<b>${pct(sh)}</b>増える`,
        `守護者のHPは1人増えるごとに<b>+${pct(K.BOSS_SHARE || 0.6)}</b>`,
        '出口の門と守護者の間は、倒れていない全員がそろうと開く']],
      ['🔗', '途中参加と入り直し', 'つながりが切れた時', [
        '冒険中の部屋にも入れる。自分だけの降下口でクラスを選び、昇降機に乗ると、仲間のいるエリアから始める。持ち物は初めから',
        '接続が切れたら「入り直す」で戻れる。同じ名前で入ると、持ち物とコインも戻る',
        `部屋に入れるのは${K.MAX}人まで。ホストが抜けると、全員の冒険が終わる`]],
      ['⬇️', '降下口', '出発と、その後', [
        '昇降機に全員が乗って2秒たつと、全員で降りる。ホストは昇降機の札から、全員で降りられる',
        '難易度はホストが碑で選ぶ。クラス・図鑑・功績・試し撃ちの場は各自',
        '冒険が終わると、全員が同じ降下口へ戻る。部屋は開いたまま']],
      ['📜', 'セーブ', 'ソロと同じ', [
        '図鑑・記録・解放した難易度は、ソロと同じセーブに入る。ソロで解放した難易度は、ここでも選べる',
        '途中保存は無い。部屋を出ると冒険は終わる']],
    ];
    if (!isM()) items.push(['📍', '合図とチャット', '仲間に伝える', [`${key('ping')} で見ている物に印を付ける。すばやく2回で危険の合図`, '<kbd>Enter</kbd> でチャットを打つ', 'メニューを開いている間も、時間は止まらない']]);
    return items.map(([ic, t, s, li], i) => `<div class="lb-acc${i === 0 ? ' open' : ''}"><button><span class="lb-seal">${ic}</span>${esc(t)}<small>${esc(s)}</small></button><div><ul>${li.map((x) => `<li>${x}</li>`).join('')}</ul></div></div>`).join('');
  };
  UI.rules = function () {
    const m = $('.lb-modal');
    m.innerHTML = `<div class="lb-dlg lb-plate lb-great"><div class="lb-dlg-h">協力プレイの決まり</div><div class="lb-dlg-b">${UI.rulesHTML()}</div><div class="lb-dlg-f"><button class="btn" data-n="1">閉じる</button></div></div>`;
    m.classList.add('on');
    $$('.lb-acc > button', m).forEach((b) => { b.onclick = () => { const a = b.parentNode, o = a.classList.contains('open'); $$('.lb-acc', m).forEach((x) => x.classList.remove('open')); if (!o) a.classList.add('open'); sfx('click'); }; });
    m.querySelector('[data-n]').onclick = () => { sfx('click'); UI.closeModal(); };
    m.onclick = (e) => { if (e.target === m) UI.closeModal(); };
    sfx('click');
  };
  // the buttons that do the same thing wherever they stand
  // the settings of the solo game (one and the same for both - coop.html), opened over whichever lobby screen is up; closing it comes back to that screen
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
        else if (a === 'copy') UI.copyLink(b);
        else if (a === 'rename') UI.rename(b);
        else if (a === 'leave') UI.confirm('部屋を出る', K.role === 'host' ? 'あなたはホスト。部屋を出ると、部屋は閉じる。' : '部屋を出て、入口へ戻る。', '部屋を出る', () => K.quit());
        else if (a === 'cancel' || a === 'out') { sfx('click'); K.quit(); }
        else if (a === 'retry') { sfx('select'); K.open(K.code, false, K.name || 'プレイヤー'); }
        else if (a === 'rehost') { sfx('select'); K.open(window.CoopNet.code(), true, K.name || 'プレイヤー'); }
        else if (a === 'reload') location.reload();
      };
    });
  }

  // ================= the dark between the lobby and the first area =================
  let depT = 0;
  UI.depart = function (early) {
    const dp = UI.departEl, D = G.Run.DIFFS[K.diff.id] || G.Run.DIFFS.normal;
    const team = members().map((rp) => `<span style="--pc:${pcol(rp.id)}"><i></i>${esc(rp.name)}・${esc((CL().BY[clsOf(rp)] || CL().of(myCls())).name)}</span>`).join('');
    if (!(dp.classList.contains('on') && dp._live)) dp.innerHTML = `<div class="dp-k">ABYSSAL DESCENT</div><div class="dp-t">${K.lateInfo ? '途中参加' : '出撃'}</div><div class="dp-d">${esc(D.name)}${K.diff.id === 'extra' ? ' ' + K.diff.lv : ''}${K.lateInfo ? ` — エリア${K.lateInfo.a}へ` : ''}</div><div class="dp-team">${team}</div><div class="dp-bar"><i></i></div><div class="dp-s">エリアを作っている…</div>`;
    dp.classList.add('on'); dp._live = true; void dp.offsetWidth; dp.classList.add('show');
    stClose();
    if (early) return;
    K.lobbyEl.classList.add('leave');
    setTimeout(() => { K.lobbyEl.style.display = 'none'; K.lobbyEl.classList.remove('leave'); }, 460);
    const t0 = performance.now(), bar = dp.querySelector('.dp-bar i'), s = dp.querySelector('.dp-s'), GM = G.game;
    clearInterval(depT);
    let k = 0, okT = 0;
    depT = setInterval(() => {
      const el = performance.now() - t0, run = !!GM.run && !!G.world, warm = !!GM._warming || !!GM.transitioning;
      const want = !run ? Math.min(0.55, el / 9000) : warm ? 0.6 + Math.min(0.3, el / 30000) : 1;
      k = Math.max(k, want); bar.style.width = (k * 100).toFixed(1) + '%';
      s.textContent = !run ? 'エリアを作っている…' : warm ? '影と光を整えている…' : '降りる';
      if (run && !warm) okT = okT || performance.now();
      if ((okT && performance.now() - okT > 450) || el > 25000) { clearInterval(depT); dp.classList.remove('show'); dp._live = false; setTimeout(() => { if (!dp._live) dp.classList.remove('on'); }, 600); }
    }, 100);
  };

  // ================= the stage: everyone in the room standing together, dressed for the class they chose =================
  // Drawn by the game's own renderer into a target of its own and put on a 2D canvas (statusui.js SU.view), as the solo class screen's
  // figure is. Lit exactly as that screen lights its figure (the same lights and reflections: classes.js PV), so the figures' shaders are
  // the ones the class screen's warm-up made (CL.warmView) and the first opening does not stop for them. Your own figure stands in the
  // middle, in front; the others to either side, a step back. Ready: a step forward, the gun brought up. Choosing: looking about.
  const ST = { actT: 0, on: false, view: null, cv: null, ctx: null, scene: null, cam: null, raf: 0, figs: new Map(), pool: {}, drag: null, dragT: 0, myYaw: 0, last: 0, fires: [], keyL: null, n: 0 };
  UI._st = ST;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  function stScene() {
    const S = ST.scene = new THREE.Scene();
    S.add(new THREE.HemisphereLight(0xc4bcb0, 0x2a241c, 0.85));
    const key = ST.keyL = new THREE.DirectionalLight(0xffe2c4, 3.4); key.position.set(1.4, 3.0, 3.6); S.add(key);
    const fill = new THREE.DirectionalLight(0x98a2ae, 0.55); fill.position.set(-3.2, 0.8, 2.2); S.add(fill);
    const rim = new THREE.DirectionalLight(0xe8dcc8, 2.6); rim.position.set(-2.2, 2.6, -3.2); S.add(rim);
    try { if (CL().warmEnv) CL().warmEnv(); if (CL()._pv && CL()._pv.env) S.environment = CL()._pv.env; } catch (e) { /* plain lights */ }
    ST.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
    stFloor(S);
  }
  // the floor: a round dais of cut stone (a round slab in the middle, two rings of blocks round it, each block a little off level, the
  // joints open and dark), an inlay of old gold round the middle slab, and an iron brazier to either side at the back
  function stFloor(S) {
    const Geo = G.GFX && G.GFX.Geo, t = G.GFX && G.GFX.tex ? G.GFX.tex('rock') : null;
    const stone = (col) => { const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.92, metalness: 0 }); if (t) { m.map = t.map; m.normalMap = t.normalMap; m.roughnessMap = t.orm; } return m; };
    const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    const block = (r0, r1, a0, a1, i) => {
      const sh = new THREE.Shape(), gap = 0.012, n = 10;
      const A0 = a0 + gap / r1, A1 = a1 - gap / r1;
      if (r0 <= 0) { sh.absarc(0, 0, r1 - gap, 0, Math.PI * 2, false); }
      else { for (let k = 0; k <= n; k++) { const a = A0 + (A1 - A0) * k / n; const p = [Math.cos(a) * (r1 - gap), Math.sin(a) * (r1 - gap)]; if (k) sh.lineTo(p[0], p[1]); else sh.moveTo(p[0], p[1]); } for (let k = n; k >= 0; k--) { const a = A0 + (A1 - A0) * k / n; sh.lineTo(Math.cos(a) * (r0 + gap), Math.sin(a) * (r0 + gap)); } }
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.016, bevelSegments: 2, curveSegments: r0 <= 0 ? 48 : 8 });
      g.rotateX(-Math.PI / 2);
      const dy = (hash(i, r1) - 0.5) * 0.012 - 0.158, tilt = (hash(i + 7, r0) - 0.5) * 0.008;
      g.rotateZ(tilt); g.translate(0, dy, 0);
      const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.45 + hash(i, 3), uv.getY(k) * 0.45 + hash(i, 5));
      return g;
    };
    const parts = [block(0, 1.08, 0, 0, 0)];
    let i = 1;
    for (const [r0, r1, n, off] of [[1.1, 2.1, 12, 0.13], [2.1, 3.25, 20, 0.05]]) for (let k = 0; k < n; k++) { const a0 = off + k * Math.PI * 2 / n + (hash(k, r0) - 0.5) * 0.06; parts.push(block(r0, r1, a0, off + (k + 1) * Math.PI * 2 / n + (hash(k + 1, r0) - 0.5) * 0.06, i++)); }
    const dais = new THREE.Mesh(Geo ? Geo.merge(parts) : parts[0], stone(0x8a8070)); dais.position.z = -0.35; S.add(dais);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.32, 3.5, 0.36, 72, 1), stone(0x3a352d)); base.position.set(0, -0.32, -0.35); S.add(base);
    const gold = new THREE.Mesh(new THREE.RingGeometry(1.085, 1.115, 96, 1), new THREE.MeshStandardMaterial({ color: 0xa07c3a, roughness: 0.42, metalness: 1 }));
    gold.rotation.x = -Math.PI / 2; gold.position.set(0, -0.006, -0.35); S.add(gold);
    // the braziers: an iron bowl on three legs, embers in it (the fire's glow is drawn over the picture: .lb-fire)
    const iron = new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.6, metalness: 0.85 });
    const coal = new THREE.MeshStandardMaterial({ color: 0x1a0e08, roughness: 0.9, metalness: 0, emissive: 0xff6a20, emissiveIntensity: 0.9 });
    ST.fires = [];
    for (const sx of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(sx * 2.55, 0, -1.9);
      const bowl = new THREE.Mesh(new THREE.LatheGeometry([[0.001, 0], [0.12, 0.01], [0.24, 0.07], [0.3, 0.16], [0.31, 0.19], [0.28, 0.18]].map((p) => new THREE.Vector2(p[0], p[1])), 28), iron);
      bowl.position.y = 0.92; g.add(bowl);
      const em = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), coal); em.scale.y = 0.35; em.position.y = 1.05; g.add(em);
      for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + 0.4; const leg = new THREE.Mesh(Geo ? Geo.rod([Math.cos(a) * 0.12, 0.94, Math.sin(a) * 0.12], [Math.cos(a) * 0.3, -0.16, Math.sin(a) * 0.3], 0.018, 6) : new THREE.CylinderGeometry(0.02, 0.02, 1, 6), iron); g.add(leg); }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 24), iron); ring.rotation.x = Math.PI / 2; ring.position.y = 0.45; g.add(ring);
      S.add(g); ST.fires.push({ p: V3(sx * 2.55, 1.2, -1.9), coal });
    }
  }
  // a figure of class id from the pool (figures are kept: a figure takes up to some 20 ms to make)
  function figGet(id) {
    const list = ST.pool[id] || (ST.pool[id] = []);
    if (list.length) return list.pop();
    const c = CL().of(id), F = CL().figure ? CL().figure(c) : null;
    if (!F) return null;
    const J = F.J, b = { arms: J.arms.map((a) => [a.sh.rotation.clone(), a.el.rotation.clone()]), legs: J.legs.map((l) => [l.hip.rotation.clone(), l.kn.rotation.clone()]) };
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 48), new THREE.MeshBasicMaterial({ color: c.col, transparent: true, opacity: 0.2, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.004; F.root.add(disc);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.64, 0.7, 64), new THREE.MeshBasicMaterial({ color: 0xecd49a, transparent: true, opacity: 0, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.006; F.root.add(ring);
    return { cls: id, F, base: b, disc, ring, ph: Math.random() * 10 };
  }
  const figPut = (f) => { ST.scene.remove(f.F.root); (ST.pool[f.cls] = ST.pool[f.cls] || []).push(f); };
  // who stands where: yourself in the middle; the others by their number to the left and right
  function slots() {
    const others = members().filter((rp) => rp.id !== K.id);
    const out = [{ id: K.id, me: true, x: 0, z: 0.2 }];
    const side = [-1, 1];
    others.forEach((rp, i) => { out.push({ id: rp.id, me: false, s: side[i % 2], z: -0.75 }); });
    return out;
  }
  function stSync() {
    if (!ST.scene) return;
    const want = new Map();
    for (const s of slots()) {
      const rp = K.players.get(s.id), cls = s.me ? myCls() : rp && rp.cls;
      if (!cls) continue;
      want.set(s.id, Object.assign({ cls, rdy: rp ? rdyOf(rp) && s.id !== 0 : false, host: s.id === 0, name: rp ? rp.name : K.name }, s));
    }
    for (const [id, f] of ST.figs) {
      const w = want.get(id);
      if (!w || w.cls !== f.cls) { figPut(f); ST.figs.delete(id); if (f.tag) f.tag.remove(); }
    }
    const tags = $('.lb-tags');
    for (const [id, w] of want) {
      let f = ST.figs.get(id);
      if (!f) {
        f = figGet(w.cls); if (!f) continue;
        f.k = w.rdy ? 1 : 0; f.pop = 1; f.x = 0; f.zz = w.z; ST.actT = performance.now();
        f.tag = document.createElement('div'); f.tag.className = 'lb-tag'; tags.appendChild(f.tag);
        ST.scene.add(f.F.root); ST.figs.set(id, f);
      }
      if (!f.w || f.w.rdy !== w.rdy) ST.actT = performance.now();
      f.w = w;
      // (the armour each wears: armorlook.js)
      if (G.ArmorLook) { const rq = K.players.get(id); G.ArmorLook.sync(f.F.J, w.me ? G.ArmorLook.code(G.player && G.player.equip) : (rq && rq.ar) || ''); }
      const c = CL().of(w.cls);
      f.tag.className = 'lb-tag' + (w.rdy ? ' rdy' : '') + (w.me ? ' me' : '');
      f.tag.style.setProperty('--pc', pcol(id)); f.tag.style.setProperty('--cc', c.col);
      const th = `<b>${esc(w.name || '')}</b><small>${esc(c.name)}</small><em>${K.lateInfo && !w.me ? '冒険中' : w.host ? 'ホスト' : w.rdy ? '準備OK' : '選択中'}</em>`;
      if (f.tag._h !== th) { f.tag._h = th; f.tag.innerHTML = th; }
    }
  }
  function stOpen() {
    if (UI.mode !== 'room' || K.lobbyEl.style.display === 'none') return;
    const host = $('.lb-stage'); if (!host || host.offsetWidth < 20) return;
    if (!ST.scene) { try { stScene(); } catch (e) { console.error(e); ST.scene = null; } }
    if (!ST.view) {
      const SU = G.StatusUI;
      if (!ST.scene || !G.renderer || !SU || !SU.view) { if (!$('.lb-noview', host)) host.insertAdjacentHTML('afterbegin', `<div class="lb-noview">${CL().of(myCls()).icon}</div>`); return; }
      ST.view = SU.view(); ST.cv = document.createElement('canvas'); ST.ctx = ST.cv.getContext('2d'); host.insertBefore(ST.cv, host.firstChild);
      if (!ST.fires.length || !$('.lb-fire', host)) { host.insertAdjacentHTML('beforeend', '<div class="lb-fire"></div><div class="lb-fire b"></div>'); }
    }
    stSync();
    if (!ST.raf) { ST.last = performance.now(); ST.raf = requestAnimationFrame(stLoop); }
  }
  function stClose() {
    if (ST.raf) cancelAnimationFrame(ST.raf); ST.raf = 0;
    if (ST.view) { try { ST.view.dispose(); } catch (e) { /* gone with the context */ } }
    if (ST.cv) ST.cv.remove();
    ST.view = ST.cv = ST.ctx = null;
  }
  UI.stageClose = stClose;
  UI.warmStage = function () {
    if (ST.view || ST._warm || !G.renderer || !G.StatusUI || !G.StatusUI.view) return;
    ST._warm = true;
    if (!ST.scene) stScene();
    const v = G.StatusUI.view(); if (!v.size(64, 64)) { v.dispose(); return; }
    ST.cam.position.set(0, 1.4, 8); ST.cam.lookAt(0, 0.9, 0);
    G.StatusUI.lend((R) => { R.setRenderTarget(v.rt); R.compile(ST.scene, ST.cam); });
    v.dispose();
  };
  const ease = (k) => k * k * (3 - 2 * k);
  const pv = new THREE.Vector3();
  function stLoop(t) {
    ST.raf = 0;
    if (!ST.view || !ST.cv || !ST.cv.isConnected || UI.mode !== 'room' || K.lobbyEl.style.display === 'none') { stClose(); return; }
    ST.raf = requestAnimationFrame(stLoop);
    const dt = Math.min(0.1, (t - ST.last) / 1000); ST.last = t;
    // (still figures need no more than 30 frames a second: every other frame, except while one is turned by hand or something on the
    // stage changes - a phone always every other, at its own pixel size; a page put away not at all)
    ST.n++;
    if (document.hidden) return;
    if ((isM() || (!ST.drag && t - ST.actT > 1500)) && ST.n % 2) return;
    const host = ST.cv.parentNode, w = host.clientWidth, h = host.clientHeight; if (w < 20 || h < 20) return;
    // (the sharpness the graphics setting gives the game - so a change in the settings shows here at once)
    const rpr = G.renderer.getPixelRatio ? G.renderer.getPixelRatio() : window.devicePixelRatio || 1;
    const pr = Math.min(isM() ? 1 : 1.5, rpr), sc = Math.min(pr, Math.sqrt(1.3e6 / (w * h))), W = Math.floor(w * sc), H = Math.floor(h * sc);
    if (ST.cv.width !== W || ST.cv.height !== H) { ST.cv.width = W; ST.cv.height = H; }
    if (!ST.view.size(W, H)) return;
    const asp = w / h, cam = ST.cam, n = ST.figs.size;
    // the camera stands back far enough for everyone, the side ones closer in on a narrow stage
    // (a tall, narrow stage - a phone's - keeps them a body's width apart and stands back for the side ones where they are, a little behind;
    // their names go over their heads there, so no two names share a line)
    const tall = asp < 0.8, sideX = n > 1 ? (tall ? 1.05 : Math.max(0.95, Math.min(1.45, asp * 1.7))) : 0, tn = Math.tan(cam.fov * Math.PI / 360);
    const dv = 2.05 / (2 * tn), dh = n > 1 ? (sideX + (tall ? 0.42 : 0.5)) / (asp * tn) : 0.75 / (asp * tn), d = Math.max(dv, dh) + 0.25;
    cam.aspect = asp; cam.position.set(0, 1.4, d); cam.lookAt(0, 0.92, -0.2); cam.updateProjectionMatrix();
    if (!ST.drag && performance.now() - ST.dragT > 1800) ST.myYaw *= Math.pow(0.04, dt);
    const tt = t / 1000;
    for (const [id, f] of ST.figs) {
      const w2 = f.w, J = f.F.J, tx = w2.me ? 0 : w2.s * sideX;
      f.x += (tx - f.x) * Math.min(1, dt * 4); f.zz += (w2.z - f.zz) * Math.min(1, dt * 4);
      f.k += ((w2.rdy ? 1 : 0) - f.k) * Math.min(1, dt * 3.2); f.pop = Math.max(0, f.pop - dt * 2.5);
      const k = ease(Math.max(0, Math.min(1, f.k))), ph = f.ph;
      const R = f.F.root;
      R.position.set(f.x, 0, f.zz + 0.34 * k);
      R.rotation.y = Math.atan2(cam.position.x - f.x, cam.position.z - f.zz) * 0.6 + (w2.me ? ST.myYaw : 0) + (1 - k) * (w2.me ? 0.25 : -w2.s * 0.32);
      const s = 1 - f.pop * f.pop * 0.06; R.scale.set(s, s, s);
      J.body.position.y = 0.95 + Math.sin(tt * 1.4 + ph) * 0.008 * (1 - k * 0.5) - k * 0.01;
      J.chest.rotation.set(-0.06 * k, Math.sin(tt * 1.1 + ph) * 0.05 * (1 - k), 0);
      J.head.rotation.set((1 - k) * (0.05 + Math.sin(tt * 0.7 + ph) * 0.04) - 0.03 * k, (1 - k) * Math.sin(tt * 0.45 + ph) * 0.42, 0);
      J.arms.forEach((a, i) => { const b = f.base.arms[i]; a.sh.rotation.set(b[0].x - 0.42 * k, b[0].y, b[0].z + (i ? 0.08 : -0.1) * k); a.el.rotation.set(b[1].x - 0.3 * k, b[1].y, b[1].z); });
      J.legs.forEach((l, i) => { const b = f.base.legs[i]; l.hip.rotation.set(b[0].x + (i ? -0.14 : 0.22) * k, b[0].y, b[0].z + (i ? 0.05 : -0.05) * k); l.kn.rotation.set(b[1].x + (i ? 0.16 : 0.04) * k, b[1].y, b[1].z); });
      if (J.orbs && G.avatar.orbTick) { const c = CL().of(f.cls); try { G.avatar.orbTick(J, dt, c.atts && c.atts.core ? G.ATT_BY_ID[c.atts.core].mods.el : null); } catch (e) { /* still */ } }
      f.disc.material.opacity = 0.18 + 0.22 * k; f.ring.material.opacity = k * (0.55 + 0.2 * Math.sin(tt * 3 + ph));
      // the name at the feet (on a tall, narrow stage the others' over their heads)
      const up = tall && !w2.me;
      if (up) pv.set(R.position.x, 2.12, R.position.z); else pv.set(R.position.x, 0, R.position.z + 0.75);
      pv.project(cam);
      // (kept inside the stage's frame: on a narrow stage the side figures stand near its edges)
      if (f._tww !== w || f._twh !== f.tag._h) { f._tww = w; f._twh = f.tag._h; f.tw = f.tag.offsetWidth; f.th = f.tag.offsetHeight; }
      const m = f.tw / 2 + 6, x = Math.max(m, Math.min(w - m, (pv.x * 0.5 + 0.5) * w)), y = Math.max(4, (-pv.y * 0.5 + 0.5) * h - (up ? f.th : 0));
      f.tag.style.transform = `translate(${x.toFixed(1)}px, ${Math.min(h - (narrow() ? 42 : 62), y).toFixed(1)}px) translate(-50%, 0)`;
      f.tag.style.zIndex = w2.me ? 3 : 2;
    }
    // the fire: its light on the figures breathes a little; the glows sit over the bowls
    const fl = 0.5 + 0.5 * Math.sin(tt * 7.3) * Math.sin(tt * 3.1 + 1);
    ST.keyL.intensity = 3.25 + fl * 0.25;
    const glows = host.querySelectorAll('.lb-fire');
    ST.fires.forEach((F, i) => { F.coal.emissiveIntensity = 0.7 + fl * 0.4; pv.copy(F.p).project(cam); const g = glows[i]; if (g) { g.style.left = ((pv.x * 0.5 + 0.5) * 100).toFixed(2) + '%'; g.style.top = ((-pv.y * 0.5 + 0.5) * 100).toFixed(2) + '%'; } });
    ST.view.frame([{ ctx: ST.ctx, draw: (Rr) => Rr.render(ST.scene, cam) }]);
  }
  window.addEventListener('resize', () => { if (UI.mode === 'room' && narrow() && tab !== 'cls') stClose(); else if (UI.mode === 'room') stOpen(); });
})();
