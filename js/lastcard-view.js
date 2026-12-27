// Last Card: how the cards look. Each colour also has its own sign, so nobody has to tell cards apart by colour alone.
const CardArt = (() => {
  const SUIT = [
    { a: '#f0525c', b: '#a81230', d: '#6d0a20', sign: '<circle cy="-17" r="13"/><circle cx="16" cy="-5" r="13"/><circle cx="10" cy="14" r="13"/><circle cx="-10" cy="14" r="13"/><circle cx="-16" cy="-5" r="13"/>' },          // flower
    { a: '#ffc93d', b: '#e08a00', d: '#8a4b00', sign: '<path d="M-6-22C16-30 31-10 25 9 19 28-3 35-18 22-34 8-27-15-6-22z"/><path d="M-3-26q4-14 20-13-3 14-20 13z"/>' },                                                      // mango
    { a: '#3cc480', b: '#0b7a48', d: '#064b2c', sign: '<path d="M0-35C27-16 25 15 0 33-25 15-27-16 0-35z"/>' },                                                                                                             // leaf
    { a: '#4aa0f7', b: '#1550b8', d: '#0b2f73', sign: '<path d="M0-36C14-16 25-3 25 11A25 24 0 0 1-25 11C-25-3-14-16 0-36z"/>' }                                                                                              // drop
  ];
  const at = (x, y, k, inner, extra = '') => `<g transform="translate(${x} ${y}) scale(${k})" ${extra}>${inner}</g>`;
  const SKIP = '<circle r="21" fill="none" stroke="currentColor" stroke-width="9"/><path d="M-14 14L14-14" stroke="currentColor" stroke-width="9"/>', TURN = '<path d="M-20 6A21 21 0 0 1 12-17M20-6A21 21 0 0 1-12 17" fill="none" stroke="currentColor" stroke-width="8"/><path d="M8-30L24-14 5-6zM-8 30L-24 14-5 6z" fill="currentColor"/>';
  const text = (t, x, y, size, edge, w) => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" font-family="Baloo Lobby,system-ui,sans-serif" font-weight="700" fill="#fff" stroke="${edge}" stroke-width="${w}" paint-order="stroke" stroke-linejoin="round">${t}</text>`;
  const four = (x, y, k) => SUIT.map((s, i) => at(x + (i % 2 ? 1 : -1) * 21 * k, y + (i > 1 ? 1 : -1) * 24 * k, .52 * k, s.sign, `fill="${s.a}" stroke="#fff" stroke-width="5" paint-order="stroke"`)).join('');
  const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${SUIT.map((s, i) => `<linearGradient id="lc${i}" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="${s.a}"/><stop offset="1" stop-color="${s.b}"/></linearGradient>`).join('')}<linearGradient id="lc4" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="#433a72"/><stop offset="1" stop-color="#1a1536"/></linearGradient></defs></svg>`;
  const wrap = (fill, inner) => `<svg viewBox="0 0 100 150" aria-hidden="true"><rect x="1" y="1" width="98" height="148" rx="13" fill="#fffaf0"/><rect x="5" y="5" width="90" height="140" rx="10" fill="url(#lc${fill})"/>${inner}</svg>`;
  const face = c => {
    const k = Cards.color(c), v = Cards.value(c);
    if (k === 4) return wrap(4, `<path d="M5 100Q50 72 95 100V135a10 10 0 0 1-10 10H15a10 10 0 0 1-10-10z" fill="#ffffff12"/>` + four(50, v === 14 ? 62 : 75, 1.05) + (v === 14 ? text('+4', 50, 134, 42, '#0d0a20', 8) + text('+4', 19, 28, 21, '#0d0a20', 4) : text('Wild', 50, 135, 25, '#0d0a20', 6) + at(17, 21, .3, four(0, 0, 1.5))));
    const s = SUIT[k], back = at(50, 80, 1.42, s.sign, 'fill="#fff" opacity=".25"');
    const mark = (x, y, m) => at(x, y, m, v === 10 ? SKIP : TURN, `color="${s.d}" stroke-linecap="round"`) + at(x, y, m, v === 10 ? SKIP : TURN, 'color="#fff"');
    const big = v < 10 ? text(v, 50, 104, 72, s.d, 9) : v === 12 ? text('+2', 50, 99, 56, s.d, 9) : at(50, 82, 1.35, v === 10 ? SKIP : TURN, 'color="#fff"');
    const small = v < 10 ? text(v, 19, 32, 29, s.d, 5) : v === 12 ? text('+2', 20, 30, 23, s.d, 5) : at(20, 23, .44, v === 10 ? SKIP : TURN, 'color="#fff"');
    return wrap(k, back + big + small + at(19, 48, .22, s.sign, 'fill="#fff"') + at(82, 129, .22, s.sign, 'fill="#fff"') + (v === 6 || v === 9 ? '<path d="M38 116h24" stroke="#fff" stroke-width="5" stroke-linecap="round"/>' : ''));
  };
  const petals = (n, r, w, fill) => Array.from({ length: n }, (_, i) => `<path d="M0 0Q${w}-${r / 2} 0-${r} -${w}-${r / 2} 0 0" fill="${fill}" transform="rotate(${360 / n * i})"/>`).join('');
  const back = `<svg viewBox="0 0 100 150" aria-hidden="true"><rect x="1" y="1" width="98" height="148" rx="13" fill="#fffaf0"/><rect x="5" y="5" width="90" height="140" rx="10" fill="#123c46"/><rect x="11" y="11" width="78" height="128" rx="7" fill="none" stroke="#f3b13c" stroke-width="2"/><g transform="translate(50 75)">${petals(8, 36, 13, '#f3b13c')}${petals(8, 25, 8, '#123c46')}${petals(8, 17, 6, '#fff3da')}<circle r="5" fill="#d8323c"/></g><g fill="#f3b13c">${[[22, 24], [78, 24], [22, 126], [78, 126]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4"/>`).join('')}</g></svg>`;
  const sign = (k, cls = '') => `<svg viewBox="-40 -42 80 80" class="${cls}" aria-hidden="true"><g fill="currentColor">${SUIT[k].sign}</g></svg>`;
  return { SUIT, face, back, defs, sign };
})();
