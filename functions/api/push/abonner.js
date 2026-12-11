// POST /api/push/abonner : un téléphone indique les groupes dont il veut les alertes,
// et s'il veut les annonces de la paroisse (annonces urgentes, feuille de la semaine).
// Rien de personnel n'est stocké : l'adresse technique du téléphone et la liste des groupes.
import { json, erreur, lireJSON, verifierKV } from '../../../lib/outils.js';
import { cleAbonnement } from '../../../lib/push.js';

const SERVICES = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|mozilla\.com|mozaws\.net|windows\.com|notify\.windows\.com|push\.apple\.com)\//;

export async function onRequestPost({ request, env }) {
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request, 5000); } catch (e) { return erreur(e.message); }
  const a = corps.abonnement || {};
  if (typeof a.endpoint !== 'string' || !SERVICES.test(a.endpoint) || !a.keys?.p256dh || !a.keys?.auth) return erreur('Abonnement invalide');
  const groupes = (Array.isArray(corps.groupes) ? corps.groupes : []).filter((g) => /^[0-9a-f]{12}$/.test(g)).slice(0, 30);
  const annonces = corps.annonces === true;
  const cle = await cleAbonnement(a.endpoint);
  if (!groupes.length && !annonces) { await env.DB.delete(cle); return json({ ok: true, groupes: [], annonces: false }); }
  const abo = { endpoint: a.endpoint, keys: { p256dh: String(a.keys.p256dh), auth: String(a.keys.auth) } };
  // L'abonnement est recopié dans les métadonnées (lues avec la liste, sans lecture en plus) s'il tient dans la limite de 1 Ko.
  // Rappel la veille des séances (sr = « sans rappel ») et langue des notifications envoyées par le serveur.
  const reglages = { ...(corps.rappels === false ? { sr: true } : {}), l: ['fr', 'pt', 'en', 'ta'].includes(corps.langue) ? corps.langue : 'fr' };
  const complet = { groupes, annonces, ...reglages, e: abo.endpoint, k: abo.keys.p256dh, a: abo.keys.auth };
  await env.DB.put(cle, JSON.stringify(abo), {
    expirationTtl: 400 * 86400,
    metadata: JSON.stringify(complet).length < 1000 ? complet : { groupes, annonces, ...reglages },
  });
  return json({ ok: true, groupes, annonces });
}
