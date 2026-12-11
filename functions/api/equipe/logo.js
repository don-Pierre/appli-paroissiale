// /api/equipe/logo — PUT : nouveau logo (image PNG, JPEG ou WebP de 300 Ko au plus) ; DELETE : revenir au logo d'installation.
// Le logo est servi à /logo.webp (functions/logo.webp.js), utilisé partout dans l'appli et l'espace équipe.
import { json, erreur, exigeGestion, verifierKV } from '../../../lib/outils.js';

const TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export async function onRequestPut({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  const type = (request.headers.get('Content-Type') || '').split(';')[0];
  if (!TYPES.includes(type)) return erreur('Image PNG, JPEG ou WebP seulement.');
  const corps = await request.arrayBuffer();
  if (!corps.byteLength || corps.byteLength > 300 * 1024) return erreur('Image trop lourde (300 Ko au plus).');
  await env.DB.put('paroisse:logo', corps);
  await env.DB.put('paroisse:logo:type', type);
  return json({ ok: true });
}

export async function onRequestDelete({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  await env.DB.delete('paroisse:logo');
  await env.DB.delete('paroisse:logo:type');
  return json({ ok: true });
}
