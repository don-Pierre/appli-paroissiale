// GET /api/salle?date=AAAA-MM-JJ&salle=presbytere|genevieve : créneaux déjà réservés ce jour-là dans cette salle
// (heures seulement, jamais pour qui). Sans salle : les deux.
import { json, erreur } from '../../lib/outils.js';
import { lireReservations, lireSalles } from '../../lib/salle.js';

export async function onRequestGet({ request, env }) {
  const date = new URL(request.url).searchParams.get('date') || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return erreur('Date invalide');
  const salle = new URL(request.url).searchParams.get('salle') || '';
  const duJour = (await lireReservations(env)).filter((r) => r.date === date);
  let pris;
  if (salle) pris = duJour.filter((r) => !r.salle || r.salle === salle);
  else {
    // « Peu importe » : un créneau n'est pris que si toutes les autres salles le sont aussi au même moment.
    const chevauche = (a, b) => !a.debut || !b.debut || ((a.debut < (b.fin || '24:00')) && (b.debut < (a.fin || '24:00')));
    const ids = Object.keys(await lireSalles(env));
    pris = duJour.filter((r) => !r.salle || ids.filter((id) => id !== r.salle).every((id) => duJour.some((x) => x.salle === id && chevauche(r, x))));
  }
  pris = pris.map(({ debut, fin }) => ({ debut: debut || '', fin: fin || '' }));
  return json({ pris });
}
