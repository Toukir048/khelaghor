// Last Card: the rules, without any drawing. A card is a number: colour * 15 + value for the four colours, 60 for a wild card and 61 for a wild +4.
// Values: 0 to 9, 10 skip, 11 turn round, 12 +2, 13 wild, 14 wild +4. Colour 4 means "any".
const Cards = (() => {
  const color = c => c > 59 ? 4 : c / 15 | 0, value = c => c > 59 ? c - 47 : c % 15, points = c => c > 59 ? 50 : c % 15 > 9 ? 20 : c % 15;
  const NAME = ['Red', 'Yellow', 'Green', 'Blue'], WORD = { 10: 'skip', 11: 'turn round', 12: 'plus 2', 13: 'Wild', 14: 'Wild plus 4' }, title = c => (c > 59 ? '' : NAME[color(c)] + ' ') + (WORD[value(c)] ?? value(c));
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const full = () => { const d = []; for (let c = 0; c < 4; c++) { d.push(c * 15); for (let v = 1; v < 13; v++) d.push(c * 15 + v, c * 15 + v); } for (let i = 0; i < 4; i++) d.push(60, 61); return d; };
  const next = (s, k = 1) => { const n = s.p.length; s.turn = ((s.turn + s.dir * k) % n + n) % n; s.ph = 'play'; s.got = -1; };
  const create = (list, stack = true, more = {}) => {
    const deck = shuffle(full()), s = { p: list.map(q => ({ id: q.id, name: q.name, bot: !!q.bot, hand: deck.splice(0, 7), said: false })), stack: !!stack, turn: Math.floor(Math.random() * list.length), dir: 1, ph: 'play', pend: 0, got: -1, risk: -1, dare: -1, asked: 0, bluff: false, win: -1, a: 0, n: 0, ev: null, team: !!more.team && list.length === 4, easy: !!more.easy, fee: more.fee | 0, prize: more.prize | 0 };
    const at = deck.findIndex(c => value(c) < 10); s.pile = deck.splice(at, 1); s.color = color(s.pile[0]); s.deck = deck; return s;
  };
  const top = s => s.pile[s.pile.length - 1];
  const can = (s, c) => { const v = value(c), t = value(top(s)); if (s.pend) return s.stack && (v === 14 || v === 12 && t === 12); return c > 59 || color(c) === s.color || v === t; };
  const legal = (s, i = s.turn) => s.ph === 'over' || i !== s.turn ? [] : s.ph === 'drawn' ? [s.got] : [...new Set(s.p[i].hand.filter(c => can(s, c)))];
  const take = (s, i, n) => { let k = 0; const p = s.p[i]; for (; k < n; k++) { if (!s.deck.length) { s.deck = shuffle(s.pile.splice(0, s.pile.length - 1)); if (!s.deck.length) break; } p.hand.push(s.deck.pop()); } if (p.hand.length > 1) p.said = false; return k; };
  const done = (s, ev) => { s.ev = ev; s.a++; return true; }, calm = (s, i) => { if (s.risk !== i) s.risk = -1; };
  // A wild +4 on a normal turn can be challenged by the next player. dare: who played it, asked: the colour before it, bluff: that player did hold the colour. Only the referee knows the last one.
  const play = (s, i, c, pick) => {
    if (!legal(s, i).includes(c) || c > 59 && !(pick >= 0 && pick < 4)) return false; const p = s.p[i], v = value(c), two = s.p.length === 2, was = s.color, fresh = !s.pend; p.hand.splice(p.hand.lastIndexOf(c), 1); s.pile.push(c); s.color = c > 59 ? pick : color(c); s.n++; s.risk = p.hand.length === 1 && !p.said ? i : -1;
    if (v === 12) s.pend += 2; if (v === 14) s.pend += 4; if (v === 11) s.dir = -s.dir;
    s.dare = -1; if (v === 14 && fresh && p.hand.length) { s.dare = i; s.asked = was; s.bluff = p.hand.some(x => color(x) === was); }
    if (!p.hand.length) { s.ph = 'over'; s.win = i; s.pend = 0; s.got = -1; } else next(s, v === 10 || v === 11 && two ? 2 : 1); return done(s, { k: 'play', i, c });
  };
  const draw = (s, i) => {
    if (s.ph !== 'play' || i !== s.turn) return false; calm(s, i); s.n++; const due = s.pend, n = take(s, i, due || 1), c = s.p[i].hand[s.p[i].hand.length - 1]; s.pend = 0; s.dare = -1;
    if (!due && n && can(s, c)) { s.ph = 'drawn'; s.got = c; } else next(s); return done(s, { k: 'draw', i, n, due: due > 0 });
  };
  // The challenge. Had the colour: the one who played the +4 takes the cards, and the challenger plays on. Had it not: the challenger takes them and two more.
  const dare = (s, i) => {
    if (s.ph !== 'play' || i !== s.turn || s.dare < 0 || !s.pend) return false; const by = s.dare, ok = s.bluff, n = take(s, ok ? by : i, s.pend + (ok ? 0 : 2)); s.pend = 0; s.dare = s.risk = -1; s.n++; if (!ok) next(s); return done(s, { k: 'dare', i, by, ok, n, c: s.asked });
  };
  const keep = (s, i) => { if (s.ph !== 'drawn' || i !== s.turn) return false; s.n++; next(s); return done(s, { k: 'keep', i }); };
  // "Last card!" can be called with two cards on your own turn, or right after the second last card was played.
  const maySay = (s, i) => s.ph !== 'over' && !s.p[i].said && (s.risk === i || s.turn === i && s.p[i].hand.length === 2 && legal(s, i).length > 0);
  const say = (s, i) => { if (!maySay(s, i)) return false; s.p[i].said = true; if (s.risk === i) s.risk = -1; return done(s, { k: 'say', i }); };
  const snag = (s, i, by) => { if (s.ph === 'over' || s.risk !== i || by === i) return false; s.risk = -1; const n = take(s, i, 2); return done(s, { k: 'snag', i, by, n }); };
  // Two against two: partners sit opposite each other, and one empty hand wins it for both.
  const mates = (s, a, b) => a === b || !!s.team && a % 2 === b % 2;
  // The match clock ran out: the fewest points left in the hand wins (in teams: in both hands).
  const timeUp = s => { if (s.ph === 'over') return false; const n = s.p.map(p => p.hand.reduce((t, c) => t + points(c), 0)); const t = s.team ? n.map((q, i) => (n[i] + n[(i + 2) % 4]) * 1000 + q) : n; s.win = t.indexOf(Math.min(...t)); s.ph = 'over'; s.pend = 0; s.got = s.risk = s.dare = -1; s.n++; return done(s, { k: 'time', i: s.win }); };
  /* the computer */
  const most = (s, i) => { const n = [0, 0, 0, 0]; for (const c of s.p[i].hand) if (c < 60) n[color(c)] += value(c) > 9 ? 1.5 : 1; return n.indexOf(Math.max(...n)); };
  const choose = (s, i = s.turn) => {
    const l = legal(s, i); if (!l.length) return null; if (s.easy && Math.random() < .5) return { c: l[Math.floor(Math.random() * l.length)], color: most(s, i) }; const n = s.p.length, hand = s.p[i].hand, near = s.p[((i + s.dir) % n + n) % n].hand.length < 3, fav = most(s, i);
    const worth = c => { const v = value(c); return c > 59 ? (near && v === 14 ? 9 : hand.length < 3 ? 5 : v === 14 ? -3 : -1) : (v > 9 ? near ? 8 : 3 : 2 + v / 10) + (color(c) === fav ? 2 : 0) + hand.filter(x => value(x) === v).length * .4; };
    const c = l.reduce((a, b) => worth(b) > worth(a) ? b : a); return { c, color: fav };
  };
  // more cards in the other hand make it likelier that the colour was among them
  const doubts = (s, i = s.turn) => s.dare >= 0 && Math.random() < (s.easy ? .2 : Math.min(.65, .12 + s.p[s.dare].hand.length * .07));
  // What one player may see: only the own hand, and how many cards the others hold. When it is over, all hands are shown.
  const view = (s, me) => ({ me, team: !!s.team, prize: s.prize | 0, fee: s.fee | 0, stack: s.stack, turn: s.turn, dir: s.dir, ph: s.ph, pend: s.pend, risk: s.risk, dare: s.dare, asked: s.asked, win: s.win, a: s.a, n: s.n, color: s.color, deck: s.deck.length, pile: s.pile.slice(-3), count: s.pile.length, got: s.turn === me ? s.got : -1, ev: s.ev,
    p: s.p.map((p, i) => ({ id: p.id, name: p.name, bot: p.bot, said: p.said, n: p.hand.length, hand: i === me || s.ph === 'over' ? p.hand.slice() : [] })) });
  return { color, value, points, title, NAME, create, can, legal, play, draw, dare, doubts, mates, keep, maySay, say, snag, timeUp, choose, view, top };
})();
