// Écriture dans les agendas Google (réservations des salles, 3 déc. 2026).
// Un « compte de service » Google (clé JSON installée par publier.sh dans le secret GOOGLE_SA, jamais dans le code)
// a reçu, dans le partage de chaque agenda, le droit « Apporter des modifications aux événements ».
// Jeton d'accès : JWT signé RS256 avec la clé du compte de service, échangé auprès de Google, gardé ~50 min dans KV.
const b64url = (octets) => btoa(String.fromCharCode(...new Uint8Array(octets))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const texteB64url = (s) => b64url(new TextEncoder().encode(s));

export const googleConfigure = (env) => {
  try { const sa = JSON.parse(env.GOOGLE_SA || ''); return !!(sa.client_email && sa.private_key); } catch { return false; }
};

async function cleePrivee(pem) {
  const corps = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(corps), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

export async function jetonGoogle(env, maintenant = Math.floor(Date.now() / 1000)) {
  const enCache = env.DB ? await env.DB.get('google:jeton', 'json') : null;
  if (enCache && enCache.exp > maintenant + 60) return enCache.jeton;
  const sa = JSON.parse(env.GOOGLE_SA);
  const entete = texteB64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const charge = texteB64url(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/calendar.events', aud: 'https://oauth2.googleapis.com/token', iat: maintenant, exp: maintenant + 3600 }));
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await cleePrivee(sa.private_key), new TextEncoder().encode(entete + '.' + charge));
  const jwt = entete + '.' + charge + '.' + b64url(signature);
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + jwt,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Error('Google refuse la connexion (' + (d.error_description || d.error || r.status) + ').');
  if (env.DB) await env.DB.put('google:jeton', JSON.stringify({ jeton: d.access_token, exp: maintenant + Math.min(3000, d.expires_in || 3000) }), { expirationTtl: 3000 });
  return d.access_token;
}

// Ajoute un événement ; renvoie son identifiant Google.
export async function ajouterEvenementGoogle(env, agenda, { titre, description, date, debut, fin }) {
  const jeton = await jetonGoogle(env);
  const lendemain = new Date(Date.parse(date + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
  const corps = {
    summary: titre, description,
    start: debut ? { dateTime: `${date}T${debut}:00`, timeZone: 'Europe/Paris' } : { date },
    end: debut ? { dateTime: `${date}T${fin || debut}:00`, timeZone: 'Europe/Paris' } : { date: lendemain },
  };
  if (debut && !fin) corps.end.dateTime = `${date}T${String(Math.min(23, Number(debut.slice(0, 2)) + 2)).padStart(2, '0')}${debut.slice(2)}:00`;
  const r = await fetch('https://www.googleapis.com/calendar/v3/calendars/' + encodeURIComponent(agenda) + '/events', {
    method: 'POST', headers: { Authorization: 'Bearer ' + jeton, 'Content-Type': 'application/json' }, body: JSON.stringify(corps),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.id) throw new Error(r.status === 403 || r.status === 404 ? 'l\'appli n\'a pas le droit d\'écrire dans cet agenda (partage à vérifier)' : 'Google : ' + (d.error?.message || r.status));
  return d.id;
}

export async function supprimerEvenementGoogle(env, agenda, id) {
  const jeton = await jetonGoogle(env);
  const r = await fetch('https://www.googleapis.com/calendar/v3/calendars/' + encodeURIComponent(agenda) + '/events/' + encodeURIComponent(id), {
    method: 'DELETE', headers: { Authorization: 'Bearer ' + jeton },
  });
  return r.status === 204 || r.status === 404 || r.status === 410;
}
