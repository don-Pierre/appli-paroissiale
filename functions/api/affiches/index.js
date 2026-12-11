// GET /api/affiches : les affiches en cours (titre, date de fin, type), les plus récentes d'abord.
import { json } from '../../../lib/outils.js';
import { lireAffiches, vuePublique } from '../../../lib/affiches.js';

export async function onRequestGet({ env }) {
  const r = json({ affiches: (await lireAffiches(env)).map(vuePublique) });
  r.headers.set('Cache-Control', 'no-store');
  r.headers.set('X-Robots-Tag', 'noindex');
  return r;
}
