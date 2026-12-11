// Mesure d'audience anonyme (lot 2 des statistiques, demande de Pierre, 11 déc. 2026).
// Écrite dans Workers Analytics Engine (gratuit : 100 000 points par jour, gardés 3 mois), jamais dans KV (quota de 1 000 écritures).
// Aucun cookie, aucune adresse IP, aucun identifiant de téléphone : seulement un type d'événement et quelques catégories.
//   blob1 = type : « jour » (un téléphone a ouvert l'appli aujourd'hui, une fois par jour ; double1 = 1 si c'est sa première fois de la semaine),
//           « page » (page vue), « notif » (notification touchée), « envoi » (notification remise au service de push)
//   blob2..blob4 = catégories (mode installée ou navigateur, type d'appareil, langue ; nom de la page ; destinataires d'un envoi).
// Lecture : API SQL d'Analytics Engine, avec la clé STATS_JETON (droit « Account Analytics : Read »), tapée dans publier.sh.

export function mesurer(env, type, a = '', b = '', c = '', valeur = 0) {
  try { env?.MESURES?.writeDataPoint({ blobs: [type, a, b, c], doubles: [valeur], indexes: ['appli'] }); } catch { /* jamais bloquant */ }
}

export const LANGUES = ['fr', 'pt', 'en', 'ta'];
export const MODES = ['installee', 'navigateur'];
export const APPAREILS = ['iphone', 'android', 'ordinateur', 'autre'];
// Nom de page : premier mot de l'adresse (#/messes, #/groupe/…), et le type pour une démarche (#/demande/rdv → demande/rdv).
export const pageValide = (v) => typeof v === 'string' && /^[a-z0-9-]{1,30}(\/[a-z0-9-]{1,30})?$/.test(v);

export const mesuresReliees = (env) => !!(env.STATS_JETON && /^[0-9a-f]{32}$/.test(env.CF_COMPTE || '') && /^[a-z0-9_]{1,60}$/.test(env.MESURES_JEU || ''));

async function sql(env, requete) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_COMPTE}/analytics_engine/sql`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.STATS_JETON },
    body: requete + ' FORMAT JSON',
  });
  if (!r.ok) {
    const t = (await r.text()).slice(0, 300);
    // Avant le tout premier point écrit, le jeu de données n'existe pas encore : rien à montrer.
    if (/unknown table|does not exist|not found/i.test(t)) return [];
    throw new Error(`Lecture de la fréquentation impossible (${r.status}). Vérifiez la clé des statistiques (sh publier.sh).`);
  }
  return ((await r.json()).data || []).map((l) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, /^n$|^total$/.test(k) ? Number(v) || 0 : v])));
}

// Fréquentation des 12 dernières semaines (Analytics Engine garde 3 mois).
export async function lireFrequentation(env) {
  const jeu = env.MESURES_JEU;
  const [parJour, parSemaine, repartition, pages, notifs] = await Promise.all([
    sql(env, `SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS jour, SUM(_sample_interval) AS n FROM ${jeu} WHERE blob1 = 'jour' AND timestamp > NOW() - INTERVAL '30' DAY GROUP BY jour ORDER BY jour`),
    sql(env, `SELECT toStartOfWeek(timestamp) AS semaine, SUM(_sample_interval) AS n FROM ${jeu} WHERE blob1 = 'jour' AND double1 = 1 AND timestamp > NOW() - INTERVAL '84' DAY GROUP BY semaine ORDER BY semaine`),
    sql(env, `SELECT blob2 AS mode, blob3 AS appareil, blob4 AS langue, SUM(_sample_interval) AS n FROM ${jeu} WHERE blob1 = 'jour' AND timestamp > NOW() - INTERVAL '28' DAY GROUP BY mode, appareil, langue`),
    sql(env, `SELECT blob2 AS page, SUM(_sample_interval) AS n FROM ${jeu} WHERE blob1 = 'page' AND timestamp > NOW() - INTERVAL '30' DAY GROUP BY page ORDER BY n DESC LIMIT 20`),
    sql(env, `SELECT toStartOfWeek(timestamp) AS semaine, blob1 AS type, SUM(_sample_interval) AS n FROM ${jeu} WHERE (blob1 = 'notif' OR (blob1 = 'envoi' AND blob2 = 'paroissiens')) AND timestamp > NOW() - INTERVAL '84' DAY GROUP BY semaine, type ORDER BY semaine`),
  ]);
  const somme = (cle) => { const o = {}; for (const l of repartition) o[l[cle] || '?'] = (o[l[cle] || '?'] || 0) + l.n; return o; };
  const semaines = {};
  for (const l of notifs) { const s = String(l.semaine).slice(0, 10); semaines[s] ||= { envoyees: 0, ouvertes: 0 }; semaines[s][l.type === 'notif' ? 'ouvertes' : 'envoyees'] += l.n; }
  return {
    parJour: parJour.map((l) => ({ jour: String(l.jour).slice(0, 10), n: l.n })),
    parSemaine: parSemaine.map((l) => ({ semaine: String(l.semaine).slice(0, 10), n: l.n })),
    modes: somme('mode'), appareils: somme('appareil'), langues: somme('langue'),
    pages: pages.map((l) => ({ page: l.page, n: l.n })),
    notifications: Object.entries(semaines).sort().map(([semaine, v]) => ({ semaine, ...v })),
  };
}
