// /api/equipe/annonce — annonce urgente à toute la paroisse (secrétariat et prêtres uniquement).
// POST { texte, notifier } : publie l'annonce (affichée 24 h en haut de l'accueil) et prépare la notification.
// DELETE : retire l'annonce.
import { json, erreur, exigeGestion, lireJSON, texte, verifierKV } from '../../../lib/outils.js';
import { creerDiffusion } from '../../../lib/diffusion.js';
import { lireParoisse, nomCourt } from '../../../lib/paroisse.js';

export async function onRequestPost({ request, env }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request, 2000); } catch (e) { return erreur(e.message); }
  const message = texte(corps.texte, 200);
  if (!message) return erreur('L\'annonce est vide.');
  const annonce = { texte: message, le: new Date().toISOString(), par: s.nom };
  await env.DB.put('annonce:urgente', JSON.stringify(annonce), { expirationTtl: 86400 });
  const diffusion = corps.notifier === false ? null
    : await creerDiffusion(env, (m) => m.annonces === true, { titre: nomCourt(await lireParoisse(env)), corps: message, url: '/' });
  return json({ ok: true, annonce, diffusion });
}

export async function onRequestDelete({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  await env.DB.delete('annonce:urgente');
  return json({ ok: true });
}
