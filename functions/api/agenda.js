// GET /api/agenda : messes et événements publics des prochains jours (tirés des agendas Google).
import { json, erreur } from '../../lib/outils.js';
import { agendaPublic } from '../../lib/agenda.js';

export async function onRequestGet({ env }) {
  try {
    const a = await agendaPublic(env);
    return json(a);
  } catch (e) { return erreur('Agenda indisponible', 502); }
}
