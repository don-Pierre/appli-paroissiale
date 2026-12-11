// /api/equipe/groupes/:id — PUT (infos + séances), DELETE (toute l'équipe connectée).
import { json, erreur, exigeEquipe, exigeGestion, peutGererGroupe, lireJSON, texte, nouvelId, dateValide, maintenantParis } from '../../../../lib/outils.js';
import { nettoyerGroupe } from './index.js';
import { creerDiffusion } from '../../../../lib/diffusion.js';
import { jourL, n, variantes, texteSeanceL } from '../../../../lib/langues-notifs.js';
import { enregistrerGroupe, supprimerGroupe } from '../../../../lib/groupes.js';

function nettoyerSeances(liste) {
  if (!Array.isArray(liste)) return [];
  const limite = maintenantParis().slice(0, 10);
  const sortie = [];
  for (const s of liste.slice(0, 400)) {
    if (!dateValide(s.debut)) throw new Error('Date de séance invalide.');
    if (s.fin && !dateValide(s.fin)) throw new Error('Heure de fin invalide.');
    if (s.fin && s.fin < s.debut) throw new Error('Une séance finit avant de commencer.');
    // On garde 60 jours d'historique, pas plus.
    const garde = new Date(Date.parse(limite) - 60 * 86400000).toISOString().slice(0, 10);
    if (s.debut.slice(0, 10) < garde) continue;
    sortie.push({
      id: /^[0-9a-f]{12}$/.test(s.id) ? s.id : nouvelId(),
      debut: s.debut,
      fin: s.fin || '',
      lieu: texte(s.lieu, 200),
      note: texte(s.note, 300),
      annulee: !!s.annulee,
      // Réunion de parents (créée par ./[id]/reunion.js) et dernier rappel envoyé aux familles (./[id]/rappel.js).
      ...(s.parents ? { parents: true } : {}),
      ...(typeof s.rappelLe === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(s.rappelLe) ? { rappelLe: s.rappelLe } : {}),
      // Dernier jour d'un événement sur plusieurs jours (ex. Frat du 3 au 8 avril).
      jusquau: /^\d{4}-\d{2}-\d{2}$/.test(s.jusquau || '') && s.jusquau > s.debut.slice(0, 10) ? s.jusquau : '',
    });
  }
  return sortie.sort((a, b) => a.debut.localeCompare(b.debut));
}

const fJour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const jour = (s) => { const [a, m, j] = s.slice(0, 10).split('-').map(Number); return fJour.format(new Date(Date.UTC(a, m - 1, j, 12))); };

// Ce qui mérite une notification : une séance à venir nouvellement annulée, ou un nouveau message.
function changements(ancien, g, l = 'fr') {
  const avant = new Map((ancien.seances || []).map((s) => [s.id, s]));
  const maintenant = maintenantParis();
  const annulees = g.seances.filter((s) => s.annulee && avant.has(s.id) && !avant.get(s.id).annulee && s.debut >= maintenant);
  const messages = [];
  for (const s of annulees.slice(0, 3)) messages.push(n('annulee', l)(jourL(l, s.debut)));
  const retablies = g.seances.filter((s) => !s.annulee && avant.has(s.id) && avant.get(s.id).annulee && s.debut >= maintenant);
  for (const s of retablies.slice(0, 3)) messages.push(n('maintenue', l)(jourL(l, s.debut)));
  if (g.message && g.message !== (ancien.message || '')) messages.push(g.message);
  return messages;
}

export async function onRequestPut({ request, env, params }) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return err;
  const ancien = await env.DB.get('groupe:' + params.id, 'json');
  if (!ancien) return erreur('Groupe introuvable', 404);
  if (!peutGererGroupe(s, ancien.id)) return erreur('Seuls les animateurs de ce groupe, le secrétariat et les prêtres peuvent le modifier.', 403);
  let corps, g;
  try {
    corps = await lireJSON(request, 200000);
    g = nettoyerGroupe(corps);
    g.seances = nettoyerSeances(corps.seances);
  } catch (e) { return erreur(e.message); }
  // Deux personnes qui modifient le même groupe : la seconde est prévenue au lieu d'écraser la première.
  if (corps.version !== undefined && corps.version !== (ancien.maj?.le || '')) {
    return erreur(`Ce groupe vient d'être modifié par ${ancien.maj?.par || "quelqu'un d'autre"}. Rechargez-le avant d'enregistrer, pour ne rien effacer.`, 409);
  }
  g.id = ancien.id;
  // Dernier rappel envoyé (./[id]/rappel.js) : repris du groupe enregistré, pas de l'écran.
  const avantSeances = new Map((ancien.seances || []).map((x) => [x.id, x]));
  for (const x of g.seances) {
    const a = avantSeances.get(x.id);
    delete x.rappelLe;
    if (a && a.rappelLe) { x.rappelLe = a.rappelLe; if (a.rappelMessage) x.rappelMessage = a.rappelMessage; }
  }
  // Un animateur ne change ni le type, ni le nom, ni le lien d'inscription (les fiches retrouvent certains groupes par leur nom exact).
  if (!s.gestion) { g.type = ancien.type || 'groupe'; g.nom = ancien.nom; g.lienInscription = ancien.lienInscription || ''; if (typeof ancien.majeurs === 'boolean') g.majeurs = ancien.majeurs; else delete g.majeurs; }
  g.annonces = ancien.annonces || [];                       // le fil d'annonces se gère à part
  g.referent = ancien.referent || '';      // le prêtre référent aussi (./[id]/animateurs.js)
  g.referentRetire = !!ancien.referentRetire;
  g.animateurs = ancien.animateurs || [];  // les animateurs se gèrent à part (./[id]/animateurs.js, secrétariat et prêtres)
  g.maj = { par: s.nom, le: new Date().toISOString() };
  await enregistrerGroupe(env, g);
  const aEnvoyer = corps.notifier === false ? [] : changements(ancien, g);
  // Annulation ou nouveau message : notification aux familles, envoyée par lots depuis la page (lib/diffusion.js).
  const diffusion = aEnvoyer.length ? await creerDiffusion(env, (m) => (m.groupes || []).includes(g.id), { titre: g.nom, corps: aEnvoyer.join(' '), url: '/#/groupe/' + g.id, lang: variantes((l) => ({ corps: changements(ancien, g, l).join(' ') })) }) : null;
  return json({ groupe: g, notification: aEnvoyer.length > 0, diffusion });
}

export async function onRequestDelete({ request, env, params }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  if (!/^[0-9a-f]{12}$/.test(params.id)) return erreur('Identifiant invalide');
  await supprimerGroupe(env, params.id);
  return json({ ok: true });
}
