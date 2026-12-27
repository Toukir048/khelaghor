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

// How much the 3D games draw: 0 low, 1 medium, 2 high. "auto" looks at the device and steps down when a game stays slow.
const Quality = {
  NAMES: ['Low', 'Medium', 'High'], touch: matchMedia('(pointer:coarse)').matches,
  get pick() { const p = Store.get('gfx', Store.get('fast', false) ? 1 : 'auto'); return [0, 1, 2].includes(p) ? p : 'auto'; },
  get gpu() {
    if (this.chip === undefined) try { const g = document.createElement('canvas').getContext('webgl'), i = g.getExtension('WEBGL_debug_renderer_info'); this.chip = String(g.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); } catch { this.chip = ''; }
    return this.chip;
  },
  get guess() {
    if (!this.touch) return 2;
    const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8, gpu = this.gpu;
    if (mem <= 3 || cores <= 4 && mem < 8 || /Mali-(4|T|G31|G51|G52)|PowerVR|Adreno.*? ([1-5]\d\d|6[01]\d)\b|SwiftShader/i.test(gpu)) return 0;
    return mem > 4 && /Adreno.*? (7[3-9]\d|8\d\d)\b|Immortalis|Mali-G7(10|15|20|25|8)\b|Apple/i.test(gpu) ? 2 : 1;   // High only for chips known to be strong
  },
  get level() { return this.pick === 'auto' ? Math.min(this.guess, Store.get('gfxAuto', 2)) : this.pick; },
  get fast() { return this.level < 2; },
  get low() { return this.level < 1; },
  next() { const l = ['auto', 0, 1, 2]; Store.set('gfx', l[(l.indexOf(this.pick) + 1) % 4]); },
  tooSlow() { if (this.pick === 'auto' && !this.told && this.level) { this.told = true; Store.set('gfxAuto', this.level - 1); } },   // from the next match on
  // The full material on good devices, a much cheaper one on low.
  mat(o = {}) { if (!this.low) return new THREE.MeshStandardMaterial(o); const { roughness, metalness, envMapIntensity, roughnessMap, metalnessMap, normalMap, bumpMap, bumpScale, envMap, ...rest } = o; return new THREE.MeshLambertMaterial(rest); }
};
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
