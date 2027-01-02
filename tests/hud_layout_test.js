'use strict';
// The HUD's places (js/hudlay.js, css/hud.css, ui.js UI.layoutCenter): in every busy combination the pieces on screen lie over none of
// the others and stay inside the screen. Each combination is built in the real game (a run, its fourth area), the boxes of everything shown
// are read (getBoundingClientRect), and every pair is checked; the wait for a boon screen (ui.js UI.waits) is shown with several of them
// (alone, the great cards and lines, a team of four). PC 1920x1080 / 1366x768 / 2560x1440, a phone held sideways 844x390 / 667x375 / 932x430.
// The health block is read in states that grow its figures (max HP 85 to 12000, a large overshield, statuses; on a phone also moved and
// enlarged in the layout editor): its figures on one line, level with their bars, inside the block and the block inside its column.
//   node tests/hud_layout_test.js            (HUD_SHOTS=<dir>: a picture of each combination there; HUD_ONLY=<name part>: only those)
// Sound is off (cdp.js). Ports COOP_PORT (default 9890) and the next.
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp.js');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9890;
const SHOTS = process.env.HUD_SHOTS || '', ONLY = process.env.HUD_ONLY || '', RES = process.env.HUD_RES || ''; // (HUD_RES=pc1366,m844: only those sizes)
let fails = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails++; };

// the guide's card shown as in a first run (a hint with its keys, a note under it); taken away again
const GUIDE = "(() => { G.save.data.settings.askTutorial = true; G.Guide.preview('f_shoot'); G.Guide.preview('loot'); return 1; })()";
const GUIDE_OFF = "(() => { G.Guide.clear(); return 1; })()";
// every piece of the HUD that can be seen, by its box; the middle's banner by its words (its own box spans the screen)
const PIECES = String.raw`(() => {
  const out = [], W = innerWidth, H = innerHeight;
  const seen = (el) => { if (!el || !el.isConnected) return false; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false; } return true; };
  const add = (name, el, r) => { if (!seen(el)) return; r = r || el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return; out.push({ n: name, l: r.left, t: r.top, r: r.right, b: r.bottom }); };
  const one = (sel, name) => { const el = document.querySelector(sel); if (el) add(name || sel, el); };
  // the columns' pieces (the top-left panel as one, the middles by their content)
  one('#hud-tl'); one('#hud-tr'); one('#hud-br'); one('#hud-bc');
  // (a phone: health's block by its pieces, as the rings over it slide aside for the guide's card)
  if (document.documentElement.classList.contains('m')) { one('#hp-wrap'); for (const e of document.querySelectorAll('#pstatus .pst, #pguard > *, #pallies > *, #tempfx .tfx')) add('#hud-bl ring', e); } else one('#hud-bl');
  for (const id of ['hud-lmid', 'hud-rmid']) { const m = document.getElementById(id); if (m && getComputedStyle(m).display !== 'contents') { const mr = m.getBoundingClientRect(); for (const c of m.children) { if (!seen(c)) continue; const r = c.getBoundingClientRect(); if (r.height < 2) continue; add('#' + (c.id || id), c, { left: r.left, right: r.right, top: Math.max(r.top, mr.top), bottom: Math.min(r.bottom, mr.bottom) }); } } }
  one('#coop-chat'); one('#compass'); one('#bossbar');
  // the guide's word and its key (tutprompt.js), and a thing met
  for (const q of ['#tu.on .tu-row', '#tu-note.on']) one(q);
  // the middle
  const aa = document.getElementById('anom-alert'); if (aa) add('#anom-alert', aa);
  const bn = document.getElementById('banner'); if (bn && bn.classList.contains('show') && !bn.classList.contains('lc-off')) { let u = null; for (const c of bn.children) { if (!c.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(c); const r = rg.getBoundingClientRect(); if (r.height < 2) continue; const rr = r; u = u ? { left: Math.min(u.left, rr.left), right: Math.max(u.right, rr.right), top: Math.min(u.top, rr.top), bottom: Math.max(u.bottom, rr.bottom) } : rr; } if (u && +getComputedStyle(bn).opacity > 0.05) add('#banner', bn, u); }
  const gh = document.getElementById('gain-host'); if (gh) for (const c of gh.children) add('#gain-host', c); /* (its cards, not the room kept round them) */
  one('#toasts'); one('#wait-gauge'); one('#interact-panel'); one('#coop-wait'); one('#coop-gate'); one('#coop-rv'); one('#coop-msg');
  // the marks pinned to the screen's edge
  for (const m of document.querySelectorAll('#coop-marks .cm, #obj-markers .om, #free-markers .fm, #ally-markers .am, #tome-marks .tm, #ss-marks .sm, #guide-mk.on, .tgt-edge')) { if (m.style.display === 'none') continue;
    if (m.matches('.tgt-edge') && (!document.documentElement.classList.contains('m') || m.querySelector('i').style.display === 'none')) continue; /* (the arrows to foes off the screen: kept in the free room on a phone, enemies.js E.edgeMark) */
    if (m.matches('.om, .tm, .sm, .fm, #guide-mk') && !m.classList.contains('off')) continue; /* (a mark over the thing itself, in view, goes with the world: only those pinned to the edge are the HUD's to place) */
    add('mark ' + (m.textContent || '').replace(/\s+/g, ' ').slice(0, 14), m); }
  // a phone's buttons, and the gun's name, the way and the goal beside them
  for (const b of document.querySelectorAll('#m-btns .mb, #m-gun, #m-top')) add('btn ' + (b.id || b.dataset.id || b.className.split(' ').slice(0, 2).join('.')), b);
  one('#m-lantern'); one('#coop-spec'); one('#coop-qbtn');
  const bad = [], outside = [];
  for (const p of out) if (p.l < -1 || p.t < -1 || p.r > W + 1 || p.b > H + 1) outside.push(p.n + ' ' + [p.l, p.t, p.r, p.b].map(Math.round).join(','));
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const a = out[i], b = out[j];
    if (a.n.startsWith('btn') && b.n.startsWith('btn')) continue; // (the phone's own buttons are the phone layer's to place: mobile.js)
    const x = Math.min(a.r, b.r) - Math.max(a.l, b.l), y = Math.min(a.b, b.b) - Math.max(a.t, b.t);
    if (x > 2 && y > 2) bad.push(a.n + ' x ' + b.n + ' (' + Math.round(x) + 'x' + Math.round(y) + ')');
  }
  return { n: out.length, bad, outside, names: out.map((p) => p.n) };
})()`;

// the team's cards as coop/core.js hud() makes them (n mates; the PC's new look has its own row for each, js/nuihud.js), the chat, and marks at both edges of the screen
const TEAM = (n) => String.raw`(() => {
  const K = G.Coop, COLS = ['#ffd27a', '#7ad0ff', '#ff9ab0', '#9aef8a'];
  const ps = [[1, 'Kaito', 412, 520, '🔫 鉄鎖の機関銃', 2, ''], [2, 'Mio', 96, 470, '🗡 刃こぼれた長剣', 1, ''], [3, 'Ren', 0, 500, '🔫 狩人の小銃', 0, 'dead']].slice(0, ${n});
  let h = '';
  for (const [id, nm, hp, mx, w, rev, st] of ps) {
    const pct = Math.round(hp / mx * 100), col = COLS[id];
    if (G.NUI && G.NUI.hud && G.NUI.hud.el) { h += G.NUI.hud.mate({ name: nm, col, hp, max: mx, down: st === 'dead', rev, tag: id === 2 ? '門で待機' : '' }); continue; }
    const tags = st === 'dead' ? '<span class="ch-tag" style="color:#ff9a80;border-color:#ff7a60">戦闘不能</span>' : '';
    h += '<div class="ch-p' + (st === 'dead' ? ' down' : pct < 30 ? ' low' : '') + '" style="--pc:' + col + '"><div class="ch-top"><div class="ch-ic">' + nm[0] + '</div><div class="ch-nm">' + nm + '</div><div class="ch-ping">' + (40 + id * 13) + 'ms</div></div>'
      + '<div class="ch-b"><i style="width:' + pct + '%"></i><b>' + hp + ' / ' + mx + '</b></div>'
      + '<div class="ch-row"><span style="flex:1;min-width:0">' + w + '</span><span>🪔×' + rev + '</span></div>' + (tags ? '<div class="ch-row ch-t">' + tags + '</div>' : '') + '</div>';
  }
  K.hudEl.style.display = ${n} ? '' : 'none'; K.hudEl.innerHTML = h; K.hudEl._h = h;
  G.HudLay.adopt();
  return 1;
})()`;
const CHAT = String.raw`(() => { const K = G.Coop; G.HudLay.adopt(); const c = document.getElementById('coop-chat'); if (c) c.innerHTML = '';
  K.feed('Ren が戦闘不能', true); K.feed('<b>Kaito</b> こっちへ', false, 1); K.feed('📍 <b>Mio</b> 宝箱', true, 2); K.feed('<b>Mio</b> 助けて！右の通路に精鋭がいる', false, 2); K.feed('<b>Kaito</b> 了解、向かう', false, 1); return 1; })()`;
const MARKS = String.raw`(() => { const K = G.Coop, P = G.player, f = P.forward ? P.forward() : new THREE.Vector3(0, 0, -1);
  const at = (d, s, y) => K.vec(P.pos.clone().addScaledVector(f, d).add(new THREE.Vector3(-f.z * s, y || 1, f.x * s)));
  K.handlers.mk({ t: 'mk', i: 2, n: 'Mio', p: at(6, 30), k: 'item', ic: '📦', lb: '宝箱' });
  K.handlers.mk({ t: 'mk', i: 1, n: 'Kaito', p: at(6, -30), k: 'spot', ic: '📍', lb: '' });
  K.handlers.mk({ t: 'mk', i: 2, n: 'Mio', p: at(8, 2, -6), k: 'spot', ic: '📍', lb: '下' });
  K.handlers.mk({ t: 'mk', i: 1, n: 'Kaito', p: at(-12, 0), k: 'item', ic: '📦', lb: '宝箱' });
  return 1; })()`;
// the lines of what came in (as haul.js writes them: more than eight, one with enchantments) and two cards of new things
const LOOT = String.raw`(() => {
  const f = document.getElementById('loot-feed'); f.innerHTML = '';
  const line = (cls, rar, html) => { const d = document.createElement('div'); d.className = cls; d.style.setProperty('--rc', G.ui.R(rar)); d.style.setProperty('--lt', '60s'); d.innerHTML = html; f.appendChild(d); };
  line('lf-ln', 'common', '<i>🩹</i><b>包帯</b><s>×3</s>');
  line('lf-ln', 'uncommon', '<i>🧪</i><b>回復薬（小）</b><s>×2</s>');
  line('lf-ln hi lf-ench', 'epic', '<i>🪖</i><b>黒鉄の兜</b><s>頭</s><span class="lf-en"><u>✦ 会心率 +6%</u><u>✦ 炎の被ダメージ -12%</u></span>');
  line('lf-ln lf-wear', 'rare', '<em class="lf-tag">装備</em><i>🔫</i><b>狩人の小銃</b><s class="lf-was">← 錆びた拳銃</s>');
  line('lf-ln', 'rare', '<i>🔭</i><b>4倍スコープ</b>');
  line('lf-out', 'common', '<i>📦</i><s>箱へ移した</s><b>錆びた短剣</b><s>ほか2点</s>');
  line('lf-ln', 'common', '<i>🪙</i><b>古い銀貨</b><s>×12</s>');
  line('lf-ln', 'uncommon', '<i>🧪</i><b>解毒薬</b><s>×1</s>');
  line('lf-more', 'common', 'ほか 4点');
  const its = G.ITEMS.filter((i) => i.cat !== 'grenade').slice(0, 2);
  for (const it of its) G.ui.itemCard(it, '[4]', { noBanner: true });
  return f.children.length;
})()`;
const FEED = "G.ui.feed('ヘッドショット', 'hs'); G.ui.feed('骸骨の兵 を倒した'); G.ui.feed('マルチキル ×3  +120', 'big'); G.ui.feed('⚔️ 第2波/3', 'big'); 1";
const ALERTS = String.raw`(() => {
  G.ui.bossBar({ lv: 6, name: '骸骨の王', title: '納骨堂の主', hp: 6400, max: 10000, shield: 800, maxShield: 2000, phase: '第二相 — 骨の嵐' });
  const ids = Object.keys(G.Depth.ANOM_BY_ID).slice(0, 2); G.HudX.anomalyAlert(ids);
  G.ui.banner('第2波/3', '— 次の波が現れた —');
  G.ui.toast('⚠ 精鋭が現れた', 'warn'); G.ui.toast('🔥 激化まで 0:30'); G.Coop.msg('Kaito が門に着いた');
  G.ui.gain(G.ITEMS.find((i) => i.cat !== 'grenade' && i.rarity === 'epic') || G.ITEMS[3], '[5] で使用・長押しで選択', { now: true });
  return ids.length; })()`;
// (a group of guardians: n bars side by side, as multiboss.js gives them)
const GROUP = (n) => `(() => { G.ui.bossBars([['軋む砦の城主', 6400], ['六つ腕の空鎧', 9000], ['凍てつく番人', 2100]].slice(0, ${n}).map(([name, hp], i) => ({ level: 24, def: { name, title: '' }, hp, maxHp: 10000, _barO: { lv: 24, name, title: '', hp, max: 10000, shield: 500, maxShield: i ? 0 : 1000, phase: i ? '' : '第二相 — 骨の嵐' } }))); return 1; })()`;
const BANNER_GAIN = String.raw`(() => { const a = document.getElementById('anom-alert'); if (a) a.remove(); G.ui.banner('第3波/3', '— 最後の波 —'); G.ui.gain(G.ITEMS.filter((i) => i.cat !== 'grenade')[5], '[5] で使用', { now: true }); G.ui.toast('門で仲間を待っている'); return 1; })()`;
const ENRAGE = "(() => { const E = G.game.enrage; if (E) { E.on = true; E.grace = E.grace || 150; E.t = 20; E.lv = 0; } return !!E; })()";
const LONG_OBJ = String.raw`(() => { const o = G.game.objective; o._t0 = o._t0 || o.text; o.text = () => '祭壇で詠唱せよ。光の柱の円に立ち続ける。敵は倒さなくてもよいが、円の外に出ると詠唱が少しずつ戻る。三つの祭壇すべてで詠唱を終えれば門が開く'; o.sub = () => '<span class="wv">第一の祭壇</span>円の中に立ち続けて詠唱を進める。精鋭が近くにいると詠唱が遅くなる'; return 1; })()`;
const SHORT_OBJ = "(() => { const o = G.game.objective; if (o._t0) { o.text = o._t0; o.sub = null; } return 1; })()";
const ALT_ON = "(() => { G.input.free = true; document.documentElement.classList.add('altp'); G.ui.update(0); return 1; })()";
const ALT_OFF = "(() => { G.input.free = false; document.documentElement.classList.remove('altp'); G.ui.update(0); return 1; })()";
// the wait before the boon screen comes up of itself (ui.js UI.waits, game.js GM.rewardIn): a reward pending, half of its wait gone (long,
// so that it does not come up in the test; nothing calls it up)
const WAIT_ON = "(() => { const GM = G.game, now = performance.now(); GM.rewardPending = { reward: 'buff', boss: false, n: 4 }; GM._rwDue = { rp: GM.rewardPending, t0: now - 600000, at: now + 600000 }; G.ui.waitTick(); return 1; })()";
const WAIT_OFF = "(() => { const GM = G.game; GM.rewardPending = null; GM._rwDue = null; return 1; })()";
// the health block (ui.js, css/hud.css): in states that grow its figures, every figure on one line, inside the block, the block inside its
// column and the screen, the figures right of the bars and level with their own bar (the HP figure with the HP bar, the overshield's with its bar)
const HP_STATES = [[100, 37, 0, 1, ['burn', 'poison']], [85, 85, 0, 0, []], [100, 100, 250, 3, []], [250, 250, 40, 2, ['shock']], [1200, 1187, 2400, 2, []], [12000, 9876, 15000, 3, ['burn']], [12000, 5888, 14888, 9, ['poison', 'heal']], [100, 37, 25, 1, ['heal']]];
const HP_SET = (s) => `(() => { const P = G.player, [mx, hp, os, rv, st] = ${JSON.stringify(s)};
  P.permMaxHp = 0; P.recalc(); for (let i = 0; i < 3; i++) { P.permMaxHp += mx - P.stats.maxHp; P.recalc(); }
  P.hp = hp; P.os = os; P.tShields = []; P.revives = rv; for (const k of ['burn', 'poison', 'shock', 'slow']) P.st[k] = st.includes(k) ? 8 : 0;
  if (st.includes('heal')) P.temps.set('regen_test', { t: 9, max: 9, mods: { hpRegen: mx * 0.05 } }); else P.temps.delete('regen_test'); return P.stats.maxHp; })()`; // (heal: health on its way back, its figure beside the HP's)
const HP_RESET = "(() => { const P = G.player; P.permMaxHp = 0; P.recalc(); P.hp = P.stats.maxHp; P.os = 0; P.revives = 3; P.temps.delete('regen_test'); for (const k of ['burn', 'poison', 'shock', 'slow']) P.st[k] = 0; return 1; })()";
const HP_READ = String.raw`(() => {
  const R = (e) => e.getBoundingClientRect(), $ = (id) => document.getElementById(id), bad = [];
  const wrap = R($('hp-wrap')), bars = R($('hp-bars')), hpb = R($('hp-bar')), osb = R($('os-bar')), ht = $('hp-text'), M = document.documentElement.classList.contains('m'), L = M ? R($('hud-bl')) : $('hud-L') ? R($('hud-L')) : null; // (a phone: health stands by itself along the bottom, its own width set by mobile.js hpBox)
  // (the PC's new look, html.nh: the figures stand in one line over the bars, not beside them; the lanterns in the row under them. The HP's two figures
  // are parts of that line, each looked at by itself; the overshield's is not there without one. The big figure begins 2 px of the design out, by its own side bearing)
  const nh = document.documentElement.classList.contains('nh'), sb = nh ? 2 * G.NUI.u() + 0.5 : 1, figs = nh ? [...ht.querySelectorAll('.hp-cur, .hp-max, .hp-os.on, .nh-heal .nh-fc')] : [...ht.children];
  if (nh && !figs.length) bad.push('no figures');
  for (const c of figs) { const rs = c.getClientRects(); if (rs.length > 1) bad.push(c.className + ' on ' + rs.length + ' lines'); const r = R(c); if (getComputedStyle(c).visibility !== 'hidden' && (r.left < wrap.left - sb || r.right > wrap.right + 1 || r.top < wrap.top - 1 || r.bottom > wrap.bottom + 1)) bad.push(c.className + ' out of the block'); }
  const t = R(ht); if (nh ? t.bottom > hpb.top + 1 : t.left < bars.right - 1) bad.push('the figures over the bars (' + Math.round(bars.right - t.left) + ' px)');
  if (wrap.left < -1 || wrap.right > innerWidth + 1 || wrap.bottom > innerHeight + 1) bad.push('the block off the screen');
  if (L && !$('hud-bl').classList.contains('m-moved') && wrap.right > L.right + 1) bad.push('the block wider than its column (' + Math.round(wrap.right - L.right) + ' px)');
  const mid = (r) => (r.top + r.bottom) / 2, n = ht.querySelector('.hp-n'), o = ht.querySelector('.hp-os'), rv = ht.querySelector('.revives');
  if (nh && n && o && o.classList.contains('on') && R(o).left < R(n).right + 1) bad.push('the overshield figure over the HP figure');
  if (nh && $('hud-bl').querySelector('.nh-under') && R($('hud-bl').querySelector('.nh-under')).top < Math.max(hpb.bottom, osb.bottom) - 1) bad.push('the row under the bars over them');
  if (!nh && n && Math.abs(mid(R(n)) - mid(hpb)) > 4) bad.push('the HP figure not level with its bar (' + Math.round(mid(R(n)) - mid(hpb)) + ' px)');
  if (!nh && o && o.classList.contains('on') && Math.abs(mid(R(o)) - mid(osb)) > 5) bad.push('the overshield figure not level with its bar (' + Math.round(mid(R(o)) - mid(osb)) + ' px)');
  if (rv && Math.abs(mid(R(rv)) - mid(M ? osb : hpb)) > (M ? 5 : 4)) bad.push('the lanterns not level with ' + (M ? 'the overshield\'s bar' : 'the HP bar'));
  if (rv && o && o.classList.contains('on') && M && R(rv).left < R(o.querySelector('b')).right + 1) bad.push('the lanterns over the overshield figure');
  if (bars.width < (M && +(ht.querySelector('.hp-max').textContent.replace(/[^0-9]/g, '')) < 1000 ? 58 : 36)) bad.push('the bars squeezed to ' + Math.round(bars.width) + ' px');
  return { bad, txt: ht.textContent.replace(/\s+/g, ' ').trim() };
})()`;
const CLEAR = String.raw`(() => { document.querySelectorAll('#loot-feed > *, #item-cards > *, #toasts > *, #gain-host > *').forEach((e) => e.remove()); const a = document.getElementById('anom-alert'); if (a) a.remove(); G.ui.bossBar(null); return 1; })()`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  try {
    const verify = async (p, name) => {
      if (ONLY && !name.includes(ONLY)) return;
      // (the marks read where the cards are five times a second: ui.js markObstacles)
      await p.frames(4); await sleep(320); await p.frames(3);
      let r = await p.eval(PIECES);
      // (a line come or gone this very moment: the marks slide off it within a quarter of a second. What is still over another then is a fault)
      if (r.bad.length) { const was = r.bad.join(' | '); await sleep(450); await p.frames(3); r = await p.eval(PIECES); if (!r.bad.length) console.log(`     (${name}: for a moment ${was})`); }
      check(r.bad.length === 0 && r.outside.length === 0, `${name}: ${r.n} pieces, none over another${r.bad.length ? ' - ' + r.bad.join(' | ') : ''}${r.outside.length ? ' / outside: ' + r.outside.join(' | ') : ''}`);
      if (SHOTS) await p.shot(path.join(SHOTS, name + '.png'));
      return r;
    };
    // the same, with the wait for the boon screen shown too (it must be seen, and lie over nothing)
    const withWait = async (p, name) => {
      if (ONLY && !name.includes(ONLY)) return;
      await p.eval(WAIT_ON); await sleep(400);
      const r = await verify(p, name);
      if (r) check(r.names.includes('#wait-gauge'), `${name}: the wait's bar is shown`);
      await p.eval(WAIT_OFF); await sleep(300);
    };
    const hpCheck = async (p, name) => {
      if (ONLY && !name.includes(ONLY)) return;
      for (const s of HP_STATES) {
        await p.eval(HP_SET(s)); await p.frames(4); await sleep(150); await p.frames(2);
        const r = await p.eval(HP_READ);
        check(!r.bad.length, `${name}: the health block, max ${s[0]} / HP ${s[1]} / overshield ${s[2]} / lanterns ${s[3]}${s[4].length ? ' / ' + s[4].join(',') : ''} - "${r.txt}"${r.bad.length ? ': ' + r.bad.join(' | ') : ''}`);
        if (SHOTS) await p.shot(path.join(SHOTS, `${name}_hp${s[0]}_${s[2]}.png`));
      }
      if (!name.includes('moved')) await verify(p, `${name}_hp_widest`); // (a block the player has moved may lie where they put it)
      await p.eval(HP_RESET);
    };
    const boot = async (p) => {
      await p.until("window.G && G.game && G.game.state === 'title'", 180000);
      await p.booted();
      // (the size before may have saved its moved health block: the pages share one save)
      await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; delete G.save.data.settings.mLayout; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true; window.dispatchEvent(new Event('resize')); 1");
    };
    const toArea = async (p, n, kind) => {
      await p.eval(`G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(${n}, '${kind}'); 1`);
      await p.until(`G.game.area === ${n} && !!G.game.objective`, 40000);
      await p.running(); await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
    };
    const run = async (p) => {
      await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
      await p.until("!!G.game.run && !!G.world && G.game.area >= 1 && !G.game.run.lobby", 60000);
      await p.running(); await sleep(600);
      await toArea(p, 4, 'combat');
      await p.eval(`(() => { const P = G.player; const bs = G.BUFFS.filter((b) => b.cat !== 'curse' && !b.skill && b.icon).slice(3, 40); let k = 0; for (const b of bs) { if (k >= 12) break; try { P.addBuff(b.id); k++; } catch (e) {} }
        for (const it of G.ITEMS.filter((i) => i.cat !== 'grenade').slice(0, 6)) try { P.addItem(it.id, 3); } catch (e) {}
        G.ui.refreshItems(); return k; })()`);
      await sleep(1200);
    };

    // ---------------- the PC ----------------
    for (const [W, H] of [[1366, 768], [1920, 1080], [2560, 1440]]) {
      const tag = `pc${W}`;
      if (RES && !RES.split(',').includes(tag)) continue;
      process.env.COOP_W = String(W); process.env.COOP_H = String(H);
      const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
      await boot(p);
      if (W === 1366) {
        // the hall of descent
        await p.eval("document.getElementById('t-enter') && document.getElementById('t-enter').click(); 1"); await sleep(2500);
        await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1"); await sleep(1200);
        await verify(p, `${tag}_hall`);
      }
      await run(p);
      await verify(p, `${tag}_combat_solo`);
      await hpCheck(p, `${tag}_health`);
      await withWait(p, `${tag}_wait_solo`);
      await p.eval(LOOT); await p.eval(FEED); await p.eval(CHAT);
      await verify(p, `${tag}_busy_solo`);
      await p.eval(ENRAGE); await p.eval(ALERTS); await sleep(500);
      await verify(p, `${tag}_alerts_solo`);
      // the guide's card over all that: a hint of the first area with a note at its foot (guide.js GD.preview), placed clear of the rest
      await p.eval(GUIDE); await sleep(900);
      await verify(p, `${tag}_guide_solo`);
      await p.eval(GUIDE_OFF);
      await withWait(p, `${tag}_wait_alerts`);
      await p.eval(BANNER_GAIN); await sleep(400);
      await verify(p, `${tag}_banner_gain`);
      await withWait(p, `${tag}_wait_banner_gain`);
      await p.eval("G.ui.bossBar(null); 1");
      for (const n of [1, 2, 3]) {
        await p.eval(TEAM(n)); await p.eval(LOOT); await p.eval(FEED); await p.eval(CHAT); if (n === 1) await p.eval(MARKS); await sleep(300);
        await verify(p, `${tag}_coop${n + 1}`);
        // (a mark that found no room along its edge is put away: ui.js markAvoid. Here there is room for each of them)
        if (!ONLY || `${tag}_coop${n + 1}`.includes(ONLY)) {
          const away = "[...document.querySelectorAll('#coop-marks .cm.mk-under')].filter((e) => e.style.display !== 'none').map((e) => e.textContent.replace(/\\s+/g, ' ').trim())";
          await p.until(`!${away}.length`, 2500).catch(() => 0); const hid = JSON.parse(await p.eval(`JSON.stringify(${away})`));
          check(!hid.length, `${tag}_coop${n + 1}: every mark of the friends is shown (${hid.join(' | ') || 'all'})`);
        }
        if (n === 3) await withWait(p, `${tag}_wait_coop4`);
      }
      await p.eval(LONG_OBJ); await p.eval("G.ui._obOpenUntil = 0; G.ui.update(0.3); 1"); await sleep(400); await p.eval("G.ui._obOpenUntil = 0; G.ui.update(0.3); 1"); await sleep(300);
      // (folded only when the panel, written out, would pass its bound - min(44% of the height, 440 px) - a wide screen may fit it)
      const folded = await p.until("document.getElementById('objective').classList.contains('fold') || document.getElementById('hud-tl').getBoundingClientRect().height <= Math.min(innerHeight * 0.44, 440)", 4000).catch(() => false);
      if (!ONLY) check(folded, `${tag}: a long task folds to one line`);
      await verify(p, `${tag}_long_obj_coop4`);
      await p.eval(ALT_ON); await sleep(500);
      const opened = await p.until("!document.getElementById('objective').classList.contains('fold') && getComputedStyle(document.getElementById('run-meta')).display !== 'none'", 4000).catch(() => false);
      if (!ONLY) check(opened, `${tag}: Alt opens the task and shows the run's numbers`);
      await verify(p, `${tag}_alt_coop4`);
      await p.eval(ALT_OFF); await p.eval(SHORT_OBJ);
      await p.eval(CLEAR); await p.eval(TEAM(0));
      if (W === 1366) {
        // the area cleared (its banner, the lines of what came in)
        await p.eval("(() => { for (const e of G.enemies.list.slice()) if (e.alive) { e.hp = 0; try { G.combat.killEnemy(e, { src: 'bullet' }); } catch (x) {} } if (!G.game.areaCleared) G.game.clearArea({}); return 1; })()");
        await sleep(1500); await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1"); await p.eval(LOOT); await sleep(300);
        await verify(p, `${tag}_cleared`);
        // a shop
        await toArea(p, 5, 'shop'); await sleep(1500);
        await p.eval("(() => { const w = G.world, P = G.player; const it = w.interactables.find((i) => i.type === 'shop' || i.type === 'shopItem' || i.item || i.price !== undefined); if (it) { P.pos.set(it.pos.x + 1.2, P.pos.y, it.pos.z + 1.2); P.yaw = -Math.atan2(it.pos.x - P.pos.x, -(it.pos.z - P.pos.z)); P.pitch = -0.3; } return !!it; })()");
        await sleep(900);
        await verify(p, `${tag}_shop`);
      }
      if (p.errs.length) log('page errors', p.errs.slice(0, 4));
      await p.close();
    }

    // ---------------- a phone, sideways ----------------
    for (const [W, H] of [[844, 390], [667, 375], [932, 430]]) {
      const tag = `m${W}`;
      if (RES && !RES.split(',').includes(tag)) continue;
      process.env.COOP_W = String(W); process.env.COOP_H = String(H);
      const m = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`);
      await m.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true });
      await m.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await boot(m);
      await run(m);
      await m.eval("document.documentElement.classList.add('m-play'); 1");
      await verify(m, `${tag}_combat`);
      await m.eval(GUIDE); await sleep(900);
      await verify(m, `${tag}_guide`);
      // (a banner come while the guide's words are up: the words step aside for it, and come again after it)
      if (!ONLY || `${tag}_guide_banner`.includes(ONLY)) {
        const word = "document.getElementById('tu').classList.contains('on')", free = "!G.ui.bigBusy() && !document.getElementById('gain-host').firstChild";
        check(await m.until(`${free} && ${word}`, 20000).catch(() => false), `${tag}: the guide's words are up with nothing else in the middle`);
        await verify(m, `${tag}_guide_word`);
        await m.eval("G.ui.banner('第2波/3', '— 次の波が現れた —'); 1"); await sleep(500);
        const r = await verify(m, `${tag}_guide_banner`);
        if (r) check(r.names.includes('#banner') && !r.names.includes('#tu.on .tu-row'), `${tag}: the banner stands alone, the guide's words wait`);
        check(await m.until(`${free} && ${word}`, 20000).catch(() => false), `${tag}: the guide's words come again after it`);
      }
      await m.eval(GUIDE_OFF);
      await hpCheck(m, `${tag}_health`);
      // (the health block moved and made larger in the layout editor: mobile.js placePanels)
      await m.eval("(() => { const S = G.save.data.settings; S.mLayout = S.mLayout || {}; S.mLayout.i_bl = { x: 0.3, y: 0.6, s: 1.35 }; window.dispatchEvent(new Event('resize')); return 1; })()"); await sleep(400);
      await hpCheck(m, `${tag}_health_moved`);
      await m.eval("(() => { delete G.save.data.settings.mLayout.i_bl; window.dispatchEvent(new Event('resize')); return 1; })()"); await sleep(400);
      await withWait(m, `${tag}_wait_combat`);
      await m.eval(LOOT); await m.eval(CHAT); await m.eval(TEAM(2)); await m.eval("G.ui.toast('⚠ 精鋭が現れた', 'warn'); 1"); await sleep(300);
      await verify(m, `${tag}_busy_coop3`);
      await m.eval(ALERTS); await sleep(500);
      await verify(m, `${tag}_alerts`);
      // (the longest of the fields' names at the top left: the bars end where it does)
      await m.eval("(() => { const N = G.Run.FIELD_NAME, f = G.Run.field(G.game.area); window.__fn = [f, N[f]]; N[f] = Object.values(N).sort((a, b) => b.length - a.length)[0]; return 1; })()");
      await m.eval(GROUP(3)); await sleep(1300);
      await verify(m, `${tag}_group3`);
      await m.eval("G.Run.FIELD_NAME[__fn[0]] = __fn[1]; 1");
      await m.eval("G.ui.bossBar(null); 1"); await m.eval(ALERTS); await sleep(300);
      await m.eval(BANNER_GAIN); await sleep(400);
      await verify(m, `${tag}_banner_gain`);
      await withWait(m, `${tag}_wait_banner_gain`);
      await m.eval("G.ui.bossBar(null); 1"); await m.eval(CLEAR);
      await m.eval(TEAM(3)); await m.eval(LOOT); await m.eval(CHAT); await sleep(300);
      await verify(m, `${tag}_coop4`);
      await withWait(m, `${tag}_wait_coop4`);
      await m.eval(TEAM(0)); await m.eval(MARKS); await sleep(300);
      await verify(m, `${tag}_marks`);
      await m.eval(LONG_OBJ); await m.eval("G.ui._obOpenUntil = 0; G.ui.update(0.3); 1"); await sleep(400);
      await verify(m, `${tag}_long_obj`);
      await m.eval(SHORT_OBJ);
      const fatal = await m.eval("(() => { const f = document.getElementById('fatal'); return f && getComputedStyle(f).display !== 'none' ? f.textContent.slice(0, 120) : ''; })()");
      check(!fatal && !m.errs.length, `${tag}: no page error ${fatal} ${m.errs.slice(0, 2).join(' / ')}`);
      if (m.errs.length) log('page errors', m.errs.slice(0, 4));
      await m.close();
    }
  } catch (e) { console.error('FAILED', e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();
