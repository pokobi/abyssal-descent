'use strict';
// A worker beside the game: the people of the rooms (keepfigs.js, keepfolk.js) have their shapes carved over here, so that no frame waits for
// them. Asked for a type, it answers { t, parts: bone -> surface -> plain arrays } (keepfigs.js KF.pack), or { t, err }.
// It has no page: what the files look for as they are read is answered with nothing.
{
  const none = () => { const f = function () {}; return new Proxy(f, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator || k === 'then' ? undefined : k === 'prototype' ? {} : k === 'length' ? 0 : k in t ? t[k] : none()), set: (t, k, v) => { t[k] = v; return true; }, apply: () => none(), construct: () => none() }); };
  const store = { getItem: () => null, setItem() {}, removeItem() {} };
  for (const [k, v] of [['window', self], ['document', none()], ['localStorage', store], ['sessionStorage', store], ['matchMedia', () => ({ matches: false, addEventListener() {} })], ['innerWidth', 1280], ['innerHeight', 720], ['devicePixelRatio', 1], ['Image', function () { return none(); }]]) if (!(k in self)) self[k] = v;
}
// (each with the release's own mark, as the page asks for them: no file kept by the browser from the release before is read in with this one)
const Q = new URLSearchParams(self.location.search), MARK = Q.get('v') ? '?v=' + Q.get('v') : '';
importScripts(Q.get('three'), ...['util.js', 'gfx.js', 'avatar.js', 'mercfigs.js', 'keepfigs.js', 'keepfolk.js'].map((f) => f + MARK));
self.onmessage = (e) => { const t = e.data; try { const [parts, move] = self.G.KeepFigs.pack(t); self.postMessage({ t, parts }, move); } catch (x) { self.postMessage({ t, err: String((x && x.stack) || x) }); } };
