// POST /api/equipe/alertes : active ou coupe, sur cet appareil, la notification « nouvelle demande »
// (secrétariat et prêtres : nouvelles demandes ; animateurs : messages des parents de leurs groupes).
import { json, erreur, exigeEquipe, lireJSON, verifierKV } from '../../../lib/outils.js';
import { cleAbonnement } from '../../../lib/push.js';

const SERVICES = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|mozilla\.com|mozaws\.net|windows\.com|notify\.windows\.com|push\.apple\.com)\//;

export async function onRequestPost({ request, env }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request, 5000); } catch (e) { return erreur(e.message); }
  const a = corps.abonnement || {};
  if (typeof a.endpoint !== 'string' || !SERVICES.test(a.endpoint) || !a.keys?.p256dh || !a.keys?.auth) return erreur('Abonnement invalide');
  const cle = (await cleAbonnement(a.endpoint)).replace(/^abo:/, 'aboeq:');
  if (!corps.actif) { await env.DB.delete(cle); return json({ ok: true, actif: false }); }
  await env.DB.put(cle, JSON.stringify({ endpoint: a.endpoint, keys: { p256dh: String(a.keys.p256dh), auth: String(a.keys.auth) }, qui: s.nom, email: s.email }), { expirationTtl: 400 * 86400 });
  return json({ ok: true, actif: true });
}
