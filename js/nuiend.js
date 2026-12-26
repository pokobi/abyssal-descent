'use strict';
// The PC's screens at the end of a run (a phone keeps ui.js' own): fallen with a lantern left, dead, cleared, given up; those of a shared
// run (all down, the host gone, left on purpose) and the scores of a fight between players. Each function here only draws: the ids are the
// older screens', and whoever drew those wires them as before. Behind them all: the place it ended in, js/nuiplace.js.
// More than one hand adds to these screens after they are drawn (the team's numbers, the way home together, asking for a fight), so
// the .panel, .stats-grid and .end-btns they look for are here too. The looks: css/nui_end.css (every name there starts with ne-).
(function () {
  const N = G.NUI; if (!N || !N.on) return;
  const NE = (G.NuEnd = {}), U = G.U, UI = G.ui, esc = N.esc, NM = G.NuMenu;
  const hpK = () => UI.hpK || 1;

  // ---------------- the look back ----------------
  const pct = (v) => (v >= 0.0995 ? Math.round(v * 100) : Math.max(0.1, Math.round(v * 1000) / 10)) + '%';
  // what dealt the damage: the first few, the kinds of them in a word at the right of the heading
  NE.dealt = function (most) {
    const run = G.game.run; if (!run || run.lobby) return ''; const q = G.RunLog.rows(), T = q.total; if (!(T > 0)) return '';
    let l = q.list; if (l.length > most) { const a = l.filter((o) => o.k !== 'o:' || o.n[0]).slice(0, most - 1), d = T - a.reduce((s, o) => s + o.d, 0); l = a.concat({ n: ['', 'その他'], d }); }
    const mx = l.reduce((a, o) => Math.max(a, o.d), 1);
    return `<div class="ne-box ne-dealt" style="--n:${Math.ceil(l.length / 2)}"><div class="nu-hd">与ダメージの内訳</div><p class="ne-kinds nu-l16">${q.kinds.slice(0, 3).map((k) => `<span>${esc(k.name)} <b>${pct(k.d / T)}</b></span>`).join('')}</p>
      ${l.map((o, i) => `<div class="ne-row${i ? '' : ' top'}" style="--i:${i}"><i>${o.n[0] ? N.icon(o.n[0], 'l') : ''}</i><span>${esc(o.n[1])}</span><small>${U.fmt(Math.round(o.d))}</small><b>${pct(o.d / T)}</b><s style="width:${(o.d / mx * 100).toFixed(1)}%"></s></div>`).join('')}</div>`;
  };
  // the last blows, the one that killed at the foot; the line under each: the health it left
  NE.took = function () {
    const RL = G.RunLog; if (!RL.told()) return ''; const end = RL.hits[RL.hits.length - 1].t, l = RL.hits.filter((h) => end - h.t < 15).slice(-6), m = Math.max(1, G.player.stats.maxHp);
    return `<div class="ne-box ne-took"><div class="nu-hd">直前に受けた攻撃</div>${l.map((h, i) => { const z = i === l.length - 1; return `<div class="ne-row${z ? ' last' : ''}" style="--i:${i}"><em>${z ? '致命傷' : (end - h.t).toFixed(1) + '秒前'}</em><span>${h.w ? `<b>${esc(h.w)}</b>` : ''}${esc(h.n)}</span><b>-${U.fmt(Math.round(h.d * hpK()))}</b><small>HP ${UI.hpN(Math.max(0, h.hp))}</small><s style="width:${(U.clamp(h.hp / m, 0, 1) * 100).toFixed(1)}%"></s></div>`; }).join('')}</div>`;
  };
  NE.merit = function () {
    const M = G.Meta, res = M && M.last, GM = G.game; if (!res || (GM.run && res.run !== GM.run)) return '';
    const x = (v) => '×' + Math.round(v * 100) / 100;
    return `<div class="ne-box ne-merit"><div class="nu-hd">獲得した功績</div>${(res.rows.length ? res.rows : [{ label: '倒した守護者なし', v: 0 }]).map((r) => N.kv(esc(r.label), r.t !== undefined ? U.time(r.t) + (r.x !== undefined ? ' ' + x(r.x) : '') : r.x !== undefined ? x(r.x) : U.fmt(r.v))).join('')}
      <div class="ne-sum"><span>合計</span><b>+${U.fmt(res.total)}</b></div><p class="nu-l16">残り ${U.fmt(res.left || 0)}</p></div>`;
  };

  // ---------------- what the game calls out while such a page stands ----------------
  // Nothing of it lies over the page: what stood there is taken away as the page opens, what comes later waits. Once the page is gone, what was
  // said of the others is told (the last two); what was said of the run is over with it
  const say = UI.toast, late = []; let watch = 0;
  const up = () => [...document.querySelectorAll('.ne-page')].some((e) => !e.checkVisibility || e.checkVisibility()), ours = (cls, run) => run === G.game.run || !/\b(warn|small)\b/.test(cls || '');
  const quiet = () => { for (const e of [...UI.el.toasts.querySelectorAll('.toast')]) { if (e.classList.contains('coop')) hold(e.textContent, 'coop'); e.remove(); } for (const h of UI.dirHits.splice(0)) h.el.remove(); };   // (nor the marks of where the blows came from: the world stands still, and so would they)
  function hold(t, cls) {
    late.push([t, cls, G.game.run]); if (late.length > 2) late.shift();
    if (!watch) watch = setInterval(() => { if (up() || G.game.transitioning || !/^(playing|title)$/.test(G.game.state)) return; clearInterval(watch); watch = 0; for (const [m, c, r] of late.splice(0)) if (ours(c, r)) UI.toast(m, c); }, 400);
  }
  UI.toast = function (t, cls) { return up() ? hold(t, cls) : say.apply(this, arguments); };

  // ---------------- its ways of painting, made ahead ----------------
  // A browser makes a program for each way of painting - letters filled with a run of colour, a slanted button, a line that fades out - when it
  // first paints so, and the whole page stands still for it, for seconds on a busy machine: at the very end of a run. So one of each is painted
  // over the loading screen, unseen (at 0.2 %, under half a step of 255: at 1 % the words showed on the black), and taken away a second or two later
  { const t = setInterval(() => {
    const l = document.getElementById('loading'); if (!l || l.classList.contains('done')) { clearInterval(t); return; } if (!G.renderer) return; clearInterval(t);
    const d = document.createElement('div'); d.setAttribute('aria-hidden', 'true'); d.style.cssText = 'position:fixed;inset:0;z-index:60;overflow:hidden;pointer-events:none;opacity:.002';
    const w = (cls, word) => `<div class="nu ne-${cls}" style="position:absolute;inset:0">${cls === 'death' ? '<div class="ne-light"></div><div class="ne-place"><canvas class="new" width="64" height="36"></canvas></div>' : ''}<div class="ne-word">${word}</div><p class="ne-jp"><b class="nu-m30">${word}</b><span class="ne-tag">${word}</span></p><div class="ne-flow"><div class="ne-row"><b>0</b><s style="width:40%"></s></div><div class="ne-took"><div class="ne-row"><b>0</b><s style="width:40%"></s></div></div>${N.cell({ r: 'rare', icon: '⚔️' })}<button class="nu-go" tabindex="-1">0</button></div></div>`;
    d.innerHTML = w('death', 'YOU DIED') + w('clear', 'CLEAR') + w('retreat', 'RETREAT') + w('death ne-fallen', 'FALLEN')
      + `<div class="nu"><div class="ne-lamp on"><div class="ne-emb on">${N.emblem('🪔', { size: 190 })}</div></div></div><i style="position:absolute;left:9px;top:9px;width:40px;height:20px;border-radius:4px;box-shadow:0 0 14px 3px #000"></i><i style="position:absolute;inset:0;background:#123;mix-blend-mode:screen;will-change:opacity"></i>`;   // (the lantern's picture; a soft shadow and a light laid over, which the fight's own display has)
    document.body.appendChild(d); N.bake(d);
    const cv = d.querySelector('canvas'); createImageBitmap(new ImageData(64, 36)).then((b) => cv.getContext('bitmaprenderer', { alpha: false }).transferFromImageBitmap(b)).catch(() => 0);   // (as the picture comes in: nuiplace.js)
    let n = 0; const go = () => { if (++n < 90 || !d.querySelector('.nu-emb.ok')) requestAnimationFrame(go); else d.remove(); }; requestAnimationFrame(go); setTimeout(() => d.remove(), 15000);
  }, 300); }

  // ---------------- a page of it ----------------
  const held = () => { const P = G.player, l = [...P.buffs].map(([id, n]) => { const b = G.BUFF_BY_ID[id]; return b && { r: b.rarity, icon: G.NuPick.art(b), n: n > 1 ? '×' + n : '', tip: G.NuPick.boonTip(b, n) }; }).filter(Boolean); return N.held('取った加護', l); };
  const stats = (l) => `<div class="stats-grid ne-stats">${l.filter(Boolean).map(([a, b], i) => `<p style="--i:${i}"><span class="nu-l16">${a}</span><b class="nu-n30">${b}</b></p>`).join('')}</div>`;
  const nums = (time, o) => { const r = G.game.run, P = G.player; return [['エリア', `${G.game.area}<small> / ${G.Run.areas()}</small>`], ['難易度', `<span class="ne-df">${esc(G.Run.label())}</span>`], [time, U.time(r.playT !== undefined ? r.playT : G.game.time - r.startT)], ['撃破', U.fmt(r.kills || 0)], ['与ダメージ', U.fmt(Math.round(r.dmgDealt || 0))], ['被ダメージ', U.fmt(Math.round(r.dmgTaken || 0))], ['獲得コイン', U.fmt(r.coinsTotal || 0)], o && o.lamp ? ['残った灯火', P.revives || 0] : null]; };
  // o: { word, jp, tags: [words in gold], bad, nums, fell, team (the table's html), ops, cls }
  const inside = (o) => `<div class="ne-light"></div><div class="ne-place"></div><div class="panel ${o.panel || ''} ne-p">
      <div class="ne-word">${o.word}</div><p class="ne-jp"><b class="nu-m30">${o.jp}</b>${o.sub ? `<span class="nu-l16">${o.sub}</span>` : ''}${(o.tags || []).filter(Boolean).map((t) => `<span class="ne-tag">${t}</span>`).join('')}</p>
      <div class="ne-flow${o.nums ? '' : ' bare'}">${o.nums ? stats(o.nums) : ''}${o.team || ''}<div class="ne-cols">${NE.dealt(o.team ? 5 : o.fell ? 7 : 10)}${o.fell ? NE.took() : ''}${NE.merit()}</div></div>${held()}
      <div class="nu-ops ne-ops ${o.ops[1] || ''}">${o.ops[0]}</div></div>`;
  const btn = (id, t, p) => `<button class="btn${p ? ' primary' : ''}" id="${id}" tabindex="-1">${t}</button>`;
  function page(o) {
    const s = UI.screen(N.page({ id: 'ne-' + o.cls, cls: 'ne-page ne-' + o.cls, body: inside(o) }), 'nu-scr dim');
    quiet(); G.NuPlace.mount(s.querySelector('.ne-place'), o.cls); s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    return s;
  }
  NE.death = (st) => page({ cls: 'death', word: 'YOU DIED', jp: '力尽きた', sub: G.RunLog.told() ? '' : '致命傷　' + esc(st.cause || '不明'), tags: [st.newRecord ? '新記録' : ''], nums: nums('生存時間'), fell: true, panel: 'end-panel', ops: [btn('d-title', '降下口へ戻る', 1) + btn('d-retry', '同じ条件でもう一度'), 'end-btns'] });
  NE.victory = (o) => page({ cls: 'clear', word: 'CLEAR', jp: '深淵を制した', tags: [o.first ? '初クリア' : '', o.unlock ? `${N.bare(o.unlock)}を解放` : ''], nums: nums('クリアタイム', { lamp: true }), panel: 'victory-panel', ops: [btn('v-title', '降下口へ戻る', 1) + btn('v-again', '同じ条件でもう一度'), 'end-btns'] });
  NE.retreat = (o) => page({ cls: 'retreat', word: 'RETREAT', jp: '撤退', tags: [o.newRecord ? '新記録' : ''], nums: nums('経過時間'), panel: 'end-panel retreat-panel', ops: [btn('q-title', '降下口へ戻る', 1) + btn('q-retry', '同じ条件でもう一度'), 'end-btns'] });

  // ---------------- fallen, with a lantern left ----------------
  NE.revive = function (left, cause) {
    const tk = NE.took();
    const s = UI.screen(N.page({ id: 'ne-fallen', cls: 'ne-page ne-fallen', body: `<div class="ne-light"></div><div class="panel revive-panel ne-p"><div class="ne-word">FALLEN</div>
      <div class="ne-two">${tk || `<div class="ne-box ne-took"><div class="nu-hd">致命傷</div><p class="nu-t20">${esc(cause || '不明')}</p></div>`}
      <div class="ne-lamp on"><div class="ne-emb on">${N.emblem('🪔', { size: 190 })}</div><div><div class="nu-hd">魂の灯火<b>残り ${left}</b></div><p class="nu-l16">このエリアの入口から再開します。インベントリ・加護・敵は入った時点に戻り、HPとクールタイムは全回復します。</p></div></div></div>
      <div class="ne-ask">${N.btn({ label: '闇に還る', id: 'rv-no' })}${N.go({ label: '灯火を燃やす', key: 'Enter', id: 'rv-yes' })}</div></div>` }), 'nu-scr dim');
    quiet(); N.bake(s); s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    return s;
  };

  // ---------------- the end of a shared run: over the game, not one of its screens (its buttons: .cb-b) ----------------
  // o: { title, sub, stats: the team's table, bad, btns: [[id, words, primary]...] }; el: where it is put
  NE.room = function (el, o) {
    const word = o.wipe ? 'YOU DIED' : 'RETREAT', r = G.game.run;
    el.innerHTML = N.page({ id: 'ne-room', cls: 'ne-page ne-room ' + (o.out ? 'out ' : '') + (o.wipe ? 'ne-death' : 'ne-retreat'), body: inside({ word, jp: esc(o.title), sub: r && !r.lobby && /^エリア/.test(o.sub || '') ? '' : esc(N.bare(String(o.sub || '').replace(/<[^>]*>/g, ' '))), nums: r && !r.lobby ? nums('時間').slice(0, 4) : null, fell: G.player.dead, team: o.stats, ops: [o.btns.map((b) => btn(b[0], b[1], b[2])).join(''), 'cb-b'] }) });
    quiet(); G.NuPlace.mount(el.querySelector('.ne-place'), o.wipe ? 'death' : 'retreat');
  };

  // ---------------- a fight between players: the last scores (table: coop/versus.js; the page between two bouts is another's, laid out alike) ----------------
  NE.scores = function (table) {
    quiet();
    const s = UI.screen(N.page({ id: 'ne-bout', cls: 'ne-page ne-bout', title: '対戦終了', body: `<div class="panel vs-panel ne-p"><div class="ne-bt nu-m60">最終結果</div><div class="ne-tb">${table}</div><div class="nu-ops ne-ops vs-btns">${btn('vs-home', '降下口へ戻る', 1)}</div></div>` }), 'nu-scr dim');
    s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    return s;
  };
  if (NM) NM.end = NE;
})();
