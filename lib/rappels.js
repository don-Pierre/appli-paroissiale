// Rappel la veille des séances (décidé avec Pierre, déc. 2026, analyse des profils).
//  - aux téléphones qui suivent un groupe ayant une séance le lendemain (sauf s'ils ont coupé le rappel : sr) :
//    « Caté CM1 — Sainte-Geneviève » / « Demain 14h – 15h30 · Presbytère », dans la langue du téléphone ;
//  - aux animateurs de ce groupe, s'il y a des absences annoncées : nombre seulement (jamais de prénom sur un écran verrouillé).
// Pages Functions n'a pas de tâche planifiée : un petit Worker (dossier rappels/) appelle POST /api/rappels vers 18h.
// L'envoi se fait par lots de 8 (limites de l'offre gratuite), la progression est gardée dans KV (rappels:etat:<jour>).
import { listerGroupes, interlocuteurs } from './groupes.js';
import { lireAbsences } from './absences.js';
import { envoyer, notifierAnimateurs } from './push.js';

export const LOT = 8;
const DEMAIN = { fr: 'Demain', pt: 'Amanhã', en: 'Tomorrow', ta: 'நாளை' };
const REUNION = { fr: 'Réunion de parents', pt: 'Reunião de pais', en: 'Parents\' meeting', ta: 'பெற்றோர் கூட்டம்' };
const heure = (s) => s.slice(11, 16).replace(':', 'h').replace(/h00$/, 'h');

export function texteRappel(seance, langue) {
  const quand = seance.debut.slice(11, 16) === '00:00' ? '' : ' ' + heure(seance.debut) + (seance.fin ? ' – ' + heure(seance.fin) : '');
  return (DEMAIN[langue] || DEMAIN.fr) + quand + (seance.parents ? ' · ' + (REUNION[langue] || REUNION.fr) : '') + (seance.lieu ? ' · ' + seance.lieu : '');
}

// Liste de tout ce qu'il faut envoyer pour le jour « demain » (AAAA-MM-JJ).
export async function preparerRappels(env, demain) {
  const seances = [];
  for (const g of await listerGroupes(env)) {
    for (const x of g.seances || []) {
      if (x.annulee || x.debut.slice(0, 10) !== demain) continue;
      seances.push({ g: g.id, nom: g.nom, debut: x.debut, fin: x.fin || '', lieu: x.lieu || g.lieu || '', seance: x.id, parents: !!x.parents, animateurs: interlocuteurs(g).length > 0 });
    }
  }
  const items = [];
  if (!seances.length) return { seances, items };
  const parGroupe = new Map();
  seances.forEach((s, i) => { if (!parGroupe.has(s.g)) parGroupe.set(s.g, []); parGroupe.get(s.g).push(i); });
  let cursor;
  do {
    const r = await env.DB.list({ prefix: 'abo:', cursor });
    for (const k of r.keys) {
      const m = k.metadata || {};
      if (m.sr) continue;
      for (const g of m.groupes || []) for (const i of parGroupe.get(g) || []) {
        items.push({ k: k.name, s: i, l: m.l || 'fr', ...(m.e && m.k && m.a ? { e: m.e, p: m.k, a: m.a } : {}) });
      }
    }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  // Animateurs : seulement s'il y a des absences annoncées pour la séance.
  for (const [i, s] of seances.entries()) {
    if (!s.animateurs || s.parents) continue;
    const n = ((await lireAbsences(env, s.g))[s.seance] || []).length;
    if (n) items.push({ anim: i, n });
  }
  return { seances, items };
}

export async function envoyerUnRappel(env, etat, item) {
  const s = etat.seances[item.s ?? item.anim];
  if (item.anim !== undefined) {
    const r = await notifierAnimateurs(env, s.g, { titre: 'Séance de demain', corps: `${s.nom} · ${item.n} absence${item.n > 1 ? 's' : ''} annoncée${item.n > 1 ? 's' : ''}`, url: '/equipe' });
    return r.envoyes > 0;
  }
  const abo = item.e ? { endpoint: item.e, keys: { p256dh: item.p, auth: item.a } } : await env.DB.get(item.k, 'json');
  if (!abo) return false;
  const statut = await envoyer(env, abo, { titre: s.nom, corps: texteRappel(s, item.l), url: '/#/groupe/' + s.g });
  if (statut === 404 || statut === 410) await env.DB.delete(item.k);
  return statut < 300;
}
