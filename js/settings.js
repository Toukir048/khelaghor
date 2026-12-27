// Settings: sound, voices, picture, controls, downloads and updates.
const Files = (() => {                                       // what is kept on this device for playing without internet
  const on = 'caches' in window && 'serviceWorker' in navigator && location.protocol === 'https:' || /^(localhost|127\.)/.test(location.hostname), BOX = 'khelaghor-files', full = u => new URL(u, document.baseURI).href;
  const list = id => { const g = CATALOG.find(g => g.id === id); return [...(PACKS[id] || []), ...[...g.files.map(Loader.url), 'img/' + g.art].map(u => [u, 0])]; };
  return {
    on, size: id => list(id).reduce((n, [, s]) => n + s, 0),
    async have(id) { if (!on) return false; const c = await caches.open(BOX), k = new Set((await c.keys()).map(r => r.url)); return list(id).every(([u]) => k.has(full(u))); },
    async get(id, tell) { const c = await caches.open(BOX), l = list(id), all = Files.size(id) || 1; let done = 0; navigator.storage?.persist?.().catch(() => {}); const work = async () => { while (l.length) { const [u, s] = l.shift(); if (!await c.match(u)) { const r = await fetch(u, { cache: 'force-cache' }); if (!r.ok) throw new Error(u); await c.put(u, r); } done += s; tell(Math.min(99, Math.round(done / all * 100))); } }; await Promise.all([work(), work(), work(), work()]); },
    // files that another downloaded game still needs are kept
    async drop(id) { const c = await caches.open(BOX), stay = new Set(); for (const g of CATALOG) if (g.id !== id && await Files.have(g.id)) for (const [u] of list(g.id)) stay.add(full(u)); for (const [u] of list(id)) if (!stay.has(full(u))) await c.delete(u); },
    async used() { try { const c = await caches.open(BOX); let n = 0; for (const r of await c.keys()) { const q = await c.match(r); n += Number(q.headers.get('content-length')) || (await q.blob()).size; } return n; } catch { return 0; } }
  };
})();
// The app offers to install its own next version; the site just loads its newest files.
const Update = {
  phone: window.KhelaPhone, play: window.KhelaPhone?.store?.() === 'play', inApp: !!window.KhelaPhone || /; wv\)/.test(navigator.userAgent), APK: 'https://github.com/Toukir048/khelaghor/raw/main/app/Khelaghor.apk', next: null, busy: false, text: '', seen: () => {},
  tell(t) { Update.text = t; Update.seen(); },
  async look(asked) {
    if (asked) Update.tell('Looking for a new version');
    try {
      const page = await (await fetch('index.html?t=' + Date.now(), { cache: 'no-store' })).text(), v = +(/games\.js\?v=(\d+)/.exec(page)?.[1] || 0); Update.fresh = v > +Loader.version;
      if (Update.inApp) { const r = await (await fetch('app/version.json?t=' + Date.now(), { cache: 'no-store' })).json(), have = Update.phone ? +Update.phone.version() : 0; Update.next = !Update.play && r.code > have ? r : null; }
      Update.tell(Update.next ? `App version ${Update.next.name} is ready, ${Update.next.size}.` : Update.fresh ? 'New game files are ready.' : asked ? 'Everything is up to date.' : '');
    } catch { if (asked) Update.tell('Could not check. Turn on the internet and try again.'); }
  },
  go() { if (Update.busy) return; if (Update.next) { if (Update.phone) { Update.busy = true; Update.tell('Downloading 0%'); Update.phone.update(); } else { Update.tell('Chrome will download it. Open the file and tap Update.'); location.href = Update.APK; } } else if (Update.fresh) location.reload(); else Update.look(true); },
  get label() { return Update.next ? 'Update app' : Update.fresh ? 'Load new files' : 'Check for update'; }
};
// the app tells how far it is: a number while downloading, then ask, done or fail
window.onAppUpdate = (state, n) => { Update.busy = state === 'load'; Update.tell({ load: `Downloading ${n}%`, ask: 'Tap Update on the next screen. If the phone asks, allow installing from this app.', stop: 'Update stopped. Tap the button to try again.', fail: 'The download did not finish. Check the internet and try again.' }[state] || ''); };

const Settings = {
  open(tab = 'sound', { sound, audio, beep, changed }) {
    const { el, btn, panel, row, slider, pick } = UI, mb = n => n > 95e4 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1000)) + ' KB', touch = Arena.touch; let dirty = false; const S = (k, v) => { Store.set(k, v); dirty = true; };
    let sure = 0; const reset = btn('Reset', () => { if (!sure) { sure = setTimeout(() => { sure = 0; reset.textContent = 'Reset'; }, 3000); reset.textContent = 'Tap again to reset'; return; } clearTimeout(sure); sure = 0; reset.textContent = 'Reset'; for (const [k, v] of [['vol', 100], ['voicevol', 100], ['talkvol', 100], ['voice', true], ['voices', true], ['gfx', 'auto'], ['gfxAuto', 2], ['bright', 100], ['tdm.feel', 1], ['buzz', true], ['move', true]]) S(k, v); Pads.reset(); sound.on = true; sound.level(); UI.still(); dispatchEvent(new Event('khelaghor-voice')); fill(); s.say('All settings are back to normal.'); }, 'small');
    const s = UI.sheet('settings', 'Settings', { page: true, shut: () => { Update.seen = () => {}; changed(dirty); } });
    const parts = {
      sound: ['Sound', () => { let t = 0; return [
        panel('Sound', slider('Sound volume', { value: sound.on ? Store.get('vol', 100) : 0, set(v) { Store.set('vol', v || 100); sound.on = v > 0; sound.level(); clearTimeout(t); t = setTimeout(() => beep('tick'), 120); } }), slider('Voice volume', { value: Store.get('voicevol', 100), set(v) { Store.set('voicevol', v); } }), slider('Friends in voice chat', { value: Store.get('talkvol', 100), set(v) { Store.set('talkvol', v); Talk.level(); } })),
        panel('Voices', pick('Characters talk', [[true, 'On'], [false, 'Off']], Voices.on, v => { Store.set('voice', v); dispatchEvent(new Event('khelaghor-voice')); }), pick('Use my recordings', [[true, 'On'], [false, 'Off']], Store.get('voices', true), v => Store.set('voices', v)), row('Record your own voice', btn('Open', () => Voices.open(audio), 'small')))]; }],
      display: ['Display', () => [panel('Display', pick('Graphics', [['auto', 'Auto'], ...Quality.NAMES.map((n, i) => [i, n])], Quality.pick, v => { S('gfx', v); fill(); }), slider('Brightness', { min: 60, max: 140, value: Store.get('bright', 100), set(v) { S('bright', v); } }), pick('Moving background', [[true, 'On'], [false, 'Off']], Store.get('move', true), v => { Store.set('move', v); UI.still(); }), el('p', { className: 'tipline', textContent: Quality.pick === 'auto' ? `Auto picked ${Quality.NAMES[Quality.level]} for this device. It goes lower by itself when a game is slow.` : ['Lightest. For phones that get hot or slow.', 'A good balance for most phones.', 'Best looking. Needs a strong phone or a computer.'][Quality.level] }))]],
      controls: ['Controls', () => [
        panel('Controls', slider('Look speed', { min: 30, max: 300, step: 10, value: Math.round(Store.get('tdm.feel', 1) * 100), set(v) { S('tdm.feel', v / 100); } }), ...(touch ? [pick('Vibrate on tap', [[true, 'On'], [false, 'Off']], Store.get('buzz', true), v => { Store.set('buzz', v); if (v) navigator.vibrate?.(20); })] : [])),
        touch ? panel('Button layout', ...Object.entries(Pads.GAMES).map(([id, g]) => row([el('b', { textContent: g.name }), el('small', { textContent: Object.keys(Store.get(id + '.pads', {})).length ? 'Your own layout' : 'Standard layout' })], btn('Arrange', () => { s.box.hidden = true; Pads.edit(id, saved => { s.box.hidden = false; document.body.classList.add('locked'); if (saved) { dirty = true; s.say(g.name + ': layout saved.'); } fill(); }); }, 'small'))))
          : panel('Keys', ...[['Move', 'W A S D'], ['Jump', 'Space'], ['Shoot, dig', 'Left mouse'], ['Aim, build', 'Right mouse'], ['Reload', 'R'], ['Bag in Block Island', 'E'], ['Menu', 'Esc']].map(([a, k]) => row(a, el('kbd', { textContent: k }))))]],
      files: ['Downloads', () => {
        if (Update.inApp) return [panel('Downloads', el('p', { className: 'tipline', textContent: 'Every game is built into the app, so you can play without internet. Online rooms, friends and leaderboards need internet.' }))]; if (!Files.on) return [panel('Downloads', el('p', { className: 'tipline', textContent: 'This browser cannot keep games for offline play.' }))];
        const total = el('p', { className: 'tipline', textContent: 'Download a game and it opens faster and works without internet.' }), sum = () => Files.used().then(n => { if (n) total.textContent = `${mb(n)} kept on this device. Downloaded games work without internet.`; }); sum(); const one = {};
        const line = g => { const b = btn('Download', null, 'small'), t = el('small', { textContent: mb(Files.size(g.id) || 3e4) }), bar = el('i', { className: 'fill' }), r = row([el('b', { textContent: g.name }), t], b); r.append(bar); const paint = have => { b.disabled = false; r.classList.toggle('have', have); b.textContent = have ? 'Remove' : 'Download'; t.textContent = `${mb(Files.size(g.id) || 3e4)}${have ? ', downloaded' : ''}`; b.setAttribute('aria-label', `${b.textContent} ${g.name}`); bar.style.width = 0; };
          one[g.id] = async () => { b.disabled = true; b.textContent = '0%'; try { await Files.get(g.id, n => { b.textContent = n + '%'; bar.style.width = n + '%'; }); paint(true); sum(); return true; } catch { paint(false); s.say(`${g.name} did not finish. Check your internet and storage.`); return false; } }; b.onclick = async () => { s.say(''); if (r.classList.contains('have')) { b.disabled = true; await Files.drop(g.id); paint(false); sum(); again(); } else one[g.id](); }; r.paint = () => Files.have(g.id).then(paint); r.paint(); return r; };
        const rows = CATALOG.map(line), again = () => rows.forEach(r => r.paint()), all = btn('Download all', async () => { all.disabled = true; for (const g of CATALOG) if (!await Files.have(g.id) && !await one[g.id]()) break; all.disabled = false; }, 'small'); return [panel('Download center', row([el('b', { textContent: 'All games' }), el('small', { textContent: 'about ' + mb(ALL_FILES) })], all), ...rows, total)];
      }],
      update: ['Update', () => {
        const t = el('p', { className: 'tipline' }), b = btn('', () => Update.go(), 'small'); t.setAttribute('role', 'status'); Update.seen = () => { t.textContent = Update.text || 'Games update by themselves when the internet is on.'; b.textContent = Update.label; b.disabled = Update.busy; }; Update.seen();
        const wipe = btn('Clear', () => { if (wipe.textContent === 'Clear') { wipe.textContent = 'Tap again'; setTimeout(() => { wipe.textContent = 'Clear'; }, 3000); return; } Store.clear(); Voices.clear(); sound.on = true; sound.level(); dirty = true; Me.tell(); fill(); s.say('Saved data is cleared.'); }, 'small danger');
        return [panel('Update', row([el('b', { textContent: 'Game files' }), el('small', { textContent: 'Version ' + Loader.version })], b), ...(Update.inApp ? [row([el('b', { textContent: 'Android app' }), el('small', { textContent: 'Version ' + (Update.phone?.name() || '1.4 or older') })], ...(Update.play ? [btn('Google Play', () => Update.phone.update(), 'small')] : []))] : [row([el('b', { textContent: 'Android app' }), el('small', { textContent: '23 MB, free' })], el('a', { className: 'small', href: 'app/Khelaghor.apk', download: 'Khelaghor.apk', textContent: 'Download' }))]), t), panel('Saved data', row([el('b', { textContent: 'Scores, islands and layouts' }), el('small', { textContent: 'Kept on this device' })], wipe))];
      }]
    };
    s.box.querySelector('.shead').append(reset); const bar = el('div', { className: 'stabs', role: 'group' }), area = el('div', { className: 'sgrid' }); bar.setAttribute('aria-label', 'Parts of the settings'); const show = k => { tab = k; for (const b of bar.children) b.setAttribute('aria-pressed', b.k === k); area.dataset.tab = k; const now = [...bar.children].find(b => b.k === k); if (now && bar.isConnected) bar.scrollLeft = now.offsetLeft - (bar.clientWidth - now.offsetWidth) / 2; };
    const fill = () => { area.replaceChildren(...Object.entries(parts).map(([k, [, f]]) => { const c = el('div', { className: 'scol' }, ...f()); c.dataset.k = k; return c; })); show(tab); }; for (const [k, [t]] of Object.entries(parts)) { const b = btn(t, () => { s.say(''); show(k); area.scrollIntoView?.({ block: 'nearest' }); }); b.k = k; bar.append(b); } s.body.append(bar, area); fill();
  }
};
