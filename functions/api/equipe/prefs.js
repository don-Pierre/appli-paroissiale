// PUT /api/equipe/prefs { notifs?: « toutes » | « confiees », intentions?: bool } : ce que cette personne veut recevoir en notification.
import { json, erreur, exigeEquipe, lireJSON, verifierKV, lirePrefs } from '../../../lib/outils.js';

export async function onRequestPut({ request, env }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request, 500); } catch (e) { return erreur(e.message); }
  const prefs = await lirePrefs(env, String(s.email).toLowerCase());
  if (corps.notifs !== undefined) prefs.notifs = corps.notifs === 'confiees' ? 'confiees' : 'toutes';
  if (corps.intentions !== undefined) prefs.intentions = corps.intentions !== false;
  await env.DB.put('equipe:prefs:' + String(s.email).toLowerCase(), JSON.stringify(prefs));
  return json({ prefs });
}
