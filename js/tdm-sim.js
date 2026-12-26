// Team deathmatch rules: map, movement, shooting, bots. No drawing and no network.
// The room host runs the match; every client runs move() for its own soldier so controls feel instant.
const TDM = (() => {
  let HX = 30, HZ = 20;                                      // half the size of the current map
  const RAD0 = .4, TALL = 1.8, LOW = 1.25, FLAT = .5, GOAL = 40, LENGTH = 360, TEAM = 4;
  const GUNS = [
    { name: 'Rifle', dmg: 24, wait: .1, mag: 30, load: 2, spread: .016, kick: .011, n: 1, zoom: 48, auto: true },
    { name: 'SMG', dmg: 17, wait: .07, mag: 35, load: 1.6, spread: .026, kick: .007, n: 1, zoom: 54, auto: true },
    { name: 'Shotgun', dmg: 12, wait: .85, mag: 6, load: 2.4, spread: .055, kick: .035, n: 9, zoom: 56 },
    { name: 'Sniper', dmg: 88, wait: 1.35, mag: 5, load: 2.7, spread: .07, kick: .045, n: 1, zoom: 16 },
    { name: 'Pistol', dmg: 21, wait: .19, mag: 14, load: 1.3, spread: .018, kick: .013, n: 1, zoom: 56 }
  ];
  const LEVELS = { Easy: { react: .65, miss: .075, turn: 4, dmg: .5 }, Normal: { react: .4, miss: .045, turn: 6, dmg: .7 }, Hard: { react: .22, miss: .024, turn: 10, dmg: 1 } };

  /* ---- map: half of it is written down, the other half is the same turned round ---- */
  const HALF = [   // kind, x, z, width, depth, height
    ['box', -10, -7, 6, 2.5, 2.6], ['box', -9.5, 7, 2.5, 6, 2.6], ['box', -17, 0, 2.5, 6, 5.2], ['box', -5, 14.5, 6, 2.5, 5.2], ['box', -19, -13.5, 6, 2.5, 2.6], ['box', -20, 12.5, 6, 2.5, 5.2],
    ['wall', -23.5, -7.5, .4, 5, 3], ['wall', -23.5, 7, .4, 5, 3], ['low', -13.3, -2.2, .5, 3, 1.1], ['low', -6.5, -13, 3, .5, 1.1], ['low', -24.5, 0, .5, 4, 1.1], ['low', -13, 12, 3, .5, 1.1], ['low', -4, 5.5, 3, .5, 1.1],
    ['crate', -4.5, -2, 1.2, 1.2, 1.15], ['crate', -4.5, -.75, 1.2, 1.2, 2.3], ['crate', -13.3, 3.5, 1.2, 1.2, 1.15], ['crate', -14.5, -10.5, 1.2, 1.2, 1.15], ['crate', -2.5, -9, 1.2, 1.2, 1.15], ['crate', -1.25, -9, 1.2, 1.2, 2.3],
    ['crate', -21, -4, 1.2, 1.2, 1.15], ['crate', -21, 4.5, 1.2, 1.2, 2.3], ['crate', -11, 17.5, 1.2, 1.2, 1.15], ['crate', -12.5, -17.5, 1.2, 1.2, 2.3], ['crate', -13.8, -17.5, 1.2, 1.2, 1.15],
    ['drum', -7.3, -4.8, .7, .7, 1], ['drum', -8.1, -4.9, .7, .7, 1], ['drum', -15.2, 5, .7, .7, 1], ['drum', -1, 10, .7, .7, 1], ['drum', -1.8, 10.3, .7, .7, 1], ['drum', -25.5, 14, .7, .7, 1], ['drum', -16, -16, .7, .7, 1]
  ];
  const BOXES = [];
  const add = (k, x, z, w, d, h, c) => BOXES.push({ k, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: 0, y1: h, c });
  add('box', 0, 0, 2.5, 6, 5.2, 0);
  HALF.forEach(([k, x, z, w, d, h], i) => { add(k, x, z, w, d, h, i * 2 + 1); add(k, -x, -z, w, d, h, i * 2 + 2); });
  for (const s of [-1, 1]) { add('edge', s * (HX + .5), 0, 1, HZ * 2 + 2, 5); add('edge', 0, s * (HZ + .5), HX * 2 + 2, 1, 5); }

  const YARD = [...BOXES];
  // Other games can borrow the movement and shooting on a map of their own; world() with nothing brings the yard back.
  const world = (list = YARD, hx = 30, hz = 20) => { BOXES.length = 0; BOXES.push(...list); HX = hx; HZ = hz; };

  /* ---- geometry ---- */
  const dirOf = (yaw, pitch) => { const c = Math.cos(pitch); return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c]; };
  function hitBox(b, o, d, max) {
    let a = 0, z = max;
    for (const [p, q, l, h] of [[o[0], d[0], b.x0, b.x1], [o[1], d[1], b.y0, b.y1], [o[2], d[2], b.z0, b.z1]]) {
      if (Math.abs(q) < 1e-9) { if (p < l || p > h) return -1; continue; }
      let s = (l - p) / q, e = (h - p) / q; if (s > e) [s, e] = [e, s]; if (s > a) a = s; if (e < z) z = e; if (a > z) return -1;
    }
    return a;
  }
  function ray(o, d, max = 200) {
    let t = max; for (const b of BOXES) { const h = hitBox(b, o, d, t); if (h >= 0 && h < t) t = h; }
    if (d[1] < 0) { const g = -o[1] / d[1]; if (g >= 0 && g < t) t = g; }
    return t;
  }
  const height = p => p.tall || (p.prone ? FLAT : p.crouch ? LOW : TALL);
  const eye = p => [p.x, p.y + height(p) - .16, p.z];
  // The camera looks along a line beside the head, over the right shoulder. Bullets use the same line.
  function shoulder(p, yaw) { const e = eye(p), r = [Math.cos(yaw), 0, -Math.sin(yaw)], s = Math.max(0, Math.min(.45, ray(e, r, 1) - .22)); return [e[0] + r[0] * s, e[1] + .1, e[2] + r[2] * s]; }
  function clearLine(a, b) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; return ray(a, d.map(v => v / l), l) >= l - .01; }

  function move(p, i, dt) {                                 // rad, tall and fast let a player be another size or speed
    const rad = p.rad || RAD0;
    const low = +i.c || 0; if (low || !p.crouch && !p.prone || !BOXES.some(b => p.x > b.x0 - .3 && p.x < b.x1 + .3 && p.z > b.z0 - .3 && p.z < b.z1 + .3 && b.y0 > p.y + .5 && b.y0 < p.y + TALL)) { p.crouch = low === 1; p.prone = low === 2; }
    const l = Math.max(1, Math.hypot(i.x, i.y)), fx = i.x / l, fy = i.y / l, real = i.run !== undefined, run = p.run = !!i.run && fy > .6 && !low && !p.crouch && !p.prone && !i.ads && !i.f,   // games that send run get sprinting and slower side and back steps
      s = (p.fast || 1) * (p.prone ? 1.15 : p.crouch ? 2.5 : i.ads ? 2.8 : !real ? fy > .5 ? 5.6 : 4.7 : run ? 6.5 : fy > .5 ? 5 : fy < -.5 ? 3.7 : 4.4), sin = Math.sin(i.yaw), cos = Math.cos(i.yaw);
    const wx = (cos * fx - sin * fy) * s, wz = (-sin * fx - cos * fy) * s, k = Math.min(1, dt * (p.ground ? real ? 8.5 : 13 : 3)); p.vx += (wx - p.vx) * k; p.vz += (wz - p.vz) * k;
    if (i.j !== p.j) { if (p.ground && i.j > p.j && !p.prone) { p.vy = 5.9; p.ground = false; } p.j = i.j; }
    p.vy -= 15 * dt; p.x += p.vx * dt; p.z += p.vz * dt;
    const h = height(p);
    for (const b of BOXES) {
      if (p.y >= b.y1 - .28 || p.y + h <= b.y0) continue;
      const nx = Math.max(b.x0, Math.min(p.x, b.x1)), nz = Math.max(b.z0, Math.min(p.z, b.z1)), dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz); if (d >= rad) continue;
      if (d > 1e-6) { p.x = nx + dx / d * rad; p.z = nz + dz / d * rad; }
      else { const q = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = q.indexOf(Math.min(...q)); if (m === 0) p.x = b.x0 - rad; else if (m === 1) p.x = b.x1 + rad; else if (m === 2) p.z = b.z0 - rad; else p.z = b.z1 + rad; }
    }
    p.x = Math.max(rad - HX, Math.min(HX - rad, p.x)); p.z = Math.max(rad - HZ, Math.min(HZ - rad, p.z));
    let floor = 0; for (const b of BOXES) if (b.y1 > floor && b.y1 <= p.y + .3 && p.x > b.x0 - .25 && p.x < b.x1 + .25 && p.z > b.z0 - .25 && p.z < b.z1 + .25) floor = b.y1;
    p.y += p.vy * dt; if (p.y <= floor) { p.y = floor; p.vy = 0; p.ground = true; } else p.ground = p.ground && p.y - floor < .02;
  }

  /* ---- bot paths on a one-metre grid ---- */
  const GW = HX * 2, GH = HZ * 2, cell = (x, z) => Math.max(0, Math.min(GW - 1, Math.floor(x + HX))) + GW * Math.max(0, Math.min(GH - 1, Math.floor(z + HZ))), mid = c => [c % GW - HX + .5, Math.floor(c / GW) - HZ + .5];
  const open = Array.from({ length: GW * GH }, (_, c) => { const [x, z] = mid(c); return !BOXES.some(b => x > b.x0 - .45 && x < b.x1 + .45 && z > b.z0 - .45 && z < b.z1 + .45); });
  function path(ax, az, bx, bz) {
    const start = cell(ax, az), end = cell(bx, bz), from = new Int32Array(GW * GH).fill(-1), q = [end]; from[end] = end;
    for (let n = 0; n < q.length; n++) {                      // search backwards, so "from" points towards the goal
      const c = q[n]; if (c === start) break; const x = c % GW, y = Math.floor(c / GW);
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const u = x + i, v = y + j, m = u + v * GW; if (u < 0 || v < 0 || u >= GW || v >= GH || from[m] >= 0 || !open[m] && m !== start) continue;
        if (i && j && (!open[x + v * GW] || !open[u + y * GW])) continue; from[m] = c; q.push(m);
      }
    }
    const out = []; let c = start; if (from[c] < 0) return out; while (c !== end && out.length < 200) { c = from[c]; out.push(mid(c)); } return out;
  }
  const FREE = open.flatMap((o, c) => o ? [c] : []);

  /* ---- match: people = [{ id, team, gun, who, bot }] ---- */
  function create(people, level = 'Normal', goal = GOAL) {
    const rand = Math.random, skill = LEVELS[level] || LEVELS.Normal, g = { time: 0, left: LENGTH, score: [0, 0], over: false, win: -1, nades: [], events: [], players: [] };
    let ev = 0; const hist = [], emit = (...e) => g.events.push([++ev, ...e].concat()) && (g.events[g.events.length - 1].at = g.time);
    const spawn = p => {
      const s = p.team ? 1 : -1, foes = g.players.filter(q => q.alive && q.team !== p.team), mates = g.players.filter(q => q.alive && q !== p);
      const spots = [-10, -6, -2, 2, 6, 10].map(z => ({ x: s * (28 - Math.abs(z) % 4 * .3), z, n: 0 }));
      for (const t of spots) t.n = Math.min(30, ...foes.map(q => Math.hypot(q.x - t.x, q.z - t.z))) - (mates.some(q => Math.hypot(q.x - t.x, q.z - t.z) < 1.5) ? 40 : 0) + rand() * 4;
      const t = spots.sort((a, b) => b.n - a.n)[0];
      Object.assign(p, { x: t.x, y: 0, z: t.z, vx: 0, vy: 0, vz: 0, ground: true, crouch: false, prone: false, run: false, yaw: p.team ? Math.PI / 2 : -Math.PI / 2, pitch: 0, hp: 100, alive: true, slot: 0, main: p.want, mag: [GUNS[p.want].mag, GUNS[4].mag], cd: 0, load: 0, wait: 0, shield: 2, nades: 2, hurt: -9, life: (p.life || 0) + 1 });
      p.in.yaw = p.yaw; p.in.pitch = 0; p.ai = { path: [], think: rand(), see: 0, foe: null, miss: 0, missP: 0, strafe: 1, burst: 0, nade: 4 + rand() * 8 };
    };
    const neat = n => Math.max(0, Math.min(3, Math.floor(n) || 0));
    for (const [n, q] of people.entries()) { const p = { id: q.id, who: q.bot ? (n * 3 + 1) % 4 : neat(q.who), team: q.team ? 1 : 0, bot: !!q.bot, want: q.bot ? [0, 0, 1, 2, 3][Math.floor(rand() * 5)] : neat(q.gun), kills: 0, deaths: 0, alive: false, j: 0, lr: 0, ln: 0, in: { x: 0, y: 0, yaw: 0, pitch: 0, f: 0, ads: 0, c: 0, j: 0, r: 0, n: 0, s: 0 } }; g.players.push(p); }
    g.players.forEach(spawn);
    const gunOf = p => p.slot ? 4 : p.main;
    const kill = (v, by, gun, head) => {
      v.alive = false; v.hp = 0; v.deaths++; v.wait = 4; if (by && by !== v && by.team !== v.team) { by.kills++; g.score[by.team]++; }
      emit('k', by ? by.id : -1, v.id, gun, head ? 1 : 0); if (!g.over && g.score.some(s => s >= goal)) finish();
    };
    const finish = () => { g.over = true; g.win = g.score[0] === g.score[1] ? -1 : g.score[0] > g.score[1] ? 0 : 1; };
    const hurt = (v, n, by, gun, head) => {
      if (!v.alive || v.shield > 0 || g.over || by && by.team === v.team && by !== v) return; v.hp -= n; v.hurt = g.time; if (v.bot && by && !v.ai.foe) { v.ai.foe = by; v.ai.see = 0; }
      emit('h', by ? by.id : -1, v.id, Math.round(n), head ? 1 : 0); if (v.hp <= 0) kill(v, by, gun, head);
    };
    const shoot = p => {
      const k = gunOf(p), w = GUNS[k], i = p.in; p.cd = w.wait; p.mag[p.slot]--; p.shield = 0;
      const then = hist.length && i.vt ? hist.reduce((a, b) => Math.abs(b.t - i.vt) < Math.abs(a.t - i.vt) ? b : a) : null;   // aim at what the shooter saw
      const o = shoulder(p, p.yaw), from = eye(p), moving = Math.hypot(p.vx, p.vz) > 1 ? 1.5 : 1, air = p.ground ? 1 : 2.5, ends = [];
      const sp = i.ads ? k === 3 ? 0 : k === 2 ? w.spread * .75 : w.spread * .25 : w.spread * moving * air * (p.prone ? .5 : p.crouch ? .7 : 1);
      const shot = (a, d, max) => {
        let t = ray(a, d, max), who = null, head = false;
        for (const q of g.players) {
          if (!q.alive || q === p || q.team === p.team) continue; const s = then?.p.get(q.id) || q, h = s.prone ? FLAT : s.crouch ? LOW : TALL, c = [s.x, s.y + h - .17, s.z];
          const m = [a[0] - c[0], a[1] - c[1], a[2] - c[2]], b = m[0] * d[0] + m[1] * d[1] + m[2] * d[2], r = m[0] ** 2 + m[1] ** 2 + m[2] ** 2 - .19 ** 2, z = b * b - r;
          if (z > 0) { const u = -b - Math.sqrt(z); if (u > 0 && u < t) { t = u; who = q; head = true; } }
          if (s.prone) { for (const [back, up] of [[.3, .24], [.65, .22], [1, .2], [1.35, .16]]) { const n = [a[0] - s.x - Math.sin(s.yaw) * back, a[1] - s.y - up, a[2] - s.z - Math.cos(s.yaw) * back], e = n[0] * d[0] + n[1] * d[1] + n[2] * d[2], v = e * e - (n[0] ** 2 + n[1] ** 2 + n[2] ** 2 - .23 ** 2), u = v > 0 ? -e - Math.sqrt(v) : -1; if (u > 0 && u < t) { t = u; who = q; head = false; } } continue; }   // lying: the body stretches out behind the head
          const u = hitBox({ x0: s.x - .3, x1: s.x + .3, z0: s.z - .3, z1: s.z + .3, y0: s.y, y1: s.y + h - .34 }, a, d, t); if (u > 0 && u < t) { t = u; who = q; head = false; }
        }
        return { t, who, head, at: a.map((v, n) => v + d[n] * t) };
      };
      const sum = new Map();
      for (let n = 0; n < w.n; n++) {
        const r = Math.sqrt(rand()) * sp, a = rand() * 6.283, d = dirOf(p.yaw + Math.cos(a) * r, p.pitch + Math.sin(a) * r); let h = shot(o, d, 120);
        const e = h.at.map((v, m) => v - from[m]), l = Math.hypot(...e) || 1; h = shot(from, e.map(v => v / l), l + .05); ends.push(...h.at.map(v => Math.round(v * 100) / 100));
        if (h.who) { const dist = h.t, fall = k === 2 ? Math.max(.15, 1 - dist / 18) : k === 3 ? 1 : Math.max(.55, 1.12 - dist / 70), old = sum.get(h.who) || [0, false]; sum.set(h.who, [old[0] + w.dmg * fall * (h.head ? 2 : 1) * (p.bot ? skill.dmg : 1), old[1] || h.head]); }
      }
      emit('s', p.id, k, ...ends); for (const [v, [n, head]] of sum) hurt(v, n, p, k, head);
    };
    const toss = p => {
      if (!p.nades || !p.alive) return; p.nades--; p.shield = 0; const d = dirOf(p.yaw, Math.min(1.2, p.pitch + .28)), e = eye(p); g.nades.push({ id: ++ev, x: e[0] + d[0] * .5, y: e[1], z: e[2] + d[2] * .5, vx: d[0] * 14 + p.vx * .4, vy: d[1] * 14, vz: d[2] * 14 + p.vz * .4, t: 2, o: p });
    };
    const boom = n => {
      emit('g', Math.round(n.x * 100) / 100, Math.round(n.y * 100) / 100, Math.round(n.z * 100) / 100);
      for (const p of g.players) { const d = Math.hypot(p.x - n.x, p.y + .9 - n.y, p.z - n.z); if (p.alive && d < 5.5 && clearLine([n.x, n.y + .3, n.z], [p.x, p.y + 1.1, p.z])) hurt(p, 125 * (1 - d / 6.5) * (n.o.bot ? skill.dmg : 1), n.o, 5, false); }
    };
    const think = (p, dt) => {
      const a = p.ai, i = p.in, e = eye(p); i.f = i.ads = i.c = i.run = 0; i.x = i.y = 0; a.think -= dt; a.nade -= dt;
      const sees = q => clearLine(e, [q.x, q.y + height(q) - .3, q.z]);
      if (a.think <= 0) {
        a.think = .25 + rand() * .15;
        const near = g.players.filter(q => q.alive && q.team !== p.team && !(q.shield > 0)).map(q => ({ q, d: Math.hypot(q.x - p.x, q.z - p.z) })).sort((m, n) => m.d - n.d);
        const ahead = q => { const w = Math.atan2(-(q.x - p.x), -(q.z - p.z)); return Math.cos(w - p.yaw) > .1; };
        const f = near.find(({ q, d }) => (d < 5 || ahead(q) || a.foe === q) && sees(q));
        if (f) { if (a.foe !== f.q) { a.foe = f.q; a.see = 0; } a.lost = 0; } else { a.lost = (a.lost || 0) + .3; if (a.lost > 1.2) a.foe = null; }
        a.miss = (rand() - .5) * 2 * skill.miss; a.missP = (rand() - .5) * 1.4 * skill.miss; if (rand() < .3) a.strafe = -a.strafe;
        if (!a.path.length || rand() < .06) { const t = near.length && rand() < .75 ? [near[Math.floor(rand() * Math.min(2, near.length))].q].map(q => [q.x, q.z])[0] : mid(FREE[Math.floor(rand() * FREE.length)]); a.path = path(p.x, p.z, ...t); }
      }
      let yaw = i.yaw, pitch = 0; const f = a.foe?.alive ? a.foe : null;
      if (f) {
        const o = shoulder(p, p.yaw), dx = f.x - o[0], dz = f.z - o[2], d = Math.hypot(dx, dz); yaw = Math.atan2(-dx, -dz) + a.miss; pitch = Math.atan2(f.y + height(f) * .68 - o[1], d) + a.missP; a.see += dt;
        const off = Math.abs(Math.atan2(Math.sin(yaw - i.yaw), Math.cos(yaw - i.yaw))); a.burst -= dt; if (a.burst < -.35) a.burst = .5 + rand() * .7;
        i.f = a.see > skill.react && off < .12 && a.burst > 0 && !a.lost ? 1 : 0; i.ads = d > 10 ? 1 : 0; i.c = d > 14 && a.strafe > 0 && a.see > 1 ? 1 : 0; if (d > 22 && a.see > 1.2 && p.main === 3) i.c = 2;
        const far = p.main === 2 ? 7 : p.main === 3 ? 26 : 13; i.x = a.strafe * .9; i.y = d > far ? .8 : d < far * .5 ? -.7 : 0;
        if (a.nade < 0 && d > 8 && d < 18) { i.n++; a.nade = 9 + rand() * 9; }
      } else if (a.path.length) {
        while (a.path.length && Math.hypot(a.path[0][0] - p.x, a.path[0][1] - p.z) < .55) a.path.shift();
        if (a.path.length) { const [x, z] = a.path[0], look = a.path[Math.min(4, a.path.length - 1)], to = Math.atan2(-(x - p.x), -(z - p.z)); yaw = Math.atan2(-(look[0] - p.x), -(look[1] - p.z)); i.y = Math.cos(to - i.yaw); i.x = -Math.sin(to - i.yaw); i.run = a.path.length > 5 && Math.abs(i.x) < .5 ? 1 : 0; }
        if (p.mag[p.slot] < GUNS[gunOf(p)].mag * .4 && !p.load) i.r++;
      }
      a.t = (a.t || 0) + dt; if (a.t > 1) { if (Math.hypot(p.x - a.px, p.z - a.pz) < .4 && !f) { a.path = []; i.j++; } a.t = 0; a.px = p.x; a.pz = p.z; }
      const turn = Math.atan2(Math.sin(yaw - i.yaw), Math.cos(yaw - i.yaw)), m = skill.turn * dt; i.yaw += Math.abs(turn) < m ? turn : Math.sign(turn) * m + turn * Math.min(1, dt * 3); i.pitch += (pitch - i.pitch) * Math.min(1, dt * 9);
    };
    g.leave = (id, fill) => { const p = g.players.find(q => q.id === id); if (!p) return; if (fill) { p.bot = true; p.in.j = p.j; } else g.players = g.players.filter(q => q !== p); };
    g.step = dt => {
      if (g.over) return; g.time += dt; g.left -= dt; if (g.left <= 0) { g.left = 0; finish(); return; }
      for (const p of g.players) {
        if (!p.alive) { p.wait -= dt; if (p.wait <= 0) spawn(p); continue; }
        if (p.bot) think(p, dt); const i = p.in; p.yaw = i.yaw; p.pitch = Math.max(-1.3, Math.min(1.3, i.pitch)); p.ads = !!i.ads && !p.load; move(p, { ...i, ads: p.ads }, dt);
        p.shield -= dt; p.cd -= dt; if (g.time - p.hurt > 5 && p.hp < 100) p.hp = Math.min(100, p.hp + 18 * dt);
        if (i.s !== p.slot) { p.slot = i.s ? 1 : 0; p.load = 0; p.cd = .4; }
        const w = GUNS[gunOf(p)];
        if (p.load > 0) { p.load -= dt; if (p.load <= 0) { p.load = 0; p.mag[p.slot] = w.mag; } }
        else if (i.r !== p.lr && p.mag[p.slot] < w.mag || p.mag[p.slot] <= 0) p.load = w.load;
        p.lr = i.r; if (i.n !== p.ln) { if (i.n > p.ln) toss(p); p.ln = i.n; }
        if (i.f && p.cd <= 0 && !p.load && p.mag[p.slot] > 0) shoot(p); if (g.over) return;
      }
      g.nades = g.nades.filter(n => {
        n.t -= dt; if (n.t <= 0) { boom(n); return false; } n.vy -= 15 * dt;
        for (const [q, v] of [['x', 'vx'], ['y', 'vy'], ['z', 'vz']]) { const was = n[q]; n[q] += n[v] * dt; if (n.y < .08 || BOXES.some(b => n.x > b.x0 - .08 && n.x < b.x1 + .08 && n.z > b.z0 - .08 && n.z < b.z1 + .08 && n.y < b.y1 + .08)) { n[q] = was; n[v] *= -.42; if (q === 'y') { n.vx *= .75; n.vz *= .75; } } }
        return true;
      });
      hist.push({ t: g.time, p: new Map(g.players.map(p => [p.id, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, crouch: p.crouch, prone: p.prone }])) }); while (hist.length && g.time - hist[0].t > .45) hist.shift();
      g.events = g.events.filter(e => g.time - e.at < .7);
    };
    const r2 = n => Math.round(n * 100) / 100, r3 = n => Math.round(n * 1000) / 1000;
    g.snapshot = () => ({
      t: 's', T: r3(g.time), left: Math.ceil(g.left), sc: g.score, over: g.over ? 1 : 0, win: g.win,
      p: g.players.map(p => [p.id, p.team, r2(p.x), r2(p.y), r2(p.z), r3(p.yaw), r3(p.pitch), Math.max(0, Math.ceil(p.hp)), gunOf(p), p.mag[p.slot], (p.alive ? 1 : 0) | (p.crouch ? 2 : 0) | (p.ads ? 4 : 0) | (p.shield > 0 ? 8 : 0) | (p.ground ? 16 : 0) | (p.load > 0 ? 32 : 0) | (p.prone ? 64 : 0) | (p.run ? 128 : 0), p.kills, p.deaths, r2(Math.max(0, p.wait)), p.nades, p.life, p.who]),
      n: g.nades.map(n => [n.id, r2(n.x), r2(n.y), r2(n.z)]), e: g.events
    });
    return g;
  }
  return { hitBox, world, height, TALL, LOW, GOAL, TEAM, GUNS, LEVELS, BOXES, create, move, ray, dirOf, eye, shoulder, clearLine };
})();
if (typeof module !== 'undefined') module.exports = TDM;
