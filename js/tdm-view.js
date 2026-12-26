// Draws the match with three.js. Every model and texture is made in code, so there is nothing to download.
// world(kit): draws another map in place of the container yard.
function createTDMView(world) {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z), phone = matchMedia('(pointer:coarse)').matches;
  const renderer = new T.WebGLRenderer({ antialias: !Store.get('fast', false), powerPreference: 'high-performance' });
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const fast = Store.get('fast', false); let ratio = fast ? Math.min(devicePixelRatio, 1) : Math.min(devicePixelRatio, 2);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(70, 1, .05, !world && TDM.shown === 3 ? 420 : 260); scene.fog = new T.Fog('#d9dcdc', 40, 210); scene.add(camera); Surfaces.sky(renderer, scene);
  scene.add(new T.HemisphereLight('#dfe9ff', '#8a7862', .12));
  const sun = new T.DirectionalLight('#ffe2bd', 4.3); sun.position.set(-26, 38, 22); sun.castShadow = true; sun.shadow.mapSize.setScalar(fast ? 1024 : phone ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 34, bottom: -34, near: 5, far: 110 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 2.5; scene.add(sun);

  /* ---- textures ---- */
  let seed = 7; const rnd = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
  const texture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const grain = (x, w, h, n, a) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * a})`; const s = 1 + rnd() * 3; x.fillRect(rnd() * w, rnd() * h, s, s); } };
  const stain = (x, w, h, n, col) => { for (let i = 0; i < n; i++) { const r = 10 + rnd() * w * .16, a = rnd() * w, b = rnd() * h, g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, col); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2); } };
  /* ---- building blocks ---- */
  const lin = c => new T.Color(c);
  const piece = (geo, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(sx, sy, sz)));
    const n = g.attributes.position.count, c = lin(col), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
  };
  const chamfer = (w, h, d, c = Math.min(w, h, d) * .16) => { // a box with its edges cut off, so it catches the light
    const X = w / 2, Y = h / 2, Z = d / 2, pos = [], uv = [], quad = (...q) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...q[i]); uv.push([0, 1, 1, 0][i], [0, 0, 1, 1][i]); } }, tri = (...q) => { for (const v of q) { pos.push(...v); uv.push(0, 0); } };
    for (const s of [-1, 1]) { const f = (a, b, e, g) => s > 0 ? quad(a, b, e, g) : quad(g, e, b, a), x = X - c, y = Y - c, z = Z - c; f([-x, -y, s * Z], [x, -y, s * Z], [x, y, s * Z], [-x, y, s * Z]); f([s * X, -y, z], [s * X, -y, -z], [s * X, y, -z], [s * X, y, z]); f([-x, s * Y, z], [x, s * Y, z], [x, s * Y, -z], [-x, s * Y, -z]);
      for (const t of [-1, 1]) { const g = (a, b, e, q) => s * t > 0 ? quad(a, b, e, q) : quad(q, e, b, a); g([s * x, -y, t * Z], [s * X, -y, t * z], [s * X, y, t * z], [s * x, y, t * Z]); g([-x, s * y, t * Z], [x, s * y, t * Z], [x, s * Y, t * z], [-x, s * Y, t * z]); g([s * X, t * y, z], [s * X, t * y, -z], [s * x, t * Y, -z], [s * x, t * Y, z]); for (const r of [-1, 1]) { const v = [[s * x, t * y, r * Z], [s * X, t * y, r * z], [s * x, t * Y, r * z]]; s * t * r > 0 ? tri(...v) : tri(v[2], v[1], v[0]); } } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
  };
  const merge = list => {
    const out = new T.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]]) { const n = list.reduce((t, g) => t + g.attributes.position.count, 0), a = new Float32Array(n * s); let o = 0; for (const g of list) { if (g.attributes[k]) a.set(g.attributes[k].array, o); o += g.attributes.position.count * s; } out.setAttribute(k, new T.BufferAttribute(a, s)); } return out;
  };
  // A box whose texture keeps its real-world size, darker near the ground.
  const block = (b, y0, y1, col, size, fit, tall) => {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, h = y1 - y0, g = piece(new T.BoxGeometry(w, h, d), col, (b.x0 + b.x1) / 2, (y0 + y1) / 2, (b.z0 + b.z1) / 2), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color;
    for (let i = 0; i < p.count; i++) {
      const sideX = Math.abs(n.getX(i)) > .5, top = Math.abs(n.getY(i)) > .5, len = sideX ? d : w;
      if (!fit) u.setXY(i, top ? p.getX(i) / size : u.getX(i) * Math.max(1, Math.round(len / size)), top ? p.getZ(i) / size : tall ? p.getY(i) / tall : u.getY(i) * Math.max(1, Math.round(h / size)));
      const shade = top ? 1 : p.getY(i) < y0 + .01 ? (y0 ? .8 : .58) : 1; c.setXYZ(i, c.getX(i) * shade, c.getY(i) * shade, c.getZ(i) * shade);
    } return g;
  };
    const paint = Surfaces.mat('worn', { bump: .6 }), metal = Surfaces.mat('worn', { metalness: .55, roughness: .85, bump: .5, envMapIntensity: .9 });
  const put = (geo, mat, cast = true) => { const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; };

  const unit = new T.BoxGeometry(1, 1, 1), sized = {};
  // a plain box whose surface keeps its real-world scale
  const rect = (w, h, d) => sized[[w, h, d]] ||= (() => { const g = new T.BoxGeometry(w, h, d), n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < u.count; i++) { const sx = Math.abs(n.getX(i)) > .5, sy = Math.abs(n.getY(i)) > .5; u.setXY(i, u.getX(i) * (sx ? d : w) / 1.7 + w, u.getY(i) * (sy ? d : h) / 1.7 + h); } return g; })();
  const kit = { T, V, scene, sun, renderer, piece, merge, block, put, paint, metal, texture, rnd, unit, rect, chamfer }, village = !world && TDM.shown > 1; if (world) world(kit); else if (village) Land.village(kit); else {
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
  if (!world && !village) { const far = []; for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283 + rnd() * .1, r = 85 + rnd() * 45, h = 8 + rnd() * 26, w = 9 + rnd() * 12, d = 9 + rnd() * 9, X = Math.cos(a) * r, Z = Math.sin(a) * r; far.push(piece(rect(d, h, w), ['#9c958c', '#a89f93', '#8b8a88'][i % 3], X, h / 2, Z, 0, -a)); for (let f = 1; f < h / 3.2; f++) far.push(piece(unit, '#4f5a63', X - Math.cos(a) * d * .5, f * 3.2, Z - Math.sin(a) * d * .5, 0, -a, 0, .12, 1.5, w * .86)); } put(merge(far), paint, false); }
  renderer.shadowMap.needsUpdate = true;

  /* ---- weapons: -z is the muzzle ---- */
  const tube = (r, l, s = 18) => new T.CylinderGeometry(r, r, l, s).rotateX(Math.PI / 2), B = (x, y, z, w, h, d, c, rx = 0) => piece(chamfer(w, h, d), c, x, y, z, rx), dk = '#1d1f22', md = '#34383d', lt = '#6d7276', tan = '#8a7452', wd = '#6d4123', od = '#4a5340', ring = (r, t, c, x, y, z, ry = Math.PI / 2) => piece(new T.TorusGeometry(r, t, 8, 18), c, x, y, z, 0, ry);
  const rail = (y, z0, z1, w = .024) => { const L = [B(0, y, (z0 + z1) / 2, w, .01, z1 - z0, dk)]; for (let z = z0 + .008; z < z1; z += .02) L.push(B(0, y + .008, z, w, .009, .011, dk)); return L; }, slots = (x, y, z0, n, c, gap = .035) => Array.from({ length: n }, (_, i) => B(x, y, z0 - i * gap, .004, .014, .022, c)), bolts = (...p) => p.map(([x, y, z]) => piece(new T.CylinderGeometry(.006, .006, .006, 10).rotateZ(Math.PI / 2), lt, x, y, z)), guard = (y, z) => [ring(.03, .004, dk, 0, y, z), B(0, y + .004, z - .004, .008, .03, .008, lt, .25)];
  const pipe = (r0, r1, l) => new T.LatheGeometry([[r0, -l / 2], [r1, -l / 2], [r1, l / 2], [r0, l / 2], [r0, -l / 2]].map(p => new T.Vector2(...p)), 22).rotateX(Math.PI / 2);
  const sight = (y, z) => [B(0, y, z, .04, .018, .07, dk), B(0, y + .011, z, .018, .014, .04, md), piece(pipe(.0245, .029, .06), dk, 0, y + .042, z), piece(pipe(.0245, .032, .01), md, 0, y + .042, z - .03), piece(pipe(.0245, .032, .01), md, 0, y + .042, z + .03), piece(new T.CylinderGeometry(.01, .01, .018, 12).rotateZ(Math.PI / 2), md, .037, y + .045, z)];
  const barrel = (z0, z1, r, y, c = dk) => piece(tube(r, z0 - z1), c, 0, y, (z0 + z1) / 2), mag = (z, y, n, h, c, lean = .09) => { let a = .06; return Array.from({ length: n }, () => { const b = B(0, y, z, .027, h * 1.22, .062, c, a); a += lean / 2; y -= Math.cos(a) * h; z -= Math.sin(a) * h; a += lean / 2; return b; }); };   // each part starts where the last one ended
  const GUN = [
    [B(0, .032, -.025, .042, .05, .26, md), B(0, -.008, .0, .038, .045, .22, md), ...bolts([.02, -.004, .06], [.02, -.004, -.05], [-.02, .02, .03]), B(.0215, .036, -.05, .004, .022, .062, lt), B(.026, .05, .055, .012, .01, .028, dk), ...rail(.062, -.14, .1), B(0, .03, -.27, .05, .054, .24, tan), ...slots(.0255, .04, -.18, 6, dk), ...slots(-.0255, .04, -.18, 6, dk), ...slots(.0255, .02, -.18, 6, dk), ...slots(-.0255, .02, -.18, 6, dk), ...rail(.062, -.385, -.16), barrel(-.36, -.66, .0095, .032), B(0, .05, -.43, .02, .034, .03, dk), B(0, .075, -.43, .006, .03, .008, dk), barrel(-.63, -.735, .0145, .032, md), ...[-.655, -.68, -.705].map(z => ring(.0145, .0025, dk, 0, .032, z, 0)), ...mag(-.075, -.036, 5, .036, dk, .11), ...guard(-.04, .03), B(0, -.085, .075, .032, .11, .044, tan, -.34), barrel(.21, .1, .014, .03, dk), B(0, .022, .225, .034, .06, .13, tan), B(0, -.012, .255, .03, .07, .07, tan, .1), B(0, .012, .295, .036, .125, .014, dk), ...sight(.078, -.05)],
    [B(0, .032, -.03, .044, .05, .24, dk), B(0, -.006, .0, .038, .04, .16, md), ...bolts([.02, -.004, .05], [.02, -.004, -.06]), B(.0225, .036, -.05, .004, .02, .055, lt), ...rail(.061, -.15, .08), B(0, .02, -.18, .046, .056, .11, md), ...slots(.0235, .02, -.145, 3, dk), ...slots(-.0235, .02, -.145, 3, dk), barrel(-.23, -.29, .011, .033), barrel(-.27, -.42, .0215, .033, md), ...[-.29, -.33, -.37, -.41].map(z => ring(.0215, .0022, dk, 0, .033, z, 0)), B(0, -.095, -.095, .026, .17, .042, md, .05), B(0, -.18, -.1, .03, .012, .047, dk, .05), ...guard(-.036, -.012), B(0, -.08, .05, .032, .105, .04, dk, -.28), B(-.012, .034, .17, .008, .012, .2, lt), B(.012, .034, .17, .008, .012, .2, lt), B(0, .01, .272, .034, .1, .018, dk), ...sight(.076, -.045)],
    [B(0, .025, 0, .044, .068, .22, md), ...bolts([.022, .0, .05], [.022, .0, -.05]), B(.0225, .03, -.01, .004, .026, .075, lt), barrel(-.1, -.66, .0155, .042), barrel(-.1, -.58, .0165, .004, md), barrel(-.56, -.6, .019, .004, lt), B(0, .024, -.56, .02, .04, .016, dk), B(0, .004, -.3, .052, .05, .17, wd), ...Array.from({ length: 7 }, (_, i) => B(0, -.018, -.235 - i * .021, .05, .012, .009, '#4d2c16')), ...guard(-.036, .045), B(0, -.05, .1, .034, .09, .046, wd, -.6), B(0, -.012, .2, .037, .07, .17, wd, -.1), B(0, -.024, .305, .039, .108, .09, wd, -.05), B(0, -.026, .356, .041, .118, .016, dk), piece(new T.SphereGeometry(.0055, 10, 8), '#d8b04a', 0, .063, -.645), ...[-.03, -.01, .01, .03].map(z => piece(tube(.0095, .014).rotateY(Math.PI / 2), '#a83428', -.03, .03, z))],
    [B(0, .012, .0, .046, .05, .36, od), barrel(.12, -.14, .017, .045, md), B(0, .004, -.22, .046, .04, .26, od), barrel(-.14, -.8, .0115, .045), barrel(-.78, -.885, .0185, .045, md), ...[-.805, -.835, -.865].map(z => B(0, .045, z, .04, .012, .012, dk)), piece(new T.CylinderGeometry(.005, .005, .055, 10).rotateZ(Math.PI / 2), lt, .035, .045, .085), piece(new T.SphereGeometry(.011, 12, 10), dk, .062, .04, .085), B(0, -.055, -.02, .03, .065, .085, dk), ...guard(-.03, .055), B(0, -.06, .115, .036, .11, .048, od, -.42), B(0, .004, .24, .042, .06, .19, od), B(0, -.034, .28, .036, .045, .11, od, .16), B(0, .05, .24, .036, .024, .13, od), B(0, -.008, .348, .044, .115, .02, dk), ...rail(.066, -.09, .07), ...[-.055, .035].map(z => B(0, .085, z, .034, .036, .018, dk)), barrel(.1, -.12, .0165, .115), barrel(-.11, -.2, .0285, .115), barrel(.1, .155, .024, .115), piece(tube(.0265, .004), '#3f5f8f', 0, .115, -.2), piece(new T.CylinderGeometry(.014, .014, .03, 14), md, 0, .14, -.01), piece(new T.CylinderGeometry(.014, .014, .03, 14).rotateZ(Math.PI / 2), md, .026, .115, -.01), ...[-1, 1].map(k => piece(chamfer(.012, .2, .012), dk, k * .03, -.09, -.32, 0, 0, k * .22))],
    [B(0, .037, -.055, .028, .034, .195, md), ...[.012, .021, .03, .039].map(z => B(0, .037, z - .02, .0295, .024, .004, dk)), B(0, .012, -.045, .026, .022, .17, dk), B(.0142, .043, -.055, .003, .014, .04, lt), barrel(-.14, -.165, .0075, .037, lt), B(0, .058, -.145, .005, .008, .008, '#ddd'), B(0, .058, .032, .018, .009, .01, dk), ...guard(-.012, -.025), B(0, -.045, .018, .029, .1, .046, dk, -.2), B(0, -.098, .032, .031, .01, .05, md, -.2)]
  ].map(merge);
  // Where the two hands go on each weapon: the grip, then the underside of the part the other hand carries.
  const GRIP = [[.075, -.085], [.05, -.08], [.1, -.05], [.115, -.06], [.018, -.045]], UNDER = [[0, .003, -.235], [0, -.008, -.185], [0, -.022, -.255], [0, -.016, -.2], [0, -.09, .02]];
  const holdAt = (n, way, inGun) => {
    const pistol = n === 4, rf = way(-.2, .16, -.95), rt = way(-.25, .93, .1), lf = pistol ? way(.6, .3, -.7) : way(.8, .12, -.58), lt = pistol ? way(-.2, .85, -.2) : way(-.55, .3, -.78), [gz, gy] = GRIP[n], u = UNDER[n];
    return [rf, rt, lf, lt, inGun(.022, gy + .014, gz - .004).addScaledVector(rf, -.075), pistol ? inGun(-.028, gy - .012, gz + .004).addScaledVector(lf, -.08) : inGun(u[0] + .006, u[1] - .027, u[2]).addScaledVector(lf, -.085)];
  };
  const MUZZLE = [-.74, -.42, -.67, -.88, -.18];

  /* ---- soldiers ---- */
  const UP = V(0, 1, 0), dirv = V(0, 0, 0), TINT2 = ['#9dbcf0', '#f0b684'];
  const blob = texture(64, 64, x => { const g = x.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  const flashMap = texture(128, 128, x => { x.translate(64, 64); const g = x.createRadialGradient(0, 0, 2, 0, 0, 60); g.addColorStop(0, '#fff'); g.addColorStop(.25, 'rgba(255,220,120,.95)'); g.addColorStop(1, 'rgba(255,120,20,0)'); x.fillStyle = g; x.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, r = i % 2 ? 20 : 60; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); });
  const men = new Map();
  const tag = (name, team) => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.font = '700 34px "Baloo Da 2",sans-serif'; x.textAlign = 'center'; x.lineWidth = 7; x.lineJoin = 'round'; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(name, 128, 38); x.fillStyle = team ? '#ffb266' : '#8cc6ff'; x.fillText(name, 128, 38); x.beginPath(); x.moveTo(118, 50); x.lineTo(138, 50); x.lineTo(128, 62); x.fill(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false, toneMapped: false })); s.scale.set(.2, .05, 1); s.material.sizeAttenuation = false; s.renderOrder = 5; return s; };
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
    if (s.alive && q.fall) { q.fall = 0; q.lay = null; } if (!s.alive) { if (!q.fall) q.back = rnd() < .6 ? 1 : -1; q.fall = Math.min(3.4, q.fall + dt); } root.visible = !s.hide && q.fall < 3.2; q.shade.visible = root.visible && s.ground; q.shade.position.set(s.x, s.y + .012, s.z);
    if (s.friend && s.name !== q.name) { if (q.tag) scene.remove(q.tag); q.tag = tag(s.name, s.team); q.name = s.name; scene.add(q.tag); } if (q.tag) { q.tag.visible = !!s.friend && s.alive; q.tag.position.set(s.x, s.y + (s.prone ? .85 : s.crouch ? 1.6 : 2.12), s.z); }
    if (!root.visible) return;
    q.hot -= dt; q.ouch = Math.max(0, q.ouch - dt * 5); q.toss = Math.max(0, q.toss - dt / .6); q.lt = s.loading ? q.lt + dt : 0; q.kick = Math.max(0, q.kick - dt * 9);
    ease('low', s.crouch ? 1 : 0, 9); ease('flat', s.prone ? 1 : 0, 6); ease('load', s.loading ? 1 : 0, 9); ease('air', s.ground || !s.alive ? 0 : 1, 10); ease('run', s.run ? 1 : 0, 7); q.skid = (q.skid || 0) + ((s.slide ? 1 : 0) - (q.skid || 0)) * Math.min(1, dt * 12);
    const hot = s.ads || q.hot > 0 || s.loading || s.prone || !s.alive; ease('ready', hot ? 1 : 0, hot ? 15 : 4.5);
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
      if (m.gun.geometry !== GUN[s.gun]) m.gun.geometry = GUN[s.gun]; m.gun.position.copy(sh).add(hold); m.gun.quaternion.copy(aim); m.gun.updateMatrix();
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
  const spray = (at, n, col, power, up = 1) => { const c = lin(col); for (let i = 0; i < n; i++) { const k = pi = (pi + 1) % N; at.toArray(pp, k * 3); c.toArray(pc, k * 3); pv[k].t = .25 + Math.random() * .35; pv[k].v.set((Math.random() - .5) * power, Math.random() * power * up, (Math.random() - .5) * power); } };
  const holeMap = texture(32, 32, x => { const g = x.createRadialGradient(16, 16, 1, 16, 16, 15); g.addColorStop(0, 'rgba(10,8,6,.95)'); g.addColorStop(.4, 'rgba(20,16,12,.8)'); g.addColorStop(1, 'rgba(30,24,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); }), holeMat = new T.MeshBasicMaterial({ map: holeMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const holes = Array.from({ length: 60 }, () => { const m = new T.Mesh(new T.PlaneGeometry(.13, .13), holeMat); m.visible = false; scene.add(m); return m; }); let hi = 0;
  const face = p => { for (const b of TDM.BOXES) { if (p.x < b.x0 - .03 || p.x > b.x1 + .03 || p.y > b.y1 + .03 || p.z < b.z0 - .03 || p.z > b.z1 + .03) continue; for (const [v, n] of [[p.x - b.x0, [-1, 0, 0]], [p.x - b.x1, [1, 0, 0]], [p.y - b.y1, [0, 1, 0]], [p.z - b.z0, [0, 0, -1]], [p.z - b.z1, [0, 0, 1]]]) if (Math.abs(v) < .03) return V(...n); } return p.y < .04 ? V(0, 1, 0) : null; };
  const fire = (id, gun, ends, fast) => {
    const q = men.get(id); if (!q) return; q.kick = 1; q.flash = .045; q.hot = 1.3; q.m.flash.material.rotation = Math.random() * 6; q.m.flash.scale.setScalar(gun === 2 || gun === 3 ? .62 : .4);
    for (let i = 0; i < ends.length; i += 3) { const e = V(ends[i], ends[i + 1], ends[i + 2]), m = trail[ti = (ti + 1) % trail.length], n = face(e), from = q.root.visible ? q.muzzle.clone() : fast || q.muzzle.clone(); m.userData = { a: from, b: e, t: 0, l: from.distanceTo(e) }; m.visible = true; live.includes(m) || live.push(m); if (n) { spray(e.clone().addScaledVector(n, .04), ends.length > 3 ? 2 : 5, '#d9c6a4', 2.2); const h = holes[hi = (hi + 1) % holes.length]; h.position.copy(e).addScaledVector(n, .006); h.quaternion.setFromUnitVectors(V(0, 0, 1), n); h.visible = true; } }
  };
  const fire2 = new T.Sprite(new T.SpriteMaterial({ map: flashMap, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); fire2.visible = false; scene.add(fire2); let bt = 1;
  const blast = (x, y, z) => { fire2.position.set(x, y + .6, z); fire2.visible = true; bt = 0; const p = V(x, y + .2, z); spray(p, 45, '#5a4c40', 9, 1); spray(p, 30, '#ffb04a', 11, .9); };
  const balls = Array.from({ length: 12 }, () => { const m = new T.Mesh(new T.SphereGeometry(.075, 12, 10), new T.MeshStandardMaterial({ color: '#46542f', roughness: .5 })); m.visible = false; scene.add(m); return m; });

  /* ---- first person: my own arms and weapon, drawn over the world ---- */
  const front = new T.Scene(), eyeCam = new T.PerspectiveCamera(56, 1, .012, 12), fsun = new T.DirectionalLight('#ffe2bd', 3.6), SIGHT = [.12, .118, .07, .115, .069], HOLD = [[.112, -.136, -.365], [.112, -.128, -.34], [.112, -.122, -.35], [.12, -.15, -.38], [.09, -.115, -.42]], EYE = 1.6;
  front.environment = scene.environment; front.add(new T.HemisphereLight('#dfe9ff', '#8a7862', .25), fsun, fsun.target, eyeCam); eyeCam.position.set(0, EYE, 0); let my = null, shown1 = null; const muzzle1 = V(0, 0, 0);
  const shells = Array.from({ length: 10 }, () => { const m = new T.Mesh(new T.CylinderGeometry(.005, .005, .02, 8), new T.MeshStandardMaterial({ color: '#d8a83a', metalness: .9, roughness: .35 })); m.visible = false; front.add(m); return { m, v: V(0, 0, 0), t: 0 }; }); let si = 0;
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
      })(); const g = new T.Mesh(silk, new T.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: T.DoubleSide })); scene.add(g); c = { g, out: 0 }; chutes.set(s.id, c);
    }
    c.seen = true; c.g.position.set(s.x, s.y, s.z); const t = performance.now() / 1000 + s.id; c.g.rotation.set(Math.sin(t * 1.3) * .05, s.yaw, Math.sin(t) * .07);
  };

  let frames = 0; let W = 1, H = 1; const size = (w, h) => { W = Math.max(1, w); H = Math.max(1, h); renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); camera.aspect = eyeCam.aspect = W / H; camera.updateProjectionMatrix(); eyeCam.fov = W < H ? 78 : 61; eyeCam.updateProjectionMatrix(); };
  let slow = 0;
  return {
    canvas: renderer.domElement, camera, scene, size, first, recoil, zone, things, map: world ? -1 : TDM.shown, get load() { return { ...renderer.info.render }; }, get muzzle1() { return muzzle1.clone(); }, throwing() { if (my) my.toss = 1; }, fire, blast, tag, spray: (x, y, z, n, col) => spray(V(x, y, z), n, col, 3.5), shadows() { renderer.shadowMap.needsUpdate = true; },
    flinch(id) { const q = men.get(id); if (q) { q.ouch = 1; q.side = Math.random() < .5 ? -1 : 1; } }, toss(id) { const q = men.get(id); if (q) { q.toss = 1; q.hot = .9; } },
    muzzle: id => men.get(id)?.muzzle, puff: (x, y, z, head) => spray(V(x, y, z), head ? 14 : 7, head ? '#ffd76a' : '#b8372c', 3),
    // fov is for the shorter side being height, so a tall phone screen still sees enough to the sides
    look(pos, yaw, pitch, fov, roll = 0) { camera.position.set(...pos); camera.rotation.set(pitch, yaw, roll, 'YXZ'); const wide = Math.max(1, Math.min(1.35, 1.15 / Math.max(.4, camera.aspect))); const f = Math.min(95, fov * wide); if (Math.abs(camera.fov - f) > .01) { camera.fov = f; camera.updateProjectionMatrix(); } },
    draw(list, nades, dt) {
      Surfaces.wind.value = performance.now() / 1000; if (!world && slow >= 0 && frames++ > 2) Land.focus(camera.position.x, camera.position.z);
      const least = fast ? .8 : phone ? 1.4 : 1; if (dt > .03) slow++; else slow = Math.max(0, slow - .5); if (slow > 90 && ratio > least + .02) { ratio = Math.max(least, ratio * .88); slow = 0; size(W, H); }
      for (const q of men.values()) q.seen = false; for (const s of list) { pose(s, dt); if (s.chute || chutes.size) canopy(s, dt); } if (!list.length) { for (const c of chutes.values()) scene.remove(c.g); chutes.clear(); } for (const [id, q] of men) if (!q.seen) { drop(q); men.delete(id); }
      balls.forEach((b, i) => { const n = nades[i]; b.visible = !!n; if (n) b.position.set(n[1], n[2], n[3]); });
      for (let i = live.length - 1; i >= 0; i--) { const m = live[i], u = m.userData; u.t += dt * 190; if (u.t > u.l) { m.visible = false; live.splice(i, 1); continue; } const len = Math.min(5, u.l - u.t); m.scale.set(1, 1, Math.max(.01, len)); dirv.copy(u.b).sub(u.a).normalize(); m.position.copy(u.a).addScaledVector(dirv, u.t + len / 2); m.quaternion.setFromUnitVectors(V(0, 0, 1), dirv); }
      for (let i = 0; i < N; i++) { const p = pv[i]; if (p.t <= 0) continue; p.t -= dt; p.v.y -= 9 * dt; pp[i * 3] += p.v.x * dt; pp[i * 3 + 1] = p.t <= 0 ? -50 : Math.max(.02, pp[i * 3 + 1] + p.v.y * dt); pp[i * 3 + 2] += p.v.z * dt; } pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
      bt += dt; if (bt > .28) fire2.visible = false; else { fire2.scale.setScalar(2 + bt * 22); fire2.material.opacity = 1 - bt / .28; }
      renderer.render(scene, camera); if (shown1 && !shown1.hide) { renderer.autoClear = false; renderer.clearDepth(); renderer.render(front, eyeCam); renderer.autoClear = true; }
    },
    dispose() { renderer.dispose(); renderer.forceContextLoss?.(); renderer.domElement.remove(); }
  };
}
