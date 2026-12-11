// POST /api/rappels — appelé par le Worker des rappels (dossier rappels/) entre 17h et 19h, heure de Paris.
// En-tête X-Rappels : le jeton gardé dans KV (rappels:jeton), créé par le Worker ; personne d'autre ne le connaît.
// Chaque appel envoie un lot de rappels ; la réponse dit si tout est fini pour aujourd'hui.
import { json, erreur, maintenantParis } from '../../lib/outils.js';
import { preparerRappels, envoyerUnRappel, LOT } from '../../lib/rappels.js';

const lendemain = (jour) => new Date(Date.parse(jour + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
const DEUX_JOURS = 2 * 86400;

export async function onRequestPost({ request, env }) {
  const jeton = await env.DB.get('rappels:jeton');
  const recu = request.headers.get('X-Rappels') || '';
  if (!jeton || recu.length < 32 || recu !== jeton) return erreur('Accès refusé', 403);
  if (!env.VAPID_JWK) return json({ fini: true, raison: 'notifications non configurées' });
  // Heure de Paris ; en local seulement, ?maintenant=AAAA-MM-JJTHH:MM permet de tester.
  const url = new URL(request.url);
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  const maintenant = local && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(url.searchParams.get('maintenant') || '') ? url.searchParams.get('maintenant') : maintenantParis();
  const h = Number(maintenant.slice(11, 13));
  if (h < 18 || h >= 21) return json({ fini: true, raison: 'Les rappels partent entre 18h et 21h.' });
  const demain = lendemain(maintenant.slice(0, 10));
  const cle = 'rappels:etat:' + demain;
  let etat = await env.DB.get(cle, 'json');
  if (etat?.fini) return json({ fini: true, envoyes: etat.envoyes || 0, total: etat.total || 0 });
  if (!etat) {
    const { seances, items } = await preparerRappels(env, demain);
    if (!items.length) {
      await env.DB.put(cle, JSON.stringify({ fini: true, envoyes: 0, total: 0, seances: seances.length }), { expirationTtl: DEUX_JOURS });
      return json({ fini: true, envoyes: 0, total: 0, seances: seances.length });
    }
    etat = { seances, items, i: 0, envoyes: 0 };
    // Préparation seule dans cet appel (une liste KV, une écriture) : l'envoi commence au suivant.
    await env.DB.put(cle, JSON.stringify(etat), { expirationTtl: DEUX_JOURS });
    return json({ fini: false, i: 0, total: items.length });
  }
  const tranche = etat.items.slice(etat.i, etat.i + LOT);
  const resultats = await Promise.all(tranche.map((item) => envoyerUnRappel(env, etat, item).catch(() => false)));
  etat.i += tranche.length;
  etat.envoyes += resultats.filter(Boolean).length;
  const fini = etat.i >= etat.items.length;
  await env.DB.put(cle, JSON.stringify(fini ? { fini: true, envoyes: etat.envoyes, total: etat.items.length } : etat), { expirationTtl: DEUX_JOURS });
  return json({ fini, i: etat.i, total: etat.items.length, envoyes: etat.envoyes });
}
