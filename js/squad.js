// The lobby of the 3D games. The phone lies on its side, everyone in the room stands next to each other, and the buttons are round them.
const Squad = (() => {
  const el = UI.el, S = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`, SIDE = [0, 1, -1, 2, -2, 3], SMALL = { copy: '<rect x="8" y="8" width="12" height="12" rx="2.500"/><path d="M16 8V6.500A2.500 2.500 0 0 0 13.500 4h-7A2.500 2.500 0 0 0 4 6.500v7A2.500 2.500 0 0 0 6.500 16H8"/>', out: '<path d="M14 4H6v16h8M10 12h11m-4-4 4 4-4 4"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', room: '<circle cx="9" cy="8.500" r="3.500"/><path d="M2.500 20c.5-4 3-6 6.500-6 1.600 0 3 .4 4 1.200M18 13v7m-3.500-3.500h7"/>', wear: '<path d="M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3c-.8 1.600-2.200 2.400-4 2.400S8.800 5.600 8 4z"/>', bot: '<rect x="5" y="8" width="14" height="11" rx="2"/><path d="M12 8V4M9.500 13v1M14.500 13v1"/>' };
  const WARM = 50;
  return {
    WARM, get name() { return Me.name === 'Player' ? '' : Me.name; }, icon: k => S(SMALL[k]),
    // the phone is held sideways for as long as the game is open, also between two matches
    open() { Arena.keep = true; Arena.hold(); document.querySelector('.cabinet').classList.add('sqon'); }, close() { Arena.keep = false; Arena.free(); document.querySelector('.cabinet').classList.remove('sqon'); },
    // where the n-th player stands: the first in the middle, the others by turns to the right and left
    place: (n, max, gap) => { const a = SIDE.slice(0, max), m = (Math.max(...a) + Math.min(...a)) / 2, x = (SIDE[n] - m) * gap; return { x, back: Math.abs(x) * .16, turn: x * .11 }; },
    // the map or the kind of game: a picture with its name, and arrows for the one who may choose
    card({ names, at, pics, sub, set }) {
      const t = el('b'), pic = el('i'), dots = names.length > 1 && set ? el('em', {}, ...names.map(() => el('i'))) : '', show = () => { t.textContent = names[at]; pic.style.backgroundImage = pics[at] ? `url(img/map/${pics[at]}.webp?v=1)` : ''; if (dots) [...dots.children].forEach((d, i) => d.classList.toggle('on', i === at)); }, a = (k, d, w) => { const b = UI.btn('', () => { at = (at + d + names.length) % names.length; show(); set(at); }, 'sqar'); b.innerHTML = S(SMALL[k]); b.setAttribute('aria-label', w); return b; };
      show(); return el('div', { className: 'sqcard' }, pic, ...(set && names.length > 1 ? [a('left', -1, 'Previous')] : []), el('span', {}, el('small', { textContent: sub }), t, dots), ...(set && names.length > 1 ? [a('right', 1, 'Next')] : []));
    },
    // a button with a small picture in front of its words
    act(icon, label, f, cls = '') { const b = UI.btn('', f, 'sqghost ' + cls); b.innerHTML = S(SMALL[icon]); b.append(el('span', { textContent: label })); return b; },
    teams(team, pick) { return el('div', { className: 'sqteams' }, ...['Blue', 'Orange'].map((n, i) => { const b = UI.btn(n, () => { if (i !== team) pick(i); }, (i === team ? 'on ' : 'sqteam ') + n.toLowerCase()); b.setAttribute('aria-pressed', i === team); return b; })); },
    flip(label, on, set) { const b = UI.btn('', () => { on = !on; b.setAttribute('aria-checked', on); set(on); }, 'gmflip'); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', !!on); b.setAttribute('aria-label', label); const i = el('i', { innerHTML: S(SMALL.bot) }); return el('div', { className: 'sqline' }, i, el('span', { textContent: label }), b); },
    code(game, code) { const link = location.protocol.startsWith('http') ? `${location.href.split('#')[0]}#${game}-${code}` : code, t = el('small', { textContent: 'Room' }), b = UI.btn('', async () => { try { await navigator.clipboard.writeText(link); t.textContent = 'Copied'; b.lastChild.innerHTML = S(SMALL.ok); } catch { t.textContent = 'Share it'; } }, 'sqcode'); b.append(t, el('strong', { textContent: code, className: 'big' }), el('i', { innerHTML: S(SMALL.copy) })); b.setAttribute('aria-label', `Copy invite, room ${code}`); return b; },
    // friends who can be asked into the room
    friends() {
      const l = Cloud.me ? Cloud.near.friends.slice(0, 12) : [], note = (q, sent) => sent ? 'Invited' : q.on ? CATALOG.find(g => g.id === q.game)?.name || 'Online' : 'Offline';
      return [el('b', { className: 'sqh' }, 'Friends', el('small', { textContent: l.length ? `${l.filter(q => q.on).length}/${l.length}` : '' })), ...(l.length ? [el('div', { className: 'sqpals' }, ...l.map(q => {
        const id = q.name + Cloud.room?.code, had = Mail.sent.has(id), s = el('small', { textContent: note(q, had) }), i = el('i', { innerHTML: S(SMALL[had ? 'ok' : 'plus']) }), b = UI.btn('', async () => { b.disabled = true; s.textContent = 'Sending'; const code = Cloud.room?.code, r = code ? await Cloud.invite(q.name) : { error: 1 }; if (r.error) { b.disabled = false; s.textContent = typeof r.error === 'string' ? r.error : 'Try again'; } else { Mail.sent.add(q.name + code); s.textContent = 'Invited'; i.innerHTML = S(SMALL.ok); } }, q.on ? 'on' : ''); b.append(Me.draw(q.face), el('span', {}, el('b', { textContent: q.name }), s), i); b.setAttribute('aria-label', `Invite ${q.name}`); b.disabled = had; return b; }))] : [el('p', { className: 'note', textContent: Cloud.me ? 'Add friends in the Friends page, or share the room code.' : 'Share the room code with your friends.' })])];
    },
    // people: [{ id, name, me, host, team, tag }], in the order in which they stand. add: what the plus on an empty place does
    lay(panel, { people = [], max = 1, add = null, top = [], left = [], right = [], card = null, foot = [] }) {
      const tags = el('div', { className: 'sqtags' }), at = new Map(); for (let n = 0; n < max; n++) { const p = people[n]; let e; if (p) { e = el('div', { className: 'sqtag' + (p.me ? ' me' : '') + (p.team === undefined ? '' : p.team ? ' orange' : ' blue') }, el('b', { textContent: p.name }), el('small', { textContent: p.tag || (p.host ? 'Host' : p.me ? 'You' : 'Ready') })); } else if (add) { e = UI.btn('', add, 'sqadd'); e.innerHTML = S(SMALL.plus); e.setAttribute('aria-label', 'Invite a player'); } if (e) { at.set(n, e); tags.append(e); } }
      const col = (c, l) => el('div', { className: c }, ...l.filter(Boolean)); panel.hidden = false; panel.className = 'lobby sq'; panel.replaceChildren(tags, col('sqtop', top), col('sqleft', left), col('sqright', right), col('sqdock', [card, col('sqfoot', foot)])); panel.at = at;
    },
    // every frame: the signs follow the people. spots: [x, y, z] of the head of each place
    put(panel, camera, spots) {
      if (!panel.at?.size || !panel.classList.contains('sq')) return; const W = panel.clientWidth, H = panel.clientHeight, v = Squad.v ||= new THREE.Vector3(); camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); for (const [n, e] of panel.at) { const s = spots[n]; if (!s) continue; v.set(s[0], s[1] - (e.classList.contains('sqadd') ? .85 : 0), s[2]).project(camera); e.style.transform = `translate(-50%,-100%) translate(${((v.x + 1) / 2 * W).toFixed(1)}px,${((1 - v.y) / 2 * H).toFixed(1)}px)`; }
    }
  };
})();
