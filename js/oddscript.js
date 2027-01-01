'use strict';
// The writing of the signs in the world: plain English in one condensed face, drawn on a canvas. A sign asks for its line by a key (SAY below);
// capitals are written as they stand; a key the table does not know gives an everyday word, always the same one (lines too small to read: pages, notices).
//   G.Odd.text(ctx, word, x, y, size, o)  the middle of the line at x, y; size = the height of a letter.
//     o: { n: about how many letters there is room for, col, w: how heavy (0.13; under 0.1: the thin core of a tube), down: letters under one another, max: the longest it may be }
//   G.Odd.len(word, size, o)              how long that line will be
//   G.Odd.say(word, o)                    what will stand there
//   G.Odd.mark(ctx, kind, x, y, size, col) a sign of shapes: 'up' 'down' 'left' 'right' 'stop' 'ring' 'star' 'bolt' 'cup' 'drop' 'gate' 'cross'
window.G = window.G || {};
(() => {
  const SAY = {
    // the mall
    nobody: 'GET OUT', WEARb: 'CLOTHING', SHOESb: 'SINCE 1974', BOOKSb: 'BOOKS & MAGAZINES', CAFEb: 'COFFEE & TEA', TOYSb: 'GAMES & HOBBIES', ELECTRICb: 'TV & AUDIO', DRUGb: 'PHARMACY', HOMEb: 'FURNITURE', WATCHb: 'REPAIRS', FLOWERSb: 'FRESH DAILY', MUSICb: 'RECORDS & CDS', GLASSESb: 'EYE TESTS', NOODLESb: 'HOT & FRESH', CURRYb: 'EAT IN', BAKERYb: 'BAKED DAILY', SWEETSb: 'ICE CREAM',
    EXITb: 'WAY OUT', 'EVENT SQUAREb': 'LIVE SHOWS', INFORMATIONb: 'CUSTOMER SERVICE', RESTROOMb: '1F - 3F', sheet0: 'GRAND SALE', sheet1: 'COLD DRINKS', sheet2: 'OPEN DAILY', sheet3: 'SPRING FAIR', sheet4: 'SUMMER SALE', sheet5: 'AUTUMN FAIR', sheet6: 'WINTER SALE', sheet7: 'COFFEE BREAK', plan: 'FLOOR GUIDE', plan2: 'YOU ARE HERE', 'the lost children': 'LOST CHILDREN', 'the one who minds them': 'STAFF',
    // the power plant, the mine's iron
    dial0: '0', dial1: '2', dial2: '4', dial3: '6', dial4: '8', dial5: '10', unit0: 'BAR', unit1: 'kW', unit2: 'PSI', unit3: 'kV', tag1: '1', tag2: '2', no: 'UNIT', cart: 'MODEL 4', serial: 'NO. 217', made: '1968', volts: '440 VOLTS', check: 'TESTED', high: 'HIGH VOLTAGE',
    // the station
    stlab: 'LAB', stlabb: 'RESEARCH', stgreen: 'GARDEN', stgreenb: 'HYDROPONICS', sthangar: 'HANGAR', sthangarb: 'SHUTTLE BAY', stlive: 'CREW', stliveb: 'QUARTERS', ststore: 'STORAGE', ststoreb: 'CARGO', stpower: 'POWER', stpowerb: 'REACTOR', sthub: 'HUB', sthubb: 'CENTRAL', stdock: 'DOCK', stdockb: 'AIRLOCK', stgate: 'GATE', stgateb: 'EXIT', string: 'RING', stringb: 'OUTER DECK', stspine: 'SPINE', stspineb: 'MAIN CORRIDOR', stshop: 'SHOP', stshopb: 'SUPPLIES', stvolt: 'DANGER', stlow: 'LOW G', stlowb: 'HOLD RAIL', stcrate0: 'CARGO', stcrate1: 'FOOD', stcrate2: 'PARTS', stcrate3: 'WATER', watch: 'SECURITY',
    // the neon streets
    late: 'BAR', open: 'OPEN', guard: 'SECURITY', unit: '7',
  };
  const WIDE = ['CAFE', 'HOTEL', 'KARAOKE', 'PIZZA', 'LAUNDRY', 'RAMEN', 'ARCADE', 'RECORDS', 'DINER', 'CINEMA', 'PAWN SHOP', 'COCKTAILS', 'BILLIARDS', 'GUITARS', 'MASSAGE', 'NIGHT CLUB', 'TATTOO', 'JAZZ BAR', 'PARKING', 'MOTEL', 'BARBER', 'CAMERAS', 'NOODLES', 'REPAIRS', 'LIVE MUSIC', 'PHARMACY', 'BOWLING', 'TEA HOUSE', 'SUSHI', 'GAMES', 'LIQUOR', 'TAXI'];
  const TALL = ['BAR', 'HOTEL', 'CLUB', 'PUB', 'SAUNA', 'GRILL', 'FOOD', 'MUSIC', 'BOOKS', 'JAZZ', 'OPEN', 'SUSHI', 'CAFE', 'DISCO', 'DRUGS', 'POOL'], ROAD = ['MOTEL', 'GAS', 'DINER', 'GARAGE', 'FARM', 'CHURCH', 'FEED', 'BARN'], SCR = ['ON AIR', 'NEW', 'WATER', 'POWER'], BILL = ['LIVE', 'SALE', 'NEW', 'OPEN'];
  const MANY = { wide: WIDE, tall: TALL, twister: ROAD, screen: SCR, neon: BILL };
  const PLAIN = ['A', 'I', 'OF', 'TO', 'IN', 'IT', 'THE', 'AND', 'NOT', 'ALL', 'WAS', 'THAT', 'WITH', 'FROM', 'THEY', 'ONCE', 'DOWN', 'UNDER', 'LIGHT', 'WATER', 'STONE', 'NIGHT', 'BEFORE', 'WITHIN', 'SILENT', 'RETURN', 'NOTHING', 'THROUGH', 'BETWEEN', 'DARKNESS', 'FORGOTTEN'];
  const hash = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 13) >>> 0; };
  function say(word, o) {
    word = String(word); if (Object.prototype.hasOwnProperty.call(SAY, word)) return SAY[word];
    const m = /^([a-z]+)(\d+)$/.exec(word); if (m && MANY[m[1]]) return MANY[m[1]][m[2] % MANY[m[1]].length];
    if (/^[A-Z0-9][A-Z0-9 .,&'-]*$/.test(word)) return word;
    const n = o && o.n, L = n ? PLAIN.filter((q) => Math.abs(q.length - Math.min(9, n)) < 2) : PLAIN; return L[hash(word) % L.length];
  }
  let own = null;
  const FACE = (thin, px) => `${thin ? 500 : 800} ${px.toFixed(2)}px "Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif`, CAP = 0.72;
  const wide = (t, size) => { if (!own) own = document.createElement('canvas').getContext('2d'); let w = 0; if (own && own.measureText) { own.font = FACE(false, 100); w = own.measureText(t).width; } return (w > 0 ? w : t.length * 62) / 100 * size / CAP; };
  const STEP = 1.28;
  const len = (word, size, o) => { const t = say(word, o); return o && o.down ? ((t.length - 1) * STEP + 1) * size : wide(t, size); };
  function text(c, word, x, y, size, o) {
    o = o || {}; const t = say(word, o); let l = len(word, size, o), sx = 1;
    // (no room named: the room its letters were counted for)
    const room = o.max || (o.n ? Math.max(1.2, o.n * 1.02) * size : 0);
    if (room && l > room) { const k = room / l; if (o.down) { size *= k; } else { sx = Math.max(0.74, k); size *= k / sx; } l = room; }
    const wt = o.w || 0.13, thin = wt < 0.1; c.save(); if (o.col) c.strokeStyle = c.fillStyle = o.col; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; c.font = FACE(thin, size / CAP); c.lineWidth = Math.max(0, wt - 0.15) * size;
    const put = (q, px, py, k) => { c.save(); c.translate(px, py + size / 2); c.scale(k, 1); if (!thin && c.lineWidth > 0.2 && wt > 0.155) c.strokeText(q, 0, 0); c.fillText(q, 0, 0); c.restore(); };
    if (o.down) [...t].forEach((q, k) => put(q, x, y - l / 2 + (k * STEP + 0.5) * size, 1)); else put(t, x, y, sx * (thin ? wide(t, size) / Math.max(1, c.measureText(t).width || 1) : 1));
    c.restore(); return l;
  }
  const M = {
    up: (p) => p([[0, 0.45], [0, -0.45]], [[-0.35, -0.1], [0, -0.45], [0.35, -0.1]]), star: (p) => p([[0, -0.5], [0, 0.5]], [[-0.45, -0.25], [0.45, 0.25]], [[-0.45, 0.25], [0.45, -0.25]]),
    cup: (p) => p([[-0.35, -0.3], [-0.25, 0.4], [0.2, 0.4], [0.3, -0.3], [-0.35, -0.3]], [[0.28, -0.1], [0.5, -0.05], [0.24, 0.2]]),
    drop: (p) => p([[0, -0.5], [-0.32, 0.12], [0, 0.45], [0.32, 0.12], [0, -0.5]]), gate: (p) => p([[-0.4, 0.45], [-0.4, -0.4], [0.4, -0.4], [0.4, 0.45]], [[0, 0.45], [0, 0]]), cross: (p) => p([[0, -0.4], [0, 0.4]], [[-0.4, 0], [0.4, 0]]), stop: (p) => p([[-0.35, -0.35], [0.35, 0.35]], [[-0.35, 0.35], [0.35, -0.35]]),
  };
  function mark(c, kind, x, y, size, col) {
    c.save(); c.translate(x, y); if (kind === 'down') c.rotate(Math.PI); if (kind === 'left') c.rotate(-Math.PI / 2); if (kind === 'right') c.rotate(Math.PI / 2);
    c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = size * 0.12; if (col) c.strokeStyle = col;
    if (kind === 'bolt') { c.beginPath(); [[0.06, -0.5], [-0.3, 0.08], [-0.04, 0.08], [-0.14, 0.5], [0.3, -0.12], [0.04, -0.12], [0.24, -0.5]].forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q[0] * size, q[1] * size)); c.closePath(); if (col) c.fillStyle = col; else c.fillStyle = c.strokeStyle; c.fill(); }
    else if (kind === 'ring') { c.beginPath(); c.arc(0, 0, size * 0.42, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, size * 0.14, 0, 7); c.stroke(); }
    else (M[kind] || M.up)((...ls) => { for (const l of ls) { c.beginPath(); l.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q[0] * size, q[1] * size)); c.stroke(); } });
    c.restore();
  }
  G.Odd = { text, len, mark, say };
})();
