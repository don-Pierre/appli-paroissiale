// PUT /api/equipe/fichiers?groupe=…&nom=… : un animateur dépose une image ou un PDF à joindre à une annonce.
// 5 Mo au plus ; effacé automatiquement au bout de 3 mois. Jamais de photos d'enfants (rappelé dans l'espace équipe).
import { json, erreur, exigeEquipe, peutGererGroupe, texte, nouvelId, verifierKV } from '../../../lib/outils.js';

const MAX = 5 * 1024 * 1024;
// Types acceptés, reconnus par les premiers octets du fichier (pas par son nom).
const SIGNATURES = [
  ['application/pdf', [0x25, 0x50, 0x44, 0x46, 0x2d]],
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/png', [0x89, 0x50, 0x4e, 0x47]],
  ['image/webp', [0x52, 0x49, 0x46, 0x46]],
];

export async function onRequestPut({ request, env }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  const url = new URL(request.url);
  const groupe = url.searchParams.get('groupe') || '';
  if (!/^[0-9a-f]{12}$/.test(groupe) || !peutGererGroupe(s, groupe)) return erreur('Réservé aux animateurs de ce groupe.', 403);
  const donnees = new Uint8Array(await request.arrayBuffer());
  if (!donnees.length) return erreur('Le fichier est vide.');
  if (donnees.length > MAX) return erreur('Le fichier dépasse 5 Mo.');
  let type = SIGNATURES.find(([, sig]) => sig.every((o, i) => donnees[i] === o))?.[0];
  if (type === 'image/webp' && new TextDecoder().decode(donnees.slice(8, 12)) !== 'WEBP') type = undefined; // RIFF mais pas une image
  if (!type) return erreur('Seuls les PDF et les images (JPEG, PNG, WebP) sont acceptés.');
  const id = nouvelId() + nouvelId();
  const nom = (texte(url.searchParams.get('nom'), 80) || 'piece-jointe').replace(/[^\p{L}\p{N} ._()-]/gu, '_');
  await env.DB.put('fichier:' + id, donnees, { expirationTtl: 90 * 86400, metadata: { type, nom, taille: donnees.length, groupe } });
  return json({ fichier: { id, nom, type, taille: donnees.length } });
}
