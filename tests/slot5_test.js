'use strict';
// The fourth skill slot, open from the start for everyone (P.maxSkills() is 4: the ultimate, then four skills).
//  - a new run: P.skills of 5, the fourth skill slot empty, its tile on the HUD with its key (the thumb button, shown as M4); the key lists name four skills
//  - a skill taken goes into the empty slot; its key (thumb button, U) casts it; the inventory swaps it with the others;
//    with every slot full a skill stone asks which slot to give up, the fourth skill's among them; a skill given with the slots full replaces the last one
//  - a run saved with it comes back with it (levels too); an older save of four slots comes back with five; a new run keeps five
//  - the key settings: the new action takes its default keys only where no saved action already holds them
//  - a phone: the five skills drawn on their one button (js/mobilehud.js), the buttons clear of each other and of the HP block, at 844x390 and 667x375; a tap on it casts the fourth
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9993;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.save.data.settings.keys = {}; G.input.applyBinds(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(600);
    // (headless: no pointer lock - the game is kept playing; no foe in the way)
    await p.eval("setInterval(() => { if (G.game.state === 'paused' || G.game.state === 'resuming') { G.ui.clearScreen(); G.game.state = 'playing'; } }, 100); G.ui.clearScreen(); G.game.state = 'playing'; G.game.dev = { god: true, speed: 1 }; G.enemies.list.forEach((e) => { e.alive = false; }); 1");
    const J = async (js) => JSON.parse(await p.eval(`JSON.stringify(${js})`));
    const st = () => J(`(() => { const P = G.player; return { n: P.skills.length, max: P.maxSkills(), ids: P.skills.map((s) => (s ? s.id : null)), lv: P.skills.map((s) => (s ? s.lv || 0 : 0)),
      ab: G.ui.abEls.length, row: document.querySelectorAll('#ability-row .ab').length, keys: [...document.querySelectorAll('#ability-row .ab .key')].map((e) => e.textContent), sk: G.input.skillKeys() }; })()`);
    const frame = () => sleep(250);
    // (skills that go off anywhere with no foe about, by their key alone (not one set down where it is shown, skillcast.js) - the one that lands in
    // the last slot is cast below - and none the class starts with)
    const SK = await J(`(() => { const kit = G.player.skills[1] && G.player.skills[1].id, pref = ['shockwave', 'frostnova', 'emp', 'chrono', 'healaura', 'blink', 'dash2'];
      const ok = (id) => G.SKILL_BY_ID[id] && !G.SKILL_BY_ID[id].ult && id !== kit && !(G.SkillCast && G.SkillCast.kind(id) === 'place');
      return pref.filter(ok).concat(G.SKILLS.filter((s) => ok(s.id) && !s.mythic && !pref.includes(s.id)).map((s) => s.id)); })()`);
    const press = async (code) => { await p.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: '${code}', key: '${code}', bubbles: true })); 1`); await sleep(120); await p.eval(`window.dispatchEvent(new KeyboardEvent('keyup', { code: '${code}', key: '${code}', bubbles: true })); 1`); await frame(); };

    // 1. a new run: four skill slots, the last one empty, on the HUD with its key
    let s = await st();
    check(s.max === 4 && s.n === 5 && s.ids[4] === null, `a new run: 4 skill slots, P.skills of 5, the last empty (${s.ids.join(', ')})`);
    check(s.ab === 5 && s.row === 7 && s.keys[4] === 'M4', `the HUD's row of five (+ pile, grapple), the last with the thumb button's short tag (${s.row} / ${s.keys.join(' ')})`);
    check(JSON.stringify(s.sk) === JSON.stringify(['X', 'Z', 'V', 'サイド1']), `the skill keys X / Z / V / サイド1 (${s.sk.join('/')})`);
    check(JSON.stringify(await J('G.BIND.skill5')) === JSON.stringify(['Mouse4', 'KeyU']), 'the fourth skill\'s keys: the thumb button and U');
    check(await J("(() => { const n = (G.Meta && G.Meta.COMMON || []).map((c) => c.id); return !n.includes('slot5') && !(G.Meta && G.Meta.slot5) && !(G.Dev && 'slot5' in G.Dev); })()"), 'nothing to buy or switch for it (no slot5 on the shelf, in G.Meta or G.Dev)');

    // 2. taken: two skills, then a skill stone fills the empty last slot
    await p.eval(`(() => { const P = G.player; P.skills[2] = G.abilities.makeSlot('${SK[0]}'); P.skills[3] = G.abilities.makeSlot('${SK[1]}'); })(); 1`); await frame();
    check(await J('G.player.freeSkill() === 4'), 'with three skills: the last slot is the free one');
    await p.eval(`G.SkillStone.learn('${SK[3]}', () => {}, { src: 'shrine' }); 1`); await frame();
    s = await st();
    check(s.ids[4] === SK[3], `a skill stone fills the last slot (${s.ids.join(', ')})`);
    check(await J("G.player.freeSkill() === undefined"), 'all filled: no free slot');
    // used: U casts it, the thumb button too
    const cd4 = () => J('(() => { const k = G.player.skills[4]; return k.maxCharges ? k.maxCharges - k.charges + (k.cd > 0 ? 0.5 : 0) : k.cd; })()');
    const reset4 = () => p.eval('(() => { const k = G.player.skills[4]; k.cd = 0; if (k.maxCharges) k.charges = k.maxCharges; })(); 1');
    await reset4(); await press('KeyU'); await sleep(400);
    check((await cd4()) > 0, 'U casts the fourth skill');
    await reset4(); await sleep(1500); await reset4();
    await p.eval("window.dispatchEvent(new MouseEvent('mousedown', { button: 3, bubbles: true })); 1"); await sleep(120);
    await p.eval("window.dispatchEvent(new MouseEvent('mouseup', { button: 3, bubbles: true })); 1"); await frame(); await sleep(400);
    check((await cd4()) > 0, 'the mouse\'s thumb button casts the fourth skill');
    await p.eval("G.player.skills.forEach((k) => { if (k) { k.cd = 0; if (k.maxCharges) k.charges = k.maxCharges; } }); 1");
    // swapped in the inventory: the last dragged onto the first, by the real mouse (CDP Input) on a screen of a PC's size (the headless
    // window's own 480x300 left the skill row below its bottom edge, where nothing can be dropped)
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }); await sleep(400);
    await p.eval("G.InvUI.open(null); 1"); await sleep(700);
    const B = await J(`(() => { const a = document.querySelector('#inv-ui .iv-sk[data-sk="4"]'), b = document.querySelector('#inv-ui .iv-sk[data-sk="1"]'); if (!a || !b) return null;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return [ra.left + ra.width / 2, ra.top + ra.height / 2, rb.left + rb.width / 2, rb.top + rb.height / 2]; })()`);
    let sw = 'no boxes', ghostOk = false;
    if (B) {
      const M = (type, x, y, buttons) => p.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
      await M('mouseMoved', B[0], B[1], 0); await sleep(60); await M('mousePressed', B[0], B[1], 1); await sleep(60);
      for (let k = 1; k <= 6; k++) { await M('mouseMoved', B[0] + (B[2] - B[0]) * k / 6, B[1] + (B[3] - B[1]) * k / 6, 1); await sleep(40); }
      // (the held copy: inside the screen, as wide as the box it came from, nothing of it spilt below)
      ghostOk = await J(`(() => { const g = document.querySelector('#inv-ui .iv-ghost.iv-sk'), b = document.querySelector('#inv-ui .iv-sk[data-sk="4"]'); if (!g) return false;
        const r = g.getBoundingClientRect(), rb = b.getBoundingClientRect();
        // (the PC's bag: held by its picture, its name and key put away - as large as the picture in the box, nothing else of it shown)
        if (!document.documentElement.classList.contains('m')) { const q = (e) => { const s = e.querySelector('.sb'), z = s && s.getBoundingClientRect(); return z ? [z.width, z.height] : [0, 0]; }, m = q(g), n = q(b); window.__gh = [m, n, [...g.children].filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map((e) => e.className)]; return m[0] > 8 && Math.abs(m[0] - n[0]) < 3 && Math.abs(m[1] - n[1]) < 3; }
        return Math.abs(r.width - rb.width) < 2 && g.scrollHeight <= r.height + 2 && getComputedStyle(g).display === 'flex'; })()`);
      if (process.env.SLOT5_SHOTS) await p.shot(process.env.SLOT5_SHOTS + '/inv_drag_holding.png');
      await M('mouseReleased', B[2], B[3], 0); await sleep(300);
      if (process.env.SLOT5_SHOTS) await p.shot(process.env.SLOT5_SHOTS + '/inv_drag_after.png');
      sw = 'ok';
    }
    const cols = await J("document.querySelectorAll('#inv-ui .iv-sks > .iv-sk').length");
    s = await st();
    check(sw === 'ok' && s.ids[1] === SK[3] && s.ids[4] !== SK[3] && s.ids[4] !== null, `the inventory swaps the last with the first (${sw}; ${s.ids.join(', ')})`);
    check(ghostOk, 'the skill held in the inventory is drawn as its box (laid out, nothing spilt) ' + JSON.stringify(await J('window.__gh || 0')));
    check(cols === 6, `the inventory's skill row holds five slots and the pile driver (${cols})`);
    await p.eval("G.InvUI.close(); G.ui.clearScreen(); G.game.state = 'playing'; 1"); await frame();
    // every slot full: a stone asks which slot to give up, the fourth skill's among them
    await p.eval(`G.SkillStone.learn('${SK[4]}', () => {}, { src: 'shrine' }); 1`); await sleep(300);
    const opts = await J("[...document.querySelectorAll('#screens :is(.skp-slot, [data-sig=pick-swap] .nu-card:not(.np-new))')].map((e) => e.textContent)");
    check(opts.length === 4 && opts.some((t) => /サイド1|M4/.test(t)), `full: the stone offers the four skill slots, the fourth's key among them (${opts.length})`);
    const before4 = (await st()).ids[4];
    await p.eval("(() => { const c = [...document.querySelectorAll('#screens :is(.skp-slot, [data-sig=pick-swap] .nu-card:not(.np-new))')].find((e) => /サイド1|M4/.test(e.textContent)); if (!c) return; c.click(); if (c.classList.contains('nu-card')) c.click(); })(); 1"); await sleep(700);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
    s = await st();
    check(s.ids[4] === SK[4] && !s.ids.includes(before4), `full: the slot given up takes the new skill (${s.ids.join(', ')})`);
    // full: a skill an event gives (the peddler's box, its draw held on a skill) is not put over a slot unasked: the choice comes up, the
    // new skill beside the four held with their levels; 入れ替えない keeps all four and gives the box's price back; a slot picked is the
    // only one that changes (and no sixth appears)
    const box = async () => {
      await p.eval(`(() => { G.ui.clearScreen(); G.game.state = 'playing'; G.game.run.coins = 5000; const keep = G.Areas.boxRnd; G.Areas.boxRnd = () => () => 0.3;
        try { G.Areas.runEvent({ ev: G.Areas.EVENTS.find((e) => e.id === 'peddler') }); { const c = document.querySelector('#screens .choice'); c.click(); c.click(); } } finally { G.Areas.boxRnd = keep; } })(); 1`);
      await sleep(400);
      return J(`(() => { const s = document.querySelector('#screens :is(.skp, [data-sig=pick-swap])'), nu = s && s.matches('.nu'); return { up: !!s, state: G.game.state, slots: s ? [...s.querySelectorAll(':is(.skp-slot, [data-sig=pick-swap] .nu-card:not(.np-new))')].map((e) => +e.dataset.i + (nu ? 1 : 0)) : [], lv: s ? s.querySelectorAll('.skp-own .lv, .nu-card:not(.np-new) .nu-name small').length : 0,
        nw: s ? (s.querySelector('.skp-new .nm, .np-new .nu-name') || {}).textContent || '' : '', desc: s ? s.querySelectorAll('.sc-d, .np-d').length : 0, coins: G.game.run.coins }; })()`);
    };
    const held = (await st()).ids;
    let bx = await box();
    check(bx.up && bx.state === 'modal' && JSON.stringify(bx.slots) === '[1,2,3,4]' && bx.lv === 4 && bx.desc === 5 && !!bx.nw, `full: an event's skill asks which slot to give up - the new one and the four held, levels and effects shown (${JSON.stringify(bx)})`);
    if (process.env.SLOT5_SHOTS) await p.shot(process.env.SLOT5_SHOTS + '/swap_pc.png');
    s = await st();
    check(JSON.stringify(s.ids) === JSON.stringify(held), `full: nothing replaced while it asks (${s.ids.join(', ')})`);
    await p.eval("document.querySelector('#screens :is(.skp, [data-sig=pick-swap]) #c-cancel').click(); 1"); await sleep(300);
    s = await st();
    const back = await J('G.game.run.coins');
    check(JSON.stringify(s.ids) === JSON.stringify(held) && back === 5000 && !(await J("!!document.querySelector('#screens :is(.skp, [data-sig=pick-swap])')")), `full: 入れ替えない keeps all four, the box's price back (${s.ids.join(', ')} · ${back}🪙)`);
    bx = await box();
    const nwId = await J(`(() => { const n = (document.querySelector('#screens :is(.skp-new .nm, .np-new .nu-name)') || {}).firstChild; const t = n ? n.textContent.trim() : ''; const d = G.SKILLS.find((x) => x.name === t); return d ? d.id : t; })()`);
    await p.eval("(() => { const c = document.querySelector('#screens .skp-slot[data-i=\"2\"], #screens [data-sig=pick-swap] .nu-card:not(.np-new)[data-i=\"1\"]'); if (!c) return; c.click(); if (c.classList.contains('nu-card')) c.click(); })(); 1"); await sleep(700);
    s = await st();
    check(s.n === 5 && s.ids[2] === nwId && s.ids[1] === held[1] && s.ids[3] === held[3] && s.ids[4] === held[4] && s.ids[0] === held[0], `full: the slot picked takes the event's skill, the others as they were (${held.join(', ')} → ${s.ids.join(', ')})`);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // 3. saved and resumed with the fourth skill (levels too)
    await p.eval('G.player.skills[4].lv = 2; 1');
    const saved = (await st()).ids;
    await p.eval("G.game.saveRun(G.game.area, 'combat'); G.player.skills = [G.player.skills[0], null, null, null, null]; 1");
    await p.eval('G.game.continueRun(1); 1'); await sleep(3500);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1"); await frame();
    s = await st();
    check(JSON.stringify(s.ids) === JSON.stringify(saved) && s.lv[4] === 2 && s.ab === 5, `resumed: the five slots as saved, the last at Lv3 (${s.ids.join(', ')} · lv ${s.lv[4]})`);
    // an older save of four slots: comes back with the empty fifth
    // (the run's save and its mid-area save, both of four)
    await p.eval("(() => { const k = G.game.runKey(1), d = JSON.parse(localStorage.getItem(k)); for (const o of [d, d.mid && d.mid.player]) if (o) for (const f of ['skills', 'skillLv', 'skillKit', 'skillCd']) if (o[f]) o[f] = o[f].slice(0, 4); localStorage.setItem(k, JSON.stringify(d)); })(); 1");
    await p.eval('G.game.continueRun(1); 1'); await sleep(3500);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1"); await frame();
    s = await st();
    check(s.n === 5 && s.ab === 5 && s.ids[4] === null && JSON.stringify(s.ids.slice(0, 4)) === JSON.stringify(saved.slice(0, 4)), `an older save of four slots: resumed with the four, the fifth empty (${s.ids.join(', ')})`);
    // a new run: five slots, the class's kit in the first two
    await p.eval('G.player.resetRun(); 1'); await frame(); await frame();
    s = await st();
    check(s.n === 5 && s.ab === 5 && s.ids[4] === null && !!s.ids[0] && !!s.ids[1], `a new run: five slots, the class's kit in the first two (${s.ids.join(', ')})`);

    // 4. the key settings: an older save's keys keep theirs; the new action takes only what is free
    const ks = await J(`(() => { const S = G.save.data.settings, I = G.input;
      S.keys = {}; for (const [a] of I.BIND_LIST) if (a !== 'skill5') S.keys[a] = I.DEFAULT_BIND[a] ? [I.DEFAULT_BIND[a][0] || null, I.DEFAULT_BIND[a][1] || null] : [null, null];
      S.keys.reload = ['KeyR', 'Mouse4']; I.applyBinds(); const a = { skill5: G.BIND.skill5.slice(), reload: G.BIND.reload.slice(), name: (I.BIND_LIST.find((b) => b[0] === 'skill5') || [])[1] || '' };
      S.keys = {}; I.applyBinds(); return a; })()`);
    check(JSON.stringify(ks.skill5) === JSON.stringify(['KeyU']) && ks.reload.includes('Mouse4'), `an older key setting holding the thumb button keeps it; the fourth skill takes U only (${ks.skill5.join(',')})`);
    check(ks.name.includes('スキル4'), `the key settings list the fourth skill as スキル4 (${ks.name})`);

    check(!p.errs.length, 'no errors' + (p.errs.length ? ': ' + p.errs.slice(-2).join(' | ').slice(0, 300) : ''));
    await p.close();

    // 5. a phone: every skill slot filled, all five drawn on the skills' one button, the buttons clear of each other and of the HP block, at both sizes; a tap on it casts the fourth skill
    const m = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`);
    await m.until("window.G && G.game && G.game.state === 'title' && window.__mobile", 90000);
    await m.booted();
    await m.eval("G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await m.until("document.documentElement.classList.contains('m-play')", 60000); await m.running('playing'); await sleep(600);
    await m.eval(`(() => { const P = G.player; P.skills[2] = G.abilities.makeSlot('${SK[0]}'); P.skills[3] = G.abilities.makeSlot('${SK[1]}'); P.skills[4] = G.abilities.makeSlot('${SK[3]}'); })(); 1`);
    const lay = () => m.eval(`(() => { const W = innerWidth, H = innerHeight, bl = document.getElementById('hud-bl'), els = [...document.querySelectorAll('#m-btns .mb')].filter((e) => e.offsetParent && getComputedStyle(e).display !== 'none'), bad = [];
      const R = els.map((e) => [e.dataset.id || e.className.split(' ').slice(0, 2).join('.'), e.getBoundingClientRect(), e.classList.contains('mb')]);
      for (const [n, r] of R) if (r.left < 0 || r.top < 0 || r.right > W || r.bottom > H) bad.push(n + ' off screen');
      for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
        const [na, a, ca] = R[i], [nb, b, cb] = R[j];
        const hit = ca && cb ? Math.hypot(a.left + a.width / 2 - b.left - b.width / 2, a.top + a.height / 2 - b.top - b.height / 2) < (a.width + b.width) / 2 - 1
          : Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
        if (hit) bad.push(na + ' x ' + nb);
      }
      if (bl && bl.offsetParent) { const h = document.getElementById('hp-wrap').getBoundingClientRect(); for (const [n, r] of R) if (Math.min(r.right, h.right) - Math.max(r.left, h.left) > 1 && Math.min(r.bottom, h.bottom) - Math.max(r.top, h.top) > 1) bad.push(n + ' x HP block'); }
      const tech = document.querySelector('#m-btns .mb[data-id=tech]'), pcs = [...tech.querySelectorAll('.pc')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().width > 1 && /url/.test(getComputedStyle(e).backgroundImage));
      return JSON.stringify({ W, n: R.length, signs: new Set(pcs.map((e) => e.style.backgroundImage)).size, bad, min: Math.round(Math.min(...R.map((x) => x[1].width))) }); })()`).then(JSON.parse);
    for (const [w, h, least] of [[844, 390, 38], [667, 375, 31]]) {
      await m.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(400); await m.eval('window.__mobile.layout(); 1'); await sleep(700);
      const L = await lay();
      check(L.n >= 11 && L.signs === 5 && !L.bad.length && L.min >= least, `phone ${w}x${h}: the five skills on one button, no button over another or the HP block, none under ${least}px (${JSON.stringify(L)})`);
    }
    const tc = JSON.parse(await m.eval(`(() => { const r = document.querySelector('#m-btns .mb[data-id=tech]').getBoundingClientRect(), k = G.player.skills[4]; k.cd = 0; if (k.maxCharges) k.charges = k.maxCharges; return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2]); })()`));
    await m.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 7, x: tc[0], y: tc[1] }] }); await sleep(150);
    await m.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(900);
    check((await m.eval('(() => { const k = G.player.skills[4]; return k.cd > 0 || (k.maxCharges && k.charges < k.maxCharges); })()')), 'phone: a tap on the skills\' button casts the fourth');
    // phone: the same choice when an event gives a skill with every slot full; it fits the screen and a tap on a slot takes it
    await m.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false }); await sleep(300); await m.eval('window.__mobile.layout(); 1'); await sleep(400);
    await m.eval(`(() => { const P = G.player; for (let i = 1; i < 5; i++) if (!P.skills[i]) P.skills[i] = G.abilities.makeSlot(${JSON.stringify(SK)}.find((id) => !P.skills.some((s) => s && s.id === id))); G.game.run.coins = 5000; G.ui.clearScreen(); G.game.state = 'playing';
      const keep = G.Areas.boxRnd; G.Areas.boxRnd = () => () => 0.3; try { G.Areas.runEvent({ ev: G.Areas.EVENTS.find((e) => e.id === 'peddler') }); { const c = document.querySelector('#screens .choice'); c.click(); if (c.classList.contains('on')) c.click(); const go = document.querySelector('#screens :is(.pick-go, [data-act="take"])'); if (go) go.click(); } } finally { G.Areas.boxRnd = keep; } })(); 1`);
    await sleep(500);
    const mb = JSON.parse(await m.eval(`JSON.stringify((() => { const s = document.querySelector('#screens [data-sig=pick-swap]'); if (!s) return { up: false }; const c = [...s.querySelectorAll('.nu-card:not(.np-new)')], rs = [...c, s.querySelector('#c-cancel')].map((e) => e.getBoundingClientRect()); return { up: true, slots: c.length, inW: rs.every((r) => r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1), state: G.game.state, ids: G.player.skills.map((k) => k && k.id) }; })())`));
    if (process.env.SLOT5_SHOTS) await m.shot(process.env.SLOT5_SHOTS + '/swap_phone.png');
    check(mb.up && mb.slots === 4 && mb.inW && mb.state === 'modal', `phone: an event's skill with every slot full asks the same way, within the screen's width (${JSON.stringify(mb)})`);
    const tk = await m.eval(`(() => { const el = document.querySelector('#screens [data-sig=pick-swap] .nu-card:not(.np-new)[data-i="2"]'); el.click(); const b = document.querySelector('#screens .nu-pickgo'), lit = el.classList.contains('on') && !b.classList.contains('none') && G.game.state === 'modal'; b.click(); return lit; })()`); await sleep(700);
    const after = JSON.parse(await m.eval('JSON.stringify(G.player.skills.map((k) => k && k.id))'));
    check(tk && after[3] !== mb.ids[3] && after[1] === mb.ids[1] && after[2] === mb.ids[2] && after[4] === mb.ids[4], `phone: the slot tapped is lit and the button takes it, the others stay (${mb.ids.join(', ')} → ${after.join(', ')})`);
    check(!m.errs.length, 'phone: no errors' + (m.errs.length ? ': ' + m.errs.slice(-2).join(' | ').slice(0, 300) : ''));
  } catch (e) { check(false, 'crashed: ' + (e && e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nSLOT5 TEST FAILED (${fails.length})` : '\nSLOT5 TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
