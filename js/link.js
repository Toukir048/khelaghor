// How two phones reach each other. A room is opened with Link.host and entered with Link.join; both give back something that works like a
// PeerJS connection. Three ways are tried, and the first that opens is used:
// 1. straight from the guest to the host, 2. straight from the host back to the guest (some networks only let one of the two begin),
// 3. through the server (Supabase Realtime), which works on every network but is a little slower.
const Link = (() => {
  const LET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', any = n => Array.from({ length: n }, () => LET[Math.floor(Math.random() * LET.length)]).join('');
  const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478', 'turn:eu-0.turn.peerjs.com:3478?transport=tcp'], username: 'peerjs', credential: 'peerjsp' }];
  const options = () => ({ debug: 0, config: { iceServers: ICE, sdpSemantics: 'unified-plan' }, ...(window.SQUADPLAY_PEER || {}) });
  const events = o => { const F = {}; o.on = (k, f) => { (F[k] ||= []).push(f); return o; }; o.tell = (k, ...a) => { for (const f of [...(F[k] || [])]) f(...a); }; return o; };

  /* ---- the way through the server: one channel for a room, messages gathered ten times a second ---- */
  const relay = topic => {
    const r = events({ up: false, dead: !Cloud.on || !window.WebSocket, me: any(10) }), name = 'realtime:' + topic; let ws = null, over = false, ref = 0, beat = 0, again = 0, tries = 0, joinRef = '';
    const raw = (event, payload, t = name) => { if (ws?.readyState === 1) ws.send(JSON.stringify({ topic: t, event, payload, ref: String(++ref), join_ref: t === name ? joinRef : null })); };
    const open = () => {
      if (over || r.dead) return; let s; try { s = ws = new WebSocket(`${CLOUD.url.replace(/\/$/, '').replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(CLOUD.key)}&vsn=1.0.0`); } catch { r.dead = true; return; }
      s.onopen = () => { joinRef = String(ref + 1); raw('phx_join', { config: { broadcast: { ack: false, self: false }, presence: { key: '' }, private: false } }); clearInterval(beat); beat = setInterval(() => raw('heartbeat', {}, 'phoenix'), 25000); };
      s.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (s !== ws || m?.topic !== name) return; if (m.event === 'phx_reply' && m.ref === joinRef) { if (m.payload?.status === 'ok') { r.up = true; tries = 0; r.tell('up'); } else s.close(); } else if (m.event === 'broadcast' && m.payload?.event === 'm') { const q = m.payload.payload; if (q && typeof q === 'object' && (!q.to || q.to === r.me)) r.tell('msg', q); } else if (m.event === 'phx_error' || m.event === 'phx_close') s.close(); };
      s.onclose = () => { if (s !== ws) return; r.up = false; clearInterval(beat); if (over) return; if (++tries > 6) { r.dead = true; return; } clearTimeout(again); again = setTimeout(open, 600 * tries); };
    };
    r.put = q => raw('broadcast', { type: 'broadcast', event: 'm', payload: { ...q, f: r.me } }); r.close = () => { over = true; r.up = false; clearInterval(beat); clearTimeout(again); const s = ws; ws = null; setTimeout(() => { try { s?.close(); } catch { /* gone */ } }, 250); }; open(); return r;
  };
  // a connection to one other phone through the channel
  const wire = (r, to) => {
    const l = events({ open: false, peer: '', relay: true }); let list = [], size = 0, last = 0, timer = 0;
    const flush = () => { clearTimeout(timer); timer = 0; if (!list.length) return; last = performance.now(); r.put({ to, k: 'd', m: list }); list = []; size = 0; };
    l.send = m => { if (!l.open) return; const n = JSON.stringify(m).length; if (size + n > 180000) flush(); list.push(m); size += n; const w = 100 - (performance.now() - last); if (w <= 0) flush(); else timer ||= setTimeout(flush, w); };
    l.take = q => { if (l.open && q.k === 'd' && Array.isArray(q.m)) for (const m of q.m) l.tell('data', m); else if (q.k === 'bye' && l.open) { l.open = false; l.tell('close'); } };
    l.close = () => { if (!l.open) return; flush(); l.open = false; r.put({ to, k: 'bye' }); l.tell('close'); }; return l;
  };

  // events: open, connection(l), error({ type }). After open: code, and peer for voice calls.
  const host = prefix => {
    const h = events({ code: '', peer: null, open: false, destroyed: false }); let net = null, tries = 0, limit = 0; const wires = new Map();
    const ready = () => { if (h.open || h.destroyed) return; h.open = true; clearTimeout(limit); h.tell('open'); };
    const begin = () => {
      h.code = any(5); net?.close(); wires.clear(); const id = prefix + h.code, n = net = relay(id), p = h.peer = new Peer(id, options()); clearTimeout(limit); limit = setTimeout(() => { if (n.up) ready(); else if (!h.open) h.tell('error', { type: 'network' }); }, 12000);
      p.on('open', () => { if (h.peer === p) ready(); });
      p.on('connection', l => { if (h.destroyed || h.peer !== p) return; h.tell('connection', l); if (l.label === 'voice') return; setTimeout(() => { if (h.destroyed || l.open || l.done || p.destroyed || p.disconnected) return; try { h.tell('connection', p.connect(l.peer, { serialization: 'json', label: 'back' })); } catch { /* the server way is left */ } }, 3000); l.on('open', () => { l.done = true; }); });
      p.on('disconnected', () => { setTimeout(() => { if (!h.destroyed && h.peer === p && !p.destroyed && p.disconnected) p.reconnect(); }, 2000); });
      p.on('error', e => { if (h.destroyed || h.peer !== p) return; if (e.type === 'unavailable-id' && !h.open && tries++ < 4) { p.destroy(); begin(); } else if (!h.open && e.type !== 'peer-unavailable') { if (n.up) ready(); else n.on('up', ready); } });
      n.on('msg', q => { if (typeof q.f !== 'string') return; let l = wires.get(q.f); if (q.k === 'knock') { if (!l?.open) { l = wire(n, q.f); l.open = true; l.peer = String(q.p || ''); wires.set(q.f, l); h.tell('connection', l); } n.put({ to: q.f, k: 'ok' }); } else l?.take(q); });
    };
    h.destroy = () => { if (h.destroyed) return; h.destroyed = true; clearTimeout(limit); for (const l of wires.values()) l.close(); net?.close(); h.peer?.destroy(); }; Room.library().then(() => { if (!h.destroyed) begin(); }, () => { if (!h.destroyed) h.tell('error', { type: 'library' }); }); return h;
  };

  // events: open, data(m), close, error({ type }), step(text)
  const join = (prefix, code) => {
    const id = prefix + code, g = events({ peer: null, open: false, destroyed: false, relay: false }); let way = null, net = null, timers = [], missing = false, knocks = 0, given = false, all = [], limit = 0; const wait = (f, ms) => timers.push(setTimeout(f, ms)), busy = () => !g.open && !g.destroyed;
    const step = t => { if (busy()) g.tell('step', t); }, lose = type => { if (!busy()) return; g.destroy(); g.tell('error', { type }); };
    const use = l => {                                       // the first way that opens wins, the others are let go
      if (g.destroyed || way) { if (l !== way) l.close(); return; } way = l; clearTimeout(limit); g.open = true; g.relay = !!l.relay; for (const t of timers) clearTimeout(t); for (const o of all) if (o !== l) try { o.close(); } catch { /* never opened */ } if (!l.relay) { net?.close(); net = null; }
      l.on('data', m => { if (!g.destroyed) g.tell('data', m); }); const gone = () => { if (g.open && !g.destroyed) { g.open = false; g.tell('close'); } }; l.on('close', gone); l.on('error', gone); g.tell('open');
    };
    const watch = l => { all.push(l); if (l.open) use(l); else l.on('open', () => use(l)); }, dial = () => { const p = g.peer; if (!busy() || !p || p.destroyed || !p.open) return; watch(p.connect(id, { serialization: 'json' })); };
    const knock = () => { if (!busy() || !net) return; if (net.up) { if (!knocks) step('Trying another way'); if (++knocks > 5 && (missing || knocks > 14)) return lose(missing ? 'peer-unavailable' : 'unreachable'); net.put({ k: 'knock', to: '', p: g.peer?.id || '' }); } else if (net.dead && (missing || !g.peer || g.peer.destroyed)) return lose(missing ? 'peer-unavailable' : 'network'); wait(knock, 1100); }, knock1 = () => { if (!given) { given = true; knock(); } };
    const begin = () => {
      net = relay(id); net.on('msg', q => { if (busy() && q.k === 'ok' && q.to === net.me && !way) { const l = net.wire = wire(net, q.f); l.open = true; use(l); } else net?.wire?.take(q); });
      const p = g.peer = new Peer(options()); step('Finding the room'); p.on('open', () => { step('Connecting to the host'); dial(); wait(dial, 9000); });
      p.on('connection', l => { if (l.peer === id && l.label === 'back') watch(l); else l.close(); });
      p.on('error', e => { if (!busy()) return; if (e.type === 'peer-unavailable') { if (!missing) wait(dial, 2500); missing = true; } knock1(); });
      wait(knock1, 5000); limit = setTimeout(() => lose(missing ? 'peer-unavailable' : 'unreachable'), 40000);
    };
    g.send = m => way?.send(m); g.close = () => way?.close(); g.destroy = () => { if (g.destroyed) return; g.destroyed = true; g.open = false; clearTimeout(limit); for (const t of timers) clearTimeout(t); try { way?.close(); } catch { /* gone */ } net?.close(); g.peer?.destroy(); }; Room.library().then(() => { if (!g.destroyed) begin(); }, () => lose('library')); return g;
  };
  const why = t => t === 'peer-unavailable' ? 'This room is closed, or the code is wrong. Ask your friend for a new invite.' : t === 'library' ? 'Could not load the online part. Check your internet.' : t === 'unreachable' ? 'Your friend\'s phone did not answer. Ask them to keep the room open on the screen, then try again.' : 'Could not connect. Check your internet and try again.';
  // what is going on, shown inside the card that is on the screen
  const status = text => { const box = [...document.querySelectorAll('.lobby')].find(b => !b.hidden && b.offsetParent); if (!box) return; let s = box.querySelector('.linking'); if (!s) { s = document.createElement('p'); s.className = 'linking'; s.setAttribute('role', 'status'); const b = [...box.querySelectorAll('button')].pop(); b ? b.before(s) : box.append(s); } s.textContent = text; };
  return { host, join, why, status };
})();
