// PUT /api/equipe/besoins/:id : modifie un besoin publié ; DELETE : le retire avec ses volontaires.
import { json, erreur, exigeEquipe, lireJSON } from '../../../../lib/outils.js';
import { listerOffres, champsBesoin, expirationBesoin } from '../../../../lib/besoins.js';
import { oublier } from '../../../../lib/cache.js';

export async function onRequestDelete({ request, env, params }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Identifiant invalide');
  // Un animateur ou un membre ne retire que ce qu'il a créé lui-même.
  if (!s.gestion) {
    const b = await env.DB.get('besoin:' + params.id, 'json');
    if (b && b.par !== s.nom) return erreur('Seuls le secrétariat, les prêtres ou la personne qui l\'a créé peuvent le retirer.', 403);
  }
  for (const o of await listerOffres(env, params.id)) await env.DB.delete(o.cle);
  await env.DB.delete('besoin:' + params.id);
  await oublier(env, 'besoins');
  return json({ ok: true });
}

// Modifier un coup de main, un service à pourvoir ou un appel : mêmes droits que pour le retirer.
// Les volontaires restent inscrits ; personne n'est prévenu (comme pour un simple changement d'heure d'un groupe).
export async function onRequestPut({ request, env, params }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Identifiant invalide');
  const ancien = await env.DB.get('besoin:' + params.id, 'json');
  if (!ancien) return erreur('Ce service n\'existe plus (il a peut-être été retiré).', 404);
  if (!s.gestion && ancien.par !== s.nom) return erreur('Seuls le secrétariat, les prêtres ou la personne qui l\'a créé peuvent le modifier.', 403);
  const genre = ancien.genre || 'ponctuel';
  let c;
  try { c = champsBesoin(await lireJSON(request), genre); } catch (e) { return erreur(e.message); }
  const offres = await listerOffres(env, ancien.id);
  if (c.places && c.places < offres.length) {
    return erreur(`${offres.length} volontaires sont déjà inscrits : indiquez au moins ${offres.length} personnes, ou écartez d'abord un volontaire.`);
  }
  const b = { ...ancien, ...c, modifie: { le: new Date().toISOString(), par: s.nom } };
  b.expiration = expirationBesoin(genre, c, ancien.date ? null : ancien.expiration);
  await env.DB.put('besoin:' + b.id, JSON.stringify(b), { expiration: b.expiration, metadata: { titre: b.titre } });
  // Les volontaires sont gardés aussi longtemps que le besoin (date déplacée : leur fin de vie suit).
  if (b.expiration !== ancien.expiration) {
    for (const { cle, ...o } of offres) await env.DB.put(cle, JSON.stringify(o), { expiration: b.expiration });
  }
  await oublier(env, 'besoins');
  return json({ besoin: b });
}
