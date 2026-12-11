// POST /api/equipe/groupes/:id/prevenir : prévient par notification les familles des groupes liés à un événement
// (secrétariat et prêtres). Le message reprend le nom, la prochaine date, le lieu et le début de la présentation.
import { json, erreur, exigeGestion, maintenantParis } from '../../../../../lib/outils.js';
import { creerDiffusion } from '../../../../../lib/diffusion.js';
import { jourL, n, variantes, texteSeanceL } from '../../../../../lib/langues-notifs.js';

const fJour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const jour = (s) => { const [a, m, j] = s.slice(0, 10).split('-').map(Number); return fJour.format(new Date(Date.UTC(a, m - 1, j, 12))); };

export async function onRequestPost({ request, env, params }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Identifiant invalide');
  const g = await env.DB.get('groupe:' + params.id, 'json');
  if (!g || g.type !== 'evenement') return erreur('Événement introuvable', 404);
  const lies = g.groupesLies || [];
  if (!lies.length) return erreur('Cochez d\'abord les groupes concernés, puis enregistrez.');
  const aujourdhui = maintenantParis().slice(0, 10);
  const s = (g.seances || []).filter((x) => !x.annulee && (x.jusquau || x.debut.slice(0, 10)) >= aujourdhui).sort((a, b) => a.debut.localeCompare(b.debut))[0];
  const quand = s ? (s.jusquau ? `Du ${jour(s.debut)} au ${jour(s.jusquau)}` : jour(s.debut) + (s.debut.slice(11, 16) !== '00:00' ? ' à ' + s.debut.slice(11, 16).replace(':', 'h') : '')) : '';
  const lieu = s?.lieu || g.lieu || '';
  const corps = [quand, lieu, (g.description || '').slice(0, 120)].filter(Boolean).join(' · ');
  const diffusion = await creerDiffusion(env, (m) => (m.groupes || []).some((x) => lies.includes(x)), { titre: g.nom, corps, url: '/#/groupe/' + g.id, lang: variantes((l) => {
    const q = s ? (s.jusquau ? n('du', l)(jourL(l, s.debut), jourL(l, s.jusquau)) : jourL(l, s.debut) + (s.debut.slice(11, 16) !== '00:00' ? ' · ' + s.debut.slice(11, 16) : '')) : '';
    return { corps: [q, lieu, (g.description || '').slice(0, 120)].filter(Boolean).join(' · ') };
  }) });
  return json({ diffusion });
}
