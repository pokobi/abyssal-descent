'use strict';
// Encyclopedia of every buff, weapon, attachment, item, skill, monster and boss (with live 3D previews).
(function () {
  const CX = (G.codex = {});
  CX.DEF_NOTE = '敵はみな防御力でダメージを抑える。防御ダウン・防御無視の合計100%でダメージ+100%。';
  const U = G.U;
  const onPhone = () => document.documentElement.classList.contains('m');
  let view = null, ctx = null, scene = null, cam = null, model = null, raf = 0, canvas = null, animState = null;
  const TABS = [
    ['buff', '🌟 加護', () => G.BUFFS.filter((b) => !b.skill)],
    ['weapon', '🔫 武器', () => G.WEAPONS],
    ['melee', '🗡️ 近接武器', () => G.MELEE.filter((m) => !m.legacy)],
    ['attachment', '🔩 アタッチメント', () => G.ATTACHMENTS],
    ['item', '🧪 アイテム', () => (G.Flask ? [G.Flask.entry()] : []).concat(G.Medkit ? [G.Medkit.entry()] : [], G.ITEMS)],
    ['armor', '🛡️ 防具', () => G.ARMOR],
    ['valuable', '💰 金品', () => G.VALUABLES],
    ['skill', '🔮 スキル', () => G.SKILLS],
    ['ult', '🌟 アルティメット', () => G.ULTS],
    ['enemy', '👹 敵', () => G.ENEMIES.filter((e) => !extraHidden('enemy', e) && !nowhere(e))],
    ['hunt', '⚔️ 強敵', () => G.BOSSES.filter((b) => huntFoe(b) && !(G.RETIRED_BOSSES || []).includes(b.id) && !b.codexHide)], // (those of the elite hunt, js/hunt.js: no guardians now, a tab of their own; their record is the guardians' - codex.bosses)
    ['boss', '👑 ボス', () => G.BOSSES.filter((b) => ownGuardian(b) && !(G.RETIRED_BOSSES || []).includes(b.id) && !b.codexHide && !extraHidden('boss', b)).concat(G.BossAbyss ? G.BossAbyss.entries().filter((b) => !extraHidden('boss', b)) : [])], // (codexHide: kept in the game, left out of the codex - its record kept; the deep guardians: entries of their own, bossabyss.js)
    ['stage', '🗺️ フィールド', () => stages()],
    ['depth', '🌀 深淵', () => G.Depth.CODEX],
    ['rx', '🌈 属性反応', () => G.Elem.CODEX],
    ['rec', '🏆 記録', () => recList()],
  ];
  // the records: the whole game's, then each class's (save records, records.byClass)
  const recList = () => [{ id: 'rec_all', name: '全体', icon: '🏆', rarity: 'legendary', rec: '' }].concat(G.Classes ? G.Classes.LIST.map((c) => ({ id: 'rec_' + c.id, name: c.name, icon: c.icon, rarity: 'rare', rec: c.id })) : []);
  // the difficulties cleared and how often (keys of records.clears: easy / normal / hard / extraN)
  // A difficulty passed by a harder clear counts as cleared (runplan.js R.cleared): it shows a mark instead of a count
  const clearRows = (cl) => {
    const R = G.Run, D = R.DIFFS, v = R.clearView(cl || {}), x = R.topExtra(cl || {});
    const ks = ['easy', 'normal', 'hard'].concat(Array.from({ length: x }, (_, i) => 'extra' + (i + 1)));
    const rows = ks.map((k) => { const d = R.look(k.startsWith('extra') ? { id: 'extra', lv: +k.slice(5) } : { id: k }), on = k in v, n = v[k] || 0; return `<div class="si-stat"><span>${d.icon} ${d.label}</span><b style="color:${on ? d.col : '#5a5048'}">${n ? n + ' 回' : on ? '✓' : '—'}</b></div>`; });
    return rows.join('');
  };
  function recDetail(o) {
    const R = G.save.data.records, st = (k, v) => `<div class="si-stat"><span>${k}</span><b>${v}</b></div>`;
    let h = `<div style="--rc:${G.ui.R(o.rarity)}"><div class="cd-icon">${o.icon}</div><div class="cd-name">${U.esc(o.name)}の記録</div><div class="cd-desc">`;
    if (!o.rec) {
      h += st('🎲 挑戦回数', U.fmt(R.runs || 0)) + st('🗺️ 最深エリア', R.bestArea || 0) + st('💀 一度の最多撃破', U.fmt(R.bestKills || 0)) + st('☠ 累計撃破', U.fmt(R.totalKills || 0)) + st('🪙 一度の最多獲得コイン', U.fmt(R.bestCoins || 0));
      h += `<h3 style="margin:12px 0 4px">クリア</h3>${clearRows(R.clears)}`;
    } else {
      const c = (R.byClass || {})[o.rec];
      h += st('🗺️ 最深エリア', c ? c.bestArea || 0 : '—');
      h += `<h3 style="margin:12px 0 4px">クリア</h3>${clearRows(c && c.clears)}`;
    }
    h += fastRows(o.rec);
    return h + '</div></div>';
  }
  // the fastest clear of each difficulty (runclock.js): of every class, or of the one class
  function fastRows(cls) {
    const RC = G.RunClock, R = G.Run, D = R.DIFFS; if (!RC) return '';
    const best = (G.save.data.runlog && G.save.data.runlog.best) || {};
    const ks = Object.keys(best).sort((a, b) => (a.startsWith('extra') ? 3 + +a.slice(5) : ['easy', 'normal', 'hard'].indexOf(a)) - (b.startsWith('extra') ? 3 + +b.slice(5) : ['easy', 'normal', 'hard'].indexOf(b)));
    const rows = ks.map((k) => { const b = RC.best(k, cls || null), d = (D[k] || /^extra\d+$/.test(k)) && R.look(k.startsWith('extra') ? { id: 'extra', lv: +k.slice(5) } : { id: k }); return b && d ? `<div class="si-stat"><span>${d.icon} ${d.label}</span><b>⏱ ${U.time(b.t)}</b></div>` : ''; }).join('');
    return rows ? `<h3 style="margin:12px 0 4px">最速クリア</h3>${rows}` : '';
  }
  // a guardian is a field's own (runplan.js R.FIELD_BOSS); the older ones are met in the elite hunt alone (hunt.js H.OK) and are listed
  // as 強敵; one that is neither is met nowhere and is left out (its record kept)
  const ownGuardian = (b) => Object.values((G.Run && G.Run.FIELD_BOSS) || {}).includes(b.id);
  const huntFoe = (b) => !ownGuardian(b) && !!(G.Hunt && G.Hunt.OK.includes(b.id));
  const bossy = (t) => t === 'boss' || t === 'hunt';
  let tab = 'buff', sel = null, query = '', backFn = null;
  // The hidden top difficulty (エクストラ) does not exist for a player who has not cleared Hard: what only belongs to it (the abyssal variants of the
  // monsters, the last guardian and its avatar) is left out of the lists altogether, and no text names the mode. A foe that was met anyway stays listed.
  const extraOpen = () => G.Run.unlocked('extra', 1);
  function extraHidden(kind, o) {
    if (extraOpen()) return false;
    const only = (kind === 'boss' && (o.id === 'sovereign' || o.id === 'sovereign2' || !!o.abyss)) || (kind === 'enemy' && o.variant === 'abyss');
    return only && !disc(kind, o);
  }
  // A foe that comes nowhere is left out as well, as a guardian met nowhere is (one met before stays listed): the variant of a field's own
  // foe waiting for a depth that field never lies at, whatever the difficulty (game.js enemyPool), and the chest that bites while the room
  // it is met in is off the gates (areas.js)
  let DEEP = null;
  function deepest() {
    const R = G.Run, keep = R.cur, out = {};
    try {
      for (const id in R.DIFFS) {
        R.set(id, R.XMAX);
        for (let n = 1; n <= R.areas(); n++) if (!R.isBoss(n) && !R.isPrep(n)) { const k = R.seg(n), dn = R.depthArea(n); for (const f of R.drawPool(R.DIFFS[id].segs[k][0], R.DIFFS[id], k)) out[f] = Math.max(out[f] || 0, dn); }
      }
    } finally { R.cur = keep; }
    return out;
  }
  function nowhere(e) {
    if (e.id === 'mimic_trap') return !!(G.Areas.TYPES.vault && G.Areas.TYPES.vault.off) && !disc('enemy', e);
    if (!e.fields || !e.base) return false;
    DEEP = DEEP || deepest();
    return Math.max(...e.fields.map((f) => DEEP[f] || 0)) < e.unlockK * 5 + 1 && !disc('enemy', e);
  }
  // sorting: the way the list is ordered is chosen in the header (kept between visits). A tab offers the modes that mean something for it.
  const SORTS = {
    rarity: ['レアリティ 低い順'],
    rarityHi: ['レアリティ 高い順'],
    cat: ['種類順'],
    name: ['名前順'],
    kind: ['種類順'],
    area: ['出現が早い順'],
    disc: ['未発見を先に'],
    def: ['標準の並び'],
  };
  const TAB_SORTS = { enemy: ['kind', 'area', 'name', 'disc', 'def'], boss: ['def', 'name', 'disc'], hunt: ['def', 'name', 'disc'], stage: [], depth: [], rx: [], rec: [] };
  const sortsOf = (t) => TAB_SORTS[t] || ['rarity', 'rarityHi', 'cat', 'name', 'disc', 'def'];
  const sortMode = () => { const m = G.save.data.settings.cxSort, ok = sortsOf(tab); return ok.includes(m) ? m : ok[0]; };
  const tierOf = (o) => (G.RARITY[o.rarity] ? G.RARITY[o.rarity].tier : -1);
  const catOf = (t, o) => {
    if (t === 'armor') return String((G.ARMOR_SLOTS.findIndex((x) => x.id === o.slot) + 100)) + (o.mat || '');
    if (t === 'attachment') return String(Object.keys(G.ATT_SLOTS).indexOf(o.slot) + 100);
    if (t === 'buff') return String(Object.keys(G.BUFF_CAT).indexOf(o.cat) + 100);
    return String(o.cat || o.mcat || o.slot || '');
  };
  const ja = new Intl.Collator('ja');
  function sorted(a) {
    const m = sortMode(); if (m === 'def') return a;
    const idx = new Map(a.map((o, i) => [o, i]));
    const hidden = (o) => secret(tab, o);
    // a leading emoji does not decide the place of a name
    const plain = (o) => String(o.name || '').replace(/^[^\p{L}\p{N}]+/u, '');
    const byName = (x, y) => ja.compare(plain(x), plain(y));
    // monsters: grouped by kind (hound, skeleton ...) in the order the kinds are written in, each group from the lowest rarity up
    const kindIdx = new Map(); for (const e of G.ENEMIES) if (!kindIdx.has(e.plan)) kindIdx.set(e.plan, kindIdx.size);
    // (of one kind, a field's own foe is a group of itself with its variants, after the ones met anywhere)
    const kin = (o) => (o.fieldFoe ? idx0.get(o.base || o.id) : -1), idx0 = new Map(G.ENEMIES.map((e, i) => [e.id, i]));
    // (the depth it comes from: a field's own after all of them, whatever its variant's)
    const from = (o) => (o.fields ? 9 + (o.base ? 1 + o.unlockK : 0) / 100 : o.unlockK ?? 9);
    const cmp = {
      kind: (x, y) => (kindIdx.get(x.plan) ?? 99) - (kindIdx.get(y.plan) ?? 99) || kin(x) - kin(y) || tierOf(x) - tierOf(y) || (x.unlockK ?? 0) - (y.unlockK ?? 0) || byName(x, y),
      rarity: (x, y) => tierOf(x) - tierOf(y) || catOf(tab, x).localeCompare(catOf(tab, y), 'ja', { numeric: true }) || byName(x, y),
      rarityHi: (x, y) => tierOf(y) - tierOf(x) || catOf(tab, x).localeCompare(catOf(tab, y), 'ja', { numeric: true }) || byName(x, y),
      cat: (x, y) => catOf(tab, x).localeCompare(catOf(tab, y), 'ja', { numeric: true }) || tierOf(y) - tierOf(x) || byName(x, y),
      name: byName,
      area: (x, y) => from(x) - from(y) || byName(x, y),
      disc: (x, y) => (disc(tab, x) ? 1 : 0) - (disc(tab, y) ? 1 : 0) || tierOf(y) - tierOf(x) || idx.get(x) - idx.get(y),
    }[m];
    // an unmet monster / guardian shows no name, so it is never placed by its name: it keeps its own order after the known ones (before them when "未発見を先に")
    const known = a.filter((o) => !hidden(o)), unk = a.filter(hidden);
    if (m === 'disc') return unk.concat(known.sort(cmp));
    if (m === 'area') return known.concat(unk).sort((x, y) => from(x) - from(y) || (hidden(x) - hidden(y)) || (hidden(x) ? idx.get(x) - idx.get(y) : byName(x, y)));
    return known.sort(cmp).concat(unk);
  }
  const disc = (kind, o) => {
    const c = G.save.data.codex;
    if (kind === 'enemy') return !!c.enemies[o.id];
    if (bossy(kind)) return !!c.bosses[o.id];
    if (kind === 'stage') return !!G.save.data.codex.items['stage_' + o.key];
    if (kind === 'buff') return !!c.buffs[o.id];
    if (kind === 'rec') return true;
    if (o.kind === 'flask' || o.kind === 'kit') return true;
    return !!c.items[o.id];
  };
  CX.disc = disc; // (met or not, as the codex says it: also what the hall's rack offers, js/armory.js)
  // not yet met: monsters and guardians are hidden completely (name, icon, model, text); everything else is shown as it is
  const SECRET = new Set(['enemy', 'boss', 'hunt']);
  const secret = (kind, o) => SECRET.has(kind) && !disc(kind, o);
  // the tabs in groups: the group's row above, its own tabs below (each group opens on the tab last open in it)
  const GROUPS = [['power', '加護・技', ['buff', 'skill', 'ult']], ['gear', '装備', ['weapon', 'melee', 'attachment', 'armor']], ['goods', '道具', ['item', 'valuable']],
    ['foes', '敵', ['enemy', 'hunt', 'boss']], ['world', '環境', ['stage', 'depth', 'rx']], ['rec', '記録', ['rec']]];
  const groupOf = (t) => GROUPS.find((g) => g[2].includes(t)) || GROUPS[0];
  const lastIn = {};
  const plainName = (s) => String(s).replace(/^[^\p{L}\p{N}]+/u, '').trim();
  CX.open = function (back) {
    if (G.NuCodex) return G.NuCodex.open(back); // (the PC's own: js/nuicodex.js)
    backFn = back;
    const ent = TABS.filter((t) => t[0] !== 'rec'); // (the records are not things to find)
    const total = ent.reduce((a, t) => a + t[2]().length, 0);
    const found = ent.reduce((a, t) => a + t[2]().filter((o) => disc(t[0], o)).length, 0);
    const HU = G.HallUI, gr = groupOf(tab); lastIn[gr[0]] = tab;
    const groups = GROUPS.map((g) => `<button class="cx-grp${g === gr ? ' on' : ''}" data-g="${g[0]}">${g[1]}</button>`).join('');
    // (every tab is on the page - the ones of other groups put away - so that a tab is found and pressed by its name from anywhere)
    const tabs = TABS.map((t) => `<span class="cx-tab ${t[0] === tab ? 'on' : ''}${gr[2].includes(t[0]) ? '' : ' cx-off'}" data-t="${t[0]}">${plainName(t[1])}<span class="cx-count">${t[2]().length}</span></span>`).join('');
    const sort = sortsOf(tab).length > 1 ? `<label class="cx-sort">並び順 <select id="cx-sort">${sortsOf(tab).map((k) => `<option value="${k}"${k === sortMode() ? ' selected' : ''}>${SORTS[k][0]}</option>`).join('')}</select></label>` : '<span class="cx-sp"></span>';
    const s = G.ui.screen(`<div class="codex panel cx-panel"><div class="cx-head">${HU ? HU.title('codex', '深淵図鑑') : '<h2>深淵図鑑</h2>'}
      <div class="cx-groups">${groups}</div><div class="cx-tabs${gr[2].length > 1 ? '' : ' cx-one'}">${tabs}</div>
      <div class="cx-tools"><span class="cx-found">発見 <b>${found}</b> / ${total}</span>${sort}<input id="cx-q" placeholder="検索" value="${U.esc(query)}"></div></div>
      <div class="cx-body"><div class="cx-grid" id="cx-grid"></div><div class="cx-detail" id="cx-detail"></div></div>
      <div class="mt-foot cx-foot"><span class="hs-sp"></span><button class="btn" id="cx-back">↩ ${HU ? HU.leaveWord(back) : '戻る'}</button></div></div>`, 'dim');
    s.querySelectorAll('.cx-grp').forEach((el) => el.onclick = () => { const g = GROUPS.find((x) => x[0] === el.dataset.g); if (!g || g === gr) return; tab = lastIn[g[0]] || g[2][0]; sel = null; G.sfx.ui('click'); G.ui._noKeep = true; CX.open(back); });
    s.querySelectorAll('.cx-tab').forEach((el) => el.onclick = () => { tab = el.dataset.t; sel = null; G.sfx.ui('click'); G.ui._noKeep = true; CX.open(back); });
    s.querySelector('#cx-back').onclick = () => { G.sfx.ui('back'); CX.close(); back(); };
    const sq = s.querySelector('#cx-sort');
    if (sq) sq.onchange = () => { G.save.data.settings.cxSort = sq.value; G.save.write(); G.sfx.ui('click'); renderGrid(); };
    const q = s.querySelector('#cx-q');
    q.oninput = () => { query = q.value; renderGrid(); };
    // hidden: "dev" + Enter switches the debug mode on and opens its panel
    q.onkeydown = (e) => {
      if (e.key === 'Escape' && !e.isComposing) return; // (Esc leaves the codex from the box too: game.js presses 戻る. One that only ends a word being composed stays here)
      e.stopPropagation();
      if (e.key !== 'Enter' || q.value.trim().toLowerCase() !== 'dev' || !G.Dev) return;
      query = ''; CX.close(); G.Dev.enable(); G.ui.toast('🛠 デバッグモードを有効にしました（F9 でパネル）', 'good');
      G.Dev.open(back);
    };
    renderGrid();
  };
  CX.close = function () { cancelAnimationFrame(raf); raf = 0; if (model && scene) scene.remove(model); model = null; drop3d(); };
  // the 3D view gone (the codex closed, or a page of it without one): its target and buffer let go, made again for the next model
  // shown. (The reflections are the game's own, G.envTex: not disposed here)
  function drop3d() {
    if (!view) return;
    view.dispose();
    view = ctx = scene = cam = canvas = null; model = null; animState = null;
  }
  function list() {
    const t = TABS.find((x) => x[0] === tab);
    let a = t[2]();
    if (query && tab !== 'rec') { // (the records are no entries to search: always the whole of them)
      const q = query.toLowerCase();
      a = a.filter((o) => !secret(tab, o) && (o.name + (o.desc || '') + (o.cat || '')).toLowerCase().includes(q)); // a hidden monster / guardian is never found by search
    }
    return sorted(a);
  }
  // Where a monster first shows up, per difficulty, in the area numbers the player sees (a run has 14 or 21 areas). The old text printed the internal
  // "depth" (area + the difficulty's depth offset), which runs past 40; the pool of foes is chosen from that depth (game.js enemyPool): a kind is in
  // from depth 5 * unlockK + 1. Extra grows with its level (+2 depth per level): shown for Extra 1.
  const firstSeen = (o) => {
    const home = o.fields ? o.fields.map((f) => G.Run.FIELD_NAME[f] || f).join('・') : ''; // (its field's own: there wherever the field is, a variant of it from its depth on)
    if (home && !o.base) return home;
    if (o.unlockK === undefined) return o.minArea ? `エリア ${o.minArea}〜` : '特定の場所';
    const R = G.Run, keep = R.cur, out = [];
    try {
      for (const [id, lv, label] of [['easy', 0, 'イージー'], ['normal', 0, 'ノーマル'], ['hard', 0, 'ハード'], ['extra', 1, R.label({ id: 'extra', lv: 1 })]].filter((d) => d[0] !== 'extra' || extraOpen())) {
        R.cur = { id, lv };
        let first = 0;
        for (let n = 1; n <= R.areas() && !first; n++) if (!R.isBoss(n) && !R.isPrep(n) && Math.floor((Math.max(1, R.depthArea(n)) - 1) / 5) >= o.unlockK) first = n;
        out.push(first ? `${label} エリア ${first}〜` : null);
      }
    } finally { R.cur = keep; }
    const seen = out.filter(Boolean);
    return seen.length ? (home ? `${home}（${seen.join(' / ')}）` : seen.join(' / ')) : home || '—';
  };
  function renderGrid() {
    const g = document.getElementById('cx-grid'); if (!g) return;
    const a = list();
    // (what is read out is always one of the list: the one picked, else the list's first; with nothing found, nothing)
    sel = (sel && a.find((o) => o.id === sel.id)) || a[0] || null;
    // (an unmet entry shows nothing but its rarity colour)
    G.ui.put(g, a.map((o, i) => secret(tab, o)
      ? `<div class="cx-item undisc ${sel === o ? 'sel' : ''}" data-i="${i}" style="--rc:${G.ui.R(o.rarity || 'epic')}"><span class="ci">❔</span><span class="cn">？？？</span></div>`
      : `<div class="cx-item ${disc(tab, o) ? '' : 'undisc'} ${sel === o ? 'sel' : ''}${o.mythic ? ' myth' : ''}" data-i="${i}" style="--rc:${G.ui.R(o.rarity || 'epic')}"><span class="ci">${o.mat ? G.armorIcon(o) : o.icon}${disc(tab, o) ? G.Elem.badge(o) : ''}${o.vicon ? '<small style="font-size:11px">' + o.vicon + '</small>' : ''}</span><span class="cn">${U.esc(o.name)}</span></div>`).join(''));
    g.querySelectorAll('.cx-item').forEach((el) => el.onclick = () => { sel = a[+el.dataset.i]; G.sfx.ui('click'); g.querySelectorAll('.cx-item').forEach((x) => x.classList.remove('sel')); el.classList.add('sel'); renderDetail(); });
    renderDetail();
  }
  const bar = (ic, label, v, max, txt) => `<div class="r"><span>${ic}</span><span>${label}</span><div class="sbar"><div style="width:${Math.min(100, v / max * 100)}%"></div></div><span class="v">${txt ?? Math.round(v)}</span></div>`;
  // a skill's / an ultimate's numbers (statusui.js SU.skillParts nums) as the codex's rows: a bar against the most of its list, the
  // number; what else it does without a bar
  const SK_IC = { dmg: '💥', dps: '📊', r: '📏', len: '📏', range: '📏', w: '📏', dur: '⏱', charges: '🔋', eff: '✨' }, skTop = {};
  const skMax = (ult, k) => {
    const key = (ult ? 'u' : 's') + k; if (skTop[key]) return skTop[key];
    const mul = ult ? 1 : G.abilities.SKILL_POW_MUL, list = ult ? G.ULTS : G.SKILLS;
    const v = (q) => (k === 'dmg' || k === 'dps' ? (q[k] || 0) * mul : q[k] || 0);
    return (skTop[key] = Math.max(1, ...list.map((o) => v(o.p || {}))));
  };
  // (in the codex the damage first, then the reach, the time, the rest - the cooldown after them all; the status card keeps its own order)
  const skRank = (n) => (n.k === 'dmg' || n.k === 'dps' || /ダメージ/.test(n.lab) ? 0 : n.k === 'r' || n.k === 'len' || n.k === 'range' || n.k === 'w' ? 1 : n.k === 'dur' ? 2 : 3);
  const way = (id) => { const w = G.SkillCast && G.SkillCast.way(id, true); return w ? `<span class="tag">${w[0]}：${U.esc(w[1])}</span>` : ''; };
  const skBars = (sp, ult) => (sp && sp.nums ? sp.nums.slice().sort((a, b) => skRank(a) - skRank(b)).map((n) => {
    const t = (n.hi != null ? G.StatusUI.span(n.v, n.hi, n.dec) : +n.v.toFixed(n.dec ?? (Math.abs(n.v) < 10 ? 1 : 0))) + (n.unit || '');
    return n.k === 'eff' ? `<div class="r cx-eff"><span>${SK_IC.eff}</span><span>${n.lab}</span><span class="v">${t}</span></div>` : bar(SK_IC[n.k], n.lab, n.v, skMax(ult, n.k), t);
  }).join('') : '');
  function renderDetail() {
    const d = document.getElementById('cx-detail'); if (!d) return;
    if (!sel) { G.ui.put(d, '<div class="cd-cat">該当なし</div>'); return; }
    const o = sel;
    if (secret(tab, o)) {
      // a monster / guardian not met yet: nothing but the bare fact
      G.ui.put(d, `<div style="--rc:${G.ui.R(o.rarity || 'epic')}"><div class="cd-icon">❔</div><div class="cd-name">？？？</div><div class="cd-cat">❔ 未発見</div></div>`);
      return;
    }
    if (tab === 'rec') { G.ui.put(d, recDetail(o)); return; }
    const rc = G.ui.R(o.rarity || 'epic');
    const rar = G.RARITY[o.rarity];
    let html = `<div${o.mythic ? ' class="cd-myth"' : ''} style="--rc:${rc}">`;
    const want3d = tab === 'weapon' || tab === 'enemy' || tab === 'melee' || bossy(tab);
    if (want3d) html += `<div id="cx-3d"></div>`; else html += `<div class="cd-icon">${o.mat ? G.armorIcon(o) : o.icon}</div>`;
    html += `<div class="cd-name">${U.esc(o.name)}</div><div class="cd-cat">${rar ? rar.name + ' · ' : ''}${catText(o)}${disc(tab, o) ? ' · ✅ 発見済み' : ' · ❔ 未発見'}</div>${G.Elem.tagOf(o) ? `<div style="text-align:center;margin-top:4px">${G.Elem.chip(o)}</div>` : ''}`;
    // (a skill / an ultimate: the status screen's own card of it at level 0 - the real numbers, statusui.js SU.skillParts)
    let sp = null;
    if ((tab === 'skill' || tab === 'ult') && G.StatusUI && G.StatusUI.skillParts && G.player) { try { sp = G.StatusUI.skillParts(o.id); } catch (e) { console.warn('codex skill', o.id, e); } }
    html += `<div class="cd-desc">${sp ? sp.desc.replace(/([+＋\-−])<b class="sv([^"]*)">/g, '<b class="sv$2">$1').replace(/。(?=.)/g, '。<br>') : U.descHTML(o.desc, { foe: bossy(tab) || tab === 'enemy' })}</div>`;
    // the word explained where it is used (a boon, skill, part, weapon or mutation that strips or keeps the enemy's defence: combat.js C.defK)
    { const tr = o.kind === 'weapon' ? G.traitInfo(o) : null, txt = (o.desc || '') + (o.traitDesc || '') + (tr && tab === 'weapon' ? tr.desc : '');
      if (/防御ダウン|防御無視/.test(txt)) html += `<div style="margin-top:6px;font-size:12px;color:var(--dim)">🛡 ${CX.DEF_NOTE}</div>`; }
    html += `<div class="cd-stats">`;
    if (tab === 'weapon') {
      const s = o;
      html += bar('💥', 'ダメージ', s.dmg * (s.pellets || 1), 320, Math.round(s.dmg) + (s.pellets > 1 ? '×' + s.pellets : ''));
      html += bar('🔁', '連射', s.rpm, 1500, Math.round(s.rpm) + '/分');
      html += bar('📊', 'DPS', s.dmg * (s.pellets || 1) * s.rpm / 60, 450);
      if (G.heatGun(s)) { const ht = G.weapons.heatText(); html += bar('🔥', '過熱まで', G.weapons.HEAT.FILL, 15, ht.fill) + bar('♻️', '過熱で停止', 6 - G.weapons.HEAT.LOCK, 6, ht.lock); } // (無尽: no magazine, no reload)
      else { html += bar('📦', '装弾数', s.mag, 250); html += bar('♻️', 'リロード', 6 - s.reload, 6, s.reload.toFixed(1) + '秒'); }
      html += bar('🎯', '精度', 8 - s.spread, 8, s.spread.toFixed(1) + '°');
      html += s.proj ? bar('📏', '弾速', s.proj.speed, 150, Math.round(s.proj.speed) + 'm/秒') : bar('📏', '射程', s.range, 250, U.n1(s.range) + 'm');
      html += bar('🔭', 'ズーム', s.zoom, 4.5, '×' + s.zoom.toFixed(2));
      html += `<div style="margin-top:8px">${s.auto ? '<span class="tag">🔁 フルオート</span>' : s.burst ? `<span class="tag">🔂 ${s.burst}点バースト</span>` : '<span class="tag">☝️ セミオート</span>'}${s.proj ? '<span class="tag">🚀 投射物</span>' : ''}${s.pierce ? `<span class="tag">➶ 貫通${s.pierce}</span>` : ''}${s.element && G.ELEM[s.element] ? `<span class="tag">${G.ELEM[s.element].icon} ${G.ELEM[s.element].name}付与</span>` : ''}${o.el && G.Elem.BY[o.el] ? `<span class="tag" style="color:${G.Elem.BY[o.el].col}">${G.Elem.BY[o.el].icon} ${G.Elem.BY[o.el].name}属性</span>` : ''}${G.traitInfo(o) ? `<span class="tag">${G.traitInfo(o).icon} ${G.traitInfo(o).name}: ${G.traitInfo(o).desc}</span>` : ''}<span class="tag">🪙 ${s.price ? U.fmt(s.price) : '初期装備'}</span></div>`;
    } else if (tab === 'melee') {
      html += bar('💥', 'ダメージ', o.dmg, 110);
      html += bar('⚡', '攻撃間隔', 1 / o.swing, 5, o.swing.toFixed(2) + '秒');
      html += bar('📊', 'DPS', o.dmg / o.swing, 200);
      html += bar('📏', 'リーチ', o.range, 4.5, U.n1(o.range) + 'm');
      html += bar('🔨', '重撃ダメージ', o.dmg * o.heavy[0], 320, String(Math.round(o.dmg * o.heavy[0])));
      html += bar('🔨', '重撃倍率', o.heavy[0], 3.5, Math.round(o.heavy[0] * 100) + '%');
      html += bar('👟', '移動速度', o.moveMul - 0.6, 0.4, Math.round(o.moveMul * 100) + '%'); // (the knife = x1.00, the top; the bar runs from x0.60)
      if (o.guard) { html += bar('🛡️', '近接防御率', o.guard[0], 1, Math.round(o.guard[0] * 100) + '%'); html += bar('🔧', '近接防御量', o.guard[1], 240, String(Math.round(o.guard[1]))); html += bar('📐', '近接防御範囲', o.guard[2] * 2, 180, o.guard[2] * 2 + '°'); }
      html += `<div style="margin-top:8px"><span class="tag">🔑 ${G.K('w3')} で持ち替え / ${onPhone() ? '射撃：連撃 / 構え：重撃' : '左：連撃 / 右：重撃'}</span>${o.traitDesc ? `<span class="tag">✦ ${o.traitDesc}</span>` : ''}${o.el && G.Elem.BY[o.el] ? `<span class="tag" style="color:${G.Elem.BY[o.el].col}">${G.Elem.BY[o.el].icon} ${G.Elem.BY[o.el].name}属性</span>` : ''}${o.critChance ? `<span class="tag">💢 会心率+${Math.round(o.critChance * 100)}%</span>` : ''}<span class="tag">🪙 ${o.price ? U.fmt(o.price) : '初期装備'}</span></div>`;
    } else if (tab === 'enemy') {
      const lv = Math.max(1, o.minArea);
      html += bar('❤️', 'HP (Lv1)', o.hp, 900);
      html += bar('⚔️', '攻撃 (Lv1)', o.dmg, 60);
      html += bar('👟', '移動速度', o.speed, 12, o.speed.toFixed(1));
      html += bar('📐', 'サイズ', o.size, 1.6, '×' + o.size.toFixed(2));
      html += `<div style="margin-top:8px"><span class="tag">⚔️ 攻撃：${((G.Blame && G.Blame.moves(o)) || []).join('・') || ATK[o.attack] || '-'}</span><span class="tag">🧠 ${AI[o.ai] || o.ai}</span>${(() => { const E = G.Elem, el = o.auFix || o.el; if (!el || !E.BY[el]) return ''; const L = E.BY[el]; return o.auFix ? `<span class="tag" style="color:${L.col}">${L.icon} 常に${L.name}属性（${L.name}に70%耐性）</span>` : `<span class="tag" style="color:${L.col}">${L.icon} ${L.name}属性の攻撃（${L.name}に${Math.round(((o.elRes && o.elRes[el]) || 0) * 100)}%耐性）</span>`; })()}${o.shield ? `<span class="tag">💠 シールド ${Math.round(o.shield * 100)}%</span>` : ''}${o.flyer ? '<span class="tag">🦇 飛行</span>' : ''}${o.elem ? `<span class="tag">${{ fire: '🔥 炎上', frost: '🐌 鈍化', poison: '☠️ 毒', shock: '⚡ 感電' }[o.elem]}を付与</span>` : ''}${o.revive ? '<span class="tag">☠ 復活</span>' : ''}${o.dodge ? '<span class="tag">🌫️ 回避</span>' : ''}${o.frontArmor ? '<span class="tag">🛡 正面装甲</span>' : ''}${o.undead ? '<span class="tag">💀 アンデッド</span>' : ''}<span class="tag">🗺️ 出現 ${firstSeen(o)}</span><span class="tag">☠ 撃破 ${G.save.data.codex.kills[o.id] || 0}</span></div>`;
    } else if (bossy(tab)) {
      // stats from a real instance at its first appearance (same numbers the fight uses)
      // (one of the hunt: as it is there - its size and its blows by hunt.js; its health is a share of the area's foes, so no bar)
      const st = bossStats(o), hk = tab === 'hunt' ? G.Hunt : null, dm = st ? st.dmg * (hk ? hk.dmgK(BOSS_REF) : 1) : 0, sz = st ? st.size * (hk ? hk.kOf(o.id) : 1) : 0;
      if (st) {
        if (!hk) html += bar('❤️', 'HP', st.hp, bossHpMax(), U.fmt(st.hp));
        html += bar('⚔️', '攻撃倍率', dm, 3, Math.round(dm * 100) + '%');
        html += bar('📐', 'サイズ', sz, 14, sz.toFixed(1) + 'm');
        html += `<div style="margin-top:4px;font-size:12px;color:var(--dim)">${hk ? 'HPはエリアの敵の総量で決まる' : '基準：ノーマル・エリア 7'}</div>`;
        if (st.weak.length) html += `<div style="margin-top:6px"><span class="tag">🎯 部位：${st.weak.map(U.esc).join(' / ')}</span></div>`;
      }
      { const E = G.Elem, b = E.BOSS[o.abyss || o.id], k = o.id === 'abyssking' ? E.KING : o.id === 'twins' ? [['fire', 'ice'], ['ice', 'fire']] : b ? [b] : null; if (k) html += `<div style="margin-top:6px">${k.map(([u, w]) => `${u ? `<span class="tag" style="color:${E.BY[u].col}">${E.BY[u].icon} ${E.BY[u].name}属性の攻撃（${E.BY[u].name}に25%耐性）</span>` : ''}${w ? `<span class="tag" style="color:${E.BY[w].col}">${E.BY[w].icon} ${E.BY[w].name}が弱点（+25%）</span>` : ''}`).join('')}${o.id === 'abyssking' ? '<span class="tag">段階ごとに炎→氷→雷</span>' : o.id === 'twins' ? '<span class="tag">片方が炎・片方が氷</span>' : ''}</div>`; }
      html += `<div style="margin-top:6px">${(tab === 'hunt' ? o.mech.filter((m) => !HUNT_NO.test(m)) : o.mech).map((m) => `<div style="padding:4px 0">◆ ${m}</div>`).join('')}</div><div style="margin-top:8px"><span class="tag">⚔ 出現：${tab === 'hunt' ? '精鋭狩り' : o.id === 'sovereign' || o.abyss ? 'エクストラの最終エリア' : o.id === 'sovereign2' ? '真紅の王冠が砕けた後' : bossWhere(o.id)}</span></div>`;
    } else if (tab === 'stage') {
      html += stageDetail(o);
    } else if (tab === 'attachment') {
      html += `<div><span class="tag">${G.ATT_SLOTS[o.slot].icon} スロット：${G.ATT_SLOTS[o.slot].name}</span><span class="tag">🪙 ${U.fmt(o.price)}</span></div>`;
    } else if (tab === 'armor') {
      const S = G.ARMOR_SLOT_BY_ID[o.slot], M = G.ARMOR_MAT_BY_ID[o.mat];
      html += bar('🛡️', '防御力', o.def, 42, String(o.def));
      html += bar('⚖️', '重さ', o.weight, 2.1, o.weight ? String(o.weight) : 'なし');
      html += `<div style="margin-top:8px"><span class="tag">${S.icon} 部位：${S.name}</span><span class="tag">🧵 素材：${M.name}</span><span class="tag">🪙 ${U.fmt(o.price)}</span></div>`;
      html += `<div style="margin-top:6px;font-size:12px;color:var(--dim)">メイン（1つ）</div><div style="display:flex;flex-wrap:wrap;gap:2px 12px">${G.mainPool(o.slot).map((m) => `<span style="color:#ffd890;font-weight:700">◆ ${U.esc(G.mainText({ id: o.id, main: { id: m.id } }))}</span>`).join('')}</div>`;
      if (G.ArmorSet) html += `<div style="margin-top:6px;font-size:12px;color:var(--dim)">セット効果（${M.name}）</div>${G.ArmorSet.lines(o.mat, null)}`;
      html += `<div style="margin-top:6px;font-size:12px;color:var(--dim)">🔧 総耐久 <b style="color:var(--text)">${G.armorMaxDur(o)}</b></div>`;
      { const n = G.ENCH_SLOTS[o.rarity] || 0; html += `<div style="margin-top:6px;font-size:12px;color:var(--dim)">${n ? `エンチャントの枠 <b style="color:#c9a0ff">${'✦'.repeat(n)}</b>（${n}つ）。レアリティが高いほど高い値が出る。防具工房で1枠ずつリロールできる。` : 'エンチャント枠なし'}</div>`; }
    } else if (tab === 'valuable') {
      html += `<div style="margin-top:8px"><span class="tag">💰 売値 ${U.fmt(o.value)}🪙</span><span class="tag">📐 大きさ ${o.size[0]}×${o.size[1]}</span><span class="tag">⚖️ 売却専用</span></div>`;
    } else if (tab === 'item' && o.kind === 'flask') {
      html += `<div><span class="tag">🔑 ${G.K('flask')} で飲む</span><span class="tag">🎒 インベントリの枠を使わない</span></div>`;
      // (the draughts: the same at every difficulty, one for the priest, js/flask.js F.max)
      { const F = G.Flask; if (F) html += `<div style="margin-top:6px;font-size:12px;color:var(--dim)">回数　<b style="color:var(--text)">${F.BASE}（神官は1）</b></div>`; }
    } else if (tab === 'item' && o.kind === 'kit') {
      html += `<div><span class="tag">🔑 ${G.K('flask')} 長押しで薬瓶と持ち替え</span><span class="tag">🎒 インベントリの枠を使わない</span></div>`;
      html += '<div style="margin-top:6px;font-size:12px;color:var(--dim)">功績の台の「救急キット」でラン開始時に1〜3個所持。守護者を倒しても補充されない。</div>';
    } else if (tab === 'item') {
      html += `<div><span class="tag">${G.ITEM_CAT[o.cat].icon} ${G.ITEM_CAT[o.cat].name}</span><span class="tag">🔑 ${o.cat === 'grenade' ? `${G.K('grenade')} で構え→${onPhone() ? '射撃で投擲/構えで下投げ' : '左クリック投擲/右クリック下投げ'}` : (o.passive ? '所持するだけで常時発動' : o.kit ? `インベントリで${o.data.chisel ? '武器' : '防具'}へドラッグ` : o.slot === 'heal' ? `${G.K('flask')} 長押しで選択` : `${G.K('item1')} で使用`)}</span><span class="tag">🪙 ${U.fmt(o.price)}</span></div>`;
    } else if (tab === 'ult') {
      html += skBars(sp, true);
      { const cd = sp ? sp.cd : o.cd; html += bar('⏳', 'クールタイム', cd, 160, +cd.toFixed(1) + '秒'); }
      html += `<div><span class="tag">🔑 ${G.input.skillKey(0)}</span>${way(o.id)}${(() => { const c = G.Classes && G.Classes.LIST.find((x) => x.ult === o.id); return c ? `<span class="tag">🎁 ${c.icon}${c.name}の初期装備</span><span class="tag">🪙 ${U.fmt(o.price)}</span>` : `<span class="tag">🪙 ${U.fmt(o.price)}</span>`; })()}</div>`;
    } else if (tab === 'skill') {
      html += skBars(sp, false);
      if (o.own) html += `<div style="margin-top:6px;font-size:12px;color:var(--dim)">消費　<b style="color:var(--text)">${G.ownCost(o)}</b></div>`; else { const cd = sp ? sp.cd : o.cd; html += bar('⏳', 'クールタイム', cd, 35, +cd.toFixed(1) + '秒'); }
      html += `<div><span class="tag">🔑 ${G.input.skillKeys().join(' / ')}</span>${way(o.id)}${o.p.charges && !sp ? `<span class="tag">🔋 チャージ ${o.p.charges}</span>` : ''}${o.own ? `<span class="tag">${G.Classes.of(o.own).name}専用</span>` : `<span class="tag">🪙 ${U.fmt(o.price)}</span>`}</div>`;
    } else if (tab === 'buff') {
      html += `<div><span class="tag">${G.ui.catLabel(o.cat)}</span><span class="tag">${o.max > 1 ? '📚 最大' + o.max + '重ね' : '✨ 固有'}</span></div>`;
    }
    html += '</div></div>';
    G.ui.put(d, html);
    if (want3d) mount3d(document.getElementById('cx-3d'), o);
  }
  const ATK = { lunge: '飛びかかり', slash: '斬撃', slam: '範囲叩きつけ', bounce: '跳躍圧殺', swoop: '急降下', pounce: '跳躍＋糸', throw: '火球投擲', beam: '熱線', charge: '突進', orb: '追尾呪弾', spore: '毒胞子', boulder: '岩投げ＋叩きつけ', dashslash: '迅速斬り', burrow: '地中奇襲', support: '回復・シールド付与', none: '逃走' };
  const AI = { flank: '包囲型', ranged: '遠距離型', melee: '近接型', flyer: '飛行型', support: '支援型', burrow: '潜伏型', flee: '逃走型' };
  function catText(o) {
    if (tab === 'buff') return '加護';
    if (tab === 'weapon') return o.cat;
    if (tab === 'melee') return '近接武器 · ' + o.cat;
    if (tab === 'attachment') return 'アタッチメント';
    if (tab === 'item') return o.kind === 'flask' ? '常に持つ' : o.kind === 'kit' ? '功績で持つ' : G.ITEM_CAT[o.cat].name;
    if (tab === 'skill') return 'スキル';
    if (tab === 'ult') return 'アルティメット';
    if (tab === 'enemy') return '敵' + (o.vicon ? ' ' + o.vicon : '');
    if (tab === 'boss') return 'ボス';
    if (tab === 'hunt') return '強敵';
    if (tab === 'armor') return '防具（' + G.ARMOR_SLOT_BY_ID[o.slot].name + '・' + G.ARMOR_MAT_BY_ID[o.mat].name + '）';
    if (tab === 'valuable') return '金品';
    if (tab === 'depth' || tab === 'rx') return o.cat;
    if (tab === 'stage') return o.where.length ? o.where[0] + (o.where.length > 1 ? ' ほか' : '') : '';
    return '';
  }
  // ---------------- the four fields ----------------
  // (the rarity of a field is its depth: the surface uncommon, the eight of the middle tiers one pool and rare, the deep epic; the backrooms,
  // met at any depth, rare)
  const FIELD_INFO = {
    mall: { icon: '🛍️', rarity: 'uncommon', desc: '閉店して久しい無人のショッピングモール。エスカレーターと動く歩道だけが今も動き続ける。' },
    neon: { icon: '🌃', rarity: 'uncommon', desc: '看板の光に埋もれた夜の高層街。高架の線路を無人の電車が走り抜け、当たると敵もろとも大ダメージを受ける。' },
    jukai: { icon: '🌲', rarity: 'uncommon', desc: '塔のような枯れ木と絡み合う根の森。低い所には濃い霧がたまり、枝の上は見通しがいい。' },
    library: { icon: '📚', rarity: 'rare', desc: '天井まで本棚の続く大図書館。大きな本棚がレールの上を往復し、道と隠れる場所が変わる。' },
    fightpit: { icon: '🏟️', rarity: 'rare', desc: '骸骨の観客が見下ろす砂の闘技場。床の溝を回る刃が動き続ける。' },
    snowpeak: { icon: '🏔️', rarity: 'rare', desc: '切り立った雪山の頂。強い風が一方向に吹き続け、風下へは遠くまで跳べる。' },
    twister: { icon: '🌪️', rarity: 'rare', desc: '巨大な竜巻の内側。巻き上げられた家や道の足場がゆっくり回り、外側の風は上へ吹き飛ばす。' },
    highrise: { icon: '🏗️', rarity: 'rare', desc: '雲より高い骨組みだけのビル。吊られた鉄骨と昇降機が決まった道を動き続ける。' },
    glitch: { icon: '👾', rarity: 'epic', desc: '作りかけの床と貼り間違えた壁が宙に浮く、壊れた場所。足場の一部が一定の間隔で消えては現れる。' },
    station: { icon: '🛰️', rarity: 'epic', desc: '青い惑星を見下ろす捨てられた宇宙ステーション。重力が弱く、高く遠くまで跳べる。' },
    shroom: { icon: '🍄', rarity: 'epic', desc: '家より大きなキノコが青く光る地底の森。傘を踏むと高く跳ねる。' },
    grave: { icon: '🪦', rarity: 'uncommon', desc: '月明かりの下の屋外の墓地。墓石・鉄柵・枯れ木・霊廟が並ぶ。守護者は長い墓道の先で待つ。' },
    gate: { icon: '🚪', rarity: 'rare', desc: '迷宮の入口。鉄格子の窓から月明かりが差し込む。守護者の間の石の扉をくぐると戻れない。' },
    halls: { icon: '🏛️', rarity: 'rare', desc: '溶岩の谷で東西に分かれた3階建ての迷宮の中層。谷には板の橋と細い鎖が渡る。鉄格子の部屋の「湧き墓」に近づくと敵が這い出る。' },
    hamlet: { icon: '🏚️', rarity: 'uncommon', desc: '霧に沈む人の消えた村。路地・家の中・平らな屋根の上で戦う。広場の鐘楼の鐘は一度だけ鳴らせる。三度の響きが届いた敵をスタンさせる。' },
    dusk: { icon: '🌇', rarity: 'uncommon', desc: '深淵にかかる大橋の上に残る夕日の廃都。両脇は奈落で、甲板もところどころ崩れ落ちている。ひびの入った大柱は撃つか叩くと倒れ、下にいる者を押し潰す。' },
    battlefield: { icon: '⚔️', rarity: 'uncommon', desc: '夜明け前の灰色の空の下、かつて戦があった丘。壁はなく、尾根と塚の間に攻城兵器の残骸や杭の列が残る。' },
    shaft: { icon: '🌀', rarity: 'rare', desc: '岩に穿たれた巨大な円い縦穴。壁に沿った道を螺旋に下っていく。真ん中は底まで吹き抜けで、下の段へ飛び降りれば近道になる。' },
    mine: { icon: '⛏️', rarity: 'rare', desc: '掘り捨てられた古い坑道。高さの違う洞窟を狭い坑道が網の目につなぐ。門は別々の洞窟の奥に開く。' },
    pillars: { icon: '🗿', rarity: 'epic', desc: '闇から立ち上がる無数の石柱の海。継ぎ目が光った柱は闇へ沈み、乗ったままだと一緒に沈む。入口から門までは沈まない柱の道がつながる。' },
    catacombs: { icon: '⚰️', rarity: 'rare', desc: '骨の棚が段々に積み上がる細長い納骨の大回廊。高さ4.5mと9mの二段の通路が続く。納骨室の鉄格子の扉を閉めれば、敵は叩き壊すまで足止めされる。' },
    castle: { icon: '🏰', rarity: 'rare', desc: '血の色の月の下、山の斜面に三段に築かれた古城。胸壁から飛び降りられるが、上るには階段しかない。外郭の大釜を傾けると、城壁の下に煮え油が流れて燃え上がる。' },
    flooded: { icon: '🌊', rarity: 'rare', desc: '洞窟の底に沈んだ町。道は壁の上と屋根で、水中では移動が遅い。ジャンプ長押しで浮き上がり、壁の上に上がれる。水門の車輪を回すと激流が通りを横切り、水の中の敵を押し流す。' },
    foundry: { icon: '🔥', rarity: 'epic', desc: '溶けた鉄の湖の上に建つ、まだ機械の動く溶鉱炉。溶鉄に落ちると燃え続けるが、鉄のはしごで上がれる。吊られたるつぼを撃つと真下に溶鉄が降り注ぐ。' },
    frozen: { icon: '❄️', rarity: 'rare', desc: '凍りついた地底湖の上の氷窟。氷の床はよく滑り、爆発や落ちる氷柱でひびが入って二度目で割れる。水に落ちても泳いで縁から上がれるが、深く沈むと奈落に呑まれる。' },
    sanctum: { icon: '☁️', rarity: 'epic', desc: '偽りの空に浮かぶ白い石の島々の神殿。雲の下は闇。島の縁の風の像を目覚めさせると、突風が敵を奈落へ押し流す。' },
    ruin: { icon: '🕳️', rarity: 'epic', desc: '蒼い炎が燃える迷宮の最奥の廃都。谷で二分された3階建てで、「湧き墓」が中層より多い。谷底と床の裂け目から噴く蒼炎に触れると高レベルの炎上。' },
    spire: { icon: '⛪', rarity: 'epic', desc: '奈落へ逆さに落ち、谷に挟まった大聖堂。天井だったヴォールトの上を歩く。交差部の大穴と東西の切れ目の先は奈落。' },
    plant: { icon: '⚡', rarity: 'epic', desc: '地下の洞窟に建つ放棄された発電所。時々電源が入り、電気の流れる床の鉄板や電線に触れるとダメージ。近くの配電箱を壊すとその仕掛けがしばらく止まる。' },
    backroom: { icon: '💡', rarity: 'rare', desc: '黄ばんだ壁紙と湿ったカーペットの部屋がどこまでも続く、窓も出口もない迷宮。蛍光灯のうなりが止まらない。' },
  };
  let STAGES = null, stagesX = null;
  function stages() {
    const R = G.Run, xo = !!extraOpen();
    if (STAGES && stagesX === xo) return STAGES; // (again once the extra opens: it is named among where a field comes)
    stagesX = xo;
    // (the new fields show once they are in the game; a tier's fields are drawn per segment, so each lists every segment of its tier)
    // (a retired field is in no segment's draw while its tier has another field: it is not listed)
    const retired = (key) => !!(R.RETIRED && R.RETIRED.has(key) && (R.TIERS[R.tierOf(key)] || []).some((f) => !R.RETIRED.has(f) && R.ready(f)));
    const keys = Object.keys(FIELD_INFO).filter((k) => (['grave', 'gate', 'halls', 'ruin'].includes(k) || (R.ready && R.ready(k))) && !retired(k));
    keys.sort((a, b) => (R.tierOf ? R.tierOf(a) - R.tierOf(b) : 0));
    STAGES = keys.map((key, i) => {
      const B = G.Tex.BIOMES[key], F = FIELD_INFO[key];
      let where = [], all = 0;
      const same = (f, D, k) => (R.drawPool ? R.drawPool(f, D, k).includes(key) : f === key); // (the segments that draw this field: each draws from the tiers its difficulty names, runplan.js DIFFS draw)
      for (const d of ['easy', 'normal', 'hard', 'extra'].filter((x) => x !== 'extra' || xo)) R.DIFFS[d].segs.forEach(([f], k) => { all++; if (same(f, R.DIFFS[d], k)) where.push(`${R.DIFFS[d].name} 区分${k + 1}`); });
      if (where.length === all) where = ['すべて'];
      return { id: 'stage_' + key, key, idx: i, name: B ? B.name : R.FIELD_NAME[key] || key, icon: F.icon, rarity: F.rarity, desc: F.desc, where };
    });
    return STAGES;
  }
  // (in the hunt none has a ward to break first, hunt.js: the lines of a guardian's that tell of one are left out there)
  const HUNT_NO = /壊すまで無敵|結晶を壊せ/;
  // where a guardian is met (the one place that says it): its field's own, or the fields of the pools that hold it
  function bossWhere(id) {
    const R = G.Run, fx = Object.keys(R.FIELD_BOSS || {}).filter((f) => R.FIELD_BOSS[f] === id);
    const fs = fx.length ? fx : Object.keys(R.BOSS_POOLS).filter((f) => R.BOSS_POOLS[f].includes(id));
    return (fs.map((f) => R.FIELD_NAME[f] || f).join('・') || '—') + 'の守護者';
  }
  function stageDetail(o) {
    // the guardians of every segment that may draw this field (a field of the middle tiers is met in the entrance's and the middle depths' segments)
    const R = G.Run, bases = R.drawPool ? R.TIERS.map((t) => t[0]).filter((b) => R.drawPool(b).includes(o.key)) : [o.key];
    const fx = R.fixedBoss ? R.fixedBoss(o.key) : null; // (a field with a guardian of its own: that one alone)
    const pool = fx ? [G.BOSS_BY_ID[fx]] : [...new Set(bases.flatMap((b) => (R.bossPool ? R.bossPool(b) : R.BOSS_POOLS[b] || [])))].map((id) => G.BOSS_BY_ID[id]).filter(Boolean);
    let h = `<div style="margin-top:8px;font-weight:700">🗺️ 登場する難易度・区分</div><div style="font-size:12.5px;line-height:1.7;color:#cfc4b0">${o.where.join('　/　') || '—'}</div>`;
    h += `<div style="margin-top:10px;font-weight:700">👑 守護者${fx ? '' : '（区分ごとに1体）'}</div><div style="margin-top:4px">${pool.map((b) => G.save.data.codex.bosses[b.id] ? `<span class="tag">${b.icon} ${U.esc(b.name)}</span>` : '<span class="tag">❔ ？？？</span>').join('')}</div>`;
    const W2 = new Map(); for (const [e, w] of G.game.enemyPool(13, o.key)) { const d = (e.fieldFoe && G.ENEMY_BY_ID[e.base]) || e; W2.set(d, (W2.get(d) || 0) + w); } // (a field's own foe with all its variants: one of the list)
    const pool2 = [...W2].sort((a, b) => b[1] - a[1]).slice(0, 8);
    h += `<div style="margin-top:10px;font-weight:700">👹 よく現れる敵</div><div style="margin-top:4px">${pool2.map(([e]) => G.save.data.codex.enemies[e.id] ? `<span class="tag">${e.icon} ${U.esc(e.name)}</span>` : '<span class="tag">❔ ？？？</span>').join('')}</div>`;
    return h;
  }
  const bossCache = {};
  // every guardian is shown at the same reference point (normal difficulty, area 7) so the numbers can be compared across the list
  const BOSS_REF = 7;
  function bossStats(o) {
    if (bossCache[o.id]) return bossCache[o.id];
    if (o.abyss) { // (a deep one: its guardian's, at its size and health)
      const A = G.BossAbyss, s0 = bossStats(G.BOSS_BY_ID[o.abyss]), k = A.SIZE[o.abyss] || A.SIZE0;
      return s0 ? (bossCache[o.id] = { hp: Math.round(s0.hp * A.HP_K), dmg: s0.dmg * A.DMG_K, size: s0.size * k, weak: s0.weak, undead: s0.undead }) : null;
    }
    const R = G.Run, GM = G.game, keepRun = R.cur, keepArea = GM.area;
    R.cur = { id: 'normal', lv: 0 }; GM.area = BOSS_REF;
    try {
      const m = G.bosses.buildModelOnly(o.id, BOSS_REF); if (!m) return null;
      const b = m.boss;
      const box = new THREE.Box3().setFromObject(m.root);
      const names = [...new Set(b.parts.map((p) => p.def && p.def.name).filter((n) => n && n !== o.name))].slice(0, 5);
      return (bossCache[o.id] = { hp: Math.round(b.maxHp), dmg: b.dmgScale, size: box.max.y - box.min.y, weak: names, undead: b.parts.some((p) => p.def && p.def.undead) });
    } finally { R.cur = keepRun; GM.area = keepArea; }
  }
  function bossHpMax() {
    let mx = 1;
    for (const b of G.BOSSES) if (ownGuardian(b) && !(G.RETIRED_BOSSES || []).includes(b.id)) { const st = bossStats(b); if (st) mx = Math.max(mx, st.hp); }
    return mx * 1.1;
  }
  // The model is drawn by the game's own renderer into a target of its own and put on a 2D canvas (statusui.js SU.view: no WebGL
  // context of its own - one held its drawing buffer, reflections and copies of the game's surfaces after the codex was closed)
  function mount3d(host, o) {
    if (!view) {
      const pr = Math.min(2, window.devicePixelRatio || 1);
      view = G.StatusUI && G.StatusUI.view ? G.StatusUI.view() : null;
      if (!view || !view.size(380 * pr, 260 * pr)) { view = null; host.innerHTML = `<div class="cd-icon">${o.icon}</div>`; return; }
      canvas = document.createElement('canvas'); canvas.width = view.w; canvas.height = view.h;
      canvas.style.width = '380px'; canvas.style.height = '260px'; ctx = canvas.getContext('2d');
      scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xb0a8a0, 0x302820, 1.2));
      const k = new THREE.DirectionalLight(0xffe0c0, 2.2); k.position.set(2, 3, 2); scene.add(k);
      const r2 = new THREE.DirectionalLight(0x8090c0, 1.0); r2.position.set(-2, 1, -2); scene.add(r2);
      scene.environment = G.envTex || null;   // (the game's own reflections: the same renderer)
      cam = new THREE.PerspectiveCamera(35, 380 / 260, 0.01, 100);
    }
    host.appendChild(canvas);
    if (model) scene.remove(model);
    animState = null;
    if (bossy(tab)) {
      const m = G.bosses.buildModelOnly(o.abyss || o.id, BOSS_REF);
      if (!m) { host.innerHTML = `<div class="cd-icon">${o.icon}</div>`; return; }
      if (o.abyss) G.BossAbyss.dress(m, o.abyss); // (as it is met: its size, its sunk body, its light)
      const r = m.root; r.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(r); const c = box.getCenter(new THREE.Vector3()); const sz = box.getSize(new THREE.Vector3());
      r.position.sub(c);
      const g = new THREE.Group(); g.add(r); model = g;
      const s = Math.max(sz.x, sz.y, sz.z);
      cam.position.set(0, s * 0.12, s * 1.8); cam.lookAt(0, 0, 0); cam.far = s * 10; cam.updateProjectionMatrix(); // (a tall one whole, its light about it too)
      scene.add(model); draw3d(true); if (!raf) loop(); return;
    }
    if (tab === 'weapon' || tab === 'melee') {
      model = tab === 'melee' ? G.weapons.meleeDisplayModel(o) : G.weapons.displayModel(o);
      const box = new THREE.Box3().setFromObject(model); const c = box.getCenter(new THREE.Vector3()); const sz = box.getSize(new THREE.Vector3()).length();
      model.position.sub(c);
      const g = new THREE.Group(); g.add(model); model = g;
      cam.position.set(0, sz * 0.25, sz * 1.6); cam.lookAt(0, 0, 0);
    } else {
      const m = G.enemies.buildModel(o);
      model = m.group;
      const h = m.h, s = Math.max(h, m.r * 2.5, m.span || 0); // (span: one that stands wider than its body, the whole of it seen)
      model.position.y = -h * 0.5;
      const g = new THREE.Group(); g.add(model); model = g;
      cam.position.set(0, h * 0.15, s * 2.2); cam.lookAt(0, 0, 0);
      animState = m;
      if (m.worm) { m.J.segs.forEach((sg, i) => sg.position.set(0, 0.8 - i * 0.05, -0.6 * (i + 1))); }
    }
    scene.add(model); draw3d(true);
    if (!raf) loop();
  }
  function loop() {
    raf = requestAnimationFrame(loop);
    if (!document.getElementById('cx-3d')) { cancelAnimationFrame(raf); raf = 0; drop3d(); return; }
    const t = performance.now() / 1000;
    if (model) model.rotation.y = t * 0.6;
    if (animState && animState.animate && !animState.worm) animState.animate({ walk: t * 6, mv: 1, atk: Math.max(0, Math.sin(t * 1.3)) * 0.6, wind: 0, flinch: 0, t });
    draw3d();
  }
  // (at once when a model is new on the page, so that it does not show the last one or nothing for a frame)
  function draw3d(now) { if (now && model) model.rotation.y = performance.now() / 1000 * 0.6; if (view && scene) view.frame([{ ctx, draw: (R) => R.render(scene, cam) }], now); }
  // what the PC's codex (js/nuicodex.js) is made from: the same lists, in the same order, with the same numbers
  CX.parts = { TABS, GROUPS, SORTS, ATK, AI, HUNT_NO, BOSS_REF, sortsOf, sortMode, list, disc, secret, plainName, firstSeen, bossStats, bossHpMax, bossWhere, skMax, skRank, get tab() { return tab; }, set tab(v) { tab = v; }, get query() { return query; }, set query(v) { query = v; } };
})();
