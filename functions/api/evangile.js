// GET /api/evangile?date=AAAA-MM-JJ — où se trouve l'évangile sur la page de la messe du jour de l'AELF.
// On ne renvoie que l'ancre (ex. « messe1_lecture3 »), jamais le texte (protégé) : le bouton de l'appli
// ouvre la page de l'AELF directement à l'évangile. Sa place change selon le jour (dimanche, Noël…).
import { json, erreur } from '../../lib/outils.js';

export async function onRequestGet({ request, env }) {
  const date = new URL(request.url).searchParams.get('date') || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return erreur('Date invalide');
  const cle = 'aelf:evangile:' + date;
  const enCache = env.DB ? await env.DB.get(cle) : null;
  if (enCache !== null) return json({ ancre: enCache });
  let ancre = '';
  try {
    const r = await fetch(`https://api.aelf.org/v1/messes/${date}/romain`, { cf: { cacheTtl: 86400 } });
    if (r.ok) {
      const { messes = [] } = await r.json();
      // Plusieurs messes le même jour (Noël, Pâques) : on prend la « Messe du jour », sinon la première.
      let i = messes.findIndex((m) => /messe du jour/i.test(m.nom || ''));
      if (i < 0) i = 0;
      const j = (messes[i]?.lectures || []).findIndex((l) => l.type === 'evangile');
      if (j >= 0) ancre = `messe${i + 1}_lecture${j + 1}`;
    }
  } catch { /* AELF injoignable : le bouton ouvre la page sans ancre */ }
  if (env.DB) await env.DB.put(cle, ancre, { expirationTtl: ancre ? 3 * 86400 : 3600 });
  return json({ ancre });
}
