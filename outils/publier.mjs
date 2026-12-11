// Installe (si besoin) puis publie l'appli d'une paroisse sur son compte Cloudflare, d'après son fichier paroisse.json.
// Le même script sert :
//   - chaque nuit, depuis le dépôt GitHub de la paroisse (mise à jour automatique, voir depot-paroisse/) ;
//   - depuis un ordinateur, par publier.sh (installation à la main).
// Usage : node outils/publier.mjs --paroisse <paroisse.json> [--icones <dossier>] [--evenement schedule|workflow_dispatch|push|local] [--etape preparer]
// Il se lance depuis le dossier du modèle (celui qui contient public/, functions/, lib/, rappels/).
// Aucun secret n'est jamais écrit dans un fichier ni affiché : les secrets passent directement dans Cloudflare.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFileSync, spawnSync } from 'child_process';
import { appliquer, lireParoisse } from './appliquer-paroisse.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((l, a, i, t) => (a.startsWith('--') ? [...l, [a.slice(2), t[i + 1]]] : l), []));
const FICHIER = path.resolve(args.paroisse || 'paroisse.json');
const ICONES = args.icones ? path.resolve(args.icones) : null;
const EVENEMENT = args.evenement || 'local';
const RESUME = process.env.GITHUB_STEP_SUMMARY || null;
const lignesResume = [];
const dire = (t) => { console.log(t); lignesResume.push(t); };
const finir = (code) => { if (RESUME) fs.appendFileSync(RESUME, lignesResume.join('\n\n') + '\n'); process.exit(code); };

// wrangler, sans jamais afficher ce qu'on lui donne sur l'entrée (les secrets passent par là).
function wrangler(arguments_, { entree, dossier = '.', echec = 'arret' } = {}) {
  const r = spawnSync('npx', ['--yes', 'wrangler@4', ...arguments_], { cwd: dossier, input: entree, encoding: 'utf8', env: process.env, maxBuffer: 50e6 });
  if (r.status !== 0 && echec === 'arret') {
    console.error((r.stdout || '') + (r.stderr || ''));
    throw new Error('Échec de : wrangler ' + arguments_.slice(0, 3).join(' '));
  }
  return { ok: r.status === 0, sortie: (r.stdout || '') + (r.stderr || '') };
}

async function principal() {
  // Sur GitHub, le nom du projet reprend celui du dépôt de la paroisse (rien à écrire dans paroisse.json).
  const depot = (process.env.GITHUB_REPOSITORY || '').split('/')[1] || '';
  const p = lireParoisse(FICHIER, { projetParDefaut: depot.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) });
  const projetLu = (() => { try { return !!JSON.parse(fs.readFileSync(FICHIER, 'utf8')).projet; } catch { return true; } })();
  let reglagesChanges = !projetLu;
  const versionModele = fs.readFileSync('public/version.txt', 'utf8').trim();

  // 1. Chaque nuit : rien à faire si la version en ligne est déjà celle du modèle.
  if (EVENEMENT === 'schedule') {
    let enLigne = '';
    try { const r = await fetch(p.adresse + '/version.txt', { cache: 'no-store' }); if (r.ok) enLigne = (await r.text()).trim(); } catch { /* pas encore en ligne */ }
    if (enLigne === versionModele) { dire(`Déjà à jour (version ${versionModele}).`); finir(0); }
    dire(`Nouvelle version à publier : ${versionModele} (en ligne : ${enLigne || 'aucune'}).`);
  }

  // 2. Compte Cloudflare : donné par GitHub (CLOUDFLARE_ACCOUNT_ID) ou lu dans la connexion de wrangler.
  if (!p.compte) {
    p.compte = process.env.CLOUDFLARE_ACCOUNT_ID || (wrangler(['whoami']).sortie.match(/[0-9a-f]{32}/) || [])[0] || '';
    if (!/^[0-9a-f]{32}$/.test(p.compte)) throw new Error('Compte Cloudflare introuvable : vérifiez CLOUDFLARE_ACCOUNT_ID.');
    reglagesChanges = true;
  }
  process.env.CLOUDFLARE_ACCOUNT_ID = p.compte;

  // 3. Base de données (KV) : retrouvée par son nom, ou créée.
  if (!p.kv) {
    const nom = p.projet + '-donnees';
    let liste = [];
    // La liste est en JSON, parfois précédée d'avertissements (« ▲ [WARNING] … ») : on prend la ligne qui commence par « [ ».
    const sortie = wrangler(['kv', 'namespace', 'list']).sortie;
    const debut = sortie.search(/^\[/m);
    try { liste = debut >= 0 ? JSON.parse(sortie.slice(debut).replace(/\][^\]]*$/, ']')) : []; } catch { liste = []; }
    const existante = liste.find((n) => n.title === nom);
    if (existante) p.kv = existante.id;
    else {
      const sortie = wrangler(['kv', 'namespace', 'create', nom]).sortie;
      p.kv = (sortie.match(/[0-9a-f]{32}/) || [])[0] || '';
    }
    if (!p.kv) throw new Error('Impossible de créer la base de données (KV).');
    dire('Base de données prête.');
    reglagesChanges = true;
  }
  // Les réglages complétés (compte, base, adresse réelle) sont gardés dans paroisse.json, sans les champs calculés.
  const ecrireReglages = () => { const { adresseParDefaut, ...garder } = p; if (adresseParDefaut) garder.adresse = ''; fs.writeFileSync(FICHIER, JSON.stringify(garder, null, 2) + '\n'); };
  if (reglagesChanges) ecrireReglages();

  // 4. Projet Cloudflare Pages (« already exists » est normal).
  wrangler(['pages', 'project', 'create', p.projet, '--production-branch', 'production'], { echec: 'continuer' });
  // Adresse réellement donnée par Cloudflare (un suffixe est ajouté si <projet>.pages.dev est déjà pris ailleurs).
  const ligne = wrangler(['pages', 'project', 'list'], { echec: 'continuer' }).sortie.split('\n').find((l) => new RegExp('[│|]\\s*' + p.projet + '\\s*[│|]').test(l)) || '';
  const domaine = (ligne.match(/[a-z0-9-]+\.pages\.dev/) || [])[0];
  if (domaine && 'https://' + domaine !== p.pagesDev) {
    p.pagesDev = 'https://' + domaine;
    if (p.adresseParDefaut) p.adresse = p.pagesDev;
    dire('Adresse donnée par Cloudflare : ' + p.pagesDev);
    reglagesChanges = true;
  }
  if (reglagesChanges) ecrireReglages();

  // 5. Secrets indispensables, créés une fois : clé de session, clé des notifications.
  const secretsPresents = new Set([...wrangler(['pages', 'secret', 'list', '--project-name', p.projet], { echec: 'continuer' }).sortie.matchAll(/^\s*-\s*([A-Z0-9_]+):/gm)].map((m) => m[1]));
  if (!secretsPresents.has('SECRET')) {
    wrangler(['pages', 'secret', 'put', 'SECRET', '--project-name', p.projet], { entree: crypto.randomBytes(32).toString('hex') });
    dire('Clé de session créée.');
  }
  if (!secretsPresents.has('VAPID_JWK')) {
    const cle = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
    wrangler(['pages', 'secret', 'put', 'VAPID_JWK', '--project-name', p.projet], { entree: JSON.stringify(cle) });
    dire('Clé des notifications créée.');
  }

  // Installation à la main (publier.sh) : il pose ensuite ses questions sur les secrets facultatifs, puis relance la publication.
  if (args.etape === 'preparer') { dire('Projet prêt.'); finir(0); }

  // 6. Secrets facultatifs donnés dans GitHub (Settings › Secrets) : recopiés dans Cloudflare,
  //    seulement lors d'une publication demandée (bouton ou modification des réglages), jamais la nuit.
  if (EVENEMENT !== 'schedule' && process.env.SECRETS_JSON) {
    let s = {};
    try { s = JSON.parse(process.env.SECRETS_JSON); } catch { s = {}; }
    if (s.AGENDAS) {
      // Une ligne par agenda : Nom | Lieu des messes | adresse secrète iCal.
      const agendas = String(s.AGENDAS).split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((t) => t.length >= 3 && /^https:\/\/calendar\.google\.com\//.test(t[2]))
        .map(([nom, lieu, url]) => ({ nom, lieu, url }));
      if (agendas.length) { wrangler(['pages', 'secret', 'put', 'AGENDAS', '--project-name', p.projet], { entree: JSON.stringify(agendas) }); dire(`Agendas Google reliés : ${agendas.length}.`); }
    }
    for (const nom of ['TURNSTILE_SECRET', 'GOOGLE_SA', 'STATS_JETON']) {
      if (s[nom]) { wrangler(['pages', 'secret', 'put', nom, '--project-name', p.projet], { entree: String(s[nom]).trim() }); dire(`Secret ${nom} enregistré.`); }
    }
  }

  // 7. Icônes propres à la paroisse (facultatives) : icone-512.png, icone-192.png, icone-180.png, logo.webp.
  if (ICONES && fs.existsSync(ICONES)) {
    for (const f of ['icone-512.png', 'icone-192.png', 'icone-180.png', 'icone-badge.png', 'logo.webp']) {
      if (fs.existsSync(path.join(ICONES, f))) fs.copyFileSync(path.join(ICONES, f), path.join('public', f));
    }
  }

  // 8. Réglages de la paroisse dans la configuration, puis publication de l'appli et du Worker des rappels.
  appliquer(p, '.');
  const deploiement = wrangler(['pages', 'deploy', 'public', '--project-name', p.projet, '--branch', 'production', '--commit-dirty=true', '--commit-message', 'Version ' + versionModele], { echec: 'continuer' });
  if (!deploiement.ok) {
    console.error(deploiement.sortie);
    if (/enable Analytics Engine/i.test(deploiement.sortie)) dire('Publication refusée : les statistiques sont demandées (« statistiques »: true) mais Analytics Engine n\'est pas activé dans Cloudflare. Activez-le ou mettez « statistiques »: false.');
    throw new Error('La publication de l\'appli a échoué (voir le détail ci-dessus).');
  }
  dire(`Appli publiée : ${p.adresse} (version ${versionModele}).`);
  const rappels = wrangler(['deploy'], { dossier: 'rappels', echec: 'continuer' });
  dire(rappels.ok ? 'Rappels de la veille à jour.' : 'Les rappels de la veille n\'ont pas pu être publiés (l\'appli, elle, est en ligne). Relancez plus tard.');

  // 9. Ce qu'il reste à faire.
  // Assistant d'installation (/installation) : un code à usage unique, créé une fois, affiché tant que l'installation n'est pas finie.
  if (!p.enoriaClientId) {
    const lire = (cle) => { const r = wrangler(['kv', 'key', 'get', cle, '--namespace-id', p.kv, '--remote', '--text'], { echec: 'continuer' }); return r.ok && !/not found|404/i.test(r.sortie) ? r.sortie.trim().split('\n').pop().trim() : ''; };
    if (!lire('installation:terminee')) {
      let code = lire('installation:code');
      if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) {
        const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        code = [0, 1, 2].map(() => Array.from(crypto.randomBytes(4), (o) => alphabet[o % alphabet.length]).join('')).join('-');
        wrangler(['kv', 'key', 'put', 'installation:code', code, '--namespace-id', p.kv, '--remote']);
      }
      dire(`**Suite de l'installation** : ouvrez ${p.adresse}/installation et tapez le code **${code}**. L'assistant vous demande le nom de la paroisse, sa couleur, votre adresse et le client Enoria.`);
      finir(0);
    }
  }
  dire(`Espace équipe : ${p.adresse}/equipe (connexion avec Enoria, puis « Bienvenue : réglons votre paroisse »).`);
  finir(0);
}

principal().catch((e) => { dire('Erreur : ' + e.message); finir(1); });
