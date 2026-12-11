// /api/installation : assistant de première installation (voir lib/installation.js).
// GET : la page est-elle ouverte ? POST { code, action: 'verifier' } : le code est-il bon ?
// POST { code, nom, nomCourt, ville, couleur, administrateurs, enoriaClientId } : enregistre les premiers réglages.
import { json, erreur, lireJSON, texte, listeEmails, lireGestionAjoutes } from '../../../lib/outils.js';
import { etatInstallation, verifierCode } from '../../../lib/installation.js';
import { lireParoisse } from '../../../lib/paroisse.js';

const MESSAGES = { faux: 'Ce code n\'est pas le bon. Il est affiché à la fin de l\'installation, sur GitHub.', trop: 'Trop d\'essais aujourd\'hui. Réessayez demain.', fermee: 'L\'installation est déjà terminée : connectez-vous à l\'espace équipe.' };

export async function onRequestGet({ request, env }) {
  const e = await etatInstallation(env);
  if (!e.ouverte) return json({ ouverte: false });
  const p = await lireParoisse(env);
  return json({ ouverte: true, adresse: new URL(request.url).origin, paroisse: { nom: p.nom, nomCourt: p.nomCourt, ville: p.ville, couleur: p.couleur },
    clientEnregistre: !!(await env.DB.get('installation:enoria')) });
}

export async function onRequestPost({ request, env }) {
  let corps;
  try { corps = await lireJSON(request); } catch (e) { return erreur(e.message); }
  const v = await verifierCode(env, request, corps.code);
  if (v !== 'ok') return erreur(MESSAGES[v], v === 'fermee' ? 410 : 403);
  if (corps.action === 'verifier') {
    // Le code est bon : on peut montrer les adresses déjà enregistrées (reprise d'une installation commencée).
    return json({ ok: true, administrateurs: await lireGestionAjoutes(env) });
  }

  const nom = texte(corps.nom, 120).trim();
  const nomCourt = texte(corps.nomCourt, 30).trim();
  const ville = texte(corps.ville, 80).trim();
  const couleur = String(corps.couleur || '').trim();
  const administrateurs = [...new Set(listeEmails(Array.isArray(corps.administrateurs) ? corps.administrateurs.join(' ') : corps.administrateurs))].slice(0, 10);
  const client = String(corps.enoriaClientId || '').trim();
  if (!nom) return erreur('Indiquez le nom de la paroisse.');
  if (couleur && !/^#[0-9a-f]{6}$/i.test(couleur)) return erreur('Couleur invalide.');
  if (!administrateurs.length) return erreur('Indiquez au moins une adresse : celle de votre compte Enoria.');
  const garder = client === '__garder__' && !!(await env.DB.get('installation:enoria'));
  if (!garder && !/^[0-9a-zA-Z_-]{8,80}$/.test(client)) return erreur('Le « Client ID » donné par Enoria est introuvable ou incomplet : copiez-le en entier.');

  const p = await lireParoisse(env);
  const suite = { ...p, nom, nomCourt, ville: ville || p.ville, couleur: couleur || p.couleur,
    // L'icône du téléphone porte le nom court et la couleur choisis ici (functions/manifest.webmanifest.js).
    manifeste: true, maj: { par: 'Installation', le: new Date().toISOString() } };
  await env.DB.put('paroisse', JSON.stringify(suite));
  await env.DB.put('equipe:gestion', JSON.stringify([...new Set([...(await lireGestionAjoutes(env)), ...administrateurs])]));
  if (!garder) await env.DB.put('installation:enoria', client);
  return json({ ok: true });
}
