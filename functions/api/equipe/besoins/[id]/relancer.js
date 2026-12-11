// POST /api/equipe/besoins/:id/relancer : relancer un coup de main ou un service à pourvoir resté sans réponse
// (demande de Pierre, 11 déc. 2026). Il remonte en tête dans l'appli, revient « Nouveau » sur l'accueil des téléphones,
// et une notification facultative repart vers les téléphones abonnés aux annonces. Secrétariat et prêtres seulement.
import { json, erreur, exigeGestion, lireJSON } from '../../../../../lib/outils.js';
import { listerOffres, expirationBesoin } from '../../../../../lib/besoins.js';
import { oublier } from '../../../../../lib/cache.js';
import { creerDiffusion } from '../../../../../lib/diffusion.js';
import { n, variantes } from '../../../../../lib/langues-notifs.js';

const DELAI = 24 * 3600 * 1000; // une relance par jour au plus

export async function onRequestPost({ request, env, params }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Identifiant invalide');
  let corps = {};
  try { corps = await lireJSON(request); } catch { /* corps vide : pas de notification */ }
  const b = await env.DB.get('besoin:' + params.id, 'json');
  if (!b) return erreur('Ce service n\'existe plus (il a peut-être été retiré).', 404);
  const genre = b.genre || 'ponctuel';
  if (genre === 'appel') return erreur('Un appel reste en avant sur l\'accueil jusqu\'à sa date de fin : modifiez plutôt cette date.');
  if (b.relance && Date.now() - Date.parse(b.relance) < DELAI) return erreur('Ce service a déjà été relancé il y a moins de 24 heures.');
  const avant = b.expiration;
  b.relance = new Date().toISOString();
  b.relances = (b.relances || 0) + 1;
  // Un service à pourvoir relancé reste en ligne un an à partir de la relance.
  b.expiration = expirationBesoin(genre, b);
  await env.DB.put('besoin:' + b.id, JSON.stringify(b), { expiration: b.expiration, metadata: { titre: b.titre } });
  if (b.expiration !== avant) {
    for (const { cle, ...o } of await listerOffres(env, b.id)) await env.DB.put(cle, JSON.stringify(o), { expiration: b.expiration });
  }
  await oublier(env, 'besoins');
  const poste = genre === 'poste';
  const diffusion = corps.notifier === true
    ? await creerDiffusion(env, (m) => m.annonces === true, { titre: poste ? 'Service à pourvoir' : 'Coup de main demandé', corps: b.titre, url: '/#/service/' + b.id, lang: variantes((l) => ({ titre: n(poste ? 'poste' : 'coupDeMain', l) })) })
    : null;
  return json({ besoin: b, diffusion });
}
