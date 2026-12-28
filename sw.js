// Keeps games for playing without internet. Pictures, sounds, models and libraries carry a version, so a kept copy is always right.
// Pages, code and styles come from the site first; the kept copy is used when there is no internet.
const FILES = 'khelaghor-files', BASE = new URL('./', self.location).pathname;
self.addEventListener('install', e => e.waitUntil(caches.open(FILES).then(async c => { await c.addAll(['./']); await self.skipWaiting(); })));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const keep = async (r, res) => { if (res.ok && res.status === 200) { const c = await caches.open(FILES), copy = res.clone(); await c.delete(r, { ignoreSearch: true }); await c.put(r, copy); } };
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(BASE) || r.headers.has('range')) return; const p = u.pathname.slice(BASE.length); if (p.startsWith('app/') || p.startsWith('server/') || u.searchParams.has('t')) return;
  if (/^(textures|models|audio|fonts|img|engine|js\/vendor)\//.test(p)) { e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { e.waitUntil(keep(r, res.clone())); return res; }))); return; }
  const key = r.mode === 'navigate' ? new Request('./') : r; e.respondWith(fetch(r).then(res => { e.waitUntil(keep(key, res.clone())); return res; }).catch(async () => await caches.match(key) || await caches.match(key, { ignoreSearch: true }) || Response.error()));
});
