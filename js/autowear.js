'use strict';
// Which armour goes on by itself (inventory.js: a piece as it is picked up, IV.autoWear; a spare for one that broke, IV.spareFor): by what
// it does for the way you play this run.
//  - A piece is worth how far it moves your firepower and your toughness, both worked out with everything else you have on you: the armour on
//    the other parts, your boons, your class (P.statsWith; what only lasts a while is left out). Defence, weight, main and enchantments
//    all count through those two, in percent.
//  - Firepower: each source of your damage - every gun, blade, skill, throwable, the reactions - weighed by the share of the run's damage it
//    has dealt so far (runlog.js), at first by your kit and what your boons raise. So crit damage is worth much to a gun, nothing to a
//    grenade; melee damage nothing to one who never strikes.
//  - Which of the two counts for more: by the boons taken, how many of them are for staying alive (AW.lean).
//  - What cannot be told in either - move speed, luck, coins, the grapple - counts for little by itself. The kinds starred (優先する能力)
//    count for more, any number of them: STAR points for a whole main's worth of one, on top of what it does. Nothing is ever refused for
//    a star; a part to be left alone is locked. A class starts with its own (classes.js, stars); changed in the inventory screen
//    (IV.setStar), the list is that class's in the save, an empty one too, until it is given back (IV.starReset).
//  - A set (armorset.js) counts: two of a material through the stats, four by what it comes to in a fight (AW.SET). Four of one material are
//    never broken up by a piece that goes on by itself.
//  - The wear of a piece settles only what is otherwise even; one about to break never goes on in place of a sound one.
//  - The same armour (IV.twin) in better repair goes on, out of the bag too, as the worn one wears down (IV.fresher, asked by IV.wear):
//    unless the enchantments of the worn one do more for you.
//  - A piece you took off by hand does not go back on by itself (it.off, the mark of this player's own: IV.handOff).
(function () {
  const G = window.G, IV = G.Inv;
  const AW = (IV.AW = {
    GAIN: 1.1,      // a piece must be worth this much of the worn one to take its place
    STAR: 4,        // points a rare main's worth of a starred kind counts for besides what it does (a point: a percent of firepower or toughness)
    LOW: 0.2,       // about to break: this much of its durability or less (the same as the warning's, IV.wear)
    PRIOR: 25,      // the kit's guess counts as this many seconds of fire from the gun in hand, against what the run's log says
    USE: 0.7,       // a faster reload and shorter cooldowns come to this much of what they would if never waited out
    POOL: 0.4,      // the health given back in a fight, as a share of the whole
    // plain worth, points (as percent) per 1.0 of a stat
    PLAIN: { moveSpeed: 80, cdr: 35, luck: 25, coinMul: 20, grappleCd: 15 },
    // four of a material, as it stands on the whole in a fight (of what armorset.js gives at the most)
    SET: { run: 0.25, cc: 0.2, cm: 0.4, elem: 40, fire: 0.25, red: 0.16, mel: 0.4 },
  });

  // ---- what can be starred ----
  // k: the stat (el: 属性ダメージ, whatever the element); u: a whole main's worth of it (a レア one's)
  const STAR = [];
  const starDefs = () => {
    if (STAR.length) return STAR;
    for (const list of [G.ARMOR_MAINS, G.ENCHANTS]) for (const m of list || []) {
      if (STAR.some((s) => s.id === m.id)) continue;
      const v = m.v ? m.v[2] : m.max * 0.7; STAR.push({ id: m.id, name: m.name, k: m.stat, el: !!m.perEl, u: m.flat ? v : v / 100 });
    }
    STAR.push({ id: 'def', name: '防御力', k: 'defense', u: 6 });
    const O = ['dmg', 'crit', 'critd', 'defign', 'skill', 'cdr', 'melee', 'blast', 'eldmg', 'elm', 'reload', 'hp', 'def', 'red', 'heal', 'move', 'grapple', 'luck', 'coin'];
    return STAR.sort((a, b) => O.indexOf(a.id) - O.indexOf(b.id));
  };
  IV.starKinds = () => starDefs().map((s) => ({ id: s.id, name: s.name }));
  // (kept by class: { class: [kinds] }; a class with none written down has its own from classes.js, never written: changed there, it is
  // changed for all who have not chosen. One list for all, from before, becomes the list of the class in play and of no other)
  const starCls = () => { const C = G.Classes, P = G.player; return C ? C.of((P && P.cls) || C.last()).id : 'soldier'; };
  const starBook = () => {
    const D = G.save && G.save.data; if (!D) return {};
    const B = D.armStars; if (B && typeof B === 'object' && !Array.isArray(B)) return B;
    D.armStars = {}; if (Array.isArray(B) && B.length) { D.armStars[starCls()] = B; G.save.write(); }
    return D.armStars;
  };
  IV.starOwn = () => Array.isArray(starBook()[starCls()]);   // (changed by hand)
  IV.stars = () => { const L = starBook()[starCls()] || (G.Classes ? G.Classes.of(starCls()).stars : null); return Array.isArray(L) ? L.filter((id) => starDefs().some((s) => s.id === id)) : []; };
  IV.starred = (id) => IV.stars().includes((G.ENCHANT_BY_ID[id] || { id }).id);
  IV.setStar = function (id, on) {
    if (!G.save || !G.save.data) return;
    const L = IV.stars().filter((x) => x !== id); if (on) L.push(id);
    starBook()[starCls()] = L; G.save.write();
  };
  IV.starReset = () => { if (IV.starOwn()) { delete starBook()[starCls()]; G.save.write(); } };

  // ---- taken off by hand ----
  // (the mark is this player's own number: a piece handed to another player is only a piece to them)
  const tag = () => { const D = G.save && G.save.data; if (!D) return 1; if (!D.armTag) { D.armTag = 1 + Math.floor(Math.random() * 1e9); G.save.write(); } return D.armTag; };
  IV.handOff = (it) => { if (it && it.type === 'armor') it.off = tag(); };
  IV.isOff = (it) => !!(it && it.off) && it.off === tag();

  // ---- what your damage comes from ----
  // [{ cat, el, c, cyc, w }]: gun / blast (a gun's own explosions) / nade / melee / skill / react / other; its element, its own crit
  // chance, a gun's magazine against its reload (both in s, the reload without your own speed), its share (all of them come to 1)
  const gunSrc = (w, st) => {
    const o = { cat: 'gun', el: G.Elem.wEl(w), c: 0, cyc: null };
    try {
      const s = G.weapons.stats(w); o.c = s.critChance || 0; if (s.proj && s.proj.explode) o.cat = 'blast';
      if (!s.noReload && s.mag > 0 && s.rpm > 0 && s.reload > 0) o.cyc = [w.def.one ? 0.05 : s.mag * 60 / s.rpm, s.reload * Math.max(0.3, 1 + (st.reloadSpeed || 0))];
    } catch (e) { /* (a weapon not made yet: its kind alone) */ }
    return o;
  };
  const defCat = (d) => ({ cat: d.proj && d.proj.explode ? 'blast' : 'gun', el: d.el || null, c: 0, cyc: null });
  AW.sources = function (P, ref) {
    const st = P.stats || ref, guns = (P.weapons || []).filter(Boolean), B = G.BUFF_BY_ID, out = [];
    const mel = P.melee && P.melee.def, bladeEl = P.melee ? G.Elem.wEl(P.melee) : null, sk = (P.skills || []).filter(Boolean);
    // at first: the kit, by the class, and more for what your stats already raise
    const cls = P.cls, up = (v) => 1 + 2 * Math.max(0, v || 0), prior = [];
    const share = cls === 'blade' ? { g: 0.35, m: 0.45, s: 0.15, n: 0.05 } : cls === 'mage' ? { g: 0.4, m: 0.05, s: 0.4, n: 0.05 } : cls === 'grenadier' ? { g: 0.5, m: 0.05, s: 0.15, n: 0.3 } : cls === 'priest' ? { g: 0.35, m: 0.45, s: 0.15, n: 0.05 } : cls === 'engineer' ? { g: 0.5, m: 0.2, s: 0.27, n: 0.03 } : { g: 0.65, m: 0.12, s: 0.18, n: 0.05 };
    for (const w of guns) { const o = gunSrc(w, st); o.w = share.g / guns.length * (o.cat === 'blast' ? up(ref.explosionDmg) : 1) * (o.el ? up(ref['elDmg_' + o.el]) : 1); prior.push(o); }
    if (mel) prior.push({ cat: 'melee', el: bladeEl, c: mel.critChance || 0, cyc: null, w: share.m * up(ref.meleeDmg) * (bladeEl ? up(ref['elDmg_' + bladeEl]) : 1) });
    for (const s of sk) { const el = G.Elem.skEl(s.id); prior.push({ cat: 'skill', el, c: 0, cyc: null, w: share.s / sk.length * up(ref.skillDmg) * (el ? up(ref['elDmg_' + el]) : 1) }); }
    prior.push({ cat: 'nade', el: null, c: 0, cyc: null, w: share.n * up((ref.explosionDmg || 0) + (ref.grenadeDmg || 0)) });
    if (prior.some((o) => o.el)) prior.push({ cat: 'react', el: null, c: 0, cyc: null, w: (cls === 'mage' ? 0.2 : 0.08) * up((ref.reactDmg || 0) + (ref.elMastery || 0) / 150) });
    // then what the run's log says
    const log = (G.game && G.game.run && G.game.run.log) || {}; let tot = 0;
    for (const k in log) {
      const d = +log[k]; if (!(d > 0)) continue;
      const t = k[0], id = k.slice(2); let o;
      if (t === 'w') {
        const held = guns.find((w) => w.id === id || (w.def && w.def.id === id)), md = G.MELEE_BY_ID[id], gd = G.WEAPON_BY_ID[id];
        o = md ? { cat: 'melee', el: mel && P.melee.id === id ? bladeEl : md.el || null, c: md.critChance || 0, cyc: null } : held ? gunSrc(held, st) : gd ? defCat(gd) : null;
        // (a weapon you no longer carry: its kind of damage, at half)
        if (o && !held && !(mel && P.melee.id === id)) o.half = true;
      } else if (t === 's') o = { cat: 'skill', el: G.Elem.skEl(id), c: 0, cyc: null };
      else if (t === 'g') o = { cat: 'nade', el: G.Elem.GREN[id] || null, c: 0, cyc: null };
      else if (t === 'r') o = { cat: 'react', el: null, c: 0, cyc: null };
      else if (t === 'p') o = { cat: 'skill', el: null, c: 0, cyc: null };
      if (!o) o = { cat: 'other', el: null, c: 0, cyc: null };
      o.w = o.half ? d / 2 : d; tot += o.w; out.push(o);
    }
    let dps = 0; for (const w of guns) { try { dps = Math.max(dps, G.weapons.gunDps(w)); } catch (e) { /* ignore */ } }
    const K = AW.PRIOR * (dps || 60), pw = prior.reduce((s, o) => s + o.w, 0) || 1;
    for (const o of prior) { o.w = o.w / pw * K; out.push(o); }
    const all = tot + K; for (const o of out) o.w /= all;
    out.els = Math.min(4, new Set(out.filter((o) => o.el && o.w > 0.01).map((o) => o.el)).size); // (how many elements you land)
    return out;
  };

  // ---- the two sums ----
  const CRITS = { gun: 1, blast: 1, melee: 1, skill: 1 };
  // how hard (and how often) one source lands, on these stats
  const four = (s, k) => !!s.setFour && !!G.ArmorSet && G.ArmorSet.BY[k].ix === s.setFour;
  const landing = function (o, s, els) {
    let add = s.dmg || 0;
    if (o.cat === 'blast' || o.cat === 'nade') add += s.explosionDmg || 0;
    if (o.cat === 'nade') add += s.grenadeDmg || 0;
    if (o.cat === 'melee') add += (s.meleeDmg || 0) + (four(s, 'plate') ? AW.SET.mel : 0);
    if (o.cat === 'skill') add += s.skillDmg || 0;
    if (o.el) add += s['elDmg_' + o.el] || 0;
    const M = Math.max(0, (s.elMastery || 0) + (four(s, 'scale') ? AW.SET.elem * (els || 0) : 0)), lea = four(s, 'leather');
    let k = o.cat === 'react' ? 1 + G.Elem.effK(M) : Math.max(0.1, 1 + add);
    if (CRITS[o.cat]) k *= 1 + Math.min(1, (s.critChance || 0) + o.c + (lea ? AW.SET.cc : 0)) * ((s.critMul || 1.5) + (lea ? AW.SET.cm : 0) - 1);
    if (o.el) k *= 1 + 0.25 * G.Elem.mulK(M);   // (now and then it sets off a reaction that makes this very blow harder)
    k *= 2 / (2 - Math.min(1, Math.max(0, s.defIgnore || 0)));
    if (o.cyc) { const r = o.cyc[1] / Math.max(0.3, 1 + (s.reloadSpeed || 0)) * AW.USE, m = o.cyc[0] / (four(s, 'chain') ? 1 + AW.SET.fire : 1); k *= o.cyc[0] / (m + r); }
    if (o.cat === 'skill') k *= 1 + (1 / (1 - Math.min(0.6, s.cdr || 0)) - 1) * AW.USE;
    return k;
  };
  AW.fire = (src, s, ref) => src.reduce((t, o) => t + o.w * landing(o, s, src.els) / landing(o, ref, src.els), 0);
  // what it takes to bring you down
  AW.tough = (s) => (s.maxHp || 1) * (1 + AW.POOL * Math.max(0, 1 + (s.healMul || 0))) / (G.combat && G.combat.defMul ? G.combat.defMul(s.defense) : 100 / (100 + (s.defense || 0))) / (1 - Math.min(0.85, Math.max(-1, s.armor || 0))) / (four(s, 'plate') ? 1 - AW.SET.red : 1);
  // the share of toughness, 0.35 .. 0.7 (0.5: as much as firepower): by how many of your boons are for staying alive, rarer ones counting
  // more, against how many of those offered are (N0; the first few taken move it little)
  const DEF = new Set(['defense']), ATK = new Set(['offense', 'melee', 'skill', 'ult', 'element', 'attr', 'pile', 'summon']);
  const GUARD = ['maxHp', 'maxHpPct', 'armor', 'hpRegen', 'healMul', 'dodge', 'defense'], HARM = ['dmg', 'fireRate', 'critChance', 'critMul', 'headMul', 'reloadSpeed', 'magSize', 'cdr', 'elMastery', 'skillDmg', 'explosionDmg', 'dotDmg', 'bossDmg', 'meleeDmg', 'grenadeDmg'];
  const N0 = 0.24, FEW = 8;
  AW.lean = function (P) {
    let a = 0, d = 0;
    if (P.buffs) for (const [id, n] of P.buffs) {
      const b = G.BUFF_BY_ID[id]; if (!b) continue;
      const v = (1 + Math.max(0, G.RARITY_ORDER.indexOf(b.rarity))) * (n || 1), m = b.mods || {};
      if (DEF.has(b.cat)) d += v; else if (ATK.has(b.cat)) a += v;
      else if (b.cat === 'stat' || b.cat === 'trade') { if (GUARD.some((k) => m[k] > 0)) d += v; else if (HARM.some((k) => m[k] > 0)) a += v; }
    }
    const q = (d + N0 * FEW) / (a + d + FEW);
    return Math.max(0.35, Math.min(0.7, 0.5 + (q - N0) * 0.6));
  };

  // ---- a piece's worth ----
  // the player as they are now, asked for once a choice
  AW.look = function (P) {
    const ref = P.statsWith(P.equip, true), src = AW.sources(P, ref), t = AW.lean(P), T0 = AW.tough(ref);
    const X = { P, ref, src, lean: t }, ids = IV.stars(), SD = starDefs().filter((D) => ids.includes(D.id));
    X.stats = (slot, it) => P.statsWith(Object.assign({}, P.equip, { [slot]: it }), true);
    // [firepower, toughness] as logs against now
    X.ft = (s) => [Math.log(AW.fire(src, s, ref)), Math.log(AW.tough(s) / T0)];
    X.val = (s) => { const [f, h] = X.ft(s); let v = 100 * 2 * ((1 - t) * f + t * h) + (four(s, 'cloth') ? AW.PLAIN.moveSpeed * AW.SET.run : 0); for (const k in AW.PLAIN) v += AW.PLAIN[k] * ((s[k] || 0) - (ref[k] || 0)); for (const D of SD) v += AW.STAR * (starVal(D, s) - starVal(D, ref)) / D.u; return v; };
    return X;
  };
  const slotOf = (it) => { const d = it && G.ARMOR_BY_ID[it.id]; return d ? d.slot : null; };
  // points (a percent of firepower or toughness each): what it adds to a bare part. A broken one is worth less than nothing worn
  IV.score = function (it, P, X) {
    const slot = slotOf(it); P = P || G.player; if (!slot || !P || !P.equip || !P.statsWith) return 0;
    X = X || AW.look(P);
    return X.val(X.stats(slot, it)) - X.val(X.stats(slot, null)) - (it.broken ? 1 : 0);
  };
  const starVal = (D, s) => { if (!D.el) return s[D.k] || 0; let v = 0; for (const k in s) if (k.startsWith(D.k)) v += s[k]; return v; };
  // the same armour: one kind, one main (whatever the enchantments); alike: those the same as well
  IV.twin = (a, b) => !!(a && b) && a !== b && a.type === 'armor' && a.id === b.id && (a.main ? a.main.id + (a.main.el || '') : '') === (b.main ? b.main.id + (b.main.el || '') : '');
  const enchSig = (it) => (it.ench || []).map((e) => `${e.id}/${e.el || ''}/${e.v}`).sort().join();
  IV.alike = (a, b) => IV.twin(a, b) && enchSig(a) === enchSig(b);
  // is a to be worn rather than b, of the same part? (gain: how much more it must be worth, 1 = any)
  IV.better = function (a, b, P, X, gain) {
    P = P || G.player; gain = gain || AW.GAIN;
    const slot = slotOf(a); if (!slot || a.broken) return false;
    if (!b || b.broken) return true;
    if (G.ArmorSet) { const k = G.ArmorSet.fourOf(Object.assign({}, P.equip, { [slot]: b })); if (k && k !== G.ArmorSet.fourOf(Object.assign({}, P.equip, { [slot]: a }))) return false; }
    const fa = IV.durFrac(a), fb = IV.durFrac(b);
    if (fa <= AW.LOW && fb > AW.LOW) return false;
    X = X || AW.look(P);
    const sa = X.stats(slot, a), sb = X.stats(slot, b);
    const v0 = X.val(X.stats(slot, null)), va = X.val(sa) - v0, vb = X.val(sb) - v0;
    if (Math.abs(va - vb) < 0.02) return fa > fb + 0.05;
    if (fa >= fb && IV.twin(a, b)) gain = 1;   // (the same armour, no more worn than this one: anything more in its enchantments is enough)
    return vb > 0 ? va >= vb * gain && va > vb : va > vb;
  };
  // of the same armour as the one worn on a part, a piece in the bag in better repair that is to go on by itself, or null. One you took
  // off by hand only where the two are alike. all: also those whose enchantments differ (these have to be weighed: IV.better)
  IV.fresher = function (P, slot, all) {
    const cur = P.equip[slot]; let best = null, X = null; if (!cur || cur.broken || !P.bag) return null;
    for (const o of P.bag.items) {
      if (o.broken || !IV.twin(o, cur) || IV.durFrac(o) <= IV.durFrac(cur) + 0.05) continue;
      const same = IV.alike(o, cur); if (!same && (!all || IV.isOff(o))) continue;
      if (!X && (!same || best)) X = AW.look(P);
      if ((same || IV.better(o, cur, P, X)) && (!best || IV.better(o, best, P, X, 1))) best = o;
    }
    return best;
  };
  // ---- おすすめ ----
  // Of pieces within your reach (pool: the bag's, an open chest's, the stands of a shop ...), the one to put on for each part: the best of
  // those that would go on by themselves over the one worn (IV.better). One a part, none where what you wear is the best. A Set of them;
  // worked out again only when what it hangs on has changed, or a few seconds on (the wear, the run's log)
  const pieceSig = (it) => (it ? it.uid + (it.broken ? 'x' : '') + '/' + Math.round(IV.durFrac(it) * 20) + '/' + (it.rr || 0) : '-');
  const recMemo = new Map();
  IV.recs = function (pool, P) {
    P = P || G.player; const out = new Set(), L = pool.filter((it) => it && it.type === 'armor' && !it.broken && slotOf(it));
    if (!L.length || !P || !P.equip || !P.statsWith) return out;
    let n = 0; if (P.buffs) for (const v of P.buffs.values()) n += v || 1;
    const own = Object.keys(P.equip).map((k) => pieceSig(P.equip[k])).join(), kit = (P.weapons || []).map((w) => w && w.id).join() + (P.melee ? P.melee.id : '') + (P.skills || []).map((s) => (s ? s.id + s.lv : '')).join();
    const key = L.map(pieceSig).join(), sig = [own, kit, n, P.buffs ? P.buffs.size : 0, IV.stars().join(), Math.floor((G.game ? G.game.time || 0 : 0) / 5)].join('|');
    const m = recMemo.get(key); if (m && m.sig === sig && m.first === L[0]) return m.set;
    const X = AW.look(P), best = {};
    for (const it of L) { const s = slotOf(it), w = P.equip[s] || null; if (it === w) continue; const b = best[s]; if (b ? IV.better(it, b, P, X, 1) : IV.better(it, w, P, X)) best[s] = it; }
    for (const s in best) out.add(best[s]);
    if (recMemo.size > 12) recMemo.clear();
    recMemo.set(key, { sig, first: L[0], set: out });
    return out;
  };
  IV.bagArmor = (P) => ((P || G.player).bag ? (P || G.player).bag.items.filter((it) => it.type === 'armor') : []);

  // how much a unit of a stat is worth just now (for the notice: the differences that count come first)
  IV.worthOf = function (k, X) {
    X = X || AW.look(G.player);
    const h = k === 'elMastery' || k === 'defense' ? 1 : 0.01, s = Object.assign({}, X.ref); s[k] = (s[k] || 0) + h;
    if (k === 'maxHpPct') s.maxHp *= (1 + s.maxHpPct) / Math.max(0.2, 1 + (X.ref.maxHpPct || 0));
    return (X.val(s) - X.val(X.ref)) / h;
  };
})();
