// GET /auth/callback : Enoria renvoie ici après la connexion. On crée une session de 30 jours.
// Les jetons Enoria ne sont pas conservés : seules l'identité et les droits utiles sont gardés.
import { lireCookie, cookie, signer, deb64url, DUREES, droits , retenirNom } from '../../lib/outils.js';
import { clientEnoria, terminerInstallation } from '../../lib/installation.js';

const TOKEN = 'https://web.enoria.app/oauth/token';
const ISSUER = 'https://web.enoria.app';

function echec(message) {
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Connexion impossible</title><link rel="stylesheet" href="/app.css"></head><body><main class="page">
<h1>Connexion impossible</h1><p>${message.replace(/[<>&]/g, '')}</p><p><a class="bouton" href="/equipe">Réessayer</a></p></main></body></html>`;
  const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  headers.append('Set-Cookie', cookie('oauth', '', { path: '/auth', maxAge: 0 }));
  return new Response(html, { status: 400, headers });
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  // Message fixe : on ne reprend pas le texte renvoyé dans l'adresse (il pourrait être falsifié).
  if (url.searchParams.get('error')) return echec('Enoria a refusé la connexion. Réessayez, ou contactez le secrétariat.');
  if (!env.SECRET) return echec('Secret de session manquant : relancez publier.sh.');

  const client = await clientEnoria(env);
  if (!client) return echec('Client Enoria non configuré.');
  const [state, verifier] = (lireCookie(request, 'oauth') || '').split('.');
  if (!state || state !== url.searchParams.get('state')) return echec('La connexion a expiré. Recommencez.');

  const r = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: url.searchParams.get('code') || '',
      redirect_uri: url.origin + '/auth/callback',
      client_id: client,
      code_verifier: verifier,
    }),
  });
  let jeton;
  try { jeton = await r.json(); } catch { jeton = null; }
  if (!r.ok || !jeton?.id_token) return echec('Enoria n\'a pas validé la connexion (' + (jeton?.error || r.status) + ').');

  // id_token reçu directement d'Enoria en HTTPS : on contrôle émetteur, destinataire et date.
  let id;
  try { id = JSON.parse(new TextDecoder().decode(deb64url(jeton.id_token.split('.')[1]))); } catch { return echec('Réponse Enoria illisible.'); }
  const aud = Array.isArray(id.aud) ? id.aud : [id.aud];
  if (id.iss !== ISSUER || !aud.includes(client) || (id.exp && id.exp < Date.now() / 1000)) {
    return echec('Réponse Enoria non conforme.');
  }

  const email = String(id.email || '').toLowerCase();
  // Verrou : seules les adresses autorisées entrent, quel que soit le rôle dans Enoria.
  // (Pas de contrôle de « email_verified » : Enoria ne confirme pas les adresses et renvoie toujours « non confirmée ».
  //  La protection repose sur la liste des adresses autorisées et sur le lien adresse ↔ compte Enoria ci-dessous.)
  const d = await droits(env, email);
  if (!d.equipe) return echec(`Ce compte Enoria (${email || 'sans e-mail'}) n'a pas accès à l'espace équipe. Demandez au secrétariat de vous ajouter.`);
  // Chaque adresse autorisée reste liée au premier compte Enoria qui l'a utilisée : un autre compte
  // portant la même adresse (créé ailleurs dans Enoria) est refusé.
  if (!id.sub) return echec('Réponse Enoria incomplète.');
  const lie = await env.DB.get('equipe:compte:' + email);
  if (lie && lie !== String(id.sub)) return echec('Cette adresse est déjà liée à un autre compte Enoria. Demandez au secrétariat de la réinitialiser.');
  if (!lie) await env.DB.put('equipe:compte:' + email, String(id.sub));
  const session = {
    sub: id.sub,
    nom: id.name || [id.given_name, id.family_name].filter(Boolean).join(' ') || email,
    email,
    gestion: d.gestion,
    exp: Math.floor(Date.now() / 1000) + DUREES.session,
  };

  await retenirNom(env, email, session.nom);
  // Première connexion réussie du secrétariat ou d'un prêtre : l'assistant d'installation se ferme pour toujours.
  if (d.gestion) await terminerInstallation(env);
  const headers = new Headers({ Location: '/equipe' });
  headers.append('Set-Cookie', cookie('session', await signer(session, env.SECRET), { path: '/', maxAge: DUREES.session }));
  headers.append('Set-Cookie', cookie('oauth', '', { path: '/auth', maxAge: 0 }));
  return new Response(null, { status: 302, headers });
}
