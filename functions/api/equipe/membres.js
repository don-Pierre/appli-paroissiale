// /api/equipe/membres : qui peut entrer dans l'espace équipe.
//  - membres : groupes, dates, coups de main (sans les demandes) ;
//  - accueil : bénévoles du secrétariat (demandes, intentions, planning de la salle) ;
//  - gestion : secrétariat et prêtres ajoutés ici (voient les demandes), en plus de la liste fixe GESTION_EMAILS.
// Lecture et modification réservées au secrétariat et aux prêtres.
import { json, erreur, exigeGestion, lireJSON, verifierKV, listeEmails, lireMembres, lireGestionAjoutes, lireAccueil } from '../../../lib/outils.js';

const adresses = (txt) => [...new Set(listeEmails(txt))].filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)).slice(0, 200);

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  return json({ membres: await lireMembres(env), gestion: await lireGestionAjoutes(env), accueil: await lireAccueil(env), gestionFixe: listeEmails(env.GESTION_EMAILS) });
}

export async function onRequestPut({ request, env }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request); } catch (e) { return erreur(e.message); }
  const fixe = listeEmails(env.GESTION_EMAILS);
  const anciensMembres = await lireMembres(env), anciensGestion = await lireGestionAjoutes(env), anciensAccueil = await lireAccueil(env);
  const membres = corps.membres !== undefined ? adresses(corps.membres) : anciensMembres;
  const gestion = corps.gestion !== undefined ? adresses(corps.gestion).filter((e) => !fixe.includes(e)) : anciensGestion;
  // Une adresse du secrétariat n'a pas besoin d'être aussi à l'accueil.
  const accueil = corps.accueil !== undefined ? adresses(corps.accueil).filter((e) => !fixe.includes(e) && !gestion.includes(e)) : anciensAccueil.filter((e) => !gestion.includes(e));
  // On ne se retire pas soi-même du secrétariat (pour ne pas se fermer la porte par erreur).
  const moi = String(s.email || '').toLowerCase();
  if (anciensGestion.includes(moi) && !gestion.includes(moi)) return erreur('Vous ne pouvez pas vous retirer vous-même du secrétariat : demandez à un prêtre.');
  // Une adresse qui n'a plus aucun rôle perd aussi son lien avec un compte Enoria (elle pourra être liée à nouveau si on la rajoute).
  const table = (await env.DB.get('equipe:animateurs', 'json')) || {};
  for (const e of new Set([...anciensMembres, ...anciensGestion, ...anciensAccueil])) {
    if (!membres.includes(e) && !gestion.includes(e) && !accueil.includes(e) && !fixe.includes(e) && !(table[e] || []).length) await env.DB.delete('equipe:compte:' + e);
  }
  await env.DB.put('equipe:membres', JSON.stringify(membres));
  await env.DB.put('equipe:gestion', JSON.stringify(gestion));
  await env.DB.put('equipe:accueil', JSON.stringify(accueil));
  return json({ ok: true, membres, gestion, accueil, gestionFixe: fixe });
}
