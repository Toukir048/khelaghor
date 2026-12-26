// Aim by turning the phone. Gyro.start(fn) calls fn(turnLeft, turnUp) in radians as the phone moves.
const Gyro = (() => {
  const have = 'DeviceMotionEvent' in window, MODES = ['Off', 'Aim only', 'Always'], SPEEDS = { Slow: 1, Normal: 1.7, Fast: 2.7 };
  let fn = null, last = 0, heard = false, allowed = null;
  const D = Math.PI / 180, calm = v => Math.abs(v) < .012 ? 0 : v;      // rad/s below this is only sensor noise
  // iPhone asks the player for permission, and only right after a tap.
  const ask = async () => {
    if (!have) return false; if (allowed) return true;
    try { allowed = DeviceMotionEvent.requestPermission ? await DeviceMotionEvent.requestPermission() !== 'denied' : true; } catch { allowed = false; }
    return allowed;
  };
  let turned = false;
  const move = e => {
    const r = e.rotationRate; if (!r || r.alpha === null || r.alpha === undefined) return; heard = true; const t = performance.now(), dt = Math.min(.05, (t - last) / 1000); last = t; if (!fn) return;
    const x = r.alpha * D, y = r.beta * D, z = r.gamma * D, a = ((window.orientation ?? screen.orientation?.angle ?? 0) + (turned ? 90 : 0)) * D, s = Math.sin(a), c = Math.cos(a);
    const up = x * s + y * c, right = x * c - y * s;                     // turning about the picture's own upright and sideways lines
    let yaw = up; const g = e.accelerationIncludingGravity;
    if (g && g.y !== null) { let gu = g.x * s + g.y * c, gz = g.z, l = Math.hypot(gu, gz); if (l > 2) { if (gu + gz < 0) l = -l; const w = (up * gu + z * gz) / l; yaw = Math.sign(w) * Math.min(Math.abs(w) * 1.41, Math.hypot(up, z)); } }   // same feel sitting up or lying back
    fn(calm(yaw) * dt, calm(right) * dt);
  };
  return {
    MODES, SPEEDS, ask, get mode() { return Math.max(0, Math.min(2, Store.get('gyro', 0) | 0)); }, set mode(v) { Store.set('gyro', v); },
    get speed() { const s = Store.get('gyro.speed', 'Normal'); return SPEEDS[s] ? s : 'Normal'; }, set speed(v) { Store.set('gyro.speed', v); },
    get working() { return heard; }, side(v) { turned = v; },
    start(f) { fn = f; last = performance.now(); if (have) addEventListener('devicemotion', move); }, stop() { fn = null; removeEventListener('devicemotion', move); }
  };
})();
