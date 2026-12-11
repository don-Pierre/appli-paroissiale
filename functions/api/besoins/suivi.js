// POST /api/besoins/suivi { offres: [{ besoin, id, secret }] } : le téléphone d'un volontaire suit ses propositions
// (le service, sa date, et les messages de l'équipe aux volontaires). Il faut le code secret reçu à l'envoi.
import { json, erreur, lireJSON } from '../../../lib/outils.js';

export async function onRequestPost({ request, env }) {
  let corps;
  try { corps = await lireJSON(request, 4000); } catch (e) { return erreur(e.message); }
  const liste = (Array.isArray(corps.offres) ? corps.offres : []).slice(0, 10);
  const sortie = [];
  for (const el of liste) {
    if (!el || !/^[0-9a-f]{12}$/.test(el.besoin || '') || !/^[0-9]{13}-[0-9a-f]{12}$/.test(el.id || '')) continue;
    const o = await env.DB.get(`offre:${el.besoin}:${el.id}`, 'json');
    if (!o || !o.secret || o.secret !== el.secret) { sortie.push({ besoin: el.besoin, id: el.id, existe: false }); continue; }
    const b = await env.DB.get('besoin:' + el.besoin, 'json');
    if (!b) { sortie.push({ besoin: el.besoin, id: el.id, existe: false }); continue; }
    sortie.push({ besoin: b.id, id: el.id, existe: true, titre: b.titre, genre: b.genre || 'ponctuel', date: b.date || '', lieu: b.lieu || '', proposeLe: o.date,
      messages: (b.messagesVolontaires || []).map(({ texte, le }) => ({ texte, le })) });
  }
  const r = json({ offres: sortie });
  r.headers.set('Cache-Control', 'no-store');
  return r;
}
