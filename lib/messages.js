// Messages des parents aux animateurs d'un groupe (décision de Pierre, déc. 2026) :
// directs (sans passer par le secrétariat), sans aucune coordonnée (prénom de l'enfant + groupe),
// réponses seulement dans l'appli, jamais de conversation entre parents. Effacés 3 mois après le dernier message.
import { texte, aleatoire, nouvelId } from './outils.js';
import { enCache, oublier } from './cache.js';

export const DUREE_FIL = 90 * 86400;
const cle = (groupe, id) => `fil:${groupe}:${id}`;

export async function lireFil(env, groupe, id) {
  return env.DB.get(cle(groupe, id), 'json');
}

export async function ecrireFil(env, f) {
  const dernier = f.messages[f.messages.length - 1];
  await env.DB.put(cle(f.groupe, f.id), JSON.stringify(f), {
    expirationTtl: DUREE_FIL,
    // Ce que voit la liste des animateurs sans ouvrir le fil.
    metadata: { prenom: f.prenom, maj: dernier.le, attente: dernier.de === 'parent', extrait: dernier.texte.slice(0, 80) },
  });
  await oublier(env, 'fils:' + f.groupe);
}

export function nouveauFil(groupe, prenom, message) {
  return { id: nouvelId(), groupe, cle: aleatoire(18), prenom: texte(prenom, 40), abo: '', messages: [{ de: 'parent', texte: message, le: new Date().toISOString() }] };
}

// Version envoyée au téléphone du parent : jamais le nom de l'animateur qui a répondu.
export const filPublic = (f) => ({ id: f.id, groupe: f.groupe, prenom: f.prenom, messages: f.messages.map(({ de, texte: t, le, ref }) => ({ de, texte: t, le, ...(ref ? { ref: true } : {}) })) });

// Gardés en cache par groupe (voir lib/cache.js) : la page des animateurs les relit chaque minute.
export async function listerFils(env, groupe) {
  return (await enCache(env, 'fils:' + groupe, () => listerFilsKV(env, groupe))).sort((a, b) => (b.maj || '').localeCompare(a.maj || ''));
}
async function listerFilsKV(env, groupe) {
  const fils = [];
  let cursor;
  do {
    const r = await env.DB.list({ prefix: `fil:${groupe}:`, cursor });
    for (const k of r.keys) fils.push({ id: k.name.split(':')[2], groupe, ...(k.metadata || {}) });
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return fils.sort((a, b) => (b.maj || '').localeCompare(a.maj || ''));
}
