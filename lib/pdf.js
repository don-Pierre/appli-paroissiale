// Petit générateur de PDF (A4) sans bibliothèque : texte, bandeaux, filets, couleurs.
// Polices standard du PDF : Helvetica (titres, mentions) et Times (texte courant). Elles couvrent l'alphabet latin
// (français, portugais, anglais) ; un caractère d'une autre écriture (tamoul…) ne peut pas s'y afficher : il est
// remplacé par « ? » et l'appelant peut le signaler.

export const A4 = { largeur: 595.28, hauteur: 841.89 };
const POLICES = { F1: 'Helvetica', F2: 'Helvetica-Bold', F3: 'Times-Italic', F4: 'Times-Roman', F5: 'Helvetica-Oblique' };
// Chasse moyenne approximative (en part de la taille) pour couper les lignes et aligner à droite.
const CHASSE = { F1: 0.52, F2: 0.56, F3: 0.43, F4: 0.45, F5: 0.52 };

const SPECIAUX = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, 'Œ': 0x8c, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, 'œ': 0x9c, 'Ÿ': 0x9f };

// Texte → octets WinAnsi (une chaîne d'octets) ; « horsAlphabet » dit si un caractère a été remplacé.
export function versWinAnsi(texte) {
  let sortie = '', horsAlphabet = false;
  for (const c of String(texte).normalize('NFC')) {
    const code = c.codePointAt(0);
    if (SPECIAUX[c]) sortie += String.fromCharCode(SPECIAUX[c]);
    else if (code === 0x09 || code === 0x0a) sortie += ' ';
    else if ((code >= 0x20 && code < 0x7f) || (code >= 0xa0 && code <= 0xff)) sortie += c;
    else { sortie += '?'; horsAlphabet = true; }
  }
  return { texte: sortie, horsAlphabet };
}
const echapper = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
const rgb = ([r, g, b]) => `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)}`;

export const largeurTexte = (texte, taille, police = 'F1', espacement = 0) => String(texte).length * (taille * CHASSE[police] + espacement);

// Coupe un texte en lignes qui tiennent dans « largeur » points.
export function couper(texte, largeur, taille, police = 'F4') {
  const max = Math.max(10, Math.floor(largeur / (taille * CHASSE[police])));
  const lignes = [];
  for (const para of String(texte).split(/\n+/)) {
    let ligne = '';
    for (const mot of para.split(/\s+/).filter(Boolean)) {
      if (!ligne) ligne = mot;
      else if ((ligne + ' ' + mot).length <= max) ligne += ' ' + mot;
      else { lignes.push(ligne); ligne = mot; }
      while (ligne.length > max) { lignes.push(ligne.slice(0, max)); ligne = ligne.slice(max); }
    }
    if (ligne) lignes.push(ligne);
  }
  return lignes.length ? lignes : [''];
}

// Une page = une liste d'opérations dessinées dans l'ordre.
export class Page {
  constructor() { this.ops = []; }
  texte(x, y, texte, { taille = 11, police = 'F1', couleur = [42, 23, 18], espacement = 0, aDroite = false } = {}) {
    const t = versWinAnsi(texte).texte;
    const px = aDroite ? x - largeurTexte(t, taille, police, espacement) : x;
    this.ops.push(`BT ${rgb(couleur)} rg /${police} ${taille} Tf ${espacement.toFixed(2)} Tc ${px.toFixed(1)} ${y.toFixed(1)} Td (${echapper(t)}) Tj ET`);
    return this;
  }
  rect(x, y, l, h, couleur) { this.ops.push(`${rgb(couleur)} rg ${x.toFixed(1)} ${y.toFixed(1)} ${l.toFixed(1)} ${h.toFixed(1)} re f`); return this; }
  trait(x1, y1, x2, y2, couleur, epaisseur = 0.6) { this.ops.push(`${rgb(couleur)} RG ${epaisseur} w ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S`); return this; }
}

export function fabriquerPdf(pages, { titre = 'Document' } = {}) {
  const objets = [];
  const n = pages.length;
  const nbPolices = Object.keys(POLICES).length;
  objets[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  const premierePage = 3 + nbPolices;
  objets[2] = `<< /Type /Pages /Kids [${pages.map((_, i) => `${premierePage + 2 * i} 0 R`).join(' ')}] /Count ${n} >>`;
  const refsPolices = Object.entries(POLICES).map(([nom, base], i) => { objets[3 + i] = `<< /Type /Font /Subtype /Type1 /BaseFont /${base} /Encoding /WinAnsiEncoding >>`; return `/${nom} ${3 + i} 0 R`; }).join(' ');
  pages.forEach((page, i) => {
    const flux = page.ops.join('\n') + '\n';
    objets[premierePage + 2 * i] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.largeur} ${A4.hauteur}] /Resources << /Font << ${refsPolices} >> >> /Contents ${premierePage + 2 * i + 1} 0 R >>`;
    objets[premierePage + 2 * i + 1] = `<< /Length ${flux.length} >>\nstream\n${flux}endstream`;
  });
  let pdf = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const positions = [];
  for (let k = 1; k < objets.length; k++) { positions[k] = pdf.length; pdf += `${k} 0 obj\n${objets[k]}\nendobj\n`; }
  const xref = pdf.length;
  pdf += `xref\n0 ${objets.length}\n0000000000 65535 f \n` + positions.slice(1).map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('');
  pdf += `trailer\n<< /Size ${objets.length} /Root 1 0 R /Info << /Title (${echapper(versWinAnsi(titre).texte)}) /Producer (Appli paroissiale) >> >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(pdf, (c) => c.charCodeAt(0) & 0xff);
}
