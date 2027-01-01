'use strict';
// 手配書 (the merit table's row 'bounty', meta.js): at the start of a run three posters - an easy one, an ordinary one, a hard one - of which
// one is chosen (two at the second step). A poster asks for one thing done in this run and pays once: 800 coins, a boon of rare or better,
// one relic of three.
//
// What a run keeps (GM.run.bounty, numbers and words only: it is written into the save, and a player who comes back to a shared game brings
// it along with the rest of the run's own): { s: 'due' (still to be chosen) | 1, w: how many to choose, k: the draw's key, p: the three drawn,
// t: [{ id, n: how far, d: 1 done }], o: what is won and not handed over yet ('c' coins, 'b' a boon, 'r' a relic) }. null: not bought.
// GM.run._btyF: the fight of this area as it stands (below, fight()). Everything goes back with the run (a soul lantern's restart): what was
// counted and what was paid go back together, so nothing is paid twice.
//
// Whose deeds count: your own kills, chests, hits taken and kits. A great foe or a guardian felled counts for everyone in the fight: every
// page fells its own body of it (bosses.js kill).
(function () {
  const B = (G.Bounty = {});
  const U = G.U, esc = U.esc;
  const run_ = () => G.game && G.game.run;
  const on = () => !!(G.Meta && G.Meta.on());

  // ---------------- the posters ----------------
  // tier 0 easy, 1 ordinary, 2 hard: its name and what it pays
  B.TIERS = [
    { name: 'やさしい', o: 'c', pay: 'コイン800', icon: '🪙' },
    { name: 'ふつう', o: 'b', pay: 'レア以上の加護', icon: '🌟' },
    { name: '難しい', o: 'r', pay: '遺物', icon: '🏺' },
  ];
  B.COINS = 800;
  // n: how many it takes. text: the poster's; short: beside the count. note: a rule of the count that cannot be guessed.
  // ok(c): whether it can be done in the run ahead (c: B.ahead). max: the most of something within one fight, or its seconds
  B.LIST = [
    { id: 'head', tier: 0, icon: '🎯', n: 50, text: 'ヘッドショットで50体撃破', short: 'ヘッドショット', ok: (c) => c.gun && c.foes * B.SHARE >= 50 },
    { id: 'skill', tier: 0, icon: '✨', n: 40, text: 'スキル・アルティメットで40体撃破', short: 'スキル撃破', ok: (c) => c.skill && c.foes * B.SHARE >= 40 },
    { id: 'chest', tier: 0, icon: '📦', n: 10, text: '宝箱を10個開ける', short: '宝箱', ok: (c) => c.chests * 0.7 >= 10 },
    { id: 'elite', tier: 1, icon: '👑', n: 3, text: '強敵を3体撃破', short: '強敵', ok: (c) => c.fields >= 8 },
    { id: 'clean', tier: 1, icon: '🛡', n: 3, text: '被弾なしで3エリアをクリア', short: '被弾なし', note: '戦闘のあるエリア', ok: (c) => c.fields >= 5 },
    { id: 'fast', tier: 1, icon: '⏱', n: 1, max: 90, text: '守護者を90秒以内に撃破', short: '90秒以内', note: '門が閉まってから', ok: (c) => c.bosses >= 1 },
    { id: 'hits', tier: 2, icon: '🩸', n: 1, max: 3, text: '守護者を被弾3回以内で撃破', short: '被弾3回以内', note: '継続ダメージを除く', ok: (c) => c.bosses >= 1 },
    { id: 'nokit', tier: 2, icon: '🧰', n: 2, text: '救急キットを使わず守護者を2体撃破', short: '守護者', note: '守護者との戦闘中', ok: (c) => c.kits > 0 && c.bosses >= 2 },
    { id: 'rush', tier: 2, icon: '⏳', n: 1, max: 40, text: '1エリアを40秒以内にクリア', short: '40秒以内', note: '殲滅・狩猟のエリア', ok: (c) => c.fields >= 3 },
  ];
  B.BY = {}; for (const b of B.LIST) B.BY[b.id] = b;
  // no poster asks for more than this share of all the foes that would come if every gate led to a fight (of the chests, which only have to
  // be walked up to: 0.7)
  B.SHARE = 0.6;
  // skills and ultimates that fell nobody by themselves
  B.IDLE = new Set(['dash', 'blink', 'chrono', 'healaura', 'sk_shadow', 'sk_scale', 'berserk', 'barrier', 'cloak', 'overdrive', 'mark', 'ricostorm', 'haste', 'rewind', 'warcry', 'thornarmor', 'flight', 'sk_shieldrush',
    'ult_armory', 'ult_berserk', 'ult_mark', 'ult_shadow', 'ult_titan', 'ult_bastion', 'sk_sacrament', 'ult_miracle']);
  B.BLUNT = new Set(['gl', 'rocket', 'carbine', 'flame']); // (guns with no head to aim at: a blast, a flame)

  // what lies ahead of the player: ordinary areas, foes and chests in them (their share where several play), guardians before the last
  B.ahead = function () {
    const R = G.Run, P = G.player, GM = G.game, LG = G.levelgen || G.LevelGen;
    const pc = Math.max(1, G.Duel && G.Duel.players ? G.Duel.players().length : 1);
    const c = { fields: 0, foes: 0, chests: 0, bosses: 0, kits: (P && P.kits) || 0, gun: false, skill: false };
    const N = R.areas(), add = LG && LG.CHEST_DIFF ? LG.CHEST_DIFF[R.cur.id] ?? 0.25 : 0.25;
    for (let a = Math.max(1, GM.area | 0); a <= N; a++) {
      if (R.isBoss(a)) { if (!R.isLast(a)) { c.bosses++; c.chests++; } continue; } // (its own chest: game.js onBossDefeated)
      if (R.isPrep(a)) continue;
      c.fields++;
      c.foes += Math.min(GM.FOE_MAX || 18, R.cap(a) * 1.8) * GM.partyHp() / pc; // (GM.foeBudget: 1.8 average foes for each of the cap)
      c.chests += Math.min(3, 1 + (a - 1) / Math.max(1, N - 1) + add); // (levelgen.js chestCount: as many again for each player)
    }
    if (P) {
      c.gun = (P.weapons || []).some((w) => w && w.def && !B.BLUNT.has(w.def.arch));
      c.skill = (P.skills || []).some((s) => s && !B.IDLE.has(s.id));
    }
    return c;
  };
  // the draw: one of each tier, from those that can be done (none of a tier: no poster of it). k: the run's own key, so the same three
  // come up again after a reload
  B.draw = function (k, c) {
    const g = new G.RNG((k ^ U.hashStr('bounty')) >>> 0), out = [];
    for (let t = 0; t < B.TIERS.length; t++) {
      const L = B.LIST.filter((b) => b.tier === t && b.ok(c)), r = g.next();
      if (L.length) out.push(L[Math.min(L.length - 1, Math.floor(r * L.length))].id);
    }
    return out;
  };
  // a new run's (meta.js M.kit): n posters to choose. The key from the clock: each player of a shared game draws their own three
  B.fresh = (n) => (n > 0 ? { s: 'due', w: Math.min(2, n | 0), k: U.hashStr(Date.now() + ':' + performance.now() + ':' + ((G.player && G.player.cls) || '')) >>> 0, p: null, t: [], o: [] } : null);

  // ---------------- the count ----------------
  const open = (run, id) => { const b = run && run.bounty; if (!b || b.s !== 1) return null; for (const t of b.t) if (!t.d && (!id || t.id === id)) return t; return null; };
  // one small line: at the side (PC), among the notices (phone: the side list is not shown there) - the next one takes its place
  let line = null;
  function tell(text) {
    const E = G.ui && G.ui.el; if (!E) return;
    const m = document.documentElement.classList.contains('m'), host = m ? E.toasts : E.feed; if (!host) return;
    if (line) line.remove();
    if (m && host.children.length >= 2) { line = null; return; } // (never in the place of another notice)
    const d = (line = document.createElement('div')); if (m) d.className = 'toast small'; d.textContent = '📋 ' + text;
    host.appendChild(d);
    setTimeout(() => { d.remove(); if (line === d) line = null; }, 3000);
  }
  function done(run, t) {
    const L = B.BY[t.id], T = B.TIERS[L.tier];
    t.d = 1; t.n = L.n; run.bounty.o.push(T.o);
    G.ui.toast(`📋 手配書達成　${T.pay}`, 'good'); G.sfx.ui('rare');
  }
  B.add = function (id, n) {
    const run = run_(), t = open(run, id); if (!t || !(n > 0)) return;
    const L = B.BY[id];
    t.n = Math.min(L.n, (t.n | 0) + n);
    if (t.n >= L.n) done(run, t); else tell(`${L.short} ${t.n}/${L.n}`);
  };

  // ---------------- the fight of this area ----------------
  // { a: the area, r: seconds since its first foe stood up (-1: none yet), g: seconds since the gate shut behind you (-1: not yet),
  //   h: hits taken from the guardian, k: a kit used, e: 1 the guardian's fight is over, no: 1 come into it under way (nothing of it counts) }
  // Its name begins with _: written into the save, never sent. A guardian's fight taken up again begins before its gate (midsave.js), and so
  // does its count here
  function fight(run) {
    const a = G.game.area; let F = run._btyF;
    if (!F || F.a !== a) F = run._btyF = { a, r: -1, g: -1, h: 0, k: 0, e: 0, no: 0 };
    return F;
  }
  B.RUSH = new Set(['exterminate', 'hunt']); // (the areas without a time or a place of their own to hold)
  const rushing = (GM) => !!(GM.objective && B.RUSH.has(GM.objective.kind));
  const foes = () => { for (const e of G.enemies.list) if (e.alive && !e.ally && !e.ignoreCount && !e.custom && !e.isTarget && e.def && e.def.id !== 'mimic_gold') return true; return false; };
  let lastW = null, lastT = 0, hitT = -9;
  function step(run) {
    const GM = G.game, F = fight(run), t = GM.time || 0;
    if (G.world !== lastW) { lastW = G.world; lastT = t; hitT = -9; }
    const d = Math.max(0, t - lastT); lastT = t;
    if (GM.areaCleared) return F;
    if (GM.stage === 'boss') {
      if (!GM.bossEngaged) { F.g = -1; F.h = F.k = F.e = 0; }
      else if (F.g < 0) { F.g = 0; F.h = F.k = F.e = 0; } else if (!F.e) F.g += d;
    } else if (rushing(GM)) {
      if (F.r >= 0) F.r += d; else if (!(G.Arrival && G.Arrival.holding && G.Arrival.holding()) && foes()) F.r = 0;
    }
    return F;
  }
  // come into an area whose fight is under way (a shared game, js/coop/client.js): its times and its hits are not this player's to claim
  B.lateIn = function () { const run = run_(); if (run && run.bounty) fight(run).no = 1; };
  const inFight = (GM, F) => GM.stage === 'boss' && GM.bossEngaged && !GM.areaCleared && F.g >= 0 && !F.e;

  // a guardian or a great foe felled (each page fells its own: the same call for all who are there)
  function felled(b) {
    const GM = G.game, run = run_(); if (!open(run) || !on()) return;
    if (b.hu) { B.add('elite', 1); return; }
    const F = step(run); if (!inFight(GM, F)) return;
    const all = G.bosses.all(); if (!all.every((x) => x.dead)) return; // (several at once are one fight: over with the last of them)
    F.e = 1; if (F.no) return;
    if (F.g <= B.BY.fast.max) B.add('fast', 1);
    if (F.h <= B.BY.hits.max) B.add('hits', 1);
    if (!F.k) B.add('nokit', Math.max(1, all.length));
  }
  const kl0 = G.bosses.Boss.prototype.kill;
  G.bosses.Boss.prototype.kill = function () {
    const was = this.dead, r = kl0.apply(this, arguments);
    if (!was && this.dead) try { felled(this); } catch (e) { console.error(e); }
    return r;
  };

  // the boons' own events (data_buffs.js G.buffs.emit)
  const EV = {
    tick(run) {
      const b = run.bounty;
      if (b.s === 1 && b.o.includes('c')) { b.o.splice(b.o.indexOf('c'), 1); G.combat.coins(B.COINS, null, '手配書'); }
      if (open(run)) step(run);
    },
    onKill(run, c) {
      const e = c.e; if (!e || e.ally || e.lobbyDummy || c.src === 'clear') return;
      if (c.head) B.add('head', 1);
      if (open(run, 'skill') && String(G.RunLog.key(c.info || c, c.src)).startsWith('s:')) B.add('skill', 1);
    },
    onChest() { B.add('chest', 1); },
    // one blow is one hit: those less than half a second after the last (a beam's, a flurry's) are the same one
    onDamaged(run, c) {
      const t = open(run, 'hits'); if (!t || c.src === 'dot' || c.src === 'react' || (c.src === 'aoe' && !c.attacker)) return;
      const GM = G.game, F = step(run); if (!inFight(GM, F) || F.no) return;
      const now = GM.time, same = now - hitT < 0.55 && now >= hitT; hitT = now;
      if (same) return;
      F.h++; if (F.h <= B.BY.hits.max) tell(`被弾 ${F.h}/${B.BY.hits.max}`);
    },
    onAreaClear(run, c) {
      if (!open(run)) return;
      const GM = G.game, F = fight(run); if (F.no || GM.stage === 'trial') return;
      if (c && c.flawless) B.add('clean', 1);
      if (F.r >= 0 && rushing(GM)) { const t = F.r + Math.max(0, G.world === lastW ? GM.time - lastT : 0); if (t <= B.BY.rush.max) B.add('rush', 1); }
    },
  };
  const em0 = G.buffs.emit;
  G.buffs.emit = function (ev, c) {
    const r = em0.apply(this, arguments), f = EV[ev];
    if (f) { const run = run_(); if (run && run.bounty && on()) try { f(run, c); } catch (e) { console.error(e); } }
    return r;
  };
  // a kit used (flask.js G.Medkit): counted as it takes hold
  if (G.Medkit && G.Medkit.apply) {
    const ap0 = G.Medkit.apply;
    G.Medkit.apply = function () {
      const P = G.player, n0 = P.kits | 0, r = ap0.apply(this, arguments), run = run_();
      if ((P.kits | 0) < n0 && open(run, 'nokit')) { const F = step(run); if (inFight(G.game, F)) F.k = 1; }
      return r;
    };
  }

  // ---------------- the choice at the start ----------------
  // after the first boon and the 一の巻 (meta.js), in the lift chamber, whose veil holds the player in until it is made (arrival.js AR.holds)
  B.due = function () { const run = run_(); return !!(run && run.bounty && run.bounty.s === 'due') && on() && !!G.player; };
  const cardHTML = (id, i) => {
    const L = B.BY[id], T = B.TIERS[L.tier];
    return `<div class="bty-card t${L.tier}" data-i="${i}"><span class="bty-nail"></span><div class="bty-h">手配書</div><div class="bty-g">${T.name}</div>
      <div class="bty-pic">${L.icon}</div><div class="bty-c">${esc(L.text)}</div><div class="bty-n">${esc(L.note || '')}</div>
      <div class="bty-r"><small>報酬</small><b>${T.icon} ${T.pay}</b></div><span class="bty-seal">受領</span></div>`;
  };
  B.ask = function (run) {
    const GM = G.game, b = run.bounty;
    if (!Array.isArray(b.p)) b.p = B.draw(b.k, B.ahead());
    const ids = b.p.filter((id) => B.BY[id]), want = Math.min(b.w, ids.length);
    const take = (is) => { b.t = is.map((i) => ({ id: ids[i], n: 0, d: 0 })); b.o = []; b.s = 1; };
    if (!want) { take([]); return; }
    GM.state = 'buff'; G.input.exitLock();
    if (G.NuPick) { G.NuPick.bounty(run, ids, want, (l) => { if (GM.run !== run || b.s !== 'due') return; take(l); G.ui._buffKeys = null; G.ui._buffApi = null; GM.resume(); }); return; }
    const s = G.ui.screen(`<div class="bty-wrap"><div class="bs-title">BOUNTY</div><div class="bs-sub">手配書を${want}枚選べ　<span class="bs-keys">クリック：選択 ／ ホイール：切替 → Enter：決定</span></div><div class="bty-row">${ids.map(cardHTML).join('')}</div>${G.ui.goRow()}</div>`, 'live');
    // (go: a phone's button under the posters - ui.js UI.goBtn; what is pressed is sealed, one more than wanted takes the oldest one's place)
    const els = [...s.querySelectorAll('.bty-card')], got = [], go = s.querySelector('.pick-go');
    let shut = false, hl = go ? -1 : 0;
    const paint = () => { els.forEach((el, k) => { el.classList.toggle('hl', k === hl); el.classList.toggle('got', got.includes(k)); }); if (go) go.disabled = shut || got.length < want; };
    const pick = (i) => {
      if (shut || !ids[i]) return;
      const at = got.indexOf(i);
      if (at >= 0) { got.splice(at, 1); G.sfx.ui('click'); paint(); return; } // (chosen again: put back)
      got.push(i); if (go && got.length > want) got.shift();
      G.sfx.ui('select'); paint();
      if (!go && got.length >= want) end();
    };
    const end = () => {
      if (shut || got.length < want) return;
      shut = true; paint(); els.forEach((el, k) => { if (!got.includes(k)) el.classList.add('off'); });
      setTimeout(() => {
        if (GM.run !== run || b.s !== 'due') return;
        take(got.sort((x, y) => x - y));
        G.ui._buffKeys = null; G.ui._buffApi = null; GM.resume();
      }, 420);
    };
    const move = (d) => { if (shut) return; hl = hl < 0 ? (d > 0 ? 0 : ids.length - 1) : (hl + d + ids.length) % ids.length; paint(); G.sfx.ui('click'); };
    els.forEach((el, k) => { el.onclick = () => pick(k); if (!go) el.onmouseenter = () => { if (!shut) { hl = k; paint(); } }; });
    if (go) go.onclick = end;
    paint();
    G.ui._buffApi = { pick, move, confirm: () => pick(hl), reroll: () => {} };
    G.ui._buffKeys = (code) => { const m = /^(?:Digit|Numpad)([1-3])$/.exec(code); if (m) pick(+m[1] - 1); else if (code === 'ArrowLeft' || code === 'ArrowRight') move(code === 'ArrowLeft' ? -1 : 1); };
    for (let i = 0; i < ids.length; i++) setTimeout(() => G.sfx.ui('card'), 100 + i * 120);
  };

  // ---------------- what a poster pays, chosen out of the fight ----------------
  const paid = (run, o) => { const L = run.bounty.o, i = L.indexOf(o); if (i >= 0) L.splice(i, 1); againAt = performance.now() + 700; };
  B.RARE = (b) => G.RARITY[b.rarity].tier >= 2 && b.cat !== 'relic' && b.cat !== 'curse';
  // (the screens are the game's own; what is owed is struck off as the card is taken, so a screen gone without one comes up again)
  B.give = function (run, o) {
    const GM = G.game, P = G.player;
    if (o === 'b') { GM.offerBuffs(false, { own: true, title: 'BOUNTY', head: '手配書の報酬', sub: '手配書の報酬 — 1つを選べ', filter: B.RARE, onPicked: () => { if (GM.run === run) paid(run, 'b'); } }); return; }
    const g = new G.RNG((run.bounty.k ^ U.hashStr('relic')) >>> 0), L = GM.rollBuffs(3, false, (b) => b.cat === 'relic', null, () => g.next());
    if (!L.length) { paid(run, 'r'); G.combat.coins(B.COINS, null, '手配書'); return; } // (every relic there is held already)
    GM.state = 'buff'; G.input.exitLock();
    G.ui.buffSelect(L, { title: 'BOUNTY', head: '手配書の報酬', sub: '手配書の報酬 — 遺物を1つ選べ', reroll: null, onPick: (b) => {
      if (GM.run !== run) return;
      if (GM.relicCount() >= 3) { GM.relicSwap(b, { onDone: () => paid(run, 'r'), onCancel: () => paid(run, 'r'), cancelLabel: '受け取らない', onBack: () => { if (GM.run === run) B.give(run, 'r'); else GM.resume(); } }); return; }
      P.addBuff(b.id); paid(run, 'r'); G.ui.toast(`${b.icon} ${b.name} を入手`, 'good'); GM.resume();
    } });
  };
  // nothing of the fight, of a clear's own boon and stall, of a scroll or of another screen in the way
  function calm() {
    const GM = G.game, P = G.player, T = G.Tome, now = performance.now();
    return GM.state === 'playing' && !GM.bout && !GM.transitioning && !GM._warming && !P.dead && GM.areaCleared && GM.stage !== 'trial' && !(GM.stage === 'boss' && G.Run.isLast(GM.area)) &&
      !GM.rewardPending && !GM._boonUp && !(GM._boonDue > now) && !(GM._shopDue > now) && !(G.ui.bannerHold > now) && !G.ui.el.screens.firstChild && !(G.InvUI && G.InvUI.isOpen()) &&
      !(T && (T.reading || (T.mustPick && T.mustPick()))) && !(G.Classes && G.Classes._offering) && !foes();
  }
  const HOLD = 1600; // ms it has to be calm for
  let againAt = 0, calmAt = 0;
  const first = () => G.Meta.firstDue() || G.Meta.tomeDue(); // (what is chosen before the posters)
  const roomT = () => (G.Arrival && G.Arrival.mine() ? 1.5 : 4);
  setInterval(() => {
    const GM = G.game, run = run_(), b = run && run.bounty, P = G.player, now = performance.now();
    if (!b || !on() || !P || !G.world) { calmAt = 0; return; }
    if (b.s === 'due') {
      if (first() || GM.bout || GM.state !== 'playing' || GM.transitioning || GM._warming || P.dead || (GM.time || 0) < roomT() || now < againAt || now < (G.ui.bannerHold || 0)) return;
      if ((G.Tome && G.Tome.reading) || (G.Classes && G.Classes._offering) || G.ui.el.screens.firstChild || (G.InvUI && G.InvUI.isOpen())) return;
      againAt = now + 2500; B.ask(run); return;
    }
    const o = b.o.find((x) => x !== 'c');
    if (!o || !calm()) { calmAt = 0; return; }
    if (!calmAt) calmAt = Math.max(now, againAt) + HOLD;
    if (now < calmAt) return;
    calmAt = 0; againAt = now + 2500; B.give(run, o);
  }, 400);
  if (G.Arrival && G.Arrival.holds) G.Arrival.holds.push({ on: () => B.due(), say: '📋 手配書を選ぶと帳が開く', touch: () => { againAt = 0; } });
  if (G.ui && G.ui.waits) G.ui.waits.push(() => {
    const GM = G.game, now = performance.now();
    if (calmAt > now) return { key: 'bounty', label: '手配書の報酬まで', at: calmAt, total: HOLD };
    if (!B.due() || first() || GM.transitioning || GM._warming || (G.Tome && G.Tome.reading)) return null;
    const at = Math.max(now + Math.max(0, roomT() - (GM.time || 0)) * 1000, G.ui.bannerHold || 0, againAt);
    return at > now ? { key: 'bounty', label: '手配書の選択まで', at, total: Math.max(roomT() * 1000, at - now) } : null;
  });

  // ---------------- the status screen's rows (statusui.js): '' with no poster taken ----------------
  B.statusHTML = function () {
    const run = run_(), b = run && run.bounty; if (!b || b.s !== 1 || !b.t.length) return '';
    const wait = b.o.slice();
    return `<div class="bty-st">${b.t.filter((t) => B.BY[t.id]).map((t) => {
      const L = B.BY[t.id], T = B.TIERS[L.tier], i = t.d ? wait.indexOf(T.o) : -1; if (i >= 0) wait.splice(i, 1);
      return `<div class="bty-sr${t.d ? ' done' : ''}"><span class="bty-si">${L.icon}</span><span class="bty-sx"><b>${esc(L.text)}</b><small>${T.icon} ${T.pay}</small></span><em>${t.d ? (i >= 0 ? '受け取り待ち' : '達成') : `${t.n | 0}/${L.n}`}</em></div>`;
    }).join('')}</div>`;
  };
})();
