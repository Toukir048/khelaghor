{
  const $ = id => document.getElementById(id);
  const ARROW = { up: 'M12 4l8 12H4z', down: 'M12 20L4 8h16z', left: 'M4 12L16 4v16z', right: 'M20 12L8 20V4z' };
  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', ' ': 'space' };
  let game, play = null, sound = Store.get('sound', true), audio;

  const TONES = { tick: [[330, 0]], point: [[520, 0], [780, .06]], win: [[520, 0], [660, .1], [880, .2]], lose: [[300, 0], [190, .14]] };
  // Everything that sounds goes through one volume control.
  let master = null; const loud = () => (Store.get('vol', 100) / 100) ** 1.6, context = () => { if (!audio) { audio = new (window.AudioContext || window.webkitAudioContext)(); try { master = audio.createGain(); master.gain.value = loud(); master.connect(audio.destination); Object.defineProperty(audio, 'destination', { get: () => master }); } catch { master = null; } } return audio; };
  const Sound = { get on() { return sound; }, set on(v) { sound = !!v; Store.set('sound', sound); if (audio && !sound) audio.suspend?.().catch(() => {}); label(); }, level() { if (master) master.gain.value = loud(); } };
  const beep = kind => {
    if (!sound) return;
    try {
      context(); audio.resume?.()?.catch(() => {});
      for (const [f, at] of TONES[kind]) {
        const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime + at;
        o.type = 'triangle'; o.frequency.value = f; v.gain.setValueAtTime(.12, t); v.gain.exponentialRampToValueAtTime(.001, t + .13);
        o.connect(v).connect(audio.destination); o.start(t); o.stop(t + .14);
      }
    } catch { /* no audio here */ }
  };

  const api = {
    audio() { if (!sound) return null; try { context(); if (audio.state !== 'running') audio.resume?.()?.catch(() => {}); return audio; } catch { return null; } },
    // how tall a drawing 400 wide may be to fill this screen
    tall: (lo, hi) => { const w = innerWidth, h = innerHeight; return Math.round(Math.max(lo, Math.min(hi, 400 * (h - 210) / Math.min(w - 16, 620)))); },
    hint(text) { $('hint').textContent = text; },
    sound: beep,
    played() { if (game) { Store.set(game.id + '.plays', Store.get(game.id + '.plays', 0) + 1); Me.coins += 20; } },
    covered: () => !$('overlay').hidden,
    hud(rows) { if (built !== Quality.level) setTimeout(fresh); $('hud').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); $('hud').className = rows.length > 4 ? 'many' : ''; },
    overlay(title, text, label, run) {
      const o = $('overlay'); o.hidden = !title; o.innerHTML = '';
      if (!title) return;
      const h = document.createElement('strong'), p = document.createElement('span'), b = document.createElement('button');
      h.textContent = title; p.textContent = text; b.textContent = label; b.type = 'button'; b.onclick = run;
      o.append(h, p, b); if (cab.classList.contains('quick')) { if (!state) b.className = 'first'; else o.append(UI.btn('Lobby', () => front(), 'alt')); } if (!cab.classList.contains('front')) b.focus({ preventScroll: true });
    },
    // The set-up of a game, laid out like the settings: a name on the left, its choices on the right. Items with the same `in` share a row,
    // `step` is a list to go through with arrows, and the rest are buttons at the end.
    options(list) {
      const box = $('options'), at = [...box.querySelectorAll('button')].indexOf(document.activeElement), { el, btn, row } = UI, rows = new Map(), acts = []; told(list); if (!list.length) { box.replaceChildren(); return; }
      const one = x => { const b = btn(x.label, x.run); if (x.pic) { const i = new Image(28, 26); i.src = x.pic; i.alt = ''; b.prepend(i); b.classList.add('pic'); } b.disabled = !!x.off; if ('on' in x) b.setAttribute('aria-pressed', x.on); return b; };
      for (const x of list) {
        if (x.step) { const n = x.step.length, go = d => () => x.set((x.at + d + n) % n), a = btn('', go(-1), 'arr prev'), z = btn('', go(1), 'arr'); a.setAttribute('aria-label', `${x.label}, previous`); z.setAttribute('aria-label', `${x.label}, next`); a.disabled = z.disabled = !!x.off; rows.set(x.label, row(x.label, el('div', { className: 'stepper' }, a, el('b', { textContent: x.step[x.at] }), z))); }
        else if (x.in) { let r = rows.get(x.in); if (!r) { const g = el('div', { className: 'swt', role: 'group' }); g.setAttribute('aria-label', x.in); rows.set(x.in, r = row(x.in, g)); r.g = g; } r.g.append(one(x)); if (r.g.children.length > 2) r.classList.add('wide'); if (r.g.children.length > 3) r.classList.add('four'); }
        else { const b = one(x); b.classList.add('small'); acts.push(b); }
      }
      box.replaceChildren(...(rows.size ? [UI.panel('Game setup', ...rows.values(), ...(acts.length ? [el('div', { className: 'acts' }, ...acts)] : []))] : [el('div', { className: 'acts' }, ...acts)]));
      if (at >= 0) box.querySelectorAll('button')[at]?.focus({ preventScroll: true });
    },
    pad(dirs, fn) {
      for (const d of dirs) {
        const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', d);
        b.style.gridArea = { up: '1/2', left: '2/1', down: '2/2', right: '2/3' }[d];
        b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ARROW[d]}" fill="currentColor"/></svg>`;
        b.addEventListener('pointerdown', e => { e.preventDefault(); fn(d); });
        b.addEventListener('click', e => { if (!e.detail) fn(d); });   // keyboard press
        $('pad').append(b);
      }
    }
  };

  /* ---- the list of games, and one game filling the screen ---- */
  const cab = document.querySelector('.cabinet'), bezel = document.querySelector('.bezel'), touch = Arena.touch, base = document.title, cards = [...document.querySelectorAll('.ban')];
  const tabs = () => {
    for (const c of cards) { const e = c.querySelector('small'), t = CATALOG.find(g => g.id === c.dataset.id).score(); e.textContent = t; e.hidden = /^(0 |Best 0|Not )/.test(t); }
    const l = Store.get('recent', []).map(id => CATALOG.find(g => g.id === id)).filter(Boolean).slice(0, 4), r = $('recent'); r.hidden = !l.length; r.replaceChildren(UI.el('span', { textContent: 'Played last' }), ...l.map(g => { const a = UI.el('a', { href: '#' + g.id }, UI.el('i', { className: 'gi g-' + g.id }, UI.el('img', { src: 'img/' + g.art, alt: '' })), g.name); a.dataset.id = g.id; return a; })); $('chipxp').style.setProperty('--v', Me.part * 100 + '%'); $('chipname').textContent = Me.name; $('chiplevel').textContent = 'Level ' + Me.level; $('chipface').replaceChildren(Me.draw(Me.face, Me.photo));
  };
  /* ---- each game has its own lobby over the whole screen. 3D and board games bring theirs; the quick games get one here, with their set-up in it. ---- */
  const FULL = ['tdm', 'cubes', 'hide', 'headball', 'ludo', 'chess', 'lastcard', 'car'], sheet = k => { cab.classList.toggle('setup', k === 'setup'); cab.classList.toggle('rules', k === 'rules'); $('setup').setAttribute('aria-expanded', k === 'setup'); $('rules').setAttribute('aria-expanded', k === 'rules'); };
  function told(list) { const rows = list.some(x => x.step || x.in); cab.classList.toggle('acting', !rows && list.length > 0); $('setup').hidden = !rows; if (!rows) sheet(''); $('setup').querySelector('small').textContent = [...list.filter(x => x.step).map(x => x.step[x.at]), ...list.filter(x => x.in && x.on).map(x => `${x.in}: ${x.label}`)].slice(0, 3).join(', '); }
  $('setup').onclick = () => sheet(cab.classList.contains('setup') ? '' : 'setup'); $('rules').onclick = () => sheet(cab.classList.contains('rules') ? '' : 'rules'); $('shut').onclick = () => sheet(''); bezel.addEventListener('pointerdown', () => sheet(''));
  let built = Quality.level, state = '';                                         // a quick game: '' in its lobby, 'on' while playing
  const front = () => { if (!game || !cab.classList.contains('quick')) return; if (state) play?.pause?.(); state = ''; cab.classList.add('front'); $('front').hidden = false; $('fart').src = 'img/' + game.art; const t = game.score(); $('fbest').textContent = t; $('fbest').hidden = /^(0 |Best 0|Not )/.test(t); cab.scrollTop = 0; fit(); $('go').focus({ preventScroll: true }); };
  const go = () => { if (!play || state) return; state = 'on'; cab.classList.remove('front'); $('front').hidden = true; const o = $('overlay'), b = o.querySelector('button'); if (!o.hidden && b) { if (b.className === 'first' || /^(Resume|Play|Drive)/.test(b.textContent)) b.click(); else if (!o.querySelector('.alt')) o.append(UI.btn('Lobby', () => front(), 'alt')); } fit(); };
  $('go').onclick = go; const busy = () => !!game && state === 'on' && cab.classList.contains('quick');
  const idOf = hash => hash.slice(1).split('-')[0];   // #royale-ABCDE is an invite to a room
  const filled = () => !!document.fullscreenElement, fill = () => { if (window.SquadPhone || filled()) return; try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {}); } catch { /* the window itself is filled anyway */ } };
  // the quality was changed during a match: back in the lobby the game is opened anew with it, unless friends are waiting in the room
  const fresh = () => { if (game && play && built !== Quality.level && !inMatch() && !Cloud.room && !document.querySelector('.settings')) open(game.id); };
  const clear = () => { play?.destroy(); play = null; for (const x of ['stage', 'options', 'pad', 'hud']) $(x).innerHTML = ''; api.overlay(); state = ''; sheet(''); cab.classList.remove('front', 'quick', 'full', 'acting'); $('front').hidden = true; if (game) cab.classList.remove('g-' + game.id); $('options').replaceChildren(); $('setup').hidden = true; };
  let from = 0; const open = async id => {
    const next = CATALOG.find(g => g.id === id); if (!next) return home(); if (Gate.up) return;   // after the login

    if (!game) from = scrollY; Cloud.at(null); clear(); game = next; built = Quality.level; cab.classList.add('g-' + id, FULL.includes(id) ? 'full' : 'quick'); Cloud.game = next.id; document.body.classList.add('ingame'); Store.set('last', id); Store.set('recent', [id, ...Store.get('recent', []).filter(q => q !== id)].slice(0, 6)); page('home'); cab.hidden = false; document.body.classList.add('locked'); cab.scrollTop = 0; document.title = game.name + ' | ' + base;
    $('name').textContent = game.name; $('hint').textContent = ''; $('stage').append(UI.el('div', { className: 'wait', textContent: 'Loading ' + game.name })); fit(); let g; try { g = await Loader.game(id); } catch { if (game === next) { $('stage').innerHTML = ''; $('stage').append(UI.el('div', { className: 'wait', textContent: 'This game did not load. Check your internet.' }), UI.btn('Try again', () => open(id), 'act main')); } return; }
    if (game !== next || play) return; $('stage').innerHTML = ''; $('hint').textContent = g.hint; if (cab.classList.contains('quick')) cab.classList.add('front'); play = g.mount($('stage'), api); tabs(); if (cab.classList.contains('quick')) front(); fit();
  };
  const home = () => { if (!game) return; const was = game.id; clear(); game = null; Cloud.game = null; Cloud.at(null); Cloud.sync(); cab.hidden = true; document.body.classList.remove('locked', 'ingame'); document.title = base; if (filled()) document.exitFullscreen().catch(() => {}); tabs(); scrollTo(0, from); document.querySelector(`.ban[data-id="${was}"]`)?.focus({ preventScroll: true }); };
  const inMatch = () => document.querySelector('.arena'), esc = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
  let ours = false;                                       // true once the list is one step back in the browser's history
  const leave = () => { if (ours) history.back(); else { try { history.replaceState(null, '', location.pathname + location.search); } catch { /* the address is optional */ } home(); } };
  document.querySelector('main').addEventListener('click', e => {
    const b = e.target.closest('a[data-id]'); if (!b || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); if (touch) fill();
    try { history.pushState(null, '', '#' + b.dataset.id); ours = true; } catch { /* the address is optional */ }
    open(b.dataset.id);
  });
  $('back').onclick = () => { if (busy()) front(); else leave(); };
  // The phone's back button: a running match shows its menu, a game goes back to the list.
  const route = () => {
    if (game && inMatch() && !location.hash.startsWith('#' + game.id + '-')) { try { history.pushState(null, '', '#' + game.id); } catch { /* the address is optional */ } esc(); return; }
    if (busy() && idOf(location.hash) !== game.id) { try { history.pushState(null, '', '#' + game.id); } catch { /* the address is optional */ } front(); return; }
    const id = idOf(location.hash); if (!CATALOG.some(g => g.id === id)) { ours = false; home(); } else if (id !== game?.id || location.hash.includes('-')) open(id);
  };
  addEventListener('popstate', route);
  window.goBack = () => { if (document.querySelector('.voices')) { esc(); return true; } if (!game) return false; if (inMatch()) esc(); else if (busy()) front(); else leave(); return true; };

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input')) return;
    const k = KEYS[e.key] || KEYS[e.key.toLowerCase()]; if (!k) return;
    if (k === 'space' && document.activeElement?.closest('button')) return;   // let the focused button work
    if (cab.classList.contains('front')) return;
    if (play?.key?.(k)) e.preventDefault();
  });
  addEventListener('keyup', e => { const k = KEYS[e.key] || KEYS[e.key.toLowerCase()]; if (k) play?.keyup?.(k); });
  addEventListener('blur', () => play?.pause?.());
  document.addEventListener('visibilitychange', () => { if (document.hidden) play?.pause?.(); });

  /* ---- the game board as large as the window allows ---- */
  function deckH() { if (!cab.matches('.setup,.rules')) cab.style.setProperty('--deck', document.querySelector('.deck').offsetHeight + 'px'); }
  function fit() {
    bezel.style.width = ''; if (!game) return; const wide = innerWidth > innerHeight * 1.1; cab.classList.toggle('wide', wide); deckH(); if (!cab.classList.contains('quick') || !state) return;
    const st = getComputedStyle(cab), W = cab.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight), H = cab.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom), rest = wide ? 0 : [...cab.children].reduce((n, c) => n + (c === bezel ? 14 : c.offsetHeight), 0), box = $('stage').getBoundingClientRect(), k = (box.height || 1) / (box.width || 1);
    bezel.style.width = Math.max(220, Math.min(wide ? W * .64 : W, (H - rest) / k)) + 'px';
  }
  const mark = () => { $('full').textContent = filled() ? 'Exit full screen' : 'Full screen'; $('full').setAttribute('aria-pressed', filled()); fit(); setTimeout(fit, 250); };
  $('full').hidden = touch || !document.documentElement.requestFullscreen; $('full').onclick = () => { filled() ? document.exitFullscreen().catch(() => {}) : fill(); };
  addEventListener('resize', fit); document.addEventListener('fullscreenchange', mark);
  cab.addEventListener('click', () => { if (touch && !inMatch()) fill(); });   // opened by an invite link, or full screen was swiped away
  addEventListener('keydown', e => { if (e.key === 'Escape' && game && !inMatch() && !document.querySelector('.voices')) { if (cab.matches('.setup,.rules')) sheet(''); else if (busy()) front(); else leave(); } });
  new ResizeObserver(fit).observe($('options')); new ResizeObserver(fit).observe($('hint')); new ResizeObserver(() => deckH()).observe(document.querySelector('.deck'));

  const label = () => { $('mute').setAttribute('aria-pressed', sound); };
  $('mute').onclick = () => { Sound.on = !sound; beep('tick'); };
  // Settings can be opened from the list and from a game's own page; a game that is waiting there starts again with the new ones.
  const settings = tab => { play?.pause?.(); Settings.open(tab, { sound: Sound, audio: api.audio, beep, changed(dirty) { tabs(); if (dirty && game && !inMatch() && !Cloud.room) open(game.id); } }); };
  $('gear').onclick = $('gear2').onclick = () => settings(); $('getapp').hidden = Update.inApp; $('how').onclick = () => { const dock = document.querySelector('.dock'), off = () => sheet.close(), sheet = UI.sheet('howp', 'How it works', { page: true, shut: () => dock.removeEventListener('click', off, true) }), body = sheet.body; dock.addEventListener('click', off, true); for (const e of $('howto').children) body.append(e.cloneNode(true)); }; $('apk').onclick = () => { $('apkhow').hidden = false; };
  // The four pages behind the bar: the games are the page itself, the others lie over it.
  const docks = [...document.querySelectorAll('.dock button')], link = { settings, voices: () => Voices.open(api.audio), shut: () => dockAt('home') }; function dockAt(k) { for (const b of docks) if (b.dataset.tab === k) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  function page(k) { const at = document.querySelector('.club'); if (k === 'home') { if (at) Club.close(); else dockAt('home'); return; } if (at) Club.show(k); else { document.activeElement?.blur?.(); Club.open(k, link); } dockAt(k); }
  for (const b of docks) b.onclick = () => page(b.dataset.tab); $('chip').onclick = () => page('me'); $('s-room').onclick = () => page('room'); $('s-down').onclick = () => settings('files'); $('s-pads').onclick = () => settings('controls'); $('s-mic').onclick = () => link.voices();
  const paint = () => { const { friends, asks } = Cloud.near, n = friends.filter(f => f.on).length; const w = asks.length + friends.reduce((s, f) => s + (f.new || 0), 0); $('asks').hidden = !w && !n; $('asks').className = w ? 'new' : ''; $('asks').textContent = w || n; document.querySelector('[data-tab=friends]').setAttribute('aria-label', `Friends, ${n} online${w ? `, ${w} new` : ''}`); tabs(); Club.refresh?.(); Mail.look(); }; Mail.beep = () => beep('point'); Cloud.onchange = paint; Me.onchange = tabs; paint(); Cloud.sync();
  Update.ask().then(() => { $('dot').hidden = !Update.next; }); document.addEventListener('visibilitychange', () => { if (!document.hidden) Update.ask(); });
  if (!Update.inApp && location.protocol === 'https:') navigator.serviceWorker?.register('sw.js').catch(() => {});
  // A saved copy of the page can be some minutes old. If the site has a newer one, load it once.
  const mine = /v=(\d+)/.exec(document.querySelector('script[src*="app.js"]')?.src || '')?.[1];
  if (mine && location.protocol === 'https:') fetch('index.html?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => {
    const next = /app\.js\?v=(\d+)/.exec(t)?.[1]; let tried = ''; try { tried = sessionStorage.getItem('squadplay-new'); } catch { return; }
    if (!next || +next <= +mine || tried === next || game) return; sessionStorage.setItem('squadplay-new', next); location.reload();
  }).catch(() => {});
  UI.still(); label(); tabs();
  // Nobody plays without an account. Whoever is not logged in sees the login page first; an invite to a room waits behind it.
  Gate.open = () => { paint(); route(); if (Club.show) Club.refresh?.(); }; const toast = t => { const e = UI.el('p', { className: 'toast', textContent: t }); e.setAttribute('role', 'status'); document.body.append(e); setTimeout(() => e.remove(), 5000); };
  const fromGoogle = async t => { const r = await Cloud.back(t); if (r?.hash && !location.hash) { try { history.replaceState(null, '', r.hash); } catch { /* the address is optional */ } } if (r?.link) { toast(r.linked ? 'Google is connected.' : r.error); return; } if (!r) { Gate.check(); return; } if (Gate.up) { if (r.error) Gate.up.say(r.error); else Gate.up.done(r); return; } if (Cloud.me && !r.fresh) { Me.tell(); return; } Gate.show(r); };
  const pass = Cloud.returned(); if (pass !== null) await0(fromGoogle(pass)); else begin(); function begin() { Gate.check(); if (!Gate.up && idOf(location.hash)) open(idOf(location.hash)); } function await0(p) { p.catch(() => {}).then(begin); }
  window.onGoogle = () => { const t = Cloud.returned(); if (t) fromGoogle(t); };
  new MutationObserver(() => Gate.check()).observe(document.body, { attributes: true, attributeFilter: ['class'] });
}
