// Bourse aux services : besoins publiés par l'équipe et volontaires.
import { enCache } from './cache.js';
import { texte, dateValide, expirationApres } from './outils.js';

// Champs d'un besoin (coup de main, service à pourvoir ou appel), vérifiés : création et modification.
export function champsBesoin(corps, genre) {
  const poste = genre === 'poste', appel = genre === 'appel';
  const c = {
    titre: texte(corps.titre, 120),
    description: texte(corps.description, appel ? 1500 : 1000),
    date: !poste && !appel && dateValide(corps.date) ? corps.date : '',
    fin: appel && /^\d{4}-\d{2}-\d{2}$/.test(corps.fin || '') ? corps.fin : '',
    duree: poste ? texte(corps.duree, 160) : '',
    mission: poste ? texte(corps.mission, 2000) : '',
    lieu: texte(corps.lieu, 200),
    places: Math.max(0, Math.min(200, parseInt(corps.places, 10) || 0)),
  };
  if (!c.titre) throw new Error('Le titre est obligatoire.');
  if (appel && !c.fin) throw new Error('Indiquez jusqu\'à quand l\'appel reste affiché.');
  if (appel && !c.description) throw new Error('Écrivez le texte de l\'appel.');
  return c;
}

// Fin de vie d'un besoin dans KV : après sa date (ou la fin de l'appel) ; sans date, 90 jours (un an pour un service à pourvoir).
// « garder » : expiration déjà fixée, reprise quand rien ne la change (modification d'un besoin sans date).
export function expirationBesoin(genre, c, garder) {
  if (genre === 'appel') return expirationApres(c.fin + 'T23:59', 7);
  if (c.date) return expirationApres(c.date, 7);
  return garder || Math.floor(Date.now() / 1000) + (genre === 'poste' ? 365 : 90) * 86400;
}

// Besoins avec leurs volontaires, gardés en cache (voir lib/cache.js) ; à oublier après chaque modification (« besoins »).
export const besoinsAvecOffres = (env) => enCache(env, 'besoins', async () => {
  const besoins = await listerBesoins(env);
  for (const b of besoins) b.offres = await listerOffres(env, b.id);
  return besoins;
});
export async function listerBesoins(env) {
  const besoins = [];
  let cursor;
  do {
    const r = await env.DB.list({ prefix: 'besoin:', cursor });
    for (const k of r.keys) {
      const b = await env.DB.get(k.name, 'json');
      if (b) besoins.push(b);
    }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return besoins;
}

export async function listerOffres(env, id) {
  const offres = [];
  let cursor;
  do {
    const r = await env.DB.list({ prefix: `offre:${id}:`, cursor });
    for (const k of r.keys) {
      const o = await env.DB.get(k.name, 'json');
      if (o) offres.push({ cle: k.name, ...o });
    }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return offres;
}

export async function compterOffres(env, id) {
  let n = 0, cursor;
  do {
    const r = await env.DB.list({ prefix: `offre:${id}:`, cursor });
    n += r.keys.length;
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return n;
}
