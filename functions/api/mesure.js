// POST /api/mesure : comptage anonyme de l'utilisation de l'appli (voir lib/mesures.js).
// Envoyé par navigator.sendBeacon ; ne renvoie rien. Aucun cookie, aucune adresse, aucun identifiant n'est gardé.
import { mesurer, LANGUES, MODES, APPAREILS, pageValide } from '../../lib/mesures.js';

const rien = () => new Response(null, { status: 204 });

export async function onRequestPost({ request, env }) {
  let d;
  try { d = JSON.parse((await request.text()).slice(0, 400)); } catch { return rien(); }
  if (!d || typeof d !== 'object') return rien();
  if (d.t === 'jour' && MODES.includes(d.m) && APPAREILS.includes(d.p) && LANGUES.includes(d.l)) mesurer(env, 'jour', d.m, d.p, d.l, d.s === true ? 1 : 0);
  else if (d.t === 'page' && pageValide(d.v)) mesurer(env, 'page', d.v);
  else if (d.t === 'notif') mesurer(env, 'notif', pageValide(d.v) ? d.v : '');
  return rien();
}
