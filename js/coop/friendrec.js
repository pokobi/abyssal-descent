'use strict';
// Co-op: what you have done with each friend, kept in your own save, in the friends' record (friends.js: its key, under fr), by the
// other's friend code. Shown on its card in the friends' screen (one line) and on its own page there (friends.js plate: this file draws
// the record's part of it, FR.plate).
//   { n: runs together, a: the deepest area together, d / l: the hardest difficulty cleared together (and its extra level), r: the last
//     run counted, t: when last counted,                                                     - the first form (a save from before: only these)
//     v: 2 (the form), o: { n, a } the runs and the deepest area counted before the form was widened - their difficulty is not known,
//     b: { diff key (easy / normal / hard / extraN): [runs, deepest area, clears, fastest clear in s (0: none)] },
//     c: clears together, w: wipes together, p: seconds played together (the run's clock, runclock.js, while both were in it),
//     k: guardians felled together, e: foes felled by the team while both were in the run, m: coins the team earned meanwhile,
//     g: times you got this one up, u: times it got you up,
//     yc / mc: { class: runs } its class and yours in the runs together,
//     f0: the first run together, aw: when the deepest area was reached, fs: became friends (from this form on), so: last seen open,
//     h: [{ id, at, d: diff key, a: area reached, e: c(lear) / d(wipe) / q(you left) / p(parted: it was gone by the end), y: its class,
//          m: yours, o: [the others' classes], t: the run's time }] the latest runs together (8 at most, newest first),
//     i: { k: the hardest difficulty it cleared, n: its clears, r: its runs, a: its deepest area, c: [its classes most played],
//          at: when it came } - what that player says of itself (sent between friends with the state of play, friends.js) }
// Counted as a run ends: every way out of one goes through K.payRun (core.js), and a clear through the game's own victory. Whoever was in
// the run with you is counted (seen there, not only at its end); a run is counted once whatever happens in it - a reload, coming back in
// after a cut line, joining it again - for it is known by the host's station and the run's seed. The time, the foes and the coins together
// are added as they go (put in the save at each new area and at the end). A friend removed takes its record with it.
(function () {
  const K = G.Coop, F = () => K.Friends;
  const N = () => window.CoopNet;
  const U = G.U, esc = U.esc;
  const FR = (K.FriendRec = {});
  const MAX = 60, LOG = 8;
  const CODE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;
  const RANK = { easy: 1, normal: 2, hard: 3, extra: 3 };
  const rank = (d, l) => (RANK[d] ? RANK[d] + (d === 'extra' ? Math.max(1, l | 0) : 0) : 0);
  const ORDER = () => G.Run.ORDER;
  const okKey = (k) => typeof k === 'string' && ORDER().includes(k);
  const okCls = (c) => typeof c === 'string' && !!(G.Classes && G.Classes.BY[c]);
  const num = (v, hi) => { v = Math.floor(+v || 0); return v > 0 ? Math.min(v, hi || 1e9) : 0; };
  const sec = (v) => { v = +v || 0; return v > 0 ? Math.min(Math.round(v * 10) / 10, 1e8) : 0; };
  const when = (v) => { v = +v || 0; return v > 1e12 && v < 1e13 ? v : 0; };

  // ---------------- the record ----------------
  // (each one put right once a page: an old form made the new one, a broken part dropped)
  let fixedOf = null;
  const book = () => {
    const r = F().store();
    if (!r.fr || typeof r.fr !== 'object' || Array.isArray(r.fr)) r.fr = {};
    if (fixedOf !== r.fr) { fixedOf = r.fr; for (const c of Object.keys(r.fr)) { const s = fix(r.fr[c]); if (s && CODE.test(c)) r.fr[c] = s; else delete r.fr[c]; } }
    return r.fr;
  };
  const counts = (o) => { const out = {}; if (o && typeof o === 'object') for (const k of Object.keys(o)) if (okCls(k) && num(o[k])) out[k] = num(o[k]); return out; };
  function fix(s) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
    const o = { n: num(s.n), a: num(s.a, 999), d: RANK[s.d] ? s.d : '', l: s.d === 'extra' ? Math.max(1, num(s.l, 99)) : 0, r: typeof s.r === 'string' ? s.r.slice(0, 40) : '', t: when(s.t) };
    if (s.v !== 2) { o.o = { n: o.n, a: o.a }; } // (the first form: what it has is kept, its difficulty unknown)
    else if (s.o && typeof s.o === 'object') o.o = { n: num(s.o.n), a: num(s.o.a, 999) };
    o.v = 2;
    o.b = {};
    if (s.b && typeof s.b === 'object') for (const k of Object.keys(s.b)) { const x = s.b[k]; if (okKey(k) && Array.isArray(x)) o.b[k] = [num(x[0]), num(x[1], 999), num(x[2]), sec(x[3])]; }
    for (const k of ['c', 'w', 'k', 'e', 'm', 'g', 'u']) o[k] = num(s[k]);
    o.p = sec(s.p);
    o.yc = counts(s.yc); o.mc = counts(s.mc);
    for (const k of ['f0', 'aw', 'fs', 'so']) o[k] = when(s[k]);
    o.h = Array.isArray(s.h) ? s.h.filter((x) => x && typeof x === 'object' && typeof x.id === 'string').slice(0, LOG).map((x) => ({
      id: x.id.slice(0, 40), at: when(x.at), d: okKey(x.d) ? x.d : 'normal', a: num(x.a, 999), e: /^[cdqp]$/.test(x.e) ? x.e : '',
      y: okCls(x.y) ? x.y : '', m: okCls(x.m) ? x.m : '', o: Array.isArray(x.o) ? x.o.filter(okCls).slice(0, 6) : [], t: sec(x.t) })) : [];
    const i = takeIntro(s.i); if (i) { i.at = when(s.i.at); o.i = i; }
    return o;
  }
  const blank = () => ({ n: 0, a: 0, d: '', l: 0, r: '', t: 0, v: 2, b: {}, c: 0, w: 0, k: 0, e: 0, m: 0, g: 0, u: 0, p: 0, yc: {}, mc: {}, f0: 0, aw: 0, fs: 0, so: 0, h: [] });
  const entry = (c) => { const s = book()[c]; return s && typeof s === 'object' ? s : null; };
  const make = (c) => entry(c) || (book()[c] = blank());
  FR.has = (c) => { const s = entry(c); return !!(s && ((s.n | 0) > 0 || s.i || s.p > 0)); };
  FR.get = (c) => { const s = entry(c); return s && (s.n | 0) > 0 ? { n: s.n | 0, a: s.a | 0, d: RANK[s.d] ? s.d : '', l: s.l | 0 } : null; };
  FR.raw = (c) => entry(c);
  // (more than MAX kept: those neither friends nor met lately go first, the oldest first)
  function trim() {
    const b = book(), ks = Object.keys(b); if (ks.length <= MAX) return;
    const r = F().store(), keep = new Set(r.list.map((e) => e.c).concat(r.recent.map((x) => x.c)));
    ks.sort((x, y) => (keep.has(x) ? 1 : 0) - (keep.has(y) ? 1 : 0) || (b[x].t || b[x].so || 0) - (b[y].t || b[y].so || 0));
    for (const k of ks.slice(0, ks.length - MAX)) delete b[k];
  }
  const keep = () => { trim(); F().keep(); };

  // ---------------- words ----------------
  const D = () => G.Run.DIFFS;
  const dkName = (k) => (!k ? '' : /^extra\d+$/.test(k) ? G.Run.label({ id: 'extra', lv: +k.slice(5) }) : D()[k] ? D()[k].name : '');
  const clsName = (c) => (G.Classes && G.Classes.BY[c] ? G.Classes.BY[c].name : '');
  const day = (t) => { const d = new Date(t); return `${d.getMonth() + 1}月${d.getDate()}日`; };
  const md = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const hm = (t) => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const span = (s) => { s = Math.floor(s || 0); if (s < 60) return `${s}秒`; const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}時間${m}分` : `${m}分`; };
  const big = (v) => (+v || 0).toLocaleString();
  // the deepest area together, with its difficulty where it is known: { a, k }
  function deepest(s) {
    let a = 0, k = '';
    for (const key of Object.keys(s.b || {})) { const x = s.b[key]; if (x[1] > a || (x[1] === a && a > 0 && ORDER().indexOf(key) > ORDER().indexOf(k))) { a = x[1]; k = key; } }
    if (s.o && s.o.a > a) { a = s.o.a; k = ''; }
    if ((s.a | 0) > a) { a = s.a | 0; k = ''; }
    return { a, k };
  }
  const clearWord = (s) => (s.d && D()[s.d] ? G.Run.label({ id: s.d, lv: Math.max(1, s.l | 0) }) : '');
  // the line on a card (nothing yet: no line)
  FR.text = function (c) {
    const s = entry(c); if (!s || !((s.n | 0) > 0)) return '';
    const dp = deepest(s), cl = clearWord(s);
    return `一緒に ${s.n} 回${dp.a > 0 ? `　最深 ${dp.k ? dkName(dp.k) + '・' : ''}エリア ${dp.a}` : ''}${cl ? `　クリア ${cl}` : ''}`;
  };
  FR.line = (c) => { const t = FR.text(c); return t ? `<small class="fr-rec">${t}</small>` : ''; };
  FR.since = (c) => { const s = entry(c); return s && s.fs ? day(s.fs) : ''; };
  const top = (o, n) => Object.keys(o || {}).sort((x, y) => o[y] - o[x] || x.localeCompare(y)).slice(0, n);
  const RES = { c: ['クリア', 'c'], d: ['全滅', 'd'], q: ['途中で抜けた', 'q'], p: ['途中で別れた', 'q'] };

  // the record's part of a friend's own page (friends.js draws its head and foot): the numbers, each difficulty, the two of you, the
  // latest runs, and what it says of itself (only once something has come)
  // (in its parts: the PC's screen shows one of them at a time, js/coop/nuifriends.js. clear: the hardest difficulty cleared together)
  FR.parts = function (c, name) {
    const s = entry(c) || blank();
    const dp = deepest(s), last = s.h.length ? s.h[0].at : s.t;
    const nums = [[s.n, '一緒に潜った回数', '', !s.n], [s.c, '一緒にクリア', '', !s.c], [dp.a ? dp.a : '—', '最深のエリア', dp.k ? dkName(dp.k) : '', !dp.a],
      [last ? md(last) : '—', '最後に一緒に', '', !last], [s.p ? span(s.p) : '—', '一緒に遊んだ時間', '', !s.p], [s.k, '倒した守護者', '', !s.k]];
    // each difficulty: easy, normal, hard always; the extra levels that have a record; the old record, its difficulty not known
    const row = (lab, x, cls) => `<tr${cls ? ` class="${cls}"` : ''}><th>${lab}</th>${x ? `<td>${x[0]}回</td><td>${x[1] ? 'エリア ' + x[1] : '—'}</td><td>${x[2] !== undefined ? (x[2] ? x[2] + '回' : '—') : ''}</td><td>${x[3] ? U.time(x[3]) : x[2] !== undefined ? '—' : ''}</td>` : '<td>—</td><td>—</td><td>—</td><td>—</td>'}</tr>`;
    let t = '<table class="fp-tab"><thead><tr><th>難易度</th><th>一緒に</th><th>最深</th><th>クリア</th><th>最速</th></tr></thead><tbody>';
    for (const k of ORDER()) { const x = s.b[k]; if (x && x[0] > 0) t += row(dkName(k), x); else if (!/^extra/.test(k)) t += row(dkName(k), null, 'none'); }
    if (s.o && s.o.n > 0) t += `<tr class="old"><th>以前の記録</th><td>${s.o.n}回</td><td>${s.o.a ? 'エリア ' + s.o.a : '—'}</td><td></td><td></td></tr>`;
    t += '</tbody></table>';
    if (s.o && s.o.n > 0) t += '<div class="fp-foot">以前の記録は回数と最深のエリアのみ</div>';
    // the two of you
    const clsList = (o) => { const ks = top(o, 3); return ks.length ? ks.map((k) => `${clsName(k)} <i>${o[k]}回</i>`).join('　') : '—'; };
    const line = (lab, v) => `<div class="fp-row"><span>${lab}</span><b>${v}</b></div>`;
    let two = '';
    two += line(`${esc(name)} がよく使う`, clsList(s.yc));
    two += line('自分がよく使う', clsList(s.mc));
    two += line('蘇生した', s.g + ' 回');
    two += line('蘇生された', s.u + ' 回');
    two += line('一緒に倒した敵', big(s.e) + ' 体');
    two += line('一緒に稼いだコイン', big(s.m));
    two += line('一緒に全滅', s.w + ' 回');
    two += line('初めて一緒に潜った日', s.f0 ? day(s.f0) : '—');
    two += line('一番深くまで行った日', s.aw ? day(s.aw) : '—');
    two += line('フレンドになった日', s.fs ? day(s.fs) : '—');
    if (s.so) two += line('最後に開いていた', `${day(s.so)} ${hm(s.so)}`);
    // the latest runs together
    let log = '';
    for (const x of s.h) {
      const r = RES[x.e] || ['—', ''];
      const cl = (x.y ? `<i>${clsName(x.y)}</i>` : '') + (x.m ? `${x.y ? 'と' : ''}${clsName(x.m)}` : '') + x.o.map((k) => '・' + clsName(k)).join('');
      log += `<div class="fp-h"><span class="fp-hd">${x.at ? md(x.at) : '—'}</span><span class="fp-hk">${dkName(x.d)}</span><span class="fp-ha">エリア ${x.a}</span><b class="fp-he ${r[1]}">${r[0]}</b><span class="fp-ht">${x.t ? U.time(x.t) : ''}</span><span class="fp-hc">${cl}</span></div>`;
    }
    if (!log) log = `<div class="fr-note">${s.o && s.o.n > 0 ? 'これからのランがここに残る' : 'まだ一緒に潜っていない'}</div>`;
    // what it says of itself
    let me = '';
    if (s.i) {
      const i = s.i;
      me += `<div class="mt-sec">${esc(name)} の記録</div><div class="fp-rows">`;
      me += line('クリアした一番上', i.k ? dkName(i.k) : 'まだない');
      me += line('クリアした回数', i.n + ' 回');
      me += line('挑戦した回数', i.r + ' 回');
      me += line('最深のエリア', i.a ? 'エリア ' + i.a : '—');
      me += line('よく使う', i.c.length ? i.c.map(clsName).join('・') : '—');
      me += `</div>${i.at ? `<div class="fp-foot">${day(i.at)} ${hm(i.at)} の時点</div>` : ''}`;
    }
    return { nums, clear: clearWord(s), tab: t, two, log, me };
  };
  FR.num = ([v, label, sub, dim]) => `<div class="fp-num${dim ? ' dim' : ''}"><b>${v}</b><small>${label}</small>${sub ? `<em>${sub}</em>` : ''}</div>`;
  FR.plate = function (c, name) {
    const o = FR.parts(c, name);
    return `<div class="fp-nums">${o.nums.map(FR.num).join('')}</div><div class="fp-cols"><div><div class="mt-sec">難易度ごと</div>${o.tab}<div class="mt-sec">二人の記録</div><div class="fp-rows">${o.two}</div></div>
      <div><div class="mt-sec">最近一緒に潜ったラン</div><div class="fp-log">${o.log}</div>${o.me}</div></div>`;
  };
  // when it was last seen open, in a word (nothing known: '')
  FR.ago = function (c) {
    const s = entry(c), m = s && s.so ? Math.max(0, (Date.now() - s.so) / 60000) : -1;
    return m < 0 ? '' : m < 60 ? `${Math.max(1, Math.floor(m))}分前` : m < 1440 ? `${Math.floor(m / 60)}時間前` : `${Math.floor(m / 1440)}日前`;
  };

  // ---------------- what you say of yourself to a friend ----------------
  // (the classes most played: the runs of each kept in the run log - runclock.js, its latest 20 of each difficulty and class)
  FR.mine = function () {
    const r = (G.save && G.save.data.records) || {}, cl = r.clears || {};
    const t = G.Run.topClear(cl), by = {};
    const rl = G.save.data.runlog, rec = rl && rl.recent && typeof rl.recent === 'object' ? rl.recent : {};
    for (const k of Object.keys(rec)) { const c = k.split('|')[1]; if (okCls(c) && Array.isArray(rec[k])) by[c] = (by[c] || 0) + rec[k].length; }
    let n = 0; for (const k of Object.keys(cl)) if (okKey(k)) n += num(cl[k]);
    return { k: t >= 0 ? ORDER()[t] : '', n, r: num(r.runs), a: num(r.bestArea, 999), c: top(by, 3) };
  };
  function takeIntro(m) {
    if (!m || typeof m !== 'object') return null;
    return { k: okKey(m.k) ? m.k : '', n: num(m.n), r: num(m.r), a: num(m.a, 999), c: Array.isArray(m.c) ? m.c.filter(okCls).slice(0, 3) : [] };
  }
  // sent once a page to each friend, and again when it has changed (a run over); sentTo: code -> what was last sent
  const sentTo = new Map();
  FR.introFor = (c) => { const m = FR.mine(), k = JSON.stringify(m); return sentTo.get(c) === k ? null : { m, k }; };
  FR.sent = (c, k) => { if (k) sentTo.set(c, k); };
  FR.take = function (c, m) {
    if (!CODE.test(c || '') || !F().isFriend(c)) return;
    const i = takeIntro(m); if (!i) return;
    const s = make(c), was = s.i ? JSON.stringify(Object.assign({}, s.i, { at: 0 })) : '';
    i.at = Date.now(); s.i = i;
    keep();
    if (was !== JSON.stringify(Object.assign({}, i, { at: 0 })) && F().repaint) F().repaint();
  };
  // became friends now (friends.js: a request taken, either way)
  FR.befriend = function (c) { if (!CODE.test(c || '')) return; const s = make(c); if (!s.fs) { s.fs = Date.now(); keep(); } };
  // a friend heard from: the last time it was seen open (into the save once a minute at most)
  let seenW = 0;
  FR.seen = function (c) {
    if (!CODE.test(c || '') || !F().isFriend(c)) return;
    make(c).so = Date.now();
    if (Date.now() - seenW > 60000) { seenW = Date.now(); keep(); }
  };

  // ---------------- the run under way ----------------
  // { id: the host's station and the run's seed, dk: its difficulty, mates: code -> { a: the deepest area there together, y: its class,
  //   p / e / m / k / g / u: what is not in the save yet }, kc: player -> [kills, coins] last seen, pt: the run's clock last seen, boss: areas }
  let run = null;
  const runId = () => { const g = G.game, h = K.role === 'host' ? N().station.id : K.code; return h && g.seed !== undefined ? h + ':' + g.seed : ''; };
  const myCls = () => (G.player && G.player.cls) || (G.game.run && G.game.run.cls) || '';
  // the friends (by code) standing in the run with you now
  function present() {
    const me = F().code(), out = [];
    for (const rp of K.players.values()) {
      const c = rp.addr; if (rp.id === K.id || !CODE.test(c || '') || c === me || !K.samePlace(rp)) continue;
      out.push([c, rp]);
    }
    return out;
  }
  const mate = (c) => { let m = run.mates.get(c); if (!m) run.mates.set(c, (m = { a: 0, y: '', o: [], p: 0, e: 0, m: 0, k: 0, g: 0, u: 0 })); return m; };
  // the run's numbers since the last look: the clock, and every player's foes and coins (a teammate's as it last told them, team.js ts)
  function tally(here) {
    const g = G.game, r = g.run, t = +r.playT || 0;
    const dt = run.pt === null ? 0 : t - run.pt; run.pt = t;
    let dk = 0, dc = 0;
    const one = (id, k, c) => {
      k = +k || 0; c = +c || 0;
      const o = run.kc.get(id);
      if (o && k >= o[0] && c >= o[1]) { dk += k - o[0]; dc += c - o[1]; }
      run.kc.set(id, [k, c]);
    };
    one('me', r.kills, r.coinsTotal);
    for (const rp of K.players.values()) if (rp.id !== K.id && rp.stats && K.samePlace(rp)) one(rp.id, rp.stats.k, rp.stats.c);
    for (const [c] of here) { const m = mate(c); if (dt > 0 && dt < 5) m.p += dt; m.e += dk; m.m += dc; }
  }
  // what has piled up put into the save
  function flush() {
    if (!run) return false;
    let any = false;
    for (const [c, m] of run.mates) {
      if (!(m.p || m.e || m.m || m.k || m.g || m.u)) continue;
      const s = make(c);
      s.p = sec(s.p + m.p); s.e += Math.round(m.e); s.m += Math.round(m.m); s.k += m.k; s.g += m.g; s.u += m.u;
      m.p = m.e = m.m = m.k = m.g = m.u = 0; any = true;
    }
    return any;
  }
  // the revives you gave: said by team.js as you finish one (K.onGaveRevive), counted once that one is seen up (or given up after 5 s)
  const gave = new Map();
  function look() {
    const g = G.game;
    if (!K.live || !g.run || g.run.lobby || g.run.dev || !(g.area > 0)) return;
    wrapRv();
    const id = runId(); if (!id) return;
    if (!run || run.id !== id) run = { id, dk: G.RunClock ? G.RunClock.diffKey(g.run.diff || G.Run.cur) : G.Run.key(g.run.diff || G.Run.cur), mates: new Map(), kc: new Map(), pt: null, boss: new Set(), area: 0 };
    const here = present();
    for (const [c, rp] of here) { const m = mate(c); m.a = Math.max(m.a, g.area | 0); if (okCls(rp.cls)) m.y = rp.cls; m.o = here.filter((q) => q[0] !== c && okCls(q[1].cls)).map((q) => q[1].cls).slice(0, 6); }
    tally(here);
    for (const [pid, t] of gave) {
      const rp = K.players.get(pid);
      if (!rp || performance.now() - t > 5000) gave.delete(pid);
      else if (!rp.dead) { gave.delete(pid); if (CODE.test(rp.addr || '') && K.samePlace(rp)) mate(rp.addr).g++; }
    }
    if (run.area !== (g.area | 0)) { if (run.area && flush()) keep(); run.area = g.area | 0; }
  }
  FR.look = look;
  K.onGaveRevive = (pid) => { gave.set(pid, performance.now()); };
  // getting up by a teammate's hands (team.js K.handlers.rv): who it was - its id in the line (i), or its name for an older page
  function wrapRv() {
    const H = K.handlers, f = H && H.rv; if (!f || f._fr) return;
    const w = function (m) {
      const P = G.player, was = !!(P && P.dead), r = f.apply(this, arguments);
      try {
        if (was && P && !P.dead && run && m) {
          let rp = m.i !== undefined ? K.players.get(m.i) : null;
          if (!rp) { const all = [...K.players.values()].filter((q) => q.id !== K.id && q.name === K.cleanName(m.n)); if (all.length === 1) rp = all[0]; }
          if (rp && CODE.test(rp.addr || '')) mate(rp.addr).u++;
        }
      } catch (e) { console.error(e); }
      return r;
    };
    w._fr = 1; H.rv = w;
  }
  // a guardian down: each friend there has it, once an area
  function felled() {
    try {
      look(); if (!run || !K.live) return;
      const a = G.game.area | 0; if (run.boss.has(a)) return; run.boss.add(a);
      for (const [c] of present()) mate(c).k++;
    } catch (e) { console.error(e); }
  }
  const PRIO = { '': 0, p: 1, q: 2, d: 3, c: 4 };
  // the run over (how: clear / death / quit): each one in it counted, once a run
  function count(how, clear) {
    try {
      look();
      if (!run || run.id !== runId() || !run.mates.size) return;
      flush();
      const g = G.game, now = Date.now(), t = sec(g.run && g.run.playT), me = myCls(), dk = run.dk;
      const here = present(), at = new Set(here.map((x) => x[0]));
      for (const [c, m] of run.mates) {
        const s = make(c);
        const x = s.b[dk] || (s.b[dk] = [0, 0, 0, 0]);
        let hx = s.h.find((q) => q.id === run.id);
        // (counted already: the last one, or one put aside that others came after - gone on with, it was counted a second time)
        const again = s.r === run.id || !!hx; s.r = run.id;
        if (!again) {
          s.n = (s.n | 0) + 1; x[0]++;
          if (m.y) s.yc[m.y] = (s.yc[m.y] || 0) + 1;
          if (okCls(me)) s.mc[me] = (s.mc[me] || 0) + 1;
          if (!s.f0) s.f0 = now;
          if (!hx) { hx = { id: run.id, at: now, d: dk, a: 0, e: '', y: m.y, m: okCls(me) ? me : '', o: [], t: 0 }; s.h.unshift(hx); s.h = s.h.slice(0, LOG); }
        }
        if (m.a > (s.a | 0)) { s.a = m.a; s.aw = now; }
        x[1] = Math.max(x[1], m.a);
        const e = !at.has(c) ? 'p' : how === 'clear' ? 'c' : how === 'death' ? 'd' : 'q';
        if (hx) {
          hx.a = Math.max(hx.a, m.a); hx.t = t; if (m.y) hx.y = m.y;
          hx.o = (m.o || []).slice();
        }
        const was = hx ? hx.e : '';
        if (e === 'c' && was !== 'c') {
          s.c++; x[2]++; if (t > 0 && (!x[3] || t < x[3])) x[3] = t;
          if (clear && rank(clear.id, clear.lv) > rank(s.d, s.l)) { s.d = clear.id; s.l = clear.id === 'extra' ? Math.max(1, clear.lv | 0) : 0; }
        }
        if (e === 'd' && was !== 'd' && was !== 'c') s.w++;
        if (hx && PRIO[e] > PRIO[was || '']) hx.e = e;
        s.t = now;
      }
      keep();
      sentTo.clear(); // (what you say of yourself has changed: said again)
      if (F().repaint) F().repaint();
    } catch (e) { console.error(e); }
  }
  FR.count = count;

  // ---------------- the look of a friend's page ----------------
  const CSS = `
  .mt-card .mt-tx small.fr-rec{display:block;color:#c9ad74;letter-spacing:.03em}
  .fr-card[data-open],.mt-card[data-open]{cursor:pointer;transition:border-color .12s,background .12s}
  .fr-card[data-open]:hover,.mt-card[data-open]:hover{border-color:rgba(201,164,92,.6);background:rgba(30,24,16,.8)}
  .fp-head{display:grid;grid-template-columns:64px 1fr auto;gap:6px 16px;align-items:center;padding:6px 4px 14px;border-bottom:1px solid rgba(170,138,84,.28)}
  .fp-head .mt-ic{width:64px;height:64px;position:relative}
  .fp-head .mt-ic .hs-ic{width:34px;height:34px}
  .fp-head .mt-ic::after{content:'';position:absolute;right:2px;bottom:2px;width:13px;height:13px;border-radius:50%;background:#4a4238;box-shadow:0 0 0 2px #0c0a07}
  .fp-head.on .mt-ic::after{background:#8fd07a;box-shadow:0 0 0 2px #0c0a07,0 0 8px rgba(143,208,122,.6)}
  .fp-head.run .mt-ic::after{background:#e0b050}
  .fp-who{display:flex;flex-direction:column;gap:3px;min-width:0}
  .fp-nm{font-size:28px;line-height:1.15;color:#f3e3bd;letter-spacing:.05em;text-shadow:0 1px 0 #000,0 0 16px rgba(201,164,92,.22);overflow-wrap:anywhere}
  .fp-code{font:600 13px 'Cinzel',var(--serif);letter-spacing:.16em;color:var(--gold2)}
  .fp-code span{margin-left:14px;font:500 12px var(--serif);letter-spacing:.04em;color:#a99d88}
  .fp-st{font-size:13px;color:#cfc3a8}
  .fp-st.bad{color:#f0a084}
  .fp-act{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}
  .fp-nums{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:8px;margin-top:14px}
  .fp-num{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:78px;padding:10px 8px 9px;text-align:center;
    background:linear-gradient(180deg,rgba(26,21,15,.8),rgba(10,8,6,.72));border:1px solid rgba(170,138,84,.3);border-radius:3px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.6),inset 0 1px 0 rgba(201,164,92,.12)}
  .fp-num::before{content:'';position:absolute;left:12px;right:12px;top:0;height:1px;background:linear-gradient(90deg,transparent,rgba(201,164,92,.55),transparent)}
  .fp-num b{font:700 25px 'Cinzel',var(--serif);line-height:1.1;color:#f0dcae;white-space:nowrap}
  .fp-num small{font-size:11.5px;letter-spacing:.06em;color:#b8ac94}
  .fp-num em{font-style:normal;font-size:11px;color:var(--gold2);letter-spacing:.06em}
  .fp-num.dim b{color:#8a7f6c}
  .fp-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(330px,100%),1fr));gap:0 22px}
  .fp-cols > div{min-width:0}
  .fp-tab{width:100%;border-collapse:collapse;font-size:13px;table-layout:fixed}
  .fp-tab th,.fp-tab td{padding:6px 4px;text-align:right;border-bottom:1px solid rgba(170,138,84,.14);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .fp-tab th:first-child{text-align:left;width:28%;color:#e6d3a6;font-weight:700}
  .fp-tab th:nth-child(3){width:21%}
  .fp-tab thead th{font-size:11px;font-weight:700;letter-spacing:.14em;color:var(--gold);border-bottom-color:rgba(201,164,92,.4)}
  .fp-tab thead th:first-child{color:var(--gold)}
  .fp-tab td{color:#e4d7ba;font-variant-numeric:tabular-nums}
  .fp-tab tr.none th,.fp-tab tr.none td{color:#7d7362}
  .fp-tab tr.old th{color:#b8ac94;font-weight:500}
  .fp-foot{margin-top:5px;font-size:11px;color:var(--dim)}
  .fp-rows{display:flex;flex-direction:column}
  .fp-row{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:5px 2px;border-bottom:1px solid rgba(170,138,84,.12);font-size:13px}
  .fp-row span{color:#b8ac94;flex:none}
  .fp-row b{color:#f0dcae;font-weight:600;text-align:right;min-width:0;overflow-wrap:anywhere}
  .fp-row b i{font-style:normal;font-size:11px;color:#a99d88}
  .fp-log{display:flex;flex-direction:column;gap:4px}
  .fp-h{display:grid;grid-template-columns:3.4em 5.8em 4.8em 1fr auto;gap:2px 8px;align-items:baseline;padding:6px 8px;font-size:12.5px;color:#d9ccaf;
    background:rgba(10,8,6,.5);border:1px solid rgba(170,138,84,.16);border-radius:2px}
  .fp-hd{color:#a99d88;font-variant-numeric:tabular-nums}
  .fp-he{font-weight:700;color:#cfc3a8}
  .fp-he.c{color:#9fd88a}
  .fp-he.d{color:#f0a084}
  .fp-he.q{color:#b8ac94;font-weight:500}
  .fp-hc{grid-column:2 / -1;min-width:0;font-size:12px;color:#b8ac94}
  .fp-hc i{font-style:normal;color:var(--gold2)}
  .fp-ht{color:#a99d88;font-variant-numeric:tabular-nums}
  html.m .fp-head{grid-template-columns:52px 1fr}
  html.m .fp-head .mt-ic{width:52px;height:52px}
  html.m .fp-act{grid-column:1 / -1;justify-content:flex-start}
  html.m .fp-nm{font-size:24px}
  html.m .fp-code span{display:block;margin:2px 0 0}
  html.m .fp-nums{grid-template-columns:repeat(auto-fit,minmax(104px,1fr))}
  html.m .fp-h{font-size:13px}
  html.m .fp-row,html.m .fp-tab{font-size:14px}
  `;

  // ---------------- installed once the rest of js/coop is up ----------------
  const ready = () => K.Friends && K.Friends.store && K.payRun && G.game && G.game.victory && G.game.onBossDefeated && G.game.clearArea && G.Run && G.Run.ORDER;
  const boot = () => {
    if (!ready()) { setTimeout(boot, 200); return; }
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const pay = K.payRun;
    K.payRun = function (end) { count(end === 'death' ? 'death' : 'quit', null); return pay.apply(this, arguments); };
    // (the clear: sync.js passes the first one's on to everyone through this same function, its own wrap being put on later)
    const g = G.game, vic = g.victory;
    g.victory = function () {
      const was = g.won, r = vic.apply(this, arguments);
      if (!was && g.won) { const d = (g.run && g.run.diff) || G.Run.cur; count('clear', { id: d.id, lv: d.lv | 0 }); }
      return r;
    };
    // (a guardian felled: the host's own game calls onBossDefeated; a guest's area is cleared by the host's word, client.js, as a guardian's)
    const obd = g.onBossDefeated;
    g.onBossDefeated = function () { const r = obd.apply(this, arguments); felled(); return r; };
    const ca = g.clearArea;
    g.clearArea = function (o) { const r = ca.apply(this, arguments); if (o === true || (o && o.boss)) felled(); return r; };
    const rm = K.Friends.remove;
    K.Friends.remove = function (c) { try { delete book()[c]; } catch (e) { /* nothing kept */ } return rm.apply(this, arguments); };
    // (the ways out of a run that pay nothing, and so counted nothing: the host's own run kept to go on with, left; the page closed or loaded
    // again in the middle of one. Come back to, it is the same run: not counted again, how it ended put right. (One over and counted, or none: count does nothing new)
    window.addEventListener('pagehide', (ev) => { if (!(ev && ev.persisted)) count('quit', null); });
    setInterval(look, 1000);
  };
  // (before core.js starts the room - its wraps of the game's victory, sync.js, come after this one and so call it)
  boot();
})();
