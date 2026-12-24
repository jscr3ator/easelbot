// Pictures come through the sealed line, which only the page holds. This asks the page for them and keeps nothing.
self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (u.origin !== location.origin || !u.pathname.startsWith('/shots/')) return
  e.respondWith((async () => { const page = await self.clients.get(e.clientId); if (!page) return new Response('', { status: 404 }); const c = new MessageChannel(), got = new Promise(ok => { c.port1.onmessage = m => ok(m.data); setTimeout(() => ok(null), 30000) }); page.postMessage({ shot: u.pathname }, [c.port2]); const x = await got; return x ? new Response(x, { headers: { 'content-type': 'image/png' } }) : new Response('', { status: 404 }) })())
})
