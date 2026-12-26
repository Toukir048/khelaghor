// A landscape, full-window stage for the 3D games. When the phone is held upright the stage itself is turned sideways.
const Arena = {
  touch: matchMedia('(pointer:coarse)').matches,
  open(canvas, onSize) {
    const el = document.createElement('div'); el.className = 'arena' + (Arena.touch ? ' touch' : ''); el.append(canvas); document.body.append(el); document.body.classList.add('locked');
    const a = { el, turned: false, w: 0, h: 0 };
    const fit = () => { const W = document.documentElement.clientWidth, H = window.innerHeight; a.turned = Arena.touch && H > W; a.w = a.turned ? H : W; a.h = a.turned ? W : H; el.classList.toggle('turned', a.turned); el.style.width = a.w + 'px'; el.style.height = a.h + 'px'; el.style.transform = a.turned ? `translateX(${W}px) rotate(90deg)` : ''; onSize(a.w, a.h); };
    a.at = (x, y) => a.turned ? [y, a.h - x] : [x, y];       // screen point to stage point
    a.by = (x, y) => a.turned ? [y, -x] : [x, y];            // same for a movement
    const quiet = e => { if (!e.target.closest?.('.mid,.menu,.gyro')) e.preventDefault(); }; el.addEventListener('touchmove', quiet, { passive: false }); el.addEventListener('touchstart', quiet, { passive: false }); el.addEventListener('contextmenu', e => e.preventDefault());
    let mine = false; if (Arena.touch) (async () => { try { if (!document.fullscreenElement && document.documentElement.requestFullscreen) { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); mine = true; } await screen.orientation?.lock?.('landscape'); } catch { /* iPhone: the turned stage does the job */ } })();
    addEventListener('resize', fit); addEventListener('orientationchange', fit); const late = setInterval(() => { if (document.documentElement.clientWidth !== (a.turned ? a.h : a.w) || window.innerHeight !== (a.turned ? a.w : a.h)) fit(); }, 500); fit();
    a.close = () => { clearInterval(late); removeEventListener('resize', fit); removeEventListener('orientationchange', fit); el.remove(); document.body.classList.remove('locked'); try { screen.orientation?.unlock?.(); } catch { /* not locked */ } if (mine && document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
    return a;
  }
};
