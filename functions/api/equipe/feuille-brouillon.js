// /api/equipe/feuille-brouillon — circuit de validation de la feuille du dimanche (secrétariat et prêtres).
// GET : le brouillon en attente (ou null) ; GET ?pdf=1 : son PDF.
// POST { action: 'valider' } : met la feuille en ligne (notification à la paroisse si elle avait été demandée),
//   prévient la personne qui l'a déposée. Réservé à un autre membre que celle-ci.
// POST { action: 'corriger', commentaire } : renvoie la feuille à la personne qui l'a déposée, avec un commentaire.
// DELETE : abandonne le brouillon.
import { json, erreur, exigeGestion, lireJSON, texte, nouvelId } from '../../../lib/outils.js';
import { notifierPersonne } from '../../../lib/push.js';
import { mettreEnLigne, DUREE_BROUILLON } from '../../../lib/feuille.js';

const vue = (b, s) => b ? { id: b.id, titre: b.titre, le: b.le, par: b.par, notifier: !!b.notifier, statut: b.statut, commentaire: b.commentaire || '', corrigePar: b.corrigePar || '', corrigeLe: b.corrigeLe || '',
  deMoi: b.parEmail === String(s.email).toLowerCase() } : null;

export async function onRequestGet({ request, env }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  if (new URL(request.url).searchParams.get('pdf') === '1') {
    const pdf = await env.DB.get('feuille:brouillon:pdf', 'arrayBuffer');
    if (!pdf) return erreur('Pas d\'annonces en attente.', 404);
    return new Response(pdf, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="feuille-a-valider.pdf"', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
  }
  return json({ brouillon: vue(await env.DB.get('feuille:brouillon', 'json'), s) });
}

export async function onRequestPost({ request, env, waitUntil }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  const corps = await lireJSON(request).catch(() => null);
  if (!corps) return erreur('Requête invalide');
  const b = await env.DB.get('feuille:brouillon', 'json');
  if (!b) return erreur('Pas d\'annonces en attente de validation : elles ont peut-être déjà été validées.', 404);
  if (corps.id && corps.id !== b.id) return erreur('Une nouvelle version des annonces a été déposée entre-temps : rechargez la page.', 409);
  const moi = String(s.email).toLowerCase();
  const plusTard = (p) => (waitUntil ? waitUntil(p) : p);

  if (corps.action === 'valider') {
    if (b.parEmail === moi) return erreur('Les annonces doivent être validées par une autre personne que celle qui les a déposées. Pour la publier vous-même, choisissez « Publier directement ».', 403);
    const pdf = await env.DB.get('feuille:brouillon:pdf', 'arrayBuffer');
    if (!pdf) return erreur('Le PDF des annonces a expiré : il faut le déposer à nouveau.', 410);
    const info = { id: nouvelId(), titre: b.titre, le: new Date().toISOString(), taille: pdf.byteLength, par: b.par, validePar: s.nom };
    const diffusion = await mettreEnLigne(env, pdf, info, b.notifier);
    await env.DB.delete('feuille:brouillon');
    await env.DB.delete('feuille:brouillon:pdf');
    plusTard(notifierPersonne(env, b.parEmail, { titre: 'Annonces validées', corps: b.titre + ' est en ligne', url: '/equipe' }).catch(() => null));
    return json({ ok: true, feuille: info, diffusion });
  }

  if (corps.action === 'corriger') {
    const commentaire = texte(corps.commentaire, 1000);
    if (!commentaire) return erreur('Écrivez ce qu\'il faut corriger.');
    const maj = { ...b, statut: 'a_corriger', commentaire, corrigePar: s.nom, corrigeLe: new Date().toISOString() };
    await env.DB.put('feuille:brouillon', JSON.stringify(maj), { expirationTtl: DUREE_BROUILLON });
    if (b.parEmail !== moi) plusTard(notifierPersonne(env, b.parEmail, { titre: 'Annonces à corriger', corps: 'Voir le commentaire dans l\'espace équipe', url: '/equipe' }).catch(() => null));
    return json({ ok: true, brouillon: vue(maj, s) });
  }
  return erreur('Action inconnue');
}

export async function onRequestDelete({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  await env.DB.delete('feuille:brouillon');
  await env.DB.delete('feuille:brouillon:pdf');
  return json({ ok: true });
}
