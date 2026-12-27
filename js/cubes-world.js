// Block Island: the block world without drawing: making the island, light, block shapes, walking and digging.
const Cubes = (() => {
  const N = 320, H = 64, SEA = 18, C = 16, AREA = N * N, O = 80, OLD = 160;     // the map is N by N blocks and H high; pieces are C wide. The first island (OLD wide) sits in the middle, O blocks in.
  // Pictures in textures/cubes_c.webp, from the top.
  const P = { grass: 0, side: 1, soil: 2, sand: 3, stone: 4, cobble: 5, planks: 6, bark: 7, end: 8, brick: 9, plaster: 10, roof: 11, straw: 12, snow: 13, coal: 14, copper: 15, gold: 16, glass: 17, lamp: 18, box: 19, cloth: 20, tile: 21, order: 22, cactus: 23,
    // and in textures/cubes2_c.webp
    obsidian: 24, gem: 25, diamond: 26, ember: 27, lava: 28, shine: 29, spark: 30, pale: 31, gate: 32, doorside: 33, doortop: 34, dooreye: 35, star: 36, dark: 37, egg: 38 };
  // hard: seconds to dig by hand. pick: a hammer helps, and one of level pick - 1 is needed to keep it. kind: cube, leaf, cross (grass and flowers), water, clear, lava, gate. tough: nothing breaks it.
  const B = [null,
    { name: 'Grass', p: [P.grass, P.side, P.soil], hard: .7, drop: 2 }, { name: 'Soil', p: P.soil, hard: .6 }, { name: 'Sand', p: P.sand, hard: .55 }, { name: 'Stone', p: P.stone, hard: 3.6, pick: 1, drop: 5 }, { name: 'Stone wall', p: P.cobble, hard: 3.6, pick: 1 },
    { name: 'Planks', p: P.planks, hard: 1.3 }, { name: 'Log', p: [P.end, P.bark, P.end], hard: 1.6 }, { name: 'Leaves', kind: 'leaf', tint: '#ffffff', hard: .25 }, { name: 'Bricks', p: P.brick, hard: 3, pick: 1 }, { name: 'Plaster', p: P.plaster, hard: 1.8, pick: 1 },
    { name: 'Roof tiles', p: P.roof, hard: 1.8, pick: 1 }, { name: 'Straw', p: P.straw, hard: .6 }, { name: 'Snow', p: P.snow, hard: .5 }, { name: 'Coal', p: P.coal, hard: 4.2, pick: 1 }, { name: 'Copper', p: P.copper, hard: 5, pick: 2 }, { name: 'Gold', p: P.gold, hard: 5.6, pick: 2 },
    { name: 'Glass', p: P.glass, kind: 'clear', hard: .4 }, { name: 'Lamp', p: P.lamp, light: 15, hard: .6 }, { name: 'Crate', p: P.box, hard: 1.4 },
    { name: 'Red cloth', p: P.cloth, tint: '#c8372d', hard: .7 }, { name: 'Blue cloth', p: P.cloth, tint: '#2f6fb8', hard: .7 }, { name: 'Yellow cloth', p: P.cloth, tint: '#f0b429', hard: .7 }, { name: 'Green cloth', p: P.cloth, tint: '#2e8a57', hard: .7 }, { name: 'Marble tiles', p: P.tile, hard: 2.4, pick: 1 },
    { name: 'Water', kind: 'water' }, { name: 'Tall grass', kind: 'cross', hard: .05 }, { name: 'Red flower', kind: 'cross', tint: '#e5342b', hard: .05 }, { name: 'Yellow flower', kind: 'cross', tint: '#ffc52e', hard: .05 }, { name: 'Flame leaves', kind: 'leaf', tint: '#ff5a2a', hard: .25 },
    { name: 'White cloth', p: P.cloth, hard: .7 }, { name: 'Command block', p: P.order, hard: 1 }, { name: 'Cactus', p: P.cactus, hard: .8 }, { name: 'Pine leaves', kind: 'leaf', tint: '#4f8f62', hard: .25 },
    { name: 'Obsidian', p: P.obsidian, hard: 14, pick: 4 }, { name: 'Diamond ore', p: P.gem, hard: 6, pick: 3, drop: 130 }, { name: 'Diamond block', p: P.diamond, hard: 6, pick: 3 }, { name: 'Ember stone', p: P.ember, hard: 1.4, pick: 1 }, { name: 'Lava', p: P.lava, kind: 'lava', light: 15 }, { name: 'Glow stone', p: P.shine, light: 15, hard: .7 },
    { name: 'Ember ore', p: P.spark, hard: 3.4, pick: 2, drop: 131 }, { name: 'Pale stone', p: P.pale, hard: 3.4, pick: 1 }, { name: 'Fire gate', p: P.gate, kind: 'gate', light: 11, own: 1 }, { name: 'Dragon door', p: [P.doortop, P.doorside, P.pale], tough: 1, own: 1 }, { name: 'Dragon door with an eye', p: [P.dooreye, P.doorside, P.pale], tough: 1, light: 6, own: 1 },
    { name: 'Star gate', p: P.star, kind: 'gate', light: 15, own: 1 }, { name: 'Dark rock', p: P.dark, tough: 1, own: 1 }, { name: 'Dragon egg', p: P.egg, hard: 2, light: 5 }];
  const WATER = 25, GRASS = 1, SOIL = 2, SAND = 3, STONE = 4, LOG = 7, LEAF = 8, LAMP = 18, FLAME = 29, ORDER = 31, CACTUS = 32, PINE = 33, OBSIDIAN = 34, GEM = 35, EMBER = 37, LAVA = 38, SHINE = 39, SPARK = 40, PALE = 41, GATE = 42, DOOR = 43, EYE = 44, STAR = 45, DARK = 46, EGG = 47;
  const solid = new Uint8Array(256), full = new Uint8Array(256), dim = new Uint8Array(256), glow = new Uint8Array(256); B.forEach((b, i) => { if (!b) return; solid[i] = +(!b.kind || b.kind === 'leaf' || b.kind === 'clear'); full[i] = +!b.kind; dim[i] = b.kind === 'leaf' || b.kind === 'water' ? 2 : b.kind ? 0 : 16; glow[i] = b.light || 0; });
  const at = (x, y, z) => x + z * N + y * AREA, inside = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < N && z < N && y < H;

  // place: 'home' (the island), 'fire' (Agun Jogot, behind the fire gate) or 'end' (the dragon's island).
  const make = (seed, edits, place = 'home') => {
    const cells = new Uint8Array(AREA * H), sky = new Uint8Array(AREA * H), warm = new Uint8Array(AREA * H), w = { N, H, SEA, C, seed, place, cells, sky, warm, edits: new Map(), dirty: new Set() };
    /* ---- the island ---- */
    const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(seed, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }, ease = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
    const n2 = (x, z, k) => { const a = Math.floor(x), b = Math.floor(z), u = ease(x - a), v = ease(z - b); return mix(mix(hash(a, k, b), hash(a + 1, k, b), u), mix(hash(a, k, b + 1), hash(a + 1, k, b + 1), u), v); };
    const n3 = (x, y, z, k) => { const c = Math.floor(y), t = ease(y - c); return mix(n2(x, z, k + c * 17), n2(x, z, k + c * 17 + 17), t); }, fbm = (x, z, k) => n2(x, z, k) * .55 + n2(x * 2.1, z * 2.1, k + 1) * .28 + n2(x * 4.3, z * 4.3, k + 2) * .17;
    // x and z below are counted from the corner of the first island, so islands saved before the map grew stay as they were.
    const top = new Uint8Array(AREA), bio = new Uint8Array(AREA), M = OLD / 2, unit = v => Math.max(0, Math.min(1, v));   // bio: 0 home, 1 desert, 2 snow, 3 jungle, 4 plains
    const put = (x, y, z, k, soft) => { if (inside(x, y, z) && (!soft || !solid[cells[at(x, y, z)]])) cells[at(x, y, z)] = k; };
    w.top = top; w.bio = bio;
    const island = () => {
    for (let z = -O; z < N - O; z++) for (let x = -O; x < N - O; x++) {
      const dx = (x - M) / M, dz = (z - M) / M, edge = Math.hypot(dx, dz) + (fbm(x / 26, z / 26, 40) - .5) * .42, land = ease(unit((.97 - edge) / .3)), hill = Math.pow(Math.max(0, fbm(x / 46, z / 46, 1) - .4) / .6, 1.45), near = ease(Math.min(1, Math.hypot(x - M, z - M) / 26)), soft = fbm(x / 20, z / 20, 9) * 5.5;
      let h = SEA - 9 + land * (11.5 + soft + hill * 70 * near), kind = 0, steep = hill; const out = Math.max(-x, x - OLD + 1, -z, z - OLD + 1);
      if (out > 0) {                                         // the ring of new land round the first island: one kind of country on each side
        const rim = Math.min(x + O, z + O, N - 1 - O - x, N - 1 - O - z), a = Math.atan2(z - M, x - M) + (fbm(x / 34, z / 34, 520) - .5) * 1.1, q = ((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4, seam = unit((Math.PI / 4 - Math.abs(a - Math.round(a / (Math.PI / 2)) * Math.PI / 2)) / .5), l2 = ease(unit((fbm(x / 34, z / 34, 500) - .3) / .17)) * ease(unit((out - fbm(x / 17, z / 17, 580) * 26 + 6) / 10)) * ease(unit((rim + 8 - fbm(x / 21, z / 21, 600) * 46) / 16)) * ease(unit((rim - 3) / 6)), k = [1, 4, 3, 2][q], hl = Math.pow(Math.max(0, fbm(x / 40, z / 40, 540) - .42) / .58, 1.35);
        const rise = k === 2 ? 5 + hl * 88 : k === 1 ? Math.pow(Math.sin((x * .6 + z * .35 + fbm(x / 18, z / 18, 560) * 26) / 7) * .5 + .5, 1.5) * 4.5 : k === 3 ? hl * 52 : hl * 16, g = SEA - 9 + l2 * (11.5 + soft + rise * seam); if (g > h) { h = g; kind = k; steep = hl; }
      }
      const y1 = Math.max(3, Math.min(H - 12, Math.round(h))), X = x + O, Z = z + O, i = X + Z * N; top[i] = y1; bio[i] = kind; const beach = y1 <= SEA + 1, high = kind === 1 ? false : y1 > (kind === 2 ? 23 : 41) + n2(x / 5, z / 5, 60) * 4, slope = !kind && Math.abs(fbm((x + 1) / 46, z / 46, 1) - fbm((x - 1) / 46, z / 46, 1)) * steep > .012 && y1 > 30 || kind > 1 && Math.abs(fbm((x + 1) / 40, z / 40, 540) - fbm((x - 1) / 40, z / 40, 540)) * steep > .014 && y1 > 28;
      for (let y = 0; y <= y1; y++) {
        let k = y > y1 - 4 ? beach || kind === 1 ? SAND : slope && kind ? STONE : high ? y === y1 ? 13 : kind === 2 && y > y1 - 3 ? SOIL : STONE : slope ? STONE : y === y1 ? GRASS : SOIL : STONE;
        if (y && y < y1 - 3 && k === STONE) {                // caves, then coal, copper and gold deeper down
          const v = n3(x / 11, y / 7, z / 11, 200), q = y > 1 && Math.abs(v - .5) < .055 ? n3(x / 9, y / 8, z / 9, 700) : 9; if (Math.abs(q - .5) < .09 && (y1 > SEA + 3 || y < y1 - 7)) k = y < 5 ? LAVA : 0; else { const o = n3(x / 3.1, y / 3.1, z / 3.1, 1500), r = o > .8 ? .5 : n3(x / 2.9, y / 2.9, z / 2.9, 2600); if (o > .8) k = 14; else if (r > .82 && y < 26) k = 15; else if (r < .15 && y < 13) k = 16; else if (y < 12 && hash(x >> 1, 4000 + (y >> 1), z >> 1) < .0075 - y * .00052 && hash(x, 4100 + y, z) < .7) k = GEM; }
        }
        if (k) cells[i + y * AREA] = k;
      }
      for (let y = y1 + 1; y <= SEA; y++) cells[i + y * AREA] = WATER;
    }
    // a small house by the spawn point, to show what the blocks can do
    const hx = O + M + 7, hz = O + M - 9, hy = Math.max(SEA + 2, top[hx + 4 + (hz + 3) * N]); for (let x = -2; x < 11; x++) for (let z = -2; z < 14; z++) { for (let y = hy + 1; y < hy + 14; y++) put(hx + x, y, hz + z, 0); for (let y = hy; y > hy - 6; y--) put(hx + x, y, hz + z, y === hy ? GRASS : SOIL, y < hy); put(hx + x, hy, hz + z, GRASS); top[hx + x + (hz + z) * N] = hy; }
    for (let x = 0; x < 9; x++) for (let z = 0; z < 7; z++) { put(hx + x, hy, hz + z, 24); const e = x === 0 || x === 8 || z === 0 || z === 6, c = (x === 0 || x === 8) && (z === 0 || z === 6); if (e) for (let y = 1; y < 5; y++) put(hx + x, hy + y, hz + z, c ? LOG : y === 1 ? 5 : y < 4 && (z === 0 || z === 6 ? x === 2 || x === 6 : z === 3) ? 17 : 9); }
    for (const y of [1, 2, 3]) put(hx + 4, hy + y, hz + 6, 0); for (let i = 0; i < 5; i++) for (let x = -1; x < 10; x++) { put(hx + x, hy + 5 + i, hz - 1 + i, 11); put(hx + x, hy + 5 + i, hz + 7 - i, 11); if ((x === 0 || x === 8) && i) for (let z = i; z < 7 - i; z++) put(hx + x, hy + 4 + i, hz + z, 10); } for (let x = 0; x < 9; x++) put(hx + x, hy + 5, hz + 3, 6);
    put(hx + 4, hy + 4, hz + 3, LAMP); put(hx + 2, hy + 1, hz + 1, 19); put(hx + 7, hy + 1, hz + 1, 19); put(hx + 1, hy + 1, hz + 5, 22); put(hx + 2, hy + 3, hz + 7, LAMP); put(hx + 6, hy + 3, hz + 7, LAMP); w.home = [hx + 4.5, hy + 1, hz + 12.5];
    // trees, grass and flowers: the first island first, then the new land
    const grow = (x, z) => {                                 // counted from the first island again
      const X = x + O, Z = z + O, y = top[X + Z * N], i = at(X, y, Z), r = hash(x, 900, z), kind = bio[X + Z * N], ground = cells[i]; if (cells[i + AREA] || Math.hypot(X - w.home[0], Z - w.home[2] + 7) < 12) return; const wood = n2(x / 19, z / 19, 300);
      if (kind === 1) { if (ground !== SAND || y < SEA + 2) return; if (r < .006) { const t = 2 + Math.floor(hash(x, 901, z) * 3); for (let q = 1; q <= t; q++) put(X, y + q, Z, CACTUS, true); } else if (r > .996 && y < SEA + 5) palm(X, y, Z, x, z); return; }
      if (kind && ground === SAND && y === SEA + 1 && r < .02 && kind > 2) { palm(X, y, Z, x, z); return; } if (ground !== GRASS && !(kind === 2 && ground === 13)) return;
      let ok = r < (kind === 3 ? .045 + wood * .05 : kind === 2 ? wood > .45 ? .05 : .008 : kind === 4 ? .004 : wood > .55 ? .05 : .006); if (ok) for (let a = -3; a <= 3 && ok; a++) for (let b = -3; b <= 3; b++) if (cells[at(X + a, y + 2, Z + b)] === LOG) { ok = false; break; }
      if (ok && kind === 2) {                                // a pine: rings that get smaller towards the tip
        const tall = 7 + Math.floor(hash(x, 901, z) * 5); for (let t = 1; t <= tall; t++) put(X, y + t, Z, LOG); for (let t = 2; t <= tall + 1; t++) { const w1 = Math.max(.6, (tall + 2 - t) * .36 + ((t & 1) ? .7 : 0)); for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (Math.hypot(a, b) <= w1) put(X + a, y + t, Z + b, PINE, true); } if (cells[at(X, y + tall + 1, Z)] !== PINE) put(X, y + tall + 1, Z, PINE, true);
      } else if (ok) {
        const tall = (kind === 3 ? 7 : 4) + Math.floor(hash(x, 901, z) * (kind === 3 ? 6 : 4)), red = hash(x, 902, z) < (kind === 3 ? .05 : .13), wide = 2.6 + hash(x, 903, z) * 1 + (kind === 3 ? .4 : 0); for (let t = 1; t <= tall; t++) put(X, y + t, Z, LOG); const cy = y + tall + .4; if (tall > 5) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (hash(x + a, 904, z + b) < .5) put(X + a, y + tall - 2, Z + b, LOG, true);
        for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) for (let t = -2; t <= 4; t++) { const d = Math.hypot(a / wide, (y + tall + t - cy) / 2.2, b / wide) + (hash(x + a, y + t, z + b) - .5) * .34; if (d < 1 && inside(X + a, y + tall + t, Z + b) && !cells[at(X + a, y + tall + t, Z + b)]) cells[at(X + a, y + tall + t, Z + b)] = red ? FLAME : LEAF; }
      } else if (ground === GRASS && r > .8 - wood * .25 - (kind === 3 ? .15 : 0)) cells[i + AREA] = r > .985 ? 27 : r > .97 ? 28 : 26;
    };
    const palm = (X, y, Z, x, z) => { const t = 5 + Math.floor(hash(x, 905, z) * 3); for (let q = 1; q <= t; q++) put(X, y + q, Z, LOG, true); put(X, y + t + 1, Z, LEAF, true); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { put(X + a, y + t + 1, Z + b, LEAF, true); put(X + a * 2, y + t + 1, Z + b * 2, LEAF, true); put(X + a * 3, y + t, Z + b * 3, LEAF, true); put(X + a + b, y + t, Z + b + a, LEAF, true); } };
    for (let z = 4; z < OLD - 4; z++) for (let x = 4; x < OLD - 4; x++) grow(x, z);
    for (let z = 5 - O; z < N - O - 5; z++) for (let x = 5 - O; x < N - O - 5; x++) if (x < -4 || z < -4 || x > OLD + 3 || z > OLD + 3) grow(x, z);
    /* ---- the old room deep under the island: a ring of twelve stones that opens the way to the dragon ---- */
    const old = () => {
      const free = (x, z) => x > 12 && z > 12 && x < N - 12 && z < N - 12 && top[x + z * N] > SEA + 1; let best = null;
      for (let t = 0; t < 60 && !best; t++) { const a = hash(3, 5000, 7) * 6.283 + t * .7, r = 34 + t * .5, x = Math.round(O + M + Math.cos(a) * r), z = Math.round(O + M + Math.sin(a) * r); if (!free(x, z)) continue; for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { let n = 7, ok = false; for (; n < 44; n++) { const X = x + dx * n, Z = z + dz * n; if (!free(X, Z) || !free(X + dz, Z + dx) || Math.hypot(X - w.home[0], Z - w.home[2] + 6) < 15) break; if (5 + n - 7 >= top[X + Z * N]) { ok = true; break; } } if (ok) { best = [x, z, dx, dz, n]; break; } } }
      if (!best) return; const [x, z, dx, dz, n] = best; w.door = [x, 6, z];
      for (let a = -7; a <= 7; a++) for (let b = -7; b <= 7; b++) for (let y = 4; y <= 12; y++) { const e = Math.max(Math.abs(a), Math.abs(b)); put(x + a, y, z + b, y === 4 || y === 12 || e === 7 ? 5 : y === 5 ? (a + b) & 1 ? 24 : 5 : 0); }
      for (const [a, b] of [[5, 5], [-5, 5], [5, -5], [-5, -5]]) { for (let y = 6; y < 12; y++) put(x + a, y, z + b, y === 9 ? LAMP : 24); } const ring = []; for (let i = -1; i <= 1; i++) ring.push([i, -2], [2, i], [-i, 2], [-2, -i]); w.ring = ring.map(([a, b]) => [x + a, 6, z + b]); const open = new Set(); for (let i = 0; open.size < 4; i++) open.add(Math.floor(hash(i, 5001, 3) * 12)); w.ring.forEach((c, i) => put(...c, open.has(i) ? DOOR : EYE)); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { put(x + a, 5, z + b, OBSIDIAN); put(x + a, 6, z + b, 0); }
      for (let i = 7; i <= n; i++) for (const q of [0, 1]) { const X = x + dx * i + dz * q, Z = z + dz * i + dx * q, y = 5 + i - 7; put(X, y, Z, 5); for (let h = 1; h <= 4; h++) put(X, y + h, Z, 0); if (i > 7) for (const v of [q ? 1 : -1]) for (let h = 0; h <= 4; h++) { const c = [X + dz * v, y + h, Z + dx * v]; if (c[1] <= top[c[0] + c[2] * N]) put(...c, h === 2 && i % 6 === 0 ? LAMP : 5); } }
      for (const v of [-1, 2]) { const X = x + dx * (n + 1) + dz * v, Z = z + dz * (n + 1) + dx * v, y = top[X + Z * N]; for (let h = 1; h < 4; h++) put(X, y + h, Z, h === 3 ? LAMP : 24); }
    }; old();
    };
    /* ---- Agun Jogot: caves of ember stone over a sea of lava. It is half as wide as the island, so one step there is two steps here ---- */
    const fire = () => {
      for (let z = 74; z <= 246; z++) for (let x = 74; x <= 246; x++) { const wall = x < 77 || z < 77 || x > 243 || z > 243; for (let y = 0; y < H; y++) { if (wall || !y || y > 60) { put(x, y, z, DARK); continue; } const d = n3(x / 21, y / 12, z / 21, 11) * .66 + n3(x / 8, y / 6, z / 8, 900) * .34 + (y < 15 ? (15 - y) * .017 : y > 44 ? (y - 44) * .032 : 0); if (d > .53) put(x, y, z, hash(x >> 1, 7000 + (y >> 1), z >> 1) < .011 && hash(x, 7100 + y, z) < .75 ? SPARK : hash(x >> 1, 7200 + (y >> 1), z >> 1) < .003 ? 16 : EMBER); else if (y < 12) put(x, y, z, LAVA); } }
      for (let z = 80; z <= 240; z++) for (let x = 80; x <= 240; x++) if (n2(x / 6, z / 6, 7300) > .7) for (let y = 58; y > 22; y--) if (cells[at(x, y, z)] === EMBER && !cells[at(x, y - 1, z)]) { const n = 1 + Math.floor(hash(x, 7400, z) * 3); for (let q = 0; q < n; q++) put(x, y - q, z, SHINE); break; }
      top.fill(40); bio.fill(9); w.home = [160.5, 30, 160.5];
    };
    /* ---- the dragon's island: pale stone in the dark, eight towers, a dry fountain in the middle ---- */
    const end = () => {
      const c = N / 2, S = 30; bio.fill(9); for (let z = c - 80; z < c + 80; z++) for (let x = c - 80; x < c + 80; x++) { const r = Math.hypot(x - c, z - c), R = 47 + (fbm(x / 14, z / 14, 8000) - .5) * 14, bit = r > 56 && n2(x / 7, z / 7, 8100) > .78; if (r > R && !bit) continue; const y1 = bit ? 26 + Math.floor(n2(x / 9, z / 9, 8200) * 8) : S + Math.round((fbm(x / 13, z / 13, 8300) - .5) * 7 * Math.min(1, Math.max(0, r - 8) / 8)), y0 = bit ? y1 - 2 : Math.max(3, Math.round(S - (1 - (r / R) ** 2) * 20 * (.6 + n2(x / 5, z / 5, 8400) * .7) - 1)); for (let y = y0; y <= y1; y++) put(x, y, z, PALE); top[x + z * N] = y1; }
      w.crystals = []; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + .39, x = Math.round(c + Math.cos(a) * 31), z = Math.round(c + Math.sin(a) * 31), y1 = 38 + (i * 5 % 8) * 2, r = 2.3 + (i % 3) * .5; for (let b = -4; b <= 4; b++) for (let d = -4; d <= 4; d++) if (Math.hypot(b, d) <= r) for (let y = 20; y <= y1; y++) put(x + b, y, z + d, OBSIDIAN); put(x, y1 + 1, z, DARK); w.crystals.push([x + .5, y1 + 3.1, z + .5]); }
      for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const r = Math.hypot(a, b); if (r > 4.3) continue; for (let y = S + 1; y < S + 10; y++) put(c + a, y, c + b, 0); put(c + a, S, c + b, DARK); if (r > 3.1) put(c + a, S + 1, c + b, DARK); } for (let y = 1; y < 5; y++) put(c, S + y, c, DARK); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(c + a, S + 3, c + b, LAMP);
      const z1 = c + 38; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { for (let y = S + 1; y < S + 8; y++) put(c + a, y, z1 + b, 0); for (let y = S; y > S - 4; y--) put(c + a, y, z1 + b, OBSIDIAN); } w.home = [c + .5, S + 1, z1 + .5]; w.centre = [c + .5, S + 1, c + .5];
    };
    ({ home: island, fire, end })[place]();
    const lay = (i, k) => { cells[i] = k; w.edits.set(i, k); }; if (edits) for (const [i, k] of edits) if (i >= 0 && i < cells.length && (B[k] || !k)) lay(i, k);

    /* ---- light: daylight falls straight down, then spreads; lamps shine 15 blocks ---- */
    const Q = new Int32Array(1 << 21), STEP = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 1, 0]];
    const spread = (L, n, x0, x1, z0, z1, day) => { for (let h = 0; h < n; h++) { const i = Q[h & 2097151], v = L[i], y = Math.floor(i / AREA), r = i - y * AREA, z = Math.floor(r / N), x = r - z * N; if (v < 2) continue; for (let s = 0; s < 6; s++) { const a = x + STEP[s][0], b = y + STEP[s][1], c = z + STEP[s][2]; if (a < x0 || c < z0 || b < 0 || a > x1 || c > z1 || b >= H) continue; const j = a + c * N + b * AREA, cost = dim[cells[j]]; if (cost > 15) continue; const u = v - (day && s === 4 && v === 15 && !cost ? 0 : 1 + cost); if (u > L[j]) { L[j] = u; Q[n++ & 2097151] = j; } } } };
    const shine = (x0, x1, z0, z1) => {
      let n = 0, m = 0; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { let v = 15; for (let y = H - 1; y >= 0; y--) { const i = at(x, y, z), d = dim[cells[i]]; v = d > 15 ? 0 : Math.max(0, v - d); sky[i] = v; warm[i] = glow[cells[i]]; } }
      const rim = (x, z) => x < x0 || x > x1 || z < z0 || z > z1;
      for (let z = Math.max(0, z0 - 1); z <= Math.min(N - 1, z1 + 1); z++) for (let x = Math.max(0, x0 - 1); x <= Math.min(N - 1, x1 + 1); x++) { const out = rim(x, z); for (let y = 0; y < H; y++) { const i = at(x, y, z), v = sky[i]; if (v < 2) continue; let push = out; if (!push) for (const [a, , c] of STEP) { if (!a && !c) continue; const X = x + a, Z = z + c; if (X >= x0 && X <= x1 && Z >= z0 && Z <= z1 && sky[at(X, y, Z)] < v - 1 && dim[cells[at(X, y, Z)]] < 16) { push = true; break; } } if (push) Q[n++] = i; } }
      spread(sky, n, x0, x1, z0, z1, true); for (let z = Math.max(0, z0 - 1); z <= Math.min(N - 1, z1 + 1); z++) for (let x = Math.max(0, x0 - 1); x <= Math.min(N - 1, x1 + 1); x++) for (let y = 0; y < H; y++) { const i = at(x, y, z); if (warm[i] > 1) Q[m++] = i; } spread(warm, m, x0, x1, z0, z1, false);
    };
    shine(0, N - 1, 0, N - 1);

    w.get = (x, y, z) => { x = Math.floor(x); y = Math.floor(y); z = Math.floor(z); return y >= H ? 0 : inside(x, y, z) ? cells[at(x, y, z)] : place === 'home' && y <= SEA && y >= 0 ? WATER : 0; };
    w.lit = (x, y, z) => { x = Math.floor(x); y = Math.floor(y); z = Math.floor(z); return inside(x, y, z) ? [sky[at(x, y, z)] / 15, warm[at(x, y, z)] / 15] : [1, 0]; };
    w.set = (x, y, z, k) => {
      if (!inside(x, y, z) || y < 1) return false; const i = at(x, y, z), was = cells[i]; if (was === k) return false; lay(i, k); if (!k || !solid[k]) { const up = i + AREA; if (y < H - 1 && B[cells[up]]?.kind === 'cross') lay(up, 0); }
      if (!k) for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) if (inside(x + a, y + b, z + c) && y <= SEA && cells[at(x + a, y + b, z + c)] === WATER) { flood(x, y, z); break; }
      const x0 = Math.max(0, x - 15), x1 = Math.min(N - 1, x + 15), z0 = Math.max(0, z - 15), z1 = Math.min(N - 1, z + 15), W = x1 - x0 + 1, D = z1 - z0 + 1, a = new Uint8Array(W * D * H), b = new Uint8Array(W * D * H); let n = 0;
      for (let Y = 0; Y < H; Y++) for (let Z = z0; Z <= z1; Z++, n += W) { const s = at(x0, Y, Z); a.set(sky.subarray(s, s + W), n); b.set(warm.subarray(s, s + W), n); }
      shine(x0, x1, z0, z1); n = 0; for (let Y = 0; Y < H; Y++) for (let Z = z0; Z <= z1; Z++) for (let X = x0; X <= x1; X++, n++) { const j = at(X, Y, Z); if (sky[j] !== a[n] || warm[j] !== b[n]) mark(X, Z); } mark(x, z); return true;
    };
    // Many blocks at once ([x, y, z, k] each) with the light worked out a single time.
    w.many = list => {
      let x0 = N, x1 = 0, z0 = N, z1 = 0, n = 0; for (const [x, y, z, k] of list) { if (!inside(x, y, z) || y < 1 || cells[at(x, y, z)] === k) continue; lay(at(x, y, z), k); n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } if (!n) return 0;
      x0 = Math.max(0, x0 - 15); x1 = Math.min(N - 1, x1 + 15); z0 = Math.max(0, z0 - 15); z1 = Math.min(N - 1, z1 + 15); shine(x0, x1, z0, z1); for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let b = Math.floor(z0 / C); b <= Math.floor(z1 / C); b++) w.dirty.add(a + b * (N / C)); return n;
    };
    const mark = (x, z) => { for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const X = x + a, Z = z + b; if (X >= 0 && Z >= 0 && X < N && Z < N) w.dirty.add(Math.floor(X / C) + Math.floor(Z / C) * (N / C)); } };
    const flood = (x, y, z) => { const q = [[x, y, z]]; let n = 0; while (q.length && n < 400) { const [a, b, c] = q.pop(); if (!inside(a, b, c) || cells[at(a, b, c)]) continue; lay(at(a, b, c), WATER); mark(a, c); n++; for (const [e, f, g] of STEP) if (inside(a + e, b + f, c + g) && cells[at(a + e, b + f, c + g)] === LAVA) lay(at(a + e, b + f, c + g), OBSIDIAN); q.push([a + 1, b, c], [a - 1, b, c], [a, b, c + 1], [a, b, c - 1], [a, b - 1, c]); } };
    w.code = () => [...w.edits].map(([i, k]) => i.toString(36) + ':' + k).join(';');
    return w;
  };
  // Islands saved before the map grew count their blocks on the smaller map: move them to the middle of the big one.
  const moved = i => { const y = Math.floor(i / OLD / OLD), r = i - y * OLD * OLD; return at(r % OLD + O, y, Math.floor(r / OLD) + O); };
  const read = (s, old) => String(s || '').split(';').filter(Boolean).map(e => { const [i, k] = e.split(':'), n = parseInt(i, 36); return [old ? moved(n) : n, Number(k) | 0]; }).filter(([i, k]) => i >= 0 && k >= 0 && k < B.length);

  /* ---- shapes: one piece of the world as triangles, with soft light at every corner ---- */
  // normal, then the four corners as [x, y, z], and which two directions run along the face
  const FACES = [[[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], [[0, -1, 0], [0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [[1, 0, 0], [1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], [[-1, 0, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], [[0, 0, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[0, 0, -1], [1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]];
  const WIDE = new Set([P.grass, P.soil, P.sand, P.stone, P.snow, P.plaster]), rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const TINTS = B.map(b => b?.tint ? rgb(b.tint) : [255, 255, 255]);
  const bin = () => ({ pos: [], nor: [], uv: [], cell: [], tint: [], idx: [], n: 0 });
  const shape = (w, cx, cz) => {
    const { cells, sky, warm } = w, out = { hard: bin(), leaf: bin(), grass: bin(), clear: bin(), water: bin() }, X0 = cx * C, Z0 = cz * C, L = [0, 0];
    const see = (x, y, z) => y >= H ? 0 : x < 0 || z < 0 || x >= N || z >= N ? y <= SEA && w.place !== 'fire' && w.place !== 'end' ? WATER : 0 : y < 0 ? STONE : cells[at(x, y, z)], sk = (x, y, z) => inside(x, y, z) ? sky[at(x, y, z)] : 15, wm = (x, y, z) => inside(x, y, z) ? warm[at(x, y, z)] : 0;
    const corner = (x, y, z, n, c) => {                      // the four blocks that touch this corner in front of the face
      const ax = n[0] ? 1 : 0, ay = n[1] ? 1 : 0, u = ax ? [0, c[1] ? 1 : -1, 0] : [c[0] ? 1 : -1, 0, 0], v = ax ? [0, 0, c[2] ? 1 : -1] : ay ? [0, 0, c[2] ? 1 : -1] : [0, c[1] ? 1 : -1, 0], bx = x + n[0], by = y + n[1], bz = z + n[2], s1 = full[see(bx + u[0], by + u[1], bz + u[2])], s2 = full[see(bx + v[0], by + v[1], bz + v[2])], s3 = full[see(bx + u[0] + v[0], by + u[1] + v[1], bz + u[2] + v[2])];
      let a = sk(bx, by, bz), b = wm(bx, by, bz), k = 1; if (!s1) { a += sk(bx + u[0], by + u[1], bz + u[2]); b += wm(bx + u[0], by + u[1], bz + u[2]); k++; } if (!s2) { a += sk(bx + v[0], by + v[1], bz + v[2]); b += wm(bx + v[0], by + v[1], bz + v[2]); k++; } if (!(s1 && s2) && !s3) { a += sk(bx + u[0] + v[0], by + u[1] + v[1], bz + u[2] + v[2]); b += wm(bx + u[0] + v[0], by + u[1] + v[1], bz + u[2] + v[2]); k++; } const shut = s1 && s2 ? 3 : s1 + s2 + s3; const ao = [1, .8, .64, .5][shut]; L[0] = a / k / 15 * ao; L[1] = b / k / 15 * (ao * .5 + .5); L[2] = ao; return L;
    };
    const quad = (o, pts, n, uvs, lay, lights, tint, flip) => { const s = o.n; for (let i = 0; i < 4; i++) { o.pos.push(...pts[i]); o.nor.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); o.uv.push(...uvs[i]); o.cell.push(lay, lights[i][0] * 255, lights[i][1] * 255, lights[i][2] * 255); o.tint.push(tint[0], tint[1], tint[2], 255); } flip ? o.idx.push(s + 1, s + 2, s + 3, s + 1, s + 3, s) : o.idx.push(s, s + 1, s + 2, s, s + 2, s + 3); o.n += 4; };
    const rnd = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
    for (let z = Z0; z < Z0 + C; z++) for (let x = X0; x < X0 + C; x++) for (let y = 0; y < H; y++) {
      const k = cells[at(x, y, z)]; if (!k) continue; const b = B[k], tint = TINTS[k];
      if (b.kind === 'cross' || b.kind === 'leaf') {
        const l = [sk(x, y, z) / 15, wm(x, y, z) / 15, 1];
        if (b.kind === 'cross') { const big = k === 26, r = rnd(x, y, z), a = r * 3, hi = big ? .75 + r * .5 : .8, cx1 = x + .5 + (r - .5) * .4, cz1 = z + .5 + (rnd(z, y, x) - .5) * .4; for (let q = 0; q < 2; q++) { const c = Math.cos(a + q * 1.57) * .62, s = Math.sin(a + q * 1.57) * .62; quad(out.grass, [[cx1 - c, y, cz1 - s], [cx1 + c, y, cz1 + s], [cx1 + c, y + hi, cz1 + s], [cx1 - c, y + hi, cz1 - s]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], big ? 0 : 1, [l, l, l, l], tint); } continue; }
        let open = 0; for (const [n] of FACES) { const q = see(x + n[0], y + n[1], z + n[2]); if (!full[q] && B[q]?.kind !== 'leaf') open++; } if (!open) continue;   // hidden inside the crown
        const r = rnd(x, y, z), up = see(x, y + 1, z), lift = B[up]?.kind === 'leaf' ? 0 : .12, shade = .72 + .28 * l[0]; for (let q = 0; q < 3; q++) { const a = r * 3 + q * 1.047, c = Math.cos(a) * .92, s = Math.sin(a) * .92, t = (rnd(x + q, z, y) - .5) * .7, u0 = r > .5 ? 0 : 1, m = [x + .5 + (r - .5) * .3, y + .5 + lift, z + .5 + (rnd(z, x, y) - .5) * .3], n = [Math.cos(r * 6) * .35, .85, Math.sin(r * 6) * .35], ll = [l[0] * shade, l[1], 1], dk = [l[0] * shade * .74, l[1], .8]; quad(out.leaf, [[m[0] - c + s * t, m[1] - .88, m[2] - s - c * t], [m[0] + c + s * t, m[1] - .88, m[2] + s - c * t], [m[0] + c - s * t, m[1] + .88, m[2] + s + c * t], [m[0] - c - s * t, m[1] + .88, m[2] - s + c * t]], n, [[u0, 0], [1 - u0, 0], [1 - u0, 1], [u0, 1]], (x + z) & 1, [dk, dk, ll, ll], tint); }
        continue;
      }
      const water = b.kind === 'water', lava = b.kind === 'lava', clear = b.kind === 'clear' || b.kind === 'gate', o = water ? out.water : clear ? out.clear : out.hard;
      for (let f = 0; f < 6; f++) {
        const F = FACES[f], n = F[0], q = see(x + n[0], y + n[1], z + n[2]); if (full[q] || q === k && (water || clear || lava) || water && (f === 1 || solid[q])) continue; if (y === 0 && f === 1) continue; if ((x === 0 && f === 3 || z === 0 && f === 5 || x === N - 1 && f === 2 || z === N - 1 && f === 4) && y <= SEA) continue;
        const lay = water ? 0 : typeof b.p === 'number' ? b.p : b.p[f === 0 ? 0 : f === 1 ? 2 : 1], big = WIDE.has(lay) ? .5 : 1, pts = [], uvs = [], lights = [], low = (water || lava) && see(x, y + 1, z) !== k ? .86 : 1;
        for (let i = 1; i < 5; i++) { const c = F[i], px = x + c[0], py = y + (c[1] ? low : 0), pz = z + c[2]; pts.push([px, py, pz]); uvs.push(f < 2 ? [px * big, -pz * big] : n[0] ? [pz * big * -n[0], py * big] : [px * big * n[2], py * big]); lights.push([...corner(x, y, z, n, c)]); }
        quad(o, pts, n, uvs, lay, lights, tint, lights[0][0] + lights[2][0] + lights[0][1] + lights[2][1] < lights[1][0] + lights[3][0] + lights[1][1] + lights[3][1]);
      }
    }
    return out;
  };

  // One block by itself, for the hand and the bag.
  let bench = null; const single = k => { bench ||= { cells: new Uint8Array(AREA * H), sky: new Uint8Array(AREA * H).fill(15), warm: new Uint8Array(AREA * H) }; const i = at(8, 30, 8); bench.cells[i] = k; const s = shape(bench, 0, 0); bench.cells[i] = 0; for (const o of Object.values(s)) for (let n = 0; n < o.pos.length; n += 3) { o.pos[n] -= 8.5; o.pos[n + 1] -= 30.5; o.pos[n + 2] -= 8.5; } return s; };

  /* ---- walking, swimming, flying ---- */
  const R = .3, TALL = 1.75, hits = (w, x, y, z) => { for (let a = Math.floor(x - R); a <= Math.floor(x + R); a++) for (let c = Math.floor(z - R); c <= Math.floor(z + R); c++) for (let b = Math.floor(y); b <= Math.floor(y + TALL); b++) if (b < 0 || solid[w.get(a, b, c)]) return true; return false; };
  // i: { x, y, yaw, jump, down, run }, p.fly: hovering. Returns the speed of a hard landing.
  const move = (w, p, i, dt) => {
    const l = Math.max(1, Math.hypot(i.x, i.y)), sin = Math.sin(i.yaw), cos = Math.cos(i.yaw), fx = i.x / l, fy = i.y / l, hot = p.hot = [w.get(p.x, p.y + .5, p.z), w.get(p.x, p.y + .05, p.z)].includes(LAVA), wet = p.wet = hot || w.get(p.x, p.y + .5, p.z) === WATER, s = (p.fly ? i.run ? 14 : 8 : hot ? 1.5 : wet ? 2.6 : i.run && fy > .4 ? 5.9 : 4.3) * (i.quick || 1), k = Math.min(1, dt * (p.fly ? 6 : p.ground ? 12 : wet ? 5 : 3.5));
    p.vx += ((cos * fx - sin * fy) * s - p.vx) * k; p.vz += ((-sin * fx - cos * fy) * s - p.vz) * k; let land = 0;
    if (p.fly) p.vy += ((i.jump ? 7 : 0) - (i.down ? 7 : 0) - p.vy) * Math.min(1, dt * 9); else if (wet) p.vy += ((i.jump ? 3.4 : i.down ? -3 : -.9) - p.vy) * Math.min(1, dt * 4); else { if (i.jump && p.ground) { p.vy = 8.1 * (i.spring || 1); p.ground = false; } p.vy = Math.max(-38, p.vy - 24 * dt); }
    for (const [q, v] of [['x', 'vx'], ['z', 'vz']]) {
      const was = p[q]; p[q] = Math.max(R + .01, Math.min(N - R - .01, p[q] + p[v] * dt)); if (!hits(w, p.x, p.y, p.z)) continue;
      const t = p[q]; if ((p.ground || wet) && !p.fly && (Math.abs(fx) + Math.abs(fy) > .3)) { const up = Math.floor(p.y + 1.001); if (!hits(w, p.x, up, p.z) && !hits(w, p.x - (q === 'x' ? t - was : 0), up, p.z - (q === 'z' ? t - was : 0))) { p.rise = (p.rise || 0) + up - p.y; p.y = up; continue; } }   // climb one block without a jump
      p[q] = was; p[v] = 0;
    }
    const y0 = p.y; p.y += p.vy * dt; p.ground = false; if (hits(w, p.x, p.y, p.z)) { if (p.vy <= 0) { p.y = Math.floor(p.y) + 1; if (hits(w, p.x, p.y, p.z)) p.y = y0; p.ground = true; land = -p.vy; } else p.y = y0; p.vy = 0; } if (p.y > H + 6) p.y = H + 6; if (p.y < 0) { p.y = 1; } p.rise = Math.max(0, (p.rise || 0) - dt * Math.max(5, (p.rise || 0) * 9)); return land;
  };
  // The first block along a line of sight, and the empty cell in front of it.
  const aim = (w, o, d, far = 5.5, lava = false) => {
    let x = Math.floor(o[0]), y = Math.floor(o[1]), z = Math.floor(o[2]); const s = d.map(v => v > 0 ? 1 : -1), t = d.map(v => Math.abs(1 / (v || 1e-9))), m = [x, y, z].map((c, n) => (d[n] > 0 ? c + 1 - o[n] : o[n] - c) * t[n]); let f = [0, 0, 0], at1 = 0;
    for (let n = 0; n < 40 + far * 2 && at1 <= far; n++) { const k = w.get(x, y, z); if (k && k !== WATER && B[k].kind !== 'gate' && (lava || k !== LAVA) && inside(x, y, z)) return { x, y, z, k, n: f, t: at1 }; const a = m[0] < m[1] ? m[0] < m[2] ? 0 : 2 : m[1] < m[2] ? 1 : 2; at1 = m[a]; m[a] += t[a]; f = [0, 0, 0]; f[a] = -s[a]; if (a === 0) x += s[0]; else if (a === 1) y += s[1]; else z += s[2]; } return null;
  };
  return { N, H, SEA, C, O, P, B, WATER, ORDER, OBSIDIAN, LAVA, GATE, DOOR, EYE, STAR, EGG, PALE, DARK, EMBER, solid, full, make, read, shape, single, move, walk: move, hits, aim, at, inside, TALL };
})();
