// GET /api/equipe/frequentation : fréquentation anonyme de l'appli (secrétariat et prêtres), lue dans Analytics Engine.
import { json, erreur, exigeGestion } from '../../../lib/outils.js';
import { lireFrequentation, mesuresReliees } from '../../../lib/mesures.js';

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  // La mesure commence dès la publication ; la lecture demande la clé tapée dans publier.sh.
  if (!mesuresReliees(env)) return json({ relie: false, comptage: !!env.MESURES });
  try { return json({ relie: true, ...(await lireFrequentation(env)) }); } catch (e) { return erreur(e.message, 502); }
}
