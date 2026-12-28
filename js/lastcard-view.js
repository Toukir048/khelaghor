// Last Card: how the cards look. Each colour also has its own sign, so nobody has to tell cards apart by colour alone.
const CardArt = (() => {
  const SUIT = [
    { f: '#e3242b', a: '#f4566b', b: '#d42448', d: '#6d0a20', sign: '<circle cy="-17" r="13"/><circle cx="16" cy="-5" r="13"/><circle cx="10" cy="14" r="13"/><circle cx="-10" cy="14" r="13"/><circle cx="-16" cy="-5" r="13"/>' },          // flower
    { f: '#f7b500', a: '#ffbf3a', b: '#ef8f08', d: '#8a4b00', sign: '<path d="M-6-22C16-30 31-10 25 9 19 28-3 35-18 22-34 8-27-15-6-22z"/><path d="M-3-26q4-14 20-13-3 14-20 13z"/>' },                                                      // mango
    { f: '#2ea043', a: '#5fcf5a', b: '#22963c', d: '#064b2c', sign: '<path d="M0-35C27-16 25 15 0 33-25 15-27-16 0-35z"/>' },                                                                                                             // leaf
    { f: '#1b74e4', a: '#43a4ff', b: '#1668dd', d: '#0b2f73', sign: '<path d="M0-36C14-16 25-3 25 11A25 24 0 0 1-25 11C-25-3-14-16 0-36z"/>' }                                                                                              // drop
  ];
  const at = (x, y, k, inner, extra = '') => `<g transform="translate(${x} ${y}) scale(${k})" ${extra}>${inner}</g>`;
  const SKIP = '<circle r="21" fill="none" stroke="currentColor" stroke-width="9"/><path d="M-14 14L14-14" stroke="currentColor" stroke-width="9"/>', TURN = '<path d="M-20 6A21 21 0 0 1 12-17M20-6A21 21 0 0 1-12 17" fill="none" stroke="currentColor" stroke-width="8"/><path d="M8-30L24-14 5-6zM-8 30L-24 14-5 6z" fill="currentColor"/>';
  const wrap = (fill, inner) => `<svg viewBox="0 0 100 150" aria-hidden="true"><rect x="1" y="1" width="98" height="148" rx="13" fill="#fff"/><rect x="6.500" y="6.500" width="87" height="137" rx="9" fill="${fill}"/>${inner}</svg>`;
  const num = (t, x, y, size, fill, edge = '', w = 0) => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" font-family="Baloo Lobby,system-ui,sans-serif" font-weight="700" fill="${fill}"${w ? ` stroke="${edge}" stroke-width="${w}" paint-order="stroke" stroke-linejoin="round"` : ''}>${t}</text>`;
  // The classic colour-card layout: one flat colour, the value large in a white disc, and again in two opposite corners so it can be read in a fan and from both sides.
  const both = inner => inner + `<g transform="rotate(180 50 75)">${inner}</g>`, DISC = '<circle cx="50" cy="75" r="36.500" fill="#fff"/>';
  const mini = (x, y, a, fill, w = 21) => `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="${-w / 2}" y="${-w * .72}" width="${w}" height="${w * 1.44}" rx="4" fill="${fill}" stroke="#fff" stroke-width="2.600"/><rect x="${-w / 2 - 1.3}" y="${-w * .72 - 1.3}" width="${w + 2.6}" height="${w * 1.44 + 2.6}" rx="5" fill="none" stroke="#1b1b22" stroke-opacity=".35" stroke-width="1"/></g>`;
  const quarters = (x, y, r) => SUIT.map((s, i) => `<path d="M${x} ${y}V${y - r}A${r} ${r} 0 0 1 ${x + r} ${y}z" fill="${s.f}" transform="rotate(${i * 90} ${x} ${y})"/>`).join('') + `<path d="M${x} ${y - r}V${y + r}M${x - r} ${y}H${x + r}" stroke="#fff" stroke-width="${r * .09}"/>`;
  const face = c => {
    const k = Cards.color(c), v = Cards.value(c);
    if (k === 4) return wrap('#17171d', DISC + (v === 14 ? mini(37, 81, -24, SUIT[3].f) + mini(46, 71, -8, SUIT[2].f) + mini(56, 77, 8, SUIT[1].f) + mini(65, 71, 24, SUIT[0].f) : quarters(50, 75, 32)) + both(v === 14 ? num('+4', 22, 30, 23, '#fff') : `<circle cx="20" cy="21" r="10.500" fill="#fff"/>` + quarters(20, 21, 9)));
    const s = SUIT[k], icon = v === 10 ? SKIP : TURN;
    const mid = v < 10 ? num(v, 50, 98, 66, s.f, s.d, 5) + (v === 6 || v === 9 ? `<path d="M38 105h24" stroke="${s.d}" stroke-width="4" stroke-linecap="round"/>` : '') : v === 12 ? mini(43, 80, -9, s.f, 27) + mini(58, 70, 9, s.f, 27) : at(50, 75, 1.05, icon, `color="${s.f}"`);
    const corner = v < 10 ? num(v, 19, 34, 31, '#fff', s.d, 3) + (v === 6 || v === 9 ? '<path d="M13 38.500h12" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/>' : '') : v === 12 ? num('+2', 22, 30, 23, '#fff', s.d, 3) : at(20, 22, .44, icon, 'color="#fff"');
    return wrap(s.f, DISC + mid + both(corner + at(82, 20, .2, s.sign, 'fill="#fff" opacity=".95"')));
  };
  const petals = (n, r, w, fill) => Array.from({ length: n }, (_, i) => `<path d="M0 0Q${w}-${r / 2} 0-${r} -${w}-${r / 2} 0 0" fill="${fill}" transform="rotate(${360 / n * i})"/>`).join('');
  const back = `<svg viewBox="0 0 100 150" aria-hidden="true"><rect x="1" y="1" width="98" height="148" rx="13" fill="#fff"/><rect x="6" y="6" width="88" height="138" rx="9" fill="#b3263a"/><rect x="12" y="12" width="76" height="126" rx="6" fill="none" stroke="#f3b13c" stroke-width="2"/><g transform="translate(50 75)">${petals(8, 36, 13, '#f3b13c')}${petals(8, 25, 8, '#b3263a')}${petals(8, 17, 6, '#fff3da')}<circle r="5" fill="#d8323c"/></g><g fill="#f3b13c">${[[22, 24], [78, 24], [22, 126], [78, 126]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4"/>`).join('')}</g></svg>`;
  const sign = (k, cls = '') => `<svg viewBox="-40 -42 80 80" class="${cls}" aria-hidden="true"><g fill="currentColor">${SUIT[k].sign}</g></svg>`;
  return { SUIT, face, back, sign };
})();
