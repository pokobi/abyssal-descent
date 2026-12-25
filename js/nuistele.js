'use strict';
// The PC's screen of the difficulty stele, made of the shared parts (nui.js, css/nui.css; what is only its own: css/nui_stele.css): the
// difficulties at the left, the one looked at beside them with its road - a picture for each third of it, the seven areas under each, the
// guardian at its end - and the runs kept along the foot, taken up again or deleted there. What a difficulty holds, what may be chosen and
// what choosing does is js/lobby_stele.js's (L.stele.parts); a phone draws that file's own screen.
(function () {
  const N = G.NUI, L = G.Lobby, Q = L && L.stele && L.stele.parts; if (!N || !N.on || !Q) return;
  const Z = (G.NuStele = {});
  const R = G.Run, U = G.U, esc = N.esc;
  let scr = null, gen = 0;
  const up = () => scr && !G.ui.gone(scr, gen) && scr.querySelector('.nd-list') ? scr : null;
  const lift = () => ({ id: R.cur.id, lv: R.cur.id === 'extra' ? R.cur.lv : 0 }), seen = () => Q.view || lift();
  // (how many guardians come at once, a crown for each: said of a tier still shut too)
  const crownRow = (n) => `<span class="nd-cr n${n}">${`<i>${N.icon('👑', 'm')}</i>`.repeat(n)}</span>`;
  const crowns = (d) => { const k = R.look(d).crowns; return k ? `<span class="nd-cr">${`<i>${N.icon('👑', 'm')}</i>`.repeat(k)}</span>` : ''; };
  const LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5.5" y="10.5" width="13" height="9.5"/><path d="M8.4 10.5V7.8a3.6 3.6 0 0 1 7.2 0v2.7"/></svg>';

  // ---------------- the list ----------------
  function listHTML() {
    const v = seen(), xm = Q.xmax(), row = (o) => `<div class="nd-row${o.on ? ' on' : ''}${o.shut ? ' shut' : ''}" style="--dc:${o.col}" ${o.at}><button class="nd-hit" ${o.hit} tabindex="-1" aria-label="${o.name}"></button>${N.LAMP}<i class="nd-gl">${o.gl}</i><span class="nd-w"><b>${o.name}${o.cr || ''}</b>${o.sub}</span></div>`;
    let h = Q.rows().filter((d) => d.id !== 'extra').map((d) => { const k = R.look(d); return row({ on: v.id === d.id, col: k.col, at: `data-t="${d.id}"`, hit: `data-d="${d.id}"`, name: k.name, gl: Q.GLYPH[d.id], sub: `<small>${Q.clearOf(d)}</small>` }); }).join('');
    if (!Q.canExtra()) return h;
    h += '<hr>';
    R.XT.forEach((X, i) => {
      const open = X.from <= xm, on = v.id === 'extra' && R.xtOf(v.lv) === i, one = X.to === X.from, lv0 = on ? v.lv : R.cur.id === 'extra' && R.xtOf(R.cur.lv) === i ? R.cur.lv : Math.min(X.to, Math.max(X.from, xm));
      let sub = '';
      if (!open) sub = `<small>${Q.opens(X.from)}</small>`;
      else if (one) sub = `<small>${Q.clearOf({ id: 'extra', lv: X.from })}</small>`;
      else { sub = '<span class="nd-lv">'; for (let lv = X.from; lv <= X.to; lv++) { const ok = lv <= xm, c = ok ? Q.clearCls({ id: 'extra', lv }) : ''; sub += `<button data-lv="${lv}" class="${v.id === 'extra' && v.lv === lv ? 'on' : ''}${ok ? '' : ' shut'}${c ? ' ' + c : ''}" tabindex="-1" aria-label="${R.label({ id: 'extra', lv })}">${ok ? lv - X.from + 1 : LOCK}</button>`; } sub += '</span>'; }
      h += row({ on, shut: !open, col: X.col, at: `data-t="${i + 1}"`, hit: `data-lv="${lv0}"`, name: X.name, gl: open ? crownRow(X.crowns) : LOCK, cr: open ? '' : crownRow(X.crowns), sub });
    });
    return h;
  }

  // ---------------- the road ----------------
  const TIER = ['地上', '入口', '中層', '深層'];
  // one of the fields a third may be, a different one for each: a place already been to if there is any
  function places(d) {
    const D = R.DIFFS[d.id], cx = (G.save.data.codex && G.save.data.codex.stage) || {}, S = G.codex && G.codex.parts, st = S ? S.TABS.find((t) => t[0] === 'stage')[2]() : [], met = (f) => { const o = st.find((x) => x.key === f); return !!(o && S.disc('stage', o)); }, used = [];
    return D.segs.map((s, k) => {
      const t = D.draw && D.draw[k] && D.draw[k].length ? D.draw[k] : [R.tierOf(s[0])], pool = R.TIERS[t[t.length - 1]].filter((f) => f !== 'backroom' && !(R.RETIRED && R.RETIRED.has(f)) && !used.includes(f));
      const f = pool.find(met) || pool[0]; used.push(f); return { f, name: t.map((x) => TIER[x]).join('・') };
    });
  }
  function roadHTML(d) {
    const df = R.DIFFS[d.id], n = R.CYCLE, nb = R.bossCount(undefined, d);
    return `<div class="nd-road" data-n="${df.segs.length}">${places(d).map((p, k) => `<div class="nd-leg"><span class="nd-pic"><img src="icons/field/${p.f}.webp?v=1" alt="" decoding="async" draggable="false" onerror="this.remove()"><b>${p.name}</b></span><span class="nd-dots">${Array.from({ length: n }, (_, i) => `<i class="${i === n - 1 ? 'boss' : i === n - 2 ? 'shop' : ''}">${i === n - 1 ? N.icon('👿', 'm') : i === n - 2 ? N.icon('🛒', 'm') : ''}<small>${k * n + i + 1}</small></i>`).join('')}</span></div>`).join('')}</div>`;
  }
  function seenHTML() {
    const d = seen(), k = R.look(d), shut = d.id === 'extra' && !R.unlocked('extra', d.lv), f = Q.facts(d), val = (n) => { const x = f.find((q) => q[0] === n); return x ? x[1].split('　') : ['']; };
    const fact = (l, v, s) => `<div class="nd-f"><span>${l}</span><b>${v}</b>${s ? `<small>${s}</small>` : ''}</div>`, g = val('エリア'), hp = val('敵のHP'), tr = val('魂の灯火'), dr = val('ドロップ'), nb = R.bossCount(undefined, d);
    return `<div class="nd-h"><b class="nd-name">${k.label}</b>${crowns(d)}<span class="nd-cl">${shut ? '未解放' : Q.clearOf(d)}</span></div><div class="nd-desc">${k.desc}</div>${roadHTML(d)}
      <div class="nd-facts">${fact('エリア', g[0].replace('全 ', ''))}${fact('守護者', (g[1] || '').replace('守護者 ', ''), nb > 1 ? `${nb}体同時` : '')}${fact('敵のHP', hp[0])}${fact('魂の灯火', tr[0] === '灯らない' ? '0' : tr[0], tr[1])}${fact('ドロップ', dr[0], dr[1])}</div>
      ${shut ? `<div class="nd-shut">${LOCK}${Q.opens(d.lv)}</div>` : Q.locked() ? `<div class="nd-shut">${LOCK}${Q.why()}</div>` : ''}`;
  }

  // ---------------- the runs kept ----------------
  function recsHTML() {
    if (!Q.resumable()) return '';
    return `<div class="nd-rh">続きから</div><div class="nd-recs">${Q.slots().map((s) => (s.empty ? `<div class="nd-rec none"><span class="nd-rw"><small>スロット${s.i}</small><b>空き</b></span></div>`
      : `<div class="nd-rec${s.busy ? ' busy' : ''}">${N.LAMP}<button class="nd-hit" data-go="${s.i}" tabindex="-1" aria-label="スロット${s.i}を再開"></button><i class="nd-ri">${N.icon(s.cls ? s.cls.icon : '📖', 'l')}</i><span class="nd-rw"><small>スロット${s.i}${s.cls ? '　' + esc(s.cls.name) : ''}</small><b>エリア ${s.area}<em style="color:${s.col || 'inherit'}">${s.diff}</em></b><small>${s.busy ? esc(G.Tabs.WHY) : `${s.when} に保存${s.with ? '　' + s.with : ''}`}</small></span>${s.busy ? '' : '<span class="nd-again">再開</span>'}<button class="nd-del" data-del="${s.i}" tabindex="-1">消す</button></div>`)).join('')}</div>`;
  }

  // ---------------- the screen ----------------
  const liftHTML = () => `<span class="nu-l16">昇降機</span>${crowns(R.cur)}<b style="color:${R.look().col}">${R.label()}</b>`;
  const footHTML = () => (Q.locked() ? '' : `<span><b>↑・↓</b>難易度</span>${seen().id === 'extra' ? '<span><b>←・→</b>段</span>' : ''}`);
  Z.draw = function (first) {
    let s = up(); if (!s && !first) return; const note = L.hooks.diffNote && L.hooks.diffNote();
    if (!s) {
      s = scr = G.ui.screen(N.page({ id: 'stele', cls: 'nd', title: '難易度の碑', sub: note || '', veil: 'still', chips: '<span class="nu-chip nd-lift" id="nd-lift"></span>',
        body: `<div class="nd-in nu-in"><div class="nd-list" id="nd-list"></div><div class="nd-seen" id="nd-seen"></div><div class="nd-kept" id="nd-kept"></div></div><div class="nu-foot" id="nd-foot"></div><div class="nd-out">${N.btn({ id: 'ls-close', label: '閉じる', key: 'Esc', cls: 'data-esc' })}</div>` }), 'nu-scr dim');
      gen = s._gen; s.querySelector('#ls-close').setAttribute('data-esc', ''); wire(s);
    }
    const put = (id, h) => G.ui.put(s.querySelector(id), h); put('#nd-lift', liftHTML()); put('#nd-list', listHTML()); put('#nd-seen', seenHTML()); put('#nd-kept', recsHTML()); put('#nd-foot', footHTML());
  };
  const look = (d) => { Q.view = d; const ok = !Q.locked() && (d.id !== 'extra' || R.unlocked('extra', d.lv)); if (ok) Q.choose(d); else G.sfx.ui(Q.locked() ? 'click' : 'deny'); Z.draw(); };
  function wire(s) {
    s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    s.onclick = (e) => {
      const t = e.target.closest('[data-del], [data-go], [data-lv], [data-d], #ls-close'); if (!t) return;
      if (t.id === 'ls-close') { G.sfx.ui('back'); return L.closeUI(); }
      if (t.dataset.del) return Q.del(+t.dataset.del); if (t.dataset.go) return Q.resume(+t.dataset.go);
      look(t.dataset.lv ? { id: 'extra', lv: +t.dataset.lv } : { id: t.dataset.d, lv: 0 });
    };
    const K = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }, my = gen;
    const h = (e) => {
      if (scr !== s || gen !== my || !up()) return window.removeEventListener('keydown', h, true);
      const k = K[e.code]; if (!k || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return; e.preventDefault(); e.stopPropagation();
      const v = seen(), xm = Q.xmax();
      if (k === 'up' || k === 'down') {
        // (the three of the extra are rows of their own here: each at its hardest level open, or the one the lift is set to)
        const l = Q.rows().filter((d) => d.id !== 'extra').concat(Q.canExtra() ? R.XT.filter((X) => X.from <= xm).map((X) => ({ id: 'extra', lv: v.id === 'extra' && R.xtOf(v.lv) === R.XT.indexOf(X) ? v.lv : R.cur.id === 'extra' && R.cur.lv >= X.from && R.cur.lv <= X.to ? R.cur.lv : Math.min(X.to, xm) })) : []);
        const i = Math.max(0, l.findIndex((d) => (d.id === 'extra' ? v.id === 'extra' && R.xtOf(d.lv) === R.xtOf(v.lv) : d.id === v.id))); look(l[(i + (k === 'up' ? l.length - 1 : 1)) % l.length]);
      } else if (v.id === 'extra') { const lv = (v.lv | 0) + (k === 'left' ? -1 : 1); if (lv >= 1 && lv <= xm) look({ id: 'extra', lv }); else G.sfx.ui('deny'); }
    };
    window.addEventListener('keydown', h, true);
  }
  G.on('tabs', () => { if (L.active && up()) Z.draw(); });
})();
