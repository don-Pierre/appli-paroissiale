// La paroisse telle que l'espace équipe la règle (Réglages), sans toucher au code — étape 2 de INVENTAIRE-MODELE.md.
// Une seule clé KV « paroisse ». Pour l'instant : les prêtres et diacres (décision de Pierre, 4 déc. 2026).
//  - clerge : [{ nom: 'don Jean Martin', fonction: 'cure' | 'vicaire' | 'pretre' | 'diacre', email: '' }], au moins un ;
//    l'adresse (celle de son compte Enoria) permet d'être prêtre référent d'un groupe ; l'affectation à un groupe
//    se lit dans le groupe lui-même (g.referent), jamais en double ici.
export const FONCTIONS = { cure: 'Curé', vicaire: 'Vicaire', pretre: 'Prêtre', diacre: 'Diacre' };

// Identité (étape 2) : nom complet, nom court (titres, notifications), ville (« Bienvenue à … »), commune (itinéraires),
// diocèse (« Association diocésaine de … »), e-mail, couleur principale, académie (vacances scolaires).
export const IDENTITE = ['nom', 'nomCourt', 'ville', 'commune', 'diocese', 'email', 'couleur', 'academie'];
export const ACADEMIES = ['Aix-Marseille', 'Amiens', 'Besançon', 'Bordeaux', 'Caen', 'Clermont-Ferrand', 'Corse', 'Créteil', 'Dijon', 'Grenoble', 'Guadeloupe', 'Guyane', 'Lille', 'Limoges', 'Lyon', 'Martinique', 'Mayotte', 'Montpellier', 'Nancy-Metz', 'Nantes', 'Nice', 'Normandie', 'Orléans-Tours', 'Paris', 'Poitiers', 'Reims', 'Rennes', 'Réunion', 'Rouen', 'Strasbourg', 'Toulouse', 'Versailles'];
// Églises : [{ id, nom: 'Saint-Martin', adresse, couleur: 'principale' | 'liturgique' | 'or' | 'gris' | 'bleu' | 'vert', traductions: { en, pt, ta } }].
// Un groupe est rangé sous une église si son nom finit par « — <nom de l'église> ».
export const COULEURS_EGLISE = ['principale', 'liturgique', 'or', 'gris', 'bleu', 'vert'];
// Salles : [{ id, nom, eglise (identifiant d'église ou ''), agenda (identifiant d'agenda Google, jamais public), agendaNom, traductions }].
export const PAROISSE_DEFAUT = { nom: '', nomCourt: '', ville: '', commune: '', diocese: '', email: '', couleur: '', academie: '', clerge: [], eglises: [], salles: [] };
export const nomCourt = (p) => p.nomCourt || p.nom || 'Paroisse';
// Ce que l'appli des paroissiens reçoit (/api/contenus) : l'identité, jamais les adresses du clergé.
export const identitePublique = (p) => ({ ...Object.fromEntries(IDENTITE.filter((k) => k !== 'academie').map((k) => [k, p[k] || ''])), manifeste: !!p.manifeste, eglises: p.eglises || [],
  salles: (p.salles || []).map(({ id, nom, eglise, agendaNom, traductions }) => ({ id, nom, eglise, agendaNom, traductions })) });

export async function lireParoisse(env) {
  const p = env.DB ? await env.DB.get('paroisse', 'json') : null;
  return { ...PAROISSE_DEFAUT, ...(p || {}), clerge: Array.isArray(p?.clerge) ? p.clerge : [], eglises: Array.isArray(p?.eglises) ? p.eglises : [], salles: Array.isArray(p?.salles) ? p.salles : [] };
}

// Adresses du clergé : un prêtre ou un diacre de la liste peut être référent d'un groupe (droits sur ce groupe seulement).
export async function emailsClerge(env) {
  return (await lireParoisse(env)).clerge.map((c) => c.email).filter(Boolean);
}

// Groupe des lycéens (fiche Baptême d'un lycéen) : d'après son nom (« Tim », « lycéens »).
export const estGroupeLycee = (g) => (g.type || 'groupe') === 'groupe' && /lyc[ée]en|\btim\b/i.test(g.nom || '');

// Noms montrés dans les fiches des sacrements : le curé, et le prêtre référent du groupe des lycéens.
export function pretresDesFiches(p, groupes) {
  const cure = p.clerge.find((c) => c.fonction === 'cure');
  const lycee = groupes.find((g) => estGroupeLycee(g) && g.referent);
  const pretreLycee = lycee && p.clerge.find((c) => c.email && c.email === lycee.referent);
  return { cure: cure ? cure.nom : '', lycee: pretreLycee ? pretreLycee.nom : '' };
}
