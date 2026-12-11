// GET /api/feuille : la feuille d'annonces de la semaine (titre, date) et l'annonce urgente en cours.
import { json } from '../../../lib/outils.js';

export async function onRequestGet({ env }) {
  const [info, annonce] = await Promise.all([env.DB.get('feuille:info', 'json'), env.DB.get('annonce:urgente', 'json')]);
  const r = json({
    feuille: info ? { id: info.id, titre: info.titre, le: info.le } : null,
    annonce: annonce ? { texte: annonce.texte, le: annonce.le } : null,
  });
  r.headers.set('X-Robots-Tag', 'noindex');
  return r;
}
