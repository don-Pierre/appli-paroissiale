// Feuille d'annonces de la semaine : mise en ligne commune au dépôt direct et à la validation d'un brouillon.
import { creerDiffusion } from './diffusion.js';
import { n, variantes } from './langues-notifs.js';

export const DUREE = 10 * 86400;          // une feuille non remplacée disparaît au bout de 10 jours
export const DUREE_BROUILLON = 14 * 86400; // un brouillon jamais validé s'efface au bout de 14 jours

// Met en ligne une feuille (PDF + description) et prépare la notification à la paroisse si elle est demandée.
export async function mettreEnLigne(env, pdf, info, notifier) {
  await env.DB.put('feuille:pdf', pdf, { expirationTtl: DUREE });
  await env.DB.put('feuille:info', JSON.stringify(info), { expirationTtl: DUREE });
  return notifier ? creerDiffusion(env, (m) => m.annonces === true, { titre: 'Annonces de la semaine', corps: info.titre, url: '/#/feuille', lang: variantes((l) => ({ titre: n('feuille', l) })) }) : null;
}
