'use strict';
// Co-op: a team-mate's equipment, seen from the hall's list of the room (#coop-hall) and from the pause menu, in the hall or in a run.
// The one asked is the source: its own page says what it carries now (ids and numbers only), and the asker draws the cards from its
// own data (js/data_*.js), in the status sheet's own look (#status-overlay: its panels, weapon and skill cards, the armour rows).
//   on the wire: the asker -> the host { t: 'bq', to: id asked, q: n }; the host answers for itself, or passes it on as { t: 'bq', fr: asker, q }.
//   The one asked -> the host { t: 'ba', to: asker, q, d }; the host keeps it (to: 0) or passes it on with i: the one who answered.
//   d = { k: class, w: [[gun, [att ...], element]], m: [melee, core], a: [[armour, [[ench, value, element]], durability, broken] or 0 a part],
//         s: [[skill, level, mastery] or 0 a slot (the first: the ultimate)], pk: [perk] }
// What comes back is checked against this page's own data, piece by piece: an id not known here is left out, a message of another shape
// does nothing. No answer in 4 s (gone, an older page): said so on the screen, which closes as it always does.
// The game is not held while it is open in a shared run (core.js runs the world while a screen is up).
(function () {
  const K = G.Coop, U = G.U, esc = U.esc;
  const GM = () => G.game, LB = () => G.Lobby;
  const IN = (K.Inspect = {});
  const WAIT = 4000;
  const R = (r) => G.ui.R(r);
  const snd = (k) => { try { G.sfx.ui(k); } catch (e) { /* no sound now */ } };
  const num = (v, lo, hi) => { const n = +v; return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo; };
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n || 40) : '');
  const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
  const left = (v) => (typeof v === 'number' ? Math.min(1, Math.max(0, v / 100)) : 1);   // (a weapon's wear, in %: durability.js)
  const wear = (w) => { const o = { id: w.def.id, dur: w.dur }, n = G.weapons.durInfo(o); return G.Dur.wears(o) ? `<div class="cat" style="color:${n.col}">${n.text}</div>${G.weapons.durLine(o)}` : ''; };

  // ---------------- what this page carries now ----------------
  IN.snap = function () {
    const P = G.player, A = G.abilities, core = (x) => (x && x.atts && x.atts.core) || '';
    const d = { k: P.cls || '', w: [], m: 0, a: [], s: [], pk: (P.perks || []).slice(0, 12) };
    for (const w of P.weapons || []) if (w && w.def) d.w.push([w.id, Object.keys(G.ATT_SLOTS).map((sl) => (w.atts && w.atts[sl]) || '').filter(Boolean), w.el || '', G.armRar(w) || '', G.weapons.durInfo(w).pct]);
    if (P.melee && P.melee.def) d.m = [P.melee.id, core(P.melee), G.armRar(P.melee) || '', G.weapons.durInfo(P.melee).pct];
    for (const S of G.ARMOR_SLOTS) {
      const it = P.equip && P.equip[S.id];
      d.a.push(it && G.ARMOR_BY_ID[it.id] ? [it.id, (it.ench || []).map((e) => [e.id, e.v, e.el || '']), Math.round(G.Inv.durOf(it)), it.broken ? 1 : 0, it.main ? [it.main.id, it.main.el || ''] : 0] : 0);
    }
    for (const s of P.skills || []) d.s.push(s && s.def ? [s.id, s.lv | 0, A.mastery ? A.mastery(s) | 0 : 0] : 0);
    return d;
  };
  // what came from another page, kept only in the parts this page knows (null: nothing of the shape)
  IN.take = function (d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
    const o = { k: G.Classes.BY[d.k] ? d.k : '', w: [], m: null, a: [], s: [], pk: [] };
    for (const x of arr(d.w, 8)) {
      if (!Array.isArray(x) || !G.WEAPON_BY_ID[x[0]]) continue;
      const atts = {};
      for (const id of arr(x[1], 8)) { const a = G.ATT_BY_ID[id]; if (a && G.ATT_SLOTS[a.slot] && !atts[a.slot]) atts[a.slot] = id; }
      o.w.push({ def: G.armAt(G.WEAPON_BY_ID[x[0]], str(x[3], 12)), atts, el: G.Elem && G.Elem.BY[x[2]] ? x[2] : '', dur: left(x[4]) });
    }
    if (Array.isArray(d.m) && G.MELEE_BY_ID[d.m[0]]) { const c = G.ATT_BY_ID[d.m[1]]; o.m = { def: G.armAt(G.MELEE_BY_ID[d.m[0]], str(d.m[2], 12)), core: c && c.slot === 'core' ? c : null, dur: left(d.m[3]) }; }
    const pa = arr(d.a, G.ARMOR_SLOTS.length);
    G.ARMOR_SLOTS.forEach((S, i) => {
      const x = pa[i], def = Array.isArray(x) && G.ARMOR_BY_ID[x[0]];
      if (!def || def.slot !== S.id) { o.a.push(null); return; }
      const ench = arr(x[1], 6).filter((e) => Array.isArray(e) && G.ENCHANT_BY_ID[e[0]]).map((e) => ({ id: e[0], v: Math.round(num(e[1], -999, 999) * 10) / 10, el: G.Elem && G.Elem.BY[e[2]] ? e[2] : undefined }));
      const mx = Array.isArray(x[4]) && G.ARMOR_MAIN_BY_ID[x[4][0]], main = mx && mx.slots.includes(S.id) ? { id: mx.id, el: mx.perEl ? (G.Elem && G.Elem.BY[x[4][1]] ? x[4][1] : 'fire') : undefined } : undefined;
      o.a.push({ id: def.id, main, ench, dur: num(x[2], 0, 99999), broken: !!x[3] });
    });
    arr(d.s, 6).forEach((x, i) => {
      const def = Array.isArray(x) && G.SKILL_BY_ID[x[0]];
      o.s.push(def ? { i, def, lv: num(x[1] | 0, 0, G.abilities.MAXLV || 14), m: num(x[2] | 0, 0, 9) } : null);
    });
    o.pk = arr(d.pk, 12).filter((id) => typeof id === 'string' && G.Classes.PERK && G.Classes.PERK[id]);
    return o;
  };

  // ---------------- the wire ----------------
  let qn = 0, want = null; // want: { q, id, t: timer, fin(data | null) }
  const answer = () => { try { return IN.snap(); } catch (e) { console.error(e); return null; } };
  IN.ask = function (id, fin) {
    if (want) { clearTimeout(want.t); want = null; }
    const q = ++qn;
    want = { q, id, fin, t: setTimeout(() => { if (want && want.q === q) { want = null; fin(null); } }, WAIT) };
    if (!K.net) return;
    if (K.role === 'host') K.send({ t: 'bq', fr: 0, q }, id);
    else K.send({ t: 'bq', to: id, q });
  };
  const got = (m, from) => {
    if (!want || m.q !== want.q || from !== want.id) return;
    const w = want; want = null; clearTimeout(w.t);
    w.fin(IN.take(m.d));
  };
  function install() {
    K.handlers.bq = function (m, from) {
      if (!m || typeof m.q !== 'number') return;
      if (K.role === 'host') {
        // (a guest asks: this page's own, or passed on to the one asked)
        if (m.to === 0 || m.to === undefined) { if (!IN.mute) K.send({ t: 'ba', i: 0, q: m.q, d: answer() }, from); return; }
        if (K.players.has(m.to) && m.to !== from) K.send({ t: 'bq', fr: from, q: m.q }, m.to);
        return;
      }
      if (IN.mute) return; // (a test's page that does not answer: an older page, one gone quiet)
      K.send({ t: 'ba', to: typeof m.fr === 'number' ? m.fr : 0, q: m.q, d: answer() });
    };
    K.handlers.ba = function (m, from) {
      if (!m || typeof m.q !== 'number') return;
      if (K.role === 'host') {
        if (m.to && K.players.has(m.to)) { K.send({ t: 'ba', i: from, q: m.q, d: m.d }, m.to); return; }
        got(m, from);
        return;
      }
      got(m, typeof m.i === 'number' ? m.i : 0);
    };
  }

  // ---------------- the cards (the status sheet's own markup, statusui.js / forge.js) ----------------
  const panel = (en, jp, body, cls) => `<section class="sp ${cls || ''}"><header><span class="en">${en}</span><span class="jp">${jp}</span></header><div class="sp-b">${body}</div></section>`;
  const SU = () => G.StatusUI;
  function gunCard(w) {
    const d = w.def, trait = G.traitInfo ? G.traitInfo(d) : null, el = G.Elem.wEl(w); // (the trait told with this gun's own numbers)
    const atts = G.attSlots(w).map((sl) => { const a = w.atts[sl] && G.ATT_BY_ID[w.atts[sl]]; return a ? `<span class="att on">${a.icon}<em>${esc(a.name)}</em></span>` : `<span class="att" title="${G.ATT_SLOTS[sl].name}">${G.ATT_SLOTS[sl].icon}</span>`; }).join('');
    const on = Object.keys(G.ATT_SLOTS).map((sl) => w.atts[sl] && G.ATT_BY_ID[w.atts[sl]]).filter(Boolean);
    return `<div class="wc" style="--rc:${R(d.rarity)}">
      <div class="wc-top"><div class="wc-pv">${SU().preview('gun', d, w.atts)}</div>
        <div class="wc-info"><div class="nm">${esc(d.name)}</div><div class="cat">${esc(d.cat || '')}・${G.RARITY[d.rarity].name}</div>
          ${trait ? `<div class="tr">${trait.icon} ${esc(trait.name)}</div>` : ''}${el ? `<div class="tr" style="color:${G.Elem.BY[el].col}">${G.Elem.BY[el].icon} ${G.Elem.BY[el].name}属性</div>` : ''}${wear(w)}</div></div>
      <div class="wc-att">${atts}</div>${trait ? `<div class="wc-attd"><div><span>${trait.icon} ${esc(trait.name)}</span>${esc(trait.desc)}</div></div>` : ''}${G.armPoints(d).length ? `<div class="wc-attd"><div>${G.armPoints(d).map((p) => `${p.i} ${esc(p.t)}`).join('<br>')}</div></div>` : ''}${on.length ? `<div class="wc-attd">${on.map((a) => `<div><span>${a.icon} ${esc(a.name)}</span>${esc(a.desc || '')}</div>`).join('')}</div>` : ''}</div>`;
  }
  function meleeCard(m) {
    const d = m.def, L = m.core && G.Elem.BY[m.core.mods && m.core.mods.el];
    const fx = G.weapons.meleeFx ? G.weapons.meleeFx(d) : d.traitDesc ? ['✦ ' + d.traitDesc] : [];
    return `<div class="wc" style="--rc:${R(d.rarity)}">
      <div class="wc-top"><div class="wc-pv">${SU().preview('melee', d)}</div>
        <div class="wc-info"><div class="nm">${esc(d.name)}</div><div class="cat">${esc(d.cat || '')}・${G.RARITY[d.rarity].name}</div>
          ${fx.map((x) => `<div class="tr">${esc(x)}</div>`).join('')}${L ? `<div class="tr" style="color:${L.col}">${m.core.icon} ${esc(m.core.name)}（${L.name}属性）</div>` : ''}${wear(m)}</div></div>
      ${d.desc ? `<div class="wc-attd"><div><span>🗡️ 特徴</span>${esc(d.desc)}</div></div>` : ''}</div>`;
  }
  const lvHTML = (s) => (s.m ? `<span class="lv-m"><i class="sdw">Lv${s.lv + 1}</i><i class="sdb">+${s.m}</i></span>` : `<span class="sdw">Lv${s.lv + 1}</span>`);
  function skillCard(s) {
    const d = s.def, ult = !!d.ult;
    return `<div class="sc ${ult ? 'ult' : ''}" style="--rc:${R(d.rarity)}">
      <div class="sc-h"><span class="ic">${d.icon}${G.Elem.badge(d)}</span><span class="nm">${esc(d.name)}${ult ? '' : `<b class="lv">${lvHTML(s)}</b>`}${ult ? '<em class="tag">アルティメット</em>' : ''}</span></div>
      <div class="sc-d">${esc(d.desc || '')}</div></div>`;
  }
  // the armour: forge.js's own panel, drawn for the pieces this one wears; then each piece's enchantments, in its rows' look
  function armorBody(pieces) {
    const eq = {}; G.ARMOR_SLOTS.forEach((S, i) => { if (pieces[i]) eq[S.id] = pieces[i]; });
    let h = '';
    if (G.Forge && G.Forge.statusBody) {
      const real = G.player;
      try { G.player = { equip: eq }; h = G.Forge.statusBody(); } catch (e) { console.error(e); h = ''; } finally { G.player = real; }
    }
    const per = G.ARMOR_SLOTS.map((S, i) => {
      const it = pieces[i], d = it && G.ARMOR_BY_ID[it.id]; if (!d) return '';
      return `<div class="fga-cat"><b>${S.name}</b><span><i style="color:${R(d.rarity)}">${G.RARITY[d.rarity].name}</i>${it.ench.length ? it.ench.map((e) => `<i>${esc(G.enchantText(e))}</i>`).join('') : '<i>エンチャントなし</i>'}</span></div>`;
    }).join('');
    return h + (per ? `<div class="fga-h">部位ごとのエンチャント</div>${per}` : '');
  }
  IN.html = function (name, o) {
    const C = G.Classes, cl = o.k ? C.of(o.k) : null;
    const head = `<div class="sh"><div class="sh-t">EQUIPMENT<span>${esc(name)} の装備</span></div><div class="sh-c"><span>👤 <b>${esc(name)}</b></span>${cl ? `<span>${cl.icon} <b>${esc(cl.name)}</b></span>` : ''}${GM().run && !GM().run.lobby && GM().area > 0 ? `<span>エリア <b>${GM().area}</b></span>` : '<span>降下口</span>'}</div></div>`;
    const guns = o.w.map(gunCard).join('') + (o.m ? meleeCard(o.m) : '');
    const skills = o.s.filter((s) => s && !s.def.ult), ult = o.s.find((s) => s && s.def.ult);
    const clsP = cl && cl.pas ? panel('CLASS', `${cl.icon} ${esc(cl.name)}`, `<div style="--cc:${cl.col}">${C.pasHTML(cl)}${C.perksHTML(cl, o.pk.filter((id) => C.PERK[id].cls === cl.id))}</div>`) : '';
    const col1 = panel('LOADOUT', '武器', guns || '<div class="none">武器なし</div>');
    const col2 = panel('ABILITIES', 'スキル', skills.map(skillCard).join('') || '<div class="none">スキルなし</div>') + panel('ULTIMATE', 'アルティメット', ult ? skillCard(ult) : '<div class="none">なし</div>');
    const col3 = panel('ARMOR', '防具', armorBody(o.a)) + clsP;
    return `<div class="sw insp">${head}<div class="scols"><div class="col">${col1}</div><div class="col">${col2}</div><div class="col">${col3}</div></div></div>`;
  }

  // ---------------- the screen ----------------
  const CSS = `
  #insp-close{position:fixed;right:4vw;bottom:4vh;z-index:30;min-width:120px}
  #status-overlay .insp-wait{padding:18vh 0;text-align:center;font-size:1.2em;color:#cdbf9f;letter-spacing:.06em}
  #status-overlay .insp-wait.bad{color:#f0a084}
  #coop-hall .hl-p:not(.me):not(.empty){pointer-events:auto;cursor:pointer}
  #coop-hall .hl-p:not(.me):not(.empty):hover{box-shadow:inset 0 0 0 1px rgba(236,212,154,.55)}
  /* (but not while anything is up over the hall: the panel stands above the screens and the bag, and its lines took the presses meant
     for the buttons under them). By name, not by a *: with one every element of the page - 5000 - was styled again whenever a screen or the
     bag was opened or closed, 60 to 120 ms each time, alone too */
  html.scr-up #coop-hall :is(.hl-p,button),body:is(.inv-open,.inv-ghost) #coop-hall :is(.hl-p,button){pointer-events:none!important}
  .insp-pz{margin-top:10px;display:flex;flex-direction:column;gap:6px}
  .insp-pz .insp-h{font-size:11px;letter-spacing:.12em;color:var(--dim)}
  html.insp-on :is(#coop-hall,#coop-hud,#coop-chat,#coop-quick,#coop-marks,#coop-gate,#coop-rv,#coop-spec){visibility:hidden!important}
  html.m #insp-close{min-height:54px;min-width:150px;font-size:20px;right:3vw;bottom:3vh}
  html.m .insp-pz .btn{min-height:46px}
  `;
  let openFor = null, back0 = null, onKey = null, hold = null;
  IN.isOpen = () => !!openFor;
  const ov = () => G.ui.el.statusOv;
  function paint(html) {
    if (K.NuMate) { if (openFor) paintNu(html); return; }
    const o = ov(); if (!o || !openFor) return;
    const first = !o.querySelector('#insp-close');
    G.ui.put(o, html + '<button class="btn" id="insp-close">↩ 閉じる</button>'); // (the answer put over the wait in place)
    if (first) o.scrollTop = 0;
    o.querySelector('#insp-close').onclick = () => { snd('click'); IN.close(); };
    if (G.StatusUI) G.StatusUI.mount(o);
  }
  // (the PC's own look: a screen of its own in place of the empty one, the others of the room to go over to, js/coop/numate.js)
  function paintNu(html) {
    hold = G.ui.screen(html, 'nu-scr dim insp-hold'); K.NuMate.mount(hold);
    hold.querySelector('#insp-close').onclick = () => { snd('click'); IN.close(); };
    for (const b of hold.querySelectorAll('[data-mate]')) b.onclick = () => { if (+b.dataset.mate === openFor.id) return; const k = back0; IN.open(+b.dataset.mate, k); };
  }
  const waitHTML = (name, t, bad) => K.NuMate ? K.NuMate.html(openFor.id, name, null, t, bad) : `<div class="sw insp"><div class="sh"><div class="sh-t">EQUIPMENT<span>${esc(name)} の装備</span></div></div><div class="insp-wait${bad ? ' bad' : ''}">${t}</div></div>`;
  // id: the team-mate's number in the room; back: what the screen goes back to when closed (the pause menu), or nothing (the game / the hall)
  IN.open = function (id, back) {
    const rp = K.players.get(id); if (!rp || id === K.id) return false;
    if (openFor) IN.close(true);
    const g = GM(), nu = !!K.NuMate;
    if (g.state === 'playing' || g.state === 'paused') { g.state = 'modal'; G.input.exitLock(); }
    back0 = back || null; openFor = { id, name: rp.name };
    G.ui.clearScreen();
    // (a screen of nothing, under the sheet: a shared run sees a screen up and leaves the game's state be, core.js unstick)
    if (!nu) { hold = G.ui.screen('', 'insp-hold'); hold.style.pointerEvents = 'none'; G.ui.statusOverlay(true, true); }
    document.documentElement.classList.add('insp-on');
    paint(waitHTML(rp.name, '確認中…'));
    onKey = (e) => { if (!openFor) return; if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { snd('back'); g.escCloseT = performance.now(); IN.close(); } } else if (nu && G.BIND.status.includes(e.code) && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); snd('back'); back0 = null; IN.close(); } }; // (escCloseT: no pause menu at the pointer that Esc lets go, js/hallui.js)
    window.addEventListener('keydown', onKey, true);
    snd('open');
    const me = openFor;
    IN.ask(id, (o) => {
      if (openFor !== me) return;
      IN.last = o;
      if (!o) { paint(waitHTML(me.name, '装備を見られなかった', true)); return; }
      try { paint(nu ? K.NuMate.html(me.id, me.name, o) : IN.html(me.name, o)); } catch (e) { console.error(e); paint(waitHTML(me.name, '装備を見られなかった', true)); }
    });
    return true;
  };
  IN.close = function (quiet) {
    if (!openFor) return;
    openFor = null; if (want) { clearTimeout(want.t); want = null; }
    document.documentElement.classList.remove('insp-on');
    if (onKey) { window.removeEventListener('keydown', onKey, true); onKey = null; }
    if (!K.NuMate) G.ui.statusOverlay(false);
    const o = K.NuMate ? null : ov(); if (o && !o._parked) o.innerHTML = '';
    if (hold && hold.isConnected) G.ui.clearScreen();
    hold = null;
    if (quiet) return;
    if (back0) { const b = back0; back0 = null; b(); return; }
    const L = LB(); if (L && L.active) L.closeUI(); else if (GM().state === 'modal') GM().resume();
  };

  // ---------------- where it is opened from ----------------
  const others = () => [...K.players.values()].filter((rp) => rp.id !== K.id);
  // the pause menu: a button for each team-mate (in the hall and in a run)
  function wrapPause() {
    const pz = G.ui.pause;
    G.ui.pause = function () {
      const r = pz.apply(this, arguments);
      try {
        if (!(K.inRoom && K.inRoom()) && !K.live) return r;
        const os = others(); if (!os.length) return r;
        const col = document.querySelector('#screens .panel .col'); if (!col || document.getElementById('insp-pz')) return r;
        const d = document.createElement('div'); d.className = 'insp-pz'; d.id = 'insp-pz';
        d.innerHTML = '<div class="insp-h">仲間の装備</div>' + os.map((rp) => `<button class="btn" data-insp="${rp.id}">👤 ${esc(rp.name)} の装備を見る</button>`).join('');
        col.appendChild(d);
        d.querySelectorAll('[data-insp]').forEach((b) => { b.onclick = () => { snd('open'); IN.open(+b.dataset.insp, () => G.ui.pause()); }; });
      } catch (e) { console.error(e); }
      return r;
    };
  }
  // the hall's list of the room: a team-mate's line opens it (the lines are drawn in the room's order, hall.js paint)
  function wireHall(el) {
    el.addEventListener('click', (e) => {
      const row = e.target.closest && e.target.closest('.hl-p'); if (!row || row.classList.contains('me') || row.classList.contains('empty')) return;
      const rows = [...el.querySelectorAll('.hl-p:not(.empty)')], i = rows.indexOf(row), rp = [...K.players.values()][i];
      if (!rp || rp.id === K.id) return;
      e.stopPropagation(); snd('open'); IN.open(rp.id);
    });
  }

  // ---------------- installed once the rest of js/coop is up (core.js start: its own wraps of the pause menu come first) ----------------
  const ready = () => K.Friends && K.hudEl && document.getElementById('coop-hall') && G.ui && G.ui.el && G.ui.el.statusOv;
  const boot = () => {
    if (!ready()) { setTimeout(boot, 200); return; }
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    install(); wrapPause(); wireHall(document.getElementById('coop-hall'));
    // (the next area comes while it is open - the host moved the run on: it is shut, the HUD shown again; the area's own start puts the play back)
    const ea = GM().enterArea; GM().enterArea = function () { if (openFor) IN.close(true); return ea.apply(this, arguments); };
  };
  boot();
})();
