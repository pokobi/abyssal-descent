'use strict';
// Grid inventory (Tarkov / Dark-and-Darker style): the player's bag, armour slots, chests, corpses and things dropped on the ground.
// Everything except weapons, skills and boons lives here. The old count-based views (P.inv, P.grenades, P.attStash) are derived from it.
(function () {
  const IV = (G.Inv = {});
  const U = G.U;
  const V = G.U.V;
  let uidN = 1;

  // ---------------- item instances ----------------
  // { uid, type: 'item' | 'armor' | 'valuable' | 'att', id, n, x, y, rot, ench? }
  IV.make = function (type, id, n, extra) { const it = Object.assign({ uid: uidN++, type, id, n: n || 1, x: 0, y: 0, rot: 0 }, extra || {}); if (type === 'armor') IV.fillEnch(it); return it; };
  // a piece with fewer enchantments than its rarity's slots (one from an older save) is filled up, one with no main gets one (G.armorFix);
  // one at 0 durability is broken
  IV.fillEnch = function (it) {
    const d = G.ARMOR_BY_ID[it.id]; if (!d) return it;
    it.ench = Array.isArray(it.ench) ? it.ench.slice() : [];
    G.armorFix(it);
    const ench = it.ench, n = G.ENCH_SLOTS[d.rarity] || 0;
    while (ench.length < n) { const o = G.rollEnchant(d.rarity, null, it.main, ench.map((e) => G.ENCHANT_BY_ID[e.id].id)); if (!o) break; ench.push(o); }
    if (it.dur !== undefined && it.dur <= 0) { it.dur = 0; it.broken = true; }
    return it;
  };
  // worn = true for found loot: 0 - 90% of the durability is already gone
  IV.makeArmor = function (id, rnd, worn) {
    const d = G.ARMOR_BY_ID[id], main = G.rollMain(d.slot, rnd), extra = { main, ench: G.rollEnchants(d.rarity, rnd, main) };
    if (worn) extra.dur = Math.max(1, Math.round(G.armorMaxDur(d) * (1 - 0.9 * (rnd || Math.random)())));
    return IV.make('armor', id, 1, extra);
  };
  // ---- armour durability ----
  IV.durMax = (it) => G.armorMaxDur(G.ARMOR_BY_ID[it.id]);
  IV.durOf = (it) => (it.dur === undefined ? IV.durMax(it) : it.dur);
  IV.durFrac = (it) => { const m = IV.durMax(it); return m ? Math.max(0, Math.min(1, IV.durOf(it) / m)) : 1; };
  // how much of a hit each worn piece takes (normalised over what you actually wear)
  const WEAR_SHARE = { chest: 0.35, head: 0.2, legs: 0.2, feet: 0.15, hands: 0.1 };
  IV.WEAR_K = 30; // durability points a hit of your whole max HP costs, summed over all worn pieces
  IV.wear = function (P, dmg) {
    if (!P.equip || !(dmg > 0)) return;
    const worn = Object.keys(P.equip).filter((k) => P.equip[k] && !P.equip[k].broken);
    if (!worn.length) return;
    const tot = worn.reduce((s, k) => s + (WEAR_SHARE[k] || 0.1), 0), pts = IV.WEAR_K * dmg / Math.max(20, P.stats.maxHp);
    const broke = [], step = {};
    for (const k of worn) {
      const it = P.equip[k], was = IV.durFrac(it);
      it.dur = IV.durOf(it) - pts * (WEAR_SHARE[k] || 0.1) / tot;
      const d = G.ARMOR_BY_ID[it.id];
      step[k] = Math.floor(was * 20) !== Math.floor(IV.durFrac(it) * 20);
      if (it.dur <= 0) {
        // broken: it stays on, doing nothing, until it is repaired (or a spare takes its place below)
        it.dur = 0; it.broken = true; broke.push(k);
        G.sfx.shieldBreak && G.sfx.shieldBreak(P.pos); G.sfx.mech('magOut', 0, 1);
        G.ui.toast(`💥 ${d.name} が破損した！`, 'warn'); G.ui.feed(`💥 ${d.name} が破損した — 修理するまで効果なし`, 'big');
      } else if (was > 0.2 && IV.durFrac(it) <= 0.2) {
        G.ui.toastSmall(`⚠ ${d.name} の耐久が残りわずか`); G.sfx.ui('deny');
      }
    }
    if (broke.length) P.recalc();
    // a spare of the same part from the bag goes on in place of a broken piece, which goes to the bag, or on to the box by the gates when
    // it has no room there (IV.spareFor, IV.equip auto; locked parts keep theirs)
    for (const k of broke) {
      if (IV.noAuto || IV.locked(P, k)) continue;
      const sp = IV.spareFor(P, k); if (!sp || !IV.equip(P, sp, P.bag, true)) continue;
      G.ui.toastSmall(`🛡 予備の ${G.ARMOR_BY_ID[sp.id].name} を装備した${offNote()}`);
    }
    // the same armour in better repair, out of the bag, takes the place of the worn one (IV.fresher; those with other enchantments are
    // weighed only now and then, every 5% of wear). Not under your hands in the inventory screen
    if (!IV.noAuto && !(G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen())) for (const k of worn) {
      if (IV.locked(P, k)) continue;
      const cur = P.equip[k], o = IV.fresher(P, k, step[k]); if (!o) continue;
      const diff = IV.diffText(o, cur); if (IV.equip(P, o, P.bag, true)) G.ui.toastSmall(swapNote(o, cur, diff));
    }
    if (G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen()) IV.onChange && IV.onChange();
  };
  // repair: which = 'equip' | 'all' (also what is in the bag); frac = share of the missing durability restored (1 = fully)
  IV.damaged = (P, which) => { const out = []; for (const k in P.equip) if (P.equip[k]) out.push(P.equip[k]); if (which === 'all') for (const o of P.bag.items) if (o.type === 'armor') out.push(o); return out.filter((o) => IV.durFrac(o) < 0.995); };
  IV.repairCostOf = (o, frac) => G.ARMOR_BY_ID[o.id].price * 0.3 * (1 - IV.durFrac(o)) * (frac || 1);
  IV.repairCost = (P, which, frac) => { let c = 0; for (const o of IV.damaged(P, which)) c += IV.repairCostOf(o, frac); return c; };
  // a broken piece works again as soon as it has any durability back
  const mended = (o) => { if (o.broken && IV.durOf(o) > 0) { delete o.broken; return true; } return false; };
  IV.repairOne = function (P, o, frac) {
    const m = IV.durMax(o); o.dur = Math.min(m, IV.durOf(o) + (m - IV.durOf(o)) * (frac || 1));
    return mended(o);
  };
  IV.repair = function (P, which, frac) {
    let n = 0, back = false;
    for (const o of IV.damaged(P, which)) { if (IV.repairOne(P, o, frac)) back = true; n++; }
    if (back) P.recalc();
    if (n) { G.sfx.mech('magIn', 0, 0.9); if (G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen()) IV.onChange && IV.onChange(); }
    return n;
  };
  // repair kit (u_repair): +150 durability on one armour piece, dropped on it in the inventory screen (on a weapon: durability.js DU.useKit). returns the points restored, or -1 when the piece is not worn down
  IV.isKit = (it) => !!it && it.type === 'item' && !!(G.ITEM_BY_ID[it.id] && G.ITEM_BY_ID[it.id].kit);
  // the bag tools: the repair kit and the armourer's box (on armour), the chisel (on a weapon: chisel.js), and what mends a weapon (the
  // repair kit again, and the gun oil: durability.js DU.useKit)
  IV.isRepairKit = (it) => IV.isKit(it) && !!G.ITEM_BY_ID[it.id].data.repair;
  IV.isArmKit = (it) => IV.isKit(it) && !!G.ITEM_BY_ID[it.id].data.arm;
  IV.isChisel = (it) => IV.isKit(it) && !!G.ITEM_BY_ID[it.id].data.chisel;
  // the armourer's box (u_toolbox): a repair kit that mends the whole piece, with one free re-roll of it (invui.js boxOn)
  IV.isToolbox = (it) => IV.isKit(it) && !!G.ITEM_BY_ID[it.id].data.reroll;
  IV.kitPower = (it) => { const r = G.ITEM_BY_ID[it.id] && G.ITEM_BY_ID[it.id].data.repair; return r === 'all' ? Infinity : r || 150; };
  // one of a bag tool used up
  IV.spendKit = function (kit, from) { kit.n--; if (kit.n <= 0 && from) IV.remove(from, kit); else if (from) IV.changed(from); };
  // what the item cards say of a bag tool
  IV.kitHint = (d) => 'インベントリで' + (d.data.chisel ? '武器へドラッグしてレアリティ+1' : d.data.reroll ? '防具へドラッグして耐久全回復＋能力指定リロール' : !d.data.repair ? `武器へドラッグして耐久+${Math.round(d.data.arm * 100)}%` : d.data.arm ? '防具か武器へドラッグして修理' : '防具へドラッグして修理');
  IV.kitGain = (kit, piece) => (IV.durFrac(piece) >= 0.995 ? 0 : Math.min(IV.kitPower(kit), IV.durMax(piece) - IV.durOf(piece)));
  IV.useKit = function (P, kit, from, piece) {
    if (!IV.isRepairKit(kit) || !piece || piece.type !== 'armor') return -1;
    const gain = IV.kitGain(kit, piece); if (gain <= 0) return -1;
    piece.dur = IV.durOf(piece) + gain;
    if (mended(piece)) P.recalc();
    IV.spendKit(kit, from);
    G.sfx.mech('magIn', 0, 0.9); setTimeout(() => G.sfx.mech('magOut', 0, 0.8), 110);
    return gain;
  };
  IV.def = function (it) {
    if (!it) return null;
    if (it.type === 'item') return G.ITEM_BY_ID[it.id];
    if (it.type === 'armor') return G.ARMOR_BY_ID[it.id];
    if (it.type === 'valuable') return G.VALUABLE_BY_ID[it.id];
    if (it.type === 'att') return G.ATT_BY_ID[it.id];
    if (it.type === 'gun') return G.armAt(G.WEAPON_BY_ID[it.id], it.gun && it.gun.rar); // a gun out of your hands: on the ground or in a bag / box (its attachments, ammo and the rarity it was raised to ride along in it.gun)
    if (it.type === 'melee') return G.armAt(G.MELEE_BY_ID[it.id], it.gun && it.gun.rar);
    if (it.type === 'kit') return G.Medkit ? G.Medkit.def : null; // the kit (js/flask.js G.Medkit): only ever on the ground - carried, it is a count (P.kits)
    return null;
  };
  IV.baseSize = function (it) {
    const d = IV.def(it);
    if (!d) return [1, 1];
    if (it.type === 'armor' || it.type === 'valuable') return d.size;
    if (it.type === 'att') return d.slot === 'barrel' || d.slot === 'stock' || d.slot === 'under' ? [2, 1] : [1, 1];
    if (it.type === 'item' && d.size) return d.size;
    if (it.type === 'gun') return IV.gunSize(d);
    if (it.type === 'melee') return d.mcat === 'knife' ? [1, 2] : d.mcat === 'fist' ? [2, 1] : [1, 3];
    return [1, 1];
  };
  // guns lie flat: sidearms are short, long guns long
  IV.gunSize = (d) => (/ハンドガン|リボルバー|ネイルガン|雷管銃/.test(d.cat) ? [2, 1] : /サブマシンガン|クロスボウ/.test(d.cat) ? [3, 1] : [4, 1]);
  IV.isArm = (it) => !!it && (it.type === 'gun' || it.type === 'melee');
  IV.size = function (it) { const [w, h] = IV.baseSize(it); return it.rot & 1 ? [h, w] : [w, h]; };

  // ---------------- shapes: a thing and a grid are each a set of cells ----------------
  // A thing's cells: every cell of its box (w x h), or those of its shape (rows of 'X': the odd-shaped relics, data_armor.js).
  // Turned (rot: 0-3 quarter turns clockwise; an older save's true is one of them), (x, y) -> (h - 1 - y, x) for each: a box turned once or
  // three times is h x w.
  const SHP = new Map();
  const rowsCells = (rows) => { const o = []; rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === 'X') o.push([x, y]); }); return o; };
  IV.cellsOf = function (it, rot) {
    if (rot === undefined) rot = it.rot;
    rot &= 3;
    const d = IV.def(it), [w, h] = IV.baseSize(it), key = (d && d.shape ? 's:' + d.id : w + 'x' + h) + ':' + rot;
    let c = SHP.get(key);
    if (!c) {
      c = d && d.shape ? rowsCells(d.shape) : (() => { const o = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o.push([x, y]); return o; })();
      if (rot) c = c.map(([x, y]) => (rot === 1 ? [h - 1 - y, x] : rot === 2 ? [w - 1 - x, h - 1 - y] : [y, w - 1 - x]));
      SHP.set(key, c);
    }
    return c;
  };
  IV.cellN = (it) => IV.cellsOf(it, 0).length;
  // the ways a thing can be turned that take other cells, the one given first, then upright, then the rest (a box: it standing and it lying;
  // a blade laid down points to the right)
  const TURNS = new Map();
  IV.turns = function (it, first) {
    const r = first & 3, d = IV.def(it), blade = it.type === 'melee', key = (d && d.shape ? 's:' + d.id : IV.baseSize(it).join('x') + (blade ? 'b' : '')) + ':' + r;
    let t = TURNS.get(key);
    if (!t) {
      const seen = new Set();
      t = [r].concat(blade ? [0, 3, 2, 1] : [0, 1, 2, 3]).filter((q) => { const k = IV.cellsOf(it, q).map(String).sort().join(' '); return !seen.has(k) && !!seen.add(k); });
      TURNS.set(key, t);
    }
    return t;
  };
  IV.shaped = (it) => { const d = IV.def(it); return !!(d && d.shape); };
  // A grid's own shape: c.mask, rows of 'X' (a cell to put things in) and '.' (no cell there); none: every cell of cols x rows
  IV.open = (c, x, y) => x >= 0 && y >= 0 && x < c.cols && y < c.rows && (!c.mask || (c.mask[y] && c.mask[y][x] === 'X'));
  IV.cellsIn = (c) => { if (!c.mask) return c.cols * c.rows; let n = 0; for (let y = 0; y < c.rows; y++) for (let x = 0; x < c.cols; x++) if (IV.open(c, x, y)) n++; return n; };
  // what is taken in a grid: 1 for a cell that is not there or that something lies on (ignore: one thing left out of it)
  IV.occ = function (c, ignore) {
    const W = c.cols, o = new Uint8Array(W * c.rows);
    if (c.mask) for (let y = 0; y < c.rows; y++) for (let x = 0; x < W; x++) if (!IV.open(c, x, y)) o[y * W + x] = 1;
    for (const it of c.items) { if (it === ignore) continue; for (const [dx, dy] of IV.cellsOf(it)) { const x = it.x + dx, y = it.y + dy; if (x >= 0 && y >= 0 && x < W && y < c.rows) o[y * W + x] = 1; } }
    return o;
  };
  // the thing would lie there, so turned (rot), with nothing in its way (occ: what IV.occ gave, when it is asked for many places at once)
  IV.fitsAt = function (c, it, x, y, rot, ignore, occ) {
    const o = occ || IV.occ(c, ignore), W = c.cols;
    for (const [dx, dy] of IV.cellsOf(it, rot & 3)) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= c.rows || o[Y * W + X]) return false; }
    return true;
  };
  // the things in a grid that a thing laid there would lie on
  IV.under = function (c, it, x, y, rot) {
    const at = new Set(IV.cellsOf(it, rot & 3).map(([dx, dy]) => (x + dx) + ',' + (y + dy)));
    return c.items.filter((o) => o !== it && IV.cellsOf(o).some(([dx, dy]) => at.has((o.x + dx) + ',' + (o.y + dy))));
  };
  // a copy of the grid's frame (its size and shape) with other things in it, to try a packing in
  IV.blank = (c, items) => ({ cols: c.cols, rows: c.rows, mask: c.mask || null, items: items || [] });
  // the outline of a set of cells, as closed loops of corners (holes are loops of their own): for the drawing of a shaped thing / grid
  IV.outline = function (cells) {
    const has = new Set(cells.map(([x, y]) => x + ',' + y)), E = new Map();
    const add = (ax, ay, bx, by) => E.set(ax + ',' + ay, [bx, by]);
    for (const [x, y] of cells) {
      if (!has.has(x + ',' + (y - 1))) add(x, y, x + 1, y);
      if (!has.has((x + 1) + ',' + y)) add(x + 1, y, x + 1, y + 1);
      if (!has.has(x + ',' + (y + 1))) add(x + 1, y + 1, x, y + 1);
      if (!has.has((x - 1) + ',' + y)) add(x, y + 1, x, y);
    }
    const loops = [];
    while (E.size) {
      const k0 = E.keys().next().value, loop = []; let k = k0;
      do { const [px, py] = k.split(',').map(Number), nx = E.get(k); E.delete(k); loop.push([px, py]); k = nx[0] + ',' + nx[1]; } while (k !== k0 && E.has(k));
      // (corners only: points on a straight run are left out)
      loops.push(loop.filter((p, i) => { const a = loop[(i + loop.length - 1) % loop.length], b = loop[(i + 1) % loop.length]; return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1])); }));
    }
    return loops;
  };
  IV.stacks = (it) => it.type === 'item';
  // How many lie in one cell. A stack is never taken away for being over this (an older save's of 50 stays as it is: it goes down as it is
  // used, and nothing more is put on it until it is under): more of a thing than fits in one cell goes into as many cells as it needs.
  IV.STACK = 3; // consumables and grenades: three to a cell
  IV.maxStack = function (it) {
    if (it.type !== 'item') return 1;
    const d = IV.def(it);
    if (d && d.data && d.data.revive) return 1; // the fairy bottle: one to a slot
    if (d && d.data && d.data.brew) return IV.STACK; // (the slow draughts: three, the legendary one too)
    if (d && G.RARITY[d.rarity].tier >= 4) return 1; // the legendary ones (the troll's heart, the spirit, the phial of ill, the armourer's box) and the mythic (the chisel): one to a cell
    if (d && (d.passive || d.kit)) return 3;
    return IV.STACK;
  };
  // what the enchantments add to a piece's price (bought and sold): +0.1 each, +0.1 more by where its value sits in its kind's whole range
  // (G.enchantQ, so a rarer piece's higher band counts). Set so an エピック costs about half and a レジェンダリー about all of a run's coins to area 7.
  IV.enchMul = (it) => (it && it.ench && it.ench.length ? 1 + it.ench.reduce((s, e) => { const q = G.ENCHANT_BY_ID[e.id] ? U.clamp(G.enchantQ(e), 0, 1) : 0.5; return s + 0.1 + 0.1 * q; }, 0) : 1);
  IV.value = function (it) {
    const d = IV.def(it); if (!d) return 0;
    const R = G.Pawn ? G.Pawn.RATE : 0.4;
    if (it.type === 'valuable') return Math.max(1, Math.round(d.value * it.n * (G.Run ? G.Run.valuableMul() : 1)));
    if (it.type === 'armor') return Math.max(5, Math.round(d.price * R * IV.enchMul(it) * (0.2 + 0.8 * IV.durFrac(it)) / 5) * 5); // the more worn, the less it sells for
    if (IV.isArm(it)) { // like the one in your hands: any attachments on it count
      // (one of the starting kit: worth nothing as it was given, and what its raising added once it is raised - pawn.js PW.armPrice; the
      // more worn, the less)
      const base = G.Pawn.armValue(d, !!(it.gun && it.gun.kit), G.weapons.durOf(it));
      const atts = (it.type === 'gun' || it.type === 'melee') && it.gun && it.gun.atts ? Object.values(it.gun.atts).filter((a) => G.ATT_BY_ID[a]) : [];
      return base + atts.reduce((sum, a) => sum + (G.Pawn ? G.Pawn.attValue(a) : 0), 0);
    }
    if (d.given) return 0; // (a part of the starting kit: data_weapons.js G.kitAtt)
    return Math.max(1, Math.round((d.price || 0) * R / 5) * 5) * it.n;
  };

  // ---------------- containers ----------------
  IV.container = function (cols, rows, name, kind) { return { cols, rows, items: [], name: name || '', kind: kind || 'box' }; };
  // a box of w x h cells free at x, y (the grid's own shape and the shapes of what lies in it counted)
  IV.fits = function (c, w, h, x, y, ignore) {
    if (x < 0 || y < 0 || x + w > c.cols || y + h > c.rows) return false;
    const o = IV.occ(c, ignore);
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (o[yy * c.cols + xx]) return false;
    return true;
  };
  // the first free place, read from the top left, turned so
  const spotAs = (c, it, rot, o) => {
    const [bw, bh] = IV.baseSize(it), [w, h] = rot & 1 ? [bh, bw] : [bw, bh];
    for (let y = 0; y <= c.rows - h; y++) for (let x = 0; x <= c.cols - w; x++) if (IV.fitsAt(c, it, x, y, rot, null, o)) return { x, y, rot };
    return null;
  };
  // the first free place as it is turned now; else turned another way
  IV.findSpot = function (c, it) {
    const o = IV.occ(c);
    for (const rot of IV.turns(it, it.rot)) { const s = spotAs(c, it, rot, o); if (s) return s; }
    return null;
  };
  // put an item in: tops up existing stacks first, then takes a free spot. returns how many did NOT fit.
  IV.put = function (c, it) {
    if (c.accept && !c.accept(it)) return it.n; // the special slots only take their own kind
    if (IV.stacks(it)) {
      const cap = IV.maxStack(it);
      for (const o of c.items) {
        if (it.n <= 0) break;
        if (o.type === it.type && o.id === it.id && o.n < cap) { const k = Math.min(cap - o.n, it.n); o.n += k; it.n -= k; }
      }
      while (it.n > cap) {
        const part = IV.make(it.type, it.id, cap);
        const s = IV.findSpot(c, part); if (!s) break;
        Object.assign(part, s); c.items.push(part); it.n -= cap;
      }
    }
    if ((c.kind === 'bag' || c.kind === 'spec') && G.save) {
      // the first repair kit ever picked up: one quiet line on how it is used (the item card keeps its short hint)
      if (it.type === 'item' && it.id === 'u_repair' && !G.save.data.codex.items.u_repair && G.ui && G.ui.toastSmall) G.ui.toastSmall('🛠️ リペアキット：インベントリで防具か武器にドラッグして修理');
      if (it.type === 'item' && it.id === 'u_chisel' && !G.save.data.codex.items.u_chisel && G.ui && G.ui.toastSmall) G.ui.toastSmall('⚒️ 金剛砥石：インベントリで武器にドラッグしてレアリティ+1');
      if (it.type === 'item' && it.id === 'u_toolbox' && !G.save.data.codex.items.u_toolbox && G.ui && G.ui.toastSmall) G.ui.toastSmall(`${G.ITEM_BY_ID.u_toolbox.icon} 甲冑師の工具箱：インベントリで防具にドラッグして耐久全回復＋能力指定リロール`);
      G.save.mark('items', it.id);
    }
    if (it.n <= 0) { IV.changed(c); return 0; }
    const s = IV.findSpot(c, it);
    if (!s) { IV.changed(c); return it.n; }
    Object.assign(it, s); c.items.push(it);
    IV.changed(c);
    return 0;
  };
  IV.canPut = function (c, type, id, n) { const tmp = IV.blank(c, c.items.map((o) => Object.assign({}, o))); return IV.put(tmp, IV.make(type, id, n || 1)) === 0; };
  // tidy a container: same-kind stacks merged, then ordered by kind (guns, melee weapons, armour, attachments, consumables, valuables) and,
  // within a kind, the bigger first, then by rarity (best first), packed from the top left, each turned if it fits better so.
  // Should that order not fit it all, the biggest things go first whatever their kind; anything still left over goes back where it lay
  // (or wherever there is room). Returns false (nothing changed) only when even that leaves something without a place.
  const KIND_RANK = { gun: 0, melee: 0.5, armor: 1, att: 2, item: 3, valuable: 4 };
  const ITEM_CAT = { heal: 0, util: 1, grenade: 2 };
  const cells = (it) => IV.cellN(it);
  // put the list into a fresh copy of the grid in that order: the ones that found a place, and the ones that did not
  const packIn = (c, list, ways) => {
    // (the things themselves are not moved here: at[] holds where each would go, put() moves them)
    const tmp = IV.blank(c), miss = [], at = [];
    for (const it of list) { const sp = IV.bestSpot(tmp, it, ways); if (sp) { tmp.items.push(Object.assign({}, it, sp)); at.push([it, sp]); } else miss.push(it); }
    const put = () => { for (const [it, sp] of at) Object.assign(it, sp); tmp.items = at.map((a) => a[0]); };
    return { tmp, miss, put };
  };
  // for packing: the earliest of the first free places upright and turned (read from the top left; ways: only so many turns tried)
  IV.bestSpot = function (c, it, ways) {
    const o = IV.occ(c); let best = null;
    for (const rot of IV.turns(it, 0).slice(0, ways || 4)) { const s = spotAs(c, it, rot, o); if (s && (!best || s.y * c.cols + s.x < best.y * c.cols + best.x)) best = s; }
    return best;
  };
  IV.sortContainer = function (c) {
    const items = c.items.slice(), merged = [], snap = items.map((o) => [o, o.n, o.x, o.y, o.rot]);
    const byId = {};
    for (const it of items) {
      if (!IV.stacks(it)) { merged.push(it); continue; }
      (byId[it.type + ':' + it.id] = byId[it.type + ':' + it.id] || []).push(it);
    }
    for (const id in byId) {
      // (filled up to the cap one by one; what is left over after the stacks there are stays on the last of them: an older save's stack
      // over the cap is never cut down, nor anything lost. Whatever there is more of than the stacks can hold is made into new stacks)
      const list = byId[id], cap = IV.maxStack(list[0]); let total = list.reduce((n, o) => n + o.n, 0);
      const big = list.reduce((m, o) => Math.max(m, o.n), 0);
      if (big > cap) { list.sort((a, b) => b.n - a.n); for (const o of list) { if (total <= 0) break; o.n = Math.min(Math.max(cap, o.n), total); total -= o.n; merged.push(o); } }
      else {
        for (const o of list) { if (total <= 0) break; o.n = Math.min(cap, total); total -= o.n; merged.push(o); }
        while (total > 0) { const k = Math.min(cap, total); merged.push(IV.make(list[0].type, list[0].id, k)); total -= k; }
      }
    }
    const tier = (it) => { const d = IV.def(it); return d && G.RARITY[d.rarity] ? G.RARITY[d.rarity].tier : 0; };
    const key = (it) => { const d = IV.def(it) || {}; return [KIND_RANK[it.type] ?? 9, it.type === 'item' ? (ITEM_CAT[d.cat] ?? 9) : 0, -cells(it), -tier(it), -(d.price || d.value || 0), String(d.name || it.id), -it.n]; };
    const cmp = (f) => (a, b) => { const ka = f(a), kb = f(b); for (let i = 0; i < ka.length; i++) { if (ka[i] < kb[i]) return -1; if (ka[i] > kb[i]) return 1; } return 0; };
    const pack = (ways) => {
      let r = packIn(c, merged.slice().sort(cmp(key)), ways);
      if (r.miss.length) { const r2 = packIn(c, merged.slice().sort(cmp((it) => [-cells(it)].concat(key(it)))), ways); if (r2.miss.length <= r.miss.length) r = r2; }
      if (r.miss.length) { const r3 = packIn(c, merged.slice().sort(cmp((it) => { const s = snap.find((q) => q[0] === it); return [s ? s[3] * c.cols + s[2] : 1e9]; })), ways); if (r3.miss.length < r.miss.length) r = r3; }
      return r;
    };
    // (the odd shapes turned every way; where that leaves something over, with a quarter turn at the most)
    let r = pack(4); if (r.miss.length) { const q = pack(2); if (q.miss.length < r.miss.length) r = q; }
    // (what is still left over: back where it lay if that is free in the new order, else any room there is)
    const old = new Map(snap.map(([o, , x, y, rr]) => [o, [x, y, rr]]));
    r.put();
    for (const it of r.miss) {
      const o = old.get(it);
      if (o && IV.fitsAt(r.tmp, it, o[0], o[1], o[2])) Object.assign(it, { x: o[0], y: o[1], rot: o[2] });
      else { const sp = IV.findSpot(r.tmp, it); if (!sp) { for (const [q, n, x, y, rr] of snap) Object.assign(q, { n, x, y, rot: rr }); return false; } Object.assign(it, sp); }
      r.tmp.items.push(it);
    }
    c.items = r.tmp.items;
    IV.changed(c);
    return true;
  };
  // Room for one more thing in a full grid once some things are taken out of it (out): where it would go, and where the others would
  // move to. First as everything lies; else what may be moved (not keep(o): what came in by itself) is packed again round what stays
  // where it was put by hand, the biggest first, each turned if it fits better so. null: no room even so. Nothing is changed here.
  IV.planFit = function (c, it, out, keep) {
    const rest = c.items.filter((o) => !out.includes(o));
    const sp = IV.findSpot(IV.blank(c, rest), Object.assign({}, it, { rot: 0 }));
    if (sp) return { at: sp, moves: [] };
    const tmp = IV.blank(c, rest.filter(keep)), mov = rest.filter((o) => !keep(o)).concat([it]);
    const tier = (o) => { const d = IV.def(o); return d && G.RARITY[d.rarity] ? G.RARITY[d.rarity].tier : 0; };
    mov.sort((a, b) => cells(b) - cells(a) || tier(b) - tier(a));
    const moves = []; let at = null;
    for (const o of mov) {
      const s2 = IV.bestSpot(tmp, o); if (!s2) return null;
      tmp.items.push(Object.assign({}, o, s2));
      if (o === it) at = s2; else moves.push([o, s2]);
    }
    return { at, moves };
  };
  // A thing that has no room in the bag as it lies (a run or a kit saved with another bag, or with older shapes): the bag is packed again
  // round it, the biggest first. Still no room: it waits in P.over, never lost - in a run it goes to the box by the gates (haul.js),
  // and it is kept with the save meanwhile.
  IV.overflow = function (P, it) {
    const c = P.bag;
    const r = packIn(c, c.items.concat([it]).sort((a, b) => cells(b) - cells(a)));
    if (!r.miss.length) { r.put(); c.items = r.tmp.items; IV.changed(c); return true; }
    (P.over = P.over || []).push(it);
    return false;
  };
  IV.remove = function (c, it) { const i = c.items.indexOf(it); if (i >= 0) c.items.splice(i, 1); IV.changed(c); };
  IV.ver = 0;
  // What is yours is in the codex (and so on the hall's rack, armory.js), whichever way it came: all that is carried, worn and fitted is
  // looked through whenever any of it changes, and what the codex has not got yet is written down (a part of the starting kit as the part
  // it is: util.js mark). Before, each way in had to say so itself, and a part fitted at once, or a thing put in by hand, never was
  IV.noteAll = function (P) {
    const C = G.save && G.save.data && G.save.data.codex && G.save.data.codex.items; if (!C || !P) return 0;
    let n = 0;
    const one = (id) => { if (!id || id === 'fists' || id === G.BARE_MELEE || C[G.attBase(id)]) return; G.save.mark('items', id); n++; };
    const arm = (id, atts) => { one(id); for (const k in atts || {}) one(atts[k]); };
    for (const c of IV.pcs(P)) for (const o of c.items) arm(o.id, o.gun && o.gun.atts);
    for (const k in P.equip || {}) if (P.equip[k]) one(P.equip[k].id);
    for (const w of (P.weapons || []).concat(P.melee || [])) if (w) arm(w.id, w.atts);
    for (const s of P.skills || []) if (s) one(s.id);
    return n;
  };
  IV.changed = function (c) { IV.ver++; if (G.player && (c === G.player.bag || c.kind === 'spec')) { IV.noteAll(G.player); G.ui && (G.ui._itemsDirty = true); if (G.ui && G.ui.refreshItems) G.ui.refreshItems(); } if (IV.onChange) IV.onChange(c); };
  IV.count = function (c, type, id) { let n = 0; for (const o of c.items) if (o.type === type && o.id === id) n += o.n; return n; };
  IV.take = function (c, type, id, n) {
    n = n || 1;
    const list = c.items.filter((o) => o.type === type && o.id === id).sort((a, b) => a.n - b.n);
    for (const o of list) { if (n <= 0) break; const k = Math.min(o.n, n); o.n -= k; n -= k; if (o.n <= 0) c.items.splice(c.items.indexOf(o), 1); }
    IV.changed(c);
    return n <= 0;
  };

  // ---------------- player bag + armour ----------------
  IV.BAG = [14, 6];
  // Each class's bag (hades_design.md 5.3; pokobi chose plan A, the 剣士 plan B, 2026-12-04): rows of 'X' (a cell) and '.' (none).
  // g: cells of the throwables' pocket (4 unless said). A class not here has the plain 14 x 6.
  const row = (s, n) => Array(n).fill(s);
  IV.BAG_SHAPES = {
    soldier: { mask: row('X'.repeat(14), 6) },
    assault: { mask: row('X'.repeat(20), 3).concat(row('.XXXX...XXXX...XXXX.', 2)) },
    sniper: { mask: row('X'.repeat(20), 2).concat(row('XXXXX..XXXXX...XXXXX', 3)) },
    blade: { mask: row('X'.repeat(15), 2).concat(row('XXXX.......XXXX', 3), row('X'.repeat(15), 2)) },
    heavy: { mask: row('XXXXX.XXXXX.XXXXX', 6) },
    mage: { mask: row('XXXXXXX.XXXXXXX', 3).concat(['.'.repeat(15)], row('XXXXXXX.XXXXXXX', 3)) },
    grenadier: { mask: [19, 17, 15, 13, 11, 9].map((n) => 'X'.repeat(n) + '.'.repeat(19 - n)), g: 5 },
  };
  IV.bagShape = (cls) => IV.BAG_SHAPES[cls] || IV.BAG_SHAPES.soldier;
  // the shape of a class's bag as a small drawing for the class screen (classes.js detailHTML): its cells, how many, the throwables' pocket
  IV.bagHTML = function (cls) {
    const S = IV.bagShape(cls), m = S.mask, k = 9, W = m[0].length, H = m.length, n = m.join('').split('X').length - 1;
    let r = '';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y][x] === 'X') r += `<rect x="${x * k + 1}" y="${y * k + 1}" width="${k - 2}" height="${k - 2}"/>`;
    return `<div class="cls-bag"><svg width="${W * k}" height="${H * k}" viewBox="0 0 ${W * k} ${H * k}">${r}</svg><div><b>${n}</b>マス${S.g ? `<small>投擲物の枠 ${S.g}</small>` : ''}</div></div>`;
  };
  // the bag of a class, empty (a mask of all cells is left out: a plain box)
  IV.makeBag = function (cls) {
    const S = IV.bagShape(cls), m = S.mask, c = IV.container(m[0].length, m.length, 'インベントリ', 'bag');
    if (m.some((r) => r.indexOf('.') >= 0)) c.mask = m.slice();
    return c;
  };
  // special slots: 4 cells each for grenades (G), the consumables (key 5) and what the flask's key drinks besides it (key 4: the slow draughts,
  // js/flask.js G.Brew); they only accept their own kind. While kits are carried (a count, G.Medkit) they sit in the last cell of key 4's.
  IV.SPEC = [
    { id: 'g', name: '投擲物', icon: '💣', key: 'grenade' },
    { id: 'c1', name: '消耗品', icon: '🧪', key: 'item1' },
    { id: 'h', name: '回復', icon: '❤️', key: 'flask' },
  ];
  IV.specOf = function (it) {
    if (!it || it.type !== 'item') return null;
    const d = G.ITEM_BY_ID[it.id]; if (!d || d.passive || d.kit) return null;
    if (d.slot === 'heal') return d.data && d.data.brew ? 'h' : null;
    return d.slot === 'g' ? 'g' : 'c1';
  };
  // a kit come by with a draught in the last cell of key 4's slot: the draught moves over, or to the bag
  IV.kitSeat = function (P) {
    const c = P && P.spec && P.spec.h; if (!c || !(P.kits > 0)) return;
    const it = c.items.find((o) => o.x + 1 >= c.cols); if (!it) return;
    IV.remove(c, it);
    const n = IV.put(c, it); if (n > 0) { it.n = n; if (IV.put(P.bag, it) > 0) IV.overflow(P, it); }
  };
  IV.pcs = (P) => (P.spec ? [P.spec.g, P.spec.c1, P.spec.h] : []).concat(P.bag ? [P.bag] : []);
  IV.countAll = (P, type, id) => IV.pcs(P).reduce((n, c) => n + IV.count(c, type, id), 0);
  IV.takeAll = function (P, type, id, n) { n = n || 1; for (const c of IV.pcs(P)) { while (n > 0 && IV.count(c, type, id) > 0) { IV.take(c, type, id, 1); n--; } } return n <= 0; };
  IV.clearItems = function (P, grenade) {
    for (const c of IV.pcs(P)) c.items = c.items.filter((o) => !(o.type === 'item' && G.ITEM_BY_ID[o.id] && (G.ITEM_BY_ID[o.id].cat === 'grenade') === !!grenade));
  };
  // put something with the player: its special slot first (if there is room), the bag for the rest. returns how many did NOT fit
  IV.stow = function (P, it) {
    const k = IV.specOf(it);
    if (k && P.spec) {
      const list = [P.spec[k]];
      // top up stacks you already carry, then use a free cell
      for (const c of list) for (const o of c.items) if (it.n > 0 && o.type === it.type && o.id === it.id && o.n < IV.maxStack(o)) { const t = Math.min(IV.maxStack(o) - o.n, it.n); o.n += t; it.n -= t; IV.changed(c); }
      if (it.n <= 0) return 0;
      for (const c of list) if (IV.put(c, it) === 0) return 0;
    }
    // armour goes straight on when that part is bare, or when it scores 10% or more above the piece worn there (IV.autoWear)
    if (it.type === 'armor' && !IV.noAuto && P.equip && IV.autoWear(P, it)) return 0;
    // an attachment goes straight onto a gun with its socket free, bag full or not (IV.autoAtt)
    if (it.type === 'att' && (it.n || 1) === 1 && IV.autoAtt(P, it, true)) return 0;
    return IV.put(P.bag, it);
  };
  // ---- automatic armour choice ----
  // (which piece is the better one for you: autowear.js - IV.score, IV.better, the starred kinds, the pieces taken off by hand)
  // the stat mods one piece brings (main + enchantments), the way applyArmor adds them
  IV.pieceMods = function (it) {
    const d = it && G.ARMOR_BY_ID[it.id], m = {}; if (!d || it.broken) return m;
    const mm = G.mainMod(it); if (mm) m[mm[0]] = mm[1];
    for (const e of it.ench || []) { const E = G.ENCHANT_BY_ID[e.id]; if (!E) continue; const k = E.perEl ? E.stat + (e.el || 'fire') : E.stat; m[k] = (m[k] || 0) + (E.flat ? e.v : e.v / 100); }
    return m;
  };
  // locks (🔒, set in the inventory screen): a locked part is never changed automatically. Kept with the run (IV.snap / IV.load)
  // (a lock belongs to the piece worn: a bare part has none. It is only ever set by hand - a piece re-rolled at the forge used to lock
  // itself, no more. Putting a piece on, taking it off, swapping it or throwing it away lets it go - IV.equip / IV.unequip / IV.unworn)
  IV.locked = (P, slot) => !!(P && P.armLock && P.armLock[slot] && P.equip && P.equip[slot]);
  IV.unworn = function (P, slot) { const it = P.equip[slot]; P.equip[slot] = null; IV.handOff(it); if (P.armLock) delete P.armLock[slot]; P.recalc(); return it; };
  IV.setLock = function (P, slot, on) { if (!P.armLock) P.armLock = {}; if (on && !(P.equip && P.equip[slot])) return; if (on) P.armLock[slot] = true; else delete P.armLock[slot]; if (P.bag) IV.changed(P.bag); };
  // the main two differences between two pieces, for the notice ("防御+3、会心率+2%")
  const diffName = (k) => { const E = G.ARMOR_MAINS.find((e) => e.stat === k) || G.ENCHANTS.find((e) => e.stat === k); if (E && !E.perEl) return [E.name, !E.flat]; const N = G.STAT_NAMES && G.STAT_NAMES[k]; return N ? [N[1], N[2] !== 'n'] : [k, true]; };
  const signed = (v) => (v > 0 ? '+' : '') + v;
  IV.diffText = function (a, b, X) {
    X = X || IV.AW.look(G.player); const scoreW = (k) => IV.worthOf(k, X);
    const da = G.ARMOR_BY_ID[a.id], db = b ? G.ARMOR_BY_ID[b.id] : null, out = [];
    out.push({ v: (da.def - (db ? db.def : 0)), k: scoreW('defense'), t: (x) => `防御力${signed(x)}` });
    out.push({ v: Math.round(((db ? db.weight : 0) - da.weight) * 100) / 100, k: 0.022 * scoreW('moveSpeed'), t: (x) => `重さ${signed(-x)}` });
    const ma = IV.pieceMods(a), mb = b ? IV.pieceMods(b) : {};
    for (const k of new Set([...Object.keys(ma), ...Object.keys(mb)])) {
      const v = (ma[k] || 0) - (mb[k] || 0); if (Math.abs(v) < 1e-6) continue;
      const [nm, pct] = diffName(k); out.push({ v, k: scoreW(k), t: (x) => `${nm}${signed(pct ? Math.round(x * 1000) / 10 : Math.round(x * 10) / 10)}${pct ? '%' : ''}` });
    }
    // the durability, when nothing else tells them apart
    const fa = IV.durFrac(a), fb = b ? IV.durFrac(b) : 1;
    if (b && Math.abs(fa - fb) > 0.05) out.push({ v: fa - fb, k: 0.1, t: () => `耐久${Math.round(fb * 100)}→${Math.round(fa * 100)}%` });
    return out.filter((o) => Math.abs(o.v) > 1e-6).sort((x, y) => Math.abs(y.v * (y.k ?? 1)) - Math.abs(x.v * (x.k ?? 1))).slice(0, 2).map((o) => o.t(o.v)).join('、');
  };
  const swapNote = (it, cur, diff) => { const a = G.ARMOR_BY_ID[it.id], b = G.ARMOR_BY_ID[cur.id]; return `🛡 ${a === b ? `${a.name} を付け替えた` : `${b ? b.name : '?'} → ${a.name}`}${diff ? `（${diff}）` : ''}${offNote()}`; };
  // A: a piece you pick up (whatever way it comes in through IV.stow) goes on when its part is bare, or when it is the better one for you
  // (IV.better), unless you took it off by hand before; the piece taken off goes to the bag, or on to the box by the gates when the bag is full (IV.equip auto)
  IV.autoWear = function (P, it) {
    const d = G.ARMOR_BY_ID[it.id]; if (!d || it.broken || IV.locked(P, d.slot) || IV.isOff(it)) return false;
    const cur = P.equip[d.slot];
    if (!cur) { if (!IV.equip(P, it, null)) return false; if (G.ui && G.ui.toastSmall) G.ui.toastSmall(`🛡 ${d.name} を装備した`); return true; }
    const X = IV.AW.look(P); if (!IV.better(it, cur, P, X)) return false;
    const diff = IV.diffText(it, cur, X);
    if (!IV.equip(P, it, null, true)) return false;
    if (G.ui && G.ui.toastSmall) G.ui.toastSmall(swapNote(it, cur, diff));
    return true;
  };
  // E: a piece that broke is replaced by the best spare of that part in the bag (not on a locked part); one you took off by hand only
  // where there is no other
  IV.spareFor = function (P, slot) {
    let best = null; const X = IV.AW.look(P), low = (o) => IV.durFrac(o) <= IV.AW.LOW; // (one about to break only where no sound one is, wherever it lies in the bag)
    for (const o of P.bag ? P.bag.items : []) { if (o.type !== 'armor' || o.broken) continue; const d = G.ARMOR_BY_ID[o.id]; if (!d || d.slot !== slot) continue; if (!best || (IV.isOff(best) && !IV.isOff(o)) || (IV.isOff(best) === IV.isOff(o) && (low(best) !== low(o) ? low(best) : IV.better(o, best, P, X, 1)))) best = o; }
    return best;
  };
  // a weapon that came in by itself goes into your hands when they are free (a gun slot open / only fists), as one picked up from the
  // ground does (IV.pickUp) - but what you hold now stays held
  IV.autoArm = function (P, it) {
    if (IV.noAuto || !G.game || !P.weapons || !P.stats || !IV.def(it)) return false;
    if (it.type === 'gun') return P.weapons.length < P.stats.weaponSlots && !!G.game.takeGun(it, true, true);
    if (it.type !== 'melee' || (P.melee && P.melee.id !== (G.BARE_MELEE || 'fists'))) return false;
    G.game.takeMelee(it, true);
    return true;
  };
  // a picked-up attachment goes straight onto a gun that can use it and has the socket free (the gun on key 1 first, then key 2)
  // (loose: the thing is not in the bag yet - it is fitted as it comes, never set down)
  IV.autoAtt = function (P, it, loose) {
    if (IV.noAuto || !G.weapons || !G.game || !G.game.moveAtt || !P.weapons || !P.weapons.length) return false;
    const a = G.ATT_BY_ID[it.id]; if (!a) return false;
    // a 属性コア also goes into the melee weapon's socket when no gun has a free one
    const cand = G.weapons.gunsInOrder().concat(a.slot === 'core' && P.melee ? [P.melee] : []);
    const w = cand.find((g) => G.attOk(a, g) && !g.atts[a.slot]);
    if (!w) return false;
    if (loose) {
      w.atts[a.slot] = it.id; w.ver++; G.weapons.dirty = true;
      if (!P.meleeMode && w === P.weapon) G.weapons.equip(true);
      if (w === P.melee && G.weapons.melee) G.weapons.melee.rebuild();
      G.ui.refreshWeapon(); IV.noteAll(P);
    } else if (!G.game.moveAtt(it.id, 'stash', w)) return false;
    G.ui.toastSmall(`🔩 ${a.icon} ${a.name} を ${w.def.name} に装着した`);
    return true;
  };
  IV.setupPlayer = function (P) {
    if (P === G.player && G.Pawn) G.Pawn.wipe(); // (what the last run, or the state before this save was read, had on the buyer's table: not carried into this one)
    const B = IV.bagShape(P.cls);
    P.bag = IV.makeBag(P.cls);
    P.spec = {};
    for (const S of IV.SPEC) { const c = IV.container(S.id === 'g' ? B.g || 4 : 4, 1, S.name, 'spec'); c.accept = (it) => IV.specOf(it) === S.id; P.spec[S.id] = c; }
    Object.defineProperty(P.spec.h, 'mask', { get: () => (P.kits > 0 ? ['XXX.'] : null) });
    P.equip = { head: null, chest: null, legs: null, hands: null, feet: null };
    P.armLock = {};
    P.over = [];
  };
  // count views used everywhere else
  IV.counts = function (P, grenade) {
    const out = {};
    if (!P.bag) return out;
    for (const o of IV.pcs(P).reduce((a, c) => a.concat(c.items), [])) if (o.type === 'item') { const d = G.ITEM_BY_ID[o.id]; if (d && (d.cat === 'grenade') === !!grenade) out[o.id] = (out[o.id] || 0) + o.n; }
    return out;
  };
  // attachments kept in the bag, as a list-like object (push / splice / indexOf / includes / iteration)
  class StashView {
    constructor(P) { this.P = P; }
    get arr() { return this.P.bag ? this.P.bag.items.filter((o) => o.type === 'att').sort((a, b) => a.uid - b.uid) : []; }
    get length() { return this.arr.length; }
    push(...ids) { for (const id of ids) IV.give(this.P, 'att', id, 1); return this.length; }
    splice(i, n) { const a = this.arr.slice(i, i + (n ?? 1)); for (const o of a) IV.remove(this.P.bag, o); return a.map((o) => o.id); }
    indexOf(id) { return this.arr.findIndex((o) => o.id === id); }
    includes(id) { return this.indexOf(id) >= 0; }
    forEach(f) { this.arr.map((o) => o.id).forEach(f); }
    filter(f) { return this.arr.map((o) => o.id).filter(f); }
    map(f) { return this.arr.map((o) => o.id).map(f); }
    some(f) { return this.arr.map((o) => o.id).some(f); }
    [Symbol.iterator]() { return this.arr.map((o) => o.id)[Symbol.iterator](); }
  }
  IV.stashView = (P) => new StashView(P);
  // give something to the player: into the bag, or onto the floor at your feet when it doesn't fit
  IV.give = function (P, type, id, n, extra) {
    G.save.mark('items', id);
    const it = type === 'armor' && !(extra && extra.ench) ? IV.makeArmor(id) : IV.make(type, id, n || 1, extra);
    const left = IV.stow(P, it);
    if (left > 0) {
      const rest = it.n === left && !P.bag.items.includes(it) ? it : IV.make(type, id, left, extra);
      IV.dropToGround(rest, P.pos.clone().add(V(0, 0.4, 0)));
      G.ui.toastSmall('🎒 インベントリに空きがない — 足元に置いた');
      return false;
    }
    return true;
  };
  // equipped armour -> stat mods (defence, weight, main, enchantments)
  IV.applyArmor = function (P, s, equip) {
    equip = equip || P.equip; if (!equip) return;
    let def = 0, wt = 0;
    for (const k in equip) {
      const it = equip[k]; if (!it) continue;
      const d = G.ARMOR_BY_ID[it.id]; if (!d) continue;
      wt += d.weight;
      if (it.broken) continue; // (a broken piece is still worn, so it still weighs; nothing else of it works)
      def += d.def;
      const m = IV.pieceMods(it); for (const k in m) s[k] = (s[k] || 0) + m[k];
    }
    if (G.ArmorSet) G.ArmorSet.apply(s, equip); // (two and four of one material: armorset.js)
    s.defense = (s.defense || 0) + def;
    s.weight = wt;
    // weight slows you down (cloth weighs nothing; a full plate set is about -14%)
    s.moveSpeed -= Math.min(0.22, wt * 0.022);
  };
  // Where the piece taken off goes when there is no room for it where the new one came from (the bag when it came from elsewhere): at
  // your feet when it was put on by hand; on to the box by the gates when it went on by itself (auto: IV.autoWear, a spare for a broken
  // piece), as what the fallen carry does when it does not fit (haul.js IV.away; at your feet where there is no box: not in a run's
  // areas). lastOff: where the last one went ('bag' | 'box' | 'floor'), for the notice.
  IV.away = null;
  let lastOff = null;
  const offNote = () => (lastOff === 'box' ? '　外したアイテムは門の箱へ' : lastOff === 'floor' ? '　外したアイテムは足元へ' : '');
  IV.equip = function (P, it, from, auto) {
    const d = G.ARMOR_BY_ID[it.id]; if (!d) return false;
    const prev = P.equip[d.slot];
    if (from) IV.remove(from, it);
    P.equip[d.slot] = it;
    if (!P.armLock) P.armLock = {};
    delete P.armLock[d.slot]; delete it.off;
    if (!auto) IV.handOff(prev);
    lastOff = null;
    if (prev) {
      if (IV.put(from || P.bag, prev) === 0) lastOff = 'bag';
      else if (auto && IV.away && IV.away(prev)) lastOff = 'box';
      else { IV.dropToGround(prev, P.pos.clone().add(V(0, 0.4, 0))); lastOff = 'floor'; }
    }
    P.recalc(); G.sfx.mech('magIn', 0, 0.8);
    G.save.mark('items', it.id);
    return true;
  };
  IV.unequip = function (P, slot, to) {
    const it = P.equip[slot]; if (!it) return false;
    if (to) { if (IV.put(to, it) > 0) return false; } else if (IV.put(P.bag, it) > 0) IV.dropToGround(it, P.pos.clone().add(V(0, 0.4, 0)));
    P.equip[slot] = null; IV.handOff(it); if (P.armLock) delete P.armLock[slot]; P.recalc(); G.sfx.mech('magOut', 0, 0.8);
    return true;
  };

  // ---- 今後は拾わない: kinds of thing (type and id) that never come into the bag by themselves; what the fallen carried of them goes to
  // the box by the gates (haul.js), and stay in a chest when all of it is taken at once (chest.js). The shop is not touched. Kept in the save, across runs (G.save.data.noPick) ----
  const npKey = (type, id) => type + ':' + (type === 'att' ? G.attBase(id) : id);
  const npStore = () => (G.save && G.save.data ? G.save.data.noPick || (G.save.data.noPick = {}) : {});
  IV.noPick = (it) => !!it && !!(G.save && G.save.data && G.save.data.noPick && G.save.data.noPick[npKey(it.type, it.id)]);
  IV.setNoPick = function (type, id, on) {
    const S = npStore(), k = npKey(type, id);
    if (on) S[k] = 1; else delete S[k];
    if (G.save) G.save.write();
    IV.ver++; if (IV.onChange) IV.onChange(G.player && G.player.bag);
  };
  // [[type, id], ...] of the marked kinds this game still knows
  IV.noPickList = () => Object.keys(npStore()).map((k) => { const i = k.indexOf(':'); return [k.slice(0, i), k.slice(i + 1)]; }).filter(([t, id]) => IV.def({ type: t, id }));

  // ---------------- serialisation (mid-run save) ----------------
  // (armour: m = its main { id, el? }, b = broken, rr = how many times its main and enchantments were re-rolled at the forge)
  // (a = it came in by itself, haul.js: it may be moved out to the box for a better one. o = taken off by hand: IV.handOff)
  IV.ser = (it) => ({ t: it.type, id: it.id, n: it.n, x: it.x, y: it.y, r: it.rot & 3, e: it.ench, m: it.main, d: it.dur, g: it.gun, b: it.broken ? 1 : undefined, rr: it.rr || undefined, a: it.auto ? 1 : undefined, o: it.off || undefined });
  // (a weapon's forge levels from an old save, gun.lv / gun.forge, are left behind: there is no forging any more)
  const unforged = (g) => { const c = Object.assign({}, g); delete c.lv; delete c.forge; return c; };
  IV.de = (o) => IV.make(o.t, o.id, o.n, Object.assign({ x: o.x, y: o.y, rot: o.r & 3, ench: o.e, main: o.m }, (o.d !== undefined && o.d !== null ? { dur: o.d } : {}), o.g ? { gun: unforged(o.g) } : {}, o.b ? { broken: true } : {}, o.rr ? { rr: o.rr } : {}, o.a ? { auto: true } : {}, o.o ? { off: o.o } : {}));
  // (what lies on the buyer's table is still yours: saved as in the bag, where it was - pawn.js PW.saved)
  IV.snap = (P) => ({ bag: P.bag.items.map(IV.ser).concat(P === G.player && G.Pawn ? G.Pawn.saved() : []), spec: Object.fromEntries(Object.entries(P.spec || {}).map(([k, c]) => [k, c.items.map(IV.ser)])), equip: Object.fromEntries(Object.entries(P.equip).map(([k, v]) => [k, v ? IV.ser(v) : null])), over: (P.over || []).map(IV.ser), lock: Object.keys(P.armLock || {}).filter((k) => IV.locked(P, k)) });
  // the weapon parts a run saved before 2026-12 still holds (three of a rarity raised a weapon at a bench: there are none any more): sold as
  // the run loads, each at what the pawnbroker gave for one (P.partCoins, game.js applyPlayerSnap pays it). They were a count by rarity,
  // in older saves things in the bag, 'pt_rare' or, older yet, 'pt_sg_rare'
  const PART_PAY = { common: 25, uncommon: 40, rare: 60, epic: 85, legendary: 125 };
  const sellPart = (P, id, n) => { P.partCoins = (P.partCoins || 0) + (PART_PAY[String(id).split('_').pop()] || 0) * Math.max(0, +n || 0); };
  // (those a save has outside the bag, haul.js H.save: still on their way to you, or in your box by the gates - put with it, to be sold with the rest)
  IV.oldParts = function (d, owed, box) { if (d.invGrid) d.invGrid.out = (owed || []).map((o) => o[0]).concat((box && box.it) || []).filter((o) => o && o.t === 'part'); };
  IV.load = function (P, d) {
    IV.setupPlayer(P);
    const retired = (o) => { if (o.t === 'part') sellPart(P, o.id, o.n || 1); const pr = o.t === 'item' && G.RETIRED_ITEMS && G.RETIRED_ITEMS[o.id]; if (pr) P.retiredCoins = (P.retiredCoins || 0) + Math.round(pr * 0.5) * (o.n || 1); };
    if (d && Array.isArray(d.lock)) for (const k of d.lock) if (G.ARMOR_SLOT_BY_ID[k]) P.armLock[k] = true;
    if (d && Array.isArray(d.over)) P.over = d.over.filter((o) => IV.def({ type: o.t, id: o.id })).map(IV.de);
    if (d && d.parts) for (const r in d.parts) sellPart(P, r, d.parts[r]);
    if (d) for (const L of [d.over, d.out]) if (Array.isArray(L)) for (const o of L) if (!IV.def({ type: o.t, id: o.id })) retired(o);
    if (d && d.bag) {
      // (each where it lay, when that is free in this bag; the rest after, wherever there is room)
      const late = [];
      for (const o of d.bag) { if (!IV.def({ type: o.t, id: o.id })) { retired(o); continue; } const it = IV.de(o); if (IV.fitsAt(P.bag, it, it.x, it.y, it.rot)) P.bag.items.push(it); else late.push(it); }
      // (a pocket that is no more - the second consumable pocket, key 5, of before the flask: what was in it goes to the bag, and what the
      // bag has no room for is sold, IV.value, rather than lost: P.soldCoins, game.js applyPlayerSnap pays it)
      const gone = [];
      for (const k in d.spec || {}) for (const o of d.spec[k]) { if (!IV.def({ type: o.t, id: o.id })) { retired(o); continue; } const it = IV.de(o); if (!P.spec[k]) { gone.push(it); continue; } if ((!P.spec[k].accept || P.spec[k].accept(it)) && IV.fitsAt(P.spec[k], it, it.x, it.y, it.rot)) P.spec[k].items.push(it); else late.push(it); } // (a thing that no longer belongs in that slot, e.g. the forge hammer turned bag tool, goes to the bag)
      for (const k in d.equip || {}) if (d.equip[k] && G.ARMOR_BY_ID[d.equip[k].id]) P.equip[k] = IV.de(d.equip[k]);
      IV.noAuto = true;
      try { for (const it of late) { const n = IV.stow(P, it); if (n > 0) { it.n = n; IV.overflow(P, it); } } } finally { IV.noAuto = false; }
      for (const it of gone) { delete it.x; delete it.y; const n = IV.put(P.bag, it); if (n > 0) { it.n = n; if (!IV.overflow(P, it)) { P.over.pop(); P.soldCoins = (P.soldCoins || 0) + IV.value(it); } } }
      IV.changed(P.bag);
    }
  };

  // ---------------- loot tables ----------------
  const pickR = (W) => { let t = 0; for (const k in W) t += W[k]; if (t <= 0) { const ks = Object.keys(W); return ks[ks.length - 1]; } let x = Math.random() * t; for (const k in W) { x -= W[k]; if (x <= 0) return k; } return Object.keys(W)[0]; };
  const rarityW = (luck, floor, depthBonus, myth) => {
    const d = Math.max((G.Run ? G.Run.lootDepth(G.game.area) : G.game.area) + (depthBonus || 0), (floor || 0) >= 4 ? 18 : (floor || 0) >= 3 ? 10 : 1);
    return Object.fromEntries(G.RARITY_ORDER.map((r) => [r, G.RARITY[r].tier < (floor || 0) ? 0 : G.rarityWeightD(r, d, luck, myth)]));
  };
  // (a class's favourites turn up x1.3 here too: armour for the heavy, element cores for the mage)
  const pickOf = (arr, r) => { let c = arr.filter((o) => o.rarity === r); if (!c.length) c = arr; return G.thinFairy(() => (G.Classes && G.player ? G.Classes.pick({ pick: (l) => l[Math.floor(Math.random() * l.length)], weighted: (l, f) => U.weighted(l, f) }, c) : c[Math.floor(Math.random() * c.length)])); };
  // a consumable / a grenade: its rarity is rolled among the rarities that kind has. (A rarity with nothing in it used to be made up for
  // from the whole list: with no common consumable left, the commonest roll gave any of them - a legendary one as often as a plain one,
  // from the first area on. Now a legendary one comes only by a legendary roll, as deep as those come)
  // (IV.LEG_ITEM_W: a legendary consumable / grenade comes this much less often than the rarity's own weight would have it - the shops'
  // shelves of them too, game.js pickItem. A guardian's reliquary, whose first thing is always of the best, is not thinned: floor 4)
  IV.LEG_ITEM_W = 0.5;
  IV.BREW_W = 0.5;
  const rollOf = (arr, luck, floor) => {
    const w = rarityW(luck, floor), has = {};
    if (!((floor || 0) >= 4)) w.legendary *= IV.LEG_ITEM_W;
    for (const k in w) if (w[k] > 0 && arr.some((o) => o.rarity === k)) has[k] = w[k];
    const r = pickR(Object.keys(has).length ? has : w);
    return pickOf(r === 'mythic' && has.mythic ? G.mythPool(arr.filter((o) => o.rarity === r), Math.random()) : arr, r); // (the two mythic ones: data_items.js)
  };
  // the weapons you carry, the melee one too
  const armsOf = () => { const P = G.player; return P && P.weapons ? P.weapons.concat(P.melee || []).filter(Boolean) : []; };
  // one random thing of a kind
  IV.rollThing = function (kind, luck, floor) {
    const r = pickR(rarityW(luck, floor, 0, kind === 'valuable' ? IV.VAL_MYTH : null));
    if (kind === 'valuable') { const odd = Math.random() < IV.ODD_SHARE, L = G.VALUABLES.filter((v) => !!v.shape === odd && v.rarity === r); return IV.make('valuable', pickOf(L.length ? L : G.VALUABLES.filter((v) => !v.shape), r).id, 1); }
    if (kind === 'armor') return IV.makeArmor(pickOf(G.ARMOR, r).id, null, true); // loot is secondhand
    // (a part made for a few kinds of gun only comes to one who carries a gun that takes it)
    if (kind === 'att') return IV.make('att', pickOf(G.ATTACHMENTS.filter((a) => !a.only || armsOf().some((w) => G.attOk(a, w))), r).id, 1);
    if (kind === 'grenade') return IV.make('item', rollOf(G.ITEMS.filter((i) => i.cat === 'grenade'), luck, floor).id, 1 + (Math.random() < 0.3 ? 1 : 0));
    const cons = G.ITEMS.filter((i) => i.cat !== 'grenade' && !i.noLoot && !(i.data && i.data.chest));
    let it = rollOf(cons, luck, floor);
    // (a slow draught, js/flask.js G.Brew: kept only at IV.BREW_W, else one of the others of its rarity - each comes at most half as often as any of those)
    if (it.data && it.data.brew && Math.random() >= IV.BREW_W) { const alt = cons.filter((i) => i.rarity === it.rarity && !(i.data && i.data.brew)); if (alt.length) it = pickOf(alt, it.rarity); }
    return IV.make('item', it.id, 1);
  };
  // a weapon out of a chest (chest.js): never mythic, nothing fitted to it, and no round with a launcher (glg: weapons.js)
  IV.rollArm = function (kind, luck, floor) {
    const me = kind === 'melee', L = (me ? G.MELEE.filter((x) => !G.isDefaultMelee(x.id)) : G.WEAPONS.filter((x) => x.id !== 'starter')).filter((x) => x.rarity !== 'mythic');
    const w = rarityW(luck, floor), has = {};
    for (const k in w) if (w[k] > 0 && L.some((x) => x.rarity === k)) has[k] = w[k];
    const d = pickOf(L, pickR(has));
    return me ? G.game.meleeItem(G.weapons.makeMelee(d.id)) : G.game.gunItem(Object.assign(G.weapons.make(d.id), d.arch === 'gl' ? { glg: true } : {}));
  };
  // the odd-shaped relics (data_armor.js): this share of the valuables rolled, of a rarity that has them. They are worth about 1.4 times
  // what a plain one is on the whole, so valuables come this much less often (IV.VAL_W): what a run brings in stays as it was (+-2 %)
  // (IV.VAL_MYTH: a mythic valuable opens between these loot depths - the others' 30 to 50 is past what any run reaches, the last area of
  // extra standing at 30 exactly, and not one was ever found; about 1 % of the valuables at normal's end, 5 % at hard's, 8 % at extra's - pokobi, 2026-12-19)
  IV.VAL_MYTH = [18, 30];
  IV.ODD_SHARE = 0.15;
  IV.VAL_W = 0.72;
  // (item: x0.4 of what it was - 30 / 32 / 40 - when the healing consumables went: the few left would otherwise come about 2.5 times as
  // often; then item and grenade both halved, 2026-12-05 - 12 / 13 / 16 and 10 / 10 / 12 before: consumables are found half as often)
  // (2026-12-11: a body's item and grenade a tenth of that - 6.5 / 5 and 8 / 6 before: they are bought, hardly ever found on the dead. What
  // they gave up is 'none', a roll that brings nothing, so valuables and armour come exactly as often as before. Chests keep theirs)
  // (2026-12-12: a chest's item and grenade twice as heavy - 6 / 5 before: with the bodies' a tenth they came too seldom)
  // (2026-12-12, later: a body's item and grenade half as heavy again - 0.65 / 0.5 and 0.8 / 0.6 before - out of 'none' as ever; a chest holds
  // more valuables for the same count of things - valuable 32, armor 18, att 10 before: about 40 % of a chest now for 32 %, its item and
  // grenade the share they were)
  const KIND_W = { chest: { item: 12, grenade: 10, valuable: 40, armor: 14, att: 8 }, corpse: { item: 1, grenade: 0.75, valuable: 40, armor: 18, none: 9.75 }, corpseTiny: { item: 1.2, grenade: 0.9, valuable: 40, none: 11.9 } };
  IV.KIND_W = KIND_W;
  IV.fill = function (c, n, src, luck, floor) {
    for (let i = 0; i < n; i++) { const kw = Object.assign({}, KIND_W[src]); kw.valuable *= IV.VAL_W; if (G.Run) kw.valuable *= G.Run.valuableShare(); const k = pickR(kw); if (k === 'none') continue; const it = IV.rollThing(k, luck, i === 0 ? floor : 0); IV.put(c, it); }
    return c;
  };
  // the guardian's reliquary: its first thing (always of the best), and the rest
  IV.BOSS_W = { first: { armor: 55, att: 25, item: 4 }, rest: { armor: 26, att: 20, item: 6, grenade: 4, valuable: 16 } };
  // chests: plain 4x3 / fine 5x4 / ornate 6x5 / guardian reliquary 8x6; contents grow with the grade and depth
  IV.chestLoot = function (tier) {
    const P = G.player, luck = (P.stats.luck || 0) + (P.stats.chestBonus || 0);
    const c = IV.container([4, 5, 6, 8][tier] || 6, [3, 4, 5, 6][tier] || 5, ['古びた宝箱', '上等な宝箱', '装飾された宝箱', '守護者の秘宝箱'][tier] || '宝箱', 'chest');
    const n = ([U.randi(1, 3), U.randi(2, 4), U.randi(4, 6), U.randi(6, 8)][tier]) || 5;
    if (tier >= 3) {
      // (item: x0.2 of what it was - 20 - and in the rest of the reliquary 30 -> 6, the grenades 8 -> 4, 2026-12-05: the healing gone
      // and consumables found half as often)
      const gk = pickR(IV.BOSS_W.first);
      const g1 = IV.rollThing(gk, luck + 5, 4);
      if (g1.type === 'armor') delete g1.dur;
      IV.put(c, g1);
      const g2 = IV.makeArmor(pickOf(G.ARMOR, pickR(rarityW(luck + 1.8, 3, 14))).id);
      IV.put(c, g2);
      // ミシック: 10% (more with luck) from the second guardian on: a weapon, an attachment or a piece of armour
      if (G.game && G.Run && G.game.area > G.Run.CYCLE && Math.random() < 0.1 * (1 + Math.max(0, luck) * 0.2)) {
        const GM = G.game, pool = [...G.WEAPONS.filter((x) => x.rarity === 'mythic').map((x) => () => GM.gunItem(G.weapons.make(x.id))), ...G.MELEE.filter((x) => x.rarity === 'mythic').map((x) => () => GM.meleeItem(G.weapons.makeMelee(x.id))),
          ...G.ATTACHMENTS.filter((x) => x.rarity === 'mythic').map((x) => () => IV.make('att', x.id, 1)), ...G.ARMOR.filter((x) => x.rarity === 'mythic').map((x) => () => IV.makeArmor(x.id))];
        if (pool.length) { const it = pool[Math.floor(Math.random() * pool.length)](); if (it) IV.put(c, it); }
      }
      const bkw = Object.assign({}, IV.BOSS_W.rest); bkw.valuable *= IV.VAL_W * (G.Run ? G.Run.valuableShare() : 1);
      for (let i = 2; i < n; i++) {
        const it = IV.rollThing(pickR(bkw), luck + 2.2, i === 2 ? 3 : 2);
        if (it.type === 'armor') delete it.dur; // boss chest armour is pristine
        IV.put(c, it);
      }
      return c;
    }
    return IV.fill(c, n, 'chest', luck, [0, 1, 3][tier] || 0); // (an ornate one's first thing: epic or better)
  };
  // how big the body is (radius² × height): 0 tiny (imp, bat) · 1 small (hound, skeleton, spider) · 2 medium (slime, gargoyle) · 3 large (beetle, mantis, worm) · 4 huge (ogre, golem)
  IV.bodyClass = function (e) {
    const v = (e.radius || 0.5) * (e.radius || 0.5) * (e.height || 1.5);
    return v < 0.15 ? 0 : v < 0.36 ? 1 : v < 0.6 ? 2 : v < 1.6 ? 3 : 4;
  };
  const BODY_GRID = [[3, 2], [4, 2], [4, 3], [5, 3], [6, 4]];
  // corpses: the bigger the body, the bigger its pack; the stronger / higher-level the foe, the more and rarer the loot (always at least one thing).
  // a tiny thing carries no armour
  IV.corpseLoot = function (e) {
    const P = G.player, luck = P.stats.luck || 0;
    const worth = (e.champion ? 3 : e.elite ? 2 : e.def.hp >= 200 ? 1 : 0) + (e.marked ? 1 : 0);
    const bc = IV.bodyClass(e), [gw, gh] = BODY_GRID[bc], up = worth >= 2 ? 1 : 0;
    const c = IV.container(gw + up, gh + up, e.def.name, 'corpse');
    const base = [1, U.randi(1, 2), U.randi(1, 2), U.randi(2, 3), U.randi(2, 4)][bc];
    const n = Math.min(Math.max(1, base + worth + (bc >= 1 && Math.random() < 0.25 ? 1 : 0)), [2, 3, 5, 6, 9][bc] + up * 2);
    return IV.fill(c, n, bc === 0 ? 'corpseTiny' : 'corpse', luck + worth * 0.4, worth >= 3 ? 2 : worth >= 2 ? 1 : 0);
  };

  // ---------------- corpses ----------------
  IV.corpses = [];
  IV.MAX_CORPSES = 24;
  // A body stays where it fell (the last 24 of them) and is not searched: what it carried is rolled now and handed on (IV.onLoot, haul.js),
  // to come in when the area is cleared.
  IV.onLoot = null;
  IV.addCorpse = function (e) {
    const c = { e, pos: e.pos.clone() };
    e.corpse = c;
    IV.corpses.push(c);
    while (IV.corpses.length > IV.MAX_CORPSES) { const old = IV.corpses.shift(); if (old.e) old.e.corpse = null; }
    if (IV.onLoot) IV.onLoot(IV.corpseLoot(e).items, e);
  };
  // a body that was already lying there when the game was saved (rebuilt dead, as it lay)
  IV.restoreCorpse = function (s) {
    const def = G.ENEMY_BY_ID[s.id]; if (!def) return;
    // (packChild: a body brings no living one with it - fieldfoes.js E.spawn, a kind that comes in packs)
    const e = G.enemies.spawn(def, s.lv, V(...s.pos), { scale: s.sc || 1, noSplit: true, noLoot: true, packChild: true });
    e.noReward = true; e.alive = false; e.dying = true; e.deathT = 2; e.state = 'dead'; e.yaw = s.yaw || 0;
    e.hp = 0;
    const m = e.model; m.inner.rotation.z = 1.45 * (e.yaw > 0 ? 1 : -1); m.inner.position.y = -e.radius * 0.4; m.group.scale.setScalar(1); m.group.position.copy(e.pos);
    const c = { e, pos: e.pos.clone() };
    e.corpse = c; IV.corpses.push(c);
  };
  // ---------------- things on the ground ----------------
  IV.ground = [];
  // the picture of the ring about a thing on the ground (white, its colour from the material): a sharp line at 0.86 of its radius and a
  // soft faint band about the line, nothing inside it. Made once
  let ringTex = null, ringGeo = null;
  function groundRingTex() {
    if (ringTex) return ringTex;
    const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2), a = r >= 1 ? 0 : Math.min(1, Math.exp(-Math.pow((r - 0.86) / 0.04, 2)) + 0.14 * Math.exp(-Math.pow((r - 0.86) / 0.11, 2))) * Math.min(1, (1 - r) * 12), i = (y * n + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(a * 255); }
    g.putImageData(im, 0, 0); ringTex = new THREE.CanvasTexture(c); ringTex.colorSpace = THREE.SRGBColorSpace; return ringTex;
  }
  const groundRingGeo = () => ringGeo || (ringGeo = new THREE.CircleGeometry(0.38, 40));
  // (the looks of things on the floor are made once and shared - the things themselves (groundlook.js), the ring of each colour, the tag of each icon - so a thing
  // dropped and taken up again and again leaves nothing behind, and no material whose shader comes back is ever let go)
  const GROUND = { ring: new Map(), tag: new Map() };
  // pos: where it comes out; o: how (js/itemphys.js IP.put: thrown, laid as a save has it, or as another screen tells it; none: it springs
  // up a little and falls there)
  IV.dropToGround = function (it, pos, o) {
    const w = G.world; if (!w) return;
    const d = IV.def(it);
    // (root: at its lowest point, with the ring and the tag; g in it: the thing itself, turned as it lies)
    const root = new THREE.Group(), g = new THREE.Group(), L = G.GroundLook.of(it); // (it lies there as the thing it is, whatever it is: groundlook.js)
    g.add(L.group);
    // (the ring about it: a thin line of its rarity's colour, dulled, a little soft at its sides so that it still reads from afar)
    const rk = G.ui.R(d && d.rarity || 'common');
    let rm = GROUND.ring.get(rk);
    if (!rm) {
      const rc = new THREE.Color(rk), hsl = {}; rc.getHSL(hsl, THREE.SRGBColorSpace); rc.setHSL(hsl.h, hsl.s * 0.7, Math.min(hsl.l, 0.66) * 0.95, THREE.SRGBColorSpace);
      rm = new THREE.MeshBasicMaterial({ color: rc, map: groundRingTex(), transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false }); GROUND.ring.set(rk, rm);
    }
    const ring = new THREE.Mesh(groundRingGeo(), rm);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; root.add(g, ring);
    const ic = d ? d.icon : '❔';
    let tg = GROUND.tag.get(ic);
    if (!tg) { const tex = G.Tex.textTex(ic, { size: 48 }); tg = { mat: new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }), asp: tex.image && tex.image.height ? tex.image.width / tex.image.height : 1 }; GROUND.tag.set(ic, tg); }
    const tag = new THREE.Sprite(tg.mat);
    tag.scale.set(0.34 * tg.asp, 0.34, 1); tag.position.y = 0.55; root.add(tag);
    w.group.add(root);
    const gr = { it, g: root, look: g, ring, tag, pos: new THREE.Vector3() };
    IV.ground.push(gr);
    return G.ItemPhys.put(gr, L, pos, o);
  };
  // thrown away: out of your hands, the way you look
  IV.toss = function (it) { const h = G.ItemPhys.hand(); return IV.dropToGround(it, h.pos, h); };
  // a thing on the floor taken up: off the floor and out of the list (its looks are shared: nothing to let go)
  IV.unground = function (gr) {
    if (G.world && G.world.group) G.world.group.remove(gr.g);
    const i = IV.ground.indexOf(gr); if (i >= 0) IV.ground.splice(i, 1);
  };
  IV.pickUp = function (gr) {
    const P = G.player;
    // a kit (js/flask.js G.Medkit): into the count, never the bag; one carrying the most leaves it lying
    if (gr.it.type === 'kit') { if (!G.Medkit || !G.Medkit.take()) return false; IV.unground(gr); return true; }
    // a weapon goes into your hands when they are free (a gun slot open / only fists), otherwise into the bag
    if (IV.isArm(gr.it)) {
      const free = gr.it.type === 'gun' ? P.weapons.length < P.stats.weaponSlots : !P.melee || P.melee.id === (G.BARE_MELEE || 'fists');
      if (free) { if (gr.it.type === 'gun') G.game.takeGun(gr.it); else G.game.takeMelee(gr.it); }
      else {
        if (IV.stow(P, gr.it) > 0) { G.ui.toastSmall('🎒 インベントリに空きがない'); G.sfx.ui('deny'); return false; }
        const d = IV.def(gr.it); G.ui.toastSmall(`🎒 ${d.icon} ${d.name} をインベントリへ`);
      }
      IV.unground(gr); G.sfx.ui('select');
      return true;
    }
    const left = IV.stow(P, gr.it);
    if (left > 0) { G.ui.toastSmall('🎒 インベントリに空きがない'); G.sfx.ui('deny'); return false; }
    G.save.mark('items', gr.it.id);
    IV.unground(gr);
    const d = IV.def(gr.it); G.sfx.ui('select');
    G.ui.toastSmall(`${d.icon} ${d.name} を拾った`);
    return true;
  };
  // (the world changes: what still lies on the buyer's table goes back to its owner first. A new run's has been wiped by then, setupPlayer)
  IV.reset = function () { if (G.Pawn) G.Pawn.back(); IV.corpses = []; IV.ground = []; IV.openCont = null; LOOKS.clear(); };
  IV.tick = function (dt) {
    if (G.player.dead && G.InvUI && G.InvUI.isOpen()) G.InvUI.close(); for (const g of IV.ground) { g.tag.position.y = (g.top || 0.55) + Math.sin(G.game.time * 3 + g.pos.x) * 0.05; }
    tickLooks(dt);
  };

  // ---------------- how a chest looks: unopened · opened with things left · empty ----------------
  // new   : gold silhouette outline, pulsing gold ring + glow, the odd sparkle
  // loot  : steady cyan outline + ring, a floating "🎒 n" tag
  // empty : no outline / ring, model darkened and greyed, a faint "空" tag up close
  const LOOKS = new Map(); // chest interactable -> look
  const liveLooks = new Set(); // (tickLooks: the chests still there this frame, the set used again)
  const OL = {};
  function outlineMat(hex) {
    if (OL[hex]) return OL[hex];
    return (OL[hex] = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(hex) }, opacity: { value: 0.9 }, thick: { value: 0.0024 } },
      // push each vertex out along (mostly) its direction from the part's centre, in view space and scaled by depth,
      // so the shell is a constant few pixels thick and has no cracks at box corners
      vertexShader: 'uniform float thick; void main() { vec3 d = normalize(normal + normalize(position + vec3(1e-4)) * 1.5); vec4 mv = modelViewMatrix * vec4(position, 1.0); mv.xyz += normalize(normalMatrix * d) * thick * max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 color; uniform float opacity; void main() { gl_FragColor = vec4(color, opacity); }',
      side: THREE.BackSide, transparent: true, depthWrite: false,
    }));
  }
  const COL = { new: 0xffc040, loot: 0x48d8ff };
  // (a chest not yet opened is outlined finely, in a colour near its own: grey boards, oak, gilt, rusted iron)
  const KIND_COL = [0xc4b498, 0xcf9f62, 0xe6c078, 0xcc8460], colOf = (src, st) => (st === 'new' && KIND_COL[src.tier] ? KIND_COL[src.tier] : COL[st]);
  function stateOf(src) { return !src.opened ? 'new' : src.cont && src.cont.items.length ? 'loot' : 'empty'; }
  // the same pieces as that highlight (ring, glow, tag, outline shell), for the warm-up (warmup.js W.lateKit): their shaders are made
  // with the area's, not when the first foe falls
  IV.lookSample = function () {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.RingGeometry(0.85, 0.94, 36), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
    g.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: COL.new, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
    g.add(new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, opacity: 0 })));
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: 0x808080 }));
    body.add(new THREE.Mesh(body.geometry, outlineMat(COL.new))); body.add(new THREE.Mesh(body.geometry, outlineMat(COL.loot)));
    g.add(body);
    return g;
  };
  function makeLook(src) {
    const w = G.world, root = src.mesh;
    const g = new THREE.Group();
    const R = src.footR || 0.95;
    const ring = new THREE.Mesh(new THREE.RingGeometry(R, R + 0.035, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035; g.add(ring);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: COL.new, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(2.2, 1.3, 1); glow.position.y = 0.45; g.add(glow);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, opacity: 0 }));
    tag.position.y = 1.45; tag.visible = false; g.add(tag);
    w.group.add(g);
    // outline shells: one per mesh, sharing the mesh's geometry (skips sprites, effects and skinned meshes)
    const shells = [];
    root.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.userData.olShell) return;
      const m = o.material; if (!m || Array.isArray(m) || m.transparent || m.blending === THREE.AdditiveBlending) return;
      shells.push(o);
    });
    // (a thing that gives its own plain shapes for it - a chest: its box, its lid, its straps and lock, not each board and stud of them:
    // props.js P.chest olParts - is outlined round those)
    const olOn = src.olParts ? src.olParts.map(([par, geo]) => ({ par, geo })) : shells.map((o) => ({ par: o, geo: o.geometry }));
    const outl = olOn.map((q) => { const sh = new THREE.Mesh(q.geo, outlineMat(colOf(src, 'new'))); sh.userData.olShell = true; sh.castShadow = sh.receiveShadow = false; q.par.add(sh); return sh; });
    // per-instance materials so darkening one empty chest doesn't darken them all
    const mats = [], seen = new Map();
    for (const o of shells) { let c = seen.get(o.material); if (!c) { c = o.material.clone(); seen.set(o.material, c); mats.push(c); } o.material = c; }
    return { g, ring, glow, tag, outl, mats, state: null, n: -1, ph: Math.random() * 6 };
  }
  function setTag(L, text, color) {
    if (L.tagText === text) return;
    L.tagText = text;
    if (L.tag.material.map) L.tag.material.map.dispose();
    const tex = G.Tex.textTex(text, { size: 34, color });
    L.tag.material.map = tex; L.tag.material.needsUpdate = true;
    const asp = tex.image && tex.image.height ? tex.image.width / tex.image.height : 4;
    L.tag.scale.set(0.42 * asp, 0.42, 1);
  }
  function applyState(L, st) {
    L.state = st;
    for (const sh of L.outl) { sh.visible = st !== 'empty'; if (st !== 'empty') sh.material = outlineMat(colOf(L.src, st)); }
    L.ring.visible = st !== 'empty';
    if (st !== 'empty') { L.ring.material.color.setHex(colOf(L.src, st)); L.glow.material.color.setHex(colOf(L.src, st)); }
    L.glow.visible = st === 'new';
    // empty: dim and desaturate the model (remember the originals once); dark steel less than wood, or nothing of it is left to see
    const T = (L.src && L.src.tier) || 0, dk = T >= 3 ? 0.85 : T === 2 ? 0.42 : 0.32, gy = T >= 3 ? 0.35 : 0.7;
    for (const m of L.mats) {
      if (!m.userData.lk) m.userData.lk = { c: m.color.clone(), e: m.emissive ? m.emissive.clone() : null };
      const o = m.userData.lk;
      if (st === 'empty') {
        const l = o.c.r * 0.3 + o.c.g * 0.59 + o.c.b * 0.11;
        m.color.setRGB(U.lerp(o.c.r, l, gy) * dk, U.lerp(o.c.g, l, gy) * dk, U.lerp(o.c.b, l, gy) * dk);
        if (m.emissive) m.emissive.setRGB(0, 0, 0);
      } else { m.color.copy(o.c); if (m.emissive && o.e) m.emissive.copy(o.e); }
    }
    if (L.src) {
      if (L.src.halo) L.src.halo.visible = st !== 'empty';
      // the chest's warm glint light goes out once it's empty
      for (const ls of G.world.lightSources) if (ls.chest === L.src) ls.on = st !== 'empty';
    }
  }
  function tickLooks(dt) {
    const w = G.world, P = G.player; if (!w || !P) return;
    const t = G.game.time;
    const live = liveLooks; live.clear();
    for (const src of w.interactables) {
      if (src.type !== 'chest' || !src.mesh || src.removed) continue;
      live.add(src);
      let L = LOOKS.get(src);
      if (!L) { L = makeLook(src); L.src = src; LOOKS.set(src, L); }
      const st = stateOf(src);
      if (st !== L.state) applyState(L, st);
      L.g.position.set(src.pos.x, src.pos.y - 0.5, src.pos.z);
      const d = L.g.position.distanceTo(P.pos);
      const near = d < 26;
      for (const sh of L.outl) sh.visible = near && st !== 'empty';
      if (st === 'new') {
        const k = 0.5 + 0.5 * Math.sin(t * 3.2 + L.ph);
        L.ring.material.opacity = 0.13 + k * 0.2; L.ring.scale.setScalar(1 + k * 0.12);
        L.glow.material.opacity = 0.07 + k * 0.09;
        if (L.outl.length) L.outl[0].material.uniforms.opacity.value = 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(t * 3.2));
        if (d < 16 && Math.random() < dt * 1.4) G.fx.sparks(L.g.position.clone().add(V(U.rand(-0.4, 0.4), 0.5, U.rand(-0.4, 0.4))), V(0, 1, 0), 2, COL.new, 1.5);
        L.tag.visible = false;
      } else if (st === 'loot') {
        L.ring.material.opacity = 0.55; L.ring.scale.setScalar(1);
        if (L.outl.length) L.outl[0].material.uniforms.opacity.value = 0.85;
        const n = src.cont.items.length;
        setTag(L, `🎒 ${n}`, '#9fe4ff');
        L.tag.visible = d < 18; L.tag.material.opacity = 0.95;
        L.tag.position.y = (src.tagY || 1.8) + Math.sin(t * 2 + L.ph) * 0.05;
      } else {
        setTag(L, '空', '#8a8a8a');
        L.tag.visible = d < 7; L.tag.material.opacity = Math.max(0, Math.min(0.75, (7 - d) / 3));
        L.tag.position.y = src.tagY || 1.75;
      }
    }
    // forget chests that vanished
    for (const [src, L] of LOOKS) if (!live.has(src)) { L.g.parent && L.g.parent.remove(L.g); for (const sh of L.outl) sh.parent && sh.parent.remove(sh); if (L.tag.material.map) L.tag.material.map.dispose(); LOOKS.delete(src); }
  }
})();
