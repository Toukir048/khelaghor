// Team deathmatch rules: map, movement, shooting, bots. No drawing and no network.
// The room host runs the match; every client runs move() for its own soldier so controls feel instant.
const TDM = (() => {
  let HX = 30, HZ = 20;                                      // half the size of the current map
  const RAD0 = .4, TALL = 1.8, LOW = 1.25, FLAT = .5, GOAL = 40, LENGTH = 360, TEAM = 4, SOLO = 20;
  const MODES = ['Team battle'], MAPS = ['Container yard', 'Old town', 'Green village'];   // the safe circle of a battle royale: metres from the middle at a given time
  const zone = t => HX > 90 ? Math.max(3, Math.hypot(HX, HZ) + 1 - Math.max(0, t - 45) * .56) : Math.max(3, Math.hypot(HX, HZ) + 1 - Math.max(0, t - 18) * (HX > 40 ? .44 : .34));
  const GUNS = [
    { name: 'Rifle', dmg: 24, wait: .1, mag: 30, load: 2, spread: .016, kick: .011, n: 1, zoom: 48, auto: true },
    { name: 'SMG', dmg: 17, wait: .07, mag: 35, load: 1.6, spread: .026, kick: .007, n: 1, zoom: 54, auto: true },
    { name: 'Shotgun', dmg: 12, wait: .85, mag: 6, load: 2.4, spread: .055, kick: .035, n: 9, zoom: 56 },
    { name: 'Sniper', dmg: 88, wait: 1.35, mag: 5, load: 2.7, spread: .07, kick: .045, n: 1, zoom: 16 },
    { name: 'Pistol', dmg: 21, wait: .19, mag: 14, load: 1.3, spread: .018, kick: .013, n: 1, zoom: 56 }
  ];
  const LEVELS = { Easy: { react: .65, miss: .075, turn: 4, dmg: .5 }, Normal: { react: .4, miss: .045, turn: 6, dmg: .7 }, Hard: { react: .22, miss: .024, turn: 10, dmg: 1 } };

  /* ---- map: half of it is written down, the other half is the same turned round ---- */
  const HALF = [   // kind, x, z, width, depth, height
    ['box', -10, -7, 6, 2.5, 2.6], ['box', -9.5, 7, 2.5, 6, 2.6], ['box', -17, 0, 2.5, 6, 5.2], ['box', -5, 14.5, 6, 2.5, 5.2], ['box', -19, -13.5, 6, 2.5, 2.6], ['box', -20, 12.5, 6, 2.5, 5.2],
    ['wall', -23.5, -7.5, .4, 5, 3], ['wall', -23.5, 7, .4, 5, 3], ['low', -13.3, -2.2, .5, 3, 1.1], ['low', -6.5, -13, 3, .5, 1.1], ['low', -24.5, 0, .5, 4, 1.1], ['low', -13, 12, 3, .5, 1.1], ['low', -4, 5.5, 3, .5, 1.1],
    ['crate', -4.5, -2, 1.2, 1.2, 1.15], ['crate', -4.5, -.75, 1.2, 1.2, 2.3], ['crate', -13.3, 3.5, 1.2, 1.2, 1.15], ['crate', -14.5, -10.5, 1.2, 1.2, 1.15], ['crate', -2.5, -9, 1.2, 1.2, 1.15], ['crate', -1.25, -9, 1.2, 1.2, 2.3],
    ['crate', -21, -4, 1.2, 1.2, 1.15], ['crate', -21, 4.5, 1.2, 1.2, 2.3], ['crate', -11, 17.5, 1.2, 1.2, 1.15], ['crate', -12.5, -17.5, 1.2, 1.2, 2.3], ['crate', -13.8, -17.5, 1.2, 1.2, 1.15],
    ['drum', -7.3, -4.8, .7, .7, 1], ['drum', -8.1, -4.9, .7, .7, 1], ['drum', -15.2, 5, .7, .7, 1], ['drum', -1, 10, .7, .7, 1], ['drum', -1.8, 10.3, .7, .7, 1], ['drum', -25.5, 14, .7, .7, 1], ['drum', -16, -16, .7, .7, 1]
  ];
  const TOWN = [
    ['house', -14, -10.5, 9, 7, 5.6], ['house', -13.5, 10, 8, 8, 4.4], ['house', -1.5, -15.5, 7, 5, 6.4], ['house', -20.5, -.5, 4, 8, 4.8],
    ['low', -9.5, -2.5, .5, 4, 1.1], ['low', -9, 3.8, 3, .5, 1.1], ['low', -24.5, 6.5, .5, 4, 1.1], ['low', -24.5, -7, .5, 4, 1.1], ['low', -6.5, -9.5, .5, 3, 1.1], ['low', -6, 10.5, 3.4, .5, 1.1], ['wall', -20.5, 15.5, 5, .4, 2.6], ['wall', -20, -16.5, .4, 5, 2.6],
    ['crate', -17.2, 4.8, 1.2, 1.2, 1.15], ['crate', -17.2, -5.6, 1.2, 1.2, 1.15], ['crate', -15.9, -5.9, 1.2, 1.2, 2.3], ['crate', -7.5, 15.6, 1.2, 1.2, 1.15], ['crate', -8.8, 15.6, 1.2, 1.2, 2.3], ['crate', -3.5, 6.9, 1.2, 1.2, 1.15], ['crate', -8.2, -16.4, 1.2, 1.2, 1.15], ['crate', -1.2, -2.2, 1.2, 1.2, 2.25],
    ['drum', -8.8, 7.3, .7, .7, 1], ['drum', -24, 13, .7, .7, 1], ['drum', -23.2, 13.3, .7, .7, 1], ['drum', -11, -6.4, .7, .7, 1], ['drum', -6.4, -13.6, .7, .7, 1],
    ['step', -4.85, 0, .5, 3, .275], ['step', -4.35, 0, .5, 3, .55], ['step', -3.85, 0, .5, 3, .825]
  ];
  // Green village: houses you can walk into. An entry may end with the height its underside starts at.
  const wallRun = (k, along, x, z, len, h, gaps) => {       // one wall with doors (d) and windows (w) cut out of it
    const out = [], T = .26, put = (a, b, y0, y1) => { if (b - a > .02) { const m = (a + b) / 2; out.push(along ? [k, x + m, z, b - a, T, y1, y0] : [k, x, z + m, T, b - a, y1, y0]); } }; let at = -len / 2;
    for (const [t, o] of [...gaps].sort((a, b) => a[1] - b[1])) { const g = t === 'd' ? 2 : 1.3; put(at, o - g / 2, 0, h); if (t === 'w') put(o - g / 2, o + g / 2, 0, 1); put(o - g / 2, o + g / 2, 2.2, h); at = o + g / 2; } put(at, len / 2, 0, h); return out;
  };
  const home = (x, z, w, d, turn = 0, h = 3) => [
    ...wallRun('home', true, x, z - d / 2, w, h, turn ? [['w', -w / 4], ['w', w / 4]] : [['d', -w / 5], ['w', w / 4]]), ...wallRun('home', true, x, z + d / 2, w, h, turn ? [['w', -w / 4], ['w', w / 4]] : [['w', -w / 4], ['d', w / 5]]),
    ...wallRun('home', false, x - w / 2, z, d + .26, h, turn ? [['d', d / 6]] : [['w', 0]]), ...wallRun('home', false, x + w / 2, z, d + .26, h, turn ? [['d', -d / 6]] : [['w', 0]]),
    ['roof', x, z, w + .9, d + .9, h + .2, h], ['table', x + (turn ? 0 : -w / 2 + 1), z + (turn ? -d / 2 + .9 : d / 2 - 1), turn ? 2 : 1.1, turn ? 1 : 1.5, .8]
  ];
  const HOMES = [[-22, -14, 10, 8, 0], [-20, 12, 9, 7, 1], [-36, -1, 8, 9, 0], [-6, -24, 9, 7, 1], [-37, 24, 8, 7, 0]];
  const VILLAGE = [
    ...HOMES.flatMap(h => home(...h)),
    ['fence', -29, -20.5, 8, .16, 1.1], ['fence', -33, -16.8, .16, 7.4, 1.1], ['fence', -29, 18, 7, .16, 1.1], ['fence', -12.6, 14.5, .16, 6, 1.1], ['fence', -30.5, 9, .16, 7, 1.1], ['fence', -14, -27.5, 6, .16, 1.1], ['fence', -41.5, 16, 6, .16, 1.1],
    ['stone', -13.5, -5.5, 5, .55, 1.05], ['stone', -9.5, 6.2, .55, 4.6, 1.05], ['stone', -28.6, 2.6, .55, 5, 1.05], ['stone', -43.2, -10, 5, .55, 1.05], ['stone', -3, 14, 5.4, .55, 1.05], ['stone', -15, 21.5, .55, 5, 1.05],
    ['sand', -7.5, -3, 2.6, .8, 1], ['sand', -42, 6, .8, 2.8, 1], ['sand', -27.5, 30, 2.8, .8, 1], ['sand', -15.6, -20.5, .8, 2.6, 1],
    ['car', -14.5, 1.2, 4.3, 1.9, 1.5], ['car', -33.5, 13.4, 1.9, 4.3, 1.5], ['hay', -25.5, 23, 1.5, 1.5, 1.5], ['hay', -27.2, 22.6, 1.5, 1.5, 1.5], ['hay', -4.5, 7.8, 1.5, 1.5, 1.5], ['hay', -31, -28, 1.5, 1.5, 1.5], ['hay', -29.4, -28.5, 1.5, 1.5, 1.5],
    ['rock', -43.6, -22, 3, 2.4, 2], ['rock', -9.5, 29, 2.6, 2.2, 1.7], ['rock', -26, -29.5, 2.2, 2, 1.5], ['rock', -6, -12.8, 2.4, 2, 1.7], ['rock', -43.5, 12, 2, 2.4, 1.6], ['rock', -13, -11.6, 1.7, 1.5, 1.2],
    ['crate', -15.8, -9.6, 1.2, 1.2, 1.15], ['crate', -14.4, 9.2, 1.2, 1.2, 1.15], ['crate', -30.6, -4.6, 1.2, 1.2, 1.15], ['crate', -.8, -18.6, 1.2, 1.2, 1.15], ['drum', -16.2, -17.4, .7, .7, 1], ['drum', -15.4, -17.9, .7, .7, 1], ['drum', -31.2, 21.2, .7, .7, 1],
    ...[[-10, -8.6], [-26, -7], [-29, 6.5], [-12, 18.4], [-23, 19], [-41, -14.5], [-31.5, -24], [-18.5, -31], [-1.8, -31.5], [-10.5, 24], [-20, 30], [-33, 31.5], [-44.5, 30.5], [-41.8, 1], [-3.6, 20.4], [-13, -15.4], [-44.8, -31], [-7, 11.2], [-24.6, 3.8]].map(([x, z]) => ['tree', x, z, .5, .5, 6])
  ];
  // Golden Island: the full map. Two villages, a depot, fields, woods and a stream with three bridges, then the same turned round.
  const HOMES2 = [[-70, -48, 10, 8, 0], [-54, -51, 9, 7, 1], [-73, -31, 9, 7, 1], [-55, -33, 10, 8, 0], [-39, -43, 8, 7, 0], [-75, 30, 9, 7, 1], [-60, 43, 10, 8, 0], [-44, 33, 9, 7, 1], [-82, 52, 8, 7, 0], [-24, -11, 10, 8, 0], [-22, 15, 9, 7, 1], [-19, -60, 9, 7, 0], [-90, -5, 8, 9, 0]];
  const STREAM = [[-8, -110], [-7, -90], [-3, -60], [6, -35], [-5, -14], [0, 0], [5, 14], [-6, 35], [3, 60], [7, 90], [8, 110]], ROADS = [[[-115, 6], [-84, 5], [-60, -4], [-34, 1], [-14, -1], [0, 0], [14, 1], [34, -1], [60, 4], [84, -5], [115, -6]], [[-62, -4], [-63, -22], [-62, -42], [-61, -59], [-44, -60], [-28, -50], [6, -35], [30, -35], [36, -22], [52, -4]], [[62, 4], [63, 22], [62, 42], [61, 59], [44, 60], [28, 50], [-6, 35], [-30, 35], [-36, 22], [-52, 4]]];
  const CHAR = (() => {
    let s = 4711; const rnd = () => { s = s * 16807 % 2147483647; return s / 2147483647; }, list = [...HOMES2.flatMap(h => home(...h)),
      ['box', -30, 60, 6, 2.5, 5.2], ['box', -21, 61, 6, 2.5, 2.6], ['box', -27, 53, 2.5, 6, 2.6], ['box', -36, 54, 2.5, 6, 5.2], ['box', -17, 53, 2.5, 6, 2.6], ['box', -27, 68, 6, 2.5, 2.6], ['box', -38, 66, 6, 2.5, 2.6], ['crate', -22.4, 56.6, 1.2, 1.2, 1.15], ['crate', -23.7, 56.6, 1.2, 1.2, 2.3], ['crate', -32, 56.4, 1.2, 1.2, 1.15], ['drum', -33.4, 62.6, .7, .7, 1], ['drum', -34.2, 62.9, .7, .7, 1],
      ['plank', -6, 35, 11, 3.4, .28], ['fence', -6, 33.3, 11, .16, 1.1], ['fence', -6, 36.7, 11, .16, 1.1], ['fence', 0, -1.9, 11, .16, 1.1],
      ['fence', -87, 21, 14, .16, 1.1], ['fence', -94, 14, .16, 12, 1.1], ['fence', -71, -23, 8, .16, 1.1], ['fence', -78, -39, .16, 9, 1.1], ['fence', -47, -38, .16, 6, 1.1], ['fence', -67, 36, .16, 8, 1.1], ['fence', -50, 40, 7, .16, 1.1], ['fence', -30, 21, .16, 7, 1.1], ['fence', -30, -20, 8, .16, 1.1],
      ['stone', -46, -8, 6, .55, 1.05], ['stone', -14, -20, .55, 6, 1.05], ['stone', -36, 10, .55, 6, 1.05], ['stone', -70, 12, 6, .55, 1.05], ['stone', -12, 26, 6, .55, 1.05], ['stone', -34, -30, 6, .55, 1.05], ['stone', -84, -22, .55, 6, 1.05], ['stone', -56, 58, 6, .55, 1.05], ['stone', -12, -44, .55, 6, 1.05],
      ['sand', -13, -4.6, .8, 2.8, 1], ['sand', -52, 13, 2.8, .8, 1], ['sand', -42, -22, .8, 2.8, 1], ['sand', -66, 22, 2.8, .8, 1], ['sand', -84, 40, .8, 2.8, 1], ['sand', -30, 44, 2.8, .8, 1], ['sand', -62, -60, 2.8, .8, 1], ['sand', -14, 44, .8, 2.8, 1],
      ['car', -40, 4.4, 4.3, 1.9, 1.5], ['car', -66.5, -14, 1.9, 4.3, 1.5], ['car', -50, 24, 4.3, 1.9, 1.5], ['car', -31, -52.6, 4.3, 1.9, 1.5]];
    const put = (k, w, d, h, n, room, spot) => { for (let i = 0, t = 0; i < n && t < 4000; t++) { const [x, z] = spot(), all = [...list, ...list.map(b => [b[0], -b[1], -b[2], ...b.slice(3)])]; if (Math.abs(x) > 98 || Math.abs(z) > 74 || x > -1 && Math.abs(z) < 12) continue; if (all.some(b => Math.max(Math.abs(x - b[1]) - b[3] / 2 - w / 2, Math.abs(z - b[2]) - b[4] / 2 - d / 2) < (b[0] === k ? room : k === 'tree' && b[0] === 'roof' ? 2.2 : 1.6)) || [...ROADS, STREAM].some((r, j) => r.some((p, m) => { if (!m) return false; const [ax, az] = r[m - 1], ux = p[0] - ax, uz = p[1] - az, q = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz))); return Math.hypot(ax + ux * q - x, az + uz * q - z) < (j === 3 ? 5 : 2.6) + w / 2; }))) continue; list.push([k, Math.round(x * 10) / 10, Math.round(z * 10) / 10, w, d, h]); i++; } };
    const any = () => [-99 + rnd() * 99, -74 + rnd() * 148], wood = (cx, cz, r) => () => { const a = rnd() * 6.283, q = Math.sqrt(rnd()) * r; return [cx + Math.cos(a) * q, cz + Math.sin(a) * q]; };
    put('rock', 3, 2.4, 2, 9, 14, any); put('rock', 2.2, 2, 1.5, 9, 10, any); put('hay', 1.5, 1.5, 1.5, 12, 3, any); put('crate', 1.2, 1.2, 1.15, 14, 8, any); put('drum', .7, .7, 1, 8, 9, any);
    put('tree', .5, .5, 6, 16, 4.2, wood(-88, -62, 16)); put('tree', .5, .5, 6, 14, 4.2, wood(-36, -66, 14)); put('tree', .5, .5, 6, 12, 4.2, wood(-60, 66, 15)); put('tree', .5, .5, 6, 34, 9, any); return list;
  })();
  const BOXES = [], lay = (half, middle, hx = 30, hz = 20) => {
    const list = [], add = (k, x, z, w, d, h, y0, c) => list.push({ k, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, y1: h, c });
    middle.forEach(([k, x, z, w, d, h, y0 = 0]) => add(k, x, z, w, d, h, y0, 0)); half.forEach(([k, x, z, w, d, h, y0 = 0], i) => { add(k, x, z, w, d, h, y0, i * 2 + 1); add(k, -x, -z, w, d, h, y0, i * 2 + 2); });
    for (const s of [-1, 1]) { add('edge', s * (hx + .5), 0, 1, hz * 2 + 2, 5, 0); add('edge', 0, s * (hz + .5), hx * 2 + 2, 1, 5, 0); } return list;
  };
  const LAID = [lay(HALF, [['box', 0, 0, 2.5, 6, 5.2]]), lay(TOWN, [['deck', 0, 0, 7.2, 6, 1.1]]), lay(VILLAGE, [...home(0, 0, 9, 7, 1), ['tree', 6.5, 5.5, .5, .5, 6], ['tree', -6.5, -5.5, .5, .5, 6]], 48, 36), lay(CHAR, [['plank', 0, 0, 11, 3.6, .28]], 100, 76)], SIZE = [[30, 20], [30, 20], [48, 36], [100, 76]];
  // Other games can borrow the movement and shooting on a map of their own.
  const CELL = 8, NONE = []; let cells = null, stride = 0;     // big maps: which boxes stand in each 8 m square
  const world = (list = LAID[0], hx = 30, hz = 20) => {
    BOXES.length = 0; BOXES.push(...list); HX = hx; HZ = hz; cells = null; if (hx * hz < 3000) return; stride = Math.ceil(hx * 2 / CELL) + 4; cells = Array.from({ length: stride * (Math.ceil(hz * 2 / CELL) + 4) }, () => []);
    for (const b of BOXES) for (let u = sq(b.x0 - .6, hx); u <= sq(b.x1 + .6, hx); u++) for (let v = sq(b.z0 - .6, hz); v <= sq(b.z1 + .6, hz); v++) cells[u + v * stride]?.push(b);
  };
  const sq = (v, half) => Math.max(0, Math.min(Math.ceil(half * 2 / CELL) + 3, Math.floor((v + half) / CELL) + 2)), near = (x, z) => cells ? cells[sq(x, HX) + sq(z, HZ) * stride] || NONE : BOXES;
  let shown = 0; const map = n => { shown = LAID[n] ? n : 0; world(LAID[shown], ...SIZE[shown]); grid(); };

  /* ---- geometry ---- */
  const dirOf = (yaw, pitch) => { const c = Math.cos(pitch); return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c]; };
  // A box may stand at an angle: o is its middle (x, z), the way its long side runs, and half its length and depth.
  const inside = (b, x, z, pad = 0) => { if (x <= b.x0 - pad || x >= b.x1 + pad || z <= b.z0 - pad || z >= b.z1 + pad) return false; if (!b.o) return true; const [cx, cz, ux, uz, hl, ht] = b.o, px = x - cx, pz = z - cz; return Math.abs(px * ux + pz * uz) < hl + pad && Math.abs(-px * uz + pz * ux) < ht + pad; };
  const askew = (o, y0, y1) => { const [, , ux, uz, hl, ht] = o, w = Math.abs(ux) * hl + Math.abs(uz) * ht, d = Math.abs(uz) * hl + Math.abs(ux) * ht; return { x0: o[0] - w, x1: o[0] + w, z0: o[1] - d, z1: o[1] + d, y0, y1, o }; };
  function hitBox(b, o, d, max) {
    let a = 0, z = max; if (b.o) { const [cx, cz, ux, uz, hl, ht] = b.o, px = o[0] - cx, pz = o[2] - cz; o = [px * ux + pz * uz, o[1], -px * uz + pz * ux]; d = [d[0] * ux + d[2] * uz, d[1], -d[0] * uz + d[2] * ux]; b = { x0: -hl, x1: hl, z0: -ht, z1: ht, y0: b.y0, y1: b.y1 }; }
    for (const [p, q, l, h] of [[o[0], d[0], b.x0, b.x1], [o[1], d[1], b.y0, b.y1], [o[2], d[2], b.z0, b.z1]]) {
      if (Math.abs(q) < 1e-9) { if (p < l || p > h) return -1; continue; }
      let s = (l - p) / q, e = (h - p) / q; if (s > e) [s, e] = [e, s]; if (s > a) a = s; if (e < z) z = e; if (a > z) return -1;
    }
    return a;
  }
  function ray(o, d, max = 200) {
    let t = max;
    if (cells) {                                            // walk through the squares the line crosses
      let u = Math.floor((o[0] + HX) / CELL), v = Math.floor((o[2] + HZ) / CELL); const su = d[0] > 0 ? 1 : -1, sv = d[2] > 0 ? 1 : -1, du = Math.abs(CELL / d[0]), dv = Math.abs(CELL / d[2]); let a = d[0] ? ((u + (su > 0)) * CELL - HX - o[0]) / d[0] : 1e9, b1 = d[2] ? ((v + (sv > 0)) * CELL - HZ - o[2]) / d[2] : 1e9, at = 0;
      for (let n = 0; n < 90 && at < t; n++) { if (u >= -2 && v >= -2 && u + 2 < stride) for (const b of cells[u + 2 + (v + 2) * stride] || NONE) { const h = hitBox(b, o, d, t); if (h >= 0 && h < t) t = h; } if (a < b1) { at = a; a += du; u += su; } else { at = b1; b1 += dv; v += sv; } }
    } else for (const b of BOXES) { const h = hitBox(b, o, d, t); if (h >= 0 && h < t) t = h; }
    if (d[1] < 0) { const g = -o[1] / d[1]; if (g >= 0 && g < t) t = g; }
    return t;
  }
  const height = p => p.tall || (p.prone ? FLAT : p.crouch ? LOW : TALL);
  const eye = p => [p.x, p.y + height(p) - .16, p.z];
  // The camera looks along a line beside the head, over the right shoulder. Bullets use the same line.
  function shoulder(p, yaw) { const e = eye(p); if (p.fp) return e; const r = [Math.cos(yaw), 0, -Math.sin(yaw)], s = Math.max(0, Math.min(.45, ray(e, r, 1) - .22)); return [e[0] + r[0] * s, e[1] + .1, e[2] + r[2] * s]; }
  function clearLine(a, b) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; return ray(a, d.map(v => v / l), l) >= l - .01; }

  function move(p, i, dt) {                                 // rad, tall and fast let a player be another size or speed
    const rad = p.rad || RAD0;
    const low = +i.c || 0; if (low || !p.crouch && !p.prone || !near(p.x, p.z).some(b => p.x > b.x0 - .3 && p.x < b.x1 + .3 && p.z > b.z0 - .3 && p.z < b.z1 + .3 && b.y0 > p.y + .5 && b.y0 < p.y + TALL)) { p.crouch = low === 1; p.prone = low === 2; }
    const l = Math.max(1, Math.hypot(i.x, i.y)), fx = i.x / l, fy = i.y / l, real = i.run !== undefined, free = real && !i.fp && !i.ads && !i.f, run = p.run = !!i.run && fy > (free ? .3 : .6) && !low && !p.crouch && !p.prone && !i.ads && !i.f,   // games that send run get sprinting and slower side and back steps
      s = (p.fast || 1) * (p.prone ? 1.15 : p.crouch ? 2.5 : i.ads ? 2.8 : !real ? 4.7 + .9 * Math.max(0, Math.min(1, fy * 1.4)) : (free ? 4.8 : fy > .5 ? 4.8 : fy < -.5 ? 3.6 : 4.3) + 1.8 * (p.dash = Math.max(0, Math.min(1, (p.dash || 0) + dt * (run ? 2.8 : -5))))), sin = Math.sin(i.yaw), cos = Math.cos(i.yaw);
    const wx = (cos * fx - sin * fy) * s, wz = (-sin * fx - cos * fy) * s, k = Math.min(1, dt * (p.ground ? real ? fx || fy ? 7.5 : 11 : 9.5 : 3)), v = Math.hypot(p.vx, p.vz);
    if (real) {                                             // crouching at a run is a slide; a jump out of it keeps the speed
      p.rest = (p.rest || 0) - dt; if (p.ground) { if (low === 1 && p.lc !== 1 && v > 4.2 && p.rest <= 0) { const b = Math.max(v, 9.6) / v; p.vx *= b; p.vz *= b; p.slide = .8; p.rest = 1.25; } p.lc = low; }
      if (p.slide > 0) { p.slide -= dt; if (!p.crouch || v < 3) p.slide = 0; }
    }
    if (p.slide > 0 && p.ground) { const f = 1 - dt * .95; p.vx = p.vx * f + wx * dt * .8; p.vz = p.vz * f + wz * dt * .8; }
    else if (real && !p.ground && v > s && (fx || fy)) { const f = Math.max(s, v * (1 - dt * .22)), a = p.vx + wx * dt * 2.2, b = p.vz + wz * dt * 2.2, n = f / (Math.hypot(a, b) || 1); p.vx = a * n; p.vz = b * n; }
    else { p.vx += (wx - p.vx) * k; p.vz += (wz - p.vz) * k; }
    if (i.j !== p.j) { if (p.ground && i.j > p.j && !p.prone) { p.vy = 5.9; p.ground = false; } p.j = i.j; }
    p.vy -= 15 * dt; if (p.chute) fall(p, wx, wz, dt); p.x += p.vx * dt; p.z += p.vz * dt;
    const h = height(p), here = near(p.x, p.z); let wall = null;
    for (const b of here) {
      if (p.y >= b.y1 - .28 || p.y + h <= b.y0) continue;
      const [cx, cz, ux, uz, hl, ht] = b.o || [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 1, 0, (b.x1 - b.x0) / 2, (b.z1 - b.z0) / 2], qx = p.x - cx, qz = p.z - cz; let u = qx * ux + qz * uz, v = -qx * uz + qz * ux; const nu = Math.max(-hl, Math.min(u, hl)), nv = Math.max(-ht, Math.min(v, ht)), du = u - nu, dv = v - nv, d = Math.hypot(du, dv); if (d >= rad) continue;
      if (p.soft) { const vu = p.vx * ux + p.vz * uz, vv = -p.vx * uz + p.vz * ux; if (vu * du + vv * dv < -.6 * d * Math.hypot(vu, vv)) wall = { cx, cz, ux, uz, hl, ht, side: Math.abs(du) > Math.abs(dv), way: Math.abs(du) > Math.abs(dv) ? -Math.sign(du) : -Math.sign(dv), along: Math.abs(du) > Math.abs(dv) ? vv : vu }; }
      if (d > 1e-6) { u = nu + du / d * rad; v = nv + dv / d * rad; }
      else { const q = [u + hl, hl - u, v + ht, ht - v], m = q.indexOf(Math.min(...q)); if (m === 0) u = -hl - rad; else if (m === 1) u = hl + rad; else if (m === 2) v = -ht - rad; else v = ht + rad; }
      p.x = cx + u * ux - v * uz; p.z = cz + u * uz + v * ux;
    }
    // soft: walking straight into the edge of a door or a cupboard leads you round it, instead of stopping you there
    if (wall && (fx || fy)) { const { cx, cz, ux, uz, hl, ht, side, way, along } = wall, qx = p.x - cx, qz = p.z - cz, u = qx * ux + qz * uz, v = -qx * uz + qz * ux, now = side ? v : u, end = (side ? ht : hl) + rad + .02, ways = [[-end, now + end - along * .12], [end, end - now + along * .12]].sort((q, r) => q[1] - r[1]); for (const [to] of ways) { const gap = Math.abs(to - now); if (gap > .8) continue; const tu = side ? u + way * .35 : to, tv = side ? to : v + way * .35, x = cx + tu * ux - tv * uz, z = cz + tu * uz + tv * ux; if (near(x, z).some(q => p.y < q.y1 - .28 && p.y + h > q.y0 && inside(q, x, z, rad - .01))) continue; const go = Math.sign(to - now) * Math.min(gap, s * .8 * dt); if (side) { p.x -= go * uz; p.z += go * ux; } else { p.x += go * ux; p.z += go * uz; } break; } }
    p.x = Math.max(rad - HX, Math.min(HX - rad, p.x)); p.z = Math.max(rad - HZ, Math.min(HZ - rad, p.z));
    let floor = 0; for (const b of here) if (b.y1 > floor && b.y1 <= p.y + .3 && inside(b, p.x, p.z, .25)) floor = b.y1;
    p.y += p.vy * dt; if (p.y <= floor) { p.y = floor; p.vy = 0; p.ground = true; } else p.ground = p.ground && p.y - floor < .02;
  }

  // Coming down on a parachute: a steady fall, steered with the stick, sliding off roofs and trees.
  const DROP = 46; function fall(p, wx, wz, dt) {
    if (p.ground) { p.chute = false; return; } const v = Math.hypot(wx, wz) || 1, k = Math.min(1, dt * 2); p.vy = Math.max(p.vy, -6.5); p.vx += (wx / v * (wx || wz ? 9 : 0) - p.vx) * k; p.vz += (wz / v * (wx || wz ? 9 : 0) - p.vz) * k;
    for (const b of BOXES) if (b.k === 'tree') { const x = p.x - (b.x0 + b.x1) / 2, z = p.z - (b.z0 + b.z1) / 2, d = Math.hypot(x, z); if (d < 3.8 && p.y < 9.5) { p.vx += (x / (d || 1) * 7 - p.vx) * k * 2; p.vz += (z / (d || 1) * 7 - p.vz) * k * 2; } }   // drift clear of the leaves
    for (const b of near(p.x, p.z)) if ((b.k === 'roof' || b.k === 'tree') && p.y < b.y1 + .8 && p.y > b.y1 - .5) { const g = b.k === 'tree' ? 1.2 : .7; if (p.x < b.x0 - g || p.x > b.x1 + g || p.z < b.z0 - g || p.z > b.z1 + g) continue; const q = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = q.indexOf(Math.min(...q)); p.vy = Math.max(0, p.vy); if (m < 2) p.vx = m ? 6 : -6; else p.vz = m === 3 ? 6 : -6; }
  }

  /* ---- bot paths on a one-metre grid ---- */
  let GW = 60, GH = 40; const cell = (x, z) => Math.max(0, Math.min(GW - 1, Math.floor(x + GW / 2))) + GW * Math.max(0, Math.min(GH - 1, Math.floor(z + GH / 2))), mid = c => [c % GW - GW / 2 + .5, Math.floor(c / GW) - GH / 2 + .5];
  let open = [], FREE = [];
  function grid() { GW = HX * 2; GH = HZ * 2; open = Array.from({ length: GW * GH }, (_, c) => { const [x, z] = mid(c); return !near(x, z).some(b => b.y0 < 1.8 && b.k !== 'plank' && x > b.x0 - .45 && x < b.x1 + .45 && z > b.z0 - .45 && z < b.z1 + .45); }); FREE = open.flatMap((o, c) => o ? [c] : []); }
  function path(ax, az, bx, bz) {
    const start = cell(ax, az), end = cell(bx, bz), from = new Int32Array(GW * GH).fill(-1), q = [end]; from[end] = end;
    for (let n = 0; n < q.length; n++) {                      // search backwards, so "from" points towards the goal
      const c = q[n]; if (c === start) break; const x = c % GW, y = Math.floor(c / GW);
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const u = x + i, v = y + j, m = u + v * GW; if (u < 0 || v < 0 || u >= GW || v >= GH || from[m] >= 0 || !open[m] && m !== start) continue;
        if (i && j && (!open[x + v * GW] || !open[u + y * GW])) continue; from[m] = c; q.push(m);
      }
    }
    const out = []; let c = start; if (from[c] < 0) return out; while (c !== end && out.length < 320) { c = from[c]; out.push(mid(c)); } return out;
  }
  map(0);

  /* ---- match: people = [{ id, team, gun, who, bot }] ---- */
  function create(people, level = 'Normal', { mode = 0, goal = mode === 1 ? SOLO : GOAL, warm = 0 } = {}) {
    const rand = Math.random, skill = LEVELS[level] || LEVELS.Normal, g = { mode, warm, time: 0, left: mode === 2 ? HX > 90 ? 330 : HX > 40 ? 220 : 170 : LENGTH, score: [0, 0], over: false, win: -1, nades: [], events: [], players: [], loot: [] };
    let ev = 0; const hist = [], emit = (...e) => g.events.push([++ev, ...e].concat()) && (g.events[g.events.length - 1].at = g.time);
    const spawn = p => {
      const s = p.team ? 1 : -1, foes = g.players.filter(q => q.alive && q.team !== p.team), mates = g.players.filter(q => q.alive && q !== p);
      const spots = mode ? Array.from({ length: HX > 90 ? 40 : 22 }, () => { const [x, z] = mid(FREE[Math.floor(rand() * FREE.length)]); return { x, z, n: 0 }; }) : [-10, -6, -2, 2, 6, 10].map(z => ({ x: s * (HX - 2 - Math.abs(z) % 4 * .3), z, n: 0 }));
      for (const t of spots) t.n = Math.min(mode ? 45 : 30, ...foes.map(q => Math.hypot(q.x - t.x, q.z - t.z))) - (mates.some(q => Math.hypot(q.x - t.x, q.z - t.z) < 1.5) ? 40 : 0) + rand() * 4;
      let t = spots.sort((a, b) => b.n - a.n)[0]; if (g.warm > 0) { const all = FREE.map(mid).filter(([x, z]) => Math.hypot(x, z) < 8 && !BOXES.some(b => b.y1 > 1.8 && x > b.x0 - .6 && x < b.x1 + .6 && z > b.z0 - .6 && z < b.z1 + .6) && ray([x, .5, z], [0, 1, 0], 12) > 11 && g.players.every(q => q === p || !q.alive || Math.hypot(q.x - x, q.z - z) > 1.3)), c = all[Math.floor(rand() * all.length)]; if (c) t = { x: c[0], z: c[1] }; }   // the lobby: all of them together in the middle
      Object.assign(p, { x: t.x, y: 0, z: t.z, vx: 0, vy: 0, vz: 0, ground: true, crouch: false, prone: false, run: false, slide: 0, rest: 0, lc: 0, yaw: mode ? Array.from({ length: 12 }, (_, n) => n * Math.PI / 6).map(a => [ray([t.x, 1.5, t.z], dirOf(a, 0), 25) + rand() * 3, a]).sort((a, b) => b[0] - a[0])[0][1] : p.team ? Math.PI / 2 : -Math.PI / 2, pitch: 0, hp: 100, alive: true, slot: 0, main: mode === 2 ? -1 : p.want, armor: 0, clip: {}, mag: [mode === 2 ? 0 : GUNS[p.want].mag, GUNS[4].mag], cd: 0, load: 0, wait: 0, shield: mode === 2 ? 5 : 2, nades: mode === 2 ? 1 : 2, hurt: -9, life: (p.life || 0) + 1 }); if (mode === 2 && HX > 90) Object.assign(p, { y: DROP + rand() * 5, ground: false, chute: true });
      if (g.warm > 0) { p.yaw = Math.atan2(t.x, t.z); if (p.in) p.in.yaw = p.yaw; }
      p.in.yaw = p.yaw; p.in.pitch = 0; p.ai = { path: [], think: rand(), see: 0, foe: null, miss: 0, missP: 0, strafe: 1, burst: 0, nade: 4 + rand() * 8 };
    };
    const neat = n => Math.max(0, Math.min(3, Math.floor(n) || 0));
    for (const [n, q] of people.entries()) { const p = { id: q.id, who: q.bot ? (n * 3 + 1) % 4 : neat(q.who), team: mode ? n : q.team ? 1 : 0, place: 0, bot: !!q.bot, want: q.bot ? [0, 0, 1, 2, 3][Math.floor(rand() * 5)] : neat(q.gun), kills: 0, deaths: 0, alive: false, j: 0, lr: 0, ln: 0, in: { x: 0, y: 0, yaw: 0, pitch: 0, f: 0, ads: 0, c: 0, j: 0, r: 0, n: 0, s: 0 } }; g.players.push(p); }
    g.players.forEach(spawn); const left = () => g.players.filter(p => p.alive).length;
    const gunOf = p => p.slot || p.main < 0 ? 4 : p.main;
    // battle royale: everyone lands with a pistol; weapons (0 to 3), armour (5) and first aid (6) lie about
    if (mode === 2) { const spots = []; for (let n = 0; n < 900 && spots.length < (HX > 90 ? 120 : HX > 40 ? 46 : 26); n++) { const c = mid(FREE[Math.floor(rand() * FREE.length)]); if (spots.every(o => Math.hypot(o[0] - c[0], o[1] - c[1]) > 4.5)) spots.push(c); } g.loot = spots.map(([x, z], n) => ({ id: n, x, z, k: [0, 1, 5, 2, 6, 0, 3, 1, 5, 6][n % 10] })); }
    const grab = p => { for (const l of g.loot) { if (Math.hypot(l.x - p.x, l.z - p.z) > .9 || p.y > .6) continue; if (l.k < 4 && p.main < 0) { p.main = l.k; p.mag[0] = GUNS[l.k].mag; p.load = 0; p.cd = .4; } else if (l.k === 5 && p.armor < 40) p.armor = 60; else if (l.k === 6 && p.hp < 90) p.hp = Math.min(100, p.hp + 60); else continue; emit('p', p.id, l.k); l.id = -1; } g.loot = g.loot.filter(l => l.id >= 0); };
    const kill = (v, by, gun, head) => {
      v.alive = false; v.hp = 0; v.deaths++; v.wait = 3; v.place = left() + 1; if (by && by !== v && by.team !== v.team) { by.kills++; if (!mode) g.score[by.team]++; }
      emit('k', by ? by.id : -1, v.id, gun, head ? 1 : 0); if (!g.over && (mode === 2 ? left() < 2 : mode ? by?.kills >= goal : g.score.some(s => s >= goal))) finish();
    };
    const finish = () => { g.over = true; if (mode) { const o = [...g.players].sort((a, b) => mode === 2 ? b.alive - a.alive || b.hp - a.hp || a.place - b.place : b.kills - a.kills || a.deaths - b.deaths); if (mode === 2) o.filter(p => p.alive).forEach((p, i) => { p.place = i + 1; }); g.win = o[0] ? o[0].id : -1; return; } g.win = g.score[0] === g.score[1] ? -1 : g.score[0] > g.score[1] ? 0 : 1; };
    const hurt = (v, n, by, gun, head) => {
      if (!v.alive || v.shield > 0 || g.warm > 0 || g.over || by && by.team === v.team && by !== v) return; const soak = Math.min(v.armor, n * .6); v.armor -= soak; v.hp -= n - soak; v.hurt = g.time; if (v.bot && by && !v.ai.foe) { v.ai.foe = by; v.ai.see = 0; }
      emit('h', by ? by.id : -1, v.id, Math.round(n), head ? 1 : 0); if (v.hp <= 0) kill(v, by, gun, head);
    };
    const shoot = p => {
      const k = gunOf(p), w = GUNS[k], i = p.in; p.cd = w.wait; p.mag[k === 4 ? 1 : 0]--; p.shield = 0;
      const then = hist.length && i.vt ? hist.reduce((a, b) => Math.abs(b.t - i.vt) < Math.abs(a.t - i.vt) ? b : a) : null;   // aim at what the shooter saw
      const o = shoulder(p, p.yaw), from = eye(p), moving = Math.hypot(p.vx, p.vz) > 1 ? 1.5 : 1, air = p.ground ? 1 : 2.5, ends = [];
      const sp = i.ads ? k === 3 ? 0 : k === 2 ? w.spread * .75 : w.spread * .25 : w.spread * moving * air * (p.prone ? .5 : p.crouch ? .7 : 1);
      const shot = (a, d, max) => {
        let t = ray(a, d, max), who = null, head = false;
        for (const q of g.players) {
          if (!q.alive || q === p || q.team === p.team) continue; const s = then?.p.get(q.id) || q, h = s.prone ? FLAT : s.crouch ? LOW : TALL, c = [s.x, s.y + h - .17, s.z];
          const m = [a[0] - c[0], a[1] - c[1], a[2] - c[2]], b = m[0] * d[0] + m[1] * d[1] + m[2] * d[2], r = m[0] ** 2 + m[1] ** 2 + m[2] ** 2 - .19 ** 2, z = b * b - r;
          if (z > 0) { const u = -b - Math.sqrt(z); if (u > 0 && u < t) { t = u; who = q; head = true; } }
          if (s.prone) { for (const [back, up] of [[.3, .24], [.65, .22], [1, .2], [1.35, .16]]) { const n = [a[0] - s.x - Math.sin(s.yaw) * back, a[1] - s.y - up, a[2] - s.z - Math.cos(s.yaw) * back], e = n[0] * d[0] + n[1] * d[1] + n[2] * d[2], v = e * e - (n[0] ** 2 + n[1] ** 2 + n[2] ** 2 - .23 ** 2), u = v > 0 ? -e - Math.sqrt(v) : -1; if (u > 0 && u < t) { t = u; who = q; head = false; } } continue; }   // lying: the body stretches out behind the head
          const u = hitBox({ x0: s.x - .3, x1: s.x + .3, z0: s.z - .3, z1: s.z + .3, y0: s.y, y1: s.y + h - .34 }, a, d, t); if (u > 0 && u < t) { t = u; who = q; head = false; }
        }
        return { t, who, head, at: a.map((v, n) => v + d[n] * t) };
      };
      const sum = new Map();
      for (let n = 0; n < w.n; n++) {
        const r = Math.sqrt(rand()) * sp, a = rand() * 6.283, d = dirOf(p.yaw + Math.cos(a) * r, p.pitch + Math.sin(a) * r); let h = shot(o, d, 120);
        const e = h.at.map((v, m) => v - from[m]), l = Math.hypot(...e) || 1; h = shot(from, e.map(v => v / l), l + .05); ends.push(...h.at.map(v => Math.round(v * 100) / 100));
        if (h.who) { const dist = h.t, fall = k === 2 ? Math.max(.15, 1 - dist / 18) : k === 3 ? 1 : Math.max(.55, 1.12 - dist / 70), old = sum.get(h.who) || [0, false]; sum.set(h.who, [old[0] + w.dmg * fall * (h.head ? 2 : 1) * (p.bot ? skill.dmg * (mode === 2 ? .6 : 1) : 1), old[1] || h.head]); }
      }
      emit('s', p.id, k, ...ends); for (const [v, [n, head]] of sum) hurt(v, n, p, k, head);
    };
    const toss = p => {
      if (!p.nades || !p.alive) return; p.nades--; p.shield = 0; const d = dirOf(p.yaw, Math.min(1.2, p.pitch + .28)), e = eye(p); g.nades.push({ id: ++ev, x: e[0] + d[0] * .5, y: e[1], z: e[2] + d[2] * .5, vx: d[0] * 14 + p.vx * .4, vy: d[1] * 14, vz: d[2] * 14 + p.vz * .4, t: 2, o: p });
    };
    const boom = n => {
      emit('g', Math.round(n.x * 100) / 100, Math.round(n.y * 100) / 100, Math.round(n.z * 100) / 100);
      for (const p of g.players) { const d = Math.hypot(p.x - n.x, p.y + .9 - n.y, p.z - n.z); if (p.alive && d < 5.5 && clearLine([n.x, n.y + .3, n.z], [p.x, p.y + 1.1, p.z])) hurt(p, 125 * (1 - d / 6.5) * (n.o.bot ? skill.dmg : 1), n.o, 5, false); }
    };
    const safe = r => { const l = FREE.map(mid).filter(([x, z]) => Math.hypot(x, z) < Math.max(4.5, r * .6)); return l[Math.floor(rand() * l.length)] || [0, 0]; };
    const think = (p, dt) => {
      const ring = mode === 2 ? zone(g.time) : 99, a = p.ai, i = p.in, e = eye(p); i.f = i.ads = i.c = i.run = 0; i.x = i.y = 0; a.think -= dt; a.nade -= dt;
      const sees = q => clearLine(e, [q.x, q.y + height(q) - .3, q.z]);
      if (a.think <= 0) {
        a.think = .25 + rand() * .15;
        const near = g.warm > 0 ? [] : g.players.filter(q => q.alive && q.team !== p.team && !(q.shield > 0)).map(q => ({ q, d: Math.hypot(q.x - p.x, q.z - p.z) })).sort((m, n) => m.d - n.d);
        const ahead = q => { const w = Math.atan2(-(q.x - p.x), -(q.z - p.z)); return Math.cos(w - p.yaw) > .1; };
        const f = near.find(({ q, d }) => (mode !== 2 || d < (p.main < 0 ? 8 : 19) && g.time > (HX > 90 && !q.bot && a.foe !== q ? 24 : 8) && (!q.bot || g.time > 20 + (p.id * 7 + q.id * 7) % 11 * 9)) && (d < 5 || ahead(q) || a.foe === q) && sees(q));
        if (f) { if (a.foe !== f.q) { a.foe = f.q; a.see = 0; } a.lost = 0; } else { a.lost = (a.lost || 0) + .3; if (a.lost > 1.2) a.foe = null; }
        a.miss = (rand() - .5) * 2 * skill.miss; a.missP = (rand() - .5) * 1.4 * skill.miss; if (rand() < .3) a.strafe = -a.strafe;
        const want = mode === 2 && !a.back && g.loot.filter(l => (l.k < 4 ? p.main < 0 : l.k === 5 ? p.armor < 20 : p.hp < 65) && Math.hypot(l.x, l.z) < ring).sort((m, n) => Math.hypot(m.x - p.x, m.z - p.z) - Math.hypot(n.x - p.x, n.z - p.z))[0];
        if (want && (!a.path.length || a.want !== want.id)) { a.want = want.id; a.path = path(p.x, p.z, want.x, want.z); a.path.push([want.x, want.z]); }
        else if (!a.path.length || !want && rand() < .06) { const t = near.length && rand() < (mode === 2 ? .25 : .75) ? [near[Math.floor(rand() * Math.min(2, near.length))].q].map(q => [q.x, q.z])[0] : mode === 2 ? safe(zone(g.time)) : mid(FREE[Math.floor(rand() * FREE.length)]); if (!a.back) a.path = path(p.x, p.z, ...t); }
      }
      let yaw = i.yaw, pitch = 0; const f = a.foe?.alive ? a.foe : null, away = Math.hypot(p.x, p.z);
      if (away > ring - 1.5 && !a.back) { a.back = true; a.path = path(p.x, p.z, ...safe(ring)); } else if (away < ring - 3) a.back = false; const go = a.back && a.path.length;
      if (f) {
        const o = shoulder(p, p.yaw), dx = f.x - o[0], dz = f.z - o[2], d = Math.hypot(dx, dz); yaw = Math.atan2(-dx, -dz) + a.miss; pitch = Math.atan2(f.y + height(f) * .68 - o[1], d) + a.missP; a.see += dt;
        const off = Math.abs(Math.atan2(Math.sin(yaw - i.yaw), Math.cos(yaw - i.yaw))); a.burst -= dt; if (a.burst < -.35) a.burst = .5 + rand() * .7;
        i.f = a.see > skill.react && off < .12 && a.burst > 0 && !a.lost ? 1 : 0; i.ads = d > 10 ? 1 : 0; i.c = d > 14 && a.strafe > 0 && a.see > 1 ? 1 : 0; if (d > 22 && a.see > 1.2 && p.main === 3) i.c = 2;
        const far = p.main === 2 ? 7 : p.main === 3 ? 26 : 13; i.x = a.strafe * .9; i.y = d > far ? .8 : d < far * .5 ? -.7 : 0; if (a.dash > 0) { a.dash -= dt; i.c = 1; i.y = 1; i.x = a.strafe * .5; } else if (d > 6 && Math.hypot(p.vx, p.vz) > 4.5 && rand() < dt * .7) a.dash = .6;
        if (go) { while (a.path.length > 1 && Math.hypot(a.path[0][0] - p.x, a.path[0][1] - p.z) < .6) a.path.shift(); const to = Math.atan2(-(a.path[0][0] - p.x), -(a.path[0][1] - p.z)); i.y = Math.cos(to - i.yaw); i.x = -Math.sin(to - i.yaw); i.c = 0; }
        if (a.nade < 0 && d > 8 && d < 18) { i.n++; a.nade = 9 + rand() * 9; }
      } else if (a.path.length) {
        while (a.path.length && Math.hypot(a.path[0][0] - p.x, a.path[0][1] - p.z) < .55) a.path.shift();
        if (a.path.length) { const [x, z] = a.path[0], look = a.path[Math.min(4, a.path.length - 1)], to = Math.atan2(-(x - p.x), -(z - p.z)); yaw = Math.atan2(-(look[0] - p.x), -(look[1] - p.z)); i.y = Math.cos(to - i.yaw); i.x = -Math.sin(to - i.yaw); i.run = a.path.length > 5 && Math.abs(i.x) < .5 ? 1 : 0; }
        if (p.mag[gunOf(p) === 4 ? 1 : 0] < GUNS[gunOf(p)].mag * .4 && !p.load) i.r++;
      }
      a.t = (a.t || 0) + dt; if (a.t > 1) { if (Math.hypot(p.x - a.px, p.z - a.pz) < .4 && !f) { a.path = []; i.j++; } a.t = 0; a.px = p.x; a.pz = p.z; }
      const turn = Math.atan2(Math.sin(yaw - i.yaw), Math.cos(yaw - i.yaw)), m = skill.turn * dt; i.yaw += Math.abs(turn) < m ? turn : Math.sign(turn) * m + turn * Math.min(1, dt * 3); i.pitch += (pitch - i.pitch) * Math.min(1, dt * 9);
    };
    g.leave = (id, fill) => { const p = g.players.find(q => q.id === id); if (!p) return; if (fill) { p.bot = true; p.in.j = p.j; } else { g.players = g.players.filter(q => q !== p); if (mode === 2 && !g.over && left() < 2) finish(); const one = new Set(g.players.map(q => q.team)); if (!mode && !g.over && one.size === 1) { finish(); g.win = [...one][0]; } } };
    g.step = dt => {
      if (g.over) return; g.time += dt; if (g.warm > 0) { g.warm -= dt; if (g.warm <= 0) { g.warm = 0; g.nades = []; for (const p of g.players) p.alive = false; g.players.forEach(spawn); } } else g.left -= dt; if (g.left <= 0) { g.left = 0; finish(); return; }
      for (const p of g.players) {
        if (!p.alive) { if (mode === 2) continue; p.wait -= dt; if (p.wait <= 0) spawn(p); continue; }
        if (mode === 2 && Math.hypot(p.x, p.z) > zone(g.time)) { p.hurt = g.time; p.burn = (p.burn || 0) + dt; if (p.burn > .5) { p.burn = 0; p.hp -= g.time > 80 ? 7 : 4; if (p.hp <= 0) { kill(p, null, 6, false); if (g.over) return; continue; } emit('h', -1, p.id, 4, 0); } }
        if (p.bot) think(p, dt); const i = p.in; p.fp = !!i.fp;
        if (mode !== 2 && !p.bot && p.main >= 0 && p.want !== p.main) { p.clip[p.main] = p.mag[0]; p.main = p.want; p.mag[0] = p.clip[p.main] ?? GUNS[p.main].mag; p.cd = Math.max(p.cd, .45); if (!p.slot) p.load = 0; }   // another weapon, with the bullets it had
        p.yaw = i.yaw; p.pitch = Math.max(-1.3, Math.min(1.3, i.pitch)); p.ads = !!i.ads && !p.load; move(p, { ...i, ads: p.ads }, dt);
        if (p.chute) { p.shield = 3; i.f = 0; } p.shield -= dt; p.cd -= dt; if (mode === 2) grab(p); else if (g.time - p.hurt > 5 && p.hp < 100) p.hp = Math.min(100, p.hp + 18 * dt);
        if (p.main >= 0 && i.s !== p.slot) { p.slot = i.s ? 1 : 0; p.load = 0; p.cd = .4; }
        const w = GUNS[gunOf(p)], at = gunOf(p) === 4 ? 1 : 0;
        if (p.load > 0) { p.load -= dt; if (p.load <= 0) { p.load = 0; p.mag[at] = w.mag; } }
        else if (i.r !== p.lr && p.mag[at] < w.mag || p.mag[at] <= 0) p.load = w.load;
        p.lr = i.r; if (i.n !== p.ln) { if (i.n > p.ln) toss(p); p.ln = i.n; }
        if (i.f && p.cd <= 0 && !p.load && p.mag[at] > 0) shoot(p); if (g.over) return;
      }
      g.nades = g.nades.filter(n => {
        n.t -= dt; if (n.t <= 0) { boom(n); return false; } n.vy -= 15 * dt;
        for (const [q, v] of [['x', 'vx'], ['y', 'vy'], ['z', 'vz']]) { const was = n[q]; n[q] += n[v] * dt; if (n.y < .08 || near(n.x, n.z).some(b => n.x > b.x0 - .08 && n.x < b.x1 + .08 && n.z > b.z0 - .08 && n.z < b.z1 + .08 && n.y < b.y1 + .08)) { n[q] = was; n[v] *= -.42; if (q === 'y') { n.vx *= .75; n.vz *= .75; } } }
        return true;
      });
      hist.push({ t: g.time, p: new Map(g.players.map(p => [p.id, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, crouch: p.crouch, prone: p.prone }])) }); while (hist.length && g.time - hist[0].t > .45) hist.shift();
      g.events = g.events.filter(e => g.time - e.at < .7);
    };
    const r2 = n => Math.round(n * 100) / 100, r3 = n => Math.round(n * 1000) / 1000;
    g.snapshot = () => ({
      t: 's', T: r3(g.time), left: Math.ceil(g.left), w: Math.ceil(g.warm), sc: g.score, over: g.over ? 1 : 0, win: g.win, m: mode, mp: shown,
      p: g.players.map(p => [p.id, p.team, r2(p.x), r2(p.y), r2(p.z), r3(p.yaw), r3(p.pitch), Math.max(0, Math.ceil(p.hp)), gunOf(p), p.mag[gunOf(p) === 4 ? 1 : 0], (p.alive ? 1 : 0) | (p.crouch ? 2 : 0) | (p.ads ? 4 : 0) | (p.shield > 0 ? 8 : 0) | (p.ground ? 16 : 0) | (p.load > 0 ? 32 : 0) | (p.prone ? 64 : 0) | (p.run ? 128 : 0) | (p.slide > 0 && p.ground ? 256 : 0) | (p.chute ? 512 : 0), p.kills, p.deaths, r2(Math.max(0, p.wait)), p.nades, p.life, p.who, p.place, p.main, Math.ceil(p.armor)]),
      n: g.nades.map(n => [n.id, r2(n.x), r2(n.y), r2(n.z)]), e: g.events, l: g.loot.map(l => [l.id, l.x, l.z, l.k])
    });
    return g;
  }
  return { MODES, MAPS, HOMES, HOMES2, STREAM, ROADS, near, zone, map, get size() { return [HX, HZ]; }, get shown() { return shown; }, hitBox, world, height, TALL, LOW, GOAL, TEAM, GUNS, LEVELS, BOXES, create, move, ray, dirOf, eye, shoulder, clearLine, inside, askew };
})();
if (typeof module !== 'undefined') module.exports = TDM;
