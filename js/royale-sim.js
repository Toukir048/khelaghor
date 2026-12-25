// Battle royale rules. Only the room host runs this; it knows nothing about drawing or the network.
const Royale = (() => {
  const SIZE = 1800, R = 16, WALK = 175;
  const GUNS = [
    { name: 'Pistol', dmg: 13, wait: .32, speed: 620, life: .65, n: 1, spread: .03, ammo: Infinity },
    { name: 'Shotgun', dmg: 11, wait: .8, speed: 560, life: .42, n: 6, spread: .3, ammo: 16 },
    { name: 'Rifle', dmg: 11, wait: .12, speed: 720, life: .7, n: 1, spread: .09, ammo: 60 },
    { name: 'Sniper', dmg: 52, wait: 1.2, speed: 1050, life: .85, n: 1, spread: 0, ammo: 10 }
  ];
  const ZONES = [[18, 14, 640, 4], [12, 12, 380, 7], [10, 10, 190, 10], [8, 10, 70, 15], [6, 8, 0, 20]];   // wait, shrink time, radius, damage per second
  const rng = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const START = [[220, 220], [SIZE - 220, SIZE - 220], [SIZE - 220, 220], [220, SIZE - 220]];

  // The same seed builds the same map for every player.
  function makeMap(seed) {
    const rand = rng(seed), rects = [], trees = [], loot = [], spots = [];
    const clear = (x, y, d) => spots.every(s => Math.hypot(s[0] - x, s[1] - y) > d + s[2]) && START.every(s => Math.hypot(s[0] - x, s[1] - y) > 110 + d);
    const place = (d, n, fn) => { for (let i = 0, t = 0; i < n && t < 4000; t++) { const x = 90 + rand() * (SIZE - 180), y = 90 + rand() * (SIZE - 180); if (clear(x, y, d)) { spots.push([x, y, d]); fn(x, y); i++; } } };
    place(105, 6, (x, y) => { const w = 150, h = 120; rects.push({ x: x - w / 2, y: y - h / 2, w, h, k: 1, c: Math.floor(rand() * 3) }); });
    place(42, 22, (x, y) => rects.push({ x: x - 26, y: y - 26, w: 52, h: 52, k: 0 }));
    place(42, 30, (x, y) => trees.push({ x, y, r: 20 }));
    let i = 0; place(28, 24, (x, y) => loot.push({ x, y, k: i++ % 4 }));   // 0 health, 1-3 guns
    return { rects, trees, loot };
  }
  function push(p, map, r = R) {
    for (const t of map.trees) { const dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy) || 1, m = t.r + r; if (d < m) { p.x = t.x + dx / d * m; p.y = t.y + dy / d * m; } }
    for (const b of map.rects) {
      const nx = Math.max(b.x, Math.min(p.x, b.x + b.w)), ny = Math.max(b.y, Math.min(p.y, b.y + b.h)), dx = p.x - nx, dy = p.y - ny, d = Math.hypot(dx, dy);
      if (d >= r) continue;
      if (d) { p.x = nx + dx / d * r; p.y = ny + dy / d * r; continue; }
      const s = [p.x - b.x, b.x + b.w - p.x, p.y - b.y, b.y + b.h - p.y], m = s.indexOf(Math.min(...s));
      if (m === 0) p.x = b.x - r; else if (m === 1) p.x = b.x + b.w + r; else if (m === 2) p.y = b.y - r; else p.y = b.y + b.h + r;
    }
    p.x = Math.max(r, Math.min(SIZE - r, p.x)); p.y = Math.max(r, Math.min(SIZE - r, p.y));
  }
  const walk = (p, mx, my, dt, map) => { const l = Math.max(1, Math.hypot(mx, my)); p.x += mx / l * WALK * dt; p.y += my / l * WALK * dt; push(p, map); };
  const solid = (map, x, y) => map.rects.some(b => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) || map.trees.some(t => Math.hypot(t.x - x, t.y - y) < t.r);
  const sees = (map, a, b) => { const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / 14); for (let i = 1; i < n; i++) if (solid(map, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false; return true; };

  // people: [{ id, bot }], up to four
  function create(seed, people) {
    const map = makeMap(seed), rand = Math.random;
    const g = { seed, map, time: 0, over: false, winner: -1, bullets: [], feed: [], taken: map.loot.map(() => false), z: { x: SIZE / 2, y: SIZE / 2, r: 1290, i: 0, t: ZONES[0][0], from: null, next: null } };
    g.players = people.map((p, i) => ({ id: p.id, bot: !!p.bot, x: START[i][0], y: START[i][1], a: Math.atan2(900 - START[i][1], 900 - START[i][0]), hp: 100, gun: 0, ammo: 0, wait: 0, alive: true, kills: 0, place: 0, in: { x: 0, y: 0, a: 0, f: false }, ai: { t: 0, detour: 0, da: 0, strafe: 1, react: .5 } }));
    const plan = () => {
      const z = g.z, rad = ZONES[z.i][2], a = rand() * 7, d = rand() * Math.max(0, Math.min(z.r, 900) - rad) * .6;
      const lim = v => Math.max(rad * .6 + 60, Math.min(SIZE - rad * .6 - 60, v)); z.next = { x: lim(z.x + Math.cos(a) * d), y: lim(z.y + Math.sin(a) * d), r: rad };
    };
    plan();
    const alive = () => g.players.filter(p => p.alive);
    const kill = (p, by) => {
      p.alive = false; p.hp = 0; p.place = alive().length + 1; g.feed.push([by ? by.id : -1, p.id, Math.floor(g.time)]); if (g.feed.length > 4) g.feed.shift();
      if (by && by !== p) by.kills++;
    };
    const hurt = (p, n, by) => { if (!p.alive || g.over) return; p.hp -= n; if (p.hp <= 0) kill(p, by); };
    const shoot = p => {
      const w = GUNS[p.gun]; p.wait = w.wait;
      for (let i = 0; i < w.n; i++) {
        const a = p.a + (w.n > 1 ? (i / (w.n - 1) - .5) * w.spread * 2 : (rand() - .5) * w.spread * 2);
        g.bullets.push({ x: p.x + Math.cos(p.a) * 20, y: p.y + Math.sin(p.a) * 20, vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed, t: w.life, o: p, d: p.bot ? w.dmg * .6 : w.dmg });
      }
      if (p.gun && --p.ammo <= 0) { p.gun = 0; p.ammo = 0; }
    };
    const think = (p, dt) => {
      const ai = p.ai, z = g.z, foes = g.players.filter(q => q.alive && q !== p).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
      const e = foes.find(q => Math.hypot(q.x - p.x, q.y - p.y) < 250 && sees(map, p, q)); let goal = null;
      p.in.f = false;
      if (e) {
        const d = Math.hypot(e.x - p.x, e.y - p.y); ai.react -= dt; if (rand() < dt) ai.strafe *= -1;
        if (rand() < dt * 5) ai.miss = (rand() - .5) * .7;
        p.in.a = Math.atan2(e.y - p.y, e.x - p.x) + (ai.miss || 0); p.in.f = ai.react < 0 && Math.sin(g.time * 3 + p.id) > -.3;
        const to = Math.atan2(e.y - p.y, e.x - p.x) + ai.strafe * (d > 190 ? .7 : 1.9); goal = { x: p.x + Math.cos(to) * 90, y: p.y + Math.sin(to) * 90 };
      } else ai.react = .35 + rand() * .3;
      const n = z.next, out = Math.hypot(p.x - z.x, p.y - z.y) > z.r - 60, far = Math.hypot(p.x - n.x, p.y - n.y) > n.r * .8 + 15;
      if (out || !e && far && (z.from || z.t < 7)) goal = n;
      else if (!goal) {
        let best = 700; map.loot.forEach((l, i) => { const d = Math.hypot(l.x - p.x, l.y - p.y); if (!g.taken[i] && d < best && (l.k ? !p.gun : p.hp < 80) && Math.hypot(l.x - z.x, l.y - z.y) < z.r - 40) { best = d; goal = l; } });
        if (!goal && g.time > 50) goal = foes[0];                          // hunt late, explore early
        if (!goal) {
          if (!ai.way || Math.hypot(ai.way.x - p.x, ai.way.y - p.y) < 50 || rand() < dt * .1) { const w = rand() * 7, r = Math.sqrt(rand()) * Math.min(z.r, 800) * .75; ai.way = { x: Math.max(60, Math.min(SIZE - 60, z.x + Math.cos(w) * r)), y: Math.max(60, Math.min(SIZE - 60, z.y + Math.sin(w) * r)) }; }
          goal = ai.way;
        }
      }
      let a = Math.atan2(goal.y - p.y, goal.x - p.x);
      ai.t += dt; if (ai.t > .4) { if (Math.hypot(p.x - ai.x, p.y - ai.y) < 25) { ai.detour = .7; ai.da = a + (rand() < .5 ? 1.5 : -1.5); } ai.t = 0; ai.x = p.x; ai.y = p.y; }
      if (ai.detour > 0) { ai.detour -= dt; a = ai.da; }
      const near = Math.hypot(goal.x - p.x, goal.y - p.y) < 8; p.in.x = near ? 0 : Math.cos(a); p.in.y = near ? 0 : Math.sin(a); if (!e) p.in.a = a;
    };
    g.leave = id => { const p = g.players.find(q => q.id === id); if (p?.alive && !g.over) { kill(p, null); check(); } };
    const check = () => { const l = alive(); if (!g.over && l.length <= 1) { g.over = true; if (l[0]) { g.winner = l[0].id; l[0].place = 1; } else { const w = g.players.find(p => p.place === 1); g.winner = w ? w.id : -1; } } };
    g.step = dt => {
      if (g.over) return;
      g.time += dt; const z = g.z; z.t -= dt;
      if (z.from) { const k = Math.min(1, 1 - z.t / ZONES[z.i][1]); for (const q of 'xyr') z[q] = z.from[q] + (z.next[q] - z.from[q]) * k; if (z.t <= 0) { z.from = null; if (z.i < ZONES.length - 1) { z.i++; z.t = ZONES[z.i][0]; plan(); } else z.t = 1e9; } }
      else if (z.t <= 0) { z.from = { x: z.x, y: z.y, r: z.r }; z.t = ZONES[z.i][1]; }
      for (const p of g.players) {
        if (!p.alive) continue;
        if (p.bot) think(p, dt);
        p.a = p.in.a; walk(p, p.in.x, p.in.y, dt, map); p.wait -= dt; if (p.in.f && p.wait <= 0) shoot(p);
        map.loot.forEach((l, i) => {
          if (g.taken[i] || Math.hypot(l.x - p.x, l.y - p.y) > R + 16) return;
          if (!l.k) { if (p.hp >= 100) return; p.hp = Math.min(100, p.hp + 40); }
          else if (l.k === p.gun) p.ammo += GUNS[l.k].ammo; else { if (p.gun && p.ammo > GUNS[p.gun].ammo * .5) return; p.gun = l.k; p.ammo = GUNS[l.k].ammo; }
          g.taken[i] = true;
        });
        if (Math.hypot(p.x - z.x, p.y - z.y) > z.r) hurt(p, ZONES[z.i][3] * dt, null);
      }
      g.bullets = g.bullets.filter(b => {
        b.t -= dt; const n = Math.ceil(Math.hypot(b.vx, b.vy) * dt / 8);
        for (let i = 0; i < n; i++) {
          b.x += b.vx * dt / n; b.y += b.vy * dt / n; if (solid(map, b.x, b.y)) return false;
          for (const p of g.players) if (p.alive && p !== b.o && Math.hypot(p.x - b.x, p.y - b.y) < R + 3) { hurt(p, b.d, b.o); return false; }
        }
        return b.t > 0;
      });
      check();
    };
    g.snapshot = () => ({
      t: 's', seed, over: g.over, win: g.winner, time: g.time,
      z: [g.z.x, g.z.y, g.z.r, g.z.next.x, g.z.next.y, g.z.next.r, g.z.from ? 1 : 0, g.z.t].map(n => Math.round(n * 10) / 10),
      p: g.players.map(p => [p.id, Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.a * 100) / 100, Math.ceil(p.hp), p.gun, p.ammo, p.alive ? 1 : 0, p.kills, p.place]),
      b: g.bullets.map(b => [Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy)]), l: g.taken.map(t => t ? 1 : 0).join(''), f: g.feed
    });
    return g;
  }
  return { SIZE, R, GUNS, makeMap, create, walk };
})();
if (typeof module !== 'undefined') module.exports = Royale;
