'use strict';
// 功績: points earned at the end of every run (the difficulty and how far it went) and kept across runs. They buy nothing for the run in
// progress: only how the next ones start - the class's starting kit (a better or another gun, melee weapon, skill, a set of armour) and a few
// things for every class (a boon chosen at the start, more max hp, shorter cooldowns, coins and kits to start with, the first re-roll of
// an area at the armour workshop free). Kept small on purpose: the kit never goes past rare, a skill past Lv3, armour past uncommon. Anything
// bought can be refunded in full at any time.
// The save: G.save.data.meta (one save for solo and co-op). Each player earns into their own save; what they bought works for them alone.
(function () {
  const M = (G.Meta = {});
  const U = G.U, esc = U.esc;
  const SAVE_KEY = 'abyssal_descent_save_v1'; // (util.js G.save)

  // ---------------- the words (the name of the points is not settled: change it here) ----------------
  const W = (M.WORDS = {
    pt: '功績', icon: '🎖️', table: '功績の台', common: '共通の強化', cls: 'クラスの強化', kit: '初期装備',
    left: '残り', got: 'これまでに得た', buy: '解放', refund: '払い戻す', refundAll: '全て払い戻す', back: '戻る', pick: '選ぶ', picked: '使用中',
    result: '獲得した功績',
    lead: '', how: '守護者撃破・クリアで功績を入手',
  });

  // ---------------- what a run earns: ONE table and ONE function (to be replaced as a whole when the difficulties are remade) ----------------
  // (the guardians felled: the 1st 10, the 2nd 20, the 3rd 30; the clear 30) x the difficulty x (a first clear x2, a clear without a soul
  // lantern spent x1.2 where lanterns are given at all)
  M.AWARD = { boss: [10, 20, 30], clear: 30, diff: { easy: 1, normal: 2, hard: 3 }, extra: (lv) => 3 + 0.5 * lv, first: 2, noLantern: 1.2 };
  // o: { diff: { id, lv }, bosses, clear, first, lanterns, lanternsOn } -> { rows: [{ label, v } | { label, x }], base, mul, total }
  M.calc = function (o) {
    const A = M.AWARD, d = o.diff || { id: 'normal', lv: 0 }, rows = [];
    let base = 0;
    const nb = Math.max(0, o.bosses | 0);
    for (let i = 0; i < nb; i++) base += A.boss[Math.min(i, A.boss.length - 1)];
    if (nb) rows.push({ label: `守護者 ${nb}体`, v: base });
    if (o.clear) { base += A.clear; rows.push({ label: 'クリア', v: A.clear }); }
    const dk = d.id === 'extra' ? A.extra(Math.max(1, d.lv | 0)) : A.diff[d.id] || 1;
    const D = G.Run && G.Run.DIFFS[d.id];
    let mul = dk; rows.push({ label: `難易度（${D ? G.Run.label(d) : d.id}）`, x: dk });
    if (o.clear && o.first) { mul *= A.first; rows.push({ label: '初めてのクリア', x: A.first }); }
    if (o.clear && o.lanternsOn && !(o.lanterns > 0)) { mul *= A.noLantern; rows.push({ label: '魂の灯火を使わずにクリア', x: A.noLantern }); }
    return { rows, base, mul, total: Math.round(base * mul) };
  };

  // ---------------- what can be bought ----------------
  // the common branch: one row each, a step per price
  M.COMMON = [
    // (the second step: the choice twice - run.metaBoonN)
    { id: 'boon', icon: '🌟', name: '最初の加護', desc: '出発時に加護を1回／2回選ぶ', steps: ['1回', '2回'], amount: [0, 1, 2], price: [200, 1500] },
    // (a run's numbers from its start, every class: Player.recalc takes M.mods - the hp added as any flat hp is, the cooldowns cut as
    // 高速詠唱 / 早起き cut them, both on one stack with those)
    { id: 'hp', icon: '❤️', name: '頑健', desc: '最大HP +5／+10／+15', steps: ['+5', '+10', '+15'], amount: [0, 5, 10, 15], price: [40, 80, 120] },
    // (the kits a run starts with, js/flask.js G.Medkit: kept under the id of the row it took the place of - 薬瓶 +1 / +2 - so that a step
    // bought there is the same step here, one kit or two)
    { id: 'flask', get icon() { return G.Medkit ? G.Medkit.icon() : '🧰'; }, name: '救急キット', desc: '救急キットを1／2／3個持って出発。1個で最大HPの40%を回復。最大3個まで所持', steps: ['1個', '2個', '3個'], amount: [0, 1, 2, 3], price: [150, 300, 450] },
    { id: 'cd', icon: '⏳', name: '練達', desc: 'スキル・アルティメットのクールタイム -3%／-6%／-10%', steps: ['-3%', '-6%', '-10%'], amount: [0, 0.03, 0.06, 0.1], price: [40, 80, 120] },
    { id: 'coins', icon: '🪙', name: '最初のコイン', desc: 'コインを持って出発する', steps: ['+150', '+300', '+1,000'], amount: [0, 150, 300, 1000], price: [80, 160, 1000] },
    // (the step is the number of free ones an area: M.freeLeft)
    { id: 'freeForge', icon: '⚒️', name: '防具工房のリロール', desc: 'エリアごとに防具のリロールが1／2／3回無料', steps: ['1回', '2回', '3回'], amount: [0, 1, 2, 3], price: [120, 500, 1500] },
    // (the lanterns a run starts with, on top of the difficulty's own: runplan.js R.startRevives -> M.lanterns)
    { id: 'lantern', icon: '🪔', name: '魂の灯火', desc: '魂の灯火を1つ／2つ多く持って出発', steps: ['+1', '+2'], amount: [0, 1, 2], price: [2000, 4000] },
    // (the class's 一の巻 chosen at the start; then the first guardian gives the 二の巻 and none after: M.tomeDue, CL.perkDue below.
    // Not 'tome': that id is the old row taken off the shelf - M.GONE)
    { id: 'perk1', icon: '📜', name: '一の巻を持って出発', desc: '秘伝の一の巻を1つ選んで出発', price: [2500] },
    // (the posters of a run's start, js/bounty.js: the step is how many of the three are chosen)
    { id: 'bounty', icon: '📋', name: '手配書', desc: '手配書を3枚から選んで出発。条件達成でコイン・加護・遺物を入手', steps: ['1枚', '2枚'], amount: [0, 1, 2], price: [500, 1500] },
    // (a mercenary along from the first area, hired as the lodge hires one: rooms2.js. Which: M.mercOf / M.pickMerc, chosen on the row)
    { id: 'merc', icon: '🗡️', name: 'なじみの傭兵', desc: '傭兵を1人連れて出発。契約は8エリア', steps: ['剣士・弓兵', '全5種'], amount: [0, 1, 2], price: [1200, 2400] },
  ];
  M.COMMON_BY = Object.fromEntries(M.COMMON.map((c) => [c.id, c]));
  // the class branch: the prices
  // (2026-12-11: the grade of the gun and of the melee weapon doubled - a rare gun is about twice the fire of the common one, and what
  // a shop sells for 2,000 coins and more; the armour up, 頑健 / 練達 and the sights down)
  M.PRICE = { gun: [200, 500], melee: [120, 300], lv: [80, 200], ult: [80, 200], armor: [100, 200], gunKind: 80, meleeKind: 80, skill: 100, core: 80, gren: 80, optic: 30 };
  M.RAR = ['common', 'uncommon', 'rare']; // (the grades of the kit: never past rare - 11.5)
  M.LV_MAX = 2; // (the starting skill and ultimate, each by itself: stored 0..2, shown as Lv1..Lv3)
  M.ARMOR_R = [null, 'common', 'uncommon'];
  // Per class: the kinds of gun and melee weapon (r: the piece at each grade, common / uncommon / rare; a kind with none at the grade
  // chosen takes the best one below it, and one with none at all below it waits for the grade), the other skills / ultimates it can start
  // with, the 属性コア (術士) or the grenades it can start with (擲弾兵), and the material of its armour. The first gun and melee kind is
  // the class's own (r at its grade is the class's own piece: nothing bought, nothing changes).
  const K = (key, name, r) => ({ key, name, r });
  // the sights every class can start with (the 狙撃手 the 4x too); a gun that takes none of them has the row all the same
  const OPT = ['o_reddot', 'o_reflex', 'o_holo', 'o_x2', 'o_2x'];
  M.TREE = {
    soldier: { gun: [K('rifle', 'アサルトライフル', ['a_ranger', 'a_warden', 'a_crusader']), K('burst', 'バーストライフル', [null, 'b_triad', null]), K('dmr', 'マークスマンライフル', [null, 'd_marksman', 'd_hawk'])],
      melee: [K('knife', 'ナイフ', ['m_basic', 'm_kukri', 'm_frost'])], skill: ['barrier', 'ult_armory'], optic: OPT, armor: 'leather' },
    assault: { gun: [K('smg', 'サブマシンガン', ['s_wasp', 's_vector', 's_ghost']), K('shotgun', 'ショットガン', ['g_breacher', 'g_brute', 'g_dragon']), K('autoshotgun', 'オートショットガン', [null, null, 'x_striker'])],
      melee: [K('knife', 'ナイフ', ['m_basic', 'm_kukri', 'm_frost'])], skill: ['toxic', 'ult_berserk'], optic: OPT, armor: 'leather' },
    sniper: { gun: [K('sniper', 'スナイパーライフル', ['n_scout', null, 'n_longbow']), K('dmr', 'マークスマンライフル', [null, 'd_marksman', 'd_sentinel']), K('crossbow', 'クロスボウ', [null, 'c_hunter', 'c_venom'])],
      melee: [K('knife', 'ナイフ', ['m_basic', 'm_kukri', 'm_frost'])], skill: ['mines', 'decoy', 'ult_mark'], optic: OPT.concat('o_4x'), armor: 'cloth' },
    blade: { gun: [K('pistol', 'ハンドガン', ['p_viper', 'p_hornet', 'p_ember'])],
      melee: [K('blade', '刀剣', ['m_machete', 'm_kukri', 'm_katana']), K('axe', '斧と鎚', [null, 'm_axe', 'm_hammer']), K('rapier', '細身の刃', ['m_knife', null, 'm_rapier'])], skill: ['haste', 'ult_titan'], optic: OPT, armor: 'leather' },
    heavy: { gun: [K('shotgun', 'ショットガン', ['g_breacher', 'g_widow', 'g_dragon']), K('lmg', 'ライトマシンガン', [null, null, 'l_bulwark'])],
      melee: [K('shield', '盾', ['m_woodshield', 'm_buckler', 'm_tower']), K('axe', '斧と鎚', [null, 'm_axe', 'm_hammer'])], skill: ['thornarmor', 'barrier'], optic: OPT, armor: 'scale' },
    mage: { gun: [K('nail', 'ネイルガン', ['t_rivet', null, 't_impaler'])],
      melee: [K('knife', 'ナイフ', ['m_basic', 'm_kukri', 'm_frost'])], skill: ['icespear', 'waterbolt'], core: ['c_fire', 'c_ice', 'c_volt'], optic: OPT, armor: 'cloth' },
    grenadier: { gun: [K('gl', 'グレネードランチャー', [null, 'q_thumper', 'q_frost'])],
      melee: [K('knife', 'ナイフ', ['m_basic', 'm_kukri', 'm_frost'])], skill: ['mines', 'toxic'], gren: ['g_fire', 'g_cryo'], gren_n: 3, optic: OPT, armor: 'leather' },
    priest: { gun: [K('pistol', 'ハンドガン', ['p_viper', 'p_hornet', 'p_ember']), K('revolver', 'リボルバー', [null, 'r_judge', null])],
      melee: [K('mace', '盾＆メイス', ['m_mace', 'm_flange', 'm_mstar'])], skill: ['healaura', 'ult_sanctuary'], optic: OPT, armor: 'cloth' },
    engineer: { gun: [K('smg', 'サブマシンガン', ['s_wasp', 's_vector', 's_ghost']), K('shotgun', 'ショットガン', ['g_breacher', 'g_brute', 'g_dragon'])],
      melee: [K('wrench', '大型レンチ', ['m_wrench', 'm_monkey', 'm_chainwrench'])], skill: ['mines', 'ult_armory'], optic: OPT, armor: 'leather' },
    para: { gun: [K('carbine', 'ロケットカービン', ['para_carbine', 'para_condor', 'para_napalm']), K('gl', 'グレネードランチャー', [null, 'q_thumper', 'q_frost'])],
      melee: [K('knife', 'ナイフ', ['m_basic', 'm_kukri', 'm_frost'])], skill: ['emp', 'ult_barrage'], optic: OPT, armor: 'leather' },
  };
  const CLS = () => G.Classes;
  const tree = (id) => M.TREE[id] || M.TREE.soldier;
  const rIdx = (r) => M.RAR.indexOf(r);
  // the grade a class's own gun / melee weapon is at (the 擲弾兵's launcher: uncommon, so one step only)
  M.baseGrade = (cls, what) => { const c = CLS().of(cls), d = what === 'gun' ? G.WEAPON_BY_ID[c.gun] : G.MELEE_BY_ID[c.melee]; return Math.max(0, rIdx(d && d.rarity)); };
  // the piece of a kind at a grade (the best at or below it), or null
  M.pieceAt = (kind, g) => { for (let i = Math.min(g, kind.r.length - 1); i >= 0; i--) if (kind.r[i]) return kind.r[i]; return null; };
  // a kind with no piece at the grade bought (the burst rifle has one rarity only) takes its best below it - raised to the grade, as
  // 金剛砥石 raises a weapon (G.armAt): the rarity the piece starts at, or undefined where it is already of the grade
  M.raised = (d, g) => (d && !d.mythic && rIdx(d.rarity) >= 0 && rIdx(d.rarity) < g && M.RAR[g] ? M.RAR[g] : undefined);

  // ---------------- the save ----------------
  const fresh = () => ({ pts: 0, got: 0, buy: {}, cls: {}, seeded: false, rev: 0 });
  const norm = (m) => {
    m = m && typeof m === 'object' ? m : fresh();
    m.got = Math.max(0, +m.got || 0); m.buy = m.buy && typeof m.buy === 'object' ? m.buy : {}; m.cls = m.cls && typeof m.cls === 'object' ? m.cls : {};
    m.rev = +m.rev || 0; m.seeded = !!m.seeded;
    return m;
  };
  const data = () => { const d = G.save.data; if (!d.meta || typeof d.meta !== 'object') d.meta = fresh(); return d.meta; };
  const cs = (m, id) => { const o = m.cls[id] || (m.cls[id] = {}); o.k = o.k || {}; o.pick = o.pick || {}; return o; };
  // what everything bought cost (at today's prices: the points left are what was earned less this, so a change of the prices never loses any)
  M.spent = function (m) {
    m = m || data(); let n = 0;
    for (const c of M.COMMON) for (let i = 0; i < Math.min(c.price.length, m.buy[c.id] | 0); i++) n += c.price[i];
    for (const id in m.cls) {
      const s = m.cls[id], T = M.TREE[id]; if (!T || !s) continue;
      const P = M.PRICE, bg = M.baseGrade(id, 'gun'), bm = M.baseGrade(id, 'melee');
      for (let i = 0; i < (s.g | 0); i++) n += P.gun[Math.min(P.gun.length - 1, bg + i)];
      for (let i = 0; i < (s.m | 0); i++) n += P.melee[Math.min(P.melee.length - 1, bm + i)];
      for (let i = 0; i < (s.lv | 0); i++) n += P.lv[i] || 0;
      for (let i = 0; i < (s.u | 0); i++) n += P.ult[i] || 0;
      for (let i = 0; i < (s.a | 0); i++) n += P.armor[i] || 0;
      for (const k in s.k || {}) if (s.k[k] && M.kindOf(id, k)) n += M.kindPrice(id, k); // (one no longer on the class's list gives its points back)
    }
    return n;
  };
  const settle = (m) => { m.pts = Math.max(0, m.got - M.spent(m)); return m; };
  // Another page (a co-op page open beside a solo one) may have written the save since: the newer meta (by its count of changes) is taken
  // before anything is written, so a refund or a purchase made there is never undone from here. Every change here re-reads first.
  function sync() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (s && s.meta && (+s.meta.rev || 0) > (data().rev || 0)) G.save.data.meta = norm(s.meta);
    } catch (e) { /* unreadable: ours stands */ }
  }
  function tx(fn) {
    sync();
    const m = norm(data()); G.save.data.meta = m;
    const r = fn(m);
    m.rev = (m.rev || 0) + 1; settle(m);
    G.save.write();
    return r;
  }
  M.data = () => settle(norm(data()));
  M.pts = () => M.data().pts;
  M.got = () => M.data().got;
  // has(id): a common item bought (its steps: has('coins') is 0, 1 or 2)
  M.has = (id) => (norm(data()).buy[id] | 0);
  // the free uses of an area (forge: an enchantment re-roll / dojo: a skill's level): free(kind) says whether
  // one is still there, freeLeft(kind) how many, useFree(kind) spends one. What an area allows: the room's own first one (the armour
  // workshop's, the training hall's - in that room only, not the merchant's hall's workshops) and the bought ones (freeForge, a step each:
  // anywhere, the armour workshop's on top of the room's own). Kept as the area last used in (metaFree[kind]) and how many were used
  // there (metaFree[kind + 'N']; an older save has the area alone: one used)
  const freeUsed = (GM, kind) => { const mf = GM.run.metaFree; return mf && mf[kind] === GM.area ? mf[kind + 'N'] || 1 : 0; };
  M.freeLeft = (kind) => {
    const GM = G.game; if (!GM || !GM.run || GM.run.lobby) return 0;
    const id = kind === 'forge' ? 'freeForge' : null;
    const room = (kind === 'forge' || kind === 'dojo') && GM.stage === kind ? 1 : 0, bought = id && !GM.run.dev ? M.has(id) : 0;
    return Math.max(0, room + bought - freeUsed(GM, kind));
  };
  M.free = (kind) => M.freeLeft(kind) > 0;
  M.useFree = (kind) => { const GM = G.game; if (!M.free(kind)) return false; GM.run.metaFree = Object.assign({}, GM.run.metaFree, { [kind]: GM.area, [kind + 'N']: freeUsed(GM, kind) + 1 }); return true; }; // (free again in the next area)
  // the write of the save takes in a newer meta first; a wipe of the progress (G.save.reset) clears it too
  { const w0 = G.save.write; G.save.write = function () { if (!this._wipe && this.data) sync(); return w0.apply(this, arguments); }; }
  { const r0 = G.save.reset; G.save.reset = function (what) { if (what === 'progress' || what === 'all') { sync(); const rev = (data().rev || 0) + 1; this.data.meta = Object.assign(fresh(), { seeded: true, rev }); } return r0.apply(this, arguments); }; }

  // ---------------- the old save: what its clears would have earned, once (a first clear of each difficulty) ----------------
  M.seedFrom = function (clears) {
    let n = 0;
    for (const k in clears || {}) {
      if (!(clears[k] > 0)) continue;
      const x = /^extra(\d+)$/.exec(k), id = x ? 'extra' : k, D = G.Run.DIFFS[id];
      if (!D) continue;
      n += M.calc({ diff: { id, lv: x ? +x[1] : 0 }, bosses: Math.floor(D.areas / G.Run.CYCLE), clear: true, first: true, lanterns: 1 }).total;
    }
    return n;
  };
  function seed() {
    if (norm(data()).seeded) return;
    tx((m) => {
      if (m.seeded) return;
      m.seeded = true;
      const n = M.seedFrom(G.save.data.records && G.save.data.records.clears);
      if (n > 0) { m.got += n; m.gift = n; }
    });
  }

  // ---------------- buying and refunding ----------------
  M.kindPrice = (cls, key) => { const [t] = key.split(':'); return t === 'gun' ? M.PRICE.gunKind : t === 'melee' ? M.PRICE.meleeKind : t === 'skill' ? M.PRICE.skill : t === 'core' ? M.PRICE.core : t === 'gren' ? M.PRICE.gren : t === 'optic' ? (key === 'optic:none' ? 0 : M.PRICE.optic) : 0; };
  // the step a common item / a class grade would buy next: { price } or null at the top
  M.nextCommon = (id) => { const c = M.COMMON_BY[id], n = M.has(id); return c && n < c.price.length ? { price: c.price[n] } : null; };
  const GRADE = { g: 'gun', m: 'melee', lv: 'lv', u: 'ult', a: 'armor' };
  M.gradeOf = (cls, k) => { const s = norm(data()).cls[cls]; return (s && s[k]) | 0; };
  M.gradeMax = (cls, k) => (k === 'g' ? 2 - M.baseGrade(cls, 'gun') : k === 'm' ? 2 - M.baseGrade(cls, 'melee') : k === 'lv' || k === 'u' ? M.LV_MAX : 2);
  M.nextGrade = (cls, k) => { const n = M.gradeOf(cls, k); if (n >= M.gradeMax(cls, k)) return null; const p = M.PRICE[GRADE[k]], b = k === 'g' ? M.baseGrade(cls, 'gun') : k === 'm' ? M.baseGrade(cls, 'melee') : 0; return { price: p[Math.min(p.length - 1, b + n)] }; };
  M.owns = (cls, key) => !!((norm(data()).cls[cls] || {}).k || {})[key];
  const say = (t, ok) => { if (G.ui && G.ui.toastSmall) G.ui.toastSmall(t); if (G.sfx && G.sfx.ui) G.sfx.ui(ok ? 'buy' : 'deny'); };
  // what: { common: id } | { cls, grade: 'g'|'m'|'lv'|'u'|'a' } | { cls, kind: key }. Returns true when bought.
  M.buy = function (what) {
    const ok = buy0(what);
    if (ok && what.common) hallStats();
    return ok;
  };
  const buy0 = (what) => {
    return tx((m) => {
      let price = 0, apply = null;
      if (what.common) { const c = M.COMMON_BY[what.common], n = m.buy[what.common] | 0; if (!c || n >= c.price.length) return false; price = c.price[n]; apply = () => { m.buy[what.common] = n + 1; }; }
      else if (what.grade) { const nx = M.nextGrade(what.cls, what.grade); if (!nx) return false; price = nx.price; apply = () => { const s = cs(m, what.cls); s[what.grade] = (s[what.grade] | 0) + 1; }; }
      else if (what.kind) { const s = cs(m, what.cls); if (s.k[what.kind] || !M.kindList(what.cls).some((k) => k.key === what.kind && !k.base && !k.free)) return false; price = M.kindPrice(what.cls, what.kind); apply = () => { s.k[what.kind] = 1; const [t] = what.kind.split(':'); s.pick[t === 'skill' ? (M.kindOf(what.cls, what.kind).ult ? 'ult' : 'skill') : t] = what.kind; }; }
      if (!apply) return false;
      if (settle(m).pts < price) { say(`${W.icon} ${W.pt}が足りない`, false); return false; }
      apply(); return true;
    });
  };
  M.refund = function (what) {
    const ok = refund0(what);
    if (ok && what.common) hallStats();
    return ok;
  };
  const refund0 = (what) => {
    return tx((m) => {
      if (what.common) { if (!(m.buy[what.common] > 0)) return false; m.buy[what.common]--; if (!m.buy[what.common]) delete m.buy[what.common]; if (!m.buy.merc) delete m.merc; return true; }
      const s = cs(m, what.cls);
      if (what.grade) { if (!(s[what.grade] > 0)) return false; s[what.grade]--; return true; }
      if (what.kind) { if (!s.k[what.kind]) return false; delete s.k[what.kind]; for (const t in s.pick) if (s.pick[t] === what.kind) delete s.pick[t]; return true; }
      return false;
    });
  };
  // a class's branch, or everything (cls null), back to nothing: all of it returned
  M.refundAll = function (cls) { const ok = tx((m) => { if (cls) delete m.cls[cls]; else { m.buy = {}; m.cls = {}; delete m.merc; } return true; }); if (!cls) hallStats(); return ok; };
  // the kit chosen among what is unlocked (t: gun / melee / skill / ult / core / gren / optic; key: the kind, or null for the class's own;
  // a free kind - the 狙撃手's "no sight" - needs nothing bought)
  M.choose = function (cls, t, key) { return tx((m) => { const s = cs(m, cls); if (key && !s.k[key] && !(M.kindOf(cls, key) || {}).free) return false; if (key) s.pick[t] = key; else delete s.pick[t]; return true; }); };

  // なじみの傭兵: the kinds a step gives, the one that comes along - '' with the row not bought, 'none' for nobody; the swordsman until
  // another is chosen, and for one the steps bought no longer give - and the choice (kept beside what is bought, m.merc)
  M.mercKinds = (n) => (n >= 2 ? Object.keys(G.Rooms2.MERCS) : n === 1 ? ['sword', 'bow'] : []);
  M.mercOf = function (m) { m = m || norm(data()); const ks = M.mercKinds(m.buy.merc | 0); return !ks.length ? '' : m.merc === 'none' || ks.includes(m.merc) ? m.merc : 'sword'; };
  M.pickMerc = (k) => tx((m) => { if (k !== 'none' && !M.mercKinds(m.buy.merc | 0).includes(k)) return false; m.merc = k; return true; });

  // ---------------- a class's kinds, and the kit that results ----------------
  // every kind of the class: { key, t: gun|melee|skill|ult|core|gren, name, base, ... }
  M.kindList = function (cls) {
    const T = tree(cls), c = CLS().of(cls), out = [];
    T.gun.forEach((k, i) => out.push({ key: i ? 'gun:' + k.key : null, t: 'gun', name: k.name, base: !i, r: k.r }));
    T.melee.forEach((k, i) => out.push({ key: i ? 'melee:' + k.key : null, t: 'melee', name: k.name, base: !i, r: k.r }));
    out.push({ key: null, t: 'skill', id: c.skill, base: true }, { key: null, t: 'ult', id: c.ult, base: true });
    for (const id of T.skill) { const d = G.SKILL_BY_ID[id]; if (d) out.push({ key: 'skill:' + id, t: d.ult ? 'ult' : 'skill', id, ult: !!d.ult }); }
    if (T.core) { out.push({ key: null, t: 'core', id: (c.atts || {}).core, base: true }); for (const id of T.core) out.push({ key: 'core:' + id, t: 'core', id }); }
    if (T.gren) { out.push({ key: null, t: 'gren', id: null, base: true }); for (const id of T.gren) out.push({ key: 'gren:' + id, t: 'gren', id }); }
    // the sight: the class's own (none, or the 狙撃手's 2x - then "none" is there to choose, free), the others bought
    if (T.optic) {
      const o0 = (c.atts || {}).optic || null;
      out.push({ key: null, t: 'optic', id: o0, base: true });
      if (o0) out.push({ key: 'optic:none', t: 'optic', id: null, free: true });
      for (const id of T.optic) if (id !== o0 && G.ATT_BY_ID[id]) out.push({ key: 'optic:' + id, t: 'optic', id });
    }
    return out;
  };
  M.kindOf = (cls, key) => M.kindList(cls).find((k) => k.key === key) || null;
  // the starting kit of a class as its branch makes it: { gun, atts, melee, skill, ult, lv (the skill's), ulv (the ultimate's), armor: [ids], gren: { id, n } }
  // (raw: what is bought and chosen, even where it is switched off - the class screen shows it)
  M.kitOf = function (cls) {
    const c = CLS().of(cls), m = norm(data()), s = m.cls[c.id] || {}, pick = s.pick || {}, own = s.k || {};
    const out = { cls: c.id, gun: c.gun, atts: Object.assign({}, c.atts || {}), melee: c.melee, skill: c.skill, ult: c.ult, lv: Math.min(M.LV_MAX, s.lv | 0), ulv: Math.min(M.LV_MAX, s.u | 0), armor: [], gren: null };
    const list = M.kindList(c.id), chosen = (t) => { const k = pick[t] ? list.find((x) => x.key === pick[t] && (own[x.key] || x.free)) : null; return k || list.find((x) => x.t === t && x.base); };
    const g = M.baseGrade(c.id, 'gun') + (s.g | 0), mg = M.baseGrade(c.id, 'melee') + (s.m | 0);
    { const k = chosen('gun'), id = k && M.pieceAt(k, g); out.gun = id || M.pieceAt(list.find((x) => x.t === 'gun' && x.base), g) || c.gun; out.gunKind = id ? k.key : null; }
    { const k = chosen('melee'), id = k && M.pieceAt(k, mg); out.melee = id || M.pieceAt(list.find((x) => x.t === 'melee' && x.base), mg) || c.melee; out.meleeKind = id ? k.key : null; }
    out.gunRar = M.raised(G.WEAPON_BY_ID[out.gun], g); out.meleeRar = M.raised(G.MELEE_BY_ID[out.melee], mg);
    { const k = chosen('skill'); if (k && k.id) out.skill = k.id; }
    { const k = chosen('ult'); if (k && k.id) out.ult = k.id; }
    if (tree(c.id).core) { const k = chosen('core'); if (k && k.id) out.atts.core = k.id; }
    if (tree(c.id).gren) { const k = chosen('gren'); if (k && k.id) out.gren = { id: k.id, n: tree(c.id).gren_n || 3 }; }
    // (the sight goes on the gun only where it fits: M.kit; the row stays chosen whatever the gun)
    if (tree(c.id).optic) { const k = chosen('optic'); if (k && !k.base) { if (k.id) out.atts.optic = k.id; else delete out.atts.optic; } }
    const ar = M.ARMOR_R[Math.min(2, s.a | 0)];
    if (ar) for (const sl of G.ARMOR_SLOTS) { const id = `ar_${sl.id}_${tree(c.id).armor}_${ar}`; if (G.ARMOR_BY_ID[id]) out.armor.push(id); }
    return out;
  };
  // what of a kit weapon's price its raising by the branch is (def.raised of the rarity it is given at): given, so worth nothing - a kit
  // weapon sells for what was added to it in the run only (pawn.js PW.armPrice, inventory.js)
  M.kitRaise = function (def) {
    const p = G.player, b = def && (def.base || def); if (!p || !b || !def.from) return 0;
    let k = null; try { k = M.kitOf(p.cls); } catch (e) { return 0; }
    const r = b.kind === 'melee' ? k.melee === b.id && k.meleeRar : k.gun === b.id && k.gunRar;
    return r ? G.armAt(b, r).raised || 0 : 0;
  };
  // whether the branch works now: not in a run with no slot to save it in (the developer's runs; co-op's is slot 0)
  M.on = () => { const GM = G.game; return !!GM && GM.slot !== null; };

  // ---------------- the kit put into a run (Player.resetRun, after G.Classes.kit) ----------------
  // o.hall: the kit put in hand in the hall of descent (lobby.js), as the run will start with it - the once-a-run gifts are left for the run
  M.kit = function (P, o) {
    const hall = !!(o && o.hall);
    if (!(M.on() || hall) || !P) return;
    const c = CLS().of(P.cls), k = M.kitOf(c.id), m = M.data();
    const A = G.abilities, Wp = G.weapons;
    let changed = false;
    // the gun (the class's own parts go on it where they fit: the sniper's scope, the mage's core)
    const w0 = P.weapons && P.weapons[0];
    const attsSame = JSON.stringify(k.atts) === JSON.stringify(c.atts || {}); // (nothing of the branch: the class's own gun as G.Classes.kit made it stays)
    if (!w0 || w0.id !== k.gun || G.armRar(w0) !== k.gunRar || !attsSame) {
      const w = Wp.make(k.gun, k.gunRar); w.kit = true;
      for (const sl in k.atts) { const a = G.ATT_BY_ID[k.atts[sl]]; if (a && G.attOk(a, w)) w.atts[a.slot] = G.kitAtt(a.id); }
      w.ver++; w.mag = Wp.stats(w).mag;
      P.weapons = [w]; P.wIdx = 0;
      changed = true;
    }
    if (!P.melee || P.melee.id !== k.melee || G.armRar(P.melee) !== k.meleeRar) { P.melee = Wp.makeMelee(k.melee, k.meleeRar); P.melee.kit = true; changed = true; }
    if (!P.skills[1] || P.skills[1].id !== k.skill) { P.skills[1] = A.makeSlot(k.skill); P.skills[1].kit = true; changed = true; }
    if (!P.skills[0] || P.skills[0].id !== k.ult) { P.skills[0] = A.makeSlot(k.ult); P.skills[0].kit = true; changed = true; }
    if (k.lv > 0) { P.skills[1].lv = k.lv; changed = true; }
    if (k.ulv > 0) { P.skills[0].lv = k.ulv; changed = true; }
    // the armour: a fresh set, straight on (enchanted as any piece of its rarity is: Inv.make)
    if (k.armor.length && P.equip) {
      for (const id of k.armor) { const d = G.ARMOR_BY_ID[id]; if (!d || P.equip[d.slot]) continue; P.equip[d.slot] = G.Inv.make('armor', id, 1); G.save.mark('items', id); }
      changed = true;
    }
    const IV = G.Inv;
    if (k.gren && IV) { IV.stow(P, IV.make('item', k.gren.id, k.gren.n)); changed = true; }
    // what is given once a run (a resumed run, a lantern's restart, a co-op player coming back keep what they had): the coins, the boon
    const GM = G.game, run = GM && GM.run;
    if (run && !run.metaKit && !hall) {
      run.metaKit = 1;
      const cA = M.COMMON_BY.coins.amount, coins = cA[Math.min(cA.length - 1, m.buy.coins | 0)];
      if (coins) run.coins = (run.coins || 0) + coins;
      if (m.buy.boon) { run.metaBoon = 'due'; run.metaBoonN = Math.min(2, m.buy.boon | 0); run.metaBoonTook = 0; }
      if (m.buy.perk1 && G.Classes && G.Classes.PERKS && G.Classes.PERKS[P.cls]) run.metaTome = 'due';
      // (null when nobody comes along: written all the same, so that what a player had as its line was lost - core.js K.mine - says so too)
      const mk = M.mercOf(m);
      run.merc = mk && mk !== 'none' ? { type: mk, lv: 1, xp: 0, left: G.Rooms2.MERC.term, downs: 0, dArea: 0 } : null;
      run.bounty = G.Bounty ? G.Bounty.fresh(m.buy.bounty | 0) : null; // (the posters to choose: js/bounty.js. null as above)
    }
    if (changed) { P.recalc(); P.hp = P.stats.maxHp; for (const s of P.skills) if (s) s.maxCd = A.cdOf(s); Wp.dirty = true; }
  };
  // the first boon: offered once the run has begun (the first area in, the screen free); a run that already holds boons (a co-op player
  // coming back in) is not offered one. run.metaBoon: 'due' to be offered, 1 offered (on the screen), 2 taken (or nothing there to take)
  // A screen gone without a card taken (another screen or the game put over it, a page taken up again from a save made while it was up):
  // due again, offered again a moment later - or at once when the lift chamber's shut veil is touched
  // still to be chosen: due, or offered and not taken (one holding boons already is not offered one: older saves took the boon as 1 too)
  // (bought twice: chosen twice, one screen after the other - run.metaBoonN the choices, run.metaBoonTook those made; the boons they
  // gave are not boons "held already")
  const boonHeld = (P, run) => (P.buffs ? P.buffs.size : 0) > (run.metaBoonTook | 0);
  M.firstDue = function () {
    const GM = G.game, run = GM && GM.run, P = G.player;
    return !!run && (run.metaBoon === 'due' || run.metaBoon === 1) && M.on() && !!P && !boonHeld(P, run);
  };
  let againAt = 0;
  setInterval(() => {
    const GM = G.game, run = GM && GM.run, P = G.player;
    if (run && run.metaBoon === 1 && M.firstDue() && GM.state !== 'buff' && !GM.transitioning && !document.querySelector('#screens :is(.bs-cards, .nu-cards)') && !(G.InvUI && G.InvUI.isOpen())) { run.metaBoon = 'due'; againAt = performance.now() + 2500; }
    // (in the lift chamber of the first area, arrival.js: as soon as the area is up, while you are still inside)
    const inRoom = !!(G.Arrival && G.Arrival.mine());
    if (!run || run.metaBoon !== 'due' || !M.on() || GM.bout || GM.state !== 'playing' || GM.transitioning || GM._warming || (GM.time || 0) < (inRoom ? 1.5 : 4) || !P || P.dead) return;
    if (G.ui && performance.now() < (G.ui.bannerHold || 0)) return;
    if (performance.now() < againAt) return;
    run.metaBoon = 1;
    if (boonHeld(P, run)) return;
    if (!GM.rollBuffs(1).length) { run.metaBoon = 2; return; } // (nothing there to choose: nothing waits for it)
    const nB = Math.max(1, run.metaBoonN | 0), k = (run.metaBoonTook | 0) + 1;
    GM.offerBuffs(false, { own: true, title: 'FIRST BOON', head: '出発の加護', step: [k, nB], sub: nB > 1 ? `出発の加護 ${k}/${nB} — 1つを選べ` : '出発の加護 — 1つを選べ', onPicked: () => {
      if (GM.run !== run) return;
      run.metaBoonTook = k;
      if (k < nB) { run.metaBoon = 'due'; againAt = performance.now() + 700; } else run.metaBoon = 2; // (the next one a moment later)
    } });
  }, 400);
  // until it is chosen the lift chamber's veil holds the player in (arrival.js AR.holds): touched, the screen comes up again if it is not
  if (G.Arrival && G.Arrival.holds) G.Arrival.holds.push({ on: () => M.firstDue(), say: '🌟 出発の加護を選ぶと帳が開く', touch: () => { againAt = 0; } });
  // its wait, under the middle's card as a clear's boon has it (ui.js UI.waits): the game's time it waits for, read each frame
  if (G.ui && G.ui.waits) G.ui.waits.push(() => {
    const GM = G.game, run = GM && GM.run, P = G.player;
    if (!run || run.metaBoon !== 'due' || !M.on() || GM.transitioning || GM._warming || !P || boonHeld(P, run)) return null;
    const need = G.Arrival && G.Arrival.mine() ? 1.5 : 4, now = performance.now();
    const at = Math.max(now + Math.max(0, need - (GM.time || 0)) * 1000, (G.ui && G.ui.bannerHold) || 0, againAt);
    return { key: 'first', label: '出発の加護まで', at, total: Math.max(need * 1000, at - now) };
  });

  // ---------------- 一の巻を持って出発: the class's first volume, a 秘伝の書 laid before you at the start, after the first boon(s) ----------------
  // run.metaTome: 'due' to be laid, 1 laid (lying before you, or in the hands), 2 taken. The scroll is a guardian's own (tome.js TM.lay):
  // it falls in the lift chamber between the lift's platform and the doorway, in sight from the platform (out of the fight), is picked up, opened in the hands and chosen on;
  // until then the chamber's veil holds you in (AR.holds below; without the chamber, the gates hold you: TM.mustPick). Laid again where it
  // lay when the world is made again (a run taken up again) before it was read; never once a perk is held. A run that holds it counts its
  // perks from one: the first guardian gives the 二の巻 (easy's first guardian too: one, not two), none after. The volumes come from the
  // class's own list (classes.js CL.PERKS); nothing of it is named here
  const CLs = () => G.Classes;
  M.tomeDue = function () {
    const GM = G.game, run = GM && GM.run, P = G.player, C = CLs();
    return !!run && (run.metaTome === 'due' || run.metaTome === 1) && M.on() && !!P && !!C && C.perksOf(P).length === 0;
  };
  if (CLs() && CLs().perkDue) {
    const C = CLs(), pd0 = C.perkDue;
    C.perkDue = function () {
      const GM = G.game, R = G.Run, P = G.player, run = GM && GM.run;
      if (!run || !run.metaTome) return pd0.apply(this, arguments);
      if (!R || !P || !GM.area || GM.tutorial) return 0;
      let done = Math.floor((GM.area - 1) / R.CYCLE);
      if (R.isBoss(GM.area) && GM.areaCleared) done++;
      return Math.max(0, Math.min(2, 1 + done) - C.perksOf(P).length);
    };
  }
  // where it is laid: in the chamber, on the floor between the lift's platform and the doorway, in its line (seen from the platform) (co-op: each player's a little
  // aside of the others', TM.slot); without the chamber, before you where there is floor for it (tome.js picks the spot)
  function tomeAt() {
    const T = G.Tome, w = G.world, R = G.Arrival && G.Arrival.room && G.Arrival.room(), P = G.player;
    if (R && G.Arrival.mine()) {
      const sl = T.slot ? T.slot() : { i: 0, n: 1 }, x = R.cx + (sl.n > 1 ? (sl.i - (sl.n - 1) / 2) * 1.2 : 0), z = R.zB - 5.2;
      const g = w.groundAt(new THREE.Vector3(x, R.fy + 0.4, z), 0.05, 1.5);
      return { at: new THREE.Vector3(x, g > R.fy - 0.3 && g < R.fy + 0.3 ? g : R.fy, z), exact: true };
    }
    const f = P.forward(); f.y = 0; if (f.lengthSq() < 1e-6) f.set(0, 0, -1); f.normalize();
    return { at: P.pos.clone().addScaledVector(f, 2.2), exact: false };
  }
  setInterval(() => {
    const GM = G.game, run = GM && GM.run, P = G.player, C = CLs(), T = G.Tome;
    if (!run || !C || !T) return;
    if (run.metaTome && run.metaTome !== 2 && P && C.perksOf(P).length) { run.metaTome = 2; return; } // (chosen)
    const inRoom = !!(G.Arrival && G.Arrival.mine());
    if ((run.metaTome !== 'due' && run.metaTome !== 1) || !M.on() || M.firstDue() || GM.bout || GM.state !== 'playing' || GM.transitioning || GM._warming || (GM.time || 0) < (inRoom ? 1.5 : 4) || !P || P.dead || !G.world) return;
    if (G.ui && performance.now() < (G.ui.bannerHold || 0)) return;
    if (C._offering || T.reading) return;
    if (!(C.PERKS && C.PERKS[P.cls]) || C.perkDue() <= 0) { run.metaTome = 2; return; }
    if (T.pending() > 0 || T.missing() <= 0) return; // (it lies here already)
    // (the first time it falls before you; laid again on a world made again, it lies there already)
    const sp = tomeAt(), again = run.metaTome === 1;
    if (T.lay(sp.at, { exact: sp.exact, fallH: again ? 0 : 1.6 })) run.metaTome = 1;
  }, 400);
  // held in the lift chamber until it is chosen, as the first boon holds (after it)
  if (G.Arrival && G.Arrival.holds) G.Arrival.holds.push({ on: () => !M.firstDue() && M.tomeDue(), say: '📜 秘伝を選ぶと帳が開く' });

  // ---------------- what the common branch adds to the numbers (Player.recalc, with the class's and the boons') ----------------
  // In a run with a slot (solo, co-op: each page its own player and its own save) and in the hall of descent, where the numbers shown are
  // the run's. maxHp: flat, before any % of max hp. skillCd / ultCd: added to the same stats 高速詠唱 / 早起き give (abilities.js A.cdOf)
  M.mods = function () {
    const GM = G.game; if (!GM || !(M.on() || (GM.run && GM.run.lobby))) return null;
    const b = norm(data()).buy, hp = M.COMMON_BY.hp.amount[Math.min(3, b.hp | 0)], cd = M.COMMON_BY.cd.amount[Math.min(3, b.cd | 0)];
    return hp || cd ? { maxHp: hp, skillCd: cd, ultCd: cd } : null;
  };
  // the lanterns added to a run's start (runplan.js R.startRevives): where M.mods works. Every difficulty, the extra depths too. Given
  // by Player.resetRun only: a resumed run, a lantern's restart, take the count kept with the run (game.js loadRun) - never added twice
  M.lanterns = function () {
    const GM = G.game; if (!GM || GM.tutorial || !(M.on() || (GM.run && GM.run.lobby))) return 0;
    const c = M.COMMON_BY.lantern; return c.amount[Math.min(c.amount.length - 1, norm(data()).buy.lantern | 0)] || 0;
  };
  // the kits a run starts with, the row 救急キット (js/flask.js G.Medkit): where M.mods works - a run with a slot, the hall
  M.kitStart = function () {
    const GM = G.game; if (!GM || !(M.on() || (GM.run && GM.run.lobby))) return 0;
    const c = M.COMMON_BY.flask; return c.amount[Math.min(c.amount.length - 1, norm(data()).buy.flask | 0)] || 0;
  };
  // the player in the hall takes a purchase / refund of these at once (the numbers on the status screen)
  const hallStats = () => {
    const P = G.player; if (!P || !P.stats || !(G.Lobby && G.Lobby.active)) return;
    P.recalc(); P.hp = P.stats.maxHp;
    if (G.Flask) P.flask = G.Flask.max();
    if (G.Medkit) { P.kits = G.Medkit.start(); G.Inv.kitSeat(P); }
    const A = G.abilities; if (A && A.cdOf) for (const s of P.skills || []) if (s && s.def) s.maxCd = A.cdOf(s);
  };

  // ---------------- the end of a run ----------------
  // result: { end: 'clear' | 'death' | 'quit', first, shown (a run given up whose result screen shows the breakdown: no notice of it) } -> the breakdown (also kept as M.last for the result screen), or null when nothing is
  // due (a developer's run, the tutorial, a run already paid). Paid once a run whatever the way it ends (each co-op page pays its own player)
  const PAID_KEEP = 30;
  M.award = function (result) {
    const GM = G.game, run = GM && GM.run, R = G.Run;
    if (!run || run.dev || run.metaPaid || !M.on() || !R) return null;
    run.metaPaid = 1;
    const o = result || {}, clear = o.end === 'clear';
    let bosses;
    if (clear) bosses = Math.floor(R.areas() / R.CYCLE);
    else { bosses = Math.floor((Math.max(1, GM.area) - 1) / R.CYCLE); if (R.isBoss(GM.area) && GM.areaCleared) bosses++; }
    const res = M.calc({ diff: run.diff || R.cur, bosses, clear, first: !!o.first, lanterns: run.lanterns || 0, lanternsOn: R.revivesAllowed() });
    if (M.timeBonus) M.timeBonus(res, run, clear ? R.areas() : Math.max(1, GM.area | 0), clear); // (the run's time: its row, and a bonus once it is set - the end of this file)
    res.end = o.end; res.run = run;
    // A run is paid once in all, however many times it is left and come back to (a shared game's guest out of it and in again): what each
    // run has paid is kept by its number, and only what this end is worth over that is given - never taken back
    let give = res.total;
    if (run.rid) {
      sync();
      const L = Array.isArray(data().paid) ? data().paid : [], was = (L.find((q) => q && q[0] === run.rid) || [0, 0])[1] || 0;
      give = Math.max(0, res.total - was);
      if (was > 0) { res.rows.push({ label: '受け取り済み', v: -Math.min(was, res.total) }); res.total = give; }
      if (give > 0) tx((m) => { m.paid = (Array.isArray(m.paid) ? m.paid : []).filter((q) => q && q[0] !== run.rid).concat([[run.rid, was + give]]).slice(-PAID_KEEP); m.got += give; });
    } else if (give > 0) tx((m) => { m.got += give; });
    res.left = M.pts();
    M.last = res;
    if (o.end === 'quit' && !o.shown && res.total > 0 && G.ui && G.ui.toast) G.ui.toast(`${W.icon} ${W.pt} +${U.fmt(res.total)}`, 'good');
    return res;
  };
  // the block of the result screens (the breakdown of this run's award)
  M.resultHTML = function (res) {
    res = res || M.last;
    const GM = G.game; if (!res || (GM && GM.run && res.run !== GM.run)) return '';
    const fmtX = (x) => '×' + (Math.round(x * 100) / 100);
    return `<div class="mt-res"><div class="mt-res-h">${W.icon} ${W.result}</div>
      <div class="mt-res-rows">${res.rows.map((r) => `<div class="mt-res-r"><span>${esc(r.label)}</span><b>${r.t !== undefined ? U.time(r.t) + (r.x !== undefined ? ' ' + fmtX(r.x) : '') : r.x !== undefined ? fmtX(r.x) : U.fmt(r.v)}</b></div>`).join('') || `<div class="mt-res-r"><span>倒した守護者なし</span><b>0</b></div>`}</div>
      <div class="mt-res-t"><span>合計</span><b>+${U.fmt(res.total)}</b></div>
      <div class="mt-res-l">${W.left} ${U.fmt(res.left || 0)}</div></div>`;
  };

  // ---------------- the screens ----------------
  const RNAME = (r) => (G.RARITY[r] ? G.RARITY[r].name : r);
  const RCOL = (r) => (G.RARITY[r] ? G.RARITY[r].color : '#ccc');
  const purse = () => { const m = M.data(); return `<div class="mt-purse"><span class="mt-coin">${W.icon}</span><b>${U.fmt(m.pts)}</b><small>${W.pt}　${W.got} ${U.fmt(m.got)}</small></div>`; };
  const lead = () => (M.got() > 0 ? '' : `<div class="hs-lead mt-lead">${W.how}</div>`);
  const pips = (n, max) => `<span class="mt-pips">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
  const keyBack = (s, back) => {
    const gen = s._gen; // (the screen drawn again in place is the same node: this drawing's key goes with it)
    const k = (e) => { if (G.ui.gone(s, gen)) { window.removeEventListener('keydown', k, true); return; } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); window.removeEventListener('keydown', k, true); if (G.game) G.game.escCloseT = performance.now(); back(); } }; // (escCloseT: the pointer the browser lets go at that Esc is taken back, no pause menu - as js/hallui.js does)
    window.addEventListener('keydown', k, true);
  };
  const sfx = (k) => { if (G.sfx && G.sfx.ui) G.sfx.ui(k); };
  // 功績の台: the points, the common branch, refunding, the way into each class's branch
  M.openTable = function (back) {
    back = back || (() => G.ui.title());
    const UI = G.ui, m = M.data();
    const card = (c) => {
      const n = m.buy[c.id] | 0, max = c.price.length, nx = M.nextCommon(c.id), done = n >= max;
      const step = c.steps ? `<em>${n ? esc(c.steps[n - 1]) : 'なし'}</em>` : '';
      const hi = c.price.every((p) => p >= 1000) ? ' hi' : ''; // (the dear rows: marked - css/meta.css .mt-card.hi)
      const ch = c.id === 'merc' && n ? mercChips(n) : '';
      return `<div class="mt-card${n ? ' own' : ''}${done ? ' full' : ''}${hi}${ch ? ' wide' : ''}" data-id="${c.id}"><div class="mt-ic">${c.icon}</div>
        <div class="mt-tx"><b>${esc(c.name)}${step}</b><small>${esc(c.desc)}</small>${max > 1 ? pips(n, max) : ''}</div>
        <div class="mt-act">${nx ? `<button class="btn small mt-buy${m.pts >= nx.price ? '' : ' poor'}${nx.price >= 1000 ? ' hi' : ''}" data-buy="${c.id}">${n ? (c.steps ? esc(c.steps[n]) : '') : W.buy} <i>${W.icon}${U.fmt(nx.price)}</i></button>` : `<span class="mt-done">${W.picked}</span>`}
        ${n ? `<button class="mt-ref" data-ref="${c.id}">${W.refund}</button>` : ''}</div>${ch}</div>`;
    };
    // なじみの傭兵, once bought: who comes along, chosen on the row as a class's kinds are on its branch
    const mercChips = (n) => {
      const MS = G.Rooms2.MERCS, cur = M.mercOf(m), can = M.mercKinds(n);
      return `<div class="mc-chips mt-mercs">${Object.keys(MS).concat('none').map((k) => {
        const d = MS[k], ok = !d || can.includes(k), on = cur === k;
        const body = d ? `<div class="mc-kn">${esc(d.role)}</div><span class="mc-pc"><i>${d.icon}</i><b>${esc(d.name.replace('傭兵', ''))}</b><small>${esc(d.desc)}</small></span>` : '<span class="mc-pc none"><b>連れて行かない</b></span>';
        return `<div class="mc-chip${on ? ' on' : ''}${ok ? '' : ' locked'}">${body}<div class="mc-ca">${on ? `<span class="mc-on">${W.picked}</span>` : ok ? `<button class="btn small" data-mc="${k}">${W.pick}</button>` : '<span class="mc-need">「全5種」で解放</span>'}</div></div>`;
      }).join('')}</div>`;
    };
    // a class's row: its name, what it starts with now (the weapons on one line, the skill and the ultimate on the next), the points in it
    const kitLines = (c) => {
      let k = null; try { k = M.kitOf(c.id); } catch (e) { return ''; }
      const nm = (d) => (d ? esc(d.name) : '—'), sk = G.SKILL_BY_ID;
      return `<span class="mt-kit"><span>${nm(G.WEAPON_BY_ID[k.gun])}・${nm(G.MELEE_BY_ID[k.melee])}</span><span>${nm(sk[k.skill])} Lv${(k.lv | 0) + 1}・${nm(sk[k.ult])} Lv${(k.ulv | 0) + 1}</span></span>`;
    };
    const clsRow = (c) => { const sp = M.spent({ buy: {}, cls: { [c.id]: m.cls[c.id] || {} } }); return `<button class="mt-clsb" data-c="${c.id}" style="--cc:${c.col}"><span class="mt-clsi">${c.icon}</span><b>${esc(c.name)}</b>${kitLines(c)}<small>${sp ? `${W.icon}${U.fmt(sp)}` : '—'}</small></button>`; };
    const HU = G.HallUI, s = G.NuTable ? G.NuTable.draw(back) : UI.screen(`<div class="panel mt-wrap">${HU ? HU.title('merit', W.table) : `<h2>${W.icon} ${W.table}</h2>`}${purse()}${lead()}
      <div class="pn-scroll"><div class="mt-sec">${W.common}</div><div class="mt-grid">${M.COMMON.map(card).join('')}</div>
      <div class="mt-sec">${W.cls}</div><div class="mt-clss">${CLS().LIST.map(clsRow).join('')}</div></div>
      <div class="mt-foot"><button class="btn small" id="mt-all">${W.refundAll}</button><button class="btn" id="mt-back">↩ ${HU ? HU.leaveWord(back) : W.back}</button></div></div>`, 'dim mt-screen');
    // (marked as the table: a class's branch opened from here goes back to it in one step, and its 功績の台 button is that same step -
    // the table is never opened again over a branch, so that 戻る never walks back through screens stacked one on another)
    const again = () => M.openTable(back); again.mtTable = back;
    s.querySelectorAll('[data-buy]').forEach((b) => { b.onclick = () => { if (M.buy({ common: b.dataset.buy })) sfx('buy'); else if (G.NuTable) { sfx('deny'); G.NuTable.nope(b); return; } again(); }; });
    s.querySelectorAll('[data-ref]').forEach((b) => { b.onclick = () => { if (M.refund({ common: b.dataset.ref })) sfx('click'); again(); }; });
    s.querySelectorAll('[data-mc]').forEach((b) => { b.onclick = () => { M.pickMerc(b.dataset.mc); sfx('select'); again(); }; });
    s.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { sfx('click'); M.openClass(b.dataset.c, again); }; });
    s.querySelector('#mt-all').onclick = () => {
      sfx('click');
      UI.choice(`${W.refundAll}？`, `強化を全て払い戻します。${W.pt}は全額戻ります。`, [{ icon: '↺', label: W.refundAll, onPick: () => { M.refundAll(null); sfx('click'); again(); } }, { icon: '↩', label: 'キャンセル', onPick: again }], again);
    };
    const bk = () => { sfx('back'); back(); };
    s.querySelector('#mt-back').onclick = bk; keyBack(s, bk);
    const g = M.data().gift; if (g) { tx((mm) => { delete mm.gift; }); UI.toast(`${W.icon} 過去のクリア記録から ${W.pt} ${U.fmt(g)} を入手`, 'good'); }
    M.sayBack();
    return s;
  };
  // the class's branch and the choice of its starting kit. o.tabs: shown as the hall's bench's second tab (js/hallui.js H.benchTabs) -
  // the bench's heading and tabs where the class's own heading was
  M.openClass = function (cls, back, o) {
    if (G.NuClass) return G.NuClass.tree(cls, back, o); // (a PC: js/nuiclass.js)
    if (!back) { back = () => M.openTable(); back.mtTable = null; }
    o = o || {};
    const UI = G.ui, CLx = CLS(), c = CLx.of(cls), m = M.data(), s0 = m.cls[c.id] || {}, own = s0.k || {}, kit = M.kitOf(c.id), list = M.kindList(c.id);
    const gun = (id) => G.WEAPON_BY_ID[id], mel = (id) => G.MELEE_BY_ID[id], skd = (id) => G.SKILL_BY_ID[id];
    const piece = (d, sub) => (d ? `<span class="mc-pc" style="--rc:${RCOL(d.rarity)}"><i>${d.icon || ''}</i><b>${esc(d.name)}</b>${sub ? `<small>${sub}</small>` : ''}</span>` : '<span class="mc-pc none">—</span>');
    // a ladder of grades: [names], the grade reached (absolute), the base grade; k: the save's key
    const ladder = (k, names, cols, reach, base, label) => {
      const nx = M.nextGrade(c.id, k), bought = M.gradeOf(c.id, k);
      return `<div class="mc-lad"><span class="mc-lab">${label}</span><span class="mc-steps">${names.map((n, i) => `<i class="${i <= reach ? 'on' : ''}${i < base ? ' base' : ''}" style="--rc:${cols[i]}">${esc(n)}</i>`).join('<em>›</em>')}</span>
        <span class="mc-ba">${nx ? `<button class="btn small mt-buy${m.pts >= nx.price ? '' : ' poor'}" data-g="${k}">${esc(names[reach + 1])} <i>${W.icon}${U.fmt(nx.price)}</i></button>` : '<span class="mt-done">最大</span>'}${bought ? `<button class="mt-ref" data-gr="${k}">${W.refund}</button>` : ''}</span></div>`;
    };
    const RN = M.RAR.map(RNAME), RC = M.RAR.map(RCOL);
    const g = M.baseGrade(c.id, 'gun') + (s0.g | 0), mg = M.baseGrade(c.id, 'melee') + (s0.m | 0);
    // the kinds of one sort: chips (the class's own first); one owned can be chosen, one not owned bought
    const chips = (t, label, show) => {
      const ks = list.filter((x) => x.t === t);
      if (ks.length < 2) return '';
      const cur = t === 'gun' ? kit.gunKind : t === 'melee' ? kit.meleeKind : null;
      return `<div class="mc-kinds"><span class="mc-lab">${label}</span><div class="mc-chips">${ks.map((x) => {
        const mine = x.base || x.free || own[x.key], body = show(x);
        const on = t === 'gun' || t === 'melee' ? (x.base ? !cur : cur === x.key) : t === 'skill' ? kit.skill === x.id : t === 'ult' ? kit.ult === x.id : t === 'core' ? kit.atts.core === x.id : t === 'gren' ? (x.id ? !!kit.gren && kit.gren.id === x.id : !kit.gren) : t === 'optic' ? (kit.atts.optic || null) === (x.id || null) : false;
        // (one the grade does not reach yet gives nothing to start with - M.kitOf takes the class's own - so it is not there to pick)
        const able = t === 'gun' ? !!M.pieceAt(x, g) : t === 'melee' ? !!M.pieceAt(x, mg) : true;
        const act = mine ? (on ? `<span class="mc-on">${W.picked}</span>` : `<button class="btn small" data-pick="${t}" data-k="${x.key || ''}"${able ? '' : ' disabled'}>${W.pick}</button>`)
          : `<button class="btn small mt-buy${m.pts >= M.kindPrice(c.id, x.key) ? '' : ' poor'}" data-k="${x.key}" data-buyk="1">${W.buy} <i>${W.icon}${U.fmt(M.kindPrice(c.id, x.key))}</i></button>`;
        return `<div class="mc-chip${on ? ' on' : ''}${mine ? '' : ' locked'}">${body}<div class="mc-ca">${act}${!x.base && own[x.key] ? `<button class="mt-ref" data-refk="${x.key}">${W.refund}</button>` : ''}</div></div>`;
      }).join('')}</div></div>`;
    };
    const gunBody = (x) => { const id = M.pieceAt(x, g), d0 = id && gun(id), d = d0 && G.armAt(d0, M.raised(d0, g)); return `<div class="mc-kn">${esc(x.name)}${x.base ? '<em>初期装備</em>' : ''}</div>${d ? piece(d, RNAME(d.rarity)) : `<span class="mc-need">銃のレアリティが${RNAME(M.RAR[x.r.findIndex(Boolean)])}以上で使える</span>`}`; };
    const melBody = (x) => { const id = M.pieceAt(x, mg), d0 = id && mel(id), d = d0 && G.armAt(d0, M.raised(d0, mg)); return `<div class="mc-kn">${esc(x.name)}${x.base ? '<em>初期装備</em>' : ''}</div>${d ? piece(d, RNAME(d.rarity)) : `<span class="mc-need">近接のレアリティが${RNAME(M.RAR[x.r.findIndex(Boolean)])}以上で使える</span>`}`; };
    const skBody = (x) => { const d = skd(x.id); return `<div class="mc-kn">${x.t === 'ult' ? 'アルティメット' : 'スキル'}${x.base ? '<em>初期装備</em>' : ''}</div>${piece(d, d ? esc(d.desc) : '')}`; };
    const coreBody = (x) => { const a = G.ATT_BY_ID[x.id]; return `<div class="mc-kn">属性コア${x.base ? '<em>初期装備</em>' : ''}</div>${piece(a, '')}`; };
    const grenBody = (x) => { const d = x.id && G.ITEM_BY_ID[x.id]; return `<div class="mc-kn">投擲物${x.base ? '<em>初期装備</em>' : ''}</div>${d ? piece(d, `${tree(c.id).gren_n || 3}個持って出発`) : '<span class="mc-pc none"><b>追加なし</b></span>'}`; };
    // a sight the gun of the kit does not take is chosen all the same: it goes on no gun, and the chip says so
    const optBody = (x) => {
      const a = x.id && G.ATT_BY_ID[x.id], fits = !a || G.attOk(a, gun(kit.gun));
      return `<div class="mc-kn">照準器${x.base ? '<em>初期装備</em>' : ''}</div>${a ? piece(a, '') : '<span class="mc-pc none"><b>照準器なし</b></span>'}${fits ? '' : '<span class="mc-need">今の銃には装着不可</span>'}`;
    };
    // the kit as it will start (the right-hand summary)
    const kg = G.armAt(gun(kit.gun), kit.gunRar), km = G.armAt(mel(kit.melee), kit.meleeRar), ks = skd(kit.skill), ku = skd(kit.ult);
    const armorTxt = kit.armor.length ? `${G.ARMOR_MAT_BY_ID[tree(c.id).armor].name}の防具（${RNAME(M.ARMOR_R[s0.a | 0])}）一式` : 'なし';
    const sum = `<div class="mc-sum"><div class="mc-sec">${W.kit}</div>
      <div class="mc-row"><span class="cls-tag">銃</span>${piece(kg, Object.values(kit.atts).map((a) => G.ATT_BY_ID[a]).filter((a) => a && G.attOk(a, kg)).map((a) => `${a.icon}${esc(a.name)}付き`).join('・'))}</div>
      <div class="mc-row"><span class="cls-tag">近接</span>${piece(km, '')}</div>
      <div class="mc-row"><span class="cls-tag">スキル</span>${piece(ks, `Lv${(kit.lv | 0) + 1}`)}</div>
      <div class="mc-row"><span class="cls-tag">アルティメット</span>${piece(ku, `Lv${(kit.ulv | 0) + 1}`)}</div>
      <div class="mc-row"><span class="cls-tag">防具</span><span class="mc-pc${kit.armor.length ? '' : ' none'}"><b>${esc(armorTxt)}</b></span></div>
      ${kit.gren ? `<div class="mc-row"><span class="cls-tag">投擲</span>${piece(G.ITEM_BY_ID[kit.gren.id], `×${kit.gren.n}`)}</div>` : ''}
      <div class="mc-note">上限：レア・Lv3・防具はアンコモン</div></div>`;
    const T = tree(c.id);
    const body = `
      ${ladder('g', RN, RC, g, M.baseGrade(c.id, 'gun'), '銃レアリティ')}
      ${chips('gun', '銃の種類', gunBody)}
      ${T.optic ? chips('optic', '照準器', optBody) : ''}
      ${ladder('m', RN, RC, mg, M.baseGrade(c.id, 'melee'), '近接レアリティ')}
      ${chips('melee', '近接の種類', melBody)}
      ${ladder('lv', ['Lv1', 'Lv2', 'Lv3'], ['#c8bca4', '#e8d8a8', '#ffd27a'], s0.lv | 0, 0, 'スキルのLv')}
      ${chips('skill', 'スキルの種類', skBody)}
      ${ladder('u', ['Lv1', 'Lv2', 'Lv3'], ['#c8bca4', '#e8d8a8', '#ffd27a'], s0.u | 0, 0, 'アルティメットのLv')}
      ${chips('ult', 'アルティメットの種類', skBody)}
      ${T.core ? chips('core', '属性コア', coreBody) : ''}
      ${T.gren ? chips('gren', '投擲物', grenBody) : ''}
      ${ladder('a', ['なし', RNAME('common') + '一式', RNAME('uncommon') + '一式'], ['#8a7e68', RCOL('common'), RCOL('uncommon')], s0.a | 0, 0, '防具')}`;
    const tabs = CLx.LIST.map((x) => `<button class="mc-tab${x.id === c.id ? ' on' : ''}" data-tab="${x.id}" style="--cc:${x.col}" title="${esc(x.name)}">${x.icon}<b>${esc(x.name)}</b></button>`).join('');
    const HU = G.HallUI, TB = HU && o.tabs, head = TB ? HU.title('armory', 'クラス選びの台') + TB.html('tree') : `<h2>${c.icon} ${esc(c.name)}の強化</h2>`;
    const s = UI.screen(`<div class="panel mc-wrap${TB ? ' hs-tabbed' : ''}"${TB ? '' : ' data-sig="mc"'} style="--cc:${c.col}">${head}${purse()}${lead()}
      <div class="mc-tabs">${tabs}</div>
      <div class="pn-scroll"><div class="mc-main"><div class="mc-body">${body}</div>${sum}</div></div>
      <div class="mt-foot"><button class="btn small" id="mc-all">このクラスを払い戻す</button><button class="btn small" id="mc-table">${HU ? HU.ic('merit') : W.icon + ' '}${W.table}</button><button class="btn" id="mc-back">↩ ${HU ? HU.leaveWord(back) : W.back}</button></div></div>`, TB ? 'solid mt-screen' : 'dim mt-screen'); // (the bench's: the backdrop of its first tab)
    const again = () => M.openClass(c.id, back, o);
    s.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => { if (M.buy({ cls: c.id, grade: b.dataset.g })) sfx('buy'); again(); }; });
    s.querySelectorAll('[data-gr]').forEach((b) => { b.onclick = () => { if (M.refund({ cls: c.id, grade: b.dataset.gr })) sfx('click'); again(); }; });
    s.querySelectorAll('[data-buyk]').forEach((b) => { b.onclick = () => { if (M.buy({ cls: c.id, kind: b.dataset.k })) sfx('buy'); again(); }; });
    s.querySelectorAll('[data-refk]').forEach((b) => { b.onclick = () => { if (M.refund({ cls: c.id, kind: b.dataset.refk })) sfx('click'); again(); }; });
    s.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => { M.choose(c.id, b.dataset.pick, b.dataset.k || null); sfx('select'); again(); }; });
    s.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { if (b.dataset.tab === c.id) return; sfx('click'); M.openClass(b.dataset.tab, back, o); }; });
    if (TB) TB.wire(s, 'tree', () => c.id);
    s.querySelector('#mc-all').onclick = () => { sfx('click'); UI.choice(`${c.name}の強化を払い戻しますか？`, `このクラスの強化を全て払い戻します。${W.pt}は全額戻ります。`, [{ icon: '↺', label: '払い戻す', onPick: () => { M.refundAll(c.id); sfx('click'); again(); } }, { icon: '↩', label: 'キャンセル', onPick: again }], again); };
    // the table: the one this branch was opened from (its own way out kept), or - opened from elsewhere (the bench) - the table with
    // this branch's way out as its own: 戻る from it leaves as the branch would have, never back into this class's branch
    s.querySelector('#mc-table').onclick = () => { sfx('click'); if ('mtTable' in back) back(); else M.openTable(back); };
    const bk = () => { sfx('back'); back(); };
    s.querySelector('#mc-back').onclick = bk; keyBack(s, bk);
    // (the lobby's armoury re-dresses the player on a change: told here)
    if (M.onChange) try { M.onChange(c.id); } catch (e) { console.error(e); }
    return s;
  };

  // Items taken off the shelf (the fifth skill slot: every player has it now, Player.maxSkills; the third card of the 秘伝の書, 2026-12-04):
  // one bought in an older save is refunded once, as it is read - the points come back whole (what is spent is counted from M.COMMON, so
  // the mark alone is left to take away), and the mark goes. The price paid (M.GONE's) is kept as m.back until the hall has said so once.
  // (最初の回復薬, potion: 2026-12, the healing consumables gave way to the flask, js/flask.js. ショップのリロール, freeShop: 2026-12-23, the
  // re-roll is cheap in coins as it is)
  M.GONE = { slot5: [], tome: [300], potion: [80], freeShop: [120, 500, 1500] };
  const GONE_NAME = { tome: '秘伝の書の選択肢', potion: '功績「最初の回復薬」', freeShop: '功績「ショップのリロール」' };
  function dropGone() {
    for (const id in M.GONE) {
      if (!(norm(data()).buy[id] > 0)) continue;
      tx((m) => {
        const n = m.buy[id] | 0; if (!(n > 0)) return;
        let paid = 0; for (let i = 0; i < n; i++) paid += M.GONE[id][i] || 0;
        delete m.buy[id];
        if (paid) { m.back = (m.back || 0) + paid; m.backWhat = (m.backWhat || []).concat(GONE_NAME[id] ? [GONE_NAME[id]] : []); }
      });
    }
  }
  // the word in the hall: once, as soon as the hall is up and nothing is open over it (the table says it too, if it is opened first)
  M.sayBack = function () {
    const m = M.data(), n = m.back; if (!(n > 0)) return false;
    const what = (m.backWhat && m.backWhat.length ? m.backWhat : [GONE_NAME.tome]).join('・');
    tx((mm) => { delete mm.back; delete mm.backWhat; });
    if (G.ui && G.ui.toast) G.ui.toast(`${W.icon} ${what}を払い戻し — ${W.pt} ${U.fmt(n)} 返還`, 'good');
    return true;
  };
  setInterval(() => {
    const GM = G.game;
    if (!(norm(data()).back > 0) || !GM || GM.state !== 'playing' || !(G.Lobby && G.Lobby.active) || (GM.time || 0) < 1.5) return;
    if (G.ui && G.ui.el && G.ui.el.screens && G.ui.el.screens.firstChild) return;
    M.sayBack();
  }, 500);

  // ---------------- the run's time (runclock.js): its row in the award, and a bonus for a quick run ----------------
  // TIME_BONUS: null = no bonus: the row shows the time alone and the 功績 are as they were. Set to { max: 0.3, full: a, zero: b }
  // (seconds an area): a run of a x its areas or less is paid x(1 + max), one of b x its areas or more nothing extra, a straight line
  // between. The areas: all of them for a clear, the area reached otherwise (a fall and a run given up are paid for their pace so far).
  // Set (2026-12-04): a minute and a half an area or less is paid in full, three and a half or more nothing extra; one measure for
  // every difficulty
  M.TIME_BONUS = { max: 0.3, full: 90, zero: 210 };
  M.timeBonusX = function (t, areas, B) {
    B = B === undefined ? M.TIME_BONUS : B;
    if (!B || !(areas > 0) || !(B.zero > B.full)) return 1;
    const k = Math.max(0, Math.min(1, (B.zero * areas - t) / ((B.zero - B.full) * areas)));
    return 1 + B.max * k;
  };
  // (clear: the run was cleared - its row is クリアタイム; a fall or a run given up: 経過時間)
  M.timeBonus = function (res, run, areas, clear) {
    const t = Math.max(0, +run.playT || 0), row = { label: clear ? 'クリアタイム' : '経過時間', t };
    const x = res.total > 0 ? M.timeBonusX(t, areas) : 1;
    if (x > 1) { res.mul *= x; res.total = Math.round(res.base * res.mul); row.x = Math.round(x * 100) / 100; }
    res.rows.push(row);
  };

  seed();
  M.dropGone = dropGone; dropGone();
})();
