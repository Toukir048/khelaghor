// Small helpers for the sheets, and the player on this device: name, picture and level.
const UI = {
  el(t, p = {}, ...k) { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; },
  // A button shows that it is working as long as its job runs, and cannot be pressed twice meanwhile.
  btn(text, onclick, cls = '') { const b = UI.el('button', { type: 'button', textContent: text, className: cls }); if (onclick) b.onclick = e => { if (!b.classList.contains('busy')) UI.busy(b, onclick.call(b, e)); }; return b; },
  busy(b, job) { if (typeof job?.then !== 'function') return job; const t = setTimeout(() => { b.classList.add('busy'); b.setAttribute('aria-busy', 'true'); }, 90), end = () => { clearTimeout(t); clearTimeout(stop); b.classList.remove('busy'); b.removeAttribute('aria-busy'); }, stop = setTimeout(end, 25000); job.then(end, end); return job; },
  // for work that keeps the phone busy: the spinner is on the screen before it begins
  big: (text, f, cls = '') => UI.btn(text, f && (async e => { await new Promise(r => { const t = setTimeout(r, 160); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); }); return f(e); }), cls),
  // A board game's board: as large as fits beside the other boxes. It is measured, so it holds on every screen and every browser.
  // ratio: width by height; cols: room the columns beside the board need when the phone lies on its side
  board(box, mid, ratio, cols, max = 720) {
    const fit = () => {
      if (!box.clientWidth) return; const c = getComputedStyle(box), n = v => parseFloat(v) || 0, W = box.clientWidth - n(c.paddingLeft) - n(c.paddingRight), H = box.clientHeight - n(c.paddingTop) - n(c.paddingBottom), wide = !!box.closest('.wide'), rest = wide ? 0 : [...box.children].reduce((q, e) => e === mid || e.classList.contains('lobby') ? q : q + e.offsetHeight + n(c.rowGap), 0);
      const w = Math.floor(Math.max(120, Math.min(W - (wide ? cols : 0), (H - rest) * ratio, wide ? 1e4 : max))) + 'px'; if (box.style.getPropertyValue('--bw') !== w) box.style.setProperty('--bw', w);
    };
    // a long press on the board belongs to the game, not to "copy"
    mid.addEventListener('contextmenu', e => e.preventDefault()); mid.addEventListener('selectstart', e => e.preventDefault());
    const o = new ResizeObserver(fit); o.observe(box); for (const e of box.children) if (e !== mid && !e.classList.contains('lobby')) o.observe(e); addEventListener('resize', fit); fit(); return () => { o.disconnect(); removeEventListener('resize', fit); };
  },
  wait: text => { const p = UI.el('p', { className: 'linking', textContent: text }); p.setAttribute('role', 'status'); return p; },
  // a framed panel with its title set into the top line
  panel: (title, ...rows) => UI.el('fieldset', { className: 'frame' }, ...(title ? [UI.el('legend', { textContent: title })] : []), ...rows),
  row(label, ...right) { const r = UI.el('div', { className: 'line' }, UI.el('span', {}, ...[].concat(label)), UI.el('div', {}, ...right)); return r; },
  slider(label, { min = 0, max = 100, step = 5, value, unit = '%', set }) {
    const id = 's-' + label.toLowerCase().replace(/\W+/g, '-'), i = UI.el('input', { type: 'range', id, min, max, step, value }), out = UI.el('output', { htmlFor: id }), show = () => { i.style.setProperty('--v', (i.value - min) / (max - min) * 100 + '%'); out.textContent = i.value + unit; }; i.oninput = () => { show(); set(+i.value); }; show();
    return UI.el('div', { className: 'line slide' }, UI.el('label', { htmlFor: id, textContent: label }), UI.el('div', {}, i, out));
  },
  // a switch with two or more places; the chosen one is filled
  pick(label, list, value, set) { const box = UI.el('div', { className: 'swt', role: 'group' }), show = () => { for (const b of box.children) b.setAttribute('aria-pressed', b.v === value); }; box.setAttribute('aria-label', label); for (const [v, t] of list) { const b = UI.btn(t, () => { value = v; show(); set(v); }); b.v = v; box.append(b); } show(); const r = UI.row(label, box); if (list.length > 2) r.classList.add('wide'); return r; },
  // what lies under a sheet cannot be reached with the keyboard
  still() { const on = !!document.querySelector('.sheet'); for (const e of document.querySelectorAll('header,main,footer')) e.inert = on; document.body.classList.toggle('paged', !!document.querySelector('.sheet.page')); document.body.classList.toggle('calm', !Store.get('move', true)); },
  icon: k => { const e = UI.el('i', { className: 'ic', innerHTML: `<svg viewBox="0 0 24 24"><use href="#i-${k}"/></svg>` }); e.setAttribute('aria-hidden', 'true'); return e; },
  // a full-window sheet; Escape and the phone's back button close it
  sheet(name, title, { foot = [], shut, page, back: up } = {}) {
    document.querySelector('.' + name)?.remove(); const from = document.activeElement, body = UI.el('div', { className: 'sbody' }), note = UI.el('p', { className: 'vnote' }); note.setAttribute('role', 'status'); const close = () => { removeEventListener('keydown', key, true); box.remove(); if (!Cloud.game && !document.querySelector('.sheet')) document.body.classList.remove('locked'); UI.still(); from?.focus?.({ preventScroll: true }); shut?.(); }, key = e => { if (e.key === 'Escape' && !document.querySelector('.arena') && document.body.lastElementChild === box) { e.stopPropagation(); e.preventDefault(); back.click(); } };
    const back = UI.btn('Back', () => { if (!up?.()) close(); }, page ? 'pback' : 'act back'), box = UI.el('div', { className: 'voices sheet ' + name }, UI.el('div', { className: 'shead' }, page ? back : UI.el('i', { className: 'dots' }), UI.el('h2', { textContent: title })), note, body, ...(page ? [] : [UI.el('div', { className: 'sfoot' }, back, ...foot)])); box.setAttribute('role', page ? 'region' : 'dialog'); if (!page) box.setAttribute('aria-modal', 'true'); else box.classList.add('page'); box.setAttribute('aria-label', title); addEventListener('keydown', key, true); document.body.classList.add('locked'); document.body.append(box); UI.still(); if (!page) back.focus({ preventScroll: true });
    return { box, body, close, back, say: t => { note.textContent = t; clearTimeout(note.off); if (t && name === 'studio') note.off = setTimeout(() => { note.textContent = ''; }, 4200); } };
  }
};
const Me = (() => {
  const NAMES = ['tdm.name', 'hide.name', 'head.name', 'ludo.name', 'chess.name', 'lastcard.name', 'cubes.name'], FACES = 12; let changed = () => {};
  return {
    FACES, set onchange(f) { changed = f; }, tell: () => changed(),
    get name() { return Cloud.me || Store.get('me.name', '') || NAMES.map(k => Store.get(k, '')).find(Boolean) || 'Player'; },
    set name(n) { const v = Room.clean(n); Store.set('me.name', v); for (const k of NAMES) Store.set(k, v); changed(); },
    get face() { const f = Store.get('me.face', 1); return f >= 1 && f <= FACES ? f : 1; }, get photo() { const p = Store.get('me.photo', ''); return /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(p) ? p : ''; },
    set face(f) { Store.set('me.face', f); Store.set('me.photo', ''); changed(); Cloud.face(f); },
    get plays() { return CATALOG.reduce((n, g) => n + (Number(Store.get(g.id + '.plays', 0)) || 0), 0); }, get level() { return Math.floor(Math.sqrt(Me.plays / 2)) + 1; },
    // the share of the way to the next level
    get span() { const l = Me.level - 1; return [Me.plays - l * l * 2, (l + 1) ** 2 * 2 - l * l * 2]; },
    get part() { const l = Me.level - 1, a = l * l * 2, b = (l + 1) ** 2 * 2; return Math.min(1, (Me.plays - a) / (b - a)); },
    // coins come from playing, never from money; the look is a short text that the wardrobe can read
    get coins() { const c = Math.floor(Number(Store.get('me.coins', 600))); return c >= 0 ? c : 0; }, set coins(n) { Store.set('me.coins', Math.max(0, Math.min(999999, Math.floor(n)))); changed(); }, get owns() { const l = Store.get('me.items', []); return Array.isArray(l) ? l : []; }, get look() { return String(Store.get('me.look', '')); }, set look(v) { Store.set('me.look', v); changed(); },
    // once a day
    gift() { const d = new Date().toDateString(); if (Store.get('me.day', '') === d) return 0; Store.set('me.day', d); Me.coins += 100; return 100; },
    // cut a square from the middle of a photo and keep a small copy on this device only
    async pick(file) { const u = URL.createObjectURL(file); try { const i = new Image(); i.src = u; await i.decode(); const s = Math.min(i.naturalWidth, i.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 192; c.getContext('2d').drawImage(i, (i.naturalWidth - s) / 2, (i.naturalHeight - s) / 2, s, s, 0, 0, 192, 192); let d = c.toDataURL('image/webp', .82); if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/jpeg', .85); Store.set('me.photo', d); Store.set('me.mine', true); Store.set('me.show', false); changed(); return true; } catch { return false; } finally { URL.revokeObjectURL(u); } },
    // What the others in an online room see: the drawn picture, a picture of the own character, or the own photo if the player allows it.
    get hidden() { return !!Me.photo && Store.get('me.mine', true) !== false && !Store.get('me.show', false); },
    async card() { const c = { face: Me.face, pic: '' }; if (Me.photo && !Me.hidden) try { const i = new Image(); i.src = Me.photo; await i.decode(); const v = document.createElement('canvas'); v.width = v.height = 96; v.getContext('2d').drawImage(i, 0, 0, 96, 96); let d = v.toDataURL('image/webp', .75); if (!d.startsWith('data:image/webp')) d = v.toDataURL('image/jpeg', .75); c.pic = Me.pic(d); } catch { /* the drawn one then */ } return c; },
    pic: p => typeof p === 'string' && p.length < 16000 && /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(p) ? p : '',
    // the picture of a player in a room; other is the number of a drawn one for computers
    of(room, id, other = 1) { const p = id >= 0 && room?.roster.find(q => q.id === id); return p ? p.id === room.me ? Me.draw(Me.face, Me.photo) : Me.draw(p.face, p.pic) : Me.draw(other); },
    // the picture as an element: a photo, or one of the drawn faces
    draw(face, photo = '', cls = '') { const e = UI.el('span', { className: 'face ' + cls }); e.setAttribute('aria-hidden', 'true'); if (photo) e.style.backgroundImage = `url("${photo}")`; else { e.classList.add('drawn'); e.style.setProperty('--n', Math.max(1, Math.min(FACES, face | 0 || 1)) - 1); } return e; }
  };
})();
