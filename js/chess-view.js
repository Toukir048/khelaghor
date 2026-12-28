// Draws the wooden chess board and its pieces. The pieces are pictures of 3D models of our own (tools/chess). Board units: a square is 80.
const ChessView = (() => {
  const S = 80, L = 12, T = 40, W = S * 8 + L * 2, H = S * 8 + T + L, k = .37, FOOT = .65, sheet = new Image(); let art = null, plain = null, key = '';
  const load = async () => { if (!sheet.src) sheet.src = 'img/chess.webp?v=1'; await sheet.decode(); };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
  // where a square lies when that side sits at the bottom, and back
  const at = (s, view) => { const f = s & 7, r = s >> 4; return [L + (view ? 7 - f : f) * S, T + (view ? r : 7 - r) * S]; };
  const square = (x, y, view) => { const c = Math.floor((x - L) / S), r = Math.floor((y - T) / S); return c < 0 || r < 0 || c > 7 || r > 7 ? -1 : (view ? r : 7 - r) * 16 + (view ? 7 - c : c); };
  // every piece once, at the size of the screen, with a fine edge that keeps it apart from a square of its own colour
  const cut = K => { art = Array.from({ length: 12 }, (_, n) => { const p = 6, c = canvas((160 * k + p * 2) * K, (320 * k + p * 2) * K), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.shadowColor = n < 6 ? '#3a1e0cd9' : '#ffe9c473'; g.shadowBlur = 1.8 * K; const d = () => g.drawImage(sheet, n % 6 * 160, n < 6 ? 0 : 320, 160, 320, p * K, p * K, 160 * k * K, 320 * k * K); d(); if (n < 6) d(); g.shadowBlur = 0; d(); return { c, p }; }); };
  const grain = (g, x, y, w, h, base, dark, seed, along) => {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = base; g.fillRect(x, y, w, h); let r = seed * 9301 + 49297; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280; g.strokeStyle = dark;
    const N = along ? 9 : 15; for (let i = 0; i < N; i++) { g.globalAlpha = .05 + rnd() * .13; g.lineWidth = .6 + rnd() * 2.4; const o = rnd(), b = (rnd() - .5) * 9, q = rnd() * 3; g.beginPath(); if (along) { const yy = y + o * h; g.moveTo(x, yy); g.bezierCurveTo(x + w * .3, yy + b * .3, x + w * .6, yy - b * .3, x + w, yy + q * .3); } else { const xx = x + o * w; g.moveTo(xx, y); g.bezierCurveTo(xx + b, y + h * .3, xx - b, y + h * .65, xx + q, y + h); } g.stroke(); }
    g.globalAlpha = .09; g.fillStyle = rnd() > .5 ? '#fff' : '#000'; g.fillRect(x, y, w, h); g.restore();
  };
  const table = (K, view) => {
    plain = canvas(W * K, H * K); const g = plain.getContext('2d'); g.scale(K, K); grain(g, 0, 0, W, H, '#4a2815', '#1c0b04', 3, true); const f = g.createLinearGradient(0, 0, 0, T); f.addColorStop(0, '#0006'); f.addColorStop(1, '#0000'); g.fillStyle = f; g.fillRect(0, 0, W, T);
    g.fillStyle = '#d9a85a'; g.fillRect(L - 2.5, T - 2.5, S * 8 + 5, S * 8 + 5);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const light = (r + c) % 2 === 0, x = L + c * S, y = T + r * S; grain(g, x, y, S, S, light ? '#efd9b2' : '#a4693f', light ? '#a8743c' : '#4a220d', r * 8 + c + 1); g.font = '700 15px "Chakra Petch",system-ui,sans-serif'; g.fillStyle = light ? '#8a5630' : '#f3dfbc'; if (!c) { g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(view ? r + 1 : 8 - r, x + 4, y + 4); } if (r === 7) { g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.fillText('abcdefgh'[view ? 7 - c : c], x + S - 4, y + S - 5); } }
  };
  const board = (g, K, view) => { const q = K + '|' + view; if (key !== q) { key = q; if (!art || art.K !== K) { cut(K); art.K = K; } table(K, view); } g.drawImage(plain, 0, 0, W, H); };
  // a piece with its foot in the middle of a square whose corner is x, y
  const piece = (g, p, x, y, { lift = 0, size = 1, alpha = 1 } = {}) => {
    const a = art[(p & 7) - 1 + (p > 8 ? 6 : 0)], w = 160 * k, cx = x + S / 2, cy = y + S * FOOT, r = [0, 21, 25, 23, 24, 26, 26][p & 7] * size; g.globalAlpha = alpha * (lift ? .22 : .34); g.fillStyle = '#1a0a02'; g.beginPath(); g.ellipse(cx + 5 + lift * .25, cy + 4 + lift * .1, r * 1.1, r * .55, .12, 0, 7); g.fill(); g.globalAlpha = alpha; const q = a.p; g.drawImage(a.c, cx - (w / 2 + q) * size, cy - lift - (262 * k + q) * size, (w + q * 2) * size, (320 * k + q * 2) * size); g.globalAlpha = 1;
  };
  const tint = (g, s, view, c) => { const [x, y] = at(s, view); g.fillStyle = c; g.fillRect(x, y, S, S); };
  const dot = (g, s, view, ring) => { const [x, y] = at(s, view); g.fillStyle = g.strokeStyle = '#1d6b4fbf'; g.beginPath(); if (ring) { g.lineWidth = 6; g.arc(x + S / 2, y + S / 2, S / 2 - 5, 0, 7); g.stroke(); } else { g.arc(x + S / 2, y + S / 2, 12, 0, 7); g.fill(); } };
  const glow = (g, s, view) => { const [x, y] = at(s, view), f = g.createRadialGradient(x + S / 2, y + S / 2, 6, x + S / 2, y + S / 2, S * .62); f.addColorStop(0, '#ff2b1af0'); f.addColorStop(.55, '#ff2b1a99'); f.addColorStop(1, '#ff2b1a00'); g.fillStyle = f; g.fillRect(x, y, S, S); };
  const frame = (g, s, view) => { const [x, y] = at(s, view); g.strokeStyle = '#1668c7'; g.lineWidth = 5; g.strokeRect(x + 3, y + 3, S - 6, S - 6); };
  return { S, W, H, load, at, square, board, piece, tint, dot, glow, frame };
})();
