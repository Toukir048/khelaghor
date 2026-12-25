// Photo-based surfaces for the 3D games: colour, bumps and roughness for each material, leaves, grass and the sky.
const Surfaces = (() => {
  const sets = {}, pics = {}, low = matchMedia('(pointer:coarse)').matches;
  const pic = (file, colour) => pics[file] ||= new Promise((ok, no) => new THREE.TextureLoader().load(`textures/${file}.webp`, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (colour) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = low ? 4 : 8; ok(t); }, undefined, () => { delete pics[file]; no(new Error(file)); }));
  const load = (names, extra = []) => Promise.all([...names.map(async n => { if (!sets[n]) sets[n] = await Promise.all([pic(n + '_c', true), pic(n + '_n'), pic(n + '_o')]); }), ...extra.map(async n => { sets[n] = await pic(n, true); })]);
  // paint: vertex colour tints only the paint, not rust and dirt. repeat: tiles for a flat floor, with large patches so the tiling does not show.
  const mat = (name, { repeat, paint, bump = 1, ...more } = {}) => {
    let [map, normalMap, roughnessMap] = sets[name]; if (repeat) [map, normalMap, roughnessMap] = [map, normalMap, roughnessMap].map(t => { const c = t.clone(); c.repeat.set(repeat, repeat); c.needsUpdate = true; return c; });
    const m = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, metalness: 0, envMapIntensity: .5, vertexColors: !repeat, ...more }); if (Store.get('fast', false)) m.normalMap = null; m.normalScale.set(bump, bump); m.userData.own = repeat ? [map, normalMap, roughnessMap] : [];
    if (paint || repeat) { m.onBeforeCompile = s => { s.fragmentShader = paint ? s.fragmentShader.replace('#include <color_fragment>', 'float keep=texture2D(roughnessMap,vRoughnessMapUv).r;diffuseColor.rgb*=mix(vec3(dot(vColor,vec3(.3333))*1.5+.25),vColor,keep);') : s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nvec3 far1=texture2D(map,vMapUv*.137+.31).rgb,far2=texture2D(map,vMapUv*.043).rgb;diffuseColor.rgb*=mix(vec3(1.),(far1/max(dot(far1,vec3(.3333)),.05)*dot(far1,vec3(.3333))*2.+far2*2.)*.62,.42);'); }; m.customProgramCacheKey = () => paint ? 'paint' : 'floor'; }
    return m;
  };
  // The sky lights the scene and is what you see above the walls.
  const sky = (renderer, scene, { bright = 1 } = {}) => { const t = sets.sky; t.mapping = THREE.EquirectangularReflectionMapping; const p = new THREE.PMREMGenerator(renderer), env = p.fromEquirectangular(t).texture; p.dispose(); scene.environment = env; const dome = new THREE.Mesh(new THREE.SphereGeometry(220, 48, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false, color: new THREE.Color(bright, bright, bright) })); dome.scale.x = -1; dome.renderOrder = -1; scene.add(dome); return env; };
  // leaves and grass are lit the same from both sides
  const cut = name => { const m = new THREE.MeshStandardMaterial({ map: sets[name], alphaTest: .42, side: THREE.DoubleSide, roughness: .8, vertexColors: true, envMapIntensity: .8 }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; m.customProgramCacheKey = () => 'cut'; return m; };
  return { load, mat, sky, cut, sets };
})();
