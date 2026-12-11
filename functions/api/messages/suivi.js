// POST /api/messages/suivi : le téléphone d'un parent relit ses conversations avec les animateurs.
// { fils: [{ groupe, id, cle }] } — seule la clé reçue à l'envoi permet de lire un fil.
import { json, erreur, lireJSON, verifierKV } from '../../../lib/outils.js';
import { lireFil, filPublic } from '../../../lib/messages.js';

export async function onRequestPost({ request, env }) {
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request, 5000); } catch (e) { return erreur(e.message); }
  const liste = Array.isArray(corps.fils) ? corps.fils.slice(0, 30) : [];
  const fils = [];
  for (const el of liste) {
    if (!el || typeof el !== 'object' || !/^[0-9a-f]{12}$/.test(el.groupe) || !/^[0-9a-f]{12}$/.test(el.id)) continue;
    const f = await lireFil(env, el.groupe, el.id);
    fils.push(f && f.cle === el.cle ? { existe: true, ...filPublic(f) } : { existe: false, groupe: el.groupe, id: el.id });
  }
  return json({ fils });
}
