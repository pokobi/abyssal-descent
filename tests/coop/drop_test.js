'use strict';
// What the fallen carry, in a shared game (haul.js, coop/sync.js): each player has their own share of every foe whoever felled it, as much
// a player as playing alone gives; each one's box by the gates in their colour, a friend's opened and taken from (and what comes to a box
// while a friend has it open waits, never lost); one who is down has theirs when up again; one back after a lost line has nothing twice;
// a thing shown to the others from the inventory (the ping's mark); a thing that does not fit handed to a friend on the ground; the time
// waited at a gate measured.
//   node tests/coop/drop_test.js            (COOP_PORT=n: its server on n, its browser on n + 1; OUT=dir: pictures of two screens)
const path = require('path');
const fs = require('fs');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9890;
const OUT = process.env.OUT || '';
const R = +process.env.ROLLS || 150; // (rolls of each foe's things, for the share of a player)
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
  // (the card that asks for a click to take the pointer back is kept down: no pointer can be had headless, and it would cover the pictures)
  const playing = 'G.ui.clearScreen && G.ui.clearScreen(); if (G.InvUI.isOpen()) G.InvUI.close(); G.game.state = "playing"; G.Coop.noBack = true; if (G.Coop.backEl) G.Coop.backEl.style.display = "none"; 1';
  const q = '&local=1&lat=30&jit=10';
  // a room of the names given, its run begun (draw: the pages whose screens are drawn, for the pictures)
  async function room(names, draw) {
    const code = 'D' + Math.random().toString(36).slice(2, 6).toUpperCase(), pages = [];
    for (let i = 0; i < names.length; i++) {
      const p = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${code}${i ? '' : '&host=1'}&name=${names[i]}${q}`);
      if (!i) await p.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
      await p.booted();
      if (i) await p.until(`window.G && G.Coop && G.Coop.id === ${i}`, 90000);
      await p.eval('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); 1');
      if (draw) await p.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 540, deviceScaleFactor: 1, mobile: false });
      else await p.eval(off);
      pages.push(p);
    }
    await sleep(600);
    await pages[0].eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    for (const p of pages.slice(1)) { await p.until('G.game.run && G.Coop.fpOk !== undefined', 90000); await p.eval('G.game.dev = { god: true, speed: 1 }; 1'); }
    for (const p of pages) { await p.running(); await p.eval(playing); }
    pages.code = code;
    return pages;
  }
  // every page in the area n (the host leads: one area on, from n - 1)
  async function goTo(ps, n) {
    await ps[0].eval(`(() => { G.game.area = ${n - 1}; G.Coop.go(${n}, 'combat'); })(); 1`);
    for (const p of ps) { await p.until(`G.game.area === ${n} && !G.game.transitioning && !G.game._warming && !!G.world`, 90000); await p.running(); await p.eval(playing); }
    await sleep(800);
  }
  // the foes the area has (the host's: its waves, the extra for more players included), as ids
  const waveIds = (p) => p.eval('JSON.stringify((G.game.objective && G.game.objective.waves || []).flatMap((w) => w.defs.map((d) => (d && d.id) || d)))').then(JSON.parse);
  // a player's share of those foes: each foe's things rolled R times through the game's own way in (IV.onLoot: the share, the luck), counted
  // and valued, nothing kept
  const shareOf = (p, ids) => p.eval(`(() => {
    const IV = G.Inv, H = G.Haul, E = G.enemies, P = G.player, ids = ${JSON.stringify(ids)}, keep = H.owed;
    let n = 0, v = 0;
    for (const id of ids) {
      const def = G.ENEMY_BY_ID[id]; if (!def) continue;
      const e = E.spawn(def, G.game.area, P.pos.clone().setY(P.pos.y - 40), {});
      for (let r = 0; r < ${R}; r++) { H.owed = []; IV.onLoot(IV.corpseLoot(e).items, e); n += H.owed.length; for (const o of H.owed) v += IV.value(o.it); }
      e.alive = false; e.remove(); e.removed = true;
    }
    H.owed = keep;
    return JSON.stringify({ foes: ids.length, n: n / ${R}, v: v / ${R}, k: H.share({}) });
  })()`).then(JSON.parse);
  // the pages' own count of foes rolled, and of things got that way
  const tally = 'window.__roll = 0; window.__got = 0; if (!G.Inv.__w) { const f = G.Inv.onLoot; G.Inv.__w = 1; G.Inv.onLoot = function (items, e) { window.__roll++; const n0 = G.Haul.owed.length; const r = f.apply(this, arguments); window.__got += G.Haul.owed.length - n0; return r; }; } 1';
  const count = (p) => p.eval('JSON.stringify({ roll: window.__roll, got: window.__got, owed: G.Haul.owed.length, me: G.Haul.beads.me, box: G.Haul.beads.box, pend: G.Haul.pending() })').then(JSON.parse);
  // foes of the host's, alive: n of them felled - by the host, or by a guest's own blows (g)
  // n new foes of the host's, about it (the guests are told of them)
  const foes = async (h, n, ps) => { await h.eval(`(() => { for (let i = 0; i < ${n}; i++) G.game.spawnEnemy({}); })(); 1`); await sleep(1500); for (const p of ps || []) await p.until(`G.enemies.list.filter((e) => e.alive && e._nid).length >= ${n}`, 8000).catch(() => {}); };
  // (one that gets up again leaves nothing the first time - the bone ones, some of the deep's: those that did not stay down are not counted, and named)
  const stayed = async (h, ids) => { const up = JSON.parse(await h.eval(`JSON.stringify(G.enemies.list.filter((e) => ${JSON.stringify(ids)}.includes(e._nid) && e.alive).map((e) => [e.def.id, e.state, e.mut ? Object.keys(e.mut).filter((q) => e.mut[q]).slice(0, 4).join('+') : '', Math.round(e.hp)]))`)); if (up.length) console.log('      got up again, not counted: ' + JSON.stringify(up)); return ids.length - up.length; };
  const fell = async (h, n, g) => {
    const ids = JSON.parse(await h.eval(`JSON.stringify(G.enemies.list.filter((e) => e.alive && e._nid && !e.custom && !e.boss && !e.noLoot).slice(0, ${n}).map((e) => { e.noReward = false; return e._nid; }))`));
    if (!g) { await h.eval(`(() => { for (const e of G.enemies.list) if (${JSON.stringify(ids)}.includes(e._nid)) G.combat.damageEnemy(e, 1e7, { src: 'bullet' }); })(); 1`); return stayed(h, ids); }
    let k = 0;
    for (const id of ids) {
      const ok = await g.eval(`(() => { const e = G.enemies.list.find((x) => x._nid === ${id} && x.alive); if (!e) return 0; G.combat.damageEnemy(e, 1e7, { src: 'bullet' }); return 1; })()`);
      k += ok; await sleep(120);
    }
    await sleep(800); // (the last blow's way to the host)
    return k - (ids.length - await stayed(h, ids));
  };
  const shot = async (pair, name) => { if (!OUT) return; fs.mkdirSync(OUT, { recursive: true }); await pair[0].shot(path.join(OUT, name + '_host.png')); await pair[1].shot(path.join(OUT, name + '_guest.png')); };
  // a player stood at p, turned toward q (eye height)
  const stand = (pg, p, q) => pg.eval(`(() => { const P = G.player; P.pos.set(${p[0]}, ${p[1]}, ${p[2]}); P.vel.set(0, 0, 0); const dx = ${q[0]} - ${p[0]}, dz = ${q[2]} - ${p[2]}; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(${q[1]} - ${p[1]} - 1.5, Math.hypot(dx, dz)); })(); 1`);
  // the bag filled with things of one cell but for its last cell (what comes after has nowhere to go but the box)
  const fill = (p) => p.eval(`(() => {
    const P = G.player, IV = G.Inv, v = G.VALUABLES.find((x) => x.size[0] === 1 && x.size[1] === 1) || G.VALUABLES[0];
    P.bag.items = []; for (let y = 0; y < P.bag.rows; y++) for (let x = 0; x < P.bag.cols; x++) if (y || x) P.bag.items.push(Object.assign(IV.make('valuable', v.id, 1), { x, y }));
    IV.changed(P.bag); P.armLock = { head: true, chest: true, legs: true, hands: true, feet: true }; return 1; })()`);
  // things owed to a player, as if some foes had just fallen at a point (n of them, of the rarities in turn)
  const owe = (p, n, at) => p.eval(`(() => {
    const IV = G.Inv, L = G.VALUABLES.filter((q) => q.size[0] * q.size[1] <= 2), at = ${at ? `new THREE.Vector3(${at.join(',')})` : 'G.player.pos.clone().setY(G.player.pos.y + 1).setZ(G.player.pos.z - 4)'};
    for (let i = 0; i < ${n}; i++) G.Haul.owed.push({ it: IV.make('valuable', L[(i * 7) % L.length].id, 1), at: at.clone() });
    G.Haul.pay(); return G.Haul.owed.length; })()`);
  const boxOf = (p, owner) => p.eval(`(() => { const b = G.Haul.boxes.find((x) => ${owner === 'mine' ? 'x.mine' : `!x.mine && x.owner === ${owner}`}); return b ? JSON.stringify({ n: b.cont.items.length, ring: '#' + b.ring.material.color.getHexString(), p: [b.pos.x, b.pos.y, b.pos.z] }) : 'null'; })()`).then(JSON.parse);
  try {
    // ================= 1, 2: the share of a player - alone, two, three; the same world =================
    const S = await ch.page(`http://127.0.0.1:${PORT}/index.html`);
    await S.until("window.G && G.game && G.game.state === 'title'", 90000); await S.booted(); await S.eval(off);
    await S.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await S.running(); await S.eval(playing);
    const two = await room(['Host', 'Guest'], !!OUT), [h2, g2] = two;
    const three = await room(['HostB', 'GuestA', 'GuestB']), [h3, a3, b3] = three;
    const seed = await h2.eval('G.game.seed'), fl = await h2.eval('JSON.stringify(G.game.run.fields || null)');
    await h3.eval(`G.game.seed = ${seed}; G.game.run.fields = ${fl}; 1`);
    const table = [];
    for (const n of [2, 6, 12]) {
      await S.eval(`(() => { G.game.seed = ${seed}; G.game.run.fields = ${fl}; G.game.enterArea(${n}, 'combat'); })(); 1`);
      await S.running(); await S.eval(playing);
      await goTo(two, n); await goTo(three, n);
      const ids1 = await waveIds(S), ids2 = await waveIds(h2), ids3 = await waveIds(h3);
      // (the foes one alone meets are among those of 2 and 3: the same world, the extra added to it)
      const within = (a, b) => { const m = {}; for (const x of b) m[x] = (m[x] || 0) + 1; return a.every((x) => m[x]-- > 0); };
      check(ids1.length > 0 && within(ids1, ids2) && within(ids1, ids3), `area ${n}: the foes of one are among those of two and three (${ids1.length} / ${ids2.length} / ${ids3.length})`);
      const row = { area: n, solo: await shareOf(S, ids1), two: [await shareOf(h2, ids2), await shareOf(g2, ids2)], three: [await shareOf(h3, ids3), await shareOf(a3, ids3), await shareOf(b3, ids3)] };
      table.push(row);
      const f = (o) => `${o.foes}体 k=${o.k.toFixed(3)} 品${o.n.toFixed(1)} 値${Math.round(o.v)}`;
      console.log(`      area ${n}: 1人 ${f(row.solo)} | 2人 ${row.two.map(f).join(' / ')} | 3人 ${row.three.map(f).join(' / ')}`);
      // each one's share is the foes of one over the foes there are, the same on every page: a player has, on the whole, what one alone
      // has (an area's own extra foes may be bigger or smaller ones than its first: the things of one area wobble round it)
      for (const [nm, list, ids] of [['2人', row.two, ids2], ['3人', row.three, ids3]]) {
        check(list.every((o) => Math.abs(o.k - ids1.length / ids.length) < 1e-9), `area ${n} ${nm}: every page's share is the foes of one over the foes there are (${list.map((o) => o.k.toFixed(3)).join(' / ')} = ${ids1.length}/${ids.length})`);
      }
    }
    // (over the areas: a player's things and their worth as one alone has them, within the wobble of what the extra foes are)
    for (const [nm, key] of [['2人', 'two'], ['3人', 'three']]) {
      const rn = table.reduce((a, r) => a + r[key].reduce((x, o) => x + o.n, 0) / r[key].length, 0) / table.reduce((a, r) => a + r.solo.n, 0);
      const rv = table.reduce((a, r) => a + r[key].reduce((x, o) => x + o.v, 0) / r[key].length, 0) / table.reduce((a, r) => a + r.solo.v, 0);
      check(Math.abs(rn - 1) < 0.2 && Math.abs(rv - 1) < 0.25, `${nm}: a player's things over the three areas against one alone: ${rn.toFixed(3)} (worth ${rv.toFixed(3)})`);
    }
    if (OUT) fs.writeFileSync(path.join(OUT, 'share_table.json'), JSON.stringify(table, null, 1));
    await S.close();

    // ================= 1: everyone has their own share, whoever fells the foe (three players) =================
    await foes(h3, 12, [a3, b3]);
    for (const p of three) await p.eval(tally);
    let k = await fell(h3, 5);
    await sleep(1500);
    let c = await Promise.all(three.map(count));
    console.log('      felled by the host', k, JSON.stringify(c));
    check(k >= 3 && c.every((x) => x.roll === k && x.got > 0), `foes the host fells: every one of the three rolls each of them and gets things (${c.map((x) => x.roll + '/' + x.got).join(' ')})`);
    for (const p of three) await p.eval(tally);
    k = await fell(h3, 5, a3);
    await sleep(1800);
    c = await Promise.all(three.map(count));
    console.log('      felled by a guest', k, JSON.stringify(c));
    check(k >= 3 && c.every((x) => x.roll === k && x.got > 0), `foes a guest fells: the same for all three (${c.map((x) => x.roll + '/' + x.got).join(' ')})`);
    // (the others see each one's things fly in to them)
    check(+(await b3.eval('G.Haul.beads.other')) > 0, 'the others see the things fly to each');

    // ================= 8: one who is down has theirs when up again =================
    await b3.eval('(() => { const P = G.player; P.revives = 0; G.game.dev = null; P.hp = 0; P.dead = true; G.game.playerDied(); })(); 1');
    await sleep(600);
    check(await h3.eval('G.Coop.players.get(2).dead'), 'the second guest is down');
    for (const p of three) await p.eval(tally);
    await foes(h3, 6, [b3]);
    const d0 = await count(b3);
    k = await fell(h3, 6);
    await sleep(1800);
    const d1 = await count(b3);
    check(k >= 3 && d1.roll === k && d1.owed === d0.owed + d1.got && d1.me === d0.me && d1.box === d0.box, `down: what comes is owed, none of it let go (rolled ${d1.roll}, owed ${d1.owed}, let go ${d1.me - d0.me})`);
    const held = d1.owed;
    await b3.eval('G.Coop.rise(G.player.pos.clone(), 100, false); G.game.dev = { god: true, speed: 1 }; 1');
    await b3.until('G.Haul.pending() === 0', 15000).catch(() => {});
    const d2 = await count(b3);
    check(held > 0 && d2.owed === 0 && (d2.me - d1.me) + (d2.box - d1.box) === held, `up again: all of it flies in at once (${held} owed, ${d2.me - d1.me} to the bag, ${d2.box - d1.box} on to the box)`);

    // ================= 5: each one's box, a friend's opened; what comes while it is open waits =================
    await fill(a3); await owe(a3, 6);
    await a3.until('G.Haul.pending() === 0', 15000).catch(() => {});
    await sleep(900);
    const abox = await boxOf(a3, 'mine'), abH = await boxOf(h3, 1), abB = await boxOf(b3, 1);
    const colA = await h3.eval('G.Coop.colOf(1)');
    check(abox && abox.n > 0 && abH && abB && abH.n === abox.n && abB.n === abox.n, `the first guest's box stands on every screen with its things (${abox && abox.n} / ${abH && abH.n} / ${abB && abB.n})`);
    check(abH && abH.ring === colA.toLowerCase() && abox.ring === colA.toLowerCase(), `in its owner's colour (${abox && abox.ring} ${colA})`);
    check(!(await h3.eval('G.Haul.boxes.some((b) => b.mine)')) || (await boxOf(h3, 'mine')).p.join() !== abox.p.join(), 'one box a player (the host has none of its own yet, or another)');
    // the second guest opens it and takes a thing; meanwhile more comes to the owner's box: it waits, and goes in once it is closed
    // (both by the box: the screen of a box is put away by one who walks off from it)
    for (const [p, dx] of [[b3, -1.2], [a3, 1.2]]) await p.eval(`(() => { const b = G.Haul.boxes.find((x) => x.owner === 1), P = G.player; P.pos.set(b.pos.x + ${dx}, b.pos.y - 0.5, b.pos.z + 1.6); P.vel.set(0, 0, 0); })(); 1`);
    await sleep(300);
    await b3.eval(`(() => { const b = G.Haul.boxes.find((x) => !x.mine && x.owner === 1); G.InvUI.open(b.cont, b); })(); 1`);
    await b3.until('G.InvUI.isOpen()', 5000).catch(() => {});
    check(await b3.eval('G.InvUI.isOpen()'), "a friend's box can be opened");
    await sleep(500);
    check(await a3.eval('G.Haul.boxBusy()'), 'its owner knows it is open on another screen');
    await owe(a3, 3);
    await a3.until('G.Haul.boxWaiting() === 3', 12000).catch(() => {});
    const busyPend = +(await a3.eval('G.Haul.boxWaiting()'));
    check(busyPend === 3 && (await boxOf(a3, 'mine')).n === abox.n, `what comes to it meanwhile waits (${busyPend} waiting)`);
    await b3.eval(`(() => { const b = G.Haul.boxes.find((x) => !x.mine && x.owner === 1), it = b.cont.items[0]; G.Inv.remove(b.cont, it); G.Inv.put(G.player.bag, it); G.InvUI.close(); })(); 1`);
    await a3.until('G.Haul.boxWaiting() === 0', 6000).catch(() => {});
    await sleep(1000);
    console.log('      closed', await a3.eval('JSON.stringify({ busy: G.Haul.boxBusy(), wait: G.Haul.boxWaiting() })'), await b3.eval('JSON.stringify({ open: G.InvUI.isOpen() })'));
    const after = await boxOf(a3, 'mine'), afterH = await boxOf(h3, 1);
    check(after.n === abox.n - 1 + 3 && afterH && afterH.n === after.n && +(await a3.eval('G.Haul.pending()')) === 0, `closed: the thing taken is gone, the three that waited are in it, on every screen (${abox.n} - 1 + 3 = ${after.n} / ${afterH && afterH.n})`);

    // ================= 13: a thing that does not fit, handed to a friend on the ground =================
    const big = await a3.eval(`(() => { const v = G.VALUABLES.slice().sort((x, y) => y.size[0] * y.size[1] - x.size[0] * x.size[1])[0]; const it = G.Inv.make('valuable', v.id, 1); window.__bigId = v.id; G.Inv.dropToGround(it, G.player.pos.clone()); return v.id + ' ' + v.size.join('x'); })()`);
    await sleep(800);
    const gid = await b3.eval(`(() => { const g = G.Inv.ground.find((x) => x.it.id === '${big.split(' ')[0]}'); return g ? g.gid : 0; })()`);
    await b3.eval('(() => { const P = G.player; P.bag.items = []; G.Inv.changed(P.bag); })(); 1');
    await b3.eval(`(() => { const g = G.Inv.ground.find((x) => x.gid === ${gid}); return g ? G.Inv.pickUp(g) : false; })()`);
    await sleep(800);
    check(gid && await b3.eval(`G.player.bag.items.some((x) => x.id === '${big.split(' ')[0]}')`) && !(await h3.eval(`G.Inv.ground.some((x) => x.gid === ${gid})`)) && !(await a3.eval(`G.Inv.ground.some((x) => x.gid === ${gid})`)), `a big thing (${big}) laid on the ground by one is picked up by another, and gone for all`);

    // ================= 4: shown to the others from the inventory =================
    const shown = await a3.eval(`(async () => {
      const P = G.player, IV = G.Inv; P.bag.items = []; const it = IV.make('valuable', G.VALUABLES[3].id, 1); IV.put(P.bag, it); IV.changed(P.bag);
      G.InvUI.open(null); await new Promise((r) => setTimeout(r, 400));
      const el = [...document.querySelectorAll('[data-uid]')].find((e) => e.dataset.uid === String(it.uid)); if (!el) return 'no item';
      const r = el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent('pointerdown', { button: 2, clientX: r.left + 4, clientY: r.top + 4, bubbles: true }));
      await new Promise((r) => setTimeout(r, 100));
      const line = [...document.querySelectorAll('.iv-menu [data-i]')].find((d) => d.textContent.includes('仲間に見せる')); if (!line) return 'no line';
      line.click(); await new Promise((r) => setTimeout(r, 100)); G.InvUI.close();
      return IV.def(it).name;
    })()`);
    await sleep(800);
    const marked = async (p) => p.eval(`[...document.querySelectorAll('#coop-marks .cm b')].some((b) => b.textContent.includes(${JSON.stringify(shown)}))`);
    check(shown.length > 2 && await marked(h3) && await marked(b3) && await marked(a3), `仲間に見せる: the mark with its name (${shown}) on every screen`);

    // ================= 7: one back after a lost line: nothing twice, nothing lost =================
    // (the second guest has things on their way when its line goes - held there, as if it were down, so the moment is sure)
    await b3.eval(`(() => { const P = G.player, IV = G.Inv; P.bag.items = []; for (let i = 0; i < 4; i++) IV.put(P.bag, IV.make('valuable', G.VALUABLES[1].id, 1)); IV.changed(P.bag); G.Haul.down = () => true; return 1; })()`);
    await owe(b3, 2);
    await sleep(1500);
    const before = JSON.parse(await b3.eval('JSON.stringify({ bag: G.player.bag.items.length, owed: G.Haul.owed.length })'));
    // the area cleared first: one coming back is not paid its clear again
    await h3.eval('for (const e of G.enemies.list) if (e.alive) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: "clear" }, 0); } G.game.clearArea(); 1');
    await b3.until('G.game.areaCleared', 8000).catch(() => {});
    await sleep(800);
    const mid = JSON.parse(await b3.eval('JSON.stringify({ bag: G.player.bag.items.length, owed: G.Haul.owed.length })'));
    await b3.close();
    await h3.until('G.Coop.players.size === 2', 30000).catch(() => {});
    check(await h3.eval('G.Coop.players.size') === 2, 'the second guest dropped out');
    const b4 = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${three.code}&name=GuestB${q}`);
    await b4.booted(); await b4.eval(off);
    await b4.until('G.game.run && G.game.area === 12 && !G.game.transitioning && G.game.areaCleared', 90000);
    await b4.running(); await b4.eval(playing);
    await b4.until('G.Haul.pending() === 0', 15000).catch(() => {});
    await sleep(1000);
    const back = JSON.parse(await b4.eval('JSON.stringify({ bag: G.player.bag.items.length, owed: G.Haul.owed.length, box: (G.Haul.boxes.find((x) => x.mine) || { cont: { items: [] } }).cont.items.length })'));
    console.log('      line lost', JSON.stringify({ before, mid, back }));
    check(before.owed === 2 && back.owed === 0 && back.bag + back.box === mid.bag + mid.owed, `back after a lost line: what was on its way comes in once, the clear not paid again (${mid.bag} + ${mid.owed} -> ${back.bag} + ${back.box})`);

    // ================= 6: the time waited at a gate =================
    // (the guardian's 秘伝の書 left lying in an area reached by a jump would hold one back at the gate: tome.js TM.gate - not here)
    // (stood on the gate's own floor: the height one had where one stood before - a channel, a pit, a ledge - left one under the tunnel's floor
    // or over it, to fall out of the gate at once)
    const toGate = (p) => p.eval('(() => { G.ui.clearScreen(); G.game.state = "playing"; const w = G.world, ex = w.exits.find((x) => x.open), t = w.triggers.find((q) => q.kind === "exit" && q.exit === ex), r = t._r; if (G.Tome) G.Tome.gate = () => false; const x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2, fy = w.floorBelow(x, 2.5, z); window.__gateFrom = [G.player.pos.x, G.player.pos.y, G.player.pos.z].map((v) => Math.round(v * 10) / 10); G.player.pos.set(x, (fy > -50 ? fy : 0) + 0.05, z); G.player.vel.set(0, 0, 0); return 1; })()');
    await sleep(1500);
    // (the clear's boon chosen first on each page: one with it still to choose is not at the gate, and nobody goes on - sync.js onFrame)
    const boon = async (p) => { for (let i = 0; i < 80; i++) { if (await p.eval("(() => { const GM = G.game; if (!GM.rewardPending) { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } return true; } if (GM.state === 'buff') { if (G.ui._buffApi) G.ui._buffApi.pick(0); } else if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } return false; })()")) return true; await sleep(250); } return false; };
    check((await Promise.all([h3, a3, b4].map(boon))).every(Boolean), 'each has chosen the boon of the clear');
    await toGate(h3);
    await h3.gameFor(3);
    console.log('      gate', await h3.eval('JSON.stringify({ at: G.Coop.players.get(0).at, w: G.game.run.gateW || null, from: window.__gateFrom, pos: [G.player.pos.x, G.player.pos.y, G.player.pos.z].map((v) => Math.round(v * 10) / 10), st: G.game.state, tr: !!G.game.transitioning, cl: G.game.areaCleared, area: G.game.area })'));
    const wH = JSON.parse(await h3.eval('JSON.stringify(G.game.run.gateW || null)')), wA = JSON.parse(await a3.eval('JSON.stringify(G.game.run.gateW || null)'));
    check(wH && wH.total >= 2 && wH.by[12] >= 2 && !(wA && wA.total > 0), `the time one stands in a gate waiting is measured, for that one only (${JSON.stringify(wH)} / ${JSON.stringify(wA)})`);
    await toGate(a3); await toGate(b4);
    await h3.until('G.game.area === 13', 30000).catch(() => {});
    check(await h3.eval('G.game.area === 13'), 'all in the gate: on they go');

    // ================= the pictures: two screens side by side =================
    if (OUT) {
      const [h, g] = two;
      for (const p of two) await p.eval(playing);
      // (somewhere open: the host at its spawn, the guest a little apart, both looking at the ground between them)
      const at = JSON.parse(await h.eval('JSON.stringify([G.player.pos.x, G.player.pos.y, G.player.pos.z])'));
      const mid2 = [at[0], at[1], at[2] - 6], gAt = [at[0] + 4, at[1], at[2] - 3];
      await stand(h, at, mid2); await stand(g, gAt, mid2);
      // the foes brought there and felled: the things fly to each of them
      await h.eval(`(() => { let i = 0; for (const e of G.enemies.list) if (e.alive && e._nid && !e.custom && !e.boss && i < 5) { e.pos.set(${mid2[0]} + (i % 3 - 1) * 1.6, ${mid2[1]}, ${mid2[2]} - Math.floor(i / 3) * 1.4); e.noReward = false; e.state = 'idle'; i++; } })(); 1`);
      await sleep(900);
      await stand(h, at, mid2); await stand(g, gAt, mid2);
      await h.eval(`(() => { let i = 0; for (const e of G.enemies.list) if (e.alive && e._nid && !e.custom && !e.boss && i < 5) { G.combat.damageEnemy(e, 1e7, { src: 'bullet' }); i++; } })(); 1`);
      await sleep(450);
      await shot(two, 'drop_beads');
      await sleep(250);
      await shot(two, 'drop_beads2');
      await h.until('G.Haul.pending() === 0', 8000).catch(() => {});
      // each one's box, in its colour (the bag full: the rest goes on to the box by the gates)
      await fill(h); await fill(g);
      await owe(h, 5, mid2); await owe(g, 5, mid2);
      await h.until('G.Haul.pending() === 0', 15000).catch(() => {}); await g.until('G.Haul.pending() === 0', 15000).catch(() => {});
      await sleep(1200);
      const hb = await boxOf(h, 'mine'), gb = await boxOf(g, 'mine');
      if (hb && gb) {
        const c = [(hb.p[0] + gb.p[0]) / 2, hb.p[1] - 0.5, (hb.p[2] + gb.p[2]) / 2];
        // (a spot of open floor 4 m off, on the boxes' level: the first of eight ways round that has one)
        const spot = JSON.parse(await h.eval(`(() => { const w = G.world, c = [${c.join(',')}]; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 2, x = c[0] + Math.cos(a) * 4.2, z = c[2] + Math.sin(a) * 4.2, f = w.floorBelow(x, c[1] + 2, z); if (Math.abs(f - c[1]) < 0.6 && w.boxFree(x - 0.9, f + 0.1, z - 0.9, x + 0.9, f + 1.9, z + 0.9)) return JSON.stringify([x, f, z, Math.cos(a), Math.sin(a)]); } return JSON.stringify([c[0], c[1], c[2] + 4, 0, 1]); })()`));
        const [sx, sy, sz, ux, uz] = spot;
        await stand(h, [sx - uz * 0.9, sy, sz + ux * 0.9], [c[0], c[1] - 0.4, c[2]]); await stand(g, [sx + uz * 0.9, sy, sz - ux * 0.9], [c[0], c[1] - 0.4, c[2]]);
        await sleep(700);
        await shot(two, 'drop_boxes');
        // the guest opens the host's box
        await g.eval(`(() => { const b = G.Haul.boxes.find((x) => !x.mine && x.owner === 0); G.InvUI.open(b.cont, b); })(); 1`);
        await sleep(900);
        await shot(two, 'drop_friendbox');
        await g.eval('G.InvUI.close(); 1');
        await sleep(400);
      }
      // 仲間に見せる: the guest's menu, and the mark on the host's screen
      await stand(h, at, gAt); await stand(g, gAt, at);
      const nm = await g.eval(`(async () => {
        const P = G.player, IV = G.Inv; P.bag.items = []; const it = IV.make('valuable', G.VALUABLES[5].id, 1); IV.put(P.bag, it); IV.changed(P.bag);
        G.InvUI.open(null); await new Promise((r) => setTimeout(r, 500));
        const el = [...document.querySelectorAll('[data-uid]')].find((e) => e.dataset.uid === String(it.uid)); if (!el) return '';
        const r = el.getBoundingClientRect();
        el.dispatchEvent(new PointerEvent('pointerdown', { button: 2, clientX: r.left + 6, clientY: r.top + 6, bubbles: true }));
        await new Promise((r) => setTimeout(r, 200)); return IV.def(it).name; })()`);
      await sleep(300);
      await g.shot(path.join(OUT, 'drop_showmenu_guest.png'));
      await g.eval(`(() => { const line = [...document.querySelectorAll('.iv-menu [data-i]')].find((d) => d.textContent.includes('仲間に見せる')); if (line) line.click(); G.InvUI.close(); G.ui.clearScreen && G.ui.clearScreen(); G.game.state = 'playing'; })(); 1`);
      await sleep(700);
      await shot(two, 'drop_show');
      console.log('      shown', nm);
      // down, and up again: what came meanwhile flies in at once
      await g.eval('(() => { const P = G.player; P.revives = 0; G.game.dev = null; P.hp = 0; P.dead = true; G.game.playerDied(); })(); 1');
      await sleep(900);
      await h.eval(`(() => { let i = 0; for (const e of G.enemies.list) if (e.alive && e._nid && !e.custom && !e.boss && i < 4) { e.pos.set(${at[0]} + i * 1.5 - 2, ${at[1]}, ${at[2]} - 8); e.state = 'idle'; e.noReward = false; i++; } })(); 1`);
      await sleep(700);
      await h.eval(`(() => { let i = 0; for (const e of G.enemies.list) if (e.alive && e._nid && !e.custom && !e.boss && i < 4) { G.combat.damageEnemy(e, 1e7, { src: 'bullet' }); i++; } })(); 1`);
      await sleep(1200);
      await shot(two, 'drop_down');
      const owedDown = await g.eval('G.Haul.owed.length');
      await g.eval('(() => { G.player.bag.items = []; G.Inv.changed(G.player.bag); G.Coop.rise(G.player.pos.clone(), 100, false); G.game.dev = { god: true, speed: 1 }; G.ui.clearScreen && G.ui.clearScreen(); G.game.state = "playing"; })(); 1');
      await stand(g, gAt, [at[0], at[1], at[2] - 8]);
      await sleep(550);
      await shot(two, 'drop_rise');
      console.log('      owed while down', owedDown);
    }
    for (const p of [h2, g2, h3, a3, b4]) check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | '));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nDROP TEST FAILED (${fails.length})` : '\nDROP TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
