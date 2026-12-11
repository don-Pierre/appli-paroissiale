// GET /api/push/cle : clé publique pour s'abonner aux notifications.
import { json } from '../../../lib/outils.js';
import { clePubliqueVapid } from '../../../lib/push.js';

export async function onRequestGet({ env }) {
  if (!env.VAPID_JWK) return json({ cle: null });
  return json({ cle: clePubliqueVapid(env.VAPID_JWK) });
}
