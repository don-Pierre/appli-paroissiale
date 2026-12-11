// Affiches temporaires (ex. horaires de Noël) : une image ou un PDF déposé par le secrétariat ou un prêtre,
// montré en grand sur l'accueil de l'appli jusqu'à une date de fin, puis effacé tout seul.
// KV : « affiches » = la liste [{ id, titre, jusqua, type, nom, le, par }] ; « affiche:<id> » = le fichier.
export const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const MAX_TAILLE = 5 * 1024 * 1024;
export const MAX_AFFICHES = 6;
export const MAX_JOURS = 92; // trois mois au plus

const fJour = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });
export const jourParis = (dec = 0) => fJour.format(new Date(Date.now() + dec * 86400000));

// Fin de la journée « jusqua » (heure de Paris, avec une heure de marge), en secondes epoch : expiration KV.
export const expirationDe = (jusqua) => Math.floor(Date.parse(jusqua + 'T23:59:59+01:00') / 1000) + 3600;

// La liste, sans les affiches dont la date est passée.
export async function lireAffiches(env) {
  const l = (await env.DB.get('affiches', 'json')) || [];
  const aujourdhui = jourParis(0);
  return (Array.isArray(l) ? l : []).filter((a) => a.jusqua >= aujourdhui);
}
export async function ecrireAffiches(env, liste) {
  if (!liste.length) { await env.DB.delete('affiches'); return; }
  const fin = Math.max(...liste.map((a) => expirationDe(a.jusqua)));
  await env.DB.put('affiches', JSON.stringify(liste), { expiration: fin });
}
export const vuePublique = (a) => ({ id: a.id, titre: a.titre, jusqua: a.jusqua, type: a.type });
