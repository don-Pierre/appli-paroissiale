// GET /api/equipe/demandes : demandes reçues (secrétariat, accueil et prêtres).
import { json, erreur, exigeDemandes, verifierKV } from '../../../../lib/outils.js';
import { listerDemandes } from '../../../../lib/demandes.js';

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeDemandes(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  return json({ demandes: await listerDemandes(env) });
}
