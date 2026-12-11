// Notifications Web Push (RFC 8291 : chiffrement aes128gcm ; RFC 8292 : VAPID).
// Aucune bibliothèque externe : tout passe par WebCrypto, disponible dans Cloudflare Workers.
import { mesurer } from './mesures.js';
import { b64url, deb64url, droits , lirePrefs } from './outils.js';

const enc = new TextEncoder();
const concat = (...parts) => {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
};

async function hkdf(salt, ikm, info, longueur) {
  const cle = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, cle, longueur * 8));
}

// Clé publique VAPID (point non compressé, base64url) à partir de la clé privée JWK.
export function clePubliqueVapid(jwkTexte) {
  const jwk = JSON.parse(jwkTexte);
  return b64url(concat(new Uint8Array([4]), deb64url(jwk.x), deb64url(jwk.y)));
}

// Le jeton VAPID est le même pour tous les téléphones d'un même service (Google, Apple, Mozilla) :
// on le calcule une fois par heure et par service au lieu d'une fois par téléphone.
const jetons = new Map();
async function jetonVapid(jwkTexte, audience, sujet) {
  const memo = jetons.get(audience);
  if (memo && memo.expire > Date.now()) return memo.jeton;
  const jeton = await calculerJeton(jwkTexte, audience, sujet);
  jetons.set(audience, { jeton, expire: Date.now() + 3600 * 1000 });
  return jeton;
}
async function calculerJeton(jwkTexte, audience, sujet) {
  const jwk = JSON.parse(jwkTexte);
  const cle = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const entete = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const corps = b64url(enc.encode(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: sujet })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, cle, enc.encode(entete + '.' + corps));
  return entete + '.' + corps + '.' + b64url(sig);
}

// Chiffre un message pour un abonnement { endpoint, keys: { p256dh, auth } }.
export async function chiffrer(abonnement, texte) {
  const uaPublic = deb64url(abonnement.keys.p256dh);
  const authSecret = deb64url(abonnement.keys.auth);

  const paire = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', paire.publicKey));
  const uaCle = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const partage = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaCle }, paire.privateKey, 256));

  const ikm = await hkdf(authSecret, partage, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sel, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(sel, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const cleAes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const clair = concat(enc.encode(texte), new Uint8Array([2]));
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, cleAes, clair));

  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return concat(sel, rs, new Uint8Array([asPublic.length]), asPublic, chiffre);
}

// Envoie une notification. Renvoie le statut HTTP du service de push (201 = ok ; 404/410 = abonnement mort).
export async function envoyer(env, abonnement, message) {
  const audience = new URL(abonnement.endpoint).origin;
  const jwt = await jetonVapid(env.VAPID_JWK, audience, env.VAPID_SUJET || 'mailto:secretariat@paroisse.invalid');
  const corps = await chiffrer(abonnement, JSON.stringify(message));
  const r = await fetch(abonnement.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${clePubliqueVapid(env.VAPID_JWK)}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      // « high » : livraison immédiate avec bandeau. Avec « normal », l'iPhone (service Apple, priorité 5) peut retarder
      // la notification jusqu'au réveil du téléphone et la ranger sans bandeau (constaté le 3 déc. 2026).
      Urgency: 'high',
    },
    body: corps,
  });
  // Statistiques : notification bien remise au service de push (paroissiens ou équipe), sans rien sur le destinataire.
  if (r.status === 201) mesurer(env, 'envoi', String(message?.url || '').startsWith('/equipe') ? 'equipe' : 'paroissiens');
  return r.status;
}

export async function cleAbonnement(endpoint) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode(endpoint));
  return 'abo:' + b64url(h).slice(0, 32);
}

// Envoie à tous les téléphones qui suivent ce groupe ; supprime les abonnements expirés.
// (Remplacée par l'envoi par lots de lib/diffusion.js, gardée pour les petits envois.)
export async function notifierGroupe(env, groupeId, message) {
  if (!env.VAPID_JWK) return { envoyes: 0, raison: 'notifications non configurées' };
  let envoyes = 0, echecs = 0, cursor;
  do {
    const r = await env.DB.list({ prefix: 'abo:', cursor });
    for (const k of r.keys) {
      if (!(k.metadata?.groupes || []).includes(groupeId)) continue;
      // L'abonnement est en général dans les métadonnées : pas de lecture supplémentaire (quota Cloudflare).
      const m = k.metadata;
      const abo = m.e && m.k && m.a ? { endpoint: m.e, keys: { p256dh: m.k, auth: m.a } } : await env.DB.get(k.name, 'json');
      if (!abo) continue;
      try {
        const statut = await envoyer(env, abo, message);
        if (statut === 404 || statut === 410) await env.DB.delete(k.name);
        else if (statut < 300) envoyes++;
        else echecs++;
      } catch { echecs++; /* on continue avec les autres */ }
    }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return { envoyes, echecs };
}

// Prévient les appareils du secrétariat et des prêtres qui ont activé l'alerte « nouvelle demande ».
// Les droits de la personne sont relus avant chaque envoi : une adresse retirée de GESTION_EMAILS ne reçoit plus rien
// (et son abonnement est supprimé). Le message ne contient aucune donnée personnelle (écran verrouillé).
export async function notifierEquipe(env, message, { pourUneDemandeNouvelle = true, intention = false } = {}) {
  if (!env.VAPID_JWK) return { envoyes: 0 };
  let envoyes = 0, cursor;
  do {
    const r = await env.DB.list({ prefix: 'aboeq:', cursor });
    for (const k of r.keys) {
      const abo = await env.DB.get(k.name, 'json');
      if (!abo) continue;
      if (!abo.email) { await env.DB.delete(k.name); continue; }
      const d = await droits(env, abo.email);
      // Une adresse sortie de l'équipe perd son abonnement ; un animateur le garde (pour les messages des parents), sans recevoir les demandes.
      if (!d.equipe) { await env.DB.delete(k.name); continue; }
      if (!d.demandes) continue;
      // Qui a choisi « seulement les demandes qui me sont confiées » ne reçoit pas chaque nouvelle demande.
      if (pourUneDemandeNouvelle && (await lirePrefs(env, abo.email)).notifs === 'confiees') continue;
      // Intentions de prière : prévenu sauf si la personne a décoché « les intentions de prière ».
      if (intention && (await lirePrefs(env, abo.email)).intentions === false) continue;
      try {
        const statut = await envoyer(env, abo, message);
        if (statut === 404 || statut === 410) await env.DB.delete(k.name);
        else if (statut < 300) envoyes++;
      } catch { /* on continue */ }
    }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return { envoyes };
}

// Prévient une personne précise du secrétariat ou des prêtres (ex. une demande qui lui est confiée). Message sans contenu.
export async function notifierPersonne(env, email, message) {
  if (!env.VAPID_JWK || !email) return { envoyes: 0 };
  if (!(await droits(env, email)).gestion) return { envoyes: 0 };
  let envoyes = 0, cursor;
  do {
    const r = await env.DB.list({ prefix: 'aboeq:', cursor });
    for (const k of r.keys) {
      const abo = await env.DB.get(k.name, 'json');
      if (abo?.email !== email) continue;
      try { const statut = await envoyer(env, abo, message); if (statut === 404 || statut === 410) await env.DB.delete(k.name); else if (statut < 300) envoyes++; } catch { /* on continue */ }
    }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return { envoyes };
}

// Prévient les animateurs d'un groupe (appareils qui ont activé l'alerte dans l'espace équipe) : nouveau message
// d'un parent. Droits relus avant chaque envoi ; message sans contenu (écran verrouillé).
export async function notifierAnimateurs(env, groupeId, message) {
  if (!env.VAPID_JWK) return { envoyes: 0 };
  let envoyes = 0, cursor;
  do {
    const r = await env.DB.list({ prefix: 'aboeq:', cursor });
    for (const k of r.keys) {
      const abo = await env.DB.get(k.name, 'json');
      if (!abo?.email) continue;
      if (!(await droits(env, abo.email)).groupes.includes(groupeId)) continue;
      try {
        const statut = await envoyer(env, abo, message);
        if (statut === 404 || statut === 410) await env.DB.delete(k.name);
        else if (statut < 300) envoyes++;
      } catch { /* on continue */ }
    }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return { envoyes };
}

// Prévient un seul téléphone (celui du parent qui a écrit), s'il est abonné aux notifications.
export async function notifierAbonnement(env, cleAbo, message) {
  if (!env.VAPID_JWK || !/^abo:[\w-]{32}$/.test(cleAbo || '')) return false;
  const abo = await env.DB.get(cleAbo, 'json');
  if (!abo) return false;
  try { return (await envoyer(env, abo, message)) < 300; } catch { return false; }
}
