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
    played() { Store.set(game.id + '.plays', Store.get(game.id + '.plays', 0) + 1); },
    covered: () => !$('overlay').hidden,
    hud(rows) { $('hud').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); $('hud').className = rows.length > 4 ? 'many' : ''; tabs(); },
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
        const b = document.createElement('button'); b.type = 'button'; b.textContent = x.label; b.disabled = !!x.off;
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

  const nav = $('games');
  nav.innerHTML = GAMES.map(g => `<button type="button" data-id="${g.id}"><svg viewBox="0 0 40 40" aria-hidden="true">${g.icon}</svg><span>${g.tab}</span><small></small></button>`).join('');
  const tabs = () => [...nav.children].forEach((b, i) => {
    b.setAttribute('aria-current', GAMES[i] === game); b.querySelector('small').textContent = GAMES[i].summary();
  });
  const idOf = hash => hash.slice(1).split('-')[0];   // #royale-ABCDE is an invite to a room
  const open = id => {
    const next = GAMES.find(g => g.id === id) || GAMES[0];
    play?.destroy(); game = next; play = null;
    for (const x of ['stage', 'options', 'pad']) $(x).innerHTML = '';
    api.overlay(); $('name').textContent = game.name; $('hint').textContent = game.hint;
    Store.set('last', game.id); play = game.mount($('stage'), api); tabs();
  };
  nav.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.dataset.id === game.id) return;
    try { history.replaceState(null, '', '#' + b.dataset.id); } catch { /* hash is optional */ }
    open(b.dataset.id);
  });
  addEventListener('hashchange', () => { const id = idOf(location.hash); if ((id !== game.id || location.hash.includes('-')) && GAMES.some(g => g.id === id)) open(id); });

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input')) return;
    const k = KEYS[e.key] || KEYS[e.key.toLowerCase()]; if (!k) return;
    if (k === 'space' && document.activeElement?.closest('button')) return;   // let the focused button work
    if (play?.key?.(k)) e.preventDefault();
  });
  addEventListener('keyup', e => { const k = KEYS[e.key] || KEYS[e.key.toLowerCase()]; if (k) play?.keyup?.(k); });
  addEventListener('blur', () => play?.pause?.());
  document.addEventListener('visibilitychange', () => { if (document.hidden) play?.pause?.(); });

  /* ---- full screen for any game ---- */
  const cab = document.querySelector('.cabinet'), bezel = document.querySelector('.bezel');
  const fit = () => {                                     // the game board as large as the window allows
    bezel.style.width = ''; if (!cab.classList.contains('full')) return; const wide = innerWidth > innerHeight * 1.1; cab.classList.toggle('wide', wide);
    const st = getComputedStyle(cab), W = cab.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight), H = cab.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom), box = $('stage').getBoundingClientRect(), k = (box.height || 1) / (box.width || 1);
    const rest = wide ? 0 : [...cab.children].reduce((n, c) => n + (c === bezel ? 16 : c.offsetHeight), 0), w = Math.min(wide ? W * .62 : W, (H - rest - (wide ? 16 : 0)) / k + 16); bezel.style.width = Math.max(220, w) + 'px';
  };
  const full = on => {
    cab.classList.toggle('full', on); document.body.classList.toggle('locked', on); if (!on) cab.classList.remove('wide'); $('full').textContent = on ? 'Exit full screen' : 'Full screen'; $('full').setAttribute('aria-pressed', on);
    try { if (on) document.documentElement.requestFullscreen?.()?.catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen(); } catch { /* the window itself is filled anyway */ } fit(); setTimeout(fit, 250);
  };
  $('full').onclick = () => full(!cab.classList.contains('full')); addEventListener('resize', fit);
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && cab.classList.contains('full')) full(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && cab.classList.contains('full') && !document.querySelector('.arena')) full(false); });
  new ResizeObserver(fit).observe($('options'));

  const label = () => { $('sound').textContent = sound ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', sound); };
  const vb = Voices.button('plain'); vb.id = 'voice'; $('sound').after(vb);
  $('sound').onclick = () => { sound = !sound; Store.set('sound', sound); label(); beep('tick'); };
  // Fast graphics: fewer pixels and no surface bumps, for phones that feel slow in the 3D games.
  const gfx = () => { $('gfx').textContent = 'Graphics: ' + (Store.get('fast', false) ? 'Fast' : 'High'); };
  $('gfx').onclick = () => { Store.set('fast', !Store.get('fast', false)); gfx(); open(game.id); }; gfx();
  $('voices').onclick = () => { play?.pause?.(); Voices.open(api.audio); };
  // The app is offered on the website, not inside the app itself. The steps to install show up once the download starts.
  $('getapp').hidden = /; wv\)/.test(navigator.userAgent);
  $('apk').onclick = () => { $('apkhow').hidden = false; };
  let armed = 0;
  $('clear').onclick = () => {
    if (!armed) { $('clear').textContent = 'Tap again to clear'; armed = setTimeout(() => { armed = 0; $('clear').textContent = 'Clear saved data'; }, 3000); return; }
    clearTimeout(armed); armed = 0; Store.clear(); Voices.clear(); sound = true; label(); gfx(); open(game.id);
    $('clear').textContent = 'Cleared'; setTimeout(() => { if (!armed) $('clear').textContent = 'Clear saved data'; }, 1500);
  };
  // A saved copy of the page can be some minutes old. If the site has a newer one, load it once.
  const mine = /v=(\d+)/.exec(document.querySelector('script[src*="app.js"]')?.src || '')?.[1];
  if (mine && location.protocol === 'https:') fetch('index.html?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => {
    const next = /app\.js\?v=(\d+)/.exec(t)?.[1]; let tried = ''; try { tried = sessionStorage.getItem('khelaghor-new'); } catch { return; }
    if (!next || +next <= +mine || tried === next || document.querySelector('.arena')) return; sessionStorage.setItem('khelaghor-new', next); location.reload();
  }).catch(() => {});
  label(); open(idOf(location.hash) || Store.get('last', 'car'));
}
