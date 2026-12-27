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
    const r = { host: !code, code: code || '', me: 0, roster: [], busy: false, ready: false }, LET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let peer = null, links = [], up = null, closed = false, heard = performance.now(), seen = {}, seq = 0, limit = 0;
    const send = (l, m) => { if (l?.open) try { l.send(m); } catch { /* closing */ } }, fail = t => { if (closed) return; r.close(); on.fail(t); };
    r.send = m => send(up, m); r.to = (id, m) => { m.q = ++seq; send(links.find(l => l.pid === id), m); }; r.all = m => { m.q = ++seq; for (const l of links) send(l, m); };
    const talk = p => Talk.start({ peer: p, me: () => r.me, list: () => r.roster, teams: () => /head/.test(prefix) && r.roster.length > 2 }), addr = v => String(v || '').replace(/[^\w-]/g, '').slice(0, 80);
    r.close = () => { if (!closed && r.ready) Cloud.at(null); if (!closed) Talk.stop(); closed = true; clearTimeout(limit); stop(); links = []; up = null; peer?.destroy(); peer = null; };
    r.tell = () => { r.all({ t: 'roster', r: r.roster }); on.roster(); Talk.update(); };
    r.team = team => { if (r.host) { const p = r.roster.find(q => q.id === 0); if (p) p.team = team; r.tell(); } else r.send({ t: 'team', team }); };
    const stop = Room.clock(() => { const t = performance.now(); if (r.host) { for (const l of [...links]) if (t - l.heard > 10000) drop(l); if (r.ready) r.all({ t: 'beat' }); } else if (r.ready) { r.send({ t: 'beat' }); if (t - heard > 10000) fail('Connection to the room was lost.'); } }, 1000);
    const drop = l => { if (!links.includes(l)) return; links = links.filter(q => q !== l); try { l.close(); } catch { /* gone */ } r.roster = r.roster.filter(p => p.id !== l.pid); on.left(l.pid); r.tell(); };
    const welcome = l => {
      l.on('data', m => {
        if (closed || !m || typeof m !== 'object') return; l.heard = performance.now();
        if (m.t === 'hi' && l.pid === undefined) {
          const id = Array.from({ length: max }, (_, i) => i).find(i => !r.roster.some(p => p.id === i)), no = r.busy ? 'busy' : id === undefined ? 'full' : ''; if (no) { send(l, { t: 'no', why: no }); setTimeout(() => l.close(), 1500); return; }
          const a = r.roster.filter(p => !p.team).length; l.pid = id; links.push(l); r.roster.push({ id, pr: addr(l.peer), name: Room.clean(m.name), who: Room.num(m.who, 0, 3) | 0, look: String(m.look || '').replace(/[^\w.]/g, '').slice(0, 160), team: a > r.roster.length - a ? 1 : 0 }); send(l, { t: 'ok', id }); r.tell();
        } else if (l.pid === undefined) return; else if (m.t === 'team' && !r.busy) { const p = r.roster.find(q => q.id === l.pid); if (p) p.team = m.team === 1 ? 1 : 0; r.tell(); } else if (m.t !== 'beat') on.data(m, l.pid);
      }); l.on('close', () => drop(l)); l.on('error', () => drop(l));
    };
    const start = tries => {
      const mine = Array.from({ length: 5 }, () => LET[Math.floor(Math.random() * LET.length)]).join(''), opt = { debug: 0, ...(window.KHELAGHOR_PEER || {}) }, p = peer = r.host ? new Peer(prefix + mine, opt) : new Peer(opt), old = () => closed || peer !== p;
      clearTimeout(limit); limit = setTimeout(() => { if (!r.ready) fail(r.host ? 'The room server did not answer. Try again.' : 'Could not reach that room. Try another network, such as Wi-Fi.'); }, r.host ? 15000 : 20000);
      p.on('disconnected', () => { if (!old() && !p.destroyed && r.host) setTimeout(() => { if (!old() && !p.destroyed && p.disconnected) p.reconnect(); }, 2000); });
      p.on('error', e => { if (old() || r.ready) return; if (e.type === 'unavailable-id' && tries < 4) { p.destroy(); start(tries + 1); } else fail(e.type === 'peer-unavailable' ? 'No room with that code.' : 'Could not connect. Check your internet and try again.'); });
      if (r.host) { p.on('open', () => { if (old() || r.ready) return; r.ready = true; r.code = mine; r.roster = [{ ...card, id: 0, team: 0, pr: addr(p.id) }]; Cloud.at(mine); talk(p); on.ready(); }); p.on('connection', l => { if (!old()) welcome(l); }); return; }
      p.on('open', () => {
        if (old() || up) return; const l = up = p.connect(prefix + r.code, { serialization: 'json' }); l.on('open', () => l.send({ t: 'hi', ...card }));
        l.on('data', m => {
          if (old() || !m || typeof m !== 'object') return; heard = performance.now();
          if (m.t === 'no') return fail(m.why === 'full' ? 'This room is full.' : 'The match has already started.'); if (m.t === 'ok') { r.me = Room.num(m.id); r.ready = true; Cloud.at(r.code); talk(p); on.ready(); return; }
          if (!(m.q > (seen[m.t] ?? -1))) return; seen[m.t] = m.q;   // messages can arrive out of order, so keep the newest of each kind
          if (m.t === 'roster' && Array.isArray(m.r)) { r.roster = m.r.slice(0, max).map(q => ({ id: Room.num(q?.id), pr: addr(q?.pr), name: Room.clean(q?.name), who: Room.num(q?.who, 0, 3) | 0, look: String(q?.look || '').replace(/[^\w.]/g, '').slice(0, 160), team: q?.team ? 1 : 0 })); on.roster(); Talk.update(); } else if (m.t !== 'beat') on.data(m, 0);
        });
        const gone = () => { if (!old()) fail(r.ready ? 'The host left the room.' : 'Could not reach that room.'); }; l.on('close', gone); l.on('error', gone);
      });
    };
    Room.library().then(() => { if (!closed) start(0); }, () => fail('Could not load the online part. Check your internet.')); return r;
  }
};
