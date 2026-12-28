GAMES.push({
  id: 'headball', name: 'Header Soccer', tab: 'Header Soccer', hint: 'Phone: buttons on the screen. Computer: A and D move, W jumps, S kicks, E power. Second player: arrow keys and Enter. Online: up to 4 players with a room code.',
  icon: '<circle cx="15" cy="14" r="10" fill="#c48a62"/><path d="M5 12a10 10 0 0 1 20 0q-10-6-20 0z" fill="#23102b"/><circle cx="12" cy="15" r="1.5" fill="#23102b"/><circle cx="19" cy="15" r="1.5" fill="#23102b"/><path d="M7 26h16v12H7z" fill="#e2352b"/><circle cx="31" cy="28" r="8" fill="#fff" stroke="#23102b" stroke-width="1.5"/><path d="M31 24l4 3-1.5 4.500h-5L27 27z" fill="#23102b"/>',
  summary: () => `Won ${Store.get('head.stats', {}).w || 0}`,
  mount(root, api) {
    const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }, btn = UI.btn;
    const CAST = People.CAST.players, LEVELS = { Easy: { think: .42, miss: .95, speed: .62 }, Normal: { think: .26, miss: .55, speed: .8 }, Hard: { think: .07, miss: .1, speed: 1 } }, SHIRT = ['#5b9bff', '#ff7a45'], TIME = 90;
    const HX = 7.2, GOALH = 2.75, GOALX = HX - .95, BALL = .29, HEAD = .31, GRAV = 15.5;      // metres; the goal mouth is at GOALX
    const poster = el('div', { className: 'poster' }), panel = el('div', { className: 'lobby pick' }); root.append(poster, panel);
    let room = null, online = false, my = 0, seq = 0, ack = -1, match = 0, past = [], sent = '', sentAt = 0, snapAt = 0, quiet = false, stopClock = null, name = String(Store.get('head.name', Store.get('tdm.name', ''))).slice(0, 12);
    let level = Store.get('head.level', 'Normal'), who = [Store.get('head.who', 0) & 3, Store.get('head.who2', 3) & 3], duo = false, step = 0, phase = 'menu', view = null, stage = null, dead = false, raf = 0, last = 0, ui = {}, m = null, loadText = 'Loading players'; if (!LEVELS[level]) level = 'Normal';

    /* ---- menu ---- */
    const stats = () => { const s = Store.get('head.stats', {}); api.hud([['Won', s.w || 0], ['Draw', s.d || 0], ['Lost', s.l || 0], ['Goals', s.g || 0]]); };
    const levels = () => api.options(Object.keys(LEVELS).map(l => ({ in: 'Computer', label: l, on: l === level, run() { level = l; Store.set('head.level', l); levels(); } })));
    const show = (pick, ...kids) => { panel.hidden = false; panel.classList.toggle('pick', pick); panel.replaceChildren(...kids); };
    const menu = (msg = '') => {
      phase = 'menu'; stats(); levels(); if (step === 2) return net(msg);
      const row = el('div', { className: 'cast' }, ...CAST.map((p, i) => { const b = btn(p.name, () => { who[step] = i; Store.set(step ? 'head.who2' : 'head.who', i); for (const q of row.children) q.setAttribute('aria-pressed', q === b); People.say(api.audio(), p.sex, 'kick', { rank: 3, gap: 0 }); }); b.setAttribute('aria-pressed', i === who[step]); return b; }));
      const go = (text, d) => UI.big(text, () => ready(() => { duo = d; online = false; begin(line()); }), 'main');
      const foot = step ? [el('div', { className: 'row' }, btn('Back', () => { step = 0; menu(); }), go('Start', true))] : [el('div', { className: 'row' }, go('1 player', false), btn('2 players', () => { step = 1; if (who[1] === who[0]) who[1] = (who[0] + 1) % 4; menu(); }, 'main')), btn('Play online with friends', () => { step = 2; menu(); })];
      show(true, el('strong', { textContent: step ? 'Second player' : 'Choose your player' }), el('p', { className: 'note', textContent: msg || loadText }), el('span', { className: 'gap' }), row, ...foot);
    };
    const net = msg => {                                     // name, new room or room code
      const me = el('input', { id: 'head-name', maxLength: 12, value: name, placeholder: 'Your name', autocomplete: 'off' }), code = el('input', { id: 'head-code', maxLength: 5, placeholder: 'Room code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, value: invited, className: 'code' }), note = el('p', { className: 'note', textContent: msg || loadText }); note.setAttribute('role', 'status');
      code.oninput = () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); }; const keep = () => { name = Room.clean(me.value); Store.set('head.name', name); }, go = () => { keep(); if (code.value.length !== 5) { note.textContent = 'The code has 5 letters.'; code.focus(); return; } connect(code.value); }; code.onkeydown = e => { if (e.key === 'Enter') go(); };
      show(false, el('strong', { textContent: 'Online header soccer' }), el('span', { textContent: 'You play as ' + CAST[who[0]].name }), el('label', { htmlFor: 'head-name', textContent: 'Name' }), me, btn('Create room', () => { keep(); connect(''); }, 'main'), el('label', { htmlFor: 'head-code', textContent: "Or join a friend's room" }), el('div', { className: 'row' }, code, btn('Join', go)), btn('Back', () => { step = 0; menu(); }), note);
    };
    const quit = (msg = '') => { room?.close(); room = null; online = false; stopClock?.(); stopClock = null; close(); m = null; menu(msg); idle(); };
    // pressed before the 3D parts are here: the wish is kept and carried out as soon as they are
    let wish = null; const ready = f => { if (view) return f(); wish = f; phase = 'load'; show(false, el('strong', { textContent: 'Header Soccer' }), UI.wait('Getting the game ready'), btn('Cancel', () => { wish = null; menu(); })); }, granted = () => { const f = wish; wish = null; f?.(); };
    const connect = code => {
      if (!view) return ready(() => connect(code)); room?.close(); phase = 'wait'; show(false, el('strong', { textContent: code ? 'Joining ' + code : 'Opening room' }), btn('Cancel', () => quit()));
      room = Room.open({ prefix: 'squadplay-head-', code, card: { name, who: who[0] }, on: {
        ready() { if (room?.host) lobby(); }, fail(t) { room = null; quit(t); }, roster() { if (phase === 'wait' || phase === 'lobby') lobby(); }, data, left(id) { const p = online && m?.p.find(q => q.id === id); if (p) { p.bot = true; p.id = -1; Object.assign(p.in, { x: 0, jump: false, kick: false, power: false }); } }
      } });
    };
    const lobby = () => {
      phase = 'lobby'; const mine = room.roster.find(p => p.id === room.me)?.team, sides = el('div', { className: 'sides' }), big = Math.max(1, ...[0, 1].map(t => room.roster.filter(p => p.team === t).length));
      ['Blue', 'Orange'].forEach((t, i) => { const here = room.roster.filter(p => p.team === i), ul = el('ul'); for (let n = 0; n < Math.min(2, big); n++) { const p = here[n], li = el('li', { textContent: p ? p.name + (p.id === room.me ? ' (you)' : '') : 'Bot' }); if (!p) li.className = 'empty'; ul.append(li); } const b = btn(mine === i ? 'Your team' : 'Join ' + t, () => room.team(i)); b.disabled = mine === i || here.length > 1; sides.append(el('div', { className: i ? 'orange' : 'blue' }, el('b', { textContent: t }), ul, b)); });
      const link = location.protocol.startsWith('http') ? location.href.split('#')[0] + '#headball-' + room.code : room.code, copy = btn('Copy invite', async () => { try { await navigator.clipboard.writeText(link); copy.textContent = 'Copied'; } catch { copy.textContent = 'Share the code'; } });
      const kids = [el('div', { className: 'row' }, el('strong', { textContent: room.code, className: 'big' }), copy), ...Mail.row(), sides]; if (room.host) { const s = btn('Start match', () => { online = true; duo = false; begin(line()); }, 'main'); s.disabled = big > 2; kids.push(el('span', { textContent: big > 2 ? 'Two players at most in one team.' : 'Up to 4 players. Bots take empty places.' }), s); } else kids.push(el('p', { textContent: 'Waiting for the host to start.' }));
      show(false, ...kids, btn('Leave room', () => quit()));
    };
    // who plays: [{ id, name, who, team, bot }]
    const line = () => {
      if (!online) return [{ id: 0, name: CAST[who[0]].name, who: who[0], team: 0 }, { id: 1, name: CAST[who[1]].name, who: who[1], team: 1, bot: !duo }];
      const list = room.roster.map(p => ({ ...p })), big = Math.max(1, ...[0, 1].map(t => list.filter(p => p.team === t).length)); for (const t of [0, 1]) while (list.filter(p => p.team === t).length < big) list.push({ id: -1, name: 'Bot', who: [0, 1, 2, 3].find(w => !list.some(p => p.who === w)) ?? 0, team: t, bot: true }); return list;
    };

    /* ---- rules ---- */
    const person = (q, n = 0, pair = false) => ({ ...q, s: q.team ? -1 : 1, home: (q.team ? 1 : -1) * (n ? 5.3 : 3.2), z: pair ? n ? -.5 : .4 : 0, x: 0, y: 0, vx: 0, vy: 0, ground: true, kick: 0, kicked: false, held: false, power: 0, blaze: 0, in: { x: 0, jump: false, kick: false, power: false }, ai: { t: 0, x: 0 }, phase: 0, nod: 0, cheer: 0, ox: 0, oy: 0 });
    const kickoff = to => { Object.assign(m.ball, { x: (to || 0) * .8, y: 4.2, vx: 0, vy: 0, fire: 0, spin: 0, still: 0 }); for (const p of m.p) Object.assign(p, { x: p.home, y: 0, vx: 0, vy: 0, kick: 0, cheer: 0 }); m.wait = 1.1; };
    const setup = list => {
      const n = [0, 0], pair = list.length > 2; cancelAnimationFrame(raf); m = { list, t: TIME, score: [0, 0], ball: { ox: 0, oy: 0 }, p: list.map(q => person(q, n[q.team]++, pair)), wait: 0, gold: false, goal: 0, by: -1, touch: -1 }; my = Math.max(0, m.p.findIndex(p => !p.bot && p.id === (online ? room.me : 0))); past = []; ack = -1; phase = 'play'; api.played(); panel.hidden = true; api.overlay(); close(); open(); kickoff(0); m.wait = 1.6;
      const ac = api.audio(); for (const p of m.p) People.warm(ac, CAST[p.who].sex, ['goal', 'miss', 'kick', 'win', 'lose']); People.say(ac, CAST[m.p[my].who].sex, 'kick', { rank: 4, gap: 0 });
    };
    const begin = list => { setup(list); if (online) { room.busy = true; match++; m.no = match; room.all({ t: 'go', list, no: match }); snapAt = 0; stopClock?.(); stopClock = Room.clock(() => { if (document.hidden) advance(); }, 50); } };
    const guest = () => online && !room.host;
    const tone = k => { if (!quiet) api.sound(k); }, voice = (i, kind, rank = 2, gap = 3) => { if (!quiet && m.p[i]) People.say(api.audio(), CAST[m.p[i].who].sex, kind, { rank, gap }); };
    const cheer = (team, by) => { const i = m.p[by]?.team === team ? by : m.p.findIndex(p => p.team === team); for (const p of m.p) if (p.team === team) p.cheer = 2.3; m.by = i; api.sound('win'); voice(i, 'goal', 4, 0); crowd(1); };
    const score = team => { if (m.goal || guest()) return; m.score[team]++; m.goal = 2.3; m.last = team; if (m.touch === my && m.p[my].team === team) m.mine = (m.mine || 0) + 1; cheer(team, m.touch); if (m.gold) m.t = 0; };
    const finish = () => {
      phase = 'over'; const [a, b] = m.score, w = a > b ? 0 : 1, team = m.p[my].team, k = w === team ? 'w' : 'l', s = { ...Store.get('head.stats', {}) }; if (!duo) { s[k] = (s[k] || 0) + 1; s.g = (s.g || 0) + (online ? m.mine || 0 : a); Store.set('head.stats', s); stats(); }
      for (const p of m.p) if (p.team === w) p.cheer = 99; voice(duo ? w : my, duo || k === 'w' ? 'win' : 'lose', 5, 0); if (online) { room.busy = false; if (room.host) push(true); } card(duo ? `${m.p[w].name} wins!` : k === 'w' ? online && m.p.length > 2 ? 'Your team wins!' : 'You win!' : 'You lost', `${a} : ${b}`);
    };
    const hit = (b, nx, ny, vx, vy, e) => { const rx = b.vx - vx, ry = b.vy - vy, d = rx * nx + ry * ny; if (d >= 0) return false; b.vx -= (1 + e) * d * nx; b.vy -= (1 + e) * d * ny; return true; };
    const step1 = dt => {
      const b = m.ball; if (m.goal) { m.goal = guest() ? Math.max(.01, m.goal - dt) : m.goal - dt; if (m.goal <= 0) { m.goal = 0; if (m.t <= 0) return finish(); kickoff(m.last ? -1 : 1); } } else if (m.wait > 0) { m.wait -= dt; } else if (m.t > 0) { m.t -= dt; if (m.t <= 0) { m.t = 0; if (guest()) return; if (m.score[0] !== m.score[1]) return finish(); m.gold = true; m.t = 1e6; } }
      const live = m.wait <= 0 || m.wait < .9;
      m.p.forEach((p, i) => {
        const c = p.in, cap = m.wait > 0 || m.goal ? 0 : 1; p.vx += (c.x * 5.6 * (p.bot ? LEVELS[level].speed : 1) * cap - p.vx) * Math.min(1, dt * (p.ground ? 14 : 5)); if (c.jump && p.ground && cap) { p.vy = 7.4; p.ground = false; } p.vy -= 18 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; p.ground = true; } p.x = Math.max(-HX + .5, Math.min(HX - .5, p.x));
        p.power = Math.min(1, p.power + dt / 14); p.nod = Math.max(0, p.nod - dt * 4); p.cheer = Math.max(0, p.cheer - dt); p.blaze = Math.max(0, p.blaze - dt); if (c.power && p.power >= 1 && cap) { p.power = 0; p.blaze = 5; tone('point'); }
        if (p.kick > 0) p.kick = Math.max(0, p.kick - dt / .32); else if (c.kick && !p.held && cap) { p.kick = 1; p.kicked = false; } p.held = c.kick;
      });
      for (const p of m.p) for (const q of m.p) { if (p.team || !q.team) continue; const gap = q.x - p.x; if (Math.abs(gap) < .85 && Math.abs(p.y - q.y) < 1.9) { const s = (.85 - Math.abs(gap)) / 2 * (gap < 0 ? -1 : 1); p.x -= s; q.x += s; const v = (p.vx + q.vx) / 2; p.vx = v; q.vx = v; } }
      if (!live) return; const n = 4, h = dt / n; b.fire = Math.max(0, b.fire - dt);
      for (let k = 0; k < n; k++) {
        b.vy -= GRAV * (b.fire ? .25 : 1) * h; b.x += b.vx * h; b.y += b.vy * h; b.spin -= b.vx * h / BALL;
        if (b.y < BALL) { b.y = BALL; if (b.vy < 0) { if (b.vy < -1.5) tone('tick'); b.vy *= -.72; } b.vx *= 1 - h * .9; } if (b.y > 7) { b.y = 7; b.vy = -Math.abs(b.vy) * .6; }
        const inside = Math.abs(b.x) > GOALX && b.y < GOALH; if (Math.abs(b.x) > HX - BALL) { b.x = Math.sign(b.x) * (HX - BALL); b.vx *= inside ? -.15 : -.7; }
        for (const s of [-1, 1]) {                           // the bar is a rod along the goal's top front edge; its roof slopes play back
          const dx = b.x - s * GOALX, dy = b.y - GOALH, d = Math.hypot(dx, dy); if (d < BALL + .06) { hit(b, dx / d, dy / d, 0, 0, .7) && tone('tick'); b.x = s * GOALX + dx / d * (BALL + .06); b.y = GOALH + dy / d * (BALL + .06); }
          if (s * b.x > GOALX && Math.abs(b.y - GOALH) < BALL) { const up = b.y > GOALH ? 1 : -1; b.y = GOALH + up * BALL; if (b.vy * up < 0) b.vy *= -.5; if (up > 0) b.vx -= s * 5 * h; }
          if (s * b.x > GOALX + BALL && b.y < GOALH - .1 && !m.goal) score(s > 0 ? 0 : 1);
        }
        b.free = Math.max(0, (b.free || 0) - h); if (!b.free) for (const [n1, o] of m.p.entries()) {
          o.on = Math.max(0, (o.on || 0) - h);
          const hx = o.x + o.s * .04, hy = o.y + 1.64, touch = (cx, cy, r, e, lift) => { const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy) || .01; if (d >= r + BALL) return false; o.on = .09; b.x = cx + dx / d * (r + BALL); b.y = cy + dy / d * (r + BALL); if (hit(b, dx / d, dy / d, o.vx, o.vy, e)) { b.vx += o.s * lift; b.vy += lift * .8; m.touch = n1; return true; } return false; };
          if (touch(hx, hy, HEAD, .55, 1.3)) { o.nod = 1; if (!quiet && (!o.quiet || performance.now() - o.quiet > 120)) tone('tick'); if (!quiet) o.quiet = performance.now(); if (o.blaze) { o.blaze = 0; b.fire = 1.1; b.vx = o.s * 17; b.vy = 1.5; } }
          for (const y of [.35, .95]) touch(o.x, o.y + y, .27, .2, .2);
          if (o.kick > .2 && o.kick < .95 && !o.kicked) { const fx = o.x + o.s * .55, fy = o.y + .5; if (Math.hypot(b.x - fx, b.y - fy) < .85) { o.kicked = true; m.touch = n1; const hot = o.blaze > 0; o.blaze = 0; b.fire = hot ? 1.1 : 0; b.vx = o.s * (hot ? 18 : 9.4) + o.vx * .35; b.vy = hot ? 3 : 6.9 + Math.sin(b.x * 13) * .7; tone('point'); } }
        }
        // squeezed between two players: after a moment it pops straight up over their heads
        const pair = m.p.filter(o => o.on > 0); if (!b.free && pair.length > 1 && Math.abs(pair[0].x - pair[1].x) < 1.5 && Math.abs(b.vx) + Math.abs(b.vy) < 6) b.pin = (b.pin || 0) + h; else b.pin = Math.max(0, (b.pin || 0) - h * 2);
        if (b.pin > .14) { b.pin = 0; b.free = .42; b.fire = 0; b.x = (pair[0].x + pair[1].x) / 2; b.vx = 0; b.vy = Math.sqrt(2 * GRAV * Math.max(2.2, 4.9 - b.y)); for (const o of m.p) o.on = 0; tone('point'); }
        const v = Math.hypot(b.vx, b.vy), top = b.fire ? 19 : 14; if (v > top) { b.vx *= top / v; b.vy *= top / v; }
      }
      if (Math.abs(b.vx) + Math.abs(b.vy) < .4 && b.y < .5) { b.still += dt; if (b.still > 3 && !guest()) kickoff(0); } else b.still = 0;                  // never stuck for long
      if (!m.goal && Math.abs(b.x) > GOALX - .7 && b.y > GOALH && b.y < GOALH + .8 && !m.near) { m.near = 3; voice(m.p.findIndex(p => p.team === (b.x > 0 ? 0 : 1)), 'miss', 1, 7); } m.near = Math.max(0, (m.near || 0) - dt);
    };
    const brain = (p, dt) => {                               // a computer player; it thinks as if its own goal were on the right
      const f = -p.s, b = m.ball, bx = b.x * f, px = p.x * f, k = LEVELS[level], a = p.ai, c = p.in; a.t -= dt; c.jump = c.kick = c.power = false; const mate = m.p.find(q => q !== p && q.team === p.team);
      if (a.t <= 0) {
        a.t = k.think * (.6 + Math.random() * .8); let x = bx, vx = b.vx * f, y = b.y, vy = b.vy; for (let i = 0; i < 24 && y > 1.9; i++) { vy -= GRAV * .03; x += vx * .03; y += vy * .03; } a.x = x + .42 + (Math.random() - .5) * 2 * k.miss;
        if (bx > px + .2) a.x = Math.min(HX - .6, bx + 1); else if (bx < -2.5 && b.vx * f < 1) a.x = Math.max(.6, Math.min(3, a.x + 3)); if (mate && Math.abs(mate.x * f - bx) < Math.abs(px - bx) - .3) a.x = Math.max(3.4, Math.min(5.6, bx + 3)); a.go = Math.random() > k.miss * .6;
      }
      const d = a.x - px, dx = bx - px, near = Math.abs(dx) < 1.15; c.x = (Math.abs(d) < .12 ? 0 : Math.max(-1, Math.min(1, d * 3))) * f; if (a.go && near && b.y > 2.15 && b.y < 3.8 && b.vy < 2) c.jump = true; if (bx > px && near && b.y < 2) c.jump = true; if (a.go && dx < .15 && dx > -1.3 && b.y - p.y < 1.2) c.kick = !p.held; if (p.power >= 1 && a.go && near && bx < px) c.power = true;
    };

    /* ---- online: the host decides, guests run the same rules ahead of time so their own player answers at once ---- */
    const F = ['x', 'y', 'vx', 'vy', 'kick', 'nod', 'power', 'blaze', 'cheer'], r3 = v => Math.round(v * 1000) / 1000;
    const push = over => { const b = m.ball; room.all({ t: 's', no: m.no, b: [b.x, b.y, b.vx, b.vy, b.fire, b.spin, b.free || 0].map(r3), p: m.p.map(p => [...F.map(k => r3(p[k])), +p.ground | +p.kicked << 1 | +!!p.held << 2 | +!!p.in.jump << 3 | +!!p.in.kick << 4 | +!!p.bot << 5, r3(p.in.x), p.ack || 0]), sc: m.score, tm: r3(m.t), w: r3(m.wait), g: r3(m.goal), by: m.by, gold: +m.gold, over: +!!over }); };
    const data = (d, id) => {
      if (room?.host) { if (d.t !== 'i' || !online || !m) return; const p = m.p.find(q => q.id === id && !q.bot); if (!p || d.n < p.ack) return; p.ack = Room.num(d.n); p.in.x = Room.num(d.x, -1, 1); for (const [k, v] of [['jump', d.j], ['kick', d.k], ['power', d.w]]) { p.in[k] = v === 1; if (v === 1) (p.tap ||= {})[k] = true; } return; }   // tap: a press shorter than one step still counts
      if (d.t === 'go' && Array.isArray(d.list)) { online = true; duo = false; setup(d.list.slice(0, 4).map(q => ({ id: Room.num(q?.id), name: Room.clean(q?.name), who: Room.num(q?.who, 0, 3) | 0, team: q?.team ? 1 : 0, bot: !!q?.bot }))); m.no = d.no; return; }
      if (d.t === 'room') { if (online) toRoom(); return; }
      if (d.t !== 's' || !m || !online || d.no !== m.no || phase !== 'play' || !Array.isArray(d.p) || d.p.length !== m.p.length || !Array.isArray(d.b)) return;
      const b = m.ball, was = [b, ...m.p].map(o => [o.x + o.ox, o.y + o.oy]), before = m.score.join(); [b.x, b.y, b.vx, b.vy, b.fire, b.spin, b.free] = d.b.map(v => Room.num(v)); const live = m.p[my].in, mineNow = { ...live };
      d.p.forEach((q, i) => { const p = m.p[i], z = p.cheer; F.forEach((k, n) => { p[k] = Room.num(q[n]); }); const f = Room.num(q[F.length]); p.ground = !!(f & 1); p.kicked = !!(f & 2); p.held = !!(f & 4); p.bot = !!(f & 32); if (i !== my) { p.in = { x: Room.num(q[F.length + 1], -1, 1), jump: !!(f & 8), kick: !!(f & 16), power: false }; } else ack = Room.num(q[F.length + 2]); if (z > p.cheer && d.g) p.cheer = z; });
      m.score = [Room.num(d.sc?.[0]), Room.num(d.sc?.[1])]; m.t = Room.num(d.tm); m.wait = Room.num(d.w); m.goal = Room.num(d.g); m.gold = !!d.gold;
      if (m.score.join() !== before) { const old = before.split(',').map(Number), t = m.score[0] > old[0] ? 0 : 1; if (d.by === my) m.mine = (m.mine || 0) + 1; cheer(t, Room.num(d.by)); }
      if (d.over) { finish(); return; }
      past = past.filter(h => h.n > ack); if (past.length > 45) past = past.slice(-45); quiet = true; for (const h of past) { m.p[my].in = { ...h.i }; step1(1 / 60); } quiet = false; m.p[my].in = Object.assign(live, mineNow);
      [b, ...m.p].forEach((o, i) => { o.ox = was[i][0] - o.x; o.oy = was[i][1] - o.y; if (Math.hypot(o.ox, o.oy) > 1.6) o.ox = o.oy = 0; });
    };
    let owed = 0, clockAt = 0;
    const advance = () => {                                  // fixed steps of 1/60 second
      const t = performance.now(); owed += Math.min(.25, (t - clockAt) / 1000); clockAt = t; if (phase !== 'play' || !m) { owed = 0; return; }
      while (owed >= 1 / 60 && phase === 'play') {
        owed -= 1 / 60; if (guest()) past.push({ n: ++seq, i: { ...m.p[my].in } }); else for (const p of m.p) { if (p.bot) brain(p, 1 / 60); if (p.tap) { p.keep = { ...p.in }; Object.assign(p.in, p.tap); } }
        step1(1 / 60); for (const p of m.p) if (p.tap && p.keep) { Object.assign(p.in, p.keep); p.tap = p.keep = null; }
      }
      if (!online || phase !== 'play') return; if (room.host) { if (t - sentAt > 32) { sentAt = t; push(); } return; }
      const i = m.p[my].in, key = [i.x, i.jump, i.kick, i.power].join(); if (key !== sent || t - sentAt > 32) { sent = key; sentAt = t; room.send({ t: 'i', n: seq, x: i.x, j: +i.jump, k: +i.kick, w: +i.power }); }
    };

    /* ---- 3D stadium ---- */
    let crowdT = 0; const crowd = n => { crowdT = Math.max(crowdT, n); };
    const build = () => {
      const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z), r = new T.WebGLRenderer({ antialias: !Quality.low, powerPreference: 'high-performance' }), scene = new T.Scene(), cam = new T.PerspectiveCamera(34, 1, .1, 150); let ratio = Quality.ratio;
      r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.1 * Store.get('bright', 100) / 100; r.shadowMap.enabled = true; r.shadowMap.type = Quality.low ? T.BasicShadowMap : T.PCFSoftShadowMap; scene.background = new T.Color('#0c1430'); scene.fog = new T.Fog('#16204a', 26, 70); scene.add(new T.HemisphereLight('#b9ccff', '#39502c', 1.5));
      const sun = new T.DirectionalLight('#fff4de', 2.9); sun.position.set(-5, 13, 9); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 8, bottom: -4, far: 34 }); sun.shadow.bias = -.0008; scene.add(sun); const rim = new T.DirectionalLight('#8fb2ff', 1.6); rim.position.set(6, 7, -9); scene.add(rim);
      const pic = (w, h, f) => { const k = document.createElement('canvas'); k.width = w; k.height = h; f(k.getContext('2d'), w, h); const t = new T.CanvasTexture(k); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }, mat = (o) => Quality.mat({ roughness: .8, ...o }), box = (w, h, d, x, y, z, o) => { const q = new T.Mesh(new T.BoxGeometry(w, h, d), mat(o)); q.position.set(x, y, z); q.receiveShadow = true; scene.add(q); return q; };
      const grass = Surfaces.mat('grass', { repeat: 11 }), cutting = grass.onBeforeCompile; grass.onBeforeCompile = q => { cutting(q); q.fragmentShader = q.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb*=mix(vec3(.8,.86,.72),vec3(1.22,1.3,1.05),step(.5,fract(vMapUv.x)));'); }; grass.customProgramCacheKey = () => 'pitch';
      const floor = new T.Mesh(new T.PlaneGeometry(44, 22), grass); floor.rotation.x = -Math.PI / 2; floor.position.z = -4; floor.receiveShadow = true; scene.add(floor); const line = (w, d, x, z) => box(w, .012, d, x, .006, z, { color: '#f4f8ee', roughness: 1 }); line(.09, 5.4, 0, 0); line(2 * GOALX, .09, 0, 2.7); line(2 * GOALX, .09, 0, -2.7); for (const s of [-1, 1]) line(.09, 5.4, s * GOALX, 0); const ring = new T.Mesh(new T.RingGeometry(1.1, 1.19, 48), mat({ color: '#f4f8ee', roughness: 1 })); ring.rotation.x = -Math.PI / 2; ring.position.y = .013; scene.add(ring);
      const net = pic(256, 256, x => { x.clearRect(0, 0, 256, 256); x.strokeStyle = '#ffffffd0'; x.lineWidth = 3; for (let i = 0; i <= 256; i += 21.33) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); } }), mesh = new T.MeshBasicMaterial({ map: net, transparent: true, side: T.DoubleSide, depthWrite: false, opacity: .75 }), white = mat({ color: '#ffffff', roughness: .35 }), rod = (a, b, t = .055) => { const g = new T.Mesh(new T.CylinderGeometry(t, t, a.distanceTo(b), 14), white); g.position.copy(a).add(b).multiplyScalar(.5); g.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); g.castShadow = true; scene.add(g); }, sheet = (a, b, c, d) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([a, b, c, a, c, d].flatMap(v => v.toArray()), 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)); scene.add(new T.Mesh(g, mesh)); };
      for (const s of [-1, 1]) { const x = s * GOALX, X = s * HX, Z = 1.35; for (const z of [-Z, Z]) { rod(V(x, 0, z), V(x, GOALH, z)); rod(V(x, GOALH, z), V(X, GOALH, z), .03); rod(V(X, 0, z), V(X, GOALH, z), .03); sheet(V(x, 0, z), V(X, 0, z), V(X, GOALH, z), V(x, GOALH, z)); } rod(V(x, GOALH, -Z), V(x, GOALH, Z)); rod(V(X, GOALH, -Z), V(X, GOALH, Z), .03); sheet(V(X, 0, -Z), V(X, 0, Z), V(X, GOALH, Z), V(X, GOALH, -Z)); sheet(V(x, GOALH, -Z), V(X, GOALH, -Z), V(X, GOALH, Z), V(x, GOALH, Z)); }
      const ads = pic(2048, 96, (x, w, h) => { const t = ['SQUADPLAY', 'BARISHAL', 'HEAD BALL', 'MADE BY TOUKIR'], col = ['#e2352b', '#0b6b4d', '#ffc233', '#23408f']; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 54px "Chakra Petch","Baloo Da 2",sans-serif'; t.forEach((s, i) => { x.fillStyle = col[i]; x.fillRect(i * w / 4, 0, w / 4, h); x.fillStyle = i === 2 ? '#2b0f33' : '#fff'; x.fillText(s, (i + .5) * w / 4, h / 2 + 4); }); }); const board = new T.Mesh(new T.BoxGeometry(22, 1.03, .12), Quality.mat({ map: ads, emissive: '#ffffff', emissiveMap: ads, emissiveIntensity: .5 })); board.position.set(0, .52, -4.6); scene.add(board);
      const stand = new T.InstancedMesh(new T.CapsuleGeometry(.2, .32, 3, 8), mat({ roughness: 1 }), 760), skin = new T.InstancedMesh(new T.SphereGeometry(.15, 8, 6), mat({ roughness: 1 }), 760), seats = [], M = new T.Matrix4(), col = new T.Color(), SK = ['#c48a62', '#8d5a3b', '#e0ac82', '#6f452d'], CL = ['#5b9bff', '#ff7a45', '#f4f4f4', '#0b6b4d', '#d8323c', '#ffc233', '#3a3f52', '#8c98b3']; for (let i = 0; i < 760; i++) { const row = Math.floor(i / 76), x = (i % 76 - 37.5) * .5 + (row % 2) * .25; seats.push([x + (Math.random() - .5) * .12, 1.35 + row * .52, -6.4 - row * .85, Math.random() * 6]); stand.setColorAt(i, col.set(CL[Math.floor(Math.random() * 8)]).multiplyScalar(.42)); skin.setColorAt(i, col.set(SK[Math.floor(Math.random() * 4)]).multiplyScalar(.5)); } scene.add(stand, skin); for (let i = 0; i < 10; i++) box(42, .52, .85, 0, .6 + i * .52, -6.4 - i * .85, { color: i % 2 ? '#39425f' : '#434d6e' }); box(44, 1, .3, 0, .5, -5.9, { color: '#2a3150' });
      for (const x of [-15, 15]) { box(.4, 13, .4, x, 6.5, -17, { color: '#4a5270' }); const l = new T.Mesh(new T.PlaneGeometry(4.6, 2.4), new T.MeshBasicMaterial({ color: '#fffbe9', fog: false, map: pic(128, 64, k => { k.fillStyle = '#5a628a'; k.fillRect(0, 0, 128, 64); k.fillStyle = '#fff'; for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { k.beginPath(); k.arc(11 + i * 21, 11 + j * 21, 8, 0, 7); k.fill(); } }) })); l.position.set(x, 13, -16.7); scene.add(l); }
      const phi = (1 + Math.sqrt(5)) / 2, ico = [[0, 1, phi], [0, -1, phi], [0, 1, -phi], [0, -1, -phi], [1, phi, 0], [-1, phi, 0], [1, -phi, 0], [-1, -phi, 0], [phi, 0, 1], [-phi, 0, 1], [phi, 0, -1], [-phi, 0, -1]].map(v => V(...v).normalize()), skinMap = pic(512, 256, (x, w, h) => { const d = x.createImageData(w, h), v = V(0, 0, 0); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = i / w * 2 * Math.PI, e = j / h * Math.PI; v.set(-Math.cos(a) * Math.sin(e), Math.cos(e), Math.sin(a) * Math.sin(e)); const s = ico.map(q => q.dot(v)).sort((m1, m2) => m2 - m1), g = s[0] > .93 ? 26 : s[0] - s[1] < .022 && s[0] < .945 ? 120 : 246; d.data.set([g, g, g + (g < 100 ? 8 : 0), 255], (j * w + i) * 4); } x.putImageData(d, 0, 0); });
      const ball = new T.Mesh(new T.SphereGeometry(BALL, 32, 24), mat({ map: skinMap, roughness: .45 })); ball.castShadow = true; scene.add(ball); const glow = new T.Sprite(new T.SpriteMaterial({ map: pic(128, 128, x => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, '#fff6c0'); g.addColorStop(.35, '#ff9a2ecc'); g.addColorStop(1, '#ff3a0000'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }), blending: T.AdditiveBlending, depthWrite: false, transparent: true })), tail = Array.from({ length: 9 }, () => { const s = glow.clone(); s.material = glow.material.clone(); s.visible = false; scene.add(s); return s; }), aura = [0, 1, 2, 3].map(() => { const s = glow.clone(); s.material = glow.material.clone(); s.material.opacity = .55; s.visible = false; scene.add(s); return s; }), trail = [];
      const men = [null, null, null, null], E = new T.Euler(), dq = (x, y, z) => new T.Quaternion().setFromEuler(E.set(x, y, z, 'YXZ')), HS = 1.16;
      const wipe = i => { const q = men[i]; if (!q) return; scene.remove(q.f.root); if (q.tag) scene.remove(q.tag); q.f.dispose(); men[i] = null; aura[i].visible = false; };
      const sign = (text, team, mine) => { const t = pic(256, 64, x => { x.font = '700 34px "Chakra Petch","Baloo Da 2",sans-serif'; x.textAlign = 'center'; x.lineWidth = 7; x.lineJoin = 'round'; x.strokeStyle = 'rgba(0,0,0,.8)'; x.strokeText(text, 128, 38); x.fillStyle = mine ? '#ffe15a' : team ? '#ffb266' : '#8cc6ff'; x.fillText(text, 128, 38); if (mine) { x.beginPath(); x.moveTo(116, 48); x.lineTo(140, 48); x.lineTo(128, 63); x.fill(); } }), s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false, toneMapped: false })); s.scale.set(1.9, .475, 1); s.renderOrder = 5; scene.add(s); return s; };
      const man = (i, p) => { const id = CAST[p.who].id, key = [id, p.team, p.sign || ''].join(); if (men[i]?.key === key) return men[i]; wipe(i); const f = People.make(id, SHIRT[p.team], true); f.shadow(true); f.curl('L', .35, .15); f.curl('R', .35, .15); f.root.scale.setScalar(.98); scene.add(f.root); return men[i] = { key, f, tag: p.sign ? sign(p.sign, p.team, i === my) : null }; };
      const pose = (i, p, face, dt, calm) => {
        const { f, tag } = man(i, p), B = f.B, sex = CAST[p.who].sex, go = Math.min(1, Math.abs(p.vx) / 3.2), fwd = p.vx * p.s; p.phase += dt * Math.abs(p.vx) / 1.95 * (fwd < -.3 ? -1 : 1); const tm = performance.now() / 1000;
        f.sample('idle', tm / 2.733 + i * .4); if (go > .02) f.sample(sex === 'f' ? 'runf' : 'run', p.phase, go); if (p.cheer > 0) f.sample(sex === 'f' ? 'cheerf' : 'cheer', tm / (sex === 'f' ? 3.167 : 4.2), Math.min(1, p.cheer * 4)); f.all();
        const turn = wrapFace(p, face, dt); if (p.kick > 0) { const k = 1 - p.kick, w = k < .28 ? -k / .28 * .75 : -.75 + Math.min(1, (k - .28) / .3) * 2.35 - Math.max(0, (k - .6) / .4) * 1.5, c = B['R Thigh'], q = B['R Calf'], th = dq(w, 0, 0); f.setD(B.Spine2, dq(-w * .16, w * .22, 0).multiply(B.Spine2.q.clone().multiply(B.Spine2.rq.clone().invert()))); for (const n of ['Neck', 'Head', 'L Clavicle', 'L UpperArm', 'L Forearm', 'L Hand', 'R Clavicle', 'R UpperArm', 'R Forearm', 'R Hand']) f.fk(B[n]); f.setD(c, th); f.setD(q, dq(w - (w < 0 ? .9 : .25 * (1 - w / 1.6)), 0, 0)); f.fk(B['R Foot']); f.fk(B['R Toe0']); }
        if (!p.ground) { for (const [s, a, b] of [['L', .75, -.35], ['R', .15, -.95]]) { if (s === 'R' && p.kick > 0) continue; f.setD(B[s + ' Thigh'], dq(a, 0, 0)); f.setD(B[s + ' Calf'], dq(b, 0, 0)); f.fk(B[s + ' Foot']); f.fk(B[s + ' Toe0']); } for (const s of ['L', 'R']) { const k = s === 'L' ? -1 : 1; f.setD(B[s + ' UpperArm'], dq(0, 0, k * .75)); f.fk(B[s + ' Forearm']); f.fk(B[s + ' Hand']); } }
        const nod = Math.sin(Math.min(1, p.nod) * Math.PI); f.setD(B.Head, dq(-nod * .5 + (calm ? 0 : Math.max(-.2, Math.min(.45, (m.ball.y - p.y - 1.9) * .16))), 0, 0)); f.write(); B.Head.o.scale.setScalar(HS); f.root.rotation.y = turn; const X = p.x + p.ox, Y = p.y + p.oy; f.root.position.set(X, Y, p.z); if (tag) tag.position.set(X, Y + 2.16, p.z); aura[i].visible = p.blaze > 0; if (p.blaze > 0) { aura[i].position.set(X, Y + 1.1, p.z - .35); aura[i].scale.setScalar(3 + Math.sin(tm * 18) * .3); }
      };
      const wrapFace = (p, face, dt) => { p.face ??= face; p.face += Math.atan2(Math.sin(face - p.face), Math.cos(face - p.face)) * Math.min(1, dt * 10); return p.face; };
      const people2 = dt => { crowdT = Math.max(0, crowdT - dt * .35); const t = performance.now() / 1000, hop = .04 + crowdT * .32; seats.forEach(([x, y, z, o], i) => { const h = Math.abs(Math.sin(t * (2.2 + crowdT * 5) + o)) * hop; M.makeTranslation(x, y + h, z); stand.setMatrixAt(i, M); M.makeTranslation(x, y + .48 + h, z); skin.setMatrixAt(i, M); }); stand.instanceMatrix.needsUpdate = skin.instanceMatrix.needsUpdate = true; };
      let W = 1, H = 1, tick = 0, camX = 0; stand.frustumCulled = skin.frustumCulled = false; const model = person({ who: 0, team: 0 }); model.face = Math.PI;
      const size = (w, h) => { W = Math.max(1, w); H = Math.max(1, h); r.setPixelRatio(ratio); r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }, sharp = () => { ratio = Quality.ratio; size(W, H); }; Quality.live = sharp;
      return {
        canvas: r.domElement, size,
        menu(dt) { m ||= { ball: { x: 0, y: 1, vx: 0, vy: 0, spin: 0 }, p: [] }; const i = 0, t = performance.now() / 1000; model.who = who[step === 1 ? 1 : 0]; model.team = step === 1 ? 1 : 0; model.x = 0; model.cheer = 0; model.face = Math.PI + Math.sin(t * .8) * .7; pose(i, model, model.face, dt, true); for (const n of [1, 2, 3]) wipe(n); ball.position.set(.62, BALL, .5); ball.rotation.y = t * .3; for (const s of tail) s.visible = false; people2(dt); cam.fov = 34; cam.updateProjectionMatrix(); cam.position.set(0, 1.3, 5.3); cam.lookAt(0, .98, 0); r.render(scene, cam); },
        draw(dt) {
         
          for (let i = m.p.length; i < 4; i++) wipe(i); const ease = Math.exp(-dt * 14); for (const o of [m.ball, ...m.p]) { o.ox *= ease; o.oy *= ease; }
          m.p.forEach((p, i) => { const face = p.cheer > 0 ? Math.PI : p.s > 0 ? -Math.PI / 2 - .62 : Math.PI / 2 + .62; pose(i, p, face, dt); }); const b = m.ball; ball.position.set(b.x + b.ox, b.y + b.oy, 0); ball.rotation.z = b.spin; trail.unshift([b.x + b.ox, b.y + b.oy]); trail.length = Math.min(trail.length, 9); tail.forEach((s, i) => { const q = trail[i]; s.visible = b.fire > 0 && !!q; if (s.visible) { s.position.set(q[0], q[1], .05); s.scale.setScalar(1.5 - i * .13); s.material.opacity = .9 - i * .09; } });
          if (++tick % 2) people2(dt * 2); const need = Math.max(2 * Math.atan(3.1 / 13), 2 * Math.atan((HX + .55) / 13 / cam.aspect)) * 180 / Math.PI; cam.fov = Math.min(70, need); cam.updateProjectionMatrix(); camX += ((b.x + b.ox) * .06 - camX) * Math.min(1, dt * 3); cam.position.set(camX, 2.9, 13); cam.lookAt(camX * .6, 2.5, 0); r.render(scene, cam);
        },
        dispose() { if (Quality.live === sharp) Quality.live = null; for (const q of men) q?.f.dispose(); r.dispose(); r.forceContextLoss?.(); r.domElement.remove(); }
      };
    };

    /* ---- screen and controls ---- */
    const ARROW = { left: 'M4 12L16 4v16z', right: 'M20 12L8 20V4z', jump: 'M12 3l8 9h-5v8H9v-8H4z', kick: 'M4 4h5l2 8 9 4v4H8L4 12z', power: 'M13 1L4 14h6l-2 9 10-14h-6z' };
    const press = (i, k, on) => { if (!m) return; const c = m.p[i].in; if (k === 'left' || k === 'right') { m.p[i][k] = on; c.x = (m.p[i].right ? 1 : 0) - (m.p[i].left ? 1 : 0); } else c[k] = on; };
    const open = () => {
      if (stage) return; stage = Arena.open(view.canvas, (w, h) => view.size(w, h)); const box = stage.el; box.classList.add('head'); const d = c => el('div', { className: c }); ui = { score: d('score'), msg: d('tip'), mid: d('mid'), pow: [d('pow blue'), d('pow orange')] }; ui.mid.hidden = true; ui.pow.forEach((p, i) => p.append(el('span', { textContent: m.p.filter(q => q.team === i).map(q => q.name).join(', ') }), el('i')));
      if (online) m.p.forEach(p => { p.sign = p.name; });
      const bars = el('button', { type: 'button', className: 'pad menu', innerHTML: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 5h18v3H3zM3 10.500h18v3H3zM3 16h18v3H3z"/></svg>', onclick: pause }); bars.setAttribute('aria-label', 'Menu'); box.append(ui.score, ...ui.pow, ui.msg, bars);
      if (Arena.touch) { const put = (i, k, cls) => { const b = el('button', { type: 'button', className: `pad ${cls}`, innerHTML: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${ARROW[k]}"/></svg>` }); b.setAttribute('aria-label', (duo ? `Player ${i + 1} ` : '') + k); b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); press(i, k, true); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { b.classList.remove('on'); press(i, k, false); }); box.append(b); }; if (duo) for (const i of [0, 1]) for (const k of ['left', 'right', 'jump', 'kick', 'power']) put(i, k, `d${i} ${k}`); else for (const k of ['left', 'right', 'jump', 'kick', 'power']) put(my, k, `one ${k}`); }
      box.append(ui.mid); if (!duo) Pads.apply('headball', box); document.activeElement?.blur?.(); addEventListener('keydown', down, true); addEventListener('keyup', upk, true); last = clockAt = performance.now(); owed = 0; raf = requestAnimationFrame(frame);
    };
    const close = () => { if (!stage) return; removeEventListener('keydown', down, true); removeEventListener('keyup', upk, true); cancelAnimationFrame(raf); if (view) poster.append(view.canvas); stage.close(); stage = null; ui = {}; };
    const KEYS = { KeyA: [0, 'left'], KeyD: [0, 'right'], KeyW: [0, 'jump'], KeyS: [0, 'kick'], KeyE: [0, 'power'], ArrowLeft: [1, 'left'], ArrowRight: [1, 'right'], ArrowUp: [1, 'jump'], ArrowDown: [1, 'kick'], Enter: [1, 'power'], Space: [0, 'jump'] };
    const down = e => { if (e.code === 'Escape') { pause(); return; } const k = KEYS[e.code]; if (!k || e.target.closest?.('.mid') && ['Enter', 'Space'].includes(e.code)) return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) press(duo ? k[0] : my, k[1], true); }, upk = e => { const k = KEYS[e.code]; if (k) { press(duo ? k[0] : my, k[1], false); e.stopPropagation(); } };
    const card = (title, text) => {
      GameMenu.clear(ui.mid);
      if (online) { ui.mid.hidden = false; ui.mid.replaceChildren(el('strong', { textContent: title }), el('span', { textContent: text, className: 'count' }), ...(room.host ? [btn('Back to room', () => { room.all({ t: 'room' }); toRoom(); }, 'main')] : [el('span', { textContent: 'The host can start again.' })]), btn('Leave room', () => quit())); return; } ui.mid.hidden = false; ui.mid.replaceChildren(el('strong', { textContent: title }), el('span', { textContent: text, className: 'count' }), btn(phase === 'pause' ? 'Continue' : 'Play again', () => { ui.mid.hidden = true; if (phase === 'pause') { phase = 'play'; last = clockAt = performance.now(); } else begin(line()); }, 'main'), btn('Exit', () => { quit(); })); };
    const toRoom = () => { online = false; stopClock?.(); stopClock = null; room.busy = false; close(); m = null; lobby(); idle(); };
    const calm = () => { if (m) for (const p of m.p) { p.left = p.right = false; Object.assign(p.in, { x: 0, jump: false, kick: false, power: false }); } };
    const pause = () => {
      if (phase !== 'play' || !stage) return; calm(); if (!online) phase = 'pause'; ui.mid.hidden = false;
      GameMenu.fill(ui.mid, { title: online ? 'Menu' : 'Paused', note: online ? 'The match keeps going' : `${m.score[0]} : ${m.score[1]}`, rows: [...GameMenu.graphics(), GameMenu.voices()], go: () => { ui.mid.hidden = true; if (phase === 'pause') { phase = 'play'; last = clockAt = performance.now(); } }, leave: () => quit() });
    };
    const frame = ms => {
      if (!stage) return; raf = requestAnimationFrame(frame); const dt = Math.min(.05, Math.max(.001, (ms - last) / 1000)); last = ms; advance(); if (!stage) return; if (phase === 'over') for (const p of m.p) p.cheer = Math.max(0, p.cheer - dt);
      view.draw(dt); const s = `${m.score.join()}|${m.gold ? 'Golden goal' : Math.ceil(m.t)}`; if (ui.score.dataset.v !== s) { ui.score.dataset.v = s; const c = Math.max(0, Math.ceil(m.t)); ui.score.replaceChildren(el('b', { className: 'blue', textContent: m.score[0] }), el('span', { textContent: m.gold ? 'Golden goal' : `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}` }), el('b', { className: 'orange', textContent: m.score[1] })); }
      ui.pow.forEach((p, i) => { const q = m.p[my].team === i && !duo ? m.p[my] : m.p.find(v => v.team === i); p.lastChild.style.setProperty('--v', (q.blaze > 0 ? 100 : q.power * 100) + '%'); p.classList.toggle('full', q.power >= 1 || q.blaze > 0); }); ui.msg.textContent = m.goal > .02 ? online && m.p[m.by] ? 'GOAL! ' + m.p[m.by].name : 'GOAL!' : m.wait > .15 && phase === 'play' ? 'Ready' : '';
    };
    const idle = () => { cancelAnimationFrame(raf); last = performance.now(); const go = ms => { if (stage || dead || !view) return; raf = requestAnimationFrame(go); if (ms - last < 33) return; const dt = Math.min(.1, (ms - last) / 1000); last = ms; view.menu(dt); }; raf = requestAnimationFrame(go); };
    const watch = new ResizeObserver(() => { if (view && !stage) view.size(poster.clientWidth, poster.clientHeight); });
    (async () => { try { await People.libs(); await Surfaces.load(['grass']); if (dead) return; await People.load(CAST, (n, all) => { loadText = n < all ? `Loading players ${n} of ${all}` : ''; const t = panel.querySelector('.note'); if (t) t.textContent = loadText; }); if (dead) return; view = build(); poster.append(view.canvas); view.size(poster.clientWidth, poster.clientHeight); watch.observe(poster); idle(); granted(); } catch (e) { console.error(e); wish = null; if (!dead) menu('The 3D players did not load. Check your internet and open the game again.'); } })();
    const invited = (/^#headball-([A-Z0-9]{5})$/i.exec(location.hash)?.[1] || '').toUpperCase(), bye = () => { room?.close(); }; if (invited) step = 2; addEventListener('pagehide', bye); menu();
    return { pause() { online ? calm() : pause(); }, destroy() { room?.close(); room = null; stopClock?.(); removeEventListener('pagehide', bye); close(); dead = true; watch.disconnect(); cancelAnimationFrame(raf); view?.dispose(); view = null; } };
  }
});
