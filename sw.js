// Mode hors ligne et notifications de l'appli « Programme sport 2027 ».
// Fichiers de l'appli : le réseau d'abord (pour avoir la dernière version), la copie en cache si le réseau
// est coupé ou met plus de 4 secondes à répondre. Polices Google : la copie en cache d'abord.
const C = 'sport27', ETAT = 'sport27-etat';
const CORE = ['./', 'index.html', 'app.js', 'prog.js', 'exo.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && k !== ETAT).map(k => caches.delete(k)))).then(() => self.clients.claim()));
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

// ---------- Notifications ----------
// Le service d'envoi ne connaît que le planning prévu. L'appli recopie ici l'état de ta journée
// (séances faites, pesée, routine…) : le message s'adapte à ce que tu as déjà fait.
const urlOf = n => new URL('./' + n, self.registration.scope).href;
async function readJson(n) { try { const c = await caches.open(ETAT), r = await c.match(urlOf(n)); return r ? await r.json() : null; } catch (e) { return null; } }
async function writeJson(n, o) { try { const c = await caches.open(ETAT); await c.put(urlOf(n), new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } })); } catch (e) { } }

function nextStep(s) {
  if (s.pm && !s.pm.done) return s.pm.n + ' à ' + s.pm.h + '.';
  if (!(s.hab && s.hab.rout)) return 'routine du soir à 22 h 15.';
  return 'profite de ta journée.';
}
function texte(p, st) {
  const s = st && st.d === p.d ? st : null, serie = s && s.streak >= 2 ? ' Série en cours : ' + s.streak + ' séances.' : '';
  switch (p.k) {
    case 'lev':
      if (s && s.w) return ['Pesée notée ✓', 'Maintenant : 10 min de lumière dehors. Bonne journée.'];
      return ['Debout, c\'est l\'heure', 'Pesée avant de boire ou de manger, puis 10 min de lumière. La routine du matin te guide.'];
    case 'am':
      if (s && s.am && s.am.done) return ['Séance déjà faite ✅', 'Bien joué. Prochaine étape : ' + nextStep(s)];
      if (s && !s.am) return ['Pas de séance ce matin', 'Ton planning a changé : marche et habitudes du jour.'];
      return [(s && s.am ? s.am.n : p.n || 'Séance du jour') + ' · ' + p.h, 'Check de 30 s, puis go. Pas le temps ? La version 10 min compte.' + serie];
    case 'caf':
      return ['Dernière caféine', 'Après 13 h : infusion ou eau, thé à la menthe compris. Ta nuit te dira merci.'];
    case 'col':
      if (s && !s.pm) return ['Collation de 16 h', 'Pas de séance ce soir : collation seulement si tu as faim.'];
      return ['Collation de 16 h', 'Un aliment « muscle » et un fruit, pour tenir jusqu\'à la séance du soir.'];
    case 'pm':
      if (s && s.pm && s.pm.done) return ['Séance du soir faite ✅', 'Routine du soir à 22 h 15, puis au lit.'];
      if (s && !s.pm) return ['Pas de séance ce soir', 'Ton planning a changé : marche ou repos, puis la routine du soir.'];
      return [(s && s.pm ? s.pm.n : p.n || 'Séance du soir') + ' · ' + p.h, 'Modérée, jamais à fond le soir. Même 10 min comptent.'];
    case 'rout':
      if (s && s.hab && s.hab.rout) return ['Routine faite ✅', 'Bonne nuit. Lever demain à ' + (s.wake || '7 h 30') + '.'];
      return ['Routine du soir', 'Écrans coupés, mobilité, respiration : la routine guidée t\'accompagne.' + (s && s.done ? ' Tout le reste est fait 💪' : '')];
    case 'bilan':
      if (s && s.bdone) return ['Bilan fait ✅', s.saveOld ? 'Pense à exporter ta sauvegarde de la semaine.' : 'Bon dimanche de repos.'];
      return ['Bilan du dimanche', 'Taille, hanches, 5 questions, puis la sauvegarde. 5 minutes.'];
    default:
      return [p.t || 'Sport 27', p.b || ''];
  }
}
self.addEventListener('push', e => {
  let p = {}; try { p = e.data ? e.data.json() : {}; } catch (x) { p = { t: 'Sport 27', b: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    const st = await readJson('etat.json'), [t, b] = texte(p, st);
    await writeJson('push-last.json', { at: Date.now(), k: p.k || '', t });
    try {
      const same = st && st.d === p.d, n = same ? st.todo : p.todo;
      if (self.navigator.setAppBadge && n != null) { if (n > 0) await self.navigator.setAppBadge(n); else if (self.navigator.clearAppBadge) await self.navigator.clearAppBadge(); }
    } catch (x) { }
    await self.registration.showNotification(t, { body: b, tag: p.k || 'sport27', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: './' } });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if ('focus' in c) return c.focus(); }
    if (self.clients.openWindow) return self.clients.openWindow('./');
  })());
});
