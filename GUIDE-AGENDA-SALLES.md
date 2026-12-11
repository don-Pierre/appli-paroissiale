# Relier le planning des salles aux agendas Google

À faire **une seule fois**, environ 10 minutes. Ensuite, chaque réservation faite dans l'espace équipe s'inscrit toute seule dans l'agenda de son église :

- **Grande salle du presbytère** → agenda « Salle 1 »
- **Grande salle Sainte-Geneviève** → agenda « Salle 2 »

Une réservation retirée dans l'espace équipe disparaît aussi de l'agenda.

L'appli reçoit seulement le droit de **modifier les événements** de ces deux agendas, rien d'autre : pas votre messagerie, pas vos autres agendas.

---

## 1. Créer l'accès chez Google (Google Cloud)

1. Ouvrez **https://console.cloud.google.com** avec votre compte Google.
   - La première fois, acceptez les conditions d'utilisation. C'est gratuit : aucune carte bancaire n'est demandée pour cet usage.
2. En haut à gauche, cliquez sur le sélecteur de projet, puis **Nouveau projet**.
   - Nom du projet : `Appli paroisse`.
   - Cliquez sur **Créer**, puis vérifiez que ce projet est bien sélectionné en haut de la page.
3. Activez l'accès aux agendas :
   - dans la barre de recherche en haut, tapez **Google Calendar API** ;
   - ouvrez le résultat ;
   - cliquez sur **Activer**.
4. Créez le « compte de service », c'est-à-dire l'identité de l'appli auprès de Google :
   - menu ☰ › **IAM et administration** › **Comptes de service** ;
   - **+ Créer un compte de service** ;
   - nom : `appli-salles` ;
   - **Créer et continuer**, puis **OK**. Ne donnez aucun rôle : ce n'est pas nécessaire.
5. Récupérez sa clé :
   - cliquez sur le compte `appli-salles` qui vient d'apparaître ;
   - onglet **Clés** › **Ajouter une clé** › **Créer une clé** ;
   - choisissez le type **JSON**, puis **Créer**.

   Un fichier `.json` se télécharge, dans le dossier Téléchargements.
   **Ne l'envoyez à personne et ne le collez nulle part** : c'est la clé de l'appli.
6. Notez l'**adresse e-mail du compte de service**, affichée dans la liste. Elle ressemble à `appli-salles@appli-paroisse-123456.iam.gserviceaccount.com`. Le script de l'étape 2 vous l'affichera aussi.

## 2. Installer la clé dans l'appli

1. Ouvrez le **Terminal**, puis lancez :
   ```
   sh ~/Documents/Appli\ paroisse/Appli-Paroisse/publier.sh
   ```
2. À l'étape « Agendas Google des salles », **glissez le fichier `.json`** depuis le Finder dans la fenêtre du Terminal, puis appuyez sur Entrée.
3. Le script installe la clé chez Cloudflare (elle n'apparaît nulle part), affiche l'adresse du compte de service, puis republie l'appli.
4. Supprimez ensuite le fichier `.json` de votre ordinateur, et videz la corbeille.

## 3. Partager les deux agendas avec l'appli

Faites-le dans **Google Agenda sur ordinateur** (https://calendar.google.com), pour l'agenda **« Salle 1 »** puis pour **« Salle 2 »** :

1. Dans la colonne de gauche, survolez le nom de l'agenda, puis cliquez sur les **⋮** › **Paramètres et partage**.
2. Section **Partager avec des personnes ou des groupes en particulier** › **+ Ajouter des personnes et des groupes**.
3. Collez l'adresse du compte de service, notée à l'étape 1.
4. Autorisations : **Apporter des modifications aux événements**.
5. **Envoyer**. Il n'y a pas d'invitation à accepter : c'est immédiat.

> Si ces agendas appartiennent à un autre compte (par exemple celui de la paroisse), c'est ce compte qui doit faire le partage.

## 4. Vérifier

Dans l'espace équipe › **Planning des salles** :

- la page doit dire « Chaque réservation s'inscrit dans l'agenda Google de son église » ;
- s'il y a des réservations à venir qui ne sont pas encore inscrites, cliquez sur **Inscrire dans l'agenda Google** ;
- faites une réservation d'essai : elle doit apparaître dans l'agenda de l'église en quelques secondes. Retirez-la ensuite : elle disparaît aussi de l'agenda.

Si un message indique que « l'appli n'a pas le droit d'écrire dans cet agenda », vérifiez le partage de l'étape 3, et surtout l'autorisation « Apporter des modifications aux événements ».

---

*Sécurité : la clé reste chez Cloudflare (secret `GOOGLE_SA`). Les réservations inscrites portent le nom de la salle et « pour qui ». Les coordonnées de la personne restent dans l'espace équipe et ne vont pas dans l'agenda. Pour couper l'accès à tout moment : retirez le partage des deux agendas, ou supprimez la clé dans Google Cloud.*
