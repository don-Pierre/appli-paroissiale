// GET /api/sondages : sondages en cours, et ceux dont les résultats sont publiés (24 h après la fin).
// « dejaRepondu » : ce téléphone (cookie « votant ») a déjà répondu, même s'il l'a oublié de son côté.
import { json, maintenantParis } from '../../../lib/outils.js';
import { listerSondages, vuePublique, votant, cleVote } from '../../../lib/sondages.js';

export async function onRequestGet({ request, env }) {
  const maintenant = maintenantParis(), aujourdhui = maintenant.slice(0, 10);
  const tous = await listerSondages(env);
  const v = votant(request);
  const repondu = async (s) => !v.nouveau && !!(await env.DB.get(await cleVote(env, s.id, v.id)));
  const enCours = await Promise.all(tous.filter((s) => s.fin >= aujourdhui).map(async (s) => ({ ...vuePublique(s), dejaRepondu: await repondu(s) })));
  const resultats = tous.filter((s) => s.fin < aujourdhui && s.resultatsJusqua && s.resultatsJusqua > maintenant).map((s) => vuePublique(s, true));
  return json({ sondages: [...enCours, ...resultats] });
}
