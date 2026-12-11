// /api/equipe/feuille — feuille d'annonces de la semaine (PDF), déposée par le secrétariat ou un prêtre.
// PUT (corps = le PDF, ?titre=…&notifier=1&mode=validation|direct) :
//  - mode « validation » (par défaut) : la feuille attend, en brouillon, qu'un autre membre du secrétariat ou des
//    prêtres la valide (voir /api/equipe/feuille-brouillon) ; ils sont prévenus par notification ;
//  - mode « direct » : remplace aussitôt la feuille en ligne, la précédente disparaît.
// DELETE : retire la feuille en ligne.
import { json, erreur, exigeGestion, texte, nouvelId, verifierKV, lireGestion } from '../../../lib/outils.js';
import { mettreEnLigne, DUREE_BROUILLON } from '../../../lib/feuille.js';
import { notifierPersonne } from '../../../lib/push.js';

const MAX = 5 * 1024 * 1024;

export async function onRequestPut({ request, env, waitUntil }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  if (!(request.headers.get('Content-Type') || '').includes('application/pdf')) return erreur('Les annonces doivent être un fichier PDF.');
  const pdf = await request.arrayBuffer();
  if (!pdf.byteLength) return erreur('Le fichier est vide.');
  if (pdf.byteLength > MAX) return erreur('Le fichier dépasse 5 Mo : enregistrez-le en « taille réduite » et réessayez.');
  if (new TextDecoder().decode(new Uint8Array(pdf.slice(0, 5))) !== '%PDF-') return erreur('Ce fichier n\'est pas un PDF valide.');
  const url = new URL(request.url);
  const titre = texte(url.searchParams.get('titre'), 120) || 'Annonces de la semaine';
  const notifier = url.searchParams.get('notifier') === '1';

  if (url.searchParams.get('mode') === 'direct') {
    const info = { id: nouvelId(), titre, le: new Date().toISOString(), taille: pdf.byteLength, par: s.nom };
    const diffusion = await mettreEnLigne(env, pdf, info, notifier);
    // Une version en attente de validation ne doit plus pouvoir remplacer celle-ci.
    await env.DB.delete('feuille:brouillon');
    await env.DB.delete('feuille:brouillon:pdf');
    return json({ ok: true, feuille: info, diffusion });
  }

  // Brouillon à valider : remplace un brouillon précédent éventuel.
  const brouillon = { id: nouvelId(), titre, le: new Date().toISOString(), taille: pdf.byteLength, par: s.nom, parEmail: s.email, notifier, statut: 'a_valider' };
  await env.DB.put('feuille:brouillon:pdf', pdf, { expirationTtl: DUREE_BROUILLON });
  await env.DB.put('feuille:brouillon', JSON.stringify(brouillon), { expirationTtl: DUREE_BROUILLON });
  // Les autres membres du secrétariat et des prêtres sont prévenus (sans contenu : écran verrouillé).
  const autres = (await lireGestion(env)).filter((e) => e !== String(s.email).toLowerCase());
  const envoi = Promise.all(autres.map((e) => notifierPersonne(env, e, { titre: 'Annonces à valider', corps: titre, url: '/equipe' }).catch(() => null)));
  if (waitUntil) waitUntil(envoi); else await envoi;
  return json({ ok: true, brouillon: { ...brouillon, parEmail: undefined } });
}

export async function onRequestDelete({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  await env.DB.delete('feuille:pdf');
  await env.DB.delete('feuille:info');
  return json({ ok: true });
}
