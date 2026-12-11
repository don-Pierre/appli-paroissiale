import { emailsClerge } from './paroisse.js';
// Outils communs aux fonctions Cloudflare Pages.

export const JOUR = 86400;
export const DUREES = {
  demande: 180 * JOUR,   // RDV, bénédiction, contact : 6 mois
  intention: 90 * JOUR,  // intentions de prière : 3 mois
  session: 30 * JOUR,    // connexion de l'équipe : 30 jours
};

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export function erreur(message, status = 400) {
  return json({ erreur: message }, status);
}

export async function lireJSON(request, max = 20000) {
  const type = request.headers.get('Content-Type') || '';
  if (!type.includes('application/json')) throw new Error('Format attendu : JSON');
  const texte = await request.text();
  if (texte.length > max) throw new Error('Envoi trop volumineux');
  const d = JSON.parse(texte);
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('Format attendu : un objet JSON');
  return d;
}

// Texte propre : chaîne, sans caractères de contrôle, longueur bornée.
export function texte(v, max = 500) {
  if (v === undefined || v === null) return '';
  return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

export function nouvelId() {
  const a = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

// Clé triée du plus récent au plus ancien.
export function cleRecente() {
  return String(9999999999999 - Date.now()).padStart(13, '0') + '-' + nouvelId();
}

// ---------- Base64url ----------
export function b64url(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function deb64url(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  s += '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function aleatoire(n = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(n)));
}

// ---------- Cookies ----------
export function lireCookie(request, nom) {
  const m = (request.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + nom + '=([^;]+)'));
  return m ? m[1] : null;
}

export function cookie(nom, valeur, { path = '/', maxAge } = {}) {
  let c = `${nom}=${valeur}; Path=${path}; HttpOnly; Secure; SameSite=Lax`;
  if (maxAge !== undefined) c += `; Max-Age=${maxAge}`;
  return c;
}

// ---------- Session de l'équipe (cookie signé HMAC) ----------
async function cleHmac(secret) {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function signer(donnees, secret) {
  const corps = b64url(new TextEncoder().encode(JSON.stringify(donnees)));
  const sig = await crypto.subtle.sign('HMAC', await cleHmac(secret), new TextEncoder().encode(corps));
  return corps + '.' + b64url(sig);
}

export async function verifier(jeton, secret) {
  if (!jeton || !secret) return null;
  const [corps, sig] = jeton.split('.');
  if (!corps || !sig) return null;
  let ok = false;
  try {
    ok = await crypto.subtle.verify('HMAC', await cleHmac(secret), deb64url(sig), new TextEncoder().encode(corps));
  } catch { return null; }
  if (!ok) return null;
  try {
    const d = JSON.parse(new TextDecoder().decode(deb64url(corps)));
    if (!d.exp || d.exp < Math.floor(Date.now() / 1000)) return null;
    return d;
  } catch { return null; }
}

export async function session(request, env) {
  return verifier(lireCookie(request, 'session'), env.SECRET);
}

// ---------- Droits de l'équipe (verrou) ----------
// Seules les adresses listées ont accès, quel que soit leur rôle dans Enoria :
//  - secrétariat et prêtres (voient les demandes) : GESTION_EMAILS (wrangler.toml, liste fixe)
//    + les adresses ajoutées dans l'espace équipe › Réglages (clé KV equipe:gestion) ;
//  - membres de l'équipe (liste gérée dans l'espace équipe › Réglages) : groupes, dates, coups de main.
// Les droits sont relus à chaque requête : une adresse retirée perd l'accès aussitôt.
export const listeEmails = (txt) => String(txt || '').toLowerCase().split(/[,;\s]+/).filter((x) => x.includes('@'));
export async function lireMembres(env) {
  const l = env.DB ? await env.DB.get('equipe:membres', 'json') : null;
  return Array.isArray(l) ? l : [];
}
// Secrétariat et prêtres : la liste fixe du serveur, plus celle tenue dans les Réglages.
export async function lireGestionAjoutes(env) {
  const l = env.DB ? await env.DB.get('equipe:gestion', 'json') : null;
  return Array.isArray(l) ? l : [];
}
// Accueil : bénévoles du secrétariat (demandes, intentions, planning de la salle ; ni réglages, ni annonces, ni sondages, ni accès).
export async function lireAccueil(env) {
  const l = env.DB ? await env.DB.get('equipe:accueil', 'json') : null;
  return Array.isArray(l) ? l : [];
}
export async function lireGestion(env) {
  return [...new Set([...listeEmails(env.GESTION_EMAILS), ...(await lireGestionAjoutes(env))])];
}
// Nom affiché de chaque membre de l'équipe (repris de son compte Enoria à la connexion), pour « Confier à ».
export async function lireNoms(env) { return (env.DB && (await env.DB.get('equipe:noms', 'json'))) || {}; }
export async function retenirNom(env, email, nom) {
  if (!env.DB || !email || !nom) return;
  const noms = await lireNoms(env);
  if (noms[email] === nom) return;
  noms[email] = String(nom).slice(0, 80);
  await env.DB.put('equipe:noms', JSON.stringify(noms));
}
// Préférences de notification d'une personne de l'équipe : « toutes » les nouvelles demandes, ou seulement celles qui lui sont « confiees ».
export async function lirePrefs(env, email) { return { notifs: 'toutes', intentions: true, ...((env.DB && (await env.DB.get('equipe:prefs:' + email, 'json'))) || {}) }; }

export async function droits(env, email) {
  const e = String(email || '').toLowerCase();
  if (!e) return { equipe: false, gestion: false, accueil: false, demandes: false, groupes: [] };
  const gestion = (await lireGestion(env)).includes(e);
  const accueil = !gestion && (await lireAccueil(env)).includes(e);
  // Animateurs : adresses inscrites dans un groupe (table tenue par lib/groupes.js).
  const table = env.DB ? (await env.DB.get('equipe:animateurs', 'json')) || {} : {};
  // Référent rangé « §adresse » : valable pour le secrétariat et les prêtres, et pour les prêtres et diacres de la liste (Réglages).
  const refValable = Array.isArray(table['§' + e]) && (gestion || (await emailsClerge(env)).includes(e));
  const groupes = [...new Set([...(Array.isArray(table[e]) ? table[e] : []), ...(refValable ? table['§' + e] : [])])];
  const membre = !gestion && (await lireMembres(env)).includes(e);
  return { gestion, accueil, membre, demandes: gestion || accueil, groupes, equipe: gestion || accueil || groupes.length > 0 || membre };
}

// Un groupe se gère par le secrétariat et les prêtres, ou par ses propres animateurs.
// Les membres de l'équipe (Réglages) gèrent aussi tous les groupes (point ouvert 4 de CLAUDE.md), sans voir les absences.
export const peutGererGroupe = (s, groupeId) => !!s && (s.gestion || s.membre || (s.groupes || []).includes(groupeId));
// Absences (prénom et motif) : seulement le secrétariat, les prêtres et les animateurs du groupe.
export const voitAbsences = (s, groupeId) => !!s && (s.gestion || (s.groupes || []).includes(groupeId));

// Renvoie [session, null] ou [null, réponse d'erreur].
export async function exigeEquipe(request, env) {
  const s = await session(request, env);
  if (!s) return [null, erreur('Connexion nécessaire', 401)];
  const d = await droits(env, s.email);
  if (!d.equipe) return [null, erreur('Votre compte n\'a plus accès à l\'espace équipe.', 403)];
  // La session doit venir du compte Enoria lié à cette adresse (voir auth/callback.js).
  const lie = env.DB ? await env.DB.get('equipe:compte:' + String(s.email).toLowerCase()) : null;
  if (!lie || lie !== String(s.sub)) return [null, erreur('Votre compte n\'a plus accès à l\'espace équipe.', 403)];
  return [{ ...s, gestion: d.gestion, accueil: d.accueil, membre: d.membre, demandes: d.demandes, groupes: d.groupes }, null];
}

// Demandes, intentions, planning de la salle : secrétariat et prêtres, et bénévoles de l'accueil.
export async function exigeDemandes(request, env) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return [null, err];
  if (!s.demandes) return [null, erreur('Réservé au secrétariat et à l\'accueil', 403)];
  return [s, null];
}

export async function exigeGestion(request, env) {
  const [s, err] = await exigeEquipe(request, env);
  if (err) return [null, err];
  if (!s.gestion) return [null, erreur('Réservé au secrétariat et aux prêtres', 403)];
  return [s, null];
}

// ---------- Dates ----------
// Les séances sont stockées en heure de Paris, au format "AAAA-MM-JJTHH:MM".
export function maintenantParis() {
  const f = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  return f.format(new Date()).replace(' ', 'T');
}

export function dateValide(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s);
}

// Expiration KV (secondes epoch) à partir d'une date locale + marge en jours.
export function expirationApres(dateLocale, margeJours) {
  const t = Date.parse(dateLocale + ':00Z');
  if (Number.isNaN(t)) return Math.floor(Date.now() / 1000) + 90 * JOUR;
  return Math.max(Math.floor(t / 1000) + margeJours * JOUR, Math.floor(Date.now() / 1000) + 2 * JOUR);
}

export function verifierKV(env) {
  if (!env.DB) throw new Error("Base de données non reliée (KV « DB » manquant) : relancez publier.sh");
}
