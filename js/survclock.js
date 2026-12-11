'use strict';
// The big clock of a survival fight (game.js setupObjective 'survive'): at the top of the screen, under the compass, from the moment
// its clock runs until it ends - the seconds left, large, a heading over them and a bar under them running down. From ten seconds left
// the number beats once a second and a quiet tick sounds with it; from five, it turns a dull red; the last three ticks harder and higher.
// When the clock is out it says 生き延びた a moment and goes.
// It only reads the objective (O.t, O.dur, O.done): whatever runs the clock - this page's own fight, or a page shown another's (the
// objective's numbers put in from elsewhere) - is shown alike. Built once; each frame only what changed is written (sStyle / sClass).
(function () {
  const SC = (G.SurvClock = {});
  const STAGES = new Set(['combat', 'elite', 'cursed', 'vault']);
  // (s the words 生き延びた stay: by the wall's clock, as their fading runs - css svDone. By the game's, a page whose frames stall and
  // whose world is then carried on in steps of a second, core.js, had them gone before they were drawn)
  const DONE_T = 1.6;
  let el = null, numEl = null, barEl = null;
  let O0 = null, lastSec = -1, tickSec = 99, doneAt = 0, beat = 0, wasLive = false;
  // (tests: the element as made, the ticks played - the second and the game's time - and the clears seen)
  SC.stat = { made: 0, ticks: [], ends: 0 };
  const sStyle = (e, k, v) => { const c = e._s || (e._s = {}); if (c[k] !== v) { c[k] = v; e.style[k] = v; } };
  const sClass = (e, k, on) => { on = !!on; const c = e._c || (e._c = {}); if (c[k] !== on) { c[k] = on; e.classList.toggle(k, on); } };
  const sText = (e, v) => { if (e._t !== v) { e._t = v; e.textContent = v; } };
  function ensure() {
    if (el && el.isConnected) return;
    el = document.createElement('div'); el.id = 'surv-clock';
    el.innerHTML = '<div class="sv-h">生き延びろ</div><div class="sv-n"><b></b></div><div class="sv-bar"><i></i></div><div class="sv-done">生き延びた</div>';
    numEl = el.querySelector('.sv-n b'); barEl = el.querySelector('.sv-bar i');
    ((G.ui && G.ui.el && G.ui.el.hud) || document.body).appendChild(el);
    SC.stat.made++;
  }
  SC.el = () => el;
  function hide() {
    if (el) { sClass(el, 'on', false); sClass(el, 'done', false); }
    wasLive = false; doneAt = 0;
  }
  SC.update = function (dt) {
    const GM = G.game, O = GM && GM.objective;
    const ok = !!(O && O.kind === 'survive' && O.dur > 0 && GM.run && STAGES.has(GM.stage));
    if (!ok) { if (el) hide(); O0 = null; return; }
    if (O !== O0) { O0 = O; lastSec = -1; tickSec = 99; doneAt = 0; wasLive = false; }
    const cleared = !!(O.done || GM.areaCleared);
    if (cleared) {
      // (only a clock that was seen running ends with the words: an area come back to already cleared shows nothing)
      if (!wasLive) { if (el) hide(); return; }
      const now = performance.now();
      if (doneAt === 0) { doneAt = now + DONE_T * 1000; SC.stat.ends++; sClass(el, 'done', true); sClass(el, 'warn', false); sClass(el, 'urgent', false); sClass(el, 'b0', false); sClass(el, 'b1', false); sStyle(barEl, 'transform', 'scaleX(0)'); }
      if (now >= doneAt) { sClass(el, 'on', false); sClass(el, 'done', false); wasLive = false; doneAt = 0; }
      return;
    }
    // (not before its clock has begun: a page shown another's fight waits for the first word of it)
    if (!(O.t > 0)) { if (el) hide(); return; }
    ensure();
    wasLive = true;
    const left = Math.max(0, O.dur - O.t), sec = Math.ceil(left - 1e-6);
    sClass(el, 'on', true); sClass(el, 'done', false);
    if (sec !== lastSec) {
      lastSec = sec;
      sText(numEl, String(sec));
      sClass(el, 'warn', sec <= 10); sClass(el, 'urgent', sec <= 5);
      // the last ten: a beat of the number and a tick, once for each second (never twice for one: a clock set back a little by
      // another's word does not tick again)
      if (sec <= 10 && sec >= 1 && sec < tickSec) {
        tickSec = sec;
        beat ^= 1; sClass(el, 'b0', beat === 0); sClass(el, 'b1', beat === 1);
        SC.stat.ticks.push([sec, +GM.time.toFixed(2)]); if (SC.stat.ticks.length > 40) SC.stat.ticks.shift();
        if (G.sfx.survive) G.sfx.survive('tick', sec);
      }
    }
    sStyle(barEl, 'transform', `scaleX(${(left / O.dur).toFixed(3)})`);
  };
  // the start of a survival fight: its own heading and a low cue (game.js waveCue)
  SC.start = function (dur) {
    G.ui.banner('生き延びろ', `— ${Math.round(dur)} 秒 耐え抜け —`);
    if (G.sfx.survive) G.sfx.survive('start'); else if (G.sfx.bell) G.sfx.bell();
  };
})();
