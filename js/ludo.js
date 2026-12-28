GAMES.push({
  id: 'ludo', name: 'Ludo', tab: 'Ludo and snakes', hint: '',
  icon: '<rect x="3" y="3" width="34" height="34" rx="6" fill="#fff"/><path d="M3 9a6 6 0 0 1 6-6h7v13H3z" fill="#1c9c4c"/><path d="M24 3h7a6 6 0 0 1 6 6v7H24z" fill="#f6b616"/><path d="M3 24h13v13H9a6 6 0 0 1-6-6z" fill="#dc2f2f"/><path d="M24 24h13v7a6 6 0 0 1-6 6h-7z" fill="#2468dc"/><circle cx="20" cy="20" r="3.500" fill="#11294a"/>',
  summary: () => `Won ${Store.get('ludo.stats', {}).w || 0}`,
  mount(root, api) {
    const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }, btn = UI.btn;
    const COLOR = LudoView.COLOR, W = LudoView.W, SEX = ['m', 'f', 'm', 'f'], WAIT = 15000, wide = el('div', { className: 'ludo' }), mid = el('div', { className: 'lboard' }), panel = el('div', { className: 'lobby' });
    let kind = Store.get('ludo.kind', 'ludo') === 'snake' ? 'snake' : 'ludo', quick = !!Store.get('ludo.quick', false), name = String(Store.get('ludo.name', Store.get('tdm.name', ''))).slice(0, 12), bots = true, size = Math.max(2, Math.min(4, Store.get('ludo.seats', 4) | 0)), told = null;
    let s = null, room = null, online = false, view = 0, phase = 'menu', timer = 0, raf = 0, animAt = 0, animFor = 0, was = null, sel = 0, no = 0, dead = false, tickN = -1;

    /* ---- table: four corners, each with a dice ---- */
    const FACE = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] }, PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
    const corner = n => {                                    // n: 0 bottom left, then clockwise
      const cube = el('span', { className: 'cube' }, ...[1, 2, 3, 4, 5, 6].map(v => el('i', { className: 'f' + v }, ...Array.from({ length: 9 }, (_, i) => el('b', { className: PIPS[v].includes(i) ? 'on' : '' }))))), die = el('button', { type: 'button', className: 'die', onclick: () => tapDie(n) }, cube), who = el('span', { className: 'who' }), rank = el('small'), pic = el('span', { className: 'lpic' }), left = el('b'); pic.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><circle cx="50" cy="50" r="46" pathLength="100"/></svg>'; pic.append(left);
      const box = el('div', { className: 'corner c' + n }, pic, el('div', {}, who, rank), die); return { box, pic, left, key: '', die, cube, who, rank, x: 0, y: 0 };
    };
    const corners = [0, 1, 2, 3].map(corner); wide.append(el('div', { className: 'lrow' }, corners[1].box, corners[2].box), mid, el('div', { className: 'lrow' }, corners[0].box, corners[3].box)); root.append(wide);
    const TOP = 46, [cv, ctx] = makeCanvas(mid, W, W + TOP, 'Ludo board'), K = cv.width / W; ctx.translate(0, TOP); wide.append(panel); const unfit = UI.board(wide, mid, 1, 236);   // the canvas is higher than the board, so that a piece in the top row keeps its head
    const spotOf = seat => corners[((seat - view) % 4 + 4) % 4];
    const turnDie = (c, v, roll) => { const [x, y] = FACE[v]; c.cube.style.opacity = ''; if (roll) { c.x += 720; c.y += 720; } const X = c.x + x, Y = c.y + y; c.cube.style.transition = roll ? 'transform .7s cubic-bezier(.2,.7,.3,1)' : 'none'; c.cube.style.transform = `rotateX(${X}deg) rotateY(${Y}deg)`; };

    /* ---- sounds ---- */
    const synth = (list, noise) => { const ac = api.audio(); if (!ac) return; try {
      for (const [f, at, len, vol = .12, type = 'triangle', to = f] of list || []) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + .02); }
      for (const [at, len, freq, vol, q = 1, swell] of noise || []) { const n = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) { const u = i / d.length; d[i] = (Math.random() * 2 - 1) * (swell ? Math.sin(Math.PI * u) * (.75 + .25 * Math.sin(i / 260)) : (1 - u) ** 3); } const b = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol; b.buffer = n; b.connect(f).connect(g).connect(ac.destination); b.start(ac.currentTime + at); }
    } catch { /* no sound */ } };
    const SFX = {
      dice: (hits, skip) => { const l = hits.map(([t, p]) => [t - skip / 1000, .35 + p * .65]).filter(h => h[0] >= 0); synth(l.map(([t, p]) => [210, t, .07, .11 * p, 'sine', 120]), l.map(([t, p]) => [t, .05, 1500 + Math.random() * 900, .95 * p, 1.6])); }, hop: n => synth([[380 + (n % 7) * 38, 0, .07, .16, 'sine', 620 + (n % 7) * 38]], [[0, .025, 2400, .25, 2]]), out: () => synth([[330, 0, .1, .15], [660, .08, .16, .15]]),
      cut: () => synth([[520, 0, .4, .2, 'sawtooth', 70], [90, 0, .22, .4, 'sine', 45]], [[0, .12, 700, 1, 1]]), hiss: () => synth([[300, .15, .8, .1, 'sawtooth', 60]], [[0, .95, 6200, .8, .8, true]]), climb: () => synth([0, 1, 2, 3, 4, 5, 6, 7].map(i => [392 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12][i] / 12), i * .085, .16, .14])), home: () => synth([[523, 0, .2, .15], [659, .1, .2, .15], [784, .2, .2, .15], [1046, .3, .4, .15]]), six: () => synth([[880, 0, .12, .1], [1175, .1, .2, .1]]), turn: () => synth([[700, 0, .09, .09, 'sine']])
    };
    const say = (i, kind, rank = 2, gap = 2) => { if (s?.p[i]) People.say(api.audio(), SEX[s.p[i].seat], kind, { rank, gap }); };

    /* ---- where things are ---- */
    const spot = (i, t, pos) => { const p = s.p[i]; return s.kind === 'snake' ? LudoView.snakeSpot(pos, p.seat) : LudoView.ludoSpot(p.seat, pos, t, view); };
    const steps = ev => ev.from < 0 ? 1 : ev.to - ev.from, STEP = 165, JUMP = 1050, BACK = 620;
    const span = ev => !ev ? 0 : ev.k === 'roll' ? 0 : steps(ev) * STEP * (ev.from < 0 ? 2 : 1) + (ev.cut.length ? BACK : 0) + (ev.jump ? JUMP : 0) + 90;
    const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], ease = u => u * u * (3 - 2 * u);
    const mine = i => !!s && !s.p[i].bot && (!online || s.p[i].id === room?.me), quiet = () => performance.now() - animAt >= animFor;
    const canPick = () => phase === 'play' && s.ph === 'move' && mine(s.turn) && s.opts.length > 0 && quiet();
    const draw = () => {
      ctx.clearRect(0, -TOP, W, W + TOP); const k = s ? s.kind : kind; LudoView.board(ctx, k, view, K); if (!s) return; const now = performance.now(), dt = now - animAt, ev = s.ev?.k === 'move' && dt < animFor ? s.ev : null, list = [];
      if (s.kind !== 'snake' && phase === 'play') { const c = ((s.p[s.turn].seat - view) % 4 + 4) % 4, [x, y] = LudoView.spin([3, 12], c); ctx.strokeStyle = `rgba(255,255,255,${.45 + .4 * Math.sin(now / 260)})`; ctx.lineWidth = 7; ctx.strokeRect(x * 40 - 114, y * 40 - 114, 228, 228); }
      const walk = ev ? steps(ev) * STEP * (ev.from < 0 ? 2 : 1) : 0, pick = canPick();
      s.p.forEach((p, i) => p.pos.forEach((pos, t) => {
        const q = { i, t, seat: p.seat, lift: 0, size: s.kind === 'snake' ? .92 : .84, live: pick && i === s.turn && s.opts.includes(t), rest: pos };
        if (ev && ev.i === i && ev.t === t) {
          q.rest = null; if (dt < walk) { const u = ev.from < 0 ? dt / walk : dt / STEP, n = ev.from < 0 ? 0 : Math.floor(u), f = u - n, a = spot(i, t, ev.from < 0 ? ev.from : ev.from + n), b = spot(i, t, ev.from < 0 ? 0 : ev.from + n + 1); [q.x, q.y] = mix(a, b, ease(Math.min(1, f))); q.lift = Math.sin(f * Math.PI) * (ev.from < 0 ? 50 : 17); q.size *= 1.12; const h = ev.from < 0 ? 0 : n; if (h !== tickN) { tickN = h; ev.from < 0 ? SFX.out() : SFX.hop(n); } }
          else if (ev.jump) { const u = Math.min(1, (dt - walk) / JUMP); [q.x, q.y] = ev.jump < ev.to ? LudoView.slide[ev.to](ease(u)) : mix(spot(i, t, ev.to), spot(i, t, ev.jump), ease(u)); if (ev.jump > ev.to) q.lift = Math.abs(Math.sin(u * TAU4)) * 7; if (tickN < 90) { tickN = 99; if (ev.jump < ev.to) { SFX.hiss(); say(i, 'bite', 3, 0); } else { SFX.climb(); say(i, 'climb', 3, 0); } } }
          else [q.x, q.y] = spot(i, t, pos);
        } else { const c = ev?.cut.find(c => c[0] === i && c[1] === t); if (c) { q.rest = null; const a = spot(i, t, c[2]); if (dt < walk) [q.x, q.y] = a; else { const u = Math.min(1, (dt - walk) / BACK); [q.x, q.y] = mix(a, spot(i, t, -1), ease(u)); q.lift = Math.sin(u * Math.PI) * 90; if (tickN < 90) { tickN = 99; SFX.cut(); say(ev.i, 'cut', 3, 0); hurt = i; } } } }
        if (q.x === undefined) [q.x, q.y] = spot(i, t, pos); list.push(q);
      }));
      const heaps = new Map(); for (const q of list) if (q.rest !== null && !(s.kind !== 'snake' && q.rest === 56) && q.rest >= (s.kind === 'snake' ? 1 : 0)) { const key = Math.round(q.x) + ',' + Math.round(q.y); heaps.has(key) ? heaps.get(key).push(q) : heaps.set(key, [q]); }
      for (const h of heaps.values()) if (h.length > 1) h.forEach((q, n) => { const m = h.length, g = s.kind === 'snake' ? 15 : 9; q.x += (n % 2 ? 1 : -1) * g * (m > 2 || n < 2 ? 1 : 0); q.y += m > 2 ? (n < 2 ? -g * .7 : g * .7) : 0; q.size *= m > 2 ? .68 : .8; });
      list.forEach(q => { if (q.rest === 56 && s.kind !== 'snake') q.size = .5; }); list.sort((a, b) => (a.lift > 20) - (b.lift > 20) || a.y - b.y); const lives = list.filter(q => q.live); spots = lives.map(q => ({ t: q.t, x: q.x, y: q.y - 14 * q.size }));
      const chosen = keyed ? s.opts[sel % s.opts.length] : -1;
      for (const q of list) { if (q.live) { ctx.save(); ctx.translate(q.x, q.y + 3); ctx.rotate(now / 500); ctx.setLineDash([9, 6]); ctx.lineWidth = q.t === chosen ? 7 : 4; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 21 * Math.max(.8, q.size), 0, 7); ctx.stroke(); ctx.lineWidth -= 2; ctx.strokeStyle = '#11294a'; ctx.beginPath(); ctx.arc(0, 0, 21 * Math.max(.8, q.size), 0, 7); ctx.stroke(); ctx.restore(); q.lift += Math.abs(Math.sin(now / 210)) * 7; } LudoView.piece(ctx, q.seat, q.x, q.y, q.size, q.lift); }
      if (cast) { const [hx, hy] = LudoView.spin([-.2, 14.6], cast.d.corner); if (!Dice.draw(ctx, cast.d, now - cast.at, [hx * 40, hy * 40], cast.low)) cast = null; }
      if (ev === null && s.ev?.k === 'move' && hurt >= 0) hurt = -1;
    };
    const TAU4 = Math.PI * 5; let spots = [], hurt = -1, cast = null, keyed = false;
    // 15 seconds for a turn: the ring round the picture runs down
    let turnEnd = 0; const wheel = () => { turnEnd = phase === 'play' && s && !s.p[s.turn].rank && (s.ph === 'roll' || s.ph === 'move' && s.opts.some(t => s.p[s.turn].pos[t] !== s.p[s.turn].pos[s.opts[0]])) ? animAt + animFor + WAIT : 0; };
    const tick = () => { const now = performance.now(), i = turnEnd ? corners.indexOf(spotOf(s.p[s.turn].seat)) : -1, ms = Math.max(0, Math.min(WAIT, turnEnd - now)), sec = String(Math.ceil(ms / 1000)); corners.forEach((c, n) => { const t = n === i ? sec : ''; if (c.left.textContent !== t) { c.left.textContent = t; c.pic.classList.toggle('timed', !!t); if (t && mine(s.turn) && +t <= 5 && +t > 0) synth([[880, 0, .06, .07, 'square']]); } if (t) c.pic.style.setProperty('--o', (100 - ms / WAIT * 100).toFixed(1)); }); };
    const loop = () => { if (dead) return; tick(); draw(); raf = requestAnimationFrame(loop); };

    /* ---- the turn ---- */
    const label = i => { const p = s.p[i]; return p.name || COLOR[p.seat].name; };
    const paint = () => {
      const on = phase !== 'menu' && !!s; corners.forEach(c => { c.box.style.visibility = 'hidden'; }); if (!s) return;
      s.p.forEach((p, i) => { const c = spotOf(p.seat), now = phase === 'play' && i === s.turn; c.box.style.visibility = on ? '' : 'hidden'; c.box.style.setProperty('--c', COLOR[p.seat].c); c.box.style.setProperty('--d', COLOR[p.seat].d); c.box.classList.toggle('now', now); c.who.textContent = online && p.id === room?.me && !p.bot ? 'You' : label(i); { const q = online && !p.bot ? room?.roster.find(x => x.id === p.id) : null, me = online ? p.id === room?.me && !p.bot : !p.bot && s.p.some(x => x.bot), key = [me, q?.face, q?.pic?.length, p.seat, Me.photo.length, Me.face].join(); if (c.key !== key) { c.key = key; c.pic.querySelector('.face')?.remove(); c.pic.prepend(me ? Me.draw(Me.face, Me.photo) : q ? Me.draw(q.face, q.pic) : Me.draw([3, 2, 9, 8][p.seat])); } } c.rank.textContent = p.rank ? ['', '1st', '2nd', '3rd', '4th'][p.rank] : s.kind === 'snake' ? 'Square ' + p.pos[0] : `Home ${p.pos.filter(x => x === 56).length}/${p.pos.length}`; const go = now && s.ph === 'roll' && mine(i); c.die.disabled = !go; c.die.classList.toggle('go', go); c.die.setAttribute('aria-label', go ? `${label(i)}: roll the dice` : `${label(i)}: dice shows ${now ? s.die : ''}`); });
      if (phase !== 'play') return; const who = online && mine(s.turn) ? 'Your turn' : label(s.turn); api.hint(s.ph === 'roll' ? mine(s.turn) ? `${who}: tap the dice.${s.kind === 'snake' && !s.p[s.turn].pos[0] ? ' A 1 starts.' : ''}` : `${who} is rolling.` : rolling() ? /^You/.test(who) && mine(s.turn) ? 'You throw the dice.' : `${who} throws the dice.` : s.ph === 'move' ? s.sixes > 2 ? 'Three sixes in a row. The turn is lost.' : !s.opts.length ? s.kind === 'snake' && !s.p[s.turn].pos[0] ? `${who} rolled ${s.die}. A 1 is needed to start.` : `${who}: no piece can move.` : mine(s.turn) && s.opts.length > 1 ? `${who}: tap a piece to move ${s.die}.` : `${who} rolled ${s.die}.` : '');
    };
    const still = matchMedia('(prefers-reduced-motion:reduce)'), rolling = () => !!cast && s.ev?.k === 'roll' && performance.now() - cast.at < cast.d.T;
    const show = () => {                                     // play whatever has just happened
      const ev = s.ev; animAt = performance.now(); animFor = span(ev); tickN = -1; sel = 0; hurt = -1;
      if (ev?.k === 'roll') {                               // the dice flies out of the player's box, tumbles over the board and goes back
        const c = spotOf(s.p[ev.i].seat), d = Dice.make(ev.r || s.a * 7919 + ev.v, ev.v, corners.indexOf(c)), skip = still.matches ? d.T : 0, lies = d.T - skip; animAt = performance.now(); cast = { d, at: animAt - skip, low: Quality.level === 0 }; animFor = d.total - skip; c.cube.style.opacity = 0; SFX.dice(d.hits, skip);
        later(() => { paint(); if (ev.v === (s.kind === 'snake' ? 1 : 6)) { SFX.six(); if (s.kind !== 'snake') say(ev.i, 'six', 1, 6); } }, lies + 20); later(() => turnDie(c, ev.v, false), animFor + Dice.HOME * .75);
      }
      if (ev?.k === 'move') { const end = animFor; if (ev.cut.length) later(() => say(ev.cut[0][0], 'ouch', 4, 0), end + 700); else if (s.kind !== 'snake' && ev.to === 56) later(() => { SFX.home(); say(ev.i, 'home', 3, 0); }, end - 90); }
      if (!ev && phase === 'play' && s.ph === 'roll' && mine(s.turn) && (online || s.p.some(p => p.bot))) SFX.turn(); wheel(); paint(); if (s.ph === 'over') finish();
    };
    const fx = new Set(), later = (fn, ms) => { const t = setTimeout(() => { fx.delete(t); if (!dead && phase !== 'menu') fn(); }, Math.max(0, ms)); fx.add(t); }, hush = () => { for (const t of fx) clearTimeout(t); fx.clear(); };
    const host = () => !online || !!room?.host, keep = () => { if (!online) Store.set('ludo.game', s.ph === 'over' ? null : s); }, push = () => { if (online && room?.host) room.all({ t: 's', no, s: JSON.parse(JSON.stringify(s)) }); keep(); show(); };
    const after = (ms, fn) => { clearTimeout(timer); timer = setTimeout(() => { if (!dead && phase === 'play') fn(); }, ms); };
    // the time is up: the game plays for the player. Alone, it waits while the app is in the background or a page lies over the board.
    const late = (left, fn) => after(left + WAIT, () => { if (!online && (document.hidden || document.querySelector('.voices:not([hidden]),dialog[open]'))) { animAt = performance.now(); animFor = 0; wheel(); late(0, fn); } else fn(); });
    const run = () => {                                      // only the host, or this device when playing offline
      if (!host() || phase !== 'play') return; const p = s.p[s.turn], left = Math.max(0, animFor - (performance.now() - animAt));
      if (s.ph === 'roll') { if (p.bot) after(left + 520, roll); else late(left, roll); }
      else if (s.ph === 'move') { if (!s.opts.length) after(left + 750, settle); else if (s.opts.every(t => p.pos[t] === p.pos[s.opts[0]])) after(left + 160, () => pick(s.opts[0])); else if (p.bot) after(left + 420, () => pick(Ludo.choose(s))); else late(left, () => pick(Ludo.choose(s))); }
      else if (s.ph === 'busy') after(left + 60, settle);
    };
    const roll = () => { if (s.ph !== 'roll') return; Ludo.roll(s, 1 + Math.floor(Math.random() * 6)); s.ev.r = 1 + Math.floor(Math.random() * 1e9); push(); run(); }, pick = t => { if (s.ph !== 'move' || !s.opts.includes(t)) return; Ludo.pick(s, t); push(); run(); }, settle = () => { Ludo.settle(s); push(); run(); };
    const act = m => { if (host()) m.p === undefined ? roll() : pick(m.p); else { room.send({ t: 'i', a: s.a, ...m }); if (m.p === undefined) { const c = spotOf(s.p[s.turn].seat); c.die.disabled = true; c.die.classList.remove('go'); } } };
    const tapDie = n => { if (phase === 'play' && s.ph === 'roll' && mine(s.turn) && spotOf(s.p[s.turn].seat) === corners[n] && quiet()) act({}); };
    mid.addEventListener('pointerdown', e => {
      if (phase !== 'play') return; if (s.ph === 'roll') { if (mine(s.turn) && quiet() && !online && s.kind === 'snake') act({}); return; } if (!canPick()) return; keyed = false; const r = mid.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * W; let best = null, d = 44; for (const q of spots) { const l = Math.hypot(q.x - x, q.y - y); if (l < d) { d = l; best = q; } } if (best) act({ p: best.t });
    });

    /* ---- start and end ---- */
    const begin = (state, tell) => { clearTimeout(timer); hush(); cast = null; s = state; phase = 'play'; panel.hidden = true; api.overlay(); const m = s.p.find(p => !p.bot && (!online || p.id === room.me)); view = s.kind === 'snake' ? 0 : m ? m.seat : 0; if (s.kind === 'snake') view = 0; for (const p of s.p) turnDie(spotOf(p.seat), 1, false); options(); if (tell) api.played(); const ac = api.audio(); for (const x of ['m', 'f']) People.warm(ac, x, s.kind === 'snake' ? ['bite', 'climb', 'six'] : ['cut', 'ouch', 'six', 'home']); if (tell) later(() => say(s.turn, 'kick', 2, 0), 100); keep(); show(); run(); };
    const local = (n, computer) => { online = false; begin(Ludo.create(kind, Array.from({ length: n }, (_, i) => ({ id: i, name: computer ? i ? 'Bot' + (n > 2 ? ' ' + i : '') : 'You' : '', bot: computer && i > 0 })), quick ? 2 : 4), true); };
    const finish = () => {
      if (phase !== 'play') return; phase = 'over'; turnEnd = 0; clearTimeout(timer); const me = s.p.findIndex((p, i) => mine(i)), solo = online || s.p.some(p => p.bot), first = s.p.findIndex(p => p.rank === 1); if (solo && me >= 0) { const st = { ...Store.get('ludo.stats', {}) }; st.p = (st.p || 0) + 1; if (s.p[me].rank === 1) st.w = (st.w || 0) + 1; Store.set('ludo.stats', st); stats(); }
      const won = !solo || me === first; api.sound(won ? 'win' : 'lose'); say(won ? first : me, won ? 'win' : 'lose', 5, 0); if (online) room.busy = false; options(); paint();
      const order = el('ol', { className: 'lrank' }, ...s.p.map((p, i) => [p, i]).sort((a, b) => a[0].rank - b[0].rank).map(([p, i]) => { const li = el('li', { textContent: label(i) + (online && p.id === room.me && !p.bot ? ' (you)' : '') }); li.style.setProperty('--c', COLOR[p.seat].c); return li; })), kids = [el('strong', { textContent: solo ? won ? 'You win!' : `${label(first)} wins` : `${label(first)} wins!` }), order];
      if (!online) { const n = s.p.length, c = solo; kids.push(btn('Play again', () => local(n, c), 'main'), btn('Menu', () => { step = ''; menu(); })); } else if (room.host) kids.push(btn('Play again', () => { if (room.roster.length < 2 && !bots) toRoom(); else deal(); }, 'main'), btn('Back to room', () => toRoom())); else kids.push(el('p', { textContent: 'Waiting for the host.' }), btn('Leave room', () => quit()));
      timer = setTimeout(() => { if (!dead && phase === 'over') card(...kids); }, 1100);
    };
    const card = (...kids) => { panel.hidden = false; panel.scrollTop = 0; panel.replaceChildren(...kids); };

    /* ---- menu and rooms ---- */
    const stats = () => { const t = Store.get('ludo.stats', {}); api.hud([['Won', t.w || 0], ['Played', t.p || 0]]); };
    let step = ''; const options = () => { if (phase === 'play') return api.options([{ label: online ? 'Leave game' : 'Menu', run() { online ? quit() : (step = '', menu()); } }, { label: 'Voices ' + (Voices.on ? 'on' : 'off'), run() { document.getElementById('voice').click(); options(); } }]); api.options(kind === 'ludo' && (!room || room.host) && phase !== 'over' ? [['4', false], ['2, quick', true]].map(([t, v]) => ({ in: 'Pieces', label: t, on: quick === v, run() { quick = v; Store.set('ludo.quick', v); options(); } })) : []); };
    const picker = () => { const b = [['ludo', 'Ludo'], ['snake', 'Snakes and ladders']].map(([k, t]) => { const x = btn(t, () => { kind = k; Store.set('ludo.kind', k); room ? lobby() : menu(); }); x.setAttribute('aria-pressed', kind === k); return x; }); return el('div', { className: 'row seg' }, ...b); };
    const rules = () => api.hint(kind === 'ludo' ? 'Roll a 6 to bring a piece out. A 6, a cut or a piece home gives another roll. Stars and two pieces together are safe.' : 'Roll a 1 to start. Every 1 gives another roll. Climb the ladders, avoid the snakes, and land exactly on 100.');
    const menu = (msg = '') => {
      clearTimeout(timer); hush(); phase = 'menu'; online = false; s = null; view = 0; paint(); stats(); options(); rules(); if (step === 'net') return net(msg); const old = Store.get('ludo.game', null), good = old && Array.isArray(old.p) && old.p.length > 1 && old.p.every(p => Array.isArray(p.pos)) && ['roll', 'move', 'busy'].includes(old.ph);
      if (step) { const c = step === 'bot'; return card(el('strong', { textContent: c ? 'Play the computer' : 'On this phone' }), el('span', { textContent: 'How many players?' }), el('div', { className: 'row' }, ...[2, 3, 4].map(n => btn(String(n), () => local(n, c), 'num'))), btn('Back', () => { step = ''; menu(); })); }
      card(el('img', { src: 'img/c-ludo.svg', alt: '', className: 'lart' }), picker(), ...(msg ? [el('p', { className: 'note', textContent: msg })] : []), ...(good ? [btn('Continue ' + (old.kind === 'snake' ? 'snakes' : 'Ludo'), () => { kind = old.kind === 'snake' ? 'snake' : 'ludo'; old.ev = null; begin(old, false); }, 'main')] : []), btn('Play the computer', () => { step = 'bot'; menu(); }, 'main'), btn('Friends on this phone', () => { step = 'duo'; menu(); }, 'main'), btn('Play online with friends', () => { step = 'net'; menu(); }));
    };
    const net = msg => {
      const my = el('input', { id: 'ludo-name', maxLength: 12, value: name, placeholder: 'Your name', autocomplete: 'off' }), code = el('input', { id: 'ludo-code', maxLength: 5, placeholder: 'Room code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, value: invited, className: 'code' }), note = el('p', { className: 'note', textContent: msg }); note.setAttribute('role', 'status');
      code.oninput = () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); }; const save = () => { name = Room.clean(my.value); Store.set('ludo.name', name); }, go = () => { save(); if (code.value.length !== 5) { note.textContent = 'The code has 5 letters.'; code.focus(); return; } connect(code.value); }; code.onkeydown = e => { if (e.key === 'Enter') go(); };
      card(el('strong', { textContent: 'Play online' }), el('label', { htmlFor: 'ludo-name', textContent: 'Name' }), my, btn('Create room', () => { save(); connect(''); }, 'main'), el('label', { htmlFor: 'ludo-code', textContent: "Or join a friend's room" }), el('div', { className: 'row' }, code, btn('Join', go)), btn('Back', () => { step = ''; menu(); }), note);
    };
    const quit = (msg = '') => { const r = room; room = null; r?.close(); online = false; menu(msg); };
    const connect = code => {
      room?.close(); told = null; phase = 'wait'; card(el('strong', { textContent: code ? 'Joining ' + code : 'Opening room' }), btn('Cancel', () => quit()));
      room = Room.open({ prefix: 'squadplay-ludo-', code, max: 4, card: { name, who: 0 }, on: { ready() { if (room?.host) lobby(); }, fail(t) { room = null; quit(t); }, roster() { if (phase === 'wait' || phase === 'lobby') lobby(); }, data,
        left(id) { const i = online && s && phase === 'play' ? s.p.findIndex(p => p.id === id && !p.bot) : -1; if (i < 0) return; s.p[i].bot = true; s.p[i].id = -1; s.p[i].name = (s.p[i].name + ' bot').slice(0, 16); s.a++; const ev = s.ev; s.ev = null; if (s.p.every(p => p.bot || p.rank)) { s.ev = ev; } room.all({ t: 's', no, s: JSON.parse(JSON.stringify(s)) }); s.ev = ev; paint(); if (i === s.turn) run(); } } });
    };
    const lobby = () => {
      phase = 'lobby'; s = null; view = 0; paint(); options(); rules(); if (room.host) size = Math.max(size, room.roster.length); const total = room.host ? size : Math.max(told?.n || 4, room.roster.length), fill = room.host ? bots : !!told?.b, ul = el('ul'); for (let n = 0; n < total; n++) { const p = room.roster[n], li = el('li', {}, ...(p ? [Me.of(room, p.id)] : []), el('span', { textContent: p ? p.name + (p.id === room.me ? ' (you)' : '') : fill ? 'Computer' : 'Empty' })); if (!p) li.className = 'empty'; ul.append(li); }
      const link = location.protocol.startsWith('http') ? location.href.split('#')[0] + '#ludo-' + room.code : room.code, copy = btn('Copy invite', async () => { try { await navigator.clipboard.writeText(link); copy.textContent = 'Copied'; } catch { copy.textContent = 'Share the code'; } }), kids = [el('div', { className: 'row' }, el('strong', { textContent: room.code, className: 'big' }), copy), ...Mail.row(), el('div', { className: 'seats' }, ul)];
      if (room.host) { const b = btn(bots ? 'Computer fills empty places' : 'Friends only', () => { bots = !bots; lobby(); }), go = btn('Start', deal, 'main'); go.disabled = room.roster.length < 2 && !bots; const seats = el('div', { className: 'row seg', role: 'group' }, ...[2, 3, 4].map(n => { const x = btn(String(n), () => { size = n; Store.set('ludo.seats', n); lobby(); }); x.disabled = n < room.roster.length; x.setAttribute('aria-pressed', n === size); x.setAttribute('aria-label', n + ' players'); return x; })); seats.setAttribute('aria-label', 'How many players'); kids.push(picker(), el('span', { textContent: 'How many players?' }), seats, b, go); room.all({ t: 'seats', n: size, b: bots, k: kind }); if (go.disabled) kids.push(el('span', { textContent: 'You need at least 2 players.' })); } else { if (told) kids.push(el('span', { textContent: told.k === 'snake' ? 'Snakes and ladders' : 'Ludo' })); kids.push(el('p', { textContent: 'Waiting for the host to start.' })); } card(...kids, btn('Leave room', () => quit()));
    };
    const deal = () => { const list = room.roster.map(p => ({ id: p.id, name: p.name })); if (bots) for (let n = 1; list.length < size; n++) list.push({ id: -1, name: 'Bot ' + n, bot: true }); online = true; room.busy = true; no++; const st = Ludo.create(kind, list, quick ? 2 : 4); room.all({ t: 's', no, s: JSON.parse(JSON.stringify(st)) }); begin(st, true); };
    const toRoom = () => { room.busy = false; room.all({ t: 'room' }); online = false; clearTimeout(timer); lobby(); };
    const tidy = q => {                                      // take only what the board needs from another browser
      const n = Room.num, snake = q?.kind === 'snake', lo = snake ? 0 : -1, hi = snake ? 100 : 56, I = (v, a, b) => n(v, a, b) | 0; if (!Array.isArray(q?.p) || q.p.length < 2 || q.p.length > 4) return null;
      const p = q.p.map(x => ({ id: I(x?.id, -1, 9), name: Room.clean(x?.name), bot: !!x?.bot, seat: I(x?.seat, 0, 3), rank: I(x?.rank, 0, 4), pos: (Array.isArray(x?.pos) ? x.pos : []).slice(0, 4).map(v => I(v, lo, hi)) })), L = p.length - 1, T = p[0].pos.length; if (!T || p.some(x => x.pos.length !== T) || new Set(p.map(x => x.seat)).size !== p.length) return null; const e = q.ev; let ev = null;
      if (e?.k === 'roll') ev = { k: 'roll', v: I(e.v, 1, 6), i: I(e.i, 0, L), r: I(e.r, 0, 1e9) }; if (e?.k === 'move') { ev = { k: 'move', i: I(e.i, 0, L), t: I(e.t, 0, T - 1), from: I(e.from, lo, hi), to: I(e.to, 0, hi), jump: snake ? I(e.jump, 0, 100) : 0, cut: (Array.isArray(e.cut) ? e.cut : []).slice(0, 4).map(c => [I(c?.[0], 0, L), I(c?.[1], 0, T - 1), I(c?.[2], lo, hi)]) }; if (ev.to <= ev.from || ev.jump && ev.jump < ev.to && !LudoView.slide[ev.to]) ev = null; }
      return { kind: snake ? 'snake' : 'ludo', p, ev, turn: I(q.turn, 0, L), ph: ['roll', 'move', 'busy', 'over'].includes(q.ph) ? q.ph : 'busy', die: I(q.die, 1, 6), sixes: I(q.sixes, 0, 3), opts: (Array.isArray(q.opts) ? q.opts : []).slice(0, 4).map(v => I(v, 0, T - 1)), again: !!q.again, a: n(q.a) };
    };
    const data = (d, id) => {
      if (room?.host) { if (d.t !== 'i' || !online || phase !== 'play' || d.a !== s.a || s.p[s.turn].bot || s.p[s.turn].id !== id || performance.now() - animAt < animFor - 250) return; if (s.ph === 'roll' && d.p === undefined) roll(); else if (s.ph === 'move' && Number.isInteger(d.p)) pick(d.p); return; }
      if (d.t === 'seats') { told = { n: Math.max(2, Math.min(4, d.n | 0)), b: !!d.b, k: d.k === 'snake' ? 'snake' : 'ludo' }; if (phase === 'lobby') lobby(); return; } if (d.t === 'room') { online = false; clearTimeout(timer); lobby(); return; } if (d.t !== 's') return; const q = tidy(d.s); if (!q) return; if (!online || d.no !== no || phase !== 'play') { if (d.no === no && phase === 'over') return; no = Room.num(d.no); online = true; kind = q.kind; begin(q, true); return; } if (q.a <= s.a) return; s = q; show();
    };
    const invited = (/^#ludo-([A-Z0-9]{5})$/i.exec(location.hash)?.[1] || '').toUpperCase(), bye = () => room?.close(); if (invited) step = 'net'; addEventListener('pagehide', bye); menu(); loop(); document.fonts?.ready.then(() => {});
    return {
      key(k) { if (phase !== 'play') return false; if (k === 'space') { if (s.ph === 'roll') { if (mine(s.turn) && quiet()) act({}); } else if (canPick()) { if (!keyed) { keyed = true; sel = 0; } else act({ p: s.opts[sel % s.opts.length] }); } return true; } if ((k === 'left' || k === 'right') && canPick()) { if (!keyed) { keyed = true; sel = 0; } else sel = (sel + (k === 'left' ? s.opts.length - 1 : 1)) % s.opts.length; return true; } return false; },
      destroy() { unfit(); dead = true; clearTimeout(timer); hush(); cancelAnimationFrame(raf); removeEventListener('pagehide', bye); room?.close(); }
    };
  }
});
