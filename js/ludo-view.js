// Draws the Ludo board, the snakes and ladders board and the pieces. Board units: 600 by 600.
const LudoView = (() => {
  const U = 40, W = 600, TAU = Math.PI * 2;
  const COLOR = [{ name: 'Red', c: '#dc2f2f', d: '#8e1414', l: '#ff8d80' }, { name: 'Green', c: '#1c9c4c', d: '#0b5a29', l: '#7fe0a0' }, { name: 'Yellow', c: '#f6b616', d: '#a56d00', l: '#ffe48a' }, { name: 'Blue', c: '#2468dc', d: '#123a86', l: '#8dbbff' }];
  // Track cells for the seat at the bottom left; the other seats are the same, turned.
  const TRACK = [[6, 13], [6, 12], [6, 11], [6, 10], [6, 9], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8], [0, 7], [0, 6]], quarter = ([c, r]) => [14 - r, c];
  { let q = TRACK.slice(0, 13); for (let n = 0; n < 3; n++) { q = q.map(quarter); TRACK.push(...q); } }
  const spin = ([x, y], n) => { for (n = (n % 4 + 4) % 4; n > 0; n--) [x, y] = [15 - y, x]; return [x, y]; };
  const YARD = [[2, 11], [4, 11], [2, 13], [4, 13]];
  // Middle of the spot for a piece, in board units. view: the seat drawn at the bottom left.
  const ludoSpot = (seat, pos, t, view) => {
    let p; if (pos < 0) p = YARD[t]; else if (pos <= 50) p = TRACK[pos].map(v => v + .5); else if (pos < 56) p = [7.5, 64.5 - pos]; else p = [[7.5, 8.75], [7, 8.95], [8, 8.95], [7.5, 8.2]][t]; return spin(p, seat - view).map(v => v * U);
  };
  const snakeSpot = (pos, seat) => { if (pos < 1) return [30 + seat * 34, W - 8]; const r = Math.floor((pos - 1) / 10), c = (pos - 1) % 10; return [(r % 2 ? 9 - c : c) * 60 + 30, W - 30 - r * 60]; };
  const star = (g, x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * TAU / 10 - TAU / 4, q = i % 2 ? r * .45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); };
  const sheet = (k, w, h, f) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); const g = c.getContext('2d'); g.scale(k, k); f(g); return c; };

  const ludoBoard = (g, view) => {
    g.fillStyle = '#fffaf0'; g.fillRect(0, 0, W, W);
    for (let s = 0; s < 4; s++) {
      const C = COLOR[s]; g.save(); g.translate(300, 300); g.rotate((s - view) * TAU / 4); g.translate(-300, -300);
      const f = g.createLinearGradient(0, 360, 240, 600); f.addColorStop(0, C.c); f.addColorStop(1, C.d); g.fillStyle = f; g.fillRect(0, 360, 240, 240);
      g.fillStyle = '#0003'; g.beginPath(); g.roundRect(33, 396, 176, 176, 26); g.fill(); g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(32, 392, 176, 176, 26); g.fill();
      for (const [x, y] of YARD) { g.beginPath(); g.arc(x * U, y * U, 27, 0, TAU); g.fillStyle = C.c; g.fill(); g.beginPath(); g.arc(x * U, y * U + 2, 22, 0, TAU); g.fillStyle = C.d; g.fill(); g.beginPath(); g.arc(x * U, y * U + 4, 20, 0, TAU); g.fillStyle = C.c; g.fill(); }
      g.fillStyle = C.c; for (let i = 51; i < 56; i++) g.fillRect(280, (64 - i) * U, U, U); g.fillRect(240, 520, U, U);
      g.beginPath(); g.moveTo(300, 300); g.lineTo(240, 360); g.lineTo(360, 360); g.closePath(); g.fillStyle = f; g.fill(); g.strokeStyle = '#fffaf0'; g.lineWidth = 3; g.stroke();
      g.strokeStyle = '#26345c'; g.lineWidth = 1; for (let r = 9; r < 15; r++) for (let c = 6; c < 9; c++) g.strokeRect(c * U, r * U, U, U);
      star(g, 260, 540, 13); g.fillStyle = '#ffffffe6'; g.fill(); star(g, 340, 500, 13); g.fillStyle = '#e8dcc8'; g.fill(); g.strokeStyle = '#8a7468'; g.lineWidth = 1.5; g.stroke();   // safe squares
      g.fillStyle = C.c; g.beginPath(); g.moveTo(300, 566); g.lineTo(312, 584); g.lineTo(304, 584); g.lineTo(304, 594); g.lineTo(296, 594); g.lineTo(296, 584); g.lineTo(288, 584); g.fill();
      g.strokeStyle = '#26345c'; g.lineWidth = 2; g.strokeRect(0, 360, 240, 240); g.restore();
    }
  };

  const bend = (a, b, n) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), w = Math.min(26, l * .13), waves = Math.max(1.5, Math.round(l / 105) / 2 + .5); return u => { const s = Math.sin(u * waves * TAU / 1.0) * w * Math.min(1, u * 6, (1 - u) * 5) * (n % 2 ? 1 : -1); return [a[0] + dx * u - dy / l * s, a[1] + dy * u + dx / l * s]; }; };
  const SKIN = [['#2f9e44', '#0f5a22', '#d8f36a'], ['#d9480f', '#7d2204', '#ffd43b'], ['#7048e8', '#35209a', '#ffc9f0'], ['#0c8599', '#064653', '#a5f0e4']];
  const paths = {}; Object.entries(Ludo.SNAKES).forEach(([h, t], n) => { paths[h] = bend(snakeSpot(+h), snakeSpot(t), n); });
  const snakeBoard = g => {
    const T = ['#fff6dc', '#ffd98a', '#c9ecc2', '#ffc9b0', '#bfe0f5'];
    for (let n = 1; n <= 100; n++) { const [x, y] = snakeSpot(n), r = Math.floor((n - 1) / 10), c = Math.round((x - 30) / 60); g.fillStyle = T[(c + r * 2) % 5]; g.fillRect(x - 30, y - 30, 60, 60); g.fillStyle = '#4a2f26'; g.font = '700 15px "Chakra Petch","Baloo Da 2",system-ui,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(n, x - 25, y - 27); }
    g.strokeStyle = '#4a2f2655'; g.lineWidth = 1; for (let i = 1; i < 10; i++) { g.strokeRect(0, i * 60, W, 0); g.strokeRect(i * 60, 0, 0, W); }
    star(g, 32, 34, 17); g.fillStyle = '#e8590c'; g.fill();
    for (const [a, b] of Object.entries(Ludo.LADDERS)) {
      const p = snakeSpot(+a), q = snakeSpot(b), dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); g.save(); g.translate(p[0], p[1]); g.rotate(Math.atan2(dy, dx)); g.lineCap = 'round';
      const rail = (off, w, c, y = 0) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-6, off + y); g.lineTo(l + 6, off + y); g.stroke(); }, rungs = (c, w, y) => { g.strokeStyle = c; g.lineWidth = w; const n = Math.round(l / 21); for (let i = 1; i < n; i++) { g.beginPath(); g.moveTo(i * l / n + y, -11); g.lineTo(i * l / n + y, 11); g.stroke(); } };
      g.globalAlpha = .25; rail(-11, 8, '#000', 5); rail(11, 8, '#000', 5); g.globalAlpha = 1; rungs('#6b3a12', 7, 1); rungs('#d08b3e', 4, 0); for (const o of [-11, 11]) { rail(o, 8, '#6b3a12'); rail(o, 5, '#b8702a'); rail(o, 1.5, '#f0bd7c', -1); } g.restore();
    }
    Object.keys(paths).forEach((h, n) => {
      const f = paths[h], [c, d, spot] = SKIN[n % 4], N = 90, wide = u => (u < .1 ? 8 + u * 30 : 11 * Math.pow(1 - (u - .1) / .9, .55) + 1.6); g.lineCap = 'round'; g.lineJoin = 'round';
      const body = (grow, col, ox = 0, oy = 0, from = 0) => { g.fillStyle = col; for (let i = from; i <= N; i++) { const u = i / N, [x, y] = f(u); g.beginPath(); g.arc(x + ox, y + oy, Math.max(.5, wide(u) + grow), 0, TAU); g.fill(); } };
      g.globalAlpha = .05; body(1, '#000', 4, 6); g.globalAlpha = 1; body(1.6, d); body(-.4, c); g.globalAlpha = .16; body(-6, '#fff', -2, -3); g.globalAlpha = 1;
      for (let i = 9; i < N - 6; i += 6) { const u = i / N, [x, y] = f(u), [x2, y2] = f(u + .01), r = wide(u) * .55; g.save(); g.translate(x, y); g.rotate(Math.atan2(y2 - y, x2 - x)); g.fillStyle = d; g.beginPath(); g.ellipse(0, 0, r * 1.05, r * 1.25, 0, 0, TAU); g.fill(); g.fillStyle = spot; g.beginPath(); g.ellipse(0, 0, r * .6, r * .8, 0, 0, TAU); g.fill(); g.restore(); }
      const [x, y] = f(0), [x2, y2] = f(.03); g.save(); g.translate(x, y); g.rotate(Math.atan2(y - y2, x - x2));      // head
      g.strokeStyle = '#e03131'; g.lineWidth = 2; g.beginPath(); g.moveTo(16, 0); g.lineTo(26, 0); g.lineTo(32, -4); g.moveTo(26, 0); g.lineTo(32, 4); g.stroke();
      g.fillStyle = d; g.beginPath(); g.ellipse(4, 0, 17.500, 13.500, 0, 0, TAU); g.fill(); g.fillStyle = c; g.beginPath(); g.ellipse(4, -.5, 16, 12, 0, 0, TAU); g.fill(); g.fillStyle = '#ffffff40'; g.beginPath(); g.ellipse(3, -5, 9, 3, 0, 0, TAU); g.fill();
      for (const s of [-1, 1]) { g.fillStyle = '#fffbe6'; g.beginPath(); g.arc(8, s * 7, 4.6, 0, TAU); g.fill(); g.fillStyle = '#1b1020'; g.beginPath(); g.ellipse(9.200, s * 7, 1.6, 3.2, 0, 0, TAU); g.fill(); } g.restore();
    });
  };

  // A turned wooden pawn, base at 30,66 of a 60 by 74 sheet.
  const pawn = (g, C) => {
    const side = (x0, x1) => { const q = g.createLinearGradient(x0, 0, x1, 0); q.addColorStop(0, C.d); q.addColorStop(.32, C.l); q.addColorStop(.55, C.c); q.addColorStop(1, C.d); return q; };
    g.strokeStyle = '#1b0f18'; g.lineWidth = 1.6; g.lineJoin = 'round';
    g.fillStyle = side(13, 47); g.beginPath(); g.ellipse(30, 60, 17, 7.5, 0, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.ellipse(30, 56.5, 14.5, 6, 0, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = side(17, 43); g.beginPath(); g.moveTo(17.5, 56); g.bezierCurveTo(24, 48, 24.500, 40, 25, 31); g.lineTo(35, 31); g.bezierCurveTo(35.500, 40, 36, 48, 42.500, 56); g.quadraticCurveTo(30, 62, 17.500, 56); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(30, 31, 9, 3.6, 0, 0, TAU); g.fill(); g.stroke();
    const b = g.createRadialGradient(25, 14, 1, 30, 19, 13); b.addColorStop(0, '#fff'); b.addColorStop(.22, C.l); b.addColorStop(.6, C.c); b.addColorStop(1, C.d); g.fillStyle = b; g.beginPath(); g.arc(30, 19, 11.5, 0, TAU); g.fill(); g.stroke();
  };
  let boards = {}, pawns = null, scale = 0;
  const ready = k => { if (scale === k) return; scale = k; boards = {}; pawns = COLOR.map(C => sheet(k * 1.3, 60, 74, g => pawn(g, C))); };
  const board = (ctx, kind, view, k) => { ready(k); const id = kind + (kind === 'snake' ? '' : view); boards[id] ||= sheet(k, W, W, g => kind === 'snake' ? snakeBoard(g) : ludoBoard(g, view)); ctx.save(); ctx.beginPath(); ctx.moveTo(8, 0); ctx.arcTo(W, 0, W, W, 8); ctx.arcTo(W, W, 0, W, 8); ctx.arcTo(0, W, 0, 0, 8); ctx.arcTo(0, 0, W, 0, 8); ctx.closePath(); ctx.clip(); ctx.drawImage(boards[id], 0, 0, W, W); ctx.restore(); };
  const piece = (ctx, seat, x, y, size = 1, lift = 0) => { ctx.fillStyle = '#0004'; ctx.beginPath(); ctx.ellipse(x + 3 * size, y + 7 * size, 16 * size * (1 - lift / 120), 7 * size * (1 - lift / 120), 0, 0, TAU); ctx.fill(); ctx.drawImage(pawns[seat], x - 30 * size, y - lift + 9 * size - 65 * size, 60 * size, 74 * size); };
  return { W, COLOR, ludoSpot, snakeSpot, slide: paths, board, piece, spin };
})();
