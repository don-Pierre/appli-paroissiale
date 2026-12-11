// GET /api/fichiers/:id : pièce jointe d'une annonce de groupe (adresse impossible à deviner, non indexée).
import { erreur } from '../../../lib/outils.js';

export async function onRequestGet({ env, params }) {
  if (!/^[0-9a-f]{24}$/.test(params.id)) return erreur('Fichier introuvable', 404);
  const f = await env.DB.getWithMetadata('fichier:' + params.id, 'arrayBuffer');
  if (!f.value) return erreur('Ce fichier n\'est plus disponible.', 404);
  const m = f.metadata || {};
  return new Response(f.value, {
    headers: {
      'Content-Type': ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(m.type) ? m.type : 'application/octet-stream',
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(m.nom || 'fichier')}`,
      'Cache-Control': 'private, max-age=3600',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
