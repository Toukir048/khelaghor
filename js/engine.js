// Loads the C++ engine (engine/engine.wasm) and passes the match on to it: maps, soldiers, weapons, name tags and effects.
// Engine.can is false on phones without WebGL 2; Fire Circle then draws with three.js as before.
const Engine = (() => {
  const NAMES = ['yard', 'town', 'village'], V = 1, CODE = 2, SOLDIER = 60, TAGS = 70, files = {}, live = new Map(), tags = new Map();
  let E = null, gl = null, canvas = null, list = null, booting = null, chain = Promise.resolve(), shown = -1, want = -1, size = 0, aniso = null, dead = false, lookNow = [1, 1, 1.7];
  const get = async (src, kind) => { const r = await fetch(src); if (!r.ok) throw new Error(src); return r[kind](); };
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.append(s); });
  const upload = (slot, im, { colour = true, wrap = true, mips = true, soft = false } = {}) => {
    const t = E.GL.textures[E._new_texture(slot)]; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, soft); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, colour ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); if (mips) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    if (aniso && colour && mips) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Quality.low ? 2 : Quality.fast ? 4 : 8);
  };
  const put = bytes => { const at = E._room_for(bytes.byteLength); E.HEAPU8.set(new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength), at); return at; };
  const half = v => THREE.DataUtils.toHalfFloat(v), byte = v => Math.max(0, Math.min(255, Math.round(v)));
  const still = (g, only) => {                               // a weapon: one point after the other, coloured
    const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, X = only ? g.index : null, n = X ? X.count : P.count, b = new ArrayBuffer(n * 24), f = new Float32Array(b), i8 = new Int8Array(b), u8 = new Uint8Array(b);
    for (let j = 0; j < n; j++) { const i = X ? X.getX(j) : j; f[j * 6] = P.getX(i); f[j * 6 + 1] = P.getY(i); f[j * 6 + 2] = P.getZ(i); i8[j * 24 + 12] = N.getX(i) * 127; i8[j * 24 + 13] = N.getY(i) * 127; i8[j * 24 + 14] = N.getZ(i) * 127; u8[j * 24 + 20] = byte(C.getX(i) * 200); u8[j * 24 + 21] = byte(C.getY(i) * 200); u8[j * 24 + 22] = byte(C.getZ(i) * 200); u8[j * 24 + 23] = 200; } return [b, n];
  };
  const boot = async () => {
    canvas ||= document.createElement('canvas'); gl = canvas.getContext('webgl2', { alpha: false, antialias: !Quality.low, powerPreference: 'high-performance' }); if (!gl) throw new Error('no WebGL 2');
    if (!window.SquadEngine) await script('engine/engine.js?v=' + CODE); const M = await SquadEngine({ locateFile: f => `engine/${f}?v=${CODE}`, print: () => {}, printErr: t => console.error(t) });
    M.GL.makeContextCurrent(M.GL.registerContext(gl, { majorVersion: 2, minorVersion: 0, enableExtensionsByDefault: true })); E = M; aniso = gl.getExtension('EXT_texture_filter_anisotropic'); E._start(); size = E._man_size(); live.clear(); tags.clear(); shown = -1; E._screen(canvas.width, canvas.height);
    list ||= await get(`engine/pictures.json?v=${V}`, 'json'); api.dressed = false;
  };
  const picture = async i => {
    if (live.has(i)) return; const [src, kind, flip, wrap] = list.pictures[i], b = await get(src, 'blob'); let im = await createImageBitmap(b, { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const most = /sky|mask|card/.test(src) ? 4096 : kind === 'n' ? Quality.low ? 256 : Quality.touch ? 512 : 1024 : Quality.low ? 512 : 1024;
    if (im.width > most) { const s = await createImageBitmap(im, { resizeWidth: most, resizeHeight: Math.round(im.height * most / im.width), resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); im.close(); im = s; } if (live.has(i) || !E) return im.close(); upload(i, im, { colour: kind === 'c', wrap: !!wrap }); im.close(); live.set(i, 1);
  };
  const file = n => files[n] ||= (async () => new Uint8Array(await new Response((await get(`engine/${NAMES[n]}.bin?v=${V}`, 'blob')).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))().catch(e => { delete files[n]; throw e; });
  const open = async n => {
    if (n !== want || n === shown || !E) return; const use = list.use[NAMES[n]], [bytes] = await Promise.all([file(n), ...use.map(picture)]); if (n !== want || !E) return;
    E._open_map(put(bytes)); shown = n; for (const i of [...live.keys()]) if (!use.includes(i)) { E._drop_texture(i); live.delete(i); } E._look_of(...lookNow);
  };
  const api = {
    can: !!window.WebAssembly && !!window.DecompressionStream && !!window.WebGL2RenderingContext, get at() { return shown; }, get canvas() { return canvas; }, dressed: false,
    start: () => booting ||= boot().then(() => {
      const own = canvas; own.addEventListener('webglcontextlost', e => { e.preventDefault(); if (own === canvas) dead = true; }); own.addEventListener('webglcontextrestored', async () => { if (own !== canvas) return; try { const n = want; await boot(); dead = false; api.dress(); await api.load(n); } catch (e) { console.error(e); } });
    }).catch(e => { booting = null; api.can = false; throw e; }),
    // Leaving the game gives the graphics memory back.
    rest() { if (!E) return; const g = gl; E = gl = canvas = booting = null; shown = want = -1; api.dressed = false; live.clear(); tags.clear(); chain = Promise.resolve(); g.getExtension('WEBGL_lose_context')?.loseContext(); },
    load(n) { want = n; return chain = chain.catch(() => {}).then(() => api.start()).then(() => open(n)); },
    // Hands over the soldiers and weapons once the models are there.
    dress(cast = api.cast, guns = api.guns, thin = api.thin) {
      Object.assign(api, { cast, guns, thin }); if (!E || api.dressed || !cast) return; api.dressed = true;
      cast.forEach((mesh, who) => {
        const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, J = g.attributes.skinIndex, W = g.attributes.skinWeight, b = new ArrayBuffer(P.count * 28), f = new Float32Array(b), i8 = new Int8Array(b), u8 = new Uint8Array(b), u16 = new Uint16Array(b);
        for (let i = 0; i < P.count; i++) { f[i * 7] = P.getX(i); f[i * 7 + 1] = P.getY(i); f[i * 7 + 2] = P.getZ(i); i8.set([N.getX(i) * 127, N.getY(i) * 127, N.getZ(i) * 127, 0], i * 28 + 12); u16[i * 14 + 8] = half(U.getX(i)); u16[i * 14 + 9] = half(U.getY(i)); u8.set([J.getX(i), J.getY(i), J.getZ(i), J.getW(i)], i * 28 + 20); const w = [W.getX(i), W.getY(i), W.getZ(i), W.getW(i)], s = w[0] + w[1] + w[2] + w[3] || 1; u8.set(w.map(q => Math.round(q / s * 255)), i * 28 + 24); }
        upload(SOLDIER + who, mesh.material.map.image, {}); const ix = Uint32Array.from(g.index.array), v = put(new Uint8Array(b)), x = put(new Uint8Array(ix.buffer)); E._man_mesh(who, v, P.count, x, ix.length, SOLDIER + who); E._let_go(v); E._let_go(x);
      });
      for (const [from, all, only] of [[0, guns, false], [8, thin, true]]) all.forEach((g, k) => { const [b, n] = still(g, only), at = put(new Uint8Array(b)); E._gun_mesh(from + k, at, n); E._let_go(at); });
    },
    size(w, h) { if (!canvas) return; canvas.width = w; canvas.height = h; E?._screen(w, h); },
    look(q, fine, light) { lookNow = [q, fine ? 1 : 0, light]; if (E) E._look_of(...lookNow); },
    shot: (a, b) => E?._shot(a.x, a.y, a.z, b.x, b.y, b.z), hole: (p, n) => E?._hole(p.x, p.y, p.z, n.x, n.y, n.z), blast: (x, y, z) => E?._blast(x, y, z), splat: (p, dx, dz, big, c, clouds, drops) => E?._splat(p.x, p.y, p.z, dx, dz, big, c.r, c.g, c.b, clouds, drops), spray: (p, n, c, power, up = 1, s = .035) => E?._spray(p.x, p.y, p.z, n, c.r, c.g, c.b, power, up, s),
    // men: [{ who, team, gun, x, y, z, flash, turn, muzzle, mesh, hand }], mesh being the posed three.js body and hand the weapon. own: the same for first person.
    draw(dt, cam, men, balls, labels, own) {
      if (!E || dead) return null; if (shown !== want) men = balls = labels = own = null;
      const H = () => E.HEAPF32; let at = E._men_in() >> 2; const write = (m, slot) => { const h = H(), o = at + slot * size, e = m.hand.matrixWorld.elements; m.mesh.skeleton.update(); h.set([m.who, m.team, m.gun, 1, m.x, m.y, m.z, m.flash, m.muzzle.x, m.muzzle.y, m.muzzle.z, m.turn, e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]], o); h.set(m.mesh.skeleton.boneMatrices.subarray(0, 54 * 16), o + 24); };
      men?.slice(0, 24).forEach(write); if (own) write(own, 24); if (balls?.length) { const o = E._balls_in() >> 2; balls.slice(0, 12).forEach((b, i) => H().set([b[1], b[2], b[3]], o + i * 3)); }
      if (labels?.length) { const o = E._labels_in() >> 2; labels.slice(0, 12).forEach((l, i) => { let t = tags.get(l.id); if (!t || t.im !== l.im) { t = { im: l.im, slot: t?.slot ?? TAGS + tags.size % 16 }; tags.set(l.id, t); upload(t.slot, l.im, { colour: false, wrap: false, soft: true }); } H().set([t.slot, l.x, l.y, l.w, l.h], o + i * 5); }); }
      if (shown !== want || shown < 0) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(.16, .2, .24, 1); gl.clear(gl.COLOR_BUFFER_BIT); return [0, 0]; }
      const s = own?.sun || { x: 0, y: 1, z: 0 }, r = E._frame(dt, cam.position.x, cam.position.y, cam.position.z, cam.rotation.y, cam.rotation.x, cam.rotation.z, cam.fov * Math.PI / 180, Math.min(24, men.length), Math.min(12, balls.length), Math.min(12, labels.length), own ? 1 : 0, s.x, s.y, s.z, own?.lit || 0, (own?.fov || 60) * Math.PI / 180) >> 2; const n = o => E.HEAPU8[r * 4 + o] | E.HEAPU8[r * 4 + o + 1] << 8 | E.HEAPU8[r * 4 + o + 2] << 16; return [n(0), n(4)];
    }
  };
  return api;
})();
