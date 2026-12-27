// People made of blocks for Block Island: four villagers with hand-painted pixel clothes. Drawn here, not taken from another game.
const Blockman = (() => {
  const SKIN = ['#a8714a', '#c58a5c', '#b67c52', '#d09a6c'], HAIR = '#1d1512';
  // Each part: width, height, depth in pixels (32 to a metre). The picture of every side is painted once into one small sheet.
  const PARTS = { head: [16, 15, 15], body: [16, 21, 9], arm: [6, 22, 7], leg: [7, 23, 8] }, SIDES = ['right', 'left', 'top', 'bottom', 'back', 'front'], U = 1 / 32;   // three.js order of box sides; the front looks to -z
  const sheets = [];
  const paint = who => {
    if (sheets[who]) return sheets[who]; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d', { willReadFrequently: true }), at = {}; let x = 0, y = 0, row = 0;
    const sizeOf = (p, s) => { const [w, h, d] = PARTS[p]; return s === 'top' || s === 'bottom' ? [w, d] : s === 'left' || s === 'right' ? [d, h] : [w, h]; };
    for (const p of ['head', 'body', 'arm', 'hand', 'leg']) for (const s of SIDES) { const [w, h] = sizeOf(p === 'hand' ? 'arm' : p, s); if (x + w > 128) { x = 0; y += row; row = 0; } at[p + s] = [x, y, w, h]; x += w; row = Math.max(row, h); }
    const skin = SKIN[who], dot = (p, s, X, Y, w, h, col) => { const a = at[p + s]; g.fillStyle = col; const l = Math.max(0, X), t = Math.max(0, Y); g.fillRect(a[0] + l, a[1] + t, Math.min(a[2], X + w) - l, Math.min(a[3], Y + h) - t); }, all = (p, col, sides = SIDES) => sides.forEach(s => dot(p, s, 0, 0, 99, 99, col)), band = (p, y0, h, col, sides = ['right', 'left', 'back', 'front']) => sides.forEach(s => dot(p, s, 0, y0, 99, h, col)), W = ['right', 'left', 'back', 'front'];
    const checks = (p, y0, h, a, b, step) => W.forEach(s => { const q = at[p + s]; for (let i = 0; i < q[2]; i += step) dot(p, s, i, y0, 1, h, a); for (let j = y0; j < y0 + h; j += step) dot(p, s, 0, j, 99, 1, b); });
    /* heads: hair, eyes, nose and mouth */
    all('head', skin); dot('head', 'top', 0, 0, 99, 99, HAIR); band('head', 0, 4, HAIR); dot('head', 'back', 0, 0, 99, 10, HAIR); for (const s of ['left', 'right']) dot('head', s, 0, 0, 99, 5, HAIR);
    const long = who > 1; dot('head', 'front', 0, 0, 99, 3, HAIR); if (long) { dot('head', 'back', 0, 0, 99, 99, HAIR); dot('head', 'left', 5, 0, 10, 99, HAIR); dot('head', 'right', 0, 0, 10, 99, HAIR); dot('head', 'front', 0, 3, 2, 12, HAIR); dot('head', 'front', 14, 3, 2, 12, HAIR); dot('head', 'front', 2, 3, 4, 1, HAIR); dot('head', 'front', 10, 3, 4, 1, HAIR); } else { dot('head', 'front', 0, 3, 1, 4, HAIR); dot('head', 'front', 15, 3, 1, 4, HAIR); if (who === 1) { dot('head', 'front', 3, 3, 8, 1, HAIR); dot('head', 'front', 4, 4, 3, 1, HAIR); } }
    for (const X of [3, 10]) { dot('head', 'front', X, 6, 3, 1, '#2a1c16'); dot('head', 'front', X, 8, 3, 2, '#f4efe6'); dot('head', 'front', X + 1, 8, 1, 2, who === 3 ? '#4a2d14' : '#20140e'); if (long) { dot('head', 'front', X - (X < 8 ? 1 : 0), 7, 4, 1, '#120b09'); } }
    dot('head', 'front', 7, 9, 2, 2, 'rgba(70,30,10,.22)'); dot('head', 'front', 6, 13, 4, 1, long ? '#b23a44' : '#7c4232'); if (who) { dot('head', 'front', 5, 12, 1, 1, long ? '#b23a44' : '#7c4232'); dot('head', 'front', 10, 12, 1, 1, long ? '#b23a44' : '#7c4232'); } if (who === 0) { dot('head', 'front', 5, 11, 6, 1, '#241812'); dot('head', 'front', 4, 12, 1, 1, '#241812'); dot('head', 'front', 11, 12, 1, 1, '#241812'); } if (who === 2) { dot('head', 'left', 7, 3, 4, 4, '#e2352b'); dot('head', 'left', 8, 4, 2, 2, '#ffd45c'); } if (who === 3) { dot('head', 'front', 7, 4, 2, 2, '#c4161c'); dot('head', 'left', 3, 10, 2, 2, '#ffcf3a'); dot('head', 'right', 10, 10, 2, 2, '#ffcf3a'); }
    /* clothes */
    all('arm', skin); all('hand', skin); all('leg', skin);
    if (who === 0) { all('body', '#e9e6dc'); dot('body', 'front', 5, 0, 6, 3, skin); band('body', 19, 2, '#28508e'); all('leg', '#2c5a9c'); checks('leg', 0, 20, '#173a6d', '#e6d9b0', 4); band('leg', 20, 3, skin); dot('leg', 'bottom', 0, 0, 99, 99, '#4b2f1c'); band('leg', 22, 1, '#4b2f1c'); for (const X of [2, 13]) dot('body', 'front', X, 0, 1, 19, '#d3cfc2'); }
    if (who === 1) { all('body', '#0c7a4d'); band('arm', 0, 9, '#0c7a4d'); dot('arm', 'top', 0, 0, 99, 99, '#0c7a4d'); band('arm', 8, 1, '#e0372f'); band('body', 13, 2, '#e0372f'); dot('body', 'front', 6, 0, 4, 2, skin); for (const s of ['front', 'back']) { dot('body', s, 6, 5, 5, 1, '#fff3d9'); dot('body', s, 10, 6, 1, 2, '#fff3d9'); dot('body', s, 9, 8, 1, 3, '#fff3d9'); } all('leg', '#39506f'); band('leg', 18, 5, '#e8e6e0'); band('leg', 21, 2, '#c9322b'); dot('leg', 'bottom', 0, 0, 99, 99, '#c9322b'); }
    if (who === 2) { all('body', '#1d8f8a'); band('body', 16, 5, '#156f6d'); band('body', 20, 1, '#ffd45c'); dot('body', 'front', 6, 0, 4, 2, skin); for (let i = 0; i < 9; i++) { dot('body', 'front', i, i, 4, 4, '#ff9a3d'); dot('body', 'front', i + 3, i, 1, 4, '#d9661a'); } dot('body', 'front', 8, 8, 4, 13, '#ff9a3d'); dot('body', 'back', 11, 0, 4, 18, '#ff9a3d'); band('arm', 0, 14, '#1d8f8a'); dot('arm', 'top', 0, 0, 99, 99, '#1d8f8a'); band('arm', 13, 1, '#ffd45c'); all('leg', '#f0e6d2'); band('leg', 0, 7, '#156f6d'); band('leg', 6, 1, '#ffd45c'); band('leg', 21, 2, '#8a4a24'); dot('leg', 'bottom', 0, 0, 99, 99, '#8a4a24'); }
    if (who === 3) { all('body', '#e9b32a'); band('body', 0, 7, '#a5202a'); dot('body', 'front', 6, 0, 4, 3, skin); band('body', 14, 1, '#a5202a'); for (let i = 0; i < 14; i++) { dot('body', 'front', 15 - i, i, 5, 3, '#e9b32a'); dot('body', 'front', 14 - i, i, 1, 3, '#a5202a'); } band('arm', 0, 7, '#a5202a'); dot('arm', 'top', 0, 0, 99, 99, '#a5202a'); band('arm', 18, 1, '#ffcf3a'); all('leg', '#e9b32a'); for (const s of W) for (let i = 0; i < 8; i += 3) for (let j = 2; j < 17; j += 4) dot('leg', s, i + (j % 8 === 2 ? 0 : 1), j, 1, 1, '#a5202a'); band('leg', 18, 3, '#a5202a'); band('leg', 19, 1, '#ffcf3a'); band('leg', 21, 2, skin); dot('leg', 'bottom', 0, 0, 99, 99, '#6d3a20'); }
    // fingers' shade, then uneven dye and a darker rim on every side
    band('arm', 20, 2, 'rgba(60,20,0,.18)'); const im = g.getImageData(0, 0, 128, 128), D = im.data; let seed = who * 77 + 5; for (const k in at) { const [X, Y, w, h] = at[k]; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { seed = seed * 16807 % 2147483647; const e = (i === 0 || i === w - 1 || j === h - 1 ? .9 : 1) * (.93 + seed / 2147483647 * .12), q = ((Y + j) * 128 + X + i) * 4; for (let n = 0; n < 3; n++) D[q + n] = Math.min(255, D[q + n] * e); } } g.putImageData(im, 0, 0);
    return sheets[who] = { canvas: c, at };
  };
  // A box of one part with its top (or middle) at the joint, using the painted sheet.
  const box = (who, part, up = 0) => { const [w, h, d] = PARTS[part], { at } = paint(who), g = new THREE.BoxGeometry(w * U, h * U, d * U), uv = g.attributes.uv; g.rotateY(Math.PI); g.translate(0, up * U, 0); SIDES.forEach((s, f) => { const [x, y, a, b] = at[part + ['left', 'right', 'top', 'bottom', 'front', 'back'][f]]; for (let i = 0; i < 4; i++) { const n = f * 4 + i; uv.setXY(n, (x + .02 + uv.getX(n) * (a - .04)) / 128, 1 - (y + .02 + (1 - uv.getY(n)) * (b - .04)) / 128); } }); return g; };
  const skins = [], skinOf = who => { if (!skins[who]) { const t = new THREE.CanvasTexture(paint(who).canvas); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; skins[who] = t; } return Quality.mat({ map: skins[who], roughness: .9, metalness: 0, envMapIntensity: .7 }); };
  const HIP = 23 * U, NECK = HIP + 21 * U, SHOULDER = NECK - 2 * U;

  // A whole person, standing on y = 0 and facing -z.
  const make = who => {
    const mat = skinOf(who), root = new THREE.Group(), geos = [], add = (part, up, x, y, z) => { const g = box(who, part, up), m = new THREE.Mesh(g, mat); geos.push(g); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; root.add(m); return m; };
    const torso = add('body', 10.5, 0, HIP, 0), head = add('head', 7.5, 0, NECK, 0), arms = [-1, 1].map(s => add('arm', -9, s * 11 * U, SHOULDER, 0)), legs = [-1, 1].map(s => add('leg', -11.5, s * 4 * U, HIP, 0)), hand = new THREE.Group(); hand.position.set(0, -19 * U, 0); arms[1].add(hand); let bun = null; if (who > 1) { const g = new THREE.BoxGeometry(who === 3 ? 7 * U : 5 * U, who === 3 ? 6 * U : 16 * U, 5 * U), b = new THREE.Mesh(g, bun = Quality.mat({ color: HAIR, roughness: .8 })); b.position.set(0, who === 3 ? 10 * U : -1 * U, 9.5 * U); b.castShadow = true; geos.push(g); head.add(b); }
    let ph = 0, go = 0, sw = 1;
    return {
      root, hand, mat, tall: NECK + 15 * U,
      // speed in m/s, pitch of the look, swing: is it digging or building, hold: 0 empty, 1 a block, 2 a gun
      pose({ speed = 0, pitch = 0, swing = false, hold = 0, air = false }, dt) {
        go += (Math.min(1, speed / 3.4) - go) * Math.min(1, dt * 9); ph += dt * (2.2 + Math.min(7, speed) * 1.55) * (go > .03 ? 1 : 0); const t = performance.now() / 1000, s = Math.sin(ph) * go, skirt = who === 0 || who === 3 ? .6 : .95; if (swing && sw >= 1) sw = 0; sw = Math.min(1, sw + dt / .3); const w = sw < 1 ? Math.sin(sw * Math.PI) : 0, rest = Math.sin(t * 1.7) * .025;
        legs[0].rotation.x = air ? -.5 : s * skirt; legs[1].rotation.x = air ? .35 : -s * skirt; arms[0].rotation.set(air ? -.6 : -s * .8, 0, -.05 - Math.abs(rest)); arms[1].rotation.set((air ? -.6 : s * (hold ? .25 : .8)) + (hold === 1 ? .38 : 0) + w * 1.25, 0, .05 + Math.abs(rest) - w * .25); head.rotation.x = pitch * .8; torso.rotation.y = w * .12;
        if (hold === 2) { arms[1].rotation.set(Math.PI / 2 + pitch * .9, -.12, 0, 'YXZ'); arms[0].rotation.set(Math.PI / 2 - .12 + pitch * .9, -.62, 0, 'YXZ'); } for (const c of [head, ...arms]) c.position.y = (c === head ? NECK : SHOULDER) + Math.abs(Math.cos(ph)) * .025 * go;
      },
      light(k) { mat.color.setScalar(k); mat.envMapIntensity = .7 * k; if (bun) { bun.color.set(HAIR).multiplyScalar(k); } },
      dispose() { geos.forEach(g => g.dispose()); mat.dispose(); bun?.dispose(); }
    };
  };
  // One arm for the first-person view: the fist sits at the origin and the arm runs back along +z.
  const arm = who => { const g = box(who, 'arm', 0); g.rotateX(-Math.PI / 2); g.scale(.44, .44, .8); g.computeBoundingBox(); g.translate(0, 0, -g.boundingBox.min.z - .05); return new THREE.Mesh(g, skinOf(who)); };
  const face = who => { const { canvas, at } = paint(who), [x, y, w, h] = at.headfront, c = document.createElement('canvas'); c.width = 64; c.height = 60; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(canvas, x, y, w, h, 0, 0, 64, 60); return c.toDataURL(); };
  return { make, arm, face };
})();
