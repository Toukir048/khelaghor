GAMES.push({
  id: 'car', name: 'Highway Rush', tab: 'Car', hint: 'Hold the left or right side to steer, or use arrow keys. Down brakes, Space pauses.',
  icon: '<path d="M10 17l3-8q1-2 3-2h8q2 0 3 2l3 8z" fill="#5b8bb8"/><rect x="5" y="16" width="30" height="13" rx="4" fill="#e2352b"/><rect x="7" y="27" width="7" height="7" rx="2" fill="#6b5a78"/><rect x="26" y="27" width="7" height="7" rx="2" fill="#6b5a78"/><circle cx="11" cy="22" r="2.5" fill="#ffc233"/><circle cx="29" cy="22" r="2.5" fill="#ffc233"/>',
  summary: () => `Best ${(Store.get('car.best', 0) / 1000).toFixed(1)} km`,
  mount(root, api) {
    const W = 400, H = api.tall(400, 620), SEG = 200, SEE = 110, ROAD = 1500, CAM = 1000, DEPTH = .9, PZ = CAM * DEPTH;
    const CARS = [
      { name: 'Red', col: '#e2352b', dark: '#a91d1d', cost: 0, top: 9000, grip: 1.5 },
      { name: 'Blue', col: '#2c7be0', dark: '#1c5cb0', cost: 60, top: 10000, grip: 1.7 },
      { name: 'Green', col: '#1f9d61', dark: '#12703f', cost: 150, top: 11000, grip: 1.9 },
      { name: 'Gold', col: '#ffc233', dark: '#c98a00', cost: 300, top: 12500, grip: 2.2 }
    ];
    const SKY = [['#5bb8f0', '#d8f1ff', '#6fbf5a', '#64b350'], ['#f2684a', '#ffd38a', '#a8a043', '#9c943a'], ['#1b1446', '#5d3f8f', '#28563f', '#244e39']];
    const TRAFFIC = [['#f4f4f4', '#b9b9b9'], ['#8b4bd0', '#5f2f96'], ['#12a3a3', '#0b7070'], ['#ff9d1c', '#b96700']];
    const [cv, c] = makeCanvas(root, W, H, 'Car on a highway');
    let own = Store.get('car.owned', [0]), pick = Store.get('car.pick', 0), state = 'ready', raf = 0, last = 0;
    let pos, x, v, lives, coins, traffic, golds, safe, nextCar, nextGold, held = {}, touch = 0, shown = '';
    if (!Array.isArray(own) || !own.includes(0)) own = [0];
    if (!own.includes(pick)) pick = 0;

    const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
    const curve = i => Math.min(1, i / 150) * (Math.sin(i / 85) * 2.6 + Math.sin(i / 37) * 1.2);
    const hill = i => Math.min(1, i / 150) * (Math.sin(i / 60) * 1100 + Math.sin(i / 27) * 350);
    const metres = () => Math.floor(pos / 100);
    const reset = () => { pos = 0; x = 0; v = 0; lives = 3; coins = 0; traffic = []; golds = []; safe = 0; nextCar = 9000; nextGold = 6000; };
    const hud = () => {
      const s = [metres(), lives, coins, Math.round(v / 50)].join(); if (s === shown) return; shown = s;
      api.hud([['Metres', metres()], ['km/h', Math.round(v / 50)], ['Lives', lives], ['Coins', Store.get('car.coins', 0) + coins]]);
    };
    const bank = () => { if (coins) Store.set('car.coins', Store.get('car.coins', 0) + coins); coins = 0; };
    const loop = t => { raf = requestAnimationFrame(loop); const dt = Math.min(.04, (t - last) / 1000 || 0); last = t; tick(dt); if (state === 'play') { draw(); hud(); } };
    const run = () => { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop); };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; held = {}; touch = 0; };
    const start = () => { reset(); state = 'play'; api.overlay(); api.played(); garage(); run(); };
    const pause = () => { if (state !== 'play') return; state = 'pause'; stop(); api.overlay('Paused', metres() + ' metres', 'Resume', () => { state = 'play'; api.overlay(); run(); }); };
    const over = () => {
      state = 'over'; stop(); bank(); const m = metres(), rec = m > 0 && Store.best('car.best', m);
      draw(); hud(); garage(); api.sound('lose');
      api.overlay(rec ? 'New best!' : 'Car wrecked', `${m} metres`, 'Drive again', start);
    };
    const tick = dt => {
      const car = CARS[pick], steer = (held.right ? 1 : 0) - (held.left ? 1 : 0) || touch, z0 = pos;
      let top = Math.min(car.top, 5600 + metres() * 1.6);              // the road gets faster with distance
      if (Math.abs(x) > 1) top = 3000;                                 // grass
      v += held.down ? -9000 * dt : v < top ? 3200 * dt : -5000 * dt; v = Math.max(1200, v);
      x += steer * car.grip * dt * Math.min(1, v / 4000) - curve((pos + PZ) / SEG) * .11 * dt * v / 5000;
      x = Math.max(-1.5, Math.min(1.5, x)); pos += v * dt; safe -= dt;
      const front = pos + PZ, old = z0 + PZ;
      if (pos + SEE * SEG > nextCar) {
        const lane = Math.floor(Math.random() * 3) - 1;
        traffic.push({ z: nextCar + 2000, x: lane * .66, v: 2000 + Math.random() * 1800, c: Math.floor(Math.random() * 4) });
        nextCar += Math.max(2600, 6500 - metres() * .8) * (.7 + Math.random() * .7);
      }
      if (pos + SEE * SEG > nextGold) {
        const lane = (Math.floor(Math.random() * 3) - 1) * .66;
        for (let i = 0; i < 5; i++) golds.push({ z: nextGold + 2000 + i * 500, x: lane });
        nextGold += 9000 + Math.random() * 9000;
      }
      for (const t of traffic) {
        const was = t.z; t.z += t.v * dt;
        if (safe <= 0 && was >= old - 150 && t.z <= front + 260 && Math.abs(t.x - x) < .4) {
          lives--; safe = 1.8; v = 1500; t.z = front + 900; t.v = 5000; api.sound('lose'); if (!lives) return over();
        }
      }
      golds = golds.filter(g => { if (g.z <= front + 150 && g.z >= old - 200 && Math.abs(g.x - x) < .32) { coins++; api.sound('point'); return false; } return g.z > pos; });
      traffic = traffic.filter(t => t.z > pos - 500);
    };

    const box = (a, b, w, h, r, col) => { c.fillStyle = col; c.beginPath(); c.roundRect(a, b, w, h, r); c.fill(); };
    const carArt = (cx, by, w, col, dark, lean = 0) => {               // rear view, by = where the tyres touch the road
      c.save(); c.translate(cx, by); c.scale(w / 100, w / 100);
      c.fillStyle = '#0005'; c.beginPath(); c.ellipse(0, 0, 56, 8, 0, 0, 7); c.fill();
      box(-46, -20, 20, 21, 5, '#160819'); box(26, -20, 20, 21, 5, '#160819');
      c.fillStyle = dark; c.beginPath(); c.moveTo(-38, -36); c.lineTo(-26 + lean, -66); c.quadraticCurveTo(-24 + lean, -70, -18 + lean, -70); c.lineTo(18 + lean, -70); c.quadraticCurveTo(24 + lean, -70, 26 + lean, -66); c.lineTo(38, -36); c.fill();
      c.fillStyle = '#23324a'; c.beginPath(); c.moveTo(-30, -38); c.lineTo(-20 + lean, -63); c.lineTo(20 + lean, -63); c.lineTo(30, -38); c.fill();
      c.fillStyle = '#ffffff40'; c.beginPath(); c.moveTo(-6, -38); c.lineTo(2 + lean, -63); c.lineTo(14 + lean, -63); c.lineTo(10, -38); c.fill();
      box(-49, -40, 98, 30, 9, col); box(-45, -38, 90, 5, 3, '#ffffff55'); box(-46, -17, 92, 8, 4, dark);
      box(-44, -31, 18, 9, 3, '#ff3b30'); box(26, -31, 18, 9, 3, '#ff3b30'); box(-14, -28, 28, 11, 2, '#fff3d9');
      c.restore();
    };
    const palm = (px, py, s) => {
      c.save(); c.translate(px, py); c.scale(s, s); c.strokeStyle = '#7a4a26'; c.lineWidth = 9; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(9, -60, 0, -115); c.stroke(); c.strokeStyle = '#1f8a4c'; c.lineWidth = 11;
      for (const [a, b] of [[-52, -104], [-44, -146], [0, -160], [46, -146], [54, -104]]) { c.beginPath(); c.moveTo(0, -115); c.quadraticCurveTo(a * .55, b - 14, a, b); c.stroke(); }
      c.restore();
    };
    const post = (px, py, s) => { box(px - 4 * s, py - 70 * s, 8 * s, 70 * s, 0, '#d9d9d9'); box(px - 34 * s, py - 104 * s, 68 * s, 40 * s, 5 * s, '#1f9d61'); box(px - 24 * s, py - 90 * s, 48 * s, 6 * s, 0, '#fff'); box(px - 24 * s, py - 79 * s, 32 * s, 6 * s, 0, '#fff'); };
    const quad = (y1, x1, w1, y2, x2, w2, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x1 - w1, y1); c.lineTo(x1 + w1, y1); c.lineTo(x2 + w2, y2); c.lineTo(x2 - w2, y2); c.fill(); };
    const draw = () => {
      const [s1, s2, g1, g2] = SKY[Math.floor(metres() / 1500) % 3], base = Math.floor(pos / SEG), off = (pos % SEG) / SEG;
      const grd = c.createLinearGradient(0, 0, 0, H * .55); grd.addColorStop(0, s1); grd.addColorStop(1, s2); c.fillStyle = grd; c.fillRect(0, 0, W, H);
      const turn = curve(base) * 14; c.fillStyle = '#fff6d6'; c.beginPath(); c.arc(290 - turn, 80, 28, 0, 7); c.fill();
      c.fillStyle = s1; c.globalAlpha = .45; c.beginPath(); c.moveTo(-60, H * .6);
      for (let i = 0; i <= 12; i++) c.lineTo(-60 + i * 45 - turn, H * .43 - hash(i) * 55); c.lineTo(W + 60, H * .6); c.fill(); c.globalAlpha = 1;
      c.fillStyle = g1; c.fillRect(0, H * .55, W, H);
      const camY = CAM + hill(pos / SEG + DEPTH * 5) , P = []; let bend = 0, dx = -curve(base) * off, minY = H;
      for (let n = 0; n <= SEE; n++) {
        const z = Math.max(60, (base + n) * SEG - pos), s = DEPTH / z;
        P.push({ s, X: W / 2 + s * (bend - x * ROAD) * W / 2, Y: Math.round(H * .5 + s * (camY - hill(base + n)) * H / 2), w: s * ROAD * W / 2, clip: 0 });
        bend += dx * 6; dx += curve(base + n);
      }
      for (let n = 0; n < SEE; n++) {
        const a = P[n], b = P[n + 1]; a.clip = minY;
        if (b.Y >= minY || b.Y >= a.Y) continue;
        const alt = Math.floor((base + n) / 3) % 2, y1 = Math.min(a.Y, H + 400);
        c.fillStyle = alt ? g1 : g2; c.fillRect(0, b.Y, W, y1 - b.Y + 1);
        quad(y1 + .5, a.X, a.w * 1.1, b.Y, b.X, b.w * 1.1, alt ? '#fff' : '#e2352b');
        quad(y1 + .5, a.X, a.w, b.Y, b.X, b.w, alt ? '#55525f' : '#5b5866');
        if (alt) for (const l of [-.33, .33]) quad(y1 + .5, a.X + a.w * l, a.w * .015, b.Y, b.X + b.w * l, b.w * .015, '#fff');
        minY = b.Y;
      }
      const things = [...traffic.map(t => [t.z, 0, t]), ...golds.map(g => [g.z, 1, g])];
      for (let n = 3; n < SEE; n++) {
        const i = base + n, h = hash(i);
        if (h < .16) things.push([i * SEG, 2, { x: (h < .08 ? -1 : 1) * (1.45 + h * 5) }]); else if (i % 75 === 0) things.push([i * SEG, 3, { x: 1.35 }]);
      }
      things.sort((a, b) => b[0] - a[0]);
      let mine = false;
      const me = () => {
        mine = true; if (state === 'over' || safe > 0 && Math.floor(safe * 10) % 2) return;
        const st = (held.right ? 1 : 0) - (held.left ? 1 : 0) || touch; carArt(W / 2, H - 22 + (state === 'play' ? Math.sin(pos / 160) : 0), 92, CARS[pick].col, CARS[pick].dark, st * 5);
      };
      for (const [z, kind, o] of things) {
        const r = (z - pos) / SEG + off, n = Math.floor(r); if (n < 0 || n >= SEE || z - pos < 250) continue;
        if (!mine && z < pos + PZ) me();
        const a = P[n], b = P[n + 1], f = r - n, s = DEPTH / (z - pos), k = s / a.s;
        const t = b.s === a.s ? f : (s - a.s) / (b.s - a.s), X = a.X + (b.X - a.X) * t, Y = a.Y + (b.Y - a.Y) * t, w = s * ROAD * W / 2, sx = X + o.x * w;
        c.save(); c.beginPath(); c.rect(0, 0, W, a.clip + 1); c.clip();
        if (kind === 0) carArt(sx, Y, w * .36, ...TRAFFIC[o.c]);
        else if (kind === 1) { const q = w * .07, wide = Math.abs(Math.cos(performance.now() / 260)) * q + q * .2; c.fillStyle = '#c98a00'; c.beginPath(); c.ellipse(sx, Y - q * 1.6, wide, q, 0, 0, 7); c.fill(); c.fillStyle = '#ffd84a'; c.beginPath(); c.ellipse(sx, Y - q * 1.6, wide * .75, q * .75, 0, 0, 7); c.fill(); }
        else if (kind === 2) palm(sx, Y, w / 170); else post(sx, Y, w / 150);
        c.restore();
      }
      if (!mine) me();
    };
    const garage = () => {
      const have = Store.get('car.coins', 0);
      if (state === 'play') return api.options([{ label: 'Pause', run: pause }]);
      api.options([...CARS.map((k, i) => ({ in: 'Car',
        label: own.includes(i) ? k.name : `${k.name}, ${k.cost} coins`, on: i === pick, off: state === 'pause' || !own.includes(i) && have < k.cost,
        run() {
          if (!own.includes(i)) { own = [...own, i]; Store.set('car.owned', own); Store.set('car.coins', have - k.cost); api.sound('win'); }
          pick = i; Store.set('car.pick', i); shown = ''; garage(); draw(); hud();
        }
      }))]);
    };
    const side = e => { const r = cv.getBoundingClientRect(); touch = e.clientX < r.left + r.width / 2 ? -1 : 1; };
    cv.addEventListener('pointerdown', e => { if (state !== 'play') return; cv.setPointerCapture(e.pointerId); side(e); });
    cv.addEventListener('pointermove', e => { if (touch) side(e); });
    for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { touch = 0; });
    reset(); draw(); hud(); garage();
    api.overlay('Highway Rush', 'Dodge traffic, collect coins, buy faster cars.', 'Drive', start);
    return {
      key(k) { if (['left', 'right', 'down'].includes(k)) { if (state === 'play') held[k] = true; return true; } if (k === 'space' && state === 'play') { pause(); return true; } },
      keyup(k) { held[k] = false; }, pause, destroy() { stop(); bank(); }
    };
  }
});
