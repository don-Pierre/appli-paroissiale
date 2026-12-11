// Assistant de première installation (demande de Pierre, 11 déc. 2026) : un confrère qui installe l'appli règle lui-même,
// depuis l'appli (/installation), le nom, la couleur, les adresses du secrétariat et le client Enoria, sans toucher à GitHub.
// La page s'ouvre avec un code à usage unique (KV installation:code, créé par outils/publier.mjs et affiché à la fin de
// l'installation) ; elle se ferme pour toujours dès la première connexion réussie d'une personne du secrétariat.
// Une installation qui a déjà son client Enoria dans sa configuration (ENORIA_CLIENT_ID) n'a jamais cette page.
import { empreinte } from './sondages.js';

// Client Enoria : celui de la configuration, sinon celui saisi dans l'assistant.
export async function clientEnoria(env) {
  if (env.ENORIA_CLIENT_ID) return env.ENORIA_CLIENT_ID;
  return (env.DB && (await env.DB.get('installation:enoria'))) || '';
}

export async function etatInstallation(env) {
  if (env.ENORIA_CLIENT_ID || !env.DB) return { ouverte: false };
  const [code, terminee] = await Promise.all([env.DB.get('installation:code'), env.DB.get('installation:terminee')]);
  return { ouverte: !!code && !terminee, code: code || '' };
}

const normaliser = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function egaux(a, b) {
  if (a.length !== b.length || !a.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// « ok », « faux », « trop » (20 essais faux par jour et par connexion) ou « fermee ».
export async function verifierCode(env, request, donne) {
  const e = await etatInstallation(env);
  if (!e.ouverte) return 'fermee';
  const cle = 'limite:installation:' + ((await empreinte(env, request, 'installation' + new Date().toISOString().slice(0, 10))) || 'inconnu');
  const essais = Number(await env.DB.get(cle)) || 0;
  if (essais >= 20) return 'trop';
  if (egaux(normaliser(donne), normaliser(e.code))) return 'ok';
  await env.DB.put(cle, String(essais + 1), { expirationTtl: 2 * 86400 });
  return 'faux';
}

// Première connexion réussie d'une personne du secrétariat : l'assistant se ferme.
export async function terminerInstallation(env) {
  const e = await etatInstallation(env);
  if (!e.ouverte) return;
  await env.DB.put('installation:terminee', new Date().toISOString());
  await env.DB.delete('installation:code');
}
