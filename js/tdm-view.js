// Poses the soldiers and draws the match: with the C++ engine when cpp is set (Fire Circle), through stage when the C++ scene engine
// is handed in (Hide and Seek), otherwise with three.js.
// world(kit): draws another map in place of the container yard.
function createTDMView(world, cpp, stage) {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z), phone = matchMedia('(pointer:coarse)').matches;
  const renderer = cpp ? { domElement: Engine.canvas, shadowMap: {}, info: { reset() {}, render: { calls: 0, triangles: 0 } }, setPixelRatio(k) { this.k = k; }, setSize(w, h) { Engine.size(Math.max(1, Math.round(w * this.k)), Math.max(1, Math.round(h * this.k))); }, render() {}, clearDepth() {}, dispose() {} } : stage || new T.WebGLRenderer({ antialias: !Quality.fast, powerPreference: 'high-performance' });
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05 * Store.get('bright', 100) / 100; renderer.shadowMap.enabled = true; renderer.shadowMap.type = Quality.low ? T.BasicShadowMap : Quality.fast ? T.PCFShadowMap : T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false;
  const fast = Quality.fast, low = Quality.low; let ratio = cpp || stage ? Math.min(devicePixelRatio, low ? 1 : fast ? stage ? 1.15 : 1.25 : 2) : low ? Math.min(devicePixelRatio, .85) : fast ? Math.min(devicePixelRatio, 1.1) : Math.min(devicePixelRatio, 2);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(70, 1, .05, !world && TDM.shown === 3 ? 420 : 260); scene.fog = new T.Fog('#d9dcdc', 40, 210); scene.add(camera); if (!cpp && !stage) Surfaces.sky(renderer, scene); if (Quality.low && !cpp && !world && TDM.shown === 3) { camera.far = 125; camera.updateProjectionMatrix(); scene.fog.near = 34; scene.fog.far = 112; scene.children.find(o => o.renderOrder === -1).scale.multiplyScalar(.5); }
  scene.add(new T.HemisphereLight('#dfe9ff', '#8a7862', .12));
  const sun = new T.DirectionalLight('#ffe2bd', 4.3); sun.position.set(-26, 38, 22); sun.castShadow = true; sun.shadow.mapSize.setScalar(fast ? 1024 : phone ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 34, bottom: -34, near: 5, far: 110 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 2.5; scene.add(sun);

  /* ---- textures ---- */
  let seed = 7; const rnd = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
  const texture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const grain = (x, w, h, n, a) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * a})`; const s = 1 + rnd() * 3; x.fillRect(rnd() * w, rnd() * h, s, s); } };
  const stain = (x, w, h, n, col) => { for (let i = 0; i < n; i++) { const r = 10 + rnd() * w * .16, a = rnd() * w, b = rnd() * h, g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, col); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2); } };
  /* ---- building blocks ---- */
  const lin = c => new T.Color(c), { piece, chamfer, merge, tube, B, dk, md, lt, tan, wd, od, ring, rail, slots, bolts, guard, pipe, sight, barrel, mag, GUN, GRIP, UNDER, holdAt, MUZZLE } = GunKit();
  // A box whose texture keeps its real-world size, darker near the ground.
  const block = (b, y0, y1, col, size, fit, tall) => {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, h = y1 - y0, g = piece(new T.BoxGeometry(w, h, d), col, (b.x0 + b.x1) / 2, (y0 + y1) / 2, (b.z0 + b.z1) / 2), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color;
    for (let i = 0; i < p.count; i++) {
      const sideX = Math.abs(n.getX(i)) > .5, top = Math.abs(n.getY(i)) > .5, len = sideX ? d : w;
      if (!fit) u.setXY(i, top ? p.getX(i) / size : u.getX(i) * Math.max(1, Math.round(len / size)), top ? p.getZ(i) / size : tall ? p.getY(i) / tall : u.getY(i) * Math.max(1, Math.round(h / size)));
      const shade = top ? 1 : p.getY(i) < y0 + .01 ? (y0 ? .8 : .58) : 1; c.setXYZ(i, c.getX(i) * shade, c.getY(i) * shade, c.getZ(i) * shade);
    } return g;
  };
    const paint = cpp ? new T.MeshBasicMaterial() : Surfaces.mat('worn', { bump: .6 }), metal = cpp ? paint : Surfaces.mat('worn', { metalness: .55, roughness: .85, bump: .5, envMapIntensity: .9 });
  const put = (geo, mat, cast = true) => { const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; };

  const unit = new T.BoxGeometry(1, 1, 1), sized = {};
  // a plain box whose surface keeps its real-world scale
  const rect = (w, h, d) => sized[[w, h, d]] ||= (() => { const g = new T.BoxGeometry(w, h, d), n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < u.count; i++) { const sx = Math.abs(n.getX(i)) > .5, sy = Math.abs(n.getY(i)) > .5; u.setXY(i, u.getX(i) * (sx ? d : w) / 1.7 + w, u.getY(i) * (sy ? d : h) / 1.7 + h); } return g; })();
  const kit = { T, V, scene, sun, renderer, piece, merge, block, put, paint, metal, texture, rnd, unit, rect, chamfer }, village = !world && TDM.shown > 1; if (cpp); else if (world) world(kit); else if (village) Land.village(kit); else {
  /* ---- the yard ---- */
  const town = TDM.shown === 1, lists = { house: [], box: [], crate: [], wall: [], bits: [], drum: [] }, TINT = ['#a8402e', '#2c5f92', '#b9762a', '#3a7463', '#8a929a', '#7e3340'];
  const bar = (x, y, z, w, h, d, col, list = lists.bits) => list.push(piece(rect(w, h, d), col, x, y, z));
  for (const b of TDM.BOXES) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0;
    if (b.k === 'box') for (let y = 0, i = 0; y < b.y1 - .1; y += 2.6, i++) {
      const col = TINT[((b.c || 0) + i * 2) % 6]; lists.box.push(block(b, y, y + 2.58, col, 2.6)); const long = w > d;
      for (const sx of [b.x0, b.x1]) for (const sz of [b.z0, b.z1]) bar(sx, y + 1.29, sz, .14, 2.6, .14, col);
      for (const s of [-1, 1]) for (const o of [-.75, -.3, .3, .75]) long ? bar(cx + s * (w / 2 + .03), y + 1.3, cz + o, .05, 2.3, .05, '#d9d5cc') : bar(cx + o, y + 1.3, cz + s * (d / 2 + .03), .05, 2.3, .05, '#d9d5cc');
    }
    else if (b.k === 'house') {
      const tint = ['#e8cfa4', '#d9b08c', '#cfd3c4', '#e3c0a8', '#c9d0d6'][(b.c || 0) % 5], shut = ['#3f6f8a', '#7a4a2c', '#4f7a55'][(b.c || 0) % 3], H = b.y1; lists.house.push(block(b, 0, H, tint, 3.6)); bar(cx, H + .12, cz, w + .3, .24, d + .3, '#b59a78'); bar(cx, .25, cz, w + .08, .5, d + .08, '#8f7a63');
      for (const [px, pz, nx, nz, len] of [[cx, b.z0, 0, -1, w], [cx, b.z1, 0, 1, w], [b.x0, cz, -1, 0, d], [b.x1, cz, 1, 0, d]]) { const n = Math.max(1, Math.floor(len / 2.3)), at = (o, y, ww, hh, dd, c, out) => bar(px + nx * out + (nx ? 0 : o), y, pz + nz * out + (nx ? o : 0), nx ? dd : ww, hh, nx ? ww : dd, c);
        for (let f = 0; f * 2.5 + 1.9 < H - .6; f++) for (let i = 0; i < n; i++) { const o = (i + .5) * len / n - len / 2, y = f * 2.5 + 1.75; if (!f && i === (b.c || 0) % n) { at(o, 1.05, 1.15, 2.1, .08, '#4a3324', .02); at(o, 2.14, 1.4, .14, .16, '#b59a78', .04); at(o + .4, 1.05, .06, .06, .1, '#d8b04a', .05); if ((b.c || 0) % 2) lists.bits.push(piece(rect(nx ? 1 : 1.9, .05, nx ? 1.9 : 1), ['#b8402c', '#2c5f92'][(b.c >> 1) % 2], px + nx * .5 + (nx ? 0 : o), 2.45, pz + nz * .5 + (nx ? o : 0), nz * .28, 0, -nx * .28)); } else { at(o, y, .95, 1.15, .06, '#b59a78', .02); at(o, y, .78, .98, .08, '#27323a', .02); at(o, y, .05, .98, .1, '#b59a78', .02); for (const e of [-1, 1]) at(o + e * .68, y, .4, 1.1, .06, shut, .04); } } }
      const tx = cx + w * .22, tz = cz - d * .2; lists.drum.push(piece(new T.CylinderGeometry(.7, .75, 1.3, 20), '#3f4a55', tx, H + .95, tz), piece(new T.CylinderGeometry(.2, .7, .25, 20), '#4d5a66', tx, H + 1.72, tz)); bar(cx - w * .3, H + 1.1, cz + d * .25, .05, 2, .05, '#777'); bar(cx - w * .3, H + 1.9, cz + d * .25, .8, .04, .04, '#777');
    }
    else if (b.k === 'deck' || b.k === 'step') { lists.wall.push(block(b, 0, b.y1, '#e9dcc6', 1.5)); if (b.k === 'deck') bar(cx, b.y1 - .05, cz, w + .1, .1, d + .1, '#a88c68'); }
    else if (b.k === 'crate') for (let y = 0; y < b.y1 - .1; y += 1.15) lists.crate.push(block(b, y, y + 1.14, '#ffffff', 1, true));
    else if (b.k === 'drum') { const col = ['#2f6fae', '#b8402c', '#c9a227'][(b.c || 0) % 3]; lists.drum.push(piece(new T.CylinderGeometry(.35, .35, 1, 20), col, cx, .5, cz), piece(new T.CylinderGeometry(.3, .3, .02, 20), '#3a3a3a', cx, .99, cz)); for (const y of [.03, .34, .67, .97]) lists.drum.push(piece(new T.TorusGeometry(.35, .022, 6, 20), col, cx, y, cz, Math.PI / 2)); }
    else { lists.wall.push(block(b, 0, b.y1, '#ffffff', b.k === 'low' ? 1.1 : b.y1, false, b.y1)); if (b.k === 'low') { const long = w > d, n = 6; for (let i = 0; i < n; i++) if (i % 2 === 0) long ? bar(b.x0 + (i + .5) * w / n, b.y1 - .12, cz, w / n, .2, d + .02, '#d99a1c') : bar(cx, b.y1 - .12, b.z0 + (i + .5) * d / n, w + .02, .2, d / n, '#d99a1c'); } }
  }
  if (!town) { for (let x = -30; x <= 30; x += 6) for (const s of [-1, 1]) bar(x, 2.6, s * 20.02, .5, 5.4, .3, '#8d8478');
  for (let z = -18; z <= 18; z += 6) for (const s of [-1, 1]) bar(s * 30.02, 2.6, z, .3, 5.4, .5, '#8d8478');
  for (const [x, z] of [[-29.5, -19.5], [29.5, 19.5], [-29.5, 19.5], [29.5, -19.5], [0, 20.4], [0, -20.4]]) { bar(x, 5.5, z, .22, 11, .22, '#5c5750'); bar(x, 11, z, 2.2, .5, .5, '#4a463f'); for (const o of [-.7, 0, .7]) bar(x + o, 10.95, z - Math.sign(z) * .28, .5, .36, .06, '#fff3cf'); }
  for (const s of [-1, 1]) { const x = s * 17, z = s * 34, c = '#d9822b'; for (const o of [-9, 9]) for (const q of [-3, 3]) bar(x + o, 11, z + q, 1, 22, 1, c); bar(x, 22, z, 34, 1.6, 1.4, c); bar(x, 19, z, 3, 2.4, 3, '#4c4f55'); bar(x, 13, z, .12, 12, .12, '#333'); bar(x, 6.5, z, 6, 2.6, 2.5, TINT[s + 1]); for (const q of [-3, 3]) bar(x, 14, z + q, 18, .8, .6, c); } }
  else { for (let x = -30; x <= 30; x += 5) for (const s of [-1, 1]) bar(x, 5.1, s * 20.1, 1.6, .5, .6, '#b59a78'); for (const [x, z, a] of [[-6, 0, 1], [9, 5, 0], [-9, -6, 0]]) for (let i = 0; i < 14; i++) { const u = i / 13, y = 4.9 - Math.sin(u * Math.PI) * .7, o = (u - .5) * 11; bar(x + (a ? 0 : o), y, z + (a ? o : 0), a ? .03 : .34, .34, a ? .34 : .03, ['#c8452f', '#e0a92e', '#2f7f6d', '#e9e2d2'][i % 4]); } }
  if (lists.house.length) put(merge(lists.house), Surfaces.mat('stucco', { paint: true })); if (lists.box.length) put(merge(lists.box), Surfaces.mat('steel', { paint: true, metalness: .12, envMapIntensity: .7 })); put(merge(lists.crate), Surfaces.mat('crate')); put(merge(lists.wall), Surfaces.mat('concrete')); put(merge(lists.bits), paint); put(merge(lists.drum), metal);
  Land.dress(kit, town);
  const marks = []; const mark = (x, z, w, d, c) => marks.push(piece(unit, c, x, .006, z, 0, 0, 0, w, .004, d));
  if (!town) for (const s of [-1, 1]) { const c = s < 0 ? '#3f7fc4' : '#d9782b'; mark(s * 25.9, 0, .16, 38, c); for (let z = -18; z <= 18; z += 2) mark(s * 28, z, 2.2, .1, c); } if (!town) for (let x = -20; x <= 20; x += 2.4) { mark(x, 10.6, 1.3, .12, '#d9b23a'); mark(-x, -10.6, 1.3, .12, '#d9b23a'); }
  if (marks.length) put(merge(marks), paint, false);
  }
  if (!world && !cpp && !village) { const far = []; for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283 + rnd() * .1, r = 85 + rnd() * 45, h = 8 + rnd() * 26, w = 9 + rnd() * 12, d = 9 + rnd() * 9, X = Math.cos(a) * r, Z = Math.sin(a) * r; far.push(piece(rect(d, h, w), ['#9c958c', '#a89f93', '#8b8a88'][i % 3], X, h / 2, Z, 0, -a)); for (let f = 1; f < h / 3.2; f++) far.push(piece(unit, '#4f5a63', X - Math.cos(a) * d * .5, f * 3.2, Z - Math.sin(a) * d * .5, 0, -a, 0, .12, 1.5, w * .86)); } put(merge(far), paint, false); }
  if (!world && !cpp) Land.slice(scene, 34); renderer.shadowMap.needsUpdate = true;

  /* ---- weapons: -z is the muzzle ---- */

  /* ---- soldiers ---- */
  const UP = V(0, 1, 0), dirv = V(0, 0, 0), TINT2 = ['#9dbcf0', '#f0b684'];
  const blob = texture(64, 64, x => { const g = x.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  const flashMap = texture(128, 128, x => { x.translate(64, 64); const g = x.createRadialGradient(0, 0, 2, 0, 0, 60); g.addColorStop(0, '#fff'); g.addColorStop(.25, 'rgba(255,220,120,.95)'); g.addColorStop(1, 'rgba(255,120,20,0)'); x.fillStyle = g; x.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, r = i % 2 ? 20 : 60; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); });
  // Weapons in other people's hands: only the larger faces, which is all one can see from there
  const THIN = GUN.map(g => { const P = g.attributes.position, n = P.count / 3, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), size = Array.from({ length: n }, (_, i) => { a.fromBufferAttribute(P, i * 3); b.fromBufferAttribute(P, i * 3 + 1).sub(a); c.fromBufferAttribute(P, i * 3 + 2).sub(a); return [b.cross(c).length(), i]; }).sort((p, q) => q[0] - p[0]), all = size.reduce((s, q) => s + q[0], 0), list = []; let s = 0; for (const [k, i] of size) { if (s > all * .95) break; s += k; list.push(i * 3, i * 3 + 1, i * 3 + 2); } const h = new T.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(list); return h; });
  const men = new Map();
  const tag = (name, team) => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.font = '700 34px "Chakra Petch","Baloo Da 2",sans-serif'; x.textAlign = 'center'; x.lineWidth = 7; x.lineJoin = 'round'; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(name, 128, 38); x.fillStyle = team ? '#ffb266' : '#8cc6ff'; x.fillText(name, 128, 38); x.beginPath(); x.moveTo(118, 50); x.lineTo(138, 50); x.lineTo(128, 62); x.fill(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false, toneMapped: false })); s.scale.set(.2, .05, 1); s.material.sizeAttenuation = false; s.renderOrder = 5; return s; };
  const soldier = (id, team, who) => {
    const root = new T.Group(), fig = People.make(People.CAST.soldiers[who].id, TINT2[team]), m = { gun: new T.Mesh(GUN[0], metal), flash: new T.Sprite(new T.SpriteMaterial({ map: flashMap, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false })) }; m.flash.visible = false;
    root.add(fig.root, m.gun, m.flash); fig.curl('R', [.5, .95, 1, 1], .5); fig.curl('L', [.74, .78, .82, .86], .2); const shade = new T.Mesh(new T.PlaneGeometry(1.15, 1.15), new T.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false })); shade.rotation.x = -Math.PI / 2; scene.add(root, shade);
    return { root, fig, m, shade, team, who, phase: rnd(), low: 0, fall: 0, flash: 0, kick: 0, load: 0, go: 0, turn: 0, air: 0, lx: 0, lz: 0, vx: 0, vz: 0, side: rnd() < .5 ? -1 : 1, muzzle: V(0, 0, 0), tag: null, name: '' };
  };
  const E = new T.Euler(), dq = (x, y, z) => new T.Quaternion().setFromEuler(E.set(x, y, z, 'YXZ')), ONE = new T.Quaternion();
  const clamp = (v, l) => Math.max(-l, Math.min(l, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), soft = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, TAU = Math.PI * 2;
  // s: { id, team, who, x, y, z, yaw, pitch, gun, alive, crouch, prone, run, ads, ground, loading, name, friend, hide }
  const pose = (s, dt) => {
    let q = men.get(s.id); if (q && (q.team !== s.team || q.who !== s.who)) { drop(q); q = null; } if (!q) { q = soldier(s.id, s.team, s.who); q.lx = s.x; q.lz = s.z; Object.assign(q, { ly: s.y, foot: s.yaw, from: s.yaw, lyaw: s.yaw, step: 0, flat: 0, ready: 1, run: 0, hot: 0, dip: 0, land: 0, vy: 0, sx: 0, sz: 0, spin: 0, ouch: 0, toss: 0, lt: 0, was: true, back: 1 }); men.set(s.id, q); } q.seen = true;
    const { m, root, fig } = q, B = fig.B, dx = s.x - q.lx, dz = s.z - q.lz, jump = Math.hypot(dx, dz) > 2, ease = (k, to, v) => q[k] += (to - q[k]) * Math.min(1, dt * v), T0 = performance.now() / 1000; q.lx = s.x; q.lz = s.z;
    if (dt > 0 && !jump) { const k = Math.min(1, dt * 12); q.vx += (dx / dt - q.vx) * k; q.vz += (dz / dt - q.vz) * k; if (!s.ground) q.vy = (s.y - q.ly) / dt; ease('spin', wrap(s.yaw - q.lyaw) / dt, 7); } else if (jump) { q.vx = q.vz = q.spin = 0; q.foot = s.yaw; }
    q.ly = s.y; q.lyaw = s.yaw; if (s.ground && !q.was) q.land = clamp(-q.vy / 6.5, 1); q.was = s.ground; q.land = Math.max(0, q.land - dt * 3.2); ease('dip', q.land, 20);
    if (s.alive && q.fall) { q.fall = 0; q.lay = null; } if (!s.alive) { if (!q.fall) q.back = rnd() < .6 ? 1 : -1; q.fall = Math.min(3.4, q.fall + dt); } root.visible = !s.hide && q.fall < 3.2 && !(low && Math.hypot(s.x - camera.position.x, s.z - camera.position.z) > 115); q.shade.visible = root.visible && s.ground; q.shade.position.set(s.x, s.y + .012, s.z);
    if (s.friend && s.name !== q.name) { if (q.tag) scene.remove(q.tag); q.tag = tag(s.name, s.team); q.name = s.name; scene.add(q.tag); } if (q.tag) { q.tag.visible = !!s.friend && s.alive; q.tag.position.set(s.x, s.y + (s.prone ? .85 : s.crouch ? 1.6 : 2.12), s.z); }
    if (!root.visible) return;
    q.hot -= dt; q.ouch = Math.max(0, q.ouch - dt * 5); q.toss = Math.max(0, q.toss - dt / .6); q.lt = s.loading ? q.lt + dt : 0; q.kick = Math.max(0, q.kick - dt * 9);
    ease('low', s.crouch ? 1 : 0, 9); ease('flat', s.prone ? 1 : 0, 6); ease('load', s.loading ? 1 : 0, 9); ease('air', s.ground || !s.alive ? 0 : 1, 10); ease('run', s.run ? 1 : 0, 7); q.skid = (q.skid || 0) + ((s.slide ? 1 : 0) - (q.skid || 0)) * Math.min(1, dt * 12);
    const hot = s.ads || q.hot > 0 || s.loading || s.prone || !s.alive; ease('ready', hot ? 1 : 0, hot ? 15 : 4.5);
    // out of a fight the whole body turns to where it runs; a shot or the sights bring it back to the aim
    { const v = Math.hypot(q.vx, q.vz), want = !hot && s.ground && !s.slide && !s.chute && v > .9 ? wrap(Math.atan2(-q.vx, -q.vz) - s.yaw) : 0; q.free = wrap((q.free || 0) + wrap(want - (q.free || 0)) * Math.min(1, dt * (hot ? 20 : v > .9 ? 9 : 5))); if (Math.abs(q.free) > .01) s = { ...s, yaw: s.yaw + q.free, pitch: s.pitch * Math.max(0, Math.cos(q.free)) }; }
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), lx = cy * q.vx - sy * q.vz, lz = sy * q.vx + cy * q.vz, sp = Math.hypot(lx, lz), F = soft(q.flat), up = 1 - F; ease('go', s.alive && !s.slide ? Math.min(1, sp / 1.6) : 0, 10); ease('sx', lx, 4); ease('sz', lz, 4);
    let to = sp > .4 ? Math.atan2(-lx, -lz) : 0, back = false; if (Math.abs(to) > 1.75) { back = true; to -= Math.sign(to) * Math.PI; } ease('turn', clamp(to, 1.05), 9);   // hips follow the feet
    // standing still, the feet stay planted while the body turns, then step round to catch up
    let off = wrap(s.yaw - q.foot); if (q.go > .35 || !s.ground || F > .3) { q.foot += off * Math.min(1, dt * 12); q.step = 0; } else if (q.step > 0) { q.step = Math.max(0, q.step - dt * 2.9); q.foot = s.yaw - wrap(s.yaw - q.from) * (1 - soft(1 - q.step)); } else if (Math.abs(off) > .62) { q.step = 1; q.from = q.foot; } off = wrap(s.yaw - q.foot); if (Math.abs(off) > 1.25) { off = clamp(off, 1.25); q.foot = s.yaw - off; if (q.step) q.from = q.foot; }
    const run = Math.max(0, Math.min(1, (sp - 1.9) / 2)), fast = q.run * Math.max(0, Math.min(1, (sp - 4) / 1.5)), stride = F > .5 ? 1 : 1.5 + run * .86 + fast * 1.14, go = q.go * up; q.phase += dt * sp / stride * (back ? -1 : 1); const ph = q.phase * TAU, still = 1 - q.go;
    fig.sample('idle', T0 / 2.733 + s.who * .27); if (go > .01) { fig.sample('walk', q.phase, go); if (run > .01) fig.sample('run', q.phase, run * go); if (fast > .01) fig.sample('sprint', q.phase, fast * go); }
    const f = q.fall, buckle = f ? soft(f / .36) : 0, down = f ? soft((f - .16) / .62) ** 1.3 : 0, B1 = q.back;
    const hip = B[''], drop1 = q.low * .4 * up + .035 * up + q.dip * .24 + Math.sin(q.flat * Math.PI) * .3 + buckle * (.42 - down * .32), turn = dq(0, (q.turn * q.go - off * still) * up, 0), half = dq(0, (q.turn * q.go - off * .6 * still) * up, 0); hip.lq.premultiply(hip.parent.q).premultiply(half).premultiply(hip.parent.q.clone().invert()); fig.all();
    const feet = {}; for (const k of ['L', 'R']) feet[k] = { p: B[k + ' Foot'].p.clone(), q: B[k + ' Foot'].q.clone() };
    hip.p.y -= drop1 - q.air * .06; const pel = B.Pelvis; fig.fk(pel); const wob = pel.q.clone().multiply(pel.rq.clone().invert());
    // lean into starts, stops and turns; lie down along the ground; fall over
    root.position.set(s.x + sy * 1.4 * F, s.y + .15 * F, s.z + cy * 1.4 * F); root.rotation.set(q.skid * .42 + clamp((lz - q.sz) * .028, .13) * up - F * Math.PI / 2, s.yaw, clamp(-(lx - q.sx) * .03 + q.spin * sp * .006, .16) * up, 'YXZ');
    if (down) { root.rotation.x += (B1 > 0 ? 1.52 : -1.5) * down * up; root.rotation.z += down * .22 * q.side * up; root.position.y += down * (B1 > 0 ? .13 : .16) * up; }
    const flatQ = dq(F * Math.PI / 2, 0, 0), breath = Math.sin(T0 * 1.9 + s.who) * .012 * still, R = s.fists ? 1 : q.ready, slack = 1 - R, hit = q.ouch * q.ouch, cast = q.toss ? Math.sin(Math.min(1, (1 - q.toss) * 1.25) * Math.PI) : 0, wind = q.toss ? soft((1 - q.toss) / .55) : 0;
    const lean = (-.12 - q.low * .24 - q.go * run * .1 - fast * .3 + s.pitch * .5 * R - q.dip * .28) * up + F * (.3 + s.pitch * .25) + breath + hit * .16 - buckle * (1 - down) * .5, dizzy = s.stun ? T0 * 1000 / 170 : 0, sway = Math.sin(ph) * go * (.05 + run * .06 + fast * .1);
    const chest = s.fists ? dq(lean * .8 - (s.stun ? .22 : 0), Math.sin((s.punch || 0) * Math.PI) * .5 + sway, dizzy ? Math.sin(dizzy) * .1 : 0) : dq(lean, (-.42 * R - .12 * slack) * up - .1 * F + sway + q.load * .1 + hit * .3 * q.side + cast * .55 - wind * .35, (s.ads ? -.03 : 0) + Math.cos(ph) * go * .025);
    const head = dq((s.pitch * .85 - .05) * up + F * (1.12 + s.pitch * .6) + hit * .22 + down * .25 * B1 - buckle * .3 * (1 - down) - (dizzy ? .3 - Math.cos(dizzy) * .14 : 0), (s.ads ? -.04 : 0) + down * .5 * q.side, dizzy ? Math.sin(dizzy) * .3 : s.ads ? -.16 : -.03);
    ['Spine', 'Spine1', 'Spine2'].forEach((n, i) => fig.setD(B[n], wob.clone().slerp(chest, (i + 1) / 3))); fig.setD(B.Neck, chest.clone().slerp(head, .55)); fig.setD(B.Head, head);
    for (const k of ['L', 'R']) { fig.setD(B[k + ' Clavicle'], chest.clone().multiply(dq(0, k === 'L' ? -.16 : .05, (k === 'R' ? .06 : -.02) + (k === 'R' ? -1 : 1) * breath * 2))); fig.fk(B[k + ' UpperArm']); }
    if (m.gun.visible = !s.fists) {
      const sh = B['R UpperArm'].p, pistol = s.gun === 4, bounce = Math.sin(ph * 2) * go * (.012 + run * .014 + fast * .02) * (s.ads ? .3 : 1), tilt = Math.sin(ph) * go * (.03 + fast * .13) * slack;
      // ready: shouldered and pointing where you look. slack: carried low. sprinting: held across the chest.
      const aim = flatQ.clone().multiply(dq(s.pitch * R * (1 - F * .3) + slack * (fast * .5 - (1 - fast) * (pistol ? .9 : .5)) - q.load * .28 + q.kick * .02 + breath, slack * (pistol ? .1 : .5 + fast * .62) + q.load * .3 + tilt, q.load * .35 + slack * fast * .25)), hold = V(pistol ? -.13 : -.055, s.ads ? .085 : .045, pistol ? -.46 : -.285 + q.kick * .045).applyQuaternion(aim), low = pistol ? V(-.14, -.3, -.3) : V(-.05 - fast * .04, -.2 + fast * .02, -.26); hold.lerp(low, slack); hold.y += bounce; hold.x += tilt * .25;
      { const g1 = (fast || Math.hypot(s.x - camera.position.x, s.z - camera.position.z) > 7 ? THIN : GUN)[s.gun]; if (m.gun.geometry !== g1) m.gun.geometry = g1; } m.gun.position.copy(sh).add(hold); m.gun.quaternion.copy(aim); m.gun.updateMatrix();
      const inGun = (x, y, z) => V(x, y, z).applyMatrix4(m.gun.matrix), way = (x, y, z) => V(x, y, z).normalize().applyQuaternion(aim), pole = (x, y, z) => V(x, y, z).applyQuaternion(flatQ);
      const [rf, rt, lf, lt, rp, lp] = holdAt(s.gun, way, inGun);
      let rh = rp, lh = lp;
      if (q.load > .02) {                                    // reload: old magazine out, a new one from the belt, back to the grip
        const t = q.lt / (TDM.GUNS[s.gun]?.load || 2), mag = inGun(-.02, -.17, pistol ? .06 : -.07).addScaledVector(lf, -.05), belt = B.Pelvis.p.clone().add(pole(-.24, .06, -.16)), at = (a, b, k) => a.clone().lerp(b, soft(k)); lh = t < .2 ? at(lh, mag, t / .2) : t < .45 ? at(mag, belt, (t - .2) / .2) : t < .72 ? at(belt, mag, (t - .45) / .24) : at(mag, lh, (t - .76) / .2);
      }
      if (q.toss) rh.lerp(sh.clone().add(pole(.12 - wind * .3, .5 - Math.max(0, wind - .55) * .9, .28 - wind * .85)), Math.min(1, cast * 1.7));
      if (down) { const w = Math.min(1, down * 1.6), z = B1 > 0 ? .12 : -.12; rh.lerp(V(.62, 1.22, z), w); lh.lerp(V(-.55, 1.48, z), w); }
      fig.reach(fig.seg.arm.R, rh, pole(.42 + F * .3, -1, .2)); fig.hand('R', rf, rt); fig.reach(fig.seg.arm.L, lh, pole(-.55, -1, -.05)); fig.hand('L', lf, lt);
      if (down > .06) {                                      // the weapon drops beside the body
        root.updateMatrixWorld(); const inv = root.quaternion.clone().invert(); if (!q.lay) q.lay = { p: m.gun.position.clone().applyMatrix4(root.matrixWorld), q: root.quaternion.clone().multiply(aim), v: 0, r: dq(0, s.yaw + .7 * q.side, Math.PI / 2) };
        const l = q.lay; l.v += 11 * dt; l.p.y = Math.max(s.y + .035, l.p.y - l.v * dt); l.q.slerp(l.r, Math.min(1, dt * 9)); m.gun.position.copy(root.worldToLocal(l.p.clone())); m.gun.quaternion.copy(inv.multiply(l.q)); m.gun.updateMatrix();
      }
      q.muzzle.set(0, .035, MUZZLE[s.gun]).applyMatrix4(m.gun.matrix);
    } else {                                               // bare hands: arms swing from the running clip, fists come up to punch
      const P = s.punch || 0, out = P ? Math.sin(Math.min(1, P * 1.25) * Math.PI) : 0, up = Math.min(1, out * 2.2); for (const k of ['L', 'R']) for (const n of ['UpperArm', 'Forearm', 'Hand']) fig.fk(B[`${k} ${n}`]);
      if (up > .02) { const a = V(.24 - out * .16, 1.12 + out * .24, -.24 - out * .5), b = V(-.2, 1.22, -.3), h = B['R Hand'].p.clone().lerp(a.setY(a.y - drop1 * .3), up), l = B['L Hand'].p.clone().lerp(b, up); fig.reach(fig.seg.arm.R, h, V(.8, -1, .3)); fig.hand('R', V(-.1, .05, -1).normalize(), V(-.35, .93, .1).normalize()); fig.reach(fig.seg.arm.L, l, V(-.8, -1, .2)); fig.hand('L', V(.25, .75, -.6).normalize(), V(.7, .4, .5).normalize()); }
    }
    const planted = dq(0, -off * up, 0), tuck = q.air * (q.vy > 0 ? 1 : .55);
    for (const k of ['L', 'R']) {
      const L = k === 'L', sd = L ? -1 : 1, kneel = q.low * up, foot = B[k + ' Foot'], rest = V(sd * (.13 + kneel * .03), feet[k].p.y, L ? -.17 - kneel * .16 : .13 + kneel * .22).applyQuaternion(planted), p = feet[k].p.clone().lerp(rest, still);
      const lift = q.step ? Math.max(0, Math.sin((L ? 1 - q.step : .5 - q.step) * TAU)) * (L ? q.step > .5 : q.step < .5) : 0; p.y += lift * .13 * still; if (kneel > .3 && !L) p.y += .05 * kneel * still; p.y += tuck * (L ? .34 : .16); p.z += q.air * (L ? -.14 : .24);
      const pole = V(sd * (.18 + kneel * .22 + buckle * .3), .15, -1).applyQuaternion(turn), flatFoot = dq(kneel * (L ? 0 : .75) * still, sd * -.18 - off * up, 0).multiply(foot.rq), fq = feet[k].q.clone().slerp(flatFoot, still);
      if (q.skid > .01) { p.lerp(V(sd * .13, L ? .16 : .12, L ? -.72 : -.3), q.skid); pole.lerp(V(sd * .3, 1, -.4), q.skid); fq.slerp(dq(.75, sd * -.2, 0).multiply(foot.rq), q.skid); }
      if (F > .01) { const c = Math.max(0, Math.sin(ph + (L ? 0 : Math.PI))) * q.go; p.lerp(V(sd * (.17 + c * .26), .1 + c * .42, .03), F); pole.lerp(V(sd * (.35 + c * 1.6), 0, -1 + c * .8), F); fq.slerp(dq(-1.25, sd * -.5, 0).multiply(foot.rq), F); }
      if (down) { const lie = V(sd * .2, .1 + (L ? .2 : .02), B1 > 0 ? .02 : 0); p.lerp(lie, down * up); pole.lerp(V(sd * .8, 0, -.7), down); fq.slerp(dq(B1 > 0 ? -.5 : -1.1, sd * -.6, 0).multiply(foot.rq), down * up); }
      fig.fk(B[k + ' Thigh']); fig.reach(fig.seg.leg[k], p, pole); fig.setQ(foot, fq); fig.fk(B[k + ' Toe0']);
    }
    fig.write(); q.flash -= dt; m.flash.visible = q.flash > 0; if (m.flash.visible) m.flash.position.copy(q.muzzle); root.updateMatrixWorld(); q.muzzle.applyMatrix4(root.matrixWorld);
  };
  const drop = q => { q.fig.dispose(); scene.remove(q.root, q.shade); if (q.tag) scene.remove(q.tag); };

  /* ---- effects ---- */
  const live = [], add = new T.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }), beam = new T.CylinderGeometry(.012, .012, 1, 5, 1, true).rotateX(Math.PI / 2);
  const trail = Array.from({ length: 48 }, () => { const m = new T.Mesh(beam, add); m.visible = false; scene.add(m); return m; }); let ti = 0;
  const N = 260, pp = new Float32Array(N * 3).fill(-50), pc = new Float32Array(N * 3), pv = Array.from({ length: N }, () => ({ v: V(0, 0, 0), t: 0 })), pg = new T.BufferGeometry(); let pi = 0;
  pg.setAttribute('position', new T.BufferAttribute(pp, 3)); pg.setAttribute('color', new T.BufferAttribute(pc, 3)); const dots = new T.Points(pg, new T.PointsMaterial({ size: .07, vertexColors: true, transparent: true, map: blob, alphaTest: .02 })); dots.material.map = texture(32, 32, x => { x.fillStyle = '#fff'; x.beginPath(); x.arc(16, 16, 14, 0, 7); x.fill(); }); dots.frustumCulled = false; scene.add(dots);
  const plain = {}, spray = (at, n, col, power, up = 1) => { if (cpp) { const c = plain[col] ||= new T.Color().setStyle(col, T.LinearSRGBColorSpace); Engine.spray(at, n, c, power, up); return; } if (stage) { stage.spray(at, n, plain[col] ||= new T.Color().setStyle(col, T.LinearSRGBColorSpace), power, up); return; } const c = lin(col); for (let i = 0; i < n; i++) { const k = pi = (pi + 1) % N; at.toArray(pp, k * 3); c.toArray(pc, k * 3); pv[k].t = .25 + Math.random() * .35; pv[k].v.set((Math.random() - .5) * power, Math.random() * power * up, (Math.random() - .5) * power); } };
  const holeMap = texture(32, 32, x => { const g = x.createRadialGradient(16, 16, 1, 16, 16, 15); g.addColorStop(0, 'rgba(10,8,6,.95)'); g.addColorStop(.4, 'rgba(20,16,12,.8)'); g.addColorStop(1, 'rgba(30,24,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); }), holeMat = new T.MeshBasicMaterial({ map: holeMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const holes = Array.from({ length: 60 }, () => { const m = new T.Mesh(new T.PlaneGeometry(.13, .13), holeMat); m.visible = false; scene.add(m); return m; }); let hi = 0;
  const face = p => { for (const b of TDM.BOXES) { if (p.x < b.x0 - .03 || p.x > b.x1 + .03 || p.y > b.y1 + .03 || p.z < b.z0 - .03 || p.z > b.z1 + .03) continue; for (const [v, n] of [[p.x - b.x0, [-1, 0, 0]], [p.x - b.x1, [1, 0, 0]], [p.y - b.y1, [0, 1, 0]], [p.z - b.z0, [0, 0, -1]], [p.z - b.z1, [0, 0, 1]]]) if (Math.abs(v) < .03) return V(...n); } return p.y < .04 ? V(0, 1, 0) : null; };
  const fire = (id, gun, ends, fast) => {
    const q = men.get(id); if (!q) return; q.kick = 1; q.flash = .045; q.hot = 1.3; q.m.flash.material.rotation = Math.random() * 6; q.m.flash.scale.setScalar(gun === 2 || gun === 3 ? .62 : .4);
    for (let i = 0; i < ends.length; i += 3) { const e = V(ends[i], ends[i + 1], ends[i + 2]), m = trail[ti = (ti + 1) % trail.length], n = face(e), from = q.root.visible ? q.muzzle.clone() : fast || q.muzzle.clone(); if (cpp) { Engine.shot(from, e); if (n) { spray(e.clone().addScaledVector(n, .04), ends.length > 3 ? 2 : 5, '#d9c6a4', 2.2); Engine.hole(e, n); } continue; } m.userData = { a: from, b: e, t: 0, l: from.distanceTo(e) }; m.visible = true; live.includes(m) || live.push(m); if (n) { spray(e.clone().addScaledVector(n, .04), ends.length > 3 ? 2 : 5, '#d9c6a4', 2.2); const h = holes[hi = (hi + 1) % holes.length]; h.position.copy(e).addScaledVector(n, .006); h.quaternion.setFromUnitVectors(V(0, 0, 1), n); h.visible = true; } }
  };
  const fire2 = new T.Sprite(new T.SpriteMaterial({ map: flashMap, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); fire2.visible = false; scene.add(fire2); let bt = 1;
  const blast = (x, y, z) => { if (cpp) Engine.blast(x, y, z); else { fire2.position.set(x, y + .6, z); fire2.visible = true; bt = 0; } const p = V(x, y + .2, z); spray(p, 45, '#5a4c40', 9, 1); spray(p, 30, '#ffb04a', 11, .9); };
  const balls = Array.from({ length: 12 }, () => { const m = new T.Mesh(new T.SphereGeometry(.075, 12, 10), Quality.mat({ color: '#46542f', roughness: .5 })); m.visible = false; scene.add(m); return m; });

  /* ---- first person: my own arms and weapon, drawn over the world ---- */
  const front = new T.Scene(), eyeCam = new T.PerspectiveCamera(56, 1, .012, 12), fsun = new T.DirectionalLight('#ffe2bd', 3.6), SIGHT = [.12, .118, .07, .115, .069], HOLD = [[.112, -.136, -.365], [.112, -.128, -.34], [.112, -.122, -.35], [.12, -.15, -.38], [.09, -.115, -.42]], EYE = 1.6;
  front.environment = scene.environment; front.add(new T.HemisphereLight('#dfe9ff', '#8a7862', low ? 1.7 : .25), fsun, fsun.target, eyeCam); eyeCam.position.set(0, EYE, 0); let my = null, shown1 = null; const muzzle1 = V(0, 0, 0);
  const shells = Array.from({ length: 10 }, () => { const m = new T.Mesh(new T.CylinderGeometry(.005, .005, .02, 8), Quality.mat({ color: '#d8a83a', metalness: .9, roughness: .35 })); m.visible = false; front.add(m); return { m, v: V(0, 0, 0), t: 0 }; }); let si = 0;
  const arms = who => { if (my?.who === who) return my; if (my) { my.fig.dispose(); front.remove(my.root); } const root = new T.Group(), fig = People.make(People.CAST.soldiers[who].id, TINT2[0]), gun = new T.Mesh(GUN[0], metal), flash = new T.Sprite(new T.SpriteMaterial({ map: flashMap, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); flash.visible = false; fig.curl('R', [.5, .95, 1, 1], .5); fig.curl('L', [.74, .78, .82, .86], .2); fig.B.Head.o.scale.setScalar(.001); root.add(fig.root, gun, flash); front.add(root); return my = { who, root, fig, gun, flash, kick: 0, fl: 0, up: 0, k: -1, ph: 0, lagX: 0, lagY: 0, yaw: 0, pitch: 0, go: 0, run: 0, skid: 0, dip: 0, vy: 0, lt: 0, toss: 0, side: 0 }; };
  // s: { who, gun, aim, loading, speed, side, run, ground, vy, yaw, pitch, slide }
  const first = (s, dt) => {
    shown1 = s; if (!s) return; const a = arms(s.who), fig = a.fig, b = fig.B, ease = (k, to, v) => a[k] += (to - a[k]) * Math.min(1, dt * v), T0 = performance.now() / 1000, aim = s.aim, hip = 1 - aim;
    if (a.k !== s.gun) { a.k = s.gun; a.up = 0; a.gun.geometry = GUN[s.gun]; } a.up = Math.min(1, a.up + dt / .32); a.kick = Math.max(0, a.kick - dt * 9); a.fl -= dt; a.toss = Math.max(0, a.toss - dt / .55); a.lt = s.loading ? a.lt + dt : 0;
    ease('lagX', clamp(wrap(s.yaw - a.yaw) / Math.max(dt, .004) * .012, .07), 10); ease('lagY', clamp((s.pitch - a.pitch) / Math.max(dt, .004) * .01, .05), 10); a.yaw = s.yaw; a.pitch = s.pitch; ease('go', s.ground && !s.slide ? Math.min(1, s.speed / 5) : 0, 9); ease('run', s.run ? 1 : 0, 8); ease('skid', s.slide ? 1 : 0, 10); ease('side', clamp(s.side, 1), 7);
    if (s.ground && a.vy < -3) a.dip = Math.min(1, -a.vy / 8); a.vy = s.ground ? 0 : s.vy; ease('dip', 0, 7); a.ph += dt * s.speed * 1.75; const bob = a.go * (hip * .85 + .12), bx = Math.sin(a.ph) * .012 * bob * (1 + a.run), by = -Math.abs(Math.cos(a.ph)) * .013 * bob * (1 + a.run), load = Math.min(1, a.lt * 6) * (s.loading ? 1 : 0), rise = soft(a.up), breath = Math.sin(T0 * 1.7) * .0018, thrown = a.toss ? Math.sin((1 - a.toss) * Math.PI) : 0, run = a.run * hip * (1 - load), pistol = s.gun === 4, h = HOLD[s.gun];
    const at = V(h[0] * hip + bx + a.side * -.006 * hip - run * .03, h[1] * hip - SIGHT[s.gun] * aim + by + breath - run * .035 - (1 - rise) * .24 - a.dip * .05 - load * .015 - a.skid * .02, (h[2] * hip - (pistol ? .4 : .235) * aim) + a.kick * (.034 - aim * .012) + run * .03);
    const tilt = dq(a.kick * (.05 - aim * .035) + a.lagY * hip - (1 - rise) * .8 + run * .12 + load * .22 - a.dip * .06, -a.lagX * hip + run * .62 + load * .18, a.skid * .3 * hip + load * .3 + run * .22 - a.side * .035 * hip + bx * .8);
    fig.sample('idle', T0 / 2.733); fig.all(); const c = b['']; c.p.z += .06; c.p.y += EYE - 1.645; const pel = b.Pelvis; fig.fk(pel); const twist = dq(-.06, -.28 * hip, 0); for (const n of ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head']) fig.setD(b[n], twist);
    for (const k of ['L', 'R']) { fig.setD(b[k + ' Clavicle'], twist.clone().multiply(dq(0, k === 'L' ? -.3 : .12, 0))); fig.fk(b[k + ' UpperArm']); for (const n of ['Thigh', 'Calf', 'Foot', 'Toe0']) fig.fk(b[`${k} ${n}`]); }
    a.gun.position.set(0, EYE, 0).add(at); a.gun.quaternion.copy(tilt); a.gun.updateMatrix(); const inGun = (x, y, z) => V(x, y, z).applyMatrix4(a.gun.matrix), way = (x, y, z) => V(x, y, z).normalize().applyQuaternion(tilt);
    const [rf, rt, lf, lt, rp, lp] = holdAt(s.gun, way, inGun); let rh = rp, lh = lp;
    if (s.loading) { const t = a.lt / (TDM.GUNS[s.gun].load || 2), mag = inGun(-.02, -.17, pistol ? .06 : -.07).addScaledVector(lf, -.05), belt = V(-.22, EYE - .55, -.12), go = (p, q, k) => p.clone().lerp(q, soft(k)); lh = t < .2 ? go(lh, mag, t / .2) : t < .45 ? go(mag, belt, (t - .2) / .2) : t < .72 ? go(belt, mag, (t - .45) / .24) : go(mag, lh, (t - .76) / .2); }
    if (thrown) lh.lerp(V(-.12, EYE + .02 + thrown * .1, -.35 - (1 - a.toss) * .25), Math.min(1, thrown * 1.6));
    fig.reach(fig.seg.arm.R, rh, V(.5, -1, .15)); fig.hand('R', rf, rt); fig.reach(fig.seg.arm.L, lh, V(-.5, -1, 0)); fig.hand('L', lf, lt); fig.write();
    a.flash.visible = a.fl > 0; a.flash.position.copy(inGun(0, .035, MUZZLE[s.gun])); muzzle1.copy(a.flash.position).sub(eyeCam.position).applyQuaternion(camera.quaternion).add(camera.position);
    for (const e of shells) if (e.t > 0) { e.t -= dt; e.v.y -= 6 * dt; e.m.position.addScaledVector(e.v, dt); e.m.rotation.x += dt * 20; e.m.rotation.z += dt * 13; e.m.visible = e.t > 0; }
    // the light keeps its place in the world; standing in shadow darkens the arms
    fsun.position.copy(sun.position).normalize().applyQuaternion(camera.quaternion.clone().invert()).multiplyScalar(5); const d = sun.position.clone().normalize(), p = camera.position, lit = TDM.ray([p.x, p.y, p.z], [d.x, d.y, d.z], 40) >= 39.9 ? 3.6 : .35; fsun.intensity += (lit - fsun.intensity) * Math.min(1, dt * 8);
  };
  const recoil = (gun, aim) => { if (!my) return; my.kick = 1; my.fl = .04; my.flash.scale.setScalar((gun === 2 || gun === 3 ? .5 : .3) * (1 - aim * .45)); my.flash.material.rotation = Math.random() * 6; const e = shells[si = (si + 1) % shells.length]; e.t = .6; e.m.position.copy(my.gun.position).add(V(.03, .04, -.02)); e.v.set(.9 + Math.random() * .5, 1 + Math.random() * .5, .2); e.m.visible = true; };

  /* ---- battle royale: the closing circle and things to pick up ---- */
  let wallz = null; const zone = r => { if (!wallz) { const t = texture(64, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(90,170,255,0)'); g.addColorStop(.7, 'rgba(90,170,255,.35)'); g.addColorStop(1, 'rgba(170,220,255,.95)'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(0, 0, 6, h); }); t.repeat.set(60, 1); wallz = new T.Mesh(new T.CylinderGeometry(1, 1, 16, 96, 1, true), new T.MeshBasicMaterial({ map: t, transparent: true, side: T.DoubleSide, depthWrite: false, fog: false })); wallz.position.y = 8; wallz.renderOrder = 3; scene.add(wallz); } wallz.visible = r < (TDM.shown === 3 && !world ? 125 : 50); wallz.scale.set(r, 1, r); };
  const lying = new Map(), marks = {}, ringG = new T.RingGeometry(.42, .5, 32).rotateX(-Math.PI / 2), glowG = new T.CylinderGeometry(.42, .42, 1.1, 24, 1, true); let kits = null; const things = list => {
    kits ||= { 5: merge([B(0, 0, 0, .34, .42, .14, '#3a5f8f'), B(-.11, .26, 0, .07, .14, .1, '#2c4a72'), B(.11, .26, 0, .07, .14, .1, '#2c4a72'), B(0, .02, -.085, .24, .1, .05, '#24364f'), B(0, -.12, -.085, .24, .1, .05, '#24364f')]), 6: merge([B(0, 0, 0, .4, .26, .2, '#e9e6dd'), B(0, 0, -.105, .17, .05, .01, '#2f9e5b'), B(0, 0, -.105, .05, .17, .01, '#2f9e5b'), B(0, .15, 0, .14, .03, .04, '#555')]) };
    const seen = new Set(list.map(l => l[0])); for (const [id, g] of lying) if (!seen.has(id)) { scene.remove(g); lying.delete(id); } for (const [id, x, z, k] of list) if (!lying.has(id)) { const g = new T.Group(), m = new T.Mesh(kits[k] || GUN[k], k > 4 ? paint : metal), c = k === 5 ? '#4aa3ff' : k === 6 ? '#4fe08a' : '#ffc83d', [dm, gm] = marks[c] ||= [new T.MeshBasicMaterial({ color: c, transparent: true, opacity: .85, depthWrite: false }), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: .13, side: T.DoubleSide, depthWrite: false })], disc = new T.Mesh(ringG, dm), glow = new T.Mesh(glowG, gm); disc.position.y = .03; glow.position.y = .55; m.position.y = .55; if (k < 5) m.scale.setScalar(1.25); g.add(m, disc, glow); g.position.set(x, 0, z); g.userData = m; scene.add(g); lying.set(id, g); }
    const t = performance.now() / 900; for (const g of lying.values()) { g.visible = Math.hypot(g.position.x - camera.position.x, g.position.z - camera.position.z) < 55; g.userData.rotation.y = t + g.position.x; g.userData.position.y = .58 + Math.sin(t * 2 + g.position.z) * .05; }
  };

  /* ---- parachutes for the full map ---- */
  let silk = null; const chutes = new Map(), canopy = (s, dt) => {
    let c = chutes.get(s.id); if (!s.chute) { if (c) { c.out += dt; c.g.position.y += dt * 1.5; c.g.scale.set(1 + c.out * .3, Math.max(.05, 1 - c.out * 1.4), 1 + c.out * .3); if (c.out > .8) { scene.remove(c.g); chutes.delete(s.id); } } return; }
    if (!c) {
      silk ||= (() => {                                      // a square canopy of nine cells with its lines
        const n = 9, L = [], half = 2.9, cols = ['#c8372d', '#f1ead9', '#1f7a4d']; for (let i = 0; i < n; i++) { const g = new T.CylinderGeometry(.36, .36, 2.3, 10, 1, false).rotateX(Math.PI / 2), p = g.attributes.position; for (let v = 0; v < p.count; v++) p.setY(v, p.getY(v) * (.75 - Math.abs(p.getZ(v)) * .22)); g.computeVertexNormals(); const a = (i / (n - 1) - .5) * 1.5; L.push(piece(g, cols[[0, 0, 1, 2, 2, 2, 1, 0, 0][i]], Math.sin(a) * half * 1.28, Math.cos(a) * half - half + 4.6, 0, 0, 0, -a)); }
        for (let i = 0; i < n; i += 2) for (const z of [-.95, .95]) { const a = (i / (n - 1) - .5) * 1.5, A = V(Math.sin(a) * half * 1.28, Math.cos(a) * half - half + 4.45, z), E = V(Math.sign(a) * .2, 1.55, 0), d = A.clone().sub(E), g = new T.CylinderGeometry(.008, .008, d.length(), 4).applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); const m = A.add(E).multiplyScalar(.5); L.push(piece(g, '#d8d4c8', m.x, m.y, m.z)); } return merge(L);
      })(); const g = new T.Mesh(silk, Quality.mat({ vertexColors: true, roughness: .8, side: T.DoubleSide })); scene.add(g); c = { g, out: 0 }; chutes.set(s.id, c);
    }
    c.seen = true; c.g.position.set(s.x, s.y, s.z); const t = performance.now() / 1000 + s.id; c.g.rotation.set(Math.sin(t * 1.3) * .05, s.yaw, Math.sin(t) * .07);
  };

  let green = null, frames = 0; let W = 1, H = 1; const size = (w, h) => { W = Math.max(1, w); H = Math.max(1, h); renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); camera.aspect = eyeCam.aspect = W / H; camera.updateProjectionMatrix(); eyeCam.fov = W < H ? 78 : 61; eyeCam.updateProjectionMatrix(); };
  const dome = scene.children.find(o => o.renderOrder === -1 && o.isMesh); let slow = 0, late = 1 / 60, since = 0, calm = 0, sorry = 0, top = ratio, reach = low ? 0 : fast ? .55 : 1; if (!world && !cpp) Land.reach = 1;
  const bodyOf = f => { let m; f.root.traverse(o => { if (o.isSkinnedMesh) m = o; }); return m; }, glow = 1.7 * Store.get('bright', 100) / 100, spot = V(0, 0, 0);
  if (cpp) { if (!Engine.dressed) Engine.dress(People.CAST.soldiers.map(p => bodyOf(People.make(p.id, '#ffffff'))), GUN, THIN); Engine.look(reach, !low, glow); }
  // Everything that moves goes to the engine: posed soldiers with their weapons, grenades, name tags and my own arms.
  const send = (nades, dt) => {
    camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); const list = [], names = [], P = camera.projectionMatrix.elements;
    for (const [id, q] of men) { if (q.root.visible) { q.body ||= bodyOf(q.fig); q.root.updateMatrixWorld(); const g = GUN.indexOf(q.m.gun.geometry), t = THIN.indexOf(q.m.gun.geometry); list.push({ who: q.who, team: q.team, gun: q.m.gun.visible ? t < 0 ? g : 8 + t : 15, x: q.lx, y: q.ly, z: q.lz, flash: q.m.flash.visible ? q.m.flash.scale.x : 0, muzzle: q.muzzle, turn: q.m.flash.material.rotation, mesh: q.body, hand: q.m.gun }); } if (q.tag?.visible) { spot.copy(q.tag.position).project(camera); if (spot.z < 1 && Math.abs(spot.x) < 1.1 && Math.abs(spot.y) < 1.1) names.push({ id, im: q.tag.material.map.image, x: spot.x, y: spot.y, w: q.tag.scale.x * P[0], h: q.tag.scale.y * P[5], far: spot.z }); } }
    names.sort((a, b) => a.far - b.far).forEach((a, i) => { for (let again = true, k = 0; again && k < 8; k++) { again = false; for (const b of names.slice(0, i)) if (Math.abs(a.x - b.x) < a.w * .62 && Math.abs(a.y - b.y) < a.h * .55) { a.y = b.y + a.h * .56; again = true; } } });   // the nearest name stays in its place, the others move above it
    let own = null; if (shown1 && my && !shown1.hide) { my.body ||= bodyOf(my.fig); my.root.updateMatrixWorld(); own = { who: my.who, team: 0, gun: shown1.gun, x: 0, y: 0, z: 0, flash: my.flash.visible ? my.flash.scale.x : 0, muzzle: my.flash.position, turn: my.flash.material.rotation, mesh: my.body, hand: my.gun, sun: fsun.position, lit: Math.min(1, fsun.intensity / 3.6), fov: eyeCam.fov }; }
    const r = Engine.draw(dt, camera, list, nades, names, own); if (r) [renderer.info.render.calls, renderer.info.render.triangles] = r;
  };
  return {
    canvas: renderer.domElement, camera, scene, size, first, recoil, zone, things, map: world ? -1 : TDM.shown, cpp: !!cpp, get load() { return { ...renderer.info.render }; }, get muzzle1() { return muzzle1.clone(); }, throwing() { if (my) my.toss = 1; }, fire, blast, tag, spray: (x, y, z, n, col) => spray(V(x, y, z), n, col, 3.5), shadows() { renderer.shadowMap.needsUpdate = true; },
    flinch(id) { const q = men.get(id); if (q) { q.ouch = 1; q.side = Math.random() < .5 ? -1 : 1; } }, toss(id) { const q = men.get(id); if (q) { q.toss = 1; q.hot = .9; } },
    muzzle: id => men.get(id)?.muzzle, // A hit on a player: a green splash that goes on the way the bullet went. big is more than 1 for the last hit.
    puff(x, y, z, head, dx = 0, dz = 0, big = 1) {
      const l = Math.hypot(dx, dz) || 1, to = V(camera.position.x - x, 0, camera.position.z - z), far = to.length(), p = V(x, y, z).addScaledVector(to, far > .8 ? .28 / far : 0), few = low ? .55 : 1, n = far > 45 ? .5 : 1;
      if (cpp) Engine.splat(p, dx / l, dz / l, big * (1 + Math.min(.6, far / 90)), green ||= new T.Color(.07, .74, .36), Math.ceil((big > 1 ? 13 : big < 1 ? 3 : 6) * few * n), Math.ceil((big > 1 ? 26 : big < 1 ? 6 : 11) * few * n)); else spray(p, big > 1 ? 40 : 16, '#22c56a', 3.6);
      if (head) spray(p, 12, '#ffd76a', 4);
    },
    // fov is for the shorter side being height, so a tall phone screen still sees enough to the sides
    look(pos, yaw, pitch, fov, roll = 0) { camera.position.set(...pos); camera.rotation.set(pitch, yaw, roll, 'YXZ'); const wide = Math.max(1, Math.min(1.35, 1.15 / Math.max(.4, camera.aspect))); const f = Math.min(95, fov * wide); if (Math.abs(camera.fov - f) > .01) { camera.fov = f; camera.updateProjectionMatrix(); } },
    draw(list, nades, dt) {
      dome?.position.copy(camera.position); if (!cpp) Surfaces.wind.value = performance.now() / 1000; if (!world && !cpp && slow >= 0 && frames++ > 2) Land.focus(camera.position.x, camera.position.z);
      // The picture gets coarser when frames come late, and finer again when they have been on time for a while. If that is not enough, plants and rocks near you get simpler too.
      const least = stage ? low ? .75 : .85 : low ? .5 : fast ? .65 : phone ? .85 : 1; late += ((Math.min(dt, .1)) - late) * .05; if (++since > 40) { if (late > .0235) { since = 0; calm = 0; if (ratio > least + .02) { top = Math.max(least, ratio * .94); ratio = Math.max(least, ratio * (late > .034 ? .78 : .88)); size(W, H); } else if (cpp && reach > .05) Engine.look(reach = Math.max(0, reach - .3), !low, glow); else if (!world && !cpp && Land.reach > .4) Land.reach -= .3; else if (++sorry > 3) Quality.tooSlow(); } else if (late < .0182 && ratio < top - .03) { if (++calm > 420) { calm = 0; since = 0; ratio = Math.min(top, ratio * 1.1); size(W, H); } } else calm = 0; }
      for (const q of men.values()) q.seen = false; for (const s of list) { pose(s, dt); if (s.chute || chutes.size) canopy(s, dt); } if (!list.length) { for (const c of chutes.values()) scene.remove(c.g); chutes.clear(); } for (const [id, q] of men) if (!q.seen) { drop(q); men.delete(id); }
      if (cpp) return send(nades, dt);
      balls.forEach((b, i) => { const n = nades[i]; b.visible = !!n; if (n) b.position.set(n[1], n[2], n[3]); });
      for (let i = live.length - 1; i >= 0; i--) { const m = live[i], u = m.userData; u.t += dt * 190; if (u.t > u.l) { m.visible = false; live.splice(i, 1); continue; } const len = Math.min(5, u.l - u.t); m.scale.set(1, 1, Math.max(.01, len)); dirv.copy(u.b).sub(u.a).normalize(); m.position.copy(u.a).addScaledVector(dirv, u.t + len / 2); m.quaternion.setFromUnitVectors(V(0, 0, 1), dirv); }
      for (let i = 0; i < N; i++) { const p = pv[i]; if (p.t <= 0) continue; p.t -= dt; p.v.y -= 9 * dt; pp[i * 3] += p.v.x * dt; pp[i * 3 + 1] = p.t <= 0 ? -50 : Math.max(.02, pp[i * 3 + 1] + p.v.y * dt); pp[i * 3 + 2] += p.v.z * dt; } pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
      bt += dt; if (bt > .28) fire2.visible = false; else { fire2.scale.setScalar(2 + bt * 22); fire2.material.opacity = 1 - bt / .28; }
      renderer.info.reset(); renderer.render(scene, camera, dt); if (shown1 && !shown1.hide) { renderer.autoClear = false; renderer.clearDepth(); renderer.render(front, eyeCam); renderer.autoClear = true; }
    },
    dispose() { if (cpp) { for (const q of men.values()) drop(q); men.clear(); renderer.domElement.remove(); Engine.rest(); return; } renderer.dispose(); renderer.forceContextLoss?.(); renderer.domElement.remove(); }
  };
}
