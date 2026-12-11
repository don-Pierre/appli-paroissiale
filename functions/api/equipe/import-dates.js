// POST /api/equipe/import-dates { lignes: [{ groupe, debut, fin, lieu }], creer: bool } — secrétariat et prêtres.
// Ajoute les dates à chaque groupe (retrouvé par son nom, accents et majuscules ignorés) ; une date déjà présente
// (même début) n'est pas ajoutée deux fois. « creer » : crée les groupes qui n'existent pas encore. Aucune notification.
import { json, erreur, exigeGestion, lireJSON, texte, nouvelId, verifierKV } from '../../../lib/outils.js';
import { listerGroupes, reecrireIndex } from '../../../lib/groupes.js';

const norm = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export async function onRequestPost({ request, env }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request, 300000); } catch (e) { return erreur(e.message); }
  if (!Array.isArray(corps.lignes) || !corps.lignes.length) return erreur('Aucune date à importer.');
  if (corps.lignes.length > 2000) return erreur('2 000 dates au plus en une fois.');
  const tous = await listerGroupes(env);
  const parNom = new Map(tous.map((g) => [norm(g.nom), g]));
  const modifies = new Map(), crees = [], inconnus = new Set();
  let ajoutees = 0, doublons = 0;
  for (const l of corps.lignes) {
    const nom = texte(l.groupe, 100).trim();
    if (!nom || !MOMENT.test(l.debut || '') || (l.fin && !MOMENT.test(l.fin))) continue;
    let g = modifies.get(norm(nom)) || parNom.get(norm(nom));
    if (g && !modifies.has(norm(nom))) g = (await env.DB.get('groupe:' + g.id, 'json')) || g;
    if (!g) {
      if (corps.creer !== true) { inconnus.add(nom); continue; }
      g = { type: 'groupe', nom, public: '', description: '', lieu: '', lienInscription: '', message: '', ordre: 99, id: nouvelId(), seances: [], animateurs: [] };
      crees.push(nom);
    }
    g.seances = g.seances || [];
    if (g.seances.some((x) => x.debut === l.debut)) { doublons++; modifies.set(norm(nom), g); continue; }
    g.seances.push({ id: nouvelId(), debut: l.debut, fin: l.fin || '', lieu: texte(l.lieu, 200).trim(), note: '', annulee: false });
    ajoutees++;
    modifies.set(norm(nom), g);
  }
  if (inconnus.size && !ajoutees && !crees.length) return erreur('Groupes inconnus : ' + [...inconnus].join(', ') + '. Cochez « Créer les groupes qui n\'existent pas encore », ou corrigez leur nom.');
  const parId = new Map();
  for (const g of modifies.values()) {
    g.seances.sort((a, b) => a.debut.localeCompare(b.debut));
    g.maj = { par: s.nom + ' (import d\'un tableau)', le: new Date().toISOString() };
    await env.DB.put('groupe:' + g.id, JSON.stringify(g));
    parId.set(g.id, g);
  }
  if (parId.size) await reecrireIndex(env, [...tous.map((g) => parId.get(g.id) || g), ...[...parId.values()].filter((g) => !tous.some((x) => x.id === g.id))]);
  return json({ ajoutees, doublons, crees, inconnus: [...inconnus], groupes: [...parId.values()].map((g) => g.nom) });
}
