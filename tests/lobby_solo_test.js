'use strict';
// The hall of descent (js/lobby.js), played alone: the title stands in it and goes in without loading anything; the first time in, the
// guide's first goal is up and nothing is asked; the stations show their prompt and open their screens (and go back); what is drawn stops you, and nothing that is
// not (G.LobbyLook.solids against the colliders, the stations' plain footprints); the bench puts a class on at once (its kit in
// hand); the hall's rules (no damage, no throwable used up, every wait after a use one second at most, the guns running dry and reloading
// unless the range's 弾を減らさない is on, no record slot); the words of the merit table and the bench's second tab; the firing
// range (its numbers, the targets standing up again, statuses and reactions taken, no reward and no record, the levers); the hooks a shared
// game takes over (G.Lobby.hooks); the lift (counted while stood on, given up by stepping off, held by canDescend, then the run in the next
// free record, with the class put on); the run's shaders made while standing there; a record taken up at the stele; back after a death;
// and a page reloaded after a lost drawing context comes back into the hall, on the pause menu.
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9995;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    const J = async (expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    // (debug: the page cannot hold the pointer headless, and would pause at once)
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true; 1");
    // places in the hall: x, z from its centre (LAYOUT), the way to face
    await p.eval(`window.goTo = (x, z, yaw) => { const P = G.player, O = G.Lobby.LAYOUT.origin; P.pos.set(x + O.x, 0.001, z + O.z); P.vel.set(0, 0, 0); P.yaw = yaw || 0; P.pitch = -0.12; return 1; };
      window.play = () => { G.ui.clearScreen(); G.game.state = 'playing'; return 1; }; 1`);

    // ---- the title, and in
    const t0 = await J("window.__w0 = G.world; return { lobby: !!G.world.lobby, btn: [...document.querySelectorAll('.title-menu button')].map((b) => b.id).join() };");
    check(t0.lobby && t0.btn === 't-enter,t-settings,t-quit', 'the title stands in the hall of descent, with 入る / 設定 / ゲーム終了 ' + JSON.stringify(t0));
    await p.eval("document.getElementById('t-enter').click(); 1"); await sleep(500);
    const e1 = await J("return { act: G.Lobby.active, same: G.world === window.__w0, stage: G.game.stage, area: G.game.area, slot: G.game.slot, hud: document.body.classList.contains('in-lobby'), ask: document.querySelectorAll('#screens > *').length > 0, guide: G.Guide && G.Guide.state().step, runs: G.save.data.records.runs || 0, used: G.game.slotsUsed() };");
    check(e1.act && e1.same && e1.stage === 'lobby' && e1.area === 0 && e1.slot === null && e1.hud, 'in at once: the same world (nothing loaded), area 0, no record slot, coins and clock off the HUD ' + JSON.stringify(e1));
    check(!e1.ask && e1.guide === 'class', 'the first time in, nothing is asked: the guide\'s first goal is up ' + JSON.stringify([e1.ask, e1.guide]));
    await p.eval('play()'); await sleep(200);
    await p.eval("G.ui.clearScreen(); G.game.toTitle(); G.Lobby.enter(); 1"); await sleep(400);
    const e2 = await J("return { act: G.Lobby.active, ask: document.querySelectorAll('#screens > *').length > 0, runs: G.save.data.records.runs || 0, used: G.game.slotsUsed(), saved: !!G.game.loadRun(1) };");
    check(e2.act && !e2.ask, 'the second time in, nothing is asked either');
    check(e2.runs === e1.runs && e2.used === 0 && !e2.saved, 'standing in the hall counts no run and saves no record');
    // ---- the pause menu here
    const pz = await J("G.game.state = 'paused'; G.ui.pause(); const q = document.querySelector('#p-quit'); const t = document.getElementById('screens').textContent; play(); return { q: q && q.textContent, hall: /降下口/.test(t), area: /エリア 0/.test(t) };");
    check(/タイトルへ/.test(pz.q || '') && pz.hall && !pz.area, 'the pause menu: to the title, and the hall\'s name where the area\'s number is ' + JSON.stringify(pz));
    // its heading and every button: the row's line drawings, nothing else before the words
    await p.eval("G.game.state = 'paused'; G.ui.pause(); 1"); await sleep(100);
    const pzi = await J("const bs = [...document.querySelectorAll('#screens .panel .col .btn')]; const r = { n: bs.length, drawn: bs.filter((b) => b.firstElementChild && b.firstElementChild.classList.contains('nu-lamp') && b.firstElementChild === b.firstChild && !b.querySelector('.gx') && !/\\p{Extended_Pictographic}/u.test(b.textContent)).length, head: /ポーズ/.test((document.querySelector('#screens .nm-pause .nu-ttl') || {}).textContent), q: (document.querySelector('#p-quit') || {}).textContent }; play(); return r;");
    check(pzi.n >= 6 && pzi.drawn === pzi.n && pzi.head && pzi.q === 'タイトルへ', 'the pause menu: its heading, and before each button\'s words nothing but its lamp ' + JSON.stringify(pzi));

    // ---- the prompts
    const S = await J('return G.Lobby.LAYOUT.stations;');
    const near = { stele: [0, 3.2, 0], armory: [3.2, 0, Math.PI / 2], merit: [3.2, 0, Math.PI / 2], codex: [-3.2, 0, -Math.PI / 2], training: [0, -3.2, Math.PI], bell: [0, -3.2, Math.PI] };
    const promptAt = async (id) => { const s = S[id], n = near[id]; await p.eval(`play(); goTo(${s.x + n[0]}, ${s.z + n[1]}, ${n[2]})`); await p.frames(4); await sleep(150); return J('const el = G.ui.el.interact; return { on: !el.classList.contains("hidden"), t: el.textContent.replace(/\\s+/g, " ").slice(0, 80) };'); };
    for (const id of ['stele', 'armory', 'codex', 'training', 'bell']) { const r = await promptAt(id); check(r.on && r.t.includes(S[id].name), `in front of ${S[id].name}: its prompt ${JSON.stringify(r.t)}`); }
    const hasMeta = await p.eval('!!(G.Meta && G.Meta.openTable)');
    if (!hasMeta) {
      const r = await promptAt('merit'); check(!(r.on && r.t.includes(S.merit.name)), 'no table of merits to open (G.Meta.openTable): no prompt at its stand');
      await p.eval("window.__meta = G.Meta; G.Meta = Object.assign({}, G.Meta, { openTable: (back) => G.ui.choice('功績の表（試し）', '', [{ icon: '↩', label: '戻る', onPick: back }], back) }); 1");
      const r2 = await promptAt('merit'); check(r2.on && r2.t.includes(S.merit.name), 'with G.Meta.openTable there, the stand has its prompt');
      await p.eval("G.Lobby.open('merit'); 1"); await sleep(200);
      check(/功績の表（試し）/.test(await p.eval("document.getElementById('screens').textContent")), 'and E there opens it');
      await p.eval("document.querySelector('#c-cancel').click(); G.Meta = window.__meta; play()");
    }

    // ---- what stops you is what is drawn: every thing G.LobbyLook.solids() gives has its collider, and where the layout's plain
    // footprint of a station reaches past what is drawn, nothing stops you (no unseen box left of it)
    const fit = await J(`const L = G.Lobby.LAYOUT, O = L.origin, w = G.world, merit = !!(window.__meta || G.Meta || {}).openTable;
      const hit = (x, y, z) => w.query(x + O.x - 0.01, y - 0.01, z + O.z - 0.01, x + O.x + 0.01, y + 0.01, z + O.z + 0.01).some((c) => !c.trigger && !c.shotOnly && !c.enemyOnly && c.alive !== false);
      const sol = G.LobbyLook && G.LobbyLook.solids ? G.LobbyLook.solids(L) : [], miss = [], loose = [];
      for (const b of sol) { if (b[6] === 'merit' && !merit) continue; const y = (b[1] + b[4]) / 2; if (!hit((b[0] + b[3]) / 2, y, (b[2] + b[5]) / 2)) miss.push(b[6]); }
      const inSol = (x, z) => sol.some((b) => x > b[0] - 0.05 && x < b[3] + 0.05 && z > b[2] - 0.05 && z < b[5] + 0.05);
      for (const id in L.stations) { const s = L.stations[id]; if (id === 'training' || id === 'merit') continue;
        for (let a = -0.45; a <= 0.451; a += 0.15) for (let c = -0.45; c <= 0.451; c += 0.15) { const x = s.x + a * s.w * 2, z = s.z + c * s.d * 2; if (!inSol(x, z) && hit(x, 1.0, z)) loose.push(id + '@' + x.toFixed(1) + ',' + z.toFixed(1)); } }
      return { n: sol.length, miss, loose: loose.slice(0, 8), nl: loose.length };`);
    check(fit.n >= 30 && !fit.miss.length, `each thing drawn in the hall stops you (${fit.n} boxes) ` + JSON.stringify(fit.miss));
    check(!fit.nl, 'no unseen box where a station\'s plain footprint reaches past what is drawn ' + JSON.stringify(fit.loose));

    // ---- each station's screen, and back
    const open = async (id, sel, re, then) => {
      await p.eval(`play(); G.Lobby.open('${id}'); 1`); await sleep(400);
      if (then) { await p.eval(then); await sleep(300); }
      const r = await J(`return { st: G.game.state, n: document.querySelectorAll(${JSON.stringify(sel)}).length, t: document.getElementById('screens').textContent.replace(/\\s+/g, ' ').slice(0, 6000) };`);
      // (read in the same turn as the click: 400 ms on, a page that could not take the pointer back puts up its "click to resume" - game.js GM.resume)
      const back = await J("(document.querySelector('#cls-back, #cx-back, #c-cancel, #fr-back, #hs-back, #h-back, #ls-close') || { click() {} }).click(); const o = { st: G.game.state, empty: !document.querySelector('#screens .screen') }; play(); return o;");
      return { ok: r.st === 'modal' && r.n > 0 && re.test(r.t) && back.empty && back.st !== 'modal', r, back };
    };
    const os = [
      ['stele', '#screens .nd [data-d]', /難易度の碑[\s\S]*ノーマル[\s\S]*続きから[\s\S]*スロット1/],
      ['armory', '.nc-list .nu-row', /クラスの選択[\s\S]*クラスの強化[\s\S]*決定/],
      ['codex', '.nx-tab[data-t="rec"].on', /図鑑[\s\S]*挑戦回数/, "document.querySelector('.nx-tab[data-t=\"rec\"]').click(); 1"],
      ['training', '#screens .nz-tp', /手引き[\s\S]*移動[\s\S]*最初から/],
      ['bell', '#screens #fr-body', /フレンド[\s\S]*コード[\s\S]*参加の受け付け/],
    ];
    for (const [id, sel, re, then] of os) { const r = await open(id, sel, re, then); check(r.ok, `${S[id].name}: its screen opens, and goes back to the hall ` + (r.ok ? '' : JSON.stringify(r).slice(0, 500))); }
    check(await J("G.Lobby.open('stele'); const d = !document.querySelector('#screens [data-go]') && document.querySelectorAll('#screens .nd-rec.none').length === 3; document.querySelector('#ls-close').click(); play(); return d;"), 'the stele: no record to take up, its three slots empty');
    // the firing range's screen: the kinds and strengths as cards, the one chosen marked; a pick sets the targets; Esc leaves (one step)
    const rs = await J(`play(); G.Lobby.setRange({ kind: 'plain', power: 1 }); G.Lobby.open('range'); const o = { t: document.getElementById('screens').textContent, n: document.querySelectorAll('#screens :is(.nl-kind, .nl-pow, .nl-sw)').length, on: [...document.querySelectorAll('#screens :is(.nl-kind, .nl-pow).on')].map((e) => e.dataset.kind || e.dataset.pow).concat([...document.querySelectorAll('#screens .nl-sw')].map((e) => e.dataset.sw + (e.classList.contains('set') ? 1 : 0))).join() };
      document.querySelector('#screens [data-kind="armored"]').click(); o.kind = G.Lobby.range().kind; o.on2 = [...document.querySelectorAll('#screens :is(.nl-kind, .nl-pow).on')].map((e) => e.dataset.kind || e.dataset.pow).concat([...document.querySelectorAll('#screens .nl-sw')].map((e) => e.dataset.sw + (e.classList.contains('set') ? 1 : 0))).join();
      document.querySelector('#screens [data-pow="7"]').click(); o.pow = G.Lobby.range().power; o.shield = G.Lobby.dummies().every((d) => d.maxShield > 0);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })); o.st = G.game.state; o.gone = !document.querySelector('#screens .screen'); G.Lobby.setRange({ kind: 'plain', power: 1 }); play(); return o;`);
    check(/試し撃ちの場[\s\S]*的の種類[\s\S]*的の強さ[\s\S]*閉じる/.test(rs.t) && rs.n === 9 && rs.on === 'plain,1,inf0,nocd0', 'the firing range: its screen, three kinds, four strengths, 弾を減らさない and クールタイムなし on by default, the ones set marked ' + JSON.stringify([rs.n, rs.on]));
    check(rs.kind === 'armored' && rs.on2 === 'armored,1,inf0,nocd0' && rs.pow === 7 && rs.shield, 'a kind and a strength picked there set the targets ' + JSON.stringify(rs));
    check(rs.gone && rs.st !== 'modal', 'Esc closes it, back to the hall ' + JSON.stringify([rs.st, rs.gone]));
    // the bench's class screen: Esc is its 閉じる too
    const ce = await J(`play(); G.Lobby.open('armory'); const t = (document.querySelector('#cls-back') || {}).textContent; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })); const o = { t, gone: !document.querySelector('#screens .nc-page'), st: G.game.state }; play(); return o;`);
    check(/閉じる/.test(ce.t || '') && ce.gone && ce.st !== 'modal', 'the class screen: 閉じる, and Esc closes it ' + JSON.stringify(ce));
    // its second tab: a class's kit and branch, the class shown carried across both ways; the merit table from there, and Esc from it
    // leaves as the branch would have (out to the hall in one step, never back into the branch: js/meta.js M.openClass's 功績の台)
    const bt = await J(`play(); const esc = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })); G.Lobby.open('armory'); const o = {};
      document.querySelector('#screens .nc-list .nu-row[data-i="sniper"]').click(); document.querySelector('#screens [data-tab="hs-tree"]').click();
      o.tree = !!document.querySelector('#screens .nc-tree') && document.querySelector('#screens .nc-list .nu-row.on').dataset.i; o.tabOn = document.querySelector('#screens .nc-tabs .nu-tab.on').dataset.tab.slice(3);
      document.querySelector('#screens .nc-list .nu-row[data-i="blade"]').click(); document.querySelector('#screens [data-tab="hs-select"]').click(); o.sel = document.querySelector('#screens .nc-list .nu-row.on').dataset.i;
      document.querySelector('#screens [data-tab="hs-tree"]').click(); document.querySelector('#screens #mc-table').click(); o.table = !!document.querySelector('#screens #mt-back');
      esc(); o.backTree = !!document.querySelector('#screens .nc-tree'); o.gone = !document.querySelector('#screens .screen'); o.st = G.game.state; play(); return o;`);
    check(bt.tree === 'sniper' && bt.tabOn === 'tree' && bt.sel === 'blade' && bt.table && !bt.backTree && bt.gone && bt.st !== 'modal', "the bench's two tabs: the class carried across, Esc from the merit table out in one step " + JSON.stringify(bt));

    // ---- the levers, and the difficulty the targets follow
    const lv = await J(`const L = G.Lobby, o = {}; L.setRange({ kind: 'plain', power: 1 }); L.open('lever_kind'); o.kind = L.range().kind; o.shield = L.dummies().every((d) => d.maxShield > 0 && d.def.frontArmor > 0);
      L.open('lever_power'); o.power = L.range().power; o.hp7 = L.dummies().every((d) => d.maxHp === L.dummyHp(7)); o.hp1 = L.dummyHp(1);
      L.open('lever_kind'); o.kind2 = L.range().kind; o.weak = L.dummies().every((d) => d.hitW.length === 4 && !d.maxShield);
      L.setDiff({ id: 'hard', lv: 0 }); o.hard = L.dummies()[0].maxHp; o.diff = G.Run.cur.id; L.setDiff({ id: 'normal', lv: 0 }); o.norm = L.dummies()[0].maxHp;
      L.setRange({ kind: 'plain', power: 1 }); o.n = L.dummies().length; o.inList = L.dummies().every((d) => G.enemies.list.includes(d)); o.list = G.enemies.list.filter((e) => e.lobbyDummy).length; return o;`);
    check(lv.kind === 'armored' && lv.shield && lv.power === 7 && lv.hp7 && lv.kind2 === 'weak' && lv.weak, 'the levers: plain → armoured (front armour and a shield) → weak spot; power 1 → 7, the targets\' health that deep ' + JSON.stringify(lv));
    check(lv.diff === 'hard' && lv.hard > lv.norm && lv.n === 7 && lv.inList && lv.list === 7, 'the targets follow the difficulty set at the stele; seven of them (four standing, three moving), made again without piling up');

    // ---- the bench: a class put on at once
    await p.eval("window.__cls = []; G.Lobby.hooks.onClass = (id) => __cls.push(id); play(); G.Lobby.open('armory'); 1"); await sleep(400);
    await p.eval("document.querySelector('.nc-list .nu-row[data-i=\"mage\"]').click(); 1"); await sleep(150);
    const goTxt = await p.eval("document.querySelector('#cls-go').textContent");
    await p.eval("document.querySelector('#cls-go').click(); 1"); await sleep(300);
    const cl = await J("const P = G.player, c = G.Classes.BY.mage, ids = P.skills.filter(Boolean).map((s) => s.id); return { act: G.Lobby.active, cls: P.cls, last: G.Classes.last(), gun: P.weapons[0].id === c.gun, melee: P.melee.id === c.melee, sk: ids.includes(c.skill) && ids.includes(c.ult), hook: __cls.join(), hp: P.hp === P.stats.maxHp, run: G.game.run.cls };");
    check(/決定/.test(goTxt) && cl.act && cl.cls === 'mage' && cl.last === 'mage' && cl.gun && cl.melee && cl.sk && cl.hp && cl.run === 'mage', 'the bench: 決定 puts on the class there and then: its gun, melee weapon, skill and ultimate, full health, remembered ' + JSON.stringify(cl));
    check(cl.hook === 'mage', 'hooks.onClass hears the class');
    await p.eval('G.Lobby.hooks.onClass = null; play()');

    // ---- the rules of the hall
    await p.eval('G.Lobby.setRange({ nocd: true }); 1'); // (off as it ships)
    const ru = await J(`const P = G.player, C = G.combat, A = G.abilities; const h0 = P.hp; C.damagePlayer(60, { src: 'test' }); const h1 = P.hp;
      const g = Object.keys(P.grenades || {}).find((k) => P.grenades[k] > 0); const n0 = g ? P.grenades[g] : -1; if (g) A.grenSpend(g); const n1 = g ? P.grenades[g] : -1;
      const s = P.skills.find((x) => x && !A.isUlt(x)), u = P.skills.find((x) => x && A.isUlt(x));
      // each as its use sets it: the skill and the ultimate (A.consume), the grapple let go (Player.detachGrapple), the pile driver landed
      s.cd = 0; u.cd = 0; A.consume(s); A.consume(u); const full = [A.cdOf(s), A.cdOf(u), G.grappleCdOf(P.stats), P.pileCdMax()];
      P.grapple.state = 'attached'; P.detachGrapple(false); P.grapple.state = 'none'; P.pileCd = P.pileCdMax();
      G.Lobby.tick(0.016);
      return { h0, h1, g, n0, n1, inf: !!(P.devMods && P.devMods.infAmmo), full, s: s.cd, u: u.cd, gr: P.grappleCd, pile: P.pileCd, cap: G.Lobby.HALL_CD };`);
    check(ru.h1 === ru.h0, 'no damage taken in the hall ' + JSON.stringify([ru.h0, ru.h1]));
    check(!ru.inf && ru.n1 === ru.n0 && ru.n0 > 0, 'a throw leaves the count as it was; the guns are not endless by default ' + JSON.stringify([ru.g, ru.n0, ru.n1, ru.inf]));
    check(ru.cap === 1 && ru.full.every((x) => x > 1) && [ru.s, ru.u, ru.gr, ru.pile].every((x) => x > 0.9 && x <= 1), 'every wait after a use is one second at most: the skill, the ultimate, the grapple, the pile driver ' + JSON.stringify(ru));
    // the HUD's rings measure against the second (a wait half gone shows half), and count down to ready within it
    const hr = await J(`const P = G.player, A = G.abilities, U = G.ui, i = P.skills.findIndex((x) => x && !A.isUlt(x)), s = P.skills[i]; s.cd = 0.5; P.grappleCd = 0.5; U.update(0.016);
      const rd = (el) => ({ p: el.querySelector('.cd').style.getPropertyValue('--p'), t: el.querySelector('.cdt').textContent });
      return { sk: rd(U.abEls[i]), gr: rd(U.grEl), cap: G.Lobby.cdCap(30) };`);
    check(hr.cap === 1 && hr.sk.p === '50%' && hr.gr.p === '50%' && hr.sk.t === '1' && hr.gr.t === '1', 'the HUD measures the hall\'s waits against one second: half a second left shows half the ring and 1 (whole seconds, nuihud.js UI.cdText) ' + JSON.stringify(hr));
    await p.gameFor(1.2);
    const rr = await J(`const P = G.player, A = G.abilities; return { cd: P.skills.filter(Boolean).map((s) => s.cd), gr: P.grappleCd, pile: P.pileCd, ready: P.skills.filter(Boolean).every((s) => A.ready(s)) };`);
    check(rr.ready && rr.gr <= 0 && rr.pile <= 0, 'a second later all of them are ready again ' + JSON.stringify(rr));
    // a charge skill: one charge back a second
    const cg = await J(`const P = G.player, A = G.abilities; window.__sk2 = P.skills[2]; const d = A.makeSlot('dash'); P.skills[2] = d; A.update(0.001); const m = d.maxCharges;
      A.consume(d); A.consume(d); G.Lobby.tick(0.016); return { m, c: d.charges, cd: d.cd, full: A.cdOf(d) };`);
    await p.gameFor(1.15);
    const ch2 = await J(`const d = G.player.skills[2]; const o = { c: d.charges, cd: d.cd }; return o;`);
    check(cg.m === 2 && cg.c === 0 && cg.cd <= 1 && cg.full > 1 && ch2.c >= 1, 'a charge skill gets a charge back in a second ' + JSON.stringify([cg, ch2]));
    await p.gameFor(1.1);
    check(await p.eval('G.player.skills[2].charges === 2'), 'and the next one a second after that');
    await p.eval("G.player.skills[2] = window.__sk2; G.ui.buildAbilityRow && G.ui.buildAbilityRow(); for (const s of G.player.skills) if (s) s.cd = 0; G.Lobby.setRange({ nocd: false }); 1");
    // the guns: a shot takes a round, a reload fills the magazine, the HUD shows the count
    const am = await J(`const P = G.player, W = G.weapons; P.meleeMode = false; const w = P.weapon, s = W.stats(w); w.mag = s.mag; const m0 = w.mag;
      for (let i = 0; i < 8; i++) W.shoot(w, W.stats(w)); const m1 = w.mag; G.ui.update && G.ui.update(0.016); const hud = document.getElementById('ammo-mag').textContent;
      W.startReload(w, W.stats(w)); return { m0, m1, hud, rl: !!w.reloading, dur: w.reloadDur || 0 };`);
    check(am.m1 < am.m0 && am.hud === String(am.m1) && am.rl, 'in the hall a shot takes a round (the HUD counts it) and the gun reloads ' + JSON.stringify(am));
    await p.gameFor(Math.min(6, am.dur + 0.6));
    const am2 = await J(`const P = G.player, w = P.weapon; return { mag: w.mag, full: G.weapons.stats(w).mag, rl: !!w.reloading };`);
    check(!am2.rl && am2.mag === am2.full, 'the reload fills the magazine ' + JSON.stringify(am2));
    // the range's 弾を減らさない: its two cards, off at first; on, a shot takes nothing and the HUD shows ∞; off again, as before
    const inf = await J(`play(); G.Lobby.open('range'); const o = { t: document.getElementById('screens').textContent, sw: () => (document.querySelector('#screens .nl-sw[data-sw=inf]').classList.contains('set') ? '1' : '0') };
      o.on0 = o.sw(); document.querySelector('#screens [data-sw=inf]').click(); o.on1 = o.sw();
      const P = G.player, W = G.weapons, w = P.weapon; o.st = P.stats.infAmmo; const m0 = w.mag; for (let i = 0; i < 6; i++) W.shoot(w, W.stats(w)); o.same = w.mag === m0;
      G.ui.update && G.ui.update(0.016); o.hud = document.getElementById('ammo-mag').textContent; o.keep = G.Lobby.range().inf;
      document.querySelector('#screens [data-sw=inf]').click(); o.on2 = o.sw(); o.st2 = P.stats.infAmmo; for (let i = 0; i < 3; i++) W.shoot(w, W.stats(w)); o.less = w.mag < m0;
      G.ui.update && G.ui.update(0.016); o.hud2 = document.getElementById('ammo-mag').textContent; delete o.sw; document.querySelector('#hs-back').click(); play(); return o;`);
    check(/弾を減らさない/.test(inf.t) && inf.on0 === '0' && inf.on1 === '1', 'the firing range: 弾を減らさない, off at first, turned on there ' + JSON.stringify([inf.on0, inf.on1]));
    check(inf.st > 0 && inf.same && inf.hud === '∞' && inf.keep === true, 'on: a shot takes no round, the HUD shows ∞ ' + JSON.stringify(inf));
    check(inf.on2 === '0' && !(inf.st2 > 0) && inf.less && inf.hud2 !== '∞', 'off again: the rounds run down as before ' + JSON.stringify(inf));
    // what the merit table and the bench's second tab are called, and the line that says what they are for
    const mw = await J(`play(); const o = {}; G.Lobby.open('merit'); const t = document.getElementById('screens').textContent; o.table = /共通の強化[^]*クラスの強化/.test(t); o.lead = !t.includes('次の出発を強くする');
      o.how = t.includes('守護者撃破・クリアで功績を入手') === !(G.Meta.got() > 0);
      document.querySelector('#screens .nb-tabs [data-tab="cls"]').click(); document.querySelector('#screens .nc-list .nu-row[data-i="soldier"]').click(); o.head = (document.querySelector('#screens .nc-tree .nc-list .on b') || {}).textContent; o.all = (document.querySelector('#screens .nc-tree #mc-all') || {}).textContent; o.lead2 = !document.getElementById('screens').textContent.includes('次の出発を強くする');
      G.ui.clearScreen(); play(); G.Lobby.open('armory'); document.querySelector('#screens [data-tab="hs-tree"]').click(); o.tab = (document.querySelector('#screens .nc-tabs .nu-tab.on') || {}).textContent; o.lead3 = !document.getElementById('screens').textContent.includes('次の出発を強くする');
      const all = document.getElementById('screens').textContent; o.old = /育成|枝/.test(all + t); G.ui.clearScreen(); play();
      const card = G.Lobby.STATIONS.merit.info(); o.desc = card.desc; return o;`);
    check(mw.table && mw.lead && mw.how, 'the merit table: 共通の強化 and クラスの強化, no lead under the title (only, before any merit, how it comes) ' + JSON.stringify(mw));
    check(mw.head === '兵士' && /兵士の強化/.test(mw.all || '') && mw.lead2 && mw.tab === 'クラスの強化' && mw.lead3 && !mw.old, 'a class\'s screen: 兵士 chosen in the list, 兵士の強化 given back at the foot; the bench\'s second tab クラスの強化, no lead; no 育成 or 枝 left ' + JSON.stringify(mw));
    check(mw.desc === '次の出発を強化', 'the stand\'s card: 次の出発を強化 ' + JSON.stringify(mw.desc));

    // ---- the firing range
    const fr = await J(`const D = G.Lobby.dummies(), T = D[0], R = G.save.data.records, run = G.game.run, cx = JSON.stringify(G.save.data.codex).length;
      const k0 = [R.totalKills || 0, run.kills, run.coins, cx]; const hp0 = T.hp; G.combat.damageEnemy(T, 40, { src: 'bullet', el: null }); const hp1 = T.hp; T.update(0.016); const l1 = G.Lobby.dps(T);
      G.combat.damageEnemy(T, T.hp + T.shield + 500, { src: 'bullet', el: null }); T.update(0.016); const back = T.alive && !T.removed && T.hp === T.maxHp && T.fallT > 0; const l2 = G.Lobby.dps(T);
      const k1 = [R.totalKills || 0, run.kills, run.coins, JSON.stringify(G.save.data.codex).length]; return { hp0, hp1, l1, back, l2, k0, k1, drops: G.combat.pickups ? G.combat.pickups.length : 0 };`);
    check(fr.hp1 < fr.hp0 && fr.l1.sum > 0 && fr.l1.dps > 0, 'a hit on a target: its health down, its board counts it ' + JSON.stringify([fr.hp0, fr.hp1, fr.l1]));
    check(fr.back && fr.l2.sum > fr.l1.sum, 'a killing blow: it goes over and stands again with full health, the blow counted');
    check(JSON.stringify(fr.k0) === JSON.stringify(fr.k1), 'no kill, coin or codex mark from a target ' + JSON.stringify([fr.k0, fr.k1]));
    // what a kill sets off goes off on a target too: the class's own (突撃兵's gauge, 血の昂り), a boon's hook, the part's reload
    const ok = await J(`const P = G.player, C = G.Classes, T = G.Lobby.dummies()[0], c0 = P.cls, pk = P.perks, run = G.game.run, o = {}; P.cls = 'assault'; P.perks = ['assault_1b']; C.state().dash = 0; let n = 0; const em = G.buffs.emit;
      G.buffs.emit = function (k, a) { if (k === 'onKill') n++; return em.apply(this, arguments); }; const co = run.coins;
      try { G.combat.damageEnemy(T, T.hp + T.shield + 50, { src: 'bullet', weapon: P.weapons[0] }); o.n = n; o.dash = C.state().dash; o.rush = C.rushLeft(); T.update(0.016); o.up = T.alive; o.kills = run.kills; o.coins = run.coins - co; } finally { G.buffs.emit = em; P.cls = c0; P.perks = pk; } return o;`);
    check(ok.n === 1 && ok.dash >= 0.2 && ok.rush > 0 && ok.up && ok.coins === 0, 'a target felled sets off what a kill does (the gauge, 血の昂り, the hooks), pays nothing ' + JSON.stringify(ok));
    const st = await J(`const T = G.Lobby.dummies()[1]; G.combat.ignite(T, 3); window.__T = T; window.__h = T.hp; window.__cx = JSON.stringify(G.save.data.codex).length; return { burn: T.st.burn || 0 };`);
    await p.gameFor(1.5);
    const st2 = await J(`const T = __T, E = G.Elem; const ks = Object.keys(E.BY).filter((k) => E.BY[k].aura); let rx = null; for (const a of ks) for (const b of ks) if (a !== b && !rx) { E.setAura(T, null); E.give(T, a); rx = E.give(T, b); } return { hp: T.hp, h: __h, rx, alive: T.alive, cx: JSON.stringify(G.save.data.codex).length === __cx };`);
    check(st.burn > 0 && st2.hp < st2.h, 'a status takes on a target (burning, its health going down) ' + JSON.stringify([st, st2.h, st2.hp]));
    check(!!st2.rx && st2.alive && st2.cx, 'and an elemental reaction is set off on it (' + st2.rx + '), not marked in the codex');

    // ---- the hooks a shared game takes over
    const hk = await J(`const L = G.Lobby, H = L.hooks, o = {}; H.bell = () => { o.bell = 1; }; L.open('bell'); H.bell = null; o.scr = !!document.querySelector('#screens .screen');
      H.canSetDiff = () => false; const k0 = G.Run.key(); L.open('stele'); document.querySelector('#screens [data-d=hard]').click(); o.lock = !!document.querySelector('#screens :is(.ls-why, .nd-shut)') && G.Run.key() === k0; G.ui.clearScreen(); H.canSetDiff = null; play();
      H.onDiff = (d) => { o.diff = d.id; }; L.setDiff({ id: 'easy', lv: 0 }); L.setDiff({ id: 'normal', lv: 0 }); H.onDiff = null;
      H.descend = () => { o.desc = 1; }; L.descend(); o.going = L.liftState().going; H.descend = null; L.resetLift(); o.after = L.liftState().going; return o;`);
    check(hk.bell === 1 && !hk.scr, 'hooks.bell takes the bell over');
    check(hk.lock === true, 'hooks.canSetDiff false: the stele cannot change the difficulty');
    check(hk.diff === 'normal', 'hooks.onDiff hears the difficulty');
    check(hk.desc === 1 && hk.going === true && hk.after === false, 'hooks.descend takes the departure over; resetLift gives the lift back');

    // ---- the lift
    const lift = await J('return G.Lobby.LAYOUT.lift;');
    const onLift = `play(); goTo(${lift.x}, ${lift.z}, Math.PI); 1`;
    await p.eval(`window.__board = []; G.Lobby.hooks.onBoard = (on) => __board.push(on); G.Lobby.hooks.canDescend = () => '仲間を待っている'; ${onLift}`);
    await p.gameFor(2.6);
    const l1 = await J("return { st: G.game.stage, t: G.Lobby.liftState().t, on: G.Lobby.liftState().on, ring: /仲間を待っている/.test(document.body.textContent) };");
    check(l1.st === 'lobby' && l1.on && l1.t === 0 && l1.ring, 'hooks.canDescend holds the lift, its reason on the ring ' + JSON.stringify(l1));
    await p.eval('G.Lobby.hooks.canDescend = null; 1');
    await p.gameFor(1.0);
    const l2 = await J('return G.Lobby.liftState();');
    await p.eval('goTo(0, -8, Math.PI); 1'); await p.gameFor(0.3);
    const l3 = await J('return { s: G.Lobby.liftState(), st: G.game.stage, board: __board.join() };');
    check(l2.t > 0.5 && l2.t < 2 && !l3.s.on && l3.s.t === 0 && l3.st === 'lobby', 'stood on, the lift counts; stepping off gives it up ' + JSON.stringify([l2, l3.s]));
    check(/^true,false/.test(l3.board), 'hooks.onBoard hears getting on and off ' + l3.board);
    const warmed = await J('return G.Lobby.warmed();');
    check(warmed.length > 0, 'the first stretch\'s fields are being made ready while standing here ' + JSON.stringify(warmed));
    const runs0 = await p.eval('G.save.data.records.runs || 0');
    await p.eval(`G.Lobby.hooks.onBoard = null; ${onLift}`);
    await p.until("G.game.stage !== 'lobby' && !!G.world && !G.world.lobby && !!G.game.run && !G.game.run.lobby", 30000);
    await p.running(null, 90000); await p.eval('play()');
    const dn = await J("const P = G.player; return { st: G.game.stage, area: G.game.area, slot: G.game.slot, diff: G.game.run.diff && G.game.run.diff.id, cls: P.cls, gun: P.weapons[0].id === G.Classes.BY.mage.gun, inf: !!(P.devMods && P.devMods.infAmmo), act: G.Lobby.active, runs: G.save.data.records.runs || 0, hud: document.body.classList.contains('in-lobby'), dummies: G.enemies.list.filter((e) => e.lobbyDummy).length, fade: document.getElementById('fade').classList.contains('on') };");
    check(dn.st !== 'lobby' && dn.area === 1 && dn.slot === 1 && dn.diff === 'normal' && !dn.act, 'two seconds on the lift: down into area 1, the run in the first free record ' + JSON.stringify(dn));
    check(dn.cls === 'mage' && dn.gun && !dn.inf && dn.runs === runs0 + 1 && !dn.hud && !dn.dummies && !dn.fade, 'the run starts as the class put on, the hall\'s rules left behind, one run counted');
    // the hall's one second stays there: a skill and the grapple used in the run wait their whole time
    const rw = await J(`const P = G.player, A = G.abilities, s = P.skills.find((x) => x && !A.isUlt(x)); s.cd = 0; A.consume(s); P.grapple.state = 'attached'; P.detachGrapple(false); P.grapple.state = 'none'; G.Lobby.tick(0.016);
      return { s: s.cd, full: A.cdOf(s), gr: P.grappleCd, gfull: G.grappleCdOf(P.stats), cap: G.Lobby.cdCap(30) };`);
    check(rw.s === rw.full && rw.s > 1 && rw.gr === rw.gfull && rw.gr > 1 && rw.cap === 30, 'in the run the waits are whole again ' + JSON.stringify(rw));
    await p.eval('for (const s of G.player.skills) if (s) s.cd = 0; G.player.grappleCd = 0; 1');

    // ---- back, and the record taken up at the stele
    await p.eval('G.game.saveRun(G.game.area, G.game.stage); G.game.toLobby(); 1'); await sleep(500);
    const bk = await J("return { act: G.Lobby.active, cls: G.player.cls, slot: G.game.slot, saved: !!G.game.loadRun(1) };");
    check(bk.act && bk.cls === 'mage' && bk.slot === null && bk.saved, 'back in the hall, the record kept ' + JSON.stringify(bk));
    await p.eval("play(); G.Lobby.open('stele'); 1"); await sleep(300);
    const ct = await J("const g = document.querySelectorAll('#screens [data-go]'); return { n: g.length, t: g[0] ? (g[0].closest('.nd-rec') || g[0]).textContent : '' };");
    check(ct.n === 1 && /スロット1/.test(ct.t), 'the stele: one record to take up ' + JSON.stringify(ct));
    await p.eval("document.querySelector('#screens [data-go=\"1\"]').click(); 1");
    await p.until("!G.Lobby.active && !!G.game.run && !G.game.run.lobby && !G.world.lobby", 30000);
    await p.running(null, 90000); await p.eval('play()');
    const cn = await J("return { area: G.game.area, slot: G.game.slot, cls: G.player.cls };");
    check(cn.area === 1 && cn.slot === 1 && cn.cls === 'mage', 'the record picked: the run goes on from it ' + JSON.stringify(cn));

    // ---- a death, and back
    await p.eval("window.__ret = 0; G.Lobby.hooks.onReturn = () => { __ret++; return false; }; G.Lobby.hooks.onEnter = () => { window.__ent = (window.__ent || 0) + 1; }; G.player.revives = 0; G.game.lastCause = 'テスト'; G.game.playerDied(); 1");
    await p.until("!!document.querySelector('#d-title')", 20000);
    const dt = await J("return [document.querySelector('#d-title').textContent, document.querySelector('#d-retry').textContent];");
    await p.eval("document.querySelector('#d-title').click(); 1"); await sleep(600);
    const db = await J("return { act: G.Lobby.active, st: G.game.state, ret: __ret, ent: window.__ent || 0, saved: !!G.game.loadRun(1), cls: G.player.cls, hp: G.player.hp === G.player.stats.maxHp };");
    check(/降下口へ戻る/.test(dt[0]) && /同じ条件でもう一度/.test(dt[1]), 'the death screen: 降下口へ戻る, 同じ条件でもう一度 ' + JSON.stringify(dt));
    check(db.act && db.st === 'playing' && db.cls === 'mage' && db.hp && !db.saved, 'after a death, back standing in the hall (the record gone, the class kept) ' + JSON.stringify(db));
    check(db.ret === 1 && db.ent === 1, 'hooks.onReturn and hooks.onEnter are heard on the way back');
    await p.eval('G.Lobby.hooks.onReturn = null; G.Lobby.hooks.onEnter = null; play()');

    // ---- the drawing context lost in the hall: the page reloads into it, on the pause menu
    await p.eval("play(); window.__lc = G.renderer.getContext().getExtension('WEBGL_lose_context'); __lc.loseContext(); 1");
    await p.until("!window.__lc && window.G && G.Lobby && G.Lobby.active && G.game.state === 'paused'", 90000).then(() => true, () => false).then(async (ok) => {
      const q = ok ? await p.eval("(document.querySelector('#p-quit') || {}).textContent || ''") : '';
      check(ok && /タイトルへ/.test(q), 'a lost drawing context: the page reloads back into the hall, on its pause menu');
    });

    const errs = p.errs.filter((e) => !/WebGL|CONTEXT_LOST|context lost|favicon/i.test(e));
    check(!errs.length, 'no errors ' + errs.slice(0, 3).join(' | ').slice(0, 600));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nLOBBY SOLO TEST FAILED (${fails.length})` : '\nLOBBY SOLO TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
