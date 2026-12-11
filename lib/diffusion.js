// Envoi d'une notification à beaucoup de téléphones, gratuitement.
//
// L'offre gratuite de Cloudflare limite chaque requête à 50 sous-requêtes et 10 ms de calcul : impossible
// d'envoyer 1 000 notifications d'un coup. On découpe donc l'envoi en petits lots, et c'est la page de
// l'espace équipe (le navigateur de la personne qui envoie) qui demande les lots un par un, avec une barre
// de progression. Chaque lot est une requête séparée, avec ses propres limites.
import { envoyer } from './push.js';
import { nouvelId } from './outils.js';

export const TAILLE_LOT = 8;

// Prépare un envoi : liste les abonnements choisis par `garder(metadonnees)`.
export async function creerDiffusion(env, garder, message) {
  const cles = [];
  const langs = {}; // clé de l'abonnement → langue (seulement si elle n'est pas le français)
  let cursor;
  do {
    const r = await env.DB.list({ prefix: 'abo:', cursor });
    for (const k of r.keys) if (garder(k.metadata || {})) { cles.push(k.name); if (k.metadata?.l && k.metadata.l !== 'fr') langs[k.name] = k.metadata.l; }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  const id = nouvelId();
  if (cles.length) await env.DB.put('diffusion:' + id, JSON.stringify({ message, cles, langs }), { expirationTtl: 86400 });
  return { id, total: cles.length, lots: Math.ceil(cles.length / TAILLE_LOT) };
}

// Message à envoyer à un téléphone : la variante de sa langue (message.lang[l]) si elle existe, sans les autres.
function pourLangue(message, l) {
  const { lang, ...base } = message || {};
  return l && lang && lang[l] ? { ...base, ...lang[l] } : base;
}

// Envoie le lot n° n d'un envoi préparé.
export async function traiterLot(env, id, n) {
  const job = await env.DB.get('diffusion:' + id, 'json');
  if (!job) return null;
  const tranche = job.cles.slice(n * TAILLE_LOT, (n + 1) * TAILLE_LOT);
  let envoyes = 0, echecs = 0;
  await Promise.all(tranche.map(async (cle) => {
    const abo = await env.DB.get(cle, 'json');
    if (!abo) return;
    try {
      const statut = await envoyer(env, abo, pourLangue(job.message, (job.langs || {})[cle]));
      if (statut === 404 || statut === 410) await env.DB.delete(cle); // téléphone désabonné ou appli supprimée
      else if (statut < 300) envoyes++;
      else echecs++;
    } catch { echecs++; }
  }));
  return { envoyes, echecs };
}

// Prépare un envoi à une liste précise d'abonnements (ex. les volontaires d'un service qui ont accepté les notifications).
export async function creerDiffusionCles(env, cles, message) {
  const liste = [...new Set(cles.filter((c) => /^abo:[\w-]{32}$/.test(c || '')))];
  const id = nouvelId();
  if (liste.length) await env.DB.put('diffusion:' + id, JSON.stringify({ message, cles: liste }), { expirationTtl: 86400 });
  return { id, total: liste.length, lots: Math.ceil(liste.length / TAILLE_LOT) };
}
