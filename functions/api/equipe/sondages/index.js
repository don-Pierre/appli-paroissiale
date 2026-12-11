// /api/equipe/sondages — GET tous les sondages avec résultats, POST nouveau sondage (secrétariat et prêtres).
import { json, erreur, exigeGestion, lireJSON, texte, nouvelId, verifierKV, maintenantParis, expirationApres } from '../../../../lib/outils.js';
import { oublier } from '../../../../lib/cache.js';
import { listerSondages, jourPlus, dureeResultats } from '../../../../lib/sondages.js';
import { creerDiffusion } from '../../../../lib/diffusion.js';
import { n, variantes } from '../../../../lib/langues-notifs.js';

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  return json({ sondages: await listerSondages(env) });
}

export async function onRequestPost({ request, env }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request, 5000); } catch (e) { return erreur(e.message); }
  // Une à dix questions, chacune avec 2 à 5 réponses (ou « question » + « choix » pour une seule).
  const brutes = Array.isArray(corps.questions) ? corps.questions : [{ question: corps.question, choix: corps.choix }];
  const questions = brutes.slice(0, 10).map((q) => ({
    question: texte(q.question, 200).trim(),
    choix: (Array.isArray(q.choix) ? q.choix : []).map((c) => texte(c, 80).trim()).filter(Boolean).slice(0, 5),
  })).filter((q) => q.question || q.choix.length);
  // Durée en jours (1 = jusqu'à ce soir) ou date de fin précise.
  const duree = Number(corps.duree);
  const fin = Number.isInteger(duree) && duree >= 1 && duree <= 90 ? jourPlus(maintenantParis().slice(0, 10), duree - 1) : /^\d{4}-\d{2}-\d{2}$/.test(corps.fin || '') ? corps.fin : '';
  if (!questions.length || questions.some((q) => !q.question)) return erreur('Chaque question doit avoir un texte.');
  if (questions.some((q) => q.choix.length < 2)) return erreur('Il faut au moins deux réponses possibles par question.');
  if (!fin || fin < maintenantParis().slice(0, 10)) return erreur('La date de fin doit être aujourd\'hui ou plus tard.');
  const sondage = { id: nouvelId(), questions: questions.map((q) => ({ ...q, totaux: q.choix.map(() => 0) })), fin, cree: new Date().toISOString(), par: s.nom };
  // Résultats affichés sur l'accueil après la fin, pendant la durée choisie, si on le souhaite.
  if (corps.publierResultats === true) { sondage.resultatsJours = dureeResultats(corps.joursResultats); sondage.resultatsJusqua = jourPlus(fin, sondage.resultatsJours) + 'T23:59'; }
  // Résultats gardés 30 jours après la fin, puis effacés.
  sondage.expiration = expirationApres(fin + 'T23:59', 30);
  await env.DB.put('sondage:' + sondage.id, JSON.stringify(sondage), { expiration: sondage.expiration });
  await oublier(env, 'sondages');
  const diffusion = corps.notifier === true
    ? await creerDiffusion(env, (m) => m.annonces === true, { titre: 'Sondage de la paroisse', corps: questions[0].question + (questions.length > 1 ? ` (et ${questions.length - 1} autre${questions.length > 2 ? 's' : ''} question${questions.length > 2 ? 's' : ''})` : ''), url: '/#/sondage/' + sondage.id, lang: variantes((l) => ({ titre: n('sondage', l), corps: questions[0].question })) })
    : null;
  return json({ sondage, diffusion });
}
