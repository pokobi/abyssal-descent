'use strict';
// Debug mode: type "dev" + Enter in the codex search. F9 (or the pause menu) opens the panel during a run.
// Everything a playtest needs: run / area / boss jumps, stats, coins, weapons, skills, boons, items, spawns, anomalies, cheats.
(function () {
  const D = (G.Dev = {});
  const U = G.U;
  const V = G.U.V;
  const esc = U.esc;
  let GM, P, I, panel = null, tab = 'run', back = null, query = {}, aim = null;
  const scrollMem = {}; // tab -> { body, lists: [...] }
  const saveScroll = () => {
    const b = panel && panel.querySelector('.dv-body'); if (!b || !panel.dataset.tab) return;
    scrollMem[panel.dataset.tab] = { body: b.scrollTop, lists: [...b.querySelectorAll('.dv-list')].map((l) => l.scrollTop) };
  };
  const S = () => G.save.data.settings;

  // dev mode lasts only until the next new game: it is never saved, and has to be switched on again from the codex
  let live = false;
  D.keep = false;
  D.on = () => live;
  const stripSave = () => { if (GM && GM.run) { GM.run.dev = true; if (GM.slot) { GM.clearRun(); GM.slot = null; } } };
  D.enable = function () { live = true; document.body.classList.add('dev-on'); stripSave(); G.sfx.ui('rare'); };
  D.disable = function () { live = false; document.body.classList.remove('dev-on'); if (blueSet) { G.Run.blueForce = null; blueSet = false; } };

  // ---- playtest field: the place every area is built in while dev mode is on ----
  // The choice is kept on its own key (not in the save), so it outlives a reload; it only acts while dev mode is on again.
  // field: '' = the run's own draw, else a field id (R.FIELD_NAME). blue: null = the segment decides, true / false = the deep blue look forced.
  const PICK_KEY = 'abyss_dev_field_v1';
  D.pick = { field: '', blue: null };
  try { const d = JSON.parse(localStorage.getItem(PICK_KEY) || 'null'); if (d && typeof d === 'object') { D.pick.field = typeof d.field === 'string' ? d.field : ''; D.pick.blue = d.blue === true || d.blue === false ? d.blue : null; } } catch (e) { /* storage unavailable */ }
  const savePick = () => { try { localStorage.setItem(PICK_KEY, JSON.stringify(D.pick)); } catch (e) { /* storage unavailable */ } };
  // a shared game's guest builds the host's fields (they come with every area): the networking layer replaces this to say so
  D.follow = () => false;
  let blueSet = false;
  // Called right before an area is built. Only the place changes: each segment keeps its depth, foes and guardians (R.segBase).
  // The run's own draw is kept aside (run.drawnFields) and put back once the choice is "auto" again or dev mode is off.
  D.applyPick = function () {
    const R = G.Run, run = GM && GM.run;
    if (D.follow()) return;
    const on = D.on(), f = on ? D.pick.field : '';
    if (run && Array.isArray(run.fields)) {
      if (f && R.FIELD_NAME[f] && R.isField(f)) { if (!run.drawnFields) run.drawnFields = run.fields.slice(); run.fields = run.fields.map(() => f); }
      else if (run.drawnFields) { run.fields = run.drawnFields.slice(); delete run.drawnFields; }
    }
    if (on && D.pick.blue != null) { R.blueForce = D.pick.blue; blueSet = true; } else if (blueSet) { R.blueForce = null; blueSet = false; }
  };
  D.init = function () {
    GM = G.game; P = G.player; I = G.input;
    if (S().devMode) { S().devMode = false; G.save.write(); }
    // cheats are read by the game loop / combat (see the hooks at the bottom)
    GM.dev = { god: false, oneHit: false, noCd: false, freeze: false, speed: 1 };
    // the playtest field takes hold as each area is entered (a field this game went into while one is picked is not noted for the next game's draw)
    const ea = GM.enterArea;
    GM.enterArea = function (n, kind) {
      const picked = D.on() && !!D.pick.field && !D.follow(), L = G.save.data.lastFields, keepL = picked ? (Array.isArray(L) ? L.slice() : []) : null;
      D.applyPick();
      try { return ea.apply(this, arguments); } finally {
        const now = G.save.data.lastFields;
        if (keepL && Array.isArray(now) && now.length !== keepL.length) { G.save.data.lastFields = keepL; G.save.write(); }
      }
    };
    const badge = document.createElement('div'); badge.id = 'dev-badge'; badge.innerHTML = 'DEV <small>F9</small>'; document.body.appendChild(badge);
    const info = document.createElement('div'); info.id = 'dev-info'; document.body.appendChild(info);
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'F9' || !D.on()) return;
      e.preventDefault();
      if (panel) D.close(); else if (GM.run && (GM.state === 'playing' || GM.state === 'paused' || GM.state === 'buff' || (D.versus && D.versus.rest()))) D.open(GM.state === 'paused' ? () => G.ui.pause() : null);
    }, true);
    // a live readout while dev mode is on
    setInterval(() => {
      if (!D.on() || !GM.run || !P.pos) { info.textContent = ''; return; }
      const cheats = Object.entries({ 無敵: GM.dev.god, 一撃: GM.dev.oneHit, クールタイム無: GM.dev.noCd, 敵停止: GM.dev.freeze }).filter(([, v]) => v).map(([k]) => k).join(' ');
      info.textContent = `AREA ${GM.area} ${GM.stage} · pos ${P.pos.x.toFixed(1)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(1)} · 敵 ${G.enemies.list.filter((e) => e.alive).length} · ×${GM.dev.speed} ${cheats}`;
    }, 250);
  };

  // ---------------- panel ----------------
  // (page: the tab it opens on)
  D.open = function (backFn, page) {
    back = backFn || null; if (page) tab = page;
    if (GM.run && GM.state !== 'title') {
      // remember where the crosshair points (spawns / teleports go there)
      const o = G.camera.position.clone(), d = P.forward();
      const hit = G.world && G.world.raycast(o, d, 80);
      aim = hit ? hit.point.clone().addScaledVector(d, -0.6) : o.clone().addScaledVector(d, 10);
      GM._devPrev = GM.state; if (GM.state === 'playing') GM.state = 'modal'; I.exitLock();
    }
    if (!panel) { panel = document.createElement('div'); panel.id = 'dev-panel'; if (G.NUI && G.NUI.on) panel.className = 'nu'; document.body.appendChild(panel); }
    render();
  };
  D.close = function () {
    if (panel) { saveScroll(); panel.remove(); panel = null; }
    if (back) { const b = back; back = null; b(); return; }
    // only resume what the panel itself paused (a boon choice / shop screen underneath stays as it was)
    if (GM.run && GM.state === 'modal' && !G.ui.el.screens.firstChild) GM.resume();
  };
  const inRun = () => !!(GM.run && P.weapons && G.world && GM.state !== 'title');
  const after = () => { G.ui.refreshWeapon && G.ui.refreshWeapon(); G.ui.refreshItems && G.ui.refreshItems(); G.ui.buildAbilityRow && G.ui.buildAbilityRow(); G.ui._itemsDirty = true; stripSave(); if (panel && inRun() && GM.state === 'playing') GM.state = 'modal'; };
  const act = (fn) => () => { try { if (D.versus) D.versus.edit(fn); else fn(); } catch (e) { console.error(e); G.ui.toast('⚠ ' + e.message, 'warn'); } after(); render(); };
  const toast = (t) => G.ui.toastSmall('🛠 ' + t);

  const TABS = [['run', '🎮 ラン'], ['stat', '🧍 クラス・能力値'], ['gear', '🔫 武器'], ['skill', '🔮 スキル'], ['buff', '🌟 加護'], ['item', '🧪 アイテム'], ['spawn', '👹 出現'], ['world', '🌀 異変・他']];
  function render() {
    if (!panel) return;
    saveScroll();
    const tabs = TABS.filter(([k]) => inRun() || k === 'run').map(([k, n]) => `<span class="dv-tab${k === tab ? ' on' : ''}" data-t="${k}">${n}</span>`).join('');
    G.ui.put(panel, `<div class="dv-head"><b>🛠 DEBUG</b>${tabs}<span class="dv-x" id="dv-close">✕ 閉じる（F9）</span></div><div class="dv-body">${body()}</div>`); // (in place)
    panel.querySelectorAll('.dv-tab').forEach((el) => el.onclick = () => { tab = el.dataset.t; render(); });
    panel.querySelector('#dv-close').onclick = () => D.close();
    panel.dataset.tab = tab;
    wire();
    const m = scrollMem[tab], b = panel.querySelector('.dv-body');
    if (m) { b.scrollTop = m.body; b.querySelectorAll('.dv-list').forEach((l, i) => { l.scrollTop = m.lists[i] || 0; }); }
  }
  const btn = (id, label, cls) => `<button class="dv-b${cls ? ' ' + cls : ''}" data-act="${id}">${label}</button>`;
  const num = (id, val, step) => `<input class="dv-n" type="number" id="${id}" value="${val}" step="${step || 1}">`;
  const sec = (t) => `<div class="dv-sec">${t}</div>`;
  const tog = (k, label) => `<label class="dv-tog"><input type="checkbox" data-tog="${k}" ${GM.dev[k] ? 'checked' : ''}> ${label}</label>`;
  const search = (k, ph) => `<input class="dv-q" data-q="${k}" placeholder="🔍 ${ph}" value="${esc(query[k] || '')}">`;
  const match = (k, o) => { const q = (query[k] || '').toLowerCase(); return !q || (o.name + ' ' + o.id + ' ' + (o.desc || '') + ' ' + (o.cat || '')).toLowerCase().includes(q); };
  const R = (r) => G.ui.R(r || 'common');
  const ACT = {}; // data-act id -> fn

  // the class and its 秘伝: on the run's page and with the rest of what you are
  const clsRows = () => `<div class="dv-row">クラス ${(G.Classes ? G.Classes.LIST : []).map((c) => btn('cls_' + c.id, c.icon + ' ' + c.name, P.cls === c.id ? 'pri' : '')).join('')}</div>
        <div class="dv-row">秘伝 ${(G.Classes && G.Classes.PERKS[P.cls] ? G.Classes.PERKS[P.cls].flat() : []).map((pk) => btn('pk_' + pk.id, pk.icon + ' ' + pk.name, (P.perks || []).indexOf(pk.id) >= 0 ? 'pri' : '')).join('')}</div>`;
  function clsActs() {
    // the class (its own effect and strengths; the gear in hand stays)
    for (const c of G.Classes ? G.Classes.LIST : []) ACT['cls_' + c.id] = () => { P.cls = c.id; GM.run.cls = c.id; P._cs = null; P.perks = []; P.recalc(); P.hp = Math.min(P.hp, P.stats.maxHp); toast(`${c.icon} ${c.name}に変更（秘伝はなし）`); };
    // 秘伝: on / off (a perk of the same scroll is swapped for it)
    for (const id in (G.Classes ? G.Classes.PERK : {})) ACT['pk_' + id] = () => { const pk = G.Classes.PERK[id]; if (pk.cls !== P.cls) return; const had = (P.perks || []).indexOf(id) >= 0; P.perks = (P.perks || []).filter((x) => !G.Classes.PERK[x] || G.Classes.PERK[x].tier !== pk.tier); if (!had) P.perks.push(id); P._cs = null; P.recalc(); toast(`${pk.icon} 秘伝「${pk.name}」を${had ? '外した' : '付けた'}`); };
  }
  const AREA_KINDS = ['combat', 'elite', 'cursed', 'defense', 'feast', 'shop', 'event', 'shrine', 'forge', 'alchemy', 'casino', 'bank', 'auction', 'merc', 'offering', 'dojo', 'arsenal', 'boss'];
  function body() {
    for (const k in ACT) delete ACT[k];
    const T = G.Areas.TYPES;
    const kindName = (k) => (T[k] ? T[k].icon + ' ' + T[k].name : { casino: '🎰 カジノ', bank: '🏦 銀行', auction: '🔨 競売', merc: '🗡️ 傭兵', offering: '🙏 献納' }[k] || k);
    if (tab === 'run') {
      ACT.start = () => { const df = panel.querySelector('#dv-diff').value.split(':'); if (panel) panel.remove(); panel = null; back = null; D.keep = true; GM.startRun({ id: df[0], lv: +df[1] || 0 }, null); D.keep = false; GM.run.dev = true; };
      // a fight between players against the machine (its own file: js/coop/vsbot.js). drop: the panel gone, shut: closed, back into the game
      if (D.versus) {
        const drop = () => { if (panel) { saveScroll(); panel.remove(); } panel = null; back = null; };
        D.versus.acts(ACT, { diff: () => panel.querySelector('#dv-diff').value.split(':'), drop, shut: () => { drop(); if (GM.state === 'modal' || GM.state === 'paused') { G.ui.clearScreen(); GM.resume(); } } });
      }
      ACT.unlockAll = () => { const c = G.Run.rec(); c.easy = c.normal = c.hard = c.easy || 1; for (let k = 1; k <= G.Run.XMAX; k++) c['extra' + k] = c['extra' + k] || 1; G.save.write(); toast('全難易度を解放'); };
      ACT.go = () => {
        const n = Math.max(1, +panel.querySelector('#dv-area').value | 0), k = panel.querySelector('#dv-kind').value, b = panel.querySelector('#dv-boss').value;
        D.bossOverride = k === 'boss' && b ? b : null; D.bossArea = n;
        GM.area = n; GM.enterArea(n, k); toast(`AREA ${n} ${kindName(k)} へ移動`);
      };
      const toFinal = () => { const n = G.Run.areas(); if (G.BossAbyss) G.BossAbyss.pick = null; D.bossOverride = 'sovereign'; D.bossArea = n; GM.area = n; GM.enterArea(n, 'boss'); toast(`AREA ${n} ラスボス（真紅の王）へ移動`); };
      ACT.final = toFinal;
      // the deep form of a guardian on the last field (a trial, bossabyss.js): the last area of this run, with it
      const AB = G.BossAbyss;
      if (AB) for (const id of AB.PROTO) ACT['aby_' + id] = () => { const n = G.Run.areas(); AB.pick = id; D.bossOverride = id; D.bossArea = n; GM.area = n; GM.enterArea(n, 'boss'); toast(`AREA ${n} ${AB.nameOf(id)}へ移動`); };
      ACT.startFinal = () => { ACT.start(); setTimeout(() => { toFinal(); }, 400); };
      ACT.skipHalf = () => { const b = G.bosses.active; if (!b || b.def.id !== 'sovereign' || b.form !== 1 || b.state !== 'fight') return toast('前半の真紅の王と戦っていない'); b.hp = 0; b.onPartDeath(b.main); };
      ACT.clear = () => { if (!GM.areaCleared) GM.clearArea(); };
      ACT.bossNow = () => { const w = G.world; if (GM.stage !== 'boss' || !w.arenaCenter) return toast('ボスエリアではない'); P.pos.set(w.arenaCenter.x, (w.roadFloorY ? 0 : P.pos.y) + 0.1, w.ledgeZ ? w.ledgeZ - 4 : w.arenaD - 6); P.vel.set(0, 0, 0); }; // (the last field starts once you are on the tiles, past its ledge)
      ACT.gates = () => { G.Areas.openGates(true); GM.areaCleared = true; };
      ACT.next = () => { const n = GM.area + 1; GM.area = n; GM.enterArea(n, G.Run.isBoss(n) ? 'boss' : 'combat'); };
      clsActs();
      ACT.heal = () => { P.dead = false; P.hp = P.stats.maxHp; P.st = {}; };
      ACT.kill = () => { for (const e of G.enemies.list) if (e.alive && !e.boss) { e.hp = 0; G.combat.killEnemy(e, { src: 'clear', proc: true }, 0); } };
      ACT.killBoss = () => { for (const b of G.bosses.all()) if (b && !b.dead) { if (b.parts) for (const p of b.parts) p.hp = 0; b.hp = 0; b.kill(); } }; // (every guardian of a group)
      ACT.codex = () => { const c = G.save.data.codex; for (const e of G.ENEMIES) c.enemies[e.id] = 1; for (const b of G.BOSSES) c.bosses[b.id] = 1; if (G.BossAbyss) for (const b of G.BossAbyss.entries()) c.bosses[b.id] = 1; for (const b of G.BUFFS) c.buffs[b.id] = 1; for (const a of [].concat(G.WEAPONS, G.MELEE, G.ATTACHMENTS, G.ITEMS, G.SKILLS)) c.items[a.id] = 1; G.save.data.records.bestArea = Math.max(G.save.data.records.bestArea || 0, 300); G.save.write(); toast('図鑑を全開放'); };
      ACT.tut = () => { if (panel) panel.remove(); panel = null; back = null; if (G.Guide) { G.Guide.restart(); toast('📘 案内を最初から'); } };
      ACT.off = () => { D.disable(); D.close(); G.ui.toast('🛠 デバッグモードを終了しました', 'good'); };
      // rebuild the area you are in, in the picked field (same area number and kind)
      ACT.rebuild = () => { const n = GM.area, k = GM.stage; D.bossArea = n; GM.enterArea(n, k); toast(`AREA ${n} を ${RP.FIELD_NAME[RP.field(n)] || RP.field(n)} で作り直した`); };
      const RP = G.Run, fieldNow = inRun() ? RP.field(GM.area) : '', drawn = inRun() && GM.run ? GM.run.drawnFields || GM.run.fields : null;
      const TIER_NAME = ['地上', '入口', '中層', '深層'];
      const fieldOpts = RP.TIERS.map((t, i) => `<optgroup label="${TIER_NAME[i] || '—'}">${t.map((f) => `<option value="${f}" ${D.pick.field === f ? 'selected' : ''} ${RP.isField(f) ? '' : 'disabled'}>${esc(RP.FIELD_NAME[f] || f)}${RP.RETIRED.has(f) ? '（引退）' : ''}${RP.isField(f) ? '' : '（未実装）'}</option>`).join('')}</optgroup>`).join('')
        + Object.keys(RP.FIELD_NAME).filter((f) => RP.tierOf(f) < 0).map((f) => `<option value="${f}" ${D.pick.field === f ? 'selected' : ''}>${esc(RP.FIELD_NAME[f])}（区分なし）</option>`).join('');
      const blueSel = `<select id="dv-blue">${[['', '自動'], ['1', 'オン'], ['0', 'オフ']].map(([v, n]) => `<option value="${v}" ${(D.pick.blue == null ? '' : D.pick.blue ? '1' : '0') === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
      const fieldSec = `${sec('フィールド（試し遊び）')}
        <div class="dv-row">場所 <select id="dv-field"><option value="" ${D.pick.field ? '' : 'selected'}>自動（抽選のまま）</option>${fieldOpts}</select> 青の深層 ${blueSel}</div>
        ${inRun() ? `<div class="dv-row">${btn('rebuild', '🔁 今のエリアをこの場所で作り直す', 'pri')}${btn('next', '⏭ 次のエリア')}<span class="dv-note">今: ${esc(RP.FIELD_NAME[fieldNow] || fieldNow || '—')}${drawn ? ' ・ このランの抽選: ' + drawn.map((f) => esc(RP.FIELD_NAME[f] || f)).join(' → ') : ''}</span></div>` : ''}
        <div class="dv-note">指定している間、どの区間も（ショップ・守護者の間も）この場所で作られます。深さ・敵の強さ・守護者は区間のまま。変えると次に入るエリアから効きます。指定は再読み込みしても残り、デバッグモードの間だけ効きます。</div>`;
      const bosses = G.BOSSES.filter((b) => !b.codexOnly).map((b) => `<option value="${b.id}">${b.icon || '👿'} ${esc(b.name)}</option>`).join('');
      return `${sec('ラン')}
        <div class="dv-row">難易度 <select id="dv-diff">${['easy', 'normal', 'hard'].map((k) => `<option value="${k}:0" ${G.Run.cur.id === k ? 'selected' : ''}>${G.Run.DIFFS[k].name}</option>`).join('')}${Array.from({ length: G.Run.XMAX }, (_, i) => `<option value="extra:${i + 1}" ${G.Run.cur.id === 'extra' && G.Run.cur.lv === i + 1 ? 'selected' : ''}>${G.Run.label({ id: 'extra', lv: i + 1 })}</option>`).join('')}</select></div>
        <div class="dv-row">${btn('start', '▶ 新しいランを開始')}${btn('startFinal', '🌑 新しいランでラスボスへ')}</div>
        ${fieldSec}
        ${D.versus ? D.versus.html({ sec, btn }) : ''}
        ${inRun() ? `${sec('エリア移動')}
        <div class="dv-row">エリア ${num('dv-area', GM.area || 1)} 種類 <select id="dv-kind">${AREA_KINDS.map((k) => `<option value="${k}" ${k === GM.stage ? 'selected' : ''}>${kindName(k)}</option>`).join('')}</select></div>
        <div class="dv-row">ボス <select id="dv-boss"><option value="">（エリア番号どおり）</option>${bosses}</select> ${btn('go', '🚪 移動', 'pri')}</div>
        <div class="dv-row">${btn('next', '⏭ 次のエリア')}${GM.stage === 'boss' ? btn('bossNow', '⚔ ボス戦を開始') : ''}${btn('clear', '✅ エリアクリア')}${btn('gates', '🚪 門を開く')}</div>
        ${G.BossAbyss ? `<div class="dv-row">深淵の姿（試作） ${G.BossAbyss.PROTO.map((id) => btn('aby_' + id, '🕳 ' + esc(G.BossAbyss.nameOf(id)))).join('')}</div>` : ''}
        <div class="dv-row">${btn('final', '🌑 ラスボスへ（最終エリア）', 'pri')}${G.bosses.active && G.bosses.active.def.id === 'sovereign' && G.bosses.active.form === 1 ? btn('skipHalf', '🌌 後半（天空）へ飛ばす') : ''}</div>
        ${sec('戦闘')}
        <div class="dv-row">${btn('heal', '❤️ 全回復・状態異常解除')}${btn('kill', '💀 敵を全滅')}${btn('killBoss', '👑 ボスを倒す')}</div>
        <div class="dv-row">${tog('god', '無敵')}${tog('oneHit', '一撃必殺')}${tog('noCd', 'クールタイムなし')}${tog('freeze', '敵を停止')}</div>
        ${clsRows()}
        <div class="dv-row">ゲーム速度 ${[0.25, 0.5, 1, 2, 4].map((v) => `<button class="dv-b${GM.dev.speed === v ? ' pri' : ''}" data-speed="${v}">×${v}</button>`).join('')}</div>` : '<div class="dv-note">ランを開始すると、エリア移動・能力値・装備などのタブが使えます。</div>'}
        ${sec('その他')}
        <div class="dv-row">${btn('codex', '📖 図鑑を全開放')}${btn('unlockAll', '🔓 全難易度を解放')}${btn('off', '⏏ デバッグモード終了', 'warn')}</div>
        <div class="dv-note">F9 でいつでもこのパネルを開閉できます。デバッグを使ったランは記録に残りません。</div>`;
    }
    if (tab === 'stat') {
      clsActs();
      ACT.setBasic = () => {
        const g = (id) => +panel.querySelector('#' + id).value;
        P.permMaxHp = g('dv-pmh'); P.recalc(); P.hp = Math.min(P.stats.maxHp, Math.max(1, g('dv-hp'))); P.os = Math.max(0, g('dv-os'));
        GM.run.coins = Math.max(0, g('dv-coin') | 0); P.revives = Math.max(0, g('dv-rev') | 0); P.pileTome = Math.max(0, g('dv-pile') | 0);
        toast('基本値を反映');
      };
      ACT.addCoin = () => { GM.run.coins += 10000; };
      ACT.resetMods = () => { P.devMods = {}; P.recalc(); };
      const keys = Object.keys(G.PLAYER_BASE);
      ACT.setStats = () => {
        P.devMods = P.devMods || {};
        for (const k of keys) {
          const el = panel.querySelector('#dvs-' + k); if (!el) continue;
          const want = +el.value; if (!isFinite(want)) continue;
          if (k === 'maxHp') continue; // max HP: use the permanent bonus above
          const cur = P.stats[k], mod = P.devMods[k] || 0;
          if (Math.abs(want - cur) > 1e-9) P.devMods[k] = mod + (want - cur);
        }
        P.recalc(); toast('能力値を反映');
      };
      const SN = G.STAT_NAMES;
      const rows = keys.filter((k) => k !== 'maxHp' && (!query.stat || k.toLowerCase().includes(query.stat.toLowerCase()) || (SN[k] && SN[k][1].includes(query.stat)))).map((k) => `<div class="dv-st"><span>${SN[k] ? SN[k][0] + ' ' + SN[k][1] : ''}<small>${k}</small></span>${num('dvs-' + k, +(+P.stats[k]).toFixed(4), 0.01)}${P.devMods && P.devMods[k] ? '<em>✎</em>' : ''}</div>`).join('');
      return `${sec('クラス')}${clsRows()}
        ${sec('基本')}
        <div class="dv-grid">
          <label>HP ${num('dv-hp', Math.ceil(P.hp))}</label><label>最大HP永続ボーナス ${num('dv-pmh', P.permMaxHp || 0)}</label>
          <label>オーバーシールド ${num('dv-os', Math.ceil(P.os || 0))}</label><label>コイン ${num('dv-coin', GM.run.coins)}</label>
          <label>魂の灯火 ${num('dv-rev', P.revives || 0)}</label><label>パイル書Lv ${num('dv-pile', P.pileTome || 0)}</label>
        </div>
        <div class="dv-row">${btn('setBasic', '✔ 反映', 'pri')}${btn('addCoin', '🪙 +10,000')}<span class="dv-note">最大HP: ${P.stats.maxHp}・パイルLv: ${P.pileLevel()}</span></div>
        ${sec('全能力値（最終値を入力 → 反映）')}
        <div class="dv-row">${search('stat', '能力値を絞り込み')}${btn('setStats', '✔ 反映', 'pri')}${btn('resetMods', '↺ 変更を戻す')}</div>
        <div class="dv-stats">${rows}</div>`;
    }
    if (tab === 'gear') {
      const cur = P.weapons;
      cur.forEach((w, i) => {
        ACT['wx' + i] = () => { if (P.weapons.length > 1) { GM.stashAtts(w); P.weapons.splice(i, 1); P.wIdx = 0; G.weapons.equip(false); } };
      });
      // a gun onto one of the two keys, the one there gone for good; a rarity; a part taken off
      const W = G.weapons, RAR = G.Armory ? G.Armory.rars : (d) => [d.rarity], lift = (w, r) => { w.def = G.armAt(w.def, r); w.ver++; w._sc = null; W.dirty = true; if (w !== P.melee) w.mag = W.stats(w).mag; P.recalc(); W.equip(true); };
      const put = (i, id) => { const w = W.make(id), o = W.order().slice(), old = o[i]; o[i] = w; if (old) P.weapons[P.weapons.indexOf(old)] = w; else P.weapons.push(w); P.wOrder = o; P.wIdx = P.weapons.indexOf(w); P.meleeMode = false; W.dirty = true; W.equip(true); };
      const rarRow = (w, k) => RAR(w.def).map((r) => { ACT[`wr${k}-${r}`] = () => lift(w, r); return btn(`wr${k}-${r}`, G.RARITY[r].name, w.def.rarity === r ? 'pri' : ''); }).join('');
      const attRow = (w, k) => Object.entries(w.atts || {}).filter((e) => e[1] && G.ATT_BY_ID[e[1]]).map(([slot, id]) => { ACT[`wa${k}-${slot}`] = () => { delete w.atts[slot]; w.ver++; W.dirty = true; W.equip(true); }; return btn(`wa${k}-${slot}`, `${G.ATT_BY_ID[id].icon} ${esc(G.ATT_BY_ID[id].name)} ✕`); }).join('');
      const more = (w, k) => { const r = RAR(w.def).length > 1 ? rarRow(w, k) : '', q = attRow(w, k); return r || q ? `<div class="dv-row" style="margin-left:14px">${r}${q}</div>` : ''; };
      const wl = G.WEAPONS.filter((o) => match('w', o)).map((o) => { ACT['gw-' + o.id] = () => GM.giveWeapon(o.id); for (const i of [0, 1]) ACT[`g${i}-` + o.id] = () => put(i, o.id); return `<div class="dv-it" style="--rc:${R(o.rarity)}"><span>${o.icon} ${esc(o.name)} <small>${esc(o.cat || '')}</small></span>${btn('g0-' + o.id, '1')}${btn('g1-' + o.id, '2')}${btn('gw-' + o.id, '入手')}</div>`; }).join('');
      const ml = G.MELEE.filter((o) => match('m', o)).map((o) => { ACT['gm-' + o.id] = () => { G.Pawn.tradeIn(P.melee, true); P.melee = G.weapons.makeMelee(o.id); if (P.meleeMode) G.weapons.melee.equip(false); }; return `<div class="dv-it" style="--rc:${R(o.rarity)}"><span>${o.icon} ${esc(o.name)}</span>${btn('gm-' + o.id, '装備')}</div>`; }).join('');
      const al = G.ATTACHMENTS.filter((o) => match('a', o)).map((o) => {
        ACT['ga-' + o.id] = () => { const w = P.weapon; if (w && G.attOk(o, w)) { if (w.atts[o.slot]) P.attStash.push(w.atts[o.slot]); w.atts[o.slot] = o.id; w.ver++; G.weapons.equip(true); } else toast('今の武器には付かない'); };
        ACT['gs-' + o.id] = () => P.attStash.push(o.id);
        const blade = o.slot === 'core' && G.attOk(o, P.melee); if (blade) ACT['gb-' + o.id] = () => { P.melee.atts.core = o.id; P.melee.ver++; W.dirty = true; if (P.meleeMode) W.equip(true); };
        return `<div class="dv-it" style="--rc:${R(o.rarity)}"><span>${o.icon} ${esc(o.name)} <small>${G.ATT_SLOTS[o.slot].name}</small></span>${btn('ga-' + o.id, '装着')}${blade ? btn('gb-' + o.id, '近接へ') : ''}${btn('gs-' + o.id, 'インベントリ')}</div>`;
      }).join('');
      return `${sec('所持武器')}
        ${cur.map((w, i) => `<div class="dv-it" style="--rc:${R(w.def.rarity)}"><span>${i === P.wIdx && !P.meleeMode ? '▶ ' : ''}${W.keyLabel(w)}${w.def.icon} ${esc(w.def.name)}</span>${btn('wx' + i, '捨てる', 'warn')}</div>${more(w, i)}`).join('')}
        <div class="dv-it"><span>${P.melee.def.icon || '🗡️'} ${esc(P.melee.def.name)}</span></div>${more(P.melee, 'm')}
        ${sec('銃（1・2：その枠の銃と入れ替え）')}${search('w', '銃を検索')}<div class="dv-list">${wl}</div>
        ${sec('近接武器')}${search('m', '近接武器を検索')}<div class="dv-list">${ml}</div>
        ${sec('アタッチメント（手に持つ銃へ）')}${search('a', 'アタッチメントを検索')}<div class="dv-list">${al}</div>`;
    }
    if (tab === 'skill') {
      const slotRow = (i) => {
        const sk = P.skills[i], key = G.input.skillKey(i);
        ACT['sl+' + i] = () => { if (P.skills[i]) P.skills[i].lv = (P.skills[i].lv || 0) + 1; };
        ACT['sl-' + i] = () => { if (P.skills[i]) P.skills[i].lv = Math.max(0, (P.skills[i].lv || 0) - 1); };
        ACT['sx' + i] = () => { if (i > 0) P.skills[i] = null; };
        ACT['sc' + i] = () => { if (P.skills[i]) { P.skills[i].cd = 0; if (P.skills[i].maxCharges) P.skills[i].charges = P.skills[i].maxCharges; } };
        return `<div class="dv-it"><span><b>[${key}]</b> ${sk ? sk.def.icon + ' ' + esc(sk.def.name) + ` <b>Lv${(sk.lv || 0) + 1}</b>` : '— 空き —'}</span>${sk ? btn('sl-' + i, '−') + btn('sl+' + i, '+') + btn('sc' + i, 'クールタイム解除') : ''}${i > 0 && sk ? btn('sx' + i, '外す', 'warn') : ''}</div>`;
      };
      const list = (arr, isUlt) => arr.filter((o) => match('s', o)).map((o) => {
        if (isUlt) { ACT['su-' + o.id] = () => { P.skills[0] = G.abilities.makeSlot(o.id); }; return `<div class="dv-it" style="--rc:${R(o.rarity)}"><span>${o.icon} ${esc(o.name)}</span>${btn('su-' + o.id, '[' + G.input.skillKey(0) + '] に装備')}</div>`; }
        for (const i of slots) ACT[`ss${i}-` + o.id] = () => { P.skills[i] = G.abilities.makeSlot(o.id); };
        return `<div class="dv-it" style="--rc:${R(o.rarity)}"><span>${o.icon} ${esc(o.name)}</span>${slots.map((i) => btn(`ss${i}-` + o.id, G.input.skillKey(i))).join('')}</div>`;
      }).join('');
      const slots = P.skills.map((s, i) => i).filter((i) => i > 0);
      return `${sec('スロット')}${P.skills.map((s, i) => i).map(slotRow).join('')}
        <div class="dv-note">スキル強化（各スキル専用の加護）は「加護」タブで「skill」や名前で検索できます。</div>
        ${search('s', 'スキル・アルティメットを検索')}
        ${sec('アルティメット')}<div class="dv-list">${list(G.ULTS, true)}</div>
        ${sec('スキル')}<div class="dv-list">${list(G.SKILLS.filter((s) => !s.ult), false)}</div>`;
    }
    if (tab === 'buff') {
      const cats = [...new Set(G.BUFFS.map((b) => b.cat))];
      const fc = query.bcat || '';
      ACT.clearBuffs = () => { P.buffs.clear(); P.buffState = {}; P.recalc(); };
      const rows = G.BUFFS.filter((b) => (!fc || b.cat === fc) && match('b', b)).map((b) => {
        const n = P.buffs.get(b.id) || 0;
        ACT['b+' + b.id] = () => { if (b.cat === 'relic' && !n && GM.relicCount() >= 3) toast('遺物は3つまで（上限無視で追加）'); P.addBuff(b.id); };
        ACT['b-' + b.id] = () => { const c = P.buffs.get(b.id) || 0; if (c > 1) P.buffs.set(b.id, c - 1); else P.buffs.delete(b.id); P.recalc(); };
        return `<div class="dv-it${n ? ' own' : ''}" style="--rc:${R(b.rarity)}" title="${esc(b.desc)}"><span>${b.icon} ${esc(b.name)} <small>${b.cat}${b.skill ? '·' + b.skill : ''}</small>${n ? ` <b>×${n}</b>` : ''}</span>${n ? btn('b-' + b.id, '−') : ''}${btn('b+' + b.id, '+')}</div>`;
      }).join('');
      return `${sec(`加護（所持 ${P.buffs.size}）`)}
        <div class="dv-row">${search('b', '名前・効果・id で検索')}<select id="dv-bcat"><option value="">全カテゴリ</option>${cats.map((c) => `<option ${c === fc ? 'selected' : ''}>${c}</option>`).join('')}</select>${btn('clearBuffs', '全て外す', 'warn')}</div>
        <div class="dv-list tall">${rows}</div>`;
    }
    if (tab === 'item') {
      const cnt = () => { const el = panel && panel.querySelector('#dv-icount'); const v = Math.max(1, Math.min(999, +(el ? el.value : query.icount) | 0 || 1)); query.icount = v; return v; };
      const rows = G.ITEMS.filter((o) => match('i', o)).map((o) => {
        const n = o.cat === 'grenade' ? P.grenades[o.id] || 0 : P.itemCount(o.id);
        ACT['i1-' + o.id] = () => P.addItem(o.id, 1);
        ACT['i5-' + o.id] = () => { const k = cnt(); for (let j = 0; j < k; j++) P.addItem(o.id, 1); toast(`${o.name} ×${k}`); };
        ACT['i0-' + o.id] = () => { { let g = 99; while (P.itemCount(o.id) > 0 && g-- > 0) P.takeItem(o.id); } };
        return `<div class="dv-it" style="--rc:${R(o.rarity)}" title="${esc(o.desc)}"><span>${o.icon} ${esc(o.name)} <small>${esc(o.cat || '')}</small>${n ? ` <b>×${n}</b>` : ''}</span>${btn('i1-' + o.id, '+1')}${btn('i5-' + o.id, '+個数')}${n ? btn('i0-' + o.id, '0', 'warn') : ''}</div>`;
      }).join('');
      const ar = G.ARMOR.filter((o) => match('i', o)).map((o) => { ACT['ar-' + o.id] = () => G.Inv.give(P, 'armor', o.id, 1); ACT['are-' + o.id] = () => { const it = G.Inv.makeArmor(o.id); G.Inv.equip(P, it, null); }; return `<div class="dv-it" style="--rc:${R(o.rarity)}" title="${esc(o.desc)}"><span>${o.icon} ${esc(o.name)} <small>🛡${o.def} ⚖${o.weight}</small></span>${btn('ar-' + o.id, 'インベントリへ')}${btn('are-' + o.id, '装備')}</div>`; }).join('');
      const vl = G.VALUABLES.filter((o) => match('i', o)).map((o) => { ACT['vl-' + o.id] = () => G.Inv.give(P, 'valuable', o.id, cnt()); return `<div class="dv-it" style="--rc:${R(o.rarity)}"><span>${o.icon} ${esc(o.name)} <small>${o.value}🪙</small></span>${btn('vl-' + o.id, '+個数')}</div>`; }).join('');
      ACT.clearBag = () => { P.bag.items = []; for (const k in P.spec || {}) P.spec[k].items = []; G.Inv.changed(P.bag); };
      ACT.openInv = () => { const r = D.versus && D.versus.rest(); D.close(); setTimeout(() => (r ? D.versus.bag() : G.InvUI.open(null)), 50); };
      return `${sec('インベントリ')}<div class="dv-row">${btn('openInv', '🎒 インベントリを開く')}${btn('clearBag', 'インベントリを空にする', 'warn')}</div>${search('i', 'アイテム・防具・金品を検索')}
        <div class="dv-row">個数 ${num('dv-icount', query.icount || 10)}<span class="dv-note">「+個数」はこの数だけ入る（アイテム・金品。入りきらない分は入らない）</span></div>
        ${sec('アイテム')}<div class="dv-list">${rows}</div>${sec('防具（125種）')}<div class="dv-list">${ar}</div>${sec('金品')}<div class="dv-list">${vl}</div>`;
    }
    if (tab === 'spawn') {
      const ensSel = query.en || G.ENEMIES[0].id;
      ACT.spawn = () => {
        const def = G.ENEMY_BY_ID[panel.querySelector('#dv-en').value];
        const n = Math.max(1, Math.min(30, +panel.querySelector('#dv-ecount').value | 0)), lv = Math.max(1, +panel.querySelector('#dv-elv').value | 0);
        const el = panel.querySelector('#dv-eelite').checked, ch = panel.querySelector('#dv-echamp').checked, mk = panel.querySelector('#dv-emark').checked;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2, r = n > 1 ? 2.5 : 0;
          const p = aim.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r));
          const g = G.world.groundAt(V(p.x, p.y + 2, p.z), 0.4, 20); if (g > -Infinity) p.y = g;
          if (def.flyer) p.y += 3;
          const e = G.enemies.spawn(def, lv, p, { elite: el || ch, hpMul: (GM.areaMods ? GM.areaMods.hp : 1) * (ch ? 2.2 : 1), scale: ch ? 1.3 : 1 });
          if (!e) continue;
          if (ch) { e.champion = true; e.makeCurseRing(0xff3018); e.def = Object.assign({}, e.def, { name: '覇者・' + e.def.name }); }
          if (mk) { e.marked = true; e.markTarget(ch); }
          G.Depth.onSpawn(e, {});
        }
        toast(`${def.name} ×${n} を出現（Lv${lv}）`);
      };
      ACT.tele = () => { P.pos.copy(aim); P.vel.set(0, 0, 0); };
      ACT.kill2 = () => { for (const e of G.enemies.list) if (e.alive && !e.boss) { e.hp = 0; G.combat.killEnemy(e, { src: 'clear', proc: true }, 0); } };
      ACT.mimic = () => { if (G.Props.chest) G.Props.chest(G.world, aim.x, aim.z, 0, 0, 2); };
      const opts = G.ENEMIES.filter((e) => match('e', e)).map((e) => `<option value="${e.id}" ${e.id === ensSel ? 'selected' : ''}>${e.icon || ''} ${esc(e.name)}${e.special ? '（特殊）' : ''} [${e.id}]</option>`).join('');
      return `${sec('モンスター（照準の位置に出現）')}
        <div class="dv-row">${search('e', 'モンスターを検索')}</div>
        <div class="dv-row"><select id="dv-en" class="wide">${opts}</select></div>
        <div class="dv-row">数 ${num('dv-ecount', 1)} レベル ${num('dv-elv', Math.max(1, GM.area))}
          <label class="dv-tog"><input type="checkbox" id="dv-eelite"> 精鋭</label><label class="dv-tog"><input type="checkbox" id="dv-echamp"> 覇者</label><label class="dv-tog"><input type="checkbox" id="dv-emark"> 標的</label></div>
        <div class="dv-row">${btn('spawn', '👹 出現', 'pri')}${btn('kill2', '💀 全滅')}${btn('tele', '🌀 照準位置へテレポート')}${btn('mimic', '🎁 宝箱（豪華）を置く')}</div>
        <div class="dv-note">ボスと戦うには「ラン」タブでボス・種類「守護者の間」を選んで移動してください。</div>`;
    }
    if (tab === 'world') {
      const A = G.Depth.ANOMS;
      const rows = A.map((a) => { ACT['an-' + a.id] = () => { const C = G.Depth.cur || (G.Depth.cur = { list: [], t: 0 }); if (!C.list.includes(a.id)) { C.list.push(a.id); G.Depth['start_' + a.id] && G.Depth['start_' + a.id](C); } G.HudX.anomalyAlert([a.id]); }; return `<div class="dv-it"><span>${a.icon} ${esc(a.name)} <small>${esc(a.desc)}</small></span>${btn('an-' + a.id, '発生')}</div>`; }).join('');
      ACT.reward = () => GM.offerBuffs(false, {});
      ACT.boost = () => GM.offerBuffs(true, {});
      ACT.shop = () => G.Areas.spawnMiniShop && G.Areas.spawnMiniShop(true);
      ACT.dawn = () => GM.startDawn && GM.startDawn();
      return `${sec('報酬・施設')}
        <div class="dv-row">${btn('reward', '🌟 加護選択を出す')}${btn('boost', '👑 強大な加護選択')}${btn('shop', '🛒 ミニショップを出す')}${btn('dawn', '🌅 夜明け演出')}</div>
        ${sec('異変（このエリアに追加）')}<div class="dv-list">${rows}</div>`;
    }
    return '';
  }
  function wire() {
    panel.querySelectorAll('[data-act]').forEach((el) => { const f = ACT[el.dataset.act]; if (f) el.onclick = act(f); });
    panel.querySelectorAll('[data-tog]').forEach((el) => el.onchange = () => { GM.dev[el.dataset.tog] = el.checked; stripSave(); });
    panel.querySelectorAll('[data-speed]').forEach((el) => el.onclick = () => { GM.dev.speed = +el.dataset.speed; stripSave(); render(); });
    panel.querySelectorAll('[data-q]').forEach((el) => {
      const apply = () => { query[el.dataset.q] = el.value; const pos = el.selectionStart; render(); const n = panel && panel.querySelector(`[data-q="${el.dataset.q}"]`); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
      // (while a word is still being composed, wait: rebuild only once it is confirmed)
      if (!el._imeW) { el._imeW = 1; el.addEventListener('compositionstart', () => { el._ime = true; }); el.addEventListener('compositionend', () => { el._ime = false; el._apply(); }); } // (once: the node stays)
      el._apply = apply;
      el.oninput = (e) => { if (el._ime || (e && e.isComposing)) return; apply(); };
    });
    const ic = panel.querySelector('#dv-icount'); if (ic) ic.onchange = () => { query.icount = Math.max(1, Math.min(999, +ic.value | 0 || 1)); };
    const bc = panel.querySelector('#dv-bcat'); if (bc) bc.onchange = () => { query.bcat = bc.value; render(); };
    const en = panel.querySelector('#dv-en'); if (en) en.onchange = () => { query.en = en.value; };
    // the playtest field / blue look: kept at once, they take hold from the next area entered (or the rebuild button)
    const fs = panel.querySelector('#dv-field');
    if (fs) fs.onchange = () => { D.pick.field = fs.value; savePick(); stripSave(); toast(fs.value ? `場所を「${G.Run.FIELD_NAME[fs.value]}」に指定（次のエリアから）` : '場所を自動（抽選）に戻した（次のエリアから）'); };
    const bs = panel.querySelector('#dv-blue');
    if (bs) bs.onchange = () => { D.pick.blue = bs.value === '' ? null : bs.value === '1'; savePick(); stripSave(); toast(`青の深層: ${bs.value === '' ? '自動' : bs.value === '1' ? 'オン' : 'オフ'}（次のエリアから）`); };
    if (D.versus) D.versus.wire(panel);
    // typing in the panel must not drive the game
    panel.querySelectorAll('input, select').forEach((el) => el.addEventListener('keydown', (e) => e.stopPropagation()));
  }

  // ---------------- hooks into the game ----------------
  const BS = G.bosses;
  const origFor = BS.forArea;
  BS.forArea = function (n) { return G.game && G.game.stage === 'boss' && D.bossOverride && n === D.bossArea ? D.bossOverride : origFor(n); };
})();
