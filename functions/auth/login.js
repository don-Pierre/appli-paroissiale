// GET /auth/login : connexion de l'équipe avec son compte Enoria (OAuth2 + PKCE, client public).
import { aleatoire, b64url, cookie, erreur } from '../../lib/outils.js';
import { clientEnoria, etatInstallation } from '../../lib/installation.js';

const AUTHORIZE = 'https://web.enoria.app/oauth/authorize';

export async function onRequestGet({ request, env }) {
  const client = await clientEnoria(env);
  if (!client) {
    // Première installation pas encore faite : l'assistant explique comment créer le client Enoria.
    if ((await etatInstallation(env)).ouverte) return Response.redirect(new URL('/installation', request.url).toString(), 302);
    return erreur('Client Enoria non configuré : relancez publier.sh', 500);
  }
  const origin = new URL(request.url).origin;
  const verifier = aleatoire(48);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = aleatoire(16);

  const url = new URL(AUTHORIZE);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', client);
  url.searchParams.set('redirect_uri', origin + '/auth/callback');
  url.searchParams.set('scope', 'openid profile email groups');
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');

  const headers = new Headers({ Location: url.toString() });
  headers.append('Set-Cookie', cookie('oauth', `${state}.${verifier}`, { path: '/auth', maxAge: 600 }));
  return new Response(null, { status: 302, headers });
}
