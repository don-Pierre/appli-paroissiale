# Installer l'appli pour votre paroisse

Il y a deux façons d'installer l'appli.

## Façon recommandée : par GitHub, avec mises à jour automatiques

Tout se fait depuis un navigateur, sans Terminal ni logiciel à installer : environ 45 minutes, une seule fois.

Ensuite, **l'appli se met à jour toute seule chaque nuit** avec la dernière version stable du modèle. Personne n'a besoin de s'en occuper.

Suivez le mode d'emploi du dépôt **https://github.com/don-Pierre/appli-paroissiale-ma-paroisse**. Il commence par « Use this template ».

## Autre façon : depuis un ordinateur (sans mises à jour automatiques)

Il faut cette fois être un peu à l'aise avec un ordinateur. Comptez une heure.

Pour chaque nouvelle version, il faudra récupérer le nouveau modèle et relancer `sh publier.sh`.

Ensuite, tout se règle dans l'**espace équipe**, sans toucher au code : le nom de la paroisse, les églises, les prêtres et diacres, les horaires, les liens Enoria, les salles, les groupes, etc. Le secrétariat peut le faire.

## Ce qu'il faut avant de commencer

1. **Un ordinateur** (Mac, Windows ou Linux) avec **Node.js** installé : https://nodejs.org (version « LTS »).
2. **Un compte Cloudflare gratuit**, au nom de la paroisse, par exemple avec l'adresse e-mail du secrétariat : https://dash.cloudflare.com/sign-up
   Évitez un compte personnel : l'appli doit pouvoir survivre au départ de la personne qui l'installe.
3. **Enoria** : le droit de créer un « client » dans Configuration › Intégrations. Le curé ou l'administrateur Enoria de la paroisse l'a.
4. **Facultatif** :
   - un domaine de la paroisse, par exemple `appli.maparoisse.fr` ;
   - les agendas Google des messes ;
   - un compte Google pour les agendas des salles.

## Installation

1. Ouvrez le Terminal (sur Windows : « Invite de commandes » ou « PowerShell »).
2. Allez dans le dossier de l'appli, par exemple :
   ```
   cd Documents/Appli-paroissiale-modele
   ```
3. Lancez :
   ```
   sh publier.sh
   ```
   Sur Windows, installez d'abord « Git pour Windows » : il fournit la commande `sh`.
4. Le script vous connecte à Cloudflare, puis pose quatre questions :
   - **le nom court du projet**, par exemple `paroisse-maville`. L'appli sera en ligne à `https://paroisse-maville.pages.dev` ;
   - **l'adresse publique** : appuyez sur Entrée pour garder celle-là, ou donnez le domaine de la paroisse ;
   - **le nom de l'appli** affiché sous l'icône du téléphone ;
   - **votre adresse e-mail** : celle de votre compte Enoria. Vous serez la première personne autorisée dans l'espace équipe.

   Les réponses sont gardées dans le fichier `paroisse.json`. On peut le corriger ensuite avec un éditeur de texte.
5. Il crée ensuite tout seul la base de données, la clé de connexion et la clé des notifications.
6. **Enoria** : le script affiche les réglages du client à créer dans Enoria (Configuration › Intégrations). Copiez le « Client ID » qu'Enoria vous donne et collez-le dans le Terminal.
7. **Agendas Google des messes** (facultatif) : pour chaque agenda, donnez son nom, le lieu des messes et son « adresse secrète au format iCal » (dans Google Agenda : Paramètres de l'agenda › Intégrer l'agenda). L'adresse n'apparaît pas à l'écran.
   - Seules les messes s'affichent dans l'appli. Leurs titres sont nettoyés : jamais de nom, jamais de messe d'obsèques ou d'intention.
   - Un autre événement s'affiche seulement si sa description contient `#appli`.
8. **Anti-robot** et **agendas des salles** : facultatifs, vous pouvez passer en appuyant sur Entrée. Voir GUIDE-AGENDA-SALLES.md pour les salles.
9. Le script publie l'appli, puis le petit service qui envoie les rappels la veille des séances.

**Ne collez jamais ces informations ailleurs que dans le Terminal**, par exemple dans un e-mail ou une conversation :
- le secret du client Enoria ;
- les adresses secrètes des agendas ;
- le fichier de clé Google.

## Premier passage dans l'espace équipe

1. Ouvrez `https://votre-adresse/equipe` et connectez-vous avec Enoria.
2. La page « Aujourd'hui » affiche **« Bienvenue : réglons votre paroisse »**. Suivez les étapes dans l'ordre :
   - identité de la paroisse ;
   - églises ;
   - prêtres et diacres ;
   - horaires ;
   - liens Enoria ;
   - inscriptions ;
   - salles ;
   - qui a accès.
3. Ajoutez le secrétariat et les prêtres dans Réglages › « Qui a accès à l'espace équipe ». Chacun doit se connecter une fois, rapidement : son adresse est alors liée à son propre compte Enoria.
4. Créez les groupes (caté, aumônerie…) dans « Groupes ». Pour ranger un groupe sous son église, finissez son nom par « — Nom de l'église », par exemple « Caté CM1 — Saint-Paul ».

## Le logo et l'icône

- **Le logo** de l'appli se change dans Réglages › Identité de la paroisse.
- **L'icône** posée sur l'écran des téléphones se change en déposant vos fichiers `icone-512.png`, `icone-192.png` et `icone-180.png` (carrés, sans transparence) dans un dossier `icones` à côté de `publier.sh`, puis en relançant `sh publier.sh`.

## Mettre à jour

Gardez votre fichier `paroisse.json` et votre dossier `icones`. Recopiez-les dans le dossier du nouveau modèle, puis relancez `sh publier.sh` : seule la publication se refait.

## Statistiques de fréquentation (facultatif)

L'appli peut compter ses visites, de façon anonyme, pour l'onglet Statistiques › Fréquentation de l'espace équipe.
1. Dans Cloudflare : Workers et Pages › Analytics Engine, activez le service (gratuit).
2. Dans `paroisse.json`, mettez `"statistiques": true`.
3. Créez une clé de lecture : votre profil Cloudflare › Jetons d'API › Créer un jeton › Jeton personnalisé, autorisation « Compte › Account Analytics › Lire ».
4. Relancez `sh publier.sh` et collez la clé à l'étape « Statistiques de fréquentation ».

Sans cela, l'appli marche normalement : seul cet onglet reste vide.

## Données personnelles

L'appli garde peu de données : les demandes des paroissiens, quelques prénoms d'enfants (sur le téléphone des parents) et les messages aux animateurs, effacés au bout de quelques mois. La page « Vos données » de l'appli les décrit.

Faites-la relire par le référent RGPD de votre diocèse avant d'annoncer l'appli.

## Licence

L'appli est un logiciel libre sous licence **GNU AGPL v3** (voir le fichier LICENSE).
- Vous pouvez l'utiliser et la modifier librement.
- Si vous mettez en ligne une version modifiée, vous devez en partager le code sous la même licence.
