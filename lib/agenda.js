// Agenda public de la paroisse, tiré des agendas Google (adresse secrète iCal).
//
// Filtre, pour qu'aucune information interne ne sorte :
//  - les messes (titre qui commence par « Messe ») s'affichent d'office, avec un titre nettoyé
//    (initiales des prêtres retirées) et sans leur description ;
//  - tout autre événement ne s'affiche que si sa description contient #appli ;
//  - une occurrence de messe supprimée dans Google, ou un titre contenant « annulé », s'affiche « Annulée » ;
//  - un lien Enoria dans la description devient un bouton « S'inscrire ».
// Les adresses des agendas sont dans le secret AGENDAS (voir publier.sh).
import { lireICS, occurrences } from './ics.js';
import { maintenantParis } from './outils.js';

// Initiales utilisées dans les agendas internes, retirées des titres affichés.
const INITIALES = ['DGM', 'DPS', 'DFR', 'DMH', 'TSS', 'DCM', 'PS', 'MH'];
const MARQUE = /#appli\b/i;
const JOURS_MESSES = 14;
const JOURS_EVENEMENTS = 180;
const CACHE_MINUTES = 20; // relu toutes les 20 minutes au plus (écritures KV limitées sur l'offre gratuite)

function nettoyerTitre(t) {
  let s = t.replace(MARQUE, '');
  for (const i of INITIALES) s = s.replace(new RegExp(`\\b${i}\\b`, 'g'), '');
  return s.replace(/\(?\s*annul[ée]+e?s?\s*\)?/gi, ' ').replace(/\(\s*\)/g, '').replace(/\s+[-–]\s*$/, '').replace(/\s{2,}/g, ' ').trim();
}
// Titre public d'une messe : jamais le titre de l'agenda tel quel (il peut contenir un nom, une famille,
// un numéro). On n'affiche que « Messe » ou un libellé choisi dans cette liste fermée.
const TYPES_MESSE = [
  [/tamoul/i, 'Messe tamoule'], [/vietnam/i, 'Messe vietnamienne'], [/portugais|lusophone/i, 'Messe en portugais'],
  [/familles/i, 'Messe des familles'], [/\bjeunes\b/i, 'Messe des jeunes'], [/rameaux/i, 'Messe des Rameaux'],
  [/cendres/i, 'Messe des Cendres'], [/vigile pascale|veill[ée]e pascale/i, 'Vigile pascale'],
  [/no[eë]l|minuit/i, 'Messe de Noël'], [/anticip[ée]e/i, 'Messe anticipée'],
];
// Messes jamais publiées : elles concernent des personnes ou des familles précises.
const MESSES_PRIVEES = /obs[eè]ques|fun[ée]railles|d[ée]funt|d[ée]c[eè]s|mariage|bapt[eê]me|intention|anniversaire|mémoire|memoire|\bfam\b|famille (?!s)|\bM\.|\bMme\b|\d{2}[ .]?\d{2}[ .]?\d{2}/i;
export function titreMessePublic(titre) {
  if (MESSES_PRIVEES.test(titre)) return null;
  for (const [motif, libelle] of TYPES_MESSE) if (motif.test(titre)) return libelle;
  return 'Messe';
}

// Les descriptions exportées par Google contiennent du HTML : on le transforme en texte simple
// (l'appli affiche toujours du texte, jamais du HTML).
const ENTITES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function texteDescription(html) {
  return String(html || '')
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(parseInt(e.slice(1).replace(/^x/i, ''), /^#x/i.test(e) ? 16 : 10)) : (ENTITES[e.toLowerCase()] ?? m))
    .replace(/https?:\/\/\S+/g, '')               // les liens deviennent des boutons, pas du texte
    .split('\n').map((l) => l.trim()).filter((l) => l && !/^[^.!?]{0,40}:$/.test(l)) // « Inscription : » resté seul
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

const lienEnoria = (t) => (t.match(/https:\/\/(?:w\.enoria\.link|[a-z]+\.enoria\.app)\/[^\s<>"')]+/i) || [])[0] || '';

export function lireAgendas(env) {
  try {
    const l = JSON.parse(env.AGENDAS || '[]');
    return Array.isArray(l) ? l.filter((a) => a && /^(https:\/\/|http:\/\/localhost)/.test(a.url)) : [];
  } catch { return []; }
}

export async function construireAgenda(env, sources) {
  const aujourdhui = maintenantParis().slice(0, 10);
  const plus = (n) => new Date(Date.parse(aujourdhui) + n * 86400000).toISOString().slice(0, 10);
  const items = [], erreurs = [];
  await Promise.all(sources.map(async (a) => {
    try {
      const r = await fetch(a.url, { cf: { cacheTtl: 300 } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const evts = lireICS(await r.text());
      for (const o of occurrences(evts, aujourdhui, plus(JOURS_EVENEMENTS))) {
        const messe = /^\s*messe\b/i.test(o.titre);
        const marque = MARQUE.test(o.description) || MARQUE.test(o.titre);
        if (!messe && !marque) continue;
        // Au-delà de deux semaines, seuls les événements ponctuels restent (pas les rendez-vous réguliers).
        if ((messe || o.recurrent) && o.debut.slice(0, 10) > plus(JOURS_MESSES)) continue;
        const titre = messe ? titreMessePublic(o.titre) : (nettoyerTitre(o.titre) || 'Événement');
        if (titre === null) continue; // messe privée (obsèques, mariage, intention…) : jamais publiée
        const description = marque ? texteDescription(o.description.replace(MARQUE, '')).slice(0, 1200) : '';
        items.push({
          id: (o.uid + o.debut).replace(/[^\w]/g, '').slice(-40),
          type: messe ? 'messe' : 'evenement',
          titre,
          debut: o.debut, fin: o.fin, journee: o.journee, jusquau: o.jusquau,
          lieu: (marque && o.lieu) || a.lieu || '',
          description,
          inscription: marque ? lienEnoria(o.description) : '',
          annulee: o.annulee || /annul/i.test(o.titre),
        });
      }
    } catch (e) { erreurs.push(`${a.nom || 'agenda'} : ${e.message}`); }
  }));
  // Une même occurrence ne sort qu'une fois (même agenda relu, ou occurrence déplacée).
  const vus = new Set();
  const uniques = items.filter((i) => !vus.has(i.id) && vus.add(i.id));
  uniques.sort((x, y) => x.debut.localeCompare(y.debut) || x.titre.localeCompare(y.titre));
  return { items: uniques, erreurs, le: new Date().toISOString() };
}

// Avec cache dans la base (les agendas Google ne sont relus que toutes les 20 minutes).
export async function agendaComplet(env, forcer = false) {
  const sources = lireAgendas(env);
  if (!sources.length) return { items: [], configure: false, erreurs: [] };
  const cache = env.DB ? await env.DB.get('agenda:cache', 'json') : null;
  if (!forcer && cache && Date.now() - Date.parse(cache.le) < CACHE_MINUTES * 60000) return { items: cache.items, configure: true, erreurs: cache.erreurs || [] };
  const frais = await construireAgenda(env, sources);
  // Si tout a échoué, on garde l'ancienne version (avec une nouvelle date, pour ne pas relire Google à chaque visite).
  const aGarder = frais.erreurs.length === sources.length && cache ? { ...cache, erreurs: frais.erreurs, le: frais.le } : frais;
  // KV n'accepte qu'une écriture par seconde sur une même clé : un échec d'écriture ne doit pas casser l'agenda.
  if (env.DB) { try { await env.DB.put('agenda:cache', JSON.stringify(aGarder)); } catch { /* sans gravité */ } }
  if (aGarder !== frais) return { items: cache.items, configure: true, erreurs: frais.erreurs };
  return { items: frais.items, configure: true, erreurs: frais.erreurs };
}

export async function lireMasques(env) {
  return env.DB ? (await env.DB.get('agenda:masques', 'json')) || [] : [];
}

// Version publique : sans les événements masqués par le secrétariat.
export async function agendaPublic(env) {
  const a = await agendaComplet(env);
  const masques = await lireMasques(env);
  return { items: a.items.filter((i) => !masques.includes(i.id)), configure: a.configure };
}
