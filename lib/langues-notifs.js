// Notifications envoyées par l'appli dans la langue du téléphone (fr, en, pt, ta) — audit du 3 déc. 2026.
// La langue de chaque téléphone est gardée dans les métadonnées de son abonnement (champ `l`).
// Seules les parties fixes et les dates sont traduites : un message écrit par l'équipe reste tel quel.
const LOC = { fr: 'fr-FR', en: 'en-GB', pt: 'pt-PT', ta: 'ta-IN' };
export const AUTRES = ['en', 'pt', 'ta'];

export function jourL(l, iso) {
  const [a, m, j] = iso.slice(0, 10).split('-').map(Number);
  try { return new Intl.DateTimeFormat(LOC[l] || 'fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(a, m - 1, j, 12))); }
  catch { return iso.slice(0, 10); }
}
export const heureL = (l, s) => (l === 'fr' ? s.slice(11, 16).replace(':', 'h').replace(/h00$/, 'h') : s.slice(11, 16));

export const N = {
  annulee: { fr: (d) => `La rencontre du ${d} est annulée.`, en: (d) => `The meeting on ${d} is cancelled.`, pt: (d) => `O encontro de ${d} foi cancelado.`, ta: (d) => `${d} அன்று நடைபெறவிருந்த சந்திப்பு ரத்து செய்யப்பட்டது.` },
  retablie: { fr: (d) => `La rencontre du ${d} est rétablie : elle a bien lieu.`, en: (d) => `The meeting on ${d} is back on: it will take place.`, pt: (d) => `O encontro de ${d} foi restabelecido: vai realizar-se.`, ta: (d) => `${d} அன்று சந்திப்பு மீண்டும் நடைபெறும்.` },
  maintenue: { fr: (d) => `La rencontre du ${d} est maintenue.`, en: (d) => `The meeting on ${d} will take place.`, pt: (d) => `O encontro de ${d} mantém-se.`, ta: (d) => `${d} அன்று சந்திப்பு நடைபெறும்.` },
  reunion: { fr: 'Réunion de parents', en: "Parents' meeting", pt: 'Reunião de pais', ta: 'பெற்றோர் கூட்டம்' },
  rappel: { fr: 'Rappel', en: 'Reminder', pt: 'Lembrete', ta: 'நினைவூட்டல்' },
  affiche: { fr: 'Nouvelle affiche de la paroisse', en: 'New poster from the parish', pt: 'Novo cartaz da paróquia', ta: 'பங்கின் புதிய அறிவிப்புப் படம்' },
  sondage: { fr: 'Sondage de la paroisse', en: 'Parish poll', pt: 'Sondagem da paróquia', ta: 'பங்கின் கருத்துக் கணிப்பு' },
  feuille: { fr: 'Annonces de la semaine', en: 'Weekly notices', pt: 'Avisos da semana', ta: 'இந்த வார அறிவிப்புகள்' },
  appel: { fr: 'Appel de la paroisse', en: 'Appeal from the parish', pt: 'Apelo da paróquia', ta: 'பங்கின் அழைப்பு' },
  poste: { fr: 'Service à pourvoir', en: 'Volunteer role available', pt: 'Serviço a preencher', ta: 'நிரப்ப வேண்டிய பணி' },
  coupDeMain: { fr: 'Coup de main demandé', en: 'Help needed', pt: 'Pedido de ajuda', ta: 'உதவி தேவை' },
  animRepondu: { fr: 'Les animateurs vous ont répondu.', en: 'The leaders have replied to you.', pt: 'Os animadores responderam-lhe.', ta: 'பொறுப்பாளர்கள் உங்களுக்குப் பதிலளித்துள்ளனர்.' },
  refRepondu: { fr: 'Le prêtre référent vous a répondu.', en: 'The priest in charge has replied to you.', pt: 'O padre responsável respondeu-lhe.', ta: 'பொறுப்புக் குரு உங்களுக்குப் பதிலளித்துள்ளார்.' },
  du: { fr: (a, b) => `Du ${a} au ${b}`, en: (a, b) => `From ${a} to ${b}`, pt: (a, b) => `De ${a} a ${b}`, ta: (a, b) => `${a} முதல் ${b} வரை` },
};
export const n = (cle, l) => (N[cle][l] !== undefined ? N[cle][l] : N[cle].fr);

// Variantes d'un message pour les autres langues : f(l) → { titre?, corps? }.
export const variantes = (f) => Object.fromEntries(AUTRES.map((l) => [l, f(l)]));

// Texte court d'une séance : « samedi 12 décembre, 10h – 11h30 · Salle Saint-Martin » dans la langue voulue.
export function texteSeanceL(l, seance, g) {
  const quand = jourL(l, seance.debut) + (seance.debut.slice(11, 16) === '00:00' && !seance.fin ? '' : ', ' + heureL(l, seance.debut) + (seance.fin ? ' – ' + heureL(l, seance.fin) : ''));
  const lieu = seance.lieu || g?.lieu || '';
  return (seance.parents ? n('reunion', l) + (l === 'fr' ? ' : ' : ': ') : '') + quand + (lieu ? ' · ' + lieu : '');
}
