// GET /api/groupes/:id : un groupe et toutes ses prochaines séances.
import { json, erreur, verifierKV } from '../../../lib/outils.js';
import { groupePublic } from '../../../lib/groupes.js';

export async function onRequestGet({ env, params }) {
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  const g = await env.DB.get('groupe:' + params.id, 'json');
  if (!g) return erreur('Groupe introuvable', 404);
  return json({ groupe: groupePublic(g) });
}
