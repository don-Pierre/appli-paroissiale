// POST /api/equipe/besoins/:id/message { texte } : message de l'équipe aux volontaires d'un service (3 déc. 2026).
// Il s'affiche sur la page du service chez les volontaires, et part en notification à ceux qui les ont activées.
import { json, erreur, exigeEquipe, lireJSON, texte, nouvelId } from '../../../../../lib/outils.js';
import { oublier } from '../../../../../lib/cache.js';
import { listerOffres } from '../../../../../lib/besoins.js';
import { creerDiffusionCles } from '../../../../../lib/diffusion.js';

export async function onRequestPost({ request, env, params }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Service introuvable', 404);
  let corps;
  try { corps = await lireJSON(request, 3000); } catch (e) { return erreur(e.message); }
  const message = texte(corps.texte, 500);
  if (!message) return erreur('Le message est vide.');
  const b = await env.DB.get('besoin:' + params.id, 'json');
  if (!b) return erreur('Service introuvable', 404);
  const offres = await listerOffres(env, b.id);
  if (!offres.length) return erreur('Personne ne s\'est encore proposé pour ce service.');
  b.messagesVolontaires = [{ id: nouvelId(), texte: message, le: new Date().toISOString(), par: s.nom }, ...(b.messagesVolontaires || [])].slice(0, 20);
  await env.DB.put('besoin:' + b.id, JSON.stringify(b), { ...(b.expiration ? { expiration: b.expiration } : {}), metadata: { titre: b.titre } });
  await oublier(env, 'besoins');
  const diffusion = await creerDiffusionCles(env, offres.map((o) => o.abo), { titre: b.titre, corps: message.slice(0, 180), url: '/#/service/' + b.id });
  return json({ ok: true, messages: b.messagesVolontaires, joignables: diffusion.total, volontaires: offres.length, diffusion });
}
