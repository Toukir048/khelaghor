GAMES.push({
  id: 'memory', name: 'Memory Match', tab: 'Memory', hint: 'Turn two cards. Find every pair in few moves.',
  icon: '<rect x="4" y="8" width="18" height="25" rx="4" fill="#e2352b" transform="rotate(-10 13 20)"/><rect x="17" y="7" width="19" height="26" rx="4" fill="#ffc233"/><circle cx="26.5" cy="20" r="5.5" fill="#14284a"/>',
  summary: () => { const b = Store.get('memory.best.16', null); return b ? `Best ${b} moves` : 'No best yet'; },
  mount(root, api) {
    const PICS = [
      ['Mango', '<path d="M52 20c26 4 34 30 22 48S34 92 22 74s-2-58 30-54z" fill="#ff9d1c"/><path d="M52 20c4-12 16-14 26-12-2 12-14 16-26 12z" fill="#1f9d61"/>'],
      ['Fish', '<path d="M10 50c16-26 42-26 58 0-16 26-42 26-58 0z" fill="#2c7be0"/><path d="M64 50l26-20v40z" fill="#1c5cb0"/><circle cx="28" cy="45" r="5" fill="#fff"/>'],
      ['Kite', '<path d="M50 8l28 32-28 36-28-36z" fill="#e2352b"/><path d="M50 8v68M22 40h56" stroke="#ffc233" stroke-width="4"/><path d="M50 76q14 8 0 18" stroke="#14284a" stroke-width="4" fill="none"/>'],
      ['Boat', '<path d="M10 62h80c-6 18-16 24-24 24H34c-8 0-18-6-24-24z" fill="#7a3b1d"/><path d="M48 12v46H18z" fill="#e2352b"/><path d="M54 20v38h26z" fill="#ff9d1c"/>'],
      ['Moon', '<path d="M62 12a40 40 0 1 0 26 56A34 34 0 0 1 62 12z" fill="#6a4bc4"/>'],
      ['Flower', '<g fill="#ff6fa3"><circle cx="50" cy="26" r="17"/><circle cx="74" cy="44" r="17"/><circle cx="65" cy="72" r="17"/><circle cx="35" cy="72" r="17"/><circle cx="26" cy="44" r="17"/></g><circle cx="50" cy="52" r="14" fill="#14284a"/>'],
      ['Umbrella', '<path d="M8 52a42 40 0 0 1 84 0z" fill="#12a3a3"/><path d="M50 50v30a9 9 0 0 1-18 0" stroke="#14284a" stroke-width="7" fill="none" stroke-linecap="round"/>'],
      ['Star', '<path d="M50 8l13 28 30 4-22 21 6 31-27-15-27 15 6-31L7 40l30-4z" fill="#d99000"/>'],
      ['Leaf', '<path d="M16 86C8 40 40 10 88 12c2 48-28 80-72 74z" fill="#1f9d61"/><path d="M16 86L66 34" stroke="#fff3d9" stroke-width="5"/>'],
      ['Drum', '<path d="M16 32v38c0 20 68 20 68 0V32z" fill="#c92a24"/><ellipse cx="50" cy="32" rx="34" ry="14" fill="#ffe3a1" stroke="#7a3b1d" stroke-width="5"/>']
    ];
    let g, open = [], wait = 0;   // g: {n, cards:[pic], done:[bool], moves}
    const box = document.createElement('div'); box.className = 'mem'; root.append(box);
    const save = () => Store.set('memory.board', g);
    const bestKey = () => 'memory.best.' + g.n;
    const hud = () => api.hud([['Moves', g.moves], ['Best', Store.get(bestKey(), null) ?? '–'], ['Pairs', `${g.done.filter(Boolean).length / 2}/${g.n / 2}`]]);
    const paint = i => {
      const b = box.children[i], up = g.done[i] || open.includes(i), p = PICS[g.cards[i]];
      b.className = g.done[i] ? 'up done' : up ? 'up' : '';
      b.innerHTML = up ? `<svg viewBox="0 0 100 100" aria-hidden="true">${p[1]}</svg>` : '';
      b.setAttribute('aria-label', `Card ${i + 1}: ${up ? p[0] : 'face down'}`);
    };
    const build = () => {
      box.innerHTML = g.cards.map((_, i) => `<button type="button" data-i="${i}"></button>`).join('');
      g.cards.forEach((_, i) => paint(i)); hud();
      api.options([12, 16, 20].map(n => ({ in: 'Cards', label: String(n), on: n === g.n, run: () => fresh(n) })).concat({ label: 'New game', run: () => fresh(g.n) }));
    };
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const fresh = n => {
      clearTimeout(wait); wait = 0; open = [];
      const pics = shuffle(PICS.map((_, i) => i)).slice(0, n / 2);
      g = { n, cards: shuffle([...pics, ...pics]), done: Array(n).fill(false), moves: 0 };
      save(); api.overlay(); api.played(); build();
    };
    const finish = rec => api.overlay(rec ? 'New best!' : 'All matched!', `${g.moves} moves`, 'Play again', () => fresh(g.n));
    const hide = () => { clearTimeout(wait); wait = 0; const o = open; open = []; o.forEach(paint); };
    box.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const i = +b.dataset.i;
      if (wait) hide();                       // a quick tap closes the last wrong pair at once
      if (g.done[i] || open.includes(i)) return;
      open.push(i); paint(i);
      if (open.length < 2) return api.sound('tick');
      g.moves++;
      const [x, y] = open;
      if (g.cards[x] === g.cards[y]) {
        g.done[x] = g.done[y] = true; open = []; paint(x); paint(y); api.sound('point');
        if (g.done.every(Boolean)) { const rec = Store.best(bestKey(), g.moves, true); api.sound('win'); finish(rec); }
      } else wait = setTimeout(hide, 900);
      save(); hud();
    });
    const s = Store.get('memory.board', null);
    if (s && Array.isArray(s.cards) && Array.isArray(s.done) && s.cards.length === s.n) { g = s; build(); if (g.done.every(Boolean)) finish(); }
    else fresh(16);
    return { destroy() { clearTimeout(wait); } };
  }
});
