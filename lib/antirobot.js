// Protection anti-robot des envois anonymes (Cloudflare Turnstile, gratuit).
// Inactive tant que le secret TURNSTILE_SECRET n'est pas installé (voir publier.sh) : tout passe alors.
import { erreur } from './outils.js';

export async function verifierAntiRobot(request, env, corps) {
  if (!env.TURNSTILE_SECRET) return null;
  const brut = corps.antirobot || corps['cf-turnstile-response'];
  const jeton = typeof brut === 'string' ? brut.slice(0, 2048) : '';
  if (!jeton) return erreur('Vérification anti-robot manquante : rechargez la page et réessayez.', 403);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: jeton, remoteip: request.headers.get('CF-Connecting-IP') || '' }),
    });
    const d = await r.json();
    if (d.success) return null;
  } catch { /* service indisponible : on refuse par prudence */ }
  return erreur('La vérification anti-robot a échoué : rechargez la page et réessayez.', 403);
}
