// Service worker : l'appli s'ouvre même sans réseau ; reçoit les notifications des groupes suivis.
const CACHE = 'paroisse-v89';
// Pas de /index.html : Cloudflare le redirige vers /, et une réponse redirigée ne peut pas servir de page de secours.
const COQUILLE = ['/', '/app.css', '/app.js', '/textes.js', '/textes-pt.js', '/config.js', '/manifest.webmanifest', '/icone-192.png', '/logo.webp',
  '/polices/josefin-sans-latin-700-normal.woff2', '/polices/source-sans-3-latin-400-normal.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(COQUILLE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((cles) => Promise.all(cles.filter((k) => k !== CACHE && k !== 'pastille').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (/^\/(api|auth|cal|equipe|installation)/.test(url.pathname)) return;
  // Réseau d'abord (dernière version), cache en secours.
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) { const copie = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copie)); }
        return r;
      })
      .catch(() => caches.match(e.request)
        .then((r) => r || (e.request.mode === 'navigate' ? caches.match('/') : null))
        .then((r) => r || Response.error()))
  );
});

// Pastille sur l'icône de l'appli (iPhone avec l'appli installée, Android) : nombre de notifications non lues.
// Le compteur est gardé dans le cache (le service peut s'arrêter entre deux notifications) ; l'appli le remet à zéro à l'ouverture.
async function majPastille(ajout) {
  try {
    const c = await caches.open('pastille');
    const r = await c.match('/__pastille');
    const n = ajout ? (r ? Number(await r.text()) || 0 : 0) + ajout : 0;
    await c.put('/__pastille', new Response(String(n)));
    if (self.navigator && 'setAppBadge' in self.navigator) await (n ? self.navigator.setAppBadge(n) : self.navigator.clearAppBadge());
  } catch { /* pastille non prise en charge : sans gravité */ }
}

self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { m = { corps: e.data ? e.data.text() : '' }; }
  e.waitUntil(Promise.all([majPastille(1), self.registration.showNotification(m.titre || 'Paroisse', {
    body: m.corps || '',
    icon: '/icone-192.png?v=2',
    // Android : petite icône monochrome (deux croix blanches) dans la barre d'état.
    badge: '/icone-badge.png',
    data: { url: m.url || '/' },
    tag: m.url || 'paroisse',
    renotify: true,
  })]));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // Un paramètre unique force un vrai chargement : la page ouverte depuis la notification est toujours la dernière version
  // (sinon, une appli restée en arrière-plan ne ferait que changer d'écran, avec son ancien code).
  const u = new URL(e.notification.data?.url || '/', location.origin);
  u.searchParams.set('n', Date.now().toString(36));
  const cible = u.href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((fenetres) => {
    for (const f of fenetres) if (f.url.startsWith(location.origin)) { f.navigate(cible); return f.focus(); }
    return self.clients.openWindow(cible);
  }));
});
