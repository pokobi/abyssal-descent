'use strict';
// The look back at a run, on the screen of its end (the clear, a fall, a run given up, the shared run's own screens): what the damage dealt
// came from - each weapon, skill, boon, throwable and reaction - and the last blows before the fall.
// Where a blow came from is a short key: w: a weapon, s: a skill or an ultimate, p: the pile driver, b: a boon, g: a throwable, r: a
// reaction, d: a status ticking, o: the rest. A thing sent off now and landing later (a shot, a zone, a mine) carries the key of what sent
// it (rk). The sums are in the run (GM.run.log, plain numbers), so they are saved with it and go on with it.
(function () {
  const U = G.U;
  const RL = (G.RunLog = { cur: null, hits: [] });

  // (cur: what is at work right now - a boon's hook, a throwable going off, a zone's tick)
  RL.key = function (info, src) {
    const C = G.combat, P = G.player;
    src = src || info.src || 'bullet';
    if (src === 'react') return 'r:' + (info.rx || 'blast');
    if (src === 'dot') return 'd:' + (info.elem === 'poison' ? 'poison' : info.elem === 'fire' ? 'burn' : 'leak');
    if (info.rk) return info.rk;
    if (RL.cur) return RL.cur;
    if (info.pile) return 'p:pile';
    const sk = info.sk || ((src === 'skill' || src === 'explosion') && C.curSk);
    if (sk) return 's:' + sk;
    if (info.weapon) return 'w:' + (info.weapon.id || (info.weapon.def && info.weapon.def.id));
    if (info.grenade) return 'g:' + (info.gid || '');
    if (src === 'melee' && P && P.melee) return 'w:' + P.melee.id;
    if (src === 'bullet' && P && P.weapons[P.wIdx]) return 'w:' + (P.handGun || P.weapons[P.wIdx]).id; // (handGun: the left one of two, dual.js)
    return 'o:';
  };
  // a boon's key: a boon that is a skill's own (技の強化) counts for that skill
  RL.boon = (id) => { const b = G.BUFF_BY_ID[id]; return b && b.skill ? 's:' + b.skill : 'b:' + id; };
  // fn with a key at work
  RL.as = function (key, fn) { const c0 = RL.cur; RL.cur = key; try { return fn(); } finally { RL.cur = c0; } };
  RL.add = function (k, d) {
    const r = G.game.run; if (!r || !k || !d) return;
    const m = r.log || (r.log = {}), v = Math.round(((m[k] || 0) + d) * 10) / 10;
    if (v > 0) m[k] = v; else delete m[k];
  };

  // ---------------- the blows taken ----------------
  // (w: whose, '' for nobody's; n: what it was, blame.js; d: how much; hp: what was left. What burns or stands under you ticks: one line of it)
  const KEEP = 12;
  let of = null;
  RL.hurt = function (w, n, d, hp, src) {
    const now = G.game.time; if (!(d > 0)) return;
    if (of !== G.game.run) { of = G.game.run; RL.hits = []; }
    const l = RL.hits[RL.hits.length - 1];
    if (l && l.n === n && l.w === w && (src === 'dot' || src === 'aoe') && now - l.t < 0.9) { l.d += d; l.hp = hp; l.t = now; return; }
    RL.hits.push({ w, n, d, hp, t: now });
    if (RL.hits.length > KEEP) RL.hits.shift();
  };

  // ---------------- the screen ----------------
  const KIND = {
    w: ['武器', '#d9b36c'], s: ['スキル', '#6fa8e0'], p: ['スキル', '#6fa8e0'], b: ['加護', '#b183dc'],
    g: ['投擲物', '#d98350'], r: ['属性・状態異常', '#58bda2'], d: ['属性・状態異常', '#58bda2'], o: ['その他', '#8b8374'],
  };
  const nameOf = (RL.nameOf = function (k) {
    const t = k[0], id = k.slice(2), E = G.Elem;
    const d = t === 'w' ? G.WEAPON_BY_ID[id] || G.MELEE_BY_ID[id] : t === 's' ? G.SKILL_BY_ID[id] : t === 'b' ? G.BUFF_BY_ID[id] : t === 'g' ? G.ITEM_BY_ID[id] : null;
    if (d) return [d.icon || '', d.name];
    if (t === 'p') return ['🔨', 'パイルドライバー'];
    if (t === 'r') return ['💥', (E.RX[id] && E.RX[id].name) || '属性反応'];
    if (t === 'd') return id === 'burn' ? ['🔥', '炎上'] : id === 'poison' ? ['☠️', '毒'] : ['⚡', '漏電'];
    if (k === 'o:slam') return ['🧱', '壁への激突'];
    if (t === 'g') return ['💣', '投擲物'];
    return null;
  });
  const TOP = 8;
  RL.rows = function () {
    const m = (G.game.run && G.game.run.log) || {}, by = new Map();
    let total = 0;
    for (const k in m) {
      const d = +m[k]; if (!(d > 0)) continue;
      const n = nameOf(k), key = n ? k : 'o:', o = by.get(key) || { k: key, kind: KIND[key[0]] || KIND.o, n: n || null, d: 0 };
      o.d += d; total += d; by.set(key, o);
    }
    const all = [...by.values()].sort((a, b) => b.d - a.d);
    let list = all.filter((o) => o.n).slice(0, TOP);
    const rest = total - list.reduce((a, o) => a + o.d, 0);
    if (rest / (total || 1) > 0.0005) list = list.concat({ k: 'o:', kind: KIND.o, n: ['', 'その他'], d: rest });
    const kinds = [];
    for (const o of all) { const q = kinds.find((x) => x.name === o.kind[0]); if (q) q.d += o.d; else kinds.push({ name: o.kind[0], col: o.kind[1], d: o.d }); }
    kinds.sort((a, b) => b.d - a.d);
    return { total, list, kinds };
  };
  const pct = (v) => (v >= 0.0995 ? Math.round(v * 100) : Math.max(0.1, Math.round(v * 1000) / 10)) + '%';
  // is the blow that killed told by the list of the last ones? (the screen then names it nowhere else)
  RL.told = () => of === G.game.run && RL.hits.length > 0;
  // the last blows before the fall: { n (how many), sum, html (a line of each) }, or null. Whose it was, what it was, how much of it and what
  // was left; the last one is the blow that killed. The end's screen, the lantern's (ui.js) and the watching (coop/team.js) show the same
  RL.took = function () {
    if (!RL.told()) return null;
    const end = RL.hits[RL.hits.length - 1].t, hits = RL.hits.filter((h) => end - h.t < 15).slice(-6), hpM = Math.max(1, G.player.stats.maxHp);
    return { n: hits.length, sum: Math.round(hits.reduce((a, h) => a + h.d, 0) * (G.ui.hpK || 1)), html: hits.map((h, i) => { const last = i === hits.length - 1; return `<div class="rl-t${last ? ' last' : ''}" style="--w:${U.clamp(h.hp / hpM * 100, 0, 100).toFixed(1)}%"><em>${last ? '致命傷' : (end - h.t).toFixed(1) + '秒前'}</em><span>${h.w ? `<strong>${U.esc(h.w)}</strong>` : ''}${U.esc(h.n)}</span><b>-${U.fmt(Math.max(1, Math.round(h.d * (G.ui.hpK || 1))))}</b><small>HP ${G.ui.hpN(h.hp)}</small></div>`; }).join('') };
  };
  // fell: the last blows too (the screen of a fall). more: what else the screen shows of the run (its 功績, as html): beside the look back
  RL.html = function (fell, more) {
    more = more || '';
    const run = G.game.run; if (!run || run.lobby) return more;
    const q = RL.rows(), T = q.total, tk = fell ? RL.took() : null;
    if (!(T > 0) && !tk) return more;
    const mx = P2(q.list);
    const dealt = T > 0 ? `<div class="rl-box rl-dealt"><div class="rl-h">与ダメージの内訳</div>
      <div class="rl-bar">${q.kinds.map((k) => `<i style="flex:${(k.d / T).toFixed(4)};background:${k.col}"></i>`).join('')}</div>
      <div class="rl-keys">${q.kinds.map((k) => `<span><em class="rl-dot" style="background:${k.col}"></em>${k.name} <b>${pct(k.d / T)}</b></span>`).join('')}</div>
      <div class="rl-list">${q.list.map((o) => `<div class="rl-r" style="--c:${o.kind[1]};--w:${(o.d / mx * 100).toFixed(1)}%"><em>${o.n[0]}</em><span>${U.esc(o.n[1])}</span><small>${U.fmt(Math.round(o.d))}</small><b>${pct(o.d / T)}</b></div>`).join('')}</div></div>` : '';
    const took = tk ? `<div class="rl-box rl-took"><div class="rl-h">直前に受けた攻撃</div>
      ${tk.html}</div>` : '';
    const side = (dealt ? took : '') + more;
    return side ? `<div class="rl two"><div class="rl-c">${dealt || took}</div><div class="rl-c">${side}</div></div>` : `<div class="rl">${dealt || took}</div>`;
  };
  const P2 = (l) => l.reduce((a, o) => Math.max(a, o.d), 1);
})();
