// Itkhola: the block world without drawing: making the island, light, block shapes, walking and digging.
const Cubes = (() => {
  const N = 160, H = 64, SEA = 18, C = 16, AREA = N * N;     // the island is N by N blocks and H high; pieces are C wide
  // Pictures in textures/cubes_c.webp, from the top.
  const P = { grass: 0, side: 1, soil: 2, sand: 3, stone: 4, cobble: 5, planks: 6, bark: 7, end: 8, brick: 9, plaster: 10, roof: 11, straw: 12, snow: 13, coal: 14, copper: 15, gold: 16, glass: 17, lamp: 18, box: 19, cloth: 20, tile: 21 };
  // hard: seconds to dig by hand. pick: a pickaxe helps. kind: cube, leaf, cross (grass and flowers), water, clear.
  const B = [null,
    { name: 'Grass', p: [P.grass, P.side, P.soil], hard: .7, drop: 2 }, { name: 'Soil', p: P.soil, hard: .6 }, { name: 'Sand', p: P.sand, hard: .55 }, { name: 'Stone', p: P.stone, hard: 3.6, pick: 1, drop: 5 }, { name: 'Stone wall', p: P.cobble, hard: 3.6, pick: 1 },
    { name: 'Planks', p: P.planks, hard: 1.3 }, { name: 'Log', p: [P.end, P.bark, P.end], hard: 1.6 }, { name: 'Leaves', kind: 'leaf', tint: '#ffffff', hard: .25 }, { name: 'Bricks', p: P.brick, hard: 3, pick: 1 }, { name: 'Plaster', p: P.plaster, hard: 1.8, pick: 1 },
    { name: 'Roof tiles', p: P.roof, hard: 1.8, pick: 1 }, { name: 'Straw', p: P.straw, hard: .6 }, { name: 'Snow', p: P.snow, hard: .5 }, { name: 'Coal', p: P.coal, hard: 4.2, pick: 1 }, { name: 'Copper', p: P.copper, hard: 5, pick: 2 }, { name: 'Gold', p: P.gold, hard: 5.6, pick: 2 },
    { name: 'Glass', p: P.glass, kind: 'clear', hard: .4 }, { name: 'Lamp', p: P.lamp, light: 15, hard: .6 }, { name: 'Crate', p: P.box, hard: 1.4 },
    { name: 'Red cloth', p: P.cloth, tint: '#c8372d', hard: .7 }, { name: 'Blue cloth', p: P.cloth, tint: '#2f6fb8', hard: .7 }, { name: 'Yellow cloth', p: P.cloth, tint: '#f0b429', hard: .7 }, { name: 'Green cloth', p: P.cloth, tint: '#2e8a57', hard: .7 }, { name: 'Marble tiles', p: P.tile, hard: 2.4, pick: 1 },
    { name: 'Water', kind: 'water' }, { name: 'Tall grass', kind: 'cross', hard: .05 }, { name: 'Red flower', kind: 'cross', tint: '#e5342b', hard: .05 }, { name: 'Yellow flower', kind: 'cross', tint: '#ffc52e', hard: .05 }, { name: 'Flame leaves', kind: 'leaf', tint: '#ff5a2a', hard: .25 }];
  const WATER = 25, GRASS = 1, SOIL = 2, SAND = 3, STONE = 4, LOG = 7, LEAF = 8, LAMP = 18, FLAME = 29;
  const solid = new Uint8Array(256), full = new Uint8Array(256), dim = new Uint8Array(256), glow = new Uint8Array(256); B.forEach((b, i) => { if (!b) return; solid[i] = +(!b.kind || b.kind === 'leaf' || b.kind === 'clear'); full[i] = +!b.kind; dim[i] = b.kind === 'leaf' || b.kind === 'water' ? 2 : b.kind ? 0 : 16; glow[i] = b.light || 0; });
  const at = (x, y, z) => x + z * N + y * AREA, inside = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < N && z < N && y < H;

  const make = (seed, edits) => {
    const cells = new Uint8Array(AREA * H), sky = new Uint8Array(AREA * H), warm = new Uint8Array(AREA * H), w = { N, H, SEA, C, seed, cells, sky, warm, edits: new Map(), dirty: new Set() };
    /* ---- the island ---- */
    const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(seed, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }, ease = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
    const n2 = (x, z, k) => { const a = Math.floor(x), b = Math.floor(z), u = ease(x - a), v = ease(z - b); return mix(mix(hash(a, k, b), hash(a + 1, k, b), u), mix(hash(a, k, b + 1), hash(a + 1, k, b + 1), u), v); };
    const n3 = (x, y, z, k) => { const c = Math.floor(y), t = ease(y - c); return mix(n2(x, z, k + c * 17), n2(x, z, k + c * 17 + 17), t); }, fbm = (x, z, k) => n2(x, z, k) * .55 + n2(x * 2.1, z * 2.1, k + 1) * .28 + n2(x * 4.3, z * 4.3, k + 2) * .17;
    const top = new Uint8Array(AREA), M = N / 2;
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const dx = (x - M) / M, dz = (z - M) / M, edge = Math.hypot(dx, dz) + (fbm(x / 26, z / 26, 40) - .5) * .42, land = ease(Math.max(0, Math.min(1, (.97 - edge) / .3))), hill = Math.pow(Math.max(0, fbm(x / 46, z / 46, 1) - .4) / .6, 1.45), near = ease(Math.min(1, Math.hypot(x - M, z - M) / 26));
      const h = SEA - 9 + land * (11.5 + fbm(x / 20, z / 20, 9) * 5.5 + hill * 70 * near), y1 = Math.max(3, Math.min(H - 12, Math.round(h))), i = x + z * N; top[i] = y1; const beach = y1 <= SEA + 1, high = y1 > 41 + n2(x / 5, z / 5, 60) * 4, slope = Math.abs(fbm((x + 1) / 46, z / 46, 1) - fbm((x - 1) / 46, z / 46, 1)) * hill > .012 && y1 > 30;
      for (let y = 0; y <= y1; y++) {
        let k = y > y1 - 4 ? beach ? SAND : high ? y === y1 ? 13 : STONE : slope ? STONE : y === y1 ? GRASS : SOIL : STONE;
        if (y && y < y1 - 3 && k === STONE) {                // caves, then coal, copper and gold deeper down
          const v = n3(x / 11, y / 7, z / 11, 200), q = n3(x / 9, y / 8, z / 9, 700); if (y > 1 && Math.abs(v - .5) < .055 && Math.abs(q - .5) < .09 && (y1 > SEA + 3 || y < y1 - 7)) k = 0; else { const o = n3(x / 3.1, y / 3.1, z / 3.1, 1500), r = n3(x / 2.9, y / 2.9, z / 2.9, 2600); if (o > .8) k = 14; else if (r > .82 && y < 26) k = 15; else if (r < .15 && y < 13) k = 16; }
        }
        if (k) cells[i + y * AREA] = k;
      }
      for (let y = y1 + 1; y <= SEA; y++) cells[i + y * AREA] = WATER;
    }
    const put = (x, y, z, k, soft) => { if (inside(x, y, z) && (!soft || !solid[cells[at(x, y, z)]])) cells[at(x, y, z)] = k; };
    w.top = top;
    // a small house by the spawn point, to show what the blocks can do
    const hx = M + 7, hz = M - 9, hy = Math.max(SEA + 2, top[hx + 4 + (hz + 3) * N]); for (let x = -2; x < 11; x++) for (let z = -2; z < 14; z++) { for (let y = hy + 1; y < hy + 14; y++) put(hx + x, y, hz + z, 0); for (let y = hy; y > hy - 6; y--) put(hx + x, y, hz + z, y === hy ? GRASS : SOIL, y < hy); put(hx + x, hy, hz + z, GRASS); top[hx + x + (hz + z) * N] = hy; }
    for (let x = 0; x < 9; x++) for (let z = 0; z < 7; z++) { put(hx + x, hy, hz + z, 24); const e = x === 0 || x === 8 || z === 0 || z === 6, c = (x === 0 || x === 8) && (z === 0 || z === 6); if (e) for (let y = 1; y < 5; y++) put(hx + x, hy + y, hz + z, c ? LOG : y === 1 ? 5 : y < 4 && (z === 0 || z === 6 ? x === 2 || x === 6 : z === 3) ? 17 : 9); }
    for (const y of [1, 2, 3]) put(hx + 4, hy + y, hz + 6, 0); for (let i = 0; i < 5; i++) for (let x = -1; x < 10; x++) { put(hx + x, hy + 5 + i, hz - 1 + i, 11); put(hx + x, hy + 5 + i, hz + 7 - i, 11); if ((x === 0 || x === 8) && i) for (let z = i; z < 7 - i; z++) put(hx + x, hy + 4 + i, hz + z, 10); } for (let x = 0; x < 9; x++) put(hx + x, hy + 5, hz + 3, 6);
    put(hx + 4, hy + 4, hz + 3, LAMP); put(hx + 2, hy + 1, hz + 1, 19); put(hx + 7, hy + 1, hz + 1, 19); put(hx + 1, hy + 1, hz + 5, 22); put(hx + 2, hy + 3, hz + 7, LAMP); put(hx + 6, hy + 3, hz + 7, LAMP); w.home = [hx + 4.5, hy + 1, hz + 12.5];
    // trees, grass and flowers
    for (let z = 4; z < N - 4; z++) for (let x = 4; x < N - 4; x++) {
      const y = top[x + z * N], i = at(x, y, z), r = hash(x, 900, z); if (cells[i] !== GRASS || cells[i + AREA] || Math.hypot(x - w.home[0], z - w.home[2] + 7) < 12) continue; const wood = n2(x / 19, z / 19, 300);
      let ok = r < (wood > .55 ? .05 : .006); if (ok) for (let a = -3; a <= 3 && ok; a++) for (let b = -3; b <= 3; b++) if (cells[at(x + a, y + 2, z + b)] === LOG) { ok = false; break; }
      if (ok) {
        const tall = 4 + Math.floor(hash(x, 901, z) * 4), red = hash(x, 902, z) < .13, wide = 2.6 + hash(x, 903, z) * 1; for (let t = 1; t <= tall; t++) put(x, y + t, z, LOG); const cy = y + tall + .4; if (tall > 5) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (hash(x + a, 904, z + b) < .5) put(x + a, y + tall - 2, z + b, LOG, true);
        for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) for (let t = -2; t <= 4; t++) { const d = Math.hypot(a / wide, (y + tall + t - cy) / 2.2, b / wide) + (hash(x + a, y + t, z + b) - .5) * .34; if (d < 1 && inside(x + a, y + tall + t, z + b) && !cells[at(x + a, y + tall + t, z + b)]) cells[at(x + a, y + tall + t, z + b)] = red ? FLAME : LEAF; }
      } else if (r > .8 - wood * .25) cells[i + AREA] = r > .985 ? 27 : r > .97 ? 28 : 26;
    }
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

    w.get = (x, y, z) => { x = Math.floor(x); y = Math.floor(y); z = Math.floor(z); return y >= H ? 0 : inside(x, y, z) ? cells[at(x, y, z)] : y <= SEA && y >= 0 ? WATER : 0; };
    w.lit = (x, y, z) => { x = Math.floor(x); y = Math.floor(y); z = Math.floor(z); return inside(x, y, z) ? [sky[at(x, y, z)] / 15, warm[at(x, y, z)] / 15] : [1, 0]; };
    w.set = (x, y, z, k) => {
      if (!inside(x, y, z) || y < 1) return false; const i = at(x, y, z), was = cells[i]; if (was === k) return false; lay(i, k); if (!k || !solid[k]) { const up = i + AREA; if (y < H - 1 && B[cells[up]]?.kind === 'cross') lay(up, 0); }
      if (!k) for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) if (inside(x + a, y + b, z + c) && y <= SEA && cells[at(x + a, y + b, z + c)] === WATER) { flood(x, y, z); break; }
      const x0 = Math.max(0, x - 15), x1 = Math.min(N - 1, x + 15), z0 = Math.max(0, z - 15), z1 = Math.min(N - 1, z + 15), W = x1 - x0 + 1, D = z1 - z0 + 1, a = new Uint8Array(W * D * H), b = new Uint8Array(W * D * H); let n = 0;
      for (let Y = 0; Y < H; Y++) for (let Z = z0; Z <= z1; Z++, n += W) { const s = at(x0, Y, Z); a.set(sky.subarray(s, s + W), n); b.set(warm.subarray(s, s + W), n); }
      shine(x0, x1, z0, z1); n = 0; for (let Y = 0; Y < H; Y++) for (let Z = z0; Z <= z1; Z++) for (let X = x0; X <= x1; X++, n++) { const j = at(X, Y, Z); if (sky[j] !== a[n] || warm[j] !== b[n]) mark(X, Z); } mark(x, z); return true;
    };
    const mark = (x, z) => { for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const X = x + a, Z = z + b; if (X >= 0 && Z >= 0 && X < N && Z < N) w.dirty.add(Math.floor(X / C) + Math.floor(Z / C) * (N / C)); } };
    const flood = (x, y, z) => { const q = [[x, y, z]]; let n = 0; while (q.length && n < 400) { const [a, b, c] = q.pop(); if (!inside(a, b, c) || cells[at(a, b, c)]) continue; lay(at(a, b, c), WATER); mark(a, c); n++; q.push([a + 1, b, c], [a - 1, b, c], [a, b, c + 1], [a, b, c - 1], [a, b - 1, c]); } };
    w.code = () => [...w.edits].map(([i, k]) => i.toString(36) + ':' + k).join(';');
    return w;
  };
  const read = s => String(s || '').split(';').filter(Boolean).map(e => { const [i, k] = e.split(':'); return [parseInt(i, 36), Number(k) | 0]; }).filter(([i, k]) => i >= 0 && k >= 0 && k < B.length);

  /* ---- shapes: one piece of the world as triangles, with soft light at every corner ---- */
  // normal, then the four corners as [x, y, z], and which two directions run along the face
  const FACES = [[[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], [[0, -1, 0], [0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [[1, 0, 0], [1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], [[-1, 0, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], [[0, 0, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[0, 0, -1], [1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]];
  const WIDE = new Set([P.grass, P.soil, P.sand, P.stone, P.snow, P.plaster]), rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const TINTS = B.map(b => b?.tint ? rgb(b.tint) : [255, 255, 255]);
  const bin = () => ({ pos: [], nor: [], uv: [], cell: [], tint: [], idx: [], n: 0 });
  const shape = (w, cx, cz) => {
    const { cells, sky, warm } = w, out = { hard: bin(), leaf: bin(), grass: bin(), clear: bin(), water: bin() }, X0 = cx * C, Z0 = cz * C, L = [0, 0];
    const see = (x, y, z) => y >= H ? 0 : x < 0 || z < 0 || x >= N || z >= N ? y <= SEA ? WATER : 0 : y < 0 ? STONE : cells[at(x, y, z)], sk = (x, y, z) => inside(x, y, z) ? sky[at(x, y, z)] : 15, wm = (x, y, z) => inside(x, y, z) ? warm[at(x, y, z)] : 0;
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
      const water = b.kind === 'water', clear = b.kind === 'clear', o = water ? out.water : clear ? out.clear : out.hard;
      for (let f = 0; f < 6; f++) {
        const F = FACES[f], n = F[0], q = see(x + n[0], y + n[1], z + n[2]); if (full[q] || q === k && (water || clear) || water && (f === 1 || solid[q])) continue; if (y === 0 && f === 1) continue; if ((x === 0 && f === 3 || z === 0 && f === 5 || x === N - 1 && f === 2 || z === N - 1 && f === 4) && y <= SEA) continue;
        const lay = water ? 0 : typeof b.p === 'number' ? b.p : b.p[f === 0 ? 0 : f === 1 ? 2 : 1], big = WIDE.has(lay) ? .5 : 1, pts = [], uvs = [], lights = [], low = water && see(x, y + 1, z) !== WATER ? .86 : 1;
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
    const l = Math.max(1, Math.hypot(i.x, i.y)), sin = Math.sin(i.yaw), cos = Math.cos(i.yaw), fx = i.x / l, fy = i.y / l, wet = p.wet = w.get(p.x, p.y + .5, p.z) === WATER, s = p.fly ? i.run ? 14 : 8 : wet ? 2.6 : i.run && fy > .4 ? 5.9 : 4.3, k = Math.min(1, dt * (p.fly ? 6 : p.ground ? 12 : wet ? 5 : 3.5));
    p.vx += ((cos * fx - sin * fy) * s - p.vx) * k; p.vz += ((-sin * fx - cos * fy) * s - p.vz) * k; let land = 0;
    if (p.fly) p.vy += ((i.jump ? 7 : 0) - (i.down ? 7 : 0) - p.vy) * Math.min(1, dt * 9); else if (wet) p.vy += ((i.jump ? 3.4 : i.down ? -3 : -.9) - p.vy) * Math.min(1, dt * 4); else { if (i.jump && p.ground) { p.vy = 8.1; p.ground = false; } p.vy = Math.max(-38, p.vy - 24 * dt); }
    for (const [q, v] of [['x', 'vx'], ['z', 'vz']]) {
      const was = p[q]; p[q] = Math.max(R + .01, Math.min(N - R - .01, p[q] + p[v] * dt)); if (!hits(w, p.x, p.y, p.z)) continue;
      const t = p[q]; if ((p.ground || wet) && !p.fly && (Math.abs(fx) + Math.abs(fy) > .3)) { const up = Math.floor(p.y + 1.001); if (!hits(w, p.x, up, p.z) && !hits(w, p.x - (q === 'x' ? t - was : 0), up, p.z - (q === 'z' ? t - was : 0))) { p.rise = (p.rise || 0) + up - p.y; p.y = up; continue; } }   // climb one block without a jump
      p[q] = was; p[v] = 0;
    }
    const y0 = p.y; p.y += p.vy * dt; p.ground = false; if (hits(w, p.x, p.y, p.z)) { if (p.vy <= 0) { p.y = Math.floor(p.y) + 1; if (hits(w, p.x, p.y, p.z)) p.y = y0; p.ground = true; land = -p.vy; } else p.y = y0; p.vy = 0; } if (p.y > H + 6) p.y = H + 6; if (p.y < 0) { p.y = 1; } p.rise = Math.max(0, (p.rise || 0) - dt * Math.max(5, (p.rise || 0) * 9)); return land;
  };
  // The first block along a line of sight, and the empty cell in front of it.
  const aim = (w, o, d, far = 5.5) => {
    let x = Math.floor(o[0]), y = Math.floor(o[1]), z = Math.floor(o[2]); const s = d.map(v => v > 0 ? 1 : -1), t = d.map(v => Math.abs(1 / (v || 1e-9))), m = [x, y, z].map((c, n) => (d[n] > 0 ? c + 1 - o[n] : o[n] - c) * t[n]); let f = [0, 0, 0], at1 = 0;
    for (let n = 0; n < 40 && at1 <= far; n++) { const k = w.get(x, y, z); if (k && k !== WATER && inside(x, y, z)) return { x, y, z, k, n: f, t: at1 }; const a = m[0] < m[1] ? m[0] < m[2] ? 0 : 2 : m[1] < m[2] ? 1 : 2; at1 = m[a]; m[a] += t[a]; f = [0, 0, 0]; f[a] = -s[a]; if (a === 0) x += s[0]; else if (a === 1) y += s[1]; else z += s[2]; } return null;
  };
  return { N, H, SEA, C, P, B, WATER, solid, full, make, read, shape, single, move, hits, aim, at, inside, TALL };
})();
