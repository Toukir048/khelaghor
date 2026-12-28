// Who a player is: one of the six characters and the colours they wear. A look is a short text, "k.boy.0.3.0.0.0.0"; whatever comes from
// storage or from another player is checked first. Looks of older versions become one of the six.
const Wardrobe = (() => {
  const KIDS = {
    boy: { name: 'Boy', style: 'Classic', girl: 0, skin: '#ffcdb0', hair: '#1c1a20', eye: '#5a3a30', top: '#1f58da', bottom: '#24252c', shoes: '#2463dc', white: '#f6f6fa', dark: '#17171c' },
    girl: { name: 'Girl', style: 'Classic', girl: 1, skin: '#ffd0b6', hair: '#3b2622', eye: '#6b3d33', top: '#ff8cc2', bottom: '#f8f5fb', shoes: '#ff86ba', ribbon: '#ff7fb8' },
    grey: { name: 'Hoodie Boy', style: 'Grey', girl: 0, skin: '#ffcdb0', hair: '#827e8a', eye: '#5b3a30', top: '#9494a0', bottom: '#212127', shoes: '#2c2c34' },
    cool: { name: 'Cool Boy', style: 'Street', girl: 0, skin: '#ffcaaa', hair: '#231d1e', eye: '#4a3028', top: '#222228', bottom: '#212127', shoes: '#2a2a31' },
    cute: { name: 'Cute Girl', style: 'Kawaii', girl: 1, skin: '#ffd3bc', hair: '#322121', eye: '#5d342c', top: '#faf7fc', bottom: '#f5f2f9', shoes: '#cdb7f0', ribbon: '#b69be9', ribbon2: '#ffb0d2' },
    goth: { name: 'Stylish Girl', style: 'Gothic', girl: 1, skin: '#ffd0b8', hair: '#271c22', eye: '#6a55b8', top: '#1e1a28', bottom: '#211b2d', shoes: '#1f1c26', ribbon: '#8246da', ribbon2: '#e08be2' }
  }, IDS = Object.keys(KIDS), COST = { cool: 200, cute: 200, goth: 250 };
  const SKIN = ['', '#ffe6d8', '#f6c9a8', '#e2a87f', '#c4845a', '#9a6341', '#744629'], HAIR = ['', '#1c1a20', '#3b2622', '#6e4327', '#b0743a', '#e6c06c', '#a83a2a', '#827e8a', '#ececf2', '#3560c4', '#8a4fc0', '#e5689f'];
  const EYES = ['', '#5a3a30', '#8a5a34', '#5f8a4c', '#3f7fc0', '#7a5fd0', '#c04c5c'], CLOTH = ['', '#f8f7fb', '#222228', '#9494a0', '#d6332f', '#f07f2c', '#f4c534', '#3aa254', '#17a093', '#3fa2ee', '#1f58da', '#8246da', '#ff8cc2', '#8a5a3c', '#d9c7a4'];
  const KEYS = ['skin', 'hair', 'top', 'bottom', 'shoes', 'eye', 'ribbon'], LIST = { skin: SKIN, hair: HAIR, eye: EYES, top: CLOTH, bottom: CLOTH, shoes: CLOTH, ribbon: CLOTH }, num = (v, n) => { v = Math.floor(Number(v)); return v >= 0 && v < n ? v : 0; };
  const clean = o => ({ kid: KIDS[o?.kid] ? o.kid : 'boy', ...Object.fromEntries(KEYS.map(k => [k, num(o?.[k], LIST[k].length)])), girl: KIDS[o?.kid]?.girl || 0 }), code = o => { o = clean(o); return 'k.' + [o.kid, ...KEYS.map(k => o[k])].join('.'); };
  const read = s => { const v = String(s || '').slice(0, 160).split('.'); if (v[0] === 'k') return clean({ kid: v[1], ...Object.fromEntries(KEYS.map((k, i) => [k, v[i + 2]])) }); const g = v[0] === 'q' ? +v[1] : v[0] === 'p' ? /^(mim|nadia|sumi|rima|tisha)$/.test(v[1]) : +v[0]; return clean({ kid: g ? 'girl' : 'boy' }); };
  const dim = (c, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
  // every colour of a figure, the chosen ones put over its own
  const colours = L => { const K = KIDS[L.kid], P = { white: '#f6f6fa', dark: '#1c1b22', ribbon: '#ff7fb8', ribbon2: '#ffb0d2', metal: '#bfc3cd', metal2: '#948fa3', glass: '#101014', strap: '#38324a', ...K }; for (const k of KEYS) if (L[k]) P[k] = LIST[k][L[k]]; P.top2 = dim(P.top, .86); return P; };
  const BASE = [clean({ kid: 'boy' }), clean({ kid: 'girl' })], CAST = ['boy', 'girl', 'cool', 'cute', 'grey', 'goth'].map(kid => clean({ kid })), price = kid => COST[kid] || 0;
  // what older versions sold: it is paid back
  const OLD = {"60":"tank1 sl1","80":"long1 tee7 short2","90":"sl2","100":"tee6 hr_spiky hr_bun","120":"tee3 tee4 tee5 short3 jog1 sn3 sn4 cap1 cap2 cap3 gl1 gl3 hr_curly","140":"shirt1 short4 jean2 chino white","160":"long3 long4 jean3 jog4 bean1 bean2 hr_mohawk hr_wavy hr_twins","180":"tank2 skirt1 skirt4 buck1","200":"jersey1 jog2 ht1 ht2 gl2 jamal rima","220":"long2 shirt2 shirt3 cat gl4","240":"hood1 hood5 jog3 skirt2 pack1 pack2","260":"hood3 hood4 shirt4 bomb2 cargo1 bt1 bt2 phone1 phone2 gl5","280":"kurta1","300":"jack1 kurta3 rakib sajid","320":"hood2 cargo2 skirt5","340":"kurta2","380":"jack4","420":"jack2 bomb3","480":"jack3","900":"crown","1200":"wing1 wing2","1500":"wing3","150":"shuvo sumi","250":"nayeem tisha"};
  const paid = k => { const [p, id] = k.split(':'); return ['head', 'top', 'bottom', 'shoes', 'glasses'].includes(p) && id ? { head: 150, top: 100, bottom: 80, shoes: 80, glasses: 90 }[p] : 0; };
  return { KIDS, IDS, KEYS, LIST, SKIN, HAIR, EYES, CLOTH, BASE, CAST, clean, code, read, colours, price, worth: l => Object.entries(OLD).reduce((s, [p, k]) => s + p * k.split(' ').filter(q => l.includes(q)).length, 0) + l.reduce((s, k) => s + paid(k), 0) };
})();
