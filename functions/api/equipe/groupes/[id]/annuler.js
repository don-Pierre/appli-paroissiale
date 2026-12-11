// POST /api/equipe/groupes/:id/annuler { seance, annuler: true|false, notifier } : annule (ou rétablit) une seule séance,
// depuis la carte « Prochaine séance » de la page Aujourd'hui (animateurs du groupe, secrétariat et prêtres).
// Une annulation prévient les familles qui suivent le groupe (envoi par lots depuis la page, lib/diffusion.js).
import { json, erreur, exigeEquipe, peutGererGroupe, lireJSON, maintenantParis } from '../../../../../lib/outils.js';
import { enregistrerGroupe } from '../../../../../lib/groupes.js';
import { creerDiffusion } from '../../../../../lib/diffusion.js';
import { jourL, n, variantes, texteSeanceL } from '../../../../../lib/langues-notifs.js';

const fJour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const jour = (s) => { const [a, m, j] = s.slice(0, 10).split('-').map(Number); return fJour.format(new Date(Date.UTC(a, m - 1, j, 12))); };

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
  if ((seance.fin || seance.debut) < maintenantParis()) return erreur('Cette séance est déjà passée.');
  const annuler = corps.annuler !== false;
  if (seance.annulee === annuler) return json({ ok: true, groupe: g, diffusion: null });
  seance.annulee = annuler;
  g.maj = { par: s.nom, le: new Date().toISOString() };
  await enregistrerGroupe(env, g);
  const message = annuler ? `La rencontre du ${jour(seance.debut)} est annulée.` : `La rencontre du ${jour(seance.debut)} est rétablie : elle a bien lieu.`;
  const diffusion = corps.notifier === false ? null
    : await creerDiffusion(env, (m) => (m.groupes || []).includes(g.id), { titre: g.nom, corps: message, url: '/#/groupe/' + g.id,
      lang: variantes((l) => ({ corps: n(annuler ? 'annulee' : 'retablie', l)(jourL(l, seance.debut)) })) });
  return json({ ok: true, groupe: g, diffusion });
}
