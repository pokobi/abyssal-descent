'use strict';
// Run plan: difficulty, segments of 7 areas (5 ordinary ones, a merchant-only preparation area, then the guardian), which field each segment is in,
// the enemy cap, stat multipliers and the "depth" used by mutations / anomalies / pile resistance.
(function () {
  const R = (G.Run = G.Run || {}); // (a field's own guardian may be registered before this file: R.FIELD_BOSS)

  // fields: graveyard (outdoor night) / gate (dungeon entrance) / halls (deep multi-storey dungeon) / ruin (the ruined depths)
  R.DIFFS = {
    easy: { name: 'イージー', en: 'EASY', icon: '🌙', col: '#7acb6a', areas: 14, mul: 0.65, segs: [['grave', 3], ['grave', 5]], draw: [[0], [0, 1]], depth: [0, 0], desc: '短めのラン。敵も穏やか。' },
    normal: { name: 'ノーマル', en: 'NORMAL', icon: '⚔️', col: '#e0c070', areas: 21, mul: 1, segs: [['grave', 3], ['gate', 5], ['halls', 7]], draw: [[0], [1, 2], [2, 3]], depth: [0, 0, 0], desc: '' },
    hard: { name: 'ハード', en: 'HARD', icon: '🔥', col: '#e07040', areas: 21, mul: 1.5, segs: [['gate', 3], ['halls', 6], ['ruin', 9]], draw: [[0, 1], [1, 2], [2, 3]], depth: [0, 8, 16], desc: '手強い敵・深層の変異体・異変が現れる。' },
    extra: { name: 'エクストラ', en: 'EXTRA', icon: '☠️', col: '#78b0f0', areas: 21, mul: 3, segs: [['ruin', 6], ['ruin', 10], ['ruin', 10]], draw: [[0, 1], [2, 3], [3]], depth: [6, 22, 34], desc: 'ラン中に魂の灯火は増えない。' },
  };
  R.FIELD_NAME = { mall: 'ショッピングモール', neon: 'ネオン街', jukai: '霧の樹海', library: '沈黙の図書館', fightpit: '地下闘技場', snowpeak: '吹雪の山頂', twister: '竜巻の中', highrise: '建設中の高層ビル', glitch: '壊れた世界', station: '宇宙ステーション', shroom: '光るキノコの森', grave: '墓地', gate: '城門', halls: '大回廊', ruin: '廃墟', hamlet: '廃村', dusk: '夕暮れの都', catacombs: '地下墓所', castle: '古城', flooded: '水没回廊', foundry: '溶鉱炉', frozen: '氷窟', sanctum: '天空の神殿', battlefield: '古戦場', shaft: '大縦坑', mine: '廃坑', pillars: '石柱の海', spire: '逆さの尖塔', plant: '廃発電所', backroom: 'バックルーム' };
  // ---- the fields of a run: four depth tiers of three fields each. A difficulty's segments name the tier (by its first field, as above);
  // every run draws one field of that tier per segment (never the same one twice in a run while there is another to take), so the
  // depth, foe numbers and strength of each segment stay exactly what they were and only the place changes.
  // The backrooms belong to no depth: they stand in all four tiers, so that every segment of every difficulty may draw them, at the odds of
  // any other field there (tiersOf takes a field once; whoever goes through every tier's fields takes each once too).
  R.TIERS = [
    ['grave', 'hamlet', 'dusk', 'battlefield', 'backroom', 'mall', 'neon', 'jukai'], // 地上
    ['gate', 'catacombs', 'castle', 'shaft', 'backroom'], // 入口
    ['halls', 'flooded', 'frozen', 'mine', 'backroom', 'library', 'fightpit', 'snowpeak', 'twister', 'highrise'], // 中層
    ['ruin', 'foundry', 'sanctum', 'pillars', 'spire', 'plant', 'backroom', 'glitch', 'station', 'shroom'], // 深層
  ];
  R.tierOf = (f) => R.TIERS.findIndex((t) => t.includes(f));
  R.baseOf = (f) => { const t = R.TIERS[R.tierOf(f)]; return t ? t[0] : f; };
  // Where each segment draws its field: DIFFS[d].draw[k], the tiers (indices of R.TIERS) segment k draws from, all fields at equal odds -
  // the first segment shallow and the last deep, a harder difficulty a step deeper, two tiers side by side (pokobi, 2026-12-21: the
  // extra's first segment the surface and the entrance, its last the deep alone). What the segment holds stays its own (its depth, foes'
  // strength, guardians: R.segBase, the blue of the deep: R.blue); only the place is drawn.
  const tiersOf = (ts) => { const out = []; for (const t of ts || []) for (const f of R.TIERS[t] || []) if (!out.includes(f)) out.push(f); return out; };
  // R.drawPool(base, D, k) is that segment's whole draw; R.drawPool(base) alone is every field a segment of that tier may draw in any difficulty
  // (what the codex and the tests ask: "can this field be met there").
  R.drawPool = function (base, D, k) {
    if (D) return tiersOf(D.draw && D.draw[k]);
    const ts = [];
    for (const id in R.DIFFS) { const E = R.DIFFS[id]; E.segs.forEach(([b], j) => { if (b === base) for (const t of (E.draw && E.draw[j]) || []) if (!ts.includes(t)) ts.push(t); }); }
    return ts.length ? tiersOf(ts) : [base];
  };
  R.drawWeight = () => 1;
  // retired fields: still the key of their tier (segs, BOSS_POOLS, segBase) and still built for a run that drew them before (its
  // run.fields keep them), but a new draw passes them over whenever their pool has any other field (the blue-fire ruin gave way to the spire, the spire to the power station)
  R.RETIRED = new Set(['ruin', 'spire']);
  R.isField = (f) => R.ready(f) || R.TIERS.some((t) => t[0] === f); // (the first field of a tier is always there)
  R.segBase = (n) => R.def().segs[R.seg(n)][0]; // the tier a segment belongs to (by its first field): what decides its guardians
  // whether area n is in a deep segment (hard's last, every extra one): later used for the "blue depths" look of whatever field it drew.
  // R.blueForce (true / false) overrides it for shots and tests; null leaves it to the segment.
  R.blueForce = null;
  // (the fields that keep their own colour however deep they are met: world.js asks as it makes the world)
  R.NO_BLUE = new Set(['backroom']);
  R.NO_BLUE.add('fightpit'); // (its light is the day through the dome)
  R.NO_BLUE.add('snowpeak'); // (its low sun and its snow are the place)
  R.NO_BLUE.add('jukai');
  R.NO_BLUE.add('neon');
  R.NO_BLUE.add('library'); // (its green shades and white globes are its own in every run)
  R.blue = (n) => (R.blueForce != null ? !!R.blueForce : R.segBase(n) === 'ruin');
  // what colour the fires of such a place burn in (world.js G.Blue.TONES): the nightmare's its purple, the abyss's its red, blue below them
  // (pokobi, 2026-12-26: every area of the two; the fires of the fight keep their own)
  R.tone = () => ['blue', 'blue', 'purple', 'red'][R.look().t] || 'blue';
  // how tall a common foe may stand in a field with a ceiling close overhead (its kind's height, data_enemies.js: an elite is 1.15 of it),
  // and none that flies (game.js enemyPool)
  R.FOE_H = { backroom: 2.6 };
  // a field joins the draw once its generator exists (fieldgen.js registers them)
  R.ready = (f) => !!(G.FieldGen && G.FieldGen.gen && G.FieldGen.gen[f]);
  // legacy: a run saved before the draw existed keeps the fields it was made with (its saved area is rebuilt from them)
  R.legacy = false; R._nextLegacy = false;
  R.drawOn = () => !R.legacy && !!(G.game && G.game.seed);
  // avoid: the fields you went into in your last game (any difficulty): passed over while the tier has another (a new game is a new place)
  R.fieldsFor = function (seed, d, avoid) {
    const D = R.DIFFS[d.id] || R.DIFFS.normal, out = [], used = new Set(), av = new Set(avoid || []);
    const rng = new G.RNG(((seed || 1) ^ G.U.hashStr('fields:' + d.id)) >>> 0);
    D.segs.forEach(([base], k) => {
      const t = R.drawPool(base, D, k), all = t.filter((f) => f === base || R.isField(f)), live = all.filter((f) => !R.RETIRED.has(f)), cand = live.length ? live : all;
      const fresh = cand.filter((f) => !used.has(f)), pref = fresh.filter((f) => !av.has(f)), from = pref.length ? pref : fresh.length ? fresh : cand;
      // one draw per segment, weighted (equal weights pick exactly what floor(r * n) picked before, so normal / easy runs are unchanged)
      const ws = from.map((x) => R.drawWeight(base, x)), tot = ws.reduce((a, b) => a + b, 0);
      let x = rng.next() * tot, f = from[from.length - 1];
      for (let i = 0; i < from.length; i++) { x -= ws[i]; if (x < 0) { f = from[i]; break; } }
      f = f || base;
      used.add(f); out.push(f);
    });
    return out;
  };
  let fieldsKey = '', fieldsVal = null;
  // a run keeps the fields it drew when it began (game.js startRun: G.game.run.fields), so a reload, a resumed run and every screen of a
  // shared game meet the same ones; a run without them (saved before this) draws them again from its seed, as it always did
  R.nextFields = null; // (set just before a run begins: the fields the host of a shared game drew, used instead of drawing)
  R.runFields = function () {
    const run = G.game.run; if (run && Array.isArray(run.fields) && run.fields.length === R.def().segs.length) return run.fields;
    const seed = G.game.seed, key = seed + '|' + R.key() + '|' + Object.keys((G.FieldGen && G.FieldGen.gen) || {}).length;
    if (key !== fieldsKey) { fieldsKey = key; fieldsVal = R.fieldsFor(seed, R.cur); }
    return fieldsVal;
  };
  R.cur = { id: 'normal', lv: 0 };
  // ---- the extra's levels (lv 1 .. R.XMAX, one ladder inside: the save keys extraN, a shared game's { id: 'extra', lv }, every number
  // that grows with lv) are shown as three difficulties: R.XT[t] holds lv from .. to, its guardians at once (crowns) and its colours.
  // Every name / colour / crown of the extra on screen comes from R.look(d); nothing else spells them out.
  R.XMAX = 11;
  R.XT = [
    { name: 'エクストラ', en: 'EXTRA', from: 1, to: 5, crowns: 1, col: '#78b0f0', col2: '#a8c8ec', bg: '#1e2738', desc: 'ラン中に魂の灯火は増えない。' },
    { name: 'ナイトメア', en: 'NIGHTMARE', from: 6, to: 10, crowns: 2, col: '#b48cf0', col2: '#d4bcf6', bg: '#2a1e3c', desc: '守護者が2体同時に現れる。ラン中に魂の灯火は増えない。' },
    { name: 'アビス', en: 'ABYSS', from: 11, to: 11, crowns: 3, col: '#e0584a', col2: '#f1c862', bg: '#3a1512', desc: '守護者が3体同時に現れる。ラン中に魂の灯火は増えない。' },
  ];
  R.xtOf = (lv) => { lv = Math.max(1, Math.min(R.XMAX, lv | 0 || 1)); return R.XT.findIndex((x) => lv >= x.from && lv <= x.to); };
  // R.look(d): how difficulty d (default the run's) is shown. t: 0 for easy / normal / hard, 1-3 for the extra's three; n: the level
  // within its difficulty (0 where it has none: the abyss); crowns: guardians at once (0 off the extra); label: the name with n
  R.look = function (d) {
    d = d || R.cur; const D = R.DIFFS[d.id] || R.DIFFS.normal;
    if (d.id !== 'extra') return { t: 0, id: d.id, name: D.name, en: D.en, n: 0, col: D.col, col2: D.col, crowns: 0, icon: D.icon, desc: D.desc, label: D.name };
    const lv = Math.max(1, Math.min(R.XMAX, d.lv | 0 || 1)), i = R.xtOf(lv), X = R.XT[i], n = X.to > X.from ? lv - X.from + 1 : 0;
    return { t: i + 1, id: 'extra', lv, name: X.name, en: X.en, n, col: X.col, col2: X.col2, bg: X.bg, crowns: X.crowns, icon: '👑'.repeat(X.crowns), desc: X.desc, label: X.name + (n ? n : '') };
  };
  R.set = function (id, lv) { R.cur = { id: R.DIFFS[id] ? id : 'normal', lv: id === 'extra' ? Math.max(1, Math.min(R.XMAX, lv | 0 || 1)) : 0 }; };
  R.def = () => R.DIFFS[R.cur.id];
  R.label = (d) => R.look(d).label;
  R.key = (d) => { d = d || R.cur; return d.id === 'extra' ? 'extra' + d.lv : d.id; };
  R.areas = () => R.def().areas;
  R.CYCLE = 7; // areas 1-5 ordinary, 6 = the merchant-only preparation area, 7 = the guardian
  R.seg = (n) => Math.max(0, Math.min(R.def().segs.length - 1, Math.floor((Math.max(1, n) - 1) / R.CYCLE)));
  R.isBoss = (n) => n % R.CYCLE === 0;
  R.isPrep = (n) => n % R.CYCLE === R.CYCLE - 1;
  R.isLast = (n) => n >= R.areas();
  R.field = (n) => (R.drawOn() ? R.runFields()[R.seg(n)] : R.def().segs[R.seg(n)][0]);
  // A number that differs from segment to segment (the foe cap, the strength exponent, the depth offset) is eased in over the 5 foe areas that follow a boundary
  // instead of jumping at it. Only areas that bring ordinary foes count (the preparation area and the guardian that close a segment are not steps on the way:
  // after the guardian the next area is the very next step), so the first 5 areas of a run, and the last of each segment, are never touched.
  const ease = (t) => { t = Math.max(0, Math.min(1, t)); return 0.5 * t + 0.5 * t * t * (3 - 2 * t); }; // (half straight, half S-curve: steady steps, without a hard start)
  R.foePos = function (n) {
    n = Math.max(1, n);
    if (R.isBoss(n)) n -= 2; else if (R.isPrep(n)) n -= 1; // (these stand where the last ordinary area of their segment stood)
    return n - 2 * Math.min(R.def().segs.length - 1, Math.floor((n - 1) / R.CYCLE));
  };
  R.blend = function (n, vals) {
    const p = R.foePos(n);
    let v = vals[0];
    for (let j = 1; j < vals.length; j++) v += (vals[j] - vals[j - 1]) * ease((p - 5 * j) / 5);
    return v;
  };
  R.cap = (n) => R.blend(n, R.def().segs.map((s) => s[1]));
  // overall strength multiplier; the extra levels' is nums.js G.Nums.extraMul
  R.baseMul = () => (R.cur.id === 'extra' ? G.Nums.extraMul(R.cur.lv) : R.def().mul);
  // the first segment is never brutal: the multiplier is softened there, and comes in fully from segment 2 on (eased in over the boundary)
  const MUL_EXP = [0.35, 0.85, 1];
  R.mul = function (n) {
    const m = R.baseMul();
    if (m <= 1) return m;
    return Math.pow(m, R.blend(n, MUL_EXP));
  };
  // (the guardians keep the plain per-segment step: they are tuned one by one)
  R.stepMul = function (n) {
    const m = R.baseMul();
    if (m <= 1) return m;
    return Math.pow(m, MUL_EXP[Math.min(MUL_EXP.length - 1, R.seg(n))]);
  };
  // what stands on top of all that, segment by segment, to keep up with what a run's own weapons and boons grow by: the health of the foes, the
  // guardians' (the plain step again), and the foes' blows. 悪夢 (extra 6 to 10) asks it of the last segment alone, less and less; 11 not at all
  const ONE = [1, 1, 1];
  R.STIFF = { easy: { hp: [1, 1.2], boss: [1, 1], dmg: [1, 1] }, normal: { hp: [1, 1.3, 1.6], boss: [1, 1.3, 1.5], dmg: ONE }, hard: { hp: [1.15, 1.6, 2], boss: [1.15, 1.5, 1.8], dmg: [1, 1.1, 1.2] },
    extra: { hp: [1, 1.2, 1.6], boss: [1, 1, 1.3], dmg: [1, 1, 1.15] } };
  R.stiff = function (k) {
    const v = R.cur.lv; if (R.cur.id !== 'extra' || v <= 5) return (R.STIFF[R.cur.id] || {})[k] || ONE;
    return k === 'hp' ? [1, 1, Math.max(1, 1.4 - 0.1 * (v - 6))] : ONE;
  };
  // ---- the coin income: lean early (so a shop in the first fields can sell something good), back to 1x where drops (gold items) are rich on their own ----
  // easy / normal 1.8x at area 1 down to 1.2x at area 14; hard 1.5x down to 1x by area 7 (its gold items turn rich from the second segment); extra 1x
  R.incomeMul = function (n) {
    n = Math.max(1, n || 1);
    if (R.cur.id === 'extra') return 1;
    if (R.cur.id === 'hard') return 1 + 0.5 * Math.max(0, 1 - (n - 1) / 6);
    return 1.2 + 0.6 * Math.max(0, 1 - (n - 1) / 13);
  };
  R.income = (v) => v * R.incomeMul(G.game ? G.game.area : 1);
  // the shops judge rarity as if deeper (epics show up from the early fields, legendaries stay late): easy / normal only, fading out by area 16
  R.shopRarityBonus = function (n) {
    if (R.cur.id !== 'easy' && R.cur.id !== 'normal') return 0;
    return Math.max(0, Math.min(10, 10 * (1 - (n - 6) / 10)));
  };
  // enemy level: deeper difficulties start (and stay) at higher levels. Level already scales HP / damage, so the multipliers
  // below are divided by what the level offset adds, which keeps the overall toughness exactly as tuned.
  R.LV_OFF = { easy: 0, normal: 2, hard: 8, extra: 18 };
  R.lvOff = () => (R.LV_OFF[R.cur.id] || 0) + (R.cur.id === 'extra' ? 7 * R.cur.lv : 0);
  R.enemyLv = (n) => Math.max(1, n + R.lvOff());
  const fHp = (L) => G.Nums.foeHp(L), fDmg = (L) => G.Nums.foeDmg(L);
  // guardians keep their own level curve (area based), so they use the plain multipliers
  R.bossHpMul = (n) => { const a = R.stiff('boss'); return R.stepMul(n) * a[Math.min(a.length - 1, R.seg(n))]; };
  // what the extra asks of a field's own guardian on top of that: its health (hp, times), and how much of the wait between one attack and
  // the next is left (rest), how much quicker its blows come, their warnings with them (rate). Left at their own pace (even): the guardians
  // hard enough without it (true), and by name the blows that would leave less than 0.3 s to get clear of (bosses.js)
  R.GUARD = { extra: { hp: 1.2, rest: 0.75, rate: 1.15, even: {
    fb_halls: true, fb_castle: true, fb_backroom: ['rush'], fb_battlefield: ['swipe'], fb_catacombs: ['whirl'], fb_flooded: ['hurl', 'whirl'],
    fb_foundry: ['swipe', 'spit', 'river', 'wave', 'throw'], fb_frozen: ['charge'], fb_hamlet: ['swipe', 'slam', 'charge'], fb_mine: ['swipe', 'charge'],
    fb_pillars: ['sweep'], fb_plant: ['stomp', 'turbine', 'cable'], fb_sanctum: ['swipe'], fb_shaft: ['slam'],
  } } };
  R.guard = (b) => (R.GUARD[R.cur.id] && G.bosses && G.bosses.ownHall(b) ? R.GUARD[R.cur.id] : null);
  R.bossDmgMul = (n) => G.Nums.bossBlow(G.Nums.dmgOf(R.stepMul(n))); // (softened at the top: nums.js N.bossBlow)
  R.hpMul = (n) => Math.max(0.15, R.mul(n) * R.blend(n, R.stiff('hp')) * fHp(n - 1) / fHp(n - 1 + R.lvOff()));
  R.dmgMul = (n) => Math.max(0.15, G.Nums.dmgOf(R.mul(n)) * R.blend(n, R.stiff('dmg')) * fDmg(n - 1) / fDmg(n - 1 + R.lvOff())); // damage climbs slower than toughness (nums.js dmgOf)
  // the depth that decides the RARITY of drops (chests, corpses): hard / extra push their mutation depth far ahead of the area number,
  // but loot only follows about a third of that lead (at least +3 in hard / +5 in extra, at most 9 ahead), so epic / legendary stay late-run things there too
  R.lootDepth = (n) => { const d = R.depthArea(n); if (R.cur.id === 'easy' || R.cur.id === 'normal') return d; return n + Math.max(R.cur.id === 'extra' ? 5 : 3, Math.min(9, (d - n) * 0.35)); };
  // what a "valuable" (sell-only trinket) is worth, and how often it drops: less in the harder modes, where everything else is richer
  R.valuableMul = () => (R.cur.id === 'extra' ? 0.5 : R.cur.id === 'hard' ? 0.7 : 1);
  R.valuableShare = () => (R.cur.id === 'extra' ? 0.5 : R.cur.id === 'hard' ? 0.65 : 1);
  // soul lanterns (revive tickets): hard starts with one and earns more; extra starts with one too, and never earns another
  // (+ the lanterns the 功績 add: meta.js M.lanterns - a run with a slot and the hall only)
  R.startRevives = () => (R.cur.id === 'extra' || R.cur.id === 'hard' ? 1 : 3) + (G.Meta && G.Meta.lanterns ? G.Meta.lanterns() : 0);
  R.revivesAllowed = () => R.cur.id !== 'extra';
  // "depth" (the old area number) used by mutations, anomalies and pile resistance
  R.depthArea = function (n) {
    const D = R.def(), s = R.seg(n);
    if (R.cur.id === 'easy') return Math.floor(n * 0.6);
    return n + Math.round(R.blend(n, D.depth)) + (R.cur.id === 'extra' ? 2 * R.cur.lv : 0);
  };

  // ---- unlocks (saved): hard clear opens extra 1; an extra n clear opens every level up to n+1 - with or without hard or the levels below
  // cleared (a co-op guest brought into extra 2 by the host goes on to extra 3 of their own) ----
  R.rec = function () { const r = G.save.data.records; r.clears = r.clears || {}; return r.clears; };
  // ---- "cleared": a difficulty counts as cleared once it or any harder one has been (easy < normal < hard < extra 1 < .. < extra 11).
  // Asked here and only here, from the clears the save holds (records.clears, or a class's records.byClass[c].clears), so an old save
  // reads the same way and nothing is written for the ones below. ----
  R.ORDER = ['easy', 'normal', 'hard'].concat(Array.from({ length: R.XMAX }, (_, i) => 'extra' + (i + 1)));
  R.rank = (k) => R.ORDER.indexOf(k === 'extra' ? 'extra1' : k);
  // the rank of the hardest difficulty cleared in clears (default: the save's), -1 for none
  R.topClear = function (clears) { const c = clears || R.rec(); let t = -1; R.ORDER.forEach((k, i) => { if (c[k] > 0) t = i; }); return t; };
  // cleared(key, clears): key 'easy' | 'normal' | 'hard' | 'extraN' ('extra' asks for any extra level)
  R.cleared = (k, clears) => { const i = R.rank(k); return i >= 0 && R.topClear(clears) >= i; };
  // every difficulty that counts as cleared: { key: times cleared for real (0 for one only passed by a harder clear) }
  R.clearView = function (clears) { const c = clears || R.rec(), t = R.topClear(c), o = {}; R.ORDER.forEach((k, i) => { if (i <= t) o[k] = c[k] > 0 ? c[k] : 0; }); return o; };
  // the highest extra level cleared (0 for none)
  R.topExtra = (clears) => Math.max(0, R.topClear(clears) - 2);
  R.maxExtra = function () { const k = R.topExtra(); return k ? Math.min(R.XMAX, k + 1) : R.cleared('hard') ? 1 : 0; };
  R.unlocked = function (id, lv) {
    if (id !== 'extra') return true;
    return (lv || 1) <= R.maxExtra();
  };
  // first: the difficulty did not count as cleared before (one a harder clear already passed brings no first-clear reward)
  R.markClear = function () { const c = R.rec(); const k = R.key(); const first = !R.cleared(k, c); c[k] = (c[k] || 0) + 1; if (first && R.cur.id === 'extra' && R.cur.lv < R.XMAX) G.save.data.extraLv = R.cur.lv + 1; /* (the highest extra level you could play is cleared: the next one, just opened, is the one picked next time, ui.js) */ const r = G.save.data.records, ck = (G.player && G.player.cls) || 'soldier'; r.byClass = r.byClass || {}; const bc = r.byClass[ck] || (r.byClass[ck] = { bestArea: 0, clears: {} }); bc.clears[k] = (bc.clears[k] || 0) + 1; G.save.write(); return first; };

  // ---- guardians: each field has its own pool; one is drawn at random (equal odds) ----
  R.BOSS_POOLS = {
    grave: ['houndlord', 'boneking', 'broodmother', 'wyrm', 'colossus', 'oboro', 'foxfire', 'stormimp'],
    gate: ['warlock', 'boneking', 'cerberus', 'madman', 'executioner', 'colossus', 'warden', 'arbiter', 'minotaur', 'oboro', 'karakuri', 'stormimp'],
    // (the deep guardians and the madman come up to the middle depths too: every guardian is met in two tiers at least)
    halls: ['warlock', 'boneking', 'cerberus', 'executioner', 'colossus', 'warden', 'arbiter', 'minotaur', 'oboro', 'karakuri', 'foxfire',
      'madman', 'ossuary', 'hollowknight', 'lich', 'behemoth', 'weaver', 'cinderpriest', 'ashdrake'],
    ruin: ['ossuary', 'hollowknight', 'lich', 'behemoth', 'weaver', 'warden', 'arbiter', 'minotaur', 'cinderpriest', 'ashdrake', 'foxfire', 'karakuri', 'stormimp', 'madman'],
  };
  // A guardian met away from its own depth (the deep ones in the middle depths, the madman further down) is brought to that depth's
  // strength: its health and its blows are scaled by the tier's own big guardians (their average base health and blow) over its home tier's.
  R.BOSS_HOME = { ossuary: 'ruin', hollowknight: 'ruin', lich: 'ruin', behemoth: 'ruin', weaver: 'ruin', cinderpriest: 'ruin', ashdrake: 'ruin', madman: 'gate' };
  R.TIER_POW = { grave: [4000, 22], gate: [4400, 22], halls: [4550, 23], ruin: [6500, 30] }; // [average base health, average blow] of each tier's big guardians
  R.bossTierK = function (id, n) {
    const home = R.BOSS_HOME[id] || R.fixedHome(id); if (!home) return null;
    const here = R.segBase(n); if (here === home || !R.TIER_POW[here] || !R.TIER_POW[home]) return null;
    const a = R.TIER_POW[here], b = R.TIER_POW[home];
    return { hp: a[0] / b[0], dmg: a[1] / b[1] };
  };
  // a field without a pool of its own draws from its tier's first field (the guardians' strength follows the segment, not the place)
  R.bossPool = (f) => R.BOSS_POOLS[f] || R.BOSS_POOLS[R.baseOf(f)] || [];
  // the small, quick guardians (bosses7.js) make up about a fifth of every field's draw, however many big ones the field has
  R.SMALL_SHARE = 1 / 5;
  const isSmall = (id) => !!(G.BOSS_BY_ID[id] && G.BOSS_BY_ID[id].small);
  // ---- how many guardians stand in a guardian's hall at once: the one place that says it (the extra's own difficulties: R.XT[..].crowns -
  // extra 1-5 one, nightmare (lv 6-10) two, abyss (lv 11) three; all else one).
  // n: the area (the last one keeps a single guardian while R.MULTI_LAST is off); d: the difficulty (default the run's own)
  R.MULTI_LAST = true; // (extra's last area: its group stands there too, every one in its deep form - bossabyss.js)
  R.bossCount = function (n, d) {
    d = d || R.cur;
    if (d.id !== 'extra') return 1;
    if (n !== undefined && n >= R.DIFFS.extra.areas && !R.MULTI_LAST) return 1;
    return R.XT[R.xtOf(d.lv)].crowns;
  };
  // the share of a pair / trio drawn as the same guardian side by side (all of them the same one)
  R.SAME_SHARE = 0.1;
  // pairs that cannot share one hall (bosses.js judges the stage each guardian needs; see BOSS_APART in multiboss.js): never drawn together
  R.apart = (a, b) => !!(G.bosses && G.bosses.apart && G.bosses.apart(a, b));
  // a run never meets the same guardian twice: the earlier guardians of the run are drawn first (drawn from the run's own random key, so a restarted area meets the same one), then excluded.
  // R.bossSetFor(n): every guardian of the hall (one id, or two / three: R.bossCount); everyone met together counts as met, a same-guardian pair once.
  R.bossSetFor = function (n) {
    // (a guardian's hall saved before: the guardians it was saved with - R.keepBoss)
    const kb = R.keepBoss, keep = kb && kb.n === n && kb.seed === ((G.game && G.game.seed) || 0) ? kb : null;
    if (keep && keep.ids && keep.ids.length && keep.ids.every((id) => G.BOSS_BY_ID[id] && G.bosses.has(id))) return keep.ids.slice();
    const noFixed = !!(keep && !keep.ids); // (a save from before the fields' own guardians: the draw it was made with)
    // (extra's last area draws like any other; what it draws is met in its deep form on the last field: bossabyss.js)
    const used = new Set(), draw = (m) => {
      const L = noFixed || !R.lastX(m) ? null : R.lastSet(m);
      if (L) { for (const id of L) used.add(id); return L; }
      const fx = noFixed || R.lastX(m) ? null : R.fixedBoss(R.field(m));
      if (fx) { const out = []; for (let i = R.bossCount(m); i > 0; i--) out.push(fx); used.add(fx); return out; } // (its field's own guardian: every one of a group the same, R.FIELD_BOSS)
      const k = R.bossCount(m), multiOk = (id) => !G.bosses.multiOk || G.bosses.multiOk(id);
      let pool = R.bossPool(R.segBase(m)).filter((id) => G.BOSS_BY_ID[id] && G.bosses.has(id)); // (the segment's guardians, whichever of the pool's fields it drew)
      if (k > 1 && pool.some(multiOk)) pool = pool.filter(multiOk); // (only guardians that can share a hall stand in one)
      if (!pool.length) return null;
      const fresh = pool.filter((id) => !used.has(id)), c = fresh.length ? fresh : pool;
      const rng = new G.RNG(((G.game.seed || 1) ^ G.U.hashStr('boss' + m)) >>> 0);
      const pick = (list) => {
        const ns = list.filter(isSmall).length, nb = list.length - ns;
        const ws = ns && nb ? R.SMALL_SHARE * nb / ((1 - R.SMALL_SHARE) * ns) : 1, wt = (id) => (isSmall(id) ? ws : 1);
        let x = rng.next() * list.reduce((s, id) => s + wt(id), 0), id = list[list.length - 1];
        for (const q of list) { x -= wt(q); if (x <= 0) { id = q; break; } }
        return id;
      };
      const out = [pick(c)];
      if (k > 1) {
        if (rng.next() < R.SAME_SHARE) while (out.length < k) out.push(out[0]);
        else while (out.length < k) {
          const ok = (id) => !out.includes(id) && !out.some((o) => R.apart(o, id));
          const fr = c.filter(ok), all = pool.filter(ok), from = fr.length ? fr : all;
          out.push(from.length ? pick(from) : out[0]); // (a pool too small for a mixed group: the same one again)
        }
      }
      for (const id of out) used.add(id);
      return out;
    };
    for (let m = R.CYCLE; m < n; m += R.CYCLE) draw(m);
    return draw(n) || [];
  };
  R.bossFor = (n) => R.bossSetFor(n)[0] || null;
  // ---- a field's own guardian: js/fboss_<field>.js registers it (G.Run.FIELD_BOSS[field] = 'fb_<field>'). A guardian's hall on that field
  // always holds it (a group of the extra: the same one, each of its own colour - bosses.js setVariant); a field with none draws from the pool above.
  // Its strength is its field's tier's (met in another tier's segment: R.bossTierK, as a guardian away from home)
  R.FIELD_BOSS = R.FIELD_BOSS || {};
  R.fixedBoss = (f) => { const id = R.FIELD_BOSS[f]; return id && G.BOSS_BY_ID && G.BOSS_BY_ID[id] && G.bosses && G.bosses.has(id) ? id : null; };
  R.isFixedBoss = (id) => !!id && Object.keys(R.FIELD_BOSS).some((f) => R.FIELD_BOSS[f] === id);
  R.fixedHome = (id) => { for (const f in R.FIELD_BOSS) if (R.FIELD_BOSS[f] === id) return R.baseOf(f); return null; };
  // a run resumed in a guardian's hall meets the guardians it was saved with ({ seed, n, ids }; ids null: a save from before them - game.js)
  R.keepBoss = null;
  // ---- extra's last area: each of its guardians drawn on its own, at equal odds, from every field's own guardian (whatever field the
  // segment drew, whether met before or not; two the same: each its own colours and number). Fought on the last field (bossabyss.js).
  // With none registered, the pool's draw as ever.
  R.lastX = (m) => !!R.cur && R.cur.id === 'extra' && R.isLast(m) && R.isBoss(m);
  R.lastSet = function (m) {
    const can = G.BossAbyss && G.BossAbyss.can ? G.BossAbyss.can : () => true;
    const all = [...new Set(Object.keys(R.FIELD_BOSS).map(R.fixedBoss).filter(Boolean))].filter(can).sort(); if (!all.length) return null;
    const rng = new G.RNG(((G.game.seed || 1) ^ G.U.hashStr('bosslast' + m)) >>> 0), out = [];
    for (let i = R.bossCount(m); i > 0; i--) out.push(all[Math.min(all.length - 1, Math.floor(rng.next() * all.length))]);
    return out;
  };
  R.resumeBoss = (d) => { R.keepBoss = d && d.kind === 'boss' ? { seed: d.seed || 0, n: d.area, ids: Array.isArray(d.bossIds) ? d.bossIds.slice() : null } : null; };
})();
