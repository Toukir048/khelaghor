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

// How much the 3D games draw: 0 low, 1 medium, 2 high. The first choice comes from the device; after that only the player changes it. It never goes down by itself.
const Quality = {
  NAMES: ['Low', 'Medium', 'High'], touch: matchMedia('(pointer:coarse)').matches,
  live: null,   // the running 3D game puts its own way to change the sharpness here
  set(n) { Store.set('gfx', n); this.live?.(); },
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
  get level() { const p = Store.get('gfx', null); return [0, 1, 2].includes(p) ? p : this.own ??= this.guess; },
  // picture points for each point of the screen
  get ratio() { return Math.min(window.devicePixelRatio || 1, [1, 1.35, 2][this.level]); },
  get fast() { return this.level < 2; },
  get low() { return this.level < 1; },
  // The full material on good devices, a much cheaper one on low.
  mat(o = {}) { if (!this.low) return new THREE.MeshStandardMaterial(o); const { roughness, metalness, envMapIntensity, roughnessMap, metalnessMap, normalMap, bumpMap, bumpScale, envMap, ...rest } = o; return new THREE.MeshLambertMaterial(rest); }
};

// How many pictures a second the games draw. Every requestAnimationFrame of the page goes through here, so one choice holds for all games.
const Frames = (() => {
  const raw = window.requestAnimationFrame.bind(window), STEPS = [30, 60, 90, 120], phone = window.SquadPhone; let wait = new Map(), id = 0, on = false, last = 0, shown = 0, gap = 1000 / 60, beats = [], late = 0, drawn = 0, extra = 0, calm = 0, bad = 0, patience = 3, seen = 60, n = 0, since = 0, sign = null;
  const tick = t => {
    // Every picture stays on the screen for the same number of its beats. 60 on a 90 Hz screen would be one beat, two beats, one beat: that shakes.
    const d = t - last; last = t; if (d > 2 && d < 60) { beats.push(d); if (beats.length > 50) { beats.sort((a, b) => a - b); gap = beats[5]; beats = []; } }
    if (document.body?.classList.contains('ingame')) {
      const base = Math.max(1, Math.floor(1000 / F.pick / gap + .12)), n1 = base + extra, gone = t - shown; if (gone < (n1 - .5) * gap) { raw(tick); return; }
      // a phone that cannot keep up gets a steady slower beat, and another try later
      if (gone < 60) { drawn++; if (gone > (n1 + .5) * gap) late++; } if (drawn >= 45) { bad = late > ((n1 + 1) * gap > 30 ? 26 : 16) ? bad + 1 : 0; if (bad > 3 && n1 * gap < 30) { extra++; bad = calm = 0; patience = Math.min(12, patience + 3); } else if (late < 2 && extra) { if (++calm > patience) { extra--; calm = 0; } } drawn = late = 0; } shown = t;
    }
    const l = [...wait.values()]; wait.clear(); on = false; n++; if (t - since > 1000) { F.now = Math.round(n * 1000 / (t - since)); n = 0; since = t; if (sign?.isConnected) sign.textContent = F.now + ' FPS'; }
    for (const f of l) try { f(t); } catch (e) { setTimeout(() => { throw e; }); }
  };
  window.requestAnimationFrame = f => { wait.set(++id, f); if (!on) { on = true; raw(tick); } return id; }; window.cancelAnimationFrame = i => { wait.delete(i); };
  // the fastest the screen can do: the app knows it, a browser has to be timed
  { const l = []; let p = 0; const time = t => { if (p) l.push(t - p); p = t; if (l.length < 40) raw(time); else { l.sort((a, b) => a - b); seen = Math.round(1000 / l[12]); } }; raw(time); }
  const F = {
    now: 0, get max() { let m = 0; try { m = phone?.rate?.() || 0; } catch { /* an older app */ } return Math.max(60, Math.min(120, m || seen)); },
    get list() { return STEPS.filter(f => f <= F.max + 3); }, get pick() { const l = F.list, p = Store.get('fps', 60); return l.includes(p) ? p : Math.min(p, l[l.length - 1]); },
    set(f) { Store.set('fps', f); F.tell(); }, tell() { try { phone?.frames?.(F.pick); } catch { /* an older app */ } },
    get meter() { return Store.get('fpsmeter', false); }, set meter(v) { Store.set('fpsmeter', v); if (sign) sign.hidden = !v; }, sign(box) { sign = document.createElement('span'); sign.className = 'fpsmeter'; sign.hidden = !F.meter; box.append(sign); }
  }; F.tell(); return F;
})();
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
