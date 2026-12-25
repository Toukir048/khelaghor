// All saved data lives under one localStorage key.
const Store = {
  key: 'khelaghor:v1',
  data: {},
  load() {
    try { this.data = JSON.parse(localStorage.getItem(this.key)) || {}; } catch { this.data = {}; }
    if (typeof this.data !== 'object' || Array.isArray(this.data)) this.data = {};
  },
  save() {
    try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch { /* storage blocked: play on without saving */ }
  },
  get(name, fallback) { return name in this.data ? this.data[name] : fallback; },
  set(name, value) { this.data[name] = value; this.save(); },
  // Keeps the higher number, or the lower one for games where fewer is better.
  best(name, value, lower = false) {
    const old = this.get(name, null);
    if (old !== null && (lower ? value >= old : value <= old)) return false;
    this.set(name, value);
    return true;
  },
  clear() { this.data = {}; try { localStorage.removeItem(this.key); } catch { /* nothing to clear */ } }
};
Store.load();
const GAMES = [];

// Canvas sized in game units, sharp on high-density screens.
function makeCanvas(root, w, h, label) {
  const cv = document.createElement('canvas'), k = Math.min(3, (window.devicePixelRatio || 1) * 1.25);
  cv.width = w * k; cv.height = h * k; cv.style.aspectRatio = `${w}/${h}`;
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', label);
  root.append(cv);
  const ctx = cv.getContext('2d'); ctx.scale(k, k);
  return [cv, ctx];
}
function onSwipe(el, fn) {
  let s = null;
  el.addEventListener('pointerdown', e => { s = [e.clientX, e.clientY]; el.setPointerCapture?.(e.pointerId); });
  el.addEventListener('pointermove', e => {
    if (!s) return;
    const dx = e.clientX - s[0], dy = e.clientY - s[1];
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    s = null;
    fn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => { s = null; });
}
