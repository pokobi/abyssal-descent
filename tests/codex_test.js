'use strict';
// The codex's field list (codex.js stages): every field a new run can draw is listed, a retired one (runplan.js R.RETIRED) is not.
// Its foes: every kind some area can bring is listed, and none that no area can (what is found could never come to the whole).
//   node tests/codex_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9895;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); 1");
    // every field counted as met (an unmet one shows as ？？？), then the codex's field tab
    const r = await J(p, `
      const R = G.Run, all = [...new Set(R.TIERS.flat())].filter((f) => R.isField(f));
      for (const f of all) G.save.data.codex.items['stage_' + f] = true;
      G.codex.open();
      const t = [...document.querySelectorAll('.cx-tab')].find((e) => e.dataset.t === 'stage'); t.click();
      const shown = [...document.querySelectorAll('.cx-item .cn')].map((e) => e.textContent);
      const count = +(([...document.querySelectorAll('.cx-tab')].find((e) => e.dataset.t === 'stage').querySelector('.cx-count') || {}).textContent || -1);
      const nm = (f) => (G.Tex.BIOMES[f] ? G.Tex.BIOMES[f].name : R.FIELD_NAME[f] || f);
      const retired = all.filter((f) => R.RETIRED.has(f)), live = all.filter((f) => !R.RETIRED.has(f));
      // what new runs can draw, over many seeds
      const drawn = new Set();
      for (const d of ['easy', 'normal', 'hard', 'extra']) for (let s = 1; s <= 60; s++) for (const f of R.fieldsFor(s * 7919, { id: d })) drawn.add(f);
      return { shown, count, retired: retired.map(nm), live: live.map(nm), drawn: [...drawn].map(nm), drawnRetired: retired.filter((f) => drawn.has(f)), body: document.querySelector('.codex').textContent.indexOf('新しいランには現れない') };
    `);
    check(r.shown.length >= 8 && r.count === r.shown.length, `the field tab lists ${r.shown.length} fields, the tab's count agrees (${r.count})`);
    check(r.retired.length >= 2 && r.retired.every((n) => r.shown.indexOf(n) < 0), `no retired field is listed (${r.retired.join(', ')})`);
    check(r.drawnRetired.length === 0, `no new run draws a retired field (${r.drawnRetired.join(', ')})`);
    const miss = r.drawn.filter((n) => r.shown.indexOf(n) < 0);
    check(miss.length === 0, `every field a new run can draw is listed (${r.drawn.length} drawn; missing: ${miss.join(', ') || 'none'})`);
    check(r.shown.every((n) => n !== '？？？'), 'every listed field shows its name');
    check(r.body < 0, 'no "not in new runs" note is left');
    // a gun's trait shows its own numbers (data_weapons.js G.traitInfo) in the gear group's weapon tab
    const w = await J(p, `
      G.save.data.codex.items.s_swarm = true;
      G.codex.open();
      const grp = [...document.querySelectorAll('.cx-grp')].find((e) => e.dataset.g === 'gear'); if (grp && !grp.classList.contains('on')) grp.click();
      const t = [...document.querySelectorAll('.cx-tab')].find((e) => e.dataset.t === 'weapon'); if (!t.classList.contains('on')) t.click();
      // data-i counts within the tab's own sorted list, so the gun is found by its name
      const def = G.WEAPONS.find((x) => x.id === 's_swarm'), it = [...document.querySelectorAll('.cx-item')].find((e) => (e.querySelector('.cn') || {}).textContent === def.name); if (it) it.click();
      const ti = G.traitInfo(def), body = document.querySelector('.codex').textContent;
      const t2 = document.querySelector('.cx-tab[data-t="weapon"]');
      return { tab: t2.classList.contains('on') && !t2.classList.contains('cx-off'), item: !!it, desc: ti.desc, has: body.indexOf(ti.name + ': ' + ti.desc) >= 0 };
    `);
    check(w.tab && w.item && w.has && /75%/.test(w.desc), `the gear group's weapon tab shows s_swarm's trait with its own numbers (${w.desc})`);
    // the foes: with the extra open and none met yet, what the areas of every difficulty can bring, and the gold mimic
    const f = await J(p, `
      const R = G.Run, D = G.save.data, was = R.cur, cl = D.records.clears, met = D.codex.enemies, out = new Set(['mimic_gold']);
      D.records.clears = { hard: 1 }; D.codex.enemies = {};
      try {
        for (const id in R.DIFFS) { R.set(id, R.XMAX); for (let n = 1; n <= R.areas(); n++) if (!R.isBoss(n) && !R.isPrep(n)) for (const k of R.drawPool(R.DIFFS[id].segs[R.seg(n)][0], R.DIFFS[id], R.seg(n))) if (R.isField(k) && !R.RETIRED.has(k)) for (const [d] of G.game.enemyPool(n, k)) out.add(d.id); }
        G.codex.open();
        const t = document.querySelector('.cx-tab[data-t="enemy"]');
        return { n: +t.querySelector('.cx-count').textContent, want: out.size, all: G.ENEMIES.length };
      } finally { R.cur = was; D.records.clears = cl; D.codex.enemies = met; }
    `);
    check(f.want > 100 && f.n === f.want, `the foes listed (${f.n}) are those some area can bring (${f.want}, of ${f.all} in the game)`);
    await sleep(200);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nCODEX TEST FAILED (${fails.length})` : '\nCODEX TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
