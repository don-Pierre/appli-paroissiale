// Petit cache dans KV, pour ne pas relister à chaque visite.
// L'offre gratuite de Cloudflare limite les « listes » à 1 000 par jour (et les écritures à 1 000) : l'accueil de
// l'appli et l'espace équipe (relu chaque minute) en consommaient des centaines par heure (alerte du 3 déc. 2026).
// Principe : le résultat d'une liste est gardé quelques heures ; toute modification le marque « à refaire ».
// Juste après une modification, une liste de KV peut encore être en retard (jusqu'à une minute) : pendant
// 90 secondes, le résultat n'est gardé que 60 secondes, pour ne pas figer une liste incomplète.
const DUREE = 6 * 3600;
const RETARD = 90 * 1000;

export async function enCache(env, cle, construire, duree = DUREE) {
  const c = await env.DB.get('cache:' + cle, 'json');
  if (c && c.v !== undefined) return c.v;
  const v = await construire();
  const recent = c && c.sale && Date.now() - c.sale < RETARD;
  try {
    await env.DB.put('cache:' + cle, JSON.stringify(recent ? { v, sale: c.sale } : { v }), { expirationTtl: recent ? 60 : duree });
  } catch { /* quota atteint : on sert quand même le résultat */ }
  return v;
}

// À appeler après chaque modification des données mises en cache.
export async function oublier(env, ...cles) {
  await Promise.all(cles.map((c) => env.DB.put('cache:' + c, JSON.stringify({ sale: Date.now() }), { expirationTtl: 300 }).catch(() => {})));
}
