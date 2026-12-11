// Réglages de la paroisse modifiables depuis l'espace équipe (secrétariat et prêtres).
// Vides à l'installation : le secrétariat les remplit dans Réglages › Horaires.
export const REGLAGES_DEFAUT = {
  confessions: '',
  messesSM: '',
  messesSG: '',
  messesAutres: '',
  confessionsLieux: '',
  accueil: '',
};

export async function lireReglages(env) {
  const r = env.DB ? await env.DB.get('reglages', 'json') : null;
  const t = { ...REGLAGES_DEFAUT, ...(r || {}) };
  // Un texte par église (clé = identifiant de l'église, Réglages › Églises) ; « sm » et « sg » reprennent les anciens champs.
  t.messesEglises = { sm: t.messesSM, sg: t.messesSG, ...(r?.messesEglises || {}) };
  return t;
}
