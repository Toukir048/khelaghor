// A landscape, full-window stage for the 3D games. The phone is asked to hold the picture sideways; where it can not, the stage itself is turned.
const Arena = {
  touch: matchMedia('(pointer:coarse)').matches, held: 0, keep: false,
  // Full screen and a still picture: first either landscape side, then only the side that is in use, so tilting the phone never turns the game.
  async hold() {
    const n = ++Arena.held; if (window.SquadPhone?.turn) { SquadPhone.turn('side'); return; } if (!Arena.touch) return;
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      if (n !== Arena.held) return; await screen.orientation?.lock?.('landscape');
      setTimeout(() => { const t = screen.orientation?.type; if (n === Arena.held && t?.startsWith('landscape')) screen.orientation.lock(t).catch(() => {}); }, 900);
    } catch { /* iPhone: the turned stage does the job */ }
  },
  free() { if (Arena.keep) return; Arena.held++; if (window.SquadPhone?.turn) SquadPhone.turn('home'); else try { screen.orientation?.unlock?.(); } catch { /* not locked */ } },
  open(canvas, onSize) {
    const el = document.createElement('div'); el.className = 'arena' + (Arena.touch ? ' touch' : ''); el.append(canvas); document.body.append(el); document.body.classList.add('inplay');
    const a = { el, turned: false, w: 0, h: 0 }, size = () => [document.documentElement.clientWidth, window.innerHeight], typing = () => !!document.activeElement?.matches?.('.arena input');
    let late = 0, waiting = 0;
    const put = () => { const [W, H] = size(); a.turned = Arena.touch && H > W; a.w = a.turned ? H : W; a.h = a.turned ? W : H; el.classList.toggle('turned', a.turned); el.classList.toggle('low', a.h < 350); el.classList.toggle('slim', a.w < 690); el.style.width = a.w + 'px'; el.style.height = a.h + 'px'; el.style.transform = a.turned ? `translateX(${W}px) rotate(90deg)` : ''; onSize(a.w, a.h); };
    // While the phone turns, the window passes through odd sizes. The stage changes sides only once the new size has settled, and never because the keyboard is open.
    const fit = () => {
      const [W, H] = size(), side = Arena.touch && H > W; if (typing()) return; clearTimeout(waiting);
      if (side === a.turned) { if ((a.turned ? H : W) !== a.w || (a.turned ? W : H) !== a.h) put(); return; }
      waiting = setTimeout(() => { const [w, h] = size(); if (typing()) return; if (w === W && h === H) put(); else fit(); }, 220);
    };
    // Dragging inside a menu scrolls it, also when the stage is turned (there the browser would scroll the wrong way).
    let drag = null; const roll = (from, dy) => { for (let e = from; e && e !== el; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY) && (dy < 0 ? e.scrollTop + e.clientHeight < e.scrollHeight - 1 : e.scrollTop > 0)) return e; return null; };
    el.addEventListener('touchstart', e => { const t = e.touches[0]; if (e.target.closest?.('.mid')) { drag = e.touches.length === 1 && !e.target.closest('input[type=range]') ? { t0: e.target, x: t.clientX, y: t.clientY, box: null, v: 0, at: e.timeStamp } : null; return; } drag = null; if (!e.target.closest?.('.menu,.gyro')) e.preventDefault(); }, { passive: false });
    el.addEventListener('touchmove', e => {
      if (!drag) { if (e.cancelable && !e.target.closest?.('.menu,.gyro')) e.preventDefault(); return; }
      const t = e.touches[0], dy = a.by(t.clientX - drag.x, t.clientY - drag.y)[1]; if (!drag.box) { if (Math.abs(dy) < 7) return; drag.box = roll(drag.t0, dy); drag.moved = true; }
      if (e.cancelable) e.preventDefault(); if (drag.box) { drag.box.scrollTop -= dy; const dt = Math.max(1, e.timeStamp - drag.at); drag.v = drag.v * .5 - dy / dt * .5; } drag.x = t.clientX; drag.y = t.clientY; drag.at = e.timeStamp;
    }, { passive: false });
    const lift = e => { const d = drag; drag = null; if (!d?.moved) return; if (e.cancelable) e.preventDefault(); if (!d.box || Math.abs(d.v) < .1 || e.timeStamp - d.at > 80) return; let v = d.v, last = performance.now(); const glide = () => { const n = performance.now(), dt = Math.min(40, n - last); last = n; if (drag || Math.abs(v) < .03 || !d.box.isConnected) return; d.box.scrollTop += v * dt; v *= Math.exp(-dt / 260); requestAnimationFrame(glide); }; requestAnimationFrame(glide); };
    el.addEventListener('touchend', lift, { passive: false }); el.addEventListener('touchcancel', () => { drag = null; }); el.addEventListener('contextmenu', e => e.preventDefault());
    a.at = (x, y) => a.turned ? [y, a.h - x] : [x, y];       // screen point to stage point
    a.by = (x, y) => a.turned ? [y, -x] : [x, y];            // same for a movement
    el.addEventListener('pointerdown', e => { if (e.target.closest?.('.pad') && Store.get('buzz', true)) try { navigator.vibrate?.(9); } catch { /* no motor */ } }, true);
    put(); if (a.turned) { el.style.opacity = 0; const from = performance.now(), wait = setInterval(() => { if (!a.turned || performance.now() - from > 800) { clearInterval(wait); el.style.opacity = ''; } }, 60); }   // no sideways flash before the phone has turned
    Talk.stage(el); Frames.sign(el); Arena.hold(); let wasFull = false; const back = () => { if (document.fullscreenElement) wasFull = true; else if (wasFull && Arena.touch) { wasFull = false; Arena.hold(); } };   // full screen was swiped away: the next touch brings it back
    el.addEventListener('pointerup', back); addEventListener('resize', fit); addEventListener('orientationchange', fit); late = setInterval(fit, 500);
    a.close = () => { clearInterval(late); clearTimeout(waiting); removeEventListener('resize', fit); removeEventListener('orientationchange', fit); el.remove(); document.body.classList.remove('inplay'); Arena.free(); };
    return a;
  }
};

// The small menu inside a running game: one line for each setting, Leave and Continue at the bottom. All games use it.
const GameMenu = (() => {
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }, btn = UI.btn;
  const row = (label, control, cls = '') => el('div', { className: 'gmrow ' + cls }, el('span', { textContent: label }), control);
  return {
    // One of a few choices, side by side.
    pick(label, names, at, set, cls) { const box = el('div', { className: 'gmpick' }); box.setAttribute('role', 'group'); box.setAttribute('aria-label', label); names.forEach((n, i) => { const b = btn(n, () => { set(i); [...box.children].forEach(q => q.setAttribute('aria-pressed', q === b)); }); b.setAttribute('aria-pressed', i === at); box.append(b); }); return row(label, box, cls); },
    // On or off.
    // a slider with its value beside it
    slide(label, value, min, max, step, set) { const i = el('input', { type: 'range', min, max, step, value }), o = el('output'), show = () => { o.textContent = i.value + '%'; i.style.setProperty('--v', (i.value - min) / (max - min) * 100 + '%'); }; i.setAttribute('aria-label', label); i.oninput = () => { show(); set(+i.value); }; show(); return row(label, el('div', { className: 'gmslide' }, i, o), 'all'); },
    flip(label, on, set) { const b = btn('', () => { on = !on; set(on); b.setAttribute('aria-checked', on); }, 'gmflip'); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', !!on); b.setAttribute('aria-label', label); return row(label, b); },
    voices() { return this.flip('Voices', Voices.on, on => { if (Voices.on !== on) Voices.button().click(); }); },
    // sharpness and pictures a second, in the middle of a match
    graphics() {
      const from = Quality.level, note = el('p', { className: 'gmrow all gmnote', hidden: true, textContent: 'The picture is sharper or lighter now. Shadows and plants follow the next time you open the game.' });
      return [this.pick('Quality', Quality.NAMES, Quality.level, i => { Quality.set(i); note.hidden = i === from; }, 'all'), this.pick('FPS', Frames.list.map(String), Frames.list.indexOf(Frames.pick), i => Frames.set(Frames.list[i]), 'all'), note, this.flip('Show FPS', Frames.meter, on => { Frames.meter = on; })];
    },
    act(label, text, run) { const b = btn(text, () => run(b)); return row(label, b); },
    wide: node => el('div', { className: 'gmrow all' }, node),
    fill(box, { title = 'Menu', note = '', rows = [], go, back = 'Continue', leave, out = 'Leave' }) {
      const half = rows.filter(r => !r.classList.contains('all')); if (half.length % 2) half[half.length - 1].classList.add('all');
      box.classList.add('gm'); box.classList.remove('bag'); box.replaceChildren(el('div', { className: 'gmtop' }, el('strong', { textContent: title }), el('span', { textContent: note })), ...(rows.length ? [el('div', { className: 'gmrows' }, ...rows)] : []), el('div', { className: 'gmend' }, btn(out, leave), btn(back, go, 'main')));
    },
    clear: box => box.classList.remove('gm')
  };
})();
