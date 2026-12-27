GAMES.push({
  id: 'xo', name: 'Tic Tac Toe', tab: 'XO', hint: '',
  icon: '<path d="M5 6l12 12M17 6L5 18" stroke="#e2352b" stroke-width="5.5" stroke-linecap="round"/><circle cx="28" cy="28" r="7" fill="none" stroke="#1f9d61" stroke-width="5.5"/>',
  summary: () => `Won ${Store.get('xo.stats', {}).w || 0}`,
  mount(root, api) {
    const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    const SVG = { X: '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M14 14l72 72M86 14L14 86" stroke="#ff5a4f"/></svg>', O: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="38" stroke="#35b56d"/></svg>' };
    const LEVELS = { Easy: .7, Medium: .25, Hard: 0 };    // chance of a random move
    let level = Store.get('xo.level', 'Medium'), g, timer; if (!(level in LEVELS)) level = 'Medium';
    let duo = Store.get('xo.duo', false);                  // two people on this device
    const at = () => duo ? 'xo.duoBoard' : 'xo.board';   // g: {b, turn, first, over}
    const box = document.createElement('div'); box.className = 'xo';
    box.innerHTML = Array.from({ length: 9 }, (_, i) => `<button type="button" data-i="${i}"></button>`).join(''); root.append(box);
    const line = b => LINES.find(([x, y, z]) => b[x] && b[x] === b[y] && b[x] === b[z]);
    const free = b => b.flatMap((v, i) => v ? [] : [i]);
    const save = () => Store.set(at(), g);
    const search = (b, me, depth) => {
      const w = line(b); if (w) return { s: b[w[0]] === 'O' ? 10 - depth : depth - 10 };
      const f = free(b); if (!f.length) return { s: 0 };
      let best = null;
      for (const i of f) {
        b[i] = me; const s = search(b, me === 'O' ? 'X' : 'O', depth + 1).s; b[i] = '';
        if (!best || (me === 'O' ? s > best.s : s < best.s)) best = { s, i };
      }
      return best;
    };
    const draw = () => {
      const w = line(g.b) || [];
      [...box.children].forEach((b, i) => {
        b.innerHTML = SVG[g.b[i]] || ''; b.className = w.includes(i) ? 'win' : '';
        b.setAttribute('aria-label', `Row ${Math.floor(i / 3) + 1} column ${i % 3 + 1}: ${g.b[i] || 'empty'}`);
      });
      const s = Store.get(duo ? 'xo.duoStats' : 'xo.stats', {});
      api.hud(duo ? [['X won', s.w || 0], ['Draw', s.d || 0], ['O won', s.l || 0]] : [['Won', s.w || 0], ['Draw', s.d || 0], ['Lost', s.l || 0]]);
      api.hint(duo ? g.over ? 'Round over' : `${g.turn} to play. Pass the phone after each move.` : 'You are X. On Hard the computer never loses.');
      const modes = [['1', false], ['2', true]].map(([label, d]) => ({ in: 'Players', label, on: duo === d, run() { if (duo === d) return; clearTimeout(timer); duo = d; Store.set('xo.duo', d); resume(); } }));
      if (duo) return api.options([...modes, { label: 'New round', run: again }]);
      api.options([...modes, ...Object.keys(LEVELS).map(l => ({ in: 'Computer', label: l, on: l === level, run() { level = l; Store.set('xo.level', l); fresh(g.first); } }))]);
    };
    const fresh = first => {
      clearTimeout(timer); g = { b: Array(9).fill(''), first, turn: first, over: false };
      save(); api.overlay(); api.played(); draw(); if (first === 'O' && !duo) think();
    };
    const again = () => fresh(g.first === 'X' ? 'O' : 'X');
    const ended = () => { const w = line(g.b); return !w ? 'd' : g.b[w[0]] === 'X' ? 'w' : 'l'; };
    const finish = () => { const k = ended(); duo ? api.overlay({ w: 'X wins!', d: 'Draw', l: 'O wins!' }[k], `${g.first === 'X' ? 'O' : 'X'} starts next`, 'Next round', again) : api.overlay({ w: 'You win!', d: 'Draw', l: 'Computer wins' }[k], g.first === 'X' ? 'Computer starts next' : 'You start next', 'Next round', again); };
    const put = i => {
      g.b[i] = g.turn; g.turn = g.turn === 'X' ? 'O' : 'X';
      if (line(g.b) || !free(g.b).length) {
        g.over = true; const k = ended(), key = duo ? 'xo.duoStats' : 'xo.stats', s = { ...Store.get(key, {}) }; s[k] = (s[k] || 0) + 1; Store.set(key, s);
        api.sound({ w: 'win', d: 'tick', l: duo ? 'win' : 'lose' }[k]); save(); draw(); timer = setTimeout(finish, 800); return;
      }
      api.sound('tick'); save(); draw(); if (g.turn === 'O' && !duo) think();
    };
    const think = () => { timer = setTimeout(() => {
      const f = free(g.b);
      put(f.length === 9 || Math.random() < LEVELS[level] ? f[Math.floor(Math.random() * f.length)] : search([...g.b], 'O', 0).i);
    }, 450); };
    box.addEventListener('click', e => {
      const b = e.target.closest('button'); if (b && !g.over && (duo || g.turn === 'X') && !g.b[b.dataset.i]) put(+b.dataset.i);
    });
    const resume = () => {
      const s = Store.get(at(), null); api.overlay();
      if (s && Array.isArray(s.b) && s.b.length === 9) { g = s; draw(); if (g.over) finish(); else if (g.turn === 'O' && !duo) think(); } else fresh('X');
    };
    resume();
    return { destroy() { clearTimeout(timer); } };
  }
});
