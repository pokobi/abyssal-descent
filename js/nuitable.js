'use strict';
// The PC's 功績の台 (a phone keeps meta.js' own): what every class starts a run with, bought with 功績, and the way into each class's
// branch (js/nuiclass.js NC.tree). It only draws: the rules, the prices and the wiring (data-buy / data-ref / data-mc / data-c, #mt-all,
// #mt-back) are meta.js M.openTable's. The looks: css/nui_table.css (every name there starts with nb-).
(function () {
  const N = G.NUI, NC = G.NuClass; if (!N || !N.on || !NC) return;
  const NT = (G.NuTable = {}), U = G.U, UI = G.ui, esc = N.esc;
  // (how many or how much of it stands on the steps at its right: the line beside the name says only of what. The others keep meta.js' words)
  const SAY = { boon: '出発時に加護を選ぶ', hp: '最大HP', cd: 'スキル・アルティメットのクールタイム', coins: '出発時のコイン', freeForge: 'エリアごとの防具リロール無料', lantern: '出発時の魂の灯火' };
  const say = (c) => SAY[c.id] || (c.id === 'flask' ? c.desc.replace(/^[^。]*。/, '') : c.desc);

  NT.draw = function (back) {
    const M = G.Meta, m = M.data(), HU = G.HallUI;
    // a row: what it is, what it does, its steps - the reached ones lit, the price under the next - and the way to take it back
    const row = (c) => {
      const n = m.buy[c.id] | 0, nx = M.nextCommon(c.id), names = c.steps || [c.name === '一の巻を持って出発' ? '1つ' : 'あり'];
      return `<div class="nb-row${n ? ' own' : ''}${nx ? '' : ' full'}${c.price.every((p) => p >= 1000) ? ' hi' : ''}" data-id="${c.id}">${N.cell({ r: 'common', icon: c.icon, size: 52 })}<div class="nb-w"><b class="nu-m22">${esc(c.name)}</b><p class="nu-l16">${esc(say(c))}</p></div>
        <div class="nb-steps">${names.map((t, i) => `<div class="${i < n ? 'on' : i === n ? 'nx' : ''}"><span>${esc(t)}</span><s></s>${nx && i === n ? NC.price(nx.price, `data-buy="${c.id}"`) : ''}</div>`).join('')}</div>
        <div class="nb-ref">${n ? NC.undo(`data-ref="${c.id}"`) : ''}</div></div>`;
    };
    // who comes along, once bought
    const mercs = () => {
      const n = m.buy.merc | 0; if (!n) return ''; const MS = G.Rooms2.MERCS, cur = M.mercOf(m), can = M.mercKinds(n);
      return `<div class="nb-mercs"><span class="nu-l16">連れて行く傭兵</span>${Object.keys(MS).concat('none').map((k) => {
        const d = MS[k], ok = !d || can.includes(k), on = cur === k;
        return `<button class="nb-merc${on ? ' on' : ''}${ok ? '' : ' off'}"${ok && !on ? ` data-mc="${k}"` : ''} ${d ? N.tip(d.name, d.role, U.descHTML(d.desc) + (ok ? '' : '<div class="nc-tn">「全5種」で解放</div>')) : ''} tabindex="-1">${N.LAMP}${d ? `<i>${N.icon(d.icon, 'm')}</i>` : ''}<b>${d ? esc(d.name.replace('傭兵', '')) : 'なし'}</b></button>`;
      }).join('')}</div>`;
    };
    const cls = (c) => {
      let k = null; try { k = M.kitOf(c.id); } catch (e) { k = null; }
      const nm = (d) => (d ? esc(d.name) : '—'), sk = G.SKILL_BY_ID, sp = M.spent({ buy: {}, cls: { [c.id]: m.cls[c.id] || {} } });
      return `<button class="nu-row nb-cls" data-c="${c.id}" tabindex="-1">${N.LAMP}<i>${N.icon(c.icon, 'l')}</i><span class="nu-row-w"><b class="m">${esc(c.name)}</b>${k ? `<span>${nm(G.WEAPON_BY_ID[k.gun])}・${nm(G.MELEE_BY_ID[k.melee])}</span><span>${nm(sk[k.skill])} Lv${(k.lv | 0) + 1}・${nm(sk[k.ult])}</span>` : ''}</span>${sp ? `<b class="nb-sp">${NC.pts(sp)}</b>` : ''}</button>`;
    };
    const used = M.spent(m);
    const s = UI.screen(N.page({ id: 'nb-table', cls: 'nb-page', title: '功績の台', chips: NC.purse(),
      body: `<div class="nb-l"><div class="nu-hd">共通の強化</div>${M.COMMON.map(row).join('')}${mercs()}</div>
        <div class="nb-r"><div class="nu-hd">クラスの強化</div>${G.Classes.LIST.map(cls).join('')}</div>
        <div class="nc-back">${N.btn({ label: HU ? HU.leaveWord(back) : '戻る', key: 'Esc', id: 'mt-back', tip: 'data-esc' })}</div>
        <div class="nu-ops nc-ops">${N.btn({ label: '全て払い戻す', id: 'mt-all', off: !used })}</div>${m.got ? '' : `<p class="nu-foot">${M.WORDS.how}</p>`}`,
      foot: [] }), 'nu-scr dim');
    s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    return s;
  };
  // a price that cannot be paid: said by a shake (the sound is meta.js')
  NT.nope = function (b) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); };
})();
