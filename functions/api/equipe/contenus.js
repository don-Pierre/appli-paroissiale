// /api/equipe/contenus : lire et modifier les inscriptions et les informations des fiches (secrétariat et prêtres).
import { json, erreur, exigeGestion, lireJSON, texte, verifierKV } from '../../../lib/outils.js';
import { lireContenus, FICHES, LIENS_INSCRIPTION, CASUELS, DATES_ANNEE, LIENS_PAROISSE, montantValide, lienParoisseValide } from '../../../lib/contenus.js';
import { vacancesEffectives } from '../../../lib/vacances.js';

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  const c = await lireContenus(env);
  return json({ ...c, vacancesAuto: await vacancesEffectives(env, c) });
}

// Seuls des liens Enoria (ou un lien court Enoria) sont acceptés : l'appli renvoie les familles vers un formulaire sûr.
const lienValide = (u) => !u || /^https:\/\/([a-z0-9-]+\.)?enoria\.(app|link)\//i.test(u);

export async function onRequestPut({ request, env }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request, 20000); } catch (e) { return erreur(e.message); }
  const actuel = await lireContenus(env);
  const suite = { inscriptions: actuel.inscriptions, infos: actuel.infos, vacances: actuel.vacances, vacancesRetirees: actuel.vacancesRetirees,
    pretres: actuel.pretres, casuel: actuel.casuel, dates: actuel.dates, salle: actuel.salle, liens: actuel.liens, offrandeMesse: actuel.offrandeMesse };
  // Fiches des sacrements : prêtres nommés, casuel, dates de l'année.
  if (corps.pretres) suite.pretres = { cure: texte(corps.pretres.cure, 80).trim(), lycee: texte(corps.pretres.lycee, 80).trim() };
  if (corps.casuel) {
    suite.casuel = {};
    for (const k of CASUELS) {
      const v = texte(corps.casuel[k], 10).trim().replace(/\s|€/g, '');
      if (!v) continue;
      if (!montantValide(v)) return erreur('Montant invalide : ' + v + ' (ex. 50 ou 50,50).');
      suite.casuel[k] = v.replace('.', ',');
    }
  }
  if (corps.dates) {
    suite.dates = {};
    for (const k of DATES_ANNEE) if (/^\d{4}-\d{2}-\d{2}$/.test(corps.dates[k] || '')) suite.dates[k] = corps.dates[k];
  }
  if (corps.salle) {
    const offrande = texte(corps.salle.offrande, 10).trim().replace(/\s|€/g, '');
    if (offrande && !montantValide(offrande)) return erreur('Offrande de la salle invalide : ' + offrande);
    const debut = Number(corps.salle.debut), fin = Number(corps.salle.fin);
    if (!Number.isInteger(debut) || !Number.isInteger(fin) || debut < 6 || fin > 24 || fin <= debut) return erreur('Horaires de la salle invalides.');
    suite.salle = { offrande: offrande.replace('.', ','), debut, fin };
  }
  if (corps.offrandeMesse !== undefined) {
    const v = texte(corps.offrandeMesse, 10).trim().replace(/\s|€/g, '');
    if (v && !montantValide(v)) return erreur('Offrande de la messe invalide : ' + v);
    suite.offrandeMesse = v.replace('.', ',');
  }
  if (corps.liens) {
    suite.liens = {};
    for (const k of LIENS_PAROISSE) {
      const u = texte(corps.liens[k], 300).trim();
      if (!lienParoisseValide(k, u)) return erreur(k.startsWith('whatsapp') ? 'Ce lien n\'est pas une invitation WhatsApp : ' + u : 'Ce lien ne convient pas : ' + u);
      if (u) suite.liens[k] = u;
    }
  }
  if (corps.inscriptions) {
    const i = corps.inscriptions;
    const liens = {};
    for (const k of LIENS_INSCRIPTION) {
      const u = texte(i.liens?.[k], 300).trim();
      if (!lienValide(u)) return erreur('Ce lien ne vient pas d\'Enoria : ' + u);
      liens[k] = u;
    }
    suite.inscriptions = {
      mode: ['auto', 'ouvert', 'ferme'].includes(i.mode) ? i.mode : 'auto',
      fin: /^\d{4}-\d{2}-\d{2}$/.test(i.fin || '') ? i.fin : '',
      liens,
      message: texte(i.message, 400),
    };
  }
  if (corps.infos) {
    suite.infos = {};
    for (const k of FICHES) { const v = texte(corps.infos[k], 400).trim(); if (v) suite.infos[k] = v; }
  }
  if (Array.isArray(corps.vacances)) {
    const jour = /^\d{4}-\d{2}-\d{2}$/;
    suite.vacances = corps.vacances.slice(0, 20).map((v) => ({ nom: texte(v.nom, 60).trim(), du: v.du, au: v.au, ...(v.remplace ? { remplace: texte(v.remplace, 80) } : {}) }))
      .filter((v) => jour.test(v.du || '') && jour.test(v.au || '') && v.au >= v.du).sort((a, b) => a.du.localeCompare(b.du));
  }
  if (Array.isArray(corps.vacancesRetirees)) suite.vacancesRetirees = corps.vacancesRetirees.slice(0, 30).map((k) => texte(k, 80)).filter(Boolean);
  suite.maj = { par: s.nom, le: new Date().toISOString() };
  await env.DB.put('contenus', JSON.stringify(suite));
  return json({ ok: true, ...suite, vacancesAuto: await vacancesEffectives(env, suite) });
}
