// GET /api/affiches/:id : le fichier d'une affiche (image ou PDF), tant qu'elle est en cours.
import { erreur } from '../../../lib/outils.js';
import { TYPES } from '../../../lib/affiches.js';

export async function onRequestGet({ env, params }) {
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Affiche introuvable', 404);
  const f = await env.DB.getWithMetadata('affiche:' + params.id, 'arrayBuffer');
  if (!f.value) return erreur('Cette affiche n\'est plus disponible.', 404);
  const m = f.metadata || {};
  return new Response(f.value, {
    headers: {
      'Content-Type': TYPES.includes(m.type) ? m.type : 'application/octet-stream',
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(m.nom || 'affiche')}`,
      'Cache-Control': 'public, max-age=86400, immutable',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
