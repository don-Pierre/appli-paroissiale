// /api/equipe/demandes/:id — GET détail, PATCH statut + réponse + note interne, DELETE (secrétariat et prêtres).
import { json, erreur, exigeGestion, exigeDemandes, lireJSON, texte, verifierKV, DUREES, lireGestion, lireNoms } from '../../../../lib/outils.js';
import { resumeDemande, echangesDemande } from '../../../../lib/demandes.js';
import { oublier } from '../../../../lib/cache.js';
import { notifierAbonnement, notifierPersonne } from '../../../../lib/push.js';
import { lireParoisse, nomCourt } from '../../../../lib/paroisse.js';

// « Le secrétariat vous a répondu », dans la langue de l'appli de la personne (jamais le contenu : écran verrouillé).
const REPONDU = { fr: 'Le secrétariat vous a répondu.', en: 'The parish office has replied to you.', ta: 'பங்கு அலுவலகம் உங்களுக்குப் பதிலளித்துள்ளது.', pt: 'A secretaria respondeu-lhe.' };

const STATUTS = ['nouvelle', 'en_cours', 'traitee'];
const ID = /^[0-9]{13}-[0-9a-f]{12}$/;

async function charger(env, id) {
  if (!ID.test(id)) return null;
  return env.DB.get('demande:' + id, 'json');
}

function metadonnees(d, suiviPar) {
  const qui = [d.champs.prenom, d.champs.nom].filter(Boolean).join(' ') || 'Anonyme';
  const c = d.champs;
  const resume = resumeDemande(d.type, c);
  // premiere : date de la première prise en charge (réponse ou passage en « En cours »), pour les statistiques.
  return { type: d.type, qui: qui.slice(0, 60), date: d.date, statut: d.statut, resume, suiviPar: (suiviPar || '').slice(0, 60), repondu: !!d.reponse, attente: !!d.attente, premiere: d.premiere || '', traiteeLe: d.traiteeLe || '', confieA: d.confieA || '', confieNom: (d.confieNom || '').slice(0, 60) };
}

export async function onRequestGet({ request, env, params }) {
  const [, err] = await exigeDemandes(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  const d = await charger(env, params.id);
  if (!d) return erreur('Demande introuvable (peut-être déjà supprimée)', 404);
  const { cle, abo, ...sansCle } = d;
  sansCle.prevenable = !!abo;
  return json({ demande: sansCle });
}

export async function onRequestPatch({ request, env, params, waitUntil }) {
  const [s, err] = await exigeDemandes(request, env);
  if (err) return err;
  let corps;
  try { corps = await lireJSON(request); } catch (e) { return erreur(e.message); }
  const d = await charger(env, params.id);
  if (!d) return erreur('Demande introuvable', 404);

  if (corps.statut !== undefined) {
    if (!STATUTS.includes(corps.statut)) return erreur('Statut inconnu');
    d.statut = corps.statut;
    if (d.statut === 'traitee') d.attente = false;
    // Première fois « Traitée » : date gardée pour les statistiques (délai jusqu'à la réponse complète).
    if (d.statut === 'traitee' && !d.traiteeLe) d.traiteeLe = new Date().toISOString();
  }
  // Réponse visible par la personne dans « Mes demandes » (ex. « RDV mardi 15 à 18h30 avec don X »).
  const ancienneReponse = d.reponse || '';
  // Une réponse vide n'efface rien : chaque réponse s'ajoute à l'échange (la personne peut répondre).
  const avant = echangesDemande(d);
  if (corps.reponse !== undefined && texte(corps.reponse, 800)) d.reponse = texte(corps.reponse, 800);
  const nouvelleReponse = corps.reponse !== undefined && d.reponse && d.reponse !== ancienneReponse;
  if (nouvelleReponse) {
    d.echanges = [...avant, { de: 'secretariat', texte: d.reponse, le: new Date().toISOString(), par: s.nom }].slice(-40);
    d.attente = false;
  }
  // Confier la demande à un prêtre (ou à une personne du secrétariat) : elle porte son nom, il est prévenu.
  let prevenir = '';
  if (corps.confier !== undefined && d.type === 'intention') return erreur('Une intention de prière ne se confie pas : elle rejoint le PDF de la semaine.');
  if (corps.confier !== undefined) {
    const email = String(corps.confier || '').toLowerCase();
    if (email && !(await lireGestion(env)).includes(email)) return erreur('Cette personne ne fait pas partie du secrétariat ni des prêtres.');
    if (email !== (d.confieA || '')) {
      d.confieA = email; d.confieNom = email ? ((await lireNoms(env))[email] || email) : '';
      d.confieLe = email ? new Date().toISOString() : ''; d.confiePar = email ? s.nom : '';
      if (email && email !== String(s.email).toLowerCase()) prevenir = email;
    }
  }
  // Note interne : visible seulement par le secrétariat et les prêtres, jamais par la personne.
  if (corps.note !== undefined) d.note = texte(corps.note, 1000);
  d.suivi = { par: s.nom, le: new Date().toISOString() };
  if (!d.premiere && (d.reponse || d.statut !== 'nouvelle')) d.premiere = d.suivi.le;

  // La durée de conservation repart de la date de la demande, pas de la modification.
  const ttl = d.type === 'intention' ? DUREES.intention : DUREES.demande;
  const expiration = Math.max(Math.floor(Date.parse(d.date) / 1000) + ttl, Math.floor(Date.now() / 1000) + 3600);
  await env.DB.put('demande:' + d.id, JSON.stringify(d), { expiration, metadata: metadonnees(d, s.nom) });
  await oublier(env, 'demandes');
  if (nouvelleReponse && d.abo) waitUntil(notifierAbonnement(env, d.abo, { titre: nomCourt(await lireParoisse(env)), corps: REPONDU[d.langue] || REPONDU.fr, url: '/#/' }));
  if (prevenir) waitUntil(notifierPersonne(env, prevenir, { titre: 'Demande confiée', corps: 'Une demande vous est confiée · ' + (d.libelle || d.type), url: '/equipe' }));
  return json({ ok: true, notifie: !!(nouvelleReponse && d.abo), confieNom: d.confieNom || '' });
}

export async function onRequestDelete({ request, env, params }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  if (!ID.test(params.id)) return erreur('Identifiant invalide');
  await env.DB.delete('demande:' + params.id);
  await oublier(env, 'demandes');
  return json({ ok: true });
}
