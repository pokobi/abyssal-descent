'use strict';
// Co-op: the one you watch while you are out of it (down in a run, or waiting for your turn in a fight between players): what they have and how
// they stand, in one panel at the foot of the screen, in the place of your own health, skills and weapon, which say nothing then.
//   on the wire: { t: 'spv', i, s: [[skill, level, mastery, wait left, whole wait, charges, most charges, 1 ready / 2 its key again] or 0 a slot
//   (the first: the ultimate)], w: [[gun, rarity, element]], m: [melee, rarity, element] or 0, c: the gun in hand (-1 the melee), a: [rounds
//   (-1 without end), most], r: how far a reload is (0 to 1), h: a heat gun's heat or -1, o: overshield, p: [pile driver left, whole, level],
//   g: [grapple left, whole], f: [flask left, most], b: [grenade, how many (-1 without end)], e: [[icon, name, seconds, colour]] what is on
//   them, x: [[icon, seconds]] what they have taken or called up }
// Said four times a second, and only while somebody of the room is down or watching. At the other end only the parts that page knows are kept;
// the waits run on between two words of it.
(function () {
  const K = G.Coop, U = G.U, esc = U.esc;
  const WT = (K.Watch = {});
  const now = () => performance.now(), r1 = (v) => Math.round((+v || 0) * 10) / 10, arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []), str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const num = (v, lo, hi) => { const n = +v; return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo; };
  const R = (r) => G.ui.R(r);

  // ---------------- what this page says of itself
  WT.out = function () {
    const P = G.player, A = G.abilities, W = G.weapons, SC = G.SkillCast, st = P.stats, w = P.weapon, ws = W.curStats, F = G.Flask, gid = P.grenadeSel, gn = gid ? A.grenHave(gid) : 0;
    const sk = (s) => (s && s.def ? [s.id, A.dispLv(s.lv), A.mastery(s) | 0, r1(s.cd), r1(s.maxCd), s.charges | 0, s.maxCharges | 0, SC && SC.ending(s) ? 2 : A.ready(s) ? 1 : 0] : 0);
    const arm = (o) => [o.id, G.armRar(o) || '', (G.Elem && G.Elem.tagOf(o)) || ''], guns = (P.weapons || []).filter((o) => o && o.def);
    return {
      t: 'spv', i: K.id, s: (P.skills || []).map(sk), w: guns.map(arm), m: P.melee && P.melee.def ? arm(P.melee) : 0, c: P.meleeMode || !w ? -1 : guns.indexOf(w),
      a: w && ws ? [st.infAmmo > 0 ? -1 : w.mag | 0, ws.mag | 0] : 0, r: w && w.reloading && w.reloadDur > 0 ? Math.round((1 - w.reloadT / w.reloadDur) * 100) / 100 : 0, h: w && ws && ws.heat ? Math.round((w.heat || 0) * 100) : -1,
      o: P.os > 0.5 ? r1(P.os) : 0, p: [P.pileFree ? 0 : r1(P.pileCd), r1(P.pileCdMax()), P.pileLevel() + 1], g: [r1(P.grappleCd), r1(G.grappleCdOf(st))], f: F ? [F.count(), F.max()] : 0, b: gn ? [gid, gn === Infinity ? -1 : gn] : 0,
      e: ((G.PStatus && G.PStatus.now) || []).slice(0, 6).map((q) => [q.icon, q.name, r1(q.t), q.col]),
      x: [...P.temps].filter(([id, q]) => q.icon && q.t < 999 && !id.startsWith('regen_')).slice(0, 6).map(([, q]) => [q.icon, Math.ceil(q.t)]),
    };
  };
  // what came from another page, kept only in the parts this page knows
  WT.take = function (m) {
    const arm = (by) => (x) => (Array.isArray(x) && by[x[0]] ? { d: G.armAt(by[x[0]], str(x[1], 12)), el: G.Elem && G.Elem.BY[x[2]] ? x[2] : '' } : null);
    const two = (v, hi) => (Array.isArray(v) ? [num(v[0], 0, hi), num(v[1], 0, hi)] : null), gren = Array.isArray(m.b) && G.ITEM_BY_ID[m.b[0]];
    return {
      s: arr(m.s, 6).map((x) => { const d = Array.isArray(x) && G.SKILL_BY_ID[x[0]]; return d ? { d, lv: num(x[1], 1, 99) | 0, m: num(x[2], 0, 99) | 0, cd: num(x[3], 0, 999), mx: num(x[4], 0, 999), n: num(x[5], 0, 99) | 0, of: num(x[6], 0, 99) | 0, k: num(x[7], 0, 2) | 0 } : null; }),
      w: arr(m.w, 6).map(arm(G.WEAPON_BY_ID)), m: arm(G.MELEE_BY_ID)(m.m), c: num(m.c, -1, 5) | 0, a: Array.isArray(m.a) ? [num(m.a[0], -1, 9999) | 0, num(m.a[1], 0, 9999) | 0] : null, r: num(m.r, 0, 1), h: num(m.h, -1, 100), o: num(m.o, 0, 1e6),
      p: Array.isArray(m.p) ? [num(m.p[0], 0, 999), num(m.p[1], 0, 999), num(m.p[2], 1, 99) | 0] : null, g: two(m.g, 999), f: two(m.f, 99), b: gren ? [gren, num(m.b[1], -1, 999) | 0] : null,
      e: arr(m.e, 6).filter(Array.isArray).map((x) => [str(x[0], 8), str(x[1], 12), num(x[2], 0, 999), /^#[0-9a-f]{3,6}$/i.test(x[3]) ? x[3] : '#ff9a80']), x: arr(m.x, 6).filter(Array.isArray).map((x) => [str(x[0], 8), num(x[1], 0, 999)]),
    };
  };
  K.handlers.spv = function (m, from) {
    if (K.role === 'host') { if (from) m.i = from; K.relay(m, from); }
    const rp = K.players.get(m.i); if (!rp || m.i === K.id) return;
    rp.view = WT.take(m); rp.viewT = now();
  };
  // (somebody of the room out of it: down, or the one whose turn it is not - versus.js has them down as well)
  const looked = () => { for (const rp of K.players.values()) if (rp.id !== K.id && rp.dead && !rp.gone && K.samePlace(rp)) return true; return false; };
  K.installWatch = function () {
    if (WT.inst) return; WT.inst = 1;
    const on0 = K.onNet; let t = 0;
    K.onNet = function (dt) {
      if (on0) on0.apply(this, arguments);
      t -= dt || 0.05; if (t > 0) return; t = 0.25;
      const P = G.player; if (K.live && P.skills && !P.dead && looked()) K.send(WT.out());
    };
  };

  // ---------------- the panel
  const CSS = `
  #coop-watch{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);zoom:var(--hz,1);display:none;flex-direction:column;gap:9px;width:max-content;min-width:430px;max-width:min(620px,calc(100vw - 40px));box-sizing:border-box;padding:10px 16px 11px;
    background:var(--panel);border:1px solid var(--line);border-radius:3px;font:600 13px 'Noto Sans JP',sans-serif;color:var(--text);text-shadow:0 1px 2px #000;pointer-events:none}
  html.watching :is(#hud-bl,#hud-br,#hud-bc){visibility:hidden!important}
  #coop-watch .wt-h{display:flex;align-items:baseline;gap:8px;white-space:nowrap}
  #coop-watch .wt-nm{font-size:16px;font-weight:700;color:var(--pc,#ffd27a);max-width:240px;overflow:hidden;text-overflow:ellipsis}
  #coop-watch .wt-cl{font-size:12px;color:var(--dim)}
  #coop-watch .wt-hn{margin-left:auto;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums}
  #coop-watch .wt-hn small{font-size:12px;font-weight:600;color:var(--dim)}#coop-watch .wt-hn u{text-decoration:none;color:#a8d4f4;margin-left:7px}
  #coop-watch .wt-hp{position:relative;height:13px;margin-top:-4px;background:rgba(0,0,0,.6);border:1px solid rgba(201,164,92,.32);border-radius:2px;overflow:hidden}
  #coop-watch .wt-hf{position:absolute;inset:0;transform-origin:0 50%;background:linear-gradient(180deg,#e8483a,#a3241c)}
  #coop-watch .wt-of{position:absolute;left:0;right:0;top:0;height:4px;transform-origin:0 50%;background:linear-gradient(90deg,#6aa8d8,#cfe8ff)}
  #coop-watch .wt-row{display:flex;align-items:flex-start;justify-content:center;gap:6px}
  #coop-watch .wt-s{width:66px;display:flex;flex-direction:column;align-items:center;gap:4px}
  #coop-watch .wt-s.sm{width:46px}
  #coop-watch .wt-n{max-width:100%;font-size:11px;font-weight:600;line-height:1.25;color:#d8c8a4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #coop-watch .ab{width:52px;height:52px;font-size:26px;border-radius:3px}
  #coop-watch .ab.ult{border-color:#ffd070}
  #coop-watch .ab.small{width:44px;height:44px;margin-top:8px;font-size:21px}
  #coop-watch .wt-sep{flex:none;width:1px;height:42px;margin:5px 3px 0;background:rgba(241,215,155,.25)}
  #coop-watch .wt-w{display:flex;align-items:center;gap:6px;white-space:nowrap}
  #coop-watch .wt-g{display:flex;align-items:center;gap:5px;padding:3px 9px;font-size:12px;color:var(--dim);border:1px solid rgba(255,255,255,.1);border-radius:2px;min-width:0}
  #coop-watch .wt-g span{overflow:hidden;text-overflow:ellipsis;max-width:130px}
  #coop-watch .wt-g.on{font-size:14px;color:var(--rc,var(--text));border-color:var(--gold)}
  #coop-watch .wt-am{position:relative;margin-left:auto;padding:0 2px 4px;font-size:19px;font-weight:700;font-variant-numeric:tabular-nums}
  #coop-watch .wt-am small{font-size:12px;font-weight:600;color:var(--dim)}#coop-watch .wt-am.low{color:#ff8a70}
  #coop-watch .wt-rl{position:absolute;left:0;right:0;bottom:0;height:3px;transform-origin:0 50%;background:var(--gold2)}
  #coop-watch .wt-fx{position:absolute;left:0;right:0;bottom:100%;display:flex;justify-content:center;flex-wrap:wrap;gap:5px;padding-bottom:6px}
  #coop-watch .wt-fx span{padding:2px 9px;font-size:13px;background:var(--panel);border:1px solid var(--c,rgba(201,164,92,.4));border-radius:2px;color:var(--c,#e8d6b0);white-space:nowrap;font-variant-numeric:tabular-nums}
  html.m #coop-watch{zoom:.68;bottom:calc(var(--pu,1px)*14);min-width:380px;padding:8px 12px 9px;gap:7px}
  `;
  let box = null, key = '', el = {}, was = {}, on = false;
  function make() {
    if (box) return box;
    const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
    box = document.createElement('div'); box.id = 'coop-watch'; G.ui.el.hud.appendChild(box); return box;
  }
  const badge = (e) => (e ? G.Elem.badge(e) : '');
  const tile = (cls, ic, e, name, cell) => `<div class="wt-s${cell || ''}"><div class="ab ${cls}"><span class="ic">${ic}</span><div class="cd"></div><div class="cdt"></div><span class="cnt"></span><div class="bar"></div>${badge(e)}</div>${name ? `<span class="wt-n">${esc(name)}</span>` : ''}</div>`;
  // the parts of it: made (in place) when what they carry changes, and only written into from then on
  function build(rp, v) {
    const cl = G.Classes.BY[rp.cls], g0 = v ? null : rp.mm ? G.MELEE_BY_ID[rp.w] : G.WEAPON_BY_ID[rp.w];
    const gun = (d, e, act) => `<div class="wt-g${act ? ' on' : ''}" style="--rc:${R(d.rarity)}">${d.icon} <span>${esc(d.name)}</span>${e ? G.Elem.badge(e, 'in') : ''}</div>`;
    const sk = v ? v.s.map((s, i) => (s ? tile(i ? '' : 'ult', s.d.icon, G.Elem && G.Elem.tagOf(s.d), s.d.name) : tile('empty', '·', '', '')) + (i ? '' : '<span class="wt-sep"></span>')).join('') : '';
    const arms = v ? v.w.map((w, i) => (w ? gun(w.d, w.el, v.c === i) : '')).join('') + (v.m ? gun(v.m.d, v.m.el, v.c < 0) : '') : g0 ? gun(g0, '', true) : '';
    G.ui.put(make(), `<div class="wt-fx"></div><div class="wt-h"><span class="wt-nm" style="--pc:${K.colOf(rp.id)}">${esc(rp.name)}</span>${cl ? `<span class="wt-cl">${cl.icon} ${esc(cl.name)}</span>` : ''}<span class="wt-hn"></span></div>
      <div class="wt-hp"><div class="wt-hf"></div><div class="wt-of"></div></div>
      ${v ? `<div class="wt-row">${sk}${v.p ? '<span class="wt-sep"></span>' + tile('small wt-pile', '🔨', '', '', ' sm') : ''}${v.g ? tile('small wt-gr', '⚓', '', '', ' sm') : ''}${v.f || v.b ? '<span class="wt-sep"></span>' : ''}${v.f ? tile('small wt-fl', '🧪', '', '', ' sm') : ''}${v.b ? tile('small wt-gn', v.b[0].icon, G.Elem && G.Elem.tagOf(v.b[0]), '', ' sm') : ''}</div>` : ''}
      <div class="wt-w">${arms}<div class="wt-am"></div></div>`);
    const q = (s) => box.querySelector(s), t = (e) => (e ? { e, cd: e.querySelector('.cd'), s: e.querySelector('.cdt'), n: e.querySelector('.cnt'), bar: e.querySelector('.bar') } : null);
    const row = v ? [...box.querySelectorAll('.wt-row .ab:not(.small)')] : [];
    el = { fx: q('.wt-fx'), hn: q('.wt-hn'), hf: q('.wt-hf'), of: q('.wt-of'), am: q('.wt-am'), sk: row.map(t), pile: t(q('.wt-pile')), gr: t(q('.wt-gr')), fl: t(q('.wt-fl')), gn: t(q('.wt-gn')) };
    was = {};
  }
  const wr = (k, v, f) => { if (was[k] !== v) { was[k] = v; f(v); } };
  function wait(k, t, left, whole, ready, live) {
    if (!t) return;
    wr(k + 'p', Math.round(U.clamp(left / Math.max(0.01, whole), 0, 1) * 100), (v) => t.cd.style.setProperty('--p', v + '%'));
    wr(k + 's', left > 0 ? (left < 10 ? left.toFixed(1) : String(Math.ceil(left))) : '', (v) => { t.s.textContent = v; });
    wr(k + 'r', ready, (v) => t.e.classList.toggle('ready', v)); wr(k + 'a', !!live, (v) => t.e.classList.toggle('active-on', v));
  }
  function fill(rp, v, age) {
    const h = K.boutOn() && K.VS ? K.VS.vit(rp.id) : { h: rp.dead ? 0 : rp.hp, m: rp.maxHp || 1, o: v ? v.o : 0 }, N = G.ui.hpN;
    wr('hn', `${N(h.h)} <small>/ ${N(h.m)}</small>${h.o >= 0.1 ? `<u>+${N(h.o)}</u>` : ''}`, (t) => { el.hn.innerHTML = t; });
    wr('hf', U.clamp(h.h / Math.max(1, h.m), 0, 1).toFixed(3), (t) => { el.hf.style.transform = `scaleX(${t})`; });
    wr('of', U.clamp(h.o / Math.max(1, h.m), 0, 1).toFixed(3), (t) => { el.of.style.transform = `scaleX(${t})`; });
    if (!v) { wr('am', '', () => { G.ui.put(el.am, ''); }); return; }
    v.s.forEach((s, i) => {
      const t = el.sk[i]; if (!s || !t) return;
      const left = Math.max(0, s.cd - age), have = s.of > 0 && s.n > 0;
      wait('k' + i, t, have ? 0 : left, s.mx, s.k > 0 || (!s.of && left <= 0), s.k === 2);
      wr('kn' + i, (s.of ? `${s.n}/${s.of} ` : '') + (s.m ? `<span class="lv-m"><i class="sdw">Lv${s.lv}</i><i class="sdb">+${s.m}</i></span>` : `<span class="sdw">Lv${s.lv}</span>`), (x) => { t.n.innerHTML = x; });
      wr('kb' + i, s.of && s.n < s.of ? Math.round((1 - U.clamp(left / Math.max(0.01, s.mx), 0, 1)) * 100) : 0, (x) => { t.bar.style.width = x + '%'; });
    });
    if (v.p) { const l = Math.max(0, v.p[0] - age); wait('pl', el.pile, l, v.p[1], l <= 0); wr('pn', 'Lv' + v.p[2], (x) => { if (el.pile) el.pile.n.textContent = x; }); }
    if (v.g) { const l = Math.max(0, v.g[0] - age); wait('gr', el.gr, l, v.g[1], l <= 0); }
    if (v.f && el.fl) { wr('fn', `${v.f[0]}/${v.f[1]}`, (x) => { el.fl.n.textContent = x; }); wr('fe', !(v.f[0] > 0), (x) => el.fl.e.classList.toggle('empty', x)); }
    if (v.b && el.gn) { wr('gn', v.b[1] < 0 ? '×∞' : '×' + v.b[1], (x) => { el.gn.n.textContent = x; }); wr('ge', v.b[1] === 0, (x) => el.gn.e.classList.toggle('empty', x)); }
    const a = v.c >= 0 && v.a;
    wr('am', !a ? '' : v.h >= 0 ? `${Math.round(v.h)}% <small>熱</small>` : `${a[0] < 0 ? '∞' : a[0]} <small>/ ${a[1]}</small>`, (x) => { el.am.innerHTML = x + (x ? '<div class="wt-rl"></div>' : ''); was.rl = undefined; });
    wr('al', !!a && v.h < 0 && a[0] >= 0 && a[0] <= Math.max(1, a[1] * 0.25), (x) => el.am.classList.toggle('low', x));
    if (a) wr('rl', v.r.toFixed(2), (x) => { const b = el.am.querySelector('.wt-rl'); if (b) b.style.transform = `scaleX(${x})`; });
    const fx = v.e.map((q) => [q[0], q[1], q[2] - age, q[3]]).filter((q) => q[2] > 0).map((q) => `<span style="--c:${q[3]}">${esc(q[0])} ${esc(q[1])} ${q[2].toFixed(1)}s</span>`).join('') + v.x.map((q) => [q[0], Math.ceil(q[1] - age)]).filter((q) => q[1] > 0).map((q) => `<span>${esc(q[0])} ${q[1]}s</span>`).join('');
    wr('fx', fx, (x) => G.ui.put(el.fx, x));
  }
  const show = (v) => { if (on === v) return; on = v; make().style.display = v ? 'flex' : 'none'; document.documentElement.classList.toggle('watching', v); };
  // (each frame: the one watched - team.js K.specCam - or nobody. What was last said of them stands for 5 s; after that only their health and what
  // is in their hand, which come with where they are)
  WT.at = function (rp) {
    if (!rp || K.screenUp()) { if (on) show(false); return; }
    const age = rp.view ? (now() - rp.viewT) / 1000 : 99, v = age < 5 ? rp.view : null;
    const k = rp.id + '|' + rp.name + '|' + rp.cls + '|' + (v ? v.s.map((s) => (s ? s.d.id : '')).join() + '|' + v.w.map((w) => (w ? w.d.id + w.d.rarity + w.el : '')).join() + '|' + (v.m ? v.m.d.id + v.m.d.rarity + v.m.el : '') + '|' + v.c + '|' + (v.b ? v.b[0].id : '') + (v.f ? 'f' : '') + (v.p ? 'p' : '') + (v.g ? 'g' : '') : rp.w + (rp.mm ? 'm' : ''));
    if (k !== key || !box) { key = k; build(rp, v); }
    fill(rp, v, v ? age : 0); show(true);
  };
})();
