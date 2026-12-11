// GET /api/equipe/groupes/:id/absences : absences annoncées par les parents, séance par séance.
import { json, erreur, exigeEquipe, voitAbsences } from '../../../../../lib/outils.js';
import { lireAbsences } from '../../../../../lib/absences.js';

export async function onRequestGet({ request, env, params }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id) || !voitAbsences(s, params.id)) return erreur('Réservé aux animateurs de ce groupe.', 403);
  return json({ absences: await lireAbsences(env, params.id) });
}
