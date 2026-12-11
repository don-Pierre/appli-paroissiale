// Vacances scolaires réglées automatiquement (demande de Pierre, 3 déc. 2026) : calendrier officiel de l'Éducation
// nationale (données publiques data.education.gouv.fr), académie choisie dans Réglages › Identité de la paroisse.
// Le secrétariat peut corriger une période, en retirer une ou en ajouter (espace équipe › Réglages) :
// - contenus.vacances : périodes saisies ou corrigées [{ nom, du, au, remplace? }] (« remplace » = clé d'une période officielle) ;
// - contenus.vacancesRetirees : clés des périodes officielles retirées.
// Une période saisie l'emporte sur la période officielle qui la chevauche.
import { enCache } from './cache.js';
import { lireParoisse } from './paroisse.js';

const API = 'https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-calendrier-scolaire/records';
const fJour = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });
const jourParis = (iso) => fJour.format(new Date(iso));
const plusJours = (j, n) => new Date(Date.parse(j + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const NOMS = [[/toussaint/i, 'Toussaint'], [/no[eë]l/i, 'Noël'], [/hiver/i, 'Hiver'], [/printemps/i, 'Printemps'], [/ascension/i, 'Pont de l\'Ascension'], [/[ée]t[ée]/i, 'Été']];
export const cleVacances = (v) => v.annee + ' ' + v.nom;

// Les périodes officielles depuis un peu plus d'un an, gardées une semaine (le calendrier change rarement).
export async function vacancesOfficielles(env) {
  const academie = (await lireParoisse(env)).academie;
  if (!academie) return [];
  return enCache(env, 'vacances-officielles:' + academie, async () => {
    const depuis = plusJours(fJour.format(new Date()), -400);
    const url = API + '?' + new URLSearchParams({ where: `location="${academie.replace(/"/g, '')}" and end_date>="${depuis}"`, order_by: 'start_date', limit: '60' });
    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('Calendrier officiel indisponible (' + r.status + ')');
    const { results } = await r.json();
    const parCle = new Map();
    for (const x of results || []) {
      // L'été figure deux fois (élèves, enseignants) : seules les dates des élèves comptent.
      if (x.population && !['-', 'Élèves'].includes(x.population)) continue;
      if (!x.start_date || !x.end_date) continue;
      const nom = (NOMS.find(([re]) => re.test(x.description || '')) || [null, (x.description || '').trim()])[1];
      // Dates officielles : début = premier jour sans classe ; fin = jour de la reprise (la veille est le dernier jour).
      // Le pont de l'Ascension n'a qu'une date (le vendredi) : il couvre le jeudi de l'Ascension et ce vendredi.
      const debut = jourParis(x.start_date), reprise = jourParis(x.end_date);
      // « Début des vacances d'été » seul (date de reprise pas encore publiée) : jusqu'au 31 août, en attendant.
      const v = /^d[ée]but/i.test(x.description || '') ? { nom, du: debut, au: debut.slice(0, 4) + '-08-31' }
        : reprise > debut ? { nom, du: debut, au: plusJours(reprise, -1) } : { nom, du: plusJours(debut, -1), au: debut };
      v.annee = x.annee_scolaire || '';
      parCle.set(cleVacances(v), v);
    }
    const liste = [...parCle.values()].sort((a, b) => a.du.localeCompare(b.du));
    if (!liste.length) throw new Error('Calendrier officiel vide');
    return liste;
  }, 7 * 86400);
}

const chevauche = (a, b) => a.du <= b.au && b.du <= a.au;

// Périodes à éviter : officielles (sauf retirées ou remplacées) + saisies ; seulement celles qui ne sont pas finies depuis 30 jours.
export function fusionnerVacances(officielles, c) {
  const retirees = new Set(c.vacancesRetirees || []);
  const saisies = c.vacances || [];
  const remplacees = new Set(saisies.map((m) => m.remplace).filter(Boolean));
  const limite = plusJours(fJour.format(new Date()), -30);
  return [
    ...officielles.filter((o) => !retirees.has(cleVacances(o)) && !remplacees.has(cleVacances(o)) && !saisies.some((m) => chevauche(m, o)))
      .map((o) => ({ nom: o.nom, du: o.du, au: o.au, officiel: cleVacances(o) })),
    ...saisies.map((m) => ({ nom: m.nom, du: m.du, au: m.au, ...(m.remplace ? { remplace: m.remplace } : {}) })),
  ].filter((v) => v.au >= limite).sort((a, b) => a.du.localeCompare(b.du));
}

// Pour l'espace équipe : { vacances (à éviter), officielles, erreur }. Si le calendrier officiel ne répond pas, les saisies seules.
export async function vacancesEffectives(env, c) {
  let officielles = [], erreur = '';
  try { officielles = await vacancesOfficielles(env); } catch (e) { erreur = e.message; }
  return { vacances: fusionnerVacances(officielles, c), officielles, erreur };
}
