// Réveil du rappel la veille : appelle POST /api/rappels de l'appli jusqu'à ce que tous les rappels du jour soient partis.
// Le jeton (rappels:jeton, dans la base KV partagée) prouve à l'appli que l'appel vient bien de ce Worker.
function jetonAleatoire() {
  const octets = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(octets, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function declencher(env) {
  let jeton = await env.DB.get('rappels:jeton');
  if (!jeton) { jeton = jetonAleatoire(); await env.DB.put('rappels:jeton', jeton); }
  // 40 appels au plus (limite de 50 sous-requêtes de l'offre gratuite) : 8 rappels par appel, soit 320 par réveil.
  for (let n = 0; n < 40; n++) {
    const r = await fetch(env.ADRESSE + '/api/rappels', { method: 'POST', headers: { 'X-Rappels': jeton } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.fini) return d;
  }
  return { fini: false };
}

export default {
  async scheduled(evenement, env, ctx) {
    ctx.waitUntil(declencher(env));
  },
};
