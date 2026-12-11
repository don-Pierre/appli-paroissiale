// GET /auth/logout : déconnexion de l'équipe.
import { cookie } from '../../lib/outils.js';

export async function onRequestGet() {
  const headers = new Headers({ Location: '/equipe' });
  headers.append('Set-Cookie', cookie('session', '', { path: '/', maxAge: 0 }));
  return new Response(null, { status: 302, headers });
}
