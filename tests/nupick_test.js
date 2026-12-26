'use strict';
// The PC's choosing screens (js/nuipick.js, js/nui.js, css/nui.css): how a card is taken, and that everything they may have to say fits.
//  a  a boon: nothing chosen as it comes up; one press chooses, the same one again takes; the numbers likewise, another number chooses anew;
//     a key held down counts once; the wheel, the arrows, Enter and Space do nothing and the weapon in hand stays; the button under the
//     card; the reroll keeps the screen's nodes; Tab looks into the bag and back
//  b  the others: a transmutation, a relic for a relic, a skill for a skill (Esc keeps what is held), the posters (two of three), the list
//  c  every boon there is, every 秘伝, every poster and skill on a card, none chosen and chosen, 1920x1080 and 1280x720: no word cut or over
//     another, no card higher than its room
//  d  a phone: the same parts set out for a hand (js/nuisp.js), a press lights a card and the button takes it; ?sp=0 keeps the older screens
// Lines: "ok   what" / "FAIL what". Run alone, muted: node tests/nupick_test.js [parts, as ab]     (all of it: about three minutes)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9937, PART = process.argv[2] || 'abcd';
let bad = 0;
const check = (c, t) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + t); return !!c; };
const HELP = `(() => { const P = G.player, GM = G.game, UI = G.ui, Q = window.__q = {};
  GM.dev = Object.assign(GM.dev || {}, { god: true });
  Q.off = () => { UI._buffApi = null; if (G.InvUI.isOpen()) G.InvUI.close(); UI.clearScreen(); GM.state = 'playing'; return 1; };
  Q.st = () => { const c = [...document.querySelectorAll('#screens .nu-card:not(.np-new)')], go = document.querySelector('#screens .nu-pickgo'); return { n: c.length, on: c.map((e, i) => e.classList.contains('on') ? i : -1).filter((i) => i >= 0).join(), go: !!go && !go.classList.contains('none'), key: go ? go.querySelector('kbd').textContent : '', state: GM.state, w: P.wIdx, melee: P.meleeMode, got: Q.got, scr: !!document.querySelector('#screens > .screen') }; };
  Q.mid = (s, i) => { const e = [...document.querySelectorAll(s)][i || 0]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  Q.boons = (l, o) => { Q.off(); Q.got = null; Q.rr = 0; GM.state = 'buff'; G.input.exitLock(); const show = (l) => UI.buffSelect(l, Object.assign({ reroll: { free: 1, cost: 200, afford: true }, onPick: (b) => { Q.got = b.id; UI.clearScreen(); GM.state = 'playing'; }, onReroll: () => { Q.rr++; show(l.slice().reverse()); } }, o || {})); show(l); return 1; };
  // words cut, words over one another, a card that does not hold what it says
  Q.look = () => { const R = document.querySelector('#screens .nu'), out = [], T = [], W = innerWidth, H = innerHeight; if (!R) return ['no screen'];
    const w = document.createTreeWalker(R, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const t = n.nodeValue.trim(), e = n.parentElement; if (!t || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue; const r = document.createRange(); r.selectNodeContents(n); for (const b of r.getClientRects()) { if (b.width < 1) continue; if (b.left < -1 || b.right > W + 1 || b.top < -1 || b.bottom > H + 1) out.push('out of the window: ' + t.slice(0, 16)); const m = b.height * .18; T.push({ t: t.slice(0, 14), l: b.left, r: b.right, a: b.top + m, b: b.bottom - m, e }); } }
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const p = T[i], q = T[j]; if (p.e === q.e) continue; if (Math.min(p.r, q.r) - Math.max(p.l, q.l) > 1.5 && Math.min(p.b, q.b) - Math.max(p.a, q.a) > 1.5) out.push('over: ' + p.t + ' / ' + q.t); }
    const top = document.querySelector('.nu-top').getBoundingClientRect().bottom;
    for (const c of R.querySelectorAll('.nu-card')) { const r = c.getBoundingClientRect(), nm = c.querySelector('.nu-name').textContent; if (r.top < top) out.push('into the title: ' + nm + ' ' + Math.round(top - r.top)); for (const e of c.querySelectorAll('.nu-card-in, .nu-card-ft, .nu-name, .nu-kind > *')) { const q = e.getBoundingClientRect(); if (q.width && (q.bottom > r.bottom + 1 || q.right > r.right + 1 || q.left < r.left - 1)) out.push('off the card: ' + nm + ' ' + e.className); } }
    return [...new Set(out)]; };
  return 1; })()`;

// what is really on the page: whether what the inventory is made of is seen (its boxes for the weapons, its bag, its figure's place), or the cards
const OVER = `(() => { const see = (q) => { const o = document.querySelector(q); if (!o) return ''; const b = o.getBoundingClientRect(), c = getComputedStyle(o), at = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); let op = 1; for (let e = o; e; e = e.parentElement) op *= +getComputedStyle(e).opacity; return b.width > 4 && c.visibility === 'visible' && op > 0.5 && at && at.closest('#inv-ui, .nu-scr') === o.closest('#inv-ui, .nu-scr') ? 1 : 0; };
  const l = [['#inv-ui .iv-wbox', '.nu-card:nth-child(1)'], ['#inv-ui .iv-grid', '.nu-card:nth-child(2)'], ['#inv-ui .iv-eq', '.nu-card:nth-child(3)']]; return l.map(([a, b]) => { const x = see(a), y = see(b); return x && !y ? 'inv' : y && !x ? 'cards' : x && y ? 'both' : 'none'; }).join(); })()`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const boot = async (o) => {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?${o.phone ? 'mobile=1' + (o.old ? '&sp=0' : '') : 'pc=1'}`);
    await p.send('Emulation.setDeviceMetricsOverride', { width: o.w || 1920, height: o.h || 1080, deviceScaleFactor: 1, mobile: false });
    await p.until("window.G && G.game && G.game.state === 'title'", 120000); await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await p.running(undefined, 120000); await sleep(800);
    return p;
  };
  const key = async (p, code, o) => { const k = /^Digit/.test(code) ? code.slice(5) : code === 'Space' ? ' ' : /^Key/.test(code) ? code.slice(3).toLowerCase() : code, vk = { Enter: 13, Escape: 27, Tab: 9, Space: 32, ArrowLeft: 37, ArrowRight: 39, KeyR: 82 }[code] || code.charCodeAt(5); const e = { code, key: k, windowsVirtualKeyCode: vk }; await p.send('Input.dispatchKeyEvent', Object.assign({ type: 'rawKeyDown' }, e)); if (o && o.hold) for (let i = 0; i < 4; i++) await p.send('Input.dispatchKeyEvent', Object.assign({ type: 'rawKeyDown', autoRepeat: true }, e)); await p.send('Input.dispatchKeyEvent', Object.assign({ type: 'keyUp' }, e)); await sleep(90); };
  const click = async (p, s, i) => { const q = JSON.parse(await p.eval(`JSON.stringify(__q.mid(${JSON.stringify(s)}, ${i || 0}))`)); if (!q) throw new Error('nothing at ' + s); await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: q.x, y: q.y }); for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x: q.x, y: q.y, button: 'left', clickCount: 1 }); await sleep(90); };
  const st = async (p) => JSON.parse(await p.eval('JSON.stringify(__q.st())')), j = (o) => JSON.stringify(o);
  let p = null;
  try {
    if (/[abc]/.test(PART)) { p = await boot({}); await p.eval(HELP); }
    const CARD = '#screens .nu-card:not(.np-new)', FOUR = "G.BUFFS.filter((b) => b.cat === 'relic' || b.max === 1).slice(0, 4)";
    if (/a/.test(PART)) {
      await p.eval(`__q.boons(${FOUR})`); await sleep(900); let s = await st(p); const w0 = s.w;
      check(s.n === 4 && s.on === '' && !s.go, 'a boon: nothing chosen as it comes up ' + j(s));
      for (const k of ['Enter', 'Space', 'ArrowRight', 'ArrowLeft']) await key(p, k);
      await p.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 900, y: 500, deltaX: 0, deltaY: 240 }); await sleep(150); s = await st(p);
      check(s.on === '' && !s.got && s.state === 'buff', 'Enter, Space, the arrows and the wheel: nothing ' + j(s));
      await click(p, CARD, 1); s = await st(p); check(s.on === '1' && s.go && s.key === '2' && !s.got, 'one press chooses, the button under it has its number ' + j(s));
      for (const k of ['Enter', 'Space']) await key(p, k); await sleep(400); s = await st(p); check(s.on === '1' && !s.got, '...and Enter or Space take nothing ' + j(s));
      await click(p, CARD, 3); s = await st(p); check(s.on === '3' && !s.got, 'another one pressed: that one now ' + j(s));
      await click(p, CARD, 3); await sleep(500); s = await st(p); check(!!s.got && s.state === 'playing' && !s.scr, 'the same one again takes it ' + j(s));
      await p.eval(`__q.boons(${FOUR})`); await sleep(900);
      await key(p, 'Digit2', { hold: true }); s = await st(p); check(s.on === '1' && !s.got, 'a number chooses, held down it does not take ' + j(s));
      await key(p, 'Digit1'); s = await st(p); check(s.on === '0' && !s.got, 'another number: that one ' + j(s));
      await key(p, 'Digit1'); await sleep(500); s = await st(p); check(!!s.got && s.state === 'playing' && s.w === w0 && !s.melee, 'the same number again takes it, the weapon in hand stays ' + j(s));
      await p.eval(`__q.boons(${FOUR}); window.__n0 = document.querySelector('#screens > .screen'); window.__c0 = document.querySelector('${CARD}'); 1`); await sleep(700); await key(p, 'Digit3');
      await key(p, 'KeyR'); await p.until('__q.rr > 0', 4000).catch(() => {}); await sleep(100); s = JSON.parse(await p.eval("JSON.stringify(Object.assign(__q.st(), { rr: __q.rr, same: __n0 === document.querySelector('#screens > .screen') && __c0 === document.querySelector('" + CARD + "') }))"));
      check(s.rr === 1 && s.same && s.on === '', 'R rerolls: the same nodes, nothing chosen ' + j(s));
      await click(p, '#bs-reroll'); await sleep(300); check((await p.eval('__q.rr')) === 2, 'the button too');
      await key(p, 'Tab'); await sleep(900); const inv = await p.eval('G.InvUI.isOpen()'), over = await p.eval(OVER); await key(p, 'Digit2'); s = await st(p); check(inv && s.on === '', 'Tab: the bag, and a number there is not a card ' + j(s));
      check(over === 'inv,inv,inv', `...and it is seen, over the cards (${over})`);
      await p.eval('G.InvUI.close(); 1'); await sleep(500); s = await st(p); const back = await p.eval(OVER); check(s.n === 4 && s.state === 'buff' && back === 'cards,cards,cards', `back to the cards (${back}) ` + j(s));
      // (the same by its button, and closed by the way back)
      await click(p, '#bs-inv'); await sleep(900); const o2 = await p.eval(OVER); await click(p, '#iv-peekback'); await sleep(500); const b2 = await p.eval(OVER); check(o2 === 'inv,inv,inv' && b2 === 'cards,cards,cards', `the button under the cards: the bag seen (${o2}), and the cards again (${b2})`);
      await key(p, 'Digit4'); await click(p, '#screens .nu-pickgo'); await sleep(500); s = await st(p); check(!!s.got && s.state === 'playing', 'the button under the card takes it ' + j(s));
    }
    if (/a/.test(PART)) {
      // the colours of the numbers: a stat that is better lower, outside brackets and in them (a pair, a list of three, after a comma), and the same as the plain text's
      const good = ['クールタイム-2%。', '被ダメージ-10%。', '反動-12%。', 'リロード時間-15%。'].flatMap((x) => { const w = x.slice(0, -1), up = w.replace('-', '+'); return [[w + '。', '-'], [up + '。', '+'], ['レベル+1（効果量UP・' + w + '）', '-'], ['レベル+1（効果量UP、' + up + '）', '+'], ['強化（与ダメージ+5%・' + w + '・最大HP+10）', '-']]; });
      const r = JSON.parse(await p.eval(`JSON.stringify((() => { const T = (h) => [...h.matchAll(/<b class="cd-n( up| dn)?">([^<]*)/g)].map((x) => [x[2], (x[1] || '').trim()]), out = [];
        for (const [t, s] of ${JSON.stringify(good)}) { const l = T(G.NuPick.words(t)), q = l.find(([n]) => /%$/.test(n) && n !== '+5%'); if (!q || q[1] !== (s === '-' ? 'up' : 'dn')) out.push(t + ' ' + JSON.stringify(l)); }
        const all = [G.BUFFS, G.SKILLS, G.ITEMS, G.WEAPONS, G.MELEE, G.ARMOR].flat().map((x) => x && x.desc).filter(Boolean).concat('命中した敵に鈍化（移動速度-10%・攻撃速度-10%・耐性-10%）');
        for (const t of all) { const a = JSON.stringify(T(G.U.descHTML(t))), b = JSON.stringify(T(G.NuPick.words(t))); if (a !== b) out.push(t + ' ' + b); }
        return { n: all.length, out }; })())`));
      check(r.n > 300 && !r.out.length, `the numbers' colours: better lower is green, in brackets too (${good.length} made up, ${r.n} texts) ${r.out.slice(0, 6).join(' / ')}`);
    }
    if (/b/.test(PART)) {
      await p.eval("__q.off(); __q.got = null; G.game.state = 'modal'; const l = G.ITEMS.filter((x) => x.rarity === 'rare').slice(0, 3); G.ui.cardSelect(l.map((d, i) => ({ icon: d.icon, label: d.name, rar: 'rare', d, onPick: () => { __q.got = i; __q.off(); } })), {}); 1"); await sleep(700);
      await key(p, 'Escape'); let s = await st(p); check(s.scr && s.got == null, 'a transmutation: Esc does not leave it ' + j(s));
      await key(p, 'Digit2'); await key(p, 'Digit2'); await sleep(600); s = await st(p); check(s.got === 1 && s.state === 'playing', '...two presses take ' + j(s));
      const REL = "const R = G.BUFFS.filter((b) => b.cat === 'relic'); for (const [id] of [...G.player.buffs]) if (G.BUFF_BY_ID[id].cat === 'relic') G.player.buffs.delete(id); for (const b of R.slice(0, 3)) G.player.buffs.set(b.id, 1); __q.out = 0; __q.back = 0; __q.done = 0;";
      await p.eval(`__q.off(); { ${REL} G.game.relicSwap(R[5], { cancelLabel: '受け取らない', onDone: () => { __q.done++; }, onCancel: () => { __q.out++; }, onBack: () => { __q.back++; __q.off(); } }); } 1`); await sleep(700);
      await key(p, 'Digit2'); await key(p, 'Digit2'); await sleep(600); let r = JSON.parse(await p.eval("JSON.stringify({ done: __q.done, st: G.game.state, has: G.BUFFS.filter((b) => b.cat === 'relic').slice(0, 6).map((b) => G.player.buffs.has(b.id) ? 1 : 0).join('') })")); check(r.done === 1 && r.has === '101001', 'a relic for a relic: the second given up for the new ' + j(r));
      await p.eval(`__q.off(); { ${REL} G.game.relicSwap(R[5], { cancelLabel: '受け取らない', onDone: () => { __q.done++; }, onCancel: () => { __q.out++; }, onBack: () => { __q.back++; __q.off(); } }); } 1`); await sleep(500); await click(p, '#np-out'); await sleep(200);
      r = JSON.parse(await p.eval('JSON.stringify({ out: __q.out, back: __q.back, done: __q.done })')); check(r.out === 1 && !r.back && !r.done, '...turned down ' + j(r));
      await p.eval(`__q.off(); { ${REL} G.game.relicSwap(R[5], { cancelLabel: '受け取らない', onCancel: () => { __q.out++; }, onBack: () => { __q.back++; __q.off(); } }); } 1`); await sleep(500); await key(p, 'Escape'); await sleep(200);
      r = JSON.parse(await p.eval('JSON.stringify({ out: __q.out, back: __q.back })')); check(!r.out && r.back === 1, '...Esc goes back to the choice before ' + j(r));
      const SK = "const S = G.SKILLS.filter((s) => !s.ult); for (let i = 1; i < 5; i++) G.player.skills[i] = G.abilities.makeSlot(S[i].id); __q.pk = null; __q.keep = 0; G.game.skillSwap(S[9].id, { trade: true, onPick: (i) => { __q.pk = i; }, onKeep: () => { __q.keep++; } });";
      const HOLD = 'JSON.stringify([G.game.state, !!G.game._swapOpen, G.Forge.isOpen()])';
      await p.eval(`__q.off(); { ${SK} } 1`); await sleep(700); const h1 = await p.eval(HOLD); await key(p, 'Digit3'); await key(p, 'Digit3'); await sleep(600); const h2 = await p.eval(HOLD);
      check(h1 === '["modal",true,false]' && /^\["(playing|paused)",false,false\]$/.test(h2), `the gates of a shared game are told of it while it is up (coop/sync.js picking) ${h1} ${h2}`);
      r = JSON.parse(await p.eval("JSON.stringify({ pk: __q.pk, id: G.player.skills[3].id === G.SKILLS.filter((s) => !s.ult)[9].id, st: G.game.state })")); check(r.pk === 3 && r.id, 'a skill for the third held ' + j(r));
      await p.eval(`__q.off(); { ${SK} } 1`); await sleep(500); await key(p, 'Escape'); await sleep(200); r = JSON.parse(await p.eval('JSON.stringify({ pk: __q.pk, keep: __q.keep })')); check(r.pk == null && r.keep === 1, '...Esc keeps them all ' + j(r));
      await p.eval("__q.off(); G.Inv.give(G.player, 'armor', G.ARMOR.find((x) => x.rarity === 'epic').id, 1); G.Forge.boxReroll(G.Forge.pieces()[0], () => {}, () => { G.game.resume(); }); 1"); await sleep(400); const f1 = await p.eval(HOLD); await p.eval("document.querySelector('#screens #c-cancel').click(); 1"); await sleep(300); const f2 = await p.eval(HOLD);
      check(f1 === '["modal",false,true]' && /false,false\]$/.test(f2), `...and of an armourer's box ${f1} ${f2}`);
      await p.eval("__q.off(); G.game.run.bounty = { s: 'due', k: 5, w: 2, o: [], t: [] }; G.Bounty.ask(G.game.run); 1"); await sleep(800); await click(p, CARD, 0); s = await st(p); check(s.on === '0' && !s.go, 'the posters, two wanted: the first sealed ' + j(s));
      await click(p, CARD, 0); s = await st(p); check(s.on === '', '...pressed again: put back'); await click(p, CARD, 0); await click(p, CARD, 2); s = await st(p); check(s.on === '0,2' && s.go && s.state === 'buff', '...two sealed, not taken yet ' + j(s));
      await click(p, CARD, 1); s = await st(p); check(s.on === '1,2', '...a third takes the oldest one\'s place ' + j(s)); await click(p, '#screens .nu-pickgo'); await p.until("G.game.run.bounty.s === 1 && G.game.state !== 'buff'", 8000).catch(() => 0);
      r = JSON.parse(await p.eval('JSON.stringify({ t: G.game.run.bounty.t.length, s: G.game.run.bounty.s, st: G.game.state })')); check(r.t === 2 && r.s === 1, '...taken ' + j(r));
      await p.eval("__q.off(); __q.got = null; G.game.modal('試す', '説明', [{ icon: '🔫', label: '一つ目', disabled: true, onPick() { __q.got = 0; } }, { icon: '🔫', label: '二つ目', sub: '中身', onPick() { __q.got = 1; } }]); 1"); await sleep(400);
      await click(p, '#screens .choice', 0); s = await st(p); check(s.got == null && s.scr, 'the list: a row that cannot be chosen does nothing'); await click(p, '#screens .choice', 1); await sleep(100); s = await st(p); check(s.got == null && (await p.eval("!!document.querySelector('#screens .choice.on')")), '...one press on another only chooses it ' + j(s)); await click(p, '#screens .choice', 1); await sleep(100); s = await st(p); check(s.got === 1 && !(await p.eval("!!document.querySelector('#screens .choice')")), '...a second takes it ' + j(s));
    }
    if (/c/.test(PART)) for (const [w, h] of [[1920, 1080], [1280, 720]]) {
      await p.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(500);
      const all = async (name, make, limit) => { const r = JSON.parse(await p.eval(`(async () => { const bad = [], F = document.createElement('style'); F.textContent = '.nu * { animation: none !important; transition: none !important; }'; document.head.appendChild(F); const bk = G.NUI.bake; G.NUI.bake = () => {}; let n = 0, high = 0; try { ${make} } finally { G.NUI.bake = bk; F.remove(); __q.off(); } return JSON.stringify({ n, high: Math.round(high), bad: bad.slice(0, 12), nb: bad.length }); })()`)); check(!r.nb && r.n > 0, `${w}x${h}: ${name} (${r.n}, the highest ${r.high}) ${r.nb ? r.nb + ' ' + j(r.bad) : ''}`); };
      const SEE = "const see = (k) => { n++; for (const c of document.querySelectorAll('#screens .nu-cards')) high = Math.max(high, c.offsetHeight / G.NUI.u()); for (const x of __q.look()) bad.push(k + ': ' + x); };";
      await all('every boon, four at a time', `${SEE} const L = G.BUFFS.filter((b) => G.RARITY[b.rarity]); for (let i = 0; i < L.length; i += 4) { __q.boons(L.slice(i, i + 4)); see(L[i].id); for (let k = 0; k < Math.min(4, L.length - i); k++) if (L[i + k].desc.length > 34) { G.ui._buffApi.press(k); see(L[i + k].id + ' chosen'); } if (i % 80 === 0) await new Promise((r) => setTimeout(r, 0)); }`);
      await all('seven at a time', `${SEE} const L = G.BUFFS.filter((b) => G.RARITY[b.rarity] && b.desc.length > 34); for (let i = 0; i < L.length; i += 7) { __q.boons(L.slice(i, i + 7)); see(L[i].id); if (L.length - i > 1) { G.ui._buffApi.press(1); see(L[i + 1].id + ' chosen'); } }`);
      await all('every 秘伝', `${SEE} const C = G.Classes; for (const c of C.LIST) if (C.PERKS[c.id]) for (const t of [0, 1]) { __q.off(); G.game.state = 'buff'; const s = G.ui.screen(C.perkHTML(c, t, t ? [C.PERKS[c.id][0][0]] : [], true), 'nu-scr live tome'); G.NuPick.perks(s, 2, () => {}); see(c.id + t); G.ui._buffApi.press(0); see(c.id + t + ' chosen'); G.ui._buffApi.press(1); see(c.id + t + ' chosen 2'); }`);
      await all('every poster', `${SEE} const L = G.Bounty.LIST.map((x) => x.id); for (let i = 0; i < L.length; i += 3) { __q.off(); G.NuPick.bounty(G.game.run, L.slice(i, i + 3), 1, () => {}); see(L[i]); G.ui._buffApi.press(0); see(L[i] + ' chosen'); }`);
      await all('every skill for four held', `${SEE} const P = G.player, k0 = P.skills.slice(), S = G.SKILLS.filter((s) => !s.ult); for (let i = 0; i < S.length; i += 5) { __q.off(); for (let k = 0; k < 4; k++) P.skills[k + 1] = G.abilities.makeSlot(S[(i + k + 1) % S.length].id); G.game.skillSwap(S[i].id, { trade: true }); see(S[i].id); document.querySelector('${CARD}').click(); see(S[i].id + ' chosen'); } P.skills = k0;`);
      await all('every weapon made', `${SEE} const L = G.WEAPONS.concat(G.MELEE).filter((d) => G.RARITY[d.rarity]); for (let i = 0; i < L.length; i += 3) { __q.off(); G.game.state = 'modal'; G.ui.cardSelect(L.slice(i, i + 3).map((d) => ({ icon: d.icon, label: d.name, rar: d.rarity, d, dur: .5, onPick() {} })), {}); see(L[i].id); document.querySelector('${CARD}').click(); see(L[i].id + ' chosen'); }`);
      await all('every armour, attachment and item made', `${SEE} const L = G.ARMOR.concat(G.ATTACHMENTS, G.ITEMS).filter((d) => G.RARITY[d.rarity]); for (let i = 0; i < L.length; i += 3) { __q.off(); G.game.state = 'modal'; G.ui.cardSelect(L.slice(i, i + 3).map((d) => ({ icon: G.ARMOR.includes(d) ? G.armorIcon(d) : d.icon, label: d.name, rar: d.rarity, d, inst: G.ARMOR.includes(d) ? G.Inv.makeArmor(d.id) : null, onPick() {} })), {}); see(L[i].id); document.querySelector('${CARD}').click(); see(L[i].id + ' chosen'); }`);
    }
    if (p) { const er = (p.errs || []).filter((e) => !/net::|favicon|404/.test(String(e))); check(!er.length, 'no errors on the page ' + j(er.slice(0, 3))); await p.close(); p = null; }
    if (/d/.test(PART)) {
      p = await boot({ phone: true, w: 844, h: 390 });
      const three = "GM.state = 'buff'; window.__got = null; G.ui.buffSelect(G.BUFFS.slice(0, 3), { onPick(b) { window.__got = b && b.id; } });";
      // (measured when they have come in: they rise into their place, and a phone's sheets are read just before)
      await p.eval("(() => { const GM = G.game; " + three + " return 1; })()"); await sleep(900);
      const n = JSON.parse(await p.eval("(() => { const c = [...document.querySelectorAll('#screens .nu-card')], w = [...document.querySelectorAll('#screens .nu-card')].map((e) => e.getBoundingClientRect()); c[1].click(); const lit = c.map((e) => e.classList.contains('on')), before = window.__got; c[1].click(); const twice = window.__got; const go = document.querySelector('#screens .nu-pickgo'), off = !go || go.classList.contains('none'); if (go) go.click(); return JSON.stringify({ n: c.length, box: w.map((r) => [r.left, r.top, r.right, r.bottom].map(Math.round)), inW: w.every((r) => r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1), lit, before, twice, off, got: window.__got, want: G.BUFFS[1].id, on: G.NUI.on, old: document.querySelectorAll('#screens .bs-cards').length }); })()"));
      check(n.on && n.n === 3 && n.inW && !n.old, 'a phone: the three cards in the new parts, all on the screen ' + j(n));
      check(n.lit[1] && !n.lit[0] && !n.lit[2] && !n.before && !n.twice && !n.off, 'a press lights a card, a second press on it takes nothing ' + j(n)); await sleep(700);
      check(await p.eval('window.__got === G.BUFFS[1].id'), 'the button takes the card lit');
      const er = (p.errs || []).filter((e) => !/net::|favicon|404/.test(String(e))); check(!er.length, 'no errors on the phone\'s page ' + j(er.slice(0, 3))); await p.close();
      p = await boot({ phone: true, old: true, w: 844, h: 390 });
      const r = JSON.parse(await p.eval("(() => { const GM = G.game; GM.state = 'buff'; G.ui.buffSelect(G.BUFFS.slice(0, 3), { onPick() {} }); const a = { old: document.querySelectorAll('#screens .bs-cards .card').length, go: !!document.querySelector('#screens .pick-go'), nu: document.querySelectorAll('#screens .nu').length, on: G.NUI.on }; G.ui.clearScreen(); GM.state = 'playing'; return JSON.stringify(a); })()"));
      check(r.old === 3 && r.go && !r.nu && !r.on, '?sp=0: the older cards and button, none of the new parts ' + j(r));
    }
  } catch (e) { check(false, 'the test stopped: ' + (e && e.stack || e)); }
  if (p) await p.close().catch(() => 0);
  if (ch.close) await ch.close(); srv.close(); console.log(bad ? `\n${bad} FAILED` : '\nall ok'); process.exit(bad ? 1 : 0);
})();
