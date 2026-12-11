// POST /api/sondages/:id/vote { choix } : un vote anonyme.
import { json, erreur, lireJSON, verifierKV, maintenantParis } from '../../../../lib/outils.js';
import { oublier } from '../../../../lib/cache.js';
import { empreinte, vuePublique, normaliser, votant, cookieVotant, cleVote } from '../../../../lib/sondages.js';

export async function onRequestPost({ request, env, params }) {
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Sondage introuvable', 404);
  let corps;
  try { corps = await lireJSON(request, 500); } catch (e) { return erreur(e.message); }
  const brut = await env.DB.get('sondage:' + params.id, 'json');
  const s = brut ? normaliser(brut) : null;
  if (!s || s.fin < maintenantParis().slice(0, 10)) return erreur('Ce sondage est terminé.', 404);
  // Une réponse par question (« reponses »), ou « choix » seul pour un sondage d'une question.
  const reponses = (Array.isArray(corps.reponses) ? corps.reponses : [corps.choix]).map(Number);
  if (reponses.length !== s.questions.length || reponses.some((i, q) => !Number.isInteger(i) || i < 0 || i >= s.questions[q].choix.length)) return erreur('Répondez à toutes les questions.');
  // Ce téléphone a-t-il déjà répondu ? (cookie « votant ») : on renvoie les résultats, sans compter une deuxième fois.
  const v = votant(request);
  const cleV = await cleVote(env, s.id, v.id);
  const avecCookie = (corpsRep, statut = 200) => { const r = json(corpsRep, statut); if (v.nouveau) r.headers.append('Set-Cookie', cookieVotant(v.id)); return r; };
  if (!v.nouveau && (await env.DB.get(cleV))) return avecCookie({ erreur: 'Vous avez déjà répondu à ce sondage.', dejaRepondu: true, sondage: vuePublique(s) }, 409);
  // Au plus 3 votes par sondage depuis une même connexion (une famille sur le même wifi peut voter, pas plus).
  const e = await empreinte(env, request, 'sondage:' + s.id);
  if (e) {
    const cle = `limite:vote:${s.id}:${e}`;
    const n = Number(await env.DB.get(cle)) || 0;
    if (n >= 3) return erreur('Trop de votes depuis cette connexion.', 429);
    await env.DB.put(cle, String(n + 1), { expirationTtl: 60 * 86400 });
  }
  reponses.forEach((i, q) => { s.questions[q].totaux[i] = (s.questions[q].totaux[i] || 0) + 1; });
  await env.DB.put('sondage:' + s.id, JSON.stringify(s), { expiration: s.expiration });
  await oublier(env, 'sondages');
  await env.DB.put(cleV, '1', { expiration: s.expiration });
  return avecCookie({ sondage: vuePublique(s) });
}
