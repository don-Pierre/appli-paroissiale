// POST /api/besoins/:id/retrait { id, secret } : le volontaire retire sa proposition depuis son téléphone.
import { json, erreur, lireJSON } from '../../../../lib/outils.js';
import { oublier } from '../../../../lib/cache.js';

export async function onRequestPost({ request, env, params }) {
  let corps;
  try { corps = await lireJSON(request, 1000); } catch (e) { return erreur(e.message); }
  if (!/^[0-9a-f]{12}$/.test(params.id) || !/^[0-9]{13}-[0-9a-f]{12}$/.test(corps.id || '')) return erreur('Proposition introuvable', 404);
  const cle = `offre:${params.id}:${corps.id}`;
  const o = await env.DB.get(cle, 'json');
  if (!o || !o.secret || o.secret !== corps.secret) return erreur('Proposition introuvable', 404);
  await env.DB.delete(cle);
  await oublier(env, 'besoins');
  return json({ ok: true });
}
