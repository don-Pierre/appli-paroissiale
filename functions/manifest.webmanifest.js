// Manifeste de l'appli (nom sous l'icône du téléphone, couleurs) : le fichier public/manifest.webmanifest,
// sauf pour une paroisse installée avec l'assistant (KV paroisse.manifeste) : son nom court et sa couleur, réglables
// ensuite dans l'espace équipe › Réglages › Identité. Une installation sans assistant garde son fichier tel quel.
export async function onRequestGet({ request, env }) {
  const fichier = await env.ASSETS.fetch(request);
  let p = null;
  try { p = env.DB ? await env.DB.get('paroisse', 'json') : null; } catch { p = null; }
  if (!p || !p.manifeste || !fichier.ok) return fichier;
  const m = await fichier.json();
  const nom = (p.nomCourt || p.nom || '').trim();
  if (nom) { m.name = (p.nom || nom).slice(0, 60); m.short_name = nom.slice(0, 20); }
  if (/^#[0-9a-f]{6}$/i.test(p.couleur || '')) { m.theme_color = p.couleur; m.background_color = p.couleur; }
  return new Response(JSON.stringify(m), { headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-cache' } });
}
