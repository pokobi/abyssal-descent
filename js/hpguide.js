'use strict';
// HP bar guides: what is coming back to the bar, when, and where on it something changes - declared by the things that do it.
// A boon (data_buffs.js) or a class perk (classes.js) may carry hpGuide(state, stacks, P) returning a list of guides; healing over time
// (C.temp with mods.hpRegen: bandages, potions, the heals of skills and ultimates) gives a band of its own. Three kinds, one look each:
//   { kind: 'band', amt, ord }                 HP the next firing gives back, before the heal multiplier (C.heal and regen both apply
//                                              it): a pale band past the end of the HP fill, one after another, cut at max HP
//   { kind: 'time', left, max, idle, on, tone } time to the next firing: a thin gauge under the bar that fills as it nears (at most 3)
//   { kind: 'mark', at, side, ready, tone }    a threshold at `at` of max HP: a notch on the bar. side 'below' / 'above': which side of it
//                                              the thing works on (lit while HP is there); ready false: spent or cooling down (dim)
// Every guide gets the icon and name of what declared it (or its own). The HUD only gathers and draws: no DOM is rebuilt, styles are
// written only when they change, and with nothing to show nothing is done.
(function () {
  const HG = (G.HpGuide = {});
  const NONE = Object.freeze({});
  const MAX_ROWS = 3;
  let host = null, bandsEl = null, marksEl = null, rowsEl = null, shown = false, lastHp = -1;
  const bandSlots = new Map(), rowSlots = [], markSlots = [];
  const sStyle = (el, k, v) => { const c = el._s || (el._s = {}); if (c[k] !== v) { c[k] = v; el.style[k] = v; } };
  const sClass = (el, k, on) => { on = !!on; const c = el._c || (el._c = {}); if (c[k] !== on) { c[k] = on; el.classList.toggle(k, on); } };
  const mk = (cls, parent, tag) => { const d = document.createElement(tag || 'div'); d.className = cls; parent.appendChild(d); return d; };

  // ---- gathering ----
  function add(out, list, src) {
    if (!list) return;
    for (const g of list) { if (!g) continue; if (g.icon === undefined) g.icon = src.icon; if (g.name === undefined) g.name = src.name; if (!g.key) g.key = src.id + ':' + g.kind + ':' + (g.at ?? ''); out.push(g); }
  }
  HG.collect = function () {
    const P = G.player, out = [];
    if (!P || !P.buffs) return out;
    for (const [id, n] of P.buffs) {
      const b = G.BUFF_BY_ID[id]; if (!b || !b.hpGuide) continue;
      try { add(out, b.hpGuide(P.buffState[id] || NONE, n, P), b); } catch (e) { console.warn('hpGuide', id, e); }
    }
    const CL = G.Classes;
    if (CL && CL.perksOf) for (const id of CL.perksOf(P)) {
      const pk = CL.PERK[id]; if (!pk || !pk.hpGuide) continue;
      try { add(out, pk.hpGuide(NONE, 1, P), pk); } catch (e) { console.warn('hpGuide', id, e); }
    }
    if (P.temps) for (const [id, t] of P.temps) {
      const r = t.mods && t.mods.hpRegen;
      if (r > 0 && t.t > 0) out.push({ kind: 'band', key: 'temp:' + id, amt: r * t.t, ord: 1, tone: 'hot', icon: t.icon, name: t.label || '' });
    }
    return out;
  };

  // ---- the elements (made once, the first time there is something to show) ----
  function ensure() {
    if (host && host.isConnected) return true;
    const bar = document.getElementById('hp-bar'), bars = document.getElementById('hp-bars');
    if (!bar || !bars) return false;
    host = bar;
    bandsEl = mk('hpg-bands', bar); marksEl = mk('hpg-marks', bar);
    rowsEl = document.createElement('div'); rowsEl.id = 'hpg-rows'; bars.appendChild(rowsEl);
    bandSlots.clear(); rowSlots.length = 0; markSlots.length = 0;
    return true;
  }
  function bandSlot(key) {
    let s = bandSlots.get(key);
    if (!s) { s = { el: mk('hpg-band', bandsEl), melt: mk('hpg-melt', bandsEl), amt: 0, left: 0, w: 0, seen: 0 }; bandSlots.set(key, s); }
    return s;
  }
  function rowSlot(i) {
    let r = rowSlots[i];
    if (!r) { const el = mk('hpg-t', rowsEl); r = rowSlots[i] = { el, ic: mk('hpg-ic', el, 'span'), fill: mk('hpg-fill', mk('hpg-tr', el), 'i'), key: '', k: 0, fireT: 0 }; }
    return r;
  }
  function markSlot(i) { return markSlots[i] || (markSlots[i] = { el: mk('hpg-mk', marksEl) }); }

  function hideAll() {
    for (const s of bandSlots.values()) { sStyle(s.el, 'width', '0%'); sStyle(s.melt, 'display', 'none'); }
    for (const r of rowSlots) sStyle(r.el, 'display', 'none');
    for (const m of markSlots) sStyle(m.el, 'display', 'none');
    shown = false;
  }

  HG.update = function (dt) {
    const P = G.player;
    const list = P && P.buffs && G.game.run && !P.dead ? HG.collect() : null;
    if (!list || !list.length) { if (shown) hideAll(); lastHp = P ? P.hp : -1; return; }
    if (!ensure()) return;
    shown = true;
    const mx = P.stats.maxHp, hpk = Math.max(0, Math.min(1, P.hp / mx)), hm = Math.max(0, 1 + (P.stats.healMul || 0));
    const rose = lastHp >= 0 ? P.hp - lastHp : 0; lastHp = P.hp;
    const bands = [], times = [], marks = [];
    for (const g of list) (g.kind === 'band' ? bands : g.kind === 'time' ? times : marks).push(g);

    // ---- (a) bands: one after another from the end of the fill, the declared order first ----
    bands.sort((a, b) => (a.ord || 0) - (b.ord || 0));
    let at = hpk;
    const stamp = (HG._stamp = (HG._stamp || 0) + 1);
    for (const g of bands) {
      const s = bandSlot(g.key), amt = Math.max(0, g.amt || 0) * hm;
      const w = Math.max(0, Math.min(amt / mx, 1 - at));
      // fired: what was promised went into the bar this frame - the old band stays a moment where it was, lit, and fades into the fill
      if (s.amt - amt > Math.max(0.5, s.amt * 0.5) && rose > (s.amt - amt) * 0.25 && s.w > 0.001) fire(s);
      s.amt = amt; s.seen = stamp; s.left = at; s.w = w;
      sStyle(s.el, 'left', (at * 100).toFixed(2) + '%'); sStyle(s.el, 'width', (w * 100).toFixed(2) + '%');
      sClass(s.el, 'hot', g.tone === 'hot');
      if (s.el._t !== g.name) { s.el._t = g.name; s.el.title = g.name || ''; }
      at += w;
    }
    for (const s of bandSlots.values()) if (s.seen !== stamp) {
      if (s.amt > 0.5 && rose > s.amt * 0.25 && s.w > 0.001) fire(s);
      s.amt = 0; s.w = 0; sStyle(s.el, 'width', '0%');
    }

    // ---- (b) time gauges: in the order declared, at most three ----
    for (let i = 0; i < MAX_ROWS; i++) {
      const g = times[i], r = g || rowSlots[i] ? rowSlot(i) : null;
      if (!r) continue;
      if (!g) { sStyle(r.el, 'display', 'none'); r.key = ''; continue; }
      sStyle(r.el, 'display', '');
      const k = g.max > 0 ? Math.max(0, Math.min(1, 1 - (g.left || 0) / g.max)) : 1;
      if (r.key === g.key && r.k > 0.8 && k < 0.2 && !g.idle) r.fireT = 0.45; // (came round: a short flash)
      r.key = g.key; r.k = k; r.fireT = Math.max(0, r.fireT - dt);
      if (r.ic._t !== g.icon) { r.ic._t = g.icon; r.ic.textContent = g.icon || ''; }
      if (r.el._t !== g.name) { r.el._t = g.name; r.el.title = g.name || ''; }
      sStyle(r.fill, 'width', (k * 100).toFixed(1) + '%');
      sClass(r.el, 'idle', g.idle); sClass(r.el, 'on', g.on && !g.idle);
      sClass(r.el, 'soon', !g.idle && !g.on && g.max > 0 && g.left < Math.min(1.5, g.max * 0.3));
      sClass(r.el, 'fire', r.fireT > 0);
      sClass(r.el, 'os', g.tone === 'os');
    }

    // ---- (c) marks: one notch for the same place; lit if any there works now, dim only if all there are spent ----
    marks.sort((a, b) => a.at - b.at);
    let n = 0;
    for (let i = 0; i < marks.length;) {
      const a = marks[i]; let ready = false, on = false, curse = true, names = [];
      let j = i;
      for (; j < marks.length && marks[j].at - a.at < 0.004; j++) {
        const m = marks[j], r = m.ready !== false;
        ready = ready || r; curse = curse && m.tone === 'curse';
        if (r && (m.side === 'above' ? hpk >= m.at : hpk < m.at)) on = true;
        names.push((m.icon || '') + (m.name || ''));
      }
      i = j;
      const s = markSlot(n++), el = s.el, nm = names.join(' / ');
      sStyle(el, 'display', ''); sStyle(el, 'left', (Math.max(0, Math.min(1, a.at)) * 100).toFixed(2) + '%');
      sClass(el, 'wait', !ready); sClass(el, 'on', on); sClass(el, 'curse', curse);
      if (el._t !== nm) { el._t = nm; el.title = nm; }
    }
    for (let i = n; i < markSlots.length; i++) sStyle(markSlots[i].el, 'display', 'none');
  };
  HG.fired = 0; // (how many times a band has gone into the bar: for the tests)
  function fire(s) {
    const m = s.melt; HG.fired++;
    sStyle(m, 'display', 'block'); sStyle(m, 'left', (s.left * 100).toFixed(2) + '%'); sStyle(m, 'width', (s.w * 100).toFixed(2) + '%');
    m.classList.remove('go'); void m.offsetWidth; m.classList.add('go');
    clearTimeout(s.meltT); s.meltT = setTimeout(() => sStyle(m, 'display', 'none'), 600);
  }
  // (leaving a run: nothing is left standing on the bar)
  HG.clear = function () { if (host) hideAll(); lastHp = -1; };
})();
