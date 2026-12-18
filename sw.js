// Mode hors ligne de l'appli « Programme sport 2027 ».
// Fichiers de l'appli : le réseau d'abord (pour avoir la dernière version), la copie en cache si le réseau
// est coupé ou met plus de 4 secondes à répondre. Polices Google : la copie en cache d'abord.
const C = 'sport27';
const CORE = ['./', 'index.html', 'app.js', 'prog.js', 'exo.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) e.respondWith(netFirst(r));
  else if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') e.respondWith(cacheFirst(r));
});

async function netFirst(r) {
  const c = await caches.open(C);
  const net = fetch(r, { cache: 'no-cache' }).then(res => { if (res && res.ok) c.put(r, res.clone()); return res; });
  try {
    return await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('lent')), 4000))]);
  } catch (e) {
    const h = (await c.match(r, { ignoreSearch: true })) || (r.mode === 'navigate' ? await c.match('index.html') || await c.match('./') : null);
    return h || net;
  }
}
async function cacheFirst(r) {
  const c = await caches.open(C);
  const h = await c.match(r);
  if (h) return h;
  const res = await fetch(r);
  if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone());
  return res;
}
