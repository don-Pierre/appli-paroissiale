// /logo.webp : le logo choisi dans l'espace équipe (Réglages › Identité), sinon le fichier d'installation (public/logo.webp).
export async function onRequestGet({ request, env, next }) {
  const type = env.DB ? await env.DB.get('paroisse:logo:type') : null;
  if (!type) return next();
  const corps = await env.DB.get('paroisse:logo', 'arrayBuffer');
  if (!corps) return next();
  return new Response(corps, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=300' } });
}
