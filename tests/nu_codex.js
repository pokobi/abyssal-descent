'use strict';
// The codex as the tests read it (js/nuicodex.js: its list is a page at a time). A string put in front of what runs in the page:
// cxTab(id) turns to a part and gives its row at the left, cxAll(f) asks f of every square of every page, cxFind(name) turns to the page
// of that name and gives its square (null: not listed)
module.exports = `
  const cxTab = (id) => { const t = document.querySelector('#nx-side .nx-tab[data-t="' + id + '"]'); if (t) t.click(); return document.querySelector('#nx-side .nx-tab[data-t="' + id + '"]'); };
  const cxFlip = (d) => { const n = document.querySelector('#nx-page .nx-pg[data-pg="' + d + '"]'); if (!n || n.disabled) return false; n.click(); return true; };
  const cxAll = (f) => { while (cxFlip(-1)); const l = []; do l.push(...[...document.querySelectorAll('#nx-grid .nx-it')].map(f)); while (cxFlip(1)); while (cxFlip(-1)); return l; };
  const cxName = (e) => e.querySelector('.nx-nm').textContent;
  const cxFind = (name) => { while (cxFlip(-1)); do { const e = [...document.querySelectorAll('#nx-grid .nx-it')].find((x) => cxName(x) === name); if (e) return e; } while (cxFlip(1)); return null; };
`;
