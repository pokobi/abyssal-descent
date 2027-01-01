'use strict';
// The 神官's short practice (G.PriestDrill): about half a minute in the hall of descent, where one stands, the first time the class is worn.
//  - Four things, one after another, each gone once it has been done: the prayer, the wheel, the rite performed, the mace swung behind its
//    shield (the last one is only said: it goes by itself after a while). The words and the keys are js/tutprompt.js's; the hall's own
//    objective line says how far one has come; the line that passes over it stands all the while, its key held (a phone: a finger on it).
//  - Alone only (guide.js GD.together), in the hall only, not while the prologue runs. js/guide.js calls PD.tick in each frame of play there and
//    lets its own goals wait. Played through or passed over it is kept (save.data.guide.priest) and does not come by itself again; left half
//    way (the lift, another class, someone joining) nothing is kept. PD.again(): asked for from the 手引き.
//  - What it moves - 信仰, the rite chosen, what the rites gave - is put back as it was when it ends, however it ends.
(function () {
  const PD = (G.PriestDrill = {}), CFG = (PD.CFG = { wait: 1.4, from: 47, full: 50, least: 30, pray: 3, last: 12, skip: 0.8 });
  const I = G.input, T = G.Prompt, SK = 'sk_sacrament', GIFTS = ['pr_bless', 'pr_immune'];
  const GM = () => G.game, P = () => G.player, PR = () => G.Priest, phone = () => document.documentElement.classList.contains('m');
  const slot = () => (P().skills || []).findIndex((s) => s && s.id === SK), key = () => 'skill' + (slot() + 1), tile = () => (G.ui.abEls || [])[slot()];
  const kept = () => G.Guide.saved(), inHall = () => !!(G.Lobby && G.Lobby.active && !G.Lobby.liftState().going);
  const root = document.documentElement;
  let on = false, forced = false, i = -1, d = null, was = null, idle = 0, skT = 0, touch = false;

  // (over the wheel, by its size - it is not in its place yet as it opens: what it says of the rite pointed at stands under it. A phone's is as high as the screen: left of it)
  const over = () => { const w = document.querySelector('#iwheel svg'), r = w && w.getBoundingClientRect(); if (phone()) { const l = r && r.width ? (innerWidth - r.width) / 2 : innerWidth * 0.28; return { x: l / 2 + 4, b: innerHeight * (l < 180 ? 0.47 : 0.41), w: l - 12 }; } return { x: innerWidth / 2, b: r && r.height < innerHeight * 0.8 ? (innerHeight - r.height) / 2 - 6 : innerHeight * 0.275, w: Math.min(440, innerWidth * 0.5) }; };

  // ---------------- the four ----------------
  // show(): what G.Prompt.show takes, asked for again when sig() changes; ok(dt): done
  const STEPS = (PD.STEPS = [
    { id: 'pd_pray', sig: () => (phone() && P().praying ? 1 : 0), show: () => (phone() && P().praying ? { keys: ['crouch'], text: '祈り中', more: '動くと終わる', el: () => document.getElementById('faith') } : { keys: ['crouch'], text: 'しゃがんで静止', hold: !phone() && !G.save.data.settings.crouchToggle, more: '祈りで信仰がたまる', el: () => document.getElementById('faith') }),
      ok: (dt) => { if (P().praying) d.pray += dt; return d.pray >= CFG.pray; } },
    { id: 'pd_pick', sig: () => (d.wheel ? 1 : 0), show: () => (d.wheel ? { keys: phone() ? [] : ['mouse:move'], text: '選んで離す', on: 'screen', spot: over } : { keys: [key()], text: '魔法を選ぶ', hold: 0.22, more: '4つの神聖魔法から1つ', el: tile }),
      ok: () => { const w = G.ui._iw; if (w && w.ent === PR().entry) d.wheel = true; else if (d.wheel && !G.abilities.wheelOpen()) { if (d.chose) return true; d.wheel = false; } return false; } },
    { id: 'pd_cast', sig: () => PR().cur().id, show: () => ({ keys: [key()], text: PR().cur().name + 'を使う', more: /^(ban|cross)$/.test(PR().cur().id) ? (phone() ? '押して狙う　射撃で発動' : '押して狙う　左クリックで発動') : '短く押すと信仰を使って発動', el: tile }),
      ok: () => P()._cs.lastRiteT !== d.cast },
    { id: 'pd_mace', need: () => !!P().melee && P().melee.def.mcat === 'mace', sig: () => (P().meleeMode ? 1 : 0), show: () => ({ keys: (P().meleeMode ? [] : ['w3', '>']).concat(['reload', '+', 'mouse:l']), text: '構えたまま殴れる', more: '防ぐと重撃が強くなる', spot: phone() && !P().meleeMode ? { x: innerWidth * (innerWidth < 760 ? 0.37 : 0.42), b: innerHeight * 0.5, w: 520 } : null }) /* (its long row of buttons: under the line at the left) */,
      ok: (dt) => { if (T.now() === 'pd_mace' && !T.waits()) d.t += dt; return d.t > CFG.last || (d.t > 3 && P().meleeMode && I.down('reload') && G.weapons.ms.ph === 'light'); } },
  ]);
  const list = () => STEPS.filter((s) => !s.need || s.need());

  // ---------------- what it moves, and back ----------------
  function keep() {
    const s = G.Classes.state(), p = P();
    was = { cs: s, faith: s.faith, rite: s.rite, lastRiteT: s.lastRiteT, told: s.faithTold, gifts: GIFTS.filter((id) => p.temps.has(id)) };
  }
  function back() {
    const w = was, p = P(); was = null; if (!w) return;
    // (a rite on its way, the wheel, the prayer: over with it. The kit dealt anew meanwhile: nothing of the old is left)
    PR().reset(); if (p._cs !== w.cs) return;
    const s = w.cs, put = (k, v) => { if (v === undefined) delete s[k]; else s[k] = v; };
    put('faith', w.faith); put('rite', w.rite); put('lastRiteT', w.lastRiteT); put('faithTold', w.told);
    for (const id of GIFTS) if (!w.gifts.includes(id)) G.combat.untemp(id);
  }

  // ---------------- begun, step by step, ended ----------------
  function step(n) { i = n; d = { pray: 0, t: 0, wheel: false, chose: false, cast: P()._cs.lastRiteT, sig: undefined }; }
  function begin() {
    on = true; forced = false; skT = 0; root.classList.add('pd-on'); keep(); was.cs.faith = CFG.from; G.GuideCard.mark(null); T.noteHide(); step(0);
    const o = GM().objective; if (o) { was.o = o; was.text = o.text; was.icon = o.icon; o.icon = '📿'; o.text = () => `神官の練習 ${i + 1}/${list().length}`; }
  }
  // gone, whatever the way; nothing is written here
  PD.stop = function () {
    if (!on) return; const w = was, s = list()[i]; on = false; idle = 0; touch = false; skT = 0; root.classList.remove('pd-on');
    if (w && w.o) { w.o.text = w.text; w.o.icon = w.icon; }
    back(); if (s && T.now() === s.id) T.hide(s.id); i = -1; d = null; bar(false);
  };
  function end(played) {
    const g = kept(); g.priest = 1; if (played) g.seen.faith = g.seen.rites = 1; // (the first run need not say it again)
    PD.stop(); try { G.save.write(); } catch (e) { /* ignore */ }
    G.ui.toast('手引きの台でもう一度練習できる', 'good');
  }
  PD.skip = () => { if (on) { G.sfx.ui('click'); end(false); } };
  PD.on = () => on;
  PD.state = () => ({ on, i, n: on ? list().length : 0, id: on ? list()[i].id : null, pray: d ? d.pray : 0 });
  // here and now it can be played
  PD.can = () => !!P() && !!GM() && PR().is() && slot() >= 0 && inHall() && !GM().bout && !(G.Prologue && G.Prologue.active && G.Prologue.active()) && !G.Guide.together();
  PD.due = () => PD.can() && (forced || (!window.ABYSS_GUIDE_SOFT && G.Guide.on() && !kept().priest));
  PD.again = function () { if (!PD.can()) return false; PD.stop(); forced = true; idle = CFG.wait - 0.4; return true; };

  // ---------------- to pass over it ----------------
  // (a key nothing is set on)
  const skipKey = PD.skipKey = () => { const used = new Set(Object.values(G.BIND).flat()); return ['KeyK', 'KeyL', 'KeyP', 'KeyO', 'KeyJ', 'KeyI', 'KeyH'].find((c) => !used.has(c)) || 'KeyK'; };
  let sk = null;
  function bar(show) {
    if (!sk) {
      if (!show) return; const b = document.createElement('div'); b.id = 'pd-skip'; b.innerHTML = '<span class="pr-k"></span><b>練習を飛ばす</b><s><u></u></s>'; document.getElementById('app').appendChild(b);
      const up = () => { touch = false; }; b.addEventListener('pointerdown', (e) => { if (!phone()) return; e.preventDefault(); e.stopPropagation(); touch = true; }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
      sk = { b, k: b.firstChild, u: b.querySelector('u'), on: false, w: -1, c: '' };
    }
    if (show !== sk.on) { sk.on = show; sk.b.classList.toggle('on', show); }
    if (!show) return;
    const c = phone() ? '' : skipKey(); if (sk.c !== c || !sk.k.firstChild) { sk.c = c; sk.k.innerHTML = '<small>長押し</small>' + (c ? `<kbd>${c.slice(3)}</kbd>` : ''); }
    const w = Math.round(Math.min(1, skT / CFG.skip) * 50) / 50; if (w !== sk.w) { sk.w = w; sk.u.style.transform = `scaleX(${w})`; }
  }
  const watch = () => { const p0 = PR(); if (p0._pd) return; p0._pd = 1; const c0 = p0.choose; p0.choose = function (id) { if (on && d && d.wheel) d.chose = true; return c0.apply(this, arguments); }; };

  // ---------------- each frame of play in the hall (guide.js GD.tick): true while it runs ----------------
  PD.tick = function (dt) {
    if (!on) {
      // (once the hall is quiet: its name and the class's own word gone by)
      if (!PD.due() || G.ui.bannerOn() || T.stopped()) { idle = 0; if (forced && !PD.can()) forced = false; return false; }
      idle += dt; if (idle < CFG.wait) return false; watch(); begin();
    }
    if (!PD.can() || P()._cs !== was.cs) { PD.stop(); return false; }
    skT = touch || I.keys[skipKey()] ? skT + dt : Math.max(0, skT - dt * 3); bar(!(phone() && d.wheel)); // (a phone's wheel has its words there)
    if (skT >= CFG.skip) { PD.skip(); return false; }
    // (never without enough for a rite once the prayer is known)
    if (i > 0) { const c = PR().cost(PR().cur().id); if (was.cs.faith < Math.max(CFG.least, c)) was.cs.faith = Math.max(CFG.full, c); }
    const s = list()[i]; if (!s) { end(true); return false; }
    if (s.ok(dt)) { T.ok(s.id); if (i + 1 >= list().length) { end(true); return false; } step(i + 1); return true; }
    const sig = s.sig ? s.sig() : 0; if (T.now() !== s.id || sig !== d.sig) { d.sig = sig; T.show(Object.assign({ id: s.id, idle: 0.7, lone: true }, s.show())); }
    return true;
  };
})();
