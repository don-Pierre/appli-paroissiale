// POST /api/equipe/groupes/:id/reunion { date, debut, fin, lieu, message, notifier } : un catéchiste (ou le secrétariat)
// ajoute une réunion de parents à son groupe (demande de Pierre, 3 déc. 2026). Elle apparaît chez les familles qui suivent
// le groupe (accueil, page du groupe, agenda du téléphone), avec le rappel de la veille ; notification tout de suite si demandé.
import { json, erreur, exigeEquipe, peutGererGroupe, lireJSON, texte, nouvelId, maintenantParis } from '../../../../../lib/outils.js';
import { enregistrerGroupe } from '../../../../../lib/groupes.js';
import { creerDiffusion } from '../../../../../lib/diffusion.js';
import { texteSeance } from '../../../../../lib/seances.js';
import { jourL, n, variantes, texteSeanceL } from '../../../../../lib/langues-notifs.js';

export async function onRequestPost({ request, env, params }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id) || !peutGererGroupe(s, params.id)) return erreur('Réservé aux animateurs de ce groupe.', 403);
  let corps;
  try { corps = await lireJSON(request, 3000); } catch (e) { return erreur(e.message); }
  const date = String(corps.date || ''), debut = String(corps.debut || ''), fin = String(corps.fin || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return erreur('Choisissez la date de la réunion.');
  if (!/^\d{2}:\d{2}$/.test(debut)) return erreur('Indiquez l\'heure de début.');
  if (fin && (!/^\d{2}:\d{2}$/.test(fin) || fin <= debut)) return erreur('L\'heure de fin doit être après l\'heure de début.');
  const lieu = texte(corps.lieu, 200);
  if (!lieu) return erreur('Indiquez le lieu de la réunion.');
  if (`${date}T${debut}` < maintenantParis()) return erreur('La réunion doit être à venir.');
  const g = await env.DB.get('groupe:' + params.id, 'json');
  if (!g) return erreur('Groupe introuvable', 404);
  const seance = { id: nouvelId(), debut: `${date}T${debut}`, fin: fin ? `${date}T${fin}` : '', lieu, note: texte(corps.message, 300), annulee: false, parents: true, jusquau: '' };
  g.seances = [...(g.seances || []), seance].sort((a, b) => a.debut.localeCompare(b.debut));
  g.maj = { par: s.nom, le: new Date().toISOString() };
  await enregistrerGroupe(env, g);
  const diffusion = corps.notifier === false ? null
    : await creerDiffusion(env, (m) => (m.groupes || []).includes(g.id), { titre: g.nom, corps: texteSeance(seance, g) + (seance.note ? ' — ' + seance.note : ''), url: '/#/groupe/' + g.id, lang: variantes((l) => ({ corps: texteSeanceL(l, seance, g) + (seance.note ? ' — ' + seance.note : '') })) });
  return json({ ok: true, groupe: g, seance, diffusion });
}
