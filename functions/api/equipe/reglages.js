// PUT /api/equipe/reglages : modifier les horaires de confession et l'accueil (secrétariat et prêtres).
import { json, erreur, exigeGestion, lireJSON, texte, verifierKV } from '../../../lib/outils.js';
import { lireReglages } from '../../../lib/reglages.js';

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  return json({ reglages: await lireReglages(env) });
}

export async function onRequestPut({ request, env }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request); } catch (e) { return erreur(e.message); }
  const r = {
    messesSM: texte(corps.messesSM, 800),
    messesSG: texte(corps.messesSG, 800),
    messesEglises: Object.fromEntries(Object.entries(corps.messesEglises || {}).filter(([k]) => /^[a-z0-9]{2,12}$/.test(k)).slice(0, 12).map(([k, v]) => [k, texte(v, 800)])),
    messesAutres: texte(corps.messesAutres, 1500),
    confessions: texte(corps.confessions, 1500),
    confessionsLieux: texte(corps.confessionsLieux, 300),
    accueil: texte(corps.accueil, 1500),
    maj: { par: s.nom, le: new Date().toISOString() },
  };
  await env.DB.put('reglages', JSON.stringify(r));
  return json({ ok: true });
}
