// POST /api/equipe/besoins/:id/ecarter { cle } : l'équipe retire un volontaire (il a prévenu qu'il ne pouvait plus) — 3 déc. 2026.
// La place se libère ; sur son téléphone, la proposition disparaît de « Mes coups de main ».
import { json, erreur, exigeEquipe, lireJSON } from '../../../../../lib/outils.js';
import { oublier } from '../../../../../lib/cache.js';

export async function onRequestPost({ request, env, params }) {
  const [, err] = await exigeEquipe(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Service introuvable', 404);
  let corps;
  try { corps = await lireJSON(request, 500); } catch (e) { return erreur(e.message); }
  const cle = String(corps.cle || '');
  if (!new RegExp('^offre:' + params.id + ':[0-9]{13}-[0-9a-f]{12}$').test(cle)) return erreur('Volontaire introuvable', 404);
  await env.DB.delete(cle);
  await oublier(env, 'besoins');
  return json({ ok: true });
}
