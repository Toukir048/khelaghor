// Last Card: how the cards look. Each colour also has its own sign, so nobody has to tell cards apart by colour alone.
const CardArt = (() => {
  const SUIT = [
    { a: '#f4566b', b: '#d42448', d: '#6d0a20', sign: '<circle cy="-17" r="13"/><circle cx="16" cy="-5" r="13"/><circle cx="10" cy="14" r="13"/><circle cx="-10" cy="14" r="13"/><circle cx="-16" cy="-5" r="13"/>' },          // flower
    { a: '#ffbf3a', b: '#ef8f08', d: '#8a4b00', sign: '<path d="M-6-22C16-30 31-10 25 9 19 28-3 35-18 22-34 8-27-15-6-22z"/><path d="M-3-26q4-14 20-13-3 14-20 13z"/>' },                                                      // mango
    { a: '#5fcf5a', b: '#22963c', d: '#064b2c', sign: '<path d="M0-35C27-16 25 15 0 33-25 15-27-16 0-35z"/>' },                                                                                                             // leaf
    { a: '#43a4ff', b: '#1668dd', d: '#0b2f73', sign: '<path d="M0-36C14-16 25-3 25 11A25 24 0 0 1-25 11C-25-3-14-16 0-36z"/>' }                                                                                              // drop
  ];
  const at = (x, y, k, inner, extra = '') => `<g transform="translate(${x} ${y}) scale(${k})" ${extra}>${inner}</g>`;
  const SKIP = '<circle r="21" fill="none" stroke="currentColor" stroke-width="9"/><path d="M-14 14L14-14" stroke="currentColor" stroke-width="9"/>', TURN = '<path d="M-20 6A21 21 0 0 1 12-17M20-6A21 21 0 0 1-12 17" fill="none" stroke="currentColor" stroke-width="8"/><path d="M8-30L24-14 5-6zM-8 30L-24 14-5 6z" fill="currentColor"/>';
  const four = (x, y, k) => SUIT.map((s, i) => at(x + (i % 2 ? 1 : -1) * 21 * k, y + (i > 1 ? 1 : -1) * 24 * k, .52 * k, s.sign, `fill="${s.a}" stroke="#fff" stroke-width="5" paint-order="stroke"`)).join('');
  const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${SUIT.map((s, i) => `<linearGradient id="lc${i}" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="${s.a}"/><stop offset="1" stop-color="${s.b}"/></linearGradient>`).join('')}<linearGradient id="lc4" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="#433a72"/><stop offset="1" stop-color="#1a1536"/></linearGradient></defs></svg>`;
  const NOTCH = 'M1 14A13 13 0 0 1 14 1H50Q43 5 43 15V31A13 13 0 0 1 30 44H15Q5 44 1 51z';
  const wrap = (fill, inner) => `<svg viewBox="0 0 100 150" aria-hidden="true"><rect x="1" y="1" width="98" height="148" rx="13" fill="#fff"/><rect x="7" y="7" width="86" height="136" rx="9" fill="url(#lc${fill})"/>${inner}</svg>`;
  const plain = (t, x, y, size, fill) => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" font-family="Baloo Lobby,system-ui,sans-serif" font-weight="700" fill="${fill}">${t}</text>`, notch = inner => `<path d="${NOTCH}" fill="#fff"/>` + inner;
  const face = c => {
    const k = Cards.color(c), v = Cards.value(c);
    if (k === 4) return wrap(4, `<path d="M7 104Q50 78 93 104V134a9 9 0 0 1-9 9H16a9 9 0 0 1-9-9z" fill="#ffffff14"/>` + four(52, 76, 1) + plain(v === 14 ? '+4' : 'Wild', 53, 137, v === 14 ? 38 : 26, '#0d0a20') + plain(v === 14 ? '+4' : 'Wild', 50, 134, v === 14 ? 38 : 26, '#fff') + notch(v === 14 ? plain('+4', 22, 32, 25, '#433a72') : at(22, 22, .4, four(0, 0, 1.25)))); 
    const s = SUIT[k], back = at(50, 88, 1.45, s.sign, 'fill="#fff" opacity=".2"'), icon = v === 10 ? SKIP : TURN;
    const big = v < 10 || v === 12 ? [[4, 5, s.d, .75], [0, 0, '#fff', 1]].map(([x, y, f, o]) => `<g opacity="${o}">` + plain(v === 12 ? '+2' : v, 51 + x, (v === 12 ? 112 : 117) + y, v === 12 ? 56 : 78, f) + '</g>').join('') : at(55, 94, 1.3, icon, `color="${s.d}" opacity=".75"`) + at(51, 89, 1.3, icon, 'color="#fff"');
    return wrap(k, back + big + notch(v < 10 ? plain(v, 21, 36, 36, s.b) : v === 12 ? plain('+2', 21, 32, 25, s.b) : at(21, 22, .5, icon, `color="${s.b}"`)) + at(81, 20, .24, s.sign, 'fill="#fff"') + (v === 6 || v === 9 ? '<path d="M38 128h26" stroke="#fff" stroke-width="5" stroke-linecap="round"/>' : ''));
  };
  const petals = (n, r, w, fill) => Array.from({ length: n }, (_, i) => `<path d="M0 0Q${w}-${r / 2} 0-${r} -${w}-${r / 2} 0 0" fill="${fill}" transform="rotate(${360 / n * i})"/>`).join('');
  const back = `<svg viewBox="0 0 100 150" aria-hidden="true"><rect x="1" y="1" width="98" height="148" rx="13" fill="#fff"/><rect x="6" y="6" width="88" height="138" rx="9" fill="#b3263a"/><rect x="12" y="12" width="76" height="126" rx="6" fill="none" stroke="#f3b13c" stroke-width="2"/><g transform="translate(50 75)">${petals(8, 36, 13, '#f3b13c')}${petals(8, 25, 8, '#b3263a')}${petals(8, 17, 6, '#fff3da')}<circle r="5" fill="#d8323c"/></g><g fill="#f3b13c">${[[22, 24], [78, 24], [22, 126], [78, 126]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4"/>`).join('')}</g></svg>`;
  const sign = (k, cls = '') => `<svg viewBox="-40 -42 80 80" class="${cls}" aria-hidden="true"><g fill="currentColor">${SUIT[k].sign}</g></svg>`;
  return { SUIT, face, back, defs, sign };
})();
