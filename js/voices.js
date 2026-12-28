// My voices: record a line or pick a clip, and the 3D games play it in place of the made-up voice. Kept on this device only.
const Voices = (() => {
  const LIST = [
    ['fire', 'Shooting', 'পাইছি রে! মার মার!'],
    ['hurt', 'Getting hit', 'ও মাগো! মারতাছে! তোরা কই!'],
    ['kill', 'Beating someone', 'একটা শেষ!'],
    ['head', 'Headshot', 'মাথায় লাগছে! এক গুলিতে শেষ!'],
    ['down', 'Knocked out', 'আমি শেষ রে!'],
    ['load', 'Reloading', 'গুলি শেষ! একটু দাঁড়া!'],
    ['nade', 'Grenade', 'বোমা মারলাম! সর সর!'],
    ['tuki', 'Hide and seek taunt', 'টুকি!'],
    ['come', 'Seeker is coming', 'আসতেছি! লুকাইয়া থাক!'],
    ['found', 'Found someone', 'পাইছি তোরে!'],
    ['safe', 'Escaped', 'বাঁইচা গেছি!'],
    ['start', 'Start', 'চল চল! সবাই আগাও!'],
    ['win', 'Win', 'জিতছি রে! আমরা জিতছি!'],
    ['lose', 'Lose', 'ইশ! হাইরা গেলাম রে!'],
    ['goal', 'Goal', 'গোল! গোল! গোল!'],
    ['miss', 'Missed the goal', 'ইশ! অল্পের জন্য!'],
    ['kick', 'Kick-off', 'খেলা শুরু!'],
    ['six', 'Ludo: rolled a 6', 'ছক্কা! ছক্কা!'],
    ['cut', 'Ludo: cut a piece', 'গুটি কাইটা দিলাম!'],
    ['ouch', 'Ludo: my piece was cut', 'হায় হায়! আমার গুটি!'],
    ['home', 'Ludo: piece is home', 'গুটি ঘরে উঠছে!'],
    ['bite', 'Bitten by a snake', 'ওরে বাবা! সাপে খাইছে!'],
    ['climb', 'Climbed a ladder', 'মই পাইছি! উপরে উঠি!']
  ], RATE = 22050, MAX = 4, own = new Map(), ready = new Map();   // kind -> [Float32Array] and the same as sound buffers
  let db = null;
  const store = (mode, fn) => (db ||= new Promise((ok, no) => { const q = indexedDB.open('khelaghor-voices', 1); q.onupgradeneeded = () => q.result.createObjectStore('v'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); })).then(d => new Promise((ok, no) => { const t = d.transaction('v', mode), q = fn(t.objectStore('v')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }));
  const keep = kind => { ready.delete(kind); const l = own.get(kind); return store('readwrite', s => l?.length ? s.put(l.map(a => a.buffer.slice(0)), kind) : s.delete(kind)); };
  const loaded = (async () => { try { for (const [k] of LIST) { const v = await store('readonly', s => s.get(k)); if (Array.isArray(v) && v.length) own.set(k, v.map(b => new Int16Array(b))); } } catch { /* private window: nothing kept */ } })();
  const buffer = (ac, a) => { const b = ac.createBuffer(1, a.length, RATE), d = b.getChannelData(0); for (let i = 0; i < a.length; i++) d[i] = a[i] / 32768; return b; };
  const take = async (ac, kind) => { await loaded; if (!own.has(kind) || !Store.get('voices', true)) return null; if (!ready.has(kind)) ready.set(kind, own.get(kind).map(a => buffer(ac, a))); const l = ready.get(kind); return l[Math.floor(Math.random() * l.length)]; };

  // Cut the silence, level the loudness, fade the ends.
  const tidy = (data, from = 0, len = MAX, cut = true) => {
    let a = data.slice(Math.floor(from * RATE), Math.floor((from + len) * RATE)); const w = Math.round(RATE / 100); let top = 0; const e = []; for (let i = 0; i < a.length; i += w) { let s = 0; for (let j = i; j < Math.min(a.length, i + w); j++) s += a[j] * a[j]; s = Math.sqrt(s / w); e.push(s); top = Math.max(top, s); }
    if (top < .003) return null; if (cut) { const f = e.findIndex(v => v > top * .08); let l = e.length - 1; while (e[l] < top * .06) l--; a = a.slice(Math.max(0, f - 3) * w, (l + 8) * w); }
    let peak = 0; for (const v of a) peak = Math.max(peak, Math.abs(v)); const loud = e.filter(v => v > top * .2), avg = Math.sqrt(loud.reduce((n, v) => n + v * v, 0) / loud.length), g = Math.min(3 / peak, .22 / avg), out = new Int16Array(a.length), fade = Math.min(220, a.length / 2); for (let i = 0; i < a.length; i++) out[i] = Math.tanh(a[i] * g) * 31000 * Math.min(1, i / fade, (a.length - 1 - i) / fade); return out;
  };
  const decode = async (ac, bytes) => { const b = await new Promise((ok, no) => { const p = ac.decodeAudioData(bytes, ok, no); p?.catch?.(no); }), o = new OfflineAudioContext(1, Math.max(1, Math.ceil(Math.min(b.duration, 300) * RATE)), RATE), s = o.createBufferSource(); s.buffer = b; s.connect(o.destination); s.start(); return (await o.startRendering()).getChannelData(0); };

  let box = null;
  const open = getAudio => {
    if (box) return; const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }, btn = (text, onclick, cls = '') => el('button', { type: 'button', textContent: text, onclick, className: cls });
    const note = el('p', { className: 'vnote' }), rows = el('div', { className: 'vrows' }); note.setAttribute('role', 'status'); let rec = null, playing = null;
    const say = t => { note.textContent = t; }, ac = () => { const a = getAudio(); if (!a) say('Turn the sound on first.'); return a; };
    const play = a => { const c = ac(); if (!c) return; try { playing?.stop(); } catch { /* ended */ } const s = playing = c.createBufferSource(); s.buffer = buffer(c, a); s.connect(c.destination); s.start(); };
    const add = async (kind, a) => { if (!a || a.length < RATE * .15) { say('Nothing was heard. Try again, closer to the phone.'); return; } const l = own.get(kind) || []; if (l.length >= 5) l.shift(); l.push(a); own.set(kind, l); try { await keep(kind); say('Saved.'); } catch { say('Saved for now, but this browser will forget it when you close it.'); } draw(); play(a); };
    const record = async (kind, b) => {
      if (rec) { if (rec.kind === kind) rec.stop(); return; } const c = ac(); if (!c) return; if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { say('This browser cannot record. Use Choose file.'); return; }
      const mine = rec = { kind, stop() { mine.early = true; } }; let mic; try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); } catch { rec = null; say('The microphone was not allowed.'); return; }
      if (!box || mine.early) { mic.getTracks().forEach(t => t.stop()); rec = null; return; }
      const m = new MediaRecorder(mic), bits = [], limit = setTimeout(() => mine.stop(), MAX * 1000); mine.stop = () => { clearTimeout(limit); if (m.state !== 'inactive') m.stop(); }; m.ondataavailable = e => bits.push(e.data); b.textContent = 'Stop'; b.classList.add('live'); say('Recording. Say it loud!');
      m.onstop = async () => { clearTimeout(limit); mic.getTracks().forEach(t => t.stop()); rec = null; b.textContent = 'Record'; b.classList.remove('live'); if (!box) return; try { await add(kind, tidy(await decode(c, await new Blob(bits, { type: m.mimeType }).arrayBuffer()))); } catch { say('That recording did not work. Try again.'); } }; m.start();
    };
    const file = kind => { const f = el('input', { type: 'file', accept: 'audio/*,video/*' }); f.onchange = async () => {
      const x = f.files[0], c = ac(); if (!x || !c) return; if (x.size > 60e6) { say('That file is too big. Use one under 60 MB.'); return; } say('Opening the file');
      let d; try { d = await decode(c, await x.arrayBuffer()); } catch { say('This file could not be opened. Try an MP3, M4A or WAV.'); return; } if (!box) return; say(''); if (d.length <= RATE * 3) add(kind, tidy(d)); else cutter(kind, d);
    }; f.click(); };
    const cutter = (kind, d) => {                            // choose which few seconds of a longer clip to use
      const total = d.length / RATE, W = 600, cv = el('canvas', { width: W, height: 90 }), x = cv.getContext('2d'), at = el('input', { type: 'range', min: 0, max: Math.max(0, total - .3), step: .05, value: 0 }), len = el('input', { type: 'range', min: .4, max: MAX, step: .1, value: 2 }), t = el('b'), step = d.length / W; at.setAttribute('aria-label', 'Start'); len.setAttribute('aria-label', 'Length');
      const show = () => { x.clearRect(0, 0, W, 90); const a = +at.value / total * W, z = a + +len.value / total * W; x.fillStyle = '#ffc23340'; x.fillRect(a, 0, z - a, 90); for (let i = 0; i < W; i += 2) { let p = 0; const s = Math.floor(i * step), e = Math.min(d.length, s + step * 2), k = Math.max(1, Math.floor(step / 60)); for (let j = s; j < e; j += k) p = Math.max(p, Math.abs(d[j])); x.fillStyle = i >= a && i <= z ? '#ffc233' : '#ffffff80'; x.fillRect(i, 45 - p * 42, 1.4, p * 84 + 1); } t.textContent = `From ${(+at.value).toFixed(1)} s, ${(+len.value).toFixed(1)} s long`; };
      at.oninput = len.oninput = show; show(); const part = cut => tidy(d, +at.value, +len.value, cut); rows.replaceChildren(el('div', { className: 'cutter' }, el('strong', { textContent: 'Pick the part to use' }), cv, t, el('label', {}, 'Start ', at), el('label', {}, 'Length ', len), el('div', { className: 'vbtns' }, btn('Listen', () => { const a = part(false); a ? play(a) : say('That part is silent.'); }), btn('Use this part', () => { const a = part(true); if (a) add(kind, a); else say('That part is silent.'); }, 'main'), btn('Back', () => draw()))));
    };
    const draw = () => rows.replaceChildren(...LIST.map(([k, label, text]) => { const l = own.get(k) || [], r = btn('Record', () => record(k, r)); return el('div', { className: 'vrow' }, el('div', {}, el('b', { textContent: label }), el('span', { textContent: text, lang: 'bn' })), el('div', { className: 'vbtns' }, r, btn('Choose file', () => file(k)), ...l.map((a, i) => el('span', { className: 'clip' }, btn('Play ' + (i + 1), () => play(a)), Object.assign(btn('×', () => { l.splice(i, 1); if (!l.length) own.delete(k); keep(k).catch(() => {}); draw(); }), { ariaLabel: `Delete ${label} ${i + 1}` }))))); }));
    const pack = () => { if (!own.size) { say('Record something first.'); return; } const o = {}; for (const [k, l] of own) o[k] = l.map(a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }); const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ squadplay: 1, rate: RATE, voices: o })], { type: 'application/json' })), download: 'squadplay-voices.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
    const unpack = () => { const f = el('input', { type: 'file', accept: '.json,application/json' }); f.onchange = async () => { try { const p = JSON.parse(await f.files[0].text()); if ((p.squadplay ?? p.khelaghor) !== 1 || p.rate !== RATE) throw 0; let n = 0; for (const [k] of LIST) { const l = p.voices?.[k]; if (!Array.isArray(l)) continue; const v = l.slice(0, 5).map(s => { const b = atob(s), u = new Uint8Array(b.length & ~1); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); return new Int16Array(u.buffer).slice(0, RATE * MAX); }).filter(a => a.length); if (v.length) { own.set(k, v); await keep(k); n += v.length; } } draw(); say(n + ' voices added.'); } catch { say('This is not a SquadPlay voice pack.'); } }; f.click(); };
    const use = btn('', () => { Store.set('voices', !Store.get('voices', true)); name(); }), name = () => { use.textContent = 'My voices: ' + (Store.get('voices', true) ? 'On' : 'Off'); }; name();
    const close = () => { rec?.stop(); try { playing?.stop(); } catch { /* ended */ } removeEventListener('keydown', key, true); box.remove(); box = null; if (!document.querySelector('.sheet')) document.body.classList.remove('locked'); document.getElementById('voices')?.focus(); }, key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    box = el('div', { className: 'voices mine' }, el('div', { className: 'vtop' }, el('h2', { textContent: 'My voices' }), btn('Close', () => close(), 'main')), el('p', { textContent: 'Record your own voice or a friend\'s, or choose a clip from your phone. The battle, hide and seek, header soccer, Ludo and snakes and ladders games will play it. It stays on this device.' }), el('div', { className: 'vbtns' }, button(), use, btn('Save voice pack', pack), btn('Open voice pack', unpack)), note, rows);
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'My voices'); addEventListener('keydown', key, true); document.body.append(box); document.body.classList.add('locked'); loaded.then(() => box && draw()); box.querySelector('.main').focus();
  };
  const clear = () => { own.clear(); ready.clear(); return store('readwrite', s => s.clear()).catch(() => {}); };
  // One switch for everything the characters say. Shots, dice and other sounds stay.
  const say = v => { Store.set('voice', v); dispatchEvent(new Event('squadplay-voice')); };
  const button = (cls = '') => { const b = document.createElement('button'), show = () => { const on = Store.get('voice', true); b.textContent = 'Voices ' + (on ? 'on' : 'off'); b.setAttribute('aria-pressed', on); }; b.type = 'button'; b.className = cls; b.onclick = () => say(!Store.get('voice', true)); show(); const keep = () => { b.isConnected || b.id ? show() : removeEventListener('squadplay-voice', keep); }; addEventListener('squadplay-voice', keep); return b; };
  return { get on() { return Store.get('voice', true); }, button, take, open, clear, get count() { return own.size; } };
})();
