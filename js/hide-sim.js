// Hide and seek rules. Only the room host runs this. Movement and rays come from tdm-sim.js on the current map.
const HideSim = (() => {
  if (typeof module !== 'undefined') { global.TDM = require('./tdm-sim.js'); global.HideMaps = require('./hide-maps.js'); }
  const HIDE = 30, SEEK = 240, SHOW = 30, CHANGE = 2, FISTS = 12, REST = 5, LIVES = 2, GHOST = 3, STUN = 3, FIST = 1.15, RADAR = 15, RANGE = 18, COUNTER = 20, NEAR = 3.2, SLIM = .28, PACE = { seek: .54, hide: .51, late: .56, ghost: .75 }, K = k => HideMaps.KINDS[k];
  const shape = p => { const [, w, d, h] = K(p.kind); p.rad = Math.max(.16, Math.min(w, d) / 2); p.tall = h; };
  // people: [{ id, bot }], seekers: ids
  function create(map, people, seekers) {
    TDM.world(map.boxes, map.HX, map.HZ); const rand = Math.random, g = { map, time: 0, phase: 'hide', left: HIDE, over: false, win: '', players: [], events: [] }; let ev = 0;
    const emit = (...e) => { const q = [++ev, ...e]; q.at = g.time; g.events.push(q); };
    /* half-metre grid for the computer players */
    const S = 2, GW = map.HX * 2 * S, GH = map.HZ * 2 * S, cell = (x, z) => Math.max(0, Math.min(GW - 1, Math.floor((x + map.HX) * S))) + GW * Math.max(0, Math.min(GH - 1, Math.floor((z + map.HZ) * S))), mid = c => [(c % GW + .5) / S - map.HX, (Math.floor(c / GW) + .5) / S - map.HZ];
    const open = gate => Array.from({ length: GW * GH }, (_, c) => { const [x, z] = mid(c); return !map.boxes.some(b => (gate || b.k !== 'gate') && b.y0 < 1.8 && x > b.x0 - .42 && x < b.x1 + .42 && z > b.z0 - .42 && z < b.z1 + .42); });
    let free = open(true); const flood = (x, z) => { const from = new Int32Array(GW * GH).fill(-1), q = [cell(x, z)]; from[q[0]] = q[0]; for (let n = 0; n < q.length; n++) { const c = q[n], u = c % GW, v = Math.floor(c / GW); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const a = u + i, b = v + j, m = a + b * GW; if (a < 0 || b < 0 || a >= GW || b >= GH || from[m] >= 0 || !free[m]) continue; if (i && j && (!free[u + b * GW] || !free[a + v * GW])) continue; from[m] = c; q.push(m); } } return [from, q]; };
    const path = (ax, az, bx, bz) => { const [from] = flood(bx, bz), out = []; let c = cell(ax, az); if (from[c] < 0) { let best = 9; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const q = cell(ax + i / S, az + j / S), d = Math.hypot(i, j); if (from[q] >= 0 && d < best) { best = d; c = q; } } if (best === 9) return out; out.push(mid(c)); } while (from[c] !== c && out.length < 400) { c = from[c]; out.push(mid(c)); } return out; };
    let reach = flood(...map.start)[1]; const spot = () => mid(reach[Math.floor(rand() * reach.length)]);
    const L = map.lock, inLock = [(L[0] + L[2]) / 2, (L[1] + L[3]) / 2], any = not => { const all = map.kinds.filter(k => k !== not); return all[Math.floor(rand() * all.length)]; };
    people.forEach((q, n) => {
      const seeker = seekers.includes(q.id), a = n / people.length * 6.283, [hx, hz] = seeker ? inLock : map.start, p = { id: q.id, bot: !!q.bot, role: seeker ? 's' : 'h', x: hx + Math.cos(a) * .9, y: 0, z: hz + Math.sin(a) * .9, vx: 0, vy: 0, vz: 0, ground: true, crouch: false, yaw: a, face: a, pitch: 0, lock: false, lives: LIVES, alive: true, cd: 0, wait: 0, fists: FISTS, rest: 0, found: 0, hits: 0, ghost: 0, stun: 0, scan: 0, leap: 0, free: 0, j: 0, lm: 0, lr: 0, lq: 0, in: { x: 0, y: 0, yaw: a, pitch: 0, f: 0, l: 0, j: 0, m: 0, mk: 0, r: 0, q: 0 }, ai: { path: [], t: 0, sus: {}, wait: 0 } };
      p.soft = true; if (seeker) { p.rad = SLIM; p.yaw = p.in.yaw = 0; } if (!seeker) { p.kind = any(''); shape(p); } else { p.kind = ''; } g.players.push(p);
    });
    const hiders = () => g.players.filter(p => p.role === 'h' && p.alive), hunters = () => g.players.filter(p => p.role === 's' && p.alive);
    const finish = w => { if (g.over) return; g.over = true; g.win = w; g.phase = 'over'; emit('over', w); };
    const check = () => { if (g.over) return; if (!hiders().length) finish('s'); else if (!hunters().length) finish('h'); };
    // A hider may change at any time, into something picked by chance, once every two seconds.
    const morph = (p, k = any(p.kind)) => { if (p.wait > 0) return; p.wait = CHANGE; p.kind = k; shape(p); emit('morph', p.id); };
    // One punch: whoever is close and in front. A caught hider with a life left vanishes for three seconds and hides again.
    const inFront = (p, q, w, d) => { const c = Math.abs(Math.cos(q.face)), s = Math.abs(Math.sin(q.face)), a = (w * c + d * s) / 2, b = (w * s + d * c) / 2, x = Math.max(q.x - a, Math.min(p.x, q.x + a)) - p.x, z = Math.max(q.z - b, Math.min(p.z, q.z + b)) - p.z, l = Math.hypot(x, z), to = Math.atan2(-(q.x - p.x), -(q.z - p.z)); return l < FIST && Math.cos(to - p.yaw) > (l < .35 ? .2 : .72) && Math.abs(q.y - p.y) < 1.4 ? l : 9; };
    const punch = p => {
      if (g.phase === 'hide') { p.cd = .65; emit('punch', p.id, 0); return; } if (p.fists <= 0) { p.cd = .5; emit('tired', p.id); return; }
      let best = FIST, what = null; for (const q of hiders()) { if (q.ghost > 0) continue; const [, w, d, h] = K(q.kind), l = inFront(p, q, w, d); if (l < best && TDM.clearLine(TDM.eye(p), [q.x, q.y + h * .8, q.z])) { best = l; what = q; } }
      if (what) { p.cd = .75; p.hits++; p.fists = Math.min(FISTS, p.fists + 3); what.lives--; if (what.lives > 0) { what.ghost = GHOST; what.wait = 0; emit('caught', p.id, what.id); } else { what.alive = false; p.found++; emit('found', p.id, what.id); } emit('punch', p.id, 2); check(); return; }
      let thing = false; for (const t of map.things) { const [, w, d] = K(t.kind); if (inFront(p, { x: t.x, y: 0, z: t.z, face: t.yaw }, w, d) < 9) { thing = true; break; } } if (thing) p.fists--; p.cd = thing ? 1.1 : .65; emit('punch', p.id, thing ? 1 : 0);
    };
    const radar = p => { p.scan = RADAR; const seen = hiders().filter(q => !(q.ghost > 0) && Math.hypot(q.x - p.x, q.z - p.z) < RANGE).map(q => [Math.round(q.x * 10) / 10, Math.round(q.z * 10) / 10]); emit('radar', p.id, seen); return seen; };
    // The counter: with a seeker close by, a hider leaps over them and the seeker is stuck for three seconds.
    const counter = p => {
      if (p.leap > 0 || p.ghost > 0 || g.phase !== 'seek') return; const s = hunters().filter(q => !(q.stun > 0)).map(q => [Math.hypot(q.x - p.x, q.z - p.z), q]).filter(([d]) => d < NEAR).sort((a, b) => a[0] - b[0])[0]; if (!s) return; const q = s[1], d = s[0] || .01, x = (q.x - p.x) / d, z = (q.z - p.z) / d;
      p.leap = COUNTER; p.free = 1.05; Object.assign(p, { vx: x * 8.5, vz: z * 8.5, vy: 7.5, ground: false }); q.stun = STUN; emit('counter', p.id, q.id, p.vx, p.vz);
    };
    const sees = (p, q) => { const a = TDM.eye(p), h = K(q.kind)[3]; return TDM.clearLine(a, [q.x, q.y + h * .8, q.z]); };
    /* ---- computer players ---- */
    const follow = (p, dt, fast) => { const a = p.ai, i = p.in; while (a.path.length && Math.hypot(a.path[0][0] - p.x, a.path[0][1] - p.z) < .32) a.path.shift(); if (!a.path.length) { i.x = i.y = 0; return false; } const [x, z] = a.path[0], n = a.path[Math.min(3, a.path.length - 1)], to = Math.atan2(-(x - p.x), -(z - p.z)), look = Math.atan2(-(n[0] - p.x), -(n[1] - p.z)); i.yaw += Math.atan2(Math.sin(look - i.yaw), Math.cos(look - i.yaw)) * Math.min(1, dt * 7); i.y = Math.cos(to - i.yaw) * fast; i.x = -Math.sin(to - i.yaw) * fast; a.stuck = (a.stuck || 0) + dt; if (a.stuck > .8) { if (Math.hypot(p.x - a.px, p.z - a.pz) < .15) { a.path = []; i.j++; } a.stuck = 0; a.px = p.x; a.pz = p.z; } return true; };
    const hideAi = (p, dt) => {
      const a = p.ai, i = p.in;
      if (!a.set) { a.set = true; p.wait = 0; const k = any(''); morph(p, k); const same = map.things.filter(t => t.kind === k && Math.hypot(t.x, t.z) > 4 && !(t.x > L[0] && t.x < L[2] && t.z > L[1])), t = same[Math.floor(rand() * same.length)] || { x: spot()[0], z: spot()[1] }; let best = null, bd = 9; for (const c of reach) { const [x, z] = mid(c), d = Math.hypot(x - t.x, z - t.z); if (d + rand() * .5 < bd && d > .6) { bd = d; best = [x, z]; } } a.path = path(p.x, p.z, ...(best || spot())); }
      const away = q => Math.hypot(q.x - p.x, q.z - p.z), near = hunters().filter(q => away(q) < (g.shown ? 9 : 6)).sort((q, w) => away(q) - away(w))[0]; if ((p.ghost > 0 || p.leap > COUNTER - .3) && !a.flee) { a.flee = 3.5; i.l = 0; a.path = path(p.x, p.z, ...spot()); } if (a.flee) { a.flee = Math.max(0, a.flee - dt); }
      if (g.shown && near && !(near.stun > 0) && (!a.flee || !a.path.length)) { a.flee = 1.6; let best = [], far = -9; for (let n = 0; n < 7; n++) { const w = path(p.x, p.z, ...spot()); if (w.length < 5) continue; let d = Math.min(w.length, 24) * .06; for (let m = 1; m < Math.min(16, w.length); m += 2) d += Math.min(0, Math.hypot(w[m][0] - near.x, w[m][1] - near.z) - away(near) - m * .1) + Math.min(6, Math.hypot(w[m][0] - near.x, w[m][1] - near.z)) * .3; if (d > far) { far = d; best = w; } } a.path = best; }
      if (near && !p.leap && Math.hypot(near.x - p.x, near.z - p.z) < 2 && rand() < dt * 1.2) i.q++;
      if (!follow(p, dt, 1)) i.l = g.shown ? 0 : 1; else i.l = 0;
    };
    const seekAi = (p, dt) => {
      const a = p.ai, i = p.in; i.f = 0; if (g.phase === 'hide') { i.x = i.y = 0; return; } a.t -= dt; let foe = null;
      for (const q of hiders()) { const d = Math.hypot(q.x - p.x, q.z - p.z), w = Math.atan2(-(q.x - p.x), -(q.z - p.z)); if (q.ghost > 0) { a.sus[q.id] = 0; continue; } if (d > 14 || Math.cos(w - p.yaw) < .25 && a.on !== q || !sees(p, q)) { a.sus[q.id] = Math.max(0, (a.sus[q.id] || 0) - dt * .03); continue; } const moving = Math.hypot(q.vx, q.vz) > .6; a.sus[q.id] = (a.sus[q.id] || 0) + dt * (moving ? 1.5 : Math.max(0, 1 - d / 7) * .1); if (a.sus[q.id] > 1 && (!foe || a.on === q)) foe = q; }
      if (g.shown && !foe) { const q = hiders().filter(q => !(q.ghost > 0)).sort((q, w) => Math.hypot(q.x - p.x, q.z - p.z) - Math.hypot(w.x - p.x, w.z - p.z))[0]; if (q) foe = q; } a.on = foe; if (foe) { const o = TDM.shoulder(p, p.yaw), dx = foe.x - o[0], dz = foe.z - o[2], d = Math.hypot(dx, dz), to = Math.atan2(-dx, -dz), turn = Math.atan2(Math.sin(to - i.yaw), Math.cos(to - i.yaw)); i.yaw += turn * Math.min(1, dt * 6); i.f = Math.abs(turn) < .3 && Math.hypot(foe.x - p.x, foe.z - p.z) < 1.3 ? 1 : 0; a.chase = (a.chase || 0) - dt; if (a.chase <= 0) { a.chase = .5; a.path = path(p.x, p.z, foe.x, foe.z); } if (!follow(p, dt, g.shown ? .86 : .95)) { i.yaw += turn * Math.min(1, dt * 8); i.y = d > .7 ? .9 : 0; i.x = 0; } return; }
      if (g.phase === 'seek' && !p.scan && rand() < dt) i.r++; if (a.ping?.length) { const t = a.ping.shift(); a.path = path(p.x, p.z, ...t); a.wait = 0; for (const q of hiders()) if (Math.hypot(q.x - t[0], q.z - t[1]) < .5) a.sus[q.id] = Math.max(a.sus[q.id] || 0, .4); a.ping = []; }
      i.pitch += (-.12 - i.pitch) * Math.min(1, dt * 3); if (a.wait > 0) { a.wait -= dt; i.x = i.y = 0; i.yaw += dt * a.spin; if (a.guess && rand() < dt * .5) { a.guess = false; i.f = 1; } return; }
      if (!follow(p, dt, .74)) { a.path = path(p.x, p.z, ...spot()); a.wait = .3 + rand() * .8; a.spin = (rand() - .5) * 3; a.guess = rand() < .5; }
    };
    g.leave = id => { const p = g.players.find(q => q.id === id); if (!p) return; g.players = g.players.filter(q => q !== p); check(); };
    g.step = dt => {
      if (g.over) return; g.time += dt; g.left -= dt; if (g.left <= 0) { if (g.phase === 'hide') { g.phase = 'seek'; g.left = SEEK; map.open(); TDM.world(map.boxes, map.HX, map.HZ); free = open(false); reach = flood(...map.start)[1]; emit('go'); } else { finish('h'); return; } } if (g.phase === 'seek' && !g.shown && g.left <= SHOW) { g.shown = true; emit('show'); }
      for (const p of g.players) {
        if (!p.alive) continue; if (p.bot) p.role === 's' ? seekAi(p, dt) : hideAi(p, dt); const i = p.in; p.yaw = i.yaw; p.pitch = Math.max(-1.3, Math.min(1.3, i.pitch)); for (const k of ['ghost', 'stun', 'scan', 'leap', 'free', 'wait']) p[k] = Math.max(0, p[k] - dt);
        if (p.role === 's') { p.cd -= dt; if (p.fists < FISTS && (p.rest += dt) > REST) { p.rest = 0; p.fists++; } if (p.stun > 0) { p.vx = p.vz = 0; p.j = i.j; p.lr = i.r; continue; } p.fast = PACE.seek; if (!p.local) TDM.move(p, { ...i, c: 0, ads: 0 }, dt); if (i.r !== p.lr) { p.lr = i.r; if (!p.scan && g.phase === 'seek') p.ai.ping = radar(p); } if (i.f && p.cd <= 0) { punch(p); if (g.over) return; } continue; }
        p.lock = !!i.l && !p.free; if (!p.lock) p.face = p.yaw; p.fast = p.ghost > 0 ? PACE.ghost : g.shown ? PACE.late : PACE.hide; if (!p.local) TDM.move(p, p.lock ? { ...i, x: 0, y: 0, c: 0 } : { ...i, c: 0 }, dt);
        if (i.m !== p.lm) { p.lm = i.m; if (!p.bot) morph(p); } if (i.q !== p.lq) { p.lq = i.q; counter(p); }
      }
      g.events = g.events.filter(e => g.time - e.at < .8);
    };
    const r2 = n => Math.round(n * 100) / 100;
    g.snapshot = () => ({ T: r2(g.time * 10) / 10, ph: g.phase, left: Math.ceil(g.left), over: g.over ? 1 : 0, win: g.win, e: g.events, p: g.players.map(p => [p.id, p.role, r2(p.x), r2(p.y), r2(p.z), Math.round(p.yaw * 1000) / 1000, Math.round(p.pitch * 1000) / 1000, p.lives, (p.alive ? 1 : 0) | (p.lock ? 2 : 0) | (p.ground ? 4 : 0) | (p.stun > 0 ? 8 : 0) | (p.ghost > 0 ? 16 : 0), p.kind, Math.round(p.face * 1000) / 1000, Math.ceil(p.wait), Math.ceil(p.role === 's' ? p.scan : p.leap), p.found, p.hits, p.fists, p.ack || 0]) });
    return g;
  }
  return { create, shape, PACE, SLIM, HIDE, SEEK, SHOW, CHANGE, FISTS, RADAR, RANGE, COUNTER, NEAR, STUN, GHOST };
})();
if (typeof module !== 'undefined') module.exports = HideSim;
