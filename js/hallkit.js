'use strict';
// The kit you stand in at the hall of descent (js/lobby.js), kept for each class until it goes down with you.
// What is seen in the hall is what the run starts with: the armour with its enchantments, where everything lies in the bag and the pockets,
// the guns and the parts on them. Each class has one record (its own key in localStorage, so a second page of the same save never writes
// an old copy of it over a newer one: each change is made on what is stored at that moment, by its count of changes).
//   - dealt the first time a class is put on in the hall (none kept, or the last one gone down into a run), and kept from then on: a class
//     changed and changed back, the page loaded again, the title and back - the same pieces
//   - a row of the class's kit bought or chosen anew at the merit table (meta.js M.kitOf): that row alone is dealt again (the armour is
//     bought as a set: all five pieces); the rest stays as it lay
//   - a new run takes it (game.js GM.startRun): what was kept is put on over the kit dealt for the run, and the counts (throwables, medicine),
//     the rounds in the guns and the armour's wear are those of a fresh kit. The record is spent then, so back from that run (cleared, fallen,
//     given up, cut off) the class's kit is dealt anew. A run taken up again (continueRun) has its own things, and spends the record too
// Nothing of this is kept for a developer's run (no slot).
(function () {
  const HK = (G.HallKit = {});
  const KEY = 'abyss_hallkit_v1';
  const GM = () => G.game;
  const read = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
  const writeAll = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* storage unavailable: dealt anew next time */ } };
  HK.KEY = KEY;
  HK.read = read;
  // what this page holds: the count of changes of the record it dealt from, and the last copy of it written from here (each class)
  const held = {}, lastJ = {};

  // ---------------- what the kit is dealt from: one entry per row of the merit table that makes a different piece ----------------
  // a: the armour set, g: the gun and its parts (the mage's core is one), m: the melee weapon, i: the throwables and medicine given
  HK.sig = function (cls) {
    const M = G.Meta;
    if (!M || !M.kitOf) return { a: '', g: '', m: '', i: '' };
    const k = M.kitOf(cls);
    return { a: (k.armor || []).join(), g: JSON.stringify([k.gun, k.atts || {}].concat(k.gunRar ? [k.gunRar] : [])), m: String(k.melee || '') + (k.meleeRar ? ':' + k.meleeRar : ''), i: JSON.stringify([k.gren || null, 0]) }; // (the 0: where 最初の回復薬 stood, kept so a kit recorded before is still the same)
  };
  const sameSig = (a, b) => !!a && !!b && a.a === b.a && a.g === b.g && a.m === b.m && a.i === b.i;

  // ---------------- a copy of what is carried ----------------
  // (the rounds in the guns are left out: they are filled on the way down, and the copy is not written again for every shot in the range)
  function snapOf() {
    const s = GM().playerSnap();
    const weapons = (s.weapons || []).map((w) => { const o = Object.assign({}, w); delete o.mag; return o; });
    const inv = s.invGrid ? JSON.parse(JSON.stringify(s.invGrid)) : null;
    if (inv) for (const k of ['bag']) for (const o of inv[k] || []) if (o && o.g) delete o.g.mag;
    if (inv && inv.spec) for (const k in inv.spec) for (const o of inv.spec[k] || []) if (o && o.g) delete o.g.mag;
    return { weapons, wIdx: s.wIdx, wOrder: s.wOrder, melee: s.melee, grenadeSel: s.grenadeSel, isel: s.isel, inv };
  }
  HK.snapOf = snapOf;
  // the item counts over the pockets and the bag (throwables and the rest)
  const counts = (P) => { const I = G.Inv, a = I.counts(P, false), b = I.counts(P, true); for (const k in b) a[k] = (a[k] || 0) + b[k]; return a; };
  const mend = (it) => { delete it.dur; delete it.broken; };

  // The kit dealt is what there is: its guns, its parts, its melee weapon, its armour (by piece), its counts. The copy says where each of
  // them lies and, for a row unchanged, which piece it is (the armour's enchantments, by the same piece in the same slot). Anything in the
  // copy that is not of the kit dealt goes; anything of the kit the copy has no place for is put where the deal put it. The counts, the
  // rounds and the wear are the fresh kit's.
  function apply(P, rec, sg) {
    const I = G.Inv, Wp = G.weapons, s = rec.snap || {}, rs = rec.sig || {}, BARE = G.BARE_MELEE || 'fists';
    const F = { counts: counts(P), equip: Object.assign({}, P.equip), weapons: P.weapons.slice(), wIdx: P.wIdx, wOrder: P.wOrder, melee: P.melee };
    const keepG = rs.g === sg.g, keepM = rs.m === sg.m, keepA = rs.a === sg.a;
    // the kit's parts (on its guns and its melee weapon as dealt) and its guns: each placed once at most
    const pool = [];
    for (const w of F.weapons) for (const k in w.atts) if (w.atts[k]) pool.push(w.atts[k]);
    if (F.melee && F.melee.atts && F.melee.atts.core) pool.push(F.melee.atts.core);
    const take = (id) => { const i = pool.indexOf(id); if (i < 0) return false; pool.splice(i, 1); return true; };
    const gunsLeft = F.weapons.slice();
    const takeGun = (id) => { const i = gunsLeft.findIndex((w) => w.id === id); if (i < 0) return false; gunsLeft.splice(i, 1); return true; };
    const fitAtts = (atts, w) => { const o = {}; for (const [sl, a0] of Object.entries(atts || {})) { const a = G.kitAtt(G.attBase(a0)); if (G.ATT_BY_ID[a] && (!w || G.attOk(G.ATT_BY_ID[a], w)) && take(a)) o[sl] = a; } return o; }; // (the parts dealt are the kit's own kind; a copy from before that says the plain id)
    I.load(P, s.inv || {});
    P.partCoins = 0; P.retiredCoins = 0;
    // the armour: a kept piece stays only where it is the piece the deal gives for its slot
    const armLeft = {};
    for (const k in F.equip) if (F.equip[k]) armLeft[k] = F.equip[k].id;
    const armOk = (it) => { const d = G.ARMOR_BY_ID[it.id]; if (!keepA || !d || armLeft[d.slot] !== it.id) return false; delete armLeft[d.slot]; mend(it); return true; };
    for (const k in P.equip) if (P.equip[k] && !armOk(P.equip[k])) P.equip[k] = null;
    // the guns in hand, as they were set out
    const hand = [], at = {};
    if (keepG) (s.weapons || []).forEach((x, i) => {
      if (!x || !G.WEAPON_BY_ID[x.id] || !takeGun(x.id)) return;
      const w = Wp.make(x.id, x.rar); w.atts = fitAtts(x.atts, w);
      if (x.kit) w.kit = true; if (x.el) w.el = x.el; if (x.glg) w.glg = true;
      w.ver++; w.mag = Wp.stats(w).mag;
      at[i] = w; hand.push(w);
    });
    // the melee weapon in hand, or put away in the bag (fists in hand)
    let meleeIn = false;
    if (keepM && s.melee && F.melee && s.melee.id === F.melee.id && F.melee.id !== BARE) {
      P.melee = Wp.makeMelee(s.melee.id, s.melee.rar); if (s.melee.kit || F.melee.kit) P.melee.kit = true;
      const c0 = s.melee.atts && s.melee.atts.core, c = c0 && G.kitAtt(G.attBase(c0)); if (c && G.ATT_BY_ID[c] && G.attOk(G.ATT_BY_ID[c], P.melee) && take(c)) P.melee.atts.core = c;
      meleeIn = true;
    } else P.melee = Wp.makeMelee(BARE);
    // what lies in the pockets and the bag
    for (const c of I.pcs(P)) c.items = c.items.filter((it) => {
      if (it.type === 'item') return true;
      if (it.type === 'armor') return armOk(it);
      if (it.type === 'gun') { if (!keepG || !takeGun(it.id)) return false; const g = it.gun = Object.assign({}, it.gun); delete g.mag; delete g.dur; g.atts = fitAtts(g.atts, null); return true; }
      if (it.type === 'att') { it.id = G.kitAtt(G.attBase(it.id)); return keepG && take(it.id); }
      if (it.type === 'melee') {
        if (!keepM || meleeIn || !F.melee || it.id !== F.melee.id || it.id === BARE) return false;
        meleeIn = true; const g = it.gun = Object.assign({}, it.gun); delete g.dur; const c = g.atts && g.atts.core && G.kitAtt(G.attBase(g.atts.core)); if (c && take(c)) g.atts = { core: c }; else if (c) delete g.atts;
        return true;
      }
      return false;
    });
    if (!meleeIn) P.melee = F.melee;
    // a gun of the kit with no place in the copy: in hand as dealt (its parts those still unplaced), or in the bag when the hands are full
    const slots = (P.stats && P.stats.weaponSlots) || 2;
    for (const w of gunsLeft) {
      w.atts = fitAtts(w.atts, w); w.ver++; w.mag = Wp.stats(w).mag;
      if (hand.length < slots) hand.push(w); else I.stow(P, G.game.gunItem(w));
    }
    // a part of the kit with no place: on a gun in hand with its socket free, else in the bag
    for (const a of pool.slice()) {
      const d = G.ATT_BY_ID[a]; if (!d) continue;
      const w = hand.find((g) => G.attOk(d, g) && !g.atts[d.slot]);
      if (w) { w.atts[d.slot] = a; w.ver++; } else I.stow(P, I.make('att', a, 1));
      take(a);
    }
    P.weapons = hand;
    if (keepG && gunsLeft.length === 0) {
      P.wIdx = at[s.wIdx | 0] ? hand.indexOf(at[s.wIdx | 0]) : 0;
      P.wOrder = (s.wOrder || []).map((t) => (t === 'm' ? 'm' : t === null || t === undefined ? null : at[t] || null));
    } else { P.wIdx = Math.max(0, Math.min(F.wIdx | 0, hand.length - 1)); P.wOrder = (F.wOrder || []).filter((t) => t === 'm' || t === null || hand.includes(t)); }
    // a piece of the kit's armour with no place in the copy: the one dealt, worn (or in the bag when that slot is taken)
    for (const k in armLeft) { const it = F.equip[k]; if (!it) continue; if (!P.equip[k]) P.equip[k] = it; else I.stow(P, it); }
    // the counts of the kit dealt: more than it gives taken off (the bag's last first), less made up
    const have = counts(P);
    for (const id of new Set(Object.keys(have).concat(Object.keys(F.counts)))) {
      let d = (have[id] | 0) - (F.counts[id] | 0);
      if (d > 0) {
        for (const c of I.pcs(P).slice().reverse()) for (const it of c.items.slice().reverse()) {
          if (d <= 0) break;
          if (it.type !== 'item' || it.id !== id) continue;
          const t = Math.min(d, it.n); it.n -= t; d -= t;
          if (it.n <= 0) c.items.splice(c.items.indexOf(it), 1);
        }
      } else if (d < 0) I.stow(P, I.make('item', id, -d));
    }
    if (s.grenadeSel && counts(P)[s.grenadeSel] > 0) P.grenadeSel = s.grenadeSel;
    if (s.isel && typeof s.isel === 'object') P.isel = { c1: s.isel.c1 || null };
    for (const c of I.pcs(P)) I.changed(c);
    P.recalc(); P.hp = P.stats.maxHp;
    Wp.dirty = true;
  }
  HK.apply = apply;

  // a new record of the class: what P carries now, dealt from sg
  function put(cls, sg, P) {
    const all = read(), was = all[cls], rev = ((was && +was.rev) || 0) + 1, snap = snapOf();
    all[cls] = { rev, sig: sg, snap };
    writeAll(all);
    held[cls] = rev; lastJ[cls] = JSON.stringify(snap);
  }

  // ---------------- in the hall: the kit put on (lobby.js kit, right after it is dealt) ----------------
  HK.dress = function (P) {
    const cls = P.cls, rec = read()[cls], sg = HK.sig(cls);
    let ok = false;
    if (rec && !rec.gone && rec.snap) {
      try { apply(P, rec, sg); ok = true; } catch (e) { console.error('hall kit', e); P.resetRun(); if (G.Meta && G.Meta.kit) G.Meta.kit(P, { hall: true }); }
    }
    if (ok && sameSig(rec.sig, sg)) { held[cls] = rec.rev; lastJ[cls] = JSON.stringify(rec.snap); return; }
    put(cls, sg, P);
  };
  // what is carried in the hall, written when it has changed (lobby.js: every second and a half, before the class changes, on the way down,
  // as the page goes). A record changed meanwhile by another page of the same save is that page's: it is taken up here instead
  HK.keep = function () {
    const L = G.Lobby, P = G.player;
    if (!L || !L.active || !P || !P.bag || !GM() || !GM().playerSnap) return;
    if (L.loaned) return; // (what the rack lent is not the class's: js/armory.js. The record stays as the kit was dealt)
    const cls = P.cls; if (held[cls] === undefined) return;
    const j = JSON.stringify(snapOf());
    if (j === lastJ[cls]) return;
    const all = read(), rec = all[cls];
    if (!rec || rec.gone || rec.rev !== held[cls]) { if (L.redeal && !(G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen())) L.redeal(); return; }
    rec.rev++; rec.snap = JSON.parse(j);
    writeAll(all);
    held[cls] = rec.rev; lastJ[cls] = j;
  };
  // the record spent (a run begun or taken up with this class): the next time in the hall, the class's kit is dealt anew
  HK.spend = function (cls) {
    if (!cls) return;
    const all = read(), was = all[cls];
    all[cls] = { rev: ((was && +was.rev) || 0) + 1, gone: 1 };
    writeAll(all);
    delete held[cls]; delete lastJ[cls];
  };
  // ---------------- a new run (game.js GM.startRun, after Player.resetRun): the kept kit put on, the record spent ----------------
  HK.carry = function (P) {
    const cls = P.cls, rec = read()[cls];
    if (rec && !rec.gone && rec.snap) {
      try { apply(P, rec, HK.sig(cls)); } catch (e) { console.error('hall kit', e); P.resetRun(); }
    }
    HK.spend(cls);
  };

  // another page of the same save changed a record: the one in hand here is dealt again from it
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    const L = G.Lobby, P = G.player; if (!L || !L.active || !P) return;
    const rec = read()[P.cls];
    if (held[P.cls] !== undefined && (!rec || rec.rev !== held[P.cls]) && L.redeal && !(G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen())) L.redeal();
  });
  window.addEventListener('pagehide', () => { try { HK.keep(); } catch (e) { /* going anyway */ } });
  { const g = GM(), tt = g && g.toTitle; if (tt) g.toTitle = function () { try { HK.keep(); } catch (e) { console.error(e); } return tt.apply(this, arguments); }; }
})();
