// Sondages anonymes : une question, 2 à 5 réponses, une date de fin.
// Aucun nom ni compte : le téléphone retient qu'il a voté ; le serveur limite les votes depuis une même connexion
// (empreinte de l'adresse salée par sondage, jamais l'adresse elle-même).
// Un sondage a une ou plusieurs questions : { questions: [{ question, choix, totaux }] }.
// Les premiers sondages (une seule question, champs à plat) sont convertis à la lecture.
import { enCache } from './cache.js';
export function normaliser(s) {
  if (!s.questions) s.questions = [{ question: s.question, choix: s.choix, totaux: s.totaux }];
  delete s.question; delete s.choix; delete s.totaux;
  return s;
}
export const nbReponses = (s) => s.questions[0].totaux.reduce((a, b) => a + b, 0);

// Gardés en cache (voir lib/cache.js) ; à oublier après chaque modification ou vote (« sondages »).
export async function listerSondages(env) {
  return (await enCache(env, 'sondages', () => listerSondagesKV(env))).map(normaliser).sort((a, b) => b.cree.localeCompare(a.cree));
}
async function listerSondagesKV(env) {
  const liste = [];
  let cursor;
  do {
    const r = await env.DB.list({ prefix: 'sondage:', cursor });
    for (const k of r.keys) { const s = await env.DB.get(k.name, 'json'); if (s) liste.push(s); }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return liste;
}

export async function empreinte(env, request, sel) {
  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (!ip) return '';
  const octets = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${env.SECRET || ''}|${sel}|${ip}`));
  return [...new Uint8Array(octets)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Vue publique : la question, les réponses et les totaux (affichés seulement après avoir voté).
export const vuePublique = (s, resultats = false) => ({ id: s.id, questions: s.questions, fin: s.fin, cree: s.cree, votes: nbReponses(s), resultats });

// Jours au format AAAA-MM-JJ (calendrier, sans fuseau).
export const jourPlus = (jour, n) => new Date(Date.parse(jour + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
// Résultats publiés sur l'accueil après la fin, pendant « resultatsJours » jours (1 à 30, choisis dans l'espace équipe) :
// « resultatsJusqua » en heure de Paris (AAAA-MM-JJTHH:MM).
export const dureeResultats = (n) => Math.max(1, Math.min(30, Math.round(Number(n)) || 1));
export const finDesResultats = (s, maintenant, jours = s.resultatsJours || 1) => s.fin < maintenant.slice(0, 10)
  ? jourPlus(maintenant.slice(0, 10), jours) + maintenant.slice(10)   // déjà terminé : à partir de maintenant
  : jourPlus(s.fin, jours) + 'T23:59';                               // en cours : à partir de la fin

// Un téléphone (ou un navigateur) qui a voté : un cookie « votant » aléatoire, gardé deux ans, lu seulement par /api/sondages.
// Le serveur retient « ce votant a répondu à ce sondage » (empreinte salée, sans rien qui identifie la personne).
import { lireCookie, cookie, aleatoire } from './outils.js';
export const COOKIE_VOTANT = 'votant';
export function votant(request) {
  const v = lireCookie(request, COOKIE_VOTANT);
  return /^[\w-]{16,64}$/.test(v || '') ? { id: v, nouveau: false } : { id: aleatoire(18), nouveau: true };
}
export const cookieVotant = (id) => cookie(COOKIE_VOTANT, id, { path: '/api/sondages', maxAge: 2 * 365 * 86400 });
export async function cleVote(env, sondageId, votantId) {
  const o = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${env.SECRET || ''}|vote|${sondageId}|${votantId}`));
  return `vote:${sondageId}:` + [...new Uint8Array(o)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}
