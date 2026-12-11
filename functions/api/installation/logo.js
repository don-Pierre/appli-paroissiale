// PUT /api/installation/logo : logo de la paroisse envoyé depuis l'assistant d'installation (facultatif, demande de Pierre).
// Même contrôle que /api/equipe/logo ; le code d'installation est donné dans l'en-tête X-Code-Installation (jamais dans l'adresse).
import { json, erreur } from '../../../lib/outils.js';
import { verifierCode } from '../../../lib/installation.js';

const TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MESSAGES = { faux: 'Code d\'installation incorrect.', trop: 'Trop d\'essais aujourd\'hui.', fermee: 'L\'installation est terminée : changez le logo dans l\'espace équipe › Réglages › Identité.' };

export async function onRequestPut({ request, env }) {
  const v = await verifierCode(env, request, request.headers.get('X-Code-Installation'));
  if (v !== 'ok') return erreur(MESSAGES[v], 403);
  const type = (request.headers.get('Content-Type') || '').split(';')[0];
  if (!TYPES.includes(type)) return erreur('Image PNG, JPEG ou WebP seulement.');
  const corps = await request.arrayBuffer();
  if (!corps.byteLength || corps.byteLength > 300 * 1024) return erreur('Image trop lourde (300 Ko au plus).');
  await env.DB.put('paroisse:logo', corps);
  await env.DB.put('paroisse:logo:type', type);
  return json({ ok: true });
}
