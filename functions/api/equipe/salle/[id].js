// /api/equipe/salle/:id
// PATCH : fiche de la réservation — contact (nom, prénom, e-mail, portable, adresse postale) et suivi (demande de Pierre,
//   3 déc. 2026) : convention envoyée, convention signée (dates), remise des clés prévue (date et heure), note.
// DELETE : retire la réservation du planning (et de l'agenda Google où elle était inscrite).
import { json, erreur, exigeDemandes, lireJSON, texte } from '../../../../lib/outils.js';
import { lireReservations, ecrireReservations, lireContact } from '../../../../lib/salle.js';
import { googleConfigure, supprimerEvenementGoogle } from '../../../../lib/google.js';

export async function onRequestPatch({ request, env, params }) {
  const [s, err] = await exigeDemandes(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Identifiant invalide');
  let corps;
  try { corps = await lireJSON(request, 4000); } catch (e) { return erreur(e.message); }
  const liste = await lireReservations(env);
  const r = liste.find((x) => x.id === params.id);
  if (!r) return erreur('Réservation introuvable : rechargez la page.', 404);
  if (corps.contact !== undefined) r.contact = lireContact(corps.contact);
  if (corps.note !== undefined) r.note = texte(corps.note, 300);
  r.etapes = r.etapes || { conventionEnvoyee: '', conventionSignee: '', cles: '' };
  const aujourdhui = new Date().toISOString().slice(0, 10);
  // Cases cochées : la date du jour est retenue (ou une date donnée) ; décochées : effacée.
  for (const k of ['conventionEnvoyee', 'conventionSignee']) {
    if (corps[k] === true) r.etapes[k] = r.etapes[k] || aujourdhui;
    else if (corps[k] === false) r.etapes[k] = '';
    else if (/^\d{4}-\d{2}-\d{2}$/.test(corps[k] || '')) r.etapes[k] = corps[k];
  }
  if (corps.cles !== undefined) r.etapes.cles = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(corps.cles || '') ? corps.cles : '';
  r.maj = { par: s.nom, le: new Date().toISOString() };
  await ecrireReservations(env, liste);
  return json({ reservation: r });
}

export async function onRequestDelete({ request, env, params }) {
  const [, err] = await exigeDemandes(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Identifiant invalide');
  const liste = await lireReservations(env);
  const r = liste.find((x) => x.id === params.id);
  let agenda = null;
  if (r?.google && googleConfigure(env)) {
    try { agenda = (await supprimerEvenementGoogle(env, r.google.agenda, r.google.id)) ? 'retiree' : 'echec'; } catch { agenda = 'echec'; }
  }
  await ecrireReservations(env, liste.filter((x) => x.id !== params.id));
  return json({ ok: true, agenda });
}
