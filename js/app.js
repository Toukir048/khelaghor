{
  const $ = id => document.getElementById(id);
  const ARROW = { up: 'M12 4l8 12H4z', down: 'M12 20L4 8h16z', left: 'M4 12L16 4v16z', right: 'M20 12L8 20V4z' };
  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', ' ': 'space' };
  let game, play = null, sound = Store.get('sound', true), audio;

  const TONES = { tick: [[330, 0]], point: [[520, 0], [780, .06]], win: [[520, 0], [660, .1], [880, .2]], lose: [[300, 0], [190, .14]] };
  const beep = kind => {
    if (!sound) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.()?.catch(() => {});
      for (const [f, at] of TONES[kind]) {
        const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime + at;
        o.type = 'triangle'; o.frequency.value = f; v.gain.setValueAtTime(.12, t); v.gain.exponentialRampToValueAtTime(.001, t + .13);
        o.connect(v).connect(audio.destination); o.start(t); o.stop(t + .14);
      }
    } catch { /* no audio here */ }
  };

  const api = {
    audio() { if (!sound) return null; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume?.()?.catch(() => {}); return audio; } catch { return null; } },
    hint(text) { $('hint').textContent = text; },
    sound: beep,
    played() { if (game) Store.set(game.id + '.plays', Store.get(game.id + '.plays', 0) + 1); },
    covered: () => !$('overlay').hidden,
    hud(rows) { $('hud').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); $('hud').className = rows.length > 4 ? 'many' : ''; },
    overlay(title, text, label, run) {
      const o = $('overlay'); o.hidden = !title; o.innerHTML = '';
      if (!title) return;
      const h = document.createElement('strong'), p = document.createElement('span'), b = document.createElement('button');
      h.textContent = title; p.textContent = text; b.textContent = label; b.type = 'button'; b.onclick = run;
      o.append(h, p, b); b.focus({ preventScroll: true });
    },
    options(list) {
      const box = $('options'), at = [...box.children].indexOf(document.activeElement);
      box.innerHTML = '';
      for (const x of list) {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = x.label; if (x.pic) { const i = new Image(28, 26); i.src = x.pic; i.alt = ''; b.prepend(i); b.classList.add('pic'); } b.disabled = !!x.off;
        if ('on' in x) b.setAttribute('aria-pressed', x.on); b.onclick = x.run; box.append(b);
      }
      if (at >= 0) box.children[at]?.focus({ preventScroll: true });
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
  const nav = $('games'), cab = document.querySelector('.cabinet'), bezel = document.querySelector('.bezel'), touch = Arena.touch, base = document.title;
  nav.innerHTML = GAMES.map(g => `<button type="button" data-id="${g.id}"><svg viewBox="0 0 40 40" aria-hidden="true">${g.icon}</svg><span>${g.tab}</span><small></small></button>`).join('');
  const tabs = () => [...nav.children].forEach((b, i) => { b.querySelector('small').textContent = GAMES[i].summary(); });
  const idOf = hash => hash.slice(1).split('-')[0];   // #royale-ABCDE is an invite to a room
  const filled = () => !!document.fullscreenElement, fill = () => { if (window.KhelaPhone || filled()) return; try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {}); } catch { /* the window itself is filled anyway */ } };
  const clear = () => { play?.destroy(); play = null; for (const x of ['stage', 'options', 'pad', 'hud']) $(x).innerHTML = ''; api.overlay(); };
  let from = 0; const open = id => {
    const next = GAMES.find(g => g.id === id); if (!next) return home();
    if (!game) from = scrollY; Cloud.at(null); clear(); game = next; Cloud.game = next.id; cab.hidden = false; document.body.classList.add('locked'); cab.scrollTop = 0; document.title = game.name + ' | ' + base;
    $('name').textContent = game.name; $('hint').textContent = game.hint; play = game.mount($('stage'), api); tabs(); fit();
  };
  const home = () => { if (!game) return; const was = game.id; clear(); game = null; Cloud.game = null; Cloud.at(null); Cloud.sync(); cab.hidden = true; document.body.classList.remove('locked'); document.title = base; if (filled()) document.exitFullscreen().catch(() => {}); tabs(); scrollTo(0, from); nav.querySelector(`[data-id="${was}"]`)?.focus({ preventScroll: true }); };
  const inMatch = () => document.querySelector('.arena'), esc = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
  let ours = false;                                       // true once the list is one step back in the browser's history
  const leave = () => { if (ours) history.back(); else { try { history.replaceState(null, '', location.pathname + location.search); } catch { /* the address is optional */ } home(); } };
  nav.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; if (touch) fill();
    try { history.pushState(null, '', '#' + b.dataset.id); ours = true; } catch { /* the address is optional */ }
    open(b.dataset.id);
  });
  $('back').onclick = leave;
  // The phone's back button: a running match shows its menu, a game goes back to the list.
  const route = () => {
    if (game && inMatch() && !location.hash.startsWith('#' + game.id + '-')) { try { history.pushState(null, '', '#' + game.id); } catch { /* the address is optional */ } esc(); return; }
    const id = idOf(location.hash); if (!GAMES.some(g => g.id === id)) { ours = false; home(); } else if (id !== game?.id || location.hash.includes('-')) open(id);
  };
  addEventListener('popstate', route);
  window.goBack = () => { if (document.querySelector('.voices')) { esc(); return true; } if (!game) return false; if (inMatch()) esc(); else leave(); return true; };

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input')) return;
    const k = KEYS[e.key] || KEYS[e.key.toLowerCase()]; if (!k) return;
    if (k === 'space' && document.activeElement?.closest('button')) return;   // let the focused button work
    if (play?.key?.(k)) e.preventDefault();
  });
  addEventListener('keyup', e => { const k = KEYS[e.key] || KEYS[e.key.toLowerCase()]; if (k) play?.keyup?.(k); });
  addEventListener('blur', () => play?.pause?.());
  document.addEventListener('visibilitychange', () => { if (document.hidden) play?.pause?.(); });

  /* ---- the game board as large as the window allows ---- */
  function fit() {
    bezel.style.width = ''; if (!game) return; const wide = innerWidth > innerHeight * 1.1, poster = $('stage').querySelector('.poster'); cab.classList.toggle('wide', wide); cab.classList.toggle('scene', !!poster);
    const st = getComputedStyle(cab), W = cab.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight), H = cab.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom), rest = wide ? 0 : [...cab.children].reduce((n, c) => n + (c === bezel ? 16 : c.offsetHeight), 0);
    if (poster) { bezel.style.width = Math.min(wide ? W * .66 : W, 1100) + 'px'; poster.style.height = Math.max(wide ? 200 : 300, H - rest - (wide ? 16 : 0)) + 'px'; return; }
    const box = $('stage').getBoundingClientRect(), k = (box.height || 1) / (box.width || 1), w = Math.min(wide ? W * .62 : W, (H - rest - (wide ? 16 : 0)) / k + 16); bezel.style.width = Math.max(220, w) + 'px';
  }
  const mark = () => { $('full').textContent = filled() ? 'Exit full screen' : 'Full screen'; $('full').setAttribute('aria-pressed', filled()); fit(); setTimeout(fit, 250); };
  $('full').hidden = touch || !document.documentElement.requestFullscreen; $('full').onclick = () => { filled() ? document.exitFullscreen().catch(() => {}) : fill(); };
  addEventListener('resize', fit); document.addEventListener('fullscreenchange', mark);
  cab.addEventListener('click', () => { if (touch && !inMatch()) fill(); });   // opened by an invite link, or full screen was swiped away
  addEventListener('keydown', e => { if (e.key === 'Escape' && game && !inMatch() && !document.querySelector('.voices')) leave(); });
  new ResizeObserver(fit).observe($('options')); new ResizeObserver(fit).observe($('hint'));

  const label = () => { $('sound').textContent = sound ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', sound); $('mute').setAttribute('aria-pressed', sound); };
  const vb = Voices.button('plain'); vb.id = 'voice'; $('sound').after(vb);
  $('mute').onclick = $('sound').onclick = () => { sound = !sound; Store.set('sound', sound); label(); beep('tick'); };
  const gfx = () => { const p = Quality.pick; $('gfx').textContent = 'Graphics: ' + (p === 'auto' ? `Auto (${Quality.NAMES[Quality.level]})` : Quality.NAMES[p]); };
  $('gfx').onclick = () => { Quality.next(); gfx(); }; gfx();
  $('voices').onclick = () => { play?.pause?.(); Voices.open(api.audio); };
  // On the website this bar offers the app. Inside the app it finds and installs the next version.
  const phone = window.KhelaPhone, inApp = !!phone || /; wv\)/.test(navigator.userAgent), APK = 'https://github.com/Toukir048/khelaghor/raw/main/app/Khelaghor.apk';
  $('getapp').hidden = false; $('apk').onclick = () => { $('apkhow').hidden = false; };
  if (inApp) {
    const have = phone ? +phone.version() : 0, b = $('renew'), note = t => { $('appnote').textContent = t; }; let next = null, busy = false; $('apk').hidden = true; b.hidden = false; $('appname').textContent = 'Khelaghor app' + (phone ? ' ' + phone.name() : ''); note('Games update by themselves. This button updates the app.');
    const look = async asked => {
      if (asked) note('Looking for a new version'); try { const r = await fetch('app/version.json?t=' + Date.now(), { cache: 'no-store' }), v = await r.json(); if (!(v.code > 0)) throw 0; next = v.code > have ? v : null; b.textContent = next ? 'Update app' : 'Check for update'; b.classList.toggle('new', !!next); if (next) note(`Version ${v.name} is ready, ${v.size}.`); else if (asked) note('You have the newest version.'); } catch { if (asked) note('Could not check. Turn on the internet and try again.'); }
    };
    // the app tells how far it is: a number while downloading, then ask, done or fail
    window.onAppUpdate = (state, n) => { busy = state === 'load'; b.disabled = busy; if (busy) note(`Downloading ${n}%`); else if (state === 'ask') note('Tap Update on the next screen. If the phone asks, allow installing from this app.'); else if (state === 'stop') note('Update stopped. Tap the button to try again.'); else if (state === 'fail') note('The download did not finish. Check the internet and try again.'); };
    b.onclick = () => { if (busy) return; if (!next) { look(true); return; } if (phone) { busy = true; b.disabled = true; note('Downloading 0%'); phone.update(); } else { note('Chrome will download it. Open the file and tap Update.'); location.href = APK; } }; look(false);
  }
  if (Cloud.on) {
    $('club').hidden = false; $('board').onclick = () => Club.open('board'); $('friends').onclick = () => Club.open('friends'); $('account').onclick = () => Club.open('account');
    const paint = () => { const { friends, asks } = Cloud.near, n = friends.filter(f => f.on).length; $('account').textContent = Cloud.me || 'Log in'; $('friends').querySelector('span').textContent = n ? `Friends (${n} online)` : 'Friends'; $('asks').hidden = !asks.length; $('asks').textContent = asks.length; Club.refresh?.(); }; Cloud.onchange = paint; paint(); Cloud.sync();
  }
  let armed = 0;
  $('clear').onclick = () => {
    if (!armed) { $('clear').textContent = 'Tap again to clear'; armed = setTimeout(() => { armed = 0; $('clear').textContent = 'Clear saved data'; }, 3000); return; }
    clearTimeout(armed); armed = 0; Store.clear(); Voices.clear(); sound = true; label(); gfx(); tabs();
    $('clear').textContent = 'Cleared'; setTimeout(() => { if (!armed) $('clear').textContent = 'Clear saved data'; }, 1500);
  };
  // A saved copy of the page can be some minutes old. If the site has a newer one, load it once.
  const mine = /v=(\d+)/.exec(document.querySelector('script[src*="app.js"]')?.src || '')?.[1];
  if (mine && location.protocol === 'https:') fetch('index.html?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => {
    const next = /app\.js\?v=(\d+)/.exec(t)?.[1]; let tried = ''; try { tried = sessionStorage.getItem('khelaghor-new'); } catch { return; }
    if (!next || +next <= +mine || tried === next || game) return; sessionStorage.setItem('khelaghor-new', next); location.reload();
  }).catch(() => {});
  label(); tabs(); if (idOf(location.hash)) open(idOf(location.hash));
}
