'use strict';
// A word too long for the real line (PeerJS, json: nothing of 16300 bytes or more) goes over in pieces and comes out whole, and the line stands.
// Plain node: js/coop/net.js in two pages of its own, a stand-in for PeerJS between them that refuses what the real one refuses. (The other
// co-op tests run over a BroadcastChannel, which has no such limit.)
//   node tests/coop/net_split_test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.resolve(__dirname, '../../js/coop/net.js'), 'utf8');
const LIMIT = 16300, fails = [], wait = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };

// ---- the stand-in: a broker, its stations, and lines that carry text one way in order
const peers = new Map(), sent = [];
const emitter = () => { const h = {}; return { on(k, f) { (h[k] = h[k] || []).push(f); }, emit(k, a) { for (const f of h[k] || []) f(a); } }; };
function conn(peer, metadata) {
  const c = Object.assign(emitter(), { peer, metadata, open: false, other: null });
  c.send = (m) => {
    if (!c.open) { c.emit('error', { type: 'not-open-yet' }); return; }
    const s = JSON.stringify(m), n = Buffer.byteLength(s); if (n >= LIMIT) { c.emit('error', { type: 'message-too-big' }); return; }
    sent.push([m, n]); setImmediate(() => { if (c.other.open) c.other.emit('data', JSON.parse(s)); });
  };
  c.close = () => { for (const q of [c, c.other]) if (q && q.open) { q.open = false; setImmediate(() => q.emit('close')); } };
  return c;
}
class Peer {
  constructor(id) { Object.assign(this, emitter()); this.id = id; peers.set(id, this); setImmediate(() => this.emit('open')); }
  connect(to, o) { const a = conn(to, o.metadata), b = conn(this.id, o.metadata); a.other = b; b.other = a; setImmediate(() => { peers.get(to).emit('connection', b); a.open = b.open = true; b.emit('open'); a.emit('open'); }); this.last = a; return a; }
  destroy() { peers.delete(this.id); }
}
function page() {
  const g = { Peer, URLSearchParams, performance, setTimeout, clearTimeout, setInterval, clearInterval, console, crypto: globalThis.crypto, location: { search: '' }, addEventListener() {} };
  g.window = g; vm.createContext(g); vm.runInContext(SRC, g); return g.CoopNet;
}

(async () => {
  const A = page(), B = page(); A.start('AAAA', true); B.start('BBBB', true); await wait(20);
  check(A.station.state === 'up' && B.station.state === 'up', 'both stations are up');
  // a room: the host takes the guest in
  const host = A.host(), hg = [], gg = []; let left = 0, came = 0;
  host.onpeer = (id) => { came = id; }; host.onmsg = (id, m) => hg.push(m); host.onleave = () => { left++; };
  const guest = B.guest('AAAA', { v: '1' }); guest.onmsg = (id, m) => gg.push(m); guest.onleave = () => { left++; };
  await wait(60); check(came === 1, 'the guest is in the room');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // short words as ever: one each, as they are
  sent.length = 0; guest.send(0, { t: 'p', x: 1 }); await wait(10);
  check(sent.length === 1 && same(sent[0][0], { t: 'p', x: 1 }) && same(hg, [{ t: 'p', x: 1 }]), 'a short word goes as it is');

  // the word a page sends when its world differs, for the biggest field there is (12158 things in the way)
  const fpq = { t: 'fpq', n: 8, h: Array.from({ length: 12158 }, (_, i) => ((i * 2654435761) >>> 0).toString(36)).join(',') };
  hg.length = 0; sent.length = 0; guest.send(0, { t: 'a' }); guest.send(0, fpq); guest.send(0, { t: 'b' }); await wait(40);
  check(hg.length === 3 && hg[0].t === 'a' && same(hg[1], fpq) && hg[2].t === 'b', `a word of ${Buffer.byteLength(JSON.stringify(fpq))} bytes comes over whole and in its place (${sent.length - 2} pieces)`);
  check(!left, 'the line stands');

  // and from the host, whatever the letters are (three bytes each, two halves of one letter cut apart, letters that are written with a stroke before them)
  for (const [what, s] of [['Japanese', '深淵の回廊'.repeat(4000)], ['emoji', 'a' + '🔥'.repeat(9000)], ['quotes and strokes', '"\\\n'.repeat(9000)]]) {
    gg.length = 0; sent.length = 0; host.send(1, { t: 'x', s }); await wait(40);
    check(gg.length === 1 && gg[0].s === s, `${what}: whole again`); check(sent.every((q) => q[1] < LIMIT), `${what}: every piece under the limit (the longest ${Math.max(...sent.map((q) => q[1]))} bytes)`);
  }
  // one longer than anything the game says is not sent, and does no harm
  const cw = console.warn; let warned = 0; console.warn = () => { warned++; }; gg.length = 0; host.send(1, { t: 'x', s: 'a'.repeat(2e6) }); host.send(1, { t: 'y' }); await wait(20); console.warn = cw;
  check(warned === 1 && gg.length === 1 && gg[0].t === 'y' && !left, 'one beyond all measure is let be, the next goes through');

  // ---- what comes in broken
  const P = (k, n, d) => ({ t: '_pc', k, n, d }), run = (list) => { const j = A.joiner(); return list.map(j).filter((v) => v !== undefined); };
  const txt = JSON.stringify({ t: 'z', v: 1 }), h1 = txt.slice(0, 5), h2 = txt.slice(5);
  check(same(run([P(0, 2, h1), P(1, 2, h2)]), [{ t: 'z', v: 1 }]), 'two pieces make one');
  check(same(run([P(0, 2, h1), { t: 'q' }, P(1, 2, h2)]), [{ t: 'q' }]), 'one left off halfway is dropped, the next word read');
  check(same(run([P(0, 3, h1), P(0, 2, h1), P(1, 2, h2)]), [{ t: 'z', v: 1 }]), 'begun again: the first is dropped');
  for (const [what, l] of [['a piece missing', [P(0, 3, h1), P(2, 3, h2)]], ['the same piece twice', [P(0, 3, h1), P(1, 3, 'x'), P(1, 3, 'x')]], ['another count', [P(0, 2, h1), P(1, 3, h2)]], ['no start', [P(1, 2, h2)]], ['no text', [P(0, 1, 5)]], ['no count', [P(0, undefined, txt)]],
    ['a count beyond measure', [P(0, 1e9, h1), P(1, 1e9, h2)]], ['a piece beyond measure', [P(0, 1, 'a'.repeat(5001))]], ['a count that is no whole number', [P(0, 1.5, txt), P(1, 1.5, txt)]], ['not json', [P(0, 1, '{"t":')]], ['a list for a place', [P([0], 1, txt)]]]) {
    let out = null; try { out = run(l); } catch (e) { out = ['threw ' + e.message]; } check(out.length === 0, `${what}: nothing comes of it (${JSON.stringify(out)})`);
  }
  // any other trouble on the line is the end of it, as ever
  peers.get('abyssal-descent-coop-BBBB').last.emit('error', { type: 'negotiation-failed' }); await wait(10);
  check(left === 1, 'another error still ends the line');
  console.log(fails.length ? `NET SPLIT TEST FAILED (${fails.length})` : 'NET SPLIT TEST PASSED'); process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack); process.exit(1); });
