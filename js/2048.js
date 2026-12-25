GAMES.push({
  id: 'g2048', name: '2048', tab: '2048', hint: 'Arrow keys or swipe. Equal tiles join together.',
  icon: '<rect x="3" y="3" width="16" height="16" rx="4" fill="#ff9d1c"/><rect x="21" y="3" width="16" height="16" rx="4" fill="#e2352b"/><rect x="3" y="21" width="16" height="16" rx="4" fill="#ffc233"/><rect x="21" y="21" width="16" height="16" rx="4" fill="#1f9d61"/>',
  summary: () => `Best ${Store.get('2048.best', 0)}`,
  mount(root, api) {
    const COL = { 2: '#fff3d9', 4: '#ffe3a1', 8: '#ffc233', 16: '#ff9d1c', 32: '#ff7a3d', 64: '#ff5a4f', 128: '#ff8fb0', 256: '#c9a0ff', 512: '#86c5ff', 1024: '#6fe0c0', 2048: '#8bea6b' };
    const board = document.createElement('div');
    board.className = 'g2048'; board.setAttribute('role', 'img');
    for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) board.insertAdjacentHTML('beforeend', `<i style="--r:${r};--c:${q}"></i>`);
    root.append(board);
    let g, prev = null, ids = 0; const els = new Map();   // g: {t:[{r,c,v}], score, won, over}

    const grid = () => { const m = [[], [], [], []]; for (const t of g.t) m[t.r][t.c] = t; return m; };
    const spawn = () => {
      const m = grid(), free = [];
      for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) if (!m[r][q]) free.push([r, q]);
      if (!free.length) return;
      const [r, q] = free[Math.floor(Math.random() * free.length)];
      g.t.push({ id: ++ids, r, c: q, v: Math.random() < .9 ? 2 : 4 });
    };
    const stuck = () => {
      if (g.t.length < 16) return false;
      const m = grid();
      return !g.t.some(t => m[t.r][t.c + 1]?.v === t.v || m[t.r + 1]?.[t.c]?.v === t.v);
    };
    const save = () => Store.set('2048.board', g);
    const draw = () => {
      const live = new Set(g.t.map(t => t.id));
      for (const [id, el] of els) if (!live.has(id)) { el.remove(); els.delete(id); }
      for (const t of g.t) {
        let el = els.get(t.id);
        if (!el) { el = document.createElement('b'); board.append(el); els.set(t.id, el); }
        el.style.setProperty('--r', t.r); el.style.setProperty('--c', t.c);
        if (el.textContent !== String(t.v)) {
          el.textContent = t.v; el.style.background = COL[t.v] || '#fff';
          el.className = t.v > 999 ? 'long' : ''; void el.offsetWidth; el.classList.add('pop');
        }
      }
      board.setAttribute('aria-label', '2048 board: ' + grid().map(r => [0, 1, 2, 3].map(i => r[i]?.v || 0).join(' ')).join(' / '));
      api.hud([['Score', g.score], ['Best', Store.get('2048.best', 0)], ['Top tile', Math.max(...g.t.map(t => t.v))]]);
      api.options([{ label: 'New game', run: fresh }, { label: 'Undo', off: !prev, run: undo }]);
    };
    const fresh = () => { g = { t: [], score: 0, won: false, over: false }; prev = null; spawn(); spawn(); save(); api.overlay(); api.played(); draw(); };
    const undo = () => { if (!prev) return; g = JSON.parse(prev); prev = null; save(); api.overlay(); draw(); };
    const finish = () => api.overlay('No moves left', `Score ${g.score}`, 'Play again', fresh);
    const move = d => {
      if (g.over || api.covered()) return;
      const before = JSON.stringify(g), m = grid(), out = []; let moved = false, gain = 0;
      const horiz = d === 'left' || d === 'right', rev = d === 'right' || d === 'down';
      for (let a = 0; a < 4; a++) {
        const line = []; for (let b = 0; b < 4; b++) { const t = horiz ? m[a][b] : m[b][a]; if (t) line.push(t); }
        if (rev) line.reverse();
        const done = []; let open = false;                // open: last tile may still merge
        for (const t of line) {
          const last = done[done.length - 1];
          if (open && last.v === t.v) { last.v *= 2; gain += last.v; open = false; moved = true; }
          else { done.push(t); open = true; }
        }
        done.forEach((t, i) => {
          const p = rev ? 3 - i : i, r = horiz ? a : p, q = horiz ? p : a;
          if (t.r !== r || t.c !== q) moved = true;
          t.r = r; t.c = q; out.push(t);
        });
      }
      if (!moved) return;
      prev = before; g.t = out; g.score += gain; spawn();
      if (gain) api.sound('point');
      Store.best('2048.best', g.score);
      const win = !g.won && g.t.some(t => t.v >= 2048); if (win) g.won = true;
      g.over = stuck(); save(); draw();
      if (g.over) { api.sound('lose'); finish(); }
      else if (win) { api.sound('win'); api.overlay('You made 2048!', `Score ${g.score}`, 'Keep going', () => api.overlay()); }
    };

    const saved = Store.get('2048.board', null);
    if (saved && Array.isArray(saved.t) && saved.t.length) { g = saved; ids = Math.max(...g.t.map(t => t.id)); draw(); if (g.over) finish(); }
    else fresh();
    onSwipe(board, move);
    return { key(k) { if (['up', 'down', 'left', 'right'].includes(k)) { move(k); return true; } }, destroy() {} };
  }
});
