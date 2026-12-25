// Draws the match with three.js. Every model and texture is made in code, so there is nothing to download.
function createTDMView() {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z), phone = matchMedia('(pointer:coarse)').matches;
  const renderer = new T.WebGLRenderer({ antialias: !phone || devicePixelRatio < 2.5, powerPreference: 'high-performance' });
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  let ratio = Math.min(devicePixelRatio, phone ? 1.6 : 2);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(70, 1, .05, 260); scene.fog = new T.Fog('#e9c9a4', 45, 190); scene.add(camera);
  scene.add(new T.HemisphereLight('#cfe0ff', '#8a6a4c', 1.5));
  const sun = new T.DirectionalLight('#ffdcae', 3.4); sun.position.set(-26, 38, 22); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 34, bottom: -34, near: 5, far: 110 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04; scene.add(sun);

  /* ---- textures ---- */
  let seed = 7; const rnd = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
  const texture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const grain = (x, w, h, n, a) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * a})`; const s = 1 + rnd() * 3; x.fillRect(rnd() * w, rnd() * h, s, s); } };
  const stain = (x, w, h, n, col) => { for (let i = 0; i < n; i++) { const r = 10 + rnd() * w * .16, a = rnd() * w, b = rnd() * h, g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, col); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2); } };
  const ground = texture(1024, 1024, (x, w, h) => {
    x.fillStyle = '#a79a88'; x.fillRect(0, 0, w, h); stain(x, w, h, 34, 'rgba(70,58,46,.13)'); stain(x, w, h, 20, 'rgba(235,220,196,.2)'); grain(x, w, h, 9000, .12);
    x.strokeStyle = 'rgba(50,40,34,.5)'; x.lineWidth = 3; for (const p of [0, 512]) { x.strokeRect(p, 0, 512, 512); x.strokeRect(p, 512, 512, 512); }
    x.lineWidth = 1.5; for (let i = 0; i < 9; i++) { x.beginPath(); let a = rnd() * w, b = rnd() * h; x.moveTo(a, b); for (let j = 0; j < 9; j++) x.lineTo(a += (rnd() - .5) * 70, b += rnd() * 34); x.stroke(); }
  });
  const steel = texture(512, 512, (x, w, h) => {      // corrugated container side
    for (let i = 0; i < 16; i++) { const p = i * 32, g = x.createLinearGradient(p, 0, p + 32, 0); g.addColorStop(0, '#9b9b9b'); g.addColorStop(.18, '#f4f4f4'); g.addColorStop(.5, '#e2e2e2'); g.addColorStop(.68, '#8d8d8d'); g.addColorStop(.84, '#6e6e6e'); g.addColorStop(1, '#9b9b9b'); x.fillStyle = g; x.fillRect(p, 0, 33, h); }
    stain(x, w, h, 12, 'rgba(110,56,24,.32)'); for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(96,48,20,${rnd() * .35})`; x.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 3, 20 + rnd() * 90); } grain(x, w, h, 2600, .16);
    x.fillStyle = '#bdbdbd'; x.fillRect(0, 0, w, 22); x.fillRect(0, h - 26, w, 26); x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(0, 22, w, 5); x.fillRect(0, h - 30, w, 5);
  });
  const wood = texture(256, 256, (x, w, h) => {
    x.fillStyle = '#b98a52'; x.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { x.fillStyle = ['#c0935a', '#ae7f49', '#b88a50', '#a87a45', '#c49960'][i]; x.fillRect(0, i * 51, w, 49); x.fillStyle = 'rgba(40,22,8,.7)'; x.fillRect(0, i * 51 + 48, w, 3); }
    for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(80,46,18,${rnd() * .3})`; x.fillRect(rnd() * w, rnd() * h, 30 + rnd() * 90, 1.5); }
    x.fillStyle = '#8f6434'; for (const r of [[0, 0, w, 30], [0, h - 30, w, 30], [0, 0, 30, h], [w - 30, 0, 30, h]]) x.fillRect(...r); x.save(); x.translate(w / 2, h / 2); x.rotate(-.785); x.fillRect(-150, -15, 300, 30); x.restore();
    x.fillStyle = '#4c3012'; for (const a of [15, w - 15]) for (const b of [15, 85, 170, h - 15]) { x.beginPath(); x.arc(a, b, 4, 0, 7); x.fill(); } grain(x, w, h, 900, .14);
  });
  const concrete = texture(512, 512, (x, w, h) => {
    x.fillStyle = '#c4bbad'; x.fillRect(0, 0, w, h); stain(x, w, h, 22, 'rgba(80,66,54,.12)'); grain(x, w, h, 7000, .06); x.strokeStyle = 'rgba(60,50,44,.55)'; x.lineWidth = 4; x.strokeRect(0, 0, w, h);
    x.fillStyle = 'rgba(50,40,34,.6)'; for (const a of [70, w - 70]) for (const b of [90, h - 90]) { x.beginPath(); x.arc(a, b, 5, 0, 7); x.fill(); } for (let i = 0; i < 34; i++) { const a = rnd() * w, l = 50 + rnd() * 200, g = x.createLinearGradient(0, 0, 0, l); g.addColorStop(0, `rgba(56,44,36,${.04 + rnd() * .13})`); g.addColorStop(1, 'rgba(56,44,36,0)'); x.fillStyle = g; x.fillRect(a, 0, 3 + rnd() * 9, l); }
  });

  /* ---- building blocks ---- */
  const lin = c => new T.Color(c);
  const piece = (geo, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(sx, sy, sz)));
    const n = g.attributes.position.count, c = lin(col), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
  };
  const merge = list => {
    const out = new T.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]]) { const n = list.reduce((t, g) => t + g.attributes.position.count, 0), a = new Float32Array(n * s); let o = 0; for (const g of list) { if (g.attributes[k]) a.set(g.attributes[k].array, o); o += g.attributes.position.count * s; } out.setAttribute(k, new T.BufferAttribute(a, s)); } return out;
  };
  // A box whose texture keeps its real-world size, darker near the ground.
  const block = (b, y0, y1, col, size, fit) => {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, h = y1 - y0, g = piece(new T.BoxGeometry(w, h, d), col, (b.x0 + b.x1) / 2, (y0 + y1) / 2, (b.z0 + b.z1) / 2), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color;
    for (let i = 0; i < p.count; i++) {
      const sideX = Math.abs(n.getX(i)) > .5, top = Math.abs(n.getY(i)) > .5, len = sideX ? d : w;
      if (!fit) u.setXY(i, top ? p.getX(i) / size : u.getX(i) * Math.max(1, Math.round(len / size)), top ? p.getZ(i) / size : u.getY(i) * Math.max(1, Math.round(h / size)));
      const shade = top ? 1 : p.getY(i) < y0 + .01 ? (y0 ? .8 : .58) : 1; c.setXYZ(i, c.getX(i) * shade, c.getY(i) * shade, c.getZ(i) * shade);
    } return g;
  };
  const solid = (map, extra = {}) => new T.MeshStandardMaterial({ map, vertexColors: true, roughness: .85, metalness: 0, ...extra });
  const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: .72, metalness: .05 }), metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .35 });
  const put = (geo, mat, cast = true) => { const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; };

  /* ---- the yard ---- */
  const lists = { box: [], crate: [], wall: [], bits: [], drum: [] }, TINT = ['#c8452f', '#2f6fae', '#d98a2b', '#3c8c74', '#7d8792', '#a83a4a'];
  const unit = new T.BoxGeometry(1, 1, 1), bar = (x, y, z, w, h, d, col, list = lists.bits) => list.push(piece(unit, col, x, y, z, 0, 0, 0, w, h, d));
  for (const b of TDM.BOXES) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0;
    if (b.k === 'box') for (let y = 0, i = 0; y < b.y1 - .1; y += 2.6, i++) {
      const col = TINT[((b.c || 0) + i * 2) % 6]; lists.box.push(block(b, y, y + 2.58, col, 2.6)); const long = w > d;
      for (const sx of [b.x0, b.x1]) for (const sz of [b.z0, b.z1]) bar(sx, y + 1.29, sz, .14, 2.6, .14, col);
      for (const s of [-1, 1]) for (const o of [-.75, -.3, .3, .75]) long ? bar(cx + s * (w / 2 + .03), y + 1.3, cz + o, .05, 2.3, .05, '#d9d5cc') : bar(cx + o, y + 1.3, cz + s * (d / 2 + .03), .05, 2.3, .05, '#d9d5cc');
    }
    else if (b.k === 'crate') for (let y = 0; y < b.y1 - .1; y += 1.15) lists.crate.push(block(b, y, y + 1.14, '#ffffff', 1, true));
    else if (b.k === 'drum') { const col = ['#2f6fae', '#b8402c', '#c9a227'][(b.c || 0) % 3]; lists.drum.push(piece(new T.CylinderGeometry(.35, .35, 1, 20), col, cx, .5, cz), piece(new T.CylinderGeometry(.3, .3, .02, 20), '#3a3a3a', cx, .99, cz)); for (const y of [.03, .34, .67, .97]) lists.drum.push(piece(new T.TorusGeometry(.35, .022, 6, 20), col, cx, y, cz, Math.PI / 2)); }
    else { lists.wall.push(block(b, 0, b.y1, b.k === 'low' ? '#e6d9bd' : '#ffffff', b.k === 'low' ? 1.1 : 2.6)); if (b.k === 'low') { const long = w > d, n = 6; for (let i = 0; i < n; i++) if (i % 2 === 0) long ? bar(b.x0 + (i + .5) * w / n, b.y1 - .12, cz, w / n, .2, d + .02, '#d99a1c') : bar(cx, b.y1 - .12, b.z0 + (i + .5) * d / n, w + .02, .2, d / n, '#d99a1c'); } }
  }
  for (let x = -30; x <= 30; x += 6) for (const s of [-1, 1]) bar(x, 2.6, s * 20.02, .5, 5.4, .3, '#8d8478');
  for (let z = -18; z <= 18; z += 6) for (const s of [-1, 1]) bar(s * 30.02, 2.6, z, .3, 5.4, .5, '#8d8478');
  for (const [x, z] of [[-29.5, -19.5], [29.5, 19.5], [-29.5, 19.5], [29.5, -19.5], [0, 20.4], [0, -20.4]]) { bar(x, 5.5, z, .22, 11, .22, '#5c5750'); bar(x, 11, z, 2.2, .5, .5, '#4a463f'); for (const o of [-.7, 0, .7]) bar(x + o, 10.95, z - Math.sign(z) * .28, .5, .36, .06, '#fff3cf'); }
  for (const s of [-1, 1]) { const x = s * 17, z = s * 34, c = '#d9822b'; for (const o of [-9, 9]) for (const q of [-3, 3]) bar(x + o, 11, z + q, 1, 22, 1, c); bar(x, 22, z, 34, 1.6, 1.4, c); bar(x, 19, z, 3, 2.4, 3, '#4c4f55'); bar(x, 13, z, .12, 12, .12, '#333'); bar(x, 6.5, z, 6, 2.6, 2.5, TINT[s + 1]); for (const q of [-3, 3]) bar(x, 14, z + q, 18, .8, .6, c); }
  put(merge(lists.box), solid(steel, { roughness: .6, metalness: .15 })); put(merge(lists.crate), solid(wood)); put(merge(lists.wall), solid(concrete)); put(merge(lists.bits), paint); put(merge(lists.drum), metal);
  ground.repeat.set(24, 24); const floor = new T.Mesh(new T.PlaneGeometry(190, 190), new T.MeshStandardMaterial({ map: ground, roughness: .95 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const marks = []; const mark = (x, z, w, d, c) => marks.push(piece(unit, c, x, .006, z, 0, 0, 0, w, .004, d));
  for (const s of [-1, 1]) { const c = s < 0 ? '#3f7fc4' : '#d9782b'; mark(s * 25.9, 0, .16, 38, c); for (let z = -18; z <= 18; z += 2) mark(s * 28, z, 2.2, .1, c); } for (let x = -20; x <= 20; x += 2.4) { mark(x, 10.6, 1.3, .12, '#d9b23a'); mark(-x, -10.6, 1.3, .12, '#d9b23a'); }
  put(merge(marks), paint, false);
  { // sky, sun glow and a far skyline
    const sky = new T.SphereGeometry(200, 32, 20), p = sky.attributes.position, c = new Float32Array(p.count * 3), low = lin('#ffd9a8'), mid = lin('#b9cfe6'), top = lin('#4f8fd0'), glow = lin('#fff2cf'), sd = sun.position.clone().normalize(), t = new T.Color();
    for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)).normalize(), h = Math.max(0, v.y); t.copy(low).lerp(mid, Math.min(1, h * 4)).lerp(top, Math.min(1, Math.max(0, h * 1.5 - .15))).lerp(glow, Math.max(0, v.dot(sd)) ** 18 * .9); t.toArray(c, i * 3); }
    sky.setAttribute('color', new T.BufferAttribute(c, 3)); scene.add(new T.Mesh(sky, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, toneMapped: false })));
    const far = []; for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283 + rnd() * .1, r = 85 + rnd() * 45, h = 8 + rnd() * 26; far.push(piece(unit, ['#8d8078', '#a08e80', '#76706e'][i % 3], Math.cos(a) * r, h / 2, Math.sin(a) * r, 0, a, 0, 9 + rnd() * 12, h, 9 + rnd() * 9)); } put(merge(far), paint, false);
  }
  renderer.shadowMap.needsUpdate = true;

  /* ---- weapons: -z is the muzzle ---- */
  const tube = (r, l, s = 12) => new T.CylinderGeometry(r, r, l, s).rotateX(Math.PI / 2), B = (x, y, z, w, h, d, c, rx = 0) => piece(unit, c, x, y, z, rx, 0, 0, w, h, d), dk = '#24262a', md = '#3b3f45', tan = '#8f7650', wd = '#7a4a24';
  const sight = (y, z) => [B(0, y, z, .05, .02, .1, dk), piece(tube(.028, .1), dk, 0, y + .042, z), piece(tube(.021, .104), '#5a1a14', 0, y + .042, z)];
  const GUN = [
    [B(0, .02, -.06, .05, .085, .34, md), B(0, .03, -.32, .046, .06, .26, tan), piece(tube(.012, .3), dk, 0, .035, -.55), piece(tube(.019, .07), dk, 0, .035, -.7), B(0, -.09, -.13, .034, .17, .06, dk, .28), B(0, -.075, .06, .036, .13, .045, tan, -.35), B(0, .015, .19, .036, .05, .18, dk), B(0, -.01, .28, .04, .12, .05, tan), B(0, .07, -.1, .03, .014, .42, dk), ...sight(.08, -.06)],
    [B(0, .02, -.05, .05, .08, .3, dk), piece(tube(.011, .14), md, 0, .03, -.26), piece(tube(.024, .12), dk, 0, .03, -.36), B(0, -.1, -.14, .03, .2, .045, md, .08), B(0, -.075, .06, .034, .12, .04, dk, -.3), B(0, .02, .16, .02, .03, .2, md), B(0, 0, .26, .034, .1, .03, dk), ...sight(.065, -.04)],
    [B(0, .02, 0, .046, .08, .24, md), piece(tube(.017, .56), dk, 0, .04, -.38), piece(tube(.017, .44), md, 0, .002, -.33), B(0, 0, -.3, .054, .054, .17, wd), B(0, -.06, .1, .036, .1, .05, wd, -.5), B(0, -.015, .24, .038, .085, .22, wd, -.12), B(0, -.02, .35, .04, .11, .02, dk), B(0, .068, -.64, .008, .02, .01, '#c9a227')],
    [B(0, .02, 0, .044, .07, .36, '#46513f'), piece(tube(.013, .66), dk, 0, .035, -.48), piece(tube(.024, .09), dk, 0, .035, -.83), B(0, -.01, -.18, .05, .05, .32, '#46513f'), B(0, -.065, .1, .036, .12, .05, '#46513f', -.4), B(0, -.005, .27, .04, .09, .24, '#46513f'), B(0, .05, .28, .036, .03, .14, '#3a4435'), B(0, -.06, -.02, .03, .07, .09, dk), piece(tube(.026, .24), dk, 0, .105, -.03), piece(tube(.036, .07), dk, 0, .105, -.17), piece(tube(.033, .06), dk, 0, .105, .1), piece(tube(.03, .074), '#38507a', 0, .105, -.17), B(0, .072, -.03, .02, .03, .12, dk)],
    [B(0, .03, -.06, .03, .038, .2, md), B(0, .008, -.05, .028, .02, .17, dk), B(0, -.045, .015, .03, .1, .045, dk, -.2), piece(tube(.008, .03), '#111', 0, .035, -.17)]
  ].map(merge);
  const MUZZLE = [-.74, -.42, -.67, -.88, -.18], FORE = [[-.02, 0, -.32], [-.01, -.06, -.16], [0, -.02, -.3], [0, -.03, -.24], [-.01, -.04, .02]];

  /* ---- soldiers ---- */
  const cap = (r, l, c, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => piece(new T.CapsuleGeometry(r, l, 5, 12), c, x, y, z, rx, ry, rz, sx, sy, sz), ball = (r, c, x, y, z, sx = 1, sy = 1, sz = 1) => piece(new T.SphereGeometry(r, 18, 14), c, x, y, z, 0, 0, 0, sx, sy, sz);
  const SKIN = ['#c48a62', '#8d5a3b', '#e0ac82', '#6f452d'], UL = .28, FL = .27, TH = .45, SH = .47;
  const outfit = (team, skin) => {
    const [shirt, vest, strap, pant] = team ? ['#b5622c', '#5b4632', '#e08a3c', '#6d6250'] : ['#365f8f', '#2f3c4c', '#5da0e0', '#4b5561'], boot = '#2b2420', glove = '#25272b';
    return {
      torso: merge([cap(.135, .14, shirt, 0, .13, 0, 0, 0, 0, 1.12, 1, .84), cap(.16, .16, shirt, 0, .36, 0, 0, 0, 0, 1.16, 1, .8), ball(.082, shirt, -.2, .47, 0), ball(.082, shirt, .2, .47, 0), cap(.055, .05, skin, 0, .55, 0),
        B(0, .34, -.115, .29, .33, .07, vest), B(0, .34, .12, .29, .34, .06, vest), B(-.17, .28, 0, .05, .2, .2, vest), B(.17, .28, 0, .05, .2, .2, vest), B(-.1, .5, 0, .055, .04, .26, vest), B(.1, .5, 0, .055, .04, .26, vest),
        B(-.09, .24, -.165, .07, .12, .045, strap), B(0, .24, -.165, .07, .12, .045, vest), B(.09, .24, -.165, .07, .12, .045, vest), B(.08, .43, -.155, .09, .045, .012, strap), B(0, .35, .2, .27, .34, .13, vest), B(0, .26, .28, .2, .15, .05, vest), B(0, .53, .2, .24, .07, .09, strap), piece(tube(.007, .22), glove, -.13, .56, .16, Math.PI / 2)]),
      head: merge([ball(.098, skin, 0, .09, 0, .92, 1.12, 1), B(0, .02, -.055, .1, .07, .07, skin), ball(.018, skin, 0, .08, -.1, 1, 1.4, 1), ball(.125, vest, 0, .135, .008, .98, .92, 1.1), B(0, .15, -.115, .2, .02, .06, vest), B(-.11, .07, .01, .025, .09, .07, glove), B(.11, .07, .01, .025, .09, .07, glove), B(0, .105, -.1, .15, .045, .03, '#15181d'), B(0, .107, -.116, .13, .03, .008, team ? '#c47a30' : '#4a86b8'), B(0, .2, 0, .05, .02, .28, strap), B(0, .035, -.095, .11, .045, .035, team ? '#4b3a2a' : '#28323e')]),
      hips: merge([cap(.12, .1, pant, 0, 0, 0, 0, 0, Math.PI / 2, 1, 1, .95), B(0, .085, 0, .31, .05, .24, glove), B(.19, -.05, 0, .05, .16, .1, vest), B(-.17, .05, -.06, .06, .09, .1, vest)]),
      upper: merge([cap(.062, UL - .06, shirt, 0, 0, 0), B(.0, .05, 0, .135, .05, .135, strap)]), fore: merge([cap(.047, FL - .06, shirt, 0, .02, 0), cap(.04, .05, glove, 0, -.12, 0), ball(.05, glove, 0, -.165, 0, .85, 1.15, .8)]),
      thigh: merge([cap(.088, TH - .1, pant, 0, 0, 0), B(0, -.02, 0, .19, .035, .19, glove)]), shin: merge([cap(.064, SH - .12, pant, 0, .03, 0), ball(.072, vest, 0, .2, -.02, 1, 1.15, 1), cap(.066, .12, boot, 0, -.13, 0)]), foot: merge([B(0, -.02, -.05, .1, .08, .26, boot), ball(.055, boot, 0, .005, -.15, 1, .8, 1.1), B(0, -.065, -.05, .11, .025, .28, '#171311')])
    };
  };
  const looks = new Map(), look = (t, s) => { const k = t * 4 + s; if (!looks.has(k)) looks.set(k, outfit(t, SKIN[s])); return looks.get(k); };
  const UP = V(0, 1, 0), tmp = V(0, 0, 0), dirv = V(0, 0, 0);
  const bone = (m, a, b) => { m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(UP, dirv.copy(a).sub(b).normalize()); };
  const joint = (a, b, l1, l2, pole) => { const d = b.clone().sub(a); let l = d.length(); const m = (l1 + l2) * .999; if (l > m) { d.multiplyScalar(m / l); b.copy(a).add(d); l = m; } d.normalize(); const c = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - c * c)); tmp.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); return a.clone().addScaledVector(d, c).addScaledVector(tmp, h); };
  const blob = texture(64, 64, x => { const g = x.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  const flashMap = texture(128, 128, x => { x.translate(64, 64); const g = x.createRadialGradient(0, 0, 2, 0, 0, 60); g.addColorStop(0, '#fff'); g.addColorStop(.25, 'rgba(255,220,120,.95)'); g.addColorStop(1, 'rgba(255,120,20,0)'); x.fillStyle = g; x.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, r = i % 2 ? 20 : 60; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); });
  const men = new Map();
  const tag = (name, team) => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.font = '700 34px "Baloo Da 2",sans-serif'; x.textAlign = 'center'; x.lineWidth = 7; x.lineJoin = 'round'; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(name, 128, 38); x.fillStyle = team ? '#ffb266' : '#8cc6ff'; x.fillText(name, 128, 38); x.beginPath(); x.moveTo(118, 50); x.lineTo(138, 50); x.lineTo(128, 62); x.fill(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false, toneMapped: false })); s.scale.set(.2, .05, 1); s.material.sizeAttenuation = false; s.renderOrder = 5; return s; };
  const soldier = (id, team) => {
    const o = look(team, id % 4), root = new T.Group(), m = {}; for (const k of ['torso', 'head', 'hips']) m[k] = new T.Mesh(o[k], paint);
    for (const s of ['L', 'R']) for (const k of ['upper', 'fore', 'thigh', 'shin', 'foot']) m[k + s] = new T.Mesh(o[k], paint);
    m.gun = new T.Mesh(GUN[0], metal); m.flash = new T.Sprite(new T.SpriteMaterial({ map: flashMap, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); m.flash.visible = false;
    root.add(...Object.values(m)); const shade = new T.Mesh(new T.PlaneGeometry(1.15, 1.15), new T.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false })); shade.rotation.x = -Math.PI / 2; scene.add(root, shade);
    return { root, m, shade, team, phase: rnd() * 6, low: 0, fall: 0, flash: 0, kick: 0, lx: 0, lz: 0, vx: 0, vz: 0, muzzle: V(0, 0, 0), tag: null, name: '' };
  };
  // s: { id, team, x, y, z, yaw, pitch, gun, alive, crouch, ads, ground, loading, shield, name, friend, hide }
  const pose = (s, dt) => {
    let q = men.get(s.id); if (q && q.team !== s.team) { drop(q); q = null; } if (!q) { q = soldier(s.id, s.team); q.lx = s.x; q.lz = s.z; men.set(s.id, q); } q.seen = true;
    const { m, root } = q, dx = s.x - q.lx, dz = s.z - q.lz, jump = Math.hypot(dx, dz) > 2; q.lx = s.x; q.lz = s.z;
    if (dt > 0 && !jump) { const k = Math.min(1, dt * 10); q.vx += (dx / dt - q.vx) * k; q.vz += (dz / dt - q.vz) * k; } else if (jump) { q.vx = q.vz = 0; }
    q.fall = s.alive ? 0 : Math.min(3.4, q.fall + dt); root.visible = !s.hide && q.fall < 3.2; q.shade.visible = root.visible && s.ground; q.shade.position.set(s.x, s.y + .012, s.z);
    if (s.friend && s.name !== q.name) { if (q.tag) scene.remove(q.tag); q.tag = tag(s.name, s.team); q.name = s.name; scene.add(q.tag); } if (q.tag) { q.tag.visible = !!s.friend && s.alive; q.tag.position.set(s.x, s.y + (s.crouch ? 1.6 : 2.12), s.z); }
    if (!root.visible) return;
    q.low += ((s.crouch ? 1 : 0) - q.low) * Math.min(1, dt * 12); const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), lx = cy * q.vx - sy * q.vz, lz = sy * q.vx + cy * q.vz, sp = Math.hypot(lx, lz), ux = sp > .1 ? lx / sp : 0, uz = sp > .1 ? lz / sp : 0;
    q.phase += dt * (3.4 + sp * 1.75) * (sp > .25 ? 1 : 0); const go = Math.min(1, sp / 3), stride = Math.min(.4, sp * .085), bob = Math.abs(Math.sin(q.phase)) * .035 * go, hip = .93 - q.low * .37 - go * .03 + bob;
    root.position.set(s.x, s.y, s.z); root.rotation.set(0, s.yaw, 0); const down = Math.min(1, q.fall / .55); if (down) { root.rotation.order = 'YXZ'; root.rotation.x = down * down * 1.5; root.position.y += down * .12; }
    m.hips.position.set(0, hip, 0); m.hips.rotation.set(0, Math.sin(q.phase) * .12 * go - .18, 0);
    const lean = -.1 - q.low * .34 - go * .1 + s.pitch * .32; m.torso.position.set(0, hip + .06, 0); m.torso.rotation.set(lean, -.22, 0); m.torso.updateMatrix();
    const nk = V(0, .59, 0).applyMatrix4(m.torso.matrix); m.head.position.copy(nk); m.head.rotation.set(s.pitch * .75 - .03, 0, s.ads ? -.1 : 0);
    q.kick = Math.max(0, q.kick - dt * 9); const load = s.loading ? 1 : 0; q.load = (q.load || 0) + (load - (q.load || 0)) * Math.min(1, dt * 9);
    const pivot = V(.1, .43, -.02).applyMatrix4(m.torso.matrix), aim = new T.Euler(s.pitch - q.load * .5, q.load * .5, q.load * .35), off = V(.015, s.ads ? .075 : .005, s.gun === 4 ? -.42 : -.26 + q.kick * .05).applyEuler(aim);
    if (m.gun.geometry !== GUN[s.gun]) m.gun.geometry = GUN[s.gun]; m.gun.position.copy(pivot).add(off); m.gun.rotation.copy(aim); m.gun.updateMatrix();
    const hr = V(0, -.07, .07).applyMatrix4(m.gun.matrix), f = FORE[s.gun], hl = V(f[0], f[1] - .03 - q.load * .12 * (1 + Math.sin(q.phase += load * dt * 6)), f[2] + q.load * .14).applyMatrix4(m.gun.matrix);
    for (const [k, x, hand, pole] of [['R', .205, hr, V(.35, -1, .1)], ['L', -.205, hl, V(-.5, -1, -.1)]]) { const a = V(x, .47, 0).applyMatrix4(m.torso.matrix), e = joint(a, hand, UL, FL, pole); bone(m['upper' + k], a, e); bone(m['fore' + k], e, hand); }
    for (const [k, x, o] of [['R', .1, 0], ['L', -.1, Math.PI]]) {
      const p = q.phase + o, a = V(x, hip - .04, 0), sn = Math.sin(p) * stride, still = 1 - go, t = V(x * (1 + .25 * still) + ux * sn, .09 + Math.max(0, Math.cos(p)) * .17 * go, uz * sn + (k === 'L' ? -.14 : .12) * (still + q.low * .7)); if (!s.ground && s.alive) { t.y += k === 'L' ? .34 : .16; t.z += k === 'L' ? -.1 : .16; }
      const kn = joint(a, t, TH, SH, V(x * 1.5, .1, -1)); bone(m['thigh' + k], a, kn); bone(m['shin' + k], kn, t); m['foot' + k].position.copy(t); m['foot' + k].rotation.set(-Math.max(0, -Math.sin(p) * uz) * .5 * go, k === 'R' ? -.15 : .12, 0);
    }
    q.muzzle.set(0, .035, MUZZLE[s.gun]).applyMatrix4(m.gun.matrix); q.flash -= dt; m.flash.visible = q.flash > 0; if (m.flash.visible) m.flash.position.copy(q.muzzle); root.updateMatrixWorld(); q.muzzle.applyMatrix4(root.matrixWorld);
  };
  const drop = q => { scene.remove(q.root, q.shade); if (q.tag) scene.remove(q.tag); };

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
    const q = men.get(id); if (!q) return; q.kick = 1; q.flash = .045; q.m.flash.material.rotation = Math.random() * 6; q.m.flash.scale.setScalar(gun === 2 || gun === 3 ? .62 : .4);
    for (let i = 0; i < ends.length; i += 3) { const e = V(ends[i], ends[i + 1], ends[i + 2]), m = trail[ti = (ti + 1) % trail.length], n = face(e), from = q.root.visible ? q.muzzle.clone() : fast || q.muzzle.clone(); m.userData = { a: from, b: e, t: 0, l: from.distanceTo(e) }; m.visible = true; live.includes(m) || live.push(m); if (n) { spray(e.clone().addScaledVector(n, .04), ends.length > 3 ? 2 : 5, '#d9c6a4', 2.2); const h = holes[hi = (hi + 1) % holes.length]; h.position.copy(e).addScaledVector(n, .006); h.quaternion.setFromUnitVectors(V(0, 0, 1), n); h.visible = true; } }
  };
  const fire2 = new T.Sprite(new T.SpriteMaterial({ map: flashMap, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); fire2.visible = false; scene.add(fire2); let bt = 1;
  const blast = (x, y, z) => { fire2.position.set(x, y + .6, z); fire2.visible = true; bt = 0; const p = V(x, y + .2, z); spray(p, 45, '#5a4c40', 9, 1); spray(p, 30, '#ffb04a', 11, .9); };
  const balls = Array.from({ length: 12 }, () => { const m = new T.Mesh(new T.SphereGeometry(.075, 12, 10), new T.MeshStandardMaterial({ color: '#46542f', roughness: .5 })); m.visible = false; scene.add(m); return m; });

  let W = 1, H = 1; const size = (w, h) => { W = Math.max(1, w); H = Math.max(1, h); renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); };
  let slow = 0;
  return {
    canvas: renderer.domElement, camera, size, fire, blast,
    muzzle: id => men.get(id)?.muzzle, puff: (x, y, z, head) => spray(V(x, y, z), head ? 14 : 7, head ? '#ffd76a' : '#b8372c', 3),
    // fov is for the shorter side being height, so a tall phone screen still sees enough to the sides
    look(pos, yaw, pitch, fov) { camera.position.set(...pos); camera.rotation.set(pitch, yaw, 0, 'YXZ'); const wide = Math.max(1, Math.min(1.35, 1.15 / Math.max(.4, camera.aspect))); const f = Math.min(95, fov * wide); if (Math.abs(camera.fov - f) > .01) { camera.fov = f; camera.updateProjectionMatrix(); } },
    draw(list, nades, dt) {
      if (dt > .026) slow++; else slow = Math.max(0, slow - .5); if (slow > 70 && ratio > .85) { ratio = Math.max(.8, ratio * .82); slow = 0; size(W, H); }
      for (const q of men.values()) q.seen = false; for (const s of list) pose(s, dt); for (const [id, q] of men) if (!q.seen) { drop(q); men.delete(id); }
      balls.forEach((b, i) => { const n = nades[i]; b.visible = !!n; if (n) b.position.set(n[1], n[2], n[3]); });
      for (let i = live.length - 1; i >= 0; i--) { const m = live[i], u = m.userData; u.t += dt * 190; if (u.t > u.l) { m.visible = false; live.splice(i, 1); continue; } const len = Math.min(5, u.l - u.t); m.scale.set(1, 1, Math.max(.01, len)); dirv.copy(u.b).sub(u.a).normalize(); m.position.copy(u.a).addScaledVector(dirv, u.t + len / 2); m.quaternion.setFromUnitVectors(V(0, 0, 1), dirv); }
      for (let i = 0; i < N; i++) { const p = pv[i]; if (p.t <= 0) continue; p.t -= dt; p.v.y -= 9 * dt; pp[i * 3] += p.v.x * dt; pp[i * 3 + 1] = p.t <= 0 ? -50 : Math.max(.02, pp[i * 3 + 1] + p.v.y * dt); pp[i * 3 + 2] += p.v.z * dt; } pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
      bt += dt; if (bt > .28) fire2.visible = false; else { fire2.scale.setScalar(2 + bt * 22); fire2.material.opacity = 1 - bt / .28; }
      renderer.render(scene, camera);
    },
    dispose() { renderer.dispose(); renderer.forceContextLoss?.(); renderer.domElement.remove(); }
  };
}
