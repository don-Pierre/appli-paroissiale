// /api/equipe/salle — GET le planning des deux salles, POST une réservation (secrétariat, accueil et prêtres).
// La réservation s'inscrit aussi dans l'agenda Google de l'église de la salle (si l'accès Google est installé).
import { json, erreur, exigeDemandes, lireJSON, texte, nouvelId, verifierKV } from '../../../../lib/outils.js';
import { lireReservations, ecrireReservations, chevauche, lireSalles, inscrireDansAgenda, lireContact } from '../../../../lib/salle.js';
import { googleConfigure } from '../../../../lib/google.js';

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeDemandes(request, env);
  if (err) return err;
  return json({ reservations: await lireReservations(env), salles: Object.fromEntries(Object.entries(await lireSalles(env)).map(([k, v]) => [k, v.nom])), google: googleConfigure(env) });
}

export async function onRequestPost({ request, env }) {
  const [s, err] = await exigeDemandes(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request, 3000); } catch (e) { return erreur(e.message); }
  const heure = (h) => (/^\d{2}:\d{2}$/.test(h || '') ? h : '');
  const r = {
    id: nouvelId(),
    salle: (await lireSalles(env))[corps.salle] ? corps.salle : '',
    date: /^\d{4}-\d{2}-\d{2}$/.test(corps.date || '') ? corps.date : '',
    debut: heure(corps.debut), fin: heure(corps.fin),
    pour: texte(corps.pour, 120), note: texte(corps.note, 300),
    demande: /^[0-9]{13}-[0-9a-f]{12}$/.test(corps.demande || '') ? corps.demande : '',
    contact: lireContact(corps.contact),
    etapes: { conventionEnvoyee: '', conventionSignee: '', cles: '' },
    par: s.nom, le: new Date().toISOString(),
  };
  if (!r.salle) return erreur('Choisissez la salle.');
  if (!r.date) return erreur('Indiquez la date.');
  if (!r.pour) return erreur('Indiquez pour qui (ou pour quel événement).');
  if (r.debut && r.fin && r.fin <= r.debut) return erreur('L\'heure de fin doit être après le début.');
  const liste = await lireReservations(env);
  const conflits = liste.filter((x) => chevauche(x, r));
  if (conflits.length && corps.forcer !== true) return json({ conflits }, 409);
  let agenda = { inscrit: false };
  try { agenda = await inscrireDansAgenda(env, r); } catch (e) { agenda = { inscrit: false, erreur: e.message }; }
  liste.push(r);
  await ecrireReservations(env, liste);
  return json({ reservation: r, agenda });
}
