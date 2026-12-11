// GET /api/equipe/stats : statistiques anonymes (secrétariat et prêtres). Simples compteurs, aucune donnée personnelle.
// Tout vient de ce que l'appli garde déjà (lot 1, demande de Pierre, 11 déc. 2026) ; les listes passent par lib/cache.js.
// La fréquentation de l'appli (lot 2) est à part : /api/equipe/frequentation.
import { json, exigeGestion } from '../../../lib/outils.js';
import { listerGroupes } from '../../../lib/groupes.js';
import { listerDemandes } from '../../../lib/demandes.js';
import { listerIntentions } from '../../../lib/intentions.js';
import { besoinsAvecOffres } from '../../../lib/besoins.js';
import { listerSondages, nbReponses } from '../../../lib/sondages.js';
import { lireReservations } from '../../../lib/salle.js';
import { listerFils } from '../../../lib/messages.js';
import { enCache } from '../../../lib/cache.js';

async function toutesLesCles(env, prefix) {
  const cles = [];
  let cursor;
  do {
    const r = await env.DB.list({ prefix, cursor });
    cles.push(...r.keys);
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return cles;
}
const mediane = (l) => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const heures = (a, b) => (Date.parse(b) - Date.parse(a)) / 3600000;

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  // Les abonnements ne sont pas en cache ailleurs : leur liste est gardée 1 h ici (quota KV des listes).
  const [demandes, abos, groupes, intentions, besoins, sondages, reservations] = await Promise.all([
    listerDemandes(env),
    enCache(env, 'stats:abos', async () => (await toutesLesCles(env, 'abo:')).map((k) => k.metadata || {}), 3600),
    listerGroupes(env), listerIntentions(env), besoinsAvecOffres(env), listerSondages(env), lireReservations(env),
  ]);

  // Demandes (gardées 6 mois au plus) : par mois et par type, état, délais de prise en charge et de réponse complète.
  const parMois = {};
  const delais = [], delaisTraitees = [];
  const parStatut = { nouvelle: 0, en_cours: 0, traitee: 0 };
  let confiees = 0;
  for (const m of demandes) {
    if (!m?.date) continue;
    const mois = m.date.slice(0, 7);
    parMois[mois] ||= {};
    parMois[mois][m.type] = (parMois[mois][m.type] || 0) + 1;
    if (m.type === 'intention') continue;
    if (m.statut in parStatut) parStatut[m.statut]++;
    if (m.confieA) confiees++;
    if (m.premiere) delais.push(heures(m.date, m.premiere));
    if (m.traiteeLe) delaisTraitees.push(heures(m.date, m.traiteeLe));
  }

  // Téléphones abonnés aux notifications : annonces, groupes, langue, rappel de la veille.
  const parGroupe = {};
  const langues = { fr: 0, pt: 0, en: 0, ta: 0 };
  let annonces = 0, avecGroupe = 0, rappel = 0;
  for (const m of abos) {
    if (m.annonces) annonces++;
    if ((m.groupes || []).length) { avecGroupe++; if (!m.sr) rappel++; }
    langues[m.l in langues ? m.l : 'fr']++;
    for (const id of m.groupes || []) parGroupe[id] = (parGroupe[id] || 0) + 1;
  }

  // Intentions de prière par semaine (du lundi), les 12 dernières.
  const parSemaine = {};
  for (const i of intentions) parSemaine[i.lundi] = (parSemaine[i.lundi] || 0) + 1;

  // Coups de main et services en ligne : volontaires, sans réponse, relances.
  const services = besoins.filter((b) => b.genre !== 'appel').map((b) => ({
    titre: b.titre, genre: b.genre || 'ponctuel', places: b.places || 0, volontaires: (b.offres || []).length,
    publie: b.cree || '', relances: b.relances || 0, date: b.date || '',
  }));
  const appels = besoins.filter((b) => b.genre === 'appel').map((b) => ({ titre: b.titre, fin: b.fin, interesses: (b.offres || []).length }));

  // Messages des parents aux animateurs (gardés 3 mois) : nombre de conversations par groupe, jamais leur contenu.
  const groupesReguliers = groupes.filter((g) => (g.type || 'groupe') === 'groupe');
  const fils = await Promise.all(groupesReguliers.map(async (g) => ({ nom: g.nom, n: (await listerFils(env, g.id)).length })));

  // Réservations de salle (gardées jusqu'à 30 jours après la date) : par mois et par salle.
  const salleParMois = {};
  for (const r of reservations) { const m = r.date.slice(0, 7); salleParMois[m] = (salleParMois[m] || 0) + 1; }

  return json({
    demandes: {
      total: demandes.length, parMois, parStatut, confiees,
      delaiMedianHeures: mediane(delais), avecDelai: delais.length,
      delaiTraiteeHeures: mediane(delaisTraitees), avecDelaiTraitee: delaisTraitees.length,
    },
    telephones: {
      total: abos.length, annonces, avecGroupe, rappel, langues,
      groupes: groupes.filter((g) => parGroupe[g.id]).map((g) => ({ nom: g.nom, n: parGroupe[g.id] })).sort((a, b) => b.n - a.n),
    },
    intentions: { total: intentions.length, parSemaine: Object.entries(parSemaine).sort().slice(-12).map(([lundi, n]) => ({ lundi, n })) },
    services, appels,
    sondages: sondages.map((s) => ({ question: s.questions[0].question, nbQuestions: s.questions.length, votes: nbReponses(s), fin: s.fin })),
    messages: fils.filter((f) => f.n).sort((a, b) => b.n - a.n),
    salle: { aVenir: reservations.filter((r) => r.date >= new Date().toISOString().slice(0, 10)).length, parMois: salleParMois },
  });
}
