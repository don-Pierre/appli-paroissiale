// POST /api/groupes/:id/messages : un parent écrit aux animateurs du groupe.
//   { prenom, texte, consentement, abonnement? }            → nouveau fil ; renvoie { id, cle } (gardés sur le téléphone)
//   { fil, cle, texte }                                      → le parent ajoute un message à son fil
// Aucune coordonnée n'est demandée ni gardée (décision de Pierre). Seuls les animateurs du groupe lisent.
import { json, erreur, lireJSON, texte, verifierKV } from '../../../../lib/outils.js';
import { lireFil, ecrireFil, nouveauFil, filPublic } from '../../../../lib/messages.js';
import { notifierAnimateurs, cleAbonnement } from '../../../../lib/push.js';
import { verifierAntiRobot } from '../../../../lib/antirobot.js';
import { interlocuteurs, estMajeurs } from '../../../../lib/groupes.js';

export async function onRequestPost({ request, env, params, waitUntil }) {
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Groupe introuvable', 404);
  const g = await env.DB.get('groupe:' + params.id, 'json');
  if (!g || (g.type || 'groupe') !== 'groupe') return erreur('Groupe introuvable', 404);
  if (!interlocuteurs(g).length) return erreur('Ce groupe n\'a pas encore d\'animateur dans l\'appli : contactez le secrétariat.', 409);
  let corps;
  try { corps = await lireJSON(request, 5000); } catch (e) { return erreur(e.message); }
  if (texte(corps.site)) return json({ ok: true });
  const message = texte(corps.texte, 800);
  if (!message) return erreur('Le message est vide.');

  let f;
  if (corps.fil) {
    f = await lireFil(env, g.id, String(corps.fil).replace(/[^0-9a-f]/g, ''));
    if (!f || f.cle !== corps.cle) return erreur('Cette conversation n\'existe plus.', 404);
    f.messages = [...f.messages, { de: 'parent', texte: message, le: new Date().toISOString() }].slice(-50);
  } else {
    if (corps.consentement !== true) return erreur("Merci de cocher l'accord sur l'utilisation de votre message.");
    const refus = await verifierAntiRobot(request, env, corps);
    if (refus) return refus;
    const prenom = texte(corps.prenom, 40);
    if (!prenom) return erreur('Indiquez le prénom de votre enfant.');
    f = nouveauFil(g.id, prenom, message);
    // Pour prévenir ce téléphone quand les animateurs répondent (seulement s'il est déjà abonné aux notifications).
    if (typeof corps.abonnement === 'string' && /^https:\/\//.test(corps.abonnement)) f.abo = await cleAbonnement(corps.abonnement);
  }
  if (['fr', 'en', 'pt', 'ta'].includes(corps.langue)) f.l = corps.langue;
  if (corps.fil && typeof corps.abonnement === 'string' && /^https:\/\//.test(corps.abonnement)) f.abo = await cleAbonnement(corps.abonnement);
  await ecrireFil(env, f);
  waitUntil(notifierAnimateurs(env, g.id, { titre: 'Nouveau message · ' + g.nom, corps: estMajeurs(g) ? 'Un jeune a écrit aux animateurs.' : 'Un parent a écrit aux animateurs.', url: '/equipe' }));
  return json({ ok: true, id: f.id, cle: f.cle, fil: filPublic(f) });
}
