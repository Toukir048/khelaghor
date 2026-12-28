// Real human characters (Microsoft Rocketbox, MIT) shared by the 3D games: loading, skeleton posing and voices.
const People = (() => {
  const CAST = {
    soldiers: [{ id: 'karim', name: 'Karim', sex: 'm' }, { id: 'rafi', name: 'Rafi', sex: 'm' }, { id: 'nila', name: 'Nila', sex: 'f' }, { id: 'mitu', name: 'Mitu', sex: 'f' }],
    players: [{ id: 'sakib', name: 'Sakib', sex: 'm' }, { id: 'jony', name: 'Jony', sex: 'm' }, { id: 'tania', name: 'Tania', sex: 'f' }, { id: 'liza', name: 'Liza', sex: 'f' }]
  };
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.append(s); });
  const LIGHT = ['karim', 'rafi', 'nila', 'mitu'], models = {}, waiting = {}; let moves = null, libs = null;
  const base = async () => {
    libs ||= (async () => { if (!window.THREE) await script('js/vendor/three.min.js'); if (!window.GLTFKit) await script('js/vendor/gltf.min.js'); moves = await (await fetch('models/moves.json?v=8')).json(); })();
    try { await libs; } catch (e) { libs = null; throw e; }
  };
  const load = async (list, progress = () => {}) => {
    await base();
    let n = 0; progress(0, list.length);
    await Promise.all(list.map(p => (waiting[p.id] ||= (async () => { try { const r = await fetch(`models/${p.id}${Quality.fast && LIGHT.includes(p.id) ? '_l' : ''}.glb?v=2`); if (!r.ok) throw new Error(p.id); models[p.id] = await new GLTFKit.GLTFLoader().parseAsync(await r.arrayBuffer(), ''); } catch (e) { delete waiting[p.id]; throw e; } })()).then(() => progress(++n, list.length))));
  };

  const LIMB = ['L Clavicle', 'L UpperArm', 'L Forearm', 'L Hand', 'R Clavicle', 'R UpperArm', 'R Forearm', 'R Hand', 'L Thigh', 'L Calf', 'L Foot', 'L Toe0', 'R Thigh', 'R Calf', 'R Foot', 'R Toe0'];
  const ORDER = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...LIMB];
  // A posable person. All positions are metres, standing on y = 0 and facing -z.
  function make(id, tint, kit) {
    const T = THREE, src = models[id], root = new T.Group(), body = GLTFKit.clone(src.scene), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion(); body.rotation.y = Math.PI; root.add(body);
    const mesh = []; body.traverse(o => { if (o.isMesh) mesh.push(o); });
    for (const m of mesh) {
      m.frustumCulled = false; m.receiveShadow = true; m.material = Quality.low ? new T.MeshLambertMaterial({ map: m.material.map, side: m.material.side }) : m.material.clone(); if (m.material.map && Quality.low) m.material.map.anisotropy = 1; m.material.roughness = .82; m.material.metalness = 0; m.material.envMapIntensity = .6; const color = new T.Color(tint);
      m.material.onBeforeCompile = s => { s.uniforms.team = { value: color }; s.fragmentShader = 'uniform vec3 team;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + `if(${kit ? 'vMapUv.x<.5&&vMapUv.y<.5' : '!(vMapUv.x>.5&&vMapUv.y<.5)'}){float hi=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)),lo=min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));diffuseColor.rgb*=mix(team,vec3(1.),${kit ? 'smoothstep(.12,.34,(hi-lo)/max(hi,.02))' : 'smoothstep(.42,.6,(hi-lo)/max(hi,.02))*step(diffuseColor.b,diffuseColor.r)'});}`); }; m.material.customProgramCacheKey = () => 'people' + !!kit;
    }
    root.updateMatrixWorld(true); const find = n => body.getObjectByName('Bip01' + (n ? '_' + n.replace(/ /g, '_') : '')), B = {};
    const node = (n, parent) => { const o = find(n), b = { o, parent, lp: o.position.clone(), lq: o.quaternion.clone(), rl: o.quaternion.clone(), q: o.getWorldQuaternion(Q()), p: o.getWorldPosition(V()) }; b.rq = b.q.clone(); b.inv = b.rq.clone().invert(); b.rp = b.p.clone(); return B[n] = b; };
    const base = { q: new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI), p: V() }; node('', base); const up = { Pelvis: '', Spine: 'Pelvis', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck' };
    for (const n of ORDER) { let p = up[n]; if (p === undefined) { const s = n[0], k = n.slice(2); p = { Clavicle: 'Neck', UpperArm: s + ' Clavicle', Forearm: s + ' UpperArm', Hand: s + ' Forearm', Thigh: 'Pelvis', Calf: s + ' Thigh', Foot: s + ' Calf', Toe0: s + ' Foot' }[k]; } const real = find(n).parent.name.replace('Bip01_', '').replace('Bip01', '').replace(/_/g, ' '); node(n, B[real] || B[p]); }
    const hipY = B[''].rp.y, t1 = Q(), t2 = Q(), v1 = V(), v2 = V(), v3 = V(), m1 = new T.Matrix4(), m2 = new T.Matrix4();
    const fk = b => { b.q.multiplyQuaternions(b.parent.q, b.lq); b.p.copy(b.lp).applyQuaternion(b.parent.q).add(b.parent.p); };
    const setQ = (b, q) => { b.lq.copy(b.parent.q).invert().multiply(q); fk(b); };
    // turn a bone from its resting direction to a new one; delta is a rotation from the resting pose
    const setD = (b, d) => setQ(b, t2.multiplyQuaternions(d, b.rq));
    const frame = (dir, side, out) => { const z = v3.crossVectors(dir, side).normalize(), y = V().crossVectors(z, dir).normalize(); return out.makeBasis(dir, y, z); };
    const seg = { arm: {}, leg: {} };
    for (const s of ['L', 'R']) for (const [k, a, b, c, fwd] of [['arm', 'UpperArm', 'Forearm', 'Hand', -1], ['leg', 'Thigh', 'Calf', 'Foot', 1]]) {
      const A = B[`${s} ${a}`], M = B[`${s} ${b}`], C = B[`${s} ${c}`], d1 = M.rp.clone().sub(A.rp), d2 = C.rp.clone().sub(M.rp), h = V(0, 0, 1).applyQuaternion(M.rq); const toward = V().crossVectors(h, d2); if (toward.z * fwd < 0) h.negate();
      seg[k][s] = { A, M, C, l1: d1.length(), l2: d2.length(), d1: d1.normalize(), d2: d2.normalize(), h };
    }
    const aimBone = (b, rd, rh, d, h) => { frame(rd, rh, m1); const r1 = t1.setFromRotationMatrix(m1).clone(); frame(d, h, m2); setD(b, new T.Quaternion().setFromRotationMatrix(m2).multiply(r1.invert())); };
    const reach = (g, target, pole) => {                    // two-bone reach; pole says where the elbow or knee points
      const a = g.A.p, d = v1.copy(target).sub(a); let l = d.length(); l = Math.max(Math.abs(g.l1 - g.l2) + .01, Math.min((g.l1 + g.l2) * .998, l)); d.normalize(); const c = (g.l1 ** 2 - g.l2 ** 2 + l * l) / (2 * l), hh = Math.sqrt(Math.max(0, g.l1 ** 2 - c * c)), o = v2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), mid = V().copy(d).multiplyScalar(c).addScaledVector(o, hh), end = d.clone().multiplyScalar(l), d1 = mid.clone().normalize(), d2 = end.sub(mid).normalize(), h = V().crossVectors(d1, d2).normalize();
      aimBone(g.A, g.d1, g.h, d1, h); aimBone(g.M, g.d2, g.h, d2, h); fk(g.C);
    };
    const hands = {}; for (const s of ['L', 'R']) { const h = B[s + ' Hand'], w = V(), f = find(s + ' Finger2').getWorldPosition(V()).sub(h.rp).normalize(), t = find(s + ' Finger0').getWorldPosition(V()).sub(h.rp); t.addScaledVector(f, -t.dot(f)).normalize(); hands[s] = { h, f, t, w }; }
    const hand = (s, fingers, thumb) => aimBone(hands[s].h, hands[s].f, hands[s].t, fingers, thumb);
    const curl = (s, a, thumb = .3) => { for (let f = 0; f < 5; f++) for (const j of ['', '1', '2']) { const o = find(`${s} Finger${f}${j}`); if (!o) continue; o.userData.rest ||= o.quaternion.clone(); o.quaternion.copy(o.userData.rest).multiply(t1.setFromAxisAngle(V(0, 0, 1), (f ? (a[f - 1] ?? a) * (j ? 1 : .75) : thumb))); } };
    const sample = (clip, phase, w = 1) => {                // mix a motion-capture clip into the pose; phase runs 0 to 1
      const c = moves.clips[clip], n = c.rows.length, f = ((phase % 1) + 1) % 1 * n, i = Math.floor(f), a = c.rows[i % n], b = c.rows[(i + 1) % n], k = f - i, r = B[''], put = (o, at) => { t1.set(a[at], a[at + 1], a[at + 2], a[at + 3]); t2.set(b[at], b[at + 1], b[at + 2], b[at + 3]); t1.slerp(t2, k); w === 1 ? o.lq.copy(t1) : o.lq.slerp(t1, w); };
      const y = (a[0] + (b[0] - a[0]) * k) / (clip.endsWith('f') ? .9194 : .8952) * hipY; r.lp.y = w === 1 ? y : r.lp.y + (y - r.lp.y) * w; put(r, 1); moves.bones.forEach((m, j) => put(B[m], 5 + j * 4));
    };
    const all = () => { fk(B['']); for (const n of ORDER) fk(B[n]); };
    const write = () => { const r = B['']; r.o.position.copy(r.p).applyAxisAngle(V(0, 1, 0), Math.PI); r.o.quaternion.copy(r.lq); for (const n of ORDER) B[n].o.quaternion.copy(B[n].lq); };
    return { root, B, seg, hipY, sample, all, fk, setD, setQ, reach, hand, curl, write, mesh, shadow(on) { for (const m of mesh) m.castShadow = on; }, dispose() { for (const m of mesh) m.material.dispose(); } };
  }

  /* ---- Bangla voices ---- */
  const LINES = {fire: 5, hurt: 5, kill: 4, head: 2, down: 2, load: 1, nade: 1, tuki: 2, come: 1, found: 1, safe: 1, start: 1, win: 2, lose: 2, goal: 2, miss: 2, kick: 1, six: 2, cut: 3, ouch: 2, home: 2, bite: 2, climb: 2}, clips = {}, lastAt = {}, lastN = {}; let now = null;
  const clip = (ac, k) => clips[k] ||= fetch(`audio/${k}.mp3?v=9`).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => ac.decodeAudioData(b, ok, no))).catch(() => { delete clips[k]; return null; });
  // rank: a more urgent line cuts off a less urgent one. gap: seconds before the same kind of line may repeat.
  const say = async (ac, sex, kind, { rank = 1, gap = 5, volume = 1, pan = 0 } = {}) => {
    if (!ac || !LINES[kind] || !Voices.on) return; const t = performance.now() / 1000; if (t - (lastAt[kind] ?? -99) < gap || now && now.until > t && now.rank >= rank) return; lastAt[kind] = t; const mine = { rank, until: t + 1.4 }, old = now; now = mine;
    let n = 1 + Math.floor(Math.random() * LINES[kind]); if (n === lastN[kind]) n = n % LINES[kind] + 1; lastN[kind] = n;   // not the same line twice running
    const own = await Voices.take(ac, kind), b = own || await clip(ac, `${sex}_${kind}${n}`); if (!b || now !== mine) return; try { old?.node?.stop(); } catch { /* ended */ }
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; if (!own) s.playbackRate.value = .97 + Math.random() * .06; g.gain.value = volume * Store.get('voicevol', 100) / 100; s.connect(g); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p).connect(ac.destination); } else g.connect(ac.destination); s.start(); mine.node = s; mine.until = performance.now() / 1000 + b.duration;
  };
  const warm = (ac, sex, kinds) => { if (ac) for (const k of kinds) for (let i = 1; i <= LINES[k]; i++) clip(ac, `${sex}_${k}${i}`); };
  addEventListener('squadplay-voice', () => { if (!Voices.on) { try { now?.node?.stop(); } catch { /* ended */ } now = null; } });
  return { CAST, load, libs: base, make, say, warm };
})();
