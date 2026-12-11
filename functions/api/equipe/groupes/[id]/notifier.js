// POST /api/equipe/groupes/:id/notifier : un animateur publie une annonce pour les familles du groupe
// { texte, fichier? } — elle s'ajoute au fil du groupe (le plus récent en haut) et part en notification.
import { json, erreur, exigeEquipe, peutGererGroupe, lireJSON, texte } from '../../../../../lib/outils.js';
import { creerDiffusion } from '../../../../../lib/diffusion.js';
import { enregistrerGroupe, nettoyerAnnonces } from '../../../../../lib/groupes.js';

export async function onRequestPost({ request, env, params }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Identifiant invalide');
  const g = await env.DB.get('groupe:' + params.id, 'json');
  if (!g) return erreur('Groupe introuvable', 404);
  if (!peutGererGroupe(s, g.id)) return erreur('Seuls les animateurs de ce groupe peuvent lui envoyer des annonces.', 403);
  let corps;
  try { corps = await lireJSON(request); } catch (e) { return erreur(e.message); }
  const message = texte(corps.texte, 500);
  if (!message) return erreur('Le message est vide.');

  // Pièce jointe : seulement un fichier déposé juste avant pour ce même groupe (voir /api/equipe/fichiers).
  let fichier = null;
  if (corps.fichier) {
    const f = await env.DB.getWithMetadata('fichier:' + String(corps.fichier).replace(/[^0-9a-f]/g, ''), 'stream');
    if (!f.value || f.metadata?.groupe !== g.id) return erreur('Pièce jointe introuvable : déposez-la à nouveau.');
    f.value.cancel?.();
    fichier = { id: String(corps.fichier), nom: f.metadata.nom, type: f.metadata.type, taille: f.metadata.taille };
  }

  const annonce = { id: crypto.randomUUID().replace(/-/g, '').slice(0, 12), texte: message, le: new Date().toISOString(), par: s.nom, fichier };
  g.annonces = nettoyerAnnonces([annonce, ...(g.annonces || [])]);
  g.message = message.slice(0, 300); // le dernier message reste aussi affiché « À noter » sur l'accueil des familles
  g.maj = { par: s.nom, le: annonce.le };
  await enregistrerGroupe(env, g);

  // L'envoi lui-même se fait par lots depuis la page de l'espace équipe (voir lib/diffusion.js).
  const diffusion = await creerDiffusion(env, (m) => (m.groupes || []).includes(g.id), { titre: g.nom, corps: message.slice(0, 180), url: '/#/groupe/' + g.id });
  return json({ ok: true, diffusion, message: g.message, version: g.maj.le, annonces: g.annonces });
}
