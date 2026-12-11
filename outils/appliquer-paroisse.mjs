// Écrit les réglages d'installation d'une paroisse (paroisse.json) dans la configuration de l'appli :
// wrangler.toml, rappels/wrangler.toml, public/config.js, manifestes et titre de la page.
// Ces fichiers ne sont donc jamais modifiés à la main : une nouvelle version du modèle les remplace,
// puis ce script y remet les réglages de la paroisse. Tout le reste se règle dans l'espace équipe.
// Usage en ligne de commande : node outils/appliquer-paroisse.mjs paroisse.json
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Champs de paroisse.json (tous non secrets). Les secrets vont dans Cloudflare, jamais ici.
export const EXEMPLE = {
  projet: 'paroisse-maville',            // nom court du projet Cloudflare : minuscules, chiffres, tirets
  adresse: '',                           // vide = https://<projet>.pages.dev ; sinon le domaine de la paroisse
  ancienneAdresse: '',                   // ancienne adresse technique à renvoyer vers l'adresse publique
  nomAppli: 'Paroisse',                  // nom affiché sous l'icône du téléphone
  couleur: '#2f4b6e',                    // couleur de la barre du téléphone et de l'écran de lancement
  administrateurs: [],                   // adresses e-mail (comptes Enoria) qui ouvrent l'espace équipe la première fois
  enoriaClientId: '',                    // « Client ID » du client Enoria (Configuration › Intégrations)
  contactNotifications: '',              // adresse e-mail de contact indiquée aux services de notification
  turnstile: '',                         // clé PUBLIQUE de l'anti-robot Cloudflare Turnstile (facultatif)
  statistiques: false,                   // true après avoir activé Analytics Engine dans Cloudflare
  compte: '',                            // identifiant du compte Cloudflare (rempli à l'installation)
  kv: '',                                // identifiant de la base de données (rempli à l'installation)
};

// paroisse.json est rempli à la main dans le navigateur : les fautes courantes sont corrigées d'elles-mêmes
// (guillemets typographiques, virgule en trop, adresse sans guillemets dans une liste) ; sinon, un message clair avec la ligne.
export function lireJSONTolerant(texte) {
  try { return JSON.parse(texte); } catch { /* on tente de réparer */ }
  const repare = texte
    .replace(/^\uFEFF/, '')
    .replace(/[\u201C\u201D\u201E\u00AB\u00BB]/g, '"')
    .replace(/,(\s*[}\]])/g, '$1')
    .replace(/([\[,]\s*)([^\s"\[\]{},][^,\]\n]*?)(\s*(?=[,\]]))/g, (m, avant, valeur, apres) => (/^(true|false|null|-?\d+(\.\d+)?)$/.test(valeur.trim()) ? m : avant + JSON.stringify(valeur.trim()) + apres));
  try { return JSON.parse(repare); } catch (e) {
    const pos = Number((String(e.message).match(/position (\d+)/) || [])[1]);
    const ligne = Number.isFinite(pos) ? repare.slice(0, pos).split('\n').length : null;
    throw new Error('paroisse.json n\'est pas écrit correctement' + (ligne ? ` (vers la ligne ${ligne})` : '') + '. Chaque texte doit être entre guillemets droits " ", par exemple : "projet": "paroisse-saint-paul", et "administrateurs": ["secretariat@saint-paul.fr"]. Chaque ligne se termine par une virgule, sauf la dernière avant }.');
  }
}

export function lireParoisse(fichier, { projetParDefaut = '' } = {}) {
  let p;
  p = lireJSONTolerant(fs.readFileSync(fichier, 'utf8'));
  p = { ...EXEMPLE, ...p };
  p.projet = String(p.projet || '').trim().toLowerCase() || projetParDefaut;
  if (!/^[a-z0-9][a-z0-9-]{0,56}[a-z0-9]$/.test(p.projet) || p.projet === 'paroisse-maville') throw new Error('Indiquez le nom court du projet (« projet ») : minuscules, chiffres et tirets, par exemple paroisse-saint-paul.');
  // Adresse technique réelle : Cloudflare ajoute un suffixe si <projet>.pages.dev est déjà pris (notée par outils/publier.mjs).
  p.pagesDev = /^https:\/\/[a-z0-9-]+\.pages\.dev$/.test(p.pagesDev || '') ? p.pagesDev : `https://${p.projet}.pages.dev`;
  p.adresseParDefaut = !String(p.adresse || '').trim();
  p.adresse = String(p.adresse || '').trim().replace(/\/+$/, '') || p.pagesDev;
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(p.adresse)) throw new Error('L\'adresse doit commencer par https:// et ne contenir que le nom du site.');
  p.administrateurs = (Array.isArray(p.administrateurs) ? p.administrateurs : String(p.administrateurs || '').split(/[,;\s]+/))
    .map((x) => String(x).trim().toLowerCase()).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
  p.enoriaClientId = String(p.enoriaClientId || '').replace(/[^0-9a-zA-Z_-]/g, '');
  // Contact indiqué aux services de notification : une adresse e-mail, sinon l'adresse de l'appli (permis par la norme).
  p.contactNotifications = String(p.contactNotifications || '').trim() || p.administrateurs[0] || '';
  p.couleur = /^#[0-9a-f]{6}$/i.test(p.couleur || '') ? p.couleur : EXEMPLE.couleur;
  p.nomAppli = String(p.nomAppli || '').trim().slice(0, 40) || 'Paroisse';
  p.ancienneAdresse = String(p.ancienneAdresse || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  p.turnstile = String(p.turnstile || '').trim();
  p.statistiques = p.statistiques === true;
  if (p.kv && !/^[0-9a-f]{32}$/.test(p.kv)) throw new Error('Identifiant de base de données (kv) invalide.');
  if (p.compte && !/^[0-9a-f]{32}$/.test(p.compte)) throw new Error('Identifiant de compte Cloudflare (compte) invalide.');
  return p;
}

const chaine = (s) => JSON.stringify(String(s ?? ''));
// Le jeu de données des statistiques porte le nom du projet (les tirets ne sont pas permis).
const jeuMesures = (p) => p.projet.replace(/-/g, '_') + '_mesures';

export function appliquer(p, racine = '.') {
  const f = (rel) => path.join(racine, rel);
  const remplacerFichier = (rel, paires) => {
    let s = fs.readFileSync(f(rel), 'utf8');
    for (const [motif, valeur] of paires) {
      if (!motif.test(s)) throw new Error(`${rel} : réglage introuvable (${motif}). Le modèle a changé : mettez à jour outils/appliquer-paroisse.mjs.`);
      s = s.replace(motif, valeur);
    }
    fs.writeFileSync(f(rel), s);
  };
  // L'adresse technique .pages.dev, d'où s'ouvrent les documents quand l'appli a un domaine à elle.
  const pagesDev = p.pagesDev;
  const adresseDocuments = p.adresse === pagesDev ? '' : pagesDev;

  fs.writeFileSync(f('wrangler.toml'), `# Fichier écrit par outils/appliquer-paroisse.mjs d'après paroisse.json : ne pas le modifier à la main.
name = ${chaine(p.projet)}
pages_build_output_dir = "public"
compatibility_date = "2026-11-01"

[vars]
ADRESSE_PUBLIQUE = ${chaine(p.adresse)}
ANCIENNE_ADRESSE = ${chaine(p.ancienneAdresse)}
ENORIA_CLIENT_ID = ${chaine(p.enoriaClientId)}
GESTION_EMAILS = ${chaine(p.administrateurs.join(','))}
VAPID_SUJET = ${chaine(p.contactNotifications ? 'mailto:' + p.contactNotifications : p.adresse)}
CF_COMPTE = ${chaine(p.compte)}
MESURES_JEU = ${chaine(jeuMesures(p))}

[[kv_namespaces]]
binding = "DB"
id = ${chaine(p.kv || 'A_REMPLIR')}
${p.statistiques ? `
# Mesure d'audience anonyme (Analytics Engine, gratuit, 3 mois) : voir lib/mesures.js.
[[analytics_engine_datasets]]
binding = "MESURES"
dataset = ${chaine(jeuMesures(p))}
` : ''}`);

  fs.writeFileSync(f('rappels/wrangler.toml'), `# Fichier écrit par outils/appliquer-paroisse.mjs d'après paroisse.json : ne pas le modifier à la main.
# Petit Worker qui déclenche le rappel la veille des séances (voir lib/rappels.js et functions/api/rappels.js).
name = ${chaine(p.projet + '-rappels')}
main = "index.js"
compatibility_date = "2026-11-01"
workers_dev = false

[vars]
ADRESSE = ${chaine(p.adresse)}

[[kv_namespaces]]
binding = "DB"
id = ${chaine(p.kv || 'A_REMPLIR')}

# Heures UTC : 16h et 17h UTC couvrent 18h à Paris en hiver comme en été (l'appli refuse avant 18h).
[triggers]
crons = ["0,15,30,45 16,17 * * *"]
`);

  const js = (v) => JSON.stringify(v).replace(/'/g, '\\u0027').replace(/^"|"$/g, "'");
  remplacerFichier('public/config.js', [
    [/^(\s*)adresse: .*,$/m, `$1adresse: ${js(p.adresse)},`],
    [/^(\s*)ancienneAdresse: .*,$/m, `$1ancienneAdresse: ${js(p.ancienneAdresse)},`],
    [/^(\s*)adresseDocuments: .*,$/m, `$1adresseDocuments: ${js(adresseDocuments)},`],
    [/^(\s*)turnstile: .*,$/m, `$1turnstile: ${js(p.turnstile)},`],
  ]);
  for (const [rel, nom] of [['public/manifest.webmanifest', p.nomAppli], ['public/manifest-equipe.webmanifest', p.nomAppli + ' – Espace équipe']]) {
    const m = JSON.parse(fs.readFileSync(f(rel), 'utf8'));
    m.name = nom;
    if (rel.endsWith('manifest.webmanifest')) m.short_name = p.nomAppli.slice(0, 20);
    m.theme_color = p.couleur; m.background_color = p.couleur;
    fs.writeFileSync(f(rel), JSON.stringify(m, null, 2) + '\n');
  }
  const html = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  remplacerFichier('public/index.html', [
    [/<title>[^<]*<\/title>/, `<title>${html(p.nomAppli)}</title>`],
    [/<meta name="apple-mobile-web-app-title" content="[^"]*">/, `<meta name="apple-mobile-web-app-title" content="${html(p.nomAppli.slice(0, 20))}">`],
  ]);
  for (const rel of ['public/index.html', 'public/equipe.html']) {
    const s = fs.readFileSync(f(rel), 'utf8').replace(/<meta name="theme-color" content="[^"]*">/g, `<meta name="theme-color" content="${p.couleur}">`);
    fs.writeFileSync(f(rel), s);
  }
}

// En ligne de commande.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const p = lireParoisse(path.resolve(process.argv[2] || 'paroisse.json'));
    appliquer(p, path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
    console.log('Réglages de la paroisse appliqués : ' + p.projet);
  } catch (e) { console.error(e.message); process.exit(1); }
}
