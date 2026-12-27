GAMES.push({
  id: 'bricks', name: 'Brick Breaker', tab: 'Bricks', hint: 'Drag, or use left and right keys. Space launches and pauses.',
  icon: '<rect x="3" y="4" width="16" height="7" rx="2" fill="#e2352b"/><rect x="21" y="4" width="16" height="7" rx="2" fill="#ff9d1c"/><rect x="3" y="13" width="16" height="7" rx="2" fill="#1f9d61"/><circle cx="27" cy="22" r="4" fill="#2c7be0"/><rect x="11" y="31" width="20" height="6" rx="3" fill="#8b4bd0"/>',
  summary: () => `Best ${Store.get('bricks.best', 0)}`,
  mount(root, api) {
    const W = 400, H = api.tall(420, 640), R = 7, COLS = 8, BW = 44, BH = 18, GAP = 4, PW = 78, PY = H - 30;
    const COL = ['#ff5a4f', '#ff9d1c', '#ffc233', '#35b56d', '#4a9df5', '#b07cf0'];
    const [cv, c] = makeCanvas(root, W, H, 'Brick Breaker board');
    let bricks, ball, px, lives, level, score, state = 'ready', raf = 0, last = 0, held = {};
    const wall = () => {
      bricks = []; const rows = Math.min(6, 3 + level);
      for (let r = 0; r < rows; r++) for (let q = 0; q < COLS; q++) {
        if (level % 3 === 2 && (r + q) % 2 && r > 0) continue;            // checker levels
        if (level % 3 === 0 && (q === 3 || q === 4) && r > 1) continue;   // split levels
        bricks.push({ x: 10 + q * (BW + GAP), y: 36 + r * (BH + GAP), c: r, hp: level > 2 && r === 0 ? 2 : 1 });
      }
    };
    const serve = () => { ball = { x: px, y: PY - R - 1, vx: 0, vy: 0, stuck: true }; };
    const reset = () => { level = 1; lives = 3; score = 0; px = W / 2; wall(); serve(); };
    const speed = () => Math.min(460, 250 + level * 25);
    const hud = () => api.hud([['Score', score], ['Best', Store.get('bricks.best', 0)], ['Lives', lives], ['Level', level]]);
    const loop = t => { raf = requestAnimationFrame(loop); const dt = Math.min(.033, (t - last) / 1000 || 0); last = t; tick(dt); if (state === 'play') draw(); };
    const run = () => { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop); };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; held = {}; };
    const start = () => { reset(); state = 'play'; api.overlay(); api.played(); hud(); run(); };
    const pause = () => { if (state !== 'play') return; state = 'pause'; stop(); api.overlay('Paused', `Score ${score}`, 'Resume', () => { state = 'play'; api.overlay(); run(); }); };
    const launch = () => { if (state === 'play' && ball.stuck) { const a = (Math.random() - .5) * .8; ball.stuck = false; ball.vx = Math.sin(a) * speed(); ball.vy = -Math.cos(a) * speed(); } };
    const slide = x => { px = Math.max(PW / 2, Math.min(W - PW / 2, x)); if (ball.stuck) ball.x = px; };
    const tick = dt => {
      if (held.left) slide(px - 420 * dt); if (held.right) slide(px + 420 * dt);
      if (ball.stuck) return;
      const n = Math.ceil(speed() * dt / 4) || 1;      // small steps, so the ball cannot skip a brick
      for (let k = 0; k < n; k++) {
        ball.x += ball.vx * dt / n; ball.y += ball.vy * dt / n;
        if (ball.x < R) { ball.x = R; ball.vx = Math.abs(ball.vx); }
        if (ball.x > W - R) { ball.x = W - R; ball.vx = -Math.abs(ball.vx); }
        if (ball.y < R) { ball.y = R; ball.vy = Math.abs(ball.vy); }
        if (ball.vy > 0 && ball.y + R >= PY && ball.y < PY + 12 && Math.abs(ball.x - px) < PW / 2 + R) {
          const a = Math.max(-1, Math.min(1, (ball.x - px) / (PW / 2))) * 1.05, s = speed();
          ball.vx = Math.sin(a) * s; ball.vy = -Math.cos(a) * s; ball.y = PY - R; api.sound('tick');
        }
        const i = bricks.findIndex(b => ball.x + R > b.x && ball.x - R < b.x + BW && ball.y + R > b.y && ball.y - R < b.y + BH);
        if (i >= 0) {
          const b = bricks[i], ox = Math.min(ball.x + R - b.x, b.x + BW - ball.x + R), oy = Math.min(ball.y + R - b.y, b.y + BH - ball.y + R);
          if (ox < oy) ball.vx = Math.abs(ball.vx) * (ball.x < b.x + BW / 2 ? -1 : 1); else ball.vy = Math.abs(ball.vy) * (ball.y < b.y + BH / 2 ? -1 : 1);
          if (!--b.hp) bricks.splice(i, 1);
          score += 10; api.sound('point'); hud();
          if (!bricks.length) { level++; api.sound('win'); wall(); serve(); hud(); return; }
        }
        if (ball.y > H + R) {
          lives--; hud();
          if (lives) { api.sound('lose'); serve(); return; }
          state = 'over'; stop(); draw(); api.sound('lose');
          const rec = score > 0 && Store.best('bricks.best', score); hud();
          api.overlay(rec ? 'New best!' : 'Game over', `Score ${score}, level ${level}`, 'Play again', start); return;
        }
      }
    };
    const bar = (x, y, w, h, r, col) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
    const draw = () => {
      const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0d1238'); sky.addColorStop(1, '#2b1650'); c.fillStyle = sky; c.fillRect(0, 0, W, H);
      for (const b of bricks) {
        bar(b.x, b.y, BW, BH, 5, COL[b.c]); bar(b.x + 4, b.y + 3, BW - 8, 4, 2, '#ffffff66');
        if (b.hp > 1) { c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.roundRect(b.x + 1.5, b.y + 1.5, BW - 3, BH - 3, 4); c.stroke(); }
      }
      bar(px - PW / 2, PY, PW, 13, 7, '#e2352b'); bar(px - PW / 2 + 16, PY, PW - 32, 13, 0, '#fff3d9');
      if (state !== 'over') { c.fillStyle = '#ffc233'; c.beginPath(); c.arc(ball.x, ball.y, R, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(ball.x - 2, ball.y - 2, 2, 0, 7); c.fill(); }
      if (state === 'play' && ball.stuck) { c.fillStyle = '#fff3d9'; c.textAlign = 'center'; c.font = '700 18px "Chakra Petch","Baloo Da 2",sans-serif'; c.fillText('Tap or press Space to launch', W / 2, H * .66); }
    };
    const aim = e => { if (state !== 'play') return; const r = cv.getBoundingClientRect(); slide((e.clientX - r.left) / r.width * W); };
    cv.addEventListener('pointermove', aim);
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); aim(e); });
    cv.addEventListener('pointerup', launch);
    reset(); draw(); hud(); api.options([{ label: 'Pause', run: pause }]);
    api.overlay('Brick Breaker', 'Clear every brick. Three lives.', 'Play', start);
    return {
      key(k) {
        if (k === 'left' || k === 'right') { if (state === 'play') held[k] = true; return true; }
        if (k === 'space' && state === 'play') { ball.stuck ? launch() : pause(); return true; }
      },
      keyup(k) { held[k] = false; }, pause, destroy: stop
    };
  }
});
