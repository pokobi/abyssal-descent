'use strict';
window.G = window.G || {};
(function () {
  const U = {};
  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  // What is kept in storage is plain data: numbers, strings, lists and plain objects. U.plain(v, at) gives a copy of v with anything else
  // left out, and says where each such thing was, once (U.plainBad, the console, the frame-time report): a thing three writes out whole
  // (a mesh, a geometry, a texture: its toJSON), a long typed array, a thing of the game that leads on to such or to itself (a foe), a
  // plain object that holds itself. A small thing of another make with only data in it (a vector) is kept as its own fields, as JSON
  // writes it. One mesh in a save and writing it fails, or takes a second and overfills the storage: the save is lost without a word
  // (2026-12-18).
  U.plainBad = [];
  const plainSeen = new Set();
  function plainTell(at, v) {
    const key = at.replace(/\[\d+\]/g, '[]');
    if (plainSeen.has(key)) return;
    plainSeen.add(key);
    let what = 'itself';
    if (v !== null) { try { what = ((v.constructor && v.constructor.name) || '?') + (typeof v.type === 'string' ? '/' + v.type : '') + (v.def && v.def.id ? '/' + v.def.id : '') + (v.length > 0 ? ' x' + v.length : ''); } catch (e) { what = '?'; } }
    const text = 'セーブに入れられない物 ' + at + ' = ' + what;
    U.plainBad.push(text);
    console.error(text);
    try { if (G.Perf && G.Perf.note) G.Perf.note(text); } catch (e) { /* told on the console */ }
  }
  // (Q: within a thing of another make - nothing told from in there, Q.fail set by anything that cannot be kept or by more than Q.n values)
  function plainWalk(v, at, up, Q) {
    if (v === null || typeof v !== 'object') return v;
    if (Q && --Q.n < 0) { Q.fail = true; return undefined; }
    const bad = (x) => { if (Q) Q.fail = true; else plainTell(at, x); return undefined; };
    const arr = Array.isArray(v), pr = arr ? null : Object.getPrototypeOf(v);
    if (!arr && pr !== Object.prototype && pr !== null) {
      if (v instanceof Date) return v.toJSON();
      if (typeof v.toJSON === 'function') return bad(v);
      if (ArrayBuffer.isView(v)) return v.length <= 256 ? Array.from(v) : bad(v);
      if (Q) return plainFields(v, at, up, Q);
      const q = { n: 300, fail: false }, c = plainFields(v, at, up, q);
      return q.fail ? bad(v) : c;
    }
    if (up.includes(v) || up.length > 40) return bad(null);
    if (!arr) return plainFields(v, at, up, Q);
    up.push(v);
    const out = new Array(v.length);
    for (let i = 0; i < v.length; i++) { const c = plainWalk(v[i], at + '[' + i + ']', up, Q); out[i] = c === undefined ? null : c; }
    up.pop();
    return out;
  }
  function plainFields(v, at, up, Q) {
    if (up.includes(v) || up.length > 40) { if (Q) Q.fail = true; else plainTell(at, null); return undefined; }
    up.push(v);
    const out = {};
    for (const k of Object.keys(v)) { const x = v[k]; if (typeof x === 'function' || x === undefined) continue; const c = plainWalk(x, at ? at + '.' + k : k, up, Q); if (c !== undefined) out[k] = c; }
    up.pop();
    return out;
  }
  U.plain = (v, at) => plainWalk(v, at || '', [], null);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
  U.smooth = (a, b, x) => { const t = U.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  U.rand = (a = 0, b = 1) => a + (b - a) * Math.random();
  U.randi = (a, b) => Math.floor(a + (b - a + 1) * Math.random());
  U.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  U.chance = (p) => Math.random() < p;
  U.shuffle = (a, rnd = Math.random) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  U.hashStr = (s) => { let h = 2166136261 >>> 0; s = String(s); for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 16777619); } return h >>> 0; };
  U.wrapAngle = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
  U.fmt = (n) => Math.round(n).toLocaleString('ja-JP');
  // (a number as it is shown: one place after the point at the most, none for a whole one. 957.0000000000001 is what a rate times a rarity leaves)
  U.n1 = (n) => String(Math.round(n * 10) / 10);
  U.pct = (v) => (v >= 0 ? '+' : '') + Math.round(v * 100) + '%';
  U.time = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + ss : m + ':' + ss; }; // 12:34, past an hour 1:02:03
  U.weighted = (arr, wf, rnd = Math.random) => {
    let tot = 0; for (const a of arr) tot += Math.max(0, wf(a));
    if (tot <= 0) return arr[Math.floor(rnd() * arr.length)];
    let r = rnd() * tot;
    for (const a of arr) { r -= Math.max(0, wf(a)); if (r <= 0) return a; }
    return arr[arr.length - 1];
  };
  // A description for cards and hover texts: every sentence and every effect of a list (A+10%・B-5%) goes on its own line, a 【代償】 (cost) / 【報酬】
  // (reward) line gets a red / green tag, and the numbers are picked out: a signed number is GREEN when the change is good for the player and RED when it
  // is bad, judged from the words in front of it (the clause it sits in). "クールタイム-40%" is good, "被ダメージ+10%" and "敵の攻撃力+15%" are bad, "最大HP-15%" is
  // bad, "与ダメージ+22%" is good. A number without a sign stays gold.
  const NL = String.fromCharCode(10);
  const NUM = /([+\-−＋]?\d+(?:\.\d+)?(?:%|％|秒|m|体|個|本|倍|回(?!復)|発|枚|エリア)?)/g;
  // stats where a HIGHER value is worse for whoever has it (so a minus is the good direction)
  const LOWER_BETTER = /(クールタイム|CT|被ダメージ|被弾|反動|拡散|ブレ(?!イク)|リロード時間|装填時間|間隔|消費|コスト|価格|費用|待機|チャージ時間|回転開始時間|ディレイ|状態異常の持続|落下ダメージ|自分に付く|重さ|重量|発動までの時間|隙|硬直|詠唱時間|発動時間|溜め時間|準備時間|使用時間|持ち替え時間|ため時間|耐久の減り|巻く時間|飲む時間|導火線|狙う時間|持ち替えの時間|蘇生の時間|横の振れ|跳ね上がり|積み重なり|減少速度)/;
  // words just before the number that turn it round: "クールタイム短縮+8%" is a gain, "被ダメージ軽減+10%" too
  const REDUCER = /(短縮|軽減|減少|低減|カット|耐性|削減)$/;
  const SEP = /[・、。,，／\n]/; // (／ splits "ナイフ：攻撃の間隔-15%／斧：重撃の範囲+50%")
  // sent = the sentence from its start to the number (a "、" may stand between the foe and what is done to it), foe = the text tells of a foe throughout (the codex)
  U.numTone = (before, whole, after, sent, foe) => {
    sent = sent || before;
    if (/^\s*最大\s*$/.test(before)) before = sent; // ("1発につき-10%・最大-65%", its two halves on two lines)
    // a number in brackets right after another one ("被ダメージ+25%（ボスは+15%）") reads like that one: drop the earlier number and the bracket
    // (and one straight after a separator, "クールタイム-3%／-6%／-10%", like the one before it)
    const bits = before.split(SEP);
    while (bits.length > 1 && /^\s*(最大)?\s*$/.test(bits[bits.length - 1])) { bits.pop(); bits[bits.length - 1] = bits[bits.length - 1].replace(/[+\-−＋]?\d+(?:\.\d+)?[%％秒m]?\s*$/, ''); }
    // ("コイン3枚を消費して威力+120%": what is paid is not what is raised)
    const clause = bits.pop().replace(/[+\-−＋]?\d+(?:\.\d+)?[^\d（]*（[^）]*$/, '').replace(/^.*を消費して/, '');
    const near = clause.slice(-10);
    // a foe's own stat: "敵の" followed straight by the stat name (not "敵の状態異常ごとに与ダメージ+10%", not "敵が3体以下で与ダメージ+40%")
    const enemy = /敵(の|全体の)[^、・。]{0,12}$/.test(clause) && (!/与ダメージ|へのダメージ/.test(clause) || /敵の与ダメージ\s*$/.test(clause));
    // how fast a thing runs down: a cooldown's is a gain, ammunition's is a loss ("クールタイムの減る速さ…+50%")
    if (/減る速さ/.test(clause)) return /クールタイム|CT/.test(clause) ? 'higher' : 'lower';
    if (/(落ちる|遅くな|下がる|低下|減る)/.test(clause)) return 'bad';
    // what is done TO a foe ("当たった敵は1秒間移動速度-40%", "敵に…その属性の耐性-30%") is a gain when it goes down
    if ((/(敵は|鈍化)/.test(sent) && /(移動速度|攻撃速度|動き)\s*$/.test(clause)) || (/敵(は|に)/.test(sent) && /耐性\s*$/.test(clause))) return 'lower';
    if (foe) return /(被ダメージ|受けるダメージ|装甲)/.test(clause) ? 'higher' : 'lower';
    let lower = LOWER_BETTER.test(clause);
    if (REDUCER.test(near.replace(/[\s:：]+$/, ''))) return 'up'; // reducing a bad thing (as a gain) written "+"
    // "受けるダメージ" on a foe (a mark, a weakness) is a gain; on the player it is a loss
    // (so is 被ダメージ put on a foe: "命中した敵に被ダメージ+60%", "浴びた敵は20秒間被ダメージ+40%", "被ダメージ+60%の刻印" - not "敵からの被ダメージ", which is yours)
    const foeTakes = (/受けるダメージ/.test(clause) && /(敵|刻印|弱点)/.test(whole)) || (/アーマーブレイク/.test(whole) && /(^|から\s*)?被ダメージが|^\s*から\s*$|被ダメージ\s*$/.test(clause)) || (/被ダメージ\s*$/.test(clause) && (/敵(は|に|を)/.test(clause) || /^の刻印/.test(after || '')));
    if (foeTakes) lower = false;
    // for a foe's own stat a higher value is worse for the player, except the rate at which it acts (interval / cooldown), where lower is worse
    if (enemy && !foeTakes) lower = !lower;
    return lower ? 'lower' : 'higher';
  };
  // a flat 最大HP+N in a text, as much as it gives your class (基礎HP/100 times: classes.js CL.hpK, Player.recalc); a percentage stays as it is
  U.hpText = (s) => { const k = G.Classes && G.player ? G.Classes.hpK() : 1; return k === 1 || !s ? s : String(s).replace(/(最大HP\s?[+\-−]|合計\+|最大\+)(\d+)(?![\d.%％])/g, (a, w, n) => w + Math.round(n * k)); };
  U.descHTML = (s, opt) => {
    const whole = U.hpText(String(s || '')), lines = [];
    for (const raw of U.esc(whole).split(NL)) {
      const m = /^【(代償|報酬)】(.*)$/.exec(raw), kind = m && m[1], body = m ? m[2] : raw;
      const parts = body.replace(/。(?=.)/g, '。' + NL).split(NL).flatMap((t) => { const tok = t.split(/(・|(?<!秒間)、)/); const out = [tok[0]]; for (let k = 2; k < tok.length; k += 2) { if (/\d/.test(out[out.length - 1]) && /\d/.test(tok[k])) out.push(tok[k]); else out[out.length - 1] += tok[k - 1] + tok[k]; } return out; });
      let said = '';
      parts.forEach((t, k) => {
        if (!k || /。$/.test(parts[k - 1])) said = '';
        const h = t.replace(NUM, (all, g, off) => {
          const sign = /^[+＋]/.test(g) ? 1 : /^[\-−]/.test(g) ? -1 : 0;
          let cls = 'cd-n';
          if (sign) {
            const tone = kind === '代償' ? 'bad' : kind === '報酬' ? 'good' : (() => { const t2 = U.numTone(t.slice(0, off), whole, t.slice(off + g.length), said + t.slice(0, off), opt && opt.foe); return t2 === 'bad' ? 'bad' : t2 === 'up' ? (sign > 0 ? 'good' : 'bad') : (sign > 0) === (t2 === 'higher') ? 'good' : 'bad'; })();
            cls += tone === 'good' ? ' up' : ' dn';
          }
          return `<b class="${cls}">${g}</b>`;
        });
        said += t;
        if (opt && opt.inline) lines.push(kind ? `<b class="${kind === '代償' ? 'cost-tag' : 'reward-tag'}">${kind === '代償' ? '⚠ 代償' : '✦ 報酬'}</b>${h}` : h);
        else if (kind === '代償') lines.push(`<span class="cost-line">${k === 0 ? '<b class="cost-tag">⚠ 代償</b>' : ''}${h}</span>`);
        else if (kind === '報酬') lines.push(`<span class="reward-line">${k === 0 ? '<b class="reward-tag">✦ 報酬</b>' : ''}${h}</span>`);
        else lines.push(h);
      });
    }
    return lines.join(opt && opt.inline ? ' ' : '<br>');
  };
  // fn, once what it says can be read: while the game still loads, the screen is dark between areas or the page is out of sight, it waits
  U.whenSeen = (fn) => {
    const has = (id, c) => { const e = document.getElementById(id); return !!e && e.classList.contains(c); };
    if (!G.ui || !G.ui.el || !has('loading', 'done') || has('fade', 'on') || document.hidden) setTimeout(() => U.whenSeen(fn), 500); else fn();
  };
  U.V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0); // (the short Vector3 every module uses)
  U.esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  class RNG {
    constructor(seed) { this.s = (seed >>> 0) || 0x9e3779b9; }
    next() { let t = (this.s = (this.s + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    range(a, b) { return a + (b - a) * this.next(); }
    int(a, b) { return Math.floor(a + (b - a + 1) * this.next()); }
    pick(a) { return a[Math.floor(this.next() * a.length)]; }
    chance(p) { return this.next() < p; }
    shuffle(a) { return U.shuffle(a, () => this.next()); }
    weighted(arr, wf) { return U.weighted(arr, wf, () => this.next()); }
    fork(salt) { return new RNG(U.hashStr(this.s + ':' + salt)); }
  }

  const listeners = {};
  G.on = (n, f) => { (listeners[n] = listeners[n] || []).push(f); };
  G.emit = (n, a) => { const l = listeners[n]; if (l) for (const f of l) f(a); };

  // (color: the light a thing gives off in the world; ui: its colour on every screen, the same as css/nui.css .nu-r-*)
  G.RARITY = {
    common: { name: 'コモン', color: '#b8b2a7', ui: '#A9A297', w: 60, tier: 0 },
    uncommon: { name: 'アンコモン', color: '#6fbf62', ui: '#70B563', w: 32, tier: 1 },
    rare: { name: 'レア', color: '#4d9be6', ui: '#5B9CDB', w: 15, tier: 2 },
    epic: { name: 'エピック', color: '#b06be0', ui: '#AC74DC', w: 6, tier: 3 },
    legendary: { name: 'レジェンダリー', color: '#f0a030', ui: '#EE9A2E', w: 2, tier: 4 },
    mythic: { name: 'ミシック', color: '#ff4a1a', ui: '#FF6B35', w: 0.3, tier: 5 }, // above legendary: a red-orange, set apart from legendary's yellow-orange
    cursed: { name: '呪い', color: '#d0405a', w: 0, tier: 0 },
  };
  G.RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
  // rarity weight scaled by progress & luck
  G.rarityWeight = (r, area, luck) => G.rarityWeightD(r, G.Run && G.game && G.game.run ? G.Run.depthArea(area || 1) : (area || 1), luck);
  // the same, for an explicit depth (drops use their own "loot depth", see runplan.js)
  // (myth: [from, full] - the depths mythic opens between, for a kind of thing that keeps its own: the valuables, inventory.js IV.VAL_MYTH)
  G.rarityWeightD = (r, d, luck, myth) => {
    const t = G.RARITY[r].tier;
    const prog = Math.min(1, d / 30);
    // epic and legendary only show up deep down: epic from about depth 7 (fully open at 22), legendary from 15 (fully open at 34), mythic from 30 (fully open at 50)
    const ramp = (a, b) => Math.max(0, Math.min(1, (d - a) / (b - a)));
    const gate = t === 3 ? ramp(7, 22) : t === 4 ? ramp(15, 34) : t >= 5 ? (myth ? ramp(myth[0], myth[1]) : ramp(30, 50)) : 1;
    return G.RARITY[r].w * Math.pow(1 + prog * 1.6 + (luck || 0) * 0.5, t) * gate;
  };
  G.ELEM = {
    fire: { name: '炎上', icon: '🔥', color: '#FF8A2B' }, // (statuses: the elements of element.js are their own thing)
    frost: { name: '鈍化', icon: '❄️', color: '#6E97FF' },
    shock: { name: '感電', icon: '⚡', color: '#FFE04A' },
    poison: { name: '毒', icon: '☠️', color: '#A9D62B' },
    explosive: { name: '爆発', icon: '💥', color: '#ffb050' },
  };

  // shared temp vectors (created lazily once THREE exists)
  G.tmp = {};
  G.initTmp = () => {
    const V = THREE.Vector3;
    G.tmp = { v1: new V(), v2: new V(), v3: new V(), v4: new V(), v5: new V(), q1: new THREE.Quaternion(), m1: new THREE.Matrix4(), e1: new THREE.Euler() };
  };

  // persistent save
  const SAVE_KEY = 'abyssal_descent_save_v1';
  // Another page of the game open beside this one (a second tab, a second player on the same machine) writes the same key. So a write
  // takes in what is stored at that moment: of the codex and the records, the larger of each count is kept (an entry, a best, a clear),
  // and nothing the other page wrote is lost. Of the rest - each setting by itself, each other part of the save - what this page has not
  // changed since it last read or wrote it is left as the other page has it (theirs). A wipe of the progress (reset) is written as it is
  // and counted (data.wiped): a page still holding what was wiped drops it at its next write, and does not put it back.
  // (b the newer: numbers the larger of the two, objects key by key, anything else the newer one)
  const more = (a, b) => {
    if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
      const o = {}; for (const k in a) o[k] = a[k]; for (const k in b) o[k] = k in a ? more(a[k], b[k]) : b[k]; return o;
    }
    return b === undefined ? a : b;
  };
  const PROG = ['codex', 'records'];
  const fold = (old, cur) => {
    for (const k of PROG) if (old && old[k] !== undefined) cur[k] = cur[k] === undefined ? old[k] : more(old[k], cur[k]);
    // (parts of the save with a way of their own to be taken together - the run times, runclock.js: the fastest is the smaller)
    if (G.saveMerge && old) for (const k in G.saveMerge) if (old[k] !== undefined) cur[k] = cur[k] === undefined ? old[k] : G.saveMerge[k](old[k], cur[k]);
    return cur;
  };
  // old: as stored now, by another page; cur: this page's, written over in place; was: this page's as it last read or wrote it
  const txt = JSON.stringify;
  const theirs = (old, cur, was, skip) => {
    for (const k of new Set(Object.keys(old).concat(Object.keys(cur)))) if (!(skip && skip(k)) && txt(cur[k]) === txt(was[k])) { if (k in old) cur[k] = old[k]; else delete cur[k]; }
  };
  const isProg = (k) => PROG.includes(k) || !!(G.saveMerge && k in G.saveMerge);
  // (an older save of the shared game kept a key of its own: what it holds is taken in once, the larger of each, and it is removed)
  try {
    const OLD = 'abyssal_descent_coop_v1', was = localStorage.getItem(OLD);
    if (was !== null) { const cur = localStorage.getItem(SAVE_KEY), w = JSON.parse(was); if (w && typeof w === 'object') localStorage.setItem(SAVE_KEY, JSON.stringify(cur ? fold(w, JSON.parse(cur)) : w)); localStorage.removeItem(OLD); }
  } catch (e) { /* unreadable: both left as they are */ }
  G.save = {
    data: null,
    defaults() {
      return {
        settings: { sens: 1.0, adsSens: 0.8, fov: 100, volume: 0.8, bgm: 0.6, quality: 'high', sound: 'new', dmgNums: true, crouchToggle: false, sprintTap: true, autoSprint: false, invertY: false, castRelease: false, shake: 1.0, bob: 1.0, bright: 1.0, motionBlur: true, fullscreen: true, showFps: false, showSpeed: false, askTutorial: true, downLog: true, fpsCap: 0, autoQ: 0 },
        codex: { enemies: {}, kills: {}, items: {}, buffs: {}, bosses: {} },
        records: { bestArea: 0, bestKills: 0, runs: 0, totalKills: 0, bestCoins: 0 },
      };
    },
    load() {
      let d = null;
      // (one that cannot be read is put aside before the next write takes its place: SAVE_KEY + '_bad')
      let raw = null; const bad = () => { d = null; try { if (raw) localStorage.setItem(SAVE_KEY + '_bad', raw); } catch (e) { /* no room for it */ } };
      try { raw = localStorage.getItem(SAVE_KEY); d = JSON.parse(raw || 'null'); if (d && (typeof d !== 'object' || Array.isArray(d))) bad(); } catch (e) { bad(); }
      const def = this.defaults();
      // (no save at all: a first visit. The graphics step is picked for the machine once, autoq.js; a save from before keeps its own)
      if (!d) { d = def; d.settings.autoQ = { st: 'wait' }; }
      d.settings = Object.assign(def.settings, d.settings || {});
      d.codex = Object.assign(def.codex, d.codex || {});
      d.records = Object.assign(def.records, d.records || {});
      this.data = d;
      this._raw = raw; this._mem = raw || '{}'; // (what is stored, and what this page holds: as last read or written)
      return d;
    },
    write() {
      try {
        let v = txt(this.data), mem = v; // (mem: what this page holds, taken as written only once the browser has taken it - refused, the next write still knows what was changed here)
        const st = localStorage.getItem(SAVE_KEY);
        if (st && (st !== this._raw || st !== this._mem)) { // (the same as both: no other page has a hand in it)
          try {
            const old = JSON.parse(st), was = JSON.parse(this._mem || '{}');
            if (!this._wipe && (old.wiped | 0) > (this.data.wiped | 0)) {
              const def = this.defaults(); this.data.wiped = old.wiped;
              for (const k of PROG.concat(Object.keys(G.saveMerge || {}))) { if (old[k] !== undefined || def[k]) this.data[k] = Object.assign(def[k] || {}, old[k]); else delete this.data[k]; }
              mem = v = txt(this.data);
            }
            const cur = JSON.parse(v);
            if (!this._allSet && old.settings && cur.settings) theirs(old.settings, cur.settings, was.settings || {});
            if (!this._wipe) { theirs(old, cur, was, (k) => k === 'settings' || k === 'meta' || k === 'wiped' || isProg(k)); fold(old, cur); }
            v = txt(cur);
          } catch (e) { /* written as it is */ }
        }
        localStorage.setItem(SAVE_KEY, v); this._raw = v; this._mem = mem; this.refused = false;
      } catch (e) { this.failed(); /* storage unavailable */ }
    },
    // a write the browser refused (no room left, or its storage shut off): said once a page - what is played on would be lost unseen
    // (refused: the last write was not taken; runRefused: the last record of a run, game.js GM.saveRun - what the closing screen says goes by it, ui.js UI.quitScreen)
    failed(run) {
      this[run ? 'runRefused' : 'refused'] = true;
      if (this._told) return;
      this._told = true; U.whenSeen(() => G.ui.toast('⚠ 保存に失敗　ブラウザの保存設定と空き容量を確認', 'warn'));
    },
    // what: 'settings' (options and key bindings), 'progress' (codex, records, clears, the saved run) or 'all'. The page reloads afterwards.
    reset(what) {
      const def = this.defaults(), was = this.data.settings, was0 = this.data.wiped;
      if (what === 'settings' || what === 'all') { this.data.settings = def.settings; this.data.settings.autoQ = { st: 'wait' }; } // (the graphics step picked for the machine again, as on a first visit: autoq.js)
      // (the settings alone: what is kept among them but is how far one is - the run the title goes on with, the difficulty and the class chosen - stays)
      if (what === 'settings') for (const k of ['hallSlot', 'hallDiff', 'lastClass', 'lobbyAsked']) if (was && was[k] !== undefined) this.data.settings[k] = was[k];
      if (what === 'progress' || what === 'all') {
        this.data.codex = def.codex; this.data.records = def.records; delete this.data.runlog;
        // (all: whatever else is kept beside them goes too - the guide's steps, sets of gear, what is not to be picked up. The merits are cleared by meta.js)
        if (what === 'all') for (const k of Object.keys(this.data)) if (!(k in def) && k !== 'meta') delete this.data[k];
        let n = 0; try { n = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}').wiped | 0; } catch (e) { /* unreadable */ }
        this.data.wiped = Math.max(n, was0 | 0) + 1;
        try { for (const k of ['abyss_run_v1', 'abyss_run_v1_s2', 'abyss_run_v1_s3', 'abyss_hallkit_v1']) localStorage.removeItem(k); } catch (e) { /* ignore */ }
      }
      // (_wipe: a write takes in the larger of each count already stored - write() above; a wipe is written as it is. _allSet: the settings are)
      this._dirty2 = false; this._wipe = what !== 'settings'; this._allSet = what !== 'progress'; this.write(); this._wipe = this._allSet = false;
    },
    mark(kind, id, n) {
      if (kind === 'items' && G.attBase) id = G.attBase(id); // (a part of the starting kit is written down as the part it is: data_weapons.js G.kitAtt)
      const c = this.data.codex[kind]; if (!c) return;
      const first = !c[id];
      c[id] = (c[id] || 0) + (n || 1);
      if (first) this._dirty = true;
      this._dirty2 = true;
    },
  };
  G.save.load();
  setInterval(() => { if (G.save._dirty2) { G.save._dirty2 = false; G.save.write(); } }, 5000);

  G.U = U;
  G.RNG = RNG;

  // ---------------- a fault in one part of the game ----------------
  // What throws stops itself, not the frame: the parts after it go on and the picture is drawn (game.js PARTS, one foe of enemies.js, one
  // guardian of multiboss.js, one thing of combat.js). It is said once for each place and message, in the console and at the screen's foot
  // for a while; G.faults counts the rest
  const seen = new Set(); G.faults = 0;
  G.fault = function (where, e) {
    G.faults++; const m = String((e && e.message) || e), k = where + '|' + m; if (seen.has(k) || seen.size > 60) return; seen.add(k);
    console.error(e);
    const f = document.getElementById('fatal'); if (!f) return;
    const d = document.createElement('div'); d.innerHTML = '⚠ ' + U.esc(where + '：' + m) + '<br><small>' + U.esc(((e && e.stack) || '').split('\n').slice(0, 3).join(' | ')) + '</small>';
    f.classList.remove('hidden'); f.appendChild(d); setTimeout(() => { d.remove(); if (!f.firstElementChild) f.classList.add('hidden'); }, 20000);
  };
  // a list's own thing that throws again and again is taken off it: gone after 20 frames of it, a third of a second
  G.faultOf = function (where, e, list, it, off) {
    G.fault(where, e); if (!it || (it._bad = (it._bad || 0) + 1) < 20) return;
    const i = list.indexOf(it); if (i < 0) return; list.splice(i, 1); try { if (off) off(it); } catch (er) { /* already gone */ }
  };
})();
