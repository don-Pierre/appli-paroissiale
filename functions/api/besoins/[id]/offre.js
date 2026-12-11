// POST /api/besoins/:id/offre : un paroissien se propose pour un service.
// Il reçoit en retour un identifiant et un code secret, gardés sur son téléphone : il peut ainsi suivre sa proposition,
// lire les messages de l'équipe aux volontaires et la retirer (3 déc. 2026). L'équipe est prévenue par notification.
import { json, erreur, lireJSON, texte, cleRecente, aleatoire, verifierKV } from '../../../../lib/outils.js';
import { oublier } from '../../../../lib/cache.js';
import { compterOffres } from '../../../../lib/besoins.js';
import { verifierAntiRobot } from '../../../../lib/antirobot.js';
import { notifierEquipe, cleAbonnement } from '../../../../lib/push.js';

export async function onRequestPost({ request, env, params, waitUntil }) {
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request); } catch (e) { return erreur(e.message); }
  if (texte(corps.site)) return json({ ok: true });

  const b = await env.DB.get('besoin:' + params.id, 'json');
  if (!b) return erreur('Ce service n\'existe plus.', 404);
  if (corps.consentement !== true) return erreur("Merci de cocher l'accord sur l'utilisation de vos informations.");
  const refus = await verifierAntiRobot(request, env, corps);
  if (refus) return refus;

  const nom = texte(corps.nom, 120);
  const telephone = texte(corps.telephone, 40);
  const message = texte(corps.message, 800);
  if (!nom || !telephone) return erreur('Nom et téléphone sont nécessaires pour vous recontacter.');

  const deja = await compterOffres(env, b.id);
  if (b.places && deja >= b.places) {
    return erreur('Merci ! Il y a déjà assez de volontaires pour ce service.', 409);
  }

  const id = cleRecente();
  const secret = aleatoire(18);
  // Le téléphone qui reçoit les notifications : pour lui transmettre les messages de l'équipe aux volontaires.
  const abo = typeof corps.abonnement === 'string' && /^https:\/\//.test(corps.abonnement) ? await cleAbonnement(corps.abonnement) : '';
  const expiration = b.expiration;
  await env.DB.put(`offre:${b.id}:${id}`, JSON.stringify({ nom, telephone, message, date: new Date().toISOString(), secret, ...(abo ? { abo } : {}) }),
    expiration ? { expiration } : { expirationTtl: 90 * 86400 });
  await oublier(env, 'besoins');
  // L'équipe est prévenue (sans nom ni téléphone : écran verrouillé).
  const avis = notifierEquipe(env, { titre: 'Nouveau volontaire', corps: b.titre + (b.places ? ` (${deja + 1}/${b.places})` : ''), url: '/equipe' }, { pourUneDemandeNouvelle: false }).catch(() => null);
  if (waitUntil) waitUntil(avis); else await avis;
  return json({ ok: true, id, secret });
}
