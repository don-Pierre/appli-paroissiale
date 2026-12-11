// POST /api/equipe/groupes/:id/rappel { seance, message } : « Envoyer un rappel aux familles » à l'approche d'une séance
// ou d'une réunion de parents (demande de Pierre, 3 déc. 2026). Un rappel toutes les 6 heures au plus par séance.
import { json, erreur, exigeEquipe, peutGererGroupe, lireJSON, texte, maintenantParis } from '../../../../../lib/outils.js';
import { enregistrerGroupe } from '../../../../../lib/groupes.js';
import { creerDiffusion } from '../../../../../lib/diffusion.js';
import { texteSeance } from '../../../../../lib/seances.js';
import { jourL, n, variantes, texteSeanceL } from '../../../../../lib/langues-notifs.js';

const ESPACE = 6 * 3600 * 1000;
const fHeure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

export async function onRequestPost({ request, env, params }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id) || !peutGererGroupe(s, params.id)) return erreur('Réservé aux animateurs de ce groupe.', 403);
  let corps;
  try { corps = await lireJSON(request, 2000); } catch (e) { return erreur(e.message); }
  const g = await env.DB.get('groupe:' + params.id, 'json');
  if (!g) return erreur('Groupe introuvable', 404);
  const seance = (g.seances || []).find((x) => x.id === corps.seance);
  if (!seance) return erreur('Séance introuvable : rechargez la page.', 404);
  if (seance.annulee) return erreur('Cette séance est annulée : les familles ont déjà été prévenues.');
  if ((seance.fin || seance.debut) < maintenantParis()) return erreur('Cette séance est déjà passée.');
  if (seance.rappelLe && Date.now() - Date.parse(seance.rappelLe) < ESPACE) {
    return erreur(`Un rappel a déjà été envoyé à ${fHeure.format(new Date(seance.rappelLe))} : attendez quelques heures avant d'en envoyer un autre.`, 429);
  }
  const message = texte(corps.message, 160);
  seance.rappelLe = new Date().toISOString();
  seance.rappelMessage = message; // affiché aussi sur l'accueil des familles (avec « J'ai lu »)
  g.maj = { par: s.nom, le: seance.rappelLe };
  await enregistrerGroupe(env, g);
  const diffusion = await creerDiffusion(env, (m) => (m.groupes || []).includes(g.id),
    { titre: g.nom, corps: 'Rappel : ' + texteSeance(seance, g) + (message ? ' — ' + message : ''), url: '/#/groupe/' + g.id,
      lang: variantes((l) => ({ corps: n('rappel', l) + ' : ' + texteSeanceL(l, seance, g) + (message ? ' — ' + message : '') })) });
  return json({ ok: true, rappelLe: seance.rappelLe, diffusion });
}
