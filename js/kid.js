// Cartoon players for hide and seek, made in code: big head, track suit, running shoes. Kid.make(kit, n) gives one that can be posed.
const Kid = (() => {
  // hair, skin, suit, second colour, eyes; style 0 spiky, 1 cap, 2 pony tail, 3 bob
  const LOOKS = [
    { hair: '#3a2418', skin: '#e8b48c', suit: '#f07a2a', dark: '#c25a14', eye: '#4a3020', style: 0 }, { hair: '#1f1c24', skin: '#c68a62', suit: '#19a08c', dark: '#0f7566', eye: '#2c2018', style: 1 },
    { hair: '#6b3a22', skin: '#f0c39e', suit: '#8a55d6', dark: '#6335a8', eye: '#3b6a4a', style: 2 }, { hair: '#22202c', skin: '#dba27c', suit: '#e8b923', dark: '#b98a0c', eye: '#33241c', style: 3 }
  ], maps = [], round = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  // the face is painted on the head: the middle of the picture is the front
  const face = n => maps[n] ||= (() => {
    const L = LOOKS[n], c = document.createElement('canvas'), W = 1024, H = 512; c.width = W; c.height = H; const x = c.getContext('2d'), girl = n > 1; x.fillStyle = L.skin; x.fillRect(0, 0, W, H); const m = 512;
    const cheek = q => { const g = x.createRadialGradient(q, 318, 4, q, 318, 40); g.addColorStop(0, '#f0705a70'); g.addColorStop(1, '#f0705a00'); x.fillStyle = g; x.fillRect(q - 44, 270, 88, 92); };
    for (const s of [-1, 1]) {
      const e = m + s * 66; cheek(m + s * 98); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(e, 258, 34, 40, 0, 0, 7); x.fill(); x.save(); x.clip(); x.fillStyle = L.eye; x.beginPath(); x.ellipse(e - s * 5, 264, 23, 30, 0, 0, 7); x.fill(); x.fillStyle = '#120c0c'; x.beginPath(); x.ellipse(e - s * 5, 264, 12, 17, 0, 0, 7); x.fill(); x.fillStyle = '#0002'; x.fillRect(e - 40, 216, 80, 16); x.restore(); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(e - 12, 250, 7, 9, 0, 0, 7); x.ellipse(e + 6, 276, 4, 5, 0, 0, 7); x.fill();
      x.strokeStyle = '#1c1210'; x.lineCap = 'round'; x.lineWidth = girl ? 10 : 7; x.beginPath(); x.ellipse(e, 260, 35, 42, 0, Math.PI * 1.12, Math.PI * 1.88); x.stroke(); if (girl) { x.lineWidth = 6; for (const k of [0, 1]) { x.beginPath(); x.moveTo(e + s * (30 - k * 9), 236 - k * 10); x.lineTo(e + s * (44 - k * 9), 224 - k * 12); x.stroke(); } }
      x.strokeStyle = L.hair; x.lineWidth = girl ? 8 : 13; x.beginPath(); x.moveTo(e - s * 28, 204); x.quadraticCurveTo(e + s * 4, 186, e + s * 34, 202); x.stroke();
    }
    x.fillStyle = '#0000001c'; x.beginPath(); x.ellipse(m, 306, 9, 5, 0, 0, 7); x.fill(); x.strokeStyle = '#7a2f28'; x.lineWidth = 6; x.beginPath(); x.moveTo(m - 26, 338); x.quadraticCurveTo(m, 360, m + 26, 338); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.offset.x = -.25; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  })();
  const suitPic = [], badge = n => suitPic[n] ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#fff'; round(x, 8, 8, 112, 112, 24); x.fill(); x.fillStyle = LOOKS[n].dark; x.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 21 : 46; x.lineTo(64 + Math.cos(a) * r, 66 + Math.sin(a) * r); } x.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  function make({ piece, merge }, n, ghost) {
    const T = THREE, L = LOOKS[n], root = new T.Group(), mat = ghost || Quality.mat({ vertexColors: true, roughness: .72, metalness: 0 }), bin = [], own = (g, m) => { bin.push(g); const o = new T.Mesh(g, m); o.castShadow = false; o.receiveShadow = true; return o; };
    const P = (g, c, ...a) => piece(g, c, ...a), sph = (r, c, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => P(new T.SphereGeometry(r, 18, 13), c, x, y, z, rx, ry, rz, sx, sy, sz), cap = (r, l, c, x, y, z, rx = 0, rz = 0) => P(new T.CapsuleGeometry(r, l, 5, 14), c, x, y, z, rx, 0, rz), tor = (r, t, c, x, y, z, rx = 0) => P(new T.TorusGeometry(r, t, 8, 22), c, x, y, z, rx), box = (w, h, d, c, x, y, z, rx = 0, ry = 0, rz = 0) => P(new T.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
    const joint = (up, x, y, z, ...parts) => { const g = new T.Group(); g.position.set(x, y, z); if (parts.length) g.add(own(merge(parts), mat)); up.add(g); return g; };
    // hips, chest, head; it stands on y = 0 and looks along -z
    const hips = joint(root, 0, .66, 0, sph(.155, L.suit, 0, .01, 0, 1.08, .72, .86));
    const lathe = P(new T.LatheGeometry([[.0, 0], [.15, 0], [.166, .03], [.158, .1], [.176, .24], [.19, .33], [.165, .4], [.09, .445], [.075, .46]].map(q => new T.Vector2(...q)), 26), L.suit, 0, 0, 0, 0, 0, 0, 1.04, 1, .76);
    const chest = joint(hips, 0, .05, 0, lathe, P(new T.CylinderGeometry(.168, .162, .045, 26), L.dark, 0, .035, 0, 0, 0, 0, 1.04, 1, .77), tor(.08, .024, L.dark, 0, .455, 0, Math.PI / 2), box(.012, .36, .012, '#f4f4f0', 0, .23, -.139, -.06), sph(.018, '#d8dce0', 0, .4, -.115), ...[-1, 1].flatMap(s => [box(.05, .02, .15, '#ffffff', s * .115, .405, 0, 0, 0, -s * .55)]));
    if (!ghost) { const t = own(new T.PlaneGeometry(.095, .095), Quality.mat({ map: badge(n), transparent: true, roughness: .8 })); t.position.set(-.075, .29, -.139); t.rotation.set(.06, Math.PI + .3, 0); chest.add(t); const back = own(new T.PlaneGeometry(.17, .17), t.material); back.position.set(0, .28, .144); chest.add(back); }
    const head = joint(chest, 0, .47, 0, P(new T.CylinderGeometry(.052, .058, .09, 14), L.skin, 0, .02, 0)), R = .2, cy = .22;
    const skull = own(new T.SphereGeometry(R, 32, 24), ghost || Quality.mat({ map: face(n), roughness: .62 })); head.scale.setScalar(1.14); skull.position.y = cy; skull.scale.set(1, 1.04, .96); head.add(skull); const hair = [], H = (r, x, y, z, sx, sy, sz, rx, ry, rz) => hair.push(sph(r, L.hair, x, cy + y, z, sx, sy, sz, rx, ry, rz)), cone = (r, h, x, y, z, rx, rz) => hair.push(P(new T.ConeGeometry(r, h, 9), L.hair, x, cy + y, z, rx, 0, rz));
    for (const s of [-1, 1]) hair.push(sph(.042, L.skin, s * .198, cy - .012, .005, .5, 1, .8));
    if (L.style === 1) { H(.206, 0, .012, .03, 1.01, 1, 1); hair.push(P(new T.SphereGeometry(.215, 26, 12, 0, 6.3, 0, 1.45), L.dark, 0, cy + .035, .004), P(new T.CylinderGeometry(.15, .15, .018, 24), L.dark, 0, cy + .062, -.165, .12, 0, 0, 1.05, 1, .95), sph(.022, '#ffffff', 0, cy + .252, 0), box(.09, .05, .012, '#ffffff', 0, cy + .115, -.196, .42)); }
    else {
      H(.21, 0, .035, .032, 1.02, 1, .98); for (let i = 0; i < 7; i++) { const a = -1.05 + i * .35; H(.062, Math.sin(a) * .165, .135 + Math.cos(a * 1.4) * .02, -Math.cos(a) * .15, .95, .62, .8, .5, -a, (i % 2 ? .3 : -.3)); }
      if (L.style === 0) for (let i = 0; i < 17; i++) { const a = i * 2.4, q = .045 + i * .0095, x = Math.cos(a) * q, z = Math.sin(a) * q; cone(.058, .15, x * 1.05, .19 + .035 - q * .42, z + .01, z * 4.4 - .22, -x * 5); }
      if (L.style === 2) { H(.075, 0, .1, .215, 1, 1, 1); H(.082, 0, -.02, .262, .85, 1.75, .8, -.22); H(.05, 0, -.15, .268, .8, 1.7, .8, .15); hair.push(tor(.05, .02, L.suit, 0, cy + .085, .205, .35)); for (const s of [-1, 1]) H(.04, s * .178, -.03, -.07, .55, 2.1, .7); }
      if (L.style === 3) for (let i = 0; i < 13; i++) { const a = 1.12 + i / 12 * (Math.PI * 2 - 2.24); H(.075, Math.sin(a) * .162, -.075, -Math.cos(a) * .15 + .015, .85, 1.7, .85, 0, -a, 0); }
    } head.add(own(merge(hair), mat));
    // arms and legs: two parts each, with a round joint in between
    const arms = [-1, 1].map(s => { const up = joint(chest, s * .185, .355, 0, sph(.066, L.suit, 0, -.005, 0), cap(.053, .13, L.suit, s * .004, -.09, 0), ...[0, 1, 2].map(i => box(.012, .024, .062, '#ffffff', s * .054, -.04 - i * .05, 0))), low = joint(up, 0, -.185, 0, sph(.052, L.suit, 0, 0, 0), cap(.045, .1, L.suit, 0, -.075, 0), P(new T.CylinderGeometry(.043, .041, .03, 14), L.dark, 0, -.15, 0), sph(.046, L.skin, 0, -.2, 0, .8, 1.05, 1), sph(.019, L.skin, -s * .012, -.185, -.042, 1, 1.7, 1, .5)); return { up, low }; });
    const legs = [-1, 1].map(s => { const up = joint(hips, s * .083, -.03, 0, sph(.084, L.suit, 0, 0, 0), cap(.073, .17, L.suit, 0, -.13, 0), box(.01, .3, .026, '#ffffff', s * .074, -.14, 0)), low = joint(up, 0, -.29, 0, sph(.07, L.suit, 0, 0, 0), cap(.058, .15, L.suit, 0, -.11, 0), box(.01, .22, .024, '#ffffff', s * .06, -.12, 0), P(new T.CylinderGeometry(.055, .05, .035, 14), L.dark, 0, -.225, 0)), foot = joint(low, 0, -.265, 0, sph(.062, '#f6f6f2', 0, -.012, -.035, .92, .78, 1.75), sph(.055, L.dark, 0, .012, -.012, .9, .75, 1.15), box(.1, .024, .205, '#d6dade', 0, -.056, -.035), box(.05, .012, .06, '#ffffff', 0, .03, -.06, .4)); return { up, low, foot }; });
    let blob = null; if (!ghost) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, '#000a'); g.addColorStop(1, '#0000'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); blob = new T.Mesh(new T.PlaneGeometry(.75, .75), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })); blob.rotation.x = -Math.PI / 2; root.add(blob); bin.push(blob.geometry); }
    let ph = 0, go = 0, px = null, pz = 0, air = 0, dizzy = 0; const mix = (a, b, k) => a + (b - a) * k;
    return {
      root,
      pose({ x, y, z, yaw, pitch = 0, punch = 0, stun = false, ground = true, happy = false }, dt) {
        const sp = px === null || dt <= 0 ? 0 : Math.min(6, Math.hypot(x - px, z - pz) / dt); px = x; pz = z; go += (Math.min(1, sp / 3.4) - go) * Math.min(1, dt * 10); ph += dt * (3 + sp * 2.35); air += ((ground ? 0 : 1) - air) * Math.min(1, dt * 14); dizzy += ((stun ? 1 : 0) - dizzy) * Math.min(1, dt * 8); const t = performance.now() / 1000, s = Math.sin(ph), c = Math.cos(ph), rest = Math.sin(t * 2) * .02;
        root.position.set(x, y, z); root.rotation.y = yaw; if (blob) { blob.position.y = .015 - y; blob.scale.setScalar(Math.max(.4, 1 - y * .3)); }
        hips.position.y = .66 + Math.abs(c) * .045 * go - .02 * go; hips.rotation.set(-.16 * go, 0, c * .05 * go + dizzy * Math.sin(t * 5) * .1); chest.rotation.set(-.05 * go + rest, -s * .2 * go, 0); head.rotation.set(Math.max(-.6, Math.min(.6, pitch * .7)) + .16 * go + dizzy * .3, s * .1 * go, dizzy * Math.sin(t * 6) * .28 + Math.sin(t * .9) * .03);
        legs.forEach((l, i) => { const k = i ? -1 : 1, f = s * k; l.up.rotation.set(mix(f * .95 * go + .12 * go, i ? .8 : -.35, air), 0, k * -.02); l.low.rotation.x = mix(-(.12 + Math.max(0, -Math.cos(ph + (i ? Math.PI : 0))) * 1.35) * go - .02, i ? -1.1 : -.7, air); l.foot.rotation.x = mix(Math.max(-.2, -f * .35) * go, -.35, air); });
        arms.forEach((a, i) => { const k = i ? 1 : -1, f = -s * (i ? -1 : 1); a.up.rotation.set(mix(f * .95 * go + rest, 1.1, air) + (happy ? 2.6 + Math.sin(t * 7) * .15 : 0), 0, k * (.13 + .12 * go + air * .6)); a.low.rotation.set(.14 + 1.25 * go + air * .4, 0, 0); });
        if (punch > 0) { const w = punch < .3 ? punch / .3 : 1 - (punch - .3) / .7, u = punch < .18 ? -punch / .18 * .5 : w, a = arms[1]; chest.rotation.y += u * .55; chest.rotation.x -= w * .1; a.up.rotation.set(1.52 * Math.max(0, w) + Math.min(0, u), 0, .1 * (1 - w)); a.low.rotation.x = 1.5 * (1 - Math.max(0, w)); arms[0].up.rotation.x = .75 * w; arms[0].low.rotation.x = 1.6 * w; }
        if (dizzy > .05) arms.forEach((a, i) => { a.up.rotation.z += (i ? 1 : -1) * dizzy * .5; });
      },
      dispose() { for (const g of bin) g.dispose(); }
    };
  }
  return { LOOKS, make };
})();
