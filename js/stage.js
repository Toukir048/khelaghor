// Draws a three.js scene with the C++ scene engine (engine/stage.wasm). The game goes on using three.js for its shapes, materials and
// poses; this file passes them on and stands in for three.js's own renderer. Stage.can is false on phones without WebGL 2.
const Stage = (() => {
  const V = 3, B = { BASIC: 1, MAP: 2, EMAP: 4, NOR: 8, ROU: 16, BUMP: 32, TINTED: 64, STUFF: 128, HAIR: 256, TWO: 512, GLASS: 1024, OVER: 2048, THIN: 4096, LIFT: 8192, NOFOG: 16384, RAW: 32768, CUT: 65536, PACK: 131072, MIRROR: 262144, ADD: 524288 }, ITEM = 17, MAT = 24;
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.append(s); });
  const byte = v => Math.max(0, Math.min(255, Math.round(v)));
  const make = async () => {
    const T = THREE, canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('no WebGL 2');
    if (!window.SquadStage) await script('engine/stage.js?v=' + V); const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), code = { locateFile: f => `engine/${f}?v=${V}`, print: () => {}, printErr: t => console.error(t) };
    let E = null, gone = false, over = false, shapes = new WeakMap(), pics = new WeakMap(), signs = new Map(), freeS = [], freeP = [], nextS = 0, nextP = 0, plan = null, casters = '', known = 0;
    const boot = async () => { const M = await SquadStage(code); M.GL.makeContextCurrent(M.GL.registerContext(gl, { majorVersion: 2, minorVersion: 0, enableExtensionsByDefault: true })); E = M; shapes = new WeakMap(); pics = new WeakMap(); signs = new Map(); freeS = []; freeP = []; nextS = nextP = 0; casters = ''; known = 0; E._start(Quality.level); E._screen(canvas.width, canvas.height); if (plan) lamps(plan); };
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); gone = true; }); canvas.addEventListener('webglcontextrestored', async () => { if (over) return; try { await boot(); gone = false; } catch (e) { console.error(e); } });
    const put = b => { const at = E._room_for(b.byteLength); E.HEAPU8.set(new Uint8Array(b.buffer || b, b.byteOffset || 0, b.byteLength), at); return at; };
    // A shape is packed once and forgotten when three.js lets go of it.
    const shape = (g, skin) => {
      let s = shapes.get(g); if (s !== undefined) return s; s = freeS.length ? freeS.pop() : nextS++; shapes.set(g, s); const A = g.attributes, P = A.position, N = A.normal, U = A.uv, C = A.color, S = A.stuff, L = A.local, kind = skin ? 2 : S ? 1 : 0, st = kind === 1 ? 44 : kind === 2 ? 36 : 28, n = P.count, b = new ArrayBuffer(n * st), f = new Float32Array(b), u8 = new Uint8Array(b), i8 = new Int8Array(b), w = st / 4;
      for (let i = 0; i < n; i++) {
        const o = i * w, q = i * st; f[o] = P.getX(i); f[o + 1] = P.getY(i); f[o + 2] = P.getZ(i); if (N) { i8[q + 12] = N.getX(i) * 127; i8[q + 13] = N.getY(i) * 127; i8[q + 14] = N.getZ(i) * 127; } if (U) { f[o + 4] = U.getX(i); f[o + 5] = U.getY(i); } u8[q + 24] = C ? byte(Math.sqrt(C.getX(i)) * 255) : 255; u8[q + 25] = C ? byte(Math.sqrt(C.getY(i)) * 255) : 255; u8[q + 26] = C ? byte(Math.sqrt(C.getZ(i)) * 255) : 255; u8[q + 27] = 255;
        if (kind === 1) { u8[q + 28] = byte(S.getX(i) * 255); u8[q + 29] = byte(S.getY(i) * 255); u8[q + 30] = byte(S.getZ(i)); f[o + 8] = L.getX(i); f[o + 9] = L.getY(i); f[o + 10] = L.getZ(i); }
        else if (kind === 2) { const J = A.skinIndex, W = A.skinWeight, t = W.getX(i) + W.getY(i) + W.getZ(i) + W.getW(i) || 1; u8[q + 28] = J.getX(i); u8[q + 29] = J.getY(i); u8[q + 30] = J.getZ(i); u8[q + 31] = J.getW(i); u8[q + 32] = byte(W.getX(i) / t * 255); u8[q + 33] = byte(W.getY(i) / t * 255); u8[q + 34] = byte(W.getZ(i) / t * 255); u8[q + 35] = byte(W.getW(i) / t * 255); }
      }
      g.boundingSphere || g.computeBoundingSphere(); const c = g.boundingSphere.center, X = g.index, ix = X ? Uint32Array.from(X.array) : null, v = put(new Uint8Array(b)), x = ix ? put(new Uint8Array(ix.buffer)) : 0; E._shape(s, kind, v, n, x, ix ? ix.length : 0, c.x, c.y, c.z, g.boundingSphere.radius); E._let_go(v); if (x) E._let_go(x);
      const M = E, end = () => { g.removeEventListener('dispose', end); if (M !== E || shapes.get(g) !== s) return; shapes.delete(g); E._drop_shape(s); freeS.push(s); }; g.addEventListener('dispose', end); return s;
    };
    const wraps = w => w === T.RepeatWrapping ? gl.REPEAT : w === T.MirroredRepeatWrapping ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
    const pic = (t, soft) => {
      if (!t) return -1; let p = pics.get(t); const im = t.image; if (p && p.v === t.version) return p.i; if (!im || !(im.width || im.videoWidth) || im.complete === false) return p ? p.i : -1; const first = !p; if (first) { p = { i: freeP.length ? freeP.pop() : nextP++, v: -1 }; pics.set(t, p); } p.v = t.version;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, E.GL.textures[E._new_texture(p.i)]); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, t.flipY); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!soft); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); const colour = t.colorSpace === T.SRGBColorSpace && !soft, kind = colour ? gl.SRGB8_ALPHA8 : gl.RGBA8;
      if (im.data) gl.texImage2D(gl.TEXTURE_2D, 0, kind, im.width, im.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(im.data.buffer, im.data.byteOffset, im.data.byteLength)); else gl.texImage2D(gl.TEXTURE_2D, 0, kind, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wraps(t.wrapS)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wraps(t.wrapT)); if (aniso && t.anisotropy > 1 && !soft) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, t.anisotropy)); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      if (first) { const M = E, end = () => { t.removeEventListener('dispose', end); if (M !== E || pics.get(t) !== p) return; pics.delete(t); E._drop_texture(p.i); freeP.push(p.i); }; t.addEventListener('dispose', end); } return p.i;
    };
    const lamps = q => { plan = q; if (!E) return; const l = put(new Float32Array(q.lamps)), w = put(new Float32Array(q.walls)); E._lamps(l, q.lamps.length / 5, w, q.walls.length / 7, q.width, q.depth); E._let_go(l); E._let_go(w); };
    const spot = new T.Vector3(), tint = new T.Color(), info = { reset() {}, render: { calls: 0, triangles: 0 } };
    const render = (scene, camera, dt = .016) => {
      if (!E || gone || over) return; scene.updateMatrixWorld(); camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      const list = [], matAt = new Map(), skins = [], names = [], light = new Float32Array(40), P = camera.projectionMatrix.elements; let still = '', again = false;
      const see = o => {
        if (!o.visible) return; if (o.isMesh) { if (o.material.visible !== false && o.geometry.attributes.position.count) list.push(o); } else if (o.isSprite) { spot.setFromMatrixPosition(o.matrixWorld).project(camera); if (spot.z < 1 && Math.abs(spot.x) < 1.1 && Math.abs(spot.y) < 1.1) names.push({ t: o.material.map, x: spot.x, y: spot.y, w: o.scale.x * P[0], h: o.scale.y * P[5] }); }
        else if (o.isHemisphereLight) { for (const [k, c] of [[0, o.color], [3, o.groundColor]]) { light[k] += c.r * o.intensity; light[k + 1] += c.g * o.intensity; light[k + 2] += c.b * o.intensity; } }
        else if (o.isDirectionalLight) { spot.setFromMatrixPosition(o.matrixWorld).normalize(); light.set([o.color.r * o.intensity, o.color.g * o.intensity, o.color.b * o.intensity, spot.x, spot.y, spot.z], 6); }
        else if (o.isPointLight && o.userData.glow) { spot.setFromMatrixPosition(o.matrixWorld); light.set([o.color.r * o.intensity, o.color.g * o.intensity, o.color.b * o.intensity, spot.x, spot.y, spot.z, o.distance, o.decay], 12); }
        for (const c of o.children) see(c);
      }; see(scene); if (!light[18]) { light[18] = 1; light[19] = 2; } const f = scene.fog, bg = scene.background; if (f) { tint.copy(f.color).convertLinearToSRGB(); light.set([tint.r, tint.g, tint.b, f.near, f.far], 20); } light[25] = renderer.toneMappingExposure || 1; light[26] = renderer.lamp ?? 5; if (bg?.isColor) { tint.copy(bg).convertLinearToSRGB(); light.set([tint.r, tint.g, tint.b], 27); }
      const n = Math.min(list.length, 900), items = new Float32Array(n * ITEM), mats = [];
      for (let i = 0; i < n; i++) {
        const o = list[i], m = o.material, e = o.matrixWorld.elements; let k = matAt.get(m); if (k === undefined) { k = matAt.size; matAt.set(m, k); mats.push(m); } let s = -1; if (o.isSkinnedMesh) { s = skins.indexOf(o.skeleton); if (s < 0) { s = skins.length; skins.push(o.skeleton); } if (s > 15) continue; }
        const g = shape(o.geometry, s >= 0), at = i * ITEM, flags = (o.castShadow ? 1 : 0) | (o.userData.still ? 2 : 0) | (o.userData.cull ? 4 : 0); if ((flags & 3) === 3) still += g + ','; items[at] = g; items[at + 1] = k; items[at + 2] = s; items[at + 3] = flags; items[at + 4] = o.renderOrder; items.set([e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]], at + 5);
      }
      const M = new Float32Array(Math.min(384, mats.length) * MAT); mats.slice(0, 384).forEach((m, i) => {
        const basic = m.isMeshBasicMaterial, key = m.customProgramCacheKey?.() || '', stuff = key.endsWith('stuff'), hair = key === 'avhair', map = pic(m.map), em = m.emissive, ei = em ? m.emissiveIntensity : 0, nor = m.normalMap ? pic(m.normalMap) : -1, bump = nor < 0 && m.bumpMap ? pic(m.bumpMap) : -1, rou = stuff ? pic(renderer.grain) : m.roughnessMap ? pic(m.roughnessMap) : -1;
        let b = 0; if (basic) b |= B.BASIC; if (map >= 0) b |= B.MAP; if (m.emissiveMap && map >= 0) b |= B.EMAP; if (nor >= 0) b |= B.NOR; if (bump >= 0) b |= B.BUMP; if (stuff && rou >= 0) b |= B.STUFF; else if (rou >= 0) b |= B.ROU; if (hair && map >= 0) b |= B.HAIR; if (m.vertexColors) b |= B.TINTED; if (m.side === T.DoubleSide) b |= B.TWO; if (m.transparent) b |= B.GLASS; if (!m.depthTest) b |= B.OVER; if (!m.depthWrite) b |= B.THIN; if (m.polygonOffset) b |= B.LIFT; if (m.fog === false) b |= B.NOFOG; if (m.toneMapped === false) b |= B.RAW; if (m.alphaTest > 0) b |= B.CUT; if (m.userData.pack && nor >= 0) b |= B.PACK; if (m.userData.mirror) b |= B.MIRROR; if (m.blending === T.AdditiveBlending) b |= B.ADD;
        const r = m.bumpMap?.repeat, tip = m.userData.tip, glow = m.userData.glow; M.set([b, map, nor >= 0 ? nor : bump, rou, m.color.r, m.color.g, m.color.b, m.opacity, em ? em.r * ei : 0, em ? em.g * ei : 0, em ? em.b * ei : 0, m.roughness ?? 1, m.metalness ?? 0, nor >= 0 ? m.normalScale.x : m.bumpScale ?? 1, r?.x || 1, r?.y || 1, tip?.r || 0, tip?.g || 0, tip?.b || 0, glow?.r || 0, glow?.g || 0, glow?.b || 0, m.polygonOffsetFactor || 0, 0], i * MAT);
      });
      if (still !== casters) { casters = still; again = true; } const H = E.HEAPF32; H.set(items, E._items_in() >> 2); H.set(M, E._mats_in() >> 2); H.set(light, E._light_in() >> 2); const S = E._skins_in() >> 2; skins.slice(0, 16).forEach((s, i) => { s.update(); H.set(s.boneMatrices.subarray(0, 32 * 16), S + i * 512); });
      const La = E._labels_in() >> 2; names.slice(0, 12).forEach((q, i) => H.set([pic(q.t, true), q.x, q.y, q.w, q.h], La + i * 5)); if (matAt.size > known) { known = matAt.size; E._ready(n); }
      const c = camera, u = scene.userData.eye || c.position, r = E._frame(dt, c.position.x, c.position.y, c.position.z, c.rotation.y, c.rotation.x, c.rotation.z, c.fov * Math.PI / 180, c.far, n, Math.min(16, skins.length), Math.min(12, names.length), again ? 1 : 0, u.x, u.z), h = E.HEAPU8, int = o => h[r + o] | h[r + o + 1] << 8 | h[r + o + 2] << 16; info.render.calls = int(0); info.render.triangles = int(4);
    };
    // everything goes to the graphics chip while the game loads: a picture or a shape sent in the middle of a run stops the game for a moment
    const warm = (scene, camera, at = [[0, 0]]) => {
      if (!E || gone || over) return; const was = [], P = camera.position.clone(), R = camera.rotation.clone(), fov = camera.fov; scene.traverse(o => { if (!o.visible && (o.isMesh || o.isGroup)) { was.push(o); o.visible = true; } });
      try { camera.fov = 100; camera.updateProjectionMatrix(); for (const [x, z] of at) for (let i = 0; i < 4; i++) { camera.position.set(x, 1.5, z); camera.rotation.set(0, i * Math.PI / 2, 0); render(scene, camera, .001); } } finally { for (const o of was) o.visible = false; camera.position.copy(P); camera.rotation.copy(R); camera.fov = fov; camera.updateProjectionMatrix(); casters = null; }
    };
    await boot(); let ratio = 1;
    const renderer = {
      domElement: canvas, shadowMap: {}, info, toneMappingExposure: 1, grain: null, lamps, render, warm, spray: (p, n, c, power, up = 1) => E?._spray(p.x, p.y, p.z, n, c.r, c.g, c.b, power, up, .035),
      setPixelRatio(k) { ratio = k; }, setSize(w, h) { canvas.width = Math.max(1, Math.round(w * ratio)); canvas.height = Math.max(1, Math.round(h * ratio)); E?._screen(canvas.width, canvas.height); }, clearDepth() {}, dispose() { over = true; E = null; gl.getExtension('WEBGL_lose_context')?.loseContext(); }, forceContextLoss() {}
    };
    return renderer;
  };
  const api = { can: !!window.WebAssembly && !!window.WebGL2RenderingContext, async make() { try { return await make(); } catch (e) { console.warn(e); api.can = false; return null; } } };
  return api;
})();
