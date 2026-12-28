// The rules of chess and a computer player. Squares are 0x88: rank * 16 + file, a1 = 0. Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king; black adds 8.
const ChessCore = () => {
  const N = [31, 33, 14, 18, -31, -33, -14, -18], K = [1, -1, 16, -16, 15, 17, -15, -17], B = [15, 17, -15, -17], R = [1, -1, 16, -16], RAYS = { 3: B, 4: R, 5: K };
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', LET = '.pnbrqk', name = s => 'abcdefgh'[s & 7] + ((s >> 4) + 1), square = t => t.charCodeAt(0) - 97 + (t.charCodeAt(1) - 49) * 16;
  // a repeatable stream of random numbers for the position keys
  let seed = 0x9e3779b9; const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
  const ZA = Int32Array.from({ length: 16 * 128 }, rnd), ZB = Int32Array.from({ length: 16 * 128 }, rnd), CA = Int32Array.from({ length: 16 }, rnd), CB = Int32Array.from({ length: 16 }, rnd), EA = Int32Array.from({ length: 128 }, rnd), EB = Int32Array.from({ length: 128 }, rnd), TA = rnd(), TB = rnd();
  const KEEP = new Uint8Array(128).fill(15); KEEP[0] = 13; KEEP[7] = 14; KEEP[4] = 12; KEEP[112] = 7; KEEP[119] = 11; KEEP[116] = 3;     // castling: 1 K, 2 Q, 4 k, 8 q

  /* ---- worth of a piece on a square, for the middle of the game and for the end ---- */
  const VAL = [0, 100, 320, 332, 505, 960, 0], END = [0, 118, 300, 325, 530, 970, 0], MID = Array.from({ length: 16 }, () => new Int16Array(128)), LAST = Array.from({ length: 16 }, () => new Int16Array(128));
  for (let s = 0; s < 128; s++) if (!(s & 136)) {
    const f = s & 7, r = s >> 4, cf = 3.5 - Math.abs(f - 3.5), cr = 3.5 - Math.abs(r - 3.5), c = cf + cr, m = [0, 0, 0, 0, 0, 0, 0], e = [0, 0, 0, 0, 0, 0, 0];
    m[1] = r === 0 || r === 7 ? 0 : [0, 4, 4, 10, 22, 45, 90][r] * (cf > 1.6 ? 1 : .45) + (r === 1 && cf > 2.6 ? -22 : 0) + (r === 3 && cf > 2.6 ? 16 : 0) + (r === 2 && cf > 2.6 ? 6 : 0) - (f === 2 && r === 2 ? 4 : 0); e[1] = r === 0 || r === 7 ? 0 : [0, 0, 6, 18, 38, 75, 130][r];
    m[2] = c * 11 - 42 + (r >= 3 && r <= 5 && cf > 1 ? 10 : 0) - (r === 0 ? 12 : 0); e[2] = c * 9 - 34; m[3] = c * 5 - 16 - (r === 0 ? 12 : 0) + (r === 1 && (f === 1 || f === 6) ? 14 : 0); e[3] = c * 4 - 12;
    m[4] = (r === 6 ? 20 : 0) + (r === 0 ? cf * 4 : 0) - (r > 0 && r < 6 && cf < 1 ? 6 : 0); e[4] = r === 6 ? 12 : 0; m[5] = c * 2 - 8 - (r > 1 && r < 4 ? 4 : 0); e[5] = c * 7 - 22; m[6] = (r === 0 ? [22, 38, 20, -14, 0, -10, 40, 24][f] : r === 1 ? (cf < 2 ? 2 : -22) : -40 - r * 8); e[6] = c * 12 - 44;
    for (let p = 1; p < 7; p++) { MID[p][s] = MID[p + 8][s ^ 112] = Math.round(m[p] + VAL[p]); LAST[p][s] = LAST[p + 8][s ^ 112] = Math.round(e[p] + END[p]); }
  }
  const PHASE = [0, 0, 1, 1, 2, 4, 0];

  class Game {
    constructor(fen = START) {
      this.b = new Uint8Array(128); this.king = [4, 116]; this.log = []; this.keys = []; const [a, w, c, e, h, n] = fen.split(' '); let r = 7, f = 0;
      for (const x of a) if (x === '/') { r--; f = 0; } else if (x >= '1' && x <= '8') f += +x; else { const p = LET.indexOf(x.toLowerCase()), k = p + (x === x.toLowerCase() ? 8 : 0), s = r * 16 + f++; this.b[s] = k; if (p === 6) this.king[k >> 3] = s; }
      this.t = w === 'b' ? 1 : 0; this.c = (c.includes('K') ? 1 : 0) | (c.includes('Q') ? 2 : 0) | (c.includes('k') ? 4 : 0) | (c.includes('q') ? 8 : 0); this.e = e && e !== '-' ? square(e) : -1; this.h = +h || 0; this.n = +n || 1;
      this.ka = this.kb = 0; for (let s = 0; s < 128; s++) if (this.b[s]) { this.ka ^= ZA[this.b[s] * 128 + s]; this.kb ^= ZB[this.b[s] * 128 + s]; } this.ka ^= CA[this.c]; this.kb ^= CB[this.c]; if (this.t) { this.ka ^= TA; this.kb ^= TB; } if (this.e >= 0) { this.ka ^= EA[this.e]; this.kb ^= EB[this.e]; }
    }
    hit(s, by) {                                             // is this square attacked by that side?
      const b = this.b, o = by << 3, p = by ? 16 : -16; let q; q = s + p - 1; if (!(q & 136) && b[q] === (o | 1)) return true; q = s + p + 1; if (!(q & 136) && b[q] === (o | 1)) return true;
      for (let i = 0; i < 8; i++) { q = s + N[i]; if (!(q & 136) && b[q] === (o | 2)) return true; }
      for (let i = 0; i < 8; i++) { const d = K[i], w = i < 4 ? 4 : 3; q = s + d; if (!(q & 136) && b[q] === (o | 6)) return true; while (!(q & 136)) { const x = b[q]; if (x) { if (x === (o | w) || x === (o | 5)) return true; break; } q += d; } } return false;
    }
    check(t = this.t) { return this.hit(this.king[t], t ^ 1); }
    // a move: from, to, what a pawn becomes, and 1 en passant, 2 castling, 4 two squares
    moves(takes, out = []) {
      const b = this.b, t = this.t, o = t << 3, add = (f, to, p, g) => out.push(f | to << 7 | p << 14 | g << 17);
      for (let s = 0; s < 120; s++) {
        if (s & 136) { s += 7; continue; } const x = b[s]; if (!x || x >> 3 !== t) continue; const p = x & 7;
        if (p === 1) {
          const d = t ? -16 : 16, last = t ? 0 : 7, u = s + d, put = (to, g) => { if (to >> 4 === last) { add(s, to, 5, g); if (!takes || b[to]) { add(s, to, 2, g); add(s, to, 4, g); add(s, to, 3, g); } } else add(s, to, 0, g); };
          if (!b[u] && (!takes || u >> 4 === last)) { put(u, 0); if (!takes && s >> 4 === (t ? 6 : 1) && !b[u + d]) add(s, u + d, 0, 4); }
          for (const w of [u - 1, u + 1]) if (!(w & 136)) { if (b[w] && b[w] >> 3 !== t) put(w, 0); else if (w === this.e) add(s, w, 0, 1); }
        } else if (p === 2 || p === 6) {
          const D = p === 2 ? N : K; for (let i = 0; i < 8; i++) { const q = s + D[i]; if (q & 136) continue; const y = b[q]; if (y ? y >> 3 !== t : !takes) add(s, q, 0, 0); }
          if (p === 6 && !takes && s === (t ? 116 : 4) && this.c >> t * 2 & 3 && !this.hit(s, t ^ 1)) { if (this.c >> t * 2 & 1 && !b[s + 1] && !b[s + 2] && b[s + 3] === (o | 4) && !this.hit(s + 1, t ^ 1)) add(s, s + 2, 0, 2); if (this.c >> t * 2 & 2 && !b[s - 1] && !b[s - 2] && !b[s - 3] && b[s - 4] === (o | 4) && !this.hit(s - 1, t ^ 1)) add(s, s - 2, 0, 2); }
        } else for (const d of RAYS[p]) { let q = s + d; while (!(q & 136)) { const y = b[q]; if (y) { if (y >> 3 !== t) add(s, q, 0, 0); break; } if (!takes) add(s, q, 0, 0); q += d; } }
      } return out;
    }
    flip(p, s) { this.ka ^= ZA[p * 128 + s]; this.kb ^= ZB[p * 128 + s]; }
    make(m) {                                                // false (and nothing changed) when it leaves the own king in check
      const b = this.b, f = m & 127, to = m >> 7 & 127, pr = m >> 14 & 7, g = m >> 17, t = this.t, x = b[f], at = g === 1 ? to + (t ? 16 : -16) : to, y = b[at];
      this.log.push(m, y, this.c, this.e, this.h, this.ka, this.kb); if (y) { this.flip(y, at); b[at] = 0; } b[f] = 0; this.flip(x, f); const z = pr ? t << 3 | pr : x; b[to] = z; this.flip(z, to); if ((x & 7) === 6) this.king[t] = to;
      if (g === 2) { const [a, c] = to > f ? [f + 3, f + 1] : [f - 4, f - 1], r = b[a]; b[a] = 0; b[c] = r; this.flip(r, a); this.flip(r, c); }
      if (this.e >= 0) { this.ka ^= EA[this.e]; this.kb ^= EB[this.e]; } this.e = -1; const nc = this.c & KEEP[f] & KEEP[to]; if (nc !== this.c) { this.ka ^= CA[this.c] ^ CA[nc]; this.kb ^= CB[this.c] ^ CB[nc]; this.c = nc; }
      if (g === 4) { const e = to + (t ? 16 : -16), o = (t ^ 1) << 3 | 1; if (!(to + 1 & 136) && b[to + 1] === o || !(to - 1 & 136) && b[to - 1] === o) { this.e = e; this.ka ^= EA[e]; this.kb ^= EB[e]; } }
      this.h = y || (x & 7) === 1 ? 0 : this.h + 1; this.t ^= 1; this.n += t; this.ka ^= TA; this.kb ^= TB; if (this.hit(this.king[t], t ^ 1)) { this.undo(); return false; } return true;
    }
    undo() {
      const l = this.log, kb = l.pop(), ka = l.pop(), h = l.pop(), e = l.pop(), c = l.pop(), y = l.pop(), m = l.pop(), b = this.b; this.t ^= 1; const t = this.t, f = m & 127, to = m >> 7 & 127, g = m >> 17, x = m >> 14 & 7 ? t << 3 | 1 : b[to]; this.n -= t; b[to] = 0; b[f] = x; if (y) b[g === 1 ? to + (t ? 16 : -16) : to] = y; if ((x & 7) === 6) this.king[t] = f;
      if (g === 2) { if (to > f) { b[f + 3] = b[f + 1]; b[f + 1] = 0; } else { b[f - 4] = b[f - 1]; b[f - 1] = 0; } } this.c = c; this.e = e; this.h = h; this.ka = ka; this.kb = kb; return m;
    }
    legal() { return this.moves(false).filter(m => this.make(m) ? (this.undo(), true) : false); }
    get length() { return this.log.length / 7; }
    seen() { let n = 1; for (let i = this.log.length - 7, k = 0; i >= 0 && k < this.h; i -= 7, k++) if (this.log[i + 5] === this.ka && this.log[i + 6] === this.kb) n++; return n; }     // how many times this position has been on the board
    thin(side) {                                             // too few pieces for a mate: for both, or for one side
      let minor = 0, dark = 0, light = 0; for (let s = 0; s < 120; s++) { if (s & 136) { s += 7; continue; } const p = this.b[s]; if (!p || (p & 7) === 6 || side !== undefined && p >> 3 !== side) continue; if ((p & 7) !== 2 && (p & 7) !== 3) return false; minor++; if ((p & 7) === 3) (s >> 4) + s & 1 ? light++ : dark++; }
      return minor < 2 || side === undefined && minor === light || side === undefined && minor === dark;
    }
    state() { if (!this.legal().length) return this.check() ? 'mate' : 'stale'; if (this.thin()) return 'thin'; if (this.h >= 100) return 'fifty'; if (this.seen() >= 3) return 'three'; return ''; }
    uci(m) { return name(m & 127) + name(m >> 7 & 127) + (m >> 14 & 7 ? LET[m >> 14 & 7] : ''); }
    find(u) { return this.legal().find(m => this.uci(m) === u); }
    play(u) { const m = typeof u === 'string' && u.length < 6 ? this.find(u) : undefined; return m !== undefined && this.make(m) ? m : 0; }
    san(m) {                                                 // the usual way to write the move, before it is made
      const f = m & 127, to = m >> 7 & 127, p = this.b[f] & 7, takes = this.b[to] || m >> 17 === 1; let t = '';
      if (m >> 17 === 2) t = to > f ? 'O-O' : 'O-O-O'; else { if (p === 1) t = takes ? name(f)[0] : ''; else { t = LET[p].toUpperCase(); const o = this.legal().filter(q => q !== m && (q >> 7 & 127) === to && (q & 127) !== f && this.b[q & 127] === this.b[f]); if (o.length) t += o.every(q => (q & 7) !== (f & 7)) ? name(f)[0] : o.every(q => (q & 127) >> 4 !== f >> 4) ? name(f)[1] : name(f); } t += (takes ? 'x' : '') + name(to) + (m >> 14 & 7 ? '=' + LET[m >> 14 & 7].toUpperCase() : ''); }
      if (this.make(m)) { if (this.check()) t += this.legal().length ? '+' : '#'; this.undo(); } return t;
    }
  }

  /* ---- the computer player ---- */
  const MATE = 30000, SIZE = 1 << 17, tKey = new Int32Array(SIZE), tMove = new Int32Array(SIZE), tVal = new Int16Array(SIZE), tInfo = new Int16Array(SIZE), hist = new Int32Array(16 * 128), killer = new Int32Array(256);
  const pf = [new Int8Array(10), new Int8Array(10)], top = [new Int8Array(10), new Int8Array(10)];
  const judge = g => {                                       // from the side to move
    const b = g.b; let mid = 0, end = 0, ph = 0, bw = 0, bb = 0; pf[0].fill(0); pf[1].fill(0); top[0].fill(-1); top[1].fill(8);
    for (let s = 0; s < 120; s++) { if (s & 136) { s += 7; continue; } const x = b[s]; if (!x) continue; const p = x & 7; if (x < 8) { mid += MID[x][s]; end += LAST[x][s]; } else { mid -= MID[x][s]; end -= LAST[x][s]; } ph += PHASE[p]; if (p === 3) x < 8 ? bw++ : bb++; if (p === 1) { const c = x >> 3, f = (s & 7) + 1, r = s >> 4; pf[c][f]++; if (c ? r < top[1][f] : r > top[0][f]) top[c][f] = r; } }
    if (bw > 1) { mid += 28; end += 45; } if (bb > 1) { mid -= 28; end -= 45; }
    for (let f = 1; f < 9; f++) for (let c = 0; c < 2; c++) { const n = pf[c][f], k = c ? -1 : 1; if (!n) continue; if (n > 1) { mid -= 12 * k * (n - 1); end -= 22 * k * (n - 1); } if (!pf[c][f - 1] && !pf[c][f + 1]) { mid -= 13 * k; end -= 13 * k; } }
    for (let s = 16; s < 112; s++) {                         // passed pawns, rooks on open files, and moves for the long pieces
      if (s & 136) { s += 7; continue; } const x = b[s]; if (!x) continue; const p = x & 7, c = x >> 3, k = c ? -1 : 1, f = (s & 7) + 1;
      if (p === 1) { let free = true; const d = c ? -16 : 16, o = (c ^ 1) << 3 | 1; for (let q = s + d; free && !(q & 136); q += d) if (b[q] === o || !(q - 1 & 136) && b[q - 1] === o || !(q + 1 & 136) && b[q + 1] === o) free = false; if (free) { const r = c ? 7 - (s >> 4) : s >> 4; mid += k * [0, 4, 6, 14, 28, 55, 85][r]; end += k * [0, 12, 18, 36, 64, 110, 170][r]; } }
    }
    for (let s = 0; s < 120; s++) { if (s & 136) { s += 7; continue; } const x = b[s], p = x & 7; if (p < 3 || p > 4) continue; const c = x >> 3, k = c ? -1 : 1, f = (s & 7) + 1, D = RAYS[p]; let n = 0; for (let i = 0; i < 4; i++) { let q = s + D[i]; while (!(q & 136)) { n++; if (b[q]) break; q += D[i]; } } mid += k * (n - 6) * (p === 3 ? 4 : 2); end += k * (n - 6) * 4; if (p === 4 && !pf[c][f]) { mid += k * (pf[c ^ 1][f] ? 11 : 24); end += k * 8; } }
    for (let c = 0; c < 2; c++) { const s = g.king[c], k = c ? -1 : 1, f = (s & 7) + 1, r = c ? 7 - (s >> 4) : s >> 4; if (r < 2 && f !== 4 && f !== 5) for (let i = Math.max(1, f - 1); i <= Math.min(8, f + 1); i++) if (!pf[c][i]) mid -= 20 * k; else { const q = (c ? 6 : 1) * 16 + i - 1; if (b[q] !== (c << 3 | 1) && b[q + (c ? -16 : 16)] !== (c << 3 | 1)) mid -= 9 * k; } }
    ph = Math.min(24, ph); let v = Math.round((mid * ph + end * (24 - ph)) / 24); if (ph <= 6 && Math.abs(end) > 350) { const w = end > 0 ? 0 : 1, l = g.king[w ^ 1], a = g.king[w], far = Math.max(Math.abs((l & 7) - 3.5), Math.abs((l >> 4) - 3.5)) * 14 - Math.max(Math.abs((l & 7) - (a & 7)), Math.abs((l >> 4) - (a >> 4))) * 7; v += w ? -far : far; }
    return (g.t ? -v : v) + 10;
  };
  let stop = 0, nodes = 0; class Late extends Error {}
  const order = (g, l, best, ply) => { const b = g.b, w = l.map(m => { if (m === best) return 1e9; const y = b[m >> 7 & 127] & 7, p = m >> 14 & 7; if (y || p || m >> 17 === 1) return 1e8 + (y || 1) * 1000 + p * 900 - (b[m & 127] & 7); if (m === killer[ply * 2]) return 9e7; if (m === killer[ply * 2 + 1]) return 8e7; return hist[b[m & 127] * 128 + (m >> 7 & 127)]; }); return w; };
  const next = (l, w, i) => { let k = i; for (let j = i + 1; j < l.length; j++) if (w[j] > w[k]) k = j; if (k !== i) { let q = l[i]; l[i] = l[k]; l[k] = q; q = w[i]; w[i] = w[k]; w[k] = q; } return l[i]; };
  const calm = (g, a, z, ply) => {                           // only captures, until nothing hangs
    if (!(++nodes & 1023) && Date.now() > stop) throw new Late(); const c = ply < 60 && g.check(); let base = 0; if (!c) { base = judge(g); if (base >= z) return base; if (base > a) a = base; } const l = g.moves(!c), w = order(g, l, 0, 0); let any = false;
    for (let i = 0; i < l.length; i++) { const m = next(l, w, i); if (!c && !(m >> 14 & 7) && base + VAL[g.b[m >> 7 & 127] & 7 || 1] + 180 < a) continue; if (!g.make(m)) continue; any = true; let v; try { v = -calm(g, -z, -a, ply + 1); } finally { g.undo(); } if (v > a) { a = v; if (v >= z) return v; } } return c && !any ? ply - MATE : a;
  };
  const search = (g, d, a, z, ply, nul) => {
    if (!(++nodes & 1023) && Date.now() > stop) throw new Late(); if (ply && (g.h >= 100 || g.seen() > 1 || g.thin())) return 0; const c = g.check(); if (c) d++; if (d <= 0 || ply > 80) return calm(g, a, z, ply);
    const i0 = g.ka & SIZE - 1; let best = 0; if (tKey[i0] === g.kb) { best = tMove[i0]; const n = tInfo[i0], q = n >> 2; if (ply && q >= d) { let v = tVal[i0]; if (v > MATE - 500) v -= ply; else if (v < 500 - MATE) v += ply; const k = n & 3; if (k === 1 || k === 2 && v >= z || k === 3 && v <= a) return v; } }
    if (nul && !c && d > 2 && ply && Math.abs(z) < MATE - 500) { let big = false; for (let s = 0; s < 120 && !big; s++) { if (s & 136) { s += 7; continue; } const x = g.b[s]; big = x > 0 && x >> 3 === g.t && (x & 7) > 1 && (x & 7) < 6; } if (big && judge(g) >= z) { const e = g.e, ka = g.ka, kb = g.kb, h = g.h; g.t ^= 1; g.ka ^= TA; g.kb ^= TB; if (e >= 0) { g.ka ^= EA[e]; g.kb ^= EB[e]; g.e = -1; } g.h = 0; let v; try { v = -search(g, d - 3, -z, 1 - z, ply + 1, false); } finally { g.t ^= 1; g.e = e; g.ka = ka; g.kb = kb; g.h = h; } if (v >= z) return z; } }
    const l = g.moves(false), w = order(g, l, best, ply), low = a; let top = -MATE * 2, tm = 0, n = 0;
    for (let i = 0; i < l.length; i++) {
      const m = next(l, w, i), quiet = !g.b[m >> 7 & 127] && !(m >> 14 & 7), piece = g.b[m & 127]; if (!g.make(m)) continue; n++; let v;
      try { if (n === 1) v = -search(g, d - 1, -z, -a, ply + 1, true); else { const cut = d > 2 && n > 4 && quiet && !c ? n > 14 ? 2 : 1 : 0; v = -search(g, d - 1 - cut, -a - 1, -a, ply + 1, true); if (v > a && cut) v = -search(g, d - 1, -a - 1, -a, ply + 1, true); if (v > a && v < z) v = -search(g, d - 1, -z, -a, ply + 1, true); } } finally { g.undo(); }
      if (v > top) { top = v; tm = m; if (v > a) { a = v; if (v >= z) { if (quiet) { if (killer[ply * 2] !== m) { killer[ply * 2 + 1] = killer[ply * 2]; killer[ply * 2] = m; } hist[piece * 128 + (m >> 7 & 127)] += d * d; } break; } } }
    }
    if (!n) return c ? ply - MATE : 0; let v = top; if (v > MATE - 500) v += ply; else if (v < 500 - MATE) v -= ply; tKey[i0] = g.kb; tMove[i0] = tm; tVal[i0] = v; tInfo[i0] = d << 2 | (top >= z ? 2 : top > low ? 1 : 3); return top;
  };
  // level 0 easy, 1 medium, 2 hard
  const LEVEL = [{ depth: 1, ms: 300, slip: 170, miss: .3 }, { depth: 3, ms: 500, slip: 40, miss: .06 }, { depth: 40, ms: 1300, slip: 0, miss: 0 }];
  const think = (moves, level, ms) => {
    const g = new Game(), L = LEVEL[level] || LEVEL[1]; for (const u of moves) if (!g.play(u)) return null; const l = g.legal(); if (!l.length) return null; stop = Date.now() + (ms || L.ms); nodes = 0; hist.fill(0); killer.fill(0); tKey.fill(0); tMove.fill(0); tInfo.fill(0);
    if (g.length < 2 && (level < 2 || Math.random() < .9)) { const o = g.t ? { e2e4: ['e7e5', 'c7c5', 'e7e6', 'c7c6'], d2d4: ['d7d5', 'g8f6'] }[moves[0]] || ['e7e5', 'd7d5', 'g8f6'] : ['e2e4', 'd2d4', 'g1f3', 'c2c4'], u = o[Math.random() * o.length | 0]; if (g.find(u)) return { m: u, v: 0, d: 0 }; }
    if (!L.slip) {                                           // look deeper and deeper until the time is over
      let best = l[0], val = 0, d = 1; try { for (; d <= L.depth; d++) { const v = search(g, d, -MATE * 2, MATE * 2, 0, false); const i = g.ka & SIZE - 1; if (tKey[i] === g.kb && l.includes(tMove[i])) { best = tMove[i]; val = v; } if (Math.abs(v) > MATE - 500 || l.length === 1) break; if (Date.now() - stop + (ms || L.ms) > (ms || L.ms) * .55) break; } } catch (e) { if (!(e instanceof Late)) throw e; } return { m: g.uci(best), v: val, d, nodes };
    }
    if (Math.random() < L.miss && !g.check()) { const q = l.filter(m => { g.make(m); const ok = !g.legal().some(x => { g.make(x); const k = g.check() && !g.legal().length; g.undo(); return k; }); g.undo(); return ok; }), k = q.length ? q : l; return { m: g.uci(k[Math.random() * k.length | 0]), v: 0, d: 0 }; }
    let best = l[0], val = -1e9; try { for (const m of l) { g.make(m); let v; try { v = g.legal().length ? -search(g, L.depth - 1, -MATE * 2, MATE * 2, 1, true) : g.check() ? MATE : 0; } finally { g.undo(); } if (Math.abs(v) < MATE - 500) v += (Math.random() - .5) * 2 * L.slip; if (v > val) { val = v; best = m; } } } catch (e) { if (!(e instanceof Late)) throw e; } return { m: g.uci(best), v: val, d: L.depth, nodes };
  };
  return { Game, think, name, square, START };
};
const Chess = {
  ...ChessCore(), worker: null, n: 0, wait: new Map(),
  // The computer thinks in a worker, so the board never stops moving.
  ask(moves, level) {
    if (Chess.worker === null) try { const url = URL.createObjectURL(new Blob([`const c=(${ChessCore})();onmessage=e=>postMessage({n:e.data.n,r:c.think(e.data.moves,e.data.level)})`], { type: 'text/javascript' })), w = Chess.worker = new Worker(url); w.onmessage = e => { const f = Chess.wait.get(e.data.n); Chess.wait.delete(e.data.n); f?.[0](e.data.r); }; w.onerror = () => { Chess.worker = false; for (const [ok, m, l] of Chess.wait.values()) ok(Chess.think(m, l, 500)); Chess.wait.clear(); }; } catch { Chess.worker = false; }
    return new Promise(ok => { if (!Chess.worker) return setTimeout(() => ok(Chess.think(moves, level, 500)), 30); const n = ++Chess.n; Chess.wait.set(n, [ok, moves, level]); Chess.worker.postMessage({ n, moves, level }); });
  },
  rest() { if (Chess.worker) Chess.worker.terminate(); Chess.worker = null; Chess.wait.clear(); }
};
