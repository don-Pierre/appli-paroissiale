// Contenus que le secrétariat modifie sans toucher au code (espace équipe › Réglages) :
// ouverture des inscriptions au caté et à l'aumônerie, liens Enoria, message hors période,
// et une « information du moment » en haut de chaque fiche de sacrement.
export const FICHES = ['bapteme', 'communion', 'confirmation', 'mariage', 'reconciliation', 'malades', 'acte'];
export const LIENS_INSCRIPTION = ['cate', 'college', 'lycee'];
// Réglés dans l'espace équipe (4 déc. 2026) : casuel de chaque sacrement (vide = rien d'affiché), dates de l'année,
// liens des formulaires de la paroisse (vide = lien d'installation, public/config.js).
export const CASUELS = ['bapteme', 'communion', 'confirmation', 'mariage'];
export const DATES_ANNEE = ['baptemeCate', 'catechumenat', 'reunionParents', 'dossier', 'communion'];
export const LIENS_PAROISSE = ['don', 'messe', 'bapteme', 'mariage', 'sacrementAdulte', 'monFoyer', 'acteBapteme', 'whatsappConfirmation', 'whatsappCatechumenat'];
export const montantValide = (v) => /^\d{1,5}([,.]\d{1,2})?$/.test(v);
// Liens acceptés : Enoria pour les formulaires, une invitation WhatsApp pour les groupes, tout lien https pour l'acte de baptême.
export function lienParoisseValide(cle, u) {
  if (!u) return true;
  if (cle.startsWith('whatsapp')) return /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+$/.test(u);
  if (cle === 'acteBapteme') return /^https:\/\/[^\s]+$/.test(u);
  return /^https:\/\/([a-z0-9-]+\.)?enoria\.(app|link)\//i.test(u);
}

export const CONTENUS_DEFAUT = {
  inscriptions: { mode: 'auto', fin: '', liens: { cate: '', college: '', lycee: '' }, message: '' },
  infos: {},
  // Vacances scolaires : réglées automatiquement (lib/vacances.js) ; ici seulement les périodes saisies ou corrigées
  // [{ nom, du, au, remplace? }] et les périodes officielles retirées (clés).
  vacances: [],
  vacancesRetirees: [],
  pretres: { cure: '', lycee: '' },
  casuel: {},
  dates: {},
  salle: { offrande: '', debut: 9, fin: 21 },
  liens: {},
  offrandeMesse: '', // offrande indiquée sous le bouton « Demander une messe » (formulaire Enoria) ; ce n'est pas un casuel
};

export async function lireContenus(env) {
  const c = env.DB ? await env.DB.get('contenus', 'json') : null;
  return {
    inscriptions: { ...CONTENUS_DEFAUT.inscriptions, ...(c?.inscriptions || {}), liens: { ...CONTENUS_DEFAUT.inscriptions.liens, ...(c?.inscriptions?.liens || {}) } },
    infos: { ...(c?.infos || {}) },
    vacances: Array.isArray(c?.vacances) ? c.vacances : [],
    vacancesRetirees: Array.isArray(c?.vacancesRetirees) ? c.vacancesRetirees : [],
    pretres: { ...CONTENUS_DEFAUT.pretres, ...(c?.pretres || {}) },
    casuel: Object.fromEntries(Object.entries(c?.casuel || {}).filter(([k]) => CASUELS.includes(k))),
    dates: { ...(c?.dates || {}) },
    salle: { ...CONTENUS_DEFAUT.salle, ...(c?.salle || {}) },
    liens: { ...(c?.liens || {}) },
    offrandeMesse: c?.offrandeMesse ?? c?.casuel?.messe ?? '',
    maj: c?.maj || null,
  };
}

// Ouvertes ou non, aujourd'hui (heure de Paris) : « auto » = de juin à octobre ; « ouvert » jusqu'à la date de fin si elle existe.
export function inscriptionsOuvertes(ins, aujourdhui) {
  if (ins.mode === 'ferme') return false;
  if (ins.mode === 'ouvert') return !ins.fin || aujourdhui <= ins.fin;
  const m = Number(aujourdhui.slice(5, 7));
  return m >= 6 && m <= 10;
}
