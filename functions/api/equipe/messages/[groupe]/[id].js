// /api/equipe/messages/:groupe/:id — un fil de messages, pour les animateurs du groupe.
// GET : le fil complet · POST { texte } : réponse au parent · DELETE : supprime le fil.
import { json, erreur, exigeEquipe, lireJSON, texte } from '../../../../../lib/outils.js';
import { lireFil, ecrireFil, filPublic } from '../../../../../lib/messages.js';
import { notifierAbonnement } from '../../../../../lib/push.js';
import { oublier } from '../../../../../lib/cache.js';
import { n } from '../../../../../lib/langues-notifs.js';
import { lireParoisse, nomCourt } from '../../../../../lib/paroisse.js';

async function charger(request, env, params) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return [null, null, err];
  if (!/^[0-9a-f]{12}$/.test(params.groupe) || !/^[0-9a-f]{12}$/.test(params.id)) return [null, null, erreur('Identifiant invalide')];
  // Réservé aux animateurs du groupe (pas au secrétariat : décision de Pierre).
  if (!(s.groupes || []).includes(params.groupe)) return [null, null, erreur('Réservé aux animateurs de ce groupe.', 403)];
  const f = await lireFil(env, params.groupe, params.id);
  if (!f) return [null, null, erreur('Conversation introuvable', 404)];
  return [s, f, null];
}

export async function onRequestGet({ request, env, params }) {
  const [, f, err] = await charger(request, env, params);
  if (err) return err;
  return json({ fil: { ...filPublic(f), messages: f.messages } });
}

export async function onRequestPost({ request, env, params, waitUntil }) {
  const [s, f, err] = await charger(request, env, params);
  if (err) return err;
  let corps;
  try { corps = await lireJSON(request, 5000); } catch (e) { return erreur(e.message); }
  const message = texte(corps.texte, 800);
  if (!message) return erreur('La réponse est vide.');
  const g = await env.DB.get('groupe:' + f.groupe, 'json');
  const ref = !!g?.referent && String(s.email).toLowerCase() === g.referent;
  f.messages = [...f.messages, { de: 'animateurs', texte: message, le: new Date().toISOString(), par: s.nom, ...(ref ? { ref: true } : {}) }].slice(-50);
  await ecrireFil(env, f);
  if (f.abo) waitUntil(notifierAbonnement(env, f.abo, { titre: g?.nom || nomCourt(await lireParoisse(env)), corps: n(ref ? 'refRepondu' : 'animRepondu', f.l || 'fr'), url: '/#/groupe/' + f.groupe + '/ecrire' }));
  return json({ ok: true, fil: { ...filPublic(f), messages: f.messages } });
}

export async function onRequestDelete({ request, env, params }) {
  const [, f, err] = await charger(request, env, params);
  if (err) return err;
  await env.DB.delete(`fil:${f.groupe}:${f.id}`);
  await oublier(env, 'fils:' + f.groupe);
  return json({ ok: true });
}
