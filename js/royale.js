GAMES.push({
  id: 'royale', name: 'Battle royale', tab: 'Royale, 4 players', hint: 'Phone: left thumb moves, right thumb aims and shoots. Computer: WASD or arrows, mouse to aim and shoot.',
  icon: '<circle cx="20" cy="20" r="16" fill="none" stroke="#8b4bd0" stroke-width="4" stroke-dasharray="7 4"/><rect x="21" y="15" width="16" height="6" rx="2" fill="#7d6a8c"/><circle cx="18" cy="20" r="9" fill="#ff9d1c"/><circle cx="16" cy="18" r="1.8" fill="#23102b"/><circle cx="22" cy="18" r="1.8" fill="#23102b"/>',
  summary: () => `Won ${Store.get('royale.stats', {}).w || 0}`,
  mount(root, api) {
    const W = 420, H = 500, COL = ['#ff9d1c', '#4a9df5', '#ff6fa3', '#8bea6b'], GUNCOL = ['#ff5a4f', '#ff9d1c', '#4a9df5', '#b07cf0'];
    const PREFIX = 'khelaghor-royale-', LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', BOTS = ['Bot Moyna', 'Bot Tiya', 'Bot Doel'];
    const [cv, c] = makeCanvas(root, W, H, 'Battle royale map');
    const panel = document.createElement('div'); panel.className = 'lobby'; root.append(panel);
    let peer = null, links = [], hostLink = null, isHost = false, me = 0, code = '', phase = 'menu';   // menu, wait, lobby, play, over
    let roster = [], bots = true, sim = null, seq = 0, seen = -1, snap = null, before = null, map = null, mapSeed = null, heard = 0;
    let pred = { x: 0, y: 0 }, aim = 0, held = {}, mouse = false, moveStick = null, aimStick = null, raf = 0, last = 0, clock = null, lastNet = 0, simT = 0, shown = '', counted = false, dead = false;
    let name = String(Store.get('royale.name', '')).slice(0, 12);
    const cleanName = s => String(s ?? '').replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '').trim().slice(0, 12) || 'Player';

    /* ---- screens ---- */
    const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
    const show = (...kids) => { panel.hidden = !kids.length; panel.replaceChildren(...kids); };
    const btn = (text, onclick, cls = '') => el('button', { type: 'button', textContent: text, onclick, className: cls });
    const menu = (msg = '') => {
      phase = 'menu'; api.overlay(); shown = ''; hud();
      const who = el('input', { id: 'royale-name', maxLength: 12, value: name, placeholder: 'Your name', autocomplete: 'off' });
      const room = el('input', { id: 'royale-code', maxLength: 5, placeholder: 'Room code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, value: invited });
      room.className = 'code'; room.oninput = () => { room.value = room.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
      const keep = () => { name = cleanName(who.value); Store.set('royale.name', name); };
      const go = () => { keep(); if (room.value.length !== 5) { note.textContent = 'The code has 5 letters.'; room.focus(); return; } join(room.value); };
      room.onkeydown = e => { if (e.key === 'Enter') go(); };
      const note = el('p', { className: 'note', textContent: msg }); note.setAttribute('role', 'status');
      show(el('strong', { textContent: 'Last one standing' }), el('label', { htmlFor: 'royale-name', textContent: 'Name' }), who,
        btn('Create room', () => { keep(); create(); }, 'main'), el('label', { htmlFor: 'royale-code', textContent: "Or join a friend's room" }),
        el('div', { className: 'row' }, room, btn('Join', go)), btn('Practice with bots', () => { keep(); practice(); }), note);
    };
    const waiting = text => { phase = 'wait'; show(el('strong', { textContent: text }), btn('Cancel', () => leave())); };
    const lobby = () => {
      phase = 'lobby'; api.overlay(); shown = ''; hud();
      const list = el('ul'); for (let i = 0; i < 4; i++) { const p = roster[i], li = el('li', { textContent: p ? p.name + (p.id === me ? ' (you)' : '') : bots ? 'Bot' : 'Empty' }); li.style.setProperty('--dot', COL[i]); if (!p) li.className = 'empty'; list.append(li); }
      const link = location.protocol.startsWith('http') ? location.href.split('#')[0] + '#royale-' + code : code;
      const copy = btn('Copy invite', async () => { try { await navigator.clipboard.writeText(link); copy.textContent = 'Copied'; } catch { copy.textContent = 'Share the code above'; } });
      const kids = [el('span', { textContent: 'Room code' }), el('strong', { textContent: code, className: 'big' }), copy, list];
      if (isHost) {
        const b = btn(bots ? 'Bots fill empty places' : 'No bots', () => { bots = !bots; lobby(); sendLobby(); }); b.setAttribute('aria-pressed', bots);
        const s = btn('Start match', begin, 'main'); s.disabled = roster.length < 2 && !bots; kids.push(b, s);
      } else kids.push(el('p', { textContent: 'Waiting for the host to start.' }));
      kids.push(btn('Leave room', () => leave())); show(...kids);
    };

    /* ---- network: the room creator hosts, everyone else connects to them ---- */
    const library = () => window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/vendor/peerjs.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    const options = () => ({ debug: 0, ...(window.KHELAGHOR_PEER || {}) });
    const shut = () => {
      const p = peer; peer = null; links = []; hostLink = null; isHost = false; sim = null; snap = before = null; seen = -1; roster = []; p?.destroy();
      cancelAnimationFrame(raf); raf = 0; clock?.(); clock = null; held = {}; mouse = false; moveStick = aimStick = null;
    };
    const leave = msg => { shut(); code = ''; menu(typeof msg === 'string' ? msg : ''); idle(); };
    const send = (l, m) => { if (l?.open) try { l.send(m); } catch { /* closing */ } };
    const all = m => { m.q = ++seq; for (const l of links) send(l, m); };
    const sendLobby = () => all({ t: 'l', r: roster.map(p => [p.id, p.name]), bots });
    const create = async (tries = 0) => {
      shut(); waiting('Opening room'); const mine = Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
      try { await library(); } catch { return leave('Could not load the online part. Check your internet.'); }
      if (phase !== 'wait') return;
      const p = peer = new Peer(PREFIX + mine, options());
      const limit = setTimeout(() => { if (peer === p && phase === 'wait') leave('The room server did not answer. Try again.'); }, 15000);
      p.on('open', () => { if (peer !== p) return; clearTimeout(limit); code = mine; isHost = true; me = 0; roster = [{ id: 0, name }]; startClock(); lobby(); });
      p.on('connection', l => { if (peer === p) welcome(l); });
      p.on('disconnected', () => { if (peer === p && !p.destroyed) setTimeout(() => { if (peer === p && !p.destroyed && p.disconnected) p.reconnect(); }, 2000); });
      p.on('error', e => {
        if (peer !== p) return; clearTimeout(limit);
        if (e.type === 'unavailable-id' && phase === 'wait' && tries < 4) return create(tries + 1);
        if (phase === 'wait') leave('Could not open a room. Check your internet and try again.');
      });
    };
    const welcome = l => {                                   // host side: a player knocks
      l.on('data', m => {
        if (!isHost || !m || typeof m !== 'object') return;
        l.heard = performance.now();
        if (m.t === 'hi' && l.pid === undefined) {
          const id = [1, 2, 3].find(i => !roster.some(p => p.id === i));
          const no = phase !== 'lobby' ? 'The match has already started.' : id === undefined ? 'This room is full.' : '';
          if (no) { send(l, { t: 'no', why: no }); setTimeout(() => l.close(), 1500); return; }
          l.pid = id; links.push(l); roster.push({ id, name: cleanName(m.name) }); roster.sort((a, b) => a.id - b.id);
          send(l, { t: 'ok', id }); sendLobby(); api.sound('point'); lobby();
        } else if (m.t === 'i' && l.pid !== undefined && sim) {
          const p = sim.players.find(q => q.id === l.pid), n = v => Number.isFinite(v) ? v : 0;
          if (p && !(m.q < l.q)) { l.q = m.q; p.in = { x: Math.max(-1, Math.min(1, n(m.x))), y: Math.max(-1, Math.min(1, n(m.y))), a: n(m.a), f: m.f === 1 }; }
        }
      });
      l.on('close', () => drop(l)); l.on('error', () => drop(l));
    };
    const drop = l => {
      if (!links.includes(l)) return; links = links.filter(q => q !== l); try { l.close(); } catch { /* gone */ }
      roster = roster.filter(p => p.id !== l.pid); sim?.leave(l.pid); if (phase === 'lobby') { lobby(); sendLobby(); }
    };
    const join = async c5 => {
      shut(); waiting('Joining ' + c5);
      try { await library(); } catch { return leave('Could not load the online part. Check your internet.'); }
      if (phase !== 'wait') return;
      const p = peer = new Peer(options());
      const limit = setTimeout(() => { if (peer === p && phase === 'wait') leave('Could not reach that room. Try another network, such as Wi-Fi.'); }, 20000);
      p.on('error', e => { if (peer !== p || phase !== 'wait') return; clearTimeout(limit); leave(e.type === 'peer-unavailable' ? 'No room with that code.' : 'Could not connect. Check your internet and try again.'); });
      p.on('open', () => {
        if (peer !== p || hostLink) return; const l = hostLink = p.connect(PREFIX + c5, { serialization: 'json' });
        l.on('open', () => l.send({ t: 'hi', name }));
        l.on('data', m => {
          if (peer !== p || !m || typeof m !== 'object') return; heard = performance.now();
          if (m.t === 'no') { clearTimeout(limit); return leave(m.why === 'This room is full.' ? m.why : 'The match has already started.'); }
          if (m.t === 'ok') { clearTimeout(limit); me = Number(m.id); code = c5; startClock(); return; }
          if (!(m.q > seen)) return; seen = m.q;             // messages can arrive out of order
          if (m.t === 'l' && Array.isArray(m.r)) {
            const next = m.r.slice(0, 4).map(r => ({ id: Number(r[0]), name: cleanName(r[1]) })), same = phase === 'lobby' && bots === !!m.bots && JSON.stringify(next) === JSON.stringify(roster);
            roster = next; bots = !!m.bots; if (!same) { cancelAnimationFrame(raf); raf = 0; lobby(); }
          } else if (m.t === 's' && Array.isArray(m.p) && Array.isArray(m.z) && Array.isArray(m.b)) receive(m);
        });
        const gone = () => { if (peer === p && phase !== 'menu') leave('The host left the room.'); }; l.on('close', gone); l.on('error', gone);
      });
    };
    const practice = () => { shut(); isHost = true; me = 0; code = ''; bots = true; roster = [{ id: 0, name }]; startClock(); begin(); };

    /* ---- match ---- */
    const people = () => { const r = roster.map(p => ({ id: p.id })); if (bots) for (let i = 0; i < 4; i++) if (!r.some(p => p.id === i)) r.push({ id: i, bot: true }); return r.sort((a, b) => a.id - b.id); };
    const nameOf = id => roster.find(p => p.id === id)?.name || BOTS[id - 1] || 'Player';
    const begin = () => { if (!isHost) return; const p = people(); if (p.length < 2) return; sim = Royale.create(Math.floor(Math.random() * 1e9), p); const s = sim.snapshot(); all(s); receive(s); };
    // A worker timer keeps the host running when its tab is in the background.
    const startClock = () => {
      clock?.(); simT = performance.now(); lastNet = 0; heard = simT;
      try {
        const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),16)'], { type: 'text/javascript' })), w = new Worker(url);
        w.onmessage = beat; w.onerror = () => { const i = setInterval(beat, 16); clock = () => clearInterval(i); }; clock = () => { w.terminate(); URL.revokeObjectURL(url); };
      } catch { const i = setInterval(beat, 16); clock = () => clearInterval(i); }
    };
    const beat = () => {
      const t = performance.now(), i = input();
      if (isHost) {
        for (const l of [...links]) if (t - l.heard > 10000) drop(l);
        if (sim) {
          const p = sim.players.find(q => q.id === me); if (p) p.in = i;
          let d = Math.min(.25, (t - simT) / 1000); while (d > 0) { sim.step(Math.min(d, 1 / 60)); d -= 1 / 60; }
          if (t - lastNet > (sim.over ? 500 : 50)) { lastNet = t; const s = sim.snapshot(); all(s); receive(s); }
        } else if (t - lastNet > 1500) { lastNet = t; sendLobby(); }
      } else if (hostLink) {
        if (t - heard > 10000) return leave('Connection to the room was lost.');
        if (t - lastNet > (phase === 'play' ? 50 : 1500)) { lastNet = t; send(hostLink, { t: 'i', q: ++seq, x: i.x, y: i.y, a: Math.round(i.a * 100) / 100, f: i.f ? 1 : 0 }); }
      }
      simT = t;
    };
    const input = () => {
      let x = (held.right ? 1 : 0) - (held.left ? 1 : 0), y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      if (moveStick) { x = moveStick.dx; y = moveStick.dy; }
      if (aimStick) aim = Math.atan2(aimStick.dy, aimStick.dx); else if (moveStick && Math.hypot(x, y) > .2) aim = Math.atan2(y, x);
      return { x, y, a: aim, f: mouse || !!aimStick && Math.hypot(aimStick.dx, aimStick.dy) > .45 };
    };
    const receive = s => {
      if (s.seed !== mapSeed) { mapSeed = s.seed; map = Royale.makeMap(s.seed); }
      const my = s.p.find(p => p[0] === me);
      if (phase !== 'play' && phase !== 'over' || phase === 'over' && !s.over) {
        phase = 'play'; show(); api.overlay(); before = null; counted = dead = false; shown = ''; if (my) { pred = { x: my[1], y: my[2] }; aim = my[3]; }
        document.activeElement?.blur?.(); api.played(); cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame);
      }
      const old = snap?.p.find(p => p[0] === me); s.at = performance.now(); before = snap && snap.seed === s.seed ? snap : null; snap = s;
      if (before && s.b.length > before.b.length) api.sound('tick');
      if (before && old && my) { if (my[5] !== old[5] && my[5] || my[4] > old[4]) api.sound('point'); if (!my[7] && !dead) { dead = true; api.sound('lose'); } }
      hud(); if (s.over && phase === 'play') finish(my);
    };
    const finish = my => {
      phase = 'over'; const won = snap.win === me;
      if (!counted) { counted = true; const s = { ...Store.get('royale.stats', {}) }; s.n = (s.n || 0) + 1; if (won) s.w = (s.w || 0) + 1; s.k = (s.k || 0) + (my ? my[8] : 0); Store.set('royale.stats', s); shown = ''; hud(); }
      if (won) api.sound('win');
      const solo = isHost && !code, title = won ? 'You win!' : nameOf(snap.win) + ' wins', text = my ? `Place ${my[9] || 1}, ${my[8]} knockouts` : '';
      setTimeout(() => {
        if (phase !== 'over') return;
        if (solo) api.overlay(title, text, 'Play again', begin); else if (isHost) api.overlay(title, text, 'Back to room', () => { sim = null; cancelAnimationFrame(raf); raf = 0; sendLobby(); lobby(); });
        else api.overlay(title, text + '. The host can start again.', 'Leave room', () => leave());
      }, 1200);
    };
    const hud = () => {
      const my = snap?.p.find(p => p[0] === me), s = Store.get('royale.stats', {}); let rows;
      if (phase === 'play' || phase === 'over') rows = [['Health', my ? my[4] : 0], ['Weapon', my ? Royale.GUNS[my[5]].name : '–'], ['Ammo', my && my[5] ? my[6] : '∞'], ['Alive', snap.p.filter(p => p[7]).length], ['Out', my ? my[8] : 0]];
      else rows = [['Won', s.w || 0], ['Matches', s.n || 0], ['Knockouts', s.k || 0]];
      const k = JSON.stringify(rows) + phase; if (k === shown) return; shown = k; api.hud(rows);
      api.options(phase === 'play' ? [{ label: 'Leave match', run: () => leave() }] : []);
    };

    /* ---- drawing ---- */
    const disc = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    const box = (x, y, w, h, r, col) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
    const word = (t, x, y, size, col) => { c.font = `700 ${size}px "Baloo Da 2",sans-serif`; c.textAlign = 'center'; c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = '#23102b'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); };
    const gunArt = k => { if (k === 1) { box(8, -5, 27, 10, 2, '#6b3a1c'); box(24, -4, 13, 8, 1, '#2b2b33'); } else if (k === 2) { box(8, -4, 30, 8, 2, '#33424f'); box(16, 2, 6, 9, 1, '#33424f'); } else if (k === 3) { box(8, -3, 41, 6, 2, '#3f2f5f'); box(16, -7, 12, 4, 2, '#23102b'); } else box(10, -4, 18, 8, 2, '#2b2b33'); };
    const fighter = (p, x, y, a) => {
      c.save(); c.translate(x, y); c.fillStyle = '#0003'; c.beginPath(); c.ellipse(3, 6, 18, 15, 0, 0, 7); c.fill(); c.rotate(a); gunArt(p[5]);
      disc(13, -9, 6, '#ffe0b8'); disc(15, 8, 6, '#ffe0b8'); disc(0, 0, 17, '#23102b'); disc(0, 0, 15, COL[p[0]]); disc(-4, -4, 5, '#ffffff55');
      disc(7, -5, 4, '#fff'); disc(7, 5, 4, '#fff'); disc(8.5, -5, 2, '#23102b'); disc(8.5, 5, 2, '#23102b'); c.restore();
      if (p[0] !== me) { box(x - 18, y - 30, 36, 6, 3, '#23102b'); box(x - 17, y - 29, 34 * Math.max(0, p[4]) / 100, 4, 2, '#5fd792'); word(nameOf(p[0]), x, y - 35, 13, '#fff'); }
    };
    const itemArt = (l, t) => {
      const y = l.y + Math.sin(t / 300 + l.x) * 2; disc(l.x, l.y, 17, '#23102b55'); disc(l.x, y, 15, l.k ? GUNCOL[l.k] : '#fff3d9');
      if (!l.k) { box(l.x - 3, y - 9, 6, 18, 1, '#e2352b'); box(l.x - 9, y - 3, 18, 6, 1, '#e2352b'); } else { c.save(); c.translate(l.x - 14, y); c.scale(.62, .62); gunArt(l.k); c.restore(); }
    };
    const frame = t => {
      raf = requestAnimationFrame(frame); if (!snap || !map) return; const dt = Math.min(.05, (t - last) / 1000); last = t;
      const my = snap.p.find(p => p[0] === me), now = performance.now(), k = before ? Math.min(1.2, (now - snap.at) / Math.max(30, snap.at - before.at)) : 1;
      const at = p => { const o = before?.p.find(q => q[0] === p[0]); return o ? [o[1] + (p[1] - o[1]) * k, o[2] + (p[2] - o[2]) * k] : [p[1], p[2]]; };
      let eye;
      if (my?.[7] && phase === 'play') {                     // move at once, then drift towards what the host says
        const i = input(); Royale.walk(pred, i.x, i.y, dt, map); const ex = my[1] - pred.x, ey = my[2] - pred.y, far = Math.hypot(ex, ey), g = far > 120 ? 1 : Math.min(1, dt * (isHost ? 12 : 4));
        pred.x += ex * g; pred.y += ey * g; eye = [pred.x, pred.y];
      } else { const w = snap.p.find(p => p[7]) || my || snap.p[0]; eye = at(w); }   // knocked out: watch whoever is left
      const cx = Math.max(W / 2 - 40, Math.min(Royale.SIZE - W / 2 + 40, eye[0])), cy = Math.max(H / 2 - 40, Math.min(Royale.SIZE - H / 2 + 40, eye[1]));
      c.fillStyle = '#2c7be0'; c.fillRect(0, 0, W, H); c.save(); c.translate(W / 2 - cx, H / 2 - cy);
      const S = Royale.SIZE; box(-14, -14, S + 28, S + 28, 20, '#f0d48a'); box(0, 0, S, S, 10, '#6fbf5a'); c.fillStyle = '#64b350';
      for (let x = Math.floor((cx - W) / 90); x < (cx + W) / 90; x++) for (let y = Math.floor((cy - H) / 90); y < (cy + H) / 90; y++) if ((x + y & 1) && x >= 0 && y >= 0 && x < S / 90 && y < S / 90) c.fillRect(x * 90, y * 90, 90, 90);
      const near = (x, y, m) => Math.abs(x - cx) < W / 2 + m && Math.abs(y - cy) < H / 2 + m;
      map.loot.forEach((l, i) => { if (snap.l[i] !== '1' && near(l.x, l.y, 30)) itemArt(l, t); });
      for (const b of map.rects) {
        if (!near(b.x + b.w / 2, b.y + b.h / 2, 110)) continue; box(b.x + 7, b.y + 9, b.w, b.h, 4, '#0003');
        if (b.k) { const [m, d] = [['#e2352b', '#b52820'], ['#2c7be0', '#1f61b5'], ['#ff9d1c', '#d67c05']][b.c]; box(b.x, b.y, b.w, b.h, 4, d); box(b.x, b.y, b.w, b.h / 2, 4, m); c.fillStyle = '#fff3d9'; c.fillRect(b.x, b.y + b.h / 2 - 3, b.w, 6); }
        else { box(b.x, b.y, b.w, b.h, 4, '#8a5528'); box(b.x + 5, b.y + 5, b.w - 10, b.h - 10, 2, '#b87738'); c.strokeStyle = '#8a5528'; c.lineWidth = 6; c.beginPath(); c.moveTo(b.x + 7, b.y + 7); c.lineTo(b.x + b.w - 7, b.y + b.h - 7); c.stroke(); }
      }
      const age = Math.min(.12, (now - snap.at) / 1000); c.lineCap = 'round';
      for (const b of snap.b) { const x = b[0] + b[2] * age, y = b[1] + b[3] * age; c.strokeStyle = '#23102b'; c.lineWidth = 7; c.beginPath(); c.moveTo(x, y); c.lineTo(x - b[2] * .016, y - b[3] * .016); c.stroke(); c.strokeStyle = '#ffe45c'; c.lineWidth = 4; c.stroke(); }
      for (const p of snap.p) if (p[7]) { const own = p[0] === me && phase === 'play', [x, y] = own ? eye : at(p); fighter(p, x, y, own ? aim : p[3]); }
      for (const r of map.trees) if (near(r.x, r.y, 50)) { disc(r.x + 6, r.y + 8, 34, '#0003'); disc(r.x, r.y, 20, '#7a4a26'); c.globalAlpha = .9; disc(r.x, r.y, 34, '#1f8a4c'); disc(r.x - 7, r.y - 8, 21, '#2fa862'); c.globalAlpha = 1; }
      const [zx, zy, zr, nx, ny, nr, moving, zt] = snap.z;
      c.fillStyle = '#8b2bd055'; c.beginPath(); c.rect(cx - W, cy - H, W * 2, H * 2); c.moveTo(zx + Math.max(0, zr), zy); c.arc(zx, zy, Math.max(0, zr), 0, 7, true); c.fill('evenodd');
      c.strokeStyle = '#c77dff'; c.lineWidth = 5; c.beginPath(); c.arc(zx, zy, Math.max(0, zr), 0, 7); c.stroke(); c.restore();

      const M = 84, q = M / S, mx = W - M - 8, my0 = 8; c.save(); c.globalAlpha = .88; box(mx, my0, M, M, 8, '#23102b'); c.beginPath(); c.roundRect(mx, my0, M, M, 8); c.clip(); c.translate(mx, my0);
      for (const b of map.rects) if (b.k) { c.fillStyle = '#7d5a8c'; c.fillRect(b.x * q, b.y * q, b.w * q, b.h * q); }
      c.lineWidth = 1.5; c.strokeStyle = '#fff'; c.beginPath(); c.arc(nx * q, ny * q, nr * q, 0, 7); c.stroke(); c.strokeStyle = '#c77dff'; c.lineWidth = 2; c.beginPath(); c.arc(zx * q, zy * q, zr * q, 0, 7); c.stroke(); disc(eye[0] * q, eye[1] * q, 3.5, '#ffc233'); c.restore();
      if (my && phase === 'play') {
        const out = my[7] && Math.hypot(eye[0] - zx, eye[1] - zy) > zr;
        word(!my[7] ? 'Knocked out, watching' : out ? 'Get back in the zone!' : moving ? 'Zone is closing' : zt < 100 ? `Zone closes in ${Math.ceil(zt)}` : '', 150, 26, 17, out ? '#ff8f88' : '#fff');
        if (my[7]) { box(W / 2 - 70, H - 22, 140, 12, 6, '#23102b'); box(W / 2 - 68, H - 20, 136 * my[4] / 100, 8, 4, my[4] > 35 ? '#5fd792' : '#ff5a4f'); }
      }
      snap.f.filter(f => snap.time - f[2] < 5).forEach((f, i) => word(f[0] < 0 ? `${nameOf(f[1])} is out` : `${nameOf(f[0])} beat ${nameOf(f[1])}`, 150, 50 + i * 20, 14, '#ffd86b'));
      for (const s of [moveStick, aimStick]) if (s) { c.globalAlpha = .45; disc(s.x, s.y, 42, '#23102b'); c.globalAlpha = .8; disc(s.x + s.dx * 34, s.y + s.dy * 34, 19, s === aimStick ? '#ff5a4f' : '#fff3d9'); c.globalAlpha = 1; }
    };
    const idle = () => { c.fillStyle = '#6fbf5a'; c.fillRect(0, 0, W, H); };

    /* ---- controls ---- */
    const spot = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
    const look = e => { const [x, y] = spot(e), cx = Math.max(W / 2 - 40, Math.min(Royale.SIZE - W / 2 + 40, pred.x)), cy = Math.max(H / 2 - 40, Math.min(Royale.SIZE - H / 2 + 40, pred.y)); aim = Math.atan2(y - H / 2 - (pred.y - cy), x - W / 2 - (pred.x - cx)); };
    cv.addEventListener('pointerdown', e => {
      if (phase !== 'play') return; cv.setPointerCapture(e.pointerId); if (e.pointerType === 'mouse') { look(e); mouse = true; return; }
      const [x, y] = spot(e), s = { id: e.pointerId, x, y, dx: 0, dy: 0 }; if (x < W / 2 && !moveStick) moveStick = s; else if (!aimStick) aimStick = s; else moveStick ||= s;
    });
    cv.addEventListener('pointermove', e => {
      if (phase !== 'play') return; if (e.pointerType === 'mouse') return look(e);
      const s = [moveStick, aimStick].find(q => q?.id === e.pointerId); if (!s) return; const [x, y] = spot(e), dx = x - s.x, dy = y - s.y, l = Math.max(38, Math.hypot(dx, dy)); s.dx = dx / l; s.dy = dy / l;
    });
    for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (e.pointerType === 'mouse') mouse = false; if (moveStick?.id === e.pointerId) moveStick = null; if (aimStick?.id === e.pointerId) aimStick = null; });

    let invited = (/^#royale-([A-Z0-9]{5})$/i.exec(location.hash)?.[1] || '').toUpperCase();
    const bye = () => shut();                                // closing the page frees the seat at once
    addEventListener('pagehide', bye);
    idle(); menu();
    return {
      key(k) { if (phase !== 'play') return false; if (k === 'space') { mouse = true; return true; } held[k] = true; return true; },
      keyup(k) { if (k === 'space') mouse = false; held[k] = false; },
      pause() { held = {}; mouse = false; moveStick = aimStick = null; },
      destroy() { removeEventListener('pagehide', bye); shut(); }
    };
  }
});
