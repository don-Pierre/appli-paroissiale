// GET /api/groupes : liste publique des groupes avec leurs prochaines séances.
import { json, erreur, verifierKV } from '../../../lib/outils.js';
import { listerGroupes, groupePublic } from '../../../lib/groupes.js';

export async function onRequestGet({ env }) {
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  const groupes = await listerGroupes(env);
  return json({ groupes: groupes.map((g) => groupePublic(g, 3)) });
}
