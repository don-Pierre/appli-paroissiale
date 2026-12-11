// /api/equipe/paroisse — la paroisse réglée dans l'espace équipe (secrétariat et prêtres).
// GET : prêtres et diacres, avec les groupes dont chacun est le prêtre référent ; et la liste des groupes.
// PUT { clerge: [{ nom, fonction, email, groupes: [id] }] } : au moins une personne. Affecter quelqu'un à un groupe
// en fait le prêtre référent de ce groupe (décision de Pierre, 4 déc. 2026) ; un groupe n'a qu'un référent.
import { json, erreur, exigeGestion, lireJSON, texte, verifierKV } from '../../../lib/outils.js';
import { lireParoisse, FONCTIONS, IDENTITE, ACADEMIES, COULEURS_EGLISE } from '../../../lib/paroisse.js';
import { listerGroupes, reecrireIndex } from '../../../lib/groupes.js';

const groupeAffectable = (g) => g.type !== 'evenement';

async function etat(env) {
  const [p, groupes] = await Promise.all([lireParoisse(env), listerGroupes(env)]);
  const affectables = groupes.filter(groupeAffectable);
  return {
    ...p,
    clerge: p.clerge.map((c) => ({ ...c, groupes: c.email ? affectables.filter((g) => g.referent === c.email).map((g) => g.id) : [] })),
    groupes: affectables.map((g) => ({ id: g.id, nom: g.nom, type: g.type || 'groupe', referent: g.referent || '' })),
  };
}

export async function onRequestGet({ request, env }) {
  const [, err] = await exigeGestion(request, env);
  if (err) return err;
  return json({ ...(await etat(env)), academies: ACADEMIES, couleursEglise: COULEURS_EGLISE, logo: (await env.DB.get('paroisse:logo:type')) ? true : false });
}

export async function onRequestPut({ request, env }) {
  const [s, err] = await exigeGestion(request, env);
  if (err) return err;
  try { verifierKV(env); } catch (e) { return erreur(e.message, 500); }
  let corps;
  try { corps = await lireJSON(request, 20000); } catch (e) { return erreur(e.message); }
  const actuel = await lireParoisse(env);
  const suite = { ...actuel };
  // Salles : aucune ou plusieurs ; l'identifiant de l'agenda Google reste dans l'espace équipe.
  if (corps.salles !== undefined) {
    if (!Array.isArray(corps.salles) || corps.salles.length > 12) return erreur('12 salles au plus.');
    const salles = [];
    for (const x of corps.salles) {
      const sa = { id: /^[a-z0-9]{2,12}$/.test(x.id || '') ? x.id : Math.random().toString(36).slice(2, 8), nom: texte(x.nom, 80).trim(),
        eglise: suite.eglises.some((e) => e.id === x.eglise) ? x.eglise : '', agenda: texte(x.agenda, 200).trim(), agendaNom: texte(x.agendaNom, 60).trim(), traductions: {} };
      for (const l of ['en', 'pt', 'ta']) { const v = texte(x.traductions?.[l], 100).trim(); if (v) sa.traductions[l] = v; }
      if (!sa.nom) return erreur('Chaque salle doit avoir un nom.');
      if (sa.agenda && !/^[^\s@]+@group\.calendar\.google\.com$|^[^\s@]+@gmail\.com$/.test(sa.agenda)) return erreur('Identifiant d\'agenda Google invalide (il finit par @group.calendar.google.com) : ' + sa.nom);
      if (salles.some((y) => y.id === sa.id)) sa.id = Math.random().toString(36).slice(2, 8);
      salles.push(sa);
    }
    suite.salles = salles;
    suite.maj = { par: s.nom, le: new Date().toISOString() };
    await env.DB.put('paroisse', JSON.stringify(suite));
  }
  // Églises : au moins une.
  if (corps.eglises !== undefined) {
    if (!Array.isArray(corps.eglises) || !corps.eglises.length) return erreur('Il faut au moins une église.');
    if (corps.eglises.length > 12) return erreur('12 églises au plus.');
    const eglises = [];
    for (const x of corps.eglises) {
      const e = { id: /^[a-z0-9]{2,12}$/.test(x.id || '') ? x.id : Math.random().toString(36).slice(2, 8), nom: texte(x.nom, 60).trim(), adresse: texte(x.adresse, 150).trim(),
        couleur: COULEURS_EGLISE.includes(x.couleur) ? x.couleur : 'gris', traductions: {} };
      for (const l of ['en', 'pt', 'ta']) { const v = texte(x.traductions?.[l], 80).trim(); if (v) e.traductions[l] = v; }
      if (!e.nom) return erreur('Chaque église doit avoir un nom.');
      if (eglises.some((y) => y.nom.toLowerCase() === e.nom.toLowerCase())) return erreur('Deux églises portent le même nom : ' + e.nom);
      if (eglises.some((y) => y.id === e.id)) e.id = Math.random().toString(36).slice(2, 8);
      eglises.push(e);
    }
    suite.eglises = eglises;
    suite.maj = { par: s.nom, le: new Date().toISOString() };
    await env.DB.put('paroisse', JSON.stringify(suite));
  }
  // Identité de la paroisse
  if (corps.identite) {
    const i = corps.identite;
    for (const k of IDENTITE) if (i[k] !== undefined) suite[k] = texte(i[k], k === 'nom' ? 120 : 80).trim();
    if (suite.email && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(suite.email)) return erreur('Adresse e-mail de la paroisse invalide.');
    if (suite.couleur && !/^#[0-9a-f]{6}$/i.test(suite.couleur)) return erreur('Couleur invalide.');
    if (suite.academie && !ACADEMIES.includes(suite.academie)) return erreur('Académie inconnue.');
    if (!suite.nom) return erreur('Le nom de la paroisse est obligatoire.');
    suite.maj = { par: s.nom, le: new Date().toISOString() };
    await env.DB.put('paroisse', JSON.stringify(suite));
  }

  if (corps.clerge !== undefined) {
    if (!Array.isArray(corps.clerge) || !corps.clerge.length) return erreur('Il faut au moins un prêtre ou un diacre.');
    if (corps.clerge.length > 30) return erreur('30 personnes au plus.');
    const clerge = [], affectation = new Map();
    for (const x of corps.clerge) {
      const c = { nom: texte(x.nom, 80).trim(), fonction: FONCTIONS[x.fonction] ? x.fonction : 'pretre', email: texte(x.email, 120).trim().toLowerCase() };
      if (!c.nom) return erreur('Chaque prêtre ou diacre doit avoir un nom.');
      if (c.email && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(c.email)) return erreur('Adresse e-mail invalide : ' + c.email);
      if (c.email && clerge.some((y) => y.email === c.email)) return erreur('La même adresse est donnée deux fois : ' + c.email);
      const groupes = Array.isArray(x.groupes) ? x.groupes.filter((id) => /^[0-9a-f]{12}$/.test(id)) : [];
      if (groupes.length && !c.email) return erreur(c.nom + ' : indiquez son adresse e-mail pour l\'affecter à un groupe (il recevra les messages des parents).');
      for (const id of groupes) {
        if (affectation.has(id)) return erreur('Un groupe n\'a qu\'un prêtre référent : ' + c.nom + ' et ' + affectation.get(id).nom + ' sont affectés au même groupe.');
        affectation.set(id, c);
      }
      clerge.push(c);
    }
    // Les groupes : le référent devient la personne affectée ; un groupe décoché par le clergé perd son référent
    // (seulement si ce référent était quelqu'un du clergé : un autre choix fait dans la fiche du groupe reste).
    const anciens = new Set([...actuel.clerge, ...clerge].map((c) => c.email).filter(Boolean));
    const groupes = await listerGroupes(env);
    const modifies = [];
    for (const g of groupes) {
      if (!groupeAffectable(g)) continue;
      const voulu = affectation.has(g.id) ? affectation.get(g.id).email : anciens.has(g.referent) ? '' : g.referent || '';
      if (voulu === (g.referent || '')) continue;
      const complet = (await env.DB.get('groupe:' + g.id, 'json')) || g;
      complet.referent = voulu;
      complet.referentRetire = false; // un nouveau référent reçoit les messages
      complet.maj = { par: s.nom, le: new Date().toISOString() };
      await env.DB.put('groupe:' + g.id, JSON.stringify(complet));
      modifies.push(complet);
    }
    suite.clerge = clerge;
    suite.maj = { par: s.nom, le: new Date().toISOString() };
    await env.DB.put('paroisse', JSON.stringify(suite));
    // Une seule réécriture de l'index (et de la table des droits) pour tous les groupes modifiés.
    if (modifies.length) {
      const parId = new Map(modifies.map((g) => [g.id, g]));
      await reecrireIndex(env, groupes.map((g) => parId.get(g.id) || g));
    }
  }
  return json({ ok: true, ...(await etat(env)) });
}
