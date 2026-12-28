// Online rooms with a short code. The person who opens the room hosts; everyone else connects to that browser (WebRTC, PeerJS).
const Room = {
  clean: s => String(s ?? '').replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '').trim().slice(0, 12) || 'Player',
  num: (v, lo = -1e6, hi = 1e6) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0,
  // A worker timer keeps running when the tab is in the background.
  clock(fn, ms) {
    let stop; const plain = () => { const i = setInterval(fn, ms); stop = () => clearInterval(i); };
    try { const url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${ms})`], { type: 'text/javascript' })), w = new Worker(url); w.onmessage = fn; w.onerror = plain; stop = () => { w.terminate(); URL.revokeObjectURL(url); }; } catch { plain(); }
    return () => stop();
  },
  library: () => window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/vendor/peerjs.min.js'; s.onload = ok; s.onerror = () => { s.remove(); no(); }; document.head.append(s); }),
  // on: ready(), fail(text), roster(), data(message, playerId), left(playerId)
  open({ prefix, code, max = 4, card, on }) {
    const r = { host: !code, code: code || '', me: 0, roster: [], busy: false, ready: false }; let net = null, links = [], up = null, closed = false, heard = performance.now(), seen = {}, seq = 0, limit = 0;
    Me.card().then(c => { Object.assign(card, c); const p = r.host && r.roster.find(q => q.id === 0); if (p && !closed) { Object.assign(p, c); r.tell(); } });
    const send = (l, m) => { if (l?.open) try { l.send(m); } catch { /* closing */ } }, fail = t => { if (closed) return; r.close(); on.fail(t); };
    r.send = m => send(up, m); r.to = (id, m) => { m.q = ++seq; send(links.find(l => l.pid === id), m); }; r.all = m => { m.q = ++seq; for (const l of links) send(l, m); };
    const talk = p => Talk.start({ peer: p, me: () => r.me, list: () => r.roster, teams: () => /head/.test(prefix) && r.roster.length > 2 }), addr = v => String(v || '').replace(/[^\w-]/g, '').slice(0, 80);
    r.close = () => { if (!closed && r.ready) Cloud.at(null); if (!closed) Talk.stop(); closed = true; clearTimeout(limit); stop(); links = []; up = null; net?.destroy(); net = null; };
    r.tell = () => { r.all({ t: 'roster', r: r.roster }); on.roster(); Talk.update(); };
    r.team = team => { if (r.host) { const p = r.roster.find(q => q.id === 0); if (p) p.team = team; r.tell(); } else r.send({ t: 'team', team }); };
    const stop = Room.clock(() => { const t = performance.now(); if (r.host) { for (const l of [...links]) if (t - l.heard > 15000) drop(l); if (r.ready) r.all({ t: 'beat' }); } else if (r.ready) { r.send({ t: 'beat' }); if (t - heard > 15000) fail('Connection to the room was lost.'); } }, 1000);
    const drop = l => { if (!links.includes(l)) return; links = links.filter(q => q !== l); try { l.close(); } catch { /* gone */ } r.roster = r.roster.filter(p => p.id !== l.pid); on.left(l.pid); r.tell(); };
    const welcome = l => {
      l.on('data', m => {
        if (closed || !m || typeof m !== 'object') return; l.heard = performance.now();
        if (m.t === 'hi' && l.pid === undefined) {
          const id = Array.from({ length: max }, (_, i) => i).find(i => !r.roster.some(p => p.id === i)), no = r.busy ? 'busy' : id === undefined ? 'full' : ''; if (no) { send(l, { t: 'no', why: no }); setTimeout(() => l.close(), 1500); return; }
          const a = r.roster.filter(p => !p.team).length; l.pid = id; links.push(l); r.roster.push({ id, pr: addr(l.peer), name: Room.clean(m.name), who: Room.num(m.who, 0, 3) | 0, face: Room.num(m.face, 1, 12) | 0, pic: Me.pic(m.pic), look: String(m.look || '').replace(/[^\w.]/g, '').slice(0, 160), team: a > r.roster.length - a ? 1 : 0 }); send(l, { t: 'ok', id }); r.tell();
        } else if (l.pid === undefined) return; else if (m.t === 'team' && !r.busy) { const p = r.roster.find(q => q.id === l.pid); if (p) p.team = m.team === 1 ? 1 : 0; r.tell(); } else if (m.t !== 'beat') on.data(m, l.pid);
      }); l.on('close', () => drop(l)); l.on('error', () => drop(l));
    };
    if (r.host) {
      const h = net = Link.host(prefix); setTimeout(() => { if (!closed && !r.ready) Link.status('Opening the room'); }); h.on('connection', l => { if (!closed) welcome(l); }); h.on('error', e => { if (!r.ready) fail(e.type === 'library' ? Link.why('library') : 'The room server did not answer. Try again.'); });
      h.on('open', () => { if (closed || r.ready) return; r.ready = true; r.code = h.code; r.roster = [{ face: Me.face, pic: '', ...card, id: 0, team: 0, pr: addr(h.peer.id) }]; Cloud.at(h.code); talk(h.peer); on.ready(); }); return r;
    }
    const l = net = up = Link.join(prefix, r.code); setTimeout(() => { if (!closed && !r.ready) Link.status('Finding the room'); }); l.on('step', t => { if (!closed && !r.ready) Link.status(t); }); l.on('open', () => { heard = performance.now(); l.send({ t: 'hi', face: Me.face, ...card }); Link.status('Almost there'); limit = setTimeout(() => { if (!r.ready) fail('The room did not answer. Try again.'); }, 12000); });
    l.on('data', m => {
      if (closed || !m || typeof m !== 'object') return; heard = performance.now();
      if (m.t === 'no') return fail(m.why === 'full' ? 'This room is full.' : 'The match has already started.'); if (m.t === 'ok') { r.me = Room.num(m.id); r.ready = true; clearTimeout(limit); Cloud.at(r.code); talk(l.peer); on.ready(); return; }
      if (!(m.q > (seen[m.t] ?? -1))) return; seen[m.t] = m.q;   // messages can arrive out of order, so keep the newest of each kind
      if (m.t === 'roster' && Array.isArray(m.r)) { r.roster = m.r.slice(0, max).map(q => ({ id: Room.num(q?.id), pr: addr(q?.pr), name: Room.clean(q?.name), who: Room.num(q?.who, 0, 3) | 0, face: Room.num(q?.face, 1, 12) | 0, pic: Me.pic(q?.pic), look: String(q?.look || '').replace(/[^\w.]/g, '').slice(0, 160), team: q?.team ? 1 : 0 })); on.roster(); Talk.update(); } else if (m.t !== 'beat') on.data(m, 0);
    });
    l.on('close', () => { if (!closed) fail(r.ready ? 'The host left the room.' : 'Could not reach that room.'); }); l.on('error', e => fail(Link.why(e.type))); return r;
  }
};
