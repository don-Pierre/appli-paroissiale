// En-têtes de sécurité des réponses du serveur (/api, /auth, /cal — voir public/_routes.json).
// Les fichiers de l'appli reçoivent les mêmes via public/_headers.
export async function onRequest({ request, env, next }) {
  // Ancienne adresse : tout est renvoyé vers l'adresse de la paroisse (connexion, calendriers des groupes, API).
  const url = new URL(request.url);
  // Sauf les documents (feuille, pièces jointes) : l'appli les ouvre exprès depuis cette autre adresse, pour que le
  // téléphone les affiche dans une fenêtre de navigateur qu'on peut fermer, et pas dans l'appli installée (sans retour).
  const documentHorsAppli = request.method === 'GET' && /^\/api\/(feuille\/pdf|fichiers\/[0-9a-f]+|affiches\/[0-9a-f]{12})$/.test(url.pathname);
  if (env.ADRESSE_PUBLIQUE && env.ANCIENNE_ADRESSE && url.hostname === env.ANCIENNE_ADRESSE && !documentHorsAppli) {
    return Response.redirect(env.ADRESSE_PUBLIQUE + url.pathname + url.search, 308);
  }
  const r = await next();
  const reponse = new Response(r.body, r);
  reponse.headers.set('X-Content-Type-Options', 'nosniff');
  reponse.headers.set('Referrer-Policy', 'same-origin');
  reponse.headers.set('X-Frame-Options', 'DENY');
  reponse.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  reponse.headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
  return reponse;
}
