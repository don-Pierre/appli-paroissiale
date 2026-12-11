// POST /api/equipe/diffusion/:id — envoie un lot d'une notification préparée (voir lib/diffusion.js).
// La page de l'espace équipe appelle cette adresse lot après lot, avec une barre de progression.
import { json, erreur, exigeEquipe, lireJSON } from '../../../../lib/outils.js';
import { traiterLot } from '../../../../lib/diffusion.js';

export async function onRequestPost({ request, env, params }) {
  const [, err] = await exigeEquipe(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Identifiant invalide');
  let corps;
  try { corps = await lireJSON(request, 200); } catch (e) { return erreur(e.message); }
  const n = Number(corps.lot);
  if (!Number.isInteger(n) || n < 0 || n > 5000) return erreur('Lot invalide');
  const r = await traiterLot(env, params.id, n);
  if (!r) return erreur('Envoi introuvable ou expiré', 404);
  return json(r);
}
