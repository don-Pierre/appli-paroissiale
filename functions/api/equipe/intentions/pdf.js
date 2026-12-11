// GET /api/equipe/intentions/pdf?semaine=AAAA-MM-JJ (le lundi) : le PDF des intentions confiées cette semaine-là,
// regroupées par jour, aux couleurs de la paroisse (secrétariat et prêtres).
import { erreur, exigeDemandes } from '../../../../lib/outils.js';
import { listerIntentions, plusJours, jourParisDe } from '../../../../lib/intentions.js';
import { fabriquerPdf, couper, versWinAnsi, largeurTexte, Page, A4 } from '../../../../lib/pdf.js';
import { lireParoisse } from '../../../../lib/paroisse.js';

const BRIQUE = [159, 32, 19], BRIQUE_FONCE = [110, 21, 11], SOLEIL = [252, 201, 92], ENCRE = [42, 23, 18], GRIS = [110, 96, 90], FILET = [226, 214, 200], CREME = [255, 246, 226];
const M = 62;                       // marges gauche et droite
const LARGEUR = A4.largeur - 2 * M; // colonne de texte
const BAS = 78;                     // au-dessous : pied de page

const fJour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const fAnnee = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const jour = (j) => fJour.format(new Date(j + 'T12:00:00Z'));

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeDemandes(request, env);
  if (err) return err;
  const lundi = new URL(request.url).searchParams.get('semaine') || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lundi)) return erreur('Semaine invalide');
  const dimanche = plusJours(lundi, 6);
  const ids = (await listerIntentions(env)).filter((i) => i.lundi === lundi);
  const intentions = (await Promise.all(ids.map((i) => env.DB.get('demande:' + i.id, 'json')))).filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date));

  const periode = `Du ${jour(lundi)} au ${jour(dimanche)} ${dimanche.slice(0, 4)}`;
  const nomParoisse = (await lireParoisse(env)).nom || 'Paroisse';
  const pages = [];
  let page, y;
  const nouvellePage = () => {
    page = new Page();
    pages.push(page);
    if (pages.length === 1) {
      // En-tête de la première page : bandeau brique, liseré soleil.
      page.rect(0, A4.hauteur - 150, A4.largeur, 150, BRIQUE);
      page.rect(0, A4.hauteur - 156, A4.largeur, 6, SOLEIL);
      page.texte(M, A4.hauteur - 54, nomParoisse.toLocaleUpperCase('fr-FR'), { taille: 9, police: 'F2', couleur: SOLEIL, espacement: 1.6 });
      page.texte(M, A4.hauteur - 92, 'Intentions de prière', { taille: 30, police: 'F2', couleur: [255, 250, 242] });
      page.texte(M, A4.hauteur - 122, periode, { taille: 12, police: 'F1', couleur: [248, 222, 214] });
      y = A4.hauteur - 196;
      const nb = intentions.length;
      page.texte(M, y, nb ? `${nb} intention${nb > 1 ? 's' : ''} confiée${nb > 1 ? 's' : ''} à la prière de la communauté par l’appli paroissiale.` : 'Aucune intention confiée cette semaine.', { taille: 10.5, police: 'F5', couleur: GRIS });
      y -= 30;
    } else {
      // Pages suivantes : rappel discret du titre.
      page.texte(M, A4.hauteur - 48, 'Intentions de prière', { taille: 10, police: 'F2', couleur: BRIQUE });
      page.texte(A4.largeur - M, A4.hauteur - 48, periode, { taille: 9, police: 'F1', couleur: GRIS, aDroite: true });
      page.trait(M, A4.hauteur - 58, A4.largeur - M, A4.hauteur - 58, FILET);
      y = A4.hauteur - 92;
    }
  };
  const place = (hauteur) => { if (y - hauteur < BAS) nouvellePage(); };
  nouvellePage();

  let autresEcritures = 0, jourCourant = '', numero = 0;
  for (const d of intentions) {
    const j = jourParisDe(d.date);
    // Une intention dans une autre écriture (tamoul…) ne peut pas s'imprimer avec les polices du PDF :
    // mention claire à la place ; quelques signes isolés (émoticône…) sont simplement retirés.
    const brut = (d.champs?.intention || '').trim();
    const nbHors = [...brut].filter((c) => versWinAnsi(c).horsAlphabet).length;
    const illisible = nbHors > [...brut].length * 0.3;
    if (illisible) autresEcritures++;
    const texte = illisible ? '' : [...brut].filter((c) => !versWinAnsi(c).horsAlphabet).join('').replace(/\s+/g, ' ').trim();
    const lignes = illisible ? ['Intention écrite dans une autre langue (tamoul…) : texte complet dans l’espace équipe.'] : couper(texte, LARGEUR - 30, 13, 'F3');
    const hauteurIntention = lignes.length * 17 + (d.champs?.prenom ? 14 : 0) + 14;
    // Titre du jour (gardé avec la première intention du jour).
    if (j !== jourCourant) {
      place(34 + hauteurIntention);
      jourCourant = j;
      y -= 8;
      page.texte(M, y, jour(j).toUpperCase(), { taille: 9, police: 'F2', couleur: BRIQUE, espacement: 1.4 });
      page.trait(M, y - 7, A4.largeur - M, y - 7, FILET);
      y -= 28;
    } else place(hauteurIntention);
    numero++;
    // Pastille du numéro, puis le texte en Times italique.
    page.rect(M, y - 4, 20, 16, CREME);
    page.texte(M + 10 - largeurTexte(String(numero), 8.5, 'F2') / 2, y, String(numero), { taille: 8.5, police: 'F2', couleur: BRIQUE_FONCE });
    lignes.forEach((l, k) => page.texte(M + 30, y - k * 17, l, illisible ? { taille: 10.5, police: 'F5', couleur: GRIS } : { taille: 13, police: 'F3', couleur: ENCRE }));
    y -= (lignes.length - 1) * 17;
    if (d.champs?.prenom) { y -= 15; page.texte(M + 30, y, '— ' + d.champs.prenom, { taille: 9.5, police: 'F1', couleur: GRIS }); }
    y -= 24;
  }
  // Pied de page sur chaque page.
  const piedNom = nomParoisse;
  pages.forEach((p, i) => {
    p.trait(M, 52, A4.largeur - M, 52, FILET);
    p.texte(M, 38, piedNom + ' · ' + new URL(request.url).host, { taille: 8, police: 'F1', couleur: GRIS });
    p.texte(A4.largeur - M, 38, `${i + 1} / ${pages.length}`, { taille: 8, police: 'F2', couleur: GRIS, aDroite: true });
  });
  const pdf = fabriquerPdf(pages, { titre: `Intentions de prière · semaine du ${fAnnee.format(new Date(lundi + 'T12:00:00Z'))}` });
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="intentions-de-priere-semaine-du-${lundi}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
