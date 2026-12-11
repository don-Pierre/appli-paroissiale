// Lecture des groupes (caté, aumônerie…) et de leurs séances.
import { maintenantParis } from './outils.js';

// Tous les groupes sont aussi gardés dans un index unique (une seule lecture par visite au lieu de
// « lister + une lecture par groupe », qui épuise vite le quota gratuit de Cloudflare). L'index expire
// toutes les heures et se reconstruit depuis les groupes eux-mêmes, qui restent la référence.
const INDEX = 'groupes:tous';
const trier = (l) => l.sort((a, b) => (a.ordre ?? 99) - (b.ordre ?? 99) || a.nom.localeCompare(b.nom, 'fr'));

async function lireTousLesGroupes(env) {
  const groupes = [];
  let cursor;
  do {
    const r = await env.DB.list({ prefix: 'groupe:', cursor });
    for (const k of r.keys) {
      const g = await env.DB.get(k.name, 'json');
      if (g) groupes.push(g);
    }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return groupes;
}

async function ecrireIndex(env, liste) {
  try { await env.DB.put(INDEX, JSON.stringify(liste), { expirationTtl: 12 * 3600 }); } catch { try { await env.DB.delete(INDEX); } catch { /* il se reconstruira */ } }
  await ecrireAnimateurs(env, liste);
}

// Table « adresse e-mail d'un animateur → ses groupes », lue à chaque requête de l'espace équipe (lib/outils.js : droits).
// Qui reçoit les messages et les absences des parents (décisions de Pierre, 3 déc. 2026) : les animateurs du groupe
// et le prêtre référent ; le référent peut ne plus les recevoir (referentRetire), seulement si le groupe a des animateurs.
export function interlocuteurs(g) {
  const a = g.animateurs || [];
  if (!g.referent) return a;
  if (!a.length) return [g.referent];
  return g.referentRetire ? a : [...new Set([...a, g.referent])];
}
// Groupe de jeunes majeurs ou d'adultes : case de l'espace équipe ; à défaut, d'après le nom (adultes, Major +, Cristeros).
export const estMajeurs = (g) => (typeof g.majeurs === 'boolean' ? g.majeurs : /adulte|major|cristeros/i.test(g.nom || ''));

// Pour les textes de l'appli : 'animateurs', 'referent' (lui seul), 'tous' (animateurs et référent) ou null.
export function interlocuteur(g) {
  const a = (g.animateurs || []).length;
  if (!a) return g.referent ? 'referent' : null;
  return g.referent && !g.referentRetire ? 'tous' : 'animateurs';
}

async function ecrireAnimateurs(env, liste) {
  const table = {};
  // Le prêtre référent qui n'anime pas le groupe est rangé à part (« §adresse ») : ses droits sur le groupe
  // ne valent que tant qu'il fait partie du secrétariat et des prêtres (lib/outils.js : droits).
  for (const g of liste) for (const e of interlocuteurs(g)) {
    const cle = (g.animateurs || []).includes(e) ? e : '§' + e;
    (table[cle] ||= []).push(g.id);
  }
  // Écriture seulement si la table change (les écritures KV sont limitées à 1 000 par jour sur l'offre gratuite).
  const texteTable = JSON.stringify(table);
  if ((await env.DB.get('equipe:animateurs')) === texteTable) return;
  try { await env.DB.put('equipe:animateurs', texteTable); } catch { /* sans gravité : réessayé à la prochaine écriture */ }
}

export async function listerGroupes(env) {
  const index = await env.DB.get(INDEX, 'json');
  if (Array.isArray(index)) return trier(index);
  const tous = await lireTousLesGroupes(env);
  await ecrireIndex(env, tous);
  return trier(tous);
}

// À utiliser pour toute écriture d'un groupe : met à jour le groupe et l'index.
export async function enregistrerGroupe(env, g) {
  await env.DB.put('groupe:' + g.id, JSON.stringify(g));
  const index = await env.DB.get(INDEX, 'json');
  // Index absent : on le refait d'après la liste KV, qui peut ne pas encore contenir ce groupe à l'instant écrit : on l'y met nous-mêmes.
  const base = Array.isArray(index) ? index : await lireTousLesGroupes(env);
  await ecrireIndex(env, [...base.filter((x) => x.id !== g.id), g]);
}

export async function supprimerGroupe(env, id) {
  await env.DB.delete('groupe:' + id);
  const index = await env.DB.get(INDEX, 'json');
  await ecrireIndex(env, (Array.isArray(index) ? index : await lireTousLesGroupes(env)).filter((x) => x.id !== id));
}

// Après un import en masse : une seule écriture de l'index (KV limite les écritures rapides sur une même clé).
export async function reecrireIndex(env, liste) { await ecrireIndex(env, liste); }

// Fil d'annonces d'un groupe : 30 au plus, effacées au bout de 3 mois (les pièces jointes expirent aussi).
export function nettoyerAnnonces(liste) {
  const limite = Date.now() - 90 * 86400000;
  return liste.filter((a) => Date.parse(a.le) > limite).slice(0, 30);
}

export function prochainesSeances(g, n = 50) {
  const maintenant = maintenantParis();
  return (g.seances || [])
    // Une journée entière (« …T00:00 » sans fin) reste affichée jusqu'au soir du jour même.
    // Un événement sur plusieurs jours reste affiché jusqu'à son dernier jour.
    .filter((s) => s.jusquau ? s.jusquau >= maintenant.slice(0, 10) : (!s.fin && s.debut.endsWith('T00:00') ? s.debut.slice(0, 10) >= maintenant.slice(0, 10) : (s.fin || s.debut) >= maintenant))
    .sort((a, b) => a.debut.localeCompare(b.debut))
    .slice(0, n);
}

// Version publique d'un groupe (sans l'historique ni les auteurs).
export function groupePublic(g, n = 50) {
  return {
    id: g.id,
    type: g.type || 'groupe',
    nom: g.nom,
    public: g.public || '',
    description: g.description || '',
    lieu: g.lieu || '',
    lienInscription: g.lienInscription || '',
    whatsapp: g.whatsapp || '',
    message: g.message || '',
    // Les adresses des animateurs restent privées : on dit seulement s'il y en a (pour proposer d'écrire aux animateurs).
    aAnimateurs: interlocuteurs(g).length > 0,
    // « referent » : pas encore d'animateur, le prêtre référent répond (son nom n'est jamais donné).
    interlocuteur: interlocuteur(g),
    majeurs: estMajeurs(g),
    groupesLies: g.type === 'evenement' ? (g.groupesLies || []) : undefined,
    // Fil d'annonces des animateurs (sans leur nom), seulement dans la fiche complète d'un groupe.
    annonces: n === 50 ? (g.annonces || []).map(({ id, texte, le, fichier }) => ({ id, texte, le, fichier: fichier || null })) : undefined,
    seances: prochainesSeances(g, n),
    maj: g.maj?.le || null, // date seulement : jamais le nom de la personne de l'équipe
  };
}
