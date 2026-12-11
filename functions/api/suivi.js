// POST /api/suivi : le téléphone qui a envoyé des demandes consulte leur état.
// Il doit présenter, pour chaque demande, la clé reçue à l'envoi.
// POST /api/suivi { repondre: { id, cle, texte } } : la personne répond au secrétariat (demande de Pierre, 3 déc. 2026).
import { json, erreur, lireJSON, verifierKV, texte, DUREES } from '../../lib/outils.js';
import { echangesDemande } from '../../lib/demandes.js';
import { notifierEquipe, notifierPersonne, cleAbonnement } from '../../lib/push.js';
import { oublier } from '../../lib/cache.js';

const ID = /^[0-9]{13}-[0-9a-f]{12}$/;
const pourLaPersonne = (d) => echangesDemande(d).map(({ de, texte: t, le }) => ({ de, texte: t, le }));
// On ne répond qu'à un message du secrétariat, et jamais pour une intention de prière.
const peutRepondre = (d) => d.type !== 'intention' && echangesDemande(d).some((m) => m.de === 'secretariat');

export async function onRequestPost({ request, env, waitUntil }) {
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request, 5000); } catch (e) { return erreur(e.message); }
  if (corps.repondre) return repondre(env, corps.repondre, waitUntil);
  const liste = Array.isArray(corps.demandes) ? corps.demandes.slice(0, 20) : [];
  const resultats = [];
  for (const el of liste) {
    if (!el || typeof el !== 'object') continue;
    const { id, cle } = el;
    if (!ID.test(String(id)) || typeof cle !== 'string') continue;
    const d = await env.DB.get('demande:' + id, 'json');
    if (!d || d.cle !== cle) { resultats.push({ id, existe: false }); continue; }
    resultats.push({ id, existe: true, type: d.type, date: d.date, statut: d.statut, reponse: d.reponse || '', echanges: pourLaPersonne(d), peutRepondre: peutRepondre(d) });
  }
  return json({ demandes: resultats });
}

async function repondre(env, r, waitUntil) {
  const { id, cle } = r || {};
  if (!ID.test(String(id)) || typeof cle !== 'string') return erreur('Demande introuvable', 404);
  const { value: d, metadata } = await env.DB.getWithMetadata('demande:' + id, 'json');
  if (!d || d.cle !== cle) return erreur('Cette demande n\'existe plus.', 404);
  if (!peutRepondre(d)) return erreur('Vous pourrez répondre quand le secrétariat vous aura écrit.', 409);
  const message = texte(r.texte, 800);
  if (!message) return erreur('Le message est vide.');
  const avant = echangesDemande(d);
  const fin = avant.slice(-3);
  if (fin.length === 3 && fin.every((m) => m.de === 'personne')) return erreur('Attendez la réponse du secrétariat avant d\'écrire de nouveau.', 409);
  if (avant.length >= 40) return erreur('Cet échange est déjà long : appelez le secrétariat.', 409);
  d.echanges = [...avant, { de: 'personne', texte: message, le: new Date().toISOString() }];
  d.attente = true; // un message de la personne attend une réponse
  if (typeof r.abonnement === 'string' && /^https:\/\//.test(r.abonnement)) d.abo = await cleAbonnement(r.abonnement);
  if (d.statut === 'traitee') d.statut = 'en_cours';
  const expiration = Math.max(Math.floor(Date.parse(d.date) / 1000) + DUREES.demande, Math.floor(Date.now() / 1000) + 3600);
  await env.DB.put('demande:' + d.id, JSON.stringify(d), { expiration, metadata: { ...(metadata || {}), statut: d.statut, attente: true } });
  await oublier(env, 'demandes');
  // Sans nom ni contenu (écran verrouillé) ; à la personne à qui la demande est confiée, sinon au secrétariat.
  const notif = { titre: 'Réponse à une demande', corps: 'Nouveau message · ' + (d.libelle || d.type), url: '/equipe' };
  waitUntil(d.confieA ? notifierPersonne(env, d.confieA, notif) : notifierEquipe(env, notif));
  return json({ ok: true, echanges: pourLaPersonne(d) });
}
