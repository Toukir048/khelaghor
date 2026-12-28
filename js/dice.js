// A real throw of a dice: a cube with weight that flies, hits the board, tumbles and comes to rest. No drawing library, only the board's canvas.
// The number is drawn before the throw. The throw is worked out in full first; the side that will end on top then gets that number, so nothing changes on the way.
const Dice = (() => {
  const H = 23, G = 2700, STEP = 1 / 240, K = .62, HOLD = 280, HOME = 260;      // half a side in board units, gravity, height on the screen, pauses in ms
  const NORMAL = { 1: [0, 0, 1], 6: [0, 0, -1], 2: [0, 1, 0], 5: [0, -1, 0], 3: [1, 0, 0], 4: [-1, 0, 0] }, PIP = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], mul = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  const mat = ([w, x, y, z]) => [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)], unit = q => { const l = Math.hypot(...q); return q.map(v => v / l); };
  const random = seed => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }, CORNERS = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => [x * H, y * H, z * H])));
  // from the lower left corner towards the middle; other corners are the same throw turned
  const toss = rnd => {
    const p = [30 + rnd() * 50, 520 + rnd() * 50, 70 + rnd() * 40], a = -.52 - rnd() * .55, sp = 640 + rnd() * 260, v = [Math.cos(a) * sp, Math.sin(a) * sp, 60 + rnd() * 240], w = [-v[1] / H * (.35 + rnd() * .5) * -1 + (rnd() - .5) * 14, v[0] / H * (.35 + rnd() * .5) + (rnd() - .5) * 14, (rnd() - .5) * 22]; let q = unit([rnd() - .5, rnd() - .5, rnd() - .5, rnd() - .5]);
    const I = 2 / 3 * H * H, frames = [], hits = []; let calm = 0, lastHit = -1;
    for (let n = 0; n < 1.7 / STEP; n++) {
      if (n % 4 === 0) frames.push([...p, ...q]); v[2] -= G * STEP; for (let i = 0; i < 3; i++) p[i] += v[i] * STEP; const [W, X, Y, Z] = q, k = STEP / 2; q = unit([W - k * (w[0] * X + w[1] * Y + w[2] * Z), X + k * (w[0] * W + w[1] * Z - w[2] * Y), Y + k * (w[1] * W + w[2] * X - w[0] * Z), Z + k * (w[2] * W + w[0] * Y - w[1] * X)]);
      const m = mat(q), R = CORNERS.map(c => mul(m, c)); let deep = 0, hard = 0; const pushOff = [0, 0];
      for (let turn = 0; turn < 5; turn++) for (const r of R) for (let s = 0; s < 5; s++) {
        const N = s === 0 ? [0, 0, 1] : s === 1 ? [1, 0, 0] : s === 2 ? [-1, 0, 0] : s === 3 ? [0, 1, 0] : [0, -1, 0], gap = s === 0 ? p[2] + r[2] : s === 1 ? p[0] + r[0] - 6 : s === 2 ? 594 - p[0] - r[0] : s === 3 ? p[1] + r[1] - 6 : 594 - p[1] - r[1]; if (gap > 0) continue; if (!turn) { if (s === 0) deep = Math.max(deep, -gap); else pushOff[s > 2 ? 1 : 0] += (s % 2 ? 1 : -1) * -gap * .3; }
        const at = cross(w, r), u = [v[0] + at[0], v[1] + at[1], v[2] + at[2]], vn = dot(u, N); if (vn >= 0) continue; const rn = cross(r, N), j = -(1 + (vn < -90 ? .42 : 0)) * vn / (1 + dot(rn, rn) / I); if (!turn) hard = Math.max(hard, -vn);
        const t = [u[0] - vn * N[0], u[1] - vn * N[1], u[2] - vn * N[2]], tl = Math.hypot(...t), J = [N[0] * j, N[1] * j, N[2] * j]; if (tl > .01) { const d = t.map(x => x / tl), rt = cross(r, d), jt = Math.min(.42 * j, tl / (1 + dot(rt, rt) / I)); for (let i = 0; i < 3; i++) J[i] -= d[i] * jt; } const tw = cross(r, J); for (let i = 0; i < 3; i++) { v[i] += J[i]; w[i] += tw[i] / I; }
      }
      p[2] += Math.max(0, deep - .15) * .6; p[0] += pushOff[0]; p[1] += pushOff[1]; if (hard > 130 && n - lastHit > 9) { hits.push([n * STEP, Math.min(1, hard / 900)]); lastHit = n; }
      if (deep) { for (let i = 0; i < 3; i++) { v[i] *= .9975; w[i] *= .994; } } const up = Math.max(Math.abs(m[6]), Math.abs(m[7]), Math.abs(m[8])); if (deep && up > .9985 && Math.hypot(...v) < 40 && Math.hypot(...w) < 1.6) { if (++calm > 5) { frames.push([...p, ...q]); return { frames, hits, m, t: n * STEP }; } } else calm = 0;
    } return null;
  };
  // the 24 ways to put a cube down
  const TURNS = []; for (const a of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) for (const b of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) if (!dot(a, b)) { const c = cross(a, b); TURNS.push([a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]]); }
  // the same seed gives the same throw on every phone. corner: 0 lower left, then clockwise
  const make = (seed, value, corner) => {
    const rnd = random(seed * 2654435761 + 12345); let r = null, best = null; for (let i = 0; i < 60 && !r; i++) { const o = toss(rnd), e = o?.frames[o.frames.length - 1]; if (!o) continue; best ||= o; if (o.t > .8 && o.t < 1.3 && o.hits.length > 2 && e[0] > 130 && e[0] < 470 && e[1] > 130 && e[1] < 470) r = o; } r ||= best;
    const m = r.m, up = [m[6], m[7], m[8]], k = [0, 1, 2].reduce((a, i) => Math.abs(up[i]) > Math.abs(up[a]) ? i : a, 0), top = [0, 0, 0]; top[k] = Math.sign(up[k]); const fit = TURNS.filter(t => dot(mul(t, NORMAL[value]), top) > .9), g = fit[Math.floor(rnd() * fit.length)];
    // the last step onto the board: exactly flat
    const to = mul(m, top), ax = cross(to, [0, 0, 1]), l = Math.hypot(...ax), lie = l < 1e-6 ? null : [ax.map(x => x / l), Math.asin(Math.min(1, l))], faces = [1, 2, 3, 4, 5, 6].map(v => { const n = mul(g, NORMAL[v]), a = mul(g, Math.abs(NORMAL[v][2]) ? [1, 0, 0] : [0, 0, 1]); return { v, n, a, b: cross(n, a) }; }), T = r.t * 1000;
    return { value, corner, faces, frames: r.frames, lie, hits: r.hits, T, total: T + HOLD };
  };
  const pose = (d, ms) => {
    const f = Math.min(d.frames.length - 1.001, ms / (1000 / 60)), i = Math.floor(f), u = f - i, a = d.frames[i], b = d.frames[i + 1]; let e = a.map((v, n) => v + (b[n] * (n > 2 && a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6] < 0 ? -1 : 1) - v) * u); if (ms >= d.T) e = [...d.frames[d.frames.length - 1]]; let m = mat(unit(e.slice(3)));
    const flat = Math.max(0, Math.min(1, (ms - d.T + 130) / 130)); if (d.lie && flat) { const h = d.lie[1] * flat / 2, s = Math.sin(h), t = mat([Math.cos(h), ...d.lie[0].map(x => x * s)]); m = [0, 1, 2].flatMap(r => [0, 1, 2].map(c => t[r * 3] * m[c] + t[r * 3 + 1] * m[3 + c] + t[r * 3 + 2] * m[6 + c])); e[2] += (H - e[2]) * flat; }
    let [x, y, z] = e; for (let n = 0; n < d.corner; n++) { [x, y] = [600 - y, x]; m = [-m[3], -m[4], -m[5], m[0], m[1], m[2], m[6], m[7], m[8]]; } return { x, y, z, m };
  };
  const LIGHT = [-.38, -.42, .82];
  // home: where the throw came from, to which the dice goes back at the end
  const draw = (g, d, ms, home, low) => {
    const back = Math.max(0, Math.min(1, (ms - d.total) / HOME)), { x, y, z, m } = pose(d, ms), e = back * back * (3 - 2 * back), X = x + (home[0] - x) * e, Y = y + (home[1] - y) * e, size = 1.18 * (1 + z / 900) * (1 - .3 * e), air = Math.max(0, z - H); g.save(); g.globalAlpha = back > .7 ? (1 - back) / .3 : 1;
    const R = 1.32 * H * size * (1 + air / 260), sx = X + 7 + air * .22, sy = Y + 9 + air * .16; if (low) g.fillStyle = `rgba(0,0,0,${.3 / (1 + air / 60)})`; else { const f = g.createRadialGradient(sx, sy, R * .35, sx, sy, R * 1.25); f.addColorStop(0, `rgba(0,0,0,${.5 / (1 + air / 70)})`); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; } g.beginPath(); g.ellipse(sx, sy, R * 1.25, R * 1.12, 0, 0, 7); g.fill();
    const at = v => [X + v[0] * size, Y + v[1] * size - (v[2] + z - H) * K * size], s = H * .985, seen = d.faces.map(f => ({ ...f, n: mul(m, f.n), a: mul(m, f.a), b: mul(m, f.b) })).filter(f => f.n[1] * K + f.n[2] > .015).sort((p, q) => p.n[2] - q.n[2]); g.lineJoin = 'round';
    for (const f of seen) {
      const c = f.n.map(q => q * H), P = (u, w) => at([c[0] + f.a[0] * u + f.b[0] * w, c[1] + f.a[1] * u + f.b[1] * w, c[2] + f.a[2] * u + f.b[2] * w]), r = s * .8, l = Math.max(0, dot(f.n, LIGHT)), t = Math.round(150 + 105 * Math.min(1, l * 1.08)), col = `rgb(${t},${Math.round(t * .972)},${Math.round(t * .93)})`;
      g.fillStyle = g.strokeStyle = col; g.lineWidth = s * .4 * size; g.beginPath(); for (const [u, w] of [[-r, -r], [r, -r], [r, r], [-r, r]]) g.lineTo(...P(u, w)); g.closePath(); g.stroke(); g.fill();
      const o = P(0, 0), ex = P(1, 0), ey = P(0, 1); g.save(); g.transform(ex[0] - o[0], ex[1] - o[1], ey[0] - o[0], ey[1] - o[1], o[0], o[1]); for (const [u, w] of PIP[f.v]) { const q = f.v === 1 ? s * .3 : s * .19; g.fillStyle = f.v === 1 ? '#c22a22' : '#23263a'; g.beginPath(); g.arc(u * s * .5, w * s * .5, q, 0, 7); g.fill(); } g.restore();
    }
    g.restore(); return back < 1;
  };
  return { make, draw, pose, HOME, NORMAL };
})();
