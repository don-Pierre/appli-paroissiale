// /api/equipe/sondages/:id — PATCH (clore, prolonger, publier ou retirer les résultats), DELETE (secrétariat et prêtres).
import { json, erreur, exigeGestion, lireJSON, maintenantParis, expirationApres } from '../../../../lib/outils.js';
import { oublier } from '../../../../lib/cache.js';
import { normaliser, jourPlus, finDesResultats, dureeResultats } from '../../../../lib/sondages.js';

export async function onRequestPatch({ request, env, params }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Identifiant invalide');
  let corps;
  try { corps = await lireJSON(request, 500); } catch (e) { return erreur(e.message); }
  const brut = await env.DB.get('sondage:' + params.id, 'json');
  if (!brut) return erreur('Sondage introuvable', 404);
  const s = normaliser(brut);
  const maintenant = maintenantParis(), aujourdhui = maintenant.slice(0, 10);
  switch (corps.action) {
    case 'clore': // terminé tout de suite (si les résultats étaient prévus, ils s'affichent 24 h à partir de maintenant)
      s.fin = jourPlus(aujourdhui, -1);
      if (s.resultatsJusqua) s.resultatsJusqua = finDesResultats(s, maintenant);
      break;
    case 'prolonger': {
      const jours = Math.max(1, Math.min(60, Number(corps.jours) || 7));
      s.fin = jourPlus(s.fin >= aujourdhui ? s.fin : aujourdhui, jours);
      if (s.resultatsJusqua) s.resultatsJusqua = finDesResultats(s, maintenant);
      break;
    }
    case 'publier': // { jours, maintenant } : « maintenant » clôt un sondage en cours pour montrer les résultats tout de suite
      s.resultatsJours = dureeResultats(corps.jours || s.resultatsJours);
      if (corps.maintenant === true && s.fin >= aujourdhui) s.fin = jourPlus(aujourdhui, -1);
      s.resultatsJusqua = finDesResultats(s, maintenant);
      break;
    case 'depublier': delete s.resultatsJusqua; delete s.resultatsJours; break;
    default: return erreur('Action inconnue');
  }
  s.expiration = Math.max(s.expiration || 0, expirationApres(s.fin + 'T23:59', 30));
  await env.DB.put('sondage:' + s.id, JSON.stringify(s), { expiration: s.expiration });
  await oublier(env, 'sondages');
  return json({ sondage: s });
}

export async function onRequestDelete({ request, env, params }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Identifiant invalide');
  await env.DB.delete('sondage:' + params.id);
  await oublier(env, 'sondages');
  return json({ ok: true });
}
