// Absences annoncées par les parents, séance par séance : { idSeance: [{ prenom, motif }] } (motif en français).
// Gardées en cache (voir lib/cache.js) ; functions/api/groupes/[id]/absences.js les oublie à chaque changement (« abs:<groupe> »).
import { enCache } from './cache.js';

export function lireAbsences(env, groupeId) {
  return enCache(env, 'abs:' + groupeId, async () => {
    const p = {};
    let cursor;
    do {
      const r = await env.DB.list({ prefix: 'absence:' + groupeId + ':', cursor });
      for (const k of r.keys) if (k.metadata?.seance) (p[k.metadata.seance] ||= []).push({ prenom: k.metadata.prenom, motif: k.metadata.motif || '' });
      cursor = r.list_complete ? null : r.cursor;
    } while (cursor);
    return p;
  }, 30 * 60);
}
