'use strict';
// The PC's settings, key settings, controls and data reset: one screen with its index at the left (nui.js, css/nui.css; what is only its own:
// css/nui_sys.css). What each setting may be and does is as it stands in js/ui.js (UI.settings, UI.keyConfig, UI.resetData) and the
// guide's lines are js/guide.js's (G.Guide.LIST); a phone draws those files' own screens. The names of the parts (#s-..., #n-..., .kc-btn,
// #kc-back ...) are the old screens', so whatever asks for them (Esc in game.js, the key wait in input.js, autoq.js, the tests) finds them.
(function () {
  const N = G.NUI; if (!N || !N.on) return;
  const Y = (G.NuSys = {});
  const U = G.U, I = G.input, esc = N.esc;
  const SV = () => G.save.data.settings, UI = () => G.ui, click = () => G.sfx.ui('click');
  let scr = null, gen = 0, back = null, page = 'set', wait = null, topic = 0, kind = 'settings', slim = false;
  const PAGES = [['set', '全般'], ['keys', 'キー'], ['help', '操作'], ['reset', 'データのリセット']];
  const EXIT = { set: 's-back', keys: 'kc-back', help: 'h-back', reset: 'rs-back' };

  // ---------------- 全般 ----------------
  // the numbers: least, most, step, shown as (x100 = percent), unit
  const NUM = { sens: [0.1, 3, 0.001, 1, ''], adsSens: [0.2, 1.5, 0.001, 1, ''], fov: [80, 120, 1, 1, '°'], bright: [0.5, 2, 0.01, 100, '%'], volume: [0, 1, 0.01, 100, '%'], bgm: [0, 1, 0.01, 100, '%'], shake: [0, 1.5, 0.01, 100, '%'], bob: [0, 1.5, 0.01, 100, '%'] };
  const shown = (id, v) => { const [, , st, k] = NUM[id]; return k === 100 ? String(Math.round(v * 100)) : st >= 1 ? String(Math.round(v)) : (+v).toFixed(st < 0.01 ? 3 : 2); };
  const part = (id, v) => { const [a, b] = NUM[id]; return ((v - a) / (b - a) * 100).toFixed(2); };
  const num = (id, label) => { const [a, b, st, k, u] = NUM[id], v = SV()[id]; return `<div class="nz-r num"><span class="nz-w">${label}</span><span class="nz-v"><input type="number" class="set-num" id="n-${id}" min="${a * k}" max="${b * k}" step="${st * k}" value="${shown(id, v)}"><small>${u}</small></span><input type="range" id="s-${id}" min="${a}" max="${b}" step="${st}" value="${v}" style="--k:${part(id, v)}%"></div>`; };
  const flag = (id, label, sub) => `<label class="nz-r flag"><span class="nz-w">${label}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" id="s-${id}"${SV()[id] ? ' checked' : ''}><span class="nz-sw"><b>入</b><b>切</b></span></label>`;
  // (one of a few: the words are pressed; the list itself is kept, unseen, for whatever listens to it)
  const seg = (id, label, l, v, wide) => `<div class="nz-r seg${wide ? ' wide' : ''}"><span class="nz-w">${label}</span><select id="s-${id}" tabindex="-1" aria-hidden="true">${l.map(([a, b]) => `<option value="${a}"${String(a) === String(v) ? ' selected' : ''}>${b}</option>`).join('')}</select><span class="nz-sg">${l.map(([a, b]) => `<button data-set="${id}" data-v="${a}" class="${String(a) === String(v) ? 'on' : ''}" tabindex="-1">${b}</button>`).join('')}</span></div>`;
  const caps = () => { const GM = G.game, hz = GM.screenHz ? GM.screenHz() : 0, cur = GM.fpsCap ? GM.fpsCap() : 0; return [[0, '画面']].concat((GM.FPS_CAPS || []).filter((c) => !hz || c <= hz * 1.03 || c === cur).map((c) => [c, c])); };
  function setHTML() {
    const S = SV(); if (S.askTutorial === undefined) S.askTutorial = true; if (S.motionBlur === undefined) S.motionBlur = true; if (S.bright === undefined) S.bright = 1;
    const col = (t, h) => `<section><h3>${t}</h3>${h}</section>`;
    return `<div class="nz-cols">${col('操作', num('sens', 'マウス感度') + num('adsSens', 'ADS感度倍率') + flag('invertY', '上下反転') + flag('crouchToggle', 'しゃがみ切替式') + flag('autoSprint', '常に走る', `${esc(G.K('sprint'))} で歩く`) + flag('sprintTap', 'スプリント切替式') + flag('castRelease', '狙うスキルは離して発動'))}${
      col('映像', num('bright', '明るさ') + num('fov', '水平視野角') + seg('quality', '画質', [['low', '低'], ['med', '中'], ['high', '高']], S.quality) + seg('fpsCap', 'フレームレートの上限', caps(), G.game.fpsCap ? G.game.fpsCap() : 0, caps().length > 4) + flag('motionBlur', 'モーションブラー') + flag('fullscreen', '開始時フルスクリーン') + num('shake', '画面揺れ') + num('bob', '視点の揺れ'))}${
      col('音・表示', num('volume', '音量') + num('bgm', 'BGM の音量') + flag('dmgNums', 'ダメージ表記') + flag('showFps', 'FPS表示') + flag('showSpeed', '移動速度表示') + flag('askTutorial', '案内を出す'))}</div>`;
  }
  // a row that does nothing under another setting is shown off
  const offRows = () => { const S = SV(); for (const [id, off] of [['sprintTap', !!S.autoSprint], ['motionBlur', S.quality === 'low']]) { const i = scr.querySelector('#s-' + id); if (!i) continue; i.disabled = off; i.closest('.nz-r').classList.toggle('off', off); } };
  function setNum(id, x) {
    const [a, b, st] = NUM[id]; if (!isFinite(x)) { scr.querySelector('#n-' + id).value = shown(id, SV()[id]); return; }
    x = +(Math.round(Math.min(b, Math.max(a, x)) / st) * st).toFixed(3); SV()[id] = x;
    const r = scr.querySelector('#s-' + id); r.value = x; r.style.setProperty('--k', part(id, x) + '%'); scr.querySelector('#n-' + id).value = shown(id, x);
    if (id === 'volume') G.sfx.setVolume(x); if (id === 'bgm' && G.bgm) G.bgm.setVolume(x); if (id === 'bright' && G.game.applyBright) G.game.applyBright();
    G.save.write();
  }
  function onChange(e) {
    const t = e.target, id = (t.id || '').slice(2), S = SV(); if (page !== 'set' || !id) return;
    if (t.classList.contains('set-num')) setNum(id, parseFloat(t.value) / NUM[id][3]);
    else if (t.type === 'checkbox') { S[id] = t.checked; G.save.write(); offRows(); click(); }
    else if (t.nodeName === 'SELECT') { if (id === 'quality') { S.quality = t.value; G.save.write(); G.game.applyQuality(); offRows(); } else { S.fpsCap = +t.value; G.save.write(); } for (const b of t.parentNode.querySelectorAll('[data-set]')) b.classList.toggle('on', b.dataset.v === t.value); }
  }

  // ---------------- キー ----------------
  // each action has two places: pressed, the next key, wheel or side button goes there (Esc: as it was; the right button empties it). A key
  // another action has is taken from that one
  const ORDER = [['forward', 'back', 'left', 'right', 'jump', 'sprint', 'crouch', 'grapple', 'interact', 'flask', 'item1', 'status', 'inventory'], ['skill1', 'skill2', 'skill3', 'skill4', 'skill5', 'reload', 'grenade', 'cycleGrenade', 'w1', 'w2', 'w3', 'inspect', 'zoom', 'ping']];
  const NAME = { status: 'インベントリ', inventory: 'インベントリ 2・加護の選択', crouch: 'しゃがみ・パイルドライバー', sprint: 'スプリント・歩き', reload: 'リロード・近接防御' };
  const SUB = { zoom: () => '可変スコープ用・ADS中はスプリントも可', forward: () => '空中で押すと視点の向きへ曲がる', jump: () => '長押しでよじ登る・壁際で壁ジャンプ', sprint: () => (SV().autoSprint ? '押している間 歩く' : SV().sprintTap === false ? '押している間 走る' : '1回押すと走り続ける'), crouch: () => '走行中はスライディング', grapple: () => '長押しで巻き取り・ジャンプで解除', reload: () => '近接武器は長押しで近接防御', grenade: () => '長押しで選択ホイール', flask: () => '長押しで薬瓶・救急キット・酒を選択', item1: () => '長押しで選択ホイール' };
  const nameOf = (a) => NAME[a] || I.bareName((I.BIND_LIST.find((b) => b[0] === a) || [a, a])[1]);
  // (a long one on two lines: ホイールクリック)
  const capOf = (c) => { const n = c ? (/^(Shift|Control|Alt)Right$/.test(c) ? '右 ' : '') + esc(I.codeName(c)) : ''; return n.length > 7 ? `<small>${n.replace(/(?=クリック)/, '<br>')}</small>` : n; };
  const slot = (a, i) => { const w = wait && wait.a === a && wait.i === i, c = I.slots(a)[i]; return `<button class="kc-btn${w ? ' wait' : c ? '' : ' none'}" data-a="${a}" data-i="${i}" tabindex="-1">${w ? '入力待ち' : capOf(c)}</button>`; };
  function keysHTML() {
    const all = I.BIND_LIST.map((b) => b[0]), cols = ORDER.map((l) => l.filter((a) => all.includes(a))); for (const a of all) if (!cols[0].includes(a) && !cols[1].includes(a)) cols[cols[0].length > cols[1].length ? 1 : 0].push(a);
    const row = (a) => `<div class="nz-k" data-k="${a}"><span class="nz-w">${esc(nameOf(a))}${SUB[a] ? `<small>${SUB[a]()}</small>` : ''}</span>${slot(a, 0)}${slot(a, 1)}</div>`;
    const fix = [['左クリック', '射撃・連撃'], ['右クリック', 'ADS・重撃'], ['ホイール', '武器の切り替え'], ['Enter', 'チャット'], ['Alt', 'カーソル'], ['Esc・I', 'ポーズ']];
    return `<div class="nz-keys">${cols.map((l) => `<div>${l.map(row).join('')}</div>`).join('')}</div><div class="nz-fix">${fix.map(([k, w]) => `<span>${N.key(k)}${w}</span>`).join('')}</div>`;
  }
  const snap = () => { const S = SV(); S.keys = S.keys || {}; for (const [a] of I.BIND_LIST) if (!Array.isArray(S.keys[a])) S.keys[a] = I.slots(a); };
  const done = () => { const P = G.player, W = UI(); I.applyBinds(); G.save.write(); if (W.buildAbilityRow && P && P.skills) W.buildAbilityRow(); if (P && P.weapons && W.el && W.el.wSlots) W.refreshWeapon(); };
  // (only the places that say something else now are written: a key pressed redraws nothing around it)
  function keys() {
    I.capturing = !!wait;
    for (const b of scr.querySelectorAll('.kc-btn')) { const t = document.createElement('i'); t.innerHTML = slot(b.dataset.a, +b.dataset.i); const n = t.firstChild; if (b.className !== n.className) b.className = n.className; if (b.innerHTML !== n.innerHTML) b.innerHTML = n.innerHTML; }
    foot();
  }
  function onKey(e) {
    if (!scr || UI().gone(scr, gen) || !scr.querySelector('.nz-in')) { window.removeEventListener('keydown', onKey, true); return; }
    if (wait) {
      e.preventDefault(); e.stopPropagation(); if (e.code === 'Escape') { wait = null; keys(); return; }
      const { a, i } = wait, code = e.code, S = SV(); wait = null;
      if (I.slots(a)[1 - i] === code) { click(); UI().toastSmall(`${I.codeName(code)} は割り当て済みです`); keys(); return; }
      snap(); const lost = [];
      for (const [b] of I.BIND_LIST) for (let j = 0; j < 2; j++) if (b !== a && S.keys[b][j] === code) { S.keys[b][j] = null; lost.push(nameOf(b)); }
      S.keys[a][i] = code; done(); G.sfx.ui('select'); if (lost.length) UI().toastSmall(`${I.codeName(code)} を「${lost.join('」「')}」から外しました`); keys(); return;
    }
    const f = document.activeElement; if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || (f && f.type === 'number')) return;
    const d = { KeyQ: -1, KeyE: 1 }[e.code]; if (d && !slim) { e.preventDefault(); e.stopImmediatePropagation(); const l = PAGES.map((p) => p[0]); go(l[(l.indexOf(page) + d + l.length) % l.length]); return; }
    const v = { ArrowUp: -1, ArrowDown: 1, KeyW: -1, KeyS: 1 }[e.code], w = { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1 }[e.code]; if (page === 'help' && (v || w)) { e.preventDefault(); e.stopImmediatePropagation(); const n = topics().length; if (w) pickTopic((topic + w + n) % n); else if (rowsOf().length) stepRow(v); }
  }

  // ---------------- 操作 ----------------
  // the kinds at the left, a kind's controls with their keys (js/guide.js G.Guide.LIST), and the soldier doing the one under the pointer
  // (js/moves.js on js/nuiclass.js' stage). What has no key to press is said in lines
  let row = 0;
  const topics = () => (G.Guide && G.Guide.LIST) || [], rowsOf = () => { const t = topics()[topic] || topics()[0]; return t.rows ? t.rows() : []; }, first = () => Math.max(0, rowsOf().findIndex((r) => !r.h));
  // (the lines of guide.js: a key first, then what it does, and a second after a wide space)
  const line = (t) => `<li>${t.split('　').map((x) => `<span>${x}</span>`).join('')}</li>`;
  const opHTML = (r, i) => (r.h ? `<h4>${esc(r.h)}</h4>` : `<button class="nz-op${i === row ? ' on' : ''}" data-op="${i}" tabindex="-1">${N.LAMP}<span class="nz-on">${esc(r.t)}${r.n ? `<small>${esc(r.n)}</small>` : ''}</span><span class="tu nz-ky">${r.hold ? '<em>長押し</em>' : ''}${G.Prompt.keys(r.k)}</span></button>`);
  const topicHTML = () => { const t = topics()[topic] || topics()[0], l = rowsOf(), w = t.lines(); return l.length ? `<div class="nz-ops">${l.map(opHTML).join('')}${w.length ? `<ul class="nz-also">${w.map(line).join('')}</ul>` : ''}</div>` : `<h3>${esc(t.name)}</h3><ul>${w.map(line).join('')}</ul>`; };
  const helpHTML = () => `<div class="nz-topics">${topics().map((t, i) => `<button class="nz-tp${i === topic ? ' on' : ''}" data-tp="${i}" tabindex="-1">${N.LAMP}${esc(t.name)}</button>`).join('')}</div><div class="nz-lines${rowsOf().length ? ' ops' : ''}" id="nz-lines">${topicHTML()}</div>`;
  function figure() {
    const f = scr.querySelector('#nz-fig'), r = page === 'help' && rowsOf()[row], NC = G.NuClass;
    if (G.SP && f) { f.classList.toggle('on', !!r); UI().put(f, r ? G.Prompt.demo(r) : ''); return; } // (a phone: the finger that does it)
    if (!f || !NC || !NC.show || !G.Moves) return;
    f.classList.toggle('on', !!r); if (!r) { f.textContent = ''; return; }
    if (f.querySelector('canvas')) NC.move(r.id); else NC.show('soldier', f, { move: r.id });
  }
  function pickTopic(i) { if (i === topic) return; topic = i; row = first(); click(); for (const b of scr.querySelectorAll('.nz-tp')) b.classList.toggle('on', +b.dataset.tp === i); const l = scr.querySelector('#nz-lines'); l.classList.toggle('ops', !!rowsOf().length); UI().put(l, topicHTML()); figure(); }
  function pickRow(i) { const l = rowsOf(); if (i === row || !l[i] || l[i].h) return; const same = l[i].id === (l[row] || {}).id; row = i; for (const b of scr.querySelectorAll('.nz-op')) b.classList.toggle('on', +b.dataset.op === i); if (!same) figure(); }
  const stepRow = (v) => { const l = rowsOf(); if (!l.length) return; let i = row; do i = (i + v + l.length) % l.length; while (l[i].h); click(); pickRow(i); };
  // the prologue again (in the hall, alone); the first run's words from the beginning
  function again() { G.sfx.ui('select'); G.Guide.hints(); UI().toast('次のランからヒントを出す', 'good'); if (slim) leave(); }
  function drill() { leave(); G.Guide.priest(); }
  function replay() { const b = back; wait = null; window.removeEventListener('keydown', onKey, true); if (b) b(); G.Guide.replay(); }

  // ---------------- データのリセット ----------------
  // What goes and what stays is what G.save.reset (js/util.js, js/meta.js) does. OWN: kept beside the progress in the save (guide, armStars,
  // noPick, armory) and gone with all of it only. PALS: a key of their own (js/coop/friends.js), touched by none of the three
  const PROG = '図鑑・記録・クリア履歴・功績と強化・ランの振り返り・中断したラン', SETS = '操作感度・音量・画質・表示・キー配置', OWN = '案内の進み・優先する能力・今後は拾わない・武器棚の組み合わせ', PALS = 'フレンド・フレンドとの記録・名前とフレンドコード';
  const KIND = { settings: ['設定のみ', [SETS], [PROG, OWN, PALS]], progress: ['プレイ進捗のみ', [PROG], [SETS, OWN, PALS]], all: ['全て', [SETS, PROG, OWN], [PALS]] };
  const inRun = () => !!(G.game && G.game.run && G.game.state !== 'title');
  const eraseHTML = () => { const [, a, b] = KIND[kind], l = (t, x, c) => `<dt class="${c}">${t}</dt>${x.map((y) => y.split('・').map((z) => `<dd>${z}</dd>`).join('')).join('') || '<dd class="none">なし</dd>'}`; return `<dl class="gone">${l('消える', a, 'red')}</dl><dl>${l('残る', b, '')}</dl>`; };
  const resetHTML = () => `<div class="nz-kinds">${Object.entries(KIND).map(([k, [t]]) => `<button class="nz-tp${k === kind ? ' on' : ''}" data-k="${k}" tabindex="-1">${N.LAMP}${t}</button>`).join('')}</div><div class="nz-erase" id="nz-erase">${eraseHTML()}</div><div class="nz-act">${N.btn({ id: 'rs-go', label: 'リセットする', cls: 'red' })}</div>`;
  function askReset() {
    const k = kind, b = back, s0 = slim;
    UI().choice(`${KIND[k][0].replace('のみ', '')}をリセット`, `この操作は元に戻せない${inRun() ? '<br>プレイ中のランはそのまま終了' : ''}`, [{ icon: '⚠', label: 'リセットする', gone: true, sub: 'リセット後に再読み込み', key: 'reset-yes', onPick: () => {
      G.sfx.ui('select'); G.save.reset(k); if (G.game) G.game.state = 'title'; UI().screen(N.page({ id: 'reset-done', body: '<div class="nu-ask nu-in"><div class="nu-ttl">リセットしました</div><div class="nu-say">再読み込みします</div></div>', veil: 'still' }), 'nu-scr dim'); setTimeout(() => location.reload(), 500);
    } }], () => Y.open('reset', b, s0));
  }

  // ---------------- the screen ----------------
  const HTML = { set: setHTML, keys: keysHTML, help: helpHTML, reset: resetHTML };
  function foot() {
    const q = slim ? [] : [['Q・E', '切り替え']], l = page === 'keys' ? (wait ? [['Esc', '取り消し']] : q.concat([['クリック', '入力'], ['右クリック', '空にする']])) : page === 'help' ? q.concat([['A・D', '分類'], ['W・S', '操作']]) : q;
    UI().put(scr.querySelector('#nz-foot'), l.map(([k, w]) => `<span><b>${k}</b>${w}</span>`).join(''));
  }
  // the row under a page: the way out, and the keys' own - asked for once more in its place (the list stays as it is): what stops it stands
  // where the first press was
  let ask = false; const inHall = () => !!(G.Lobby && G.Lobby.active);
  function outs() {
    const GD = G.Guide, b = page === 'help' ? (GD.hallActive && GD.hallActive() ? N.btn({ id: 'nz-quit', label: '案内をやめる' }) : '') + (GD.canReplay && GD.canReplay() && inHall() ? N.btn({ id: 'nz-pro', label: '序章をもう一度' }) : '') + (GD.canPriest && GD.canPriest() ? N.btn({ id: 'nz-priest', label: '神官の練習' }) : '') + N.btn({ id: 'nz-again', label: '最初のランのヒントを最初から' }) : page !== 'keys' ? '' : ask ? `<span class="nz-ask">全てのキーが対象</span>${N.btn({ id: 'kc-yes', label: '初期設定に戻す', cls: 'red' })}${N.btn({ id: 'kc-no', label: 'キャンセル' })}` : N.btn({ id: 'kc-reset', label: '初期設定に戻す' });
    UI().put(scr.querySelector('#nz-out'), b + N.btn({ id: EXIT[page], label: G.HallUI ? G.HallUI.leaveWord(back) : '戻る', key: 'Esc' })); scr.querySelector('#' + EXIT[page]).onclick = () => { G.sfx.ui('back'); leave(); };
  }
  function draw() {
    const s = scr; I.capturing = false; wait = null; ask = false;
    for (const b of s.querySelectorAll('.nz-m')) b.classList.toggle('on', b.dataset.p === page);
    const box = s.querySelector('#nz-body'); if (box.dataset.p !== page) { box.dataset.p = page; box.classList.remove('nu-in'); void box.offsetWidth; box.classList.add('nu-in'); box.textContent = ''; } UI().put(box, HTML[page]());
    outs();
    if (page === 'set') offRows(); foot(); figure();
  }
  function go(p) { if (p === page) return; page = p; click(); draw(); }
  function leave() { wait = null; I.capturing = false; window.removeEventListener('keydown', onKey, true); const b = back; if (b) b(); }
  // p: which page; only: that page alone, without the index (the guide's own station in the hall)
  Y.open = function (p, b, only) {
    page = p; back = b; slim = !!only; wait = null; if (p === 'help' && only !== undefined) topic = 0; row = first();
    const s = (scr = UI().screen(N.page({ id: only ? 'sys-one' : 'sys', cls: 'nz' + (only ? ' one' : ''), title: only ? (p === 'help' ? '手引き' : (PAGES.find((x) => x[0] === p) || [])[1]) : '設定', veil: 'still',
      body: `<i class="nz-side"></i>${only ? '' : `<nav class="nz-menu">${PAGES.map(([k, t]) => `<button class="nz-m" data-p="${k}" tabindex="-1">${N.LAMP}${t}</button>`).join('')}</nav>`}<div class="nz-fig" id="nz-fig"></div><div class="nz-in"><div id="nz-body"></div></div><div class="nu-foot" id="nz-foot"></div><div class="nz-ver">${esc(UI().version ? UI().version() : '')}</div><div class="nz-out" id="nz-out"></div>` }), 'nu-scr dim'));
    gen = s._gen;
    s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    s.onclick = (e) => {
      const q = (c) => e.target.closest(c); let b1;
      if ((b1 = q('.nz-m'))) go(b1.dataset.p);
      else if ((b1 = q('[data-set]'))) { const x = s.querySelector('#s-' + b1.dataset.set); if (x.value !== b1.dataset.v) { x.value = b1.dataset.v; click(); x.dispatchEvent(new Event('change', { bubbles: true })); } }
      else if ((b1 = q('.kc-btn'))) { click(); wait = { a: b1.dataset.a, i: +b1.dataset.i }; keys(); }
      else if (q('#kc-reset')) { click(); ask = true; outs(); }
      else if (q('#kc-no')) { click(); ask = false; outs(); }
      else if (q('#kc-yes')) { G.sfx.ui('select'); SV().keys = {}; wait = null; ask = false; done(); keys(); outs(); }
      else if ((b1 = q('[data-tp]'))) pickTopic(+b1.dataset.tp); else if ((b1 = q('[data-op]'))) pickRow(+b1.dataset.op); else if (q('#nz-again')) again(); else if (q('#nz-pro')) replay(); else if (q('#nz-priest')) drill(); else if (q('#nz-quit')) { click(); G.Guide.quit(); if (slim) leave(); else draw(); }
      else if ((b1 = q('[data-k].nz-tp'))) { if (kind !== b1.dataset.k) { kind = b1.dataset.k; click(); for (const x of s.querySelectorAll('.nz-tp')) x.classList.toggle('on', x === b1); UI().put(s.querySelector('#nz-erase'), eraseHTML()); } }
      else if (q('#rs-go')) { click(); askReset(); }
    };
    s.onmouseover = (e) => { const b1 = page === 'help' && e.target.closest('[data-op]'); if (b1) pickRow(+b1.dataset.op); };
    s.oncontextmenu = (e) => { const b1 = e.target.closest('.kc-btn'); if (!b1) return; e.preventDefault(); snap(); SV().keys[b1.dataset.a][+b1.dataset.i] = null; wait = null; done(); click(); keys(); };
    s.oninput = (e) => { if (e.target.type === 'range') setNum(e.target.id.slice(2), +e.target.value); };
    s.onchange = onChange;
    s.onkeydown = (e) => { if (e.target.classList.contains('set-num') && e.key === 'Enter') e.target.blur(); };
    window.removeEventListener('keydown', onKey, true); window.addEventListener('keydown', onKey, true);
    draw(); return s;
  };
})();
