import { listerDemandes } from './demandes.js';
// Intentions de prière rassemblées par semaine (du lundi au dimanche, heure de Paris).
const fJourParis = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });
export const jourParisDe = (iso) => fJourParis.format(new Date(iso));
export function lundiDe(jour) {
  const d = new Date(jour + 'T12:00:00Z');
  const decalage = (d.getUTCDay() + 6) % 7; // lundi = 0
  return new Date(d.getTime() - decalage * 86400000).toISOString().slice(0, 10);
}
export const plusJours = (jour, n) => new Date(Date.parse(jour + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

// Intentions encore gardées (3 mois), d'après les métadonnées de la liste : { id, date, lundi }.
export async function listerIntentions(env) {
  const sortie = (await listerDemandes(env)).filter((d) => d.type === 'intention' && d.date)
    .map((d) => ({ id: d.id, date: d.date, lundi: lundiDe(jourParisDe(d.date)) }));
  return sortie.sort((a, b) => a.date.localeCompare(b.date));
}
