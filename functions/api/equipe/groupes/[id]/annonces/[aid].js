// DELETE /api/equipe/groupes/:id/annonces/:aid : retire une annonce du fil (et sa pièce jointe).
import { json, erreur, exigeEquipe, peutGererGroupe } from '../../../../../../lib/outils.js';
import { enregistrerGroupe } from '../../../../../../lib/groupes.js';

export async function onRequestDelete({ request, env, params }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  const g = await env.DB.get('groupe:' + params.id, 'json');
  if (!g) return erreur('Groupe introuvable', 404);
  if (!peutGererGroupe(s, g.id)) return erreur('Réservé aux animateurs de ce groupe.', 403);
  const a = (g.annonces || []).find((x) => x.id === params.aid);
  if (!a) return erreur('Annonce introuvable', 404);
  if (a.fichier?.id) await env.DB.delete('fichier:' + a.fichier.id);
  g.annonces = g.annonces.filter((x) => x.id !== params.aid);
  if (g.message === a.texte.slice(0, 300)) g.message = g.annonces[0]?.texte.slice(0, 300) || '';
  g.maj = { par: s.nom, le: new Date().toISOString() };
  await enregistrerGroupe(env, g);
  return json({ ok: true, annonces: g.annonces, version: g.maj.le, message: g.message || '' });
}
