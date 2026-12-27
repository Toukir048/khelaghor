GAMES.push({
  id: 'snake', name: 'Mango Snake', tab: 'Snake', hint: 'Arrow keys, swipe or the buttons. Space pauses.',
  icon: '<path d="M6 32h20a6 6 0 0 0 0-12H16a6 6 0 0 1 0-12h12" fill="none" stroke="#1f9d61" stroke-width="7" stroke-linecap="round"/><circle cx="30" cy="8" r="6" fill="#1f9d61"/><circle cx="32" cy="7" r="2" fill="#fff"/>',
  summary: () => `Best ${Store.get('snake.best', 0)}`,
  mount(root, api) {
    const N = 20, S = 20, SPEEDS = { Slow: [170, 1], Normal: [115, 2], Fast: [75, 3] };
    const D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const [cv, c] = makeCanvas(root, N * S, N * S, 'Snake board');
    let speed = Store.get('snake.speed', 'Normal'), snake, dir, queue, food, score, state = 'ready', timer;
    if (!SPEEDS[speed]) speed = 'Normal';

    const reset = () => {
      snake = [[8, 10], [7, 10], [6, 10], [5, 10]]; dir = 'right'; queue = []; score = 0; food = [14, 10];
    };
    const placeFood = () => {
      const free = [];
      for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) if (!snake.some(p => p[0] === x && p[1] === y)) free.push([x, y]);
      food = free[Math.floor(Math.random() * free.length)] || null;
    };
    const hud = () => api.hud([['Score', score], ['Best', Store.get('snake.best', 0)], ['Length', snake.length]]);
    const start = () => {
      reset(); state = 'play'; api.overlay(); api.played(); hud(); draw(); run();
    };
    const run = () => { clearInterval(timer); timer = setInterval(step, SPEEDS[speed][0]); };
    const pause = () => {
      if (state !== 'play') return;
      state = 'pause'; clearInterval(timer);
      api.overlay('Paused', `Score ${score}`, 'Resume', resume);
    };
    const resume = () => { state = 'play'; api.overlay(); run(); };
    const end = won => {
      state = 'over'; clearInterval(timer); api.sound('lose');
      const rec = score > 0 && Store.best('snake.best', score); hud();
      api.overlay(won ? 'Board full!' : rec ? 'New best!' : 'Game over', `Score ${score}`, 'Play again', start);
    };
    const step = () => {
      if (queue.length) dir = queue.shift();
      const h = [snake[0][0] + D[dir][0], snake[0][1] + D[dir][1]], eat = food && h[0] === food[0] && h[1] === food[1];
      const body = eat ? snake : snake.slice(0, -1);   // the tail cell moves away unless we grow
      if (h[0] < 0 || h[1] < 0 || h[0] >= N || h[1] >= N || body.some(p => p[0] === h[0] && p[1] === h[1])) return end();
      snake = [h, ...body];
      if (eat) { score += SPEEDS[speed][1]; api.sound('point'); placeFood(); hud(); if (!food) { draw(); return end(true); } }
      draw();
    };
    const turn = d => {
      if (state !== 'play') return;
      const last = queue[queue.length - 1] || dir;
      if (d === last || D[d][0] + D[last][0] === 0 && D[d][1] + D[last][1] === 0 || queue.length > 2) return;
      queue.push(d);
    };
    const draw = () => {
      for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) { c.fillStyle = (x + y) % 2 ? '#2b1534' : '#1f3160'; c.fillRect(x * S, y * S, S, S); }
      const at = p => [p[0] * S + S / 2, p[1] * S + S / 2];
      if (food) {
        const [x, y] = at(food);
        c.fillStyle = '#ff9d1c'; c.beginPath(); c.ellipse(x, y + 1, 8, 9.5, .5, 0, 7); c.fill();
        c.fillStyle = '#ffd86b'; c.beginPath(); c.ellipse(x - 3, y - 2, 2.5, 4, .5, 0, 7); c.fill();
        c.fillStyle = '#35b56d'; c.beginPath(); c.ellipse(x + 5, y - 9, 5, 2.5, -.4, 0, 7); c.fill();
      }
      const path = (w, col) => {
        c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath();
        snake.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...at(p))); c.stroke();
      };
      path(17, '#1f9d61'); path(7, '#5fd792');
      const [x, y] = at(snake[0]), [dx, dy] = D[dir];
      c.fillStyle = '#1f9d61'; c.beginPath(); c.arc(x, y, 11, 0, 7); c.fill();
      for (const s of [-1, 1]) {
        const ex = x + dx * 4 - dy * 5 * s, ey = y + dy * 4 + dx * 5 * s;
        c.fillStyle = '#fff'; c.beginPath(); c.arc(ex, ey, 4, 0, 7); c.fill();
        c.fillStyle = '#11294a'; c.beginPath(); c.arc(ex + dx * 1.5, ey + dy * 1.5, 2, 0, 7); c.fill();
      }
    };
    const options = () => api.options(Object.keys(SPEEDS).map(s => ({ in: 'Speed',
      label: s, on: s === speed, run() { speed = s; Store.set('snake.speed', s); options(); if (state === 'play') run(); }
    })));

    reset(); draw(); hud(); options(); onSwipe(cv, turn); api.pad(['up', 'left', 'down', 'right'], turn);
    api.overlay('Snake', 'Eat mangoes. Faster speed scores more.', 'Play', start);
    return {
      key(k) { if (D[k]) { turn(k); return true; } if (k === 'space' && state === 'play') { pause(); return true; } },
      pause, destroy() { clearInterval(timer); }
    };
  }
});
