// POST /api/equipe/salle/synchroniser : inscrit dans l'agenda Google les réservations à venir qui n'y sont pas encore
// (faites avant l'installation de l'accès Google, ou quand Google était injoignable).
import { json, erreur, exigeDemandes, maintenantParis } from '../../../../lib/outils.js';
import { lireReservations, ecrireReservations, inscrireDansAgenda } from '../../../../lib/salle.js';
import { googleConfigure } from '../../../../lib/google.js';

export async function onRequestPost({ request, env }) {
  const [, err] = await exigeDemandes(request, env);
  if (err) return err;
  if (!googleConfigure(env)) return erreur('L\'accès aux agendas Google n\'est pas encore installé.');
  const auj = maintenantParis().slice(0, 10);
  const liste = await lireReservations(env);
  let inscrites = 0, sansSalle = 0;
  const erreurs = [];
  for (const r of liste.filter((x) => x.date >= auj && !x.google).slice(0, 15)) {
    if (!r.salle) { sansSalle++; continue; }
    try { if ((await inscrireDansAgenda(env, r)).inscrit) inscrites++; } catch (e) { erreurs.push(e.message); }
  }
  await ecrireReservations(env, liste);
  return json({ inscrites, sansSalle, erreurs: [...new Set(erreurs)] });
}
