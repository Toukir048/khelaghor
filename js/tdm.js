GAMES.push({
  id: 'tdm', name: 'Fire Circle', tab: 'Fire Circle', hint: 'Choose a player and a map, then create a room for 2 to 4 friends or play with bots.',
  icon: '<path d="M4 17h19l2-3h11v4H26l-2 3h-6l-2 7h-5l2-7H9l-5 4z" fill="#5b6470"/><circle cx="29" cy="28" r="7" fill="none" stroke="#e2352b" stroke-width="2.5"/><path d="M29 18v6M29 32v6M19 28h6M33 28h6" stroke="#e2352b" stroke-width="2.5"/>',
  summary: () => `${Store.get('tdm.stats', {}).k || 0} kills`,
  mount(root, api) {
    const PREFIX = 'squadplay-tdm-', LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', BOTS = ['Shaheen', 'Baaz', 'Doel', 'Tiya', 'Moyna', 'Kokil', 'Shalik', 'Eagle', 'Chil', 'Tuntuni', 'Kobutor', 'Machranga', 'Fingey', 'Babui', 'Payra', 'Shokun', 'Bok', 'Pecha', 'Dahuk', 'Kak'], TEAMS = ['Blue', 'Orange'], touch = matchMedia('(pointer:coarse)').matches;
    const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
    const btn = UI.btn;
    const poster = el('div', { className: 'poster' }), panel = el('div', { className: 'lobby' }); root.append(poster, panel);
    let loadText = 'Loading players';
    let peer = null, links = [], hostLink = null, isHost = false, me = 0, code = '', phase = 'menu';       // menu, wait, lobby, play, over
    let roster = [], bots = true, sim = null, seq = 0, seen = -1, clock = null, lastNet = 0, simT = 0, heard = 0, dead = false;
    let name = String(Store.get('tdm.name', '') || Squad.name).slice(0, 12), gun = Math.max(0, Math.min(3, Store.get('tdm.gun', 0) | 0)), level = Store.get('tdm.level', 'Normal'); if (!TDM.LEVELS[level]) level = 'Normal';
    let mode = 0, mapN = Math.max(0, Math.min(2, Store.get('tdm.place', 2) | 0)), fpv = Store.get('tdm.fp', false) === true, watching = false, target = -1, streak = 0, dealt = [0, 0], slid = false;
    let view = null, raf = 0, last = 0, who = Math.max(0, Math.min(3, Store.get('tdm.who', 0) | 0)), stage = null;
    const CAST = People.CAST.soldiers, sexOf = p => CAST[p?.[16] ?? who]?.sex || 'm';
    const cleanName = s => String(s ?? '').replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '').trim().slice(0, 12) || 'Player';
    const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.append(s); });
    const num = v => Number.isFinite(v) ? v : 0;

    /* ---- menu and lobby ---- */
    const show = (...kids) => { panel.className = 'lobby'; panel.hidden = !kids.length; panel.replaceChildren(...kids); };
    const stats = () => { const s = Store.get('tdm.stats', {}); api.hud([['Kills', s.k || 0], ['Wins', s.w || 0], ['Matches', s.n || 0], ['Best kills', s.b || 0]]); };
    const setGun = i => { gun = i; Store.set('tdm.gun', i); choices(); };
    const solo = s => (s?.m || 0) > 0, tint = (s, p) => !p ? 1 : solo(s) ? p[0] === me ? 0 : 1 : p[1], won = s => !!mine && s.win === (solo(s) ? me : mine[1]);
    const setView = v => { fpv = v; Store.set('tdm.fp', v); shell?.classList.toggle('fp', v); dist = 2.3; if (v && ctl.low === 2) ctl.low = 0; };
    const setRule = () => { Store.set('tdm.place', mapN); choices(); if (phase === 'lobby') { lobby(); sendLobby(); } else if (phase === 'menu') { const f = document.getElementById('tdm-name'); if (f) name = f.value.slice(0, 12); menu(); } if (phase === 'menu') remap(mapN); };
    const choices = () => { const lead = phase === 'menu' || isHost, K = Object.keys(TDM.LEVELS); api.options([...(lead ? [{ label: 'Map', step: TDM.MAPS, at: mapN, set(i) { mapN = i; setRule(); } }] : []), ...TDM.GUNS.slice(0, 4).map((g, i) => ({ in: 'Weapon', label: g.name, on: i === gun, run: () => setGun(i) })), ...[['1st', true], ['3rd', false]].map(([label, v]) => ({ in: 'View', label, on: fpv === v, run() { setView(v); choices(); } })), ...(lead ? [{ label: 'Bots', step: K, at: K.indexOf(level), set(i) { level = K[i]; Store.set('tdm.level', level); choices(); } }] : []), ...(touch ? [{ label: 'Gyroscope', step: Gyro.MODES, at: Gyro.mode, async set(i) { await gyroMode(i); choices(); } }, { label: 'Arrange buttons', run: editAlone }] : [])]); };
    const cast = () => { const row = el('div', { className: 'sqcast' }, ...CAST.map((p, i) => { const b = btn(p.name, () => { who = i; Store.set('tdm.who', i); for (const q of row.children) q.setAttribute('aria-pressed', q === b); People.say(api.audio(), p.sex, 'start', { rank: 3, gap: 0 }); }); b.setAttribute('aria-pressed', i === who); return b; })); return [el('small', { className: 'sqlab', textContent: 'Your player' }), row]; };
    const mapCard = on => Squad.card({ names: TDM.MAPS.slice(0, 3), at: mapN, pics: ['tdm0', 'tdm1', 'tdm2'], sub: `Teams, first to ${TDM.GOAL}`, set: on ? i => { mapN = i; setRule(); } : null });
    const menu = (msg = '') => {
      phase = 'menu'; stats(); choices();
      const who1 = el('input', { id: 'tdm-name', maxLength: 12, value: name, placeholder: 'Your name', autocomplete: 'off' }), room = el('input', { id: 'tdm-code', maxLength: 5, placeholder: 'Room code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, value: invited, className: 'code' }), note = el('p', { className: 'note', textContent: msg || loadText }); note.setAttribute('role', 'status');
      room.oninput = () => { room.value = room.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
      const keep = () => { name = cleanName(who1.value); Store.set('tdm.name', name); }, go = () => { keep(); if (room.value.length !== 5) { note.textContent = 'The code has 5 letters.'; room.focus(); return; } join(room.value); }, make = () => { keep(); create(); };
      room.onkeydown = e => { if (e.key === 'Enter') go(); };
      Squad.lay(panel, { people: [{ name: name || 'You', me: true, tag: 'You' }], max: 4, add: make, card: mapCard(true), left: cast(), right: [el('label', { htmlFor: 'tdm-name', textContent: 'Name' }), who1, el('label', { htmlFor: 'tdm-code', textContent: "Join a friend's room" }), el('div', { className: 'row' }, room, btn('Join', go)), note], foot: [Squad.act('room', 'Create room', make), UI.big('Play with bots', () => { keep(); return practice(); }, 'main')] });
    };
    const waiting = text => { phase = 'wait'; show(el('strong', { textContent: text }), UI.wait('Wait a moment'), btn('Cancel', () => leave())); };
    // everyone in the room, me first
    const party = () => phase === 'lobby' ? [...roster].sort((a, b) => (b.id === me) - (a.id === me) || a.id - b.id) : [{ id: 0, who, team: 0, me: true }];
    const lobby = () => {
      phase = 'lobby'; stats(); choices(); const team = roster.find(p => p.id === me)?.team, start = isHost ? btn('Start match', async () => { start.textContent = 'Loading the map'; if (await ready()) setTimeout(begin, 60); else start.textContent = 'Start match'; }, 'main') : null; if (start) start.disabled = !bots && roster.length < 2;
      Squad.lay(panel, { people: party().map(p => ({ name: p.name, me: p.id === me, host: p.id === 0, team: p.team, tag: `${p.id === 0 ? 'Host, ' : ''}${TEAMS[p.team].toLowerCase()} team` })), max: 4, add: () => { const f = panel.querySelector('.sqright'); f.classList.remove('hey'); void f.offsetWidth; f.classList.add('hey'); }, top: [Squad.code('tdm', code)],
        card: mapCard(isHost), left: [el('small', { className: 'sqlab', textContent: 'Your team' }), Squad.teams(team, to => { if (isHost) { swap(me, to); lobby(); sendLobby(); } else send(hostLink, { t: 'team', team: to }); }), isHost ? Squad.flip('Bots', bots, v => { bots = v; Store.set('tdm.bots', v); lobby(); sendLobby(); }) : null],
        right: Squad.friends(), foot: [start?.disabled ? el('p', { className: 'note', textContent: 'You need at least 2 players.' }) : null, Squad.act('out', 'Leave room', () => leave(), 'sqout'), start || el('p', { className: 'sqwait', textContent: 'Waiting for the host to start' })] });
    };
    const swap = (id, team) => { const p = roster.find(q => q.id === id); if (p) p.team = team ? 1 : 0; };

    /* ---- network: the room creator hosts, everyone else connects to them ---- */
    const talk = p => Talk.start({ peer: p, me: () => me, list: () => roster, teams: () => mode === 0 }), addr = v => String(v || '').replace(/[^\w-]/g, '').slice(0, 80);
    const shut = () => { Talk.stop(); const p = peer; peer = null; links = []; hostLink = null; isHost = false; sim = null; seen = -1; roster = []; p?.destroy(); clock?.(); clock = null; close3d(); };
    const leave = msg => { shut(); code = ''; Cloud.at(null); menu(typeof msg === 'string' ? msg : ''); };
    const send = (l, m) => { if (l?.open) try { l.send(m); } catch { /* closing */ } };
    const all = m => { m.q = ++seq; for (const l of links) send(l, m); };
    const sendLobby = () => all({ t: 'l', r: roster.map(p => [p.id, p.name, p.team, p.pr, p.who | 0]), bots, m: mode, mp: mapN }) || Talk.update();
    const create = () => {
      bots = !!Store.get('tdm.bots', false);   // friends play among themselves unless the host asks for bots
      shut(); waiting('Opening room'); const p = peer = Link.host(PREFIX); Link.status('Opening the room');
      p.on('open', () => { if (peer !== p || isHost) return; code = p.code; Cloud.at(code); isHost = true; me = 0; roster = [{ id: 0, name, team: 0, gun, who, pr: addr(p.peer.id) }]; talk(p.peer); startClock(); lobby(); });
      p.on('connection', l => { if (peer === p) welcome(l); }); p.on('error', e => { if (peer === p && !isHost) leave(e.type === 'library' ? Link.why('library') : 'The room server did not answer. Try again.'); });
    };
    const welcome = l => {                                   // host side: a player knocks
      l.on('data', m => {
        if (!isHost || !m || typeof m !== 'object') return; l.heard = performance.now();
        if (m.t === 'hi' && l.pid === undefined) {
          const id = [1, 2, 3].find(i => !roster.some(p => p.id === i)), no = phase !== 'lobby' ? 'The match has already started.' : id === undefined ? 'This room is full.' : ''; if (no) { send(l, { t: 'no', why: no }); setTimeout(() => l.close(), 1500); return; }
          l.pid = id; links.push(l); const n = roster.filter(p => p.team === 0).length; roster.push({ id, pr: addr(l.peer), name: cleanName(m.name), team: n > roster.length - n ? 1 : 0, gun: 0, who: Math.max(0, Math.min(3, num(m.who) | 0)) }); roster.sort((a, b) => a.id - b.id); send(l, { t: 'ok', id }); sendLobby(); api.sound('point'); lobby();
        } else if (l.pid === undefined) return;
        else if (m.t === 'team' && phase === 'lobby') { swap(l.pid, m.team === 1); lobby(); sendLobby(); }
        else if (m.t === 'i') {
          const r = roster.find(p => p.id === l.pid), g = Math.max(0, Math.min(3, num(m.g) | 0)); if (r) r.gun = g; const p = sim?.players.find(q => q.id === l.pid && !q.bot); if (!p || m.q < l.q) return; l.q = m.q; p.want = g;
          p.in = { x: Math.max(-1, Math.min(1, num(m.x))), y: Math.max(-1, Math.min(1, num(m.y))), yaw: num(m.a), pitch: Math.max(-1.3, Math.min(1.3, num(m.b))), f: m.f === 1, ads: m.z === 1, c: m.c === 2 ? 2 : m.c === 1 ? 1 : 0, run: m.u === 1, fp: m.o === 1, j: num(m.j), r: num(m.r), n: num(m.n), s: m.s === 1 ? 1 : 0, vt: Math.max(sim.time - .4, Math.min(sim.time, num(m.v))) };
        }
      });
      l.on('close', () => drop(l)); l.on('error', () => drop(l));
    };
    const drop = l => { if (!links.includes(l)) return; links = links.filter(q => q !== l); try { l.close(); } catch { /* gone */ } roster = roster.filter(p => p.id !== l.pid); Talk.update(); sim?.leave(l.pid, bots); if (phase === 'lobby') { lobby(); sendLobby(); } };
    const join = c5 => {
      shut(); waiting('Joining ' + c5); const p = peer = Link.join(PREFIX, c5), l = hostLink = p; let limit = 0; Link.status('Finding the room'); p.on('step', x => { if (peer === p && phase === 'wait') Link.status(x); });
      p.on('error', e => { if (peer === p) leave(Link.why(e.type)); }); l.on('open', () => { l.send({ t: 'hi', name, who }); Link.status('Almost there'); limit = setTimeout(() => { if (peer === p && phase === 'wait') leave('The room did not answer. Try again.'); }, 12000); });
      {
        l.on('data', m => {
          if (peer !== p || !m || typeof m !== 'object') return; heard = performance.now();
          if (m.t === 'no') { clearTimeout(limit); return leave(m.why === 'This room is full.' ? m.why : 'The match has already started.'); }
          if (m.t === 'ok') { clearTimeout(limit); me = Number(m.id); code = c5; Cloud.at(c5); talk(p.peer); startClock(); return; }
          if (!(m.q > seen)) return; seen = m.q;             // messages can arrive out of order
          if (num(m.m) || num(m.mp) > 2) return leave('The host has an older version of the game. Ask them to update it.');
          if (m.t === 'l' && Array.isArray(m.r)) { const next = m.r.slice(0, 4).map(r => ({ id: Number(r[0]), name: cleanName(r[1]), team: r[2] ? 1 : 0, pr: addr(r[3]), who: Math.max(0, Math.min(3, num(r[4]) | 0)) })), rule = [mode, mapN].join(), was = (mapN = Math.max(0, Math.min(2, num(m.mp) | 0)), rule === [mode, mapN].join()), same = was && phase === 'lobby' && bots === !!m.bots && JSON.stringify(next) === JSON.stringify(roster); roster = next; bots = !!m.bots; Talk.update(); if (Engine.can) Engine.load(mapN).catch(() => {}); if (!same) { close3d(); lobby(); } }
          else if (m.t === 's' && Array.isArray(m.p) && Array.isArray(m.e) && Array.isArray(m.n) && Array.isArray(m.sc)) receive(m);
        });
        const gone = () => { if (peer === p && phase !== 'menu') leave('The host left the room.'); }; l.on('close', gone);
      }
    };
    // The engine fetches a map when it is chosen; a match starts once it is there.
    const ready = async () => { if (!view?.cpp || Engine.at === mapN) return true; const was = phase; if (was === 'menu') waiting('Loading the map'); try { await Engine.load(mapN); } catch (e) { console.error(e); if (was === 'menu') leave('The map did not load. Check your internet and try again.'); else tell('The map did not load. Check your internet.'); return false; } return !dead && (was === 'menu' ? phase === 'wait' : phase === was); };
    const practice = async () => { if (!view) { if (failed) return leave('The 3D players did not load. Check your internet and open the game again.'); waiting('Getting the game ready'); const w = setInterval(() => { if (dead || phase !== 'wait') clearInterval(w); else if (view || failed) { clearInterval(w); phase = 'menu'; practice(); } }, 150); return; } if (view.cpp) { if (await ready()) practice1(); return; } if (TDM.shown !== mapN) { waiting('Loading the map'); setTimeout(() => { if (phase === 'wait') practice1(); }, 80); } else practice1(); };
    const practice1 = () => { shut(); isHost = true; me = 0; bots = true; roster = [{ id: 0, name, team: 0, gun, who }]; startClock(); begin(); };
    const nameOf = id => id < 0 ? 'The circle' : id >= 10 ? BOTS[(id - 10) % BOTS.length] : roster.find(p => p.id === id)?.name || 'Bot';
    const begin = () => {
      if (!isHost) return; const mine = roster.find(p => p.id === 0); if (mine) mine.gun = gun; if (!bots && !mode && roster.length > 1 && new Set(roster.map(p => p.team)).size < 2) roster.slice(Math.ceil(roster.length / 2)).forEach(p => { p.team = 1 - p.team; }); const people = roster.map(p => ({ id: p.id, team: p.team, gun: p.gun, who: p.who })); let b = 10; if (bots && mode) while (people.length < (mode === 2 ? mapN === 3 ? 18 : 10 : 8)) people.push({ id: b++, team: 0, bot: true }); else if (bots) for (const t of [0, 1]) while (people.filter(p => p.team === t).length < TDM.TEAM) people.push({ id: b++, team: t, bot: true });
      if ((mode ? people.length : new Set(people.map(p => p.team)).size) < 2) return; TDM.map(mapN); sim = TDM.create(people, level, { mode, warm: Squad.WARM }); const s = sim.snapshot(); all(s); receive(s);
    };
    // A worker timer keeps the host running when its tab is in the background.
    const startClock = () => {
      clock?.(); simT = performance.now(); lastNet = 0; heard = simT; const plain = () => { const i = setInterval(beat, 16); clock = () => clearInterval(i); };
      try { const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),16)'], { type: 'text/javascript' })), w = new Worker(url); w.onmessage = beat; w.onerror = plain; clock = () => { w.terminate(); URL.revokeObjectURL(url); }; } catch { plain(); }
    };
    let beatAt = performance.now(), lootN = -1, lootAt = 0, loot = [];   // the list of things lying about is only sent when it changes, or once a second
    const beat = () => {
      const t = performance.now(), i = input(), idle = t - beatAt; beatAt = t; if (idle > 700) { heard = Math.max(heard, t - 3000); for (const l of links) l.heard = Math.max(l.heard, t - 3000); }   // this screen was busy, not the others silent
      if (isHost) {
        for (const l of [...links]) if (t - l.heard > 25000) drop(l);
        if (sim) { const p = sim.players.find(q => q.id === me); if (p) { p.in = i; p.want = gun; } let d = Math.min(.25, (t - simT) / 1000); while (d > 1e-4) { sim.step(Math.min(d, 1 / 60)); d -= 1 / 60; } if (t - lastNet > (sim.over ? 500 : 50)) { lastNet = t; const s = JSON.parse(JSON.stringify(sim.snapshot())); if (s.l.length === lootN && t - lootAt < 1000) { const { l, ...thin } = s; all(thin); } else { lootN = s.l.length; lootAt = t; all(s); } receive(s); } }
        else if (t - lastNet > 1500) { lastNet = t; sendLobby(); }
      } else if (hostLink) {
        if (t - heard > 25000) return leave('Connection to the room was lost.'); const r3 = n => Math.round(n * 1000) / 1000;
        if (t - lastNet > (phase === 'play' ? 33 : 1000)) { lastNet = t; send(hostLink, { t: 'i', q: ++seq, x: r3(i.x), y: r3(i.y), a: r3(i.yaw), b: r3(i.pitch), f: +!!i.f, z: +!!i.ads, c: i.c, u: +!!i.run, o: +!!i.fp, j: i.j, r: i.r, n: i.n, s: i.s, v: r3(i.vt), g: gun }); }
      }
      simT = t;
    };

    /* ---- the match on this screen ---- */
    let shell = null, ui = {}, buf = [], offset = null, lastEv = 0, mine = null, body = null, life = -1, counted = false, feed = [], pops = [], state = 0;
    let yaw = 0, pitch = 0, kick = 0, zoom = 0, dist = 2.3, drift = [0, 0, 0], ammo = 0, cool = 0, stepT = 0, hurtAt = -9, shotAt = -9, hitAt = -9, killAt = -9, hitHead = false, hurtFrom = 0, locked = false, menuOpen = false;
    const ctl = { keys: {}, fire: false, ads: false, low: 0, lock: false, j: 0, r: 0, n: 0, s: 0, stick: null, looks: new Map() };
    const calm = () => { ctl.keys = {}; ctl.fire = false; ctl.stick = null; ctl.lock = false; ctl.looks.clear(); ui.stick?.classList.remove('on', 'run', 'lock'); ui.knob && (ui.knob.style.transform = ''); };
    const now = () => performance.now() / 1000, shownTime = () => offset === null ? 0 : now() + offset - .1;
    const playing = () => phase === 'play' && mine && mine[10] & 1;
    const input = () => {
      let x = (ctl.keys.right ? 1 : 0) - (ctl.keys.left ? 1 : 0), y = (ctl.keys.up ? 1 : 0) - (ctl.keys.down ? 1 : 0); if (ctl.stick) { x = ctl.stick.x; y = ctl.stick.y; } else if (ctl.lock) y = 1; const run = ctl.lock || (fpv ? y > .6 : !!ctl.stick?.run || !!ctl.keys.run);
      const on = playing() && !menuOpen; return { x: on ? x : 0, y: on ? y : 0, yaw, pitch: Math.max(-1.3, Math.min(1.3, pitch + kick)), f: on && ctl.fire, ads: ctl.ads, c: fpv && ctl.keys.run ? 1 : ctl.low, run, fp: fpv, j: ctl.j, r: ctl.r, n: ctl.n, s: ctl.s, vt: shownTime() };
    };
    const svg = k => `<svg viewBox="0 0 512 512" aria-hidden="true">${ICONS[k]}</svg>`, gunSvg = g => `<svg viewBox="60 172 392 168" aria-hidden="true">${GUN_ICONS[g]}</svg>`;
    // Turning the phone to aim: off, only while aiming, or always.
    const gyroLook = () => { if (ui.gyro) { ui.gyro.classList.toggle('held', Gyro.mode > 0); ui.gyro.dataset.n = ['OFF', 'AIM', 'ON'][Gyro.mode]; ui.gyro.setAttribute('aria-label', 'Gyroscope: ' + Gyro.MODES[Gyro.mode]); } };
    let sayT = 0; const tell = text => { if (!ui.tip) return; ui.tip.textContent = text; clearTimeout(sayT); sayT = setTimeout(() => { if (ui.tip?.textContent === text) ui.tip.textContent = ''; }, 2600); };
    const gyroMode = async (to = (Gyro.mode + 1) % 3) => {
      Gyro.mode = to; gyroLook(); tell('Gyroscope: ' + Gyro.MODES[to]); if (!to) return;
      if (!await Gyro.ask()) { Gyro.mode = 0; gyroLook(); tell('The gyroscope is not allowed or not available here'); return; }
      setTimeout(() => { if (shell && Gyro.mode && !Gyro.working) { Gyro.mode = 0; gyroLook(); tell('No gyroscope found on this phone'); } }, 1500);
    };
    root.addEventListener('click', () => { if (touch && Gyro.mode) Gyro.ask(); }, true);   // iPhone wants a tap before it shares the sensor
    const tilt = (left, up) => { if (phase !== 'play' || menuOpen || !Gyro.mode || Gyro.mode === 1 && !ctl.ads || !(mine && mine[10] & 1)) return; const k = Gyro.SPEEDS[Gyro.speed] * (1 - zoom * (mine[8] === 3 ? .72 : .3)); yaw += left * k; pitch = Math.max(-1.25, Math.min(1.25, pitch + up * k)); };
    const hold = (k, label, down, up) => { const b = el('button', { type: 'button', className: 'pad ' + k, innerHTML: PAD_ART(k.split(' ')[0]) }); b.setAttribute('aria-label', label); b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('on'); down(); if (k[0] === 'f' || k === 'ads') { ctl.looks.set(e.pointerId, stage.at(e.clientX, e.clientY)); b.setPointerCapture(e.pointerId); } }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, e => { b.classList.remove('on'); ctl.looks.delete(e.pointerId); up?.(); }); return b; };
    const act = { jump: () => { if (body?.slide > 0) { ctl.low = 0; ctl.j++; } else if (ctl.low) ctl.low = 0; else ctl.j++; }, reload: () => { ctl.r++; if (mine && ammo < TDM.GUNS[mine[8]].mag) shout(mine, 'load', 0, 2, 8); }, nade: () => { ctl.n++; if (mine?.[14]) { shout(mine, 'nade', 0, 3, 3); view?.throwing(); } }, swap: () => { ctl.s = ctl.s ? 0 : 1; ctl.ads = false; }, ads: () => { ctl.ads = !ctl.ads; ctl.lock = false; }, crouch: () => { ctl.low = ctl.low === 1 ? 0 : 1; if (!fpv) ctl.lock = false; }, prone: () => { if (fpv) return; ctl.low = ctl.low === 2 ? 0 : 2; ctl.lock = false; } };
    /* ---- the player's own button layout: place, size and see-through amount of each control ---- */
    // Changing weapons in the middle of a match. In a battle royale you only have what you picked up.
    const royale = () => buf[buf.length - 1]?.m === 2, take = n => { if (n < 4 && !royale()) { gun = n; Store.set('tdm.gun', n); } ctl.s = n < 4 ? 0 : 1; ctl.ads = false; choose(false); noise('click', 0); };
    const choose = open => { if (!ui.picks) return; ui.picks.hidden = !open || royale(); if (!ui.picks.hidden) [...ui.picks.children].forEach((b, n) => b.classList.toggle('held', n < 4 ? ctl.s === 0 && gun === n : ctl.s === 1)); };
    act.next = () => { if (royale()) { ctl.s = ctl.s || !(mine?.[18] >= 0) ? 0 : 1; ctl.ads = false; return; } take(ctl.s ? 0 : gun === 3 ? 4 : gun + 1); };
    const PARTS = { fire: ['.pad.fire:not(.left)', 'Fire'], fire2: ['.pad.fire.left', 'Left fire'], ads: ['.pad.ads', 'Aim'], jump: ['.pad.jump', 'Jump'], crouch: ['.pad.crouch', 'Crouch'], prone: ['.pad.prone', 'Lie down'], reload: ['.pad.reload', 'Reload'], nade: ['.pad.nade', 'Grenade'], swap: ['.pad.swap', 'Change weapon'], gyro: ['.pad.gyro', 'Gyroscope'], stick: ['.stick', 'Move stick'], guns: ['.gunbar', 'Weapons'], map: ['.map', 'Map'], hp: ['.hp', 'Health'], menu: ['.pad.menu', 'Menu'] }, KEEP = ['fire', 'stick', 'menu'];
    const lim = (v, a, b, d) => Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d;
    const readPads = () => { const o = {}, raw = Store.get('tdm.pads', {}); for (const k in PARTS) if (raw?.[k] && typeof raw[k] === 'object') { const p = raw[k]; o[k] = { x: lim(p.x, 0, 1, .5), y: lim(p.y, 0, 1, .5), s: lim(p.s, .6, 1.8, 1), o: lim(p.o, .2, 1, 1), off: !!p.off && !KEEP.includes(k) }; } return o; };
    let pads = readPads(), feel = lim(Store.get('tdm.feel', 1), .3, 3, 1), editing = null;
    const place1 = k => { const e = shell?.querySelector(PARTS[k][0]), p = pads[k]; if (!e) return; if (k === 'stick' && ctl.stick) return; e.removeAttribute('style'); e.classList.toggle('gone', !!p?.off); if (!p) return; Object.assign(e.style, { left: p.x * 100 + '%', top: p.y * 100 + '%', right: 'auto', bottom: 'auto', margin: 0, transform: 'none', opacity: p.o }); e.style.translate = '-50% -50%'; e.style.scale = p.s; };
    const layout = () => { if (touch && shell) for (const k in PARTS) place1(k); };
    const spotOf = k => {                                    // where a control is now, as shares of the stage
      if (pads[k]) return pads[k]; const e = shell.querySelector(PARTS[k][0]), r = e.getBoundingClientRect(), [x, y] = stage.at(r.left + r.width / 2, r.top + r.height / 2); return pads[k] = { x: lim(x / stage.w, 0, 1, .5), y: lim(y / stage.h, 0, 1, .5), s: 1, o: 1, off: false };
    };
    const edit = done => {
      if (editing || !touch) return; calm(); const old = JSON.stringify(pads), oldFeel = feel; let pick1 = null, drag = null;
      const title = el('b'), row = el('div', { className: 'erow' }), bar = el('div', { className: 'mid editbar' }), step = (text, get, set) => { const v = el('span'), show = () => { v.textContent = text + ' ' + get(); }; show(); return el('div', { className: 'step' }, Object.assign(btn('−', () => { set(-1); show(); }), { ariaLabel: text + ' down' }), v, Object.assign(btn('+', () => { set(1); show(); }), { ariaLabel: text + ' up' })); };
      if (ui.cards && !ui.cards[0].dataset.k) { ui.cards.forEach((c, n) => { c.firstChild.innerHTML = gunSvg(n ? 4 : gun); }); }
      const draw = () => {
        for (const k in PARTS) shell.querySelector(PARTS[k][0])?.classList.toggle('chosen', k === pick1); title.textContent = pick1 ? PARTS[pick1][1] : 'Drag any button to move it'; const p = pick1 && spotOf(pick1), pc = v => Math.round(v * 100) + '%';
        row.replaceChildren(...(p ? [step('Size', () => pc(p.s), d => { p.s = lim(Math.round((p.s + d * .1) * 10) / 10, .6, 1.8, 1); place1(pick1); }), step('Opacity', () => pc(p.o), d => { p.o = lim(Math.round((p.o + d * .1) * 10) / 10, .2, 1, 1); place1(pick1); }), ...(KEEP.includes(pick1) ? [] : [btn(p.off ? 'Show' : 'Hide', () => { p.off = !p.off; place1(pick1); draw(); })])] : [step('Look speed', () => pc(feel), d => { feel = lim(Math.round((feel + d * .1) * 10) / 10, .3, 3, 1); })]));
      };
      const end = keep => { for (const [n, f] of Object.entries(ev)) shell.removeEventListener(n, f, true); if (keep) { Store.set('tdm.pads', pads); Store.set('tdm.feel', feel); } else { pads = JSON.parse(old); feel = oldFeel; } editing = null; bar.remove(); shell.classList.remove('editing'); shell.querySelectorAll('.chosen').forEach(e => e.classList.remove('chosen')); layout(); done(); };
      const ev = {
        pointerdown(e) { if (e.target.closest('.editbar')) return; e.preventDefault(); e.stopPropagation(); const [x, y] = stage.at(e.clientX, e.clientY); let best = null, d = 1e9; for (const k in PARTS) { const n = shell.querySelector(PARTS[k][0]); if (!n || !n.offsetWidth) continue; const r = n.getBoundingClientRect(), [cx, cy] = stage.at(r.left + r.width / 2, r.top + r.height / 2), w = (stage.turned ? r.height : r.width) / 2 + 6, h = (stage.turned ? r.width : r.height) / 2 + 6, q = Math.hypot(x - cx, y - cy) / Math.max(w, h); if (Math.abs(x - cx) < w && Math.abs(y - cy) < h && q < d) { d = q; best = k; } } pick1 = best; if (best) { const p = spotOf(best); drag = { id: e.pointerId, dx: p.x * stage.w - x, dy: p.y * stage.h - y }; place1(best); } draw(); },
        pointermove(e) { if (e.target.closest?.('.editbar') && !drag) return; e.stopPropagation(); if (drag?.id !== e.pointerId || !pick1) return; const [x, y] = stage.at(e.clientX, e.clientY), p = pads[pick1]; p.x = lim((x + drag.dx) / stage.w, .03, pick1 === 'stick' ? .38 : .97, .5); p.y = lim((y + drag.dy) / stage.h, .05, .95, .5); place1(pick1); },
        pointerup(e) { if (drag?.id === e.pointerId) drag = null; if (!e.target.closest?.('.editbar')) e.stopPropagation(); }, click(e) { if (!e.target.closest('.editbar')) { e.stopPropagation(); e.preventDefault(); } }
      }; ev.pointercancel = ev.pointerup;
      editing = { end }; shell.classList.add('editing'); bar.append(title, row, el('div', { className: 'erow' }, btn('Reset all', () => { pads = {}; feel = 1; pick1 = null; layout(); draw(); }), btn('Cancel', () => end(false)), btn('Save', () => end(true), 'main'))); shell.append(bar); for (const [n, f] of Object.entries(ev)) shell.addEventListener(n, f, true); draw();
    };
    // From the menu, the buttons are shown over a still picture of the map.
    const editAlone = () => { if (shell || !view) return; const was = phase; phase = 'edit'; open3d(true); edit(() => { phase = was; close3d(); picked ? was === 'lobby' ? lobby() : menu() : pick(); }); };
    const open3d = (quiet = false) => {
      if (shell) return; calm(); buf = []; offset = null; lastEv = 0; mine = null; life = -1; watching = false; target = -1; streak = 0; dealt = [0, 0]; slid = false; counted = false; feed = []; pops = []; menuOpen = false; ctl.ads = false; ctl.low = 0; ctl.s = 0; body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ground: true, crouch: false, prone: false, fp: fpv, j: ctl.j };
      const d = c => el('div', { className: c }); ui = { score: d('score'), feed: d('feed'), cross: d('cross'), scope: d('scope'), hit: d('hit'), hurt: d('hurt'), dir: d('dir'), hp: d('hp'), ammo: d('ammo'), mid: d('mid'), knob: d('knob'), stick: d('stick'), map: el('canvas', { width: 180, height: 120, className: 'map' }), tip: d('tip'), dmg: d('dmg') };
      ui.cross.append(el('i'), el('i'), el('i'), el('i')); ui.stick.append(ui.knob); ui.hp.append(el('span'), el('i'));
      stage = Arena.open(view.canvas, (w, h) => view?.size(w, h)); shell = stage.el; shell.classList.add('tdm', 'war'); shell.classList.toggle('fp', fpv); shell.append(ui.dmg, ui.scope, ui.hurt, ui.dir, ui.cross, ui.hit, ui.map, ui.score, ui.feed, ui.hp, ui.ammo, ui.tip);
      if (touch) {
        const shoot = () => { ctl.fire = true; ctl.lock = false; }, rest = () => { ctl.fire = false; }, bar = d('gunbar'); ui.picks = d('picks'); ui.picks.hidden = true; TDM.GUNS.forEach((g, n) => { const b = el('button', { type: 'button', className: 'pad card', innerHTML: `<span>${gunSvg(n)}</span>` }, el('b', { textContent: g.name })); b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); take(n); }); ui.picks.append(b); }); ui.cards = [0, 1].map(n => { const b = el('button', { type: 'button', className: 'pad card' }, el('span'), el('b')); b.setAttribute('aria-label', n ? 'Pistol' : 'Main weapon'); b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (ctl.s !== n) { ctl.s = n; ctl.ads = false; } else if (!n) choose(ui.picks.hidden); }); bar.append(b); return b; });
        ui.stick.append(el('span', { className: 'dash', innerHTML: svg('run') })); ui.gyro = el('button', { type: 'button', className: 'pad gyro', innerHTML: svg('gyro'), onclick: () => gyroMode() }); gyroLook();
        shell.append(ui.stick, bar, hold('fire', 'Fire', shoot, rest), hold('fire left', 'Fire', shoot, rest), hold('ads', 'Aim', act.ads), hold('jump', 'Jump', act.jump), hold('crouch', 'Crouch', act.crouch), hold('prone', 'Lie down', act.prone), hold('reload', 'Reload', act.reload), hold('nade', 'Grenade', act.nade), hold('swap', 'Change weapon', act.next), ui.picks, ui.gyro);
      }
      const m = el('button', { type: 'button', className: 'pad menu', innerHTML: svg('menu'), onclick: () => pause() }); m.setAttribute('aria-label', 'Menu'); shell.append(m, ui.mid); layout(); document.activeElement?.blur?.();
      if (!quiet) ui.tip.textContent = touch ? fpv ? 'Left thumb moves, right thumb looks. Crouch while running to slide, then jump.' : 'Left thumb moves, right thumb looks. Push the stick far up to sprint.' : fpv ? 'WASD move, mouse aim, right click sights, Shift slide or crouch, Space jump, R reload, G grenade, Q or 1 to 5 change weapon, V view' : 'WASD move, mouse aim, right click scope, R reload, G grenade, C crouch, Z lie down, Shift sprint, Q or 1 to 5 change weapon, V view'; setTimeout(() => { ui.tip.textContent = ''; }, 6000);
      listen(true); if (touch) { Gyro.side(stage.turned); Gyro.start(tilt); } if (!quiet) People.say(api.audio(), CAST[who].sex, 'start', { rank: 2, gap: 0 }); People.warm(api.audio(), CAST[who].sex, ['fire', 'hurt', 'kill', 'head', 'down', 'load']); cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); if (!touch) grab();
    };
    const close3d = () => { if (!shell) return; if (editing) { editing = null; Store.set('tdm.pads', pads); Store.set('tdm.feel', feel); } listen(false); Gyro.stop(); if (document.pointerLockElement) document.exitPointerLock(); if (view) poster.append(view.canvas); stage.close(); stage = shell = null; ui = {}; cancelAnimationFrame(raf); raf = 0; if (view) { view.first(null); view.zone(99); view.things([]); fit(); posterLoop(); } };
    const grab = () => { try { const p = view.canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* the mouse still works without a lock */ } };
    const pause = () => { if (phase !== 'play') return; menuOpen = true; calm(); if (document.pointerLockElement) document.exitPointerLock(); card(); };
    const card = () => {
      if (editing) return;                                    // respawn, menu and result cards
      const old = state, br = buf[buf.length - 1]?.m === 2; state = phase === 'over' ? 3 : menuOpen ? 2 : mine && !(mine[10] & 1) ? br ? watching ? 0 : 4 : 1 : 0; ui.mid.hidden = !state; if (!state) { ui.mid.replaceChildren(); return; }
      if (state === 1 && old === 1 && ui.mid.firstChild) { const t = ui.mid.querySelector('.count'); if (t) t.textContent = 'Back in ' + Math.max(1, Math.ceil(mine[13])); return; }
      if (state === old && ui.mid.firstChild) return;         // keep the same buttons under the finger
      GameMenu.clear(ui.mid);
      const guns = () => el('div', { className: 'guns' }, ...TDM.GUNS.slice(0, 4).map((g, i) => { const b = btn(g.name, () => { setGun(i); for (const q of b.parentNode.children) q.setAttribute('aria-pressed', q === b); }); b.setAttribute('aria-pressed', i === gun); return b; }));
      if (state === 4) ui.mid.replaceChildren(el('strong', { textContent: `You finished ${place(mine[17])}` }), el('span', { textContent: `Knocked out: ${mine[11]}` }), ...(isHost && !code ? [btn('Play again', () => { phase = 'wait'; close3d(); begin(); }, 'main')] : []), btn('Watch the rest', () => { watching = true; card(); }, isHost && !code ? '' : 'main'), btn('Leave match', () => leave()));
      else if (state === 1) ui.mid.replaceChildren(el('strong', { textContent: 'You were knocked out' }), el('span', { className: 'count', textContent: 'Back in ' + Math.max(1, Math.ceil(mine[13])) }), guns());
      else if (state === 2) {
        const K = Object.keys(Gyro.SPEEDS);
        GameMenu.fill(ui.mid, { note: 'The match keeps going', rows: [GameMenu.pick('Weapon', TDM.GUNS.slice(0, 4).map(g => g.name), gun, i => setGun(i), 'all'), GameMenu.pick('View', ['1st', '3rd'], fpv ? 0 : 1, i => setView(!i)), ...GameMenu.graphics(), GameMenu.voices(), ...(touch ? [GameMenu.pick('Gyro', ['Off', 'Aim', 'On'], Gyro.mode, i => gyroMode(i)), GameMenu.pick('Speed', ['1x', '2x', '3x'], K.indexOf(Gyro.speed), i => { Gyro.speed = K[i]; }), GameMenu.act('Buttons', 'Arrange', () => { ui.mid.hidden = true; edit(() => { state = 0; card(); }); })] : [])], go: () => { menuOpen = false; card(); if (!touch) grab(); }, leave: () => leave() });
      }
      else {
        const s = buf[buf.length - 1], one = solo(s), team = mine ? mine[1] : 0, tb = el('div', { className: 'sides' }), rank = [...s.p].sort((a, b) => s.m === 2 ? a[17] - b[17] : b[11] - a[11] || a[12] - b[12]);
        if (one) tb.append(el('div', { className: 'blue' }, el('table', {}, ...rank.map((p, i) => el('tr', { className: p[0] === me ? 'me' : '' }, el('td', { textContent: `${i + 1}. ${nameOf(p[0])}` }), el('td', { textContent: s.m === 2 ? `${p[11]}` : `${p[11]} / ${p[12]}` })))))); else for (const t of [0, 1]) tb.append(el('div', { className: t ? 'orange' : 'blue' }, el('b', { textContent: `${TEAMS[t]} ${s.sc[t]}` }), el('table', {}, ...s.p.filter(p => p[1] === t).sort((a, b) => b[11] - a[11]).map(p => { const r = el('tr', { className: p[0] === me ? 'me' : '' }, el('td', { textContent: nameOf(p[0]) }), el('td', { textContent: `${p[11]} / ${p[12]}` })); return r; }))));
        const b = [el('strong', { textContent: one ? won(s) ? s.m === 2 ? 'Last one standing!' : 'You win!' : nameOf(s.win) + ' wins' : s.win < 0 ? 'Draw' : s.win === team ? 'Your team wins!' : TEAMS[s.win] + ' team wins' }), tb]; if (isHost && !code) b.push(btn('Play again', () => { phase = 'wait'; close3d(); begin(); }, 'main'), btn('Exit', () => leave())); else if (isHost) b.push(btn('Back to room', () => { sim = null; close3d(); sendLobby(); lobby(); }, 'main')); else b.push(el('span', { textContent: 'The host can start again.' }), btn('Leave room', () => leave())); ui.mid.replaceChildren(...b);
      }
    };
    // before the match: everyone runs about together for a while, nobody can be hurt
    let warmN = 0, back1 = 0; const warming = s => {
      const w = s.w | 0; if (w !== warmN) { if (w && w <= 5) noise('click', 0); if (!w && warmN) { api.sound('point'); tell('The match begins!'); } warmN = w; } if (ui.warm) ui.warm.hidden = !w; if (!w) return; if (!ui.warm) { ui.warm = el('div', { className: 'warm' }, el('b'), el('span', { textContent: 'Nobody can be hurt yet' })); if (isHost) { const b = el('button', { type: 'button', textContent: 'Start now' }); b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (sim) sim.warm = Math.min(sim.warm, 1.2); }); ui.warm.append(b); } shell.append(ui.warm); }
      ui.warm.firstChild.textContent = `The match starts in ${w}`;
    };
    const place = n => n + (['th', 'st', 'nd', 'rd'][n % 10 < 4 && (n % 100 < 11 || n % 100 > 13) ? n % 10 : 0]);
    const receive = s => {
      if (s.l) loot = s.l; else s.l = loot;
      if (phase !== 'play' && phase !== 'over' || phase === 'over' && !s.over) { if (!view) { if (failed) leave('The 3D players did not load. Check your internet and open the game again.'); return; } close3d(); remap(Math.max(0, Math.min(2, num(s.mp) | 0))); phase = 'play'; show(); api.played(); open3d(); }
      const off = s.T - now(); if (offset === null || Math.abs(off - offset) > .5) offset = off; else offset += (off - offset) * (off > offset ? .2 : .03);
      const was = mine; buf.push(s); while (buf.length > 24) buf.shift(); mine = s.p.find(p => p[0] === me) || null;
      if (mine) {
        if (mine[15] !== life) { life = mine[15]; had[0] = mine[18] < 0 ? 0 : mine[8]; had[1] = mine[9]; had[2] = TDM.GUNS[4].mag; Object.assign(body, { x: mine[2], y: mine[3], z: mine[4], vx: 0, vy: 0, vz: 0, ground: !(mine[10] & 512), chute: !!(mine[10] & 512), crouch: false, prone: false, slide: 0, rest: 0, lc: 0, j: ctl.j }); if (body.chute) { tell(touch ? 'Push the left stick to steer. Land near a gold ring for a weapon.' : 'WASD steers. Land near a gold ring for a weapon.'); } slid = false; yaw = mine[5]; pitch = body.chute ? -.35 : 0; kick = 0; ctl.ads = false; ctl.low = 0; ctl.s = 0; ammo = mine[9]; drift = [0, 0, 0]; }
        if (now() - shotAt > .35 || mine[10] & 32 || mine[9] < ammo - 6) ammo = mine[9]; if (was && was[8] !== mine[8]) ammo = mine[9];
        if (was && was[10] & 32 && !(mine[10] & 32)) { ammo = mine[9]; noise('click', 0); }
      }
      const prev = buf[buf.length - 2]; if (prev) for (const p of s.p) { const o = prev.p.find(v => v[0] === p[0]); if (o && o[15] === p[15] && p[14] < o[14]) view.toss(p[0]); }
      for (const e of s.e) if (e[0] > lastEv) { lastEv = e[0]; happened(e, s); }
      warming(s); shell?.classList.toggle('warming', !!s.w);
      const clockText = `${Math.floor(s.left / 60)}:${String(s.left % 60).padStart(2, '0')}`, one = solo(s), lead = one ? Math.max(0, ...s.p.filter(p => p[0] !== me).map(p => p[11])) : 0, up = s.p.filter(p => p[10] & 1).length;
      if (s.m === 2) ui.score.replaceChildren(el('span', { textContent: 'Alive' }), el('b', { textContent: up, className: 'blue' }), el('span', { textContent: 'Out' }), el('b', { textContent: mine ? mine[11] : 0, className: 'orange' })); else ui.score.replaceChildren(el('b', { textContent: one ? mine ? mine[11] : 0 : s.sc[0], className: 'blue' }), el('span', { textContent: clockText }), el('b', { textContent: one ? lead : s.sc[1], className: 'orange' }));
      if (s.m === 2 && Array.isArray(s.l)) view.things(s.l); else view.things([]);
      if (s.over && phase === 'play') { editing?.end(true); phase = 'over'; calm(); if (document.pointerLockElement) document.exitPointerLock(); if (!counted && mine) { counted = true; const st = { ...Store.get('tdm.stats', {}) }; st.n = (st.n || 0) + 1; st.k = (st.k || 0) + mine[11]; if (won(s)) st.w = (st.w || 0) + 1; st.b = Math.max(st.b || 0, mine[11]); Store.set('tdm.stats', st); stats(); } api.sound(won(s) ? 'win' : 'lose'); setTimeout(() => shout(mine, won(s) ? 'win' : 'lose', 0, 5, 1), 700); state = 0; }
      card();
    };
    const happened = (e, s) => {
      const [, k, a, b, c, d] = e, find = id => s.p.find(p => p[0] === id), far = p => p ? Math.hypot(p[2] - body.x, p[4] - body.z) : 30;
      if (k === 's') { if (a !== me) { if (Math.random() < .12) shout(find(a), 'fire', far(find(a))); view.fire(a, b, e.slice(4, -1).length % 3 ? e.slice(4) : e.slice(4, -1), null); noise('shot', far(find(a)), b); } }
      else if (k === 'h') { const v = find(b), top = v && v[3] + (v[10] & 64 ? .22 : v[10] & 2 ? .9 : 1.25); if (v) view.flinch(b); if (v && a >= 0 && (b !== me || !fpv)) { const w = find(a); view.puff(v[2], top + (d ? .35 : 0), v[4], d, w ? v[2] - w[2] : 0, w ? v[4] - w[4] : 0, b === me ? .45 : 1); } if (a === me && b !== me) { hitAt = now(); hitHead = !!d; noise('hit', d ? 1 : 0); dealt = [now(), now() - dealt[0] < .9 ? dealt[1] + num(c) : num(c)]; ui.dmg.textContent = dealt[1]; ui.dmg.className = 'dmg on' + (d ? ' head' : ''); } if (b === me) { hurtAt = now(); const from = find(a); if (from) hurtFrom = Math.atan2(-(from[2] - body.x), -(from[4] - body.z)); noise('hurt', 0); if (mine && mine[7] > 0) shout(mine, 'hurt', 0, 3, 4.5); } }
      else if (k === 'k') { const g = c === 5 ? 'Grenade' : c === 6 ? 'caught' : TDM.GUNS[c]?.name || ''; feed.push([now(), a, b, g, d, tint(s, find(a)), tint(s, find(b))]); if (feed.length > 5) feed.shift(); drawFeed(); { const v = find(b), w = find(a); if (v && c !== 6 && (b !== me || !fpv)) view.puff(v[2], v[3] + (v[10] & 64 ? .3 : v[10] & 2 ? .7 : 1.05), v[4], false, w ? v[2] - w[2] : 0, w ? v[4] - w[4] : 0, b === me ? .8 : 1.7); if (a === me && b !== me) killAt = now(); } if (b === me) shout(mine, 'down', 0, 4, 1); if (a === me && b !== me) { streak = pops0 && now() - pops0 < 4 ? streak + 1 : 1; pops0 = now(); pops = [now(), nameOf(b), d, streak]; noise('ding', streak); shout(mine, d ? 'head' : 'kill', 0, 3, 2.5); } }
      else if (k === 'p') { if (a === me) { tell(b === 5 ? 'Armour on' : b === 6 ? 'First aid: health up' : 'Picked up: ' + (TDM.GUNS[b]?.name || '')); noise('click', 0); if (b < 4) ctl.s = 0; } }
      else if (k === 'g') { view.blast(a, b, c); noise('boom', Math.hypot(a - body.x, c - body.z)); }
    };
    let pops0 = 0;
    const shout = (p, kind, d = 0, rank = 1, gap = 7) => { if (p && d < 22) People.say(api.audio(), sexOf(p), kind, { rank, gap, volume: d ? .5 / (1 + d / 8) : .95 }); };
    const drawFeed = () => { feed = feed.filter(f => now() - f[0] < 5); ui.feed.replaceChildren(...feed.map(([, a, b, g, h, ta, tb]) => el('p', { className: a === me || b === me ? 'me' : '' }, el('b', { textContent: nameOf(a), className: ta ? 'orange' : 'blue' }), ` ${g}${h ? ', headshot' : ''} `, el('b', { textContent: nameOf(b), className: tb ? 'orange' : 'blue' })))); };

    /* ---- sound, made on the spot ---- */
    let hiss = null;
    const noise = (kind, d, g = 0) => {
      const ac = api.audio(); if (!ac) return; try {
        if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate * .8, ac.sampleRate); const x = hiss.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; }
        const t = ac.currentTime, burst = (len, vol, cut, rate = 1) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = hiss; s.playbackRate.value = rate; f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(cut * .18, t + len); v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(f).connect(v).connect(ac.destination); s.start(t, Math.random() * .2); s.stop(t + len); }, thud = (f0, f1, len, vol, type = 'sine') => { const o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(v).connect(ac.destination); o.start(t); o.stop(t + len); };
        const near = 1 / (1 + d * d / 90);
        if (kind === 'shot') { const [len, vol, cut, low] = [[.17, .3, 5200, 150], [.12, .22, 6800, 190], [.34, .42, 3400, 95], [.5, .46, 4200, 85], [.14, .24, 5600, 180]][g] || [.15, .25, 5000, 150]; burst(len * (1 + d / 60), vol * near, cut * (.35 + .65 * near)); thud(low, 45, len * .7, vol * near * .9); }
        else if (kind === 'boom') { burst(.75, .6 * near + .04, 1800); thud(90, 28, .6, .7 * near); } else if (kind === 'hit') thud(d ? 1500 : 950, d ? 1900 : 800, .07, .13, 'triangle'); else if (kind === 'hurt') { burst(.12, .16, 900); } else if (kind === 'click') { burst(.05, .14, 5000); thud(700, 300, .05, .05, 'square'); } else if (kind === 'step') burst(.07, .05, 900, .7); else if (kind === 'slide') burst(.55, .11, 1500, .5); else if (kind === 'ding') { thud(1320 * (1 + (d - 1) * .12), 1320 * (1 + (d - 1) * .12), .3, .13); thud(1980 * (1 + (d - 1) * .12), 1980 * (1 + (d - 1) * .12), .42, .1); }
      } catch { /* no audio here */ }
    };

    /* ---- every frame ---- */
    const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
    const frame = ms => {
      raf = requestAnimationFrame(frame); const dt = Math.min(.05, Math.max(.001, (ms - last) / 1000)); last = ms; if (phase === 'edit' && shell) { view.first(null); view.look([-13, 1.9, TDM.shown > 1 ? 7 : 1], -1.25, 0, 66); view.draw([], [], dt); return; } if (!shell || !buf.length) return;
      const t = shownTime(), i = input(); let a = buf[0], b = buf[buf.length - 1]; for (let n = buf.length - 1; n > 0; n--) if (buf[n - 1].T <= t) { a = buf[n - 1]; b = buf[n]; break; } const k = b.T > a.T ? Math.max(0, Math.min(1.25, (t - a.T) / (b.T - a.T))) : 1;
      const alive = mine && mine[10] & 1, g = mine ? mine[8] : 0, w = TDM.GUNS[g], loading = mine && mine[10] & 32, team = mine ? mine[1] : 0;
      body.fp = fpv; const slidNow = body.slide > 0;
      if (alive && phase === 'play') {                       // move at once, then drift towards what the host says
        TDM.move(body, { ...i, ads: ctl.ads && !loading }, dt); const lag = isHost ? 0 : .09, ex = mine[2] + body.vx * lag - body.x, ey = mine[3] - body.y, ez = mine[4] + body.vz * lag - body.z, far = Math.hypot(ex, ez), pull = far > 2.5 || Math.abs(ey) > 2 ? 1 : far > .25 ? Math.min(1, dt * 5) : Math.min(1, dt * 1.5); body.x += ex * pull; body.z += ez * pull; if (Math.abs(ey) > .5 || pull === 1) body.y += ey * pull;
        cool -= dt; const slot = ctl.s ? 4 : null, right = slot === null ? mine[18] < 0 || (royale() ? g !== 4 : g === gun) : g === 4;
        if (i.f && cool <= 0 && ammo > 0 && !loading && right) {   // show my own shot straight away
          cool = w.wait; ammo--; shotAt = now(); shout(mine, 'fire', 0, 2, 6); const from = TDM.shoulder(body, yaw), sp = ctl.ads ? w.spread * .25 : w.spread, ends = []; for (let n = 0; n < w.n; n++) { const r = Math.random() * (g === 2 ? w.spread : g === 3 && ctl.ads ? 0 : sp), q = Math.random() * 6.28, d = TDM.dirOf(yaw + Math.cos(q) * r, i.pitch + Math.sin(q) * r), l = TDM.ray(from, d, 90); ends.push(from[0] + d[0] * l, from[1] + d[1] * l, from[2] + d[2] * l); }
          if (fpv) view.recoil(g, zoom); view.fire(me, g, ends, fpv ? view.muzzle1 : null); noise('shot', 0, g); kick += w.kick * (ctl.ads ? .75 : 1) * (ctl.low === 2 ? .5 : ctl.low ? .7 : 1); yaw += (Math.random() - .5) * w.kick * .7;
        }
        const sp = Math.hypot(body.vx, body.vz); if (body.slide > 0 && !slidNow) { slid = true; noise('slide', 0); } else if (slid && !(body.slide > 0)) { slid = false; if (touch && ctl.low === 1) ctl.low = 0; }
        if (body.ground && sp > 1.5 && !(body.slide > 0)) { stepT += dt * sp; if (stepT > (body.run ? 1.75 : 1.25)) { stepT = 0; noise('step', 0); } }
      }
      if (touch) { Gyro.side(stage.turned); if (!ctl.lock && !ctl.stick) ui.stick.classList.remove('lock'); }
      const settle = kick * Math.min(1, dt * 7); kick -= settle; if (i.f) pitch += settle * .3; pitch = Math.max(-1.25, Math.min(1.25, pitch));
      if (touch && alive && ctl.looks.size) { /* slowed turning near an enemy is applied in look() */ }
      const list = b.p.map(p => { const o = a.p.find(q => q[0] === p[0]), own = p[0] === me && alive, same = o && o[15] === p[15], m = (n, k1 = k) => same ? o[n] + (p[n] - o[n]) * k1 : p[n], f = p[10], s = { id: p[0], side: p[1], team: tint(b, p), slide: !!(f & 256), chute: !!(f & 512), who: p[16] & 3, x: m(2), y: m(3), z: m(4), yaw: same ? turnTo(o[5], p[5], k) : p[5], pitch: m(6), gun: p[8], alive: !!(f & 1), crouch: !!(f & 2), prone: !!(f & 64), run: !!(f & 128), ads: !!(f & 4), ground: !!(f & 16), loading: !!(f & 32), name: nameOf(p[0]), friend: p[1] === team && p[0] !== me }; if (own) Object.assign(s, { x: body.x, y: body.y, z: body.z, yaw, pitch: i.pitch, crouch: body.crouch, prone: body.prone, run: body.run, ground: body.ground, slide: body.slide > 0 && body.ground, chute: !!body.chute, ads: ctl.ads }); return s; });
      seenFoes = list.filter(s => s.alive && s.side !== team); view.zone(b.m === 2 ? TDM.zone(t) : 99);
      const self = list.find(s => s.id === me), scoped = ctl.ads && alive && !loading && phase === 'play'; zoom += ((scoped ? 1 : 0) - zoom) * Math.min(1, dt * 14); const sniper = g === 3 && zoom > .75 && scoped;
      let mine1 = null;
      if (self && fpv && alive && phase === 'play') {         // through the player's own eyes
        const e = TDM.eye(body), sp = Math.hypot(body.vx, body.vz), side = (body.vx * Math.cos(yaw) - body.vz * Math.sin(yaw)) / 5, sl = body.slide > 0 && body.ground; sway += ((sl ? .05 : 0) - side * .012 - sway) * Math.min(1, dt * 9); wide += ((sl ? 7 : body.run ? 3 : 0) * (1 - zoom) - wide) * Math.min(1, dt * 8); drift[1] += (e[1] - drift[1]) * (Math.abs(e[1] - drift[1]) > 1.6 ? 1 : Math.min(1, dt * 20));
        view.look([e[0], Math.max(.25, drift[1]), e[2]], yaw, i.pitch, 66 + wide + ((g === 3 ? w.zoom : Math.min(52, w.zoom - 2)) - 66) * zoom, sway); self.hide = true; mine1 = { who: self.who, gun: g, aim: zoom, loading: !!loading, speed: sp, side, run: body.run, ground: body.ground, vy: body.vy, yaw, pitch: i.pitch, slide: sl, hide: sniper }; if (body.chute) mine1 = null;
      } else if (!alive && watching && phase === 'play' && list.some(s => s.alive)) {   // follow someone who is still in
        let f = list.find(s => s.id === target && s.alive); if (!f) { f = list.find(s => s.alive); target = f.id; } const o = [f.x, f.y + 1.75, f.z], dir = TDM.dirOf(yaw, -.22), l = Math.max(.6, Math.min(3.4, TDM.ray(o, dir.map(v => -v), 3.7) - .3)); view.look(o.map((v, n) => v - dir[n] * l), yaw, -.22, 66);
      } else if (self && (alive || phase === 'over')) { const p = { x: self.x, y: self.y, z: self.z, crouch: self.crouch, prone: self.prone }, o = TDM.shoulder(p, yaw), dir = TDM.dirOf(yaw, i.pitch), want = 2.75 + (back1 += ((body.run ? .4 : 0) - back1) * Math.min(1, dt * 3)) - zoom * 1.75, room = TDM.ray(o, dir.map(v => -v), want + .3) - .25, to = Math.max(.05, Math.min(want, room)); dist = to < dist ? to : dist + (to - dist) * Math.min(1, dt * 8); if (g === 3 && zoom > .75) dist = .05; self.hide = dist < .75; const sy = drift[1] += (o[1] - drift[1]) * (Math.abs(o[1] - drift[1]) > 1.5 ? 1 : Math.min(1, dt * 16)); view.look([o[0] - dir[0] * dist, Math.max(.15, sy - dir[1] * dist), o[2] - dir[2] * dist], yaw, i.pitch, 68 + back1 * 10 * (1 - zoom) + (w.zoom - 68) * zoom); }
      else if (self) { const o = [self.x, self.y + 1.6, self.z], dir = TDM.dirOf(yaw, -.45), l = Math.max(.6, Math.min(4.2, TDM.ray(o, dir.map(v => -v), 4.5) - .3)); view.look(o.map((v, n) => v - dir[n] * l), yaw, -.45, 68); }
      view.first(mine1, dt); view.draw(list, b.n, dt);

      ui.scope.hidden = !sniper; ui.cross.hidden = !alive || sniper || phase !== 'play'; ui.cross.classList.toggle('dot', fpv && zoom > .6); if (dealt[0] && now() - dealt[0] > .9) { dealt[0] = 0; ui.dmg.className = 'dmg'; } const gap = 5 + (g === 2 ? 16 : 0) + Math.min(16, kick * 260) + (Math.hypot(body.vx, body.vz) > 1 ? 4 : 0) - zoom * 3; ui.cross.style.setProperty('--g', gap.toFixed(1) + 'px'); const T1 = now(); ui.hit.className = 'hit' + (T1 - hitAt < .16 ? ' on' : '') + (hitHead ? ' head' : '') + (T1 - killAt < .4 ? ' on kill' : ''); ui.hurt.style.opacity = Math.max(0, .75 - (T1 - hurtAt) * 1.5, alive && mine[7] < 35 ? .35 : 0); ui.dir.style.opacity = Math.max(0, 1 - (T1 - hurtAt)); ui.dir.style.transform = `translate(-50%,-50%) rotate(${yaw - hurtFrom}rad)`;
      if (mine) { ui.hp.firstChild.textContent = mine[7] + (mine[19] ? ' +' + mine[19] : ''); ui.hp.style.setProperty('--a', (mine[19] || 0) + '%'); if (ui.cards) ui.cards[0].hidden = mine[18] < 0; ui.hp.lastChild.style.setProperty('--v', mine[7] + '%'); ui.hp.classList.toggle('low', mine[7] < 35); ui.hp.classList.toggle('shield', !!(mine[10] & 8)); const text = `${w.name}|${loading ? 'Reloading' : ammo + ' / ' + w.mag}|${mine[14]}`; if (ui.cards) { if (g !== 4) { had[0] = g; had[1] = ammo; } else had[2] = ammo; const line = [g, ...had, +!!loading].join(); if (ui.cards.line !== line) { ui.cards.line = line; ui.cards.forEach((c, n) => { const k = n ? 4 : had[0], on = n === +(g === 4); c.classList.toggle('held', on); if (c.dataset.k !== '' + k) { c.dataset.k = k; c.firstChild.innerHTML = gunSvg(k); } c.lastChild.textContent = on && loading ? 'Reload' : `${had[n + 1]} / ${TDM.GUNS[k].mag}`; }); } const b = shell.querySelector('.nade'); if (b.dataset.n !== '' + mine[14]) { b.dataset.n = mine[14]; b.classList.toggle('none', !mine[14]); } } if (ui.ammo.dataset.v !== text) { ui.ammo.dataset.v = text; const [n, m, q] = text.split('|'); ui.ammo.replaceChildren(el('span', { textContent: n }), el('b', { textContent: m }), el('span', { textContent: q + (q === '1' ? ' grenade' : ' grenades') })); } }
      if (pops.length && T1 - pops[0] < 1.8) ui.tip.textContent = (pops[3] > 1 ? ['', '', 'Double! ', 'Triple! ', 'Four in a row! '][Math.min(4, pops[3])] : '') + (pops[2] ? 'Headshot on ' : 'You beat ') + pops[1]; else if (pops.length) { pops = []; ui.tip.textContent = ''; } if (feed.length && T1 - feed[0][0] > 5) drawFeed(); if (state === 1) card();
      for (const [q, on] of [['ads', ctl.ads], ['crouch', ctl.low === 1], ['prone', ctl.low === 2]]) shell.querySelector('.pad.' + q)?.classList.toggle('held', on); radar(list, team);
    };
    let seenFoes = [], sway = 0, wide = 0; const had = [gun, TDM.GUNS[gun].mag, TDM.GUNS[4].mag];
    const still = {}, radar = (list, team) => {
      const c = ui.map.getContext('2d'), [HX, HZ] = TDM.size, s = Math.min(90 / HX, 60 / HZ), px = v => 90 + v * s, pz = v => 60 + v * s; c.clearRect(0, 0, 180, 120);
      if (still.map !== TDM.shown) { still.map = TDM.shown; const q = still.c ||= el('canvas', { width: 180, height: 120 }), k = q.getContext('2d'), line = (r, col, w) => { k.strokeStyle = col; k.lineWidth = w; k.beginPath(); r.forEach(([x, z], i) => i ? k.lineTo(px(x), pz(z)) : k.moveTo(px(x), pz(z))); k.stroke(); }; k.clearRect(0, 0, 180, 120); k.fillStyle = 'rgba(16,18,24,.62)'; k.fillRect(0, 0, 180, 120); if (TDM.shown === 3) { for (const r of TDM.ROADS) line(r, 'rgba(233,214,170,.35)', 2); line(TDM.STREAM, 'rgba(110,190,230,.6)', 5); } k.fillStyle = 'rgba(255,255,255,.3)'; for (const b of TDM.BOXES) if (!['edge', 'home', 'tree', 'table'].includes(b.k)) k.fillRect(px(b.x0), pz(b.z0), (b.x1 - b.x0) * s, (b.z1 - b.z0) * s); } c.drawImage(still.c, 0, 0);
      const S = buf[buf.length - 1]; if (S?.m === 2) { for (const l of (S.l || [])) { c.fillStyle = l[3] === 5 ? '#4aa3ff' : l[3] === 6 ? '#4fe08a' : '#ffc83d'; const u = TDM.shown === 3 ? 2 : 4; c.fillRect(px(l[1]) - u / 2, pz(l[2]) - u / 2, u, u); } c.strokeStyle = '#9fd0ff'; c.lineWidth = 2; c.beginPath(); c.arc(90, 60, TDM.zone(shownTime()) * s, 0, 7); c.stroke(); }
      const fired = new Set((buf[buf.length - 1]?.e || []).filter(e => e[1] === 's').map(e => e[2]));
      for (const p of list) { if (!p.alive || p.side !== team && !fired.has(p.id)) continue; const x = px(p.x), y = pz(p.z); c.save(); c.translate(x, y); c.rotate(-p.yaw); c.fillStyle = p.id === me ? '#fff' : p.side !== team ? '#ff4a3d' : p.team ? '#ffa24d' : '#6db7ff'; c.beginPath(); c.moveTo(0, -7); c.lineTo(4.5, 5); c.lineTo(-4.5, 5); c.fill(); c.restore(); }
    };

    /* ---- controls ---- */
    const look = (dx, dy, k) => {
      if (phase !== 'play' || menuOpen) return; let s = k * (1 - zoom * (mine?.[8] === 3 ? .78 : .4));
      if (touch) { const o = TDM.shoulder(body, yaw); for (const f of seenFoes) { const x = f.x - o[0], z = f.z - o[2], d = Math.hypot(x, z), off = Math.abs(Math.atan2(Math.sin(Math.atan2(-x, -z) - yaw), Math.cos(Math.atan2(-x, -z) - yaw))); if (off < .05 + .5 / d && d < 40 && TDM.clearLine(o, [f.x, f.y + 1.2, f.z])) { s *= .55; break; } } }   // steadier aim on a phone
      yaw -= dx * s; pitch = Math.max(-1.25, Math.min(1.25, pitch - dy * s * .9));
    };
    const KEY = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run' };
    const on = {
      keydown(e) { if (e.target.closest?.('.mid button') && ['Enter', 'Space'].includes(e.code)) return; if (e.code === 'Escape') { if (!menuOpen) pause(); return; } if (KEY[e.code]) ctl.keys[KEY[e.code]] = true; else if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; } else if (e.code === 'Space') act.jump(); else if (e.code === 'KeyR') act.reload(); else if (e.code === 'KeyG') act.nade(); else if (e.code === 'KeyC') act.crouch(); else if (e.code === 'KeyZ') act.prone(); else if (e.code === 'KeyV') setView(!fpv); else if (e.code === 'KeyQ') act.swap(); else if (/^Digit[1-5]$/.test(e.code)) take(e.code[5] - 1); else return; e.preventDefault(); e.stopPropagation(); },
      keyup(e) { if (KEY[e.code]) ctl.keys[KEY[e.code]] = false; e.stopPropagation(); },
      mousemove(e) { if (!touch && (document.pointerLockElement || !locked)) look(e.movementX, e.movementY, .0022); },
      pointerdown(e) {
        if (e.target.closest('.mid,.pad')) return; e.preventDefault(); if (e.pointerType === 'mouse') { if (!document.pointerLockElement && !menuOpen && phase === 'play') grab(); if (e.button === 0) ctl.fire = true; if (e.button === 2) ctl.ads = true; return; }
        const [x, y] = stage.at(e.clientX, e.clientY); if (x < stage.w * .42 && !ctl.stick) { ctl.lock = false; ui.stick.classList.remove('lock'); ctl.stick = { id: e.pointerId, ox: x, oy: y, x: 0, y: 0 }; Object.assign(ui.stick.style, { left: x + 'px', top: y + 'px', bottom: 'auto' }); ui.stick.style.translate = ui.stick.style.transform = ui.stick.style.margin = ''; ui.stick.classList.add('on'); } else ctl.looks.set(e.pointerId, [x, y]);
      },
      pointermove(e) {
        if (e.pointerType === 'mouse' || !stage) return; const [x, y] = stage.at(e.clientX, e.clientY), s = ctl.stick; if (s?.id === e.pointerId) { const dx = x - s.ox, dy = y - s.oy, l = Math.hypot(dx, dy), m = Math.max(46, l); s.x = l > 8 ? dx / m : 0; s.y = l > 8 ? -dy / m : 0; ui.knob.style.transform = `translate(${dx / m * 44}px,${dy / m * 44}px)`; s.run = -dy > 62 && s.y > .8; s.far = -dy > 88 && s.y > .85; ui.stick.classList.toggle('run', s.run); ui.stick.classList.toggle('lock', s.far); if (s.run && ctl.low) ctl.low = 0; return; }
        const p = ctl.looks.get(e.pointerId); if (p) { look(x - p[0], y - p[1], .0062 * feel); p[0] = x; p[1] = y; }
      },
      pointerup(e) { if (e.pointerType === 'mouse') { if (e.button === 0) ctl.fire = false; if (e.button === 2) ctl.ads = false; return; } if (ctl.stick?.id === e.pointerId) { ctl.lock = !!ctl.stick.far; ctl.stick = null; ui.knob.style.transform = ''; ui.stick.classList.remove('on', 'run'); ui.stick.classList.toggle('lock', ctl.lock); ui.stick.removeAttribute('style'); place1('stick'); } ctl.looks.delete(e.pointerId); },
      wheel(e) { if (!e.target.closest?.('.mid')) { e.preventDefault(); if (Math.abs(e.deltaY) > 20 && now() - (on.spun || 0) > .25) { on.spun = now(); act.next(); } } },
      pointerlockchange() { const had = locked; locked = !!document.pointerLockElement; if (had && !locked && phase === 'play' && !menuOpen) pause(); }
    };
    on.pointercancel = on.pointerup;
    const listen = yes => { const f = yes ? 'addEventListener' : 'removeEventListener'; for (const k of ['keydown', 'keyup']) window[f](k, on[k], true); document[f]('pointerlockchange', on.pointerlockchange); if (shell) for (const k of ['mousemove', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) shell[f](k, on[k], { passive: false }); };

    /* ---- the slow camera flight behind the menu ---- */
    let failed = false;  const fit = () => view?.size(poster.clientWidth, poster.clientHeight), watch = new ResizeObserver(() => { if (!shell) fit(); });
    const model = { id: 90, team: 0, who, x: -7, y: 0, z: 1, yaw: Math.PI, pitch: 0, gun, alive: true, crouch: false, ads: false, ground: true };
    const remap = n => { mapN = n; if (!view) { TDM.map(n); return; } if (view.cpp) { if (TDM.shown !== n) TDM.map(n); if (Engine.at !== n) Engine.load(n).catch(e => { console.error(e); tell('The map did not load. Check your internet.'); }); return; } if (TDM.shown !== n || view.map !== n) { TDM.map(n); const inStage = !!shell; view.dispose(); view = createTDMView(); if (!inStage) { poster.append(view.canvas); fit(); posterLoop(); } } };
    // the lobby picture: everyone in the room side by side on the chosen map
    const posterLoop = () => {
      cancelAnimationFrame(raf); last = 0; const go = ms => {
        if (shell || dead) return; raf = requestAnimationFrame(go); if (ms - last < 33) return; const dt = Math.min(.1, (ms - last) / 1000); last = ms; const [mx, mz] = [[-7, 1], [-7, 1], [-12, 4.5]][TDM.shown] || [-7, 1], tall = panel.clientHeight > panel.clientWidth, a = Math.sin(ms / 5200) * .1, d = tall ? 8.6 : 4.7, l = party(), spots = [0, 1, 2, 3].map(n => { const q = Squad.place(n, 4, .86); return { x: mx + q.x, z: mz - q.back, turn: q.turn }; });
        view.look([mx + Math.sin(a) * d, 1.12, mz + Math.cos(a) * d], a, tall ? -.06 : .05, 38); view.draw(l.slice(0, 4).map((p, n) => ({ ...model, id: 90 + p.id, team: p.team, who: p.id === me || phase !== 'lobby' ? who : p.who | 0, gun: p.id === me || phase !== 'lobby' ? gun : [0, 1, 3, 2][p.id & 3], x: spots[n].x, z: spots[n].z, yaw: Math.PI + spots[n].turn })), [], dt); Squad.put(panel, view.camera, spots.map(q => [q.x, 2.02, q.z]));
      }; raf = requestAnimationFrame(go);
    };
    const load = async () => { try { await People.libs(); TDM.map(mapN); let map = null; if (Engine.can) try { await Engine.start(); map = Engine.load(mapN); map.catch(() => {}); } catch (e) { console.warn(e); } if (!map) { await Surfaces.load(['worn', 'steel', 'concrete', 'crate', 'yard'], ['sky']); await Land.load(); } if (dead) return; await People.load(CAST, (n, all) => { loadText = n < all ? `Loading players ${n} of ${all}` : ''; const t = panel.querySelector('.note'); if (t && phase === 'menu') t.textContent = loadText; }); if (dead) return; await map; if (dead) return; TDM.map(mapN); view = createTDMView(null, !!map); poster.append(view.canvas); fit(); watch.observe(poster); if (!shell) posterLoop(); } catch (e) { console.error(e); failed = true; if (!dead) menu('The 3D players did not load. Check your internet and open the game again.'); } };

    const invited = (/^#tdm-([A-Z0-9]{5})$/i.exec(location.hash)?.[1] || '').toUpperCase(), bye = () => shut(); addEventListener('pagehide', bye); Squad.open(); menu(); load();
    return { pause: calm, destroy() { shut(); dead = true; Squad.close(); removeEventListener('pagehide', bye); watch.disconnect(); cancelAnimationFrame(raf); view?.dispose(); view = null; } };
  }
});
