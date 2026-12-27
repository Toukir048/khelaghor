// Rules of Ludo and of snakes and ladders. No drawing and no timers here.
const Ludo = (() => {
  const SAFE = [0, 8, 13, 21, 26, 34, 39, 47], HOME = 56, END = 100;                      // stars; steps from start to home
  const LADDERS = { 4: 25, 9: 31, 20: 42, 28: 84, 40: 59, 51: 67, 63: 81, 71: 91 }, SNAKES = { 17: 6, 48: 26, 56: 37, 62: 18, 88: 53, 93: 69, 95: 55, 98: 77 };
  const SEATS = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };
  const at = (seat, pos) => pos < 0 || pos > 50 ? -1 : (pos + 13 * seat) % 52;            // place on the shared track
  // people: [{ id, name, bot }]
  const create = (kind, people, pieces = 4) => ({ kind, p: people.map((q, i) => ({ id: q.id, name: q.name, bot: !!q.bot, seat: SEATS[people.length][i], pos: kind === 'snake' ? [0] : Array(pieces).fill(-1), rank: 0 })), turn: Math.floor(Math.random() * people.length), ph: 'roll', die: 1, sixes: 0, opts: [], again: false, a: 0, ev: null });
  const options = (s, v, i = s.turn) => s.p[i].pos.flatMap((x, t) => (s.kind === 'snake' ? (x > 0 || v === 1) && x + v <= END : x < 0 ? v === 6 : x + v <= HOME) ? [t] : []);
  // Ludo runs on the 6. Snakes and ladders runs on the 1: it brings the piece onto the board, and it always gives another roll.
  const roll = (s, v) => { s.die = v; const snake = s.kind === 'snake'; s.sixes = !snake && v === 6 ? s.sixes + 1 : 0; s.opts = s.sixes > 2 ? [] : options(s, v); s.again = snake ? v === 1 : v === 6 && s.sixes < 3; s.ph = 'move'; s.a++; s.ev = { k: 'roll', v, i: s.turn }; };
  // Which rival pieces are sent back by a piece landing on pos. Two pieces of one colour together are safe.
  const cuts = (s, i, pos) => { const g = at(s.p[i].seat, pos); if (s.kind === 'snake' || g < 0 || SAFE.includes(g)) return []; return s.p.flatMap((q, j) => { if (j === i) return []; const here = q.pos.flatMap((x, t) => at(q.seat, x) === g ? [t] : []); return here.length === 1 ? [[j, here[0], q.pos[here[0]]]] : []; }); };
  const pick = (s, t) => {
    const p = s.p[s.turn], from = p.pos[t]; let to = from < 0 ? 0 : from + s.die, jump = 0; const cut = cuts(s, s.turn, to);
    p.pos[t] = to; if (s.kind === 'snake' && (LADDERS[to] || SNAKES[to])) p.pos[t] = jump = LADDERS[to] || SNAKES[to];
    for (const [j, u] of cut) s.p[j].pos[u] = -1; if (cut.length || s.kind !== 'snake' && to === HOME) { s.again = true; s.sixes = 0; }
    if (p.pos.every(x => x === (s.kind === 'snake' ? END : HOME))) { p.rank = 1 + s.p.filter(q => q.rank).length; s.again = false; }
    s.opts = []; s.ph = 'busy'; s.a++; s.ev = { k: 'move', i: s.turn, t, from, to, cut, jump };
  };
  const over = s => { const left = s.p.filter(q => !q.rank); return left.length < 2 || !s.p.some(q => !q.bot && !q.rank); };
  const settle = s => {                                     // after a move, or a roll with nothing to move
    s.a++; s.ev = null; s.opts = [];
    if (over(s)) { const sum = q => q.pos.reduce((n, x) => n + x, 0); for (const q of s.p.filter(q => !q.rank).sort((a, b) => sum(b) - sum(a))) q.rank = 1 + s.p.filter(r => r.rank).length; s.ph = 'over'; return; }
    if (!s.again) { s.sixes = 0; do s.turn = (s.turn + 1) % s.p.length; while (s.p[s.turn].rank); } s.again = false; s.ph = 'roll';
  };
  // Computer player: cut, get home, come out, reach a star, and stay away from rivals behind.
  const risk = (s, i, pos) => { const g = at(s.p[i].seat, pos); if (g < 0 || SAFE.includes(g)) return 0; let n = 0; s.p.forEach((q, j) => { if (j !== i) for (const x of q.pos) { const h = at(q.seat, x); if (h < 0) { if (x < 0 && (g - 13 * q.seat + 52) % 52 < 7) n += .3; } else { const d = (g - h + 52) % 52; if (d > 0 && d < 7 && x + d < 51) n++; } } }); return n; };
  const choose = s => {
    const i = s.turn, p = s.p[i]; let best = s.opts[0], top = -1e9;
    for (const t of s.opts) { const from = p.pos[t], to = from < 0 ? 0 : from + s.die, g = at(p.seat, to); let v = to * .12 + Math.random() * 2; for (const c of cuts(s, i, to)) v += 45 + c[2]; if (to === HOME) v += 38; if (from < 0) v += 26; if (to > 50 && from < 51) v += 18; if (SAFE.includes(g)) v += 12; if (p.pos.some((x, u) => u !== t && x === to && x < 51)) v += 9; v += (risk(s, i, from) - risk(s, i, to)) * (6 + from * .35); if (v > top) { top = v; best = t; } } return best;
  };
  return { SAFE, HOME, END, LADDERS, SNAKES, at, create, options, roll, pick, settle, choose };
})();
