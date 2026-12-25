'use strict';
// 武器棚 (the rack): a small armoury let into the firing range's south wall, at the hall of descent (js/lobby.js LAYOUT.range.rack, its
// look js/lobby_look.js). What the codex holds - guns at any rarity they can be raised to, melee weapons, attachments and 属性コア, skills
// and ultimates (Lv1, nothing of a run's boons), the class's own 秘伝 one of each volume - is worn here to try it on the targets.
// Nothing of it leaves the hall: the kit in hand is then the rack's (L.loaned), so the class's kit kept for the run (hallkit.js) and the
// order of its keys (lobby.js noteOrder) are not written from it; the next kit dealt - the lift going down (a new run starts from
// Player.resetRun), the class changed at the bench, 初期装備に戻す - gives it back. The last set worn is kept for each class (save
// data.armory) to be put on again with one press; one that names what the codex no longer holds, or what no longer is, loses that part.
// The screen: one panel, four tabs (武器 / アタッチメント / スキル / 秘伝), the set worn along its top; drawn again in place (G.ui.screen).
(function () {
  const L = G.Lobby; if (!L) return;
  const AR = (G.Armory = {});
  const U = G.U, esc = U.esc;
  const P = () => G.player;
  const CL = () => G.Classes;
  const ORD = G.RARITY_ORDER, TOP = 'legendary'; // (the whetstone raises a weapon up to legendary: chisel.js; a mythic one stays as it is)
  const sfx = (k) => { if (G.sfx && G.sfx.ui) G.sfx.ui(k); };
  const R = (r) => (G.ui.R ? G.ui.R(r) : '#aaa');
  const rname = (r) => (G.RARITY[r] ? G.RARITY[r].name : '');

  // ---------------- what may be taken ----------------
  // met in the codex (codex.js CX.disc, as it says it), or a piece of the class's own kit (what the class starts with is held anyway)
  function kitIds(cls) {
    const s = new Set(), c = CL().of(cls);
    for (const id of [c.gun, c.melee, c.skill, c.ult].concat(Object.values(c.atts || {}))) if (id) s.add(id);
    if (G.Meta && G.Meta.kitOf) { try { const k = G.Meta.kitOf(cls); for (const id of [k.gun, k.melee, k.skill, k.ult].concat(Object.values(k.atts || {}))) if (id) s.add(id); } catch (e) { /* the class's own then */ } }
    return s;
  }
  const known = (kind, o, kit) => !!o && ((kit && kit.has(o.id)) || (G.codex && G.codex.disc ? G.codex.disc(kind, o) : false));
  // the rarities a weapon can be worn at here: its own and each above it, as the whetstone raises it (a mythic one only as it is)
  AR.rars = function (def) {
    const b = def && (def.base || def); if (!b) return [];
    const i = ORD.indexOf(b.rarity), t = ORD.indexOf(TOP);
    if (i < 0) return [b.rarity];
    return i >= t ? [b.rarity] : ORD.slice(i, t + 1);
  };
  const okRar = (def, r) => { const rs = AR.rars(def); return rs.indexOf(r) >= 0 ? r : rs[0]; };
  const MELEE = () => G.MELEE.filter((m) => !m.legacy);
  // why a part does not go on a weapon ('' when it does): the attachment's own rule (data_weapons.js G.attOk), in words
  AR.why = function (a, w) {
    if (!a || !w) return '装着不可';
    const d = w.def || w;
    if (d.kind === 'melee') return a.slot !== 'core' ? '近接武器には装着不可' : d.id === (G.BARE_MELEE || 'fists') ? '素手には装着不可' : (w.el || d.el) ? '属性を持つ武器には装着不可' : '';
    if (a.slot === 'core' && (w.el || d.el)) return '属性を持つ武器には装着不可';
    if (a.slot === 'mag' && G.heatGun && G.heatGun(d)) return 'マガジンのない武器';
    if (!a.compat(d)) return 'この武器には装着不可';
    return G.attOk(a, w) ? '' : 'この武器には装着不可';
  };

  // ---------------- a set: { g: [gun, gun] (each { id, rar, atts } or null), m: { id, rar, core }, s: [ultimate, skills...], p: [一の巻, 二の巻] } ----------------
  // (the parts by the id the codex knows them by, the starting kit's too: data_weapons.js G.kitAtt)
  const plain = (atts) => Object.fromEntries(Object.entries(atts || {}).filter((e) => e[1]).map(([sl, id]) => [sl, G.attBase(id)]));
  // the set in hand now
  AR.cur = function () {
    const Pl = P(), Wp = G.weapons, gs = Wp.gunSlots(), C = CL();
    const gun = (w) => (w ? { id: w.id, rar: (w.def && w.def.rarity) || null, atts: plain(w.atts) } : null);
    const m = Pl.melee ? { id: Pl.melee.id, rar: (Pl.melee.def && Pl.melee.def.rarity) || null, core: plain(Pl.melee.atts).core || null } : null;
    const pk = C.perksOf(Pl), tier = (t) => pk.find((id) => C.PERK[id].tier === t) || null;
    return { g: [gun(gs[0]), gun(gs[1])], m, s: Pl.skills.map((s) => (s ? s.id : null)), p: [tier(1), tier(2)] };
  };
  // a set made fit to be worn by the class: what the codex does not hold or what no longer is goes (silently), a rarity out of reach
  // becomes the weapon's own, a part that does not fit comes off, a skill twice is once, the ultimate's slot always has one
  AR.clean = function (d, cls) {
    d = d && typeof d === 'object' ? d : {};
    const C = CL(), c = C.of(cls), kit = kitIds(cls), Pl = P(), n = Pl && Pl.skills ? Pl.skills.length : 5;
    const atts = (o, w) => { const out = {}; for (const [sl, id] of Object.entries((o && typeof o === 'object' && o) || {})) { const a = G.ATT_BY_ID[id]; if (a && a.slot === sl && known('attachment', a, kit) && !AR.why(a, w)) out[sl] = id; } return out; };
    const g = [0, 1].map((i) => {
      const x = Array.isArray(d.g) ? d.g[i] : null, def = x && G.WEAPON_BY_ID[x.id];
      if (!def || !known('weapon', def, kit)) return null;
      const rar = okRar(def, x.rar), w = { def: G.armAt(def, rar) };
      return { id: def.id, rar, atts: atts(x.atts, w) };
    });
    if (g[0] && g[1] && g[0].id === g[1].id && JSON.stringify(g[0]) === JSON.stringify(g[1])) { /* two of one gun: allowed, as two found would be */ }
    let m = null;
    { const x = d.m, def = x && G.MELEE_BY_ID[x.id];
      if (def && !def.legacy && known('melee', def, kit)) { const rar = okRar(def, x.rar), a = x.core && G.ATT_BY_ID[x.core]; m = { id: def.id, rar, core: a && a.slot === 'core' && known('attachment', a, kit) && !AR.why(a, { def: G.armAt(def, rar) }) ? a.id : null }; }
      if (!m) { const def0 = G.MELEE_BY_ID[c.melee]; m = { id: c.melee, rar: def0 ? def0.rarity : null, core: null }; } }
    const s = new Array(n).fill(null), seen = new Set();
    for (let i = 0; i < n; i++) {
      const id = Array.isArray(d.s) ? d.s[i] : null, sk = id && G.SKILL_BY_ID[id];
      if (!sk || seen.has(id) || !!sk.ult !== (i === 0) || !known(sk.ult ? 'ult' : 'skill', sk, kit)) continue;
      s[i] = id; seen.add(id);
    }
    if (!s[0]) s[0] = c.ult;
    const p = [1, 2].map((t) => { const id = Array.isArray(d.p) ? d.p[t - 1] : null, pk = id && C.PERK[id]; return pk && pk.cls === c.id && pk.tier === t ? id : null; });
    return { g, m, s, p };
  };
  const sameGun = (w, x) => !!w && !!x && w.id === x.id && (w.def && w.def.rarity) === x.rar && JSON.stringify(Object.entries(plain(w.atts)).sort()) === JSON.stringify(Object.entries(x.atts || {}).sort());
  // the set put on (cleaned first) and kept as the class's last; the kit in hand is then the rack's
  AR.wear = function (d0) {
    if (!L.active) return null;
    const Pl = P(), Wp = G.weapons, A = G.abilities, C = CL();
    const d = AR.clean(d0, Pl.cls);
    // the guns: the same gun as before is kept as it is (its rounds, its reload); the one in hand stays the one on its key
    const was = Wp.curTok(), slots0 = Wp.gunSlots(), k = was === 'm' ? 'm' : slots0.indexOf(was);
    const pool = Pl.weapons.slice();
    const guns = d.g.map((x) => {
      if (!x) return null;
      const j = pool.findIndex((w) => sameGun(w, x)); if (j >= 0) return pool.splice(j, 1)[0];
      const w = Wp.make(x.id, x.rar); w.atts = Object.assign({}, x.atts); w.ver++; w.mag = Wp.stats(w).mag;
      return w;
    });
    const gunsChanged = guns.some((w, i) => w !== slots0[i]);
    Pl.weapons = guns.filter(Boolean);
    Pl.wOrder = [guns[0], guns[1], 'm'];
    // the melee weapon (and its core)
    let meleeChanged = false;
    { const m = d.m, cur = Pl.melee;
      if (!cur || cur.id !== m.id || (cur.def && cur.def.rarity) !== m.rar || (plain(cur.atts).core || null) !== m.core) {
        const mw = Wp.makeMelee(m.id, m.rar); if (m.core) mw.atts.core = m.core; mw.ver++;
        Pl.melee = mw; meleeChanged = true;
      } }
    if (k === 'm' || !Pl.weapons.length) Pl.meleeMode = true;
    else { const t = guns[k] || Pl.weapons[0]; Pl.wIdx = Math.max(0, Pl.weapons.indexOf(t)); }
    // the skills and the ultimate: a slot left as it was keeps its wait
    for (let i = 0; i < Pl.skills.length; i++) {
      const id = d.s[i] || null, cur = Pl.skills[i];
      if ((cur ? cur.id : null) === id) continue;
      if (i === 0 && A.clearUltAuras) A.clearUltAuras();
      Pl.skills[i] = id ? A.makeSlot(id) : null;
    }
    // 秘伝 (classes.js): the class's own, one of each volume, working as in a run
    const before = C.perksOf(Pl);
    Pl.perks = d.p.filter(Boolean);
    Pl._skm = null;
    Pl.recalc(); Pl.hp = Pl.stats.maxHp;
    if (Pl.perks.indexOf('heavy_2a') >= 0 && before.indexOf('heavy_2a') < 0) { const st = C.state(); st.shHp = C.shMax(); st.shBrokeT = 0; }
    L.loaned = true;
    Wp.dirty = true;
    if (gunsChanged || meleeChanged) { Wp.equip(true); Wp.hidden(false); }
    G.ui.refreshWeapon(); G.ui.refreshItems(); if (G.ui.buildAbilityRow) G.ui.buildAbilityRow();
    keep(Pl.cls, d);
    return d;
  };

  // ---------------- the last set of each class, kept with the save ----------------
  const store = () => { const s = G.save.data; let a = s.armory; if (!a || typeof a !== 'object' || Array.isArray(a)) a = s.armory = {}; if (!a.by || typeof a.by !== 'object' || Array.isArray(a.by)) a.by = {}; return a; };
  function keep(cls, d) { const a = store(); a.by[cls] = JSON.parse(JSON.stringify(d)); a.v = 1; G.save.write(); }
  // the set kept for the class, made fit (null: none)
  AR.saved = function (cls) { const a = G.save.data.armory, d = a && a.by && a.by[cls]; return d && typeof d === 'object' ? AR.clean(d, cls) : null; };
  AR.recall = function () { const d = AR.saved(P().cls); return d ? AR.wear(d) : null; };
  // the class's own kit again (as it is dealt in the hall: lobby.js kit, the one kept for the run)
  AR.reset = function () { if (L.active && L.redeal) L.redeal(); };

  // ---------------- the screen ----------------
  const TABS = [['weapon', '武器'], ['att', 'アタッチメント'], ['skill', 'スキル'], ['perk', '秘伝']];
  const ui = { tab: 'weapon', ws: 0, as: 0, sock: 'optic', ss: 1, kf: 'all', rf: 'all', srf: 'all', arf: 'all' };
  let back = null;
  // the rack's drawing (the hall's screens' manner: js/hallui.js): a board on the wall, two long guns on its pegs
  if (L.ICON) L.ICON.rack = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3.4" width="18" height="17.2" rx="1"/><path d="M5.2 9.4h11.2l2.2 1.1M5.2 9.4v2.4h3M10.2 10.6l.9 2"/><path d="M5.2 16h11.8l1.6 1M5.2 16v2.2h2.6M10.4 17.2l.7 1.8"/><circle cx="7" cy="7.2" r=".75" class="f"/><circle cx="17" cy="7.2" r=".75" class="f"/><circle cx="7" cy="13.8" r=".75" class="f"/><circle cx="17" cy="13.8" r=".75" class="f"/></svg>';

  const CSS = `
  .ar-wrap{width:min(1100px,96vw);height:min(860px,92vh);display:flex;flex-direction:column;overflow:hidden}
  .ar-wrap > h2.hs-h{margin-bottom:2px}
  .ar-wrap .hs-lead{margin:2px auto 8px}
  .ar-now{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:stretch;padding:8px 10px;margin:0 0 6px;background:rgba(8,7,5,.6);border:1px solid rgba(170,138,84,.24);border-radius:3px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.6)}
  .ar-grp{display:flex;align-items:center;gap:5px;min-width:0}
  .ar-grp > i{font-style:normal;font-size:11px;letter-spacing:.16em;color:#9d8f74;margin-right:2px;white-space:nowrap}
  .ar-sl{pointer-events:auto;cursor:pointer;display:flex;align-items:center;gap:6px;max-width:220px;min-height:34px;padding:3px 9px 3px 4px;font:inherit;color:var(--text);text-align:left;
    background:rgba(18,15,11,.8);border:1px solid rgba(170,138,84,.2);border-left:3px solid var(--rc,#6a5a40);border-radius:2px;transition:border-color .12s,background .12s}
  .ar-sl:hover{background:rgba(34,28,19,.92);border-color:rgba(201,164,92,.6)}
  .ar-sl.on{background:linear-gradient(90deg,rgba(201,164,92,.18),rgba(18,15,11,.85) 80%);border-color:rgba(201,164,92,.75);box-shadow:0 0 10px rgba(201,164,92,.12)}
  .ar-sl.none{opacity:.55}
  .ar-sl kbd{display:inline-grid;place-items:center;min-width:19px;height:19px;padding:0 3px;font:600 11px/1 var(--display);color:#cbb682;background:rgba(0,0,0,.5);border:1px solid rgba(170,138,84,.4);border-radius:2px}
  .ar-sl .ar-si{font-size:17px;line-height:1;flex:none}
  .ar-sl span{display:flex;flex-direction:column;min-width:0}
  .ar-sl b{font-size:12.5px;font-weight:700;color:#efdcae;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ar-sl small{font-size:10.5px;color:var(--rc,#a89a7e);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ar-state{margin-left:auto;align-self:center;font-size:11.5px;letter-spacing:.1em;color:#a89a7e;white-space:nowrap}
  .ar-state.lent{color:var(--gold2)}
  .ar-wrap .hs-tabs{margin:2px auto 6px;width:min(680px,100%)}
  .ar-bar{display:flex;flex-wrap:wrap;align-items:center;gap:5px 6px;margin:0 0 6px}
  .ar-bar > i{font-style:normal;font-size:11.5px;letter-spacing:.14em;color:#9d8f74;margin:0 2px 0 6px;white-space:nowrap}
  .ar-bar > i:first-child{margin-left:0}
  .ar-ch{pointer-events:auto;cursor:pointer;min-height:28px;padding:3px 10px;font:inherit;font-size:12.5px;color:#c8b994;background:rgba(14,12,9,.7);border:1px solid rgba(170,138,84,.22);border-radius:2px;white-space:nowrap;transition:color .12s,border-color .12s,background .12s}
  .ar-ch:hover{color:#f3e3bd;border-color:rgba(201,164,92,.6)}
  .ar-ch.on{color:#1b1307;background:linear-gradient(180deg,#e2c27c,#b38c40);border-color:#e7cf96}
  .ar-ch[disabled]{opacity:.32;cursor:default}
  .ar-ch.rr{border-left:3px solid var(--rc)}
  .ar-ch.rr.on{background:linear-gradient(180deg,color-mix(in srgb,var(--rc) 70%,#f0dcae),color-mix(in srgb,var(--rc) 70%,#3a2c18));color:#120d06}
  .ar-cnt{margin-left:auto;font-size:11.5px;color:#9d8f74;white-space:nowrap}
  .ar-list{flex:1 1 auto;min-height:0;overflow-y:auto;padding:9px 4px 6px 0;display:grid;grid-template-columns:repeat(auto-fill,minmax(196px,1fr));gap:6px;align-content:start;grid-auto-rows:max-content}
  .ar-list.big{grid-template-columns:repeat(auto-fill,minmax(280px,1fr))}
  .ar-c{pointer-events:auto;cursor:pointer;position:relative;height:auto;display:flex;gap:9px;align-items:flex-start;min-height:58px;padding:8px 10px 8px 8px;text-align:left;font:inherit;color:var(--text);
    background:rgba(10,8,6,.62);border:1px solid rgba(170,138,84,.18);border-left:3px solid var(--rc,#6a5a40);border-radius:2px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.55);transition:border-color .12s,background .12s}
  .ar-c:hover{border-color:rgba(201,164,92,.7);background:rgba(30,24,16,.86)}
  .ar-c.on{background:linear-gradient(90deg,color-mix(in srgb,var(--rc) 22%,rgba(10,8,6,.7)),rgba(10,8,6,.66) 75%);border-color:rgba(201,164,92,.8);box-shadow:inset 0 0 0 1px rgba(0,0,0,.55),0 0 12px rgba(201,164,92,.14)}
  .ar-c .ar-ci{font-size:22px;line-height:1.1;flex:none;width:26px;text-align:center;filter:drop-shadow(0 1px 1px #000)}
  .ar-c .ar-ct{display:flex;flex-direction:column;gap:2px;min-width:0}
  .ar-c b{font-size:13.5px;color:#f0dcae;letter-spacing:0}
  .ar-c small{font-size:11px;line-height:1.45;color:#b0a48c;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .ar-c .ar-r{font-size:10.5px;color:var(--rc);word-break:keep-all;overflow-wrap:anywhere}
  /* (the mark of what is held or worn hangs on the card's top edge, clear of the name) */
  .ar-c em{position:absolute;right:7px;top:-8px;font-style:normal;font-size:10.5px;line-height:1.35;letter-spacing:.12em;color:var(--gold2);background:#17120b;box-shadow:0 0 0 1px rgba(201,164,92,.7);padding:0 5px;border-radius:2px}
  .ar-c[disabled]{cursor:default}
  .ar-c.dim{opacity:.42}
  .ar-c.dim:hover,.ar-c.unk:hover{border-color:rgba(170,138,84,.18);background:rgba(10,8,6,.62)}
  .ar-c.unk{--rc:#3a332a}
  .ar-c.unk .ar-ci{color:#5a5044;font-family:var(--display)}
  .ar-c.unk b{color:#6a604f;letter-spacing:.2em}
  .ar-c.unk small{color:#5a5044}
  .ar-c.off .ar-ci{color:#8a7c64}
  .ar-pk{grid-column:1/-1;display:grid;grid-template-columns:120px repeat(3,minmax(0,1fr));gap:6px;align-items:stretch}
  .ar-pk > i{font-style:normal;align-self:center;font-size:14px;letter-spacing:.14em;color:#d8c28c}
  .ar-pk .ar-c{min-height:92px}
  .ar-pk .ar-c small{-webkit-line-clamp:4}
  .ar-note{grid-column:1/-1;font-size:12px;color:var(--dim);margin:2px 0 4px}
  .ar-wrap .mt-foot{margin-top:6px}
  .ar-wrap .mt-foot .btn[disabled]{opacity:.38;cursor:default}
  /* (a phone, where the screen scrolls as a whole: css/mobile.css) */
  `;
  { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }

  const KEYS = () => { const I = G.input; return (P().skills || []).map((s, i) => (I && I.skillKey ? I.skillKey(i) : '')); };
  const wkey = (n) => (window.G_MOBILE || !G.input ? String(n) : G.input.keyName('w' + n)); // (the weapons' keys as they are bound; a phone has none: the slot's number)
  const slotBtn = (a, on, key, o, sub, none) => `<button class="ar-sl${on ? ' on' : ''}${none ? ' none' : ''}" data-a="${a}" style="--rc:${o ? o.rc || R(o.rarity) : '#4a4034'}"><kbd>${esc(key)}</kbd><i class="ar-si">${o ? o.icon : '·'}</i><span><b>${o ? esc(o.name) : 'なし'}</b><small>${esc(sub || '')}</small></span></button>`;
  // the set along the top: each slot pressed opens its tab on it
  function nowHTML(d) {
    const Pl = P(), C = CL(), k = KEYS();
    const g = [0, 1].map((i) => { const x = d.g[i], def = x && G.armAt(G.WEAPON_BY_ID[x.id], x.rar); return slotBtn('go:w' + i, ui.tab !== 'skill' && ui.tab !== 'perk' && (ui.tab === 'weapon' ? ui.ws : ui.as) === i, wkey(i + 1), def, def ? rname(def.rarity) + (Object.keys(x.atts).length ? `・アタッチメント ${Object.keys(x.atts).length}` : '') : '', !def); }).join('');
    const md = d.m && G.armAt(G.MELEE_BY_ID[d.m.id], d.m.rar);
    const m = slotBtn('go:wm', ui.tab !== 'skill' && ui.tab !== 'perk' && (ui.tab === 'weapon' ? ui.ws : ui.as) === 'm', wkey(3), md, md ? rname(md.rarity) + (d.m.core ? '・' + G.ATT_BY_ID[d.m.core].name : '') : '');
    const s = d.s.map((id, i) => { const o = id && G.SKILL_BY_ID[id]; return slotBtn('go:s' + i, ui.tab === 'skill' && ui.ss === i, k[i] || '', o, i ? 'スキル' : 'アルティメット', !o); }).join('');
    const pk = [1, 2].map((t) => { const o = d.p[t - 1] && C.PERK[d.p[t - 1]]; return slotBtn('go:p' + t, ui.tab === 'perk', C.TIER[t - 1].slice(0, 1), o ? Object.assign({ rc: C.of(Pl.cls).col }, o) : null, '秘伝 ' + C.TIER[t - 1], !o); }).join('');
    return `<div class="ar-now"><div class="ar-grp"><i>武器</i>${g}${m}</div><div class="ar-grp"><i>技</i>${s}</div><div class="ar-grp"><i>秘伝</i>${pk}</div>
      <span class="ar-state${L.loaned ? ' lent' : ''}">${L.loaned ? '棚の装備' : 'クラスの初期装備'}</span></div>`;
  }
  // a card: o, what pressing it does (a), and how it is shown
  const card = (o, a, x) => {
    x = x || {};
    if (x.unk) return `<button class="ar-c unk" disabled><i class="ar-ci">？</i><span class="ar-ct"><b>？？？</b><small>図鑑に未登録</small></span></button>`;
    return `<button class="ar-c${x.on ? ' on' : ''}${x.why ? ' dim' : ''}" data-a="${a}"${x.why ? ' disabled' : ''} style="--rc:${x.rc || R(o.rarity)}"><i class="ar-ci">${o.icon}</i><span class="ar-ct"><b>${esc(o.name)}</b>${x.r === false ? '' : `<span class="ar-r">${esc(x.r || rname(o.rarity))}</span>`}${x.why || x.sub ? `<small>${esc(x.why || x.sub)}</small>` : ''}</span>${x.mark ? `<em>${esc(x.mark)}</em>` : ''}</button>`;
  };
  const chip = (a, t, on, o) => `<button class="ar-ch${on ? ' on' : ''}${o && o.rc ? ' rr' : ''}" data-a="${a}"${o && o.off ? ' disabled' : ''}${o && o.rc ? ` style="--rc:${o.rc}"` : ''}>${t}</button>`;
  const rarChips = (key, cur, list) => chip(key + ':all', '全て', cur === 'all') + list.map((r) => chip(key + ':' + r, rname(r), cur === r, { rc: R(r) })).join('');
  const tierOf = (o) => ORD.indexOf(o.rarity);
  const byRar = (a) => a.slice().sort((x, y) => tierOf(x) - tierOf(y));

  function weaponTab(d, kit) {
    const melee = ui.ws === 'm', cur = melee ? d.m : d.g[ui.ws], def = cur && (melee ? G.MELEE_BY_ID : G.WEAPON_BY_ID)[cur.id];
    const all = melee ? MELEE() : G.WEAPONS, kinds = [...new Set(all.map((o) => o.cat))];
    if (ui.kf !== 'all' && kinds.indexOf(ui.kf) < 0) ui.kf = 'all';
    const rars = [...new Set(all.map((o) => o.rarity))].sort((a, b) => ORD.indexOf(a) - ORD.indexOf(b));
    const list = byRar(all.filter((o) => (ui.kf === 'all' || o.cat === ui.kf) && (ui.rf === 'all' || o.rarity === ui.rf)));
    const nK = all.filter((o) => known(melee ? 'melee' : 'weapon', o, kit)).length;
    const where = (o) => { if (melee) return d.m && d.m.id === o.id ? '近接' : ''; const at = [0, 1].filter((i) => d.g[i] && d.g[i].id === o.id); return at.length ? `${at.map((i) => i + 1).join('・')}に持つ` : ''; };
    let h = `<div class="ar-bar"><i>入れる枠</i>${chip('ws:0', '1', ui.ws === 0)}${chip('ws:1', '2', ui.ws === 1)}${chip('ws:m', '近接', melee)}`;
    // (the rarity of the one in that slot: its own and each it can be raised to)
    if (def) h += `<i>所持武器のレアリティ</i>${AR.rars(def).map((r) => chip('wr:' + r, rname(r), cur.rar === r, { rc: R(r) })).join('')}`;
    if (!melee && cur) h += chip('wclr', '外す', false);
    h += `</div><div class="ar-bar"><i>種類</i>${chip('kf:all', '全て', ui.kf === 'all')}${kinds.map((k) => chip('kf:' + k, esc(k), ui.kf === k)).join('')}</div>`;
    h += `<div class="ar-bar"><i>レアリティ</i>${rarChips('rf', ui.rf, rars)}<span class="ar-cnt">図鑑 ${nK} / ${all.length}</span></div>`;
    h += `<div class="ar-list">${list.map((o) => (known(melee ? 'melee' : 'weapon', o, kit) ? card(o, 'wput:' + o.id, { on: !!cur && cur.id === o.id, r: `${rname(o.rarity)}・${o.cat}`, mark: where(o) }) : card(o, '', { unk: true }))).join('') || '<div class="ar-note">該当なし</div>'}</div>`;
    return h;
  }
  function attTab(d, kit) {
    const melee = ui.as === 'm', x = melee ? d.m : d.g[ui.as], def = x && (melee ? G.armAt(G.MELEE_BY_ID[x.id], x.rar) : G.armAt(G.WEAPON_BY_ID[x.id], x.rar)), w = def ? { def } : null;
    const socks = melee ? ['core'] : Object.keys(G.ATT_SLOTS);
    if (socks.indexOf(ui.sock) < 0) ui.sock = socks[0];
    const on = (sl) => (melee ? x && x.core : x && x.atts[sl]) || null;
    let h = `<div class="ar-bar"><i>装着する武器</i>${[0, 1].map((i) => { const g = d.g[i], o = g && G.WEAPON_BY_ID[g.id]; return chip('as:' + i, `${i + 1}：${o ? esc(o.name) : 'なし'}`, ui.as === i, { off: !o }); }).join('')}${chip('as:m', `近接：${d.m ? esc(G.MELEE_BY_ID[d.m.id].name) : 'なし'}`, melee)}</div>`;
    if (!w) return h + '<div class="ar-list"><div class="ar-note">この枠に武器なし</div></div>';
    h += `<div class="ar-bar"><i>場所</i>${socks.map((sl) => { const S = G.ATT_SLOTS[sl], a = on(sl) && G.ATT_BY_ID[on(sl)]; return chip('sock:' + sl, `${esc(S.name)}${a ? '・' + esc(a.name) : ''}`, ui.sock === sl); }).join('')}${on(ui.sock) ? chip('aoff', '外す', false) : ''}</div>`;
    const all = G.ATTACHMENTS.filter((a) => a.slot === ui.sock), rars = [...new Set(all.map((o) => o.rarity))].sort((a, b) => ORD.indexOf(a) - ORD.indexOf(b));
    if (ui.arf !== 'all' && rars.indexOf(ui.arf) < 0) ui.arf = 'all';
    const list = byRar(all.filter((o) => ui.arf === 'all' || o.rarity === ui.arf));
    h += `<div class="ar-bar"><i>レアリティ</i>${rarChips('arf', ui.arf, rars)}<span class="ar-cnt">図鑑 ${all.filter((o) => known('attachment', o, kit)).length} / ${all.length}</span></div>`;
    h += `<div class="ar-list">${list.map((a) => (known('attachment', a, kit) ? card(a, 'aput:' + a.id, { on: on(a.slot) === a.id, why: AR.why(a, w), sub: a.desc, mark: on(a.slot) === a.id ? '装着中' : '' }) : card(a, '', { unk: true }))).join('')}</div>`;
    return h;
  }
  function skillTab(d, kit) {
    const k = KEYS(), ult = ui.ss === 0, all = ult ? G.ULTS : G.SKILLS, kind = ult ? 'ult' : 'skill';
    const rars = [...new Set(all.map((o) => o.rarity))].sort((a, b) => ORD.indexOf(a) - ORD.indexOf(b));
    if (ui.srf !== 'all' && rars.indexOf(ui.srf) < 0) ui.srf = 'all';
    const list = byRar(all.filter((o) => ui.srf === 'all' || o.rarity === ui.srf));
    let h = `<div class="ar-bar"><i>枠</i>${d.s.map((id, i) => chip('ss:' + i, `${esc(k[i] || '')}：${id && G.SKILL_BY_ID[id] ? esc(G.SKILL_BY_ID[id].name) : 'なし'}`, ui.ss === i)).join('')}${!ult && d.s[ui.ss] ? chip('soff', '外す', false) : ''}</div>`;
    h += `<div class="ar-bar"><i>レアリティ</i>${rarChips('srf', ui.srf, rars)}<span class="ar-cnt">${ult ? 'アルティメット' : 'スキル'}　図鑑 ${all.filter((o) => known(kind, o, kit)).length} / ${all.length}　どれも Lv1</span></div>`;
    const at = (id) => d.s.indexOf(id);
    h += `<div class="ar-list big">${list.map((o) => (known(kind, o, kit) ? card(o, 'sput:' + o.id, { on: d.s[ui.ss] === o.id, sub: `${o.desc}`, mark: at(o.id) >= 0 ? (at(o.id) === ui.ss ? '装備中' : `${k[at(o.id)] || ''}に装備中`) : '' }) : card(o, '', { unk: true }))).join('')}</div>`;
    return h;
  }
  function perkTab(d) {
    const C = CL(), c = C.of(P().cls), pairs = C.PERKS[c.id] || [];
    let h = `<div class="ar-list"><div class="ar-note">${c.icon} ${esc(c.name)}の秘伝</div>`;
    pairs.forEach((pair, t) => {
      const cur = d.p[t];
      h += `<div class="ar-pk"><i>${C.TIER[t]}</i>${pair.map((pk) => card(pk, 'perk:' + pk.id, { rc: c.col, on: cur === pk.id, r: false, sub: pk.desc, mark: cur === pk.id ? '会得' : '' })).join('')}${card({ icon: '—', name: 'なし', rarity: 'common' }, 'pkoff:' + (t + 1), { on: !cur, r: false, sub: 'この巻の秘伝を持たない' })}</div>`;
    });
    return h + '</div>';
  }
  function html() {
    const d = AR.cur(), kit = kitIds(P().cls), sv = AR.saved(P().cls), same = sv && JSON.stringify(sv) === JSON.stringify(AR.clean(d, P().cls));
    const H = G.HallUI;
    const body = ui.tab === 'weapon' ? weaponTab(d, kit) : ui.tab === 'att' ? attTab(d, kit) : ui.tab === 'skill' ? skillTab(d, kit) : perkTab(d);
    return `<div class="panel mt-wrap hs-wrap ar-wrap">${H ? H.title('rack', '武器棚') : '<h2>武器棚</h2>'}
      ${nowHTML(d)}
      <div class="hs-tabs" role="tablist">${TABS.map(([id, t]) => `<button class="hs-tab${id === ui.tab ? ' on' : ''}" role="tab" data-a="tab:${id}">${t}</button>`).join('')}</div>
      ${body}
      <div class="mt-foot"><button class="btn" data-a="reset"${L.loaned ? '' : ' disabled'}>初期装備に戻す</button><button class="btn" data-a="recall"${sv && !same ? '' : ' disabled'}>前の組み合わせを呼び戻す</button>
        <span class="hs-sp"></span><button class="btn" id="ar-back" data-a="back" data-esc>↩ ${H ? H.leaveWord(back) : '閉じる'}</button></div></div>`;
  }
  function draw(top) {
    if (G.NuRack) return G.NuRack.draw(top); // (the PC's own: js/nuirack.js)
    if (top) G.ui._noKeep = true; // (another tab: its list from the top)
    const s = G.ui.screen(html(), 'dim mt-screen');
    s.onclick = onClick;
    return s;
  }
  const pull = () => { if (G.sfx.mech) G.sfx.mech('boltBack', 0, 0.9); else sfx('click'); };
  function onClick(e) {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled || !this.contains(b)) return;
    act(b.dataset.a);
  }
  // one press, by its name: 'wput:<id>', 'ss:2', 'reset'...
  function act(what) {
    const [a, v] = what.split(/:(.*)/s);
    const d = AR.cur(), num = (q) => (q === 'm' ? 'm' : +q);
    let wear = false, top = false;
    switch (a) {
      case 'back': sfx('back'); if (back) back(); return;
      case 'tab': if (ui.tab === v) return; ui.tab = v; top = true; sfx('click'); break;
      case 'go': { const k = v[0], q = v.slice(1); if (k === 'w') { if (ui.tab !== 'att') ui.tab = 'weapon'; if (ui.tab === 'weapon') ui.ws = num(q); else ui.as = num(q); } else if (k === 's') { ui.tab = 'skill'; ui.ss = +q; } else ui.tab = 'perk'; top = true; sfx('click'); break; }
      case 'ws': ui.ws = num(v); ui.as = ui.ws; sfx('click'); break;
      case 'as': ui.as = num(v); ui.ws = ui.as; sfx('click'); break;
      case 'kf': ui.kf = v; sfx('click'); break;
      case 'rf': ui.rf = v; sfx('click'); break;
      case 'arf': ui.arf = v; sfx('click'); break;
      case 'srf': ui.srf = v; sfx('click'); break;
      case 'sock': ui.sock = v; sfx('click'); break;
      case 'ss': ui.ss = +v; sfx('click'); break;
      case 'wput': {
        if (ui.ws === 'm') { const def = G.MELEE_BY_ID[v]; if (d.m && d.m.id === v) return; d.m = { id: v, rar: def.rarity, core: d.m ? d.m.core : null }; }
        else { const old = d.g[ui.ws], def = G.WEAPON_BY_ID[v]; if (old && old.id === v) return; d.g[ui.ws] = { id: v, rar: def.rarity, atts: old ? old.atts : {} }; } // (the parts that still fit come along: AR.clean)
        wear = true; break;
      }
      case 'wr': { const x = ui.ws === 'm' ? d.m : d.g[ui.ws]; if (!x || x.rar === v) return; x.rar = v; wear = true; break; }
      case 'wclr': if (ui.ws === 'm' || !d.g[ui.ws]) return; d.g[ui.ws] = null; wear = true; break;
      case 'aput': {
        if (ui.as === 'm') { if (!d.m) return; d.m.core = d.m.core === v ? null : v; }
        else { const x = d.g[ui.as]; if (!x) return; const sl = G.ATT_BY_ID[v].slot; if (x.atts[sl] === v) delete x.atts[sl]; else x.atts[sl] = v; }
        wear = true; break;
      }
      case 'aoff': if (ui.as === 'm') { if (d.m) d.m.core = null; } else if (d.g[ui.as]) delete d.g[ui.as].atts[ui.sock]; wear = true; break;
      case 'sput': {
        const i = ui.ss, j = d.s.indexOf(v);
        if (j === i) { if (i === 0) return; d.s[i] = null; } // (pressed again: off - not the ultimate's, which always has one)
        else { if (j > 0) d.s[j] = d.s[i]; d.s[i] = v; } // (one in another slot changes places with it)
        wear = true; break;
      }
      case 'soff': if (ui.ss === 0) return; d.s[ui.ss] = null; wear = true; break;
      case 'perk': { const pk = CL().PERK[v]; if (!pk) return; d.p[pk.tier - 1] = d.p[pk.tier - 1] === v ? null : v; wear = true; break; }
      case 'pkoff': d.p[+v - 1] = null; wear = true; break;
      case 'reset': AR.reset(); pull(); break;
      case 'recall': AR.recall(); pull(); break;
      default: return;
    }
    if (wear) { AR.wear(d); pull(); }
    draw(top);
  }
  // open the rack's screen (back: what its one button that leaves does - the hall's closing)
  AR.open = function (b) { back = b || back || L.closeUI; return draw(true); };
  AR.ui = ui; // (the tests')
  // (what the PC's own screen is drawn from: js/nuirack.js)
  AR.parts = { ui, KEYS, wkey, kitIds, known, MELEE, rname, byRar, act, get back() { return back; } };
})();
