# Appli paroissiale

Une appli pour les paroissiens, installable sur le téléphone sans passer par un magasin d'applications. Elle s'accompagne d'un espace équipe pour le secrétariat, les prêtres et les catéchistes.

Elle complète **Enoria** (registres, inscriptions, dons), dont elle reprend les formulaires publics. Elle ne le remplace pas.

## Pour les paroissiens (4 langues : français, anglais, portugais, tamoul)

- **Messes** :
  - la prochaine messe ;
  - les messes de la semaine, annulations comprises (agendas Google) ;
  - les horaires habituels de chaque église.
- **Démarches** :
  - rencontrer un prêtre ;
  - sacrements, guidés selon l'âge pour le baptême ;
  - intention de prière ;
  - visite d'un malade ;
  - demander une salle ;
  - écrire au secrétariat.
- **Suivi des demandes** : la réponse du secrétariat arrive sur le téléphone.
- **Groupes** (caté, aumônerie…) : dates, rappel la veille, absences, messages aux animateurs. Aucun numéro de téléphone n'est échangé.
- **Vie de la paroisse** : annonces de la semaine, affiches, sondages, coups de main, notifications.

## Pour l'équipe (espace équipe)

- **Demandes** : tableau des demandes, réponse à la personne, demande confiée à un prêtre, note interne.
- **Intentions de prière** : un PDF par semaine.
- **Planning des salles**.
- **Annonces** : annonces de la semaine, affiches, annonce urgente.
- **Groupes et animateurs** : prêtre référent de chaque groupe.
- **Réglages**, sans toucher au code :
  - identité, logo, couleur ;
  - églises, prêtres et diacres ;
  - horaires, casuel ;
  - liens Enoria, salles ;
  - vacances scolaires ;
  - accès.

## Technique

- Hébergement gratuit sur **Cloudflare** : Pages, Functions et KV. L'appli n'a ni serveur à entretenir, ni base de données payante.
- Code écrit et commenté en français.
- Installation : voir **INSTALLER.md**.

## Origine et licence

L'appli a été créée pour la paroisse de Garges-lès-Gonesse (diocèse de Pontoise) en 2026.

C'est un logiciel libre sous licence **GNU AGPL v3** (fichier LICENSE). Vous pouvez l'utiliser, l'adapter et la redistribuer. Une version modifiée mise en ligne doit rester libre, sous la même licence.
