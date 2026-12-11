// /api/equipe/besoins — GET besoins avec volontaires, POST nouveau besoin (toute l'équipe connectée).
import { json, erreur, exigeEquipe, lireJSON, nouvelId, verifierKV } from '../../../../lib/outils.js';
import { besoinsAvecOffres, champsBesoin, expirationBesoin } from '../../../../lib/besoins.js';
import { oublier } from '../../../../lib/cache.js';
import { creerDiffusion } from '../../../../lib/diffusion.js';
import { n, variantes } from '../../../../lib/langues-notifs.js';

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeEquipe(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  // Le code secret et l'abonnement du volontaire restent sur le serveur ; l'équipe voit s'il recevra les messages.
  const besoins = (await besoinsAvecOffres(env)).map((b) => ({ ...b, offres: (b.offres || []).map(({ secret, abo, ...o }) => ({ ...o, joignable: !!abo })) }));
  // Par date ; sans date, le plus récemment publié ou relancé en premier (même ordre que dans l'appli).
  besoins.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || (b.relance || b.cree || '').localeCompare(a.relance || a.cree || ''));
  return json({ besoins });
}

export async function onRequestPost({ request, env }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  let corps;
  try { corps = await lireJSON(request); } catch (e) { return erreur(e.message); }
  // Deux sortes : coup de main ponctuel (date, nombre de personnes) ou service à pourvoir (durée, mission).
  const poste = corps.genre === 'poste';
  // Appel (campagne) : un texte mis en avant sur l'accueil jusqu'à une date de fin, avec « Ça m'intéresse ».
  const appel = corps.genre === 'appel';
  if (appel && !s.gestion) return erreur('Les appels sont réservés au secrétariat et aux prêtres.', 403);
  const genre = appel ? 'appel' : poste ? 'poste' : 'ponctuel';
  let c;
  try { c = champsBesoin(corps, genre); } catch (e) { return erreur(e.message); }
  const b = {
    id: nouvelId(),
    genre,
    par: s.nom, // qui l'a créé (seul, avec le secrétariat et les prêtres, à pouvoir le modifier ou le retirer)
    ...c,
    auteur: s.nom,
    cree: new Date().toISOString(),
  };
  // Un service à pourvoir reste en ligne un an (ou jusqu'à ce que l'équipe le retire).
  b.expiration = expirationBesoin(genre, c);
  await env.DB.put('besoin:' + b.id, JSON.stringify(b), { expiration: b.expiration, metadata: { titre: b.titre } });
  await oublier(env, 'besoins');
  // Notification facultative aux téléphones abonnés aux annonces de la paroisse (appel, coup de main ou service).
  const titreNotif = appel ? 'Appel de la paroisse' : poste ? 'Service à pourvoir' : 'Coup de main demandé';
  // Une notification à toute la paroisse : secrétariat et prêtres seulement (comme l'annonce urgente).
  const diffusion = corps.notifier === true && s.gestion
    ? await creerDiffusion(env, (m) => m.annonces === true, { titre: titreNotif, corps: b.titre, url: '/#/service/' + b.id, lang: variantes((l) => ({ titre: n(appel ? 'appel' : poste ? 'poste' : 'coupDeMain', l) })) })
    : null;
  return json({ besoin: b, diffusion });
}
