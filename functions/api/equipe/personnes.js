// GET /api/equipe/personnes : le secrétariat et les prêtres, avec leur nom (pour « Confier à »).
import { json, exigeDemandes, lireGestion, lireNoms } from '../../../lib/outils.js';

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeDemandes(request, env);
  if (err) return err;
  const noms = await lireNoms(env);
  const personnes = (await lireGestion(env)).map((email) => ({ email, nom: noms[email] || email })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  return json({ personnes });
}
