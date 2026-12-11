// Do not cache credentials, private Firestore data, HTML workspace or stale modules.
const CACHE='cerepresence-offline-v4.1.0';
const offline=new URL('offline.html',self.registration.scope).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.add(offline)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('cerepresence-offline-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url),scope=new URL(self.registration.scope);if(e.request.method!=='GET'||e.request.mode!=='navigate'||u.origin!==scope.origin||![scope.pathname,scope.pathname+'index.html'].includes(u.pathname))return;e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>caches.match(offline).then(r=>r||new Response('Offline. Sambungkan internet.',{headers:{'Content-Type':'text/plain; charset=utf-8'}}))));});
