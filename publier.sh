#!/bin/sh
# Installe puis publie l'appli paroissiale depuis cet ordinateur (offre gratuite de Cloudflare). Voir INSTALLER.md.
# Le plus simple reste l'installation par GitHub (mises à jour automatiques) : voir INSTALLER.md, première partie.
# Usage : sh publier.sh   (la première fois, il pose quelques questions ; ensuite il republie simplement)
# Les réglages non secrets sont gardés dans paroisse.json ; les secrets vont directement dans Cloudflare, jamais dans un fichier.
cd "$(dirname "$0")" || exit 1

echo "Compte Cloudflare…"
if ! npx --yes wrangler@4 whoami 2>/dev/null | grep -q "associated with the email"; then
  echo "Une page de connexion à Cloudflare va s'ouvrir : connectez-vous (ou créez un compte gratuit au nom de la paroisse)."
  npx --yes wrangler@4 login || exit 1
fi

# Première fois : les réglages de la paroisse (paroisse.json).
if [ ! -f paroisse.json ]; then
  echo ""
  echo "Première installation : quelques questions."
  printf "Nom court du projet (minuscules, chiffres et tirets, ex. paroisse-maville) : "
  read -r PROJET
  printf "Adresse publique (Entrée pour https://%s.pages.dev, ou le domaine de la paroisse) : " "$PROJET"
  read -r ADRESSE
  printf "Nom de l'appli sous l'icône du téléphone (ex. Paroisse Saint-Paul) : "
  read -r NOM
  printf "Votre adresse e-mail (celle de votre compte Enoria ; vous ouvrirez l'espace équipe en premier) : "
  read -r ADMIN
  node -e "
const [projet, adresse, nom, admin] = process.argv.slice(1);
const p = { projet: projet.trim().toLowerCase(), adresse: adresse.trim(), nomAppli: nom.trim() || 'Paroisse', administrateurs: [admin.trim().toLowerCase()],
  couleur: '#2f4b6e', enoriaClientId: '', contactNotifications: '', turnstile: '', statistiques: false, ancienneAdresse: '', compte: '', kv: '' };
require('fs').writeFileSync('paroisse.json', JSON.stringify(p, null, 2) + '\n');" "$PROJET" "$ADRESSE" "$NOM" "$ADMIN"
fi

echo ""
echo "Base de données, projet et clés…"
node outils/publier.mjs --paroisse paroisse.json --evenement local --etape preparer || exit 1
PROJET=$(node -p "require('./paroisse.json').projet")
ADRESSE=$(node --input-type=module -e "import { lireParoisse } from './outils/appliquer-paroisse.mjs'; console.log(lireParoisse('paroisse.json').adresse)")

echo ""
echo "Connexion Enoria (espace équipe)…"
if [ -z "$(node -p "require('./paroisse.json').enoriaClientId || ''")" ]; then
  echo "Dans Enoria : Configuration › Intégrations › Ajouter un client :"
  echo "  Type : Public"
  echo "  Lien de redirection : $ADRESSE/auth/callback"
  echo "  Types d'autorisation : authorization_code,refresh_token"
  echo "  Autorisations : openid,profile,email,groups"
  printf "Collez le Client ID (ou Entrée pour le faire plus tard) : "
  read -r CID
  node -e "const f='paroisse.json';const fs=require('fs');const p=JSON.parse(fs.readFileSync(f));p.enoriaClientId=process.argv[1].replace(/[^0-9a-zA-Z_-]/g,'');fs.writeFileSync(f,JSON.stringify(p,null,2)+'\n')" "$CID"
else
  echo "Déjà configuré."
fi

echo ""
echo "Agendas Google (messes et événements, facultatif)…"
if [ ! -f .agendas_installes ]; then
  echo "Pour chaque agenda Google de la paroisse : Paramètres de l'agenda › Intégrer l'agenda › « Adresse secrète au format iCal »."
  echo "Seules les messes (et les événements marqués #appli dans leur description) s'afficheront dans l'appli."
  LISTE=""
  while :; do
    printf "Nom de l'agenda (ex. Église Saint-Paul ; Entrée pour terminer) : "
    read -r NOMA
    [ -z "$NOMA" ] && break
    printf "Lieu des messes de cet agenda (ex. Église Saint-Paul, 1 place de l'Église ; facultatif) : "
    read -r LIEU
    printf "Adresse secrète iCal (elle n'apparaît pas à l'écran) : "
    stty -echo 2>/dev/null; read -r URL; stty echo 2>/dev/null; echo ""
    URL=$(printf "%s" "$URL" | tr -d ' ')
    case "$URL" in
      https://calendar.google.com/*) LISTE="$LISTE$NOMA|$LIEU|$URL
" ;;
      *) echo "  Adresse ignorée (elle doit commencer par https://calendar.google.com/)" ;;
    esac
  done
  if [ -n "$LISTE" ]; then
    printf "%s" "$LISTE" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const l=s.trim().split('\\n').map(x=>{const [nom,lieu,...u]=x.split('|');return {nom,lieu,url:u.join('|')}});process.stdout.write(JSON.stringify(l))})" | npx --yes wrangler@4 pages secret put AGENDAS --project-name "$PROJET" && touch .agendas_installes
  fi
else
  echo "Déjà reliés (supprimez le fichier .agendas_installes pour les changer)."
fi

echo ""
echo "Anti-robot (Cloudflare Turnstile, facultatif)…"
if [ ! -f .turnstile_installe ]; then
  echo "Dans Cloudflare : Turnstile › Add widget (domaine : ${ADRESSE#https://} ; mode : Managed)."
  echo "Mettez la « Site Key » dans paroisse.json (champ turnstile), puis collez ici la « Secret Key » (elle n'apparaît pas). Entrée pour passer."
  printf "Secret Key : "
  stty -echo 2>/dev/null; read -r TS; stty echo 2>/dev/null; echo ""
  TS=$(printf "%s" "$TS" | tr -d ' ')
  if [ -n "$TS" ]; then printf "%s" "$TS" | npx --yes wrangler@4 pages secret put TURNSTILE_SECRET --project-name "$PROJET" && touch .turnstile_installe; fi
else
  echo "Déjà installé."
fi

echo ""
echo "Agendas Google des salles (inscription des réservations, facultatif)…"
if [ ! -f .google_installe ]; then
  echo "Voir GUIDE-AGENDA-SALLES.md : il faut le fichier de clé (JSON) d'un compte de service Google."
  printf "Glissez ici le fichier de clé, puis Entrée (ou Entrée seule pour passer) : "
  read -r CHEMIN
  CHEMIN=$(printf "%s" "$CHEMIN" | sed -e "s/^ *//" -e "s/ *$//" -e "s/^'//" -e "s/'$//" -e "s/\\\\ / /g")
  if [ -n "$CHEMIN" ] && [ -f "$CHEMIN" ]; then
    EMAIL=$(node -e "try{const k=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));if(!k.client_email||!k.private_key)throw 0;process.stdout.write(k.client_email)}catch{process.exit(1)}" "$CHEMIN") || EMAIL=""
    if [ -n "$EMAIL" ]; then
      npx --yes wrangler@4 pages secret put GOOGLE_SA --project-name "$PROJET" < "$CHEMIN" && touch .google_installe
      echo "Clé installée. Partagez l'agenda de chaque salle avec $EMAIL (« Apporter des modifications aux événements »), puis supprimez le fichier de clé de l'ordinateur."
    else
      echo "Ce fichier n'est pas une clé de compte de service Google."
    fi
  elif [ -n "$CHEMIN" ]; then
    echo "Fichier introuvable : $CHEMIN"
  fi
else
  echo "Déjà installé (supprimez le fichier .google_installe pour changer la clé)."
fi

echo ""
echo "Statistiques de fréquentation (facultatif)…"
if [ ! -f .stats_installe ]; then
  echo "Pour lire les visites dans l'espace équipe : activez d'abord Analytics Engine dans Cloudflare et mettez « statistiques »: true dans paroisse.json."
  echo "Puis créez une clé de lecture : votre profil Cloudflare › Jetons d'API › Créer un jeton › Jeton personnalisé,"
  echo "autorisation « Compte › Account Analytics › Lire ». Collez-la ici (elle n'apparaît pas). Entrée pour passer."
  printf "Jeton : "
  stty -echo 2>/dev/null; read -r JETON; stty echo 2>/dev/null; echo ""
  JETON=$(printf "%s" "$JETON" | tr -d ' ')
  if [ -n "$JETON" ]; then printf "%s" "$JETON" | npx --yes wrangler@4 pages secret put STATS_JETON --project-name "$PROJET" && touch .stats_installe; fi
else
  echo "Déjà installé (supprimez le fichier .stats_installe pour changer la clé)."
fi

echo ""
echo "Publication…"
node outils/publier.mjs --paroisse paroisse.json --icones icones --evenement local || exit 1
