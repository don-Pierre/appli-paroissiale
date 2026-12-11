// Planning des salles paroissiales : réservations tenues par le secrétariat (depuis une demande, ou prises par téléphone).
// Deux salles (précision de Pierre, 3 déc. 2026), chacune inscrite dans l'agenda Google de son église.
// Une seule clé KV « salle:reservations » ; les réservations passées depuis plus de 30 jours sont oubliées.
import { maintenantParis } from './outils.js';
import { googleConfigure, ajouterEvenementGoogle } from './google.js';
import { lireParoisse } from './paroisse.js';

export async function lireReservations(env) {
  const l = (await env.DB.get('salle:reservations', 'json')) || [];
  const limite = new Date(Date.parse(maintenantParis().slice(0, 10) + 'T12:00:00Z') - 30 * 86400000).toISOString().slice(0, 10);
  return l.filter((r) => r.date >= limite).sort((a, b) => (a.date + a.debut).localeCompare(b.date + b.debut));
}
export const ecrireReservations = (env, l) => env.DB.put('salle:reservations', JSON.stringify(l.slice(0, 500)));
// Salles réglées dans l'espace équipe (Réglages › Salles) : { id: { nom, agenda } }.
export async function lireSalles(env) {
  return Object.fromEntries((await lireParoisse(env)).salles.map((s) => [s.id, { nom: s.nom, agenda: s.agenda || '', agendaNom: s.agendaNom || '' }]));
}
// Deux créneaux du même jour, dans la même salle, se chevauchent-ils ? (sans heure = toute la journée ; une ancienne
// réservation sans salle compte pour les deux)
export const chevauche = (a, b) => a.date === b.date && (!a.salle || !b.salle || a.salle === b.salle) && (a.debut || '00:00') < (b.fin || '23:59') && (b.debut || '00:00') < (a.fin || '23:59');

// Inscrit la réservation dans l'agenda Google de l'église de sa salle (si l'accès Google est installé) ; garde l'identifiant.
export async function inscrireDansAgenda(env, r) {
  const salle = (await lireSalles(env))[r.salle];
  const agenda = salle && salle.agenda;
  if (!agenda || !googleConfigure(env)) return { inscrit: false };
  const id = await ajouterEvenementGoogle(env, agenda, {
    titre: `${salle.nom} réservée : ${r.pour}`,
    description: [r.note, 'Réservation du planning des salles (appli paroissiale).'].filter(Boolean).join('\n'),
    date: r.date, debut: r.debut, fin: r.fin,
  });
  r.google = { agenda, id };
  return { inscrit: true };
}


// Contact de la personne qui loue (fiche de la réservation, espace équipe seulement).
export function lireContact(c) {
  const t = (v, n) => String(v || '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, n);
  return { prenom: t(c?.prenom, 60), nom: t(c?.nom, 80), email: t(c?.email, 120), telephone: t(c?.telephone, 40), adresse: t(c?.adresse, 300) };
}
