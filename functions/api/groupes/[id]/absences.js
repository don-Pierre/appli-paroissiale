// POST /api/groupes/:id/absences : un parent prévient que son enfant sera absent à une séance.
//   { prenom, seance, motif, precision } → enregistre l'absence ; renvoie { id, cle } (gardés sur le téléphone).
//   Motif obligatoire (décision de Pierre, 3 déc. 2026), enregistré en français pour les animateurs.
//   { annuler, cle }     → retire une absence annoncée
// Effacée automatiquement dès la fin de la séance (décision de Pierre, 3 déc. 2026).
import { json, erreur, lireJSON, texte, aleatoire, nouvelId, maintenantParis, verifierKV } from '../../../../lib/outils.js';
import { interlocuteurs } from '../../../../lib/groupes.js';
import { oublier } from '../../../../lib/cache.js';
import { notifierAnimateurs } from '../../../../lib/push.js';

// Fin de la séance (heure de Paris) → instant d'effacement, en secondes. Une séance sans heure de fin dure jusqu'au soir.
// L'heure de Paris est lue comme si elle était universelle : on efface donc 1 h (hiver) ou 2 h (été) après la fin réelle.
function finDeSeance(s) {
  const fin = s.fin || (s.debut.slice(11, 16) === '00:00' ? s.debut.slice(0, 10) + 'T23:59' : s.debut);
  const t = Math.floor(Date.parse(fin + ':00Z') / 1000) + (s.fin || s.debut.slice(11, 16) === '00:00' ? 0 : 3 * 3600);
  return Math.max(t, Math.floor(Date.now() / 1000) + 120);
}

const MOTIFS = { sante: 'Santé', famille: 'Raison familiale', voyage: 'Voyage, vacances', activite: 'Activité scolaire ou sportive', autre: 'Autre motif' };

export async function onRequestPost({ request, env, params, waitUntil }) {
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Groupe introuvable', 404);
  const g = await env.DB.get('groupe:' + params.id, 'json');
  if (!g) return erreur('Groupe introuvable', 404);
  if (!interlocuteurs(g).length) return erreur('Ce groupe n\'a pas encore d\'animateur dans l\'appli.', 409);
  let corps;
  try { corps = await lireJSON(request, 2000); } catch (e) { return erreur(e.message); }

  if (corps.annuler) {
    const id = String(corps.annuler).replace(/[^0-9a-f:]/g, '');
    const a = await env.DB.getWithMetadata('absence:' + g.id + ':' + id, 'json');
    if (!a.value || a.value.cle !== corps.cle) return erreur('Absence introuvable', 404);
    await env.DB.delete('absence:' + g.id + ':' + id);
    await oublier(env, 'abs:' + g.id);
    return json({ ok: true });
  }

  const s = (g.seances || []).find((x) => x.id === corps.seance);
  if (!s || s.annulee || (s.fin || s.debut) < maintenantParis()) return erreur('Cette séance n\'est plus à venir.');
  if (s.parents) return erreur('C\'est une réunion de parents : pas d\'absence d\'enfant à annoncer.');
  const prenom = texte(corps.prenom, 40);
  if (!prenom) return erreur('Indiquez le prénom de votre enfant.');
  if (!MOTIFS[corps.motif]) return erreur('Indiquez le motif de l\'absence.');
  const precision = texte(corps.precision, 120);
  if (corps.motif === 'autre' && !precision) return erreur('Précisez le motif de l\'absence.');
  const motif = corps.motif === 'autre' ? precision : MOTIFS[corps.motif] + (precision ? ' : ' + precision : '');
  const id = s.id + ':' + nouvelId();
  const cle = aleatoire(12);
  await env.DB.put('absence:' + g.id + ':' + id, JSON.stringify({ cle }), {
    expiration: finDeSeance(s),
    metadata: { prenom, motif, seance: s.id, le: new Date().toISOString() },
  });
  await oublier(env, 'abs:' + g.id);
  // Jamais le prénom ni le motif dans la notification (écran verrouillé) : on les lit dans l'espace équipe.
  waitUntil(notifierAnimateurs(env, g.id, { titre: 'Absence annoncée · ' + g.nom, corps: 'Séance du ' + new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(s.debut.slice(0, 10) + 'T12:00:00Z')), url: '/equipe' }));
  return json({ ok: true, id, cle });
}
