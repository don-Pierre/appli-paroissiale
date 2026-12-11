// GET /api/feuille/pdf : le PDF de la feuille de la semaine (non indexé par les moteurs de recherche).
import { erreur } from '../../../lib/outils.js';

export async function onRequestGet({ env }) {
  const pdf = await env.DB.get('feuille:pdf', 'arrayBuffer');
  if (!pdf) return erreur('Pas d\'annonces en ligne cette semaine.', 404);
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="annonces-de-la-semaine.pdf"',
      'Cache-Control': 'private, max-age=300',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
