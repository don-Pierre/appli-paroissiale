// /api/equipe/groupes/:id/animateurs — les animateurs (catéchistes) d'un groupe.
// GET : la liste, avec pour chacun « s'est déjà connecté » ou non (secrétariat, prêtres et animateurs du groupe).
// POST { ajouter: email } ou { retirer: email } ou { referent: email | '' } : réservé au secrétariat et aux prêtres.
// Le prêtre référent (choisi parmi le secrétariat et les prêtres) reçoit les messages et les absences tant qu'il n'y a aucun animateur.
import { json, erreur, exigeEquipe, exigeGestion, peutGererGroupe, lireJSON, verifierKV, lireGestion, lireMembres, lireNoms, lireAccueil } from '../../../../../lib/outils.js';
import { enregistrerGroupe } from '../../../../../lib/groupes.js';
import { lireParoisse } from '../../../../../lib/paroisse.js';

async function avecEtat(env, liste) {
  return Promise.all((liste || []).map(async (email) => ({ email, connecte: (await env.DB.get('equipe:compte:' + email)) !== null })));
}

export async function onRequestGet({ request, env, params }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  const g = await env.DB.get('groupe:' + params.id, 'json');
  if (!g) return erreur('Groupe introuvable', 404);
  if (!peutGererGroupe(s, g.id)) return erreur('Accès réservé', 403);
  return json({ animateurs: await avecEtat(env, g.animateurs), referent: await referent(env, g) });
}

async function referent(env, g) {
  if (!g.referent) return null;
  const c = (await lireParoisse(env)).clerge.find((x) => x.email === g.referent);
  return { email: g.referent, nom: c ? c.nom : (await lireNoms(env))[g.referent] || g.referent, retire: !!g.referentRetire };
}

export async function onRequestPost({ request, env, params }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request, 2000); } catch (e) { return erreur(e.message); }
  const g = await env.DB.get('groupe:' + params.id, 'json');
  if (!g) return erreur('Groupe introuvable', 404);
  const liste = g.animateurs || [];
  if (corps.ajouter !== undefined) {
    const email = String(corps.ajouter || '').trim().toLowerCase();
    if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email)) return erreur('Adresse e-mail invalide.');
    if (liste.includes(email)) return erreur('Cette personne anime déjà ce groupe.');
    if (liste.length >= 20) return erreur('20 animateurs au plus par groupe.');
    g.animateurs = [...liste, email];
  } else if (corps.retirer !== undefined) {
    const email = String(corps.retirer || '').trim().toLowerCase();
    g.animateurs = liste.filter((e) => e !== email);
    // Plus aucun rôle (ni secrétariat, ni membre, ni animateur d'un autre groupe) : on oublie aussi son compte Enoria.
    const table = (await env.DB.get('equipe:animateurs', 'json')) || {};
    const ailleurs = (table[email] || []).some((id) => id !== g.id);
    if (!ailleurs && !(await lireGestion(env)).includes(email) && !(await lireMembres(env)).includes(email) && !(await lireAccueil(env)).includes(email)) await env.DB.delete('equipe:compte:' + email);
  } else if (corps.referent !== undefined) {
    const email = String(corps.referent || '').trim().toLowerCase();
    if (email && !(await lireGestion(env)).includes(email) && !(await lireParoisse(env)).clerge.some((c) => c.email === email)) return erreur('Le prêtre référent doit être dans la liste des prêtres et diacres (Réglages), avec son adresse.');
    if (email !== g.referent) g.referentRetire = false; // un nouveau référent reçoit les messages
    g.referent = email;
  } else if (corps.referentRetire !== undefined) {
    // « Ne plus recevoir les messages » : seulement si des animateurs prennent le relais.
    if (corps.referentRetire === true && !(g.animateurs || []).length) return erreur('Ce groupe n\'a pas encore d\'animateur : le prêtre référent est le seul à recevoir les messages des parents.');
    g.referentRetire = corps.referentRetire === true;
  } else return erreur('Rien à faire');
  g.maj = { par: s.nom, le: new Date().toISOString() };
  await enregistrerGroupe(env, g);
  return json({ animateurs: await avecEtat(env, g.animateurs), referent: await referent(env, g), version: g.maj.le });
}
