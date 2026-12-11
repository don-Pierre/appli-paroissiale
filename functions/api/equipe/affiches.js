// /api/equipe/affiches — affiches temporaires de l'accueil (secrétariat et prêtres).
// GET : les affiches en cours ; PUT (corps = le fichier, ?titre=…&jusqua=AAAA-MM-JJ&nom=…&notifier=1) : en ajoute une ;
// DELETE ?id=… : la retire aussitôt.
import { json, erreur, exigeGestion, texte, nouvelId, verifierKV } from '../../../lib/outils.js';
import { creerDiffusion } from '../../../lib/diffusion.js';
import { n, variantes } from '../../../lib/langues-notifs.js';
import { TYPES, MAX_TAILLE, MAX_AFFICHES, MAX_JOURS, jourParis, expirationDe, lireAffiches, ecrireAffiches } from '../../../lib/affiches.js';

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  return json({ affiches: await lireAffiches(env) });
}

export async function onRequestPut({ request, env }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  const url = new URL(request.url);
  const brut = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  const type = brut === 'image/jpg' || brut === 'image/pjpeg' ? 'image/jpeg' : brut;
  if (!TYPES.includes(type)) return erreur('L\'affiche doit être un PDF ou une image (JPG, JPEG, PNG, WebP). Une photo d\'un autre format est convertie par l\'espace équipe : rechargez la page.');
  const titre = texte(url.searchParams.get('titre'), 100);
  if (!titre) return erreur('Donnez un titre à l\'affiche.');
  const jusqua = url.searchParams.get('jusqua') || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jusqua) || jusqua < jourParis(0)) return erreur('La date de fin doit être aujourd\'hui ou plus tard.');
  if (jusqua > jourParis(MAX_JOURS)) return erreur('Une affiche reste en ligne trois mois au plus.');
  const liste = await lireAffiches(env);
  if (liste.length >= MAX_AFFICHES) return erreur(`Il y a déjà ${MAX_AFFICHES} affiches en ligne : retirez-en une d'abord.`);
  const fichier = await request.arrayBuffer();
  if (!fichier.byteLength) return erreur('Le fichier est vide.');
  if (fichier.byteLength > MAX_TAILLE) return erreur('Le fichier dépasse 5 Mo : enregistrez-le en taille réduite et réessayez.');
  const debut = new Uint8Array(fichier.slice(0, 12));
  const sig = String.fromCharCode(...debut);
  const valide = type === 'application/pdf' ? sig.startsWith('%PDF-')
    : type === 'image/png' ? debut[0] === 0x89 && sig.slice(1, 4) === 'PNG'
    : type === 'image/jpeg' ? debut[0] === 0xff && debut[1] === 0xd8
    : sig.startsWith('RIFF') && sig.slice(8, 12) === 'WEBP';
  if (!valide) return erreur('Ce fichier n\'est pas une image ou un PDF valide.');
  const nom = texte(url.searchParams.get('nom'), 100) || 'affiche';
  const a = { id: nouvelId(), titre, jusqua, type, nom, le: new Date().toISOString(), par: s.nom };
  await env.DB.put('affiche:' + a.id, fichier, { expiration: expirationDe(jusqua), metadata: { type, nom } });
  await ecrireAffiches(env, [a, ...liste]);
  const diffusion = url.searchParams.get('notifier') === '1'
    ? await creerDiffusion(env, (m) => m.annonces === true, { titre, corps: 'Nouvelle affiche de la paroisse', url: '/#/', lang: variantes((l) => ({ corps: n('affiche', l) })) })
    : null;
  return json({ ok: true, affiche: a, diffusion });
}

export async function onRequestDelete({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^[0-9a-f]{12}$/.test(id)) return erreur('Affiche introuvable', 404);
  await env.DB.delete('affiche:' + id);
  await ecrireAffiches(env, (await lireAffiches(env)).filter((a) => a.id !== id));
  return json({ ok: true });
}
