// GET /api/equipe/moi : qui est connecté ? (droits relus à chaque appel)
import { json, session, droits, retenirNom, lirePrefs } from '../../../lib/outils.js';

export async function onRequestGet({ request, env }) {
  const s = await session(request, env);
  if (!s) return json({ connecte: false });
  const d = await droits(env, s.email);
  const lie = env.DB ? await env.DB.get('equipe:compte:' + String(s.email).toLowerCase()) : null;
  if (!d.equipe || !lie || lie !== String(s.sub)) return json({ connecte: false, refuse: true, email: s.email });
  await retenirNom(env, String(s.email).toLowerCase(), s.nom);
  return json({ connecte: true, nom: s.nom, email: String(s.email).toLowerCase(), gestion: d.gestion, accueil: d.accueil, membre: d.membre, demandes: d.demandes, groupes: [], animeGroupes: d.groupes, prefs: await lirePrefs(env, String(s.email).toLowerCase()) });
}
