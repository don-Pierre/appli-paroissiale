// GET /api/reglages : horaires de confession, accueil du secrétariat.
import { json } from '../../lib/outils.js';
import { lireReglages } from '../../lib/reglages.js';

export async function onRequestGet({ env }) {
  const r = await lireReglages(env);
  return json({ reglages: { messesEglises: r.messesEglises, messesSM: r.messesSM, messesSG: r.messesSG, messesAutres: r.messesAutres, confessions: r.confessions, confessionsLieux: r.confessionsLieux, accueil: r.accueil } });
}
