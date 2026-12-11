// Texte court d'une séance pour une notification (en français, comme les autres notifications envoyées par l'équipe) :
// « Réunion de parents : samedi 12 décembre, 10h – 11h30 · Salle Saint-Martin ».
const fJour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const jour = (s) => { const [a, m, j] = s.slice(0, 10).split('-').map(Number); return fJour.format(new Date(Date.UTC(a, m - 1, j, 12))); };
const heure = (s) => s.slice(11, 16).replace(':', 'h').replace(/h00$/, 'h');

export function texteSeance(seance, g) {
  const quand = jour(seance.debut) + (seance.debut.slice(11, 16) === '00:00' && !seance.fin ? '' : ', ' + heure(seance.debut) + (seance.fin ? ' – ' + heure(seance.fin) : ''));
  const lieu = seance.lieu || g?.lieu || '';
  return (seance.parents ? 'Réunion de parents : ' : '') + quand + (lieu ? ' · ' + lieu : '');
}
